import { LIBRARY, PROGRESSION_GROUPS, type ProgressionEntry, type VariationDef } from '../../data/progressions'
import { chordId, chordName, findQuality, makeChord, parseChord, quality, withBass, withoutBass, type Chord } from './chords'
import { voicingsFor } from './library'
import { MAJOR_ROOT_NAMES, MINOR_ROOT_NAMES, mod12, spell } from './notes'
import { STANDARD, type Tuning } from './tunings'
import type { Voicing } from './voicings'

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh']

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

// ── The library as playable progressions ──

/** One progression you can play: a library entry, or one of its variations. */
export interface Progression {
  /** "pop", or "pop~walk" for a variation. */
  id: string
  /** The entry's name, plus the variation's: "Pop four · Walking bass". */
  name: string
  /** Bars: "I", or "ii7,V7" for two chords in one bar. */
  numerals: string[]
  minor?: boolean
  feel: string
  songs: string[]
  entry: ProgressionEntry
  /** Missing for the entry itself. */
  variation?: VariationDef & { auto?: boolean }
}

/** A version of an entry that's really another entry (Three-chord trick → minor → Minor three). */
export interface Twin {
  label: string
  id: string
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
// And back, for spotting a minor entry's major twin.
const TO_MAJOR: Record<string, string> = {
  '0:0:m': 'I', '0:1:dim': 'ii', '-1:2:maj': 'iii', '0:3:m': 'IV', '0:4:maj': 'V', '0:4:m': 'V', '-1:5:maj': 'vi', '-1:6:maj': 'vii°',
  '0:0:m7': 'Imaj7', '0:1:m7b5': 'ii7', '-1:2:maj7': 'iii7', '0:3:m7': 'IVmaj7', '0:4:7': 'V7', '-1:5:maj7': 'vi7',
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

const majorOf = (numerals: string[]) => mapNumerals(numerals, (t) => TO_MAJOR[nkey(t) ?? ''] ?? null)
const seventhsOf = (numerals: string[], minor?: boolean) => mapNumerals(numerals, (t) => (minor ? SEVENTHS_MINOR : SEVENTHS_MAJOR)[nkey(t) ?? ''] ?? null)

function build(): { all: Progression[]; twins: Map<string, Twin[]> } {
  const all: Progression[] = []
  const bySig = new Map<string, Progression>()
  const add = (p: Progression) => {
    all.push(p)
    if (!bySig.has(sig(p.numerals))) bySig.set(sig(p.numerals), p)
  }
  for (const e of LIBRARY) {
    add({ id: e.id, name: e.name, numerals: bars(e.n), minor: e.minor, feel: e.about, songs: e.songs ?? [], entry: e })
    for (const v of e.vars ?? []) add({ id: `${e.id}~${v.id}`, name: `${e.name} · ${v.name}`, numerals: bars(v.n), minor: v.minor, feel: v.about, songs: v.songs ?? [], entry: e, variation: v })
  }
  // Versions worked out from each entry: added when new, linked when another entry already is that version.
  const twins = new Map<string, Twin[]>()
  for (const e of LIBRARY) {
    const base = bars(e.n)
    const links: Twin[] = []
    const auto = (id: string, name: string, numerals: string[] | null, minor: boolean | undefined, about: string) => {
      if (!numerals) return
      const same = bySig.get(sig(numerals))
      if (same) {
        if (same.entry.id !== e.id) links.push({ label: name, id: same.id })
        return
      }
      const v = { id, name, n: numerals.join(' '), minor, about, auto: true }
      add({ id: `${e.id}~${id}`, name: `${e.name} · ${name}`, numerals, minor, feel: about, songs: [], entry: e, variation: v })
    }
    if (!e.minor) auto('auto-minor', 'Minor version', minorOf(base), true, 'Worked out from the original: the same moves in the minor key on the same home note. ♭III, ♭VI and ♭VII are the minor key’s own chords; V stays major where it leads home.')
    else {
      const major = majorOf(base)
      const same = major && bySig.get(sig(major))
      if (same && same.entry.id !== e.id) links.push({ label: 'Major version', id: same.id })
    }
    auto('auto-sevenths', 'With sevenths', seventhsOf(base, e.minor), e.minor, 'Worked out from the original: each chord gets the seventh the key gives it, for a softer, jazzier sound.')
    if (links.length) twins.set(e.id, links)
  }
  return { all, twins }
}

const built = build()

/** Every playable progression: each library entry, then its variations. */
export const PROGRESSIONS: readonly Progression[] = built.all
const byId = new Map(PROGRESSIONS.map((p) => [p.id, p]))

export function progressionById(id: string): Progression | undefined {
  return byId.get(id)
}

/** An entry's variations, its own and worked out. */
export const variationsOf = (entryId: string): Progression[] => PROGRESSIONS.filter((p) => p.entry.id === entryId && p.variation)

/** Versions of an entry that are other entries. */
export const twinsOf = (entryId: string): Twin[] => built.twins.get(entryId) ?? []

export const groupLabel = (id: string) => PROGRESSION_GROUPS.find((g) => g.id === id)?.label ?? id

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

/** The numerals as written for reading: bars split by spaces, a shared bar as "ii7 V7" in brackets. */
export const numeralsText = (p: { numerals: string[] }, sep = ' – ') => p.numerals.map((b) => (b.includes(',') ? `(${b.split(',').join(' ')})` : b)).join(sep)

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

/** Whether you know a chord: a slash chord counts as its plain chord (C/G as C). */
export const knows = (known: Set<string>, c: Chord) => known.has(chordName(withoutBass(c)))

export interface Fingering {
  /** 0 = no capo. */
  capo: number
  /** The shapes you hold, one per slot (they sound `capo` semitones higher). */
  shapes: Chord[]
  voicings: Voicing[]
  /** Lower is easier. */
  effort: number
  /** The tuning each shape is played in, when not all standard (your own shapes keep the tuning you built them in). */
  tunings?: Tuning[]
}

const easyCache = new Map<string, Voicing | undefined>()

/** The easiest shape for a chord in standard tuning (the chart shape where there is one). */
export function easyShape(c: Chord): Voicing | undefined {
  const id = chordId(c)
  if (!easyCache.has(id)) easyCache.set(id, voicingsFor(c, STANDARD, 4)[0])
  return easyCache.get(id)
}

/**
 * A barre is the wall most beginners hit, so it costs extra on top of the shape's difficulty;
 * a finger across just two or three strings (Dm7's xx0211) only a little.
 */
const barreCost = (v: Voicing) => (!v.barre ? 0 : v.barre.to - v.barre.from >= 3 ? 3 : 1)
const effortOf = (v: Voicing | undefined, known?: Set<string>, c?: Chord) => (v ? v.difficulty + barreCost(v) : 99) - (known && c && knows(known, c) ? 1.5 : 0)

/**
 * Ways to play a progression in a key: with no capo, and with a capo that lets
 * you use easier shapes. Best first. Chords you already know count as easier.
 */
export function fingerings(prog: { numerals: string[]; minor?: boolean }, key: number, known?: Set<string>, maxCapo = 7): Fingering[] {
  return fingeringsWith((capo) => chordsIn(prog, key - capo), known, maxCapo)
}

/** The same, for any chords: `shapesAt(capo)` gives the shapes to hold with that capo on. */
export function fingeringsWith(shapesAt: (capo: number) => Chord[], known?: Set<string>, maxCapo = 7): Fingering[] {
  const out: Fingering[] = []
  for (let capo = 0; capo <= maxCapo; capo++) {
    const shapes = shapesAt(capo)
    const uniq = uniqueChords(shapes)
    const easy = new Map(uniq.map((c) => [chordName(c), easyShape(c)]))
    const voicings = shapes.map((c) => easy.get(chordName(c))!)
    if (voicings.some((v) => !v)) continue
    // Each distinct chord counts once; each capo fret costs something, so it's only used when it saves real work.
    const effort = uniq.reduce((n, c) => n + effortOf(easy.get(chordName(c)), known, c), 0) / uniq.length + capo * 0.6
    out.push({ capo, shapes, voicings, effort })
  }
  return out.sort((a, b) => a.effort - b.effort)
}

/** The keys most songs on guitar are played in, easiest first. */
export const COMMON_KEYS = [7, 0, 2, 9, 4] // G C D A E
export const COMMON_MINOR_KEYS = [9, 4, 2, 7, 11] // Am Em Dm Gm Bm

/** The progressions the daily session draws runs from, simplest first. */
const PRACTICE_ORDER = ['two', 'three', 'pop', 'pop-minor', 'fifties', 'minor-three', 'la-bamba', 'brown-eyed', 'rock-flat7', 'minor-pop', 'andalusian', 'gloria', 'puff', 'canon', 'blues', 'ii-v-i', 'turnaround']

/**
 * The first progression you can play with chords you already know, no capo,
 * in a common key. Used to add a progression run to the daily session.
 */
export function playableWith(known: Set<string>): { prog: string; key: number } | null {
  for (const id of PRACTICE_ORDER) {
    const p = byId.get(id)
    if (!p) continue
    for (const key of p.minor ? COMMON_MINOR_KEYS : COMMON_KEYS) {
      if (uniqueChords(chordsIn(p, key)).every((c) => knows(known, c))) return { prog: p.id, key }
    }
  }
  return null
}

/** What a numeral means, for a tooltip: "ii7: a minor seventh chord on the second step of the key". */
export function numeralHint(text: string): string {
  const n = parseNumeral(text)
  const q = quality(n.quality)
  const step = `${n.shift < 0 ? 'flattened ' : n.shift > 0 ? 'raised ' : ''}${ORDINAL[n.degree]} step`
  const bass = n.bass ? `, with the ${n.bass.shift < 0 ? 'flattened ' : n.bass.shift > 0 ? 'raised ' : ''}${ORDINAL[n.bass.degree]} step in the bass` : ''
  return `${text}: a ${q.name} chord on the ${step} of the key${bass}`
}

/** How many times round a progression run goes, so it lasts at least 8 bars. */
export const passesFor = (bars: number) => Math.max(1, Math.ceil(8 / bars))

// ── Search ──

export interface Hit {
  prog: Progression
  /** Why it matched, when that isn't obvious from the name: a song, or "in G". */
  why?: string
  /** For a search by chords: the key the typed chords are in. */
  key?: number
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/[’'“”".()]/g, '')
    .replace(/[–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Consecutive repeats count once: I I IV → I IV. */
const collapse = <T>(xs: T[]) => xs.filter((x, i) => i === 0 || x !== xs[i - 1])

/** Where `needle` starts in `loop` read round and round (so "IV I V" is in "I V vi IV", from 3), or -1. */
function loopIndex<T>(loop: T[], needle: T[]): number {
  let hay = collapse(loop)
  if (hay.length > 1 && hay[0] === hay[hay.length - 1]) hay = hay.slice(0, -1)
  if (!needle.length || needle.length > hay.length + 1) return -1
  for (let s = 0; s < hay.length; s++) if (needle.every((x, i) => hay[(s + i) % hay.length] === x)) return s
  return -1
}
const inLoop = <T>(loop: T[], needle: T[]) => loopIndex(loop, needle) >= 0

/** Exact: same root, type and bass. Loose: same root and major-or-minor (C matches Cmaj7, Am matches Am7). */
const exactKey = (c: Chord) => `${c.root}:${c.quality.id}:${c.bass?.pc ?? ''}`
const looseKey = (c: Chord) => {
  const tones = c.quality.tones.map(([s]) => s % 12)
  return `${c.root}:${tones.includes(3) && !tones.includes(4) ? 'm' : 'M'}`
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

/** Which progressions, in which key, contain the chords you typed. */
export function identify(chords: Chord[]): Hit[] {
  const exact = collapse(chords.map(exactKey))
  const loose = collapse(chords.map(looseKey))
  const ranked: { hit: Hit; score: number }[] = []
  for (const p of PROGRESSIONS) {
    let best: { key: number; score: number } | null = null
    const keys = p.minor ? [...COMMON_MINOR_KEYS, ...Array.from({ length: 12 }, (_, i) => i)] : [...COMMON_KEYS, ...Array.from({ length: 12 }, (_, i) => i)]
    for (const key of new Set(keys)) {
      const cs = chordsIn(p, key)
      const full = collapse(cs.map(exactKey))
      const at = loopIndex(full, exact)
      const isStrict = at >= 0
      const isLoose = !isStrict && inLoop(cs.map(looseKey), loose)
      if (!isStrict && !isLoose) continue
      // Strict beats loose; matching the whole progression beats a part of it; starting where it starts
      // beats starting midway; entries beat variations.
      const whole = new Set(full).size <= new Set(exact).size
      const score = (isStrict ? 0 : 10) + (whole ? 0 : 4) + (at > 0 ? 0.5 : 0) + (p.variation ? 1 : 0) + (p.variation?.auto ? 1 : 0)
      if (!best || score < best.score) best = { key, score }
    }
    if (best) ranked.push({ hit: { prog: p, key: best.key, why: `in ${keyName(best.key, p.minor)}` }, score: best.score })
  }
  return ranked.sort((a, b) => a.score - b.score || a.hit.prog.numerals.length - b.hit.prog.numerals.length).map((r) => r.hit)
}

/** Numerals typed in a row ("I V vi IV", "ii-V-I"), or null. */
function parseNumeralList(q: string): string[] | null {
  const toks = splitTokens(q.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/–|—|-/g, ' '))
  if (!toks.length) return null
  try {
    toks.forEach((t) => parseNumeral(t))
    return toks
  } catch {
    return null
  }
}

/**
 * Find progressions by name, other name, song, group, numerals ("I V vi IV")
 * or chords ("C G Am F": the progression and its key).
 */
export function searchProgressions(query: string): Hit[] {
  const q = query.trim()
  if (!q) return []
  const chords = parseChordList(q)
  if (chords) return identify(chords)
  const nums = parseNumeralList(q)
  if (nums && nums.length >= 2) {
    // Match the chords' roots and kinds, not the spelling: "ii V I" finds "ii7 V7 Imaj7".
    const kind = (t: string) => {
      const n = parseNumeral(t)
      const tones = quality(n.quality).tones.map(([s]) => s % 12)
      return `${MAJOR_SCALE[n.degree] + n.shift}:${tones.includes(3) && !tones.includes(4) ? 'm' : 'M'}`
    }
    const exact = collapse(nums.map((t) => t))
    const loose = collapse(nums.map(kind))
    // The whole progression matching beats a part of it; same spelling beats same kinds; entries beat variations.
    const hits = PROGRESSIONS.map((p) => {
      const slots = slotsOf(p).map((s) => s.numeral)
      const whole = new Set(slots).size <= new Set(exact).size ? 0 : 2
      const extra = p.variation ? 0.5 : 0
      if (inLoop(slots, exact)) return { prog: p, score: whole + extra }
      if (inLoop(slots.map(kind), loose)) return { prog: p, score: whole + 1 + extra }
      return null
    }).filter((h): h is { prog: Progression; score: number } => h != null)
    return hits.sort((a, b) => a.score - b.score || a.prog.numerals.length - b.prog.numerals.length).map((h) => ({ prog: h.prog }))
  }
  const words = norm(q).split(' ')
  const has = (text: string) => {
    const t = norm(text)
    return words.every((w) => t.includes(w))
  }
  const out: Hit[] = []
  for (const p of PROGRESSIONS) {
    const e = p.entry
    const names = [p.name, ...(p.variation ? [] : (e.aka ?? []))]
    if (names.some(has)) {
      out.push({ prog: p, why: p.variation ? undefined : e.aka?.find(has) })
      continue
    }
    const song = p.songs.find(has)
    if (song) {
      out.push({ prog: p, why: song })
      continue
    }
    if (!p.variation && has(groupLabel(e.group))) out.push({ prog: p })
  }
  return out
}

/** Other entries with the same chords in another order (rotations of the same loop), and the ones an entry points to. */
export function relatedTo(p: Progression): Progression[] {
  const mine = collapse(slotsOf(p).map((s) => s.numeral))
  const rotations = PROGRESSIONS.filter((o) => {
    if (o.entry.id === p.entry.id || o.variation) return false
    const theirs = collapse(slotsOf(o).map((s) => s.numeral))
    return theirs.length === mine.length && theirs.join(' ') !== mine.join(' ') && inLoop(theirs, mine)
  })
  const named = (p.entry.see ?? []).map((id) => byId.get(id)).filter((o): o is Progression => !!o)
  return [...new Map([...rotations, ...named].map((o) => [o.id, o])).values()]
}
