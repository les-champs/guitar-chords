import { FLAT_NAMES, mod12, SHARP_NAMES } from './notes'

/** Six open-string notes as MIDI numbers, from the low (thick) string to the high one. */
export interface Tuning {
  id: string
  name: string
  notes: number[]
}

export const STANDARD: Tuning = { id: 'standard', name: 'Standard', notes: [40, 45, 50, 55, 59, 64] }

export const TUNINGS: Tuning[] = [
  STANDARD,
  { id: 'half-down', name: 'Half step down', notes: [39, 44, 49, 54, 58, 63] },
  { id: 'whole-down', name: 'Whole step down', notes: [38, 43, 48, 53, 57, 62] },
  { id: 'drop-d', name: 'Drop D', notes: [38, 45, 50, 55, 59, 64] },
  { id: 'double-drop-d', name: 'Double drop D', notes: [38, 45, 50, 55, 59, 62] },
  { id: 'dadgad', name: 'DADGAD', notes: [38, 45, 50, 55, 57, 62] },
  { id: 'open-g', name: 'Open G', notes: [38, 43, 50, 55, 59, 62] },
  { id: 'open-d', name: 'Open D', notes: [38, 45, 50, 54, 57, 62] },
  { id: 'open-e', name: 'Open E', notes: [40, 47, 52, 56, 59, 64] },
  { id: 'open-c', name: 'Open C', notes: [36, 43, 48, 55, 60, 64] },
]

export function tuningById(id: string): Tuning | undefined {
  const preset = TUNINGS.find((t) => t.id === id)
  if (preset || !id.startsWith('custom:')) return preset
  const notes = id.slice(7).split(',').map(Number)
  if (notes.length !== 6 || notes.some((n) => !Number.isInteger(n) || n < 28 || n > 76)) return undefined
  return { id, name: 'Custom', notes }
}

/** How far each string is from standard tuning, in semitones (low string first). */
export function offsetsFrom(t: Tuning, base: Tuning = STANDARD): number[] {
  return t.notes.map((n, i) => n - base.notes[i])
}

/** Most a string may be nudged from standard: further and it goes slack or snaps. */
export const MAX_NUDGE = { down: -5, up: 3 }

/** "E A D G B E", using flats when the tuning is tuned down (Eb Ab Db …). */
export function tuningLabel(notes: number[]): string {
  // Tuned-down sets have an Eb, Bb or Db somewhere; open D (F#) and open E (G#) read better with sharps.
  const flats = notes.some((n) => [1, 3, 10].includes(mod12(n)))
  return notes.map((n) => (flats ? FLAT_NAMES : SHARP_NAMES)[mod12(n)]).join(' ')
}

/** The tuning, said short ("DADGAD", "D A D G B D" for one of your own); nothing for standard. */
export function tuningTag(t: Tuning | undefined): string {
  if (!t || t.id === 'standard') return ''
  return t.id.startsWith('custom:') ? tuningLabel(t.notes) : t.name
}

/** A tuning made by moving strings up or down from another: offsets in semitones, low string first. */
export function retune(base: Tuning, offsets: number[]): Tuning {
  const notes = base.notes.map((n, i) => n + (offsets[i] ?? 0))
  const preset = TUNINGS.find((t) => t.notes.every((n, i) => n === notes[i]))
  if (preset) return preset
  return { id: `custom:${notes.join(',')}`, name: 'Custom', notes }
}
