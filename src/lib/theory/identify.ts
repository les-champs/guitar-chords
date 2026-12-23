import { chordId, findQuality, makeChord, QUALITIES, rootName, withBass, intervalLabel, type Chord, type Quality, type Tone } from './chords'
import { mod12 } from './notes'
import type { Tuning } from './tunings'
import { voicingNotes } from './voicings'

/**
 * Name a shape: which chords have exactly these notes.
 *
 * A chord fits when every note played belongs to it and every note it needs is
 * played (the 5th may be left out, as on chord charts). The lowest note decides
 * the slash: a chord tone other than the root makes an inversion (C/E), a note from
 * outside the chord makes a slash chord over it (D/C).
 */
export interface Reading {
  chord: Chord
  /** Lower is the more natural name. */
  score: number
  /** Optional notes the chord has that the shape leaves out (usually the 5th). */
  missing: number[]
  /** The lowest note isn't the root. */
  slash: boolean
}

export interface Identified {
  /** Every different note, as pitch classes. */
  pcs: number[]
  /** The lowest note played. */
  bass: number | null
  /** Ways to name it, the most natural first. Empty when it's not a chord the app knows. */
  readings: Reading[]
}

export function shapePcs(frets: number[], tuning: Tuning): { pcs: number[]; bass: number | null } {
  const notes = voicingNotes(frets, tuning).filter((n): n is number => n != null)
  if (!notes.length) return { pcs: [], bass: null }
  // In string order, lowest string first, so the list reads like the shape.
  const pcs = [...new Set(notes.map(mod12))]
  return { pcs, bass: mod12(Math.min(...notes)) }
}

export function identify(frets: number[], tuning: Tuning): Identified {
  const { pcs, bass } = shapePcs(frets, tuning)
  return { pcs, bass, readings: bass == null ? [] : readNotes(pcs, bass) }
}

/** Every chord name that fits these notes over this bass, the most natural first. */
export function readNotes(pcs: number[], bass: number): Reading[] {
  const have = new Set(pcs)
  if (have.size < 2) return []
  const out = new Map<string, Reading>()
  QUALITIES.forEach((q, qi) => {
    for (const root of have) {
      const tones = new Set(q.tones.map(([s]) => mod12(root + s)))
      const needed = q.tones.filter(([s]) => !(q.optional ?? []).includes(s)).map(([s]) => mod12(root + s))
      // The bass may be the one note from outside the chord (D/C).
      const outside = !tones.has(bass)
      const upper = outside ? [...have].filter((p) => p !== bass) : [...have]
      if (!upper.every((p) => tones.has(p))) continue
      if (!needed.every((p) => have.has(p))) continue
      const missing = [...tones].filter((p) => !have.has(p))
      // Over a bass from outside the chord, the rest must be the whole chord: "Emadd9 (no 5) over C" is no name for C E G F♯.
      if (outside && (missing.length || upper.length < 3)) continue
      const slash = bass !== root
      // An inversion has a real chord note in the bass (3rd, 5th, 7th), not a 9th or 13th, and leaves out at most one note.
      if (slash && !outside && (missing.length > 1 || q.tones.some(([s]) => s >= 12 && mod12(root + s) === bass))) continue
      // Common chord types come first in QUALITIES; yours count as fairly common (you made them to be found).
      // A root in the bass beats any slash reading: Bm7♭5 over Dm/B.
      const score = (q.custom ? 1.5 : qi * 0.15) + missing.length * 0.6 + (slash ? (outside ? 6 : 4) : 0)
      const plain = makeChord(root, q.id)
      const chord = slash ? withBass(plain, bass) : plain
      const id = chordId(chord)
      const prev = out.get(id)
      if (!prev || prev.score > score) out.set(id, { chord, score, missing, slash })
    }
  })
  return [...out.values()].sort((a, b) => a.score - b.score)
}

// ── Chord types you make yourself ──

/**
 * The scale step each interval is written as, given what else is in the chord:
 * a 2nd beside a 3rd is a 9th, a 4th beside a 3rd an 11th, a 6th beside a 7th a 13th;
 * 6 semitones is a ♭5 unless there's a 5th too (then ♯11), 8 a ♯5 unless there's a 5th (then ♭13).
 */
export function tonesFrom(rel: number[]): Tone[] {
  const has = (s: number) => rel.includes(s)
  const third = has(3) || has(4)
  const fifth = has(7)
  const seventh = has(10) || has(11)
  const tones: Tone[] = [...new Set(rel.map(mod12))]
    .sort((a, b) => a - b)
    .map((s): Tone => {
      switch (s) {
        case 0: return [0, 1]
        case 1: return third || seventh ? [13, 2] : [1, 2]
        case 2: return third ? [14, 2] : [2, 2]
        case 3: return has(4) ? [15, 2] : [3, 3]
        case 4: return [4, 3]
        case 5: return third ? [17, 4] : [5, 4]
        case 6: return fifth || (has(4) && !has(3)) ? [18, 4] : [6, 5]
        case 7: return [7, 5]
        case 8: return fifth ? [20, 6] : [8, 5]
        case 9: return seventh && third ? [21, 6] : [9, 6]
        case 10: return [10, 7]
        default: return [11, 7]
      }
    })
  return tones.sort((a, b) => a[0] - b[0])
}

/** "1 3 5 ♯11": the intervals of a chord type. */
export const intervalsText = (tones: Tone[]) => tones.map(([s, d]) => intervalLabel(s, d)).join(' ')

/**
 * A name to suggest for a new chord type: the closest built-in type with the extra
 * notes added ("maj7(add♯11)"), or the bare intervals when nothing is close ("(♭2,4)").
 */
export function suggestSuffix(tones: Tone[]): string {
  const rel = new Set(tones.map(([s]) => mod12(s)))
  let best: { q: Quality; covered: number } | null = null
  for (const q of QUALITIES) {
    if (q.custom || q.id === '5') continue
    const t = new Set(q.tones.map(([s]) => mod12(s)))
    const needed = q.tones.filter(([s]) => !(q.optional ?? []).includes(s)).map(([s]) => mod12(s))
    if (!needed.every((s) => rel.has(s)) || ![...t].every((s) => rel.has(s) || (q.optional ?? []).some((o) => mod12(o) === s))) continue
    const covered = [...t].filter((s) => rel.has(s)).length
    if (!best || covered > best.covered) best = { q, covered }
  }
  if (!best) return `(${tones.filter(([s]) => s !== 0).map(([s, d]) => intervalLabel(s, d)).join(',')})`
  const own = new Set(best.q.tones.map(([s]) => mod12(s)))
  const extra = tones.filter(([s]) => !own.has(mod12(s)))
  const dropped = best.q.tones.filter(([s]) => s !== 0 && !rel.has(mod12(s)) && s % 12 !== 7)
  let suffix = best.q.suffix
  if (extra.length) suffix += `(add${extra.map(([s, d]) => intervalLabel(s, d)).join(',')})`
  if (dropped.length) suffix += `(no${dropped.map(([s, d]) => intervalLabel(s, d)).join(',')})`
  return suffix || 'add'
}

/** A chord type built from notes, with `root` as its root: ready to show, not yet kept. */
export function draftQuality(pcs: number[], root: number, suffix?: string, name?: string): Quality {
  const tones = tonesFrom(pcs.map((p) => mod12(p - root)))
  const minorish = tones.some(([s]) => s === 3) && !tones.some(([s]) => s === 4)
  return {
    id: 'draft',
    suffix: suffix ?? suggestSuffix(tones),
    name: name?.trim() || `chord with ${intervalsText(tones)}`,
    tones,
    optional: tones.length >= 4 && tones.some(([s]) => s === 7) ? [7] : undefined,
    group: 'mine',
    minorish,
    custom: true,
  }
}

/** The draft as a chord to show (it uses the draft type, so it isn't one the app can look up by id). */
export function draftChord(pcs: number[], root: number, bass: number | null, suffix?: string, name?: string): Chord {
  const q = draftQuality(pcs, root, suffix, name)
  const c: Chord = { root, quality: q, rootName: rootName(root, q) }
  return bass == null ? c : withBass(c, bass)
}

/** Why a name can't be used for a new chord type, or null when it's fine. */
export function suffixProblem(suffix: string): string | null {
  const s = suffix.trim()
  if (!s) return 'Give it a name, like add♯11 or (no3).'
  if (/[\s/]/.test(s)) return 'No spaces or slashes in the name (C/G is read as a slash chord).'
  if (/^[#♯b♭]/.test(s)) return "Don't start with ♯ or ♭: Cb5 would read as C-flat 5. Try add♭5 or (♭5)."
  if (s.length > 14) return 'Keep it short: 14 characters at most.'
  const q = findQuality(s)
  if (q) return `${s} already means ${q.name}.`
  return null
}
