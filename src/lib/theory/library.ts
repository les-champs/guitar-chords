import { CURATED, SLASH, type Tier } from '../../data/voicings'
import { chordId, chordName, makeChord, parseChord, QUALITIES, type Chord } from './chords'
import { nativeShapes } from './native'
import { STANDARD, type Tuning } from './tunings'
import { assignFingers, difficulty, generateVoicings, parseFrets, type Voicing } from './voicings'

/** Read a fingering string like "x21333" into fingers, finding any barre (one finger on several strings at one fret). */
export function handFromFingers(frets: number[], fingerStr: string): Pick<Voicing, 'fingers' | 'barre'> {
  const fingers = parseFrets(fingerStr).map((f) => Math.max(0, f))
  let barre: Voicing['barre']
  for (let finger = 1; finger <= 4 && !barre; finger++) {
    const strings = fingers.map((f, s) => (f === finger && frets[s] > 0 ? s : -1)).filter((s) => s >= 0)
    if (strings.length < 2) continue
    const fret = frets[strings[0]]
    if (strings.every((s) => frets[s] === fret)) barre = { fret, from: strings[0], to: strings[strings.length - 1], finger }
  }
  return { fingers, barre }
}

interface CuratedEntry {
  chord: Chord
  voicing: Voicing
  tier: Tier
  rank: number
}

const curated: CuratedEntry[] = CURATED.map(([name, fretStr, tier, fingerStr], rank) => {
  const chord = parseChord(name)
  if (!chord) throw new Error(`Bad chord name in CURATED: ${name}`)
  const frets = parseFrets(fretStr)
  const hand = fingerStr ? handFromFingers(frets, fingerStr) : assignFingers(frets)
  if (!hand) throw new Error(`No fingering for ${name} ${fretStr}`)
  return { chord, tier, rank, voicing: { frets, ...hand, curated: true, difficulty: difficulty(frets, hand) } }
})

/** Hand-picked slash chord shapes: used for progressions, kept out of the library's learning order. */
const slashShapes: CuratedEntry[] = SLASH.map(([name, fretStr, fingerStr], i) => {
  const chord = parseChord(name)
  if (!chord?.bass) throw new Error(`Bad slash chord in SLASH: ${name}`)
  const frets = parseFrets(fretStr)
  const hand = fingerStr ? handFromFingers(frets, fingerStr) : assignFingers(frets)
  if (!hand) throw new Error(`No fingering for ${name} ${fretStr}`)
  return { chord, tier: 3, rank: 500 + i, voicing: { frets, ...hand, curated: true, difficulty: difficulty(frets, hand) } }
})

/** Every hand-picked shape, slash chords included. */
export const curatedEntries = (): readonly CuratedEntry[] => [...curated, ...slashShapes]

const curatedById = new Map<string, CuratedEntry[]>()
for (const e of [...curated, ...slashShapes]) {
  const id = chordId(e.chord)
  curatedById.set(id, [...(curatedById.get(id) ?? []), e])
}

/** Shapes you built or saved, by chord id and tuning id: "9:m7|standard". */
let userShapes = new Map<string, number[][]>()

/** Tell the library about the shapes in your notebook, so Chords lists the ones it wouldn't find itself. */
export function setUserShapes(list: { chord: string; tuning: string; frets: number[] }[]) {
  const next = new Map<string, number[][]>()
  for (const s of list) {
    const k = `${s.chord}|${s.tuning}`
    next.set(k, [...(next.get(k) ?? []), s.frets])
  }
  userShapes = next
}

/** A shape as the library shows it, with fingers worked out (none when no hand could manage it). */
export function voicingFrom(frets: number[], extra: Partial<Voicing> = {}): Voicing {
  const hand = assignFingers(frets) ?? { fingers: frets.map(() => 0) }
  return { frets, ...hand, difficulty: difficulty(frets, hand), ...extra }
}

/** More shapes than any chord has (at most five start on each fret). */
const EVERY = 99
const generated = new Map<string, Voicing[]>()

/** The worked-out shapes, easiest first. Remembered: listing every chord on a root asks for hundreds. */
function generatedFor(chord: Chord, tuning: Tuning): Voicing[] {
  // By notes, not by name: a chord type of your own can be removed and made again differently.
  const key = `${tuning.notes.join()}|${chord.root}:${chord.quality.tones.join()}-${chord.quality.optional?.join() ?? ''}/${chord.bass?.pc ?? ''}`
  let list = generated.get(key)
  if (!list) generated.set(key, (list = generateVoicings(chord, tuning, { limit: EVERY })))
  return list
}

/**
 * Every shape for a chord: the hand-picked ones first (the charts' in standard, the tuning's own in
 * any other), then the rest, easiest first. Shapes of your own that aren't already listed come last.
 */
export function voicingsFor(chord: Chord, tuning: Tuning = STANDARD, limit = EVERY): Voicing[] {
  const id = chordId(chord)
  const picked = isStandard(tuning)
    ? (curatedById.get(id) ?? []).map((e) => e.voicing)
    : nativeShapes(tuning)
        .filter((s) => chordId(s.chord) === id)
        .map((s) => voicingFrom(s.frets))
  const seen = new Set(picked.map((v) => v.frets.join(',')))
  const rest = generatedFor(chord, tuning).filter((v) => !seen.has(v.frets.join(',')))
  const base = [...picked, ...rest].slice(0, Math.max(limit, picked.length))
  for (const v of base) seen.add(v.frets.join(','))
  // Yours go last, so saving one never moves the shapes you were flicking through.
  const mine = (userShapes.get(`${id}|${tuning.id}`) ?? []).filter((f) => !seen.has(f.join(','))).map((f) => voicingFrom(f, { mine: true }))
  return [...base, ...mine]
}

const easyCache = new Map<string, Voicing>()

/** The usual shape for a chord in a tuning (the chart shape where there is one). */
export function easyShape(c: Chord, tuning: Tuning = STANDARD): Voicing | undefined {
  const k = `${chordId(c)}|${tuning.id}`
  const had = easyCache.get(k)
  if (had) return had
  const v = voicingsFor(c, tuning, 4)[0]
  // Nothing found isn't remembered: you may build a shape for it later.
  if (v) easyCache.set(k, v)
  return v
}

export const isStandard = (t: Tuning) => t.notes.every((n, i) => n === STANDARD.notes[i])

export interface LibraryChord {
  chord: Chord
  id: string
  name: string
  /** 1–3 for hand-picked chords (1 = learn first), 4 for everything else. */
  tier: number
  /** Order within the library: most useful first. */
  rank: number
}

/** The chords that have hand-picked shapes, most useful first. */
export function usefulChords(): LibraryChord[] {
  const out = new Map<string, LibraryChord>()
  for (const e of curated) {
    const id = chordId(e.chord)
    if (!out.has(id)) out.set(id, { chord: e.chord, id, name: chordName(e.chord), tier: e.tier, rank: e.rank })
  }
  return [...out.values()]
}

/** All 12 roots × every chord type. Hand-picked chords keep their usefulness rank; the rest follow. */
export function allChords(): LibraryChord[] {
  const useful = new Map(usefulChords().map((c) => [c.id, c]))
  const out: LibraryChord[] = []
  QUALITIES.forEach((q, qi) => {
    for (let root = 0; root < 12; root++) {
      const chord = makeChord(root, q.id)
      const id = chordId(chord)
      out.push(useful.get(id) ?? { chord, id, name: chordName(chord), tier: 4, rank: 1000 + qi * 12 + root })
    }
  })
  return out
}
