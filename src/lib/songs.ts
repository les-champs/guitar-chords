import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Song } from './db'
import { songFromSaved } from './oldNotebook'
import { blankSong, isEmpty, newId, type Cursor } from './song'

/**
 * Keeping songs in this browser. Every change reads the song, changes it and writes it back in one
 * go, one change after another, so quick presses never overwrite each other. Undo keeps the versions
 * from before each change, while the page is open.
 */

/** Every song, last edited first. Undefined while loading. */
export function useSongs(): Song[] | undefined {
  return useLiveQuery(() => db.songs.orderBy('updatedAt').reverse().toArray(), [])
}

export async function addSong(song: Partial<Song> = {}, now = Date.now()): Promise<number> {
  return db.songs.add({ ...blankSong(), ...song, createdAt: now, updatedAt: now })
}

/** There's always a song to write in. */
export async function ensureSong(): Promise<void> {
  await db.transaction('rw', db.songs, async () => {
    if (!(await db.songs.count())) await addSong()
  })
}

// ── Undo ──

interface Entry {
  song: Song
  /** Where you were, to go back there too. */
  cursor?: Cursor
  tag?: string
  time: number
}
interface History {
  past: Entry[]
  future: Entry[]
}
const histories = new Map<number, History>()
const MOST = 200
/** Typing in one field, or holding a key down, undoes as one change. */
const TOGETHER_MS = 1200

function remember(id: number, before: Entry) {
  const { tag, time: now } = before
  const h = histories.get(id) ?? { past: [], future: [] }
  const last = h.past[h.past.length - 1]
  if (tag && last?.tag === tag && now - last.time < TOGETHER_MS) last.time = now
  else h.past = [...h.past, before].slice(-MOST)
  h.future = []
  histories.set(id, h)
}

export interface EditOptions {
  /** Changes with the same tag made in a row undo together. */
  tag?: string
  /** Where you were before the change. */
  cursor?: Cursor
  now?: number
}

/** Change a song. An edit that returns the same song changes nothing. */
export async function editSong(id: number, edit: (s: Song) => Song, { tag, cursor, now = Date.now() }: EditOptions = {}): Promise<void> {
  await db.transaction('rw', db.songs, async () => {
    const before = await db.songs.get(id)
    if (!before) return
    const after = edit(before)
    if (after === before) return
    await db.songs.put({ ...after, id, updatedAt: now })
    remember(id, { song: before, cursor, tag, time: now })
  })
}

/** One step back or forward. Gives where you were then. */
async function step(id: number, back: boolean, cursor?: Cursor): Promise<Cursor | undefined> {
  return db.transaction('rw', db.songs, async () => {
    const h = histories.get(id)
    const now = await db.songs.get(id)
    const to = now && (back ? h?.past.pop() : h?.future.pop())
    if (!h || !to) return undefined
    ;(back ? h.future : h.past).push({ song: now, cursor, time: 0 })
    await db.songs.put({ ...to.song, updatedAt: Date.now() })
    return to.cursor
  })
}

export const undoSong = (id: number, cursor?: Cursor) => step(id, true, cursor)
export const redoSong = (id: number, cursor?: Cursor) => step(id, false, cursor)

// ── The list ──

/** Take a song out. Returns it, so it can be put back. */
export async function deleteSong(id: number): Promise<Song | undefined> {
  return db.transaction('rw', db.songs, async () => {
    const s = await db.songs.get(id)
    await db.songs.delete(id)
    await ensureSong()
    return s
  })
}

export async function restoreSong(s: Song) {
  await db.songs.put(s)
}

export async function duplicateSong(s: Song): Promise<number> {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = s
  return db.transaction('rw', db.songs, db.recordings, async () => {
    const copy = await addSong({ ...rest, title: s.title.trim() ? `${s.title.trim()} copy` : '', sections: s.sections.map((x) => ({ ...x, id: newId() })) })
    const recordings = await db.recordings.where('song').equals(s.id!).toArray()
    const ids = await db.recordings.bulkAdd(recordings.map(({ id: _r, ...r }) => ({ ...r, song: copy })), { allKeys: true })
    // Its sections hold the copies, not the first song's recordings.
    const now = new Map(recordings.map((r, i) => [r.id!, ids[i]]))
    await db.songs
      .where('id')
      .equals(copy)
      .modify((c) => {
        for (const x of c.sections) if (x.takes) x.takes = x.takes.flatMap((t) => now.get(t) ?? [])
      })
    return copy
  })
}

/**
 * Copy the old notebook into songs, once per entry: the entry is marked as copied and stays where it
 * was. Also run after restoring a backup from before songs existed. Returns how many were copied.
 */
export async function moveNotebookIn(now = Date.now()): Promise<number> {
  return db.transaction('rw', db.saved, db.songs, db.recordings, async () => {
    const left = (await db.saved.orderBy('order').toArray()).filter((s) => s.kind !== 'chord' && !s.moved)
    // The list goes by last edited: a millisecond apart keeps your order.
    const songs = left.map((s, i) => songFromSaved(s, now - i)).filter((s) => s != null)
    if (songs.length) {
      const recorded = new Set((await db.recordings.toArray()).map((r) => r.song))
      const blank = (await db.songs.toArray()).filter((s) => isEmpty(s) && !recorded.has(s.id!) && !s.title && !s.note && s.sections.every((x) => !x.lyrics))
      await db.songs.bulkDelete(blank.map((s) => s.id!))
      await db.songs.bulkAdd(songs)
    }
    await db.saved.bulkPut(left.map((s) => ({ ...s, moved: true })))
    return songs.length
  })
}
