import { chordId, GROUPS, makeChord, QUALITIES, type Chord } from './theory/chords'
import type { LibraryChord } from './theory/library'
import type { Voicing } from './theory/voicings'

/** Chords' left list: in learning order, every chord by root, your favourite shapes, your custom shapes. */
export type LibraryMode = 'useful' | 'all' | 'favs' | 'custom'

/** The window of frets to draw: from the nut when the shape fits in five frets, else from its lowest fret. */
export function fretWindow(frets: number[]): { start: number; rows: number } {
  const fretted = frets.filter((f) => f > 0)
  if (!fretted.length) return { start: 1, rows: 5 }
  const max = Math.max(...fretted)
  const min = Math.min(...fretted)
  const start = max <= 5 ? 1 : min
  return { start, rows: Math.max(5, max - start + 1) }
}

export function shapeTag(v: Voicing): string {
  const fretted = v.frets.filter((f) => f > 0)
  const low = fretted.length ? Math.min(...fretted) : 0
  const high = fretted.length ? Math.max(...fretted) : 0
  if (v.barre && v.barre.to - v.barre.from >= 3) return `Barre · fret ${v.barre.fret}`
  if (v.barre) return `Small barre · fret ${v.barre.fret}`
  if (!fretted.length) return 'Open strings'
  if (v.frets.includes(0) && high <= 4) return 'Open shape'
  return low >= 5 ? `Up the neck · fret ${low}` : `Near the nut · fret ${low}`
}

/** "x32010" for shapes low on the neck; "fret 8" for ones up high, where the numbers don't fit. */
export function shortShape(v: Voicing): string {
  if (v.frets.some((f) => f > 9)) return `fret ${Math.min(...v.frets.filter((f) => f > 0))}`
  return v.frets.map((f) => (f < 0 ? 'x' : f)).join('')
}

/** 1–5 bars from the difficulty score. */
export function difficultyBars(d: number): number {
  return Math.max(1, Math.min(5, Math.round((d - 1) / 2.4)))
}

/** The chords in the order the list shows them, for ↑/↓. */
export function listOrder(mode: LibraryMode, useful: LibraryChord[], current: Chord): string[] {
  if (mode === 'useful') return useful.map((c) => c.id)
  return GROUPS.flatMap((g) => QUALITIES.filter((q) => q.group === g.id).map((q) => chordId(makeChord(current.root, q.id))))
}

/**
 * Scroll a list so its current row is in view, moving only the list itself
 * (scrollIntoView would also scroll the page when the layout is stacked).
 */
export function scrollToCurrent(list: HTMLElement | null) {
  const row = list?.querySelector<HTMLElement>('[aria-current="true"]')
  if (!list || !row) return
  const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop
  if (top < list.scrollTop + 24) list.scrollTop = top - 24
  else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + row.offsetHeight - list.clientHeight + 8
}
