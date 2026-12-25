import { describe, expect, it } from 'vitest'
import type { Section, Song, SongChord } from './db'
import { blankSong, chartText, copySection, moveCapo, moveChord, transpose } from './song'
import { beforeOf, chordsOver, followWords, moveOver, nudgeOver, passesOf, setLyrics, sungText, wordsOf } from './words'

const FRETS: Record<string, [string, number[]]> = {
  Am: ['9:m', [-1, 0, 2, 2, 1, 0]],
  Fmaj7: ['5:maj7', [-1, -1, 3, 2, 1, 0]],
  C: ['0:maj', [-1, 3, 2, 0, 1, 0]],
  G: ['7:maj', [3, 2, 0, 0, 0, 3]],
}
const chord = (name: string, beats = 4): SongChord => ({ chord: FRETS[name][0], name, frets: FRETS[name][1], tuning: 'standard', beats })
const FOUR = ['Am', 'Fmaj7', 'C', 'G']
const VERSE = 'Slow river, carry me down\npast the lights on the edge of town\nI left my name on the kitchen door\nand I don’t live there anymore'
const section = (x: Partial<Section> = {}): Section => ({ id: 'v', name: 'Verse', chords: FOUR.map((n) => chord(n)), lyrics: VERSE, repeat: 2, ...x })
const songOf = (...sections: Section[]): Song => ({ ...blankSong(), createdAt: 0, updatedAt: 0, sections })
/** "Am:Slow Fmaj7:carry …": what's over what. */
const read = (x: Section) => chordsOver(x, 4).map((o) => `${x.chords[o.i].name}:${wordsOf(x.lyrics)[o.word].text || '|'}`).join(' ')
const at = (x: Section, text: string, nth = 0) => wordsOf(x.lyrics).flatMap((w, i) => (w.text === text ? [i] : []))[nth]

describe('placing chords by themselves', () => {
  it('spreads them over the lines by their lengths', () => {
    expect(chordsOver(section(), 4).map((o) => wordsOf(VERSE)[o.word].line)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
    expect(read(section()).split(' ')[0]).toBe('Am:Slow')
  })
  it('passes over little words for the ones that carry the line', () => {
    expect(read(section())).toBe('Am:Slow Fmaj7:carry C:past G:edge Am:left Fmaj7:kitchen C:don’t G:there')
  })
  it('counts one set of words sung twice as one time through', () => {
    const two = VERSE.split('\n').slice(0, 2).join('\n')
    expect(passesOf(section(), 4)).toBe(2)
    expect(passesOf(section({ lyrics: two }), 4)).toBe(1)
    expect(chordsOver(section({ lyrics: two }), 4)).toHaveLength(4)
  })
  it('has nothing to place without words or chords, and skips blank lines', () => {
    expect(chordsOver(section({ lyrics: ' \n ' }), 4)).toEqual([])
    expect(chordsOver(section({ chords: [] }), 4)).toEqual([])
    expect(chordsOver(section({ lyrics: VERSE.replaceAll('\n', '\n\n') }), 4)).toHaveLength(8)
  })
  it('never loses a chord or mixes up their order, however few words there are', () => {
    for (const lyrics of ['Oh', 'Oh oh', VERSE, 'a\nb c\n\nd']) {
      const all = chordsOver(section({ lyrics, chords: [...FOUR, ...FOUR].map((n) => chord(n, 1)) }), 4)
      expect(all.length % 8).toBe(0)
      expect(all.map((o) => o.word)).toEqual(all.map((o) => o.word).sort((a, b) => a - b))
    }
  })
})

describe('moving a chord over the words', () => {
  const s = songOf(section())
  it('puts it on the word, and keeps the others where they are', () => {
    const x = section()
    const was = read(x).split(' ')
    const now = read(moveOver(s, 'v', 2, 0, at(x, 'lights')).sections[0]).split(' ')
    expect(now[2]).toBe('C:lights')
    expect(now.filter((_, i) => i !== 2)).toEqual(was.filter((_, i) => i !== 2))
  })
  it('stops at its neighbours', () => {
    const before = chordsOver(s.sections[0], 4)
    const x = moveOver(s, 'v', 2, 0, 0).sections[0]
    expect(chordsOver(x, 4)[2].word).toBe(before[1].word)
  })
  it('steps a word at a time, on to the end of the line, and stops at the last', () => {
    let t = s
    for (let i = 0; i < 40; i++) t = nudgeOver(t, 'v', 3, 1, 1)
    expect(read(t.sections[0]).split(' ')[7]).toBe('G:|')
    expect(nudgeOver(t, 'v', 3, 1, 1)).toBe(t)
  })
  it('stays through a change of key and back, a capo move and a copy', () => {
    const t = moveOver(s, 'v', 2, 0, at(section(), 'lights'))
    const over = (x: Song) => x.sections[0].chords.map((c) => c.over)
    expect(over(t)[2]).toBeDefined()
    expect(over(transpose(t, 2))).toEqual(over(t))
    expect(over(transpose(transpose(t, 2), -2))).toEqual(over(t))
    expect(over(moveCapo(t, 3))).toEqual(over(t))
    expect(copySection(t.sections[0]).chords.map((c) => c.over)).toEqual(over(t))
  })
  it('lets go of the word when the chord moves elsewhere in the song', () => {
    const t = moveOver(s, 'v', 2, 0, at(section(), 'lights'))
    const moved = moveChord(t, { section: 'v', at: 2 }, { section: 'v', at: -1 }).song.sections[0]
    expect(moved.chords[0].over).toBeUndefined()
    expect(chordsOver(moved, 4).map((o) => o.word)).toEqual(chordsOver(moved, 4).map((o) => o.word).sort((a, b) => a - b))
  })
})

describe('changing the words', () => {
  const placed = (word: string, i: number, pass: number) => moveOver(songOf(section()), 'v', i, pass, at(section(), word))
  const cAt = (t: Song) => read(t.sections[0]).split(' ')[2]
  const s = placed('lights', 2, 0)
  it('keeps chords on their words when words go in or out before them', () => {
    expect(cAt(setLyrics(s, 'v', VERSE.replace('past the', 'way out past all the')))).toBe('C:lights')
    expect(cAt(setLyrics(s, 'v', VERSE.replace('past the ', '')))).toBe('C:lights')
    expect(cAt(setLyrics(s, 'v', `Oh now\n${VERSE}`))).toBe('C:lights')
  })
  it('keeps the place when the word itself is retyped, letter by letter', () => {
    const before = beforeOf(s.sections[0])
    let t = s
    for (const w of ['light', 'l', '', 'c', 'cars']) t = setLyrics(t, 'v', VERSE.replace('lights', w), before)
    expect(cAt(t)).toBe('C:cars')
  })
  it('goes to the next word when its own is taken out, and is still there when a line is', () => {
    expect(cAt(setLyrics(s, 'v', VERSE.replace('lights ', '')))).toBe('C:on')
    const less = setLyrics(s, 'v', VERSE.split('\n').filter((_, i) => i !== 1).join('\n'))
    expect(chordsOver(less.sections[0], 4)).toHaveLength(8)
  })
  it('starts over when all the words go', () => {
    const none = setLyrics(s, 'v', '')
    expect(none.sections[0].chords.every((c) => c.over === undefined)).toBe(true)
    expect(read(setLyrics(none, 'v', VERSE).sections[0])).toBe(read(section()))
  })
  it('follows words, not letters', () => {
    expect(followWords('a b c', 'a x b c')).toEqual([0, 2, 3, 4])
    expect(followWords('a b c', 'a x c')).toEqual([0, 1, 2, 3])
    expect(followWords('a\nb', 'b')).toEqual([null, null, 0, 1])
  })
})

describe('as text', () => {
  it('writes the chords above their words', () => {
    const x = section({ repeat: 1, lyrics: 'Slow river, carry me down' })
    let s = songOf({ ...x, chords: [chord('Am'), chord('Fmaj7')] })
    s = moveOver(s, 'v', 1, 0, 2)
    expect(sungText(s.sections[0], 4)).toBe('Am          Fmaj7\nSlow river, carry me down')
    expect(chartText(s, 'Am')).toContain('| Am | Fmaj7 |\nAm          Fmaj7\nSlow river, carry me down')
  })
  it('keeps chords apart on a short word, and plain words plain', () => {
    expect(sungText({ id: 'v', name: '', chords: [chord('Am'), chord('C')], lyrics: 'Oh' }, 4)).toBe('Am C\nOh')
    expect(sungText({ id: 'v', name: '', chords: [], lyrics: 'Oh\n\nno' }, 4)).toBe('Oh\n\nno')
  })
})
