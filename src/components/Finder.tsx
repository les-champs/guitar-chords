import { useEffect, useMemo, useRef } from 'react'
import type { ChordType, Shelved } from '../lib/db'
import { findHand, foundName, type FinderMode, type FoundShape, type ShapeGroup } from '../lib/finder'
import type { Hand } from '../lib/hand'
import { chordName, type Chord } from '../lib/theory/chords'
import { numeralFor, prettyNumeral, rootsInKey, type Key } from '../lib/theory/key'
import { pretty } from '../lib/theory/notes'
import { TUNINGS, tuningLabel, tuningTag, type Tuning } from '../lib/theory/tunings'
import { formatFrets } from '../lib/theory/voicings'
import type { Keys } from '../lib/piano'
import { ChordDiagram } from './ChordDiagram'
import { PianoDiagram } from './PianoDiagram'
import { Icon, Select } from './ui'

/**
 * The pieces for finding a chord: a root, then its shapes. What fits the song's key is bright, the rest dim.
 */

/** Tunings as a short list: the usual ones, and the one you're in when it's your own. */
export function TuningSelect({ tuning, onTuning, notes, id, piano }: { tuning: Tuning; onTuning: (id: string) => void; notes?: boolean; id?: string; /** Offer the piano too, and whether it's picked. */ piano?: boolean }) {
  const own = !TUNINGS.some((t) => t.id === tuning.id)
  return (
    <Select id={id} className="tuning" value={piano ? 'piano' : tuning.id} onPick={onTuning} aria-label="Tuning">
      {TUNINGS.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
          {notes && ` · ${pretty(tuningLabel(t.notes))}`}
        </option>
      ))}
      {own && <option value={tuning.id}>{pretty(tuningLabel(tuning.notes))}</option>}
      {piano != null && <option value="piano">Piano</option>}
    </Select>
  )
}

/** Opens the tuner. */
export function TunerKey({ onClick }: { onClick: () => void }) {
  return (
    <button className="key" onClick={onClick} aria-label="Tuner" title="Tuner">
      <Icon name="fork" size={16} />
    </button>
  )
}

/** Your favorites, custom shapes and chord types, instead of one root's. */
export function SavedKey({ mode, onMode }: { mode: FinderMode; onMode: (m: FinderMode) => void }) {
  const on = mode === 'saved'
  return (
    <button className={`key${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onMode(on ? 'root' : 'saved')} title="Favorites and custom shapes">
      Saved
    </button>
  )
}

/** The twelve roots: the key's seven chords first, then the ones outside it. The lit one shows the chord in hand. */
export function RootPads({ songKey, chord, onPick, onAdd }: { songKey: Key; chord: Chord | null; onPick: (c: Chord) => void; onAdd?: (c: Chord) => void }) {
  const roots = useMemo(() => rootsInKey(songKey), [songKey.pc, songKey.minor]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pads roots" role="group" aria-label="Root">
      {roots.map((r) => {
        const on = chord?.root === r.chord.root
        const c = on ? chord! : r.chord
        const name = pretty(chordName(c))
        return (
          <button key={r.chord.root} className={`key pad${on ? ' on' : ''}${r.inside ? '' : ' out'}`} aria-pressed={on} onClick={() => onPick(c)} onDoubleClick={onAdd && (() => onAdd(c))}>
            <span className={`mono pad-name${name.length > 5 ? ' long' : name.length > 3 ? ' mid' : ''}`}>{name}</span>
            <span className="pad-num mono">{on ? numeralFor(c, songKey) : prettyNumeral(r.numeral)}</span>
          </button>
        )
      })}
    </div>
  )
}

interface ShapesProps {
  groups: ShapeGroup[]
  mode: FinderMode
  hand: Hand | null
  lefty: boolean
  onPick: (s: FoundShape) => void
  onAdd: (s: FoundShape) => void
  onRemove: (s: Shelved) => void
  /** Under the shapes. */
  children?: React.ReactNode
}

/** The shapes on show: click one to hear it and pick it up, double click to put it in the song. */
export function ShapeList({ groups, mode, hand, lefty, onPick, onAdd, onRemove, children }: ShapesProps) {
  const box = useRef<HTMLDivElement>(null)
  const at = findHand(groups, hand)
  // Keep the shape in hand in view, with its chord's name when it's in the first row.
  const spot = at ? `${groups[at[0]].id} ${at[1]}` : ''
  useEffect(() => {
    const el = box.current
    const on = el?.querySelector<HTMLElement>('.thumb.on')
    if (!el) return
    if (!on) {
      el.scrollTop = 0
      return
    }
    const b = el.getBoundingClientRect()
    const r = on.getBoundingClientRect()
    const head = on.closest('.shape-group')?.querySelector('.shape-head')?.getBoundingClientRect()
    const top = head && r.top - head.top < 60 ? head.top : r.top
    if (top < b.top) el.scrollTop += top - b.top - 6
    else if (r.bottom > b.bottom) el.scrollTop += r.bottom - b.bottom + 6
  }, [spot, groups.length, mode])

  return (
    <div className={`shape-list${mode === 'root' ? ' root' : ''}`} ref={box}>
      {groups.map((g, gi) => (
        <div key={g.id} className={`shape-group${g.outside ? ' out' : ''}`} role="group" aria-label={g.label ?? (g.chord && pretty(chordName(g.chord)))}>
          {g.label && <div className="shape-head lbl">{g.label}</div>}
          <div className="shape-grid">
            {g.shapes.map((s, i) => {
              const on = at?.[0] === gi && at[1] === i
              const name = pretty(s.saved || mode === 'root' ? foundName(s) : '')
              const tag = s.saved && pretty(tuningTag(s.tuning))
              return (
                <div key={s.saved?.id ?? s.voicing.frets.join()} className="thumb-box">
                  <button className={`thumb${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onPick(s)} onDoubleClick={() => onAdd(s)} aria-label={`${name || chordName(s.chord)} ${formatFrets(s.voicing.frets)}`}>
                    {name && (
                      <span className="thumb-name mono" title={name}>
                        {name}
                      </span>
                    )}
                    <ChordDiagram chord={s.chord} voicing={s.voicing} tuning={s.tuning} lefty={lefty} compact />
                    {tag && <span className="tile-tuning">{tag}</span>}
                  </button>
                  {s.saved && (
                    <button className="thumb-x" onClick={() => onRemove(s.saved!)} aria-label={`Remove ${name}`} title="Remove">
                      <Icon name="close" size={12} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}
      {children}
      {!groups.length && !children && <p className="empty">{mode === 'saved' ? 'None yet.' : 'No shapes in this tuning.'}</p>}
    </div>
  )
}

/** Chord types of your own: click one for its shapes. One that's in use can't go. */
export function TypeList({ types, nameOf, inUse, onPick, onRemove }: { types: ChordType[]; nameOf: (t: ChordType) => string; inUse: (t: ChordType) => boolean; onPick: (t: ChordType) => void; onRemove: (t: ChordType) => void }) {
  return (
    <div className="shape-group" role="group" aria-label="Chord types">
      <div className="shape-head lbl">Chord types</div>
      <div className="type-list">
        {[...types]
          .sort((a, b) => a.createdAt - b.createdAt)
          .map((t) => (
            <span key={t.id} className="thumb-box">
              <button className="chip mono" onClick={() => onPick(t)}>
                {pretty(nameOf(t))}
              </button>
              {!inUse(t) && (
                <button className="thumb-x" onClick={() => onRemove(t)} aria-label={`Remove ${t.suffix}`} title="Remove">
                  <Icon name="close" size={12} />
                </button>
              )}
            </span>
          ))}
      </div>
    </div>
  )
}

interface PianoProps {
  /** One per chord, or one per way of turning it. */
  list: { chord: Chord; name: string; keys: Keys; on: boolean; outside?: boolean; onPick: () => void; onAdd: () => void }[]
}

/** The chords on show at the piano, two to a row. */
export function PianoList({ list }: PianoProps) {
  const box = useRef<HTMLDivElement>(null)
  const at = list.findIndex((x) => x.on)
  useEffect(() => {
    if (at <= 1) box.current?.scrollTo({ top: 0 })
    else box.current?.querySelector('.thumb.on')?.scrollIntoView({ block: 'nearest' })
  }, [at])
  return (
    <div className="shape-list keyed" ref={box}>
      {list.map((x, i) => (
        <button key={i} className={`thumb${x.on ? ' on' : ''}${x.outside ? ' out' : ''}`} aria-pressed={x.on} onClick={x.onPick} onDoubleClick={x.onAdd} aria-label={x.name}>
          <span className="thumb-name mono">{x.name}</span>
          <PianoDiagram chord={x.chord} keys={x.keys} />
        </button>
      ))}
      {!list.length && <p className="empty">None yet.</p>}
    </div>
  )
}
