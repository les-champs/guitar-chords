import { CURATED, SLASH } from '../../data/voicings'
import { TUNING_SHAPES } from '../../data/tuningShapes'
import { chordId, makeChord, parseChord, QUALITIES, withBass, type Chord } from './chords'
import { readNotes, type Reading } from './identify'
import { mod12 } from './notes'
import { offsetsFrom, STANDARD, TUNINGS, type Tuning } from './tunings'
import { assignFingers, difficulty, parseFrets } from './voicings'

/**
 * The chords a tuning is good for: what its retuned strings give you that standard tuning doesn't.
 * Hand-picked shapes for the tunings with a name, then ones worked out here, which is all there is
 * for a tuning of your own.
 */
export interface NativeShape {
  chord: Chord
  frets: number[]
}

/** The most chords on one root: more for the root the tuning is built on. */
const PER_ROOT = { home: 14, other: 6 }
/** Worked-out shapes harder or stranger than `usual` only fill a list shorter than FEW; past `most` they're left out. */
const COST = { usual: 6, most: 9 }
const FEW = 20
/** The highest fret a worked-out shape starts on: they lean on open strings. */
const MAX_BASE = 7
/** From the home root: itself, IV, V, ii, vi, iii, ♭VII, ♭III, ♭VI, then the rest. */
const ROOT_ORDER = [0, 5, 7, 2, 9, 4, 10, 3, 8, 11, 1, 6]
/** Types that still read well over another bass note (G/B, Am7/G): the rest make names like E7sus4/D. */
const SLASH_TYPES = ['maj', 'm', '7', 'maj7', 'm7', 'add9']

const cache = new Map<string, NativeShape[]>()

/** The tuning's own chords, grouped by root, starting with the root it's built on. */
export function nativeShapes(tuning: Tuning): NativeShape[] {
  const key = tuning.notes.join()
  let list = cache.get(key)
  if (!list) cache.set(key, (list = work(tuning)))
  return list
}

function work(tuning: Tuning): NativeShape[] {
  const home = homeRoot(tuning)
  const all = picked(tuning)
  const have = new Set(all.map((s) => chordId(s.chord)))
  const shapes = new Set(all.map((s) => s.frets.join()))
  const count = new Map<number, number>()
  for (const s of all) count.set(s.chord.root, (count.get(s.chord.root) ?? 0) + 1)
  for (const s of workedOut(tuning)) {
    if (s.cost > COST.usual && all.length >= FEW) break
    const { root } = s.chord
    const n = count.get(root) ?? 0
    if (have.has(chordId(s.chord)) || shapes.has(s.frets.join()) || n >= (root === home ? PER_ROOT.home : PER_ROOT.other)) continue
    have.add(chordId(s.chord))
    count.set(root, n + 1)
    all.push({ chord: s.chord, frets: s.frets })
  }
  const place = (s: NativeShape) => ROOT_ORDER.indexOf(mod12(s.chord.root - home)) * 1000 + (s.chord.bass ? 500 : 0) + QUALITIES.indexOf(s.chord.quality)
  return all.sort((a, b) => place(a) - place(b))
}

/** The usual slash chords (D/F#, G/B …), for tunings that don't have the charts' own shapes for them. */
const usualSlash = SLASH.map(([name]) => parseChord(name)!)
export const slashChords = (tuning: Tuning): Chord[] => (shiftFrom(tuning, STANDARD) == null ? usualSlash : [])

/** The root of the chord the open strings make, or else the lowest string. */
export function homeRoot(tuning: Tuning): number {
  const low = mod12(Math.min(...tuning.notes))
  const open = readNotes([...new Set(tuning.notes.map(mod12))], low)[0]
  // Open G has its 5th at the bottom and is still G; anything vaguer than a plain chord isn't.
  const plain = open && (!open.slash || ['maj', 'm'].includes(open.chord.quality.id))
  return plain ? open.chord.root : low
}

/** How far a tuning is from another when every string is moved by the same amount, else null. */
function shiftFrom(tuning: Tuning, base: Tuning): number | null {
  const [first, ...rest] = offsetsFrom(tuning, base)
  return rest.every((o) => o === first) ? first : null
}

/** The hand-picked shapes. Tunings that are the same but lower or higher share them. */
function picked(tuning: Tuning): NativeShape[] {
  const moved = (name: string, frets: string, shift: number): NativeShape => {
    const c = parseChord(name)
    if (!c) throw new Error(`Bad chord name for a tuning: ${name}`)
    const plain = makeChord(c.root + shift, c.quality.id)
    return { chord: c.bass ? withBass(plain, c.bass.pc + shift) : plain, frets: parseFrets(frets) }
  }
  const standard = shiftFrom(tuning, STANDARD)
  // Standard, or all of it lower: the open chords of the charts, and their slash chords.
  if (standard != null) return [...CURATED.filter(([, frets]) => frets.includes('0')), ...SLASH].map(([name, frets]) => moved(name, frets, standard))
  for (const base of TUNINGS) {
    const shift = TUNING_SHAPES[base.id] ? shiftFrom(tuning, base) : null
    if (shift != null) return TUNING_SHAPES[base.id].map(([name, frets]) => moved(name, frets, shift))
  }
  return []
}

/** Which strings are out of place: moved from standard by something else than most of them. */
function retuned(tuning: Tuning): boolean[] {
  const offsets = offsetsFrom(tuning)
  const times = (o: number) => offsets.filter((x) => x === o).length
  const usual = [...offsets].sort((a, b) => times(b) - times(a) || Math.abs(a) - Math.abs(b))[0]
  return offsets.map((o) => o !== usual)
}

/**
 * Shapes of up to three fingers with a retuned string ringing open among at least two open ones,
 * named by their notes; the easiest and most plainly named first.
 */
function workedOut(tuning: Tuning): (NativeShape & { cost: number })[] {
  const own = retuned(tuning)
  if (!own.includes(true)) return []
  const n = tuning.notes.length
  const names = new Map<number, Reading | null>()
  const best = new Map<string, NativeShape & { cost: number }>()
  const frets = new Array<number>(n).fill(-1)

  const consider = () => {
    let pcs = 0
    let low = Infinity
    for (let s = 0; s < n; s++) {
      if (frets[s] < 0) continue
      const note = tuning.notes[s] + frets[s]
      pcs |= 1 << mod12(note)
      low = Math.min(low, note)
    }
    const k = pcs * 12 + mod12(low)
    let reading = names.get(k)
    if (reading === undefined) names.set(k, (reading = nameFor(pcs, mod12(low))))
    if (!reading) return
    const hand = assignFingers(frets)
    if (!hand || hand.barre) return
    const cost = difficulty(frets, hand) + reading.score * 0.8
    const id = chordId(reading.chord)
    if (cost <= COST.most && cost < (best.get(id)?.cost ?? Infinity)) best.set(id, { chord: reading.chord, frets: frets.slice(), cost })
  }

  /** `open`: strings ringing open; `mine`: one of them is retuned; `atBase`: a finger is on the first fret of the stretch. */
  const walk = (s: number, base: number, fingers: number, open: number, mine: boolean, atBase: boolean) => {
    if (s === n) {
      // Shapes with nothing at `base` come up again further along.
      if (open >= 2 && mine && (atBase || (base === 1 && fingers === 0))) consider()
      return
    }
    // Only the thickest two strings may be left out: the rest ring.
    if (s < 2 && (s === 0 || frets[0] < 0)) {
      frets[s] = -1
      walk(s + 1, base, fingers, open, mine, atBase)
    }
    frets[s] = 0
    walk(s + 1, base, fingers, open + 1, mine || own[s], atBase)
    if (fingers < 3) {
      for (let f = base; f <= base + 3; f++) {
        frets[s] = f
        walk(s + 1, base, fingers + 1, open, mine, atBase || f === base)
      }
    }
    frets[s] = -1
  }
  for (let base = 1; base <= MAX_BASE; base++) walk(0, base, 0, 0, false, false)
  return [...best.values()].sort((a, b) => a.cost - b.cost)
}

/** The plainest name for these notes (a bit for each) over this bass, from the built-in chord types. */
function nameFor(bits: number, bass: number): Reading | null {
  const pcs = Array.from({ length: 12 }, (_, pc) => pc).filter((pc) => bits & (1 << pc))
  const r = readNotes(pcs, bass).find((x) => !x.chord.quality.custom)
  return r && (!r.slash || SLASH_TYPES.includes(r.chord.quality.id)) ? r : null
}
