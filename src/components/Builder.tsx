import { useEffect, useMemo, useState } from 'react'
import type { ChordType, Saved, Shelved } from '../lib/db'
import { MAX_START, ROWS, toggleFret, type BuildInfo } from '../lib/builder'
import { typeUses } from '../lib/userChords'
import { chordLongName, chordName, spelledTones } from '../lib/theory/chords'
import { draftChord, intervalsText, suffixProblem, type Reading } from '../lib/theory/identify'
import { MAJOR_ROOT_NAMES, mod12, pretty } from '../lib/theory/notes'
import type { Tuning } from '../lib/theory/tunings'
import { formatFrets, MUTED, parseFrets } from '../lib/theory/voicings'
import { useKeys } from '../lib/useKeys'
import { ChordDiagram } from './ChordDiagram'
import { TuningPanel } from './Side'
import { Fretboard } from './Fretboard'
import { SaveKey } from './SaveKey'

// ── Left panel ──

interface ListProps {
  frets: number[]
  onFrets: (frets: number[]) => void
  types: ChordType[]
  saved: Saved[] | undefined
  shelf: Shelved[] | undefined
  onOpenType: (id: string) => void
  onRemoveType: (t: ChordType) => void
}

/** Left panel: type a shape, and the chord types you've made. */
export function BuilderList({ frets, onFrets, types, saved, shelf, onOpenType, onRemoveType }: ListProps) {
  const [text, setText] = useState(formatFrets(frets))
  const [bad, setBad] = useState(false)
  // Follow the diagram while you click.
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
    <>
      <label className="build-type">
        <span className="lbl">Shape</span>
        <input
          className="note-input mono"
          value={text}
          onChange={(e) => onType(e.target.value)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && (e.target as HTMLElement).blur()}
          placeholder="x32010"
          aria-invalid={bad}
          spellCheck={false}
        />
        {bad && <span className="fine">One per string, low first: x, 0, fret. Past 9 in brackets: x(10)(12)…</span>}
      </label>

      {types.length > 0 && (
      <div className="list">
        <div className="list-group">
          <div className="lbl">Your chord types</div>
          {[...types]
              .sort((a, b) => a.createdAt - b.createdAt)
              .map((t) => {
                const uses = typeUses(t.id, t.suffix, saved, shelf)
                return (
                  <div key={t.id} className="build-type-row">
                    <button className="row" onClick={() => onOpenType(t.id)} title="Open it in Chords">
                      <span className="row-name">{pretty('C' + t.suffix)}</span>
                      <span className="row-sub">{t.name}</span>
                    </button>
                    <button
                      className="key small"
                      onClick={() => onRemoveType(t)}
                      disabled={uses > 0}
                      aria-label={`Remove ${t.suffix}`}
                      title={uses ? `Used by your saved shapes or progressions ${uses === 1 ? 'once' : `${uses} times`}: take those out first` : 'Remove this chord type'}
                    >
                      ×
                    </button>
                  </div>
                )
              })}
        </div>
      </div>
      )}
    </>
  )
}

// ── Middle panel ──

interface ScreenProps {
  frets: number[]
  start: number
  tuning: Tuning
  info: BuildInfo
  pick: number
  lefty: boolean
  intervals: boolean
  saved: boolean
  onFrets: (frets: number[]) => void
  onStart: (start: number) => void
  onPick: (i: number) => void
  onToggleIntervals: () => void
  onSave: () => void
  onOpen: () => void
  onStrum: (how: 'down' | 'up' | 'arp') => void
  onNote: (midi: number) => void
}

/** The middle panel: the shape you're building, big and clickable, and what it is. */
export function BuilderScreen(p: ScreenProps) {
  const { info } = p
  const { ident, reading } = info
  const count = ident.pcs.length
  const sounding = p.frets.some((f) => f >= 0)
  const cell = (s: number, f: number) => p.onFrets(toggleFret(p.frets, s, f))
  const move = (d: number) => p.onStart(Math.max(1, Math.min(MAX_START, p.start + d)))
  const clear = () => p.onFrets(p.frets.map(() => MUTED))
  // Five frets, or more when the shape stretches further (up to eight).
  const top = Math.max(0, ...p.frets.filter((f) => f >= p.start))
  const rows = Math.min(8, Math.max(ROWS, top - p.start + 1))

  useKeys((k) => {
    if (k === ' ' || k === 'p') p.onStrum('down')
    else if (k === 'a') p.onStrum('arp')
    else if (k === 'u') p.onStrum('up')
    else if (k === 'ArrowRight') move(1)
    else if (k === 'ArrowLeft') move(-1)
    else if (k === 'Backspace' || k === 'Delete' || k === 'x') clear()
    else if (k === 'i') p.onToggleIntervals()
    else if (k === 's' && reading) p.onSave()
    else if (k === 'o' && reading) p.onOpen()
    else return false
  })

  const title = !sounding ? '—' : reading ? pretty(chordName(reading.chord)) : '?'
  const sub = !sounding || count < 2
    ? ''
    : reading
      ? pretty(chordLongName(reading.chord)) + (reading.missing.length ? ` (no ${missingText(reading)})` : '')
      : 'Unknown chord'
  const tag = !reading ? null : info.index < 0 ? 'New shape' : info.mine ? 'Your shape' : `Shape ${info.index + 1} in Chords`
  const stretch = p.frets.some((f) => f > 0) && info.voicing.fingers.every((f) => f === 0)
  const tones = spelledTones(info.chord)
  const missing = new Set(reading?.missing ?? [])
  // Hear each note an octave above the low strings.
  const base = 48 + info.chord.root

  return (
    <section className="mod screen" aria-label="Chord builder">
      <div className="lcd stage">
        <div className="stage-title">
          <h1 className="mono">{title}</h1>
          <div className="stage-sub">
            <span>{sub}</span>
            {(tag || stretch) && (
              <span className="tags">
                {tag && <span className="tag">{tag}</span>}
                {stretch && <span className="tag">More than four fingers?</span>}
              </span>
            )}
          </div>
        </div>

        <div className="stage-main">
          <div className="stage-diagram build-diagram">
            <ChordDiagram chord={info.chord} voicing={info.voicing} tuning={p.tuning} lefty={p.lefty} intervals={p.intervals} frame={{ start: p.start, rows }} onCell={cell} />
          </div>
          <div className="build-read">
            {count > 0 && (
              <div>
                <div className="lbl-lcd">Notes</div>
                <div className="build-notes">
                  {tones.map((t, i) => (
                    <button
                      key={t.interval + i}
                      className={`build-note${t.interval === '1' ? ' root' : ''}${missing.has(t.pc) ? ' off' : ''}`}
                      onClick={() => p.onNote(base + (info.chord.quality.tones[i]?.[0] ?? mod12(t.pc - info.chord.root)))}
                      title={missing.has(t.pc) ? `${t.note} is part of the chord but this shape leaves it out` : `Hear ${t.note}`}
                    >
                      <span className="mono">{pretty(t.note)}</span>
                      <span>{t.interval}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {ident.readings.length > 1 && (
              <div>
                <div className="lbl-lcd">Also called</div>
                <div className="build-names" role="listbox" aria-label="Other names for these notes">
                  {ident.readings.slice(0, 6).map((r, i) => (
                    <button key={chordName(r.chord)} role="option" aria-selected={i === p.pick} className={`thumb build-name${i === p.pick ? ' on' : ''}`} onClick={() => p.onPick(i)} title={chordLongName(r.chord)}>
                      <span className="mono">{pretty(chordName(r.chord))}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <Fretboard chord={info.chord} voicing={info.voicing} tuning={p.tuning} lefty={p.lefty} onFret={cell} />
      </div>

      <div className="keys">
        <button className="key lamp" onClick={() => p.onStrum('down')} disabled={!sounding}>
          Hear it <kbd>space</kbd>
        </button>
        <button className="key" onClick={clear} disabled={!sounding}>
          Clear <kbd>X</kbd>
        </button>
        <span className="keys-gap" />
        <span className="tempo" title="Move the diagram up and down the neck">
          <button className="key small" aria-label="Show lower frets" onClick={() => move(-1)} disabled={p.start <= 1}>
            ◀
          </button>
          <span className="lcd mono tempo-read build-fret">fret {p.start}</span>
          <button className="key small" aria-label="Show higher frets" onClick={() => move(1)} disabled={p.start >= MAX_START}>
            ▶
          </button>
        </span>
        <button className="key" onClick={p.onOpen} disabled={!reading}>
          Open in Chords <kbd>O</kbd>
        </button>
        <SaveKey saved={p.saved} onSave={p.onSave} disabled={!reading} where="Chords › Custom" why="" />
      </div>
    </section>
  )
}

const missingText = (r: Reading) =>
  r.missing
    .map((pc) => spelledTones(r.chord).find((t) => t.pc === pc))
    .filter(Boolean)
    .map((t) => t!.interval)
    .join(', ')

// ── Right panel ──

interface SideProps {
  info: BuildInfo
  tuning: Tuning
  /** Change the tuning; `keep` says whether the shape keeps its frets or its notes. */
  onTuning: (id: string) => void
  keep: 'frets' | 'notes'
  onKeep: (keep: 'frets' | 'notes') => void
  onNote: (midi: number) => void
  onCreate: (t: { root: number; suffix: string; name: string; tones: [number, number][]; minorish?: boolean; optional?: number[] }) => void
}

/** Right panel: what the builder found, and naming a new chord type. */
export function BuilderSide({ info, tuning, onTuning, keep, onKeep, onNote, onCreate }: SideProps) {
  const { ident, reading } = info
  const count = ident.pcs.length
  const [naming, setNaming] = useState(false)
  const key = info.voicing.frets.join()
  // A new shape: back to what the builder found.
  useEffect(() => queueMicrotask(() => setNaming(false)), [key])

  return (
    <div className="side">
      {count >= 2 && reading && !naming && (
        <section className="mod" aria-label="Name it yourself">
          <button className="key small build-own" onClick={() => setNaming(true)}>
            Name it yourself
          </button>
        </section>
      )}

      {count >= 2 && (!reading || naming) && <NameForm key={key} info={info} onCreate={onCreate} onCancel={reading ? () => setNaming(false) : undefined} />}

      <TuningPanel tuning={tuning} onTuning={onTuning} onNote={onNote}>
        <div className="build-keep">
          <span className="lbl">Retuning keeps the</span>
          <div className="seg small" role="tablist" aria-label="When you retune">
            <button role="tab" aria-selected={keep === 'frets'} onClick={() => onKeep('frets')} title="Same fingers, new sound: what does this shape make in the new tuning?">
              Frets
            </button>
            <button role="tab" aria-selected={keep === 'notes'} onClick={() => onKeep('notes')} title="Same chord, new fingers: how do I play these notes in the new tuning?">
              Notes
            </button>
          </div>
        </div>
      </TuningPanel>
    </div>
  )
}

/** Name a new chord type: which note is the root, and what to write after it. */
function NameForm({ info, onCreate, onCancel }: { info: BuildInfo; onCreate: SideProps['onCreate']; onCancel?: () => void }) {
  const { pcs, bass } = info.ident
  const [root, setRoot] = useState(bass ?? pcs[0])
  const notes = pcs.join()
  const auto = useMemo(() => draftChord(pcs, root, bass), [notes, root, bass]) // eslint-disable-line react-hooks/exhaustive-deps
  const [suffix, setSuffix] = useState<string | null>(null)
  const [name, setName] = useState('')
  const typed = suffix ?? auto.quality.suffix
  const problem = suffixProblem(typed)
  const preview = draftChord(pcs, root, bass, typed, name)
  // The same notes from this root as a chord type you already have (or a built-in one).
  const same = info.ident.readings.find((r) => r.chord.root === root && !r.missing.length)

  const create = () => {
    if (problem || same) return
    const q = preview.quality
    onCreate({ root, suffix: typed.trim(), name: q.name, tones: q.tones, minorish: q.minorish, optional: q.optional })
  }

  return (
    <section className="mod" aria-label="Name a new chord type">
      <div className="lbl">Name it</div>
      <div>
        <div className="lbl">Root</div>
        <div className="build-roots" role="group" aria-label="Which note is the root">
          {pcs.map((pc) => (
            <button
              key={pc}
              className={`key small${pc === root ? ' on' : ''}`}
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
      </div>
      <label className="build-field">
        <span className="lbl">Written after the root</span>
        <input className="note-input mono" value={typed} onChange={(e) => setSuffix(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} aria-invalid={!!problem} spellCheck={false} />
      </label>
      <label className="build-field">
        <span className="lbl">Called (optional)</span>
        <input className="note-input" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} placeholder={`chord with ${intervalsText(auto.quality.tones)}`} spellCheck={false} />
      </label>
      <div className="lcd build-preview">
        <span className="mono build-preview-name">{pretty(chordName(preview))}</span>
        <span className="lbl-lcd">{intervalsText(preview.quality.tones)}</span>
      </div>
      {same ? (
        <p className="fine note-bad">From this root, these notes are already {pretty(chordName(same.chord))}. Pick another root, or keep that name.</p>
      ) : problem ? (
        <p className="fine note-bad">{problem}</p>
      ) : null}
      <div className="note-actions">
        <button className="key lamp" onClick={create} disabled={!!problem || !!same}>
          Add to my chords
        </button>
        {onCancel && (
          <button className="key small" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </section>
  )
}
