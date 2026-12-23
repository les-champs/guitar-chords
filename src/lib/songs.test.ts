import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, exportAll, importAll, type OwnChord, type Saved, type Song, type SongChord } from './db'
import { insertChords, isEmpty, songKey } from './song'
import { addSong, deleteSong, duplicateSong, editSong, ensureSong, moveNotebookIn, redoSong, restoreSong, undoSong } from './songs'
import { setCustomQualities } from './theory/chords'
import { keyLabel } from './theory/key'
import { formatFrets, parseFrets } from './theory/voicings'

const ch = (name: string, frets: string, chord = '0:maj'): SongChord => ({ chord, name, frets: parseFrets(frets), tuning: 'standard', beats: 4 })
const names = (s?: Song) => s?.sections.map((x) => x.chords.map((c) => c.name).join(' ')).join(' | ')
const shapes = (s: Song) => s.sections[0].chords.map((c) => formatFrets(c.frets))

beforeEach(async () => {
  await Promise.all([db.songs.clear(), db.saved.clear(), db.shelf.clear(), db.chordTypes.clear()])
})

describe('keeping songs', () => {
  it('never loses a chord when they come in faster than they save', async () => {
    const id = await addSong()
    const section = (await db.songs.get(id))!.sections[0].id
    // Twenty presses without waiting for any of them.
    await Promise.all(Array.from({ length: 20 }, (_, i) => editSong(id, (s) => insertChords(s, { section, at: i - 1 }, [ch(`C${i}`, 'x32010')]))))
    expect(names(await db.songs.get(id))).toBe(Array.from({ length: 20 }, (_, i) => `C${i}`).join(' '))
  })
  it('undoes and redoes, one change at a time', async () => {
    const id = await addSong({ title: 'A' })
    const section = (await db.songs.get(id))!.sections[0].id
    const add = (n: string, at: number) => editSong(id, (s) => insertChords(s, { section, at }, [ch(n, 'x32010')]))
    await add('C', -1)
    await add('G', 0)
    await undoSong(id)
    expect(names(await db.songs.get(id))).toBe('C')
    await redoSong(id)
    expect(names(await db.songs.get(id))).toBe('C G')
    await undoSong(id)
    await undoSong(id)
    await undoSong(id)
    expect(names(await db.songs.get(id))).toBe('')
    // A new change after undoing drops what was undone.
    await add('F', -1)
    await redoSong(id)
    expect(names(await db.songs.get(id))).toBe('F')
  })
  it('undoes typing as one change, and leaves unchanged songs alone', async () => {
    const id = await addSong()
    const type = (title: string, now: number) => editSong(id, (s) => ({ ...s, title }), { tag: 'title', now })
    await type('P', 1000)
    await type('Pa', 1200)
    await type('Paper', 1500)
    await editSong(id, (s) => s)
    await undoSong(id)
    expect((await db.songs.get(id))!.title).toBe('')
  })
  it('always has a song to write in, and puts back a deleted one', async () => {
    await ensureSong()
    await ensureSong()
    expect(await db.songs.count()).toBe(1)
    const [s] = await db.songs.toArray()
    await editSong(s.id!, (x) => ({ ...x, title: 'Keep' }))
    const gone = await deleteSong(s.id!)
    expect(await db.songs.count()).toBe(1)
    await restoreSong(gone!)
    expect((await db.songs.get(s.id!))!.title).toBe('Keep')
  })
  it('duplicates a song as its own', async () => {
    const id = await addSong({ title: 'One' })
    const copy = await duplicateSong((await db.songs.get(id))!)
    await editSong(copy, (s) => insertChords(s, { section: s.sections[0].id, at: -1 }, [ch('C', 'x32010')]))
    expect(isEmpty((await db.songs.get(id))!)).toBe(true)
    expect((await db.songs.get(copy))!.title).toBe('One copy')
  })
})

describe('the old notebook becomes songs', () => {
  afterEach(() => setCustomQualities([]))
  const bring = async (s: Partial<Saved>) => {
    await db.saved.add({ kind: 'own', note: '', order: 0, createdAt: 5, ...s } as Saved)
    await moveNotebookIn()
    return (await db.songs.toArray())[0]
  }

  it('copies progressions chord by chord, exact shapes, tunings, bars and notes', async () => {
    const items: OwnChord[] = [
      { chord: '2:sus2', name: 'Dsus2', frets: [0, 0, 0, 0, 0, 0], tuning: 'dadgad' },
      { chord: '7:maj', name: 'G', frets: [3, 2, 0, 0, 0, 3], tuning: 'standard' },
      { chord: '0:maj', name: 'C', frets: [-1, 3, 5, 5, 5, 3], tuning: 'standard', shared: true },
      { chord: '9:m', name: 'Am' },
    ]
    const s = await bring({ items, chords: 'Dsus2 G,C Am', title: 'Harbour', note: 'chorus idea' })
    expect(s).toMatchObject({ title: 'Harbour', note: 'chorus idea', capo: 0, createdAt: 5 })
    expect(s.sections[0].chords.map((c) => [c.name, formatFrets(c.frets), c.tuning, c.beats])).toEqual([
      ['Dsus2', '000000', 'dadgad', 4],
      ['G', '320003', 'standard', 2],
      ['C', 'x35553', 'standard', 2],
      ['Am', 'x02210', 'standard', 4],
    ])
  })
  it('copies the oldest kind: typed chords with picked shapes', async () => {
    const s = await bring({ chords: 'Am F,C G', shapes: [[5, 7, 7, 5, 5, 5], null, null, null] })
    expect(names(s)).toBe('Am F C G')
    expect(shapes(s)).toEqual(['577555', '133211', 'x32010', '320003'])
    expect(s.sections[0].chords.map((c) => c.beats)).toEqual([4, 2, 2, 4])
  })
  it('keeps a moved progression as it sounded: open shapes with their capo, others slid', async () => {
    const open = await bring({ chords: 'C Am', shapes: [[-1, 3, 5, 5, 5, 3], [0, 0, 2, 2, 1, 0]], shift: 2 })
    expect([open.capo, names(open), ...shapes(open)]).toEqual([2, 'C Am', 'x35553', '002210'])
    await db.songs.clear()
    await db.saved.clear()
    const slid = await bring({ chords: 'Am', shapes: [[5, 7, 7, 5, 5, 5]], shift: 2 })
    expect([slid.capo, names(slid), ...shapes(slid)]).toEqual([0, 'Bm', '799777'])
  })
  it('keeps the capo you picked', async () => {
    const s = await bring({ chords: 'F# C#', capo: 2 })
    expect([s.capo, names(s)]).toEqual([2, 'E B'])
  })
  it('turns a saved library progression into a song in the same key', async () => {
    const s = await bring({ kind: 'prog', prog: 'pop', key: 7 })
    expect([s.title, names(s), s.capo]).toEqual(['Pop four', 'G D Em C', 0])
    expect(keyLabel(songKey(s)!)).toBe('G')
  })
  it('keeps chords of your own type, and ones whose type you deleted', async () => {
    setCustomQualities([{ id: 'mytest', suffix: 'add9,11', name: 'test', tones: [[0, 1], [4, 3], [7, 5], [14, 2], [17, 4]], group: 'mine', custom: true }])
    const s = await bring({
      items: [
        { chord: '0:mytest', name: 'Cadd9,11', frets: [-1, 3, 2, 0, 3, 1], tuning: 'standard' },
        { chord: '0:mygone', name: 'Cweird', frets: [-1, 3, 2, 0, 1, 0], tuning: 'standard' },
      ],
    })
    expect(names(s)).toBe('Cadd9,11 Cweird')
    expect(shapes(s)).toEqual(['x32031', 'x32010'])
  })
  it('keeps your order, copies once, and leaves the notebook itself alone', async () => {
    await db.saved.bulkAdd([
      { kind: 'own', chords: 'C', title: 'second', note: '', order: 1, createdAt: 0 },
      { kind: 'own', chords: 'G', title: 'first', note: '', order: 0, createdAt: 0 },
      { kind: 'chord', chord: '9:m', frets: [-1, 0, 2, 2, 1, 0], tuning: 'standard', note: '', order: 2, createdAt: 0 },
    ])
    await ensureSong()
    expect(await moveNotebookIn()).toBe(2)
    expect((await db.songs.orderBy('updatedAt').reverse().toArray()).map((s) => s.title)).toEqual(['first', 'second'])
    expect(await moveNotebookIn()).toBe(0)
    expect(await db.songs.count()).toBe(2)
    expect((await db.saved.toArray()).map((s) => s.chords ?? s.chord)).toEqual(['C', 'G', '9:m'])
  })
})

describe('backups', () => {
  it('hold your songs and bring them back', async () => {
    const id = await addSong({ title: 'Mine' })
    const backup = JSON.parse(JSON.stringify(await exportAll()))
    await deleteSong(id)
    await importAll(backup)
    expect((await db.songs.toArray()).map((s) => s.title)).toEqual(['Mine'])
  })
  it('from before songs existed add their notebook and leave your songs alone', async () => {
    await addSong({ title: 'New', sections: [{ id: 'a', name: 'Verse', chords: [ch('C', 'x32010')] }] })
    await importAll({ app: 'fret', version: 1, exportedAt: 0, progress: [], saved: [{ id: 7, kind: 'own', chords: 'Am F', title: 'Old', note: 'verse', order: 0, createdAt: 0 }] })
    await moveNotebookIn()
    expect((await db.songs.toArray()).map((s) => s.title).sort()).toEqual(['New', 'Old'])
  })
  it('refuse other files', async () => {
    await expect(importAll({ app: 'other', saved: [] })).rejects.toThrow('not a backup')
  })
})
