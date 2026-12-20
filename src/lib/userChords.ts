import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db, type ChordType, type Saved } from './db'
import { setCustomQualities, type Quality } from './theory/chords'
import { setUserShapes } from './theory/library'

/**
 * Chords you made in the builder: new chord types, and your own shapes (every chord
 * shape in your notebook). Both are handed to the theory code so the whole app
 * (Chords, search, your own progressions) treats them like the built-in ones.
 */

const toQuality = (t: ChordType): Quality => ({
  id: t.id,
  suffix: t.suffix,
  name: t.name,
  tones: t.tones,
  optional: t.optional,
  minorish: t.minorish,
  group: 'mine',
  custom: true,
})

function register(types: ChordType[] | undefined, saved: Saved[] | undefined) {
  if (types) setCustomQualities([...types].sort((a, b) => a.createdAt - b.createdAt).map(toQuality))
  if (saved) setUserShapes(saved.filter((s) => s.kind === 'chord' && s.chord && s.frets).map((s) => ({ chord: s.chord!, tuning: s.tuning ?? 'standard', frets: s.frets! })))
}

/** Before the first screen draws: so a chord of yours you were looking at opens straight back. */
export async function loadUserChords() {
  try {
    const [types, saved] = await Promise.all([db.chordTypes.toArray(), db.saved.toArray()])
    register(types, saved)
  } catch {
    // No storage (private window): the app still works without your chords.
  }
}

/**
 * Keeps the theory code up to date as you add and remove chords. Returns your chord types,
 * and a number that changes whenever anything does (for memos that list chords or shapes).
 */
export function useUserChords(saved: Saved[] | undefined): { types: ChordType[]; version: string } {
  const types = useLiveQuery(() => db.chordTypes.toArray(), [])
  const version = useMemo(() => {
    register(types, saved)
    const shapes = (saved ?? []).filter((s) => s.kind === 'chord').map((s) => `${s.chord}@${s.frets?.join()}`)
    return [(types ?? []).map((t) => t.id + t.suffix).join(), shapes.join()].join('|')
  }, [types, saved])
  return { types: types ?? [], version }
}

/** Keep a new chord type. Returns its id. */
export async function addChordType(t: Omit<ChordType, 'id' | 'createdAt'>, now = Date.now()): Promise<string> {
  const id = `my${now.toString(36)}`
  const type: ChordType = { ...t, id, createdAt: now }
  await db.chordTypes.put(type)
  // Register at once, so the chord can be named and saved straight away.
  register(await db.chordTypes.toArray(), undefined)
  return id
}

/** How many notebook entries use a chord type (chord shapes, and your own progressions by name). */
export function typeUses(id: string, suffix: string, saved: Saved[] | undefined): number {
  const word = new RegExp(`[A-G][#♯b♭]?${suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s,/|])`)
  return (saved ?? []).filter((s) => (s.kind === 'chord' && s.chord?.split(':')[1]?.split('/')[0] === id) || (s.kind === 'own' && word.test(s.chords ?? ''))).length
}

export async function removeChordType(id: string): Promise<ChordType | undefined> {
  const t = await db.chordTypes.get(id)
  await db.chordTypes.delete(id)
  return t
}

export async function restoreChordType(t: ChordType) {
  await db.chordTypes.put(t)
}
