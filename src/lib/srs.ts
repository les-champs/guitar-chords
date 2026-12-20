import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs'

/**
 * Spaced repetition (FSRS, the scheduler in modern Anki), one card per chord
 * shape you've learned. Intervals are whole days: this is daily practice, not
 * cramming, so the minute-level learning steps are off.
 *
 * Grades, from a review where you form the chord and then check:
 *   missed → Again, shaky → Hard, got it → Good, easy → Easy
 */
const scheduler = fsrs({ enable_fuzz: true, enable_short_term: false })

export type { Card }
export type ReviewGrade = 'missed' | 'shaky' | 'good' | 'easy'

const RATING: Record<ReviewGrade, Grade> = { missed: Rating.Again, shaky: Rating.Hard, good: Rating.Good, easy: Rating.Easy }

export function newCard(now = new Date()): Card {
  return createEmptyCard<Card>(now)
}

export function schedule(prev: Card | undefined, grade: ReviewGrade, now = new Date()): Card {
  return scheduler.next(prev ?? newCard(now), now, RATING[grade]).card
}

/** The end of the given day (local time): cards due any time today count as due. */
export function endOfDay(now = new Date()): Date {
  const d = new Date(now)
  d.setHours(23, 59, 59, 999)
  return d
}

export function isDueToday(card: Pick<Card, 'due'>, now = new Date()): boolean {
  return new Date(card.due).getTime() <= endOfDay(now).getTime()
}

/** "today", "tomorrow", "in 4 days". */
export function formatDue(due: Date, now = new Date()): string {
  const days = Math.round((startOfDay(due).getTime() - startOfDay(now).getTime()) / 86_400_000)
  if (days <= 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days < 45) return `in ${days} days`
  return `in ${Math.round(days / 30)} months`
}

function startOfDay(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
