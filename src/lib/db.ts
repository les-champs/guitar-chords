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

/**
 * Something you kept in your notebook for songwriting: a chord shape, a progression
 * from the library in a key, or a progression you wrote yourself.
 */
export interface Saved {
  id?: number
  kind: 'chord' | 'prog' | 'own'
  /** Chord: its id ("9:m7"), the shape's frets, and the tuning it was saved in. */
  chord?: string
  frets?: number[]
  tuning?: string
  /** Library progression: which one ("pop", "pop~walk"), in which key. */
  prog?: string
  key?: number
  /** Progressions: the capo you picked, or null/absent for the easiest. */
  capo?: number | null
  /** Your own progression: the chords as you typed them, bars split by spaces ("Am F C,G G"). */
  chords?: string
  /**
   * Older own progressions: the shape picked for each chord, in playing order (standard
   * tuning; null = easiest). Newer ones keep `items` instead; `ownItems` reads both.
   */
  shapes?: (number[] | null)[]
  /**
   * Your own progression, chord by chord in playing order: which chord, and the exact shape
   * and tuning you picked. When present it is the truth; `chords` is then just its names.
   */
  items?: OwnChord[]
  /** Your own progression: how many semitones you've moved it from how you typed it. */
  shift?: number
  /** Your name for it (own progressions; others show their own name when empty). */
  title?: string
  note: string
  /** Lower comes first. */
  order: number
  createdAt: number
}

/** One chord in a progression of your own, exactly as you added it. */
export interface OwnChord {
  /** The chord's id ("9:m7", "0:maj/7", "2:mylx3k9" for a chord type of yours). */
  chord: string
  /** Its name when you added it ("B♭", or the name you gave a custom shape). */
  name: string
  /** The exact shape you picked, in `tuning`. Absent: the app picks the easiest (standard tuning). */
  frets?: number[]
  /** The tuning the shape is played in ("standard", "dadgad", "custom:38,45,…"). */
  tuning?: string
  /** Shares a bar with the chord before it (two beats each). */
  shared?: boolean
}

/** A chord type you made in the builder: its name after the root, and its notes as intervals from the root. */
export interface ChordType {
  /** "my" + a stamp: saved chords refer to it ("0:mylx3k9"). */
  id: string
  /** Written after the root: "add♯11", "(no3)". */
  suffix: string
  /** Spoken name: "lydian sparkle". */
  name: string
  /** [semitones above the root, scale step] for each note. */
  tones: [number, number][]
  minorish?: boolean
  optional?: number[]
  createdAt: number
}

/**
 * A chord shape kept in Chords: a favourite (any shape, starred with F) or a custom
 * shape you made and saved in the builder.
 */
export interface Shelved {
  id?: number
  kind: 'fav' | 'custom'
  /** Its chord id ("9:m7"), the shape's frets, and the tuning it was kept in. */
  chord: string
  frets: number[]
  tuning: string
  /** The name as the library wrote it when you kept it ("Bb", not "A#"). */
  title: string
  /** Lower comes first. */
  order: number
  createdAt: number
}

class FretDB extends Dexie {
  progress!: Table<Progress, string>
  attempts!: Table<Attempt, number>
  sessions!: Table<SessionRecord, string>
  saved!: Table<Saved, number>
  chordTypes!: Table<ChordType, string>
  shelf!: Table<Shelved, number>
  constructor() {
    super('fret')
    this.version(1).stores({
      progress: 'key, due',
      attempts: '++id, day, kind, pair, item',
      sessions: 'day',
    })
    this.version(2).stores({ saved: '++id, order' })
    this.version(3).stores({ chordTypes: 'id' })
    this.version(4).stores({ shelf: '++id, kind, order' })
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
  /** Your notebook (backups made before it existed have none). */
  saved?: Saved[]
  /** Chord types you made (backups made before the builder have none). */
  chordTypes?: ChordType[]
  /** Favourite and custom chord shapes (backups made before them have none). */
  shelf?: Shelved[]
}

export async function exportAll(): Promise<Backup> {
  const [progress, attempts, sessions, saved, chordTypes, shelf] = await Promise.all([db.progress.toArray(), db.attempts.toArray(), db.sessions.toArray(), db.saved.toArray(), db.chordTypes.toArray(), db.shelf.toArray()])
  return { app: 'fret', version: 1, exportedAt: Date.now(), progress, attempts, sessions, saved, chordTypes, shelf }
}

/**
 * Replace everything with a backup. Dates come back from JSON as text, so turn them into dates again.
 * A backup from before the notebook (or the builder) existed leaves those as they are.
 */
export async function importAll(data: unknown) {
  const b = data as Partial<Backup>
  if (b?.app !== 'fret' || !Array.isArray(b.progress) || !Array.isArray(b.attempts)) throw new Error('This file is not a Fret backup.')
  const progress = b.progress.map((p) => ({ ...p, due: new Date(p.due), last_review: p.last_review ? new Date(p.last_review) : undefined }))
  await db.transaction('rw', [db.progress, db.attempts, db.sessions, db.saved, db.chordTypes, db.shelf], async () => {
    await Promise.all([db.progress.clear(), db.attempts.clear(), db.sessions.clear()])
    await db.progress.bulkPut(progress)
    await db.attempts.bulkPut(b.attempts!)
    await db.sessions.bulkPut(b.sessions ?? [])
    if (Array.isArray(b.saved)) {
      await db.saved.clear()
      await db.saved.bulkPut(b.saved)
    }
    if (Array.isArray(b.chordTypes)) {
      await db.chordTypes.clear()
      await db.chordTypes.bulkPut(b.chordTypes)
    }
    if (Array.isArray(b.shelf)) {
      await db.shelf.clear()
      await db.shelf.bulkPut(b.shelf)
    }
  })
}
