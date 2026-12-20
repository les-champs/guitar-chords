import { PATH } from '../data/path'
import type { SessionRecord } from '../lib/db'
import { pairName, pathItem } from '../lib/path'
import { canUnlock, learned, stepLabel, stepMinutes } from '../lib/session'
import { pretty } from '../lib/theory/notes'
import type { Data } from '../lib/useData'

interface Props {
  record: SessionRecord | null | undefined
  data: Data | undefined
  daily: boolean
}

/** Left panel on Today: the session's steps, and your changes speeds. */
export function Queue({ record, data, daily }: Props) {
  const minutes = record?.steps.reduce((n, s) => n + stepMinutes(s), 0) ?? 0
  const pairs = data ? recentPairs(data) : []
  const u = data && canUnlock({ known: data.progress, pairBest: data.pairBest, introducedToday: data.introducedToday })

  return (
    <div className="queue">
      {daily ? (
        <>
          <div className="lbl">{record ? `Today's session · about ${minutes} min` : 'Planning today…'}</div>
          <ol className="steps">
            {record?.steps.map((s, i) => {
              const l = stepLabel(s)
              const state = i < record.index ? 'done' : i === record.index ? 'now' : 'next'
              return (
                <li key={i} className={`qstep ${state}`} aria-current={state === 'now' ? 'step' : undefined}>
                  <span className="lamp-dot" aria-hidden="true" />
                  <span className="qstep-what">{l.what}</span>
                  <span className="qstep-detail mono">{pretty(l.detail)}</span>
                  <span className="sr-only">{state === 'done' ? '(done)' : state === 'now' ? '(now)' : ''}</span>
                </li>
              )
            })}
          </ol>
          {record && record.index >= record.steps.length && <p className="fine">All done for today.</p>}
        </>
      ) : (
        <>
          <div className="lbl">Free practice</div>
          <p className="fine">The daily session is off: pick any drill in the middle. Turn it back on in Settings.</p>
        </>
      )}

      {pairs.length > 0 && (
        <div className="pairs">
          <div className="lbl">Changes per minute</div>
          {pairs.map((p) => (
            <div key={p.pair} className="pair-bar">
              <span className="mono pair-bar-name">{pretty(pairName(p.pair).replace(' ↔ ', '↔'))}</span>
              <span className="bar" aria-hidden="true">
                <span className={p.best >= p.target ? 'fill ok' : 'fill'} style={{ width: `${Math.min(100, (p.best / 40) * 100)}%` }} />
                <span className="target" style={{ left: `${Math.min(100, (p.target / 40) * 100)}%` }} />
              </span>
              <span className="mono pair-bar-n">{p.best}</span>
            </div>
          ))}
        </div>
      )}

      {u && <p className="unlock fine">{u.ok ? 'Next chord: ready to learn.' : u.reason}</p>}
    </div>
  )
}

/** The pairs you've drilled, newest chords first, with the target for their stage. */
function recentPairs(data: Data): { pair: string; best: number; target: number }[] {
  const order = new Map(learned(data.progress).map((i) => [i.key, i.index]))
  return [...data.pairBest]
    .map(([pair, best]) => {
      const [a, b] = pair.split('|').map((k) => pathItem(k))
      const stage = Math.max(a?.stage ?? 0, b?.stage ?? 0)
      const rank = Math.max(order.get(a?.key ?? '') ?? 0, order.get(b?.key ?? '') ?? 0)
      return { pair, best, target: PATH[stage].target, rank }
    })
    .sort((x, y) => y.rank - x.rank)
    .slice(0, 5)
}
