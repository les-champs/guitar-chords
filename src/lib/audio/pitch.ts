/**
 * Finds the pitch of one string for the tuner (the YIN method): it looks for the
 * delay at which the sound best matches a copy of itself.
 * Returns the frequency in Hz, or null if there's no clear single pitch.
 */
export function detectPitch(buf: Float32Array, sampleRate: number, minHz = 60, maxHz = 1000): { freq: number; clarity: number } | null {
  let rms = 0
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i]
  rms = Math.sqrt(rms / buf.length)
  if (rms < 0.003) return null

  const maxLag = Math.min(Math.floor(sampleRate / minHz), Math.floor(buf.length / 2))
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz))
  const w = buf.length - maxLag
  const d = new Float32Array(maxLag + 1)
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0
    for (let i = 0; i < w; i++) {
      const diff = buf[i] - buf[i + lag]
      sum += diff * diff
    }
    d[lag] = sum
  }
  // Cumulative mean normalised difference.
  const cmnd = new Float32Array(maxLag + 1)
  cmnd[0] = 1
  let running = 0
  for (let lag = 1; lag <= maxLag; lag++) {
    running += d[lag]
    cmnd[lag] = running ? (d[lag] * lag) / running : 1
  }
  const THRESHOLD = 0.15
  let lag = -1
  for (let t = minLag; t <= maxLag; t++) {
    if (cmnd[t] < THRESHOLD) {
      while (t + 1 <= maxLag && cmnd[t + 1] < cmnd[t]) t++
      lag = t
      break
    }
  }
  if (lag < 0) return null
  // Parabolic interpolation for a fraction of a sample.
  const a = cmnd[lag - 1] ?? cmnd[lag]
  const b = cmnd[lag]
  const c = cmnd[lag + 1] ?? cmnd[lag]
  const den = a - 2 * b + c
  const shift = den ? (0.5 * (a - c)) / den : 0
  return { freq: sampleRate / (lag + shift), clarity: 1 - b }
}

/** Cents between a frequency and a MIDI note (+ is sharp). */
export function centsOff(freq: number, midi: number): number {
  return 1200 * Math.log2(freq / (440 * 2 ** ((midi - 69) / 12)))
}

/** The string (index into the tuning's notes) closest to this frequency. */
export function nearestString(freq: number, notes: number[]): number {
  let best = 0
  for (let s = 1; s < notes.length; s++) if (Math.abs(centsOff(freq, notes[s])) < Math.abs(centsOff(freq, notes[best]))) best = s
  return best
}
