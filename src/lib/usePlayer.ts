import { useEffect, useRef, useState } from 'react'
import { startClock, type Clock } from './audio/metronome'
import { silence } from './audio/synth'

/** Something to play: chords with their start in beats, and how many beats there are in all. */
export interface Part<S extends { start: number }> {
  steps: S[]
  beats: number
}

interface Options<S extends { start: number }> {
  part: Part<S>
  /** Sound a step at a moment on the audio clock. */
  play: (step: S, time: number) => void
  bar: number
  bpm: number
}

/** 6/8 is counted in two: the tempo is the dotted beat, and the clock ticks its three eighths. */
const ticksPerMinute = (bpm: number, bar: number) => (bar === 6 ? bpm * 3 : bpm)

/**
 * Plays chords in time. Whatever you change while it plays (chords, lengths) is heard
 * from the next beat on, without stopping.
 */
export function usePlayer<S extends { start: number }>(options: Options<S>) {
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })
  const clock = useRef<Clock | null>(null)
  const [playing, setPlaying] = useState(false)
  const [now, setNow] = useState<S | null>(null)

  /** `ring`: let the last chord ring on (the end of the song) instead of damping it. */
  const stop = (ring = false) => {
    clock.current?.stop()
    clock.current = null
    if (!ring) silence()
    setPlaying(false)
    setNow(null)
  }

  const start = () => {
    clock.current?.stop()
    if (!latest.current.part.beats) return
    const heard = new Map<number, S | 'end' | undefined>()
    clock.current = startClock({
      bpm: ticksPerMinute(latest.current.bpm, latest.current.bar),
      onTime: (beat, time) => {
        const o = latest.current
        if (beat >= o.part.beats) {
          heard.set(beat, 'end')
          return
        }
        const step = o.part.steps.find((s) => s.start === beat)
        heard.set(beat, step)
        if (step) o.play(step, time)
      },
      onBeat: (beat) => {
        const step = heard.get(beat)
        heard.delete(beat)
        if (step === 'end') stop(true)
        else if (step) setNow(step)
      },
    })
    setPlaying(true)
  }

  useEffect(() => clock.current?.setTempo(ticksPerMinute(options.bpm, options.bar)), [options.bpm, options.bar])
  useEffect(
    () => () => {
      if (!clock.current) return
      clock.current.stop()
      clock.current = null
      silence()
    },
    [],
  )

  return { playing, now, toggle: () => (playing ? stop() : start()), stop: () => stop() }
}
