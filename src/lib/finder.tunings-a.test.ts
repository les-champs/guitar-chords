import { describe, expect, it } from 'vitest'
import { shapeGroups } from './finder'
import { shapesFor } from './hand'
import { chordName, makeChord } from './theory/chords'
import { TUNINGS } from './theory/tunings'
import { formatFrets, matchChord } from './theory/voicings'

// Half the tunings; the rest are in the file next to this one (they run side by side).
describe('every chord on every root', () => {
  it.each(TUNINGS.slice(0, 5).map((t) => [t.id, t] as const))('%s: has several shapes, all playing it', (_, t) => {
    const few: string[] = []
    const wrong: string[] = []
    for (let root = 0; root < 12; root++) {
      for (const g of shapeGroups('root', { chord: makeChord(root, 'maj'), tuning: t, key: { pc: 7, minor: false }, song: undefined, shelf: [] })) {
        // C7♭9 in DADGAD only has three.
        const shapes = shapesFor(g.chord!, t, undefined, [])
        if (shapes.length < 3) few.push(chordName(g.chord!))
        for (const v of shapes.slice(0, 4)) {
          const m = matchChord(v.frets, t, g.chord!)
          if (m.missing.length || m.extra.length) wrong.push(`${chordName(g.chord!)} ${formatFrets(v.frets)}`)
        }
      }
    }
    expect(few).toEqual([])
    expect(wrong).toEqual([])
  })
})
