/** Recordings of a real guitar and a real piano, one per note or every few (see CREDITS.md in their folders). */
const guitarUrls = import.meta.glob<string>('../../assets/guitar/*.m4a', { eager: true, query: '?url', import: 'default' })
const pianoUrls = import.meta.glob<string>('../../assets/piano/*.m4a', { eager: true, query: '?url', import: 'default' })

export interface Recording {
  buffer: AudioBuffer
  /** Where the note starts, in seconds: browsers differ in how much silence they leave in front. */
  from: number
}

/** The recorded note closest to this one; of two as close, the higher (slowed down sounds more natural than sped up). */
export function nearest(midi: number, notes: Iterable<number>): number | null {
  let best: number | null = null
  for (const n of notes) if (best == null || Math.abs(n - midi) < Math.abs(best - midi) || (Math.abs(n - midi) === Math.abs(best - midi) && n > best)) best = n
  return best
}

/** The moment the sound starts, just ahead of the pick. */
export function startOf(x: Float32Array, sampleRate: number): number {
  let peak = 0
  for (const v of x) peak = Math.max(peak, Math.abs(v))
  const on = x.findIndex((v) => Math.abs(v) > peak * 0.05)
  return Math.max(0, on / sampleRate - 0.003)
}

/** One instrument: `gap` is how far a note may be from its nearest recording while others are still coming in. */
function instrument(urls: Record<string, string>, gap: number) {
  const files = new Map(Object.entries(urls).map(([path, url]) => [Number(path.match(/(\d+)\.m4a$/)![1]), url]))
  const loaded = new Map<number, Recording>()
  let loading: Promise<void> | null = null
  return {
    /** Fetch the recordings, so they're there by the first click. One that fails is simply left out. */
    load(): Promise<void> {
      loading ??= (async () => {
        // Decoding needs no permission to make sound, unlike the speakers.
        const c = new OfflineAudioContext(1, 1, 44100)
        await Promise.all(
          [...files].map(async ([midi, url]) => {
            try {
              const res = await fetch(url)
              if (!res.ok) return
              const buffer = await c.decodeAudioData(await res.arrayBuffer())
              loaded.set(midi, { buffer, from: startOf(buffer.getChannelData(0), buffer.sampleRate) })
            } catch {
              // Offline, say: another note, or the synthesised string, plays instead.
            }
          }),
        )
      })()
      return loading
    },
    /** A recording for this note and how much to speed it up, or null if there's none close by yet. */
    note(midi: number): (Recording & { rate: number }) | null {
      const n = nearest(midi, loaded.keys())
      // While they're still coming in, a far-off note would sound wrong.
      if (n == null || (Math.abs(n - midi) > gap && loaded.size < files.size)) return null
      return { ...loaded.get(n)!, rate: 2 ** ((midi - n) / 12) }
    },
  }
}

export const guitar = instrument(guitarUrls, 2)
/** Only fetched once a song needs it: one at the piano, or with a tune. */
export const piano = instrument(pianoUrls, 2)
