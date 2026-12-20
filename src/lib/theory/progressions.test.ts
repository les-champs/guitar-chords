import { describe, expect, it } from 'vitest'
import { LIBRARY } from '../../data/progressions'
import { chordName, parseChord } from './chords'
import {
  chordsIn,
  fingerings,
  keyName,
  numeralsText,
  parseNumeral,
  PROGRESSIONS,
  playableWith,
  progressionById,
  relatedTo,
  searchProgressions,
  slotsOf,
  twinsOf,
  variationsOf,
} from './progressions'
import { keepSameNotes } from './retuning'
import { retune, STANDARD, tuningById, TUNINGS } from './tunings'
import { formatFrets, matchChord, parseFrets } from './voicings'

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
    expect(numeralsText(progressionById('ii-v-i~short')!)).toBe('(ii7 V7) – Imaj7')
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

describe('the library', () => {
  it('is big, with unique ids and working links', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(90)
    expect(PROGRESSIONS.length).toBeGreaterThanOrEqual(250)
    expect(new Set(PROGRESSIONS.map((p) => p.id)).size).toBe(PROGRESSIONS.length)
    for (const e of LIBRARY) {
      expect(e.about.length, e.id).toBeGreaterThan(20)
      for (const id of e.see ?? []) expect(progressionById(id), `${e.id} → ${id}`).toBeDefined()
      for (const s of e.songs ?? []) expect(s, e.id).toMatch(/\(.+\)/)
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
  it('works out minor and seventh versions, or links to the entry that is one', () => {
    expect(progressionById('pop~auto-minor')!.numerals).toEqual(['i', 'v', 'bVI', 'iv'])
    expect(progressionById('fifties~auto-minor')!.numerals).toEqual(['i', 'bVI', 'iv', 'V'])
    expect(progressionById('pop~auto-sevenths')!.numerals).toEqual(['Imaj7', 'V7', 'vi7', 'IVmaj7'])
    expect(twinsOf('three')).toContainEqual({ label: 'Minor version', id: 'minor-three' })
    expect(twinsOf('minor-three')).toContainEqual({ label: 'Major version', id: 'three' })
    expect(progressionById('three~auto-minor')).toBeUndefined()
    // Not for slash chords or chords outside the key.
    expect(progressionById('descending-bass~auto-minor')).toBeUndefined()
    expect(progressionById('blues~auto-minor')).toBeUndefined()
    expect(variationsOf('pop').length).toBeGreaterThanOrEqual(5)
  })
  it('finds progressions by name, song, numerals and chords', () => {
    expect(searchProgressions('let it be')[0].prog.id).toBe('pop')
    expect(searchProgressions('doo-wop')[0].prog.id).toBe('fifties')
    expect(searchProgressions('Hallelujah').map((h) => h.prog.id)).toContain('rising~back')
    expect(searchProgressions('ii V I')[0].prog.id).toBe('ii-v-i')
    expect(searchProgressions('I V vi IV')[0].prog.id).toBe('pop')
    // Chords: which progression, in which key.
    const hit = searchProgressions('C G Am F')[0]
    expect([hit.prog.id, hit.key]).toEqual(['pop', 0])
    // Same loop from its other end: the entry that starts on Am first.
    expect(searchProgressions('Am F C G').slice(0, 2).map((h) => [h.prog.id, h.key])).toEqual([
      ['pop-minor', 0],
      ['minor-pop', 9],
    ])
    expect(searchProgressions('Am G F E')[0]).toMatchObject({ key: 9 })
    expect(searchProgressions('Am G F E')[0].prog.id).toMatch(/andalusian|lament/)
    expect(searchProgressions('C G/B Am').map((h) => h.prog.id)).toContain('descending-bass')
    expect(searchProgressions('zzzz')).toEqual([])
    expect(parseChord('G/B')?.bass?.name).toBe('B')
  })
  it('relates rotations of the same loop', () => {
    expect(relatedTo(progressionById('pop')!).map((p) => p.id)).toContain('pop-minor')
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
