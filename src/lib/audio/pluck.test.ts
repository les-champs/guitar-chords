import { describe, expect, it } from 'vitest'
import { midiToFreq } from '../theory/notes'
import { pluck } from './pluck'

/** Estimate the pitch of a sound by autocorrelation (the lag where it best matches itself). */
function pitchOf(x: Float32Array, sr: number, lo = 60, hi = 1200): number {
  const start = Math.round(sr * 0.05)
  const len = Math.round(sr * 0.1)
  let best = 0
  let bestLag = 0
  // Normalised, so the sound fading away doesn't favour short lags.
  const at = (lag: number) => {
    let sum = 0
    let e1 = 0
    let e2 = 0
    for (let i = 0; i < len; i++) {
      sum += x[start + i] * x[start + i + lag]
      e1 += x[start + i] ** 2
      e2 += x[start + i + lag] ** 2
    }
    return sum / Math.sqrt(e1 * e2)
  }
  const lags: number[] = []
  for (let lag = Math.floor(sr / hi); lag <= Math.ceil(sr / lo); lag++) lags[lag] = at(lag)
  const top = Math.max(...lags.filter((v) => v != null))
  // The first peak close to the best one is the period (later ones are whole multiples of it).
  for (let lag = Math.floor(sr / hi) + 1; lag < lags.length - 1; lag++) {
    if (lags[lag] >= 0.9 * top && lags[lag] >= lags[lag - 1] && lags[lag] >= lags[lag + 1]) {
      best = lags[lag]
      bestLag = lag
      break
    }
  }
  // Refine between whole samples with a parabola through the peak and its neighbours.
  const [a, b, c] = [at(bestLag - 1), best, at(bestLag + 1)]
  const shift = (a - c) / (2 * (a - 2 * b + c))
  return sr / (bestLag + shift)
}

describe('pluck', () => {
  it('rings at the right pitch across the guitar range (within 3 cents)', () => {
    const sr = 48000
    for (const midi of [40, 45, 50, 55, 59, 64, 69, 76]) {
      const f = midiToFreq(midi)
      const got = pitchOf(pluck(f, sr, { seconds: 0.3 }), sr)
      const cents = 1200 * Math.log2(got / f)
      expect(Math.abs(cents), `midi ${midi}: ${got.toFixed(1)} Hz vs ${f.toFixed(1)}`).toBeLessThan(3)
    }
  })
  it('dies away and ends silent', () => {
    const x = pluck(220, 48000, { seconds: 2 })
    const rms = (a: number, b: number) => Math.sqrt(x.slice(a, b).reduce((s, v) => s + v * v, 0) / (b - a))
    expect(rms(48000, 49000)).toBeLessThan(rms(1000, 2000))
    expect(Math.abs(x[x.length - 1])).toBe(0)
  })
})
