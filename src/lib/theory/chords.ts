import { MAJOR_ROOT_NAMES, MINOR_ROOT_NAMES, mod12, parseNote, spell } from './notes'

/** One chord tone: semitones above the root, and which scale degree it is (for spelling). */
export type Tone = [semitones: number, degree: number]

export type Group = 'major' | 'minor' | 'seventh' | 'sus' | 'added' | 'extended' | 'dim-aug' | 'power' | 'mine'

export interface Quality {
  /** Stable id, used in saved data. */
  id: string
  /** What follows the root in the chord name: "" for major, "m7" … */
  suffix: string
  /** Spoken name: "minor seventh". */
  name: string
  tones: Tone[]
  /** Tones a guitar voicing may leave out (usually the 5th). */
  optional?: number[]
  group: Group
  /** Other ways people write it. */
  aliases?: string[]
  /** Uses minor-style root names (G#m, not Abm). */
  minorish?: boolean
  /** A chord type you made yourself in the builder. */
  custom?: boolean
}

const R: Tone = [0, 1]
const m3: Tone = [3, 3]
const M3: Tone = [4, 3]
const P5: Tone = [7, 5]

export const QUALITIES: Quality[] = [
  { id: 'maj', suffix: '', name: 'major', tones: [R, M3, P5], group: 'major', aliases: ['maj', 'M', 'major'] },
  { id: 'm', suffix: 'm', name: 'minor', tones: [R, m3, P5], group: 'minor', aliases: ['min', 'mi', '-', 'minor'], minorish: true },
  { id: '7', suffix: '7', name: 'dominant seventh', tones: [R, M3, P5, [10, 7]], optional: [7], group: 'seventh', aliases: ['dom7', 'seventh'] },
  { id: 'maj7', suffix: 'maj7', name: 'major seventh', tones: [R, M3, P5, [11, 7]], optional: [7], group: 'seventh', aliases: ['M7', 'Δ', 'Δ7', 'ma7'] },
  { id: 'm7', suffix: 'm7', name: 'minor seventh', tones: [R, m3, P5, [10, 7]], optional: [7], group: 'seventh', aliases: ['min7', 'mi7', '-7'], minorish: true },
  { id: '5', suffix: '5', name: 'power chord', tones: [R, P5], group: 'power', aliases: ['power', 'no3'] },
  { id: 'sus2', suffix: 'sus2', name: 'suspended second', tones: [R, [2, 2], P5], group: 'sus' },
  { id: 'sus4', suffix: 'sus4', name: 'suspended fourth', tones: [R, [5, 4], P5], group: 'sus', aliases: ['sus'] },
  { id: '7sus4', suffix: '7sus4', name: 'seventh suspended fourth', tones: [R, [5, 4], P5, [10, 7]], optional: [7], group: 'sus', aliases: ['7sus'] },
  { id: 'add9', suffix: 'add9', name: 'added ninth', tones: [R, M3, P5, [14, 2]], optional: [7], group: 'added', aliases: ['add2', '2'] },
  { id: 'madd9', suffix: 'madd9', name: 'minor added ninth', tones: [R, m3, P5, [14, 2]], optional: [7], group: 'added', aliases: ['m(add9)', 'madd2'], minorish: true },
  { id: '6', suffix: '6', name: 'sixth', tones: [R, M3, P5, [9, 6]], optional: [7], group: 'added', aliases: ['maj6', 'M6'] },
  { id: 'm6', suffix: 'm6', name: 'minor sixth', tones: [R, m3, P5, [9, 6]], optional: [7], group: 'added', aliases: ['min6'], minorish: true },
  { id: '69', suffix: '6/9', name: 'six nine', tones: [R, M3, P5, [9, 6], [14, 2]], optional: [7], group: 'added', aliases: ['69', '6add9'] },
  { id: 'add11', suffix: 'add11', name: 'added eleventh', tones: [R, M3, P5, [17, 4]], optional: [7], group: 'added', aliases: ['add4'] },
  { id: '9', suffix: '9', name: 'dominant ninth', tones: [R, M3, P5, [10, 7], [14, 2]], optional: [7], group: 'extended', aliases: ['dom9'] },
  { id: 'maj9', suffix: 'maj9', name: 'major ninth', tones: [R, M3, P5, [11, 7], [14, 2]], optional: [7], group: 'extended', aliases: ['M9', 'Δ9'] },
  { id: 'm9', suffix: 'm9', name: 'minor ninth', tones: [R, m3, P5, [10, 7], [14, 2]], optional: [7], group: 'extended', aliases: ['min9', '-9'], minorish: true },
  { id: '9sus4', suffix: '9sus4', name: 'ninth suspended fourth', tones: [R, [5, 4], P5, [10, 7], [14, 2]], optional: [7], group: 'extended', aliases: ['9sus'] },
  { id: '11', suffix: '11', name: 'eleventh', tones: [R, P5, [10, 7], [14, 2], [17, 4]], optional: [7, 14], group: 'extended' },
  { id: 'm11', suffix: 'm11', name: 'minor eleventh', tones: [R, m3, P5, [10, 7], [14, 2], [17, 4]], optional: [7, 14], group: 'extended', aliases: ['min11', '-11'], minorish: true },
  { id: '13', suffix: '13', name: 'thirteenth', tones: [R, M3, P5, [10, 7], [14, 2], [21, 6]], optional: [7, 14], group: 'extended' },
  { id: 'maj13', suffix: 'maj13', name: 'major thirteenth', tones: [R, M3, P5, [11, 7], [14, 2], [21, 6]], optional: [7, 14], group: 'extended', aliases: ['M13'] },
  { id: 'm13', suffix: 'm13', name: 'minor thirteenth', tones: [R, m3, P5, [10, 7], [14, 2], [21, 6]], optional: [7, 14], group: 'extended', minorish: true },
  { id: '7b9', suffix: '7♭9', name: 'seventh flat nine', tones: [R, M3, P5, [10, 7], [13, 2]], optional: [7], group: 'extended', aliases: ['7b9', '7-9'] },
  { id: '7#9', suffix: '7♯9', name: 'seventh sharp nine', tones: [R, M3, P5, [10, 7], [15, 2]], optional: [7], group: 'extended', aliases: ['7#9', '7+9'] },
  { id: 'maj7#11', suffix: 'maj7♯11', name: 'major seventh sharp eleven', tones: [R, M3, P5, [11, 7], [18, 4]], optional: [7], group: 'extended', aliases: ['maj7#11', 'Δ#11'] },
  { id: 'mMaj7', suffix: 'm(maj7)', name: 'minor major seventh', tones: [R, m3, P5, [11, 7]], optional: [7], group: 'seventh', aliases: ['mMaj7', 'mM7', 'm(M7)', 'minmaj7', '-Δ7'], minorish: true },
  { id: 'dim', suffix: 'dim', name: 'diminished', tones: [R, m3, [6, 5]], group: 'dim-aug', aliases: ['°', 'o', 'mb5'], minorish: true },
  { id: 'dim7', suffix: 'dim7', name: 'diminished seventh', tones: [R, m3, [6, 5], [9, 7]], group: 'dim-aug', aliases: ['°7', 'o7'], minorish: true },
  { id: 'm7b5', suffix: 'm7♭5', name: 'half-diminished', tones: [R, m3, [6, 5], [10, 7]], group: 'dim-aug', aliases: ['m7b5', 'ø', 'ø7', 'min7b5', '-7b5'], minorish: true },
  { id: 'aug', suffix: 'aug', name: 'augmented', tones: [R, M3, [8, 5]], group: 'dim-aug', aliases: ['+', '#5', '+5'] },
  { id: 'aug7', suffix: '7♯5', name: 'augmented seventh', tones: [R, M3, [8, 5], [10, 7]], group: 'dim-aug', aliases: ['7#5', '+7', 'aug7', '7+5'] },
  { id: '7b5', suffix: '7♭5', name: 'seventh flat five', tones: [R, M3, [6, 5], [10, 7]], group: 'dim-aug', aliases: ['7b5', '7-5'] },
]

export const GROUPS: { id: Group; label: string }[] = [
  { id: 'major', label: 'Major' },
  { id: 'minor', label: 'Minor' },
  { id: 'seventh', label: '7ths' },
  { id: 'sus', label: 'Sus' },
  { id: 'added', label: 'Add · 6' },
  { id: 'extended', label: '9 · 11 · 13' },
  { id: 'dim-aug', label: 'Dim · Aug' },
  { id: 'power', label: 'Power' },
  { id: 'mine', label: 'Yours' },
]

/** How many built-in chord types there are; your own come after them in QUALITIES. */
const BUILT_IN = QUALITIES.length
const byId = new Map(QUALITIES.map((q) => [q.id, q]))

/**
 * Add the chord types you made in the builder (replacing any added before), so every part of the
 * app can name, read, list and find shapes for them like the built-in ones.
 */
export function setCustomQualities(list: Quality[]) {
  QUALITIES.splice(BUILT_IN, QUALITIES.length - BUILT_IN, ...list.map((q) => ({ ...q, group: 'mine' as const, custom: true })))
  byId.clear()
  for (const q of QUALITIES) byId.set(q.id, q)
  indexSuffixes()
}

export function quality(id: string): Quality {
  const q = byId.get(id)
  if (!q) throw new Error(`Unknown chord quality: ${id}`)
  return q
}

/** A chord: a root and a quality. Its id ("9:m7" = A minor seventh) is what gets saved. */
export interface Chord {
  root: number
  quality: Quality
  /** How the root is written: "F#", "Bb". */
  rootName: string
  /** A slash chord's bass note (C/B: C major with B as the lowest note). */
  bass?: { pc: number; name: string }
}

export function rootName(pc: number, q: Quality): string {
  return (q.minorish ? MINOR_ROOT_NAMES : MAJOR_ROOT_NAMES)[mod12(pc)]
}

export function makeChord(root: number, qualityId: string, name?: string): Chord {
  const q = quality(qualityId)
  return { root: mod12(root), quality: q, rootName: name ?? rootName(root, q) }
}

/** "9:m7" = A minor seventh; a slash chord adds its bass: "0:maj/11" = C/B. */
export const chordId = (c: Chord) => `${c.root}:${c.quality.id}${c.bass ? `/${c.bass.pc}` : ''}`

export function chordFromId(id: string): Chord | null {
  const [r, rest = ''] = id.split(':')
  const [q, b] = rest.split('/')
  const root = Number(r)
  if (!Number.isInteger(root) || !byId.has(q)) return null
  const c = makeChord(root, q)
  if (b == null) return c
  const bass = Number(b)
  return Number.isInteger(bass) ? withBass(c, bass) : null
}

/** Which scale step a bass note usually is, by semitones above the root: a 2 is a 9th's letter, 10 a flat 7th … */
const BASS_DEGREE = [1, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7, 7]

/**
 * The chord with a different bass note. The bass is spelled as the chord's own
 * note when it is one (E/G#, not E/Ab), else as the nearest scale step (D/C, Am/F#).
 * A bass equal to the root is no slash chord at all.
 */
export function withBass(c: Chord, bassPc: number, name?: string): Chord {
  const pc = mod12(bassPc)
  const plain: Chord = { root: c.root, quality: c.quality, rootName: c.rootName }
  if (pc === c.root) return plain
  const semis = mod12(pc - c.root)
  const own = c.quality.tones.find(([s]) => mod12(s) === semis)
  return { ...plain, bass: { pc, name: name ?? spell(c.rootName, semis, own ? ((own[1] - 1) % 7) + 1 : BASS_DEGREE[semis]) } }
}

/** The chord without its bass note: C/B → C. */
export const withoutBass = (c: Chord): Chord => (c.bass ? { root: c.root, quality: c.quality, rootName: c.rootName } : c)

/** "F♯m7" style name, as written; slash chords as "C/B". */
export const chordName = (c: Chord) => c.rootName + c.quality.suffix + (c.bass ? `/${c.bass.name}` : '')

/** "F♯ minor seventh", "C major over B". */
export const chordLongName = (c: Chord) => `${c.rootName} ${c.quality.name}${c.bass ? ` over ${c.bass.name}` : ''}`

/** Every pitch class in the chord (a slash chord's bass included). */
export function chordPcs(c: Chord): number[] {
  const pcs = c.quality.tones.map(([s]) => mod12(c.root + s))
  return c.bass && !pcs.includes(c.bass.pc) ? [...pcs, c.bass.pc] : pcs
}

/** Pitch classes a voicing must contain. */
export function requiredPcs(c: Chord): number[] {
  const opt = c.quality.optional ?? []
  const pcs = c.quality.tones.filter(([s]) => !opt.includes(s)).map(([s]) => mod12(c.root + s))
  return c.bass && !pcs.includes(c.bass.pc) ? [...pcs, c.bass.pc] : pcs
}

/** The chord's notes, spelled properly, with their interval labels: [["A","1"],["C#","3"],["E","5"]]. A bass from outside the chord comes last. */
export function spelledTones(c: Chord): { note: string; interval: string; pc: number }[] {
  const tones = c.quality.tones.map(([s, d]) => ({ note: spell(c.rootName, s, d), interval: intervalLabel(s, d), pc: mod12(c.root + s) }))
  if (!c.bass || tones.some((t) => t.pc === c.bass!.pc)) return tones
  const b = parseNote(c.bass.name)
  const r = parseNote(c.rootName)
  const degree = b && r ? ((b.letter - r.letter + 7) % 7) + 1 : BASS_DEGREE[mod12(c.bass.pc - c.root)]
  return [...tones, { note: c.bass.name, interval: intervalLabel(mod12(c.bass.pc - c.root), degree), pc: c.bass.pc }]
}

export function intervalLabel(semitones: number, degree: number): string {
  // The natural (major/perfect) size of each degree, counting 9/11/13 as 2/4/6 an octave up.
  const natural: Record<number, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 }
  const octave = semitones >= 12 ? 12 : 0
  const diff = semitones - octave - natural[degree]
  const shown = octave ? degree + 7 : degree
  if (degree === 7 && diff === -2) return '𝄫7'
  return (diff > 0 ? '♯'.repeat(diff) : '♭'.repeat(-diff)) + shown
}

/** Read a typed chord name: "Bm7", "f#", "Ebmaj7", "Asus", "C/G". */
export function parseChord(input: string): Chord | null {
  const m = /^\s*([A-Ga-g](?:[#♯b♭])?)\s*([^/\s]*)\s*(?:\/\s*([A-Ga-g][#♯b♭]?)\s*)?$/.exec(input)
  if (!m) return null
  // "Bb" could be B-flat, or B with suffix "b": prefer the note reading.
  const note = parseNote(m[1])
  if (!note) return null
  const q = findQuality(m[2])
  if (!q) return null
  const c = makeChord(note.pc, q.id, note.name)
  if (!m[3]) return c
  const bass = parseNote(m[3])
  if (!bass) return null
  return withBass(c, bass.pc, bass.name.charAt(0).toUpperCase() + bass.name.slice(1))
}

function norm(s: string) {
  return s.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[()]/g, '')
}

const suffixIndex = new Map<string, Quality>()
function indexSuffixes() {
  suffixIndex.clear()
  for (const q of QUALITIES) {
    for (const s of [q.suffix, q.id, ...(q.aliases ?? [])]) {
      const k = norm(s)
      if (!suffixIndex.has(k)) suffixIndex.set(k, q)
    }
  }
}
indexSuffixes()

export function findQuality(suffix: string): Quality | null {
  const s = norm(suffix.trim())
  // Case matters for M (major) vs m (minor); try exact first, then lower case.
  return suffixIndex.get(s) ?? suffixIndex.get(s.toLowerCase()) ?? null
}
