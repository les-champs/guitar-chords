import { useEffect, useMemo, useRef, useState } from 'react'
import type { Saved, Shelved } from '../lib/db'
import { startMetronome, type Metronome } from '../lib/audio/metronome'
import { strum } from '../lib/audio/synth'
import { scrollToCurrent } from '../lib/display'
import { addSaved, itemsOf, moveSaved, ownItems, ownPatch, removeSaved, restoreSaved, savedSub, savedTitle, sequenceOf, shiftText, updateSaved, writeNew } from '../lib/notebook'
import { learned } from '../lib/session'
import { showToast } from '../lib/toast'
import { chordName } from '../lib/theory/chords'
import { mod12, pretty } from '../lib/theory/notes'
import { BEATS_PER_BAR, keyName, knows, numeralHint, progressionById, uniqueChords } from '../lib/theory/progressions'
import { STANDARD, tuningTag, type Tuning } from '../lib/theory/tunings'
import { voicingNotes } from '../lib/theory/voicings'
import type { Data } from '../lib/useData'
import { useKeys } from '../lib/useKeys'
import { ChordDiagram } from './ChordDiagram'
import { OwnEditor } from './OwnEditor'

const KIND_MARK: Record<Saved['kind'], { mark: string; what: string }> = {
  chord: { mark: '◆', what: 'Chord' },
  prog: { mark: '▤', what: 'Progression from the library' },
  own: { mark: '✎', what: 'Your own progression' },
}

interface ListProps {
  items: Saved[] | undefined
  current: Saved | undefined
  onPick: (id: number) => void
}

/** Left panel: everything you've kept, in your order. */
export function NotebookList({ items, current, onPick }: ListProps) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => scrollToCurrent(list.current), [current?.id])
  useKeys((k) => {
    if (k === 'w') void writeNew(onPick)
    else if ((k === 'ArrowDown' || k === 'ArrowUp' || k === 'j' || k === 'k') && items?.length) {
      const i = items.findIndex((s) => s.id === current?.id)
      const dir = k === 'ArrowDown' || k === 'j' ? 1 : -1
      onPick(items[Math.max(0, Math.min(items.length - 1, i + dir))].id!)
    } else return false
  })
  return (
    <>
      <div className="mod-head">
        <span className="lbl">Notebook</span>
        <span className="lbl mono">{items?.length ?? ''}</span>
      </div>
      <button className="key small note-new" onClick={() => void writeNew(onPick)}>
        + Write a progression <kbd>W</kbd>
      </button>
      <div className="list" ref={list}>
        {items && !items.length ? (
          <div className="note-empty">
            <p className="fine">Your songwriting notebook. Keep progressions here to come back to, and write your own.</p>
            <p className="fine">
              Press <kbd>S</kbd> (or Save) on any progression in Progressions to keep it here in the key you're looking at. Or write your own
              progression from chord names.
            </p>
          </div>
        ) : (
          <div className="list-group">
            {items?.map((s) => (
              <button key={s.id} className="row prog-row note-row" aria-current={s.id === current?.id} onClick={() => onPick(s.id!)}>
                <span className="prog-row-name">
                  <span className="note-mark" title={KIND_MARK[s.kind].what} aria-label={KIND_MARK[s.kind].what}>
                    {KIND_MARK[s.kind].mark}
                  </span>
                  {pretty(savedTitle(s))}
                </span>
                <span className="row-sub mono">{savedSub(s)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

interface ScreenProps {
  item: Saved | undefined
  data: Data | undefined
  lefty: boolean
  onOpenProg: (prog: string, key: number) => void
  onPick: (id: number) => void
  /** Your favorite and custom shapes: for writing with. */
  shelf: Shelved[] | undefined
  /** The tuning Chords and Build are in (offered when picking shapes). */
  tuning: Tuning
}

/** Middle panel: the entry, ready to hear and play along with. */
export function NotebookScreen({ item, ...rest }: ScreenProps) {
  if (!item)
    return (
      <section className="mod screen" aria-label="Notebook">
        <div className="mod-head">
          <span className="lbl">Notebook</span>
        </div>
        <div className="lcd stage note-blank">
          <p className="empty">Nothing kept yet. Save a progression, or write your own (W).</p>
        </div>
      </section>
    )
  return <SavedSequence key={item.id} item={item} {...rest} />
}

const ALL_KEYS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5]

/** Notes a shape sounds with a capo on. */
const sounding = (frets: number[], capo: number, tuning: Tuning = STANDARD) => voicingNotes(frets, tuning).map((n) => (n == null ? null : n + capo))

function SavedSequence({ item, data, lefty, tuning, onOpenProg, onPick, shelf }: ScreenProps & { item: Saved }) {
  const known = useMemo(() => new Set(data ? learned(data.progress).map((i) => i.name) : []), [data])
  const seq = useMemo(() => sequenceOf(item, known), [item, known])
  const prog = item.kind === 'prog' ? progressionById(item.prog ?? '') : undefined
  const own = item.kind === 'own'
  const [editing, setEditing] = useState(own && !ownItems(item).length)
  const options = seq?.options ?? []
  const fing = (item.capo != null ? options.find((o) => o.capo === item.capo) : undefined) ?? options[0]
  const [bpm, setBpm] = useState(80)
  const [playing, setPlaying] = useState(false)
  const [slot, setSlot] = useState(-1)
  const metro = useRef<Metronome | null>(null)
  const totalBeats = (seq?.bars ?? 0) * BEATS_PER_BAR

  useEffect(() => {
    if (!playing || !fing || !seq?.slots.length) return
    metro.current = startMetronome(bpm, BEATS_PER_BAR, (b) => {
      const t = b % totalBeats
      const i = seq.slots.findIndex((s) => s.start === t)
      if (i < 0) return
      setSlot(i)
      strum(sounding(fing.voicings[i].frets, fing.capo, fing.tunings?.[i]))
    })
    return () => {
      metro.current?.stop()
      metro.current = null
      setSlot(-1)
    }
  }, [playing, fing]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => metro.current?.setTempo(bpm), [bpm])
  // Changing the key or the chords stops the play-along.
  useEffect(() => {
    queueMicrotask(() => setPlaying(false))
  }, [item.key, item.shift, item.chords])

  const setKey = (key: number) => void updateSaved(item.id!, { key: mod12(key), capo: null })
  const move = (dir: 1 | -1) => {
    if (prog) setKey(ALL_KEYS[(ALL_KEYS.indexOf(mod12(item.key ?? 0)) + (dir === 1 ? 1 : 11)) % 12])
    else void updateSaved(item.id!, { shift: mod12((item.shift ?? 0) + dir), capo: null })
  }
  const copyToEdit = async () => {
    if (!seq) return
    const id = await addSaved({ kind: 'own', title: `${savedTitle(item)} (my version)`, ...ownPatch(itemsOf(seq)) })
    onPick(id)
    showToast('Copied as your own progression: change any chord you like.')
  }

  useKeys((k) => {
    if (k === ' ') setPlaying((p) => !p)
    else if (k === 'ArrowRight') move(1)
    else if (k === 'ArrowLeft') move(-1)
    else if (k === '+' || k === '=') setBpm((b) => Math.min(200, b + 4))
    else if (k === '-') setBpm((b) => Math.max(30, b - 4))
    else if (k === 'e' && own) setEditing((e) => !e)
    else if (k === 'o' && prog) onOpenProg(prog.id, item.key ?? 0)
    else if (k === 'c' && prog) void copyToEdit()
    else return false
  })

  const barCount = seq?.bars ?? 0
  const rows = Math.ceil(barCount / 4)
  // The editor takes room, so draw the diagrams a size smaller while it's open.
  const size = editing ? 'many' : barCount <= 2 ? 'n2' : rows <= 1 ? 'n4' : rows <= 2 ? 'n4' : rows <= 3 ? 'n12' : 'many'
  const barsOfSlots = seq ? Array.from({ length: barCount }, (_, b) => seq.slots.map((s, i) => ({ s, i })).filter((x) => x.s.bar === b)) : []
  const where = prog ? `in ${pretty(keyName(item.key ?? 0, prog.minor))}` : shiftText(item.shift ?? 0)

  return (
    <section className="mod screen" aria-label="Saved progression">
      <div className="mod-head">
        <span className="lbl">Notebook · {own ? 'your progression' : 'progression'}</span>
        {own && (
          <button className={`key small${editing ? ' on' : ''}`} aria-pressed={editing} onClick={() => setEditing(!editing)}>
            Edit chords <kbd>E</kbd>
          </button>
        )}
      </div>
      {own && editing && <OwnEditor item={item} shelf={shelf} tuning={tuning} lefty={lefty} onDone={() => setEditing(false)} />}
      <div className="lcd stage prog-stage note-stage">
        <div className="stage-title">
          <h1>
            {pretty(savedTitle(item))} <span className="mono prog-in">{where}</span>
          </h1>
          {fing && <span className="lbl-lcd right">{fing.capo ? `capo ${fing.capo}` : 'no capo'}</span>}
        </div>
        {!seq || !seq.slots.length ? (
          <p className="empty">{own ? 'Type some chords above, like Am F C G.' : 'This progression is no longer in the library.'}</p>
        ) : !fing ? (
          <p className="empty">No playable shapes found for these chords.</p>
        ) : (
          <div className={`prog-cards ${size}`}>
            {barsOfSlots.map((inBar, b) => (
              <div key={b} className={`prog-bar${inBar.length > 1 ? ' split' : ''}`}>
                {inBar.map(({ s: sl, i }) => {
                  const c = fing.shapes[i]
                  const t = fing.tunings?.[i] ?? STANDARD
                  const half = sl.beats < BEATS_PER_BAR
                  const label = seq.labels[i]
                  return (
                    <button
                      key={i}
                      className={`prog-card${i === slot ? ' now' : ''}${half ? ' half' : ''}`}
                      onClick={() => strum(sounding(fing.voicings[i].frets, fing.capo, t))}
                      title={`Bar ${b + 1}. ${label ? numeralHint(label) + '. ' : ''}${half ? 'Shares the bar. ' : ''}Click to hear it.`}
                    >
                      {label ? <span className="prog-num mono">{pretty(label)}</span> : <span className="prog-num mono">{b + 1}</span>}
                      <span className="prog-chord mono">{pretty(seq.names?.[i] ?? chordName(seq.heard[i]))}</span>
                      <ChordDiagram chord={c} voicing={fing.voicings[i]} tuning={t} lefty={lefty} compact />
                      {t.id !== 'standard' && <span className="prog-tuning">{tuningTag(t)}</span>}
                      {fing.capo > 0 && <span className="prog-shape">shape {pretty(chordName(c))}</span>}
                      {data && !knows(known, c) && fing.shapes.findIndex((x) => chordName(x) === chordName(c)) === i && <span className="prog-new">new</span>}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      {seq && seq.slots.length > 0 && (
        <div className="prog-keys">
          {prog ? (
            <div className="roots" role="group" aria-label="Key">
              {ALL_KEYS.map((pc) => (
                <button key={pc} className={`key small${pc === mod12(item.key ?? 0) ? ' on' : ''}`} aria-pressed={pc === mod12(item.key ?? 0)} onClick={() => setKey(pc)}>
                  {pretty(keyName(pc, prog.minor))}
                </button>
              ))}
            </div>
          ) : (
            <div className="note-transpose">
              <span className="lbl">Move to another key</span>
              <span className="tempo">
                <button className="key small" aria-label="Down a fret" onClick={() => move(-1)}>
                  ◀ <kbd>←</kbd>
                </button>
                <span className="lcd mono tempo-read note-shift">{shiftText(item.shift ?? 0)}</span>
                <button className="key small" aria-label="Up a fret" onClick={() => move(1)}>
                  <kbd>→</kbd> ▶
                </button>
              </span>
            </div>
          )}
          {options.length > 0 && (
            <label className="capo">
              <span className="lbl">Capo</span>
              <select className="select" value={item.capo == null ? 'auto' : String(item.capo)} onChange={(e) => void updateSaved(item.id!, { capo: e.target.value === 'auto' ? null : Number(e.target.value) })}>
                <option value="auto">{seq?.mine ? `Your shapes (${options[0].capo ? `capo ${options[0].capo}` : 'no capo'})` : `Easiest (${options[0].capo ? `capo ${options[0].capo}` : 'none'})`}</option>
                {[...options]
                  .sort((a, b) => a.capo - b.capo)
                  .map((o) => (
                    <option key={o.capo} value={o.capo}>
                      {o.capo ? `Capo ${o.capo}` : 'No capo'}: {uniqueChords(o.shapes).map(chordName).join(' ')}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </div>
      )}

      <div className="keys">
        <button className={`key${playing ? ' on' : ' lamp'}`} aria-pressed={playing} onClick={() => setPlaying(!playing)} disabled={!fing || !seq?.slots.length}>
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
        {prog && (
          <>
            <button className="key" onClick={() => void copyToEdit()} title="Make your own copy with the chords written out, to change as you like">
              Copy to edit <kbd>C</kbd>
            </button>
            <button className="key" onClick={() => onOpenProg(prog.id, item.key ?? 0)}>
              Open in Progressions <kbd>O</kbd>
            </button>
          </>
        )}
      </div>
    </section>
  )
}

interface SideProps {
  item: Saved | undefined
  items: Saved[] | undefined
  onPick: (id: number | null) => void
}

/** Right panel: your notes for the entry, and where it sits in the list. */
export function NotebookSide({ item, items, onPick }: SideProps) {
  const i = items && item ? items.findIndex((s) => s.id === item.id) : -1
  const remove = async () => {
    if (!item?.id) return
    const next = items?.[i + 1] ?? items?.[i - 1]
    const gone = await removeSaved(item.id)
    onPick(next?.id ?? null)
    if (gone)
      showToast(`Removed ${savedTitle(gone)} from your notebook.`, {
        label: 'Undo',
        run: () => {
          void restoreSaved(gone)
          onPick(gone.id!)
        },
      })
  }
  const chords = useMemo(() => {
    // Every chord across the notebook, for a quick look at your palette.
    const out = new Set<string>()
    for (const s of items ?? []) {
      const seq = sequenceOf(s)
      if (seq) (seq.names ?? seq.heard.map(chordName)).forEach((n) => out.add(n))
    }
    return [...out]
  }, [items])

  return (
    <div className="side">
      {item && (
        <section className="mod" aria-label="Notes">
          <div className="lbl">Notes</div>
          <NoteField key={item.id} item={item} />
          <div className="note-actions">
            <button className="key small" onClick={() => void moveSaved(item.id!, -1)} disabled={i <= 0} aria-label="Move up the list">
              ▲ Up
            </button>
            <button className="key small" onClick={() => void moveSaved(item.id!, 1)} disabled={!items || i >= items.length - 1} aria-label="Move down the list">
              ▼ Down
            </button>
            <span className="keys-gap" />
            <button className="key small" onClick={() => void remove()}>
              Remove
            </button>
          </div>
        </section>
      )}
      {chords.length > 0 && (
        <section className="mod" aria-label="Chords in your notebook">
          <div className="lbl">Chords in your notebook</div>
          <p className="mono note-palette">{chords.map(pretty).join('  ')}</p>
        </section>
      )}
      <section className="mod" aria-label="How the notebook works">
        <div className="lbl">How it works</div>
        <p className="fine">
          <kbd>S</kbd> in Progressions keeps the progression in the key on screen (in Chords, <kbd>S</kbd> adds the shape to your favorites). Change the key or capo here and the notebook remembers it.
        </p>
        <p className="fine">Write your own with + Add chord (A): pick from your favorites, your custom shapes, or any chord (root, type, then shape). Each chord goes in exactly as you picked it, in the tuning it was built in; click a chord in the Bars row to change its shape. Or copy a library progression to change its chords. It's all kept in this browser, and in your backups.</p>
      </section>
    </div>
  )
}

/** Notes save as you type (a moment after you stop) and when you leave the box. */
function NoteField({ item }: { item: Saved }) {
  const [text, setText] = useState(item.note)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const save = (t: string) => {
    clearTimeout(timer.current)
    if (t !== item.note) void updateSaved(item.id!, { note: t })
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <textarea
      className="note-text"
      value={text}
      onChange={(e) => {
        const t = e.target.value
        setText(t)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => save(t), 500)
      }}
      onBlur={() => save(text)}
      onKeyDown={(e) => e.key === 'Escape' && (e.target as HTMLElement).blur()}
      placeholder="Lyrics, where it goes (verse, chorus, bridge), strumming, ideas …"
      rows={8}
    />
  )
}
