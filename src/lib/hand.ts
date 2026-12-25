import type { Shelved, Song, SongChord } from './db'
import { allChordsOf } from './song'
import { press, strum } from './audio/synth'
import type { Keys } from './piano'
import { chordId, chordName, type Chord } from './theory/chords'
import { voicingFrom, voicingsFor } from './theory/library'
import type { Tuning } from './theory/tunings'
import { voicingNotes, type Voicing } from './theory/voicings'

/** The chord in hand: the one you last picked anywhere, in one exact shape. ↵ puts it in the song. */
export interface Hand {
  chord: Chord
  frets: number[]
  tuning: Tuning
  /** At the piano: how it's turned, when that's been picked. */
  inv?: number
}

let hearing = true
/** Whether picking a chord plays it (a setting). The play keys always do. */
export const setHearing = (on: boolean) => {
  hearing = on
}

/** Play a chord because it was picked, added or changed. */
export const hear = (frets: number[], tuning: Tuning, capo = 0) => {
  if (hearing) strum(voicingNotes(frets, tuning).map((n) => (n == null ? null : n + capo)))
}

/** The same at the piano. */
export const hearKeys = (k: Keys) => {
  if (hearing) press([k.left, ...k.right])
}

export const asSongChord = (h: Hand, beats: number): SongChord => ({ chord: chordId(h.chord), name: chordName(h.chord), frets: h.frets, tuning: h.tuning.id, beats, ...(h.inv != null && { inv: h.inv }) })

/**
 * Every shape for a chord, the likeliest first: how this song already plays it, your favorites and
 * custom shapes, then the chart shapes and the rest. The first is what you get unless you pick another.
 */
export function shapesFor(chord: Chord, tuning: Tuning, song: Song | undefined, shelf: Shelved[] | undefined): Voicing[] {
  const id = chordId(chord)
  const same = (x: { chord: string; tuning: string }) => x.chord === id && x.tuning === tuning.id
  const kept = (shelf ?? []).filter(same)
  const mine = [
    ...(song ? allChordsOf(song).filter(same) : []),
    ...kept.filter((s) => s.kind === 'fav'),
    ...kept.filter((s) => s.kind === 'custom'),
  ]
  const out = new Map<string, Voicing>()
  for (const m of mine) if (!out.has(m.frets.join())) out.set(m.frets.join(), voicingFrom(m.frets, { mine: true }))
  for (const v of voicingsFor(chord, tuning)) if (!out.has(v.frets.join())) out.set(v.frets.join(), v)
  return [...out.values()]
}
