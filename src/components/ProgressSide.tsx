import { PATH } from '../data/path'
import { dayKey, prevDay } from '../lib/day'
import { PATH_ITEMS } from '../lib/path'
import { learned, nextItem } from '../lib/session'
import { formatDue, isDueToday } from '../lib/srs'
import { pretty } from '../lib/theory/notes'
import type { Data } from '../lib/useData'

/** Right column on Today and Stats: streak, where you are on the path, what's due. */
export function ProgressSide({ data }: { data: Data | undefined }) {
  if (!data) return <div className="side" />
  const items = learned(data.progress)
  const next = nextItem(data.progress)
  const stage = next ? next.stage : PATH.length - 1
  const days = new Set(data.attempts.map((a) => a.day))
  const week: string[] = []
  for (let d = dayKey(), i = 0; i < 7; i++, d = prevDay(d)) week.unshift(d)
  const upcoming = data.progress.filter((p) => !isDueToday(p)).sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime())
  const dueNow = data.progress.filter((p) => isDueToday(p)).length

  return (
    <div className="side">
      <section className="mod" aria-label="Streak">
        <div className="lbl">Streak</div>
        <div className="lcd streak">
          <span className="mono readout">{data.streak}</span>
          <span className="lbl-lcd">{data.streak === 1 ? 'day' : 'days'} in a row</span>
        </div>
        <div className="week" aria-label="The last seven days">
          {week.map((d) => (
            <span key={d} className={days.has(d) ? 'on' : ''} title={d} />
          ))}
        </div>
      </section>

      <section className="mod" aria-label="Your path">
        <div className="lbl">
          Path · stage {stage + 1} of {PATH.length}
        </div>
        <div className="stage-name">{PATH[stage].title}</div>
        <div className="path-bar" aria-hidden="true">
          {PATH.map((s, i) => {
            const inStage = PATH_ITEMS.filter((it) => it.stage === i)
            const have = inStage.filter((it) => items.some((x) => x.key === it.key)).length
            return (
              <span key={s.title} className="path-seg">
                <span style={{ width: `${(have / inStage.length) * 100}%` }} />
              </span>
            )
          })}
        </div>
        <p className="fine">
          {items.length} of {PATH_ITEMS.length} chords learned{next ? ` · next: ${pretty(next.name)}` : ''}
        </p>
      </section>

      {data.progress.length > 0 && (
        <section className="mod" aria-label="Coming up">
          <div className="lbl">Coming up</div>
          <p className="fine">
            {dueNow ? `${dueNow} chord${dueNow === 1 ? '' : 's'} to review today. ` : ''}
            {upcoming[0] ? `Next review ${formatDue(new Date(upcoming[0].due))}.` : ''}
          </p>
        </section>
      )}
    </div>
  )
}
