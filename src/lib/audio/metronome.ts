import { audioContext } from './synth'

/**
 * Steady time: every beat is booked a little ahead on the audio clock, which never drifts.
 * `onTime` gets the exact moment, to book sounds on it; `onBeat` fires as the beat is heard, for the screen.
 */
export interface Clock {
  stop: () => void
  setTempo: (bpm: number) => void
}

interface Options {
  bpm: number
  onTime: (beat: number, time: number) => void
  onBeat: (beat: number) => void
}

const AHEAD = 0.12

export function startClock({ bpm, onTime, onBeat }: Options): Clock {
  const c = audioContext()
  let tempo = bpm
  let next = c.currentTime + 0.1
  let beat = 0
  let stopped = false
  const timers = new Set<ReturnType<typeof setTimeout>>()

  const tick = () => {
    while (!stopped && next < c.currentTime + AHEAD) {
      const b = beat
      onTime(b, next)
      const t = setTimeout(() => {
        timers.delete(t)
        onBeat(b)
      }, Math.max(0, (next - c.currentTime) * 1000))
      timers.add(t)
      next += 60 / tempo
      beat++
    }
  }
  tick()
  const interval = setInterval(tick, 25)

  return {
    stop: () => {
      stopped = true
      clearInterval(interval)
      timers.forEach(clearTimeout)
      timers.clear()
    },
    setTempo: (b) => {
      tempo = b
    },
  }
}
