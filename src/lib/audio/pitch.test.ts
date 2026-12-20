import { describe, expect, it } from 'vitest'
import { STANDARD } from '../theory/tunings'
import { centsOff, detectPitch, nearestString } from './pitch'
import { pluck } from './pluck'

const SR = 48000

/** A repeatable random source, so the tests never flicker. */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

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
