import { describe, expect, it } from 'vitest'
import type { Shelved } from './db'
import { chordsOn, FEW, findHand, readMode, shapeGroups, stepRoot, stepShape, withHand } from './finder'
import type { Hand } from './hand'
import { chordId, chordName, parseChord, QUALITIES } from './theory/chords'
import { fitsKey, rootsInKey, type Key } from './theory/key'
import { voicingsFor } from './theory/library'
import { nativeShapes } from './theory/native'
import { retune, STANDARD, TUNINGS, tuningById, type Tuning } from './theory/tunings'
import { formatFrets, parseFrets } from './theory/voicings'

const G: Key = { pc: 7, minor: false }
const dadgad = tuningById('dadgad')!
const from = (name: string, tuning: Tuning = STANDARD, shelf: Shelved[] = []) => ({ chord: parseChord(name)!, tuning, key: G, song: undefined, shelf })
const hand = (name: string, frets: string, tuning: Tuning = STANDARD): Hand => ({ chord: parseChord(name)!, frets: parseFrets(frets), tuning })
const names = (list: Parameters<typeof chordName>[0][]) => list.map(chordName)

describe('the twelve roots', () => {
  it('are the key’s seven chords, then the five outside it, each root once', () => {
    const roots = rootsInKey(G)
    expect(names(roots.map((r) => r.chord))).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim', 'Ab', 'Bb', 'C#dim', 'Eb', 'F'])
    expect(roots.map((r) => r.inside)).toEqual([...Array(7).fill(true), ...Array(5).fill(false)])
    for (let pc = 0; pc < 12; pc++) for (const minor of [false, true]) expect(new Set(rootsInKey({ pc, minor }).map((r) => r.chord.root)).size).toBe(12)
  })
  it('step round in that order', () => {
    expect(chordName(stepRoot(G, parseChord('Am7')!, 1))).toBe('Bm')
    expect(chordName(stepRoot(G, parseChord('G')!, -1))).toBe('F')
  })
})

describe('what fits a key', () => {
  it('is its own notes, and what songs borrow', () => {
    const fits = (n: string, k = G) => fitsKey(parseChord(n)!, k)
    for (const n of ['Am7', 'Cmaj7', 'Dsus4', 'E5', 'G/B', 'Cm', 'F']) expect(fits(n), n).toBe(true)
    for (const n of ['Am7b5', 'G#', 'Gmaj7#11/F', 'C7']) expect(fits(n), n).toBe(false)
    // The V of a minor key is major more often than not.
    expect(fits('E7', { pc: 9, minor: true })).toBe(true)
  })
})

describe('the chords on a root', () => {
  it('are all of them, the key’s own first', () => {
    const list = chordsOn(9, STANDARD, G)
    expect(chordName(list[0])).toBe('Am')
    for (const q of QUALITIES) expect(list.map(chordId)).toContain(`9:${q.id}`)
    expect(new Set(list.map(chordId)).size).toBe(list.length)
  })
  it('put slash chords after the plain ones', () => {
    const top = names(chordsOn(7, tuningById('open-g')!, G))
    expect(top.indexOf('G5')).toBeLessThan(top.indexOf('Gmaj7/D'))
    expect(top.indexOf('Gmaj7/D')).toBeGreaterThan(0)
  })
  it('include the usual slash chords, whatever the tuning', () => {
    for (const t of [...TUNINGS.filter((t) => !['half-down', 'whole-down'].includes(t.id)), retune(STANDARD, [-1, 0, 0, 0, 0, 0])]) {
      const shown = (root: string) => shapeGroups('root', from(root, t)).map((g) => chordName(g.chord!))
      expect(shown('D'), t.name).toContain('D/F#')
      expect(shown('G'), t.name).toContain('G/B')
      expect(shown('C'), t.name).toContain('C/G')
    }
    // In standard, in the chart's shape.
    const df = shapeGroups('root', from('D')).find((g) => chordName(g.chord!) === 'D/F#')!
    expect(formatFrets(df.shapes[0].voicing.frets)).toBe('200232')
    // All strings a half step lower: the same shape, a half step lower.
    const low = shapeGroups('root', from('Db', tuningById('half-down')!)).find((g) => chordId(g.chord!) === chordId(parseChord('Db/F')!))!
    expect(formatFrets(low.shapes[0].voicing.frets)).toBe('200232')
  })
  it('keep a home-made tuning’s odd slash chords behind the everyday ones', () => {
    const top = names(chordsOn(9, retune(STANDARD, [-1, 0, 0, 0, 0, 0]), G))
    expect(top.indexOf('A/D#')).toBeGreaterThan(top.indexOf('Am7'))
    expect(top.indexOf('A/D#')).toBeGreaterThan(top.indexOf('A5'))
  })
  it('put what the tuning is good for near the top', () => {
    const top = names(chordsOn(2, dadgad, G)).slice(0, 14)
    for (const n of ['D5', 'Dsus2', 'Dsus4', 'D7sus4']) expect(top).toContain(n)
  })
})

describe('the shapes on show', () => {
  it('are every shape of one chord, far past the first sixteen', () => {
    const [g] = shapeGroups('chord', from('D'))
    expect(g.shapes.length).toBeGreaterThan(30)
    expect(g.more).toBe(0)
  })
  it('have every one of a tuning’s own shapes among its chord’s, at the front', () => {
    for (const t of TUNINGS.slice(1)) {
      const own = new Map<string, string[]>()
      for (const s of nativeShapes(t)) own.set(chordId(s.chord), [...(own.get(chordId(s.chord)) ?? []), formatFrets(s.frets)])
      for (const s of nativeShapes(t)) {
        const mine = own.get(chordId(s.chord))!
        expect(voicingsFor(s.chord, t).slice(0, mine.length).map((v) => formatFrets(v.frets)), `${chordName(s.chord)} in ${t.name}`).toEqual(mine)
      }
    }
  })
  it('are your own when you ask for them, any tuning, favorites then custom', () => {
    const kept = (kind: Shelved['kind'], frets: string, tuning: string): Shelved => ({ kind, chord: '9:m', frets: parseFrets(frets), tuning, title: 'Am', order: 0, createdAt: 1 })
    const groups = shapeGroups('saved', from('G', STANDARD, [kept('custom', 'x07500', 'standard'), kept('fav', 'x02210', 'dadgad')]))
    expect(groups.map((g) => [g.label, g.shapes.map((s) => s.tuning.id)])).toEqual([
      ['Favorites', ['dadgad']],
      ['Custom', ['standard']],
    ])
    expect(shapeGroups('saved', from('G'))).toEqual([])
  })
})

describe('the shape in hand', () => {
  it('is always on show, without growing the row', () => {
    const groups = shapeGroups('root', from('D'))
    const deep = shapeGroups('chord', from('D'))[0].shapes[20]
    const h: Hand = { chord: deep.chord, frets: deep.voicing.frets, tuning: STANDARD }
    expect(findHand(groups, h)).toBeNull()
    const shown = withHand(groups, 'root', h)
    const at = findHand(shown, h)!
    expect(shown[at[0]].shapes).toHaveLength(FEW)
    expect(at[1]).toBe(FEW - 1)
  })
  it('steps to the next shape, and round', () => {
    const groups = shapeGroups('chord', from('D'))
    const all = groups[0].shapes
    expect(stepShape(groups, hand('D', 'xx0232'), 1)).toBe(all[1])
    expect(stepShape(groups, hand('D', 'xx0232'), -1)).toBe(all.at(-1))
  })
  it('steps to the next chord when a root shows one shape of each', () => {
    const groups = shapeGroups('root', from('Am'))
    expect(chordId(stepShape(groups, hand('Am', 'x02210'), 1)!.chord)).toBe(groups[1].id)
  })
})

describe('coming back from the version with tabs', () => {
  it('lands on the nearest thing', () => {
    expect(['key', 'tuning', 'all', 'favs', 'custom', 'root', 'saved', undefined].map(readMode)).toEqual(['root', 'root', 'root', 'saved', 'saved', 'root', 'saved', 'root'])
  })
})
