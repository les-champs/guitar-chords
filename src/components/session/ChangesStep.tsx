import { useEffect, useRef, useState } from 'react'
import { changeCounter, heardAs } from '../../lib/audio/chroma'
import { hear } from '../../lib/audio/mic'
import { startMetronome, type Metronome } from '../../lib/audio/metronome'
import { strum } from '../../lib/audio/synth'
import { pairItems } from '../../lib/path'
import { pretty } from '../../lib/theory/notes'
import { STANDARD } from '../../lib/theory/tunings'
import { voicingNotes } from '../../lib/theory/voicings'
import { useKeys } from '../../lib/useKeys'
import { useMic } from '../../lib/useMic'
import { useStoredState } from '../../lib/useStoredState'
import { ChordDiagram } from '../ChordDiagram'
import { MicMeter } from '../MicMeter'

interface Props {
  pair: string
  best: number
  /** The speed that unlocks the next chord, when this pair is the one that gates it. */
  target?: number
  lefty: boolean
  /** The mic setting is on: offer to let the mic count. */
  micOn?: boolean
  onResult: (count: number, bpm?: number, mic?: boolean) => void
  onNext: () => void
}

const SECONDS = 60

type Phase = 'ready' | 'countdown' | 'running' | 'done'

/**
 * One-minute changes: switch between two chords for a minute, counting each
 * clean change (press space or the big button as you land it). Optional click.
 */
export function ChangesStep({ pair, best: bestNow, target, lefty, micOn = false, onResult, onNext }: Props) {
  const items = pairItems(pair)
  // Your best before this visit, so a new record shows as one even after it's saved.
  const [best, setBest] = useState(bestNow)
  const [phase, setPhase] = useState<Phase>('ready')
  const [count, setCount] = useState(0)
  const [left, setLeft] = useState(SECONDS)
  const [tick, setTick] = useState(3)
  const [beat, setBeat] = useState(-1)
  const [click, setClick] = useStoredState('changes-click', false)
  const [bpm, setBpm] = useStoredState('changes-bpm', 60)
  const metro = useRef<Metronome | null>(null)
  const counted = useRef(0)
  const endAt = useRef(0)
  const [micCount, setMicCount] = useStoredState('changes-mic', true)
  const listening = micOn && micCount
  const counter = useRef(changeCounter('', ''))
  const [heardKey, setHeardKey] = useState<string | null>(null)
  const phaseRef = useRef(phase)
  useEffect(() => {
    phaseRef.current = phase
  })
  const mic = useMic(listening && phase !== 'done', (m, frame) => {
    if (!items) return
    const heard = hear(m, frame)
    const guess = heard && heardAs(heard, [items[0].key, items[1].key])
    setHeardKey(guess)
    if (phaseRef.current === 'running' && counter.current.push(guess)) {
      counted.current++
      setCount(counted.current)
    }
  })
  const micCounting = listening && mic.status === 'on'

  // Count-in, then the minute itself.
  useEffect(() => {
    if (phase === 'countdown') {
      const t = setTimeout(() => {
        if (tick > 1) return setTick(tick - 1)
        endAt.current = performance.now() + SECONDS * 1000
        setPhase('running')
      }, 1000)
      return () => clearTimeout(t)
    }
    if (phase === 'running') {
      const t = setInterval(() => {
        const ms = endAt.current - performance.now()
        setLeft(Math.max(0, Math.ceil(ms / 1000)))
        if (ms <= 0) {
          setPhase('done')
          onResult(counted.current, click ? bpm : undefined, micCounting)
        }
      }, 100)
      return () => clearInterval(t)
    }
  }, [phase, tick]) // eslint-disable-line react-hooks/exhaustive-deps

  // The click runs through the count-in and the minute.
  useEffect(() => {
    if ((phase === 'countdown' || phase === 'running') && click) {
      metro.current = startMetronome(bpm, 4, setBeat)
      return () => {
        metro.current?.stop()
        metro.current = null
        setBeat(-1)
      }
    }
  }, [phase === 'countdown' || phase === 'running', click]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => metro.current?.setTempo(bpm), [bpm])

  const start = () => {
    setBest(Math.max(best, counted.current))
    counted.current = 0
    counter.current = changeCounter(items?.[0].key ?? '', items?.[1].key ?? '')
    setCount(0)
    setLeft(SECONDS)
    setTick(3)
    setPhase('countdown')
  }
  const bump = () => {
    if (phase !== 'running') return
    counted.current++
    setCount(counted.current)
  }

  useKeys((k) => {
    if (k === ' ' || k === 'Enter') {
      if (phase === 'running') bump()
      else if (phase === 'ready' || (phase === 'done' && k === ' ')) start()
      else if (phase === 'done' && k === 'Enter') onNext()
    } else if (k === 'Escape' && (phase === 'running' || phase === 'countdown')) setPhase('ready')
    else return false
  })

  if (!items) return null
  const [a, b] = items
  const newBest = phase === 'done' && count > best
  const showTarget = target ?? null

  return (
    <div className="step">
      <div className="lcd stage step-stage changes">
        <div className="stage-title">
          <span className="lbl-lcd">One-minute changes</span>
          <span className="lbl-lcd right">{phase === 'running' ? `0:${String(left).padStart(2, '0')} left` : `best ${best}${showTarget ? ` · unlocks at ${showTarget}` : ''}`}</span>
        </div>
        <div className="pair">
          {[a, b].map((it, i) => (
            <div key={it.key} className={`pair-chord${micCounting && heardKey === it.key ? ' heard' : ''}`}>
              <div className="mono pair-name">{pretty(it.name)}</div>
              <div className="pair-diagram">
                <ChordDiagram chord={it.chord} voicing={it.voicing} tuning={STANDARD} lefty={lefty} />
              </div>
              {phase === 'ready' && (
                <button className="key small" onClick={() => strum(voicingNotes(it.voicing.frets, STANDARD))}>
                  Hear {pretty(it.name)}
                </button>
              )}
              {i === 0 && <span className="pair-arrow" aria-hidden="true">↔</span>}
            </div>
          ))}
        </div>
        <div className="readouts">
          <div>
            <div className="lbl-lcd">Clean changes</div>
            <div className={`mono readout${newBest ? ' lamp-text' : ''}`}>{phase === 'countdown' ? tick : count}</div>
          </div>
          <div>
            <div className="lbl-lcd">{phase === 'done' ? (newBest ? 'New best!' : best ? `Best ${best}` : 'First try') : phase === 'countdown' ? 'Get ready' : phase === 'running' ? 'Go' : 'Press start'}</div>
            <div className="beats" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={beat >= 0 && beat % 4 === i ? (i === 0 ? 'on accent' : 'on') : ''} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="keys">
        {phase === 'running' ? (
          <button className="key lamp wide" onClick={bump}>
            {micCounting ? 'It missed one' : 'Changed!'} <kbd>space</kbd>
          </button>
        ) : phase === 'countdown' ? (
          <button className="key" onClick={() => setPhase('ready')}>
            Stop <kbd>esc</kbd>
          </button>
        ) : (
          <button className={`key${phase === 'ready' ? ' lamp' : ''}`} onClick={start}>
            {phase === 'done' ? 'Again' : 'Start'} <kbd>space</kbd>
          </button>
        )}
        {(phase === 'ready' || phase === 'done') && (
          <>
            <button className={`key${click ? ' on' : ''}`} aria-pressed={click} onClick={() => setClick(!click)}>
              Click
            </button>
            {micOn && (
              <button className={`key${micCount ? ' on' : ''}`} aria-pressed={micCount} onClick={() => setMicCount(!micCount)} title="Let the mic count your changes">
                Mic counts
              </button>
            )}
            {click && (
              <span className="tempo">
                <button className="key small" aria-label="Slower" onClick={() => setBpm(Math.max(30, bpm - 4))}>
                  −
                </button>
                <span className="lcd mono tempo-read">{bpm}</span>
                <button className="key small" aria-label="Faster" onClick={() => setBpm(Math.min(200, bpm + 4))}>
                  +
                </button>
              </span>
            )}
          </>
        )}
        <span className="keys-gap" />
        {phase !== 'running' && phase !== 'countdown' && (
          <button className={`key${phase === 'done' ? ' lamp' : ''}`} onClick={onNext}>
            {phase === 'done' ? 'Next' : 'Skip'} <kbd>↵</kbd>
          </button>
        )}
      </div>
      {listening && phase !== 'done' && <MicMeter status={mic.status} error={mic.error} level={mic.level} note={micCounting ? (phase === 'running' ? `The mic is counting${heardKey ? ` · hearing ${pretty(items.find((i) => i.key === heardKey)?.name ?? '')}` : ''}. Press space for one it missed.` : heardKey ? 'Hearing ' + pretty(items.find((i) => i.key === heardKey)?.name ?? '') : 'Strum either chord: it lights up when the mic hears it.') : undefined} />}
      {phase === 'ready' &&
        (micCounting ? (
          <p className="fine">Switch between the two chords for a minute, strumming each one. The mic counts a change each time it hears the other chord; press space for any it missed. Speed comes from not lifting your fingers further than you need to.</p>
        ) : (
          <p className="fine">Switch between the two chords for a minute. Each time you land a chord cleanly, press space (or the button). Speed comes from not lifting your fingers further than you need to.</p>
        ))}
    </div>
  )
}
