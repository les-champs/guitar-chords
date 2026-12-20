import { useEffect, useMemo, useRef, useState } from 'react'
import { LIBRARY, PROGRESSION_GROUPS } from '../data/progressions'
import { recordRun } from '../lib/db'
import { startMetronome, type Metronome } from '../lib/audio/metronome'
import { strum } from '../lib/audio/synth'
import { learned } from '../lib/session'
import { nextTempo, runKey } from '../lib/stats'
import { chordName } from '../lib/theory/chords'
import { pretty } from '../lib/theory/notes'
import {
  BEATS_PER_BAR,
  chordsIn,
  fingerings,
  keyName,
  numeralHint,
  progressionById,
  relatedTo,
  searchProgressions,
  slotsOf,
  twinsOf,
  uniqueChords,
  variationsOf,
  type Progression,
} from '../lib/theory/progressions'
import { STANDARD } from '../lib/theory/tunings'
import { voicingNotes } from '../lib/theory/voicings'
import type { Data } from '../lib/useData'
import { scrollToCurrent } from '../lib/display'
import { useKeys } from '../lib/useKeys'
import { ChordDiagram } from './ChordDiagram'
import { RunStep } from './session/RunStep'
import { SaveKey } from './SaveKey'

/** The first few bars, for a list row. */
const preview = (p: Progression) => {
  const slots = slotsOf(p).map((s) => s.numeral)
  return pretty(slots.slice(0, 4).join(' ') + (slots.length > 4 ? ' …' : ''))
}

/** Every entry in library order: the order [ and ] step through. */
const ENTRY_ORDER = PROGRESSION_GROUPS.flatMap((g) => LIBRARY.filter((e) => e.group === g.id).map((e) => e.id))

interface ListProps {
  current: Progression
  onPick: (id: string, key?: number) => void
}

/** Left panel: search, then every entry grouped (or the search results). */
export function ProgressionList({ current, onPick }: ListProps) {
  const [query, setQuery] = useState('')
  const hits = useMemo(() => searchProgressions(query), [query])
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => scrollToCurrent(list.current), [current.entry.id])
  useKeys((k) => {
    if (k === 'f') input.current?.focus()
    else return false
  })

  return (
    <>
      <label className="prog-search lcd">
        <span className="prompt">›</span>
        <input
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setQuery('')
              input.current?.blur()
            } else if (e.key === 'Enter' && hits[0]) onPick(hits[0].prog.id, hits[0].key)
          }}
          placeholder="Search: name, ii V I, Am F C G"
          aria-label="Search progressions"
          spellCheck={false}
        />
        {query && (
          <button className="prog-search-clear" onClick={() => setQuery('')} aria-label="Clear search">
            ×
          </button>
        )}
      </label>
      <div className="list" ref={list}>
        {query ? (
          <div className="list-group">
            <div className="lbl">{hits.length ? `${hits.length} found` : 'Nothing found'}</div>
            {hits.slice(0, 80).map((h) => (
              <button key={h.prog.id + (h.key ?? '')} className="row prog-row" aria-current={h.prog.id === current.id} onClick={() => onPick(h.prog.id, h.key)}>
                <span className="prog-row-name">{h.prog.name}</span>
                <span className="row-sub mono">{h.why ? pretty(h.why) : preview(h.prog)}</span>
              </button>
            ))}
          </div>
        ) : (
          PROGRESSION_GROUPS.map((g) => (
            <div key={g.id} className="list-group">
              <div className="lbl prog-group">{g.label}</div>
              {LIBRARY.filter((e) => e.group === g.id).map((e) => {
                const p = progressionById(e.id)!
                return (
                  <button key={e.id} className="row prog-row" aria-current={e.id === current.entry.id} onClick={() => onPick(e.id)}>
                    <span className="prog-row-name">{e.name}</span>
                    <span className="row-sub mono">{preview(p)}</span>
                  </button>
                )
              })}
            </div>
          ))
        )}
      </div>
    </>
  )
}

interface ScreenProps {
  prog: Progression
  keyPc: number
  /** Chosen capo, or null to use the easiest. */
  capo: number | null
  data: Data | undefined
  lefty: boolean
  micOn: boolean
  onKey: (pc: number) => void
  onCapo: (capo: number | null) => void
  /** Switch to another progression or version (keeping the key when it's the same kind). */
  onPick: (id: string) => void
  /** Whether this progression, in this key, is in your notebook; Save adds it or takes it out. */
  saved: boolean
  onSave: () => void
}

const ALL_KEYS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5] // round the circle of fifths

/** Notes a shape sounds with a capo on. */
const sounding = (frets: number[], capo: number) => voicingNotes(frets, STANDARD).map((n) => (n == null ? null : n + capo))

/** Middle panel: the progression in a key, its versions, play-along, and the run test. */
export function ProgressionScreen({ prog, keyPc, capo, data, lefty, micOn, onKey, onCapo, onPick, saved, onSave }: ScreenProps) {
  const known = useMemo(() => new Set(data ? learned(data.progress).map((i) => i.name) : []), [data])
  const options = useMemo(() => fingerings(prog, keyPc, known), [prog, keyPc, known])
  const fing = (capo != null ? options.find((o) => o.capo === capo) : undefined) ?? options[0]
  const slots = useMemo(() => slotsOf(prog), [prog])
  const totalBeats = prog.numerals.length * BEATS_PER_BAR
  const heard = chordsIn(prog, keyPc)
  const best = data?.runBest.get(runKey(prog.id, keyPc))
  const [bpm, setBpm] = useState(() => nextTempo(best))
  const [playing, setPlaying] = useState(false)
  const [slot, setSlot] = useState(-1)
  const [running, setRunning] = useState(false)
  const metro = useRef<Metronome | null>(null)
  const versions = useMemo(() => [progressionById(prog.entry.id)!, ...variationsOf(prog.entry.id)], [prog.entry.id])
  const twins = twinsOf(prog.entry.id)

  useEffect(() => {
    if (!playing || !fing) return
    metro.current = startMetronome(bpm, BEATS_PER_BAR, (b) => {
      const t = b % totalBeats
      const i = slots.findIndex((s) => s.start === t)
      if (i < 0) return
      setSlot(i)
      strum(sounding(fing.voicings[i].frets, fing.capo))
    })
    return () => {
      metro.current?.stop()
      metro.current = null
      setSlot(-1)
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

  const stepVersion = (dir: 1 | -1) => {
    const i = versions.findIndex((v) => v.id === prog.id)
    onPick(versions[(i + dir + versions.length) % versions.length].id)
  }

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
    else if (k === 's') onSave()
    else if (k === 'v') stepVersion(1)
    else if (k === 'V') stepVersion(-1)
    else if (k === ']' || k === '[') {
      const i = ENTRY_ORDER.indexOf(prog.entry.id)
      onPick(ENTRY_ORDER[(i + (k === ']' ? 1 : -1) + ENTRY_ORDER.length) % ENTRY_ORDER.length])
    } else return false
  })

  if (!fing)
    return (
      <section className="mod screen" aria-label="Progression">
        <p className="fine">No playable shapes found for this progression.</p>
      </section>
    )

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

  // Laid out like a chord chart: four bars to a row, two chords sharing a bar side by side.
  const barCount = prog.numerals.length
  const rows = Math.ceil(barCount / 4)
  const size = barCount <= 2 ? 'n2' : rows <= 2 ? 'n4' : rows <= 3 ? 'n12' : 'many'
  const barsOfSlots = prog.numerals.map((_, b) => slots.map((s, i) => ({ s, i })).filter((x) => x.s.bar === b))

  return (
    <section className="mod screen" aria-label="Progression">
      <div className="lcd stage prog-stage">
        <div className="stage-title">
          <h1>
            {prog.entry.name} <span className="mono prog-in">in {pretty(keyName(keyPc, prog.minor))}</span>
          </h1>
          {fing.capo > 0 && <span className="lbl-lcd right">capo {fing.capo} · shapes in {pretty(keyName(keyPc - fing.capo, prog.minor))}</span>}
        </div>
        {(versions.length > 1 || twins.length > 0) && (
          <div className="prog-versions-row" role="tablist" aria-label="Versions">
            {versions.map((v) => (
              <button key={v.id} role="tab" aria-selected={v.id === prog.id} className={`prog-version${v.variation?.auto ? ' auto' : ''}`} onClick={() => onPick(v.id)} title={v.feel}>
                {v.variation ? v.variation.name : 'Original'}
              </button>
            ))}
            {twins.map((t) => (
              <button key={t.id} className="prog-version twin" onClick={() => onPick(t.id)} title={`Its own entry: ${progressionById(t.id)?.name}`}>
                {t.label} ↗
              </button>
            ))}
          </div>
        )}
        <div className={`prog-cards ${size}`}>
          {barsOfSlots.map((inBar, b) => (
            <div key={b} className={`prog-bar${inBar.length > 1 ? ' split' : ''}`}>
              {inBar.map(({ s: sl, i }) => {
                const c = fing.shapes[i]
                const half = sl.beats < BEATS_PER_BAR
                return (
                  <button
                    key={i}
                    className={`prog-card${i === slot ? ' now' : ''}${half ? ' half' : ''}`}
                    onClick={() => strum(sounding(fing.voicings[i].frets, fing.capo))}
                    title={numeralHint(sl.numeral)}
                  >
                    <span className="prog-num mono">{pretty(sl.numeral)}</span>
                    <span className="prog-chord mono">{pretty(chordName(heard[i]))}</span>
                    <ChordDiagram chord={c} voicing={fing.voicings[i]} tuning={STANDARD} lefty={lefty} compact />
                    {fing.capo > 0 && <span className="prog-shape">shape {pretty(chordName(c))}</span>}
                  </button>
                )
              })}
            </div>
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
        <SaveKey saved={saved} onSave={onSave} />
      </div>
    </section>
  )
}

/** Right panel: what the progression is, related ones, and your best tempos. */
export function ProgressionSide({ prog, data, onPick }: { prog: Progression; data: Data | undefined; onPick: (id: string) => void }) {
  const entry = prog.entry
  const versions = [entry.id, ...variationsOf(entry.id).map((v) => v.id)]
  const bests = ALL_KEYS.flatMap((k) => versions.map((id) => ({ k, id, bpm: data?.runBest.get(runKey(id, k)) }))).filter((b) => b.bpm)
  const related = relatedTo(prog)
  return (
    <div className="side">
      <section className="mod" aria-label="About">
        <p className="prog-feel">{prog.feel}</p>
        {!prog.variation && entry.aka?.length ? <p className="fine">Also called {entry.aka.map(pretty).join(', ')}.</p> : null}
      </section>
      {related.length > 0 && (
        <section className="mod" aria-label="Related">
          <div className="lbl">Related</div>
          <div className="prog-related">
            {related.map((r) => (
              <button key={r.id} className="row prog-row" onClick={() => onPick(r.id)}>
                <span className="prog-row-name">{r.name}</span>
                <span className="row-sub mono">{preview(r)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {bests.length > 0 && (
        <section className="mod" aria-label="Your best tempos">
          <div className="lbl">Best tempos</div>
          <ul className="bests">
            {bests.map((b) => (
              <li key={b.id + b.k}>
                <span className="mono">
                  {pretty(keyName(b.k, progressionById(b.id)?.minor))}
                  {b.id !== entry.id && <span className="fine"> {progressionById(b.id)?.variation?.name}</span>}
                </span>
                <span className="mono">{b.bpm} bpm</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
