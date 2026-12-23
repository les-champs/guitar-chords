import { describe, expect, it } from 'vitest'
import type { Shelved } from './db'
import { asSongChord, shapesFor } from './hand'
import { blankSong, insertChords } from './song'
import { chordId, parseChord } from './theory/chords'
import { STANDARD, tuningById } from './theory/tunings'
import { formatFrets, matchChord, parseFrets } from './theory/voicings'

const am = parseChord('Am')!
const dadgad = tuningById('dadgad')!
const kept = (kind: Shelved['kind'], frets: string, tuning = 'standard'): Shelved => ({ kind, chord: chordId(am), frets: parseFrets(frets), tuning, title: 'Am', order: 0, createdAt: 1 })
const list = (...args: Parameters<typeof shapesFor>) => shapesFor(...args).map((v) => formatFrets(v.frets))

describe('the shapes offered for a chord', () => {
  it('start with the chart shape', () => {
    expect(list(am, STANDARD, undefined, [])[0]).toBe('x02210')
  })
  it('put what this song uses first, then favorites, then custom ones, each once', () => {
    const song = insertChords({ ...blankSong(), createdAt: 1, updatedAt: 1 }, { section: '', at: -1 }, [{ chord: chordId(am), name: 'Am', frets: parseFrets('577555'), tuning: 'standard', beats: 4 }])
    const shapes = list(am, STANDARD, song, [kept('custom', 'x07500'), kept('fav', 'x02010'), kept('fav', '577555')])
    expect(shapes.slice(0, 4)).toEqual(['577555', 'x02010', 'x07500', 'x02210'])
    expect(new Set(shapes).size).toBe(shapes.length)
  })
  it('only offer shapes of the tuning you are in, and they play the chord', () => {
    const shapes = shapesFor(am, dadgad, undefined, [kept('fav', 'x02210')])
    expect(shapes.length).toBeGreaterThan(3)
    expect(shapes.map((v) => formatFrets(v.frets))).not.toContain('x02210')
    for (const v of shapes) expect(matchChord(v.frets, dadgad, am)).toMatchObject({ missing: [], extra: [] })
  })
  it('go into the song exactly as picked', () => {
    expect(asSongChord({ chord: am, frets: parseFrets('x07500'), tuning: dadgad }, 2)).toMatchObject({ chord: chordId(am), name: 'Am', frets: [-1, 0, 7, 5, 0, 0], tuning: 'dadgad', beats: 2 })
  })
})
