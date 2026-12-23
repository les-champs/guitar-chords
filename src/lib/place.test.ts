import { describe, expect, it } from 'vitest'
import { readPlace, START } from './place'

describe('opening where you left off', () => {
  it('starts on the song', () => {
    expect(readPlace({})).toEqual(START)
  })
  it('keeps the song, the chord and the editor', () => {
    const at = { ...START, song: 4, section: 'x', at: 2, chord: '9:m', frets: 'x02210', edit: true, build: 'x02213', buildAt: 2 }
    expect(readPlace(at)).toEqual(at)
  })
  it('comes back from the version with screens', () => {
    const old = { song: 4, section: 'x', at: 2, chord: '9:m', frets: null, mode: 'saved' as const, build: 'x02213', buildAt: 1, prog: 'pop', progKey: null }
    for (const view of ['song', 'chords', 'progressions', 'library', 'today']) {
      const p = readPlace({ ...old, view })
      expect(p.edit, view).toBe(false)
      expect([p.song, p.at, p.chord, p.mode]).toEqual([4, 2, '9:m', 'saved'])
      expect(p).not.toHaveProperty('view')
    }
    expect(readPlace({ ...old, view: 'build' })).toMatchObject({ edit: true, build: 'x02213' })
    // Closed since: it stays closed.
    expect(readPlace({ ...old, view: 'build', edit: false }).edit).toBe(false)
  })
})
