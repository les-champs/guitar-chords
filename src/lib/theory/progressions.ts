import { LIBRARY } from '../../data/progressions'
import { chordName, findQuality, makeChord, parseChord, withBass, type Chord } from './chords'
import { easyShape } from './library'
import { MAJOR_ROOT_NAMES, MINOR_ROOT_NAMES, mod12, spell } from './notes'
import type { Voicing } from './voicings'

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

export interface Numeral {
  /** 0 = I … 6 = VII */
  degree: number
  /** -1 for ♭, +1 for ♯ */
  shift: number
  quality: string
  /** A slash chord's bass, as a step of the key's scale (0 = 1st … 6 = 7th). */
  bass?: { degree: number; shift: number }
}

/** What follows a lower-case (minor) numeral. */
const MINOR_SUFFIX: Record<string, string> = { '': 'm', '7': 'm7', '6': 'm6', '9': 'm9', '11': 'm11', '13': 'm13', maj7: 'mMaj7', add9: 'madd9', '°': 'dim', '°7': 'dim7', ø: 'm7b5', ø7: 'm7b5', '7b5': 'm7b5' }
/** Symbols that only numerals use. */
const SYMBOL_SUFFIX: Record<string, string> = { '': 'maj', '°': 'dim', '°7': 'dim7', ø: 'm7b5', ø7: 'm7b5', '+': 'aug', '+7': 'aug7' }

/** Read "bVII", "ii7", "Imaj7", "vii°", "V/7" (G/B in C), "i/b7". */
export function parseNumeral(text: string): Numeral {
  const m = /^([b#♭♯]?)(vii|vi|v|iv|iii|ii|i|VII|VI|V|IV|III|II|I)([^/]*)(?:\/([b#♭♯]?)([1-7]))?$/.exec(text.trim())
  if (!m) throw new Error(`Not a numeral: ${text}`)
  const [, acc, roman, suffix, bassAcc, bassDeg] = m
  const degree = ROMAN.indexOf(roman.toUpperCase())
  const minor = roman === roman.toLowerCase()
  const q = minor ? MINOR_SUFFIX[suffix] : (SYMBOL_SUFFIX[suffix] ?? findQuality(suffix)?.id)
  if (!q) throw new Error(`Unknown chord in numeral: ${text}`)
  const shift = (a: string) => (a === 'b' || a === '♭' ? -1 : a === '#' || a === '♯' ? 1 : 0)
  const out: Numeral = { degree, shift: shift(acc), quality: q }
  if (bassDeg) out.bass = { degree: Number(bassDeg) - 1, shift: shift(bassAcc) }
  return out
}

/** How a key is written: major keys as "Bb", minor keys as "F#m". */
export function keyName(pc: number, minor = false): string {
  return minor ? MINOR_ROOT_NAMES[mod12(pc)] + 'm' : MAJOR_ROOT_NAMES[mod12(pc)]
}

// ── The library: the Progressions screen is gone, but the old notebook's entries point into it ──

/** One progression you can play: a library entry, or one of its variations. */
export interface Progression {
  /** "pop", or "pop~walk" for a variation. */
  id: string
  /** The entry's name, plus the variation's: "Pop four · Walking bass". */
  name: string
  /** Bars: "I", or "ii7,V7" for two chords in one bar. */
  numerals: string[]
  minor?: boolean
}

const bars = (n: string) => n.trim().split(/\s+/)
const sig = (numerals: string[]) => numerals.join(' ')

/** Every chord in a bar, then every bar. */
const mapNumerals = (numerals: string[], f: (t: string, next: string) => string | null): string[] | null => {
  const flat = numerals.flatMap((b) => b.split(','))
  let i = 0
  const out: string[] = []
  for (const b of numerals) {
    const parts: string[] = []
    for (const t of b.split(',')) {
      const r = f(t, flat[(i + 1) % flat.length])
      if (r == null) return null
      parts.push(r)
      i++
    }
    out.push(parts.join(','))
  }
  return out
}

const nkey = (t: string) => {
  const n = parseNumeral(t)
  return n.bass ? null : `${n.shift}:${n.degree}:${n.quality}`
}

// Each chord of the major key → the same step in the parallel minor key.
const TO_MINOR: Record<string, string> = {
  '0:0:maj': 'i', '0:1:m': 'ii°', '0:2:m': 'bIII', '0:3:maj': 'iv', '0:4:maj': 'V', '0:5:m': 'bVI', '0:6:dim': 'bVII',
  '0:0:maj7': 'i7', '0:1:m7': 'iiø', '0:2:m7': 'bIIImaj7', '0:3:maj7': 'iv7', '0:4:7': 'V7', '0:5:m7': 'bVImaj7', '0:6:m7b5': 'bVII7',
}
// Plain triads → the seventh chord the key gives them.
const SEVENTHS_MAJOR: Record<string, string> = { '0:0:maj': 'Imaj7', '0:1:m': 'ii7', '0:2:m': 'iii7', '0:3:maj': 'IVmaj7', '0:4:maj': 'V7', '0:5:m': 'vi7', '0:6:dim': 'viiø' }
const SEVENTHS_MINOR: Record<string, string> = { '0:0:m': 'i7', '0:1:dim': 'iiø', '-1:2:maj': 'bIIImaj7', '0:3:m': 'iv7', '0:4:m': 'v7', '0:4:maj': 'V7', '-1:5:maj': 'bVImaj7', '-1:6:maj': 'bVII7' }

/** The parallel-minor version: I→i, IV→iv, vi→♭VI … V stays major when it goes home, else turns minor. */
function minorOf(numerals: string[]): string[] | null {
  return mapNumerals(numerals, (t, next) => {
    const k = nkey(t)
    const r = k ? TO_MINOR[k] : undefined
    if (!r) return null
    if (r === 'V') return parseNumeral(next).degree === 0 ? 'V' : 'v'
    return r
  })
}

const seventhsOf = (numerals: string[], minor?: boolean) => mapNumerals(numerals, (t) => (minor ? SEVENTHS_MINOR : SEVENTHS_MAJOR)[nkey(t) ?? ''] ?? null)

function build(): Progression[] {
  const all: Progression[] = []
  const seen = new Set<string>()
  const add = (p: Progression) => {
    all.push(p)
    seen.add(sig(p.numerals))
  }
  for (const e of LIBRARY) {
    add({ id: e.id, name: e.name, numerals: bars(e.n), minor: e.minor })
    for (const v of e.vars ?? []) add({ id: `${e.id}~${v.id}`, name: `${e.name} · ${v.name}`, numerals: bars(v.n), minor: v.minor })
  }
  // Versions worked out from each entry, unless another one already is that version.
  for (const e of LIBRARY) {
    const base = bars(e.n)
    const auto = (id: string, name: string, numerals: string[] | null, minor?: boolean) => {
      if (numerals && !seen.has(sig(numerals))) add({ id: `${e.id}~${id}`, name: `${e.name} · ${name}`, numerals, minor })
    }
    if (!e.minor) auto('auto-minor', 'Minor version', minorOf(base), true)
    auto('auto-sevenths', 'With sevenths', seventhsOf(base, e.minor), e.minor)
  }
  return all
}

/** Every progression the old notebook could hold: each library entry, then its variations. */
export const PROGRESSIONS: readonly Progression[] = build()
const byId = new Map(PROGRESSIONS.map((p) => [p.id, p]))

export function progressionById(id: string): Progression | undefined {
  return byId.get(id)
}

// ── Bars and chords ──

/** One chord in time: which bar, starting on which beat (from 0), for how many beats. */
export interface Slot {
  numeral: string
  bar: number
  start: number
  beats: number
}

export const BEATS_PER_BAR = 4

/** The chords in time order. A bar with two chords gives each two beats. */
export function slotsOf(p: { numerals: string[] }): Slot[] {
  const out: Slot[] = []
  p.numerals.forEach((b, bar) => {
    const parts = b.split(',')
    const beats = BEATS_PER_BAR / parts.length
    parts.forEach((numeral, i) => out.push({ numeral, bar, start: bar * BEATS_PER_BAR + i * beats, beats }))
  })
  return out
}

/** A numeral's chord in a key, spelled the way that key spells it. */
export function chordOf(text: string, key: number, minor?: boolean): Chord {
  const tonic = minor ? MINOR_ROOT_NAMES[mod12(key)] : MAJOR_ROOT_NAMES[mod12(key)]
  const n = parseNumeral(text)
  const name = (degree: number, shift: number) => {
    const semis = MAJOR_SCALE[degree] + shift
    const s = spell(tonic, semis, degree + 1)
    // Never write double sharps or flats: respell from the other side.
    return { pc: mod12(key + semis), name: /##|bb/.test(s) ? MAJOR_ROOT_NAMES[mod12(key + semis)] : s }
  }
  const root = name(n.degree, n.shift)
  const c = makeChord(root.pc, n.quality, root.name)
  if (!n.bass) return c
  const b = name(n.bass.degree, n.bass.shift)
  return withBass(c, b.pc, b.name)
}

/** The progression's chords in a key, one per slot. */
export function chordsIn(prog: { numerals: string[]; minor?: boolean }, key: number): Chord[] {
  return slotsOf(prog).map((s) => chordOf(s.numeral, key, prog.minor))
}

/** Each distinct chord once, in order of first appearance. */
export function uniqueChords(chords: Chord[]): Chord[] {
  const seen = new Set<string>()
  return chords.filter((c) => {
    const k = chordName(c)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

export interface Fingering {
  /** 0 = no capo. */
  capo: number
  /** The shapes you hold, one per slot (they sound `capo` semitones higher). */
  shapes: Chord[]
  voicings: Voicing[]
  /** Lower is easier. */
  effort: number
}

/**
 * A full barre costs extra on top of the shape's difficulty; a finger across just two
 * or three strings (Dm7's xx0211) only a little.
 */
const barreCost = (v: Voicing) => (!v.barre ? 0 : v.barre.to - v.barre.from >= 3 ? 3 : 1)
const effortOf = (v: Voicing | undefined) => (v ? v.difficulty + barreCost(v) : 99)

/**
 * Ways to play a progression in a key: with no capo, and with a capo that lets
 * you use easier shapes. Best first.
 */
export function fingerings(prog: { numerals: string[]; minor?: boolean }, key: number, maxCapo = 7): Fingering[] {
  return fingeringsWith((capo) => chordsIn(prog, key - capo), maxCapo)
}

/** The same, for any chords: `shapesAt(capo)` gives the shapes to hold with that capo on. */
export function fingeringsWith(shapesAt: (capo: number) => Chord[], maxCapo = 7): Fingering[] {
  const out: Fingering[] = []
  for (let capo = 0; capo <= maxCapo; capo++) {
    const shapes = shapesAt(capo)
    const uniq = uniqueChords(shapes)
    const easy = new Map(uniq.map((c) => [chordName(c), easyShape(c)]))
    const voicings = shapes.map((c) => easy.get(chordName(c))!)
    if (voicings.some((v) => !v)) continue
    // Each distinct chord counts once; each capo fret costs something, so it's only used when it saves real work.
    const effort = uniq.reduce((n, c) => n + effortOf(easy.get(chordName(c))), 0) / uniq.length + capo * 0.6
    out.push({ capo, shapes, voicings, effort })
  }
  return out.sort((a, b) => a.effort - b.effort)
}

function splitTokens(q: string): string[] {
  return q
    .replace(/[|,]/g, ' ')
    .replace(/\s[–—-]\s/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

/** Chords typed in a row ("C G Am F"), or null if the text isn't all chord names. */
export function parseChordList(q: string): Chord[] | null {
  const toks = splitTokens(q)
  if (toks.length < 2) return null
  const out = toks.map((t) => parseChord(t))
  return out.every(Boolean) ? (out as Chord[]) : null
}
