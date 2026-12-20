import { midiToFreq } from '../theory/notes'
import { pluck } from './pluck'

/**
 * Plays chords and single notes through the speakers. The audio system starts on
 * the first click or key press (browsers don't allow sound before that).
 */
let ctx: AudioContext | null = null
let master: GainNode | null = null
const buffers = new Map<number, AudioBuffer>()
/** What each string is playing now, so a new strum stops the old note like a real string. */
const ringing = new Map<number, { src: AudioBufferSourceNode; gain: GainNode }>()

export function audioContext(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 4
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 5200
    master = ctx.createGain()
    master.gain.value = 0.7
    master.connect(tone).connect(comp).connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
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

function playOn(string: number, midi: number, when: number, volume: number) {
  const c = audioContext()
  const old = ringing.get(string)
  if (old) {
    old.gain.gain.setTargetAtTime(0, when, 0.015)
    old.src.stop(when + 0.1)
  }
  const src = c.createBufferSource()
  src.buffer = bufferFor(midi)
  const gain = c.createGain()
  gain.gain.value = volume
  src.connect(gain).connect(master!)
  src.start(when)
  ringing.set(string, { src, gain })
  src.onended = () => {
    if (ringing.get(string)?.src === src) ringing.delete(string)
  }
}

export type Strum = 'down' | 'up' | 'arp'

/**
 * Strum the notes (one per string, low string first; null = muted).
 * Down goes low → high quickly; up goes high → low; arp picks one string at a time.
 */
export function strum(notes: (number | null)[], how: Strum = 'down', delay = 0) {
  const c = audioContext()
  const start = c.currentTime + 0.02 + delay
  const order = notes.map((m, s) => ({ m, s })).filter((n): n is { m: number; s: number } => n.m != null)
  if (how === 'up') order.reverse()
  const gap = how === 'arp' ? 0.32 : 0.024
  order.forEach((n, i) => playOn(n.s, n.m, start + i * gap, how === 'up' ? 0.22 : 0.26))
}

/** One note, as if picked on a string (string 0 = low E). */
export function pick(midi: number, string = 99) {
  const c = audioContext()
  playOn(string, midi, c.currentTime + 0.01, 0.32)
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
