import { describe, expect, it } from 'vitest'
import { TUNING_SHAPES } from '../../data/tuningShapes'
import { chordId, chordName, parseChord } from './chords'
import { homeRoot, nativeShapes } from './native'
import { retune, STANDARD, TUNINGS, tuningById, type Tuning } from './tunings'
import { assignFingers, formatFrets, matchChord, parseFrets } from './voicings'

const named = (t: Tuning) => nativeShapes(t).map((s) => `${chordName(s.chord)} ${formatFrets(s.frets)}`)
const by = (id: string) => tuningById(id)!

describe("a tuning's own chords", () => {
  it.each(Object.entries(TUNING_SHAPES).flatMap(([id, list]) => list.map(([name, frets]) => [id, name, frets])))('%s: %s is %s', (id, name, frets) => {
    const f = parseFrets(frets)
    const m = matchChord(f, by(id), parseChord(name)!)
    expect(m).toMatchObject({ missing: [], extra: [] })
    // Open G strummed whole has its 5th underneath.
    if (!(id === 'open-g' && frets === '000000')) expect(m.rootInBass).toBe(true)
    expect(assignFingers(f)).not.toBeNull()
  })

  it('changes with the tuning', () => {
    const lists = TUNINGS.map((t) => named(t).join())
    expect(new Set(lists).size).toBe(TUNINGS.length)
  })

  it.each([...TUNINGS, retune(STANDARD, [-2, 0, 0, 0, 1, 0]), retune(STANDARD, [-4, 0, 0, 0, 0, 0]), retune(STANDARD, [0, 0, 0, 0, 0, -1])].map((t) => [t.id, t] as const))('%s: plenty, all playable and rightly named, none twice', (_, t) => {
    const list = nativeShapes(t)
    expect(list.length).toBeGreaterThanOrEqual(15)
    // One shape can be two chords (x32210 is C6 and Am/C), but not the same one twice.
    expect(new Set(list.map((s) => `${chordId(s.chord)} ${s.frets.join()}`)).size).toBe(list.length)
    for (const s of list) {
      expect(matchChord(s.frets, t, s.chord).ok, `${chordName(s.chord)} ${formatFrets(s.frets)}`).toBe(true)
      expect(assignFingers(s.frets)).not.toBeNull()
    }
  })

  it('starts with the root the tuning is built on', () => {
    const homes = { 'drop-d': 2, 'double-drop-d': 2, dadgad: 2, 'open-g': 7, 'open-d': 2, 'open-e': 4, 'open-c': 0 }
    for (const [id, root] of Object.entries(homes)) {
      expect(homeRoot(by(id)), id).toBe(root)
      expect(nativeShapes(by(id))[0].chord.root, id).toBe(root)
    }
  })

  it('moves the names with the same tuning lower or higher', () => {
    expect(named(by('open-e'))).toContain('E 000000')
    expect(named(by('open-e'))).toContain('E/G# 400000')
    expect(named(by('half-down'))).toContain('Eb 022100')
    // Drop C sharp: drop D, all of it a half step down.
    expect(named(retune(STANDARD, [-3, -1, -1, -1, -1, -1]))).toContain('Eb5 222xxx')
  })

  it('works out chords for a tuning of your own, using the strings you moved', () => {
    const t = retune(STANDARD, [-2, 0, 0, 0, 1, 0]) // D A D G C E
    const list = nativeShapes(t)
    expect(list.every((s) => s.frets[0] === 0 || s.frets[4] === 0)).toBe(true)
  })
})
