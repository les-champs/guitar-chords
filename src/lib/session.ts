import { PATH } from '../data/path'
import type { QuizMode } from './db'
import { pairKey, pairName, PATH_ITEMS, pathItem, type PathItem } from './path'
import { isDueToday, type ReviewGrade } from './srs'
import { nextTempo, runKey } from './stats'
import { keyName, playableWith, progressionById } from './theory/progressions'

/**
 * The daily session: a short plan built fresh each day from your progress.
 *   review   chords due today (form it, then check)
 *   new      the next chord on the path, once you're ready for it
 *   changes  one-minute changes on your slowest pair
 *   quiz     name the chord, from its diagram or its sound
 *   play     play the chord you're shown; the mic checks it (only with the mic on)
 *   run      play a progression in time, once your chords make one (every other day)
 */
export type Step =
  | { kind: 'review'; items: string[] }
  | { kind: 'new'; item: string }
  | { kind: 'changes'; pair: string }
  | { kind: 'quiz'; mode: QuizMode; items: string[] }
  | { kind: 'play'; items: string[] }
  | { kind: 'run'; prog: string; key: number; bpm: number }

/** The parts of a progress record the planner needs. */
export interface Known {
  key: string
  due: Date
  introducedAt: number
  lastGrade?: ReviewGrade
}

export interface PlanInput {
  now: Date
  known: Known[]
  /** Best clean changes per minute for each pair key. */
  pairBest: Map<string, number>
  /** How many new chords were started today already. */
  introducedToday: number
  /** The mic is on: add a Play it test. */
  mic?: boolean
  /** Best tempo per progression@key, for a progression run. */
  runBest?: Map<string, number>
}

export const PLAY_COUNT = 6

const MAX_REVIEWS = 8

/** Learned items in path order. */
export function learned(known: Known[]): PathItem[] {
  const keys = new Set(known.map((k) => k.key))
  return PATH_ITEMS.filter((i) => keys.has(i.key))
}

/** The first chord on the path you haven't started. */
export function nextItem(known: Known[]): PathItem | undefined {
  const keys = new Set(known.map((k) => k.key))
  return PATH_ITEMS.find((i) => !keys.has(i.key))
}

export interface Unlock {
  ok: boolean
  /** What's holding the next chord back, in plain words. */
  reason: string
  /** The pair whose speed gates it, if any. */
  pair?: string
  target?: number
}

/**
 * The next chord unlocks when the chords you have are steady (none last graded
 * missed or shaky) and you can change between the newest one and the one before
 * at the stage's target speed. One new chord a day (two on your very first day).
 */
export function canUnlock({ known, pairBest, introducedToday }: Omit<PlanInput, 'now'>): Unlock {
  const next = nextItem(known)
  if (!next) return { ok: false, reason: 'You have every chord on the path.' }
  const have = learned(known)
  if (have.length < 2) return { ok: introducedToday < 2, reason: introducedToday < 2 ? 'Ready.' : 'More tomorrow.' }
  const shaky = known.filter((k) => k.lastGrade === 'missed' || k.lastGrade === 'shaky').map((k) => pathItem(k.key)?.name)
  if (shaky.length) return { ok: false, reason: `${listNames(shaky)} felt shaky last time: get it steady before a new chord.` }
  const newest = newestItem(known)!
  const prev = have.filter((i) => i.key !== newest.key).at(-1)!
  const pair = pairKey(newest.key, prev.key)
  const target = PATH[newest.stage].target
  const best = pairBest.get(pair) ?? 0
  if (best < target) return { ok: false, reason: `Next chord unlocks at ${pairName(pair)} ${target}/min (best so far ${best}).`, pair, target }
  if (introducedToday >= 1) return { ok: false, reason: 'One new chord a day: the next one is ready tomorrow.', pair, target }
  return { ok: true, reason: 'Ready.', pair, target }
}

/** The chord you started most recently. */
function newestItem(known: Known[]): PathItem | undefined {
  const k = [...known].sort((a, b) => b.introducedAt - a.introducedAt || (pathItem(b.key)?.index ?? 0) - (pathItem(a.key)?.index ?? 0))[0]
  return k && pathItem(k.key)
}

function listNames(names: (string | undefined)[]): string {
  const n = [...new Set(names.filter(Boolean))] as string[]
  return n.length <= 2 ? n.join(' and ') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`
}

/**
 * The pair to drill: the newest chord with the one before it until that pair
 * reaches its target, otherwise the slowest pair among your last five chords.
 */
export function pickPair(items: PathItem[], pairBest: Map<string, number>, newest?: PathItem): string | null {
  if (items.length < 2) return null
  if (newest) {
    const prev = items.filter((i) => i.key !== newest.key).at(-1)
    if (prev) {
      const pair = pairKey(newest.key, prev.key)
      if ((pairBest.get(pair) ?? 0) < PATH[newest.stage].target) return pair
    }
  }
  const recent = items.slice(-5)
  let best: { pair: string; score: number; age: number } | null = null
  for (let a = 0; a < recent.length; a++) {
    for (let b = a + 1; b < recent.length; b++) {
      const pair = pairKey(recent[a].key, recent[b].key)
      const target = PATH[Math.max(recent[a].stage, recent[b].stage)].target
      const score = (pairBest.get(pair) ?? 0) / target
      const age = recent[a].index + recent[b].index
      if (!best || score < best.score - 1e-9 || (Math.abs(score - best.score) < 1e-9 && age > best.age)) best = { pair, score, age }
    }
  }
  return best?.pair ?? null
}

export function planSession(input: PlanInput): Step[] {
  const { now, known, pairBest } = input
  const steps: Step[] = []

  const due = known
    .filter((k) => isDueToday(k, now))
    .sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime())
    .slice(0, MAX_REVIEWS)
    .map((k) => k.key)
  if (due.length) steps.push({ kind: 'review', items: due })

  // New chords: two on the very first day, so there's something to change between.
  const newKeys: string[] = []
  let sim = [...known]
  let today = input.introducedToday
  for (let i = 0; i < 2; i++) {
    const u = canUnlock({ known: sim, pairBest, introducedToday: today })
    const next = nextItem(sim)
    if (!u.ok || !next) break
    newKeys.push(next.key)
    steps.push({ kind: 'new', item: next.key })
    sim = [...sim, { key: next.key, due: now, introducedAt: now.getTime() + i, lastGrade: 'good' }]
    today++
  }

  const items = learned(sim)
  const pair = pickPair(items, pairBest, newestItem(sim))
  if (pair) steps.push({ kind: 'changes', pair })

  const playing = input.mic && items.length >= 2
  if (playing) steps.push({ kind: 'play', items: playItems(sim, now) })
  // A progression run every other day once your chords make one; the quiz on the other days.
  const even = now.getDate() % 2 === 0
  const run = even ? playableWith(new Set(items.map((i) => i.name))) : null
  if (run) steps.push({ kind: 'run', ...run, bpm: nextTempo(input.runBest?.get(runKey(run.prog, run.key))) })
  // With the mic on, the name-it quiz comes every other day instead of daily.
  if (!run && items.length >= 3 && (!playing || !even)) {
    // Name-by-sound once you know a handful; until then, from the diagram.
    const mode: QuizMode = items.length >= 5 && now.getDate() % 2 === 0 ? 'sound' : 'diagram'
    steps.push({ kind: 'quiz', mode, items: items.map((i) => i.key) })
  }
  return steps
}

/** Chords for Play it: shaky ones first, then the ones you started most recently. */
export function playItems(known: Known[], now: Date): string[] {
  const order = [...known].sort((a, b) => weak(b) - weak(a) || b.introducedAt - a.introducedAt)
  const pick = order.slice(0, Math.min(PLAY_COUNT, order.length)).map((k) => k.key)
  // Then mix them, the same way all day so a reload keeps the order.
  let seed = now.getFullYear() * 400 + now.getMonth() * 31 + now.getDate()
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
  for (let i = pick.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[pick[i], pick[j]] = [pick[j], pick[i]]
  }
  return pick
}

const weak = (k: Known) => (k.lastGrade === 'missed' ? 2 : k.lastGrade === 'shaky' ? 1 : 0)

/** Rough minutes, to show the session's length. */
export function stepMinutes(s: Step): number {
  if (s.kind === 'review') return Math.max(1, Math.round(s.items.length * 0.7))
  if (s.kind === 'new') return 3
  if (s.kind === 'changes') return 3
  if (s.kind === 'play') return 2
  if (s.kind === 'run') return 3
  return 2
}

function runLabel(prog: string, key: number): string {
  const p = progressionById(prog)
  return p ? `${p.name} in ${keyName(key, p.minor)}` : prog
}

export function stepLabel(s: Step): { what: string; detail: string } {
  if (s.kind === 'review') return { what: 'Review', detail: s.items.map((k) => pathItem(k)?.name ?? '?').join(' ') }
  if (s.kind === 'new') return { what: 'New chord', detail: pathItem(s.item)?.name ?? '?' }
  if (s.kind === 'changes') return { what: 'Changes', detail: pairName(s.pair) }
  if (s.kind === 'play') return { what: 'Play it', detail: 'mic check' }
  if (s.kind === 'run') return { what: 'Progression', detail: runLabel(s.prog, s.key) }
  return { what: 'Name it', detail: s.mode === 'sound' ? 'by ear' : 'from the diagram' }
}
