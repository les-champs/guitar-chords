import { useLiveQuery } from 'dexie-react-hooks'
import { db, type OwnChord, type Saved } from './db'
import { chordFromId, chordId, chordName, makeChord, parseChord, withBass, type Chord } from './theory/chords'
import { mod12, pretty } from './theory/notes'
import { BEATS_PER_BAR, chordsIn, fingerings, fingeringsWith, keyName, numeralsText, progressionById, slotsOf, type Fingering, type Slot } from './theory/progressions'
import { STANDARD, tuningById } from './theory/tunings'
import { voicingFrom, voicingsFor } from './theory/library'

/**
 * Your notebook: chords and progressions you keep for songwriting.
 * Kept in this browser with the rest of your data, and in backups.
 */

/** Everything in the notebook, in your order. Undefined while loading. Progressions only: chord shapes live in Chords › Favorites. */
export function useNotebook(): Saved[] | undefined {
  return useLiveQuery(async () => (await db.saved.orderBy('order').toArray()).filter((s) => s.kind !== 'chord'), [])
}

type NewItem = Omit<Saved, 'id' | 'order' | 'createdAt' | 'note'> & { note?: string }

/** Add to the top of the notebook. Returns the new item's id. */
export async function addSaved(item: NewItem, now = Date.now()): Promise<number> {
  return db.transaction('rw', db.saved, async () => {
    const first = await db.saved.orderBy('order').first()
    return db.saved.add({ note: '', ...item, order: (first?.order ?? 0) - 1, createdAt: now })
  })
}

/** Start a new progression of your own and open it. */
export async function writeNew(onPick: (id: number) => void) {
  onPick(await addSaved({ kind: 'own', chords: '', items: [], title: '' }))
}

export async function updateSaved(id: number, changes: Partial<Saved>) {
  await db.saved.update(id, changes)
}

/** Take something out. Returns it, so it can be put back (Undo). */
export async function removeSaved(id: number): Promise<Saved | undefined> {
  return db.transaction('rw', db.saved, async () => {
    const s = await db.saved.get(id)
    await db.saved.delete(id)
    return s
  })
}

export async function restoreSaved(s: Saved) {
  await db.saved.put(s)
}

/** Move one place up (-1) or down (+1) the list. */
export async function moveSaved(id: number, dir: 1 | -1) {
  await db.transaction('rw', db.saved, async () => {
    const list = await db.saved.orderBy('order').toArray()
    const i = list.findIndex((s) => s.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    await db.saved.bulkPut(list.map((s, n) => ({ ...s, order: n })))
  })
}

/** The notebook entry for this exact chord shape, if you've saved it. */
export const findChord = (items: Saved[] | undefined, chord: string, frets: number[], tuning: string) =>
  items?.find((s) => s.kind === 'chord' && s.chord === chord && s.tuning === tuning && s.frets?.join() === frets.join())

/** The notebook entry for this progression in this key, if you've saved it. */
export const findProg = (items: Saved[] | undefined, prog: string, key: number) => items?.find((s) => s.kind === 'prog' && s.prog === prog && mod12(s.key ?? 0) === mod12(key))

// ── Your own progressions ──

/**
 * Read chords typed as bars: spaces (or |) between bars, a comma inside a bar for
 * two (or four) chords sharing it: "Am F C,G G". Dashes between chords are ignored.
 * Gives the bars with the chords' names tidied ("am" → "Am"), and anything it couldn't read.
 */
export function parseBars(text: string): { bars: string[]; bad: string[] } {
  const bars: string[] = []
  const bad: string[] = []
  const tokens = text
    .replace(/\|/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !/^[–—-]+$/.test(t))
  for (const tok of tokens) {
    const parts = tok.split(',').filter(Boolean)
    if (!parts.length) continue
    if (parts.length === 3 || parts.length > 4) {
      bad.push(`${parts.join(',')} (a bar holds 1, 2 or 4 chords)`)
      continue
    }
    const chords = parts.map((p) => parseChord(p))
    chords.forEach((c, i) => {
      if (!c) bad.push(parts[i])
    })
    if (chords.every(Boolean)) bars.push(chords.map((c) => chordName(c!)).join(','))
  }
  return { bars, bad }
}

/** The bars of a saved progression of your own, as names ("Am", "C,G"). */
export const ownBars = (s: Saved) => ownBarsOf(ownItems(s)).map((bar) => bar.map((c) => c.name).join(','))

/**
 * Your own progression chord by chord, exactly as you added it. Progressions saved before
 * `items` existed are read from their typed chords and picked shapes (standard tuning).
 */
export function ownItems(s: Saved): OwnChord[] {
  if (s.items) return s.items
  const out: OwnChord[] = []
  let i = 0
  for (const bar of parseBars(s.chords ?? '').bars) {
    bar.split(',').forEach((name, j) => {
      const c = parseChord(name)
      const frets = s.shapes?.[i++] ?? null
      if (c) out.push({ chord: chordId(c), name: chordName(c), ...(frets ? { frets, tuning: 'standard' } : {}), ...(j > 0 ? { shared: true } : {}) })
    })
  }
  return out
}

/** Chords grouped into bars: a chord marked `shared` sits in the bar of the chord before it. */
export function ownBarsOf<T extends { shared?: boolean }>(items: T[]): T[][] {
  const bars: T[][] = []
  for (const it of items) {
    if (it.shared && bars.length && bars[bars.length - 1].length < 4) bars[bars.length - 1].push(it)
    else bars.push([it])
  }
  return bars
}

/**
 * The change to save when your chords change: the chords themselves, their names as text
 * (for the list and search), and back to your own shapes (a capo picked earlier would hide
 * the chord you just added).
 */
export function ownPatch(items: OwnChord[]): Partial<Saved> {
  const tidy = items.map((it, i) => ({ ...it, shared: i > 0 && it.shared ? true : undefined }))
  const chords = ownBarsOf(tidy)
    .map((bar) => bar.map((c) => c.name).join(','))
    .join(' ')
  return { items: tidy, chords, shapes: undefined, capo: null }
}

/** The chord an item stands for (null if it used a chord type you've since deleted). */
export const ownChord = (it: OwnChord): Chord | null => chordFromId(it.chord) ?? parseChord(it.name)

/** A chord moved up by some semitones (down when negative). */
export function shiftChord(c: Chord, shift: number): Chord {
  if (!mod12(shift)) return c
  const moved = makeChord(c.root + shift, c.quality.id)
  return c.bass ? withBass(moved, c.bass.pc + shift) : moved
}

/** A move in semitones said the short way round: +7 is "down 5". */
export function shiftText(shift: number): string {
  const s = ((mod12(shift) + 5) % 12) - 5
  return s === 0 ? 'as written' : `${s > 0 ? 'up' : 'down'} ${Math.abs(s)} fret${Math.abs(s) > 1 ? 's' : ''}`
}

// ── Showing an entry ──

/** The chords of a saved progression, laid out for playing: slots, the chords you hear, and ways to finger them. */
export interface Sequence {
  bars: number
  slots: Slot[]
  /** Numerals for library progressions; empty for your own. */
  labels: string[]
  heard: Chord[]
  options: Fingering[]
  /** Your own progression: the first option uses the exact shapes you picked (with a capo when they can't slide to the key). */
  mine?: boolean
  /** Your own progression: each chord's name as shown (your custom name, or moved to the key). */
  names?: string[]
}

/**
 * A shape moved up or down the neck by some semitones, the short way round.
 * Null when it can't move (open strings) or would run off the neck.
 */
export function moveShape(frets: number[], shift: number): number[] | null {
  const s = ((mod12(shift) + 5) % 12) - 5
  if (!s) return frets
  if (frets.includes(0)) return null
  for (const n of [s, s + 12, s - 12]) {
    const moved = frets.map((f) => (f < 0 ? f : f + n))
    if (moved.every((f) => f < 0 || (f >= 1 && f <= 15))) return moved
  }
  return null
}

/** The highest capo used to keep your exact open-string shapes in another key. */
const MAX_OWN_CAPO = 9

export function sequenceOf(s: Saved, known?: Set<string>): Sequence | null {
  if (s.kind === 'prog') {
    const p = progressionById(s.prog ?? '')
    if (!p) return null
    const key = s.key ?? 0
    const slots = slotsOf(p)
    return { bars: p.numerals.length, slots, labels: slots.map((x) => x.numeral), heard: chordsIn(p, key), options: fingerings(p, key, known) }
  }
  if (s.kind === 'own') {
    // Chords of a type you've since deleted can't be played: they're left out.
    const items = ownItems(s)
      .map((it) => ({ it, chord: ownChord(it) }))
      .filter((x): x is { it: OwnChord; chord: Chord } => !!x.chord)
    const barsOf = ownBarsOf(items.map((x, i) => ({ ...x, shared: i > 0 && x.it.shared })))
    const slots: Slot[] = []
    barsOf.forEach((bar, b) => {
      const beats = BEATS_PER_BAR / bar.length
      bar.forEach((x, j) => slots.push({ numeral: x.it.name, bar: b, start: b * BEATS_PER_BAR + j * beats, beats }))
    })
    const flat = barsOf.flat()
    const base = flat.map((x) => x.chord)
    const shift = s.shift ?? 0
    let options = fingeringsWith((capo) => base.map((c) => shiftChord(c, shift - capo)), known)
    // The shapes you picked come first, each in the tuning you built it in. In another key they
    // slide along the neck; when one can't slide (it has open strings), you keep your exact
    // shapes and put a capo on instead.
    const raw = flat.map((x) => x.it.frets ?? null)
    const tunings = flat.map((x) => (x.it.frets ? (tuningById(x.it.tuning ?? 'standard') ?? STANDARD) : STANDARD))
    const moved = raw.map((f) => (f ? moveShape(f, shift) : null))
    const allSlide = raw.every((f, i) => !f || moved[i])
    const capo = allSlide ? 0 : mod12(shift) <= MAX_OWN_CAPO ? mod12(shift) : -1
    let mine = false
    if (raw.some(Boolean) && capo >= 0) {
      const frets = capo ? raw : moved
      const shapes = base.map((c) => shiftChord(c, shift - capo))
      const at = options.find((o) => o.capo === capo)
      const voicings = shapes.map((c, i) => (frets[i] ? voicingFrom(frets[i]!) : (at?.voicings[i] ?? voicingsFor(c, undefined, 1)[0])))
      if (voicings.every(Boolean)) {
        options = [{ capo, shapes, voicings, effort: -1, tunings }, ...options.filter((o) => o.capo !== capo)]
        mine = true
      }
    }
    const heard = base.map((c) => shiftChord(c, shift))
    return {
      bars: barsOf.length,
      slots,
      labels: slots.map(() => ''),
      heard,
      options,
      mine,
      names: flat.map((x, i) => (mod12(shift) ? chordName(heard[i]) : x.it.name)),
    }
  }
  return null
}

/** What the entry is called in the list. */
export function savedTitle(s: Saved): string {
  if (s.kind === 'chord') return s.title || (s.chord ? chordName(chordFromId(s.chord) ?? makeChord(0, 'maj')) : 'Chord')
  if (s.kind === 'prog') return s.title || progressionById(s.prog ?? '')?.name || 'Progression'
  return s.title?.trim() || 'Untitled progression'
}

/** The line under the title: the shape, the key and numerals, or your chords. */
export function savedSub(s: Saved): string {
  if (s.kind === 'chord') {
    const t = tuningById(s.tuning ?? 'standard')
    const frets = (s.frets ?? []).map((f) => (f < 0 ? 'x' : f > 9 ? `(${f})` : String(f))).join('')
    return `${frets}${t && t.id !== 'standard' ? ` · ${t.name.toLowerCase()}` : ''}`
  }
  if (s.kind === 'prog') {
    const p = progressionById(s.prog ?? '')
    return p ? pretty(`in ${keyName(s.key ?? 0, p.minor)} · ${numeralsText(p, ' ')}`) : ''
  }
  const seq = sequenceOf(s)
  if (!seq || !seq.heard.length) return 'No chords yet'
  return pretty((seq.names ?? seq.heard.map(chordName)).join(' '))
}

/** Your own copy of a progression, chord by chord (easiest shapes, so you can pick your own). */
export function itemsOf(seq: Sequence): OwnChord[] {
  return seq.slots.map((sl, i) => ({ chord: chordId(seq.heard[i]), name: seq.names?.[i] ?? chordName(seq.heard[i]), ...(i > 0 && seq.slots[i - 1].bar === sl.bar ? { shared: true } : {}) }))
}

/** Your own copy of a library progression, as chords you can edit: "G D Em C". */
export function chordsText(seq: Sequence): string {
  return Array.from({ length: seq.bars }, (_, b) =>
    seq.slots
      .map((sl, i) => ({ sl, i }))
      .filter((x) => x.sl.bar === b)
      .map((x) => chordName(seq.heard[x.i]))
      .join(','),
  ).join(' ')
}
