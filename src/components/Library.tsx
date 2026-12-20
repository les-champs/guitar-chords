import { useEffect, useRef } from 'react'
import { GROUPS, makeChord, chordId, chordName, QUALITIES, type Chord } from '../lib/theory/chords'
import type { LibraryChord } from '../lib/theory/library'
import { pretty } from '../lib/theory/notes'
import type { LibraryMode } from '../lib/display'

interface Props {
  mode: LibraryMode
  onMode: (m: LibraryMode) => void
  useful: LibraryChord[]
  current: Chord
  onPick: (id: string) => void
}

const TIERS = [
  { tier: 1, label: 'Start here' },
  { tier: 2, label: 'Next: barres and colours' },
  { tier: 3, label: 'More keys' },
]
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

/** Left panel: the most useful chords in learning order, or every chord by root and type. */
export function Library({ mode, onMode, useful, current, onPick }: Props) {
  const list = useRef<HTMLDivElement>(null)
  const currentId = chordId(current)
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [currentId, mode])

  return (
    <section className="mod library" aria-label="Chord library">
      <div className="mod-head">
        <span className="brand">Fret</span>
        <div className="seg" role="tablist" aria-label="Which chords to list">
          <button role="tab" aria-selected={mode === 'useful'} onClick={() => onMode('useful')}>
            Useful
          </button>
          <button role="tab" aria-selected={mode === 'all'} onClick={() => onMode('all')}>
            All
          </button>
        </div>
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
        {mode === 'useful'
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
          : GROUPS.map((g) => (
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
    </section>
  )
}
