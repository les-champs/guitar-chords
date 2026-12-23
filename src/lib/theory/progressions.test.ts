import { describe, expect, it } from 'vitest'
import { LIBRARY } from '../../data/progressions'
import { chordName } from './chords'
import {
  chordsIn,
  fingerings,
  keyName,
  parseNumeral,
  PROGRESSIONS,
  progressionById,
  slotsOf,
} from './progressions'
import { retune, STANDARD, tuningById } from './tunings'
import { formatFrets, matchChord } from './voicings'

const names = (id: string, key: number) => chordsIn(progressionById(id)!, key).map(chordName)

describe('progressions', () => {
  it('reads numerals', () => {
    expect(parseNumeral('bVII')).toEqual({ degree: 6, shift: -1, quality: 'maj' })
    expect(parseNumeral('ii7')).toEqual({ degree: 1, shift: 0, quality: 'm7' })
    expect(parseNumeral('Imaj7').quality).toBe('maj7')
    expect(parseNumeral('vii°').quality).toBe('dim')
    expect(parseNumeral('#iv°7')).toEqual({ degree: 3, shift: 1, quality: 'dim7' })
    expect(parseNumeral('iiø').quality).toBe('m7b5')
    expect(parseNumeral('imaj7').quality).toBe('mMaj7')
    expect(parseNumeral('I+').quality).toBe('aug')
    expect(parseNumeral('V7b9').quality).toBe('7b9')
    expect(parseNumeral('V/7')).toEqual({ degree: 4, shift: 0, quality: 'maj', bass: { degree: 6, shift: 0 } })
    expect(parseNumeral('i/b7').bass).toEqual({ degree: 6, shift: -1 })
    expect(() => parseNumeral('X')).toThrow()
    expect(() => parseNumeral('Iblah')).toThrow()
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
    expect(names('coltrane', 0)).toEqual(['Dm7', 'Eb7', 'Abmaj7', 'B7', 'Emaj7', 'G7', 'Cmaj7'])
    expect(names('jazz-blues', 5).slice(4, 6)).toEqual(['Bb7', 'Bdim7'])
    expect(keyName(6, true)).toBe('F#m')
    expect(keyName(10)).toBe('Bb')
  })
  it('spells slash chords from the key', () => {
    expect(names('descending-bass', 0)).toEqual(['C', 'G/B', 'Am', 'C/G', 'F', 'C/E', 'Dm', 'G'])
    expect(names('minor-walkdown', 9)).toEqual(['Am', 'Am/G', 'D/F#', 'Fmaj7'])
    expect(names('major-walkdown', 2)).toEqual(['D', 'D/C', 'D/B', 'D/Bb'])
    expect(names('neapolitan', 0)).toEqual(['Cm', 'Db/F', 'G7', 'Cm'])
    expect(names('minor-cliche-up', 4)).toEqual(['Em', 'C/E', 'Em6', 'C/E'])
    expect(names('prinner', 0)).toEqual(['F', 'C/E', 'G/D', 'C'])
  })
  it('splits a bar with two chords into two beats each', () => {
    const slots = slotsOf(progressionById('rhythm-changes')!)
    expect(slots.slice(0, 3)).toEqual([
      { numeral: 'I', bar: 0, start: 0, beats: 2 },
      { numeral: 'vi7', bar: 0, start: 2, beats: 2 },
      { numeral: 'ii7', bar: 1, start: 4, beats: 2 },
    ])
    expect(slots[slots.length - 1]).toEqual({ numeral: 'I', bar: 7, start: 28, beats: 4 })
  })
  it('suggests a capo that turns hard keys into open shapes', () => {
    // Pop four in B flat: Bb F Gm Eb is all barres; capo 3 gives G D Em C.
    const best = fingerings(progressionById('pop')!, 10)[0]
    expect(best.capo).toBe(3)
    expect(best.shapes.map(chordName)).toEqual(['G', 'D', 'Em', 'C'])
    // Open chords already: no capo.
    expect(fingerings(progressionById('two')!, 9)[0].capo).toBe(0)
    // In G, no capo is best.
    expect(fingerings(progressionById('pop')!, 7)[0].capo).toBe(0)
  })
})

describe('the library', () => {
  it('is big, with unique ids and working links', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(90)
    expect(PROGRESSIONS.length).toBeGreaterThanOrEqual(250)
    expect(new Set(PROGRESSIONS.map((p) => p.id)).size).toBe(PROGRESSIONS.length)
    for (const e of LIBRARY) {
      expect(e.about.length, e.id).toBeGreaterThan(20)
      for (const id of e.see ?? []) expect(progressionById(id), `${e.id} → ${id}`).toBeDefined()
    }
  })
  it('has no two progressions with the same chords', () => {
    const seen = new Map<string, string>()
    for (const p of PROGRESSIONS) {
      const k = p.numerals.join(' ')
      expect(seen.get(k), `${p.id} repeats ${seen.get(k)}: ${k}`).toBeUndefined()
      seen.set(k, p.id)
    }
  })
  it('every progression reads and is playable in every key', () => {
    for (const p of PROGRESSIONS) {
      for (const s of slotsOf(p)) expect(() => parseNumeral(s.numeral), `${p.id}: ${s.numeral}`).not.toThrow()
      for (let key = 0; key < 12; key++) {
        const options = fingerings(p, key)
        expect(options.length, `${p.id} in ${keyName(key, p.minor)}`).toBeGreaterThan(0)
        // Every shape really plays its chord, slash chords with the right bass.
        const f = options[0]
        f.shapes.forEach((c, i) => {
          const m = matchChord(f.voicings[i].frets, STANDARD, c)
          expect(m.ok && (!c.bass || m.rootInBass), `${p.id} ${chordName(c)} ${formatFrets(f.voicings[i].frets)}`).toBe(true)
        })
      }
    }
  })
  it('works out minor and seventh versions, unless another entry is one', () => {
    expect(progressionById('pop~auto-minor')!.numerals).toEqual(['i', 'v', 'bVI', 'iv'])
    expect(progressionById('fifties~auto-minor')!.numerals).toEqual(['i', 'bVI', 'iv', 'V'])
    expect(progressionById('pop~auto-sevenths')!.numerals).toEqual(['Imaj7', 'V7', 'vi7', 'IVmaj7'])
    expect(progressionById('three~auto-minor')).toBeUndefined()
    // Not for slash chords or chords outside the key.
    expect(progressionById('descending-bass~auto-minor')).toBeUndefined()
    expect(progressionById('blues~auto-minor')).toBeUndefined()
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
})
