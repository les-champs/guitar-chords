import { useState } from 'react'
import { introduce, recordChanges, recordPlay, recordQuiz, recordRun, review, type SessionRecord } from '../../lib/db'
import { pairKey, pairName, PATH_ITEMS, pathItem } from '../../lib/path'
import { shuffle as quizShuffle } from '../../lib/quiz'
import { canUnlock, learned, nextItem, pickPair, playItems, stepLabel, type Step } from '../../lib/session'
import { pretty } from '../../lib/theory/notes'
import { advanceSession, setSessionSub, type Data } from '../../lib/useData'
import { ChangesStep } from './ChangesStep'
import { NewStep } from './NewStep'
import { PlayStep } from './PlayStep'
import { RunStep } from './RunStep'
import { runKey } from '../../lib/stats'
import { QuizStep } from './QuizStep'
import { ReviewStep } from './ReviewStep'

interface StepProps {
  step: Step
  sub: number
  data: Data
  lefty: boolean
  micOn: boolean
  onSub: (sub: number) => void
  onNext: () => void
}

/** Shows one step and saves what you do in it. */
function StepView({ step, sub, data, lefty, micOn, onSub, onNext }: StepProps) {
  if (step.kind === 'review')
    return (
      <ReviewStep
        items={step.items}
        at={Math.min(sub, step.items.length - 1)}
        lefty={lefty}
        onGrade={async (key, grade) => {
          await review(key, grade)
          if (sub + 1 < step.items.length) onSub(sub + 1)
          else onNext()
        }}
      />
    )
  if (step.kind === 'new')
    return (
      <NewStep
        item={step.item}
        lefty={lefty}
        onLearned={async () => {
          await introduce(step.item)
          onNext()
        }}
        onLater={onNext}
      />
    )
  if (step.kind === 'changes') {
    const u = canUnlock({ known: data.progress, pairBest: data.pairBest, introducedToday: data.introducedToday })
    return (
      <ChangesStep
        pair={step.pair}
        best={data.pairBest.get(step.pair) ?? 0}
        target={u.pair === step.pair ? u.target : undefined}
        lefty={lefty}
        micOn={micOn}
        onResult={(count, bpm, mic) => void recordChanges(step.pair, count, bpm, mic)}
        onNext={onNext}
      />
    )
  }
  if (step.kind === 'run')
    return <RunStep prog={step.prog} keyPc={step.key} capo={0} bpm={step.bpm} best={data.runBest.get(runKey(step.prog, step.key))} lefty={lefty} micOn={micOn} onDone={(r) => void recordRun(r)} onNext={onNext} />
  if (step.kind === 'play') return <PlayStep items={step.items} lefty={lefty} onDone={(c, t, ms) => void recordPlay(c, t, ms)} onNext={onNext} />
  return <QuizStep mode={step.mode} items={step.items} lefty={lefty} onDone={(c, t) => void recordQuiz(step.mode, c, t)} onNext={onNext} />
}

interface SessionProps {
  record: SessionRecord
  data: Data
  lefty: boolean
  micOn: boolean
  onLibrary: () => void
}

/** Today's session, one step at a time; a summary when it's done. */
export function SessionView({ record, data, lefty, micOn, onLibrary }: SessionProps) {
  const [extra, setExtra] = useState(false)
  const step = record.steps[record.index]
  if (!step) {
    if (extra) return <PracticeView data={data} lefty={lefty} micOn={micOn} onBack={() => setExtra(false)} />
    return <DoneView record={record} data={data} onPractice={() => setExtra(true)} onLibrary={onLibrary} />
  }
  return (
    <section className="mod screen" aria-label="Today's session">
      <div className="mod-head">
        <span className="lbl">
          Today · step {record.index + 1} of {record.steps.length}
        </span>
        <span className="lbl mono">{stepLabel(step).what.toLowerCase()}</span>
      </div>
      <StepView
        key={`${record.index}-${record.sub}`}
        step={step}
        sub={record.sub}
        data={data}
        lefty={lefty}
        micOn={micOn}
        onSub={(s) => void setSessionSub(record.day, s)}
        onNext={() => void advanceSession(record.day)}
      />
    </section>
  )
}

function DoneView({ record, data, onPractice, onLibrary }: { record: SessionRecord; data: Data; onPractice: () => void; onLibrary: () => void }) {
  const u = canUnlock({ known: data.progress, pairBest: data.pairBest, introducedToday: data.introducedToday })
  const next = nextItem(data.progress)
  return (
    <section className="mod screen" aria-label="Session done">
      <div className="mod-head">
        <span className="lbl">Today</span>
        <span className="lbl mono">done</span>
      </div>
      <div className="lcd stage step-stage done">
        <div className="done-main">
          <div className="lbl-lcd">{record.steps.length ? 'Session done' : 'Nothing planned today'}</div>
          <div className="mono readout">{data.streak}</div>
          <p>day streak · {learned(data.progress).length} chords learned</p>
          {next && <p className="done-next">{u.ok ? `${next.name} is ready to learn: it'll be in tomorrow's session, or learn it now in practice.` : u.reason}</p>}
        </div>
      </div>
      <div className="keys">
        <button className="key lamp" onClick={onPractice}>
          Practise more
        </button>
        <button className="key" onClick={onLibrary}>
          Browse the library
        </button>
      </div>
    </section>
  )
}

type Drill = { step: Step; sub: number } | null

/** Free practice: pick any drill. Results still count toward your progress. */
export function PracticeView({ data, lefty, micOn, onBack }: { data: Data; lefty: boolean; micOn: boolean; onBack?: () => void }) {
  const items = learned(data.progress)
  const keys = items.map((i) => i.key)
  const next = nextItem(data.progress)
  const suggested = pickPair(items, data.pairBest) ?? ''
  const [pairA, setPairA] = useState('')
  const [pairB, setPairB] = useState('')
  const [drill, setDrill] = useState<Drill>(null)
  const a = pairA || suggested.split('|')[0] || ''
  const b = pairB || suggested.split('|')[1] || ''
  const names = new Map(items.map((i) => [i.key, i.name]))

  if (drill) {
    return (
      <section className="mod screen" aria-label="Practice">
        <div className="mod-head">
          <span className="lbl">Practice · {stepLabel(drill.step).what.toLowerCase()}</span>
          <button className="key small" onClick={() => setDrill(null)}>
            ‹ Back
          </button>
        </div>
        <StepView
          key={`${drill.sub}`}
          step={drill.step}
          sub={drill.sub}
          data={data}
          lefty={lefty}
          micOn={micOn}
          onSub={(sub) => setDrill({ ...drill, sub })}
          onNext={() => setDrill(null)}
        />
      </section>
    )
  }

  const options: { title: string; sub: string; run?: () => void }[] = [
    {
      title: 'Review my chords',
      sub: items.length ? `${Math.min(10, items.length)} of your chords, mixed up` : 'Learn a chord first',
      run: items.length ? () => setDrill({ step: { kind: 'review', items: quizShuffle(keys).slice(0, 10) }, sub: 0 }) : undefined,
    },
    {
      title: 'Name it from the diagram',
      sub: 'Six questions',
      run: items.length >= 2 ? () => setDrill({ step: { kind: 'quiz', mode: 'diagram', items: keys }, sub: 0 }) : undefined,
    },
    {
      title: 'Play it',
      sub: 'Play the chord you see; the mic checks it',
      run: items.length >= 2 ? () => setDrill({ step: { kind: 'play', items: playItems(data.progress, new Date()) }, sub: 0 }) : undefined,
    },
    {
      title: 'Name it by ear',
      sub: 'Hear a chord, pick its name',
      run: items.length >= 2 ? () => setDrill({ step: { kind: 'quiz', mode: 'sound', items: keys }, sub: 0 }) : undefined,
    },
  ]
  if (next) options.push({ title: `Learn the next chord now: ${pretty(next.name)}`, sub: 'Skip the wait', run: () => setDrill({ step: { kind: 'new', item: next.key }, sub: 0 }) })

  return (
    <section className="mod screen" aria-label="Practice">
      <div className="mod-head">
        <span className="lbl">Free practice</span>
        {onBack && (
          <button className="key small" onClick={onBack}>
            ‹ Today
          </button>
        )}
      </div>
      <div className="practice">
        {items.length >= 2 && (
          <div className="practice-card changes-pick">
            <div>
              <div className="practice-title">One-minute changes</div>
              <div className="fine">Pick two chords. {suggested && `Your slowest pair right now: ${pairName(suggested)}.`}</div>
            </div>
            <div className="pick-row">
              <select className="select" aria-label="First chord" value={a} onChange={(e) => setPairA(e.target.value)}>
                {keys.map((k) => (
                  <option key={k} value={k}>
                    {names.get(k)}
                  </option>
                ))}
              </select>
              <span aria-hidden="true">↔</span>
              <select className="select" aria-label="Second chord" value={b} onChange={(e) => setPairB(e.target.value)}>
                {keys.map((k) => (
                  <option key={k} value={k}>
                    {names.get(k)}
                  </option>
                ))}
              </select>
              <button className="key lamp" disabled={!a || !b || a === b} onClick={() => setDrill({ step: { kind: 'changes', pair: pairKey(a, b) }, sub: 0 })}>
                Start
              </button>
            </div>
          </div>
        )}
        {options.map((o) => (
          <button key={o.title} className="practice-card" disabled={!o.run} onClick={o.run}>
            <span className="practice-title">{o.title}</span>
            <span className="fine">{o.sub}</span>
          </button>
        ))}
        {!items.length && <p className="fine">Start with “Learn the next chord now”: {pathItem(PATH_ITEMS[0].key)?.name}, the easiest chord there is.</p>}
      </div>
    </section>
  )
}
