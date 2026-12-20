import { chordName, chordPcs, spelledTones, type Chord } from '../lib/theory/chords'
import { isStandard, voicingsFor } from '../lib/theory/library'
import { midiName, pretty } from '../lib/theory/notes'
import { keepSameNotes, openIsChordTone } from '../lib/theory/retuning'
import { MAX_NUDGE, offsetsFrom, retune, STANDARD, TUNINGS, tuningLabel, type Tuning } from '../lib/theory/tunings'
import { assignFingers, difficulty, formatFrets, type Voicing } from '../lib/theory/voicings'
import { difficultyBars } from '../lib/display'
import { ChordDiagram } from './ChordDiagram'

interface Props {
  chord: Chord
  voicing?: Voicing
  tuning: Tuning
  onTuning: (id: string) => void
  onNote: (midi: number) => void
  lefty: boolean
}

const STRING_ORD = ['6th', '5th', '4th', '3rd', '2nd', '1st']

const FINGER_NAMES = ['', 'index', 'middle', 'ring', 'little']

/** Right column: the chord's notes, how the shape is played, and the tuning. */
export function Side({ chord, voicing, tuning, onTuning, onNote, lefty }: Props) {
  const tones = spelledTones(chord)
  // Play each chord tone in the octave above the low E string's root.
  const base = 48 + chord.root
  const bars = voicing ? difficultyBars(voicing.difficulty) : 0
  const used = voicing ? [...new Set(voicing.fingers.filter((f) => f > 0))].sort() : []

  return (
    <div className="side">
      <section className="mod" aria-label="Notes in the chord">
        <div className="lbl">Notes</div>
        <div className="tones">
          {tones.map((t, i) => (
            <button key={t.interval} className={`key tone${t.interval === '1' ? ' root' : ''}`} onClick={() => onNote(base + chord.quality.tones[i][0])} title={`Hear ${t.note}`}>
              <span className="tone-note mono">{pretty(t.note)}</span>
              <span className="tone-int">{t.interval}</span>
            </button>
          ))}
        </div>
      </section>

      {voicing && (
        <section className="mod" aria-label="How to play this shape">
          <div className="lbl">Shape</div>
          <div className="lcd shape-read mono">
            <div className="shape-row">
              {voicing.frets.map((f, s) => (
                <span key={s}>{f < 0 ? '×' : f}</span>
              ))}
            </div>
            <div className="shape-row dim">
              {voicing.fingers.map((f, s) => (
                <span key={s}>{f || '·'}</span>
              ))}
            </div>
          </div>
          <div className="meter" aria-label={`Difficulty ${bars} of 5`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <span key={i} className={i <= bars ? 'lit' : ''} />
            ))}
            <span className="lbl">{['', 'Easy', 'Fairly easy', 'Medium', 'Hard', 'Very hard'][bars]}</span>
          </div>
          <p className="fine">
            {used.length ? `Fingers: ${used.map((f) => FINGER_NAMES[f]).join(', ')}.` : 'No fingers needed.'}
            {voicing.barre && ` Lay your ${FINGER_NAMES[voicing.barre.finger ?? 1]} finger flat across fret ${voicing.barre.fret}.`}
          </p>
        </section>
      )}

      <TuningPanel tuning={tuning} onTuning={onTuning} onNote={onNote} />

      {!isStandard(tuning) && <WhatChanged chord={chord} tuning={tuning} lefty={lefty} />}
    </div>
  )
}

/** The tuning: presets, and each string up or down a semitone. Children go under the presets. */
export function TuningPanel({ tuning, onTuning, onNote, children }: { tuning: Tuning; onTuning: (id: string) => void; onNote: (midi: number) => void; children?: React.ReactNode }) {
  return (
    <section className="mod" aria-label="Tuning">
      <label className="lbl" htmlFor="tuning">
        Tuning
      </label>
      <select id="tuning" className="select" value={TUNINGS.some((t) => t.id === tuning.id) ? tuning.id : 'custom'} onChange={(e) => e.target.value !== 'custom' && onTuning(e.target.value)}>
        {TUNINGS.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name} · {tuningLabel(t.notes)}
          </option>
        ))}
        {!TUNINGS.some((t) => t.id === tuning.id) && <option value="custom">Custom · {tuningLabel(tuning.notes)}</option>}
      </select>
      {children}
      <TuningEditor tuning={tuning} onTuning={onTuning} onNote={onNote} />
    </section>
  )
}

/** Each string with ▲ ▼ to tune it up or down a semitone; the note in between plays it. */
function TuningEditor({ tuning, onTuning, onNote }: { tuning: Tuning; onTuning: (id: string) => void; onNote: (midi: number) => void }) {
  const offsets = offsetsFrom(tuning)
  const names = tuningLabel(tuning.notes).split(' ')
  const nudge = (s: number, d: number) => {
    const next = offsets.map((o, i) => (i === s ? o + d : o))
    onTuning(retune(STANDARD, next).id)
  }
  return (
    <>
      <div className="tune-edit" role="group" aria-label="Tune each string up or down">
        {names.map((name, s) => (
          <div key={s} className="tune-col">
            <button className="key small" disabled={offsets[s] >= MAX_NUDGE.up} onClick={() => nudge(s, 1)} aria-label={`Tune the ${STRING_ORD[s]} string up`}>
              ▲
            </button>
            <button className="key small mono tune-note" onClick={() => onNote(tuning.notes[s])} title={`Hear the ${STRING_ORD[s]} string (${midiName(tuning.notes[s])})`}>
              {pretty(name)}
            </button>
            <button className="key small" disabled={offsets[s] <= MAX_NUDGE.down} onClick={() => nudge(s, -1)} aria-label={`Tune the ${STRING_ORD[s]} string down`}>
              ▼
            </button>
            <span className={`tune-off mono${offsets[s] ? ' moved' : ''}`}>{offsets[s] > 0 ? `+${offsets[s]}` : offsets[s] || '·'}</span>
          </div>
        ))}
      </div>
      <p className="fine">▲ ▼ tune a string a semitone up or down from standard (numbers show how far). Click a note to hear it; the Tuner checks your strings.</p>
    </>
  )
}

/**
 * How a familiar standard-tuning shape changes in this tuning: the frets that
 * keep the same notes, string by string, next to the easiest new shape.
 */
function WhatChanged({ chord, tuning, lefty }: { chord: Chord; tuning: Tuning; lefty: boolean }) {
  const std = voicingsFor(chord, STANDARD, 1)[0]
  if (!std) return null
  const kept = keepSameNotes(std.frets, tuning)
  const hand = assignFingers(kept.frets)
  const keptVoicing: Voicing | null = hand ? { frets: kept.frets, ...hand, difficulty: difficulty(kept.frets, hand, chord, tuning) } : null
  const pcs = chordPcs(chord)
  const best = voicingsFor(chord, tuning, 1)[0]
  return (
    <section className="mod" aria-label="What changed from standard tuning">
      <div className="lbl">What changed</div>
      <p className="fine">
        Your standard {pretty(chordName(chord))} is <span className="mono">{formatFrets(std.frets)}</span>. To keep the same notes:
      </p>
      <ul className="changes-list">
        {kept.changes.length === 0 && <li>Nothing: the strings it uses are tuned as normal.</li>}
        {kept.changes.map((c) => (
          <li key={c.string}>
            {STRING_ORD[c.string]} string is {Math.abs(c.offset)} {c.offset < 0 ? 'down' : 'up'}:{' '}
            {c.lost
              ? openIsChordTone(tuning, c.string, pcs)
                ? 'its open note is still in the chord, so let it ring open.'
                : 'that note is now below the nut. Leave the string out.'
              : c.from === 0
                ? `play fret ${c.to} instead of open.`
                : c.to === 0
                  ? `play it open instead of fret ${c.from}.`
                  : `fret ${c.to} instead of ${c.from}.`}
          </li>
        ))}
      </ul>
      {kept.changes.length > 0 && keptVoicing && (
        <div className="changed-pair">
          <div>
            <ChordDiagram chord={chord} voicing={keptVoicing} tuning={tuning} lefty={lefty} compact />
            <span className="fine">Same notes · <span className="mono">{formatFrets(kept.frets)}</span></span>
          </div>
          {best && formatFrets(best.frets) !== formatFrets(kept.frets) && (
            <div>
              <ChordDiagram chord={chord} voicing={best} tuning={tuning} lefty={lefty} compact />
              <span className="fine">Easiest now · <span className="mono">{formatFrets(best.frets)}</span></span>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
