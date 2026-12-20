import { useEffect, useMemo, useRef, useState } from 'react'
import { chordLongName, parseChord, chordId, type Chord } from '../lib/theory/chords'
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

const norm = (s: string) => s.toLowerCase().replace(/♯/g, '#').replace(/♭/g, 'b').trim()

/** ⌘K or /: type a chord name ("Bm7", "f# minor") or a command. */
export function CommandPalette({ chords, actions, onPick, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLDivElement>(null)

  const items = useMemo<Item[]>(() => {
    const q = norm(query)
    const asChord = (c: LibraryChord): Item => ({ id: c.id, title: pretty(c.name), sub: chordLongName(c.chord), run: () => onPick(c.chord) })
    const out: Item[] = []
    // A typed chord name goes straight to that chord.
    const parsed = q ? parseChord(query) : null
    if (parsed) {
      const hit = chords.find((c) => c.id === chordId(parsed))
      if (hit) out.push(asChord(hit))
    }
    const matched = q
      ? chords.filter((c) => {
          const name = norm(c.name)
          const long = norm(chordLongName(c.chord))
          return (name.startsWith(q) || long.includes(q) || q.split(/\s+/).every((w) => long.includes(w))) && !out.some((o) => o.id === c.id)
        })
      : chords.filter((c) => c.tier === 1)
    out.push(...[...matched].sort((a, b) => a.rank - b.rank).slice(0, 8).map(asChord))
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
