import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo } from 'react'
import { db, type Attempt, type Progress, type SessionRecord } from './db'
import { dayKey } from './day'
import { planSession } from './session'
import { pairBests, runBests, streak } from './stats'

export interface Data {
  progress: Progress[]
  attempts: Attempt[]
  pairBest: Map<string, number>
  /** Best tempo per progression@key. */
  runBest: Map<string, number>
  streak: number
  introducedToday: number
}

/** Your progress and history, kept up to date as they change. Undefined while loading. */
export function useData(): Data | undefined {
  const progress = useLiveQuery(() => db.progress.toArray(), [])
  const attempts = useLiveQuery(() => db.attempts.toArray(), [])
  return useMemo(() => {
    if (!progress || !attempts) return undefined
    const today = dayKey()
    return {
      progress,
      attempts,
      pairBest: pairBests(attempts),
      runBest: runBests(attempts),
      streak: streak(attempts.map((a) => a.day), today),
      introducedToday: attempts.filter((a) => a.kind === 'new' && a.day === today).length,
    }
  }, [progress, attempts])
}

/**
 * Today's session: planned the first time you open the app each day, then kept,
 * so reopening the page carries on where you stopped. Null when the daily
 * session is turned off; undefined while loading.
 */
export function useTodaySession(enabled: boolean, data: Data | undefined, mic = false): SessionRecord | null | undefined {
  const day = dayKey()
  const record = useLiveQuery(async () => (await db.sessions.get(day)) ?? null, [day])
  useEffect(() => {
    if (!enabled || record !== null || !data) return
    const steps = planSession({
      now: new Date(),
      known: data.progress,
      pairBest: data.pairBest,
      introducedToday: data.introducedToday,
      runBest: data.runBest,
      mic,
    })
    // add() refuses if another render beat us to it, which is fine.
    db.sessions.add({ day, steps, index: 0, sub: 0, createdAt: Date.now() }).catch(() => {})
  }, [enabled, record, data, day, mic])
  if (!enabled) return null
  return record ?? undefined
}

/** Move on to the next step (or finish the session). */
export async function advanceSession(day: string) {
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(day)
    if (!s) return
    const index = s.index + 1
    await db.sessions.put({ ...s, index, sub: 0, finishedAt: index >= s.steps.length ? Date.now() : s.finishedAt })
  })
}

export async function setSessionSub(day: string, sub: number) {
  await db.sessions.update(day, { sub })
}

/** Throw away today's plan and make a fresh one (after learning a chord in free practice, say). */
export async function replanToday() {
  await db.sessions.delete(dayKey())
}
