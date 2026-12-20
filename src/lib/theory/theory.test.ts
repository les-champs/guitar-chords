import { describe, expect, it } from 'vitest'
import { chordName, makeChord, parseChord, spelledTones } from './chords'
import { curatedEntries, usefulChords, voicingsFor, allChords } from './library'
import { parseNote, spell } from './notes'
import { retune, STANDARD, tuningById, tuningLabel } from './tunings'
import { assignFingers, formatFrets, generateVoicings, matchChord, parseFrets } from './voicings'

const keys = (vs: { frets: number[] }[]) => vs.map((v) => formatFrets(v.frets))
const chord = (name: string) => {
  const c = parseChord(name)
  if (!c) throw new Error(`can't parse ${name}`)
  return c
}

describe('notes', () => {
  it('parses note names', () => {
    expect(parseNote('C#')?.pc).toBe(1)
    expect(parseNote('Bb')?.pc).toBe(10)
    expect(parseNote('e')?.pc).toBe(4)
    expect(parseNote('B♭')?.pc).toBe(10)
    expect(parseNote('H')).toBeNull()
  })
  it('spells intervals correctly', () => {
    expect(spell('A', 4, 3)).toBe('C#')
    expect(spell('Eb', 7, 5)).toBe('Bb')
    expect(spell('F', 10, 7)).toBe('Eb')
    expect(spell('C', 9, 7)).toBe('Bbb')
    expect(spell('F#', 4, 3)).toBe('A#')
  })
})

describe('chords', () => {
  it('reads chord names in the usual spellings', () => {
    expect(chordName(chord('Bm7'))).toBe('Bm7')
    expect(chord('Ebmaj7').quality.id).toBe('maj7')
    expect(chord('CM7').quality.id).toBe('maj7')
    expect(chord('Cm7').quality.id).toBe('m7')
    expect(chord('Asus').quality.id).toBe('sus4')
    expect(chord('F#m7b5').quality.id).toBe('m7b5')
    expect(chord('Bb').root).toBe(10)
    expect(chord('C/G').quality.id).toBe('maj')
    expect(chord('G7#9').quality.id).toBe('7#9')
    expect(parseChord('Xm')).toBeNull()
  })
  it('spells chord tones', () => {
    expect(spelledTones(chord('A')).map((t) => t.note)).toEqual(['A', 'C#', 'E'])
    expect(spelledTones(chord('Eb7')).map((t) => t.note)).toEqual(['Eb', 'G', 'Bb', 'Db'])
    expect(spelledTones(chord('Cdim7')).map((t) => t.interval)).toEqual(['1', '♭3', '♭5', '𝄫7'])
    expect(spelledTones(chord('Cadd9')).map((t) => t.interval)).toEqual(['1', '3', '5', '9'])
  })
  it('names roots the way charts do', () => {
    expect(chordName(makeChord(8, 'm'))).toBe('G#m')
    expect(chordName(makeChord(8, 'maj'))).toBe('Ab')
  })
})

describe('fingers', () => {
  it('fingers open chords like a chord chart', () => {
    expect(assignFingers(parseFrets('x32010'))?.fingers).toEqual([0, 3, 2, 0, 1, 0])
    expect(assignFingers(parseFrets('xx0232'))?.fingers).toEqual([0, 0, 0, 1, 3, 2])
    expect(assignFingers(parseFrets('320003'))?.fingers).toEqual([2, 1, 0, 0, 0, 3])
  })
  it('uses a barre when more than four strings are fretted', () => {
    const f = assignFingers(parseFrets('133211'))
    expect(f?.fingers).toEqual([1, 3, 4, 2, 1, 1])
    expect(f?.barre).toEqual({ fret: 1, from: 0, to: 5 })
    expect(assignFingers(parseFrets('x13331'))?.fingers).toEqual([0, 1, 2, 3, 4, 1])
  })
  it('refuses shapes no hand can play', () => {
    expect(assignFingers(parseFrets('123456'))).toBeNull()
  })
})

describe('hand-picked shapes', () => {
  it('every shape plays exactly its chord, root in the bass', () => {
    for (const e of curatedEntries()) {
      const m = matchChord(e.voicing.frets, STANDARD, e.chord)
      expect({ name: chordName(e.chord), frets: formatFrets(e.voicing.frets), ...m }).toMatchObject({ ok: true, rootInBass: true })
    }
  })
  it('every fretted string has a finger, and at most four fingers are used', () => {
    for (const e of curatedEntries()) {
      const { frets, fingers } = e.voicing
      frets.forEach((f, s) => expect(f > 0 ? fingers[s] > 0 : fingers[s] === 0, `${chordName(e.chord)} string ${s}`).toBe(true))
      expect(new Set(fingers.filter((f) => f)).size).toBeLessThanOrEqual(4)
    }
  })
  it('starts with the beginner chords', () => {
    expect(usefulChords().slice(0, 7).map((c) => c.name)).toEqual(['Em', 'Am', 'E', 'A', 'D', 'G', 'C'])
  })
  it('the full library has every root for every chord type', () => {
    expect(allChords().length).toBe(12 * 34)
  })
})

describe('generator', () => {
  it('finds the standard open shapes in standard tuning', () => {
    expect(keys(generateVoicings(chord('C'), STANDARD)).slice(0, 3)).toContain('x32010')
    expect(keys(generateVoicings(chord('G'), STANDARD)).slice(0, 4)).toContain('320003')
    expect(keys(generateVoicings(chord('Am'), STANDARD))[0]).toBe('x02210')
    expect(keys(generateVoicings(chord('E'), STANDARD))[0]).toBe('022100')
    expect(keys(generateVoicings(chord('D'), STANDARD)).slice(0, 3)).toContain('xx0232')
  })
  it('finds barre shapes', () => {
    expect(keys(generateVoicings(chord('F'), STANDARD))).toContain('133211')
    expect(keys(generateVoicings(chord('Bm'), STANDARD))).toContain('x24432')
  })
  it('every generated shape is playable and right', () => {
    for (const name of ['C', 'F#m7', 'Bb9', 'Ebmaj7', 'Gdim7', 'A13', 'Dm7b5']) {
      for (const v of generateVoicings(chord(name), STANDARD)) {
        expect(matchChord(v.frets, STANDARD, chord(name)).ok, `${name} ${formatFrets(v.frets)}`).toBe(true)
        expect(new Set(v.fingers.filter((f) => f)).size).toBeLessThanOrEqual(4)
      }
    }
  })
  it('works in other tunings', () => {
    const dropD = tuningById('drop-d')!
    expect(keys(generateVoicings(chord('D5'), dropD))).toContain('000xxx')
    expect(keys(generateVoicings(chord('D'), dropD))[0]).toBe('000232')
    const openG = tuningById('open-g')!
    expect(keys(generateVoicings(chord('G'), openG))[0]).toBe('000000')
    expect(keys(generateVoicings(chord('C'), openG))).toContain('555555')
    const dadgad = tuningById('dadgad')!
    expect(keys(generateVoicings(chord('Dsus4'), dadgad))[0]).toBe('000000')
  })
  it('handles one string retuned', () => {
    // Low E down to D is drop D; B string up to C is a custom tuning.
    expect(retune(STANDARD, [-2, 0, 0, 0, 0, 0]).id).toBe('drop-d')
    const custom = retune(STANDARD, [0, 0, 0, 0, 1, 0])
    expect(custom.name).toBe('Custom')
    expect(tuningLabel(custom.notes)).toBe('E A D G C E')
    const shapes = generateVoicings(chord('Am'), custom)
    expect(shapes.length).toBeGreaterThan(3)
    for (const v of shapes) expect(matchChord(v.frets, custom, chord('Am')).ok).toBe(true)
    // Open C on the B string makes the plain Am shape lose its 1st-fret note.
    expect(keys(shapes)).toContain('x02200')
  })
  it('lists hand-picked shapes first in standard tuning only', () => {
    expect(voicingsFor(chord('G'))[0].curated).toBe(true)
    expect(voicingsFor(chord('G'), tuningById('drop-d')!).every((v) => !v.curated)).toBe(true)
  })
  it('labels tunings', () => {
    expect(tuningLabel(STANDARD.notes)).toBe('E A D G B E')
    expect(tuningLabel(tuningById('half-down')!.notes)).toBe('Eb Ab Db Gb Bb Eb')
    expect(tuningLabel(tuningById('open-e')!.notes)).toBe('E B E G# B E')
  })
})
