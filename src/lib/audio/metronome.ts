import { audioContext } from './synth'

/**
 * A metronome that keeps steady time: clicks are booked a little ahead on the
 * audio clock (which never drifts), and `onBeat` fires as each one sounds.
 */
export interface Metronome {
  stop: () => void
  setTempo: (bpm: number) => void
}

export function startMetronome(bpm: number, beatsPerBar: number, onBeat?: (beat: number) => void): Metronome {
  const c = audioContext()
  let tempo = bpm
  let next = c.currentTime + 0.1
  let beat = 0
  const timers = new Set<ReturnType<typeof setTimeout>>()

  const click = (time: number, accent: boolean) => {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.frequency.value = accent ? 1760 : 1175
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(accent ? 0.35 : 0.22, time + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05)
    osc.connect(gain).connect(c.destination)
    osc.start(time)
    osc.stop(time + 0.06)
  }

  const tick = () => {
    while (next < c.currentTime + 0.12) {
      const b = beat
      click(next, b % beatsPerBar === 0)
      const t = setTimeout(() => {
        timers.delete(t)
        onBeat?.(b)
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
      clearInterval(interval)
      timers.forEach(clearTimeout)
      timers.clear()
    },
    setTempo: (b: number) => {
      tempo = b
    },
  }
}
