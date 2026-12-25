import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Recording } from './db'
import { placeTake, type Cursor, type TakePlace } from './song'
import { editSong } from './songs'

/**
 * Recordings kept with a song: voice memos and other audio files. The list (`recordings`) and the
 * sound itself (`audio`) are apart, so showing or renaming one never reads megabytes. Taking a
 * recording or its song out leaves the sound where it is, so Undo can bring it back; `tidyRecordings`
 * clears out what nothing uses any more, the next time the page opens.
 */

/** Every recording, in the order you added them. Undefined while loading. */
export function useRecordings(): Recording[] | undefined {
  return useLiveQuery(() => db.recordings.toArray(), [])
}

/** What browsers need to hear for files they don't know by name (.qta: a Voice Memo with layers). */
const TYPES: Record<string, string> = {
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  aif: 'audio/aiff',
  aiff: 'audio/aiff',
  caf: 'audio/x-caf',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  qta: 'video/quicktime',
  mov: 'video/quicktime',
}

/** "Chorus idea.m4a": its name, and what kind of sound it is. */
export function describeFile(file: { name: string; type: string }): { name: string; type: string } {
  const m = /^(.+)\.([a-z0-9]{2,4})$/i.exec(file.name)
  return { name: (m?.[1] ?? file.name).trim(), type: TYPES[m?.[2].toLowerCase() ?? ''] ?? file.type }
}

export const clockTime = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** How long it is, in seconds (0: the file doesn't say). Fails if this browser can't play it. */
function measure(blob: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const el = new Audio()
    const done = (finish: () => void) => {
      clearTimeout(late)
      el.onloadedmetadata = el.onerror = null
      el.removeAttribute('src')
      URL.revokeObjectURL(url)
      finish()
    }
    const late = setTimeout(() => done(() => reject(new Error('unreadable'))), 15_000)
    el.onloadedmetadata = () => {
      const { duration } = el
      done(() => resolve(Number.isFinite(duration) ? duration : 0))
    }
    el.onerror = () => done(() => reject(new Error('unreadable')))
    el.preload = 'metadata'
    el.src = url
  })
}

/** Keep a file with a song, in a section or (null) with all of it. Fails in plain words. */
export async function addFile(song: number, file: File, to: TakePlace | null = null, cursor?: Cursor): Promise<void> {
  const { name, type } = describeFile(file)
  let bytes: ArrayBuffer
  let seconds: number
  try {
    bytes = await file.arrayBuffer()
    seconds = await measure(new Blob([bytes], { type }))
  } catch {
    throw new Error(`${file.name} can’t be played here.`)
  }
  await keep({ song, name, type, seconds }, bytes, to, cursor, file.name)
}

/** Keep what you've just recorded, as the song's next take. Gives its id. */
export async function addTake(song: number, sound: Blob, seconds: number, to: TakePlace | null, cursor?: Cursor): Promise<number> {
  const names = (await db.recordings.where('song').equals(song).toArray()).map((r) => Number(/^Take (\d+)$/.exec(r.name)?.[1] ?? 0))
  const name = `Take ${Math.max(0, ...names) + 1}`
  return keep({ song, name, type: sound.type.split(';')[0], seconds }, await sound.arrayBuffer(), to, cursor, name)
}

async function keep(r: Pick<Recording, 'song' | 'name' | 'type' | 'seconds'>, bytes: ArrayBuffer, to: TakePlace | null, cursor: Cursor | undefined, called: string): Promise<number> {
  try {
    return await db.transaction('rw', db.songs, db.recordings, db.audio, async () => {
      const id = await addRecording(r, bytes)
      if (to) await editSong(r.song, (s) => placeTake(s, id, to), { cursor })
      return id
    })
  } catch (e) {
    const full = e instanceof Error && /quota/i.test(`${e.name} ${e.message}`)
    throw new Error(full ? `No room left in this browser for ${called}.` : `${called} couldn’t be saved.`)
  }
}

export async function addRecording(r: Pick<Recording, 'song' | 'name' | 'type' | 'seconds'>, bytes: ArrayBuffer, now = Date.now()): Promise<number> {
  return db.transaction('rw', db.songs, db.recordings, db.audio, async () => {
    const audio = await db.audio.add({ bytes })
    await db.songs.update(r.song, { updatedAt: now })
    return db.recordings.add({ ...r, audio, createdAt: now })
  })
}

export async function soundOf(r: Recording): Promise<Blob | undefined> {
  const kept = await db.audio.get(r.audio)
  return kept && new Blob([kept.bytes], { type: r.type })
}

export async function renameRecording(id: number, name: string) {
  await db.recordings.update(id, { name })
}

export async function removeRecording(id: number) {
  await db.recordings.delete(id)
}

export async function restoreRecording(r: Recording) {
  await db.recordings.put(r)
}

/** Let go of recordings whose song is gone, and of sound no recording uses. Only as the page opens: Undo needs them until then. */
export async function tidyRecordings() {
  await db.transaction('rw', db.songs, db.recordings, db.audio, async () => {
    const songs = new Set(await db.songs.toCollection().primaryKeys())
    const all = await db.recordings.toArray()
    await db.recordings.bulkDelete(all.filter((r) => !songs.has(r.song)).map((r) => r.id!))
    const used = new Set(all.filter((r) => songs.has(r.song)).map((r) => r.audio))
    await db.audio.bulkDelete((await db.audio.toCollection().primaryKeys()).filter((id) => !used.has(id)))
  })
}
