import { useEffect, useMemo, useRef, useState } from 'react'
import { MAX_START, ROWS, toggleFret, type BuildInfo } from '../lib/builder'
import { chordName, spelledTones } from '../lib/theory/chords'
import { draftChord, suffixProblem, type Reading } from '../lib/theory/identify'
import { MAJOR_ROOT_NAMES, mod12, pretty } from '../lib/theory/notes'
import type { Tuning } from '../lib/theory/tunings'
import { formatFrets, MUTED, parseFrets } from '../lib/theory/voicings'
import { useKeys } from '../lib/useKeys'
import { ChordDiagram } from './ChordDiagram'
import { TunerKey, TuningSelect } from './Finder'
import { Fretboard } from './Fretboard'
import { Stepper } from './ui'

type NewType = { root: number; suffix: string; name: string; tones: [number, number][]; minorish?: boolean; optional?: number[] }

interface Props {
  frets: number[]
  start: number
  tuning: Tuning
  info: BuildInfo
  /** Which of the names for these notes. */
  pick: number
  lefty: boolean
  intervals: boolean
  saved: boolean
  /** Retuning keeps the shape's notes, not its frets. */
  keepNotes: boolean
  onFrets: (frets: number[]) => void
  onStart: (start: number) => void
  onPick: (i: number) => void
  onToggleIntervals: () => void
  onKeepNotes: () => void
  onTuning: (id: string) => void
  onTuner: () => void
  onSave: () => void
  onCreate: (t: NewType) => void
  onStrum: (how: 'down' | 'up' | 'arp') => void
  onNote: (midi: number) => void
  onAdd: () => void
  /** Swap the selected chord for this shape; null when there's nothing to swap. */
  onReplace: (() => void) | null
  replacing: string
  onDone: () => void
}

/** Right panel of a song while you edit a shape: the chord up close, every fret clickable. */
export function ShapeEditor(p: Props) {
  const { info, frets } = p
  const { ident, reading } = info
  const shape = frets.join()
  const sounding = frets.some((f) => f >= 0)
  const nameable = ident.pcs.length >= 2
  const [naming, setNaming] = useState(false)
  // Another shape: back to what it's found to be.
  useEffect(() => queueMicrotask(() => setNaming(false)), [shape])

  const move = (d: number) => p.onStart(Math.max(1, Math.min(MAX_START, p.start + d)))
  const clear = () => p.onFrets(frets.map(() => MUTED))
  // Without a name there's nothing to file it under: ask for one.
  const save = () => {
    if (reading) p.onSave()
    else if (nameable) setNaming(true)
  }

  useKeys((k) => {
    if (k === 'Escape' && naming) setNaming(false)
    else if (k === 'Escape' || k === 'b') p.onDone()
    else if (k === 'Enter') p.onAdd()
    else if (k === 'r') p.onReplace?.()
    else if (k === ' ') p.onStrum('down')
    else if (k === 'a') p.onStrum('arp')
    else if (k === 'u') p.onStrum('up')
    else if (k === 'ArrowRight') move(1)
    else if (k === 'ArrowLeft') move(-1)
    else if (k === 'Backspace' || k === 'Delete' || k === 'x') clear()
    else if (k === 'i') p.onToggleIntervals()
    else if (k === 'k') p.onKeepNotes()
    else if (k === 'n') setNaming(!naming && nameable)
    else if (k === 's') save()
    else return false
  })

  // Five frets, or more when the shape stretches further (up to eight).
  const top = Math.max(0, ...frets.filter((f) => f >= p.start))
  const rows = Math.min(8, Math.max(ROWS, top - p.start + 1))
  const tones = spelledTones(info.chord)
  const missing = new Set(reading?.missing ?? [])
  // Hear each note an octave above the low strings.
  const base = 48 + info.chord.root

  return (
    <section className="mod panel" aria-label="Edit the shape">
      <div className="source-head">
        <FretsField frets={frets} onFrets={p.onFrets} onAdd={p.onAdd} />
        <button className="key" onClick={p.onDone}>
          Done <kbd>esc</kbd>
        </button>
      </div>
      <div className="source-head">
        <TuningSelect tuning={p.tuning} onTuning={p.onTuning} />
        <button className={`key${p.keepNotes ? ' on' : ''}`} aria-pressed={p.keepNotes} onClick={p.onKeepNotes} title="Retuning keeps the notes and moves the frets">
          Keep notes <kbd>K</kbd>
        </button>
        <TunerKey onClick={p.onTuner} />
      </div>

      <div className="lcd edit-box">
        <div className="edit-head">
          <h1 className={`mono${info.name.length > 8 ? ' long' : ''}`}>{sounding && pretty(info.name)}</h1>
          {reading && reading.missing.length > 0 && nameable && <small>no {missingText(reading)}</small>}
          <span className="gap" />
          <button className={`chip${p.intervals ? ' lit' : ''}`} aria-pressed={p.intervals} onClick={p.onToggleIntervals} title="Intervals on the diagram">
            1 3 5 <kbd>I</kbd>
          </button>
        </div>
        <div className="stage-diagram">
          <ChordDiagram chord={info.chord} voicing={info.voicing} tuning={p.tuning} lefty={p.lefty} intervals={p.intervals} frame={{ start: p.start, rows }} onCell={(s, f) => p.onFrets(toggleFret(frets, s, f))} />
        </div>
        <div className="edit-notes">
          {sounding &&
            tones.map((t, i) => (
              <button key={t.interval + i} className={`edit-note${t.interval === '1' ? ' root' : ''}${missing.has(t.pc) ? ' off' : ''}`} onClick={() => p.onNote(base + (info.chord.quality.tones[i]?.[0] ?? mod12(t.pc - info.chord.root)))} aria-label={`Hear ${t.note}`}>
                <span className="mono">{pretty(t.note)}</span>
                <span>{t.interval}</span>
              </button>
            ))}
        </div>
        <div className="edit-names" role="listbox" aria-label="Names for these notes">
          {ident.readings.length > 1 &&
            ident.readings.slice(0, 6).map((r, i) => (
              <button key={chordName(r.chord)} role="option" aria-selected={i === p.pick} className="chip mono" onClick={() => p.onPick(i)}>
                {pretty(chordName(r.chord))}
              </button>
            ))}
        </div>
      </div>

      {naming && nameable ? (
        <NameForm key={shape} info={info} onCreate={(t) => (setNaming(false), p.onCreate(t))} onCancel={() => setNaming(false)} />
      ) : (
        <>
          <div className="keys spread">
            <button className="key" onClick={() => p.onStrum('down')} disabled={!sounding}>
              Hear it <kbd>space</kbd>
            </button>
            <button className="key" onClick={() => p.onStrum('arp')} disabled={!sounding}>
              One by one <kbd>A</kbd>
            </button>
          </div>
          <div className="keys spread">
            <Stepper label="Fret" down="Lower frets ←" up="Higher frets →" onDown={() => move(-1)} onUp={() => move(1)} atMin={p.start <= 1} atMax={p.start >= MAX_START}>
              {p.start}
            </Stepper>
            <button className="key" onClick={clear} disabled={!sounding}>
              Clear <kbd>X</kbd>
            </button>
          </div>
          <div className="keys spread">
            <button className="key" onClick={() => setNaming(true)} disabled={!nameable}>
              Name it <kbd>N</kbd>
            </button>
            <button className={`key${p.saved ? ' lit' : ''}`} aria-pressed={p.saved} onClick={save} disabled={!nameable && !reading}>
              {p.saved ? 'Saved' : 'Save'} <kbd>S</kbd>
            </button>
          </div>
        </>
      )}

      <div className="commit">
        <button className="key lamp" onClick={p.onAdd} disabled={!sounding}>
          Add {sounding ? pretty(info.name) : ''} <kbd>↵</kbd>
        </button>
        <button className="key" onClick={() => p.onReplace?.()} disabled={!p.onReplace} title={p.replacing ? `Swap ${pretty(p.replacing)} for this` : undefined}>
          Replace <kbd>R</kbd>
        </button>
      </div>
    </section>
  )
}

/** The whole neck, along the bottom of the sheet while you edit a shape. */
export function Neck({ frets, info, tuning, lefty, onFrets }: Pick<Props, 'frets' | 'info' | 'tuning' | 'lefty' | 'onFrets'>) {
  return (
    <div className="lcd neck">
      <Fretboard chord={info.chord} voicing={info.voicing} tuning={tuning} lefty={lefty} onFret={(s, f) => onFrets(toggleFret(frets, s, f))} />
    </div>
  )
}

/** The shape as text ("x32010"), following the diagram while you click. */
function FretsField({ frets, onFrets, onAdd }: { frets: number[]; onFrets: (frets: number[]) => void; onAdd: () => void }) {
  const [text, setText] = useState(formatFrets(frets))
  const [bad, setBad] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    queueMicrotask(() => {
      setText(formatFrets(frets))
      setBad(false)
    })
  }, [frets.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const onType = (t: string) => {
    setText(t)
    try {
      const f = parseFrets(t)
      if (f.length !== frets.length) throw new Error()
      setBad(false)
      onFrets(f)
    } catch {
      setBad(t.trim().length > 0)
    }
  }
  return (
    <label className="lcd entry" aria-invalid={bad}>
      <span className="prompt">›</span>
      <input
        ref={input}
        className="mono"
        value={text}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !bad) onAdd()
          // Hand the keyboard back, so the shortcuts work again.
          if (e.key === 'Enter' || e.key === 'Escape') input.current?.blur()
        }}
        placeholder="x32010"
        aria-label="Frets, low string first"
        spellCheck={false}
        autoComplete="off"
      />
    </label>
  )
}

const missingText = (r: Reading) =>
  r.missing
    .map((pc) => spelledTones(r.chord).find((t) => t.pc === pc))
    .filter(Boolean)
    .map((t) => t!.interval)
    .join(', ')

/** Name a new chord type: which note is the root, and what to write after it. */
function NameForm({ info, onCreate, onCancel }: { info: BuildInfo; onCreate: (t: NewType) => void; onCancel: () => void }) {
  const { pcs, bass } = info.ident
  const [root, setRoot] = useState(bass ?? pcs[0])
  const notes = pcs.join()
  const auto = useMemo(() => draftChord(pcs, root, bass), [notes, root, bass]) // eslint-disable-line react-hooks/exhaustive-deps
  const [suffix, setSuffix] = useState<string | null>(null)
  const typed = suffix ?? auto.quality.suffix
  const problem = suffixProblem(typed)
  const preview = draftChord(pcs, root, bass, typed)
  // The same notes from this root as a chord type you already have (or a built-in one).
  const same = info.ident.readings.find((r) => r.chord.root === root && !r.missing.length)

  const create = () => {
    if (problem || same) return
    const q = preview.quality
    onCreate({ root, suffix: typed.trim(), name: q.name, tones: q.tones, minorish: q.minorish, optional: q.optional })
  }

  return (
    <div className="name-form" role="group" aria-label="Name a new chord type">
      <div className="name-row" role="group" aria-label="Root">
        <span className="lbl">Root</span>
        {pcs.map((pc) => (
          <button
            key={pc}
            className={`key mono${pc === root ? ' on' : ''}`}
            aria-pressed={pc === root}
            onClick={() => {
              setRoot(pc)
              setSuffix(null)
            }}
          >
            {pretty(spelledTones(draftChord(pcs, pc, bass)).find((t) => t.pc === pc)?.note ?? MAJOR_ROOT_NAMES[pc])}
          </button>
        ))}
      </div>
      <label className="name-row">
        <span className="lbl">Type</span>
        <input
          className="lcd text mono"
          value={typed}
          onChange={(e) => setSuffix(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') create()
            else if (e.key === 'Escape') onCancel()
            else return
            e.preventDefault()
          }}
          aria-invalid={!!problem}
          spellCheck={false}
        />
      </label>
      <p className={`fine${same || problem ? ' bad' : ' mono'}`}>{same ? `Already ${pretty(chordName(same.chord))}.` : (problem ?? pretty(chordName(preview)))}</p>
      <div className="keys spread">
        <button className="key" onClick={create} disabled={!!problem || !!same}>
          Save chord type
        </button>
        <button className="key" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}
