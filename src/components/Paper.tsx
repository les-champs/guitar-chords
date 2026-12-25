import type { Song, SongChord } from '../lib/db'
import { allChordsOf, barsText, chordOf, songKey, songTitle, songTuning, tuningOf } from '../lib/song'
import { keyLabel } from '../lib/theory/key'
import { voicingFrom } from '../lib/theory/library'
import { pretty } from '../lib/theory/notes'
import { tuningById, tuningTag } from '../lib/theory/tunings'
import { passesOf, sungLines } from '../lib/words'
import { handsOf } from '../lib/piano'
import { ChordDiagram } from './ChordDiagram'
import { PianoDiagram } from './PianoDiagram'

/** The song on paper: the words with their chords, and each shape once at the side. Only shows when printing. */
export function Paper({ song, lefty }: { song: Song; lefty: boolean }) {
  const key = songKey(song)
  const usual = songTuning(song)
  const shapes = [...new Map(allChordsOf(song).map((c): [string, SongChord] => [`${c.name} ${c.frets} ${c.tuning}`, c])).values()]
  const facts = [key && `Key ${pretty(keyLabel(key))}`, song.capo > 0 && `Capo ${song.capo}`, !song.piano && usual && usual !== 'standard' && pretty(tuningTag(tuningById(usual)))]
  return (
    <div className="paper" aria-hidden="true">
      <h1>{songTitle(song)}</h1>
      <p className="paper-facts">{facts.filter(Boolean).join(' · ')}</p>
      {song.piano && shapes.length > 0 && (
        <div className="paper-shapes keyed">
          {handsOf(song).map((h) => (
            <div key={h.name} className="paper-shape">
              <b className="mono">{pretty(h.name)}</b>
              <PianoDiagram chord={h.chord} keys={h.keys} />
            </div>
          ))}
        </div>
      )}
      {!song.piano && shapes.length > 0 && (
        <div className={`paper-shapes${shapes.length > 8 ? ' many' : ''}`}>
          {shapes.map((c, i) => (
            <div key={i} className="paper-shape">
              <b className="mono">{pretty(c.name)}</b>
              <ChordDiagram chord={chordOf(c)} voicing={voicingFrom(c.frets)} tuning={tuningOf(c)} lefty={lefty} compact />
              {c.tuning !== usual && <small>{pretty(tuningTag(tuningOf(c)) || 'Standard')}</small>}
            </div>
          ))}
        </div>
      )}
      {song.sections
        .filter((x) => x.chords.length || x.lyrics?.trim())
        .map((x) => {
          const sung = !!x.lyrics?.trim()
          const times = x.repeat ?? 1
          // Words for every time through are written out already.
          const again = times > 1 && !(sung && x.chords.length && passesOf(x, song.bar) === times)
          return (
            <section key={x.id}>
              <h2>
                {x.name}
                {again && ` ×${times}`}
              </h2>
              {sung ? (
                sungLines(x, song.bar).map((words, l) => (
                  <div key={l} className={`paper-line${words.some((w) => w.chords.length) ? ' sung' : ''}`}>
                    {words.map((w, k) => (
                      <span key={k} className={`paper-word${w.chords.length > 1 || (w.chords.length && words[k + 1]?.chords.length) ? ' room' : ''}`}>
                        <b className="mono">{pretty(w.chords.join(' '))}</b>
                        {w.text}
                      </span>
                    ))}
                  </div>
                ))
              ) : (
                <div className="paper-bars mono">{pretty(barsText(x.chords, song.bar))}</div>
              )}
            </section>
          )
        })}
      {song.note.trim() && <p className="paper-note">{song.note.trim()}</p>}
    </div>
  )
}
