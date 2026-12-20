import { useState } from 'react'
import { strum } from '../../lib/audio/synth'
import { pathItem } from '../../lib/path'
import type { ReviewGrade } from '../../lib/srs'
import { chordLongName } from '../../lib/theory/chords'
import { pretty } from '../../lib/theory/notes'
import { STANDARD } from '../../lib/theory/tunings'
import { voicingNotes } from '../../lib/theory/voicings'
import { useKeys } from '../../lib/useKeys'
import { ChordDiagram } from '../ChordDiagram'

interface Props {
  items: string[]
  /** Which one you're on. */
  at: number
  lefty: boolean
  onGrade: (key: string, grade: ReviewGrade) => void
}

const GRADES: { grade: ReviewGrade; label: string; hint: string }[] = [
  { grade: 'missed', label: 'Missed', hint: "Couldn't find it" },
  { grade: 'shaky', label: 'Shaky', hint: 'Slow, or a string buzzed' },
  { grade: 'good', label: 'Got it', hint: 'Clean, with a little thought' },
  { grade: 'easy', label: 'Easy', hint: 'Straight away' },
]

/** Play the chord from its name alone, then check yourself against the diagram. */
export function ReviewStep({ items, at, lefty, onGrade }: Props) {
  const [shown, setShown] = useState(false)
  const item = pathItem(items[at])

  const reveal = () => {
    if (!item) return
    setShown(true)
    strum(voicingNotes(item.voicing.frets, STANDARD))
  }
  const grade = (g: ReviewGrade) => {
    if (!item || !shown) return
    setShown(false)
    onGrade(item.key, g)
  }

  useKeys((k) => {
    if (!shown && (k === ' ' || k === 'Enter')) reveal()
    else if (shown && k === ' ') strum(voicingNotes(item!.voicing.frets, STANDARD))
    else if (shown && ['1', '2', '3', '4'].includes(k)) grade(GRADES[Number(k) - 1].grade)
    else return false
  })

  if (!item) return null
  return (
    <div className="step">
      <div className="lcd stage step-stage">
        <div className="stage-title">
          <span className="lbl-lcd">
            Review · {at + 1} of {items.length}
          </span>
        </div>
        <div className={`review${shown ? ' shown' : ''}`}>
          <div className="review-name">
            <h1 className="mono big">{pretty(item.name)}</h1>
            <p>{shown ? 'Did your fingers match?' : `Form ${chordLongName(item.chord)} on your guitar and strum it. Then check.`}</p>
          </div>
          {shown && (
            <div className="stage-diagram">
              <ChordDiagram chord={item.chord} voicing={item.voicing} tuning={STANDARD} lefty={lefty} />
            </div>
          )}
        </div>
      </div>
      <div className="keys">
        {!shown ? (
          <button className="key lamp" onClick={reveal}>
            Check <kbd>space</kbd>
          </button>
        ) : (
          GRADES.map((g, i) => (
            <button key={g.grade} className={`key grade${g.grade === 'good' ? ' lamp' : ''}`} onClick={() => grade(g.grade)} title={g.hint}>
              {g.label} <kbd>{i + 1}</kbd>
            </button>
          ))
        )}
        {shown && <span className="fine keys-note">Space plays it again.</span>}
      </div>
    </div>
  )
}
