import { describe, expect, it } from 'vitest'
import { PROGRESSIONS } from '../../data/progressions'
import { chordName } from './chords'
import { chordsIn, fingerings, keyName, parseNumeral, playableWith, progressionById } from './progressions'
import { keepSameNotes } from './retuning'
import { retune, STANDARD, tuningById, TUNINGS } from './tunings'
import { formatFrets, parseFrets } from './voicings'

const names = (id: string, key: number) => chordsIn(progressionById(id)!, key).map(chordName)

describe('progressions', () => {
  it('reads numerals', () => {
    expect(parseNumeral('bVII')).toEqual({ degree: 6, shift: -1, quality: 'maj' })
    expect(parseNumeral('ii7')).toEqual({ degree: 1, shift: 0, quality: 'm7' })
    expect(parseNumeral('Imaj7').quality).toBe('maj7')
    expect(parseNumeral('vii°').quality).toBe('dim')
    for (const p of PROGRESSIONS) for (const n of p.numerals) expect(() => parseNumeral(n)).not.toThrow()
  })
  it('puts them in a key with proper spelling', () => {
    expect(names('three', 7)).toEqual(['G', 'C', 'D', 'G'])
    expect(names('pop', 0)).toEqual(['C', 'G', 'Am', 'F'])
    expect(names('pop', 10)).toEqual(['Bb', 'F', 'Gm', 'Eb'])
    expect(names('pop', 4)).toEqual(['E', 'B', 'C#m', 'A'])
    expect(names('andalusian', 9)).toEqual(['Am', 'G', 'F', 'E'])
    expect(names('minor-pop', 4)).toEqual(['Em', 'C', 'G', 'D'])
    expect(names('blues', 9).slice(0, 5)).toEqual(['A7', 'A7', 'A7', 'A7', 'D7'])
    expect(names('ii-v-i', 0)).toEqual(['Dm7', 'G7', 'Cmaj7', 'Cmaj7'])
    expect(keyName(6, true)).toBe('F#m')
    expect(keyName(10)).toBe('Bb')
  })
  it('suggests a capo that turns hard keys into open shapes', () => {
    // Pop four in B flat: Bb F Gm Eb is all barres; capo 3 gives G D Em C.
    const best = fingerings(progressionById('pop')!, 10)[0]
    expect(best.capo).toBe(3)
    expect(best.shapes.map(chordName)).toEqual(['G', 'D', 'Em', 'C'])
    // Knowing A, D and E doesn't make an F#m barre worth it: still capo 3.
    expect(fingerings(progressionById('pop')!, 10, new Set(['Em', 'Am', 'E', 'A', 'D']))[0].capo).toBe(3)
    // Open chords already: no capo.
    expect(fingerings(progressionById('two')!, 9, new Set(['Em', 'Am', 'E', 'A', 'D']))[0].capo).toBe(0)
    // In G, no capo is best.
    expect(fingerings(progressionById('pop')!, 7)[0].capo).toBe(0)
  })
  it('finds a progression you can already play', () => {
    expect(playableWith(new Set(['Em', 'Am']))).toBeNull()
    expect(playableWith(new Set(['Em', 'Am', 'E', 'A', 'D']))).toEqual({ prog: 'two', key: 9 })
    expect(playableWith(new Set(['Am', 'Dm', 'E']))).toEqual({ prog: 'minor-three', key: 9 })
  })
})

describe('tunings', () => {
  it('saves and reads back custom tunings', () => {
    const t = retune(STANDARD, [0, 0, 0, 0, -1, 0])
    expect(t.id).toBe('custom:40,45,50,55,58,64')
    expect(tuningById(t.id)?.notes).toEqual([40, 45, 50, 55, 58, 64])
    expect(tuningById('custom:1,2,3')).toBeUndefined()
    expect(retune(STANDARD, [-2, 0, 0, 0, 0, 0]).id).toBe('drop-d')
  })
  it('keeps a standard shape sounding the same in drop D', () => {
    const dropD = TUNINGS.find((t) => t.id === 'drop-d')!
    // G 320003: low string 3 → 5 for the same G.
    const g = keepSameNotes(parseFrets('320003'), dropD)
    expect(formatFrets(g.frets)).toBe('520003')
    expect(g.changes).toEqual([{ string: 0, offset: -2, from: 3, to: 5, lost: false }])
    // E 022100 tuned up a semitone on the low string: the open E can't stay.
    const up = keepSameNotes(parseFrets('022100'), retune(STANDARD, [1, 0, 0, 0, 0, 0]))
    expect(up.changes[0].lost).toBe(true)
    expect(formatFrets(up.frets)).toBe('x22100')
  })
})
