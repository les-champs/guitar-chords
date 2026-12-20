import { mod12 } from '../theory/notes'

/**
 * Hearing chords. A spectrum (how loud each frequency is) becomes a chroma: how
 * strong each of the 12 note names is, whatever the octave. That is compared
 * with what the expected chord shape should sound like, overtones included.
 *
 * What this can and can't do: it tells the right chord from a wrong one well,
 * but one muted or buzzing string barely changes the picture, so the app always
 * lets you grade yourself too.
 */
export type Chroma = number[]

const F_MIN = 65 // just under low C
const F_MAX = 1000 // chord notes sit below ~800 Hz; above this, overtones blur together

interface Peak {
  f: number
  amp: number
  midi: number
}

/** The spectrum's peaks between low C and about B5, with their true frequency. */
export function findPeaks(mag: Float32Array, sampleRate: number, noise?: Float32Array): Peak[] {
  const binHz = sampleRate / (mag.length * 2)
  const lo = Math.max(2, Math.floor(F_MIN / binHz))
  const hi = Math.min(mag.length - 2, Math.ceil(F_MAX / binHz))
  let top = 0
  for (let i = lo; i <= hi; i++) top = Math.max(top, mag[i])
  if (top <= 0) return []
  // Ignore anything much quieter than the loudest peak, or under the room's noise.
  const floor = top * 0.03
  const peaks: Peak[] = []
  for (let i = lo; i <= hi; i++) {
    const m = mag[i]
    if (m < floor || m < mag[i - 1] || m <= mag[i + 1]) continue
    if (noise && m < noise[i] * 3) continue
    // Parabolic fit between neighbouring bins for the true peak frequency.
    const a = mag[i - 1]
    const c = mag[i + 1]
    const den = a - 2 * m + c
    const shift = den ? (0.5 * (a - c)) / den : 0
    const f = (i + shift) * binHz
    peaks.push({ f, amp: m, midi: 69 + 12 * Math.log2(f / 440) })
  }
  return peaks
}

/**
 * Add each peak to its note name. A peak that is an overtone of a lower, louder
 * peak (3, 5, 6 or 7 times its frequency) is a different note name than the
 * string really playing, so it counts only a little; octave overtones (2, 4, 8)
 * have the right name but count half, so low strings don't swamp the rest.
 */
export function chromaFromSpectrum(mag: Float32Array, sampleRate: number, noise?: Float32Array): Chroma {
  const chroma = new Array(12).fill(0)
  const peaks = findPeaks(mag, sampleRate, noise)
  for (let p = 0; p < peaks.length; p++) {
    const pk = peaks[p]
    const near = Math.round(pk.midi)
    const off = Math.abs(pk.midi - near)
    if (off > 0.4) continue
    let weight = 1
    for (let q = 0; q < p && weight === 1; q++) {
      const lower = peaks[q]
      if (lower.amp < pk.amp * 0.25) continue
      const ratio = pk.f / lower.f
      const k = Math.round(ratio)
      if (k < 2 || k > 9) continue
      if (Math.abs(1200 * Math.log2(ratio / k)) < 35) weight = k === 2 || k === 4 || k === 8 ? 0.5 : 0.1
    }
    // Compress loudness so one loud string doesn't drown the rest.
    chroma[mod12(near)] += Math.sqrt(pk.amp) * (1 - off) * weight
  }
  return chroma
}

/**
 * What a chord shape's notes (MIDI numbers) should look like as chroma: one count
 * per string, but half for a string an exact 1, 2 or 3 octaves above a lower one,
 * since the hearing side can't tell that string from the lower one's overtone.
 */
export function templateFor(notes: number[]): Chroma {
  const t = new Array(12).fill(0)
  for (const n of notes) {
    const octaveOfLower = notes.some((m) => m < n && [12, 24, 36].includes(n - m))
    t[mod12(n)] += octaveOfLower ? 0.5 : 1
  }
  return t
}

export function similarity(a: Chroma, b: Chroma): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < 12; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

export interface Candidate {
  id: string
  notes: number[]
}

export interface Heard {
  /** The candidate that fits best. */
  best: string | null
  /** How well each candidate fits, 0–1. */
  scores: Map<string, number>
  /** Each candidate's note names, as a 12-bit mask. */
  masks: Map<string, number>
  chroma: Chroma
}

// Set by sweeping all 46 path chords through the synth: ~88% heard, ~0.5% false accepts (near-relatives only).
export const NOTE_CHECK = { present: 0.08, foreign: 0.35 } as const

/**
 * Every note name of the chord rings (at least a tenth as strong as the
 * strongest), and nothing outside it rings strongly: the difference between
 * E and E7 is one string, too little for the overall fit to settle alone.
 */
export function notesFit(chroma: Chroma, mask: number, { present, foreign } = NOTE_CHECK): boolean {
  const top = Math.max(...chroma)
  if (top <= 0) return false
  for (let pc = 0; pc < 12; pc++) {
    const v = chroma[pc] / top
    if (mask & (1 << pc) ? v < present : v > foreign) return false
  }
  return true
}

const maskOf = (notes: number[]) => notes.reduce((m, n) => m | (1 << mod12(n)), 0)

/** Which candidate chord fits what was heard best. */
export function identify(chroma: Chroma, candidates: Candidate[]): Heard {
  const scores = new Map<string, number>()
  const masks = new Map<string, number>()
  let best: string | null = null
  let bestScore = -1
  for (const c of candidates) {
    const s = similarity(chroma, templateFor(c.notes))
    scores.set(c.id, s)
    masks.set(c.id, maskOf(c.notes))
    if (s > bestScore) {
      bestScore = s
      best = c.id
    }
  }
  return { best, scores, masks, chroma }
}

/** Needed fit for "that's the chord". */
export const MATCH = 0.82
/** Another chord must fit this much better to count as what you played instead: closer than this is a tie. */
const TIE = 0.02

/**
 * Was the expected chord played? It must fit well and beat every other
 * candidate (by more than a near-tie), except a chord made only of its own notes (A5 inside A): a soft
 * third makes those fit a touch better without anything being wrong.
 */
export function isMatch(heard: Heard, expected: string): boolean {
  const s = heard.scores.get(expected) ?? 0
  if (s < MATCH) return false
  const mine = heard.masks.get(expected) ?? 0
  if (!notesFit(heard.chroma, mine)) return false
  for (const [id, other] of heard.scores) {
    if (id === expected || other <= s + TIE) continue
    const m = heard.masks.get(id) ?? 0
    if ((m & mine) !== m) return false
  }
  return true
}

/** The candidate heard, for counting changes: like isMatch, so a chord isn't lost to its own subset. */
export function heardAs(heard: Heard, ids: string[]): string | null {
  return ids.find((id) => isMatch(heard, id)) ?? null
}

/**
 * Counts chord changes from a stream of guesses (one per mic frame): a change is
 * counted when the other chord of the pair has been heard for `confirm` frames
 * in a row. Strumming the same chord again doesn't count.
 */
export function changeCounter(a: string, b: string, confirm = 2) {
  let current: string | null = null
  let candidate: string | null = null
  let run = 0
  let count = 0
  return {
    /** Feed one frame's guess (a, b or null for neither). Returns true when a change was counted. */
    push(guess: string | null): boolean {
      if (guess !== a && guess !== b) {
        run = 0
        candidate = null
        return false
      }
      if (guess === current) {
        run = 0
        candidate = null
        return false
      }
      if (guess === candidate) run++
      else {
        candidate = guess
        run = 1
      }
      if (run < confirm) return false
      const first = current === null
      current = guess
      candidate = null
      run = 0
      if (first) return false
      count++
      return true
    },
    get count() {
      return count
    },
  }
}
