import { useEffect, useMemo, useRef, useState } from 'react'
import { isMatch, type Candidate } from '../../lib/audio/chroma'
import { hear, PATH_CANDIDATES } from '../../lib/audio/mic'
import { startMetronome, type Metronome } from '../../lib/audio/metronome'
import { strum } from '../../lib/audio/synth'
import { RUN_PASS } from '../../lib/stats'
import { chordName } from '../../lib/theory/chords'
import { pretty } from '../../lib/theory/notes'
import { BEATS_PER_BAR, fingerings, keyName, passesFor, progressionById, slotsOf, type Fingering } from '../../lib/theory/progressions'
import { STANDARD } from '../../lib/theory/tunings'
import { voicingNotes } from '../../lib/theory/voicings'
import { useKeys } from '../../lib/useKeys'
import { useMic } from '../../lib/useMic'
import { useStoredState } from '../../lib/useStoredState'
import { ChordDiagram } from '../ChordDiagram'
import { MicMeter } from '../MicMeter'

export interface RunResult {
  prog: string
  key: number
  capo: number
  bpm: number
  correct: number
  total: number
  mic: boolean
}

interface Props {
  prog: string
  /** The key it sounds in. */
  keyPc: number
  /** Capo fret, or undefined for the easiest. */
  capo?: number
  bpm: number
  best?: number
  lefty: boolean
  micOn: boolean
  onDone: (r: RunResult) => void
  onNext?: () => void
}

type Phase = 'ready' | 'countdown' | 'running' | 'grade' | 'done'
const BEATS = BEATS_PER_BAR

/** One chord of the run: which shape (index into the fingering), from which beat (after the count-in), for how many beats. */
interface RunSlot {
  shape: number
  start: number
  beats: number
}

/** The slot sounding at beat `t` (counted from the end of the count-in). */
const slotAt = (slots: RunSlot[], t: number) => slots.findIndex((s) => t >= s.start && t < s.start + s.beats)

/** Notes a shape sounds with a capo on. */
const sounding = (frets: number[], capo: number) => voicingNotes(frets, STANDARD).map((n) => (n == null ? null : n + capo))


/**
 * Progression run: a bar of count-in, then the progression in time, the next
 * chord always shown a bar ahead. With the mic on, each bar is checked; without
 * it, you say how it went. A clean run (80%+) at a tempo becomes your best.
 */
export function RunStep({ prog: progId, keyPc, capo: capoIn, bpm: startBpm, best: bestNow, lefty, micOn, onDone, onNext }: Props) {
  const prog = progressionById(progId)!
  const fing: Fingering = useMemo(() => {
    const all = fingerings(prog, keyPc)
    return (capoIn != null ? all.find((f) => f.capo === capoIn) : undefined) ?? all[0]
  }, [prog, keyPc, capoIn])
  // The progression, round enough times to last 8 bars; a bar with two chords gives each two beats.
  const slots: RunSlot[] = useMemo(() => {
    const one = slotsOf(prog)
    const length = prog.numerals.length * BEATS
    return Array.from({ length: passesFor(prog.numerals.length) }).flatMap((_, pass) => one.map((s, i) => ({ shape: i, start: pass * length + s.start, beats: s.beats })))
  }, [prog])
  const totalBeats = slots.length ? slots[slots.length - 1].start + slots[slots.length - 1].beats : 0
  const bars = useMemo(() => slots.map((s) => s.shape), [slots])
  const [phase, setPhase] = useState<Phase>('ready')
  const [bpm, setBpm] = useState(startBpm)
  const [beat, setBeat] = useState(-1)
  const [backing, setBacking] = useStoredState('run-backing', true)
  const [marks, setMarks] = useState<(boolean | null)[]>([])
  const [result, setResult] = useState<RunResult | null>(null)
  // Your best before this run, so a new record shows as one after it's saved.
  const [best, setBest] = useState(bestNow)
  /** Bumped by each Start: the metronome lives as long as one run. */
  const [runId, setRunId] = useState(0)
  const metro = useRef<Metronome | null>(null)
  const hits = useRef(0)
  const beatRef = useRef(-1)
  const listening = micOn && phase !== 'done' && phase !== 'grade'
  const phaseRef = useRef(phase)
  const micJudgingRef = useRef(false)
  const strummingRef = useRef(false)

  const candidates: Candidate[] = useMemo(() => {
    const own = fing.shapes.map((_, i) => ({ id: `run:${i}`, notes: sounding(fing.voicings[i].frets, fing.capo).filter((n): n is number => n != null) }))
    return [...own, ...PATH_CANDIDATES]
  }, [fing])

  const bar = beat < BEATS ? -1 : slotAt(slots, beat - BEATS)
  const mic = useMic(listening, (m, frame) => {
    const t = beatRef.current - BEATS
    const b = slotAt(slots, t)
    if (phaseRef.current !== 'running' || b < 0) return
    // Give the first beat of each chord to the change itself.
    if (t === slots[b].start) return
    const heard = hear(m, frame, candidates)
    if (heard && isMatch(heard, `run:${bars[b]}`)) hits.current++
  })
  const micJudging = micOn && mic.status === 'on'
  // Backing strums would be heard by the mic, so they're off while it judges.
  const strumming = backing && !micJudging
  useEffect(() => {
    phaseRef.current = phase
    micJudgingRef.current = micJudging
    strummingRef.current = strumming
  })

  const finish = (correct: number, isMic: boolean) => {
    const r = { prog: progId, key: keyPc, capo: fing.capo, bpm, correct, total: bars.length, mic: isMic }
    setResult(r)
    setPhase('done')
    onDone(r)
  }

  useEffect(() => {
    if (!runId) return
    hits.current = 0
    const marksNow: (boolean | null)[] = bars.map(() => null)
    metro.current = startMetronome(bpm, BEATS, (b) => {
      beatRef.current = b
      setBeat(b)
      const t = b - BEATS
      if (t === 0) setPhase('running')
      // Judge the chord that just ended: two heard frames for a whole bar, one for a half.
      const ended = slots.findIndex((s) => s.start + s.beats === t)
      if (ended >= 0) {
        marksNow[ended] = hits.current >= (slots[ended].beats >= BEATS ? 2 : 1)
        hits.current = 0
        setMarks([...marksNow])
      }
      if (t >= totalBeats) {
        metro.current?.stop()
        metro.current = null
        setBeat(-1)
        if (micJudgingRef.current) finish(marksNow.filter(Boolean).length, true)
        else setPhase('grade')
        return
      }
      const now = slotAt(slots, t)
      if (now >= 0 && slots[now].start === t && strummingRef.current) strum(sounding(fing.voicings[bars[now]].frets, fing.capo))
    })
    return () => {
      metro.current?.stop()
      metro.current = null
    }
  }, [runId]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => {
    setBest(bestNow)
    setMarks(bars.map(() => null))
    setResult(null)
    setBeat(-1)
    beatRef.current = -1
    setPhase('countdown')
    setRunId((n) => n + 1)
  }
  const stop = () => {
    metro.current?.stop()
    metro.current = null
    setBeat(-1)
    setPhase('ready')
  }
  const grade = (part: number) => finish(Math.round(bars.length * part), false)

  useKeys((k) => {
    if (phase === 'ready') {
      if (k === ' ') start()
      else if (k === 'ArrowUp' || k === '+') setBpm((b) => Math.min(200, b + 4))
      else if (k === 'ArrowDown' || k === '-') setBpm((b) => Math.max(30, b - 4))
      else if (k === 'Enter' && onNext) onNext()
      else return false
    } else if (phase === 'countdown' || phase === 'running') {
      if (k === 'Escape' || k === ' ') stop()
      else return false
    } else if (phase === 'grade') {
      if (k === '1') grade(1)
      else if (k === '2') grade(0.75)
      else if (k === '3') grade(0.4)
      else return false
    } else if (phase === 'done') {
      if (k === ' ') start()
      else if (k === 'Enter' && onNext) onNext()
      else return false
    }
  })

  const cur = bar >= 0 && bar < bars.length ? bars[bar] : bars[0]
  // Before the start the first chord is on screen, so "next" is the second.
  const nxt = bar < 0 ? (bars.length > 1 ? bars[1] : null) : bar + 1 < bars.length ? bars[bar + 1] : null
  const name = (i: number) => pretty(chordName(fing.shapes[i]))
  const passed = result ? result.correct / result.total >= RUN_PASS : false
  const newBest = passed && result != null && result.bpm > (best ?? 0)

  return (
    <div className="step">
      <div className="lcd stage step-stage run">
        <div className="stage-title">
          <span className="lbl-lcd">
            {prog.name} · {pretty(keyName(keyPc, prog.minor))}
            {fing.capo ? ` · capo ${fing.capo}` : ''}
          </span>
          <span className="lbl-lcd right">
            {bpm} bpm{best ? ` · best ${best}` : ''}
          </span>
        </div>

        {phase === 'done' && result ? (
          <div className="quiz-done">
            <div className="lbl-lcd">{result.mic ? 'Bars the mic heard clean' : 'How it went'}</div>
            <div className={`mono readout${newBest ? ' lamp-text' : ''}`}>
              {result.correct}
              <small>/{result.total}</small>
            </div>
            <p>{newBest ? `New best tempo: ${result.bpm} bpm.` : passed ? `Clean at ${result.bpm} bpm. Try it 4 faster next.` : `Not quite clean at ${result.bpm} bpm. Slow down a little and go again.`}</p>
          </div>
        ) : (
          <div className="run-now">
            <div className="run-chord">
              <div className="lbl-lcd">{phase === 'countdown' ? 'Get ready' : phase === 'running' ? `Bar ${Math.floor(slots[bar].start / BEATS) + 1} of ${totalBeats / BEATS}` : phase === 'grade' ? 'Done' : 'First chord'}</div>
              <div className="mono run-name">{phase === 'countdown' ? 4 - (beat % BEATS) : name(cur)}</div>
              <ChordDiagram chord={fing.shapes[cur]} voicing={fing.voicings[cur]} tuning={STANDARD} lefty={lefty} compact />
            </div>
            <div className="run-next">
              <div className="lbl-lcd">Next</div>
              <div className="mono run-next-name">{phase === 'countdown' ? name(bars[0]) : nxt != null ? name(nxt) : '–'}</div>
              {(phase === 'countdown' || nxt != null) && <ChordDiagram chord={fing.shapes[phase === 'countdown' ? bars[0] : nxt!]} voicing={fing.voicings[phase === 'countdown' ? bars[0] : nxt!]} tuning={STANDARD} lefty={lefty} compact />}
            </div>
          </div>
        )}

        <div className="run-bars" aria-label="Bars">
          {bars.map((c, i) => (
            <span key={i} className={`run-bar${slots[i].beats < BEATS ? ' half' : ''}${i === bar ? ' now' : ''}${marks[i] === true ? ' ok' : marks[i] === false ? ' miss' : ''}`} title={name(c)}>
              {name(c)}
            </span>
          ))}
        </div>
        <div className="beats" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={beat >= 0 && beat % BEATS === i ? (i === 0 ? 'on accent' : 'on') : ''} />
          ))}
        </div>
      </div>

      <div className="keys">
        {phase === 'ready' || phase === 'done' ? (
          <>
            <button className={`key${phase === 'ready' || !passed ? ' lamp' : ''}`} onClick={start}>
              {phase === 'done' ? 'Again' : 'Start'} <kbd>space</kbd>
            </button>
            <span className="tempo">
              <button className="key small" aria-label="Slower" onClick={() => setBpm((b) => Math.max(30, b - 4))}>
                −
              </button>
              <span className="lcd mono tempo-read">{bpm}</span>
              <button className="key small" aria-label="Faster" onClick={() => setBpm((b) => Math.min(200, b + 4))}>
                +
              </button>
            </span>
            <button className={`key${backing ? ' on' : ''}`} aria-pressed={backing} onClick={() => setBacking(!backing)} title={micJudging ? 'Off while the mic listens' : 'Strum each chord on beat 1'}>
              Backing strum
            </button>
          </>
        ) : phase === 'grade' ? (
          <>
            <button className="key lamp" onClick={() => grade(1)}>
              Clean <kbd>1</kbd>
            </button>
            <button className="key" onClick={() => grade(0.75)}>
              A few slips <kbd>2</kbd>
            </button>
            <button className="key" onClick={() => grade(0.4)}>
              Fell apart <kbd>3</kbd>
            </button>
          </>
        ) : (
          <button className="key" onClick={stop}>
            Stop <kbd>esc</kbd>
          </button>
        )}
        <span className="keys-gap" />
        {onNext && (phase === 'ready' || phase === 'done') && (
          <button className={`key${phase === 'done' && passed ? ' lamp' : ''}`} onClick={onNext}>
            {phase === 'done' ? 'Next' : 'Skip'} <kbd>↵</kbd>
          </button>
        )}
      </div>
      {micOn && phase !== 'done' && phase !== 'grade' && <MicMeter status={mic.status} error={mic.error} level={mic.level} note={micJudging ? 'The mic checks each bar. Change on beat 1 and let the chord ring.' : undefined} />}
      {phase === 'ready' && (
        <p className="fine">
          A bar of clicks to count you in, then {totalBeats / BEATS} bars, four beats each: change chord on every “1”{slots.some((s) => s.beats < BEATS) ? ' (and on “3” where two chords share a bar)' : ''}. The next chord is always shown, so look ahead while you strum.{' '}
          {micOn ? '' : 'At the end you say how it went.'}
        </p>
      )}
    </div>
  )
}
