import Dexie, { type Table } from 'dexie'
import { dayKey } from './day'
import type { Step } from './session'
import { schedule, type Card, type ReviewGrade } from './srs'

/**
 * Everything the app remembers, kept in this browser (IndexedDB).
 * Nothing is sent anywhere; Export/Import backup moves it between browsers.
 */

/** Your progress on one chord shape from the path. */
export interface Progress extends Card {
  /** Path item key: "4:m@022000". */
  key: string
  introducedAt: number
  lastGrade?: ReviewGrade
}

export type QuizMode = 'diagram' | 'sound'

/** One thing you did: a review, a changes minute, a quiz. */
export interface Attempt {
  id?: number
  at: number
  day: string
  kind: 'new' | 'review' | 'changes' | 'quiz' | 'play' | 'run'
  item?: string
  pair?: string
  grade?: ReviewGrade
  /** Changes: clean changes in the minute. */
  count?: number
  bpm?: number
  /** Quiz: right answers out of total. */
  correct?: number
  total?: number
  mode?: QuizMode
  /** Play it: average time to find each chord the mic heard, in ms. */
  ms?: number
  /** Changes and runs: judged by the mic rather than by you. */
  mic?: boolean
  /** Progression run: which progression, in which key (the sounding key), with which capo. */
  prog?: string
  key?: number
  capo?: number
}

/** Today's planned session and how far through it you are. */
export interface SessionRecord {
  day: string
  steps: Step[]
  /** The step you're on. */
  index: number
  /** Within a step with several parts (reviews), the part you're on. */
  sub: number
  createdAt: number
  finishedAt?: number
}

class FretDB extends Dexie {
  progress!: Table<Progress, string>
  attempts!: Table<Attempt, number>
  sessions!: Table<SessionRecord, string>
  constructor() {
    super('fret')
    this.version(1).stores({
      progress: 'key, due',
      attempts: '++id, day, kind, pair, item',
      sessions: 'day',
    })
  }
}

export const db = new FretDB()

/** Start learning a chord shape. Its first review is tomorrow: fingers forget fast at first. */
export async function introduce(key: string, now = new Date()) {
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(4, 0, 0, 0)
  const card = { ...schedule(undefined, 'good', now), due: tomorrow, scheduled_days: 1 }
  await db.transaction('rw', db.progress, db.attempts, async () => {
    if (await db.progress.get(key)) return
    await db.progress.put({ ...card, key, introducedAt: now.getTime(), lastGrade: 'good' })
    await db.attempts.add({ at: now.getTime(), day: dayKey(now), kind: 'new', item: key })
  })
}

export async function review(key: string, grade: ReviewGrade, now = new Date()) {
  await db.transaction('rw', db.progress, db.attempts, async () => {
    const prev = await db.progress.get(key)
    const card = schedule(prev, grade, now)
    await db.progress.put({ ...card, key, introducedAt: prev?.introducedAt ?? now.getTime(), lastGrade: grade })
    await db.attempts.add({ at: now.getTime(), day: dayKey(now), kind: 'review', item: key, grade })
  })
}

export async function recordChanges(pair: string, count: number, bpm?: number, mic?: boolean, now = new Date()) {
  await db.attempts.add({ at: now.getTime(), day: dayKey(now), kind: 'changes', pair, count, bpm, ...(mic ? { mic } : {}) })
}

/** Progression run: bars played cleanly out of bars, at a tempo. */
export async function recordRun(r: { prog: string; key: number; capo: number; bpm: number; correct: number; total: number; mic: boolean }, now = new Date()) {
  await db.attempts.add({ at: now.getTime(), day: dayKey(now), kind: 'run', ...r })
}

/** Play it: how many chords you found, out of how many, and how fast on average. */
export async function recordPlay(correct: number, total: number, ms: number | undefined, now = new Date()) {
  await db.attempts.add({ at: now.getTime(), day: dayKey(now), kind: 'play', correct, total, ...(ms != null ? { ms } : {}) })
}

export async function recordQuiz(mode: QuizMode, correct: number, total: number, now = new Date()) {
  await db.attempts.add({ at: now.getTime(), day: dayKey(now), kind: 'quiz', mode, correct, total })
}

export interface Backup {
  app: 'fret'
  version: 1
  exportedAt: number
  progress: Progress[]
  attempts: Attempt[]
  sessions: SessionRecord[]
}

export async function exportAll(): Promise<Backup> {
  const [progress, attempts, sessions] = await Promise.all([db.progress.toArray(), db.attempts.toArray(), db.sessions.toArray()])
  return { app: 'fret', version: 1, exportedAt: Date.now(), progress, attempts, sessions }
}

/** Replace everything with a backup. Dates come back from JSON as text, so turn them into dates again. */
export async function importAll(data: unknown) {
  const b = data as Partial<Backup>
  if (b?.app !== 'fret' || !Array.isArray(b.progress) || !Array.isArray(b.attempts)) throw new Error('This file is not a Fret backup.')
  const progress = b.progress.map((p) => ({ ...p, due: new Date(p.due), last_review: p.last_review ? new Date(p.last_review) : undefined }))
  await db.transaction('rw', db.progress, db.attempts, db.sessions, async () => {
    await Promise.all([db.progress.clear(), db.attempts.clear(), db.sessions.clear()])
    await db.progress.bulkPut(progress)
    await db.attempts.bulkPut(b.attempts!)
    await db.sessions.bulkPut(b.sessions ?? [])
  })
}
