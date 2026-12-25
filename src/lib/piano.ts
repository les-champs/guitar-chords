import type { Song, SongChord } from './db'
import { chordOf, fretOpen, setInversion, shiftChord, songKey, type Cursor } from './song'
import { chordId, chordName, spelledTones, type Chord } from './theory/chords'
import { spellIn, type Key } from './theory/key'
import { mod12 } from './theory/notes'

/**
 * A song at the piano: the right hand plays the chord close together, the left hand its bass note.
 * Each chord sits as near as it can to the one before, unless you've picked how it's turned
 * (`SongChord.inv`). The keyboard drawn is always the same stretch, so you can see the hand move.
 */
export interface Keys {
  left: number
  /** Low to high. */
  right: number[]
  /** Which of the chord's notes is lowest in the right hand: 0 the root, 1 the next one up … */
  inv: number
}

/** The keys drawn: E2–D♯3 for the left hand, F3–E5 for the right. */
export const LEFT = { from: 40, to: 51 }
export const RIGHT = { from: 53, to: 76 }
/** The middle of where the right hand likes to be. */
const HOME = 62

const lefts = (pc: number) => LEFT.from + mod12(pc - LEFT.from)

/** The notes for the right hand: four at most, so big chords leave out what's missed least (the fifth, then the root the left hand has). */
function rightTones(c: Chord): number[] {
  const tones = [...new Map(c.quality.tones.map(([s]) => [mod12(s), s])).values()]
  const spare = [...(c.quality.optional ?? []), 0, 7]
  while (tones.length > 4) {
    const drop = spare.shift()
    const at = drop == null ? 0 : tones.indexOf(drop)
    if (at >= 0) tones.splice(at, 1)
  }
  return tones.map(mod12).sort((a, b) => a - b)
}

/** Every way to play it in reach: each note of the chord at the bottom in turn, low and high. */
function waysOf(c: Chord): Keys[] {
  const tones = rightTones(c)
  const left = lefts(c.bass?.pc ?? c.root)
  return tones.flatMap((_, inv) => {
    const up = tones.map((_, k) => tones[(inv + k) % tones.length] + (inv + k >= tones.length ? 12 : 0))
    const ways: Keys[] = []
    for (let base = 36 + c.root; base <= RIGHT.to; base += 12) {
      const right = up.map((t) => base + t)
      if (right[0] >= RIGHT.from && right[right.length - 1] <= RIGHT.to) ways.push({ left, right, inv })
    }
    return ways
  })
}

const nearestTo = (n: number, notes: number[]) => Math.min(...notes.map((m) => Math.abs(m - n)))
const middle = (notes: number[]) => notes.reduce((a, b) => a + b, 0) / notes.length

/** The keys for a chord: turned as asked, else whichever way moves the hand least from the chord before. */
export function keysFor(c: Chord, before: Keys | null, inv?: number): Keys {
  const all = waysOf(c)
  const turned = inv == null ? all : all.filter((w) => w.inv === inv % turnsOf(c))
  const cost = (w: Keys) => {
    // Always drawn a little to the middle, or a long song creeps up or down the keyboard.
    const drift = Math.abs(middle(w.right) - HOME)
    if (!before) return drift + (w.inv ? 3 : 0)
    const moved = w.right.reduce((n, m) => n + nearestTo(m, before.right), 0) + before.right.reduce((n, m) => n + nearestTo(m, w.right), 0)
    return moved + drift * 0.35
  }
  return (turned.length ? turned : all).reduce((a, b) => (cost(b) < cost(a) - 1e-9 ? b : a))
}

/** How many ways round a chord goes. */
export const turnsOf = (c: Chord) => rightTones(c).length

/** The keys for every chord of the song, section by section. */
export function songKeys(s: Song): Keys[][] {
  let before: Keys | null = null
  return s.sections.map((x) => x.chords.map((c) => (before = keysFor(chordOf(c), before, c.inv))))
}

/**
 * The song as a pianist reads it: every chord by what it sounds like, so with the capo worked in.
 * Only for showing and playing; the song itself keeps its guitar shapes.
 */
export function atPiano(s: Song): Song {
  if (!s.capo) return s
  const key = songKey(s)
  const sounds: Key | null = key && { ...key, pc: mod12(key.pc + s.capo) }
  const up = (c: SongChord): SongChord => {
    const chord = spellIn(shiftChord(chordOf(c), s.capo), sounds)
    return { ...c, chord: c.chord && chordId(chord), name: c.chord ? chordName(chord) : c.name, frets: fretOpen(c.frets, s.capo), home: undefined }
  }
  return {
    ...s,
    capo: 0,
    key: sounds ?? undefined,
    sections: s.sections.map((x) => ({ ...x, chords: x.chords.map(up), melody: x.melody?.map((n) => ({ ...n, midi: n.midi + s.capo })) })),
  }
}

/** Turn a chord to its next or previous inversion, from how it's played now. */
export function turn(s: Song, cur: Cursor, dir: 1 | -1): Song {
  const at = s.sections.findIndex((x) => x.id === cur.section)
  const c = s.sections[at]?.chords[cur.at]
  if (!c) return s
  const n = turnsOf(chordOf(c))
  return setInversion(s, cur, (songKeys(s)[at][cur.at].inv + dir + n) % n)
}

/** Each chord of the song once, with the keys it's first played with. */
export function handsOf(s: Song): { name: string; chord: Chord; keys: Keys }[] {
  const keys = songKeys(s)
  const all = s.sections.flatMap((x, a) => x.chords.map((c, b): [string, { name: string; chord: Chord; keys: Keys }] => [c.name, { name: c.name, chord: chordOf(c), keys: keys[a][b] }]))
  return [...new Map(all.reverse()).values()].reverse()
}

/** "A · A C E": the left hand, then the right. */
export function keysText(c: Chord, k: Keys): string {
  const tones = spelledTones(c)
  const name = (n: number) => tones.find((t) => t.pc === mod12(n))?.note ?? ''
  return `${name(k.left)} · ${k.right.map(name).join(' ')}`
}
