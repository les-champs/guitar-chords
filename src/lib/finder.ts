import type { Shelved, Song } from './db'
import { shapesFor, type Hand } from './hand'
import { shelfTitle } from './shelf'
import { chordFromId, chordId, chordName, makeChord, QUALITIES, type Chord } from './theory/chords'
import { fitsKey, rootsInKey, spellIn, type Key } from './theory/key'
import { voicingFrom, voicingsFor } from './theory/library'
import { nativeShapes, slashChords } from './theory/native'
import { tuningById, type Tuning } from './theory/tunings'
import type { Voicing } from './theory/voicings'

/**
 * Finding a chord beside a song: a root, then a chord on it, in the
 * tuning you're in. What the shapes on show are: every shape of the chord in hand, one
 * of every chord on its root, or the ones you've saved.
 */
export type FinderMode = 'chord' | 'root' | 'saved'

/** Modes kept by earlier versions (they were tabs), read as what's closest now. */
const OLD_MODES: Record<string, FinderMode> = { favs: 'saved', custom: 'saved' }

export function readMode(mode: unknown): FinderMode {
  if (mode === 'chord' || mode === 'root' || mode === 'saved') return mode
  return OLD_MODES[String(mode)] ?? 'root'
}

export interface FoundShape {
  chord: Chord
  tuning: Tuning
  voicing: Voicing
  /** Saved shapes: the entry it comes from. */
  saved?: Shelved
}

export interface ShapeGroup {
  id: string
  /** All one chord (saved shapes are a mix). */
  chord?: Chord
  label?: string
  /** Sits outside the song's key. */
  outside?: boolean
  shapes: FoundShape[]
  /** How many more this chord has. */
  more: number
}

/** Shapes shown of each chord when all of a root's chords are listed. */
export const FEW = 1

/**
 * Every chord on a root, the likeliest first: the key's own, then the ones this tuning is good for,
 * then the rest; in each, those that fit the key before those that don't, and slash chords last.
 */
export function chordsOn(root: number, tuning: Tuning, key: Key): Chord[] {
  const own = chordId(rootsInKey(key).find((r) => r.chord.root === root)!.chord)
  const native = nativeShapes(tuning).flatMap((s) => (s.chord.root === root ? [s.chord] : []))
  const nativeIds = new Set(native.map(chordId))
  const slash = slashChords(tuning).filter((c) => c.root === root)
  const all = new Map([...native, ...QUALITIES.map((q) => makeChord(root, q.id)), ...slash].map((c) => [chordId(c), spellIn(c, key)]))
  const place = (c: Chord) => {
    if (chordId(c) === own) return 0
    const fits = fitsKey(c, key)
    // A tuning's odder finds (A/D♯) don't come before everyday chords.
    if (nativeIds.has(chordId(c)) && (fits || !c.bass)) return fits ? 1 : 2
    return fits ? 3 : 4
  }
  return [...all.values()].sort((a, b) => place(a) - place(b) || +!!a.bass - +!!b.bass || QUALITIES.indexOf(a.quality) - QUALITIES.indexOf(b.quality) || (a.bass?.pc ?? -1) - (b.bass?.pc ?? -1))
}

interface From {
  chord: Chord
  tuning: Tuning
  key: Key
  song: Song | undefined
  shelf: Shelved[] | undefined
}

/** The shapes to show. */
export function shapeGroups(mode: FinderMode, { chord, tuning, key, song, shelf }: From): ShapeGroup[] {
  if (mode === 'saved') {
    const kinds = [
      { kind: 'fav', label: 'Favorites' },
      { kind: 'custom', label: 'Custom' },
    ]
    return kinds.flatMap(({ kind, label }) => {
      const shapes = (shelf ?? []).flatMap((s): FoundShape[] => {
        const c = chordFromId(s.chord)
        const t = tuningById(s.tuning)
        return s.kind === kind && c && t ? [{ chord: c, tuning: t, voicing: voicingFrom(s.frets), saved: s }] : []
      })
      return shapes.length ? [{ id: kind, label, shapes, more: 0 }] : []
    })
  }
  const group = (c: Chord, limit = Infinity): ShapeGroup => {
    const all = shapesFor(c, tuning, song, shelf)
    return { id: chordId(c), chord: c, outside: !fitsKey(c, key), shapes: all.slice(0, limit).map((voicing) => ({ chord: c, tuning, voicing })), more: Math.max(0, all.length - limit) }
  }
  const list = mode === 'chord' ? [group(chord)] : chordsOn(chord.root, tuning, key).map((c) => group(c, FEW))
  return list.filter((g) => g.shapes.length)
}

const isHand = (s: FoundShape, hand: Hand) => chordId(s.chord) === chordId(hand.chord) && s.tuning.id === hand.tuning.id && s.voicing.frets.join() === hand.frets.join()

/** What a shape is called when it's among others: its saved name, else its chord's. */
export const foundName = (s: FoundShape) => (s.saved ? shelfTitle(s.saved) : chordName(s.chord))

/**
 * The same groups with the shape in hand among them: one further down its chord's list than the few on
 * show takes the last place, and one the list doesn't have (from another song, say) goes at the end.
 */
export function withHand(groups: ShapeGroup[], mode: FinderMode, hand: Hand | null): ShapeGroup[] {
  if (!hand || mode === 'saved') return groups
  return groups.map((g) => {
    if (g.id !== chordId(hand.chord) || g.shapes.some((s) => isHand(s, hand))) return g
    const mine: FoundShape = { chord: hand.chord, tuning: hand.tuning, voicing: voicingFrom(hand.frets) }
    return { ...g, shapes: [...(mode === 'root' ? g.shapes.slice(0, FEW - 1) : g.shapes), mine] }
  })
}

/** Where the shape in hand is: [group, shape], or null when it isn't on show. */
export function findHand(groups: ShapeGroup[], hand: Hand | null): [number, number] | null {
  if (!hand) return null
  for (let g = 0; g < groups.length; g++) {
    const i = groups[g].shapes.findIndex((s) => isHand(s, hand))
    if (i >= 0) return [g, i]
  }
  return null
}

/** The next or previous shape on show, from the one in hand; round again at the ends. */
export function stepShape(groups: ShapeGroup[], hand: Hand | null, dir: 1 | -1): FoundShape | undefined {
  const all = groups.flatMap((g) => g.shapes)
  const at = findHand(groups, hand)
  if (!at) return all[0]
  const i = groups.slice(0, at[0]).reduce((n, g) => n + g.shapes.length, 0) + at[1]
  return all[(i + dir + all.length) % all.length]
}

/** The next or previous root, in the key's order, as the key plays it. */
export function stepRoot(key: Key, chord: Chord, dir: 1 | -1): Chord {
  const roots = rootsInKey(key)
  const i = roots.findIndex((r) => r.chord.root === chord.root)
  return roots[(i + dir + roots.length) % roots.length].chord
}

/**
 * Work out a tuning's shapes ahead of time, a chord at a time between other things, starting with the
 * root you're on: so going to another root is instant. Returns a stop.
 */
export function warmUp(tuning: Tuning, root: number): () => void {
  const todo = Array.from({ length: 12 }, (_, i) => (root + i * 7) % 12).flatMap((r) => QUALITIES.map((q) => makeChord(r, q.id)))
  let timer = 0
  const next = () => {
    const chord = todo.shift()
    if (!chord) return
    voicingsFor(chord, tuning)
    timer = window.setTimeout(next, 8)
  }
  timer = window.setTimeout(next, 400)
  return () => window.clearTimeout(timer)
}
