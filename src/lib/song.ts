import type { Section, Song, SongChord } from './db'
import { chordFromId, chordId, chordName, makeChord, parseChord, rootName, withBass, type Chord } from './theory/chords'
import { draftChord, identify } from './theory/identify'
import { detectKey, spellIn, type Key } from './theory/key'
import { easyShape, voicingsFor } from './theory/library'
import { mod12 } from './theory/notes'
import { fingeringsWith, uniqueChords } from './theory/progressions'
import { STANDARD, tuningById, type Tuning } from './theory/tunings'
import { sungText } from './words'

/**
 * What a song is made of, and every way to change one. All plain functions: they take a song and
 * give back a new one, so saving and undo (songs.ts) work the same for all of them.
 */

/** Where you are in a song: a chord is selected and the next one goes in after it. -1: before the first chord. */
export interface Cursor {
  section: string
  at: number
}

export const newId = () => Math.random().toString(36).slice(2, 10)

export const newSection = (name: string, chords: SongChord[] = []): Section => ({ id: newId(), name, chords })

export const blankSong = (): Omit<Song, 'id' | 'createdAt' | 'updatedAt'> => ({ title: '', sections: [newSection('Verse')], bar: 4, tempo: 92, capo: 0, note: '' })

export const songTitle = (s: Song) => s.title.trim() || 'Untitled'
export const allChordsOf = (s: Song) => s.sections.flatMap((x) => x.chords)
export const isEmpty = (s: Song) => !allChordsOf(s).length

// ── Chords ──

export const tuningOf = (c: SongChord): Tuning => tuningById(c.tuning) ?? STANDARD

/**
 * The chord to draw and name a song's chord by. Never fails: a shape without a chord type (or whose
 * type you've deleted) is read from its notes, so it always shows and always plays.
 */
export function chordOf(c: Pick<SongChord, 'chord' | 'name' | 'frets' | 'tuning'>): Chord {
  const known = chordFromId(c.chord) ?? parseChord(c.name)
  if (known) return known
  const ident = identify(c.frets, tuningById(c.tuning) ?? STANDARD)
  return ident.readings[0]?.chord ?? draftChord(ident.pcs.length ? ident.pcs : [0], ident.bass ?? 0, ident.bass)
}

/** The song's key: the one you set, or the one its chords suggest. */
export function songKey(s: Song): Key | null {
  return s.key ?? detectKey(allChordsOf(s).map((c) => ({ chord: chordOf(c), beats: c.beats })))
}

/** The tuning most of the song's chords are in (null for an empty song). */
export function songTuning(s: Song): string | null {
  const n = new Map<string, number>()
  for (const c of allChordsOf(s)) n.set(c.tuning, (n.get(c.tuning) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

// ── The cursor ──

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export const sectionOf = (s: Song, id: string | null): Section => s.sections.find((x) => x.id === id) ?? s.sections[0]

/** The cursor, moved to somewhere that exists. */
export function fixCursor(s: Song, c: { section: string | null; at: number }): Cursor {
  const sec = sectionOf(s, c.section)
  return { section: sec.id, at: sec.id === c.section ? clamp(c.at, -1, sec.chords.length - 1) : sec.chords.length - 1 }
}

export const chordAt = (s: Song, c: Cursor): SongChord | undefined => sectionOf(s, c.section).chords[c.at]

/** One chord on or back, going on into the next section. */
export function stepCursor(s: Song, c: Cursor, dir: 1 | -1): Cursor {
  const i = s.sections.findIndex((x) => x.id === c.section)
  const at = c.at + dir
  if (at >= -1 && at < s.sections[i].chords.length) {
    // Going back from the first chord of a later section, skip its "before the first" stop.
    if (at >= 0 || i === 0) return { section: c.section, at }
  }
  const next = s.sections[i + dir]
  if (!next) return c
  return { section: next.id, at: dir === 1 ? Math.min(0, next.chords.length - 1) : next.chords.length - 1 }
}

// ── Changing chords ──

const withSection = (s: Song, id: string, f: (x: Section) => Section): Song => ({ ...s, sections: s.sections.map((x) => (x.id === id ? f(x) : x)) })
const withChords = (s: Song, id: string, f: (c: SongChord[]) => SongChord[]): Song => withSection(s, id, (x) => ({ ...x, chords: f(x.chords) }))

export function insertChords(s: Song, cur: Cursor, chords: SongChord[]): Song {
  const { section, at } = fixCursor(s, cur)
  return withChords(s, section, (cs) => [...cs.slice(0, at + 1), ...chords, ...cs.slice(at + 1)])
}

export const removeChord = (s: Song, cur: Cursor): Song => withChords(s, cur.section, (cs) => cs.filter((_, i) => i !== cur.at))

/** Change a chord in place. Picking another chord or shape makes that the one you wrote, so `home` goes. */
export const changeChord = (s: Song, cur: Cursor, to: Partial<Pick<SongChord, 'chord' | 'name' | 'frets' | 'tuning' | 'inv'>>): Song =>
  withChords(s, cur.section, (cs) => cs.map((c, i) => (i === cur.at ? { ...c, inv: undefined, ...to, home: undefined } : c)))

/** At the piano: which of the chord's notes is lowest in the right hand. */
export const setInversion = (s: Song, cur: Cursor, inv: number): Song => withChords(s, cur.section, (cs) => cs.map((c, i) => (i === cur.at ? { ...c, inv } : c)))

/** The longest a chord can be: two bars. */
export const maxBeats = (bar: number) => bar * 2

export const setBeats = (s: Song, cur: Cursor, beats: number): Song =>
  withChords(s, cur.section, (cs) => cs.map((c, i) => (i === cur.at ? { ...c, beats: clamp(Math.round(beats), 1, maxBeats(s.bar)) } : c)))

/** Take a chord out and put it in after `to` (counted before it was taken out). Gives the cursor on it in its new place. The word it was over isn't its word there. */
export function moveChord(s: Song, from: Cursor, to: Cursor): { song: Song; cursor: Cursor } {
  const c = s.sections.find((x) => x.id === from.section)?.chords[from.at]
  const target = s.sections.find((x) => x.id === to.section)
  if (!c || !target) return { song: s, cursor: from }
  const same = from.section === to.section
  const at = same && to.at >= from.at ? to.at - 1 : to.at
  if (same && at === from.at - 1) return { song: s, cursor: from }
  const song = insertChords(removeChord(s, from), { section: to.section, at }, [{ ...c, over: undefined }])
  return { song, cursor: { section: to.section, at: at + 1 } }
}

/** The lengths offered as keys: parts of a bar, a bar, two bars. */
export const lengthsFor = (bar: number) => (bar === 6 ? [1, 2, 3, 6, 12] : bar === 3 ? [1, 2, 3, 6] : [1, 2, 3, 4, 8])

// ── Sections ──

export const SECTION_NAMES = ['Intro', 'Verse', 'Pre-chorus', 'Chorus', 'Bridge', 'Solo', 'Outro']

/** What comes after what you have: verse, chorus, bridge, then back to a verse. */
export function nextSectionName(s: Song): string {
  const has = (n: string) => s.sections.some((x) => x.name.toLowerCase().startsWith(n.toLowerCase()))
  return ['Verse', 'Chorus', 'Bridge'].find((n) => !has(n)) ?? 'Verse'
}

/** A section added after another (or at the end). */
export function addSection(s: Song, section: Section, after?: string): Song {
  const i = s.sections.findIndex((x) => x.id === after)
  const at = i < 0 ? s.sections.length : i + 1
  return { ...s, sections: [...s.sections.slice(0, at), section, ...s.sections.slice(at)] }
}

export const editSection = (s: Song, id: string, to: Partial<Omit<Section, 'id' | 'chords'>>): Song => withSection(s, id, (x) => ({ ...x, ...to }))

/** Take a section out; the last one is emptied instead, so there's always somewhere to write. */
export const removeSection = (s: Song, id: string): Song =>
  s.sections.length > 1 ? { ...s, sections: s.sections.filter((x) => x.id !== id) } : { ...s, sections: [newSection('Verse')] }

export function moveSection(s: Song, id: string, dir: 1 | -1): Song {
  const i = s.sections.findIndex((x) => x.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= s.sections.length) return s
  const sections = [...s.sections]
  ;[sections[i], sections[j]] = [sections[j], sections[i]]
  return { ...s, sections }
}

/** Another section just like it. Its recordings stay with the first: each is in one place. */
export const copySection = (x: Section): Section => ({ ...x, id: newId(), takes: undefined })

// ── Recordings in the song ──

/** In a section, before another recording there or (null) after the last. */
export interface TakePlace {
  section: string
  before: number | null
}

/** Which section a recording is in, if any. */
export const takeSection = (s: Song, id: number): Section | undefined => s.sections.find((x) => x.takes?.includes(id))

/** Put a recording somewhere in the song, or (null) back with the song as a whole. */
export function placeTake(s: Song, id: number, to: TakePlace | null): Song {
  if (to?.before === id) return s
  const sections = s.sections.map((x) => {
    const was = x.takes ?? []
    const takes = was.filter((t) => t !== id)
    if (x.id === to?.section) {
      const i = to.before == null ? -1 : takes.indexOf(to.before)
      takes.splice(i < 0 ? takes.length : i, 0, id)
    }
    return takes.join() === was.join() ? x : { ...x, takes }
  })
  return sections.some((x, i) => x !== s.sections[i]) ? { ...s, sections } : s
}

// ── Moving the whole song ──

/** A chord moved up by some semitones (down when negative). */
export function shiftChord(c: Chord, shift: number): Chord {
  if (!mod12(shift)) return c
  // A shape without a chord type of its own keeps its drafted one.
  const moved: Chord = c.quality.id === 'draft' ? { root: mod12(c.root + shift), quality: c.quality, rootName: rootName(c.root + shift, c.quality) } : makeChord(c.root + shift, c.quality.id)
  return c.bass ? withBass(moved, c.bass.pc + shift) : moved
}

/**
 * A shape slid along the neck by some semitones, the short way round.
 * Null when it can't slide (open strings) or would run off the neck.
 */
export function slideShape(frets: number[], shift: number): number[] | null {
  const s = ((mod12(shift) + 5) % 12) - 5
  if (!s) return frets
  if (frets.includes(0)) return null
  for (const n of [s, s + 12, s - 12]) {
    const moved = frets.map((f) => (f < 0 ? f : f + n))
    if (moved.every((f) => f < 0 || (f >= 1 && f <= 15))) return moved
  }
  return null
}

/** The same shape with its open strings fretted: always the right notes, whatever the reach. */
export const fretOpen = (frets: number[], by: number) => frets.map((f) => (f < 0 ? f : f + by))

/** A chord in another key: its own shape slid along when it can slide, else the usual shape for the new chord. */
function transposeChord(c: SongChord, n: number): SongChord {
  const home = c.home ?? { chord: c.chord, name: c.name, frets: c.frets, by: 0 }
  const by = mod12(home.by + n)
  if (!by) return { chord: home.chord, name: home.name, frets: home.frets, tuning: c.tuning, beats: c.beats, over: c.over, inv: c.inv }
  const to = shiftChord(chordOf({ ...home, tuning: c.tuning }), by)
  const known = chordFromId(home.chord)
  const frets = slideShape(home.frets, by) ?? (known ? voicingsFor(to, tuningOf(c), 4)[0]?.frets : undefined) ?? fretOpen(home.frets, by)
  return { ...c, chord: known ? chordId(to) : '', name: chordName(to), frets, home: { ...home, by } }
}

const mapChords = (s: Song, f: (c: SongChord) => SongChord): Song => ({ ...s, sections: s.sections.map((x) => ({ ...x, chords: x.chords.map(f) })) })

/** The tunes go along with the chords. */
const shiftTunes = (s: Song, by: number): Song => ({ ...s, sections: s.sections.map((x) => (x.melody ? { ...x, melody: x.melody.map((n) => ({ ...n, midi: n.midi + by })) } : x)) })

/** Every chord up or down by semitones. Back where it started, every shape is exactly the one you picked. */
export function transpose(s: Song, n: number): Song {
  const moved: Song = { ...shiftTunes(mapChords(s, (c) => transposeChord(c, n)), n), key: s.key ? { ...s.key, pc: mod12(s.key.pc + n) } : undefined }
  // The ones back where they started keep their name.
  return respell(moved, (c) => !!c.home)
}

/** Chord names the way the song's key writes them: D♭ in F minor, not C♯. */
function respell(s: Song, which: (c: SongChord) => boolean = () => true): Song {
  const key = songKey(s)
  return mapChords(s, (c) => (c.chord && which(c) ? { ...c, name: chordName(spellIn(chordOf(c), key)) } : c))
}

export const MAX_CAPO = 11

/** Shapes that sound the same with the capo somewhere else, easiest first; only ones easier than now, in standard tuning. */
export function capoOptions(s: Song): { capo: number; names: string }[] {
  const chords = allChordsOf(s)
  if (!chords.length || chords.some((c) => tuningOf(c).id !== 'standard' || !chordFromId(c.chord))) return []
  const all = fingeringsWith((capo) => chords.map((c) => shiftChord(chordOf(c), s.capo - capo)))
  const now = all.find((o) => o.capo === s.capo)
  return all
    .filter((o) => o.capo !== s.capo && (!now || o.effort < now.effort - 0.5))
    .slice(0, 3)
    .map((o) => ({ capo: o.capo, names: uniqueChords(o.shapes).map(chordName).join(' ') }))
}

/** Put the capo somewhere else and change the shapes so the song still sounds the same. */
export function moveCapo(s: Song, capo: number): Song {
  const by = s.capo - capo
  const moved = mapChords(s, (c) => {
    const to = shiftChord(chordOf(c), by)
    const shape = easyShape(to, tuningOf(c))
    return { chord: chordId(to), name: chordName(to), frets: shape?.frets ?? fretOpen(c.frets, mod12(by)), tuning: c.tuning, beats: c.beats, over: c.over, inv: c.inv }
  })
  return respell({ ...shiftTunes(moved, by), capo, key: s.key ? { ...s.key, pc: mod12(s.key.pc + by) } : undefined })
}

// ── Time ──

/** A piece of a chord in one row of the sheet: a chord that runs over the end of a row goes on in the next. */
export interface Piece {
  /** Which chord. */
  i: number
  start: number
  span: number
  /** The piece with the chord's name and diagram. */
  first: boolean
}

export const BARS_PER_ROW = 4

/** Chords laid out along rows of four bars, each as wide as it is long. */
export function rowsOf(chords: { beats: number }[], bar: number): Piece[][] {
  const width = bar * BARS_PER_ROW
  const rows: Piece[][] = []
  let at = 0
  chords.forEach((c, i) => {
    let left = c.beats
    let first = true
    while (left > 0) {
      const row = Math.floor(at / width)
      const start = at % width
      const span = Math.min(left, width - start)
      ;(rows[row] ??= []).push({ i, start, span, first })
      at += span
      left -= span
      first = false
    }
  })
  return rows
}

/** One chord to play: when it starts, in beats from the top. */
export interface Step {
  section: string
  at: number
  /** Which time through the section, from 0. */
  pass: number
  start: number
}

export interface Timeline {
  steps: Step[]
  beats: number
}

/** The song from a section on, each repeated as marked. A section always fills its last bar. */
export function timelineOf(s: Song, from: string): Timeline {
  const i = Math.max(0, s.sections.findIndex((x) => x.id === from))
  const steps: Step[] = []
  let beats = 0
  for (const sec of s.sections.slice(i)) {
    if (!sec.chords.length) continue
    for (let r = 0; r < (sec.repeat ?? 1); r++) {
      sec.chords.forEach((c, at) => {
        steps.push({ section: sec.id, at, pass: r, start: beats })
        beats += c.beats
      })
      beats = Math.ceil(beats / s.bar) * s.bar
    }
  }
  return { steps, beats }
}

// ── Sharing ──

const fretsText = (f: number[]) => f.map((x) => (x < 0 ? 'x' : x > 9 ? `(${x})` : x)).join('')

/** A section's bars as a player writes them: "| G | Em7 / C / | % |". */
export function barsText(chords: SongChord[], bar: number): string {
  const beats: (string | null)[] = chords.flatMap((c) => [c.name, ...Array<null>(c.beats - 1).fill(null)])
  const bars: string[] = []
  for (let b = 0; b < beats.length; b += bar) {
    const inBar = beats.slice(b, b + bar)
    if (inBar.every((x) => x == null)) bars.push('%')
    else if (inBar[0] && inBar.slice(1).every((x) => x == null)) bars.push(inBar[0])
    else bars.push(inBar.map((x) => x ?? '/').join(' '))
  }
  return bars.length ? `| ${bars.join(' | ')} |` : ''
}

/** The whole song as plain text, to paste anywhere. `hands`: how its chords are played, when not on the guitar. */
export function chartText(s: Song, keyText: string, hands?: string[]): string {
  const head = [songTitle(s), [keyText && `Key ${keyText}`, s.capo ? `Capo ${s.capo}` : ''].filter(Boolean).join(' · ')]
  const body = s.sections.map((x) => [`[${x.name}]${(x.repeat ?? 1) > 1 ? ` ×${x.repeat}` : ''}`, barsText(x.chords, s.bar), x.lyrics?.trim() && sungText(x, s.bar)].filter(Boolean).join('\n'))
  const shapes = new Map<string, string>()
  for (const c of allChordsOf(s)) {
    const t = tuningOf(c)
    const line = `${c.name.padEnd(8)} ${fretsText(c.frets)}${t.id === 'standard' ? '' : ` (${t.name === 'Custom' ? t.notes.join(' ') : t.name})`}`
    shapes.set(line, line)
  }
  return [head.join('\n'), ...body, (hands ?? [...shapes.values()]).join('\n'), s.note.trim()].filter(Boolean).join('\n\n') + '\n'
}
