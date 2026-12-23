import { useMemo, useRef, useState } from 'react'
import type { ChordType, Shelved, Song, SongChord } from '../lib/db'
import type { FinderMode, FoundShape, ShapeGroup } from '../lib/finder'
import { asSongChord, hear, shapesFor, type Hand } from '../lib/hand'
import { chordId, chordName, makeChord, parseChord, type Chord } from '../lib/theory/chords'
import { spellIn, type Key } from '../lib/theory/key'
import { voicingFrom } from '../lib/theory/library'
import { pretty } from '../lib/theory/notes'
import { parseChordList } from '../lib/theory/progressions'
import type { Tuning } from '../lib/theory/tunings'
import { useKeys } from '../lib/useKeys'
import { typeUses } from '../lib/userChords'
import { KeySelect, RootPads, SavedKey, ShapeList, TunerKey, TuningSelect, TypeList } from './Finder'
import { Icon } from './ui'

interface Props {
  song: Song
  shelf: Shelved[] | undefined
  chord: Chord
  hand: Hand | null
  /** Pick a chord up without a sound (while typing), in its usual shape. */
  onType: (chord: Chord) => void
  /** Pick a root: its chord in the key. */
  onRoot: (chord: Chord) => void
  onShape: (s: FoundShape) => void
  mode: FinderMode
  onMode: (m: FinderMode) => void
  groups: ShapeGroup[]
  /** The next or previous shape on show. */
  onStep: (dir: 1 | -1) => void
  tuning: Tuning
  onTuning: (id: string) => void
  onTuner: () => void
  onAdd: (chords: SongChord[]) => void
  /** Swap the selected chord for the one in hand; null when there's nothing to swap. */
  onReplace: (() => void) | null
  replacing: string
  /** The song's key (null: no chords to tell by yet), and the one the roots are laid out in. */
  songKey: Key | null
  listKey: Key
  onKey: (key: Key | undefined) => void
  /** Open the shape in hand in the editor. */
  onEdit: () => void
  fav: boolean
  onFav: () => void
  onRemoveSaved: (s: Shelved) => void
  /** Chord types of your own, under Saved. */
  types: ChordType[]
  songs: Song[]
  onOpenType: (c: Chord) => void
  onRemoveType: (t: ChordType) => void
  lefty: boolean
}

/** Right panel of a song: a root, a chord on it, and in it goes. Clicking only plays things. */
export function ChordPanel(p: Props) {
  const { song, shelf, chord, hand, tuning, songKey: key, mode } = p
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)

  // Several chords typed in a row ("Am F C G") go in together, each in its usual shape.
  const typed = useMemo(() => parseChordList(text), [text])
  const many = useMemo(
    () =>
      typed?.flatMap((c): Hand[] => {
        const spelled = spellIn(c, key)
        const frets = shapesFor(spelled, tuning, song, shelf)[0]?.frets
        return frets ? [{ chord: spelled, frets, tuning }] : []
      }),
    [typed, key, tuning, song, shelf],
  )
  const bad = text.trim() !== '' && !typed && !parseChord(text)

  /** Picking anything by hand clears what you were typing. */
  const cleared =
    <T,>(f: (x: T) => void) =>
    (x: T) => {
      setText('')
      f(x)
    }
  const add = (h = hand) => {
    if (bad) return
    if (many) {
      p.onAdd(many.map((x) => asSongChord(x, song.bar)))
      const last = many.at(-1)
      if (last) p.onType(last.chord)
    } else if (h) p.onAdd([asSongChord(h, song.bar)])
    setText('')
  }
  const addUsual = (c: Chord) => {
    const frets = shapesFor(c, tuning, song, shelf)[0]?.frets
    if (frets) add({ chord: c, frets, tuning })
  }

  useKeys((k) => {
    if (k === 'Enter') add()
    else if (k === 'a') input.current?.focus()
    else if (k === 'b') p.onEdit()
    else if (k === 'f') p.onFav()
    else return false
  })

  /** A chord type of yours, on the root you're on. */
  const typeOn = (t: ChordType) => spellIn(makeChord(chord.root, t.id), p.listKey)
  const more = p.groups.find((g) => g.id === chordId(chord))?.more ?? 0
  const shown: ShapeGroup[] = many ? [{ id: 'typed', shapes: many.map((h) => ({ chord: h.chord, tuning: h.tuning, voicing: voicingFrom(h.frets) })), more: 0 }] : p.groups
  return (
    <section className="mod panel" aria-label="Add a chord">
      <div className="source-head">
        <label className="lcd entry" aria-invalid={bad}>
          <span className="prompt">›</span>
          <input
            ref={input}
            className="mono"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              const c = parseChord(e.target.value)
              if (c) p.onType(spellIn(c, key))
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') add()
              else if (e.key === 'ArrowDown' && !many) p.onStep(1)
              else if (e.key === 'ArrowUp' && !many) p.onStep(-1)
              else if (e.key === 'Escape') {
                setText('')
                input.current?.blur()
              } else return
              e.preventDefault()
            }}
            placeholder="Am7 or Am F C G"
            aria-label="Type a chord, or several"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
          />
          <kbd>A</kbd>
        </label>
        <SavedKey mode={mode} onMode={cleared(p.onMode)} />
      </div>
      <div className="source-head">
        <KeySelect songKey={key} set={!!song.key} onKey={p.onKey} />
        <TuningSelect tuning={tuning} onTuning={p.onTuning} />
        <TunerKey onClick={p.onTuner} />
      </div>
      <RootPads songKey={p.listKey} chord={mode === 'saved' ? null : chord} onPick={cleared(p.onRoot)} onAdd={addUsual} />

      <div className="hand-head">
        <button className={`key hand-name${mode === 'chord' ? ' on' : ''}`} aria-pressed={mode === 'chord'} onClick={() => cleared(p.onMode)(mode === 'chord' ? 'root' : 'chord')} title="All its shapes">
          <span className="mono">{pretty(chordName(chord))}</span>
          {more > 0 && <small>+{more}</small>} <kbd>E</kbd>
        </button>
        <button className={`key${p.fav ? ' lit' : ''}`} onClick={p.onFav} disabled={!hand} aria-pressed={p.fav} aria-label="Favorite" title="Favorite">
          <Icon name="heart" size={16} fill={p.fav} /> <kbd>F</kbd>
        </button>
        <button className="key" onClick={p.onEdit}>
          Edit <kbd>B</kbd>
        </button>
      </div>
      <div className="lcd shape-box">
        <ShapeList
          key={many ? 'typed' : 'found'}
          groups={shown}
          mode={many ? 'chord' : mode}
          named={!!many}
          hand={many ? null : hand}
          lefty={p.lefty}
          onPick={(s) => (many ? hear(s.voicing.frets, s.tuning, song.capo) : p.onShape(s))}
          onAdd={(s) => !many && add({ chord: s.chord, frets: s.voicing.frets, tuning: s.tuning })}
          onRemove={p.onRemoveSaved}
        >
          {mode === 'saved' && !many && p.types.length > 0 && (
            <TypeList types={p.types} nameOf={(t) => chordName(typeOn(t))} inUse={(t) => typeUses(t.id, p.songs, shelf) > 0} onPick={(t) => p.onOpenType(typeOn(t))} onRemove={p.onRemoveType} />
          )}
        </ShapeList>
      </div>

      <div className="commit">
        <button className="key lamp" onClick={() => add()} disabled={bad || (many ? !many.length : !hand)}>
          {many ? `Add ${many.length} chords` : `Add ${hand ? pretty(chordName(hand.chord)) : ''}`} <kbd>↵</kbd>
        </button>
        <button className="key" onClick={() => p.onReplace?.()} disabled={!p.onReplace || !!many || bad} title={p.replacing ? `Swap ${pretty(p.replacing)} for this` : undefined}>
          Replace <kbd>R</kbd>
        </button>
      </div>
    </section>
  )
}
