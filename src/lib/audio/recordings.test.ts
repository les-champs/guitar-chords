import { describe, expect, it } from 'vitest'
import { nearest, startOf } from './recordings'
import { strumTimes } from './synth'

describe('recordings', () => {
  it('plays a note that was not recorded from its closest neighbour', () => {
    expect(nearest(45, [38, 44, 46, 74])).toBe(46)
    expect(nearest(36, [38, 44])).toBe(38)
    expect(nearest(80, [38, 74])).toBe(74)
    expect(nearest(45, [])).toBeNull()
  })
  it('skips the silence in front of a note', () => {
    const x = new Float32Array(1000)
    x.fill(0.5, 500)
    expect(startOf(x, 1000)).toBeCloseTo(0.497)
  })
})

describe('strum', () => {
  it('plays the strings one after another, far enough apart to hear each', () => {
    const t = strumTimes([null, 48, 52, 55, 60, 64], 'down')
    expect(t.map((n) => n.string)).toEqual([1, 2, 3, 4, 5])
    for (let i = 1; i < t.length; i++) expect(t[i].after - t[i - 1].after).toBeGreaterThanOrEqual(0.05)
    expect(strumTimes([40, null, 50], 'up').map((n) => n.string)).toEqual([2, 0])
  })
  it('is tighter in time with a song', () => {
    const last = (inTime: boolean) => strumTimes([40, 47, 52, 56, 59, 64], 'down', inTime).at(-1)!.after
    expect(last(true)).toBeLessThan(last(false))
  })
})
