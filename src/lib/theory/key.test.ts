import { describe, expect, it } from 'vitest'
import { chordName, parseChord } from './chords'
import { chordsInKey, detectKey, keyLabel, numeralFor, prettyNumeral, spellIn } from './key'

const keyOf = (names: string) => {
  const k = detectKey(names.split(' ').map((n) => ({ chord: parseChord(n)!, beats: 4 })))
  return k ? keyLabel(k) : null
}

describe('the key of a song', () => {
  it('is worked out from the chords', () => {
    expect(keyOf('C G Am F')).toBe('C')
    expect(keyOf('G D Em C')).toBe('G')
    expect(keyOf('Am F C G')).toBe('Am')
    expect(keyOf('Em C G D')).toBe('Em')
    expect(keyOf('Dm7 G7 Cmaj7')).toBe('C')
    expect(keyOf('Am Dm E7 Am')).toBe('Am')
    expect(keyOf('F Bb C F')).toBe('F')
    expect(keyOf('E7 A7 B7 E7')).toBe('E')
    expect(keyOf('Em')).toBe('Em')
    expect(detectKey([])).toBeNull()
  })
  it('gives the chords that belong to it, spelled its way', () => {
    const names = (list: { chord: Parameters<typeof chordName>[0] }[]) => list.map((x) => chordName(x.chord))
    expect(names(chordsInKey({ pc: 7, minor: false }).triads)).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim'])
    expect(names(chordsInKey({ pc: 9, minor: true }).triads)).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G'])
    expect(names(chordsInKey({ pc: 5, minor: false }).triads)).toEqual(['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'Edim'])
    expect(chordName(spellIn(parseChord('Ab')!, { pc: 4, minor: false }))).toBe('G#')
    expect(chordName(spellIn(parseChord('C/G')!, { pc: 0, minor: false }))).toBe('C/G')
    for (let pc = 0; pc < 12; pc++) for (const minor of [false, true]) expect(chordsInKey({ pc, minor }).triads).toHaveLength(7)
  })
  it('says what a chord is in the key', () => {
    const n = (name: string, pc: number, minor = false) => numeralFor(parseChord(name)!, { pc, minor })
    expect(n('Em7', 7)).toBe('vi7')
    expect(n('F', 7)).toBe('♭VII')
    expect(n('D7', 7)).toBe('V7')
    expect(n('F#dim', 7)).toBe('vii°')
    expect(n('Cmaj7', 7)).toBe('IVmaj7')
    expect(n('G', 9, true)).toBe('♭VII')
    expect(n('Am', 9, true)).toBe('i')
    expect(prettyNumeral('bVII')).toBe('♭VII')
    expect(prettyNumeral('sus4')).toBe('sus4')
  })
})
