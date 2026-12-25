import { describe, expect, it } from 'vitest'
import type { Song, SongChord } from './db'
import { atPiano, keysFor, LEFT, RIGHT, songKeys, turn, turnsOf } from './piano'
import { blankSong, moveCapo, songKey, transpose } from './song'
import { chordId, chordPcs, makeChord, parseChord, QUALITIES } from './theory/chords'
import { keyLabel } from './theory/key'
import { mod12 } from './theory/notes'

const FRETS: Record<string, number[]> = { Am: [-1, 0, 2, 2, 1, 0], F: [1, 3, 3, 2, 1, 1], C: [-1, 3, 2, 0, 1, 0], G: [3, 2, 0, 0, 0, 3] }
const chord = (name: string): SongChord => ({ chord: chordId(parseChord(name)!), name, frets: FRETS[name], tuning: 'standard', beats: 4 })
const song = (names: string[], more: Partial<Song> = {}): Song => ({ ...blankSong(), createdAt: 0, updatedAt: 0, sections: [{ id: 'v', name: 'Verse', chords: names.map(chord) }], ...more })

describe('playing a chord at the piano', () => {
  it('plays only the chord’s notes, every one that matters, on the keys drawn', () => {
    for (const q of QUALITIES)
      for (let root = 0; root < 12; root++) {
        const c = makeChord(root, q.id)
        for (const inv of [undefined, ...Array.from({ length: turnsOf(c) }, (_, i) => i)]) {
          const k = keysFor(c, null, inv)
          const label = `${chordId(c)} ${inv}`
          expect(k.right.length, label).toBeLessThanOrEqual(4)
          expect(k.right.at(-1)! - k.right[0], label).toBeLessThan(12)
          expect(k.right.every((n) => n >= RIGHT.from && n <= RIGHT.to), label).toBe(true)
          expect(k.left >= LEFT.from && k.left <= LEFT.to, label).toBe(true)
          expect([...k.right, k.left].every((n) => chordPcs(c).includes(mod12(n))), label).toBe(true)
          const needed = c.quality.tones.map(([s]) => s).filter((s) => !c.quality.optional?.includes(s))
          if (needed.length <= 5) expect(needed.every((s) => [...k.right, k.left].some((n) => mod12(n) === mod12(root + s))), label).toBe(true)
          if (inv != null) expect(k.inv, label).toBe(inv)
        }
      }
  })
  it('gives the left hand the bass of a slash chord', () => {
    expect(mod12(keysFor(parseChord('C/B')!, null).left)).toBe(11)
  })
  it('moves the hand as little as it can', () => {
    const [am, f, c, g] = songKeys(song(['Am', 'F', 'C', 'G']))[0]
    expect(am.right).toEqual([57, 60, 64])
    expect(f.right).toEqual([57, 60, 65])
    expect(c.right).toEqual([55, 60, 64])
    expect(g.right).toEqual([55, 59, 62])
  })
  it('doesn’t creep along the keyboard in a long song', () => {
    const all = songKeys(song(Array.from({ length: 80 }, (_, i) => ['Am', 'F', 'C', 'G'][i % 4])))[0]
    expect(all.at(-1)!.right).toEqual(all[7].right)
  })
  it('turns a chord round and back, and keeps that through a change of key', () => {
    const s = song(['C', 'G'])
    const was = songKeys(s)[0][1].inv
    const once = turn(s, { section: 'v', at: 1 }, 1)
    expect(songKeys(once)[0][1].inv).toBe((was + 1) % 3)
    expect(songKeys(transpose(once, 2))[0][1].inv).toBe((was + 1) % 3)
    expect(transpose(transpose(once, 2), -2).sections[0].chords[1].inv).toBe((was + 1) % 3)
    expect(songKeys(turn(once, { section: 'v', at: 1 }, -1))[0][1].inv).toBe(was)
  })
})

describe('a song as a pianist reads it', () => {
  it('works the capo in: G with the capo at 3 is B♭', () => {
    const s = atPiano(song(['G', 'C'], { capo: 3 }))
    expect(s.sections[0].chords.map((c) => c.name)).toEqual(['Bb', 'Eb'])
    expect(s.capo).toBe(0)
    expect(keyLabel(songKey(s)!)).toBe('Bb')
  })
  it('stays the same when the capo moves without changing the sound', () => {
    const s = song(['G', 'C'], { capo: 3 })
    expect(atPiano(moveCapo(s, 1)).sections[0].chords.map((c) => c.name)).toEqual(['Bb', 'Eb'])
  })
  it('works out a shape that has no chord type from its notes, capo and all', () => {
    const odd: SongChord = { chord: '', name: 'Mine', frets: [-1, 3, 2, 0, 1, 0], tuning: 'standard', beats: 4 }
    const s = atPiano({ ...song([]), capo: 2, sections: [{ id: 'v', name: '', chords: [odd] }] })
    expect(new Set(songKeys(s)[0][0].right.map(mod12))).toEqual(new Set([2, 6, 9]))
  })
})
