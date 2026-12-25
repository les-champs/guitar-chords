import { EMPTY_SHAPE } from './builder'
import { readMode, type FinderMode } from './finder'

/** Where you are: reopening the page puts you straight back here. */
export interface Place {
  /** The song you're writing, and the chord selected in it (-1: before the first): the next one goes in after it. */
  song: number | null
  section: string | null
  at: number
  /** The chord in hand, and its shape ("x32010"; null: its usual one). */
  chord: string
  frets: string | null
  /** At the piano: how it's turned (null: whichever way is nearest). */
  inv: number | null
  /** Which shapes are on show beside the song. */
  mode: FinderMode
  /** The shape editor: whether it's open, the shape on its diagram, and the first fret it shows. */
  edit: boolean
  build: string
  buildAt: number
  /** A shape without a name was left in the editor, opened from this chord: it's still there next time. */
  left: string | null
}

export const START: Place = { song: null, section: null, at: -1, chord: '7:maj', frets: null, inv: null, mode: 'root', edit: false, build: EMPTY_SHAPE, buildAt: 1, left: null }

/** The place as kept, filled in. Earlier versions had screens: Build is the editor now, the rest is the song. */
export function readPlace(kept: Partial<Place> & { view?: string }): Place {
  const p = { ...START, ...kept }
  return {
    song: p.song,
    section: p.section,
    at: p.at,
    chord: p.chord,
    frets: p.frets,
    inv: p.inv,
    mode: readMode(p.mode),
    edit: kept.edit ?? kept.view === 'build',
    build: p.build,
    buildAt: p.buildAt,
    left: p.left,
  }
}
