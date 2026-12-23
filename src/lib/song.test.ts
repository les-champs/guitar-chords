import { describe, expect, it } from 'vitest'
import type { Song, SongChord } from './db'
import {
  barsText,
  blankSong,
  capoOptions,
  changeChord,
  chartText,
  chordOf,
  fixCursor,
  insertChords,
  moveCapo,
  moveChord,
  nextSectionName,
  removeChord,
  removeSection,
  rowsOf,
  setBar,
  setBeats,
  songKey,
  stepCursor,
  timelineOf,
  transpose,
} from './song'
import { chordId, chordName, parseChord } from './theory/chords'
import { keyLabel } from './theory/key'
import { easyShape } from './theory/library'
import { mod12 } from './theory/notes'
import { STANDARD, tuningById } from './theory/tunings'
import { formatFrets, parseFrets, voicingNotes } from './theory/voicings'

const ch = (name: string, frets?: string, beats = 4, tuning = 'standard'): SongChord => {
  const c = parseChord(name)!
  return { chord: chordId(c), name, frets: frets ? parseFrets(frets) : easyShape(c)!.frets, tuning, beats }
}
const song = (...sections: SongChord[][]): Song => ({ ...blankSong(), id: 1, createdAt: 0, updatedAt: 0, sections: sections.map((chords, i) => ({ id: `s${i}`, name: ['Verse', 'Chorus', 'Bridge'][i], chords })) })
const names = (s: Song, i = 0) => s.sections[i].chords.map((c) => c.name).join(' ')
const frets = (s: Song, i = 0) => s.sections[i].chords.map((c) => formatFrets(c.frets))

describe('writing chords', () => {
  it('puts a chord in after the one selected, or first, or in an empty section', () => {
    const s = song([ch('C'), ch('F')], [])
    expect(names(insertChords(s, { section: 's0', at: 0 }, [ch('G')]))).toBe('C G F')
    expect(names(insertChords(s, { section: 's0', at: -1 }, [ch('G')]))).toBe('G C F')
    expect(names(insertChords(s, { section: 's1', at: -1 }, [ch('G'), ch('D')]), 1)).toBe('G D')
    // A cursor from before something was removed still lands at the end.
    expect(names(insertChords(s, { section: 's0', at: 9 }, [ch('G')]))).toBe('C F G')
  })
  it('keeps the exact shape and tuning', () => {
    const s = insertChords(song([]), { section: 's0', at: -1 }, [ch('Dsus2', '000000', 4, 'dadgad')])
    expect(s.sections[0].chords[0]).toMatchObject({ name: 'Dsus2', frets: [0, 0, 0, 0, 0, 0], tuning: 'dadgad' })
  })
  it('removes, changes, and sets lengths', () => {
    const s = song([ch('C'), ch('F'), ch('G')])
    expect(names(removeChord(s, { section: 's0', at: 1 }))).toBe('C G')
    const am = ch('Am', '577555')
    const changed = changeChord(s, { section: 's0', at: 1 }, { chord: am.chord, name: am.name, frets: am.frets })
    expect(names(changed)).toBe('C Am G')
    expect(changed.sections[0].chords[1].beats).toBe(4)
    expect(setBeats(s, { section: 's0', at: 0 }, 99).sections[0].chords[0].beats).toBe(8)
    expect(setBeats(s, { section: 's0', at: 0 }, 0).sections[0].chords[0].beats).toBe(1)
  })
  it('moves a chord along, back, and into another section', () => {
    const s = song([ch('C'), ch('F'), ch('G')], [ch('Am')])
    const right = moveChord(s, { section: 's0', at: 0 }, { section: 's0', at: 1 })
    expect(names(right.song)).toBe('F C G')
    expect(right.cursor).toEqual({ section: 's0', at: 1 })
    const left = moveChord(s, { section: 's0', at: 2 }, { section: 's0', at: -1 })
    expect(names(left.song)).toBe('G C F')
    expect(left.cursor.at).toBe(0)
    const over = moveChord(s, { section: 's0', at: 1 }, { section: 's1', at: 0 })
    expect([names(over.song), names(over.song, 1)]).toEqual(['C G', 'Am F'])
    expect(over.cursor).toEqual({ section: 's1', at: 1 })
    // Dropped where it already is: nothing changes, so nothing to undo.
    expect(moveChord(s, { section: 's0', at: 1 }, { section: 's0', at: 0 }).song).toBe(s)
    expect(moveChord(s, { section: 's0', at: 1 }, { section: 's0', at: 1 }).song).toBe(s)
  })
  it('walks the cursor through sections', () => {
    const s = song([ch('C'), ch('F')], [], [ch('G')])
    let c = { section: 's0', at: -1 }
    const seen = []
    for (let i = 0; i < 5; i++) {
      seen.push(`${c.section}:${c.at}`)
      c = stepCursor(s, c, 1)
    }
    expect(seen).toEqual(['s0:-1', 's0:0', 's0:1', 's1:-1', 's2:0'])
    expect(stepCursor(s, { section: 's2', at: 0 }, 1)).toEqual({ section: 's2', at: 0 })
    expect(stepCursor(s, { section: 's2', at: 0 }, -1)).toEqual({ section: 's1', at: -1 })
    expect(stepCursor(s, { section: 's1', at: -1 }, -1)).toEqual({ section: 's0', at: 1 })
    expect(fixCursor(s, { section: 'gone', at: 5 })).toEqual({ section: 's0', at: 1 })
  })
  it('always keeps a section to write in', () => {
    const s = removeSection(song([ch('C')]), 's0')
    expect(s.sections).toHaveLength(1)
    expect(s.sections[0].chords).toEqual([])
    expect(nextSectionName(song([], []))).toBe('Bridge')
  })
})

describe('moving the song', () => {
  it('slides shapes that can slide, gives open chords their usual shape, and comes back exactly', () => {
    const s = song([ch('C', 'x32010'), ch('F', '133211'), ch('Am', '002210')])
    const up = transpose(s, 2)
    expect(names(up)).toBe('D G Bm')
    expect(frets(up)[1]).toBe('355433')
    expect(frets(up)[0]).toBe('xx0232')
    let there = s
    for (let i = 0; i < 5; i++) there = transpose(there, 1)
    for (let i = 0; i < 5; i++) there = transpose(there, -1)
    expect(frets(there)).toEqual(['x32010', '133211', '002210'])
    expect(there.sections).toEqual(s.sections)
    // All the way round is home too.
    expect(transpose(transpose(s, 7), 5).sections).toEqual(s.sections)
  })
  it('always plays the right notes, in any tuning', () => {
    const odd = { chord: '', name: 'D5add', frets: [0, 0, 0, 2, 0, 0], tuning: 'dadgad', beats: 4 }
    const s = song([ch('Dsus2', '000000', 4, 'dadgad'), odd])
    for (let n = 1; n < 12; n++) {
      const t = transpose(s, n)
      const c = t.sections[0].chords[1]
      const pcs = (f: number[], by: number) => [...new Set(voicingNotes(f, tuningById('dadgad')!).filter((x) => x != null).map((x) => mod12(x! + by)))].sort((a, b) => a - b)
      expect(pcs(c.frets, 0)).toEqual(pcs(odd.frets, n))
      expect(t.sections[0].chords.every((x) => x.frets.every((f) => f <= 15))).toBe(true)
    }
  })
  it('follows a chord you change while transposed', () => {
    const s = transpose(song([ch('C'), ch('G')]), 2)
    const em = ch('Em')
    const changed = changeChord(s, { section: 's0', at: 1 }, { chord: em.chord, name: 'Em', frets: em.frets })
    expect(names(transpose(changed, -2))).toBe('C Dm')
  })
  it('moves the capo without changing how it sounds', () => {
    const s = song([ch('F#'), ch('C#'), ch('D#m'), ch('B')])
    const best = capoOptions(s)[0]
    expect(best.capo).toBeGreaterThan(0)
    const m = moveCapo(s, best.capo)
    expect(m.capo).toBe(best.capo)
    const pcs = (c: SongChord, capo: number) => [...new Set(voicingNotes(c.frets, STANDARD).filter((x) => x != null).map((x) => mod12(x! + capo)))].sort((a, b) => a - b)
    m.sections[0].chords.forEach((c, i) => expect(pcs(c, m.capo)).toEqual(pcs(s.sections[0].chords[i], 0)))
    expect(capoOptions(song([ch('G'), ch('C')]))).toEqual([])
  })
  it('knows its key', () => {
    const s = song([ch('G'), ch('D'), ch('Em'), ch('C')])
    expect(keyLabel(songKey(s)!)).toBe('G')
    expect(keyLabel(songKey(transpose(s, 2))!)).toBe('A')
    expect(keyLabel(songKey(transpose({ ...s, key: { pc: 4, minor: true } }, 2))!)).toBe('F#m')
    expect(songKey(song([]))).toBeNull()
  })
})

describe('time', () => {
  it('lays chords out in rows of four bars', () => {
    expect(rowsOf([{ beats: 4 }, { beats: 2 }, { beats: 2 }, { beats: 8 }], 4)).toEqual([
      [
        { i: 0, start: 0, span: 4, first: true },
        { i: 1, start: 4, span: 2, first: true },
        { i: 2, start: 6, span: 2, first: true },
        { i: 3, start: 8, span: 8, first: true },
      ],
    ])
    // Over the end of the row: the chord goes on in the next one.
    const rows = rowsOf([{ beats: 4 }, { beats: 4 }, { beats: 4 }, { beats: 8 }], 4)
    expect(rows[0][3]).toEqual({ i: 3, start: 12, span: 4, first: true })
    expect(rows[1]).toEqual([{ i: 3, start: 0, span: 4, first: false }])
    expect(rowsOf([], 4)).toEqual([])
  })
  it('plays from a section on with its repeats, or loops one', () => {
    const s = song([ch('C'), ch('G', undefined, 2)], [], [ch('F')])
    s.sections[0].repeat = 2
    const all = timelineOf(s, 's0', false)
    // The verse is a bar and a half: it fills its second bar before going round again.
    expect(all.steps.map((x) => [x.section, x.start])).toEqual([['s0', 0], ['s0', 4], ['s0', 8], ['s0', 12], ['s2', 16]])
    expect(all.beats).toBe(20)
    expect(timelineOf(s, 's0', true).beats).toBe(8)
    expect(timelineOf(s, 's1', true)).toEqual({ steps: [], beats: 0 })
  })
  it('changes time signature by whole bars', () => {
    const s = song([ch('C'), ch('G', undefined, 8), ch('F', undefined, 2)])
    expect(setBar(s, 3).sections[0].chords.map((c) => c.beats)).toEqual([3, 6, 2])
    expect(setBar(s, 6).sections[0].chords.map((c) => c.beats)).toEqual([6, 12, 3])
  })
})

describe('reading and sharing', () => {
  it('always has a chord to show, even for a shape nothing names', () => {
    expect(chordName(chordOf({ chord: '0:gone', name: 'Am7', frets: parseFrets('x02010'), tuning: 'standard' }))).toBe('Am7')
    expect(chordName(chordOf({ chord: '0:gone', name: 'sparkle', frets: parseFrets('x02210'), tuning: 'standard' }))).toBe('Am')
    expect(() => chordOf({ chord: '', name: '?', frets: [-1, -1, -1, -1, -1, -1], tuning: 'standard' })).not.toThrow()
  })
  it('writes bars the way players do', () => {
    expect(barsText([ch('G'), ch('Em', undefined, 2), ch('C', undefined, 2), ch('D', undefined, 8)], 4)).toBe('| G | Em / C / | D | % |')
  })
  it('writes the whole song as text', () => {
    const s: Song = { ...song([ch('G', '320003'), ch('D', 'xx0232')]), title: 'Paper Boats', capo: 2 }
    s.sections[0].lyrics = 'Fold the morning'
    s.sections[0].repeat = 2
    expect(chartText(s, 'G')).toBe('Paper Boats\nKey G · Capo 2 · 4/4 · 92 bpm\n\n[Verse] ×2\n| G | D |\nFold the morning\n\nG        320003\nD        xx0232\n')
  })
})
