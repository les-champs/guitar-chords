import { type Chord } from './theory/chords'
import { draftChord, identify, type Identified, type Reading } from './theory/identify'
import { voicingFrom, voicingsFor } from './theory/library'
import type { Tuning } from './theory/tunings'
import { MUTED, parseFrets, type Voicing } from './theory/voicings'

/** The chord builder's workings: the shape you click together, and what it turns out to be. */

/** The highest fret the builder's diagram can start at (the neck drawing goes to 15). */
export const MAX_START = 11
/** Frets the builder's diagram shows. */
export const ROWS = 5

export const EMPTY_SHAPE = 'xxxxxx'

/** Read a saved builder shape, falling back to all strings muted. */
export function shapeFrom(text: string, strings: number): number[] {
  try {
    const f = parseFrets(text)
    if (f.length === strings) return f
  } catch {
    // Not a shape: start empty.
  }
  return new Array<number>(strings).fill(MUTED)
}

/** Click a fret: put a finger there, or take it off if it's already there. Above the nut: open ↔ muted. */
export function toggleFret(frets: number[], s: number, f: number): number[] {
  return frets.map((cur, i) => (i !== s ? cur : f === 0 ? (cur === 0 ? MUTED : 0) : cur === f ? MUTED : f))
}

export interface BuildInfo {
  ident: Identified
  /** The name picked (the most natural one unless you chose another). */
  reading?: Reading
  /** What to draw the shape as: the named chord, or a draft one built from its notes. */
  chord: Chord
  voicing: Voicing
  /** Where this shape is in the chord's list in Chords, or -1 when it isn't there. */
  index: number
  /** That place is one of your own shapes. */
  mine: boolean
}

export function buildInfo(frets: number[], tuning: Tuning, pick: number): BuildInfo {
  const ident = identify(frets, tuning)
  const reading = ident.readings[pick] ?? ident.readings[0]
  const chord = reading?.chord ?? draftChord(ident.pcs, ident.bass ?? 0, ident.bass)
  const voicing = voicingFrom(frets)
  const list = reading ? voicingsFor(reading.chord, tuning) : []
  const index = list.findIndex((v) => v.frets.join() === frets.join())
  return { ident, reading, chord, voicing, index, mine: !!list[index]?.mine }
}

