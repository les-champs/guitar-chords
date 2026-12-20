import type { Attempt } from './db'
import { dayKey, prevDay } from './day'

/** Days in a row with any practice, ending today (or yesterday, if you haven't practised yet today). */
export function streak(days: Iterable<string>, today = dayKey()): number {
  const set = new Set(days)
  let d = set.has(today) ? today : prevDay(today)
  let n = 0
  while (set.has(d)) {
    n++
    d = prevDay(d)
  }
  return n
}

/** Best clean changes per minute for each pair. */
export function pairBests(attempts: Attempt[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const a of attempts) {
    if (a.kind !== 'changes' || !a.pair || a.count == null) continue
    out.set(a.pair, Math.max(out.get(a.pair) ?? 0, a.count))
  }
  return out
}

/** The best result each day for one pair, oldest first. */
export function pairHistory(attempts: Attempt[], pair: string): { day: string; best: number }[] {
  const byDay = new Map<string, number>()
  for (const a of attempts) {
    if (a.kind === 'changes' && a.pair === pair && a.count != null) byDay.set(a.day, Math.max(byDay.get(a.day) ?? 0, a.count))
  }
  return [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, best]) => ({ day, best }))
}

/** Quiz accuracy, per quiz, oldest first. */
export function quizHistory(attempts: Attempt[]): { day: string; pct: number; mode: string }[] {
  return attempts
    .filter((a) => a.kind === 'quiz' && a.total)
    .sort((a, b) => a.at - b.at)
    .map((a) => ({ day: a.day, pct: Math.round(((a.correct ?? 0) / a.total!) * 100), mode: a.mode ?? 'diagram' }))
}

/** Play it results: chords found out of total, and the average seconds to find one. */
export function playHistory(attempts: Attempt[]): { day: string; correct: number; total: number; seconds: number | null }[] {
  return attempts
    .filter((a) => a.kind === 'play' && a.total)
    .sort((a, b) => a.at - b.at)
    .map((a) => ({ day: a.day, correct: a.correct ?? 0, total: a.total!, seconds: a.ms != null ? Math.round(a.ms / 100) / 10 : null }))
}

/** How many things you did on each day: for the practice calendar. */
export function activityByDay(attempts: Attempt[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const a of attempts) out.set(a.day, (out.get(a.day) ?? 0) + 1)
  return out
}
