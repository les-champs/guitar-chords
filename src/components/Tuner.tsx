import { useRef, useState } from 'react'
import { centsOff, detectPitch, nearestString } from '../lib/audio/pitch'
import { pick } from '../lib/audio/synth'
import { midiName, pretty } from '../lib/theory/notes'
import { tuningLabel, type Tuning } from '../lib/theory/tunings'
import { useKeys } from '../lib/useKeys'
import { useMic } from '../lib/useMic'
import { MicMeter } from './MicMeter'

interface Props {
  tuning: Tuning
  onClose: () => void
}

const STRING_NAMES = ['6th (thickest)', '5th', '4th', '3rd', '2nd', '1st (thinnest)']
const IN_TUNE = 5

/**
 * Tuner: pluck one string and it shows how far off it is from the selected
 * tuning, so it also walks you through drop D, open G and the rest.
 */
export function Tuner({ tuning, onClose }: Props) {
  const [locked, setLocked] = useState<number | null>(null)
  const [reading, setReading] = useState<{ freq: number; string: number } | null>(null)
  const [steady, setSteady] = useState(0)
  const recent = useRef<number[]>([])
  const flats = tuningLabel(tuning.notes).includes('b')

  const mic = useMic(
    true,
    (_m, frame) => {
      const p = detectPitch(frame.samples.subarray(frame.samples.length - 4096), frame.sampleRate)
      if (!p || p.clarity < 0.8) {
        recent.current = []
        setSteady(0)
        return
      }
      // A median of the last few readings keeps the needle calm.
      const r = [...recent.current, p.freq].slice(-5)
      recent.current = r
      const freq = [...r].sort((a, b) => a - b)[Math.floor(r.length / 2)]
      const string = locked ?? nearestString(freq, tuning.notes)
      setReading({ freq, string })
      setSteady((n) => (Math.abs(centsOff(freq, tuning.notes[string])) < IN_TUNE ? n + 1 : 0))
    },
    60,
  )

  useKeys((k) => {
    if (k === 'Escape') onClose()
    else if (k >= '1' && k <= '6') {
      const s = 6 - Number(k)
      setLocked(s)
      pick(tuning.notes[s], s)
    } else if (k === '0') setLocked(null)
    else return false
  })

  const target = reading ? tuning.notes[reading.string] : null
  const cents = reading && target != null ? centsOff(reading.freq, target) : null
  const shown = cents == null ? 0 : Math.max(-50, Math.min(50, cents))
  const inTune = cents != null && Math.abs(cents) < IN_TUNE
  const far = cents != null && Math.abs(cents) > 100
  const advice =
    cents == null
      ? 'Pluck one string and let it ring.'
      : inTune
        ? steady > 8
          ? 'In tune.'
          : 'Nearly there: hold it.'
        : far
          ? `About ${Math.round(Math.abs(cents) / 100)} semitone${Math.round(Math.abs(cents) / 100) === 1 ? '' : 's'} ${cents < 0 ? 'low: tighten (tune up)' : 'high: loosen (tune down)'}.`
          : cents < 0
            ? 'Flat: tighten the string a little (tune up).'
            : 'Sharp: loosen the string a little (tune down).'

  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mod dialog tuner" role="dialog" aria-modal="true" aria-label="Tuner">
        <div className="mod-head">
          <span className="lbl">
            Tuner · {tuning.name} <span className="mono">{pretty(tuningLabel(tuning.notes))}</span>
          </span>
          <button className="key small" onClick={onClose} aria-label="Close" autoFocus>
            ✕
          </button>
        </div>

        <div className="lcd tuner-screen">
          <div className="tuner-note mono">{reading ? pretty(midiName(Math.round(69 + 12 * Math.log2(reading.freq / 440)), flats)) : '–'}</div>
          <div className="lbl-lcd">{reading && target != null ? `${STRING_NAMES[reading.string]} string → ${pretty(midiName(target, flats))}` : locked != null ? `${STRING_NAMES[locked]} string → ${pretty(midiName(tuning.notes[locked], flats))}` : 'Any string'}</div>
          <svg className="needle" viewBox="0 0 300 70" aria-hidden="true">
            {[-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50].map((c) => (
              <line key={c} x1={150 + c * 2.6} x2={150 + c * 2.6} y1={c === 0 ? 8 : 18} y2={36} className={c === 0 ? 'tick zero' : 'tick'} />
            ))}
            <rect x={150 - IN_TUNE * 2.6} y={40} width={IN_TUNE * 5.2} height={6} rx={2} className="in-zone" />
            {cents != null && <line x1={150 + shown * 2.6} x2={150 + shown * 2.6} y1={4} y2={50} className={`pointer${inTune ? ' ok' : ''}`} />}
            <text x={18} y={66} className="scale">
              flat
            </text>
            <text x={282} y={66} className="scale" textAnchor="end">
              sharp
            </text>
          </svg>
          <div className="tuner-cents mono">{cents == null ? ' ' : `${cents > 0 ? '+' : ''}${Math.round(cents)} cents`}</div>
          <p className={`tuner-advice${inTune && steady > 8 ? ' ok' : ''}`}>{advice}</p>
        </div>

        <div className="tuner-strings" role="group" aria-label="Strings: click to hear the target note and tune that string">
          {tuning.notes.map((n, s) => (
            <button key={s} className={`key${locked === s ? ' on' : ''}${reading?.string === s ? ' near' : ''}`} onClick={() => (setLocked(s), pick(n, s))} title={`${STRING_NAMES[s]} string: hear ${midiName(n, flats)}`}>
              <span className="mono">{pretty(midiName(n, flats))}</span>
              <kbd>{6 - s}</kbd>
            </button>
          ))}
          <button className={`key${locked == null ? ' on' : ''}`} onClick={() => setLocked(null)}>
            Auto <kbd>0</kbd>
          </button>
        </div>
        <MicMeter status={mic.status} error={mic.error} level={mic.level} note="Listening. Click a string above to hear its note." />
      </div>
    </div>
  )
}
