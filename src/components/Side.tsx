import { spelledTones, type Chord } from '../lib/theory/chords'
import { pretty } from '../lib/theory/notes'
import { TUNINGS, tuningLabel, type Tuning } from '../lib/theory/tunings'
import type { Voicing } from '../lib/theory/voicings'
import { difficultyBars } from '../lib/display'

interface Props {
  chord: Chord
  voicing?: Voicing
  tuning: Tuning
  onTuning: (id: string) => void
  onNote: (midi: number) => void
}

const FINGER_NAMES = ['', 'index', 'middle', 'ring', 'little']

/** Right column: the chord's notes, how the shape is played, and the tuning. */
export function Side({ chord, voicing, tuning, onTuning, onNote }: Props) {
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

      <section className="mod" aria-label="Tuning">
        <label className="lbl" htmlFor="tuning">
          Tuning
        </label>
        <select id="tuning" className="select" value={TUNINGS.some((t) => t.id === tuning.id) ? tuning.id : ''} onChange={(e) => onTuning(e.target.value)}>
          {TUNINGS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · {tuningLabel(t.notes)}
            </option>
          ))}
        </select>
        <div className="strings" role="group" aria-label="Open strings: click to hear each one">
          {tuningLabel(tuning.notes)
            .split(' ')
            .map((name, s) => (
              <button key={s} className="key small mono" onClick={() => onNote(tuning.notes[s])} title="Hear this open string">
                {pretty(name)}
              </button>
            ))}
        </div>
        <p className="fine">Click a string to hear its note, to tune by ear.</p>
      </section>
    </div>
  )
}
