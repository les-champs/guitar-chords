import { useEffect, useMemo, useState } from 'react'
import { strum } from '../../lib/audio/synth'
import type { QuizMode } from '../../lib/db'
import { makeQuiz } from '../../lib/quiz'
import { pretty } from '../../lib/theory/notes'
import { STANDARD } from '../../lib/theory/tunings'
import { voicingNotes } from '../../lib/theory/voicings'
import { useKeys } from '../../lib/useKeys'
import { ChordDiagram } from '../ChordDiagram'

interface Props {
  mode: QuizMode
  /** The chords to ask about (ones you've learned). */
  items: string[]
  lefty: boolean
  onDone: (correct: number, total: number) => void
  onNext: () => void
}

/** Name the chord from its diagram, or from its sound. */
export function QuizStep({ mode, items, lefty, onDone, onNext }: Props) {
  const quiz = useMemo(() => makeQuiz(items), [items])
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const done = at >= quiz.length
  const q = quiz[at]

  const play = () => q && strum(voicingNotes(q.item.voicing.frets, STANDARD))
  useEffect(() => {
    if (mode === 'sound' && q) {
      const t = setTimeout(play, 250)
      return () => clearTimeout(t)
    }
  }, [at]) // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (choice: string) => {
    if (picked || done) return
    setPicked(choice)
    const right = choice === q.item.name
    const total = score + (right ? 1 : 0)
    if (right) setScore(total)
    if (mode === 'diagram' || !right) play()
    setTimeout(
      () => {
        setPicked(null)
        setAt((n) => n + 1)
        if (at + 1 >= quiz.length) onDone(total, quiz.length)
      },
      right ? 900 : 2000,
    )
  }

  useKeys((k) => {
    if (done) {
      if (k === 'Enter' || k === ' ') onNext()
      else return false
    } else if (['1', '2', '3', '4'].includes(k)) answer(q.choices[Number(k) - 1])
    else if (k === ' ' && mode === 'sound') play()
    else return false
  })

  return (
    <div className="step">
      <div className="lcd stage step-stage">
        <div className="stage-title">
          <span className="lbl-lcd">Name it · {mode === 'sound' ? 'by ear' : 'from the diagram'}</span>
          <span className="lbl-lcd right">{done ? 'done' : `${at + 1} of ${quiz.length}`}</span>
        </div>
        {done ? (
          <div className="quiz-done">
            <div className="mono readout">
              {score}/{quiz.length}
            </div>
            <p>{score === quiz.length ? 'Perfect.' : score >= quiz.length - 1 ? 'Nearly perfect.' : 'Keep at it: these get easier with every session.'}</p>
          </div>
        ) : (
          <div className="quiz">
            {mode === 'diagram' ? (
              <div className="stage-diagram">
                <ChordDiagram chord={q.item.chord} voicing={q.item.voicing} tuning={STANDARD} lefty={lefty} hideNotes={!picked} />
              </div>
            ) : (
              <button className="listen" onClick={play} aria-label="Play the mystery chord again">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle cx="60" cy="60" r="54" />
                  <path d="M48 38 L86 60 L48 82 Z" />
                </svg>
                <span>Play again · space</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div className="keys">
        {done ? (
          <button className="key lamp" onClick={onNext}>
            Next <kbd>↵</kbd>
          </button>
        ) : (
          q.choices.map((c, i) => {
            const state = picked ? (c === q.item.name ? ' right' : c === picked ? ' wrong' : '') : ''
            return (
              <button key={c} className={`key choice${state}`} onClick={() => answer(c)} disabled={!!picked && !state}>
                <span className="mono">{pretty(c)}</span> <kbd>{i + 1}</kbd>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
