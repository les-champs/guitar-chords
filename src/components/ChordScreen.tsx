import { chordLongName, chordName, type Chord } from '../lib/theory/chords'
import { pretty } from '../lib/theory/notes'
import type { Tuning } from '../lib/theory/tunings'
import type { Voicing } from '../lib/theory/voicings'
import { shapeTag, shortShape } from '../lib/display'
import { ChordDiagram } from './ChordDiagram'
import { Fretboard } from './Fretboard'
import { SaveKey } from './SaveKey'

interface Props {
  chord: Chord
  voicings: Voicing[]
  shape: number
  onShape: (i: number) => void
  tuning: Tuning
  lefty: boolean
  neck: boolean
  intervals: boolean
  onToggleNeck: () => void
  onToggleIntervals: () => void
  /** Whether this shape is in your notebook; Save adds it or takes it out. */
  saved: boolean
  onSave: () => void
  /** Whether this shape is one of your favorites; F adds it or takes it out. */
  fav: boolean
  onFav: () => void
  onStrum: (how: 'down' | 'up' | 'arp') => void
  onPluck: (string: number, fret?: number) => void
  /** Bring this shape into the builder to change it. */
  onBuild: () => void
}

/** The middle panel: the chord, big, on the green screen, with its other shapes and the whole neck. */
export function ChordScreen(p: Props) {
  const v = p.voicings[p.shape]
  return (
    <section className="mod screen" aria-label="Chord">
      <div className="mod-head">
        <span className="lbl">Library</span>
        <span className="head-right">
          <span className="lbl mono">
            shape {p.shape + 1} of {p.voicings.length}
          </span>
          <button className="key small" onClick={p.onBuild} disabled={!v} title="Bring this shape into the builder to change it">
            Edit in builder <kbd>B</kbd>
          </button>
          <button
            className={`key small fav-key${p.fav ? ' on' : ''}`}
            aria-pressed={p.fav}
            onClick={p.onFav}
            disabled={!v}
            title={p.fav ? 'In your favorites (Chords › Favorites). Click to take it out.' : 'Keep this shape in Chords › Favorites'}
          >
            {p.fav ? '♥ Favorite' : '♡ Favorite'} <kbd>F</kbd>
          </button>
        </span>
      </div>

      <div className="lcd stage">
        <div className="stage-title">
          <h1 className="mono">{pretty(chordName(p.chord))}</h1>
          <div className="stage-sub">
            <span>{pretty(chordLongName(p.chord))}</span>
            {v && (
              <span className="tags">
                <span className="tag">{shapeTag(v)}</span>
                <span className="tag">{v.curated ? 'Chart shape' : v.mine ? 'Your shape' : `Worked out for ${p.tuning.name.toLowerCase()}`}</span>
              </span>
            )}
          </div>
        </div>

        {v ? (
          <div className="stage-main">
            <div className="stage-diagram">
              <ChordDiagram chord={p.chord} voicing={v} tuning={p.tuning} lefty={p.lefty} intervals={p.intervals} onPluck={(s) => p.onPluck(s)} />
            </div>
            <div className="shapes" role="listbox" aria-label="Other shapes for this chord">
              {p.voicings.map((sv, i) => (
                <button
                  key={sv.frets.join(',')}
                  role="option"
                  aria-selected={i === p.shape}
                  className={`thumb${i === p.shape ? ' on' : ''}`}
                  onClick={() => p.onShape(i)}
                  title={sv.frets.map((f) => (f < 0 ? 'x' : f)).join(' ')}
                >
                  <ChordDiagram chord={p.chord} voicing={sv} tuning={p.tuning} lefty={p.lefty} compact />
                  <span className="mono">{shortShape(sv)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="empty">No playable shape found for this chord in this tuning.</p>
        )}

        {v && <Fretboard chord={p.chord} voicing={v} tuning={p.tuning} lefty={p.lefty} showAll={p.neck} onPluck={(s, f) => p.onPluck(s, f)} />}
      </div>

      <div className="keys">
        <button className="key lamp" onClick={() => p.onStrum('down')} disabled={!v}>
          Hear it <kbd>space</kbd>
        </button>
        <button className="key" onClick={() => p.onStrum('up')} disabled={!v}>
          Up-strum <kbd>U</kbd>
        </button>
        <button className="key" onClick={() => p.onStrum('arp')} disabled={!v}>
          One by one <kbd>A</kbd>
        </button>
        <span className="keys-gap" />
        <button className="key" aria-label="Previous shape" onClick={() => p.onShape(p.shape - 1)} disabled={p.shape === 0}>
          ◀ <kbd>←</kbd>
        </button>
        <button className="key" aria-label="Next shape" onClick={() => p.onShape(p.shape + 1)} disabled={p.shape >= p.voicings.length - 1}>
          <kbd>→</kbd> ▶
        </button>
        <button className={`key${p.intervals ? ' on' : ''}`} aria-pressed={p.intervals} onClick={p.onToggleIntervals}>
          1 3 5 <kbd>I</kbd>
        </button>
        <button className={`key${p.neck ? ' on' : ''}`} aria-pressed={p.neck} onClick={p.onToggleNeck}>
          All notes <kbd>N</kbd>
        </button>
        <SaveKey saved={p.saved} onSave={p.onSave} disabled={!v} />
      </div>
    </section>
  )
}

