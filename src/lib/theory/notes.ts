/**
 * Notes and spelling.
 *
 * A pitch class (pc) is a note name without its octave: 0 = C, 1 = C#/Db … 11 = B.
 * MIDI numbers carry the octave too: 40 = the low E string, 64 = the high E string.
 */

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11]

/** The usual guitar names for each pitch class. */
export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
/** Names for a major-type chord's root (as written on most chord charts). */
export const MAJOR_ROOT_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
/** Names for a minor-type chord's root (G#m and C#m, not Abm and Dbm). */
export const MINOR_ROOT_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

export const mod12 = (n: number) => ((n % 12) + 12) % 12

export interface NoteName {
  pc: number
  /** Index into LETTERS. */
  letter: number
  /** As typed, normalised: "C#", "Bb", "E". */
  name: string
}

/** "c#", "Db", "B♭", "E" → its pitch class and letter. */
export function parseNote(input: string): NoteName | null {
  const m = /^([A-Ga-g])([#♯b♭]{0,2})$/.exec(input.trim())
  if (!m) return null
  const letter = LETTERS.indexOf(m[1].toUpperCase() as (typeof LETTERS)[number])
  const acc = m[2].replace(/♯/g, '#').replace(/♭/g, 'b')
  const shift = [...acc].reduce((n, c) => n + (c === '#' ? 1 : -1), 0)
  return { pc: mod12(LETTER_PC[letter] + shift), letter, name: LETTERS[letter] + acc }
}

/**
 * The correctly spelled note `semitones` above `root`, as the given scale degree.
 * spell('A', 4, 3) = 'C#' (the major 3rd of A); spell('Eb', 7, 5) = 'Bb'.
 */
export function spell(root: string, semitones: number, degree: number): string {
  const r = parseNote(root)
  if (!r) throw new Error(`Not a note: ${root}`)
  const letter = (r.letter + degree - 1) % 7
  const target = mod12(r.pc + semitones)
  // How far the plain letter is from the target, as -6..5 semitones.
  const diff = mod12(target - LETTER_PC[letter] + 6) - 6
  const acc = diff > 0 ? '#'.repeat(diff) : 'b'.repeat(-diff)
  return LETTERS[letter] + acc
}

/** Show # and b as proper ♯ and ♭ signs. */
export function pretty(name: string): string {
  return name.replace(/#/g, '♯').replace(/(?<=[A-G♯])b/g, '♭')
}

export function midiToPc(midi: number): number {
  return mod12(midi)
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

/** 40 → "E2". */
export function midiName(midi: number, flats = false): string {
  return (flats ? FLAT_NAMES : SHARP_NAMES)[mod12(midi)] + (Math.floor(midi / 12) - 1)
}
