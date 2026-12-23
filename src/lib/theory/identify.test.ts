import { afterEach, describe, expect, it } from 'vitest'
import { toggleFret } from '../builder'
import { chordFromId, chordId, chordName, makeChord, parseChord, QUALITIES, setCustomQualities } from './chords'
import { draftQuality, identify, intervalsText, readNotes, suffixProblem, suggestSuffix, tonesFrom } from './identify'
import { setUserShapes, voicingsFor } from './library'
import { STANDARD } from './tunings'
import { parseFrets } from './voicings'

const nameOf = (shape: string) => {
  const r = identify(parseFrets(shape), STANDARD).readings[0]
  return r ? chordName(r.chord) : null
}
const namesOf = (shape: string) => identify(parseFrets(shape), STANDARD).readings.map((r) => chordName(r.chord))

describe('naming a shape', () => {
  it.each([
    ['x32010', 'C'],
    ['x02210', 'Am'],
    ['022000', 'Em'],
    ['xx0232', 'D'],
    ['320003', 'G'],
    ['133211', 'F'],
    ['xx3211', 'F'],
    ['x02010', 'Am7'],
    ['xx0212', 'D7'],
    ['x21202', 'B7'],
    ['x32033', 'Cadd9'],
    ['x02200', 'Asus2'],
    ['xx3210', 'Fmaj7'],
    ['x35553', 'C'],
    ['x35533', 'Csus2'],
    ['x2313x', 'Bdim7'],
    ['x2323x', 'Bm7♭5'],
    ['x0221x', 'Am'],
    ['x02xxx', 'A5'],
  ])('%s is %s', (shape, name) => {
    expect(nameOf(shape)).toBe(name)
  })

  it('names an inversion as a slash chord', () => {
    expect(nameOf('032010')).toBe('C/E')
    expect(nameOf('3x2010')).toBe('C/G')
  })

  it('names a bass from outside the chord as a slash chord over it', () => {
    expect(chordName(readNotes([6, 0, 4, 7], 6)[0].chord)).toBe('C/F#')
    // A bass that belongs to a bigger chord is named as that chord: D with C below is D7/C.
    expect(nameOf('x30232')).toBe('D7/C')
  })

  it('lists the other names for the same notes after the natural one', () => {
    const names = namesOf('x02010')
    expect(names[0]).toBe('Am7')
    expect(names).toContain('C6/A')
  })

  it('a chord with the 5th left out still reads, with the 5th noted as missing', () => {
    const r = identify(parseFrets('x3231x'), STANDARD).readings[0]
    expect(chordName(r.chord)).toBe('C7')
    expect(r.missing).toEqual([7])
  })

  it('needs two different notes', () => {
    expect(identify(parseFrets('xxxxxx'), STANDARD).readings).toEqual([])
    expect(identify(parseFrets('x3xxxx'), STANDARD).readings).toEqual([])
    expect(identify(parseFrets('x3xxx8'), STANDARD).readings).toEqual([])
  })

  it('finds nothing for notes no chord type has', () => {
    expect(readNotes([0, 1, 2], 0)).toEqual([])
  })
})

describe('making a chord type', () => {
  afterEach(() => {
    setCustomQualities([])
    setUserShapes([])
  })

  it('writes each note as the usual scale step', () => {
    expect(intervalsText(tonesFrom([0, 4, 7, 6]))).toBe('1 3 5 ♯11')
    expect(intervalsText(tonesFrom([0, 3, 6]))).toBe('1 ♭3 ♭5')
    expect(intervalsText(tonesFrom([0, 4, 7, 2]))).toBe('1 3 5 9')
    expect(intervalsText(tonesFrom([0, 7, 2]))).toBe('1 2 5')
    expect(intervalsText(tonesFrom([0, 4, 10, 9]))).toBe('1 3 ♭7 13')
  })

  it('suggests the closest chord with the extra notes added', () => {
    expect(suggestSuffix(tonesFrom([0, 4, 7, 6]))).toBe('(add♯11)')
    expect(suggestSuffix(tonesFrom([0, 3, 7, 10, 6]))).toBe('m7(add♯11)')
    expect(suggestSuffix(tonesFrom([0, 1, 2]))).toBe('(♭2,2)')
  })

  it("won't take a name that's in use or would read wrongly", () => {
    expect(suffixProblem('')).toMatch(/name/)
    expect(suffixProblem('m7')).toMatch(/already/)
    expect(suffixProblem('b5')).toMatch(/♭/)
    expect(suffixProblem('add 9')).toMatch(/spaces/)
    expect(suffixProblem('add♯11')).toBeNull()
  })

  it('a kept type works everywhere: naming, reading typed names, ids, all 12 keys', () => {
    const q = draftQuality([0, 4, 7, 6], 0, 'add♯11', 'lydian')
    setCustomQualities([{ ...q, id: 'mytest' }])
    expect(nameOf('x3201x')).toBe('C')
    // C E G F♯
    expect(nameOf('x320x2')).toBe('Cadd♯11')
    const g = parseChord('Gadd♯11')!
    expect(g.quality.id).toBe('mytest')
    expect(chordFromId(chordId(g))?.rootName).toBe('G')
    expect(voicingsFor(makeChord(2, 'mytest')).length).toBeGreaterThan(0)
    expect(QUALITIES.filter((x) => x.custom)).toHaveLength(1)
    setCustomQualities([])
    expect(parseChord('Gadd♯11')).toBeNull()
  })

  it('your own shapes join the chord\u2019s list in Chords, last', () => {
    const am = makeChord(9, 'm')
    const odd = [-1, 0, -1, -1, 1, 0] // two strings skipped in the middle: never worked out
    expect(voicingsFor(am).some((v) => v.frets.join() === odd.join())).toBe(false)
    setUserShapes([{ chord: chordId(am), tuning: 'standard', frets: odd }])
    const list = voicingsFor(am)
    expect(list[list.length - 1]).toMatchObject({ frets: odd, mine: true })
    expect(identify(odd, STANDARD).readings[0] && chordName(identify(odd, STANDARD).readings[0].chord)).toBe('Am')
  })
})

describe('clicking the builder', () => {
  it('puts a finger on, takes it off, and flips open/muted above the nut', () => {
    const empty = [-1, -1, -1, -1, -1, -1]
    const one = toggleFret(empty, 1, 3)
    expect(one).toEqual([-1, 3, -1, -1, -1, -1])
    expect(toggleFret(one, 1, 3)).toEqual(empty)
    expect(toggleFret(one, 1, 5)).toEqual([-1, 5, -1, -1, -1, -1])
    expect(toggleFret(empty, 0, 0)).toEqual([0, -1, -1, -1, -1, -1])
    expect(toggleFret([0, -1, -1, -1, -1, -1], 0, 0)).toEqual(empty)
  })
})

describe('retuning a built shape', () => {
  it('keeps the notes: a string tuned down plays higher, and unreachable notes are muted', async () => {
    const { refret } = await import('../builder')
    const { tuningById } = await import('./tunings')
    const dropD = tuningById('drop-d')!
    // Drop D's low string is a tone lower, so the open E becomes fret 2.
    expect(refret([0, 2, 2, 1, 0, 0], STANDARD, dropD)).toEqual([2, 2, 2, 1, 0, 0])
    // Back to standard: the low D can't be reached on an E string, so it's muted.
    expect(refret([0, -1, 0, 2, 3, 2], dropD, STANDARD)).toEqual([-1, -1, 0, 2, 3, 2])
    // Same notes, same chord name.
    expect(nameOf('022100')).toBe('E')
    expect(chordName(identify([2, 2, 2, 1, 0, 0], dropD).readings[0].chord)).toBe('E')
  })

  it('suggests names you can keep as they are', () => {
    // Every chord of up to four notes.
    const bad: string[] = []
    for (let a = 1; a < 12; a++)
      for (let b = a + 1; b < 12; b++)
        for (let c = b; c < 12; c++) {
          const tones = tonesFrom([...new Set([0, a, b, c])])
          const suffix = suggestSuffix(tones)
          // 6/9 is a chord the app knows, slash and all.
          if (suffix !== '6/9' && suffixProblem(suffix)?.startsWith('No spaces')) bad.push(suffix)
        }
    expect(bad).toEqual([])
  })
})
