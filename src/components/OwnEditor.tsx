import { useEffect, useMemo, useRef, useState } from 'react'
import type { OwnChord, Saved, Shelved } from '../lib/db'
import { strum } from '../lib/audio/synth'
import { searchShelf } from '../lib/chordSearch'
import { ownBarsOf, ownChord, ownItems, ownPatch, updateSaved } from '../lib/notebook'
import { shelfTitle } from '../lib/shelf'
import { useKeys } from '../lib/useKeys'
import { useStoredState } from '../lib/useStoredState'
import { chordFromId, chordId, chordLongName, chordName, GROUPS, makeChord, parseChord, QUALITIES, rootName, withBass, type Chord } from '../lib/theory/chords'
import { voicingFrom, voicingsFor } from '../lib/theory/library'
import { pretty } from '../lib/theory/notes'
import { STANDARD, TUNINGS, tuningById, tuningLabel, tuningTag, type Tuning } from '../lib/theory/tunings'
import { voicingNotes, type Voicing } from '../lib/theory/voicings'
import { ChordDiagram } from './ChordDiagram'

/**
 * Writing a progression of your own. Every chord goes in exactly as you pick it: which chord,
 * which shape, and the tuning it's played in. Chords come from your favorites, your custom
 * shapes, or any chord (root, then type, then shape); nothing is typed or guessed.
 */

/** A shape you can put in the progression. */
export interface Choice {
  chord: Chord
  /** The name to show: your custom shape's name, or the chord's. */
  name: string
  voicing: Voicing
  tuning: Tuning
  /** Where it comes from: "♥ favorite", "custom", "chart shape" … */
  tag?: string
}

const fretsText = (f: number[]) => f.map((x) => (x < 0 ? 'x' : x > 9 ? `(${x})` : x)).join('')

const hear = (c: Choice) => strum(voicingNotes(c.voicing.frets, c.tuning))

/** A shelf entry as something to add, in the tuning it was kept in (null if its chord or tuning is gone). */
function fromShelf(s: Shelved): Choice | null {
  const chord = chordFromId(s.chord)
  const tuning = tuningById(s.tuning)
  if (!chord || !tuning) return null
  return { chord, name: shelfTitle(s), voicing: voicingFrom(s.frets), tuning, tag: s.kind === 'fav' ? '♥ favorite' : 'custom' }
}

const toItem = (c: Choice): OwnChord => ({ chord: chordId(c.chord), name: c.name, frets: c.voicing.frets, tuning: c.tuning.id })

// ── The editor ──

export function OwnEditor({ item, shelf, tuning, lefty, onDone }: { item: Saved; shelf: Shelved[] | undefined; tuning: Tuning; lefty: boolean; onDone: () => void }) {
  const [title, setTitle] = useState(item.title ?? '')
  const items = ownItems(item)
  /** Which chord's shape you're changing (its place in the progression). */
  const [reshaping, setReshaping] = useState<number | null>(null)
  const [adding, setAdding] = useState(items.length === 0)
  const save = (next: OwnChord[]) => void updateSaved(item.id!, ownPatch(next))
  useKeys((k) => {
    if (k !== 'a') return false
    setReshaping(null)
    setAdding(!adding)
  })
  const add = (c: Choice) => save([...items, toItem(c)])
  const remove = (i: number) => {
    save(items.filter((_, j) => j !== i))
    setReshaping(null)
  }
  /** Share a bar with the chord before (two beats each), or give it its own bar again. */
  const share = (i: number) => save(items.map((it, j) => (j === i ? { ...it, shared: !it.shared } : it)))
  const reshape = (i: number, c: Choice) => {
    save(items.map((it, j) => (j === i ? { ...it, frets: c.voicing.frets, tuning: c.tuning.id } : it)))
    setReshaping(null)
  }
  const bars = ownBarsOf(items.map((it, i) => ({ it, i, shared: i > 0 && it.shared })))
  const reshapeItem = reshaping != null ? items[reshaping] : undefined
  const reshapeChord = reshapeItem ? ownChord(reshapeItem) : null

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
        <div className="own-bars" aria-label="Your chords, bar by bar">
          {bars.map((bar, b) => (
            <span key={b} className={`own-bar${bar.length > 1 ? ' split' : ''}`}>
              {bar.map(({ it, i }, c) => {
                const t = it.frets ? tuningById(it.tuning ?? 'standard') : undefined
                const lost = !ownChord(it)
                const canShare = (c === 0 && b > 0 && bars[b - 1].length === 1 && bar.length === 1) || (c > 0 && bar.length === 2)
                return (
                  <span key={i} className={`own-chord${reshaping === i ? ' on' : ''}`}>
                    {canShare && (
                      <button className={`own-share${c > 0 ? ' on' : ''}`} onClick={() => share(i)} title={c > 0 ? 'Give this chord its own bar again' : 'Share a bar with the chord before (two beats each)'} aria-label={c > 0 ? `Give ${it.name} its own bar` : `${it.name} shares a bar with the chord before`}>
                        ½
                      </button>
                    )}
                    <button
                      className="own-pick"
                      disabled={lost}
                      onClick={() => {
                        setAdding(false)
                        setReshaping(reshaping === i ? null : i)
                      }}
                      title={lost ? 'This chord type was deleted in the builder' : 'Pick a different shape for this chord'}
                      aria-label={`Change the shape of ${it.name}`}
                    >
                      <span className="own-name mono">{pretty(it.name)}</span>
                      <span className="own-frets mono">{lost ? 'type deleted' : it.frets ? fretsText(it.frets) : 'easiest'}</span>
                      {tuningTag(t) && <span className="own-tuning">{tuningTag(t)}</span>}
                    </button>
                    <button className="own-x" onClick={() => remove(i)} aria-label={`Take out ${it.name}`} title="Take it out">
                      ×
                    </button>
                  </span>
                )
              })}
            </span>
          ))}
          <button
            className={`key small own-add${adding ? ' on' : ''}`}
            aria-expanded={adding}
            onClick={() => {
              setReshaping(null)
              setAdding(!adding)
            }}
          >
            + Add chord <kbd>A</kbd>
          </button>
        </div>
      </div>
      {reshapeItem && reshapeChord ? (
        <ShapePicker
          key={`re-${reshaping}`}
          chord={reshapeChord}
          name={reshapeItem.name}
          current={reshapeItem.frets ? { frets: reshapeItem.frets, tuning: reshapeItem.tuning ?? 'standard' } : null}
          heading="Change the shape"
          action="use it"
          shelf={shelf}
          tuning={tuning}
          lefty={lefty}
          onPick={(c) => reshape(reshaping!, c)}
          onCancel={() => setReshaping(null)}
        />
      ) : (
        adding && <ChordAdder shelf={shelf} tuning={tuning} lefty={lefty} onAdd={add} onClose={() => setAdding(false)} />
      )}
    </div>
  )
}

// ── Adding a chord ──

type Tab = 'favs' | 'custom' | 'all'

/** Favorites, custom shapes, or any chord: a tab each. Opens with + Add chord, closes with Done. */
function ChordAdder({ shelf, tuning, lefty, onAdd, onClose }: { shelf: Shelved[] | undefined; tuning: Tuning; lefty: boolean; onAdd: (c: Choice) => void; onClose: () => void }) {
  const favs = useMemo(() => (shelf ?? []).filter((s) => s.kind === 'fav'), [shelf])
  const customs = useMemo(() => (shelf ?? []).filter((s) => s.kind === 'custom'), [shelf])
  const [stored, setTab] = useStoredState<Tab>('note-add-tab', 'favs')
  const tab: Tab = stored === 'favs' && !favs.length ? (customs.length ? 'custom' : 'all') : stored === 'custom' && !customs.length ? (favs.length ? 'favs' : 'all') : stored
  const [added, setAdded] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  const addIt = (c: Choice) => {
    onAdd(c)
    setAdded(`Added ${pretty(c.name)}${c.tuning.id !== 'standard' ? ` (${tuningTag(c.tuning)})` : ''}.`)
  }

  return (
    <div
      ref={box}
      className="chord-adder"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="adder-head">
        <div className="adder-tabs" role="tablist" aria-label="Where to add from">
          {(
            [
              ['favs', `♥ Favorites (${favs.length})`],
              ['custom', `Custom (${customs.length})`],
              ['all', 'All chords'],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`key small${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <span className="fine adder-added" aria-live="polite">
          {added}
        </span>
        <button className="key small" onClick={onClose}>
          Done <kbd>esc</kbd>
        </button>
      </div>
      {tab === 'all' ? (
        <AllChords shelf={shelf} tuning={tuning} lefty={lefty} onAdd={addIt} />
      ) : (
        <ShelfShapes key={tab} items={tab === 'favs' ? favs : customs} kind={tab} lefty={lefty} onAdd={addIt} />
      )}
    </div>
  )
}

/** Your favorites or custom shapes as diagrams, each in its own tuning. Click one to add it. */
function ShelfShapes({ items, kind, lefty, onAdd }: { items: Shelved[]; kind: 'favs' | 'custom'; lefty: boolean; onAdd: (c: Choice) => void }) {
  const [filter, setFilter] = useState('')
  const shown = useMemo(() => {
    const list = filter.trim() ? searchShelf(filter, items).map((h) => h.item) : items
    return list.map((s) => ({ s, c: fromShelf(s) })).filter((x): x is { s: Shelved; c: Choice } => !!x.c)
  }, [items, filter])

  if (!items.length)
    return (
      <p className="fine adder-empty">
        {kind === 'favs' ? 'No favorites yet. In Chords, press S (or ♡ Favorite) on any shape to keep it here.' : 'No custom shapes yet. Build one in Build and press Save: it shows up here, in the tuning you built it in.'}
      </p>
    )
  return (
    <>
      {items.length > 8 && (
        <input className="note-input adder-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Filter your ${kind === 'favs' ? 'favorites' : 'custom shapes'} (Am, sus, open G …)`} aria-label="Filter" spellCheck={false} />
      )}
      <ShapeGrid choices={shown.map((x) => x.c)} lefty={lefty} onPick={onAdd} withName />
      {!shown.length && <p className="fine adder-empty">Nothing matches “{filter}”.</p>}
    </>
  )
}

/** A row of shape cards: diagram, name, frets, tuning. Click adds; ▶ hears it. */
function ShapeGrid({ choices, lefty, onPick, withName, active, onActive }: { choices: Choice[]; lefty: boolean; onPick: (c: Choice) => void; withName?: boolean; active?: number; onActive?: (i: number) => void }) {
  return (
    <div className="shape-picks" role="listbox">
      {choices.map((c, i) => (
        <span key={`${chordId(c.chord)}|${c.tuning.id}|${c.voicing.frets.join(',')}`} className={`shape-pick${active === i ? ' on' : ''}`} onPointerEnter={() => onActive?.(i)}>
          <button className="shape-pick-main" role="option" aria-selected={active === i} onClick={() => onPick(c)} title={`Add ${pretty(c.name)} ${fretsText(c.voicing.frets)}${c.tuning.id !== 'standard' ? ` in ${tuningTag(c.tuning)}` : ''}`}>
            {withName && <span className="chord-find-name">{pretty(c.name)}</span>}
            <ChordDiagram chord={c.chord} voicing={c.voicing} tuning={c.tuning} lefty={lefty} compact />
            <span className="own-frets mono">{fretsText(c.voicing.frets)}</span>
            {c.tuning.id !== 'standard' && <span className="own-tuning">{tuningTag(c.tuning)}</span>}
            {c.tag && <span className="chord-find-tag">{c.tag}</span>}
          </button>
          <button className="shape-pick-hear" onClick={() => hear(c)} aria-label={`Hear ${c.name} ${fretsText(c.voicing.frets)}`} title="Hear it">
            ▶
          </button>
        </span>
      ))}
    </div>
  )
}

const ROOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const QUICK = ['maj', 'm', '7', 'maj7', 'm7', 'sus2', 'sus4', 'add9', '6', '9', 'dim', '5']

/** Any chord: pick the root, the type (and a bass note if you like), then the exact shape. */
function AllChords({ shelf, tuning, lefty, onAdd }: { shelf: Shelved[] | undefined; tuning: Tuning; lefty: boolean; onAdd: (c: Choice) => void }) {
  const [root, setRoot] = useStoredState('note-add-root', 0)
  const [qid, setQid] = useStoredState('note-add-type', 'maj')
  const [bass, setBass] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  const q = QUALITIES.find((x) => x.id === qid) ?? QUALITIES[0]
  const base = makeChord(root, q.id)
  const chord = bass != null && bass !== root ? withBass(base, bass) : base
  const groups = GROUPS.map((g) => ({ ...g, types: QUALITIES.filter((x) => x.group === g.id) })).filter((g) => g.types.length)
  // The everyday types, and every chord type of yours, as keys; the rest are under More types.
  const quick = QUALITIES.filter((x) => QUICK.includes(x.id) || x.custom)

  return (
    <div className="all-chords">
      <div className="all-row">
        <span className="lbl">Root</span>
        <div className="roots" role="group" aria-label="Root">
          {ROOTS.map((pc) => (
            <button key={pc} className={`key small${pc === root ? ' on' : ''}`} aria-pressed={pc === root} onClick={() => setRoot(pc)}>
              {pretty(rootName(pc, q))}
            </button>
          ))}
        </div>
      </div>
      <div className="all-row">
        <span className="lbl">Type</span>
        <div className="all-types">
          {quick.map((t) => (
            <button key={t.id} className={`key small${t.id === q.id ? ' on' : ''}${t.custom ? ' yours' : ''}`} aria-pressed={t.id === q.id} title={t.custom ? `${t.name} (yours)` : t.name} onClick={() => setQid(t.id)}>
              {pretty(t.suffix || 'maj')}
            </button>
          ))}
          <select className={`select all-more${quick.some((t) => t.id === q.id) ? '' : ' on'}`} value={quick.some((t) => t.id === q.id) ? '' : q.id} onChange={(e) => e.target.value && setQid(e.target.value)} aria-label="More chord types">
            <option value="">More types …</option>
            {groups.map((g) => (
              <optgroup key={g.id} label={g.label}>
                {g.types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {pretty(t.suffix || 'maj')} · {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>
      <div className="all-row">
        <span className="lbl">Bass</span>
        <select className="select all-bass" value={bass ?? ''} onChange={(e) => setBass(e.target.value === '' ? null : Number(e.target.value))} aria-label="Bass note">
          <option value="">root (no slash)</option>
          {ROOTS.filter((pc) => pc !== root).map((pc) => (
            <option key={pc} value={pc}>
              / {pretty(rootName(pc, q))}
            </option>
          ))}
        </select>
        <label className="all-typed">
          <span className="fine">or type</span>
          <input
            className="note-input"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value)
              const c = parseChord(e.target.value)
              if (c) {
                setRoot(c.root)
                setQid(c.quality.id)
                setBass(c.bass ? c.bass.pc : null)
              }
            }}
            placeholder="Cmaj7, F#m, C/G"
            aria-label="Type a chord name"
            spellCheck={false}
          />
        </label>
        <span className="fine">{chordLongName(chord)}</span>
      </div>
      <ShapePicker key={chordId(chord)} chord={chord} name={chordName(chord)} current={null} heading="Pick the shape" action="add it" shelf={shelf} tuning={tuning} lefty={lefty} onPick={onAdd} embedded />
    </div>
  )
}

/**
 * Every shape for one chord: yours first (favorites and custom shapes, in the tuning you kept
 * them in), then the chart and worked-out shapes in the tuning you choose. Click one, or ←/→ and ↵.
 */
export function ShapePicker({
  chord,
  name,
  current,
  heading,
  action,
  shelf,
  tuning,
  lefty,
  onPick,
  onCancel,
  embedded,
}: {
  chord: Chord
  name: string
  current: { frets: number[]; tuning: string } | null
  heading: string
  action: string
  shelf: Shelved[] | undefined
  /** The tuning Chords and Build are in: offered next to standard. */
  tuning: Tuning
  lefty: boolean
  onPick: (c: Choice) => void
  onCancel?: () => void
  embedded?: boolean
}) {
  const startTuning = current ? (tuningById(current.tuning) ?? STANDARD) : STANDARD
  const [shapesIn, setShapesIn] = useState<Tuning>(startTuning)
  const tuningChoices = useMemo(() => {
    const list = [...TUNINGS]
    for (const t of [tuning, startTuning]) if (!list.some((x) => x.id === t.id)) list.push(t)
    return list
  }, [tuning, startTuning])
  const choices = useMemo(() => {
    const id = chordId(chord)
    const out: Choice[] = []
    const seen = new Set<string>()
    const push = (c: Choice) => {
      const k = `${c.tuning.id}|${c.voicing.frets.join(',')}`
      if (seen.has(k)) return
      seen.add(k)
      out.push(c)
    }
    if (current) push({ chord, name, voicing: voicingFrom(current.frets), tuning: tuningById(current.tuning) ?? STANDARD, tag: 'now' })
    for (const s of shelf ?? []) {
      if (s.chord !== id) continue
      const c = fromShelf(s)
      if (c) push({ ...c, chord, name })
    }
    for (const v of voicingsFor(chord, shapesIn, 16)) push({ chord, name, voicing: v, tuning: shapesIn, tag: v.curated ? 'chart shape' : v.mine ? 'your shape' : undefined })
    return out
  }, [chord, name, current, shelf, shapesIn])
  const [at, setAt] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!embedded) box.current?.focus()
  }, [embedded])
  // Keep the chosen shape in view along the row (without scrolling the page up or down).
  useEffect(() => {
    const card = box.current?.querySelectorAll<HTMLElement>('.shape-pick')[at]
    const row = card?.parentElement
    if (!card || !row) return
    if (card.offsetLeft < row.scrollLeft) row.scrollLeft = card.offsetLeft
    else if (card.offsetLeft + card.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = card.offsetLeft + card.offsetWidth - row.clientWidth
  }, [at])
  const go = (i: number) => {
    const n = Math.max(0, Math.min(choices.length - 1, i))
    setAt(n)
    if (choices[n]) hear(choices[n])
  }

  return (
    <div
      ref={box}
      className={`shape-picker${embedded ? ' embedded' : ''}`}
      tabIndex={-1}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === 'SELECT' || (e.target as HTMLElement).tagName === 'INPUT') return
        if (e.key === 'ArrowRight') go(at + 1)
        else if (e.key === 'ArrowLeft') go(at - 1)
        else if (e.key === 'Enter') {
          if (choices[at]) onPick(choices[at])
        } else if (e.key === ' ') {
          if (choices[at]) hear(choices[at])
        } else if (e.key === 'Escape' && onCancel) onCancel()
        else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className="shape-picker-head">
        <span className="lbl">{heading}</span>
        <span className="chord-find-name">{pretty(name)}</span>
        <label className="shape-tuning">
          <span className="fine">shapes in</span>
          <select className="select" value={shapesIn.id} onChange={(e) => setShapesIn(tuningChoices.find((t) => t.id === e.target.value) ?? STANDARD)} aria-label="Tuning for the shapes">
            {tuningChoices.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id.startsWith('custom:') ? `Custom (${tuningLabel(t.notes)})` : t.name}
              </option>
            ))}
          </select>
        </label>
        <span className="fine">click one to {action} · ▶ hear</span>
        {onCancel && (
          <button className="key small" onClick={onCancel}>
            Cancel <kbd>esc</kbd>
          </button>
        )}
      </div>
      {choices.length ? <ShapeGrid choices={choices} lefty={lefty} onPick={onPick} active={at} onActive={setAt} /> : <p className="fine adder-empty">No playable shapes for {pretty(name)} in this tuning.</p>}
    </div>
  )
}
