import { useEffect, useRef } from 'react'
import type { ChordType, Shelved } from '../lib/db'
import { shelfSub, shelfTitle } from '../lib/shelf'
import { GROUPS, makeChord, chordId, chordName, chordFromId, chordLongName, QUALITIES, type Chord } from '../lib/theory/chords'
import type { LibraryChord } from '../lib/theory/library'
import { pretty } from '../lib/theory/notes'
import { scrollToCurrent, type LibraryMode } from '../lib/display'

interface Props {
  mode: LibraryMode
  onMode: (m: LibraryMode) => void
  useful: LibraryChord[]
  current: Chord
  onPick: (id: string) => void
  /** The shape on screen and its tuning, to mark it in Favorites and Custom. */
  frets?: number[]
  tuning: string
  shelf: Shelved[] | undefined
  types: ChordType[]
  onOpenShape: (s: Shelved) => void
  onRemoveShape: (s: Shelved) => void
}

const MODES: { id: LibraryMode; label: string }[] = [
  { id: 'useful', label: 'Useful' },
  { id: 'all', label: 'All' },
  { id: 'favs', label: 'Favorites' },
  { id: 'custom', label: 'Custom' },
]

const TIERS = [
  { tier: 1, label: 'Start here' },
  { tier: 2, label: 'Next: barres and colours' },
  { tier: 3, label: 'More keys' },
]
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

/** Library list (left panel): the most useful chords in learning order, every chord by root and type, or the shapes you kept. */
export function Library({ mode, onMode, useful, current, onPick, frets, tuning, shelf, types, onOpenShape, onRemoveShape }: Props) {
  const list = useRef<HTMLDivElement>(null)
  const currentId = chordId(current)
  const fretsKey = frets?.join()
  useEffect(() => scrollToCurrent(list.current), [currentId, mode, fretsKey])
  const favs = (shelf ?? []).filter((s) => s.kind === 'fav')
  const customs = (shelf ?? []).filter((s) => s.kind === 'custom')
  const isCurrent = (s: Shelved) => s.chord === currentId && s.tuning === tuning && s.frets.join() === fretsKey

  return (
    <>
      <div className="mod-head">
        <span className="lbl">Chords</span>
        {(mode === 'favs' || mode === 'custom') && <span className="lbl mono">{(mode === 'favs' ? favs : customs).length || ''}</span>}
      </div>
      <div className="seg small lib-modes" role="tablist" aria-label="Which chords to list">
        {MODES.map((m) => (
          <button key={m.id} role="tab" aria-selected={mode === m.id} onClick={() => onMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'all' && (
        <div className="roots" role="group" aria-label="Root note">
          {ROOTS.map((r, pc) => (
            <button
              key={r}
              className={`key small${current.root === pc ? ' on' : ''}`}
              aria-pressed={current.root === pc}
              onClick={() => onPick(chordId(makeChord(pc, current.quality.id)))}
            >
              {pretty(r)}
            </button>
          ))}
        </div>
      )}

      <div className="list" ref={list}>
        {mode === 'favs' ? (
          favs.length ? (
            <div className="list-group">
              {favs.map((s) => (
                <ShelfRow key={s.id} item={s} current={isCurrent(s)} onOpen={onOpenShape} onRemove={onRemoveShape} what="favorites" />
              ))}
            </div>
          ) : (
            <div className="note-empty">
              <p className="fine">Your favorite chord shapes, all in one place.</p>
              <p className="fine">
                Press <kbd>F</kbd> (or ♡ Favorite) on any shape in Chords to keep it here: that exact shape, in the tuning you're in.
              </p>
            </div>
          )
        ) : mode === 'custom' ? (
          <>
            {customs.length ? (
              <div className="list-group">
                <div className="lbl">Your shapes</div>
                {customs.map((s) => (
                  <ShelfRow key={s.id} item={s} current={isCurrent(s)} onOpen={onOpenShape} onRemove={onRemoveShape} what="custom shapes" />
                ))}
              </div>
            ) : (
              <div className="note-empty">
                <p className="fine">Shapes you make in the builder go here.</p>
                <p className="fine">
                  Click a shape together in Build, then press <kbd>S</kbd> (or ☆ Save). It also joins that chord's shapes, so you'll find it when you flick through them.
                </p>
              </div>
            )}
            {types.length > 0 && (
              <div className="list-group">
                <div className="lbl">Your chord types</div>
                {[...types]
                  .sort((a, b) => a.createdAt - b.createdAt)
                  .map((t) => {
                    const id = chordId(makeChord(current.quality.id === t.id ? current.root : 0, t.id))
                    return (
                      <button key={t.id} className="row" aria-current={id === currentId} onClick={() => onPick(id)}>
                        <span className="row-name">{pretty(chordName(chordFromId(id)!))}</span>
                        <span className="row-sub">{t.name}</span>
                      </button>
                    )
                  })}
              </div>
            )}
          </>
        ) : mode === 'useful'
          ? TIERS.map(({ tier, label }) => (
              <div key={tier} className="list-group">
                <div className="lbl">{label}</div>
                {useful
                  .filter((c) => c.tier === tier)
                  .map((c) => (
                    <button key={c.id} className="row" aria-current={c.id === currentId} onClick={() => onPick(c.id)}>
                      <span className="row-name">{pretty(c.name)}</span>
                      <span className="row-sub">{c.chord.quality.name}</span>
                    </button>
                  ))}
              </div>
            ))
          : GROUPS.filter((g) => QUALITIES.some((q) => q.group === g.id)).map((g) => (
              <div key={g.id} className="list-group">
                <div className="lbl">{g.label}</div>
                {QUALITIES.filter((q) => q.group === g.id).map((q) => {
                  const c = makeChord(current.root, q.id)
                  const id = chordId(c)
                  return (
                    <button key={id} className="row" aria-current={id === currentId} onClick={() => onPick(id)}>
                      <span className="row-name">{pretty(chordName(c))}</span>
                      <span className="row-sub">{q.name}</span>
                    </button>
                  )
                })}
              </div>
            ))}
      </div>
    </>
  )
}

/** A kept shape: opens it in Chords; × takes it off the list. */
function ShelfRow({ item, current, onOpen, onRemove, what }: { item: Shelved; current: boolean; onOpen: (s: Shelved) => void; onRemove: (s: Shelved) => void; what: string }) {
  const chord = chordFromId(item.chord)
  return (
    <div className="build-type-row">
      <button className="row prog-row shelf-row" aria-current={current} onClick={() => onOpen(item)} title={chord ? pretty(chordLongName(chord)) : undefined}>
        <span className="prog-row-name">{pretty(shelfTitle(item))}</span>
        <span className="row-sub mono">{shelfSub(item)}</span>
      </button>
      <button className="key small" onClick={() => onRemove(item)} aria-label={`Remove ${shelfTitle(item)} from your ${what}`} title={`Remove from your ${what}`}>
        ×
      </button>
    </div>
  )
}
