import { STANDARD } from '../theory/tunings'
import { voicingNotes } from '../theory/voicings'
import { PATH_ITEMS } from '../path'
import { chromaFromSpectrum, identify, type Candidate, type Heard } from './chroma'

/**
 * The microphone. One shared connection for the tuner, Play it and the changes
 * drill. The browser asks your permission the first time. Nothing is recorded or
 * sent anywhere: the sound is analysed live and thrown away.
 */
export const FFT_SIZE = 16384

export interface MicFrame {
  /** Loudness of each frequency (linear). */
  spectrum: Float32Array
  /** The latest raw samples, for the tuner. */
  samples: Float32Array
  /** Overall level, 0–1. */
  rms: number
  sampleRate: number
}

export class Mic {
  readonly ctx: AudioContext
  private stream: MediaStream
  private analyser: AnalyserNode
  private db: Float32Array<ArrayBuffer>
  private spec: Float32Array<ArrayBuffer>
  private time: Float32Array<ArrayBuffer>
  /** The room's background noise, measured while you're quiet. */
  noise?: Float32Array
  noiseRms = 0

  private constructor(ctx: AudioContext, stream: MediaStream) {
    this.ctx = ctx
    this.stream = stream
    const src = ctx.createMediaStreamSource(stream)
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = FFT_SIZE
    this.analyser.smoothingTimeConstant = 0
    src.connect(this.analyser)
    this.db = new Float32Array(FFT_SIZE / 2)
    this.spec = new Float32Array(FFT_SIZE / 2)
    this.time = new Float32Array(FFT_SIZE)
  }

  static async open(): Promise<Mic> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser has no mic access here.')
    // Voice-call clean-up (echo cancelling, noise suppression) eats held notes, so it's off.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    const ctx = new AudioContext()
    if (ctx.state === 'suspended') await ctx.resume()
    return new Mic(ctx, stream)
  }

  read(): MicFrame {
    this.analyser.getFloatFrequencyData(this.db)
    this.analyser.getFloatTimeDomainData(this.time)
    for (let i = 0; i < this.db.length; i++) this.spec[i] = this.db[i] === -Infinity ? 0 : 10 ** (this.db[i] / 20)
    // Level from the last ~85 ms only, so the meter reacts quickly.
    const recent = this.time.subarray(FFT_SIZE - 4096)
    let sum = 0
    for (let i = 0; i < recent.length; i++) sum += recent[i] * recent[i]
    return { spectrum: this.spec, samples: this.time, rms: Math.sqrt(sum / recent.length), sampleRate: this.ctx.sampleRate }
  }

  /** Listen to the quiet room for a moment, to know what to ignore. */
  async calibrate(ms = 900): Promise<void> {
    const acc = new Float32Array(FFT_SIZE / 2)
    let rms = 0
    let n = 0
    const end = performance.now() + ms
    // Skip the first moment: the mic often clicks as it opens.
    await new Promise((r) => setTimeout(r, 200))
    while (performance.now() < end) {
      const f = this.read()
      for (let i = 0; i < acc.length; i++) acc[i] = Math.max(acc[i], f.spectrum[i])
      rms = Math.max(rms, f.rms)
      n++
      await new Promise((r) => setTimeout(r, 60))
    }
    if (n) {
      this.noise = acc
      this.noiseRms = rms
    }
  }

  /** Something louder than the room is sounding. */
  sounding(frame: MicFrame): boolean {
    return frame.rms > Math.max(0.004, this.noiseRms * 2.5)
  }

  close() {
    this.stream.getTracks().forEach((t) => t.stop())
    void this.ctx.close()
  }
}

let shared: Promise<Mic> | null = null
let users = 0

/** Get the shared mic (asking permission and calibrating the first time). */
export function acquireMic(): Promise<Mic> {
  users++
  if (!shared) {
    shared = Mic.open().then(async (m) => {
      await m.calibrate()
      return m
    })
    shared.catch(() => {
      shared = null
    })
  }
  return shared
}

/** Done with the mic: it closes once nobody is using it (the browser's mic light goes off). */
export function releaseSharedMic() {
  users = Math.max(0, users - 1)
  if (users === 0 && shared) {
    const s = shared
    shared = null
    void s.then((m) => m.close()).catch(() => {})
  }
}

/** Every chord on the path, in standard tuning: what the mic compares against. */
export const PATH_CANDIDATES: Candidate[] = PATH_ITEMS.map((i) => ({
  id: i.key,
  notes: voicingNotes(i.voicing.frets, STANDARD).filter((n): n is number => n != null),
}))

/** What chord this frame sounds like, among the candidates; null when it's quiet. */
export function hear(mic: Mic, frame: MicFrame, candidates = PATH_CANDIDATES): Heard | null {
  if (!mic.sounding(frame)) return null
  return identify(chromaFromSpectrum(frame.spectrum, frame.sampleRate, mic.noise), candidates)
}

/** Explain a failure to open the mic in plain words. */
export function micError(e: unknown): string {
  const name = e instanceof Error ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'The browser blocked the mic. Click the icon at the left of the address bar, allow the microphone, then try again.'
  if (name === 'NotFoundError') return 'No microphone found. Plug one in (or check your laptop’s sound settings) and try again.'
  if (name === 'NotReadableError') return 'Another app is using the mic. Close it and try again.'
  return e instanceof Error ? e.message : 'The mic could not be opened.'
}
