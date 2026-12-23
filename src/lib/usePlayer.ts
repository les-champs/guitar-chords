import { useEffect, useRef, useState } from 'react'
import { startClock, type Clock } from './audio/metronome'
import { silence, strum } from './audio/synth'

/** Something to play: chords with their start in beats, and how many beats there are in all. */
export interface Part<S extends { start: number }> {
  steps: S[]
  beats: number
}

interface Options<S extends { start: number }> {
  part: Part<S>
  notes: (step: S) => (number | null)[]
  bar: number
  bpm: number
  loop: boolean
  click: boolean
}

/** 6/8 is counted in two: the tempo is the dotted beat, and the clock ticks its three eighths. */
const ticksPerMinute = (bpm: number, bar: number) => (bar === 6 ? bpm * 3 : bpm)

/**
 * Plays chords in time. Whatever you change while it plays (chords, lengths, tempo, click) is heard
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
    // Beats played before this time round (the song can change length while it plays).
    let from = 0
    const heard = new Map<number, S | 'end' | undefined>()
    clock.current = startClock({
      bpm: ticksPerMinute(latest.current.bpm, latest.current.bar),
      click: (beat) => {
        const o = latest.current
        if (beat - from >= o.part.beats) {
          if (!o.loop || !o.part.beats) return 0
          from = beat
        }
        const inBar = (beat - from) % o.bar
        return !o.click ? 0 : inBar === 0 ? 0.3 : o.bar === 6 && inBar !== 3 ? 0.08 : 0.16
      },
      onTime: (beat, time) => {
        const o = latest.current
        const at = beat - from
        if (at >= o.part.beats) {
          heard.set(beat, 'end')
          return
        }
        const step = o.part.steps.find((s) => s.start === at)
        heard.set(beat, step)
        if (step) strum(o.notes(step), 'down', time)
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
