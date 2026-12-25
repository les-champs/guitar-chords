import { useEffect, useRef, useState } from 'react'
import type { MelodyNote, Song } from '../lib/db'
import { playTune } from '../lib/audio/synth'
import { changeNote, past, rangeName, setMelody, type Range } from '../lib/melody'
import type { EditOptions } from '../lib/songs'
import { midiName, pretty } from '../lib/theory/notes'
import { useKeys } from '../lib/useKeys'
import { Icon } from './ui'

interface Props {
  section: string
  /** As they sound. */
  notes: MelodyNote[]
  flats: boolean
  voice: Range | null
  /** You're in this section: its key plays this tune. */
  here: boolean
  edit: (f: (s: Song) => Song, options?: EditOptions) => void
}

/** Room for the names over the notes, and the least a second takes up. */
const TOP = 14
const TALL = 62
const SECOND = 44

/** A section's tune: higher is higher, longer is longer. Click a note to hear it, ↑ ↓ to put it right. */
export function Tune({ section, notes, flats, voice, here, edit }: Props) {
  const [now, setNow] = useState<number | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const end = () => {
    stop.current?.()
    stop.current = null
    setNow(null)
  }
  const play = (some = notes) => {
    end()
    const first = notes.indexOf(some[0])
    stop.current = playTune(
      some.map((n) => ({ ...n, start: n.start - some[0].start })),
      (i) => (i == null ? end() : setNow(first + i)),
    )
  }
  useEffect(() => () => stop.current?.(), [])
  useKeys((k) => {
    if (k === 'W' && here) return void (stop.current ? end() : play())
    return false
  })

  const low = Math.min(...notes.map((n) => n.midi))
  const high = Math.max(...notes.map((n) => n.midi))
  const last = notes[notes.length - 1]
  const seconds = last.start + last.length
  // A tune that hardly moves shouldn't look like a big jump.
  const steps = Math.max(high - low, 7)
  const step = (TALL - TOP - 6) / steps
  const [below, above] = voice ? past({ low, high }, voice) : [0, 0]
  const name = (midi: number) => pretty(midiName(midi, flats))
  return (
    <div className="tune" role="group" aria-label="Tune">
      <button className="chip" aria-label={now == null ? 'Play the tune' : 'Stop the tune'} onClick={() => (now == null ? play() : end())}>
        <Icon name={now == null ? 'play' : 'pause'} size={14} fill />
      </button>
      <div className="tune-box">
        <div className="tune-notes" style={{ minWidth: seconds * SECOND, height: TALL }}>
          {notes.map((n, i) => (
            <button
              key={i}
              className={`tune-note${now === i ? ' now' : ''}`}
              style={{ left: `${(100 * n.start) / seconds}%`, width: `calc(${(100 * n.length) / seconds}% - 2px)`, top: TOP + (high - n.midi) * step }}
              aria-label={`${name(n.midi)}, note ${i + 1}`}
              onClick={(e) => {
                e.currentTarget.focus({ preventScroll: true })
                play([n])
              }}
              onKeyDown={(e) => {
                if (e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return
                const by = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
                const beside = e.key === 'ArrowRight' ? e.currentTarget.nextElementSibling : e.key === 'ArrowLeft' ? e.currentTarget.previousElementSibling : null
                if (by) {
                  edit((s) => changeNote(s, section, i, by), { tag: `tune:${section}:${i}` })
                  play([{ ...n, midi: n.midi + by }])
                } else if (e.key === 'Backspace' || e.key === 'Delete') edit((s) => changeNote(s, section, i, 0))
                else if (beside instanceof HTMLElement) beside.focus()
                else if (!e.key.startsWith('Arrow')) return
                e.preventDefault()
              }}
            >
              <span>{name(n.midi)}</span>
            </button>
          ))}
        </div>
      </div>
      <span className="mono tune-range">
        {pretty(rangeName({ low, high }, flats))}
        {(below > 0 || above > 0) && <i>{below && above ? 'too wide' : below ? 'too low' : 'too high'}</i>}
      </span>
      <button className="chip" aria-label="Remove the tune" title="Remove" onClick={() => edit((s) => setMelody(s, section, null))}>
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}
