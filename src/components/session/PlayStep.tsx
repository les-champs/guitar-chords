import { useEffect, useRef, useState } from 'react'
import { isMatch } from '../../lib/audio/chroma'
import { hear } from '../../lib/audio/mic'
import { strum } from '../../lib/audio/synth'
import { pathItem } from '../../lib/path'
import { chordLongName } from '../../lib/theory/chords'
import { pretty } from '../../lib/theory/notes'
import { STANDARD } from '../../lib/theory/tunings'
import { voicingNotes } from '../../lib/theory/voicings'
import { useKeys } from '../../lib/useKeys'
import { useMic } from '../../lib/useMic'
import { ChordDiagram } from '../ChordDiagram'
import { MicMeter } from '../MicMeter'

interface Props {
  items: string[]
  lefty: boolean
  onDone: (correct: number, total: number, avgMs?: number) => void
  onNext: () => void
}

interface Result {
  key: string
  found: boolean
  /** Time to find it, when the mic heard it. */
  ms?: number
  hinted: boolean
}

/** Frames in a row (about 0.1 s each) the chord must be heard before it counts. */
const HOLD = 3

/**
 * Play it: a chord name appears, you play it, the mic confirms it. Timed, so it
 * measures how fast you can find each chord. You can always grade yourself if
 * the mic gets it wrong.
 */
export function PlayStep({ items, lefty, onDone, onNext }: Props) {
  const [at, setAt] = useState(0)
  const [results, setResults] = useState<Result[]>([])
  const [hint, setHint] = useState(false)
  const [found, setFound] = useState(false)
  const [heardName, setHeardName] = useState<string | null>(null)
  const run = useRef(0)
  const startedAt = useRef(0)
  const done = at >= items.length
  const item = done ? undefined : pathItem(items[at])

  const mic = useMic(!done, (m, frame) => {
    if (!item || found) return
    if (!startedAt.current) startedAt.current = performance.now()
    const heard = hear(m, frame)
    if (!heard) {
      run.current = 0
      setHeardName(null)
      return
    }
    if (isMatch(heard, item.key)) {
      run.current++
      setHeardName(item.name)
      if (run.current >= HOLD) finish(true, performance.now() - startedAt.current)
    } else {
      run.current = 0
      setHeardName(heard.best && isMatch(heard, heard.best) ? (pathItem(heard.best)?.name ?? null) : '?')
    }
  })

  // Start the clock for each chord once the mic is listening.
  useEffect(() => {
    run.current = 0
    startedAt.current = mic.status === 'on' ? performance.now() : 0
  }, [at, mic.status])

  // After a find, a short pause on the green lamp, then the next chord.
  useEffect(() => {
    if (!found) return
    const t = setTimeout(() => {
      setFound(false)
      setHint(false)
      setHeardName(null)
      setAt((i) => i + 1)
    }, 900)
    return () => clearTimeout(t)
  }, [found])

  function finish(ok: boolean, ms?: number) {
    if (!item || found) return
    const next = [...results, { key: item.key, found: ok, ms, hinted: hint }]
    setResults(next)
    if (next.length === items.length) {
      const timed = next.filter((r) => r.found && r.ms != null)
      onDone(next.filter((r) => r.found).length, items.length, timed.length ? timed.reduce((n, r) => n + r.ms!, 0) / timed.length : undefined)
    }
    if (ok) setFound(true)
    else {
      setHint(false)
      setHeardName(null)
      setAt((i) => i + 1)
    }
  }

  useKeys((k) => {
    if (done) {
      if (k === 'Enter' || k === ' ') onNext()
      else return false
      return
    }
    if (k === 'h') setHint(true)
    else if (k === 'y') finish(true)
    else if (k === 's') finish(false)
    else if (k === ' ' && hint && item) strum(voicingNotes(item.voicing.frets, STANDARD))
    else return false
  })

  if (done) {
    const right = results.filter((r) => r.found).length
    const timed = results.filter((r) => r.found && r.ms != null)
    const avg = timed.length ? timed.reduce((n, r) => n + r.ms!, 0) / timed.length / 1000 : null
    return (
      <div className="step">
        <div className="lcd stage step-stage done">
          <div className="quiz-done">
            <div className="lbl-lcd">Play it</div>
            <div className="mono readout">
              {right}
              <small>/{items.length}</small>
            </div>
            <p>{avg != null ? `${avg.toFixed(1)} s on average to find a chord the mic heard.` : 'Found by your own grading.'}</p>
            <div className="play-results">
              {results.map((r, i) => (
                <span key={i} className={`mono ${r.found ? 'ok' : 'miss'}`} title={r.found ? (r.ms != null ? `${(r.ms / 1000).toFixed(1)} s` : 'self-graded') : 'skipped'}>
                  {pretty(pathItem(r.key)?.name ?? '?')}
                  {r.found && r.ms != null ? ` ${(r.ms / 1000).toFixed(1)}s` : r.found ? ' ✓' : ' –'}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="keys">
          <span className="keys-gap" />
          <button className="key lamp" onClick={onNext}>
            Next <kbd>↵</kbd>
          </button>
        </div>
      </div>
    )
  }

  if (!item) return null
  return (
    <div className="step">
      <div className="lcd stage step-stage">
        <div className="stage-title">
          <span className="lbl-lcd">Play it · {at + 1} of {items.length}</span>
          <span className="lbl-lcd right">{heardName ? `hearing ${pretty(heardName)}` : ''}</span>
        </div>
        <div className={`review${hint ? ' shown' : ''}`}>
          <div className="review-name">
            <h1 className={`mono big${found ? ' found' : ''}`}>{pretty(item.name)}</h1>
            <p>{found ? 'Got it!' : mic.status === 'error' ? `Play ${chordLongName(item.chord)}, then grade yourself.` : `Play ${chordLongName(item.chord)} and let it ring.`}</p>
          </div>
          {hint && (
            <div className="stage-diagram">
              <ChordDiagram chord={item.chord} voicing={item.voicing} tuning={STANDARD} lefty={lefty} />
            </div>
          )}
        </div>
      </div>
      <div className="keys">
        {!hint && (
          <button className="key" onClick={() => setHint(true)}>
            Show me <kbd>H</kbd>
          </button>
        )}
        {hint && (
          <button className="key" onClick={() => strum(voicingNotes(item.voicing.frets, STANDARD))}>
            Hear it <kbd>space</kbd>
          </button>
        )}
        <span className="keys-gap" />
        <button className="key" onClick={() => finish(false)}>
          Skip <kbd>S</kbd>
        </button>
        <button className={`key${mic.status === 'error' ? ' lamp' : ''}`} onClick={() => finish(true)} title="The mic didn't catch it, but you played it right">
          I played it <kbd>Y</kbd>
        </button>
      </div>
      <MicMeter status={mic.status} error={mic.error} level={mic.level} note={heardName === '?' ? 'Hearing something, but not that chord yet. Check each string rings.' : undefined} />
    </div>
  )
}
