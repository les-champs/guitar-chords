/**
 * A plucked string, synthesised (Karplus-Strong): a burst of noise fed round a
 * short delay line whose length sets the pitch, softened a little each pass, so
 * it rings and dies away like a real string. No sample files needed.
 *
 * Pure maths with no Web Audio, so tests can render chords too.
 */
export interface PluckOptions {
  seconds?: number
  /** 0–1: how bright the attack is (pick near the bridge vs. soft thumb). */
  brightness?: number
  /** How long the string rings: closer to 1 is longer. */
  sustain?: number
  random?: () => number
}

export function pluck(freq: number, sampleRate: number, opts: PluckOptions = {}): Float32Array {
  const { seconds = 3, brightness = 0.55, sustain = 0.996, random = Math.random } = opts
  const out = new Float32Array(Math.round(seconds * sampleRate))
  // Averaging each sample with the one after it shortens the loop by half a sample;
  // an all-pass filter adds the remaining fraction, so the pitch is exact rather
  // than rounded to whole samples.
  const exact = sampleRate / freq + 0.5
  let period = Math.floor(exact)
  let frac = exact - period
  if (frac < 0.1 && period > 2) {
    period -= 1
    frac += 1
  }
  period = Math.max(2, period)
  const coef = (1 - frac) / (1 + frac)
  const line = new Float32Array(period)
  // Noise, smoothed for a warmer attack when brightness is low.
  let prev = 0
  const smooth = 1 - brightness * 0.9
  for (let i = 0; i < period; i++) {
    const n = random() * 2 - 1
    prev = prev * smooth + n * (1 - smooth)
    line[i] = prev
  }
  // Take out any DC offset so the note doesn't thump.
  const mean = line.reduce((a, b) => a + b, 0) / period
  let peak = 0
  for (let i = 0; i < period; i++) {
    line[i] -= mean
    peak = Math.max(peak, Math.abs(line[i]))
  }
  if (peak > 0) for (let i = 0; i < period; i++) line[i] /= peak

  let idx = 0
  let apIn = 0
  let apOut = 0
  for (let i = 0; i < out.length; i++) {
    const a = line[idx]
    const next = (idx + 1) % period
    const avg = sustain * 0.5 * (a + line[next])
    apOut = coef * avg + apIn - coef * apOut
    apIn = avg
    line[idx] = apOut
    out[i] = a
    idx = next
  }
  // Short fade at the end so it never clicks off.
  const fade = Math.min(out.length, Math.round(sampleRate * 0.05))
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade
  return out
}
