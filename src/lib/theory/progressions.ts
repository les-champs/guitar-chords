import { PROGRESSIONS, type ProgressionDef } from '../../data/progressions'
import { makeChord, type Chord } from './chords'
import { voicingsFor } from './library'
import { MAJOR_ROOT_NAMES, MINOR_ROOT_NAMES, mod12, spell } from './notes'
import { STANDARD } from './tunings'
import type { Voicing } from './voicings'

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

export interface Numeral {
  /** 0 = I … 6 = VII */
  degree: number
  /** -1 for ♭, +1 for ♯ */
  shift: number
  quality: string
}

/** Read "bVII", "ii7", "Imaj7", "vii°". */
export function parseNumeral(text: string): Numeral {
  const m = /^([b#]?)(vii|vi|v|iv|iii|ii|i|VII|VI|V|IV|III|II|I)(.*)$/.exec(text)
  if (!m) throw new Error(`Not a numeral: ${text}`)
  const [, acc, roman, rest] = m
  const degree = ROMAN.indexOf(roman.toUpperCase())
  const minor = roman === roman.toLowerCase()
  const suffix = rest.replace('°', 'dim').replace('ø', 'm7b5')
  const quality =
    suffix === 'dim'
      ? 'dim'
      : suffix === 'm7b5'
        ? 'm7b5'
        : minor
          ? ({ '': 'm', '7': 'm7', '6': 'm6', '9': 'm9' } as Record<string, string>)[suffix]
          : ({ '': 'maj', '7': '7', maj7: 'maj7', '6': '6', '9': '9', sus4: 'sus4', sus2: 'sus2', '5': '5' } as Record<string, string>)[suffix]
  if (!quality) throw new Error(`Unknown chord in numeral: ${text}`)
  return { degree, shift: acc === 'b' ? -1 : acc === '#' ? 1 : 0, quality }
}

/** How a key is written: major keys as "Bb", minor keys as "F#m". */
export function keyName(pc: number, minor = false): string {
  return minor ? MINOR_ROOT_NAMES[mod12(pc)] + 'm' : MAJOR_ROOT_NAMES[mod12(pc)]
}

/** The progression's chords in a key, spelled the way that key spells them. */
export function chordsIn(prog: ProgressionDef, key: number): Chord[] {
  const tonic = prog.minor ? MINOR_ROOT_NAMES[mod12(key)] : MAJOR_ROOT_NAMES[mod12(key)]
  return prog.numerals.map((t) => {
    const n = parseNumeral(t)
    const semis = MAJOR_SCALE[n.degree] + n.shift
    let name = spell(tonic, semis, n.degree + 1)
    // Never write double sharps or flats: respell from the other side.
    if (/##|bb/.test(name)) name = MAJOR_ROOT_NAMES[mod12(key + semis)]
    return makeChord(key + semis, n.quality, name)
  })
}

/** Each distinct chord once, in order of first appearance. */
export function uniqueChords(chords: Chord[]): Chord[] {
  const seen = new Set<string>()
  return chords.filter((c) => {
    const k = c.rootName + c.quality.suffix
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

export interface Fingering {
  /** 0 = no capo. */
  capo: number
  /** The shapes you hold (they sound `capo` semitones higher). */
  shapes: Chord[]
  voicings: Voicing[]
  /** Lower is easier. */
  effort: number
}

/** The easiest shape for a chord in standard tuning (the chart shape where there is one). */
export function easyShape(c: Chord): Voicing | undefined {
  return voicingsFor(c, STANDARD, 4)[0]
}

/** A barre is the wall most beginners hit, so it costs extra on top of the shape's difficulty. */
const effortOf = (v: Voicing | undefined, known?: Set<string>, name?: string) => (v ? v.difficulty + (v.barre ? 3 : 0) : 99) - (known && name && known.has(name) ? 1.5 : 0)

/**
 * Ways to play a progression in a key: with no capo, and with a capo that lets
 * you use easier shapes. Best first. Chords you already know count as easier.
 */
export function fingerings(prog: ProgressionDef, key: number, known?: Set<string>, maxCapo = 7): Fingering[] {
  const out: Fingering[] = []
  for (let capo = 0; capo <= maxCapo; capo++) {
    const shapes = chordsIn(prog, key - capo)
    const uniq = uniqueChords(shapes)
    const voicings = shapes.map((c) => easyShape(c)!)
    if (voicings.some((v) => !v)) continue
    // Each distinct chord counts once; each capo fret costs something, so it's only used when it saves real work.
    const effort = uniq.reduce((n, c) => n + effortOf(easyShape(c), known, c.rootName + c.quality.suffix), 0) / uniq.length + capo * 0.6
    out.push({ capo, shapes, voicings, effort })
  }
  return out.sort((a, b) => a.effort - b.effort)
}

/** The keys most songs on guitar are played in, easiest first. */
export const COMMON_KEYS = [7, 0, 2, 9, 4] // G C D A E
export const COMMON_MINOR_KEYS = [9, 4, 2, 7, 11] // Am Em Dm Gm Bm

export function progressionById(id: string): ProgressionDef | undefined {
  return PROGRESSIONS.find((p) => p.id === id)
}

/**
 * The first progression you can play with chords you already know, no capo,
 * in a common key. Used to add a progression run to the daily session.
 */
export function playableWith(known: Set<string>): { prog: string; key: number } | null {
  for (const p of PROGRESSIONS) {
    for (const key of p.minor ? COMMON_MINOR_KEYS : COMMON_KEYS) {
      if (uniqueChords(chordsIn(p, key)).every((c) => known.has(c.rootName + c.quality.suffix))) return { prog: p.id, key }
    }
  }
  return null
}

/** What the numerals mean, for a tooltip: "V = the fifth chord of the key". */
export function numeralHint(text: string): string {
  const n = parseNumeral(text)
  const ord = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][n.degree]
  return `${n.shift < 0 ? 'Flattened ' : ''}${ord} chord of the key`
}

/** How many times round a progression run goes, so it lasts at least 8 bars. */
export const passesFor = (bars: number) => Math.max(1, Math.ceil(8 / bars))
