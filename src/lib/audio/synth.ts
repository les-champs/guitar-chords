import { midiToFreq } from '../theory/notes'
import { pluck } from './pluck'
import { guitar, piano } from './recordings'

/**
 * Plays chords and single notes through the speakers: recordings of a real guitar, or a synthesised
 * string (pluck.ts) for as long as those aren't loaded. The audio system starts on
 * the first click or key press (browsers don't allow sound before that).
 */
let ctx: AudioContext | null = null
let master: GainNode | null = null
/** Synthesised strings go through here: it takes the fizz off. */
let soften: BiquadFilterNode | null = null
const buffers = new Map<number, AudioBuffer>()
/** What each string is playing now, so a new strum stops the old note like a real string. */
const ringing = new Map<number, { src: AudioBufferSourceNode; gain: GainNode }>()

export function audioContext(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -12
    comp.knee.value = 12
    comp.ratio.value = 3
    // Slow enough to let the pick through on every string.
    comp.attack.value = 0.015
    comp.release.value = 0.25
    master = ctx.createGain()
    master.gain.value = 0.8
    master.connect(comp).connect(ctx.destination)
    // A touch of room: the recordings are bone dry.
    const room = ctx.createConvolver()
    room.buffer = roomSound(ctx)
    const wet = ctx.createGain()
    wet.gain.value = 0.12
    master.connect(room).connect(wet).connect(comp)
    soften = ctx.createBiquadFilter()
    soften.type = 'lowpass'
    soften.frequency.value = 5200
    soften.connect(master)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** The echo of a small room: noise that dies away, a little different left and right. */
function roomSound(c: BaseAudioContext): AudioBuffer {
  const length = Math.round(c.sampleRate * 0.7)
  const b = c.createBuffer(2, length, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const x = b.getChannelData(ch)
    let soft = 0
    for (let i = Math.round(c.sampleRate * 0.012); i < length; i++) {
      soft += 0.35 * (Math.random() * 2 - 1 - soft)
      x[i] = soft * Math.exp((-6 * i) / length)
    }
  }
  return b
}

function bufferFor(midi: number): AudioBuffer {
  const c = audioContext()
  let b = buffers.get(midi)
  if (!b) {
    // Low strings ring longer than high ones.
    const seconds = midi < 52 ? 4 : midi < 64 ? 3.2 : 2.6
    const data = pluck(midiToFreq(midi), c.sampleRate, { seconds, sustain: midi < 50 ? 0.997 : 0.996 })
    b = c.createBuffer(1, data.length, c.sampleRate)
    b.copyToChannel(data as Float32Array<ArrayBuffer>, 0)
    buffers.set(midi, b)
  }
  return b
}

/** Stop what a string is playing, like a finger landing on it. */
function damp(string: number, when: number) {
  const old = ringing.get(string)
  if (!old) return
  old.gain.gain.setTargetAtTime(0, when, 0.015)
  old.src.stop(when + 0.1)
  ringing.delete(string)
}

function playOn(string: number, midi: number, when: number, volume: number, from = guitar) {
  const c = audioContext()
  damp(string, when)
  const src = c.createBufferSource()
  const real = from.note(midi)
  src.buffer = real?.buffer ?? bufferFor(midi)
  if (real) src.playbackRate.value = real.rate
  const gain = c.createGain()
  gain.gain.value = real ? volume * 3.2 : volume
  // Low strings a little to the left, high ones to the right: easier to tell apart.
  const pan = c.createStereoPanner()
  pan.pan.value = string < 12 ? Math.max(-0.35, Math.min(0.35, (string - 2.5) * 0.14)) : 0
  src.connect(gain).connect(pan).connect(real ? master! : soften!)
  src.start(when, real?.from ?? 0)
  ringing.set(string, { src, gain })
  src.onended = () => {
    if (ringing.get(string)?.src === src) ringing.delete(string)
  }
}

export type Strum = 'down' | 'up' | 'arp'

/** Seconds between one string and the next. */
const GAP = { arp: 0.32, strum: 0.06, inTime: 0.04 }

/** Which strings sound, in order, and how long after the start of the strum. */
export function strumTimes(notes: (number | null)[], how: Strum, inTime = false) {
  const order = notes.flatMap((midi, string) => (midi == null ? [] : [{ midi, string }]))
  if (how === 'up') order.reverse()
  const gap = how === 'arp' ? GAP.arp : inTime ? GAP.inTime : GAP.strum
  return order.map((n, i) => ({ ...n, after: i * gap }))
}

/**
 * Strum the notes (one per string, low string first; null = muted).
 * Down goes low → high, slowly enough to hear each string; up goes high → low; arp picks one string at a time.
 * `at`: a moment on the audio clock (now, when left out). Strums on the clock are a little tighter, to stay in time.
 */
export function strum(notes: (number | null)[], how: Strum = 'down', at?: number) {
  const c = audioContext()
  const start = at ?? c.currentTime + 0.02
  const order = strumTimes(notes, how, at != null)
  // Strings this chord doesn't use stop ringing, or the last chord would blur into it.
  for (const s of [...ringing.keys()]) if (!order.some((n) => n.string === s)) damp(s, start)
  for (const n of order) playOn(n.string, n.midi, start + n.after, how === 'up' ? 0.22 : 0.26)
}

/** One note, as if picked on a string (string 0 = low E). */
export function pick(midi: number, string = 99) {
  const c = audioContext()
  playOn(string, midi, c.currentTime + 0.01, 0.32)
}

// ── Piano ──

/** The piano's notes share the list of what's ringing with the strings, further up. */
const KEYS = 100
const TUNE = 200

/** Play notes together, as a hand does; whatever was ringing stops. */
export function press(notes: number[], at?: number) {
  void piano.load()
  const c = audioContext()
  const start = at ?? c.currentTime + 0.02
  for (const s of [...ringing.keys()]) if (s < KEYS || s >= KEYS + notes.length) damp(s, start)
  // The bass a little under the rest; never quite at once, or it sounds like a machine.
  notes.forEach((midi, i) => playOn(KEYS + i, midi, start + i * 0.006, 0.27, piano))
}

/** Play a tune, a note at a time. `onNote` says which one is heard (null: it's over). Returns a stop. */
export function playTune(notes: { midi: number; start: number; length: number }[], onNote: (i: number | null) => void): () => void {
  void piano.load()
  const c = audioContext()
  const begin = c.currentTime + 0.08
  const timers: ReturnType<typeof setTimeout>[] = []
  const at = (seconds: number, f: () => void) => timers.push(setTimeout(f, Math.max(0, seconds) * 1000))
  notes.forEach((n, i) => {
    // Booked just ahead, so stopping leaves nothing waiting to sound.
    at(n.start, () => {
      playOn(TUNE, n.midi, Math.max(c.currentTime, begin + n.start), 0.36, piano)
      onNote(i)
    })
    at(n.start + n.length, () => damp(TUNE, Math.max(c.currentTime, begin + n.start + n.length)))
  })
  const last = notes[notes.length - 1]
  at(last.start + last.length + 0.15, () => onNote(null))
  return () => {
    timers.forEach(clearTimeout)
    damp(TUNE, c.currentTime)
  }
}

/** Let everything ring out quickly. */
export function silence() {
  if (!ctx) return
  for (const { src, gain } of ringing.values()) {
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
    src.stop(ctx.currentTime + 0.2)
  }
  ringing.clear()
}
