import { useEffect, useMemo, useRef, useState } from 'react'
import { PROGRESSION_GROUPS, PROGRESSIONS, type ProgressionDef } from '../data/progressions'
import { recordRun } from '../lib/db'
import { startMetronome, type Metronome } from '../lib/audio/metronome'
import { strum } from '../lib/audio/synth'
import { learned } from '../lib/session'
import { nextTempo, runKey } from '../lib/stats'
import { chordName } from '../lib/theory/chords'
import { pretty } from '../lib/theory/notes'
import { chordsIn, fingerings, keyName, numeralHint, uniqueChords } from '../lib/theory/progressions'
import { STANDARD } from '../lib/theory/tunings'
import { voicingNotes } from '../lib/theory/voicings'
import type { Data } from '../lib/useData'
import { useKeys } from '../lib/useKeys'
import { ChordDiagram } from './ChordDiagram'
import { RunStep } from './session/RunStep'

/** Left panel in Songs: every progression, grouped. */
export function ProgressionList({ current, onPick }: { current: string; onPick: (id: string) => void }) {
  return (
    <div className="list">
      {PROGRESSION_GROUPS.map((g) => (
        <div key={g.id} className="list-group">
          <div className="lbl">{g.label}</div>
          {PROGRESSIONS.filter((p) => p.group === g.id).map((p) => (
            <button key={p.id} className="row prog-row" aria-current={p.id === current} onClick={() => onPick(p.id)}>
              <span className="prog-row-name">{p.name}</span>
              <span className="row-sub mono">{pretty(p.numerals.slice(0, 4).join(' ')) + (p.numerals.length > 4 ? ' …' : '')}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

interface ScreenProps {
  prog: ProgressionDef
  keyPc: number
  /** Chosen capo, or null to use the easiest. */
  capo: number | null
  data: Data | undefined
  lefty: boolean
  micOn: boolean
  onKey: (pc: number) => void
  onCapo: (capo: number | null) => void
}

const ALL_KEYS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5] // round the circle of fifths

/** Middle panel in Songs: the progression in a key, play-along, and the run test. */
export function ProgressionScreen({ prog, keyPc, capo, data, lefty, micOn, onKey, onCapo }: ScreenProps) {
  const known = useMemo(() => new Set(data ? learned(data.progress).map((i) => i.name) : []), [data])
  const options = useMemo(() => fingerings(prog, keyPc, known), [prog, keyPc, known])
  const fing = (capo != null ? options.find((o) => o.capo === capo) : undefined) ?? options[0]
  const sounding = chordsIn(prog, keyPc)
  const best = data?.runBest.get(runKey(prog.id, keyPc))
  const [bpm, setBpm] = useState(() => nextTempo(best))
  const [playing, setPlaying] = useState(false)
  const [bar, setBar] = useState(-1)
  const [running, setRunning] = useState(false)
  const metro = useRef<Metronome | null>(null)

  useEffect(() => {
    if (!playing) return
    metro.current = startMetronome(bpm, 4, (b) => {
      if (b % 4 !== 0) return
      const i = (b / 4) % fing.shapes.length
      setBar(i)
      strum(voicingNotes(fing.voicings[i].frets, STANDARD).map((n) => (n == null ? null : n + fing.capo)))
    })
    return () => {
      metro.current?.stop()
      metro.current = null
      setBar(-1)
    }
  }, [playing, fing]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => metro.current?.setTempo(bpm), [bpm])
  // A new progression or key stops the play-along and the run.
  useEffect(() => {
    queueMicrotask(() => {
      setPlaying(false)
      setRunning(false)
    })
  }, [prog.id, keyPc])

  useKeys((k) => {
    if (running) return false
    if (k === ' ') setPlaying((p) => !p)
    else if (k === 'r') {
      setPlaying(false)
      setRunning(true)
    } else if (k === 'ArrowUp' || k === '+') setBpm((b) => Math.min(200, b + 4))
    else if (k === 'ArrowDown' || k === '-') setBpm((b) => Math.max(30, b - 4))
    else if (k === 'ArrowRight') onKey(ALL_KEYS[(ALL_KEYS.indexOf(keyPc) + 1) % 12])
    else if (k === 'ArrowLeft') onKey(ALL_KEYS[(ALL_KEYS.indexOf(keyPc) + 11) % 12])
    else return false
  })

  if (running)
    return (
      <section className="mod screen" aria-label="Progression run">
        <div className="mod-head">
          <span className="lbl">Progression run</span>
          <button className="key small" onClick={() => setRunning(false)}>
            ‹ Back
          </button>
        </div>
        <RunStep prog={prog.id} keyPc={keyPc} capo={fing.capo} bpm={bpm} best={best} lefty={lefty} micOn={micOn} onDone={(r) => void recordRun(r)} />
      </section>
    )

  return (
    <section className="mod screen" aria-label="Progression">
      <div className="mod-head">
        <span className="lbl">Songs</span>
        <span className="lbl mono">{pretty(prog.numerals.join(' – '))}</span>
      </div>
      <div className="lcd stage prog-stage">
        <div className="stage-title">
          <h1>
            {prog.name} <span className="mono prog-in">in {pretty(keyName(keyPc, prog.minor))}</span>
          </h1>
          <span className="lbl-lcd right">{fing.capo ? `capo ${fing.capo} · shapes in ${pretty(keyName(keyPc - fing.capo, prog.minor))}` : 'no capo'}</span>
        </div>
        <div className={`prog-cards n${Math.min(prog.numerals.length, 12)}`}>
          {fing.shapes.map((c, i) => (
            <button
              key={i}
              className={`prog-card${i === bar ? ' now' : ''}`}
              onClick={() => strum(voicingNotes(fing.voicings[i].frets, STANDARD).map((n) => (n == null ? null : n + fing.capo)))}
              title={`${numeralHint(prog.numerals[i])}. Click to hear it.`}
            >
              <span className="prog-num mono">{pretty(prog.numerals[i])}</span>
              <span className="prog-chord mono">{pretty(chordName(sounding[i]))}</span>
              <ChordDiagram chord={c} voicing={fing.voicings[i]} tuning={STANDARD} lefty={lefty} compact />
              {fing.capo > 0 && <span className="prog-shape">shape {pretty(chordName(c))}</span>}
              {!known.has(chordName(c)) && data && fing.shapes.findIndex((x) => chordName(x) === chordName(c)) === i && <span className="prog-new">new to you</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="prog-keys">
        <div className="roots" role="group" aria-label="Key">
          {ALL_KEYS.map((pc) => (
            <button key={pc} className={`key small${pc === keyPc ? ' on' : ''}`} aria-pressed={pc === keyPc} onClick={() => onKey(pc)}>
              {pretty(keyName(pc, prog.minor))}
            </button>
          ))}
        </div>
        <label className="capo">
          <span className="lbl">Capo</span>
          <select className="select" value={capo == null ? 'auto' : String(capo)} onChange={(e) => onCapo(e.target.value === 'auto' ? null : Number(e.target.value))}>
            <option value="auto">Easiest ({options[0].capo ? `capo ${options[0].capo}` : 'none'})</option>
            {[...options]
              .sort((a, b) => a.capo - b.capo)
              .map((o) => (
                <option key={o.capo} value={o.capo}>
                  {o.capo ? `Capo ${o.capo}` : 'No capo'}: {uniqueChords(o.shapes).map(chordName).join(' ')}
                </option>
              ))}
          </select>
        </label>
      </div>

      <div className="keys">
        <button className={`key${playing ? ' on' : ' lamp'}`} aria-pressed={playing} onClick={() => setPlaying(!playing)}>
          {playing ? 'Stop' : 'Play along'} <kbd>space</kbd>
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
        <span className="keys-gap" />
        <button
          className="key"
          onClick={() => {
            setPlaying(false)
            setRunning(true)
          }}
        >
          Progression run <kbd>R</kbd>
        </button>
      </div>
    </section>
  )
}

/** Right panel in Songs: what the progression is, how to read it, and your best tempos. */
export function ProgressionSide({ prog, keyPc, data }: { prog: ProgressionDef; keyPc: number; data: Data | undefined }) {
  const bests = PROGRESSION_KEYS.map((k) => ({ k, bpm: data?.runBest.get(runKey(prog.id, k)) })).filter((b) => b.bpm)
  return (
    <div className="side">
      <section className="mod" aria-label="About">
        <div className="lbl">About</div>
        <p className="prog-feel">{prog.feel}</p>
      </section>
      <section className="mod" aria-label="Reading the numerals">
        <div className="lbl">Reading the numerals</div>
        <p className="fine">
          Each numeral is a chord, counted up the scale from the key’s home chord (I). Upper case is major, lower case minor. ♭ is one fret lower than usual; 7 adds a seventh. So {pretty(prog.numerals.slice(0, 3).join(', '))} in {pretty(keyName(keyPc, prog.minor))} is {pretty(chordsIn(prog, keyPc).slice(0, 3).map(chordName).join(', '))}.
        </p>
        <p className="fine">The same numerals work in every key: change key and the shapes change, the sound of the progression doesn’t.</p>
      </section>
      <section className="mod" aria-label="Your best tempos">
        <div className="lbl">Your best tempos</div>
        {bests.length ? (
          <ul className="bests">
            {bests.map((b) => (
              <li key={b.k}>
                <span className="mono">{pretty(keyName(b.k, prog.minor))}</span>
                <span className="mono">{b.bpm} bpm</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="fine">None yet. A run with 80% of bars clean sets your best for that key.</p>
        )}
      </section>
    </div>
  )
}

const PROGRESSION_KEYS = ALL_KEYS

