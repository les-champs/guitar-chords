import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Shelved } from './db'
import { chordFromId, chordName } from './theory/chords'
import { tuningById } from './theory/tunings'

/**
 * Chord shapes kept in Chords: favourites (F on any shape) and custom shapes
 * (saved from the builder). Kept in this browser and in backups.
 */

/** Everything on the shelf, in order. Undefined while loading. */
export function useShelf(): Shelved[] | undefined {
  return useLiveQuery(() => db.shelf.orderBy('order').toArray(), [])
}

type NewShape = Omit<Shelved, 'id' | 'order' | 'createdAt'>

/** Keep a shape at the top of its list. Returns its id. */
export async function addShape(item: NewShape, now = Date.now()): Promise<number> {
  return db.transaction('rw', db.shelf, async () => {
    const first = await db.shelf.orderBy('order').first()
    return db.shelf.add({ ...item, order: (first?.order ?? 0) - 1, createdAt: now })
  })
}

/** Take a shape off. Returns it, so it can be put back (Undo). */
export async function removeShape(id: number): Promise<Shelved | undefined> {
  return db.transaction('rw', db.shelf, async () => {
    const s = await db.shelf.get(id)
    await db.shelf.delete(id)
    return s
  })
}

export async function restoreShape(s: Shelved) {
  await db.shelf.put(s)
}

/** The shelf entry for this exact shape, if it's there. */
export const findShape = (items: Shelved[] | undefined, kind: Shelved['kind'], chord: string, frets: number[], tuning: string) =>
  items?.find((s) => s.kind === kind && s.chord === chord && s.tuning === tuning && s.frets.join() === frets.join())

/** The line under the name: the frets, and the tuning when it isn't standard. */
export function shelfSub(s: Shelved): string {
  const t = tuningById(s.tuning)
  const frets = s.frets.map((f) => (f < 0 ? 'x' : f > 9 ? `(${f})` : String(f))).join('')
  return `${frets}${t && t.id !== 'standard' ? ` · ${t.name.toLowerCase()}` : ''}`
}

/** What the shape is called: its saved name, else the chord's. */
export function shelfTitle(s: Shelved): string {
  const c = chordFromId(s.chord)
  return s.title || (c ? chordName(c) : 'Chord')
}
