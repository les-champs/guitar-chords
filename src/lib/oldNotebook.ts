import type { OwnChord, Saved, Song, SongChord } from './db'
import { newSection, shiftChord, slideShape } from './song'
import { chordFromId, chordId, chordName, parseChord, type Chord } from './theory/chords'
import { easyShape } from './theory/library'
import { mod12 } from './theory/notes'
import { chordsIn, fingerings, fingeringsWith, progressionById, slotsOf } from './theory/progressions'

/**
 * Reads the notebook the app had before songs, so everything in it can be copied into songs
 * looking and sounding just as it did. Nothing else uses this.
 */

/** Chords typed as bars: spaces between bars, a comma inside a bar for chords sharing it ("Am F C,G G"). */
function parseBars(text: string): Chord[][] {
  return text
    .replace(/\|/g, ' ')
    .split(/\s+/)
    .map((bar) => bar.split(',').map((t) => parseChord(t)).filter((c): c is Chord => !!c))
    .filter((bar) => bar.length)
}

/** A progression chord by chord. The oldest ones kept typed names and, beside them, picked shapes (standard tuning). */
export function ownItems(s: Saved): OwnChord[] {
  if (s.items) return s.items
  let i = 0
  return parseBars(s.chords ?? '').flatMap((bar) =>
    bar.map((c, j) => {
      const frets = s.shapes?.[i++] ?? null
      return { chord: chordId(c), name: chordName(c), ...(frets ? { frets, tuning: 'standard' } : {}), ...(j > 0 ? { shared: true } : {}) }
    }),
  )
}

/** Beats for each chord: chords marked `shared` split a bar with the one before. */
function beatsOf(items: { shared?: boolean }[]): number[] {
  const bars: number[][] = []
  items.forEach((it, i) => {
    const last = bars[bars.length - 1]
    if (it.shared && last && last.length < 4) last.push(i)
    else bars.push([i])
  })
  return bars.flatMap((bar) => [[4], [2, 2], [2, 1, 1], [1, 1, 1, 1]][bar.length - 1])
}

const SILENT = [-1, -1, -1, -1, -1, -1]
const MAX_OWN_CAPO = 9

function ownChords(s: Saved): { chords: SongChord[]; capo: number } {
  const items = ownItems(s)
  const beats = beatsOf(items)
  const chords = items.map((it) => chordFromId(it.chord) ?? parseChord(it.name))
  const shift = s.shift ?? 0
  // In another key, the old notebook slid your shapes along the neck, or kept them as they were
  // with a capo when they had open strings.
  const slid = items.map((it) => (it.frets ? slideShape(it.frets, shift) : null))
  const allSlide = items.every((it, i) => !it.frets || slid[i])
  const mine = items.some((it) => it.frets) ? (allSlide ? 0 : mod12(shift) <= MAX_OWN_CAPO ? mod12(shift) : -1) : -1
  const known = chords.filter((c): c is Chord => !!c)
  const easiest = () => fingeringsWith((c) => known.map((x) => shiftChord(x, shift - c)))[0]?.capo ?? 0
  const capo = s.capo ?? (mine >= 0 ? mine : known.length ? easiest() : 0)
  const own = capo === mine
  return {
    capo,
    chords: items.map((it, i) => {
      const base = chords[i]
      // A chord whose type was deleted still has its shape, so it still plays.
      if (!base) return { chord: '', name: it.name, frets: it.frets ?? SILENT, tuning: it.tuning ?? 'standard', beats: beats[i] }
      const c = shiftChord(base, shift - capo)
      const same = !mod12(shift - capo)
      const frets = own && it.frets ? (same ? it.frets : slid[i]) : null
      return {
        chord: chordId(c),
        name: same ? it.name : chordName(c),
        frets: frets ?? easyShape(c)?.frets ?? SILENT,
        tuning: frets ? (it.tuning ?? 'standard') : 'standard',
        beats: beats[i],
      }
    }),
  }
}

/** A notebook entry as a song (null for the chord shapes the notebook once held). */
export function songFromSaved(s: Saved, updatedAt: number): Omit<Song, 'id'> | null {
  if (s.kind === 'chord') return null
  const base = { bar: 4, tempo: 80, note: s.note ?? '', createdAt: s.createdAt, updatedAt }
  if (s.kind === 'own') {
    const { chords, capo } = ownChords(s)
    return { ...base, title: s.title?.trim() ?? '', sections: [newSection('Verse', chords)], capo }
  }
  const p = progressionById(s.prog ?? '')
  if (!p) return { ...base, title: s.title ?? '', sections: [newSection('Verse')], capo: 0 }
  const key = s.key ?? 0
  const options = fingerings(p, key)
  const f = options.find((o) => o.capo === s.capo) ?? options[0]
  const slots = slotsOf(p)
  const shapes = f?.shapes ?? chordsIn(p, key)
  return {
    ...base,
    title: s.title || p.name,
    capo: f?.capo ?? 0,
    key: { pc: mod12(key - (f?.capo ?? 0)), minor: !!p.minor },
    sections: [newSection('Verse', shapes.map((c, i) => ({ chord: chordId(c), name: chordName(c), frets: f?.voicings[i].frets ?? SILENT, tuning: 'standard', beats: slots[i].beats })))],
  }
}
