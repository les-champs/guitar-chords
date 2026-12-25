import { describe, expect, it } from 'vitest'
import type { Song } from './db'
import { changeNote, isTune, keysThatFit, notesFrom, past, RATE, setMelody, trackPitch, tuneRange } from './melody'
import { blankSong, moveCapo, transpose } from './song'

/** A repeatable random source, so the tests never flicker. */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32
}

interface Sung {
  /** [midi, seconds]; null is a silence. */
  notes: [number | null, number][]
  cents?: number
  vibrato?: number
  slide?: number
  noise?: number
}
/** Something like a voice: harmonics, a wobble, slides between notes, breath noise, soft starts. */
function sing({ notes, cents = 0, vibrato = 0.3, slide = 0.06, noise = 0.01 }: Sung): Float32Array {
  const random = seeded(7)
  const out: number[] = []
  let phase = 0
  let last: number | null = null
  for (const [midi, seconds] of notes) {
    const n = Math.round(seconds * RATE)
    for (let i = 0; i < n; i++) {
      const t = i / RATE
      let v = 0
      if (midi != null) {
        const wobble = t > 0.15 ? vibrato * Math.sin(2 * Math.PI * 5.5 * t) : 0
        const p = midi + cents / 100 + wobble + (last != null && t < slide ? (last - midi) * (1 - t / slide) : 0)
        phase += (2 * Math.PI * 440 * 2 ** ((p - 69) / 12)) / RATE
        const loud = Math.min(1, t / 0.03, (seconds - t) / 0.03)
        v = 0.2 * loud * (Math.sin(phase) + 0.6 * Math.sin(2 * phase) + 0.35 * Math.sin(3 * phase) + 0.2 * Math.sin(4 * phase))
      }
      out.push(v + noise * (random() * 2 - 1))
    }
    last = midi
  }
  return Float32Array.from(out)
}
const heard = async (x: Sung) => notesFrom(await trackPitch(sing(x)))
const TUNE: [number, number][] = [[57, 0.4], [60, 0.3], [64, 0.5], [62, 0.25], [60, 0.6]]

describe('writing down a tune', () => {
  it('hears each note, where it starts and how long it lasts', async () => {
    const notes = await heard({ notes: TUNE })
    expect(notes.map((n) => n.midi)).toEqual([57, 60, 64, 62, 60])
    let at = 0
    notes.forEach((n, i) => {
      expect(Math.abs(n.start - at), `start ${i}`).toBeLessThan(0.09)
      expect(Math.abs(n.length - TUNE[i][1]), `length ${i}`).toBeLessThan(0.12)
      at += TUNE[i][1]
    })
  })
  it('follows low and high voices, and one that’s flat of concert pitch', async () => {
    for (const by of [-14, 12]) expect((await heard({ notes: TUNE.map(([m, s]) => [m + by, s]) })).map((n) => n.midi)).toEqual([57, 60, 64, 62, 60].map((m) => m + by))
    for (const cents of [-35, 40]) expect((await heard({ notes: TUNE, cents })).map((n) => n.midi), `${cents}`).toEqual([57, 60, 64, 62, 60])
  })
  it('isn’t fooled by a wide wobble, long slides or a noisy room', async () => {
    expect((await heard({ notes: TUNE, vibrato: 0.6, slide: 0.1, noise: 0.03 })).map((n) => n.midi)).toEqual([57, 60, 64, 62, 60])
  })
  it('keeps rests, and the same note sung twice', async () => {
    const notes = await heard({ notes: [[null, 0.5], [60, 0.4], [60, 0.4], [null, 0.4], [60, 0.4], [null, 0.3]] })
    expect(notes.map((n) => n.midi)).toEqual([60, 60, 60])
    expect(notes[0].start).toBe(0)
    expect(notes[2].start - notes[1].start - notes[1].length).toBeGreaterThan(0.25)
  })
  it('doesn’t count a faint tail as more notes', async () => {
    const x = sing({ notes: [...TUNE, [60, 1.2]], noise: 0 })
    // The last second or so is the note dying away in the room, fading in and out of hearing.
    const from = Math.round(2.05 * RATE)
    for (let i = from; i < x.length; i++) x[i] *= 0.09 + 0.02 * Math.sin(i / 1500)
    expect(notesFrom(await trackPitch(x)).map((n) => n.midi)).toEqual([57, 60, 64, 62, 60])
  })
  it('hears a very quiet recording as well as a loud one', async () => {
    const quiet = sing({ notes: TUNE }).map((v) => v * 0.01)
    const track = await trackPitch(quiet)
    expect(notesFrom(track).map((n) => n.midi)).toEqual([57, 60, 64, 62, 60])
    expect(isTune(notesFrom(track), track)).toBe(true)
  })
  it('keeps the short notes of sung words', async () => {
    const words: [number, number][] = [[57, 0.16], [60, 0.13], [59, 0.14], [57, 0.4], [64, 0.15], [62, 0.13], [60, 0.4]]
    expect((await heard({ notes: words, slide: 0.03 })).map((n) => n.midi)).toEqual(words.map(([m]) => m))
  })
  it('finds no tune in silence, noise or a strummed chord', async () => {
    const check = async (x: Float32Array) => {
      const track = await trackPitch(x)
      return isTune(notesFrom(track), track)
    }
    expect(await check(sing({ notes: TUNE }))).toBe(true)
    expect(await check(new Float32Array(RATE))).toBe(false)
    expect(await check(sing({ notes: [[null, 1.5]], noise: 0.3 }))).toBe(false)
    const parts = [48, 55, 60, 64, 67].map((m) => sing({ notes: [[m, 1.5]], vibrato: 0, noise: 0 }))
    expect(await check(parts[0].map((_, i) => parts.reduce((n, p) => n + p[i] / 5, 0)))).toBe(false)
  })
})

describe('a tune in the song', () => {
  const base: Song = { ...blankSong(), capo: 2, createdAt: 0, updatedAt: 0, sections: [{ id: 'v', name: 'Verse', chords: [] }] }
  const s = setMelody(base, 'v', [{ midi: 57, start: 0, length: 1 }, { midi: 69, start: 1, length: 1 }])
  it('sounds as it was sung, whatever the capo', () => {
    expect(tuneRange(s)).toEqual({ low: 57, high: 69 })
    expect(tuneRange(moveCapo(s, 5))).toEqual({ low: 57, high: 69 })
  })
  it('goes with the key, and a note can be put right or taken out', () => {
    expect(tuneRange(transpose(s, 3))).toEqual({ low: 60, high: 72 })
    expect(tuneRange(changeNote(s, 'v', 1, -1))).toEqual({ low: 57, high: 68 })
    expect(tuneRange(changeNote(s, 'v', 1, 0))).toEqual({ low: 57, high: 57 })
    expect(changeNote(changeNote(s, 'v', 1, 0), 'v', 0, 0).sections[0].melody).toBeUndefined()
    expect(tuneRange(setMelody(s, 'v', null))).toBeNull()
  })
  it('knows which keys suit a voice, the nearest first', () => {
    const voice = { low: 50, high: 65 }
    expect(past({ low: 57, high: 69 }, voice)).toEqual([0, 4])
    expect(keysThatFit({ low: 57, high: 69 }, voice)).toEqual([-4, -5, -6, -7])
    expect(keysThatFit({ low: 40, high: 70 }, voice)).toEqual([])
    expect(keysThatFit({ low: 55, high: 60 }, voice, 3)).toEqual([-1, 1, -2])
  })
})
