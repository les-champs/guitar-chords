import { useRef, useState } from 'react'
import { detectPitch } from '../lib/audio/pitch'
import { pick } from '../lib/audio/synth'
import type { Range } from '../lib/melody'
import { midiName } from '../lib/theory/notes'
import { useMic } from '../lib/useMic'
import { MicMeter } from './MicMeter'
import { Stepper } from './ui'

const LOWEST = 36
const HIGHEST = 88
/** Where the steppers start from: C3 to C5. */
const USUAL: Range = { low: 48, high: 72 }

/** Your voice's lowest and highest notes: set them, or sing them. */
export function Voice({ voice, onVoice }: { voice: Range | null; onVoice: (r: Range) => void }) {
  const [listening, setListening] = useState(false)
  const [now, setNow] = useState<number | null>(null)
  const recent = useRef<number[]>([])
  const sung = useRef<Range | null>(null)
  const mic = useMic(
    listening,
    (_m, frame) => {
      const p = detectPitch(frame.samples.subarray(frame.samples.length - 4096), frame.sampleRate, 60, 1400)
      if (!p || p.clarity < 0.85) {
        recent.current = []
        setNow(null)
        return
      }
      const all = [...recent.current, 69 + 12 * Math.log2(p.freq / 440)].slice(-6)
      recent.current = all
      setNow(Math.round(all[all.length - 1]))
      // Only a note you can hold counts.
      if (all.length < 6 || Math.max(...all) - Math.min(...all) > 0.9) return
      const note = Math.round(all.reduce((a, b) => a + b, 0) / all.length)
      const was = sung.current
      if (note < LOWEST || note > HIGHEST || (was && note >= was.low && note <= was.high)) return
      sung.current = { low: Math.min(note, was?.low ?? note), high: Math.max(note, was?.high ?? note) }
      onVoice(sung.current)
    },
    60,
  )
  const set = (r: Range, heard: number) => {
    sung.current = null
    onVoice(r)
    pick(heard)
  }
  const r = voice ?? USUAL
  return (
    <div className="setting-block">
      <span className="lbl">Your voice</span>
      <div className="keys">
        <Stepper label="Lowest" down="Lowest note down" up="Lowest note up" onDown={() => set({ ...r, low: r.low - 1 }, r.low - 1)} onUp={() => set({ ...r, low: r.low + 1 }, r.low + 1)} atMin={r.low <= LOWEST} atMax={r.low >= r.high}>
          {voice ? midiName(r.low).replace('#', '♯') : '–'}
        </Stepper>
        <Stepper label="Highest" down="Highest note down" up="Highest note up" onDown={() => set({ ...r, high: r.high - 1 }, r.high - 1)} onUp={() => set({ ...r, high: r.high + 1 }, r.high + 1)} atMin={r.high <= r.low} atMax={r.high >= HIGHEST}>
          {voice ? midiName(r.high).replace('#', '♯') : '–'}
        </Stepper>
        <button
          className={`key${listening ? ' on' : ''}`}
          aria-pressed={listening}
          onClick={() => {
            sung.current = null
            setListening(!listening)
          }}
        >
          {listening ? 'Done' : 'Sing them'}
        </button>
      </div>
      {listening && <MicMeter status={mic.status} error={mic.error} level={mic.level} note={now == null ? 'Hold your lowest note, then your highest' : midiName(now).replace('#', '♯')} />}
    </div>
  )
}
