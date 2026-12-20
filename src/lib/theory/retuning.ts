import { mod12 } from './notes'
import { STANDARD, type Tuning } from './tunings'
import { MUTED } from './voicings'

export interface StringChange {
  string: number
  /** Semitones this string moved from standard (− is down). */
  offset: number
  /** The fret in your standard shape, and the fret that keeps the same note now. */
  from: number
  to: number
  /** The same note can't be kept (it would be below the nut). */
  lost: boolean
}

/**
 * Keep a standard-tuning shape sounding the same in another tuning: on a string
 * tuned down 2, press 2 frets higher; tuned up 1, press 1 lower. A string that
 * would need a fret below the nut can't keep its note.
 */
export function keepSameNotes(frets: number[], tuning: Tuning, from: Tuning = STANDARD): { frets: number[]; changes: StringChange[] } {
  const out: number[] = []
  const changes: StringChange[] = []
  frets.forEach((f, s) => {
    const offset = tuning.notes[s] - from.notes[s]
    if (f === MUTED || offset === 0) {
      out.push(f)
      return
    }
    const to = f - offset
    const lost = to < 0
    out.push(lost ? MUTED : to)
    changes.push({ string: s, offset, from: f, to, lost })
  })
  return { frets: out, changes }
}

/** Is the open string now a note of the chord? (Then it might ring open instead.) */
export function openIsChordTone(tuning: Tuning, string: number, pcs: number[]): boolean {
  return pcs.includes(mod12(tuning.notes[string]))
}
