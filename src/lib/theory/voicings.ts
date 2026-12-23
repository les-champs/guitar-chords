import { chordPcs, requiredPcs, type Chord } from './chords'
import { mod12 } from './notes'
import type { Tuning } from './tunings'

/**
 * A way to play a chord: one fret per string, low string first. -1 = muted, 0 = open.
 * Fingers: 0 = none, 1 = index … 4 = little finger.
 */
export interface Voicing {
  frets: number[]
  fingers: number[]
  /** The index finger laid across several strings at one fret. Strings are indexes, low string = 0. */
  barre?: { fret: number; from: number; to: number; finger?: number }
  /** Hand-picked (a standard chord chart shape) rather than worked out by the generator. */
  curated?: boolean
  /** One you built or saved yourself (kept in your notebook). */
  mine?: boolean
  /** Lower is easier. */
  difficulty: number
}

export const MUTED = -1

/** "x32010" → [-1,3,2,0,1,0]. Frets of 10 and up go in brackets: "x(10)(12)…". */
export function parseFrets(s: string): number[] {
  const out: number[] = []
  const re = /\((\d+)\)|([xX\d])/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) out.push(m[1] ? Number(m[1]) : /x/i.test(m[2]) ? MUTED : Number(m[2]))
  if (out.length !== 6) throw new Error(`Need 6 strings: ${s}`)
  return out
}

/** [-1,3,2,0,1,0] → "x32010". */
export function formatFrets(frets: number[]): string {
  return frets.map((f) => (f < 0 ? 'x' : f > 9 ? `(${f})` : String(f))).join('')
}

/** The MIDI note each string plays (null when muted). */
export function voicingNotes(frets: number[], tuning: Tuning): (number | null)[] {
  return frets.map((f, i) => (f < 0 ? null : tuning.notes[i] + f))
}

/**
 * Pick fingers for a shape, the way chord charts do: lowest fret gets the index
 * finger, then upwards; on one fret, thicker strings first. When more than four
 * strings are fretted, or a barre saves a finger (the small F, xx3211), the index
 * finger lies across the lowest fret.
 * Returns null when a hand couldn't play it.
 */
export function assignFingers(frets: number[]): Pick<Voicing, 'fingers' | 'barre'> | null {
  const fretted = frets.map((f, s) => ({ f, s })).filter((n) => n.f > 0)
  if (!fretted.length) return { fingers: frets.map(() => 0) }
  const min = Math.min(...fretted.map((n) => n.f))

  // Fingers from `first` upwards, in fret order; null if they run out.
  const place = (list: typeof fretted, first: number, fingers: number[]): boolean => {
    let prev = first - 1
    const sorted = [...list].sort((a, b) => a.f - b.f || a.s - b.s)
    for (let i = 0; i < sorted.length; i++) {
      const left = sorted.length - 1 - i
      const finger = Math.min(Math.max(prev + 1, sorted[i].f - min + 1), 4 - left)
      if (finger <= prev || finger > 4) return false
      fingers[sorted[i].s] = finger
      prev = finger
    }
    return true
  }

  const plain = (): Pick<Voicing, 'fingers' | 'barre'> | null => {
    const fingers = frets.map(() => 0)
    return fretted.length <= 4 && place(fretted, 1, fingers) ? { fingers } : null
  }

  // Index finger across every string from the first one at the lowest fret to the
  // last one there. Nothing under it may be open or muted.
  const barred = (): Pick<Voicing, 'fingers' | 'barre'> | null => {
    const atMin = fretted.filter((n) => n.f === min).map((n) => n.s)
    const from = Math.min(...atMin)
    const to = Math.max(...atMin)
    if (to === from) return null
    for (let s = from; s <= to; s++) if (frets[s] < min) return null
    const fingers = frets.map(() => 0)
    for (const s of atMin) fingers[s] = 1
    const rest = fretted.filter((n) => n.f > min)
    if (rest.length > 3 || !place(rest, 2, fingers)) return null
    return { fingers, barre: { fret: min, from, to } }
  }

  const a = plain()
  const b = barred()
  if (a && b && fretted.length >= 4 && fingerCount(b.fingers) < fingerCount(a.fingers)) return b
  return a ?? b
}

const fingerCount = (fingers: number[]) => new Set(fingers.filter((f) => f > 0)).size

export interface Match {
  /** Plays every note the chord needs, and nothing outside it. */
  ok: boolean
  missing: number[]
  extra: number[]
  /** The lowest note played is the root (for a slash chord: its bass note). */
  rootInBass: boolean
}

export function matchChord(frets: number[], tuning: Tuning, chord: Chord): Match {
  const notes = voicingNotes(frets, tuning).filter((n): n is number => n != null)
  const pcs = new Set(notes.map(mod12))
  const all = chordPcs(chord)
  const missing = requiredPcs(chord).filter((p) => !pcs.has(p))
  const extra = [...pcs].filter((p) => !all.includes(p))
  const bass = notes.length ? Math.min(...notes) : null
  return { ok: !missing.length && !extra.length, missing, extra, rootInBass: bass != null && mod12(bass) === (chord.bass?.pc ?? chord.root) }
}

/** How hard a shape is to play: lower is easier. Used to rank generated shapes. */
export function difficulty(frets: number[], v: Pick<Voicing, 'fingers' | 'barre'>, chord?: Chord, tuning?: Tuning): number {
  const fretted = frets.filter((f) => f > 0)
  const sounding = frets.filter((f) => f >= 0).length
  const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0
  const low = fretted.length ? Math.min(...fretted) : 0
  const high = fretted.length ? Math.max(...fretted) : 0
  const first = frets.findIndex((f) => f >= 0)
  const last = frets.length - 1 - [...frets].reverse().findIndex((f) => f >= 0)
  let inner = 0
  for (let s = first; s <= last; s++) if (frets[s] < 0) inner++
  const topMuted = frets.length - 1 - last
  let d = fingerCount(v.fingers) + span * 1.2 + low * 0.25 + inner * 3.5 + topMuted * 1.4 + first * 0.5 + (6 - sounding) * 0.7
  // Open strings make a shape easier near the nut; high up the neck they're an odd stretch of sound.
  for (let s = 0; s < frets.length; s++) {
    if (frets[s] !== 0) continue
    d += high <= 5 ? -0.3 : 0.3
    // An open string squeezed between fretted ones a stretch apart (10321x) is awkward.
    const below = frets[s - 1] ?? -1
    const above = frets[s + 1] ?? -1
    if (below > 0 && above > 0 && Math.abs(below - above) >= 2) d += 1.5
  }
  if (v.barre) d += 1 + (v.barre.to - v.barre.from) * 0.1
  if (chord && tuning) {
    // Leaving out an optional note (the 5th) is fine, but a full chord is a little better.
    const have = new Set(voicingNotes(frets, tuning).filter((n): n is number => n != null).map(mod12))
    d += chordPcs(chord).filter((p) => !have.has(p)).length * 0.8
  }
  return Math.round(d * 10) / 10
}

export interface GenerateOptions {
  /** How many shapes to return. */
  limit?: number
  /** The highest fret to use. */
  maxFret?: number
}

/**
 * Work out playable shapes for any chord in any tuning.
 * Rules: the lowest note is the root (a slash chord's bass); every needed note is there; at most one
 * muted string in the middle; frets within a four-fret stretch; four fingers
 * (a barre counts as one).
 */
export function generateVoicings(chord: Chord, tuning: Tuning, opts: GenerateOptions = {}): Voicing[] {
  const { limit = 16, maxFret = 15 } = opts
  const pcs = new Set(chordPcs(chord))
  const need = requiredPcs(chord)
  const needBits = need.reduce((bits, pc) => bits | (1 << pc), 0)
  const minStrings = chord.quality.tones.length <= 2 ? 2 : Math.min(4, Math.max(3, need.length))
  const found = new Map<string, Voicing>()
  const n = tuning.notes.length
  const hasFifth = chord.quality.tones.some(([t]) => t === 7)
  // A slash chord's lowest note is its bass, always.
  const bassOk = new Set(chord.bass ? [chord.bass.pc] : [chord.root, ...(hasFifth ? [mod12(chord.root + 7)] : [])])

  for (let base = 1; base <= maxFret - 3; base++) {
    const options = tuning.notes.map((open) => {
      const o: number[] = [MUTED]
      if (pcs.has(mod12(open))) o.push(0)
      for (let f = base; f <= base + 3; f++) if (pcs.has(mod12(open + f))) o.push(f)
      return o
    })
    const frets = new Array<number>(n).fill(MUTED)
    // `gaps`: strings skipped so far with a sounding one on both sides; `skipped`: since the last sounding one.
    // `have`: the notes so far, a bit for each. `top`: a finger is on the last fret of the stretch.
    const walk = (s: number, started: boolean, gaps: number, skipped: number, have: number, top: boolean) => {
      if (s === n) {
        // Without a finger on its last fret, a shape has already come up one position lower.
        if ((top || base === 1) && (have & needBits) === needBits) consider(frets.slice())
        return
      }
      for (const f of options[s]) {
        // The first string that sounds must be the root (or the 5th, as in open G's open strum).
        if (!started && f >= 0 && !bassOk.has(mod12(tuning.notes[s] + f))) continue
        frets[s] = f
        if (f < 0) walk(s + 1, started, gaps, started ? skipped + 1 : 0, have, top)
        // At most one skipped string in the middle.
        else if (gaps + skipped <= 1) walk(s + 1, true, gaps + skipped, 0, have | (1 << mod12(tuning.notes[s] + f)), top || f === base + 3)
      }
      frets[s] = MUTED
    }
    walk(0, false, 0, 0, 0, false)
  }

  function consider(frets: number[]) {
    const key = frets.join(',')
    if (found.has(key)) return
    const sounding = frets.filter((f) => f >= 0)
    if (sounding.length < minStrings) return
    const first = frets.findIndex((f) => f >= 0)
    const last = n - 1 - [...frets].reverse().findIndex((f) => f >= 0)
    let inner = 0
    for (let s = first; s <= last; s++) if (frets[s] < 0) inner++
    if (inner > 1) return
    const fretted = frets.filter((f) => f > 0)
    if (fretted.length && Math.max(...fretted) - Math.min(...fretted) > 3) return
    const have = new Set(voicingNotes(frets, tuning).filter((x): x is number => x != null).map(mod12))
    if (!need.every((p) => have.has(p))) return
    const hand = assignFingers(frets)
    if (!hand) return
    // The lowest note, by pitch: with a high fret on a thick string, the next string's open note can be lower.
    const bass = mod12(Math.min(...voicingNotes(frets, tuning).filter((x): x is number => x != null)))
    if (!bassOk.has(bass)) return
    const fifthBass = !chord.bass && bass !== chord.root
    // A 5th in the bass is only worth it when most strings ring (C/G, open G's 000000).
    if (fifthBass && sounding.length < 5) return
    // (No cost for an open-tuning strum of every string, like open G's 000000.)
    const fifthCost = !fifthBass || fretted.length === 0 ? 0 : sounding.length === 6 ? 1.5 : 2.5
    // A slash chord is about its bass line: the bass belongs on a thick string, not up on the G string.
    const slashCost = chord.bass ? Math.max(0, first - 1) * 1.5 : 0
    found.set(key, { frets, ...hand, difficulty: Math.round((difficulty(frets, hand, chord, tuning) + fifthCost + slashCost) * 10) / 10 })
  }

  // Easiest first, but spread up the neck: at most five shapes start on any one fret,
  // so the list isn't ten near-copies of the open shape.
  const list = [...found.values()].sort((a, b) => a.difficulty - b.difficulty)
  const perFret = new Map<number, number>()
  const out: Voicing[] = []
  for (const v of list) {
    const fretted = v.frets.filter((f) => f > 0)
    const at = fretted.length ? Math.min(...fretted) : 0
    const used = perFret.get(at) ?? 0
    if (used >= 5) continue
    perFret.set(at, used + 1)
    out.push(v)
    if (out.length >= limit) break
  }
  return out
}
