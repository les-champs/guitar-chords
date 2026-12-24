import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { backupFile } from './backup'
import { db, exportAll, importAll } from './db'
import { addRecording, clockTime, describeFile, removeRecording, renameRecording, restoreRecording, soundOf, tidyRecordings } from './recordings'
import { copySection, newSection, placeTake, removeSection } from './song'
import { addSong, deleteSong, duplicateSong, editSong, moveNotebookIn, restoreSong, undoSong } from './songs'

// Every byte value, and longer than one piece of the base64 writer.
const bytes = Uint8Array.from({ length: 70_001 }, (_, i) => i % 256).buffer
const memo = (song: number, name = 'Idea') => addRecording({ song, name, type: 'audio/mp4', seconds: 12 }, bytes)
const heard = async (id: number) => {
  const blob = await soundOf((await db.recordings.get(id))!)
  return blob && Buffer.from(await blob.arrayBuffer()).equals(Buffer.from(bytes))
}

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())))

describe('recordings', () => {
  it('keep the sound exactly, and their name', async () => {
    const id = await memo(await addSong())
    await renameRecording(id, 'Bridge')
    expect((await db.recordings.get(id))!.name).toBe('Bridge')
    expect(await heard(id)).toBe(true)
  })
  it('come back with Undo, and are gone for good the next time the page opens', async () => {
    const id = await memo(await addSong())
    const row = (await db.recordings.get(id))!
    await removeRecording(id)
    await restoreRecording(row)
    expect(await heard(id)).toBe(true)
    await removeRecording(id)
    await tidyRecordings()
    expect(await db.audio.count()).toBe(0)
  })
  it('come back with a deleted song, and go with it', async () => {
    const song = await addSong({ title: 'A' })
    const id = await memo(song)
    const gone = await deleteSong(song)
    await restoreSong(gone!)
    await tidyRecordings()
    expect(await heard(id)).toBe(true)
    await deleteSong(song)
    await tidyRecordings()
    expect([await db.recordings.count(), await db.audio.count()]).toEqual([0, 0])
  })
  it('go along with a duplicated song, which keeps them when the first is deleted', async () => {
    const song = await addSong({ title: 'A' })
    await memo(song)
    const copy = await duplicateSong((await db.songs.get(song))!)
    expect(await db.audio.count()).toBe(1)
    await deleteSong(song)
    await tidyRecordings()
    const [r] = await db.recordings.where('song').equals(copy).toArray()
    expect(await heard(r.id!)).toBe(true)
  })
  it('keep an otherwise blank song when the old notebook comes in', async () => {
    const song = await addSong()
    await memo(song)
    await db.saved.add({ kind: 'own', chords: 'C', note: '', order: 0, createdAt: 0 })
    await moveNotebookIn()
    expect(await db.songs.get(song)).toBeTruthy()
  })
  it('are in backups', async () => {
    const song = await addSong({ title: 'A' })
    const id = await memo(song)
    await memo(song, 'Second')
    const data = await exportAll()
    const backup = JSON.parse(await backupFile(data).text())
    expect(backup).toEqual(JSON.parse(JSON.stringify(data)))
    await Promise.all(db.tables.map((t) => t.clear()))
    await importAll(backup)
    expect(await heard(id)).toBe(true)
  })
  it('stay with their own song when an older backup is restored', async () => {
    const old = await addSong({ title: 'Old' }, 1)
    const mine = await addSong({ title: 'Mine' }, 2)
    const a = await memo(old)
    const b = await memo(mine)
    const other = { ...(await db.songs.get(mine))!, title: 'Other', createdAt: 3 }
    const { recordings: _r, audio: _a, ...backup } = await exportAll()
    await importAll({ ...backup, songs: [backup.songs![0], other] })
    const title = async (id: number) => (await db.songs.get((await db.recordings.get(id))!.song))!.title
    expect([await title(a), await title(b)]).toEqual(['Old', 'Mine'])
    expect((await db.songs.toArray()).map((s) => s.title).sort()).toEqual(['Mine', 'Old', 'Other'])
  })
  it('are named after the file', () => {
    expect(describeFile({ name: 'Chorus v1.2 idea.m4a', type: 'audio/x-m4a' })).toEqual({ name: 'Chorus v1.2 idea', type: 'audio/mp4' })
    expect(describeFile({ name: 'Layers.QTA', type: '' })).toEqual({ name: 'Layers', type: 'video/quicktime' })
    expect(describeFile({ name: 'Riff', type: 'audio/mpeg' })).toEqual({ name: 'Riff', type: 'audio/mpeg' })
    expect([clockTime(0), clockTime(65.9), clockTime(600)]).toEqual(['0:00', '1:05', '10:00'])
  })
})

describe('recordings in a section', () => {
  const setup = async () => {
    const [verse, chorus] = [newSection('Verse'), newSection('Chorus')]
    const song = await addSong({ sections: [verse, chorus] })
    const ids = [await memo(song, 'a'), await memo(song, 'b'), await memo(song, 'c')]
    const put = (id: number, section: string | null, before: number | null = null) => editSong(song, (s) => placeTake(s, id, section ? { section, before } : null))
    const where = async (id = song) => (await db.songs.get(id))!.sections.map((x) => x.takes ?? [])
    return { song, ids, put, where, verse: verse.id, chorus: chorus.id }
  }
  it('go where you put them, and are only ever in one place', async () => {
    const { ids: [a, b, c], put, where, verse, chorus } = await setup()
    await put(a, verse)
    await put(b, verse)
    await put(c, verse, b)
    expect(await where()).toEqual([[a, c, b], []])
    await put(a, verse)
    expect(await where()).toEqual([[c, b, a], []])
    await put(b, chorus)
    expect(await where()).toEqual([[c, a], [b]])
    await put(b, null)
    expect(await where()).toEqual([[c, a], []])
  })
  it('change nothing when dropped where they were, or on a section that is gone', async () => {
    const { song, ids: [a, b], put, verse } = await setup()
    await put(a, verse)
    await put(b, verse)
    const s = (await db.songs.get(song))!
    expect(placeTake(s, a, { section: verse, before: a })).toBe(s)
    expect(placeTake(s, a, { section: verse, before: b })).toBe(s)
    expect(placeTake(s, 99, { section: 'gone', before: null })).toBe(s)
  })
  it('go back with Undo', async () => {
    const { song, ids: [a], put, where, verse, chorus } = await setup()
    await put(a, verse)
    await put(a, chorus)
    await undoSong(song)
    expect(await where()).toEqual([[a], []])
  })
  it('stay with the first when a section is copied, and with the song when one is removed', async () => {
    const { song, ids: [a], put, verse } = await setup()
    await put(a, verse)
    const s = (await db.songs.get(song))!
    expect(copySection(s.sections[0]).takes).toBeUndefined()
    expect(removeSection(s, verse).sections.flatMap((x) => x.takes ?? [])).toEqual([])
    expect(await db.recordings.get(a)).toBeTruthy()
  })
  it('sit in the same places in a duplicated song, as its own', async () => {
    const { song, ids: [a, b], put, where, verse, chorus } = await setup()
    await put(b, verse)
    await put(a, chorus)
    const copy = await duplicateSong((await db.songs.get(song))!)
    const names = await Promise.all((await where(copy)).flat().map((id) => db.recordings.get(id)))
    expect(names.map((r) => [r!.name, r!.song])).toEqual([['b', copy], ['a', copy]])
    expect(await where()).toEqual([[b], [a]])
  })
  it('keep their place in a backup', async () => {
    const { ids: [a], put, where, chorus } = await setup()
    await put(a, chorus)
    const backup = JSON.parse(await backupFile(await exportAll()).text())
    await Promise.all(db.tables.map((t) => t.clear()))
    await importAll(backup)
    expect(await where()).toEqual([[], [a]])
  })
})
