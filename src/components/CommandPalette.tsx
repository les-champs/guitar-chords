import { useEffect, useMemo, useRef, useState } from 'react'
import { norm, searchChords } from '../lib/chordSearch'
import { chordLongName, type Chord } from '../lib/theory/chords'
import type { LibraryChord } from '../lib/theory/library'
import { pretty } from '../lib/theory/notes'

export interface Action {
  id: string
  title: string
  keys?: string
  words?: string
  run: () => void
}

interface Props {
  chords: LibraryChord[]
  actions: Action[]
  onPick: (chord: Chord) => void
  onClose: () => void
}

interface Item {
  id: string
  title: string
  sub?: string
  keys?: string
  run: () => void
}

/** ⌘K or /: type a chord name ("Bm7", "f# minor") or a command. */
export function CommandPalette({ chords, actions, onPick, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLDivElement>(null)

  const items = useMemo<Item[]>(() => {
    const q = norm(query)
    const asChord = (c: LibraryChord): Item => ({ id: c.id, title: pretty(c.name), sub: chordLongName(c.chord), run: () => onPick(c.chord) })
    const out: Item[] = (q ? searchChords(query, chords) : chords.filter((c) => c.tier === 1).slice(0, 8)).map(asChord)
    const acts = actions.filter((a) => !q || norm(`${a.title} ${a.words ?? ''}`).includes(q)).map((a) => ({ id: a.id, title: a.title, keys: a.keys, run: a.run }))
    return [...out, ...acts]
  }, [query, chords, actions, onPick])

  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const run = (item?: Item) => {
    if (!item) return
    onClose()
    item.run()
  }

  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette mod" role="dialog" aria-modal="true" aria-label="Search chords and commands">
        <div className="lcd palette-input">
          <span className="prompt">›</span>
          <input
            autoFocus
            className="mono"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            placeholder="Type a chord (Bm7, F# minor) or a command"
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={items[active] ? `pal-${items[active].id}` : undefined}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') setActive((a) => Math.min(items.length - 1, a + 1))
              else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
              else if (e.key === 'Enter') run(items[active])
              else if (e.key === 'Escape') onClose()
              else return
              e.preventDefault()
            }}
          />
        </div>
        <div className="palette-list" id="palette-list" role="listbox" ref={list}>
          {items.length === 0 && <p className="fine">Nothing matches “{query}”.</p>}
          {items.map((item, i) => (
            <button
              key={item.id}
              id={`pal-${item.id}`}
              role="option"
              aria-selected={i === active}
              data-active={i === active}
              className={`row${i === active ? ' active' : ''}`}
              onPointerMove={() => setActive(i)}
              onClick={() => run(item)}
            >
              <span className="row-name">{item.title}</span>
              {item.sub && <span className="row-sub">{item.sub}</span>}
              {item.keys && <kbd>{item.keys}</kbd>}
            </button>
          ))}
        </div>
        <div className="palette-foot fine">
          <span>↑↓ choose</span>
          <span>↵ open</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  )
}
