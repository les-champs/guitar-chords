import type { MelodyNote, Section, Song } from './db'
import { detectPitch } from './audio/pitch'
import { midiName } from './theory/notes'

/**
 * Tunes: the notes of a section's melody, worked out from someone singing or humming it, and whether
 * they suit a voice. A note is kept as written, like the chords: the capo raises what you hear.
 */

// ── From sound to notes ──

/** Samples a second the sound is worked on at: plenty for a voice, and quick. */
export const RATE = 16000
/** Seconds between two looks at the sound. */
const HOP = 0.01
const WINDOW = 0.046
/** The lowest and highest notes looked for: E2 and C6, past most voices. */
const LOW = 38
const HIGH = 84

export interface Track {
  /** The pitch at each look, as a MIDI number with cents; null when there's none. */
  pitch: (number | null)[]
  loud: number[]
}

const loudness = (x: Float32Array) => Math.sqrt(x.reduce((n, v) => n + v * v, 0) / (x.length || 1))

/** How high the sound is at every moment. Hands the page back now and then, so nothing freezes. */
export async function trackPitch(sound: Float32Array, rate = RATE): Promise<Track> {
  // A laptop's mic can be very quiet, and the pitch finder takes that for silence.
  const top = sound.reduce((n, v) => Math.max(n, Math.abs(v)), 0)
  const samples = top > 0.0005 && top < 0.5 ? sound.map((v) => (v * 0.5) / top) : sound
  const size = Math.round(WINDOW * rate)
  const hop = Math.round(HOP * rate)
  const starts = Array.from({ length: Math.max(0, Math.floor((samples.length - size) / hop) + 1) }, (_, i) => i * hop)
  const loud = starts.map((s) => loudness(samples.subarray(s, s + size)))
  // The room, and breaths: well under the loud parts.
  const floor = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.9)] * 0.08
  const pitch: (number | null)[] = []
  let rest = performance.now()
  for (const [i, s] of starts.entries()) {
    const p = loud[i] > floor ? detectPitch(samples.subarray(s, s + size), rate, 70, 1060) : null
    pitch.push(p && p.clarity > 0.8 ? 69 + 12 * Math.log2(p.freq / 440) : null)
    if (performance.now() - rest > 30) {
      await new Promise((r) => setTimeout(r))
      rest = performance.now()
    }
  }
  return { pitch, loud }
}

/** The pitch with the wobble evened out (over about one wave of it), where a note is held; null on slides and in gaps. */
function heldPitch(pitch: (number | null)[]): (number | null)[] {
  const WAVE = 9
  const even = pitch.map((p, i) => {
    const near = pitch.slice(Math.max(0, i - WAVE), i + WAVE + 1)
    if (p == null || near.length < 2 * WAVE + 1 || near.some((q) => q == null || Math.abs(q - p) > 1.5)) return null
    return near.reduce<number>((n, q) => n + q!, 0) / near.length
  })
  return even.map((p, i) => {
    const [a, b] = [even[i - 4], even[i + 4]]
    return p != null && a != null && b != null && Math.abs(a - b) < 0.25 ? p : null
  })
}

/** How far the singer is from concert pitch, −0.5 to 0.5 of a semitone: people sing in tune with themselves. 0 when the held notes don't agree. */
export function offPitch(pitch: (number | null)[]): number {
  const held = heldPitch(pitch).filter((p) => p != null)
  const x = held.reduce((n, p) => n + Math.cos(2 * Math.PI * p), 0)
  const y = held.reduce((n, p) => n + Math.sin(2 * Math.PI * p), 0)
  return Math.hypot(x, y) > held.length * 0.25 ? Math.atan2(y, x) / (2 * Math.PI) : 0
}

// The numbers below were chosen on real singing (vocadito: 40 people, each written down by two
// musicians), on half of it, and checked on the other half.

/** Shortest note kept, in looks. */
const SHORTEST = 5
/** What it costs to go to another pitch, and to be this far off (in semitones) for one look, and at most. */
const CHANGE = 8
const LOOSE = 1.2
const MOST = 1.5
/** What it costs to call it a rest while there's a pitch, and a note while there's none. */
const REST = 2
const HOLE = 0.2
/** How far the loudness falls when the same note is sung again, and how far around to look. */
const DIP = 0.65
const AROUND = 15
/** Two pieces closer than this, with nothing between, are one note. */
const SAME = 0.6

/** A piece shorter than this that moves at least so far is a slide. */
const PASSING = 12
const SLIDE = 0.5

interface Piece {
  from: number
  to: number
  pitch: number
  loud: number
}

const most = (list: number[]) => list.reduce((a, b) => Math.max(a, b), 0)
const least = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity)
const middleOf = (list: (number | null)[]): number | null => {
  const sorted = list.filter((p) => p != null).sort((a, b) => a - b)
  return sorted[sorted.length >> 1] ?? null
}

/**
 * The notes sung. People scoop up to notes, slide and land between them, so nothing is rounded to a
 * semitone until the end: first the steadiest line through the pitch, in quarter semitones (staying costs
 * nothing, moving does), then the same note sung twice is cut apart, and each note is named by its middle.
 */
export function notesFrom(track: Track): MelodyNote[] {
  const { pitch, loud } = track
  const line = steadyLine(pitch)
  const pieces: Piece[] = []
  for (let a = 0, b = 0; a < line.length; a = b) {
    for (b = a; b < line.length && line[b] === line[a]; ) b++
    if (!line[a]) continue
    let from = a
    for (const to of [...cutsIn(track, a, b), b]) {
      const piece = trimmed(track, from, to)
      if (piece) pieces.push(piece)
      from = to
    }
  }

  // A slide on its way from one note to the next isn't a note, but the start of the next.
  for (let i = pieces.length - 2; i > 0; i--) {
    const [last, p, next] = [pieces[i - 1], pieces[i], pieces[i + 1]]
    const touching = p.from - last.to <= 1 && next.from - p.to <= 1
    const along = pitch[p.to - 1]! - pitch[p.from]!
    if (touching && p.to - p.from < PASSING && Math.abs(along) > SLIDE && along * (p.pitch - last.pitch) > 0 && along * (next.pitch - p.pitch) > 0) pieces.splice(i, 2, { ...next, from: p.from })
  }

  const joined: Piece[] = []
  for (const q of pieces) {
    const p = joined[joined.length - 1]
    const together = p && q.from - p.to <= 1 && Math.abs(p.pitch - q.pitch) < SAME && least(loud.slice(Math.max(p.from, q.from - 4), q.from + 4)) >= DIP * Math.min(p.loud, q.loud)
    if (together) joined[joined.length - 1] = { from: p.from, to: q.to, pitch: middleOf(pitch.slice(p.from, q.to)) ?? p.pitch, loud: Math.max(p.loud, q.loud) }
    else joined.push(q)
  }

  // A faint tail, once the note itself is over, isn't another note.
  const faint = most(loud) * 0.12
  const kept = joined.filter((p) => p.to - p.from >= SHORTEST && p.loud > faint)
  if (!kept.length) return []
  const off = offPitch(pitch)
  return kept.map((p) => ({ midi: Math.round(p.pitch - off), start: round((p.from - kept[0].from) * HOP), length: round((p.to - p.from) * HOP) }))
}

const round = (s: number) => Math.round(s * 100) / 100

/** For every look, which quarter semitone from LOW the voice is on (from 1), or 0 for a rest. */
function steadyLine(pitch: (number | null)[]): number[] {
  const states = (HIGH - LOW) * 4 + 2
  const cheapest = (cost: Float64Array) => cost.reduce((best, c, s) => (c < cost[best] ? s : best), 0)
  let cost = new Float64Array(states)
  const back: Int16Array[] = []
  for (const p of pitch) {
    const best = cheapest(cost)
    const move = cost[best] + CHANGE
    const next = new Float64Array(states)
    const from = new Int16Array(states)
    for (let s = 0; s < states; s++) {
      const stay = cost[s] <= move
      const here = p == null ? (s ? HOLE : 0) : s ? Math.min(MOST, ((p - LOW - (s - 1) / 4) / LOOSE) ** 2) : REST
      from[s] = stay ? s : best
      next[s] = (stay ? cost[s] : move) + here
    }
    cost = next
    back.push(from)
  }
  const line = new Array<number>(pitch.length)
  let at = cheapest(cost)
  for (let i = pitch.length - 1; i >= 0; i--) {
    line[i] = at
    at = back[i][at]
  }
  return line
}

/** A piece without the silence at its ends, its pitch taken from its middle: people scoop into notes and fall off them. */
function trimmed({ pitch, loud }: Track, a: number, b: number): Piece | null {
  let [from, to] = [a, b]
  while (from < to && pitch[from] == null) from++
  while (to > from && pitch[to - 1] == null) to--
  const edge = Math.floor((to - from) / 5)
  const middle = middleOf(pitch.slice(from + edge, to - edge))
  return middle == null ? null : { from, to, pitch: middle, loud: most(loud.slice(from, to)) }
}

/** Where the same note is sung again ("la la"): the quietest moment of a gap or a dip in it. */
function cutsIn({ pitch, loud }: Track, a: number, b: number): number[] {
  const cuts: number[] = []
  for (let i = a + 3; i < b - 3; i++) {
    if (i - (cuts[cuts.length - 1] ?? a - SHORTEST) <= SHORTEST) continue
    const gap = pitch.slice(i, i + 5).every((p) => p == null)
    const dip = loud[i] < DIP * Math.min(most(loud.slice(Math.max(a, i - AROUND), i)), most(loud.slice(i + 1, Math.min(b, i + AROUND + 1))))
    if ((gap || dip) && loud[i] <= least(loud.slice(Math.max(a, i - 6), Math.min(b, i + 7)))) cuts.push(i)
  }
  return cuts
}

/** Whether there was one voice to follow: chords, talk and noise give scraps of notes with holes between. */
export function isTune(notes: MelodyNote[], { pitch, loud }: Track): boolean {
  if (!notes.length) return false
  const top = Math.max(...loud)
  const sounding = pitch.filter((_, i) => loud[i] > top * 0.15)
  const heard = sounding.filter((p) => p != null).length
  return heard > sounding.length * 0.2
}

/** The tune in a recording, or none. */
export async function tuneIn(bytes: ArrayBuffer): Promise<MelodyNote[]> {
  // Reading it at this rate does the thinning out as well.
  const c = new OfflineAudioContext(1, 1, RATE)
  const sound = await c.decodeAudioData(bytes.slice(0))
  const mix = new Float32Array(sound.length)
  for (let ch = 0; ch < sound.numberOfChannels; ch++) sound.getChannelData(ch).forEach((v, i) => (mix[i] += v / sound.numberOfChannels))
  const track = await trackPitch(mix, sound.sampleRate)
  const notes = notesFrom(track)
  return isTune(notes, track) ? notes : []
}

// ── In the song ──

const withMelody = (s: Song, id: string, f: (x: Section) => MelodyNote[] | undefined): Song => ({
  ...s,
  sections: s.sections.map((x) => {
    if (x.id !== id) return x
    const melody = f(x)
    return { ...x, melody: melody?.length ? melody : undefined }
  }),
})

/** Give a section its tune, as heard (`null`: take it out). */
export const setMelody = (s: Song, id: string, heard: MelodyNote[] | null): Song => withMelody(s, id, () => heard?.map((n) => ({ ...n, midi: n.midi - s.capo })))

/** Put one note a semitone up or down, or (0) take it out. */
export const changeNote = (s: Song, id: string, at: number, by: 1 | -1 | 0): Song =>
  withMelody(s, id, (x) => (by ? x.melody?.map((n, i) => (i === at ? { ...n, midi: n.midi + by } : n)) : x.melody?.filter((_, i) => i !== at)))

// ── For a voice ──

/** The lowest and highest notes someone sings comfortably, as MIDI numbers. */
export interface Range {
  low: number
  high: number
}

export const rangeName = (r: Range, flats = false) => `${midiName(r.low, flats)}–${midiName(r.high, flats)}`

/** The lowest and highest notes of all the song's tunes, as they sound. */
export function tuneRange(s: Song): Range | null {
  const all = s.sections.flatMap((x) => x.melody ?? []).map((n) => n.midi + s.capo)
  return all.length ? { low: Math.min(...all), high: Math.max(...all) } : null
}

/** How far a tune goes past a voice, in semitones: [below, above]. */
export const past = (tune: Range, voice: Range): [number, number] => [Math.max(0, voice.low - tune.low), Math.max(0, tune.high - voice.high)]

/** The nearest keys the whole song can be sung in, as steps up or down from this one. */
export function keysThatFit(tune: Range, voice: Range, most = 4): number[] {
  return Array.from({ length: 25 }, (_, i) => i - 12)
    .filter((by) => by && !past({ low: tune.low + by, high: tune.high + by }, voice).some(Boolean))
    .sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
    .slice(0, most)
}
