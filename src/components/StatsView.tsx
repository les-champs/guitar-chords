import { useState } from 'react'
import { PATH } from '../data/path'
import { dayKey, prevDay } from '../lib/day'
import { pairName, pathItem, PATH_ITEMS } from '../lib/path'
import { learned } from '../lib/session'
import { formatDue } from '../lib/srs'
import { activityByDay, pairHistory, playHistory, quizHistory } from '../lib/stats'
import { pretty } from '../lib/theory/notes'
import { keyName, progressionById } from '../lib/theory/progressions'
import type { Data } from '../lib/useData'

const GRADE_LABEL = { missed: 'Missed', shaky: 'Shaky', good: 'Got it', easy: 'Easy' } as const

/** A small line of one pair's daily best, with its target as a dashed line. Hover a point for its value. */
function Spark({ points, target }: { points: { day: string; best: number }[]; target: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 220
  const H = 64
  const max = Math.max(target, ...points.map((p) => p.best)) * 1.1
  const x = (i: number) => (points.length < 2 ? W / 2 : 6 + (i / (points.length - 1)) * (W - 12))
  const y = (v: number) => H - 6 - (v / max) * (H - 12)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.best).toFixed(1)}`).join('')
  const h = hover != null ? points[hover] : null
  return (
    <div className="spark">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Daily best: ${points.map((p) => p.best).join(', ')}`} onPointerLeave={() => setHover(null)}>
        <line className="spark-target" x1={0} x2={W} y1={y(target)} y2={y(target)} />
        {points.length > 1 && <path className="spark-line" d={d} />}
        {points.map((p, i) => (
          <g key={p.day}>
            <circle className={`spark-dot${i === points.length - 1 || i === hover ? ' on' : ''}`} cx={x(i)} cy={y(p.best)} r={i === hover ? 5 : 4} />
            <rect x={x(i) - 10} y={0} width={20} height={H} fill="transparent" onPointerEnter={() => setHover(i)} />
          </g>
        ))}
      </svg>
      <div className="spark-read mono">{h ? `${h.day.slice(5)} · ${h.best}/min` : `target ${target}`}</div>
    </div>
  )
}

/** Your progress over time: chords, speeds, quiz scores and practice days. */
export function StatsView({ data }: { data: Data | undefined }) {
  if (!data) return <section className="mod screen" aria-label="Stats" />
  const items = learned(data.progress)
  const pairs = [...data.pairBest.keys()]
    .map((pair) => {
      const [a, b] = pair.split('|').map(pathItem)
      return { pair, history: pairHistory(data.attempts, pair), target: PATH[Math.max(a?.stage ?? 0, b?.stage ?? 0)].target, best: data.pairBest.get(pair) ?? 0 }
    })
    .sort((p, q) => q.best - p.best)
  const quizzes = quizHistory(data.attempts).slice(-12)
  const plays = playHistory(data.attempts).slice(-12)
  const activity = activityByDay(data.attempts)
  const practiceDays = activity.size
  const top = pairs[0]

  // Last 12 weeks, oldest first, as columns of 7 days.
  const days: string[] = []
  for (let d = dayKey(), i = 0; i < 84; i++, d = prevDay(d)) days.unshift(d)
  const most = Math.max(1, ...days.map((d) => activity.get(d) ?? 0))
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / most) * 4)))

  return (
    <section className="mod screen" aria-label="Stats">
      <div className="mod-head">
        <span className="lbl">Stats</span>
      </div>
      <div className="lcd stage stats">
        {data.attempts.length === 0 ? (
          <p className="empty">No practice yet. Your first session will start filling this in.</p>
        ) : (
          <>
            <div className="tiles">
              <div>
                <div className="lbl-lcd">Chords learned</div>
                <div className="mono readout">
                  {items.length}
                  <small>/{PATH_ITEMS.length}</small>
                </div>
              </div>
              <div>
                <div className="lbl-lcd">Streak</div>
                <div className="mono readout">{data.streak}</div>
              </div>
              <div>
                <div className="lbl-lcd">Days practised</div>
                <div className="mono readout">{practiceDays}</div>
              </div>
              <div>
                <div className="lbl-lcd">Fastest pair</div>
                <div className="mono readout">{top ? top.best : '–'}</div>
                {top && <div className="lbl-lcd">{pretty(pairName(top.pair))} /min</div>}
              </div>
            </div>

            {pairs.length > 0 && (
              <div className="stats-block">
                <h2>Changes per minute, daily best</h2>
                <div className="sparks">
                  {pairs.map((p) => (
                    <div key={p.pair} className="spark-card">
                      <div className="spark-head">
                        <span className="mono">{pretty(pairName(p.pair))}</span>
                        <span className={`mono${p.best >= p.target ? ' ok' : ''}`}>{p.best}</span>
                      </div>
                      <Spark points={p.history} target={p.target} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {quizzes.length > 0 && (
              <div className="stats-block">
                <h2>Name it: score per quiz</h2>
                <div className="qbars">
                  {quizzes.map((q, i) => (
                    <div key={i} className="qbar" title={`${q.day} · ${q.mode === 'sound' ? 'by ear' : 'diagram'} · ${q.pct}%`}>
                      <span className="qbar-fill" style={{ height: `${Math.max(4, q.pct)}%` }} />
                      <span className="qbar-label mono">{q.mode === 'sound' ? 'ear' : 'dia'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {plays.length > 0 && (
              <div className="stats-block">
                <h2>Play it: chords found, and seconds to find one</h2>
                <div className="qbars">
                  {plays.map((p, i) => (
                    <div key={i} className="qbar" title={`${p.day} · found ${p.correct} of ${p.total}${p.seconds != null ? ` · ${p.seconds} s each` : ''}`}>
                      <span className="qbar-fill" style={{ height: `${Math.max(4, (p.correct / p.total) * 100)}%` }} />
                      <span className="qbar-label mono">{p.seconds != null ? `${p.seconds}s` : '–'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="stats-block">
              <h2>Practice, last 12 weeks</h2>
              <div className="cal" role="img" aria-label={`${practiceDays} practice days`}>
                {days.map((d) => (
                  <span key={d} className={`cal-day l${level(activity.get(d) ?? 0)}`} title={`${d}: ${activity.get(d) ?? 0} things practised`} />
                ))}
              </div>
            </div>

            {data.runBest.size > 0 && (
              <div className="stats-block">
                <h2>Progressions: best clean tempo</h2>
                <table className="chord-table">
                  <tbody>
                    {[...data.runBest].map(([k, bpm]) => {
                      const [id, key] = k.split('@')
                      const p = progressionById(id)
                      return (
                        <tr key={k}>
                          <td>{p?.name ?? id}</td>
                          <td className="mono">{pretty(keyName(Number(key), p?.minor))}</td>
                          <td className="mono">{bpm} bpm</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {items.length > 0 && (
              <div className="stats-block">
                <h2>Your chords</h2>
                <table className="chord-table">
                  <thead>
                    <tr>
                      <th>Chord</th>
                      <th>Last review</th>
                      <th>Next review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it) => {
                      const p = data.progress.find((x) => x.key === it.key)!
                      return (
                        <tr key={it.key}>
                          <td className="mono">{pretty(it.name)}</td>
                          <td>{p.lastGrade ? GRADE_LABEL[p.lastGrade] : '–'}</td>
                          <td>{formatDue(new Date(p.due))}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
