import { useEffect, useMemo, useRef, useState } from 'react'
import type { Saved, Shelved } from '../lib/db'
import { searchChords, searchShelf } from '../lib/chordSearch'
import { startMetronome, type Metronome } from '../lib/audio/metronome'
import { strum } from '../lib/audio/synth'
import { scrollToCurrent } from '../lib/display'
import { addSaved, chordsText, writeNew, moveSaved, ownBars, removeSaved, restoreSaved, savedSub, savedTitle, sequenceOf, shiftText, updateSaved } from '../lib/notebook'
import { learned } from '../lib/session'
import { showToast } from '../lib/toast'
import { chordId, chordLongName, chordName, parseChord, type Chord } from '../lib/theory/chords'
import { voicingFrom, voicingsFor, type LibraryChord } from '../lib/theory/library'
import { mod12, pretty } from '../lib/theory/notes'
import { BEATS_PER_BAR, keyName, knows, numeralHint, progressionById, uniqueChords } from '../lib/theory/progressions'
import { STANDARD, tuningById } from '../lib/theory/tunings'
import { voicingNotes, type Voicing } from '../lib/theory/voicings'
import type { Data } from '../lib/useData'
import { useKeys } from '../lib/useKeys'
import { ChordDiagram } from './ChordDiagram'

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
  /** Every chord, and your favorite and custom shapes: for finding chords to write with. */
  chords: LibraryChord[]
  shelf: Shelved[] | undefined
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
const sounding = (frets: number[], capo: number) => voicingNotes(frets, STANDARD).map((n) => (n == null ? null : n + capo))

function SavedSequence({ item, data, lefty, onOpenProg, onPick, chords, shelf }: ScreenProps & { item: Saved }) {
  const known = useMemo(() => new Set(data ? learned(data.progress).map((i) => i.name) : []), [data])
  const seq = useMemo(() => sequenceOf(item, known), [item, known])
  const prog = item.kind === 'prog' ? progressionById(item.prog ?? '') : undefined
  const own = item.kind === 'own'
  const [editing, setEditing] = useState(own && !item.chords)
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
      strum(sounding(fing.voicings[i].frets, fing.capo))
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
    const id = await addSaved({ kind: 'own', title: `${savedTitle(item)} (my version)`, chords: chordsText(seq) })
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
  const size = barCount <= 2 ? 'n2' : rows <= 1 ? 'n4' : rows <= 2 ? (editing ? 'n12' : 'n4') : rows <= 3 && !editing ? 'n12' : 'many'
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
      {own && editing && <OwnEditor item={item} chords={chords} shelf={shelf} lefty={lefty} onDone={() => setEditing(false)} />}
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
                  const half = sl.beats < BEATS_PER_BAR
                  const label = seq.labels[i]
                  return (
                    <button
                      key={i}
                      className={`prog-card${i === slot ? ' now' : ''}${half ? ' half' : ''}`}
                      onClick={() => strum(sounding(fing.voicings[i].frets, fing.capo))}
                      title={`Bar ${b + 1}. ${label ? numeralHint(label) + '. ' : ''}${half ? 'Shares the bar. ' : ''}Click to hear it.`}
                    >
                      {label ? <span className="prog-num mono">{pretty(label)}</span> : <span className="prog-num mono">{b + 1}</span>}
                      <span className="prog-chord mono">{pretty(chordName(seq.heard[i]))}</span>
                      <ChordDiagram chord={c} voicing={fing.voicings[i]} tuning={STANDARD} lefty={lefty} compact />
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

/** One chord in your progression: its name, and the exact shape you picked (null: the easiest). */
interface Pick {
  name: string
  frets: number[] | null
}

/** The bars of your own progression, each with its chords and the shapes you picked. */
function barsOf(item: Saved): Pick[][] {
  let i = 0
  return ownBars(item).map((bar) => bar.split(',').map((name) => ({ name, frets: item.shapes?.[i++] ?? null })))
}

const fretsText = (f: number[]) => f.map((x) => (x < 0 ? 'x' : x > 9 ? `(${x})` : x)).join('')

/**
 * Name and chords of your own progression. Chords come from the finder (with the shape
 * you picked); × takes one out, ½ shares a bar with the chord before. Saves as you go.
 */
function OwnEditor({ item, chords, shelf, lefty, onDone }: { item: Saved; chords: LibraryChord[]; shelf: Shelved[] | undefined; lefty: boolean; onDone: () => void }) {
  const [title, setTitle] = useState(item.title ?? '')
  /** The chord whose shape you're picking: a new bar, or (with `at`) a chord already in a bar. */
  const [choosing, setChoosing] = useState<{ chord: Chord; at?: [number, number] } | null>(null)
  const bars = barsOf(item)
  const save = (next: Pick[][]) => {
    const kept = next.filter((b) => b.length)
    void updateSaved(item.id!, { chords: kept.map((b) => b.map((p) => p.name).join(',')).join(' '), shapes: kept.flat().map((p) => p.frets) })
  }
  const add = (p: Pick) => save([...bars, [p]])
  const reshape = ([b, c]: [number, number], frets: number[]) => save(bars.map((bar, i) => (i === b ? bar.map((p, j) => (j === c ? { ...p, frets } : p)) : bar)))
  const picked = (frets: number[]) => {
    if (!choosing) return
    if (choosing.at) reshape(choosing.at, frets)
    else add({ name: chordName(choosing.chord), frets })
    setChoosing(null)
  }
  const remove = (b: number, c: number) => save(bars.map((bar, i) => (i === b ? bar.filter((_, j) => j !== c) : bar)))
  /** Join a bar's only chord onto the bar before (two chords share it), or give a shared chord its own bar again. */
  const share = (b: number, c: number) => {
    const next = bars.map((bar) => [...bar])
    if (c === 0) {
      next[b - 1].push(...next[b])
      next[b] = []
    } else {
      const [moved] = next[b].splice(c, 1)
      next.splice(b + 1, 0, [moved])
    }
    save(next)
  }

  return (
    <div className="note-editor">
      <label className="note-field">
        <span className="lbl">Name</span>
        <input
          className="note-input"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            void updateSaved(item.id!, { title: e.target.value })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              ;(e.target as HTMLElement).blur()
              onDone()
            }
          }}
          placeholder="Untitled progression (verse, chorus, song idea …)"
          spellCheck={false}
        />
      </label>
      <div className="note-field">
        <span className="lbl">Bars</span>
        {bars.length ? (
          <div className="own-bars" aria-label="Your chords, bar by bar">
            {bars.map((bar, b) => (
              <span key={b} className={`own-bar${bar.length > 1 ? ' split' : ''}`}>
                {bar.map((p, c) => (
                  <span key={c} className="own-chord">
                    {c === 0 && b > 0 && bars[b - 1].length === 1 && bar.length === 1 && (
                      <button className="own-share" onClick={() => share(b, c)} title="Share a bar with the chord before (two beats each)" aria-label={`Share a bar: ${bars[b - 1][0].name} and ${p.name}`}>
                        ½
                      </button>
                    )}
                    {c > 0 && bar.length === 2 && (
                      <button className="own-share on" onClick={() => share(b, c)} title="Give this chord its own bar again" aria-label={`Give ${p.name} its own bar`}>
                        ½
                      </button>
                    )}
                    <button
                      className={`own-pick${choosing?.at?.[0] === b && choosing.at[1] === c ? ' on' : ''}`}
                      onClick={() => {
                        const chord = parseChord(p.name)
                        if (chord) setChoosing({ chord, at: [b, c] })
                      }}
                      title="Pick a different shape for this chord"
                      aria-label={`Change the shape of ${p.name}`}
                    >
                      <span className="own-name mono">{pretty(p.name)}</span>
                      <span className="own-frets mono">{p.frets ? fretsText(p.frets) : 'easiest'}</span>
                    </button>
                    <button className="own-x" onClick={() => remove(b, c)} aria-label={`Take out ${p.name}`} title="Take it out">
                      ×
                    </button>
                  </span>
                ))}
              </span>
            ))}
          </div>
        ) : (
          <p className="fine">No chords yet. Find one below and add it.</p>
        )}
      </div>
      {choosing ? (
        <ShapePicker
          key={`${chordName(choosing.chord)}|${choosing.at?.join(',') ?? 'new'}`}
          chord={choosing.chord}
          current={choosing.at ? (bars[choosing.at[0]]?.[choosing.at[1]]?.frets ?? null) : null}
          replacing={!!choosing.at}
          shelf={shelf}
          lefty={lefty}
          onPick={picked}
          onCancel={() => setChoosing(null)}
        />
      ) : (
        <ChordFinder chords={chords} shelf={shelf} onAdd={add} onChoose={(chord) => setChoosing({ chord })} />
      )}
    </div>
  )
}

interface Hit {
  key: string
  chord: Chord
  sub: string
  tag?: string
  /** The exact shape to hear, for your favorite and custom shapes. */
  frets?: number[]
  tuning?: string
}

/**
 * Search the chord library (your favorites and custom shapes first) for the exact chord you
 * want, and add it to the progression. Empty, it offers your favorites and custom shapes.
 */
function ChordFinder({ chords, shelf, onAdd, onChoose }: { chords: LibraryChord[]; shelf: Shelved[] | undefined; onAdd: (p: Pick) => void; onChoose: (chord: Chord) => void }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const hits = useMemo<Hit[]>(() => {
    const mine: Hit[] = searchShelf(query, shelf).map(({ item, chord }) => ({
      key: `shelf-${item.id}`,
      chord,
      sub: fretsText(item.frets),
      tag: item.kind === 'fav' ? '♥ favorite' : 'custom',
      frets: item.frets,
      tuning: item.tuning,
    }))
    if (!query.trim()) return mine.slice(0, 10)
    const ids = new Set(mine.map((h) => chordId(h.chord)))
    const lib: Hit[] = searchChords(query, chords, 8)
      .filter((c) => !ids.has(c.id))
      .map((c) => ({ key: c.id, chord: c.chord, sub: chordLongName(c.chord), tag: c.chord.quality.custom ? 'your type' : undefined }))
    return [...mine.slice(0, 4), ...lib].slice(0, 8)
  }, [query, chords, shelf])
  const at = Math.min(active, Math.max(0, hits.length - 1))

  const add = (h?: Hit) => {
    if (!h) return
    // Your favorite or custom shape goes in as it is (progressions play in standard tuning).
    // Any other chord: you pick which of its shapes to play.
    if (h.frets && (h.tuning ?? 'standard') === 'standard') onAdd({ name: chordName(h.chord), frets: h.frets })
    else onChoose(h.chord)
    setQuery('')
    setActive(0)
    input.current?.focus()
  }
  const hear = (h: Hit) => {
    const t = tuningById(h.tuning ?? 'standard') ?? STANDARD
    const frets = h.frets ?? voicingsFor(h.chord, t, 1)[0]?.frets
    if (frets) strum(voicingNotes(frets, t))
  }

  return (
    <div className="chord-find">
      <label className="note-field">
        <span className="lbl">Find</span>
        <input
          ref={input}
          className="note-input"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowRight') setActive(Math.min(hits.length - 1, at + 1))
            else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') setActive(Math.max(0, at - 1))
            else if (e.key === 'Enter') add(hits[at])
            else if (e.key === 'Escape') (e.target as HTMLElement).blur()
            else return
            e.preventDefault()
          }}
          placeholder="Search chords to add: Cmaj7, F# minor, sus4, slash C/G …"
          aria-label="Find a chord to add"
          spellCheck={false}
        />
      </label>
      {hits.length > 0 ? (
        <div className="chord-find-list" role="listbox" aria-label="Chords to add">
          {hits.map((h, i) => (
            <span key={h.key} className={`chord-find-hit${i === at && query.trim() ? ' active' : ''}`}>
              <button className="key small" role="option" aria-selected={i === at} onClick={() => add(h)} onPointerMove={() => setActive(i)} title={h.frets ? `Add this ${chordName(h.chord)} shape as the next bar` : `Pick a shape for ${chordName(h.chord)}`}>
                <span className="chord-find-name">{pretty(chordName(h.chord))}</span>
                <span className={h.frets ? 'chord-find-sub mono' : 'chord-find-sub'}>{pretty(h.sub)}</span>
                {h.tag && <span className="chord-find-tag">{h.tag}</span>}
              </button>
              <button className="key small" onClick={() => hear(h)} aria-label={`Hear ${chordName(h.chord)}`} title="Hear it">
                ▶
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="fine chord-find-list">
          {query.trim() ? `No chord matches “${query}”.` : 'Type a chord name or a description (minor seventh, sus, add9). Your favorites and custom shapes show up here first.'}
        </p>
      )}
      {hits.length > 0 && <p className="fine chord-find-list">{query.trim() ? '↑↓ choose · ↵ pick its shape (your favorites go straight in) · ▶ hear it' : 'Your favorites and custom shapes. Click one to add it as the next bar, or search.'}</p>}
    </div>
  )
}

/**
 * Every shape for one chord, as diagrams, your favorite and custom shapes first.
 * Click one (or ←/→ and ↵) and that exact shape goes into the progression.
 */
function ShapePicker({ chord, current, replacing, shelf, lefty, onPick, onCancel }: { chord: Chord; current: number[] | null; replacing: boolean; shelf: Shelved[] | undefined; lefty: boolean; onPick: (frets: number[]) => void; onCancel: () => void }) {
  const shapes = useMemo(() => {
    const id = chordId(chord)
    const yours = (shelf ?? []).filter((s) => s.chord === id && (s.tuning ?? 'standard') === 'standard')
    const out: { voicing: Voicing; tag?: string }[] = yours.map((s) => ({ voicing: voicingFrom(s.frets), tag: s.kind === 'fav' ? '♥ favorite' : 'custom' }))
    const seen = new Set(out.map((o) => o.voicing.frets.join(',')))
    for (const v of voicingsFor(chord, STANDARD, 16)) {
      const k = v.frets.join(',')
      if (seen.has(k)) continue
      seen.add(k)
      out.push({ voicing: v, tag: v.curated ? 'chart shape' : v.mine ? 'your shape' : undefined })
    }
    if (current && !seen.has(current.join(','))) out.unshift({ voicing: voicingFrom(current), tag: 'now' })
    return out
  }, [chord, shelf, current])
  const start = current ? Math.max(0, shapes.findIndex((s) => s.voicing.frets.join(',') === current.join(','))) : 0
  const [at, setAt] = useState(start)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  useEffect(() => {
    box.current?.querySelectorAll('.shape-pick')[at]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [at])
  const hear = (i: number) => {
    const v = shapes[i]?.voicing
    if (v) strum(voicingNotes(v.frets, STANDARD))
  }
  const go = (i: number) => {
    const n = Math.max(0, Math.min(shapes.length - 1, i))
    setAt(n)
    hear(n)
  }

  return (
    <div
      ref={box}
      className="shape-picker"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(at + 1)
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(at - 1)
        else if (e.key === 'Enter') {
          if (shapes[at]) onPick(shapes[at].voicing.frets)
        }
        else if (e.key === ' ') hear(at)
        else if (e.key === 'Escape') onCancel()
        else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className="shape-picker-head">
        <span className="lbl">{replacing ? 'Change the shape' : 'Pick the shape'}</span>
        <span className="chord-find-name">{pretty(chordName(chord))}</span>
        <span className="fine">click one to {replacing ? 'use it' : 'add it as the next bar'} · ←/→ and ↵ · space hear</span>
        <button className="key small" onClick={onCancel}>
          Cancel <kbd>esc</kbd>
        </button>
      </div>
      {shapes.length ? (
        <div className="shape-picks" role="listbox" aria-label={`Shapes for ${chordName(chord)}`}>
          {shapes.map((s, i) => (
            <button
              key={s.voicing.frets.join(',')}
              role="option"
              aria-selected={i === at}
              className={`shape-pick${i === at ? ' on' : ''}`}
              onClick={() => onPick(s.voicing.frets)}
              onPointerEnter={() => setAt(i)}
              title={`Use ${fretsText(s.voicing.frets)}`}
            >
              <ChordDiagram chord={chord} voicing={s.voicing} tuning={STANDARD} lefty={lefty} compact />
              <span className="own-frets mono">{fretsText(s.voicing.frets)}</span>
              {s.tag && <span className="chord-find-tag">{s.tag}</span>}
            </button>
          ))}
        </div>
      ) : (
        <p className="fine">No playable shapes found for this chord.</p>
      )}
    </div>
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
      sequenceOf(s)?.heard.forEach((c) => out.add(chordName(c)))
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
        <p className="fine">Write your own with the chord finder (your favorite shapes keep their exact shape), or copy a library progression to change its chords. It's all kept in this browser, and in your backups.</p>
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
