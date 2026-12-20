import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db, type ChordType, type Saved, type Shelved } from './db'
import { readLocal, writeLocal } from './local'
import { chordFromId, setCustomQualities, type Quality } from './theory/chords'
import { setUserShapes, voicingsFor } from './theory/library'
import { tuningById } from './theory/tunings'

/**
 * Chords you made in the builder: new chord types, and your own shapes (your custom
 * and favourite shapes, and every chord shape in your notebook). Both are handed to the theory code so the whole app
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

function register(types: ChordType[] | undefined, saved: Saved[] | undefined, shelf: Shelved[] | undefined) {
  if (types) setCustomQualities([...types].sort((a, b) => a.createdAt - b.createdAt).map(toQuality))
  if (saved && shelf)
    setUserShapes([
      // Custom shapes first, so they come before the others in the list of shapes.
      ...[...shelf].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'custom' ? -1 : 1)).map((s) => ({ chord: s.chord, tuning: s.tuning, frets: s.frets })),
      ...saved.filter((s) => s.kind === 'chord' && s.chord && s.frets).map((s) => ({ chord: s.chord!, tuning: s.tuning ?? 'standard', frets: s.frets! })),
    ])
}

const MOVED = 'customs-moved'

/**
 * Shapes saved from the builder used to go into the notebook; now they live in Chords › Custom.
 * Moves notebook chord shapes the library doesn't have itself (or that use a chord type of yours)
 * over to Custom. Runs once, and again after restoring an older backup.
 */
export async function moveCustomsOut(force = false) {
  if (!force && readLocal(MOVED, false)) return
  const [types, saved, shelf] = await Promise.all([db.chordTypes.toArray(), db.saved.toArray(), db.shelf.toArray()])
  register(types, [], [])
  const custom = saved.filter((s) => {
    if (s.kind !== 'chord' || !s.chord || !s.frets) return false
    const chord = chordFromId(s.chord)
    if (!chord) return false
    if (chord.quality.custom) return true
    const tuning = tuningById(s.tuning ?? 'standard')
    return !!tuning && !voicingsFor(chord, tuning).some((v) => v.frets.join() === s.frets!.join())
  })
  if (custom.length) {
    await db.transaction('rw', db.saved, db.shelf, async () => {
      const first = shelf.reduce((m, x) => Math.min(m, x.order), 0)
      const keep = custom.filter((s) => !shelf.some((x) => x.kind === 'custom' && x.chord === s.chord && x.tuning === (s.tuning ?? 'standard') && x.frets.join() === s.frets!.join()))
      await db.shelf.bulkAdd(keep.map((s, i) => ({ kind: 'custom' as const, chord: s.chord!, frets: s.frets!, tuning: s.tuning ?? 'standard', title: s.title ?? '', order: first - keep.length + i, createdAt: s.createdAt })))
      await db.saved.bulkDelete(custom.map((s) => s.id!))
    })
  }
  writeLocal(MOVED, true)
}

/** Before the first screen draws: so a chord of yours you were looking at opens straight back. */
export async function loadUserChords() {
  try {
    await moveCustomsOut()
    const [types, saved, shelf] = await Promise.all([db.chordTypes.toArray(), db.saved.toArray(), db.shelf.toArray()])
    register(types, saved, shelf)
  } catch {
    // No storage (private window): the app still works without your chords.
  }
}

/**
 * Keeps the theory code up to date as you add and remove chords. Returns your chord types,
 * and a number that changes whenever anything does (for memos that list chords or shapes).
 */
export function useUserChords(saved: Saved[] | undefined, shelf: Shelved[] | undefined): { types: ChordType[]; version: string } {
  const types = useLiveQuery(() => db.chordTypes.toArray(), [])
  const version = useMemo(() => {
    register(types, saved, shelf)
    const shapes = [...(saved ?? []).filter((s) => s.kind === 'chord'), ...(shelf ?? [])].map((s) => `${s.chord}@${s.tuning}@${s.frets?.join()}`)
    return [(types ?? []).map((t) => t.id + t.suffix).join(), shapes.join()].join('|')
  }, [types, saved, shelf])
  return { types: types ?? [], version }
}

/** Keep a new chord type. Returns its id. */
export async function addChordType(t: Omit<ChordType, 'id' | 'createdAt'>, now = Date.now()): Promise<string> {
  const id = `my${now.toString(36)}`
  const type: ChordType = { ...t, id, createdAt: now }
  await db.chordTypes.put(type)
  // Register at once, so the chord can be named and saved straight away.
  register(await db.chordTypes.toArray(), undefined, undefined)
  return id
}

/** How many saved things use a chord type (shapes in the notebook or Chords, and your own progressions by name). */
export function typeUses(id: string, suffix: string, saved: Saved[] | undefined, shelf: Shelved[] | undefined = []): number {
  const word = new RegExp(`[A-G][#♯b♭]?${suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s,/|])`)
  const usesType = (chord?: string) => chord?.split(':')[1]?.split('/')[0] === id
  return (saved ?? []).filter((s) => (s.kind === 'chord' && usesType(s.chord)) || (s.kind === 'own' && (s.items ? s.items.some((it) => usesType(it.chord)) : word.test(s.chords ?? '')))).length + (shelf ?? []).filter((s) => usesType(s.chord)).length
}

export async function removeChordType(id: string): Promise<ChordType | undefined> {
  const t = await db.chordTypes.get(id)
  await db.chordTypes.delete(id)
  return t
}

export async function restoreChordType(t: ChordType) {
  await db.chordTypes.put(t)
}
