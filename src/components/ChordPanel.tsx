import type { ChordType, Shelved, Song, SongChord } from '../lib/db'
import type { FinderMode, FoundShape, ShapeGroup } from '../lib/finder'
import { asSongChord, shapesFor, type Hand } from '../lib/hand'
import { chordId, chordName, makeChord, type Chord } from '../lib/theory/chords'
import { spellIn, type Key } from '../lib/theory/key'
import { pretty } from '../lib/theory/notes'
import type { Tuning } from '../lib/theory/tunings'
import { useKeys } from '../lib/useKeys'
import { typeUses } from '../lib/userChords'
import { turnsOf, type Keys } from '../lib/piano'
import { PianoList, RootPads, SavedKey, ShapeList, TypeList } from './Finder'
import { Icon } from './ui'

interface Props {
  song: Song
  shelf: Shelved[] | undefined
  chord: Chord
  hand: Hand | null
  /** Pick a root: its chord in the key. */
  onRoot: (chord: Chord) => void
  onShape: (s: FoundShape) => void
  mode: FinderMode
  onMode: (m: FinderMode) => void
  groups: ShapeGroup[]
  tuning: Tuning
  onAdd: (chords: SongChord[]) => void
  /** Swap the selected chord for the one in hand; null when there's nothing to swap. */
  onReplace: (() => void) | null
  replacing: string
  /** The key the roots are laid out in. */
  listKey: Key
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
  /** At the piano: a chord as it sounds (`up`) and as the song keeps it (`down`), and the keys for one after the selected chord. */
  piano: { up: (c: Chord) => Chord; down: (c: Chord) => Chord; keysOf: (c: Chord, inv?: number) => Keys; onTurn: (inv: number) => void } | null
}

const TURNS = ['Root', '1st', '2nd', '3rd']

/** Right panel of a song: a root, a chord on it, and in it goes. Clicking only plays things. */
export function ChordPanel(p: Props) {
  const { song, shelf, chord, hand, tuning, mode, piano } = p
  const up = (c: Chord) => (piano ? piano.up(c) : c)
  const add = (h = hand) => {
    if (h) p.onAdd([asSongChord(h, song.bar)])
  }
  const addUsual = (c: Chord) => {
    const frets = shapesFor(c, tuning, song, shelf)[0]?.frets
    if (frets) add({ chord: c, frets, tuning })
  }

  useKeys((k) => {
    if (k === 'Enter') add()
    else if (k === 'b' && !piano) p.onEdit()
    else if (k === 'f') p.onFav()
    else return false
  })

  /** A chord type of yours, on the root you're on. */
  const typeOn = (t: ChordType) => spellIn(makeChord(chord.root, t.id), p.listKey)
  const more = p.groups.find((g) => g.id === chordId(chord))?.more ?? 0
  /** What the piano shows: the chords on show, or the ways to turn the one in hand. */
  const pianoList = () => {
    if (!piano) return []
    if (mode === 'chord') {
      const now = piano.keysOf(chord, hand?.inv).inv
      return Array.from({ length: turnsOf(chord) }, (_, inv) => {
        const one = { chord: up(chord), name: TURNS[inv], keys: piano.keysOf(chord, inv), on: inv === now, onPick: () => piano.onTurn(inv), onAdd: () => hand && add({ ...hand, inv }) }
        return one
      })
    }
    const shapes = new Map(p.groups.flatMap((g) => g.shapes.map((s) => [chordId(s.chord), { s, outside: g.outside }] as const)).reverse())
    return [...shapes.values()].reverse().map(({ s, outside }) => {
      const on = !!hand && chordId(hand.chord) === chordId(s.chord)
      return {
        chord: up(s.chord),
        name: pretty(chordName(up(s.chord))),
        keys: piano.keysOf(s.chord, on ? hand.inv : undefined),
        on,
        outside,
        onPick: () => p.onShape(s),
        onAdd: () => add({ chord: s.chord, frets: s.voicing.frets, tuning: s.tuning }),
      }
    })
  }
  return (
    <section className="mod panel" aria-label="Add a chord">
      <RootPads songKey={p.listKey} chord={mode === 'saved' ? null : up(chord)} onPick={(c) => p.onRoot(piano ? piano.down(c) : c)} onAdd={(c) => addUsual(piano ? piano.down(c) : c)} />

      <div className="hand-head">
        <button className={`key hand-name${mode === 'chord' ? ' on' : ''}`} aria-pressed={mode === 'chord'} onClick={() => p.onMode(mode === 'chord' ? 'root' : 'chord')} title={piano ? 'All its inversions' : 'All its shapes'}>
          <span className="mono">{pretty(chordName(up(chord)))}</span>
          {!piano && more > 0 && <small>+{more}</small>}
        </button>
        <button className={`key${p.fav ? ' lit' : ''}`} onClick={p.onFav} disabled={!hand} aria-pressed={p.fav} aria-label="Favorite" title="Favorite">
          <Icon name="heart" size={16} fill={p.fav} />
        </button>
        {!piano && (
          <button className="key" onClick={p.onEdit}>
            Edit
          </button>
        )}
        <SavedKey mode={mode} onMode={p.onMode} />
      </div>
      <div className="lcd shape-box">
        {piano ? (
          <PianoList list={pianoList()} />
        ) : (
        <ShapeList
          groups={p.groups}
          mode={mode}
          hand={hand}
          lefty={p.lefty}
          onPick={p.onShape}
          onAdd={(s) => add({ chord: s.chord, frets: s.voicing.frets, tuning: s.tuning })}
          onRemove={p.onRemoveSaved}
        >
          {mode === 'saved' && p.types.length > 0 && (
            <TypeList types={p.types} nameOf={(t) => chordName(typeOn(t))} inUse={(t) => typeUses(t.id, p.songs, shelf) > 0} onPick={(t) => p.onOpenType(typeOn(t))} onRemove={p.onRemoveType} />
          )}
        </ShapeList>
        )}
      </div>

      <div className="commit">
        <button className="key lamp" onClick={() => add()} disabled={!hand}>
          {`Add ${hand ? pretty(chordName(up(hand.chord))) : ''}`}
        </button>
        <button className="key" onClick={() => p.onReplace?.()} disabled={!p.onReplace} title={p.replacing ? `Swap ${pretty(p.replacing)} for this` : undefined}>
          Replace
        </button>
      </div>
    </section>
  )
}
