import { strum, pick } from '../../lib/audio/synth'
import { pathItem } from '../../lib/path'
import { chordLongName } from '../../lib/theory/chords'
import { pretty } from '../../lib/theory/notes'
import { STANDARD } from '../../lib/theory/tunings'
import { voicingNotes } from '../../lib/theory/voicings'
import { useKeys } from '../../lib/useKeys'
import { directions } from '../../lib/directions'
import { ChordDiagram } from '../ChordDiagram'

interface Props {
  item: string
  lefty: boolean
  onLearned: () => void
  onLater: () => void
}

/** Meet a new chord: the shape, directions, and the sound. */
export function NewStep({ item: key, lefty, onLearned, onLater }: Props) {
  const item = pathItem(key)
  const play = () => item && strum(voicingNotes(item.voicing.frets, STANDARD))
  useKeys((k) => {
    if (k === ' ') play()
    else if (k === 'a' && item) strum(voicingNotes(item.voicing.frets, STANDARD), 'arp')
    else if (k === 'Enter') onLearned()
    else return false
  })
  if (!item) return null
  const notes = voicingNotes(item.voicing.frets, STANDARD)

  return (
    <div className="step">
      <div className="lcd stage step-stage">
        <div className="stage-title">
          <span className="lbl-lcd">New chord</span>
        </div>
        <div className="intro">
          <div className="stage-diagram">
            <ChordDiagram chord={item.chord} voicing={item.voicing} tuning={STANDARD} lefty={lefty} onPluck={(s) => notes[s] != null && pick(notes[s]!, s)} />
          </div>
          <div className="intro-text">
            <h1 className="mono big">{pretty(item.name)}</h1>
            <p className="intro-sub">{chordLongName(item.chord)}</p>
            <ol className="directions">
              {directions(item.voicing.frets, item.voicing.fingers).map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ol>
            <p className="intro-tip">Press each string on its own (click the diagram to hear how it should sound) until none buzz, then strum.</p>
          </div>
        </div>
      </div>
      <div className="keys">
        <button className="key" onClick={play}>
          Hear it <kbd>space</kbd>
        </button>
        <button className="key" onClick={() => strum(notes, 'arp')}>
          One by one <kbd>A</kbd>
        </button>
        <span className="keys-gap" />
        <button className="key" onClick={onLater}>
          Not today
        </button>
        <button className="key lamp" onClick={onLearned}>
          I can play it <kbd>↵</kbd>
        </button>
      </div>
    </div>
  )
}
