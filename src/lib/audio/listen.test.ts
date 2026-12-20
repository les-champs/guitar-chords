import { describe, expect, it } from 'vitest'
import { PATH_ITEMS } from '../path'
import { STANDARD } from '../theory/tunings'
import { parseFrets, voicingNotes } from '../theory/voicings'
import { changeCounter, chromaFromSpectrum, identify, isMatch, type Candidate } from './chroma'
import { magnitudeSpectrum } from './fft'
import { centsOff, detectPitch, nearestString } from './pitch'
import { pluck } from './pluck'

const SR = 48000
const N = 16384

/** A repeatable random source, so the tests never flicker. */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

interface Strum {
  /** Leave strings out (index 0 = low E), as a sloppy strum would. */
  skip?: number[]
  /** Every string this many cents off, like a guitar slightly out of tune. */
  detune?: number
  /** Noise level relative to the signal's peak. */
  noise?: number
  seed?: number
}

/** Strum a shape with the app's own synth and return what a mic would hear, mid-ring. */
function strumAudio(frets: string, { skip = [], detune = 0, noise = 0.02, seed = 1 }: Strum = {}): Float32Array {
  const rnd = seeded(seed)
  const notes = voicingNotes(parseFrets(frets), STANDARD)
  const out = new Float32Array(Math.round(SR * 1.2))
  notes.forEach((n, s) => {
    if (n == null || skip.includes(s)) return
    const f = 440 * 2 ** ((n - 69 + detune / 100) / 12)
    const wave = pluck(f, SR, { seconds: 1.2, random: rnd })
    const start = Math.round(s * 0.012 * SR) // 12 ms between strings
    const vol = 0.6 + rnd() * 0.4
    for (let i = 0; i + start < out.length; i++) out[i + start] += wave[i] * vol
  })
  let peak = 0
  for (const v of out) peak = Math.max(peak, Math.abs(v))
  for (let i = 0; i < out.length; i++) out[i] += (rnd() * 2 - 1) * peak * noise
  return out
}

/** The mic's view 250 ms after the strum. */
function chromaOf(audio: Float32Array) {
  const start = Math.round(SR * 0.25)
  return chromaFromSpectrum(magnitudeSpectrum(audio.subarray(start, start + N), N), SR)
}

const CANDIDATES: Candidate[] = PATH_ITEMS.map((i) => ({ id: i.name + '@' + i.key, notes: voicingNotes(i.voicing.frets, STANDARD).filter((n): n is number => n != null) }))
const byName = (name: string) => CANDIDATES.find((c) => c.id.startsWith(name + '@'))!.id

const SHAPES: [string, string][] = [
  ['Em', '022000'],
  ['Am', 'x02210'],
  ['E', '022100'],
  ['A', 'x02220'],
  ['D', 'xx0232'],
  ['G', '320003'],
  ['C', 'x32010'],
  ['Dm', 'xx0231'],
]

describe('hearing chords', () => {
  for (const [name, frets] of SHAPES) {
    it(`hears ${name} as ${name}`, () => {
      const heard = identify(chromaOf(strumAudio(frets)), CANDIDATES)
      expect(isMatch(heard, byName(name)), `best was ${heard.best} at ${heard.scores.get(heard.best!)?.toFixed(3)}, ${name} scored ${heard.scores.get(byName(name))?.toFixed(3)}`).toBe(true)
    })
  }

  it('does not take a close wrong chord for the right one', () => {
    const pairs: [string, string, string][] = [
      ['Am', 'x02210', 'C'],
      ['C', 'x32010', 'Am'],
      ['Em', '022000', 'G'],
      ['G', '320003', 'Em'],
      ['E', '022100', 'Em'],
      ['D', 'xx0232', 'Dm'],
    ]
    for (const [played, frets, expected] of pairs) {
      const heard = identify(chromaOf(strumAudio(frets, { seed: 7 })), CANDIDATES)
      expect(isMatch(heard, byName(expected)), `played ${played}, expected ${expected}`).toBe(false)
    }
  })

  it('still hears it with a string missed, a bit out of tune, or in a noisy room', () => {
    expect(isMatch(identify(chromaOf(strumAudio('x32010', { skip: [5] })), CANDIDATES), byName('C'))).toBe(true)
    expect(isMatch(identify(chromaOf(strumAudio('320003', { detune: 12 })), CANDIDATES), byName('G'))).toBe(true)
    expect(isMatch(identify(chromaOf(strumAudio('x02210', { noise: 0.08, seed: 3 })), CANDIDATES), byName('Am'))).toBe(true)
  })

  it('hears nothing in silence', () => {
    const quiet = new Float32Array(N)
    expect(chromaFromSpectrum(magnitudeSpectrum(quiet), SR).every((v) => v === 0)).toBe(true)
  })
})

describe('counting changes', () => {
  it('counts each switch once, ignores re-strums and noise', () => {
    const c = changeCounter('A', 'B', 2)
    const frames = ['A', 'A', 'A', null, 'A', 'B', 'B', 'B', 'X', 'B', 'A', 'B', 'A', 'A', 'B', 'B']
    const counted = frames.map((f) => c.push(f)).filter(Boolean).length
    // A (first, not a change) → B → A → B: a lone A between Bs isn't confirmed.
    expect(counted).toBe(3)
    expect(c.count).toBe(3)
  })
})

describe('tuner pitch', () => {
  it('finds each open string within 2 cents', () => {
    for (const midi of STANDARD.notes) {
      const f = 440 * 2 ** ((midi - 69) / 12)
      const wave = pluck(f, SR, { seconds: 0.6, random: seeded(midi) })
      const p = detectPitch(wave.subarray(4800, 4800 + 4096), SR)
      expect(p, `midi ${midi}`).not.toBeNull()
      expect(Math.abs(centsOff(p!.freq, midi)), `midi ${midi}`).toBeLessThan(2)
      expect(nearestString(p!.freq, STANDARD.notes)).toBe(STANDARD.notes.indexOf(midi))
    }
  })

  it('reads a flat string as flat', () => {
    const midi = 50 // D string, 30 cents flat
    const f = 440 * 2 ** ((midi - 69 - 0.3) / 12)
    const p = detectPitch(pluck(f, SR, { seconds: 0.6, random: seeded(2) }).subarray(4800, 4800 + 4096), SR)
    expect(centsOff(p!.freq, midi)).toBeCloseTo(-30, 0)
  })

  it('stays quiet on silence', () => {
    expect(detectPitch(new Float32Array(4096), SR)).toBeNull()
  })
})
