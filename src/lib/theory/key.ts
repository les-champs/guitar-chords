import { chordId, chordPcs, makeChord, withBass, type Chord } from './chords'
import { MAJOR_ROOT_NAMES, MINOR_ROOT_NAMES, mod12 } from './notes'
import { chordOf } from './progressions'

/** The key a song is in, and the chords that belong to it. */

export interface Key {
  pc: number
  minor: boolean
}

/** "G", "Em". */
export const keyLabel = (k: Key) => (k.minor ? `${MINOR_ROOT_NAMES[mod12(k.pc)]}m` : MAJOR_ROOT_NAMES[mod12(k.pc)])

/** Whether the key's black notes are written as flats: E♭ in C minor, D♯ in E. */
export const inFlats = (k: Key) => keyLabel(k).includes('b') || [5, 10, 3, 8].includes(mod12(k.pc + (k.minor ? 3 : 0)))

/** Numerals count from the tonic's major scale, as in the progression library: A minor's C is bIII. */
const IN_KEY = {
  major: {
    triads: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
    sevenths: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7'],
    outside: ['II', 'III', 'iv', 'bIII', 'bVI', 'bVII'],
  },
  minor: {
    triads: ['i', 'ii°', 'bIII', 'iv', 'v', 'bVI', 'bVII'],
    sevenths: ['i7', 'iiø7', 'bIIImaj7', 'iv7', 'v7', 'bVImaj7', 'bVII7'],
    outside: ['V', 'V7', 'IV', 'bII', 'vii°', 'I'],
  },
}

/** The five roots outside the key, as the chord songs most often put there. */
const OUTSIDE_ROOTS = { major: ['bII', 'bIII', '#iv°', 'bVI', 'bVII'], minor: ['bII', 'III', '#iv°', 'vi°', 'vii°'] }

export interface KeyChord {
  numeral: string
  chord: Chord
}

export interface KeyChords {
  triads: KeyChord[]
  sevenths: KeyChord[]
  /** Borrowed chords and strong pulls from just outside the key. */
  outside: KeyChord[]
}

export function chordsInKey(key: Key): KeyChords {
  const set = IN_KEY[key.minor ? 'minor' : 'major']
  const list = (numerals: string[]) => numerals.map((numeral) => ({ numeral, chord: chordOf(numeral, key.pc, key.minor) }))
  return { triads: list(set.triads), sevenths: list(set.sevenths), outside: list(set.outside) }
}

export interface RootChord extends KeyChord {
  /** One of the key's seven. */
  inside: boolean
}

/** All twelve roots, each as the chord it usually is in this key: the key's seven, then the five outside it. */
export function rootsInKey(key: Key): RootChord[] {
  const outside = OUTSIDE_ROOTS[key.minor ? 'minor' : 'major'].map((numeral) => ({ numeral, chord: chordOf(numeral, key.pc, key.minor), inside: false }))
  return [...chordsInKey(key).triads.map((c) => ({ ...c, inside: true })), ...outside]
}

const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] }

/** Whether a chord sits well in the key: made of its notes, or one songs often borrow (iv in major, V in minor). */
export function fitsKey(chord: Chord, key: Key): boolean {
  const scale = SCALE[key.minor ? 'minor' : 'major'].map((s) => mod12(key.pc + s))
  if (chordPcs(chord).every((pc) => scale.includes(pc))) return true
  return !chord.bass && chordsInKey(key).outside.some((c) => chordId(c.chord) === chordId(chord))
}

/** The chord spelled the way the key spells it (A# or Bb), when it's one of the key's chords. */
export function spellIn(chord: Chord, key: Key | null): Chord {
  if (!key) return chord
  const k = chordsInKey(key)
  const plain = chordId(makeChord(chord.root, chord.quality.id))
  const all = [...k.triads, ...k.sevenths, ...k.outside, ...rootsInKey(key)]
  const same = all.find((x) => chordId(x.chord) === plain) ?? all.find((x) => x.chord.root === chord.root)
  if (!same) return chord
  const c: Chord = { root: chord.root, quality: chord.quality, rootName: same.chord.rootName }
  return chord.bass ? withBass(c, chord.bass.pc) : c
}

/** The chord's first three notes: sevenths and colours don't say which key you're in (a blues has a seventh on every chord). */
const triad = (c: Chord) => c.quality.tones.filter(([s]) => s <= 8).map(([s]) => mod12(c.root + s))

/**
 * The key these chords sound most at home in. Chords inside the key's scale count most, then having
 * the home chord and its V, then starting or ending on home. Null when there are no chords.
 */
export function detectKey(list: { chord: Chord; beats: number }[]): Key | null {
  if (!list.length) return null
  const total = list.reduce((n, x) => n + x.beats, 0)
  const avg = total / list.length
  let best: { key: Key; score: number } | null = null
  for (const minor of [false, true]) {
    for (let pc = 0; pc < 12; pc++) {
      const scale = new Set(SCALE[minor ? 'minor' : 'major'].map((s) => mod12(pc + s)))
      const third = mod12(pc + (minor ? 3 : 4))
      const isHome = (c: Chord) => {
        if (c.root !== pc) return false
        const t = triad(c)
        // Sus and power chords have no third: they count as home either way.
        return t.includes(third) || !(t.includes(mod12(pc + 3)) || t.includes(mod12(pc + 4)))
      }
      let score = 0
      for (const { chord, beats } of list) {
        const t = triad(chord)
        const dominant = chord.root === mod12(pc + 7) && t.includes(mod12(pc + 11))
        // A minor key's V is major more often than not.
        const inside = t.filter((p) => scale.has(p) || (minor && dominant)).length / t.length
        score += beats * (inside === 1 ? 1 : inside * 0.4)
        if (isHome(chord)) score += beats * 0.35
        if (dominant) score += beats * 0.15
      }
      if (isHome(list[0].chord)) score += avg
      if (isHome(list[list.length - 1].chord)) score += avg * 0.5
      if (!best || score > best.score + 1e-9) best = { key: { pc, minor }, score }
    }
  }
  return best!.key
}

const DEGREES = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII']
const SUFFIX: Record<string, string> = { maj: '', m: '', dim: '°', dim7: '°7', m7b5: 'ø7', aug: '+', aug7: '+7', mMaj7: 'maj7' }

/** What the chord is in the key: "vi7", "♭VII", "V". */
export function numeralFor(c: Chord, key: Key): string {
  const degree = DEGREES[mod12(c.root - key.pc)]
  const semis = c.quality.tones.map(([s]) => mod12(s))
  const minor = semis.includes(3) && !semis.includes(4)
  const suffix = SUFFIX[c.quality.id] ?? (c.quality.custom ? '' : c.quality.suffix.replace(/^m(?!aj)/, ''))
  return (minor ? degree.toLowerCase() : degree) + suffix
}

/** Library numerals as they should look: "bVII" → "♭VII". */
export const prettyNumeral = (n: string) => n.replace(/b(?=[IViv\d])/g, '♭').replace(/#(?=[IViv\d])/g, '♯')
