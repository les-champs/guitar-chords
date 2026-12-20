import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, exportAll, importAll, introduce, recordChanges, review } from './db'
import { dayKey, prevDay } from './day'
import { pairKey, PATH_ITEMS, pathItem } from './path'
import { canUnlock, nextItem, pickPair, planSession, playItems, type Known } from './session'
import { schedule } from './srs'
import { formatFrets } from './theory/voicings'
import { pairBests, streak } from './stats'

const key = (i: number) => PATH_ITEMS[i].key
const NOW = new Date(2026, 11, 20, 18, 0)
const DAY = 86_400_000
const known = (i: number, opts: Partial<Known> = {}): Known => ({ key: key(i), due: new Date(NOW.getTime() + 3 * DAY), introducedAt: NOW.getTime() - (10 - i) * DAY, lastGrade: 'good', ...opts })

describe('the path', () => {
  it('starts with the open chords, each with its chart shape', () => {
    expect(PATH_ITEMS.slice(0, 7).map((i) => i.name)).toEqual(['Em', 'Am', 'E', 'A', 'D', 'G', 'C'])
    expect(PATH_ITEMS[0].voicing.curated).toBe(true)
  })
  it('keeps the small F and the barre F as separate steps', () => {
    const fs = PATH_ITEMS.filter((i) => i.name === 'F')
    expect(fs.map((f) => formatFrets(f.voicing.frets))).toEqual(['xx3211', '133211'])
    expect(new Set(PATH_ITEMS.map((i) => i.key)).size).toBe(PATH_ITEMS.length)
  })
})

describe('session planner', () => {
  it('first day: two new chords, then changes between them', () => {
    const steps = planSession({ now: NOW, known: [], pairBest: new Map(), introducedToday: 0 })
    expect(steps).toEqual([
      { kind: 'new', item: key(0) },
      { kind: 'new', item: key(1) },
      { kind: 'changes', pair: pairKey(key(0), key(1)) },
    ])
  })
  it('holds the next chord back until the newest pair is fast enough', () => {
    const k = [known(0), known(1)]
    const slow = canUnlock({ known: k, pairBest: new Map([[pairKey(key(0), key(1)), 12]]), introducedToday: 0 })
    expect(slow.ok).toBe(false)
    expect(slow.reason).toContain('Em ↔ Am 20/min')
    const fast = canUnlock({ known: k, pairBest: new Map([[pairKey(key(0), key(1)), 21]]), introducedToday: 0 })
    expect(fast.ok).toBe(true)
  })
  it('holds it back while a chord is shaky, and after one new chord today', () => {
    const fastPair = new Map([[pairKey(key(0), key(1)), 30]])
    expect(canUnlock({ known: [known(0, { lastGrade: 'shaky' }), known(1)], pairBest: fastPair, introducedToday: 0 }).reason).toContain('Em')
    expect(canUnlock({ known: [known(0), known(1)], pairBest: fastPair, introducedToday: 1 }).ok).toBe(false)
  })
  it('reviews what is due, introduces the next chord when ready, drills it and quizzes', () => {
    const k = [known(0, { due: new Date(NOW.getTime() - DAY) }), known(1), known(2, { due: NOW })]
    const pairBest = new Map([[pairKey(key(2), key(1)), 25]])
    const steps = planSession({ now: NOW, known: k, pairBest, introducedToday: 0 })
    // An even day, and E and A make a progression: a run instead of the quiz.
    expect(steps.map((s) => s.kind)).toEqual(['review', 'new', 'changes', 'run'])
    expect(steps[3]).toEqual({ kind: 'run', prog: 'two', key: 4, bpm: 60 })
    expect(steps[0]).toEqual({ kind: 'review', items: [key(0), key(2)] })
    expect(steps[1]).toEqual({ kind: 'new', item: key(3) })
    // The new chord (A) is drilled against the one before it (E).
    expect(steps[2]).toEqual({ kind: 'changes', pair: pairKey(key(3), key(2)) })
  })
  it('when everything is up to speed, drills the slowest pair', () => {
    const items = [0, 1, 2, 3].map((i) => PATH_ITEMS[i])
    const best = new Map([
      [pairKey(key(3), key(2)), 30],
      [pairKey(key(0), key(1)), 25],
      [pairKey(key(0), key(3)), 8],
    ])
    expect(pickPair(items, best, items[3])).not.toBe(pairKey(key(3), key(2)))
    // Pairs never tried count as 0, so one of those comes first.
    expect(best.has(pickPair(items, best, items[3])!)).toBe(false)
  })
  it('with the mic on, adds Play it, shaky chords first, and quizzes every other day', () => {
    const k = [known(0), known(1, { lastGrade: 'shaky' }), known(2), known(3)]
    const even = planSession({ now: NOW, known: k, pairBest: new Map(), introducedToday: 0, mic: true })
    expect(even.map((s) => s.kind)).toEqual(['changes', 'play', 'run'])
    const odd = planSession({ now: new Date(NOW.getTime() + DAY), known: k, pairBest: new Map(), introducedToday: 0, mic: true })
    expect(odd.map((s) => s.kind)).toEqual(['changes', 'play', 'quiz'])
    // Mic off: no Play it.
    expect(planSession({ now: NOW, known: k, pairBest: new Map(), introducedToday: 0 }).some((s) => s.kind === 'play')).toBe(false)
    const many = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => known(i, i === 1 ? { lastGrade: 'missed' } : {}))
    const items = playItems(many, NOW)
    expect(items).toHaveLength(6)
    expect(items).toContain(key(1))
    expect(playItems(many, NOW)).toEqual(items)
  })
  it('runs a progression every other day, a little faster than your best', () => {
    const k = [known(0), known(1), known(2), known(3)]
    const odd = planSession({ now: new Date(NOW.getTime() + DAY), known: k, pairBest: new Map(), introducedToday: 0 })
    expect(odd.some((s) => s.kind === 'run')).toBe(false)
    expect(odd.some((s) => s.kind === 'quiz')).toBe(true)
    const even = planSession({ now: NOW, known: k, pairBest: new Map(), introducedToday: 0, runBest: new Map([['two@4', 72]]) })
    expect(even.find((s) => s.kind === 'run')).toEqual({ kind: 'run', prog: 'two', key: 4, bpm: 76 })
    // Two chords that make no progression: no run.
    expect(planSession({ now: NOW, known: [known(0), known(1)], pairBest: new Map(), introducedToday: 0 }).some((s) => s.kind === 'run')).toBe(false)
  })
  it('knows what comes next', () => {
    expect(nextItem([known(0), known(1)])?.name).toBe('E')
  })
})

describe('streaks', () => {
  const today = dayKey(NOW)
  it('counts days in a row ending today or yesterday', () => {
    const y = prevDay(today)
    expect(streak([today, y, prevDay(y)], today)).toBe(3)
    expect(streak([y, prevDay(y)], today)).toBe(2)
    expect(streak([prevDay(y)], today)).toBe(0)
    expect(streak([], today)).toBe(0)
  })
})

describe('scheduling', () => {
  it('a new chord comes back tomorrow', async () => {
    await db.progress.clear()
    await introduce(key(5), NOW)
    const p = await db.progress.get(key(5))
    expect(dayKey(p!.due)).toBe(dayKey(new Date(NOW.getTime() + DAY)))
  })
  it('schedules in whole days, longer after good answers', () => {
    const first = schedule(undefined, 'good', NOW)
    const days = (d: Date) => (d.getTime() - NOW.getTime()) / DAY
    expect(days(first.due)).toBeGreaterThanOrEqual(1)
    const missed = schedule(first, 'missed', first.due)
    const easy = schedule(first, 'easy', first.due)
    expect(easy.due.getTime()).toBeGreaterThan(missed.due.getTime())
  })
})

describe('database', () => {
  beforeEach(async () => {
    await Promise.all([db.progress.clear(), db.attempts.clear(), db.sessions.clear()])
  })
  it('introduces, reviews and records changes', async () => {
    await introduce(key(0), NOW)
    await introduce(key(0), NOW) // twice is harmless
    await review(key(0), 'shaky', new Date(NOW.getTime() + DAY))
    await recordChanges(pairKey(key(0), key(1)), 14)
    await recordChanges(pairKey(key(0), key(1)), 17)
    const p = await db.progress.get(key(0))
    expect(p?.lastGrade).toBe('shaky')
    expect(await db.attempts.count()).toBe(4)
    expect(pairBests(await db.attempts.toArray()).get(pairKey(key(0), key(1)))).toBe(17)
  })
  it('backs up and restores everything, dates included', async () => {
    await introduce(key(0), NOW)
    const json = JSON.parse(JSON.stringify(await exportAll()))
    await db.progress.clear()
    await importAll(json)
    const p = await db.progress.get(key(0))
    expect(p?.due).toBeInstanceOf(Date)
    expect(pathItem(p!.key)?.name).toBe('Em')
    await expect(importAll({ hello: 1 })).rejects.toThrow('not a Fret backup')
  })
})

describe('progression runs', () => {
  it('best tempo only counts runs that went well', async () => {
    const { recordRun } = await import('./db')
    const { runBests } = await import('./stats')
    await db.attempts.clear()
    await recordRun({ prog: 'two', key: 4, capo: 0, bpm: 60, correct: 8, total: 8, mic: true }, NOW)
    await recordRun({ prog: 'two', key: 4, capo: 0, bpm: 80, correct: 3, total: 8, mic: true }, NOW)
    await recordRun({ prog: 'two', key: 4, capo: 0, bpm: 68, correct: 7, total: 8, mic: false }, NOW)
    expect(runBests(await db.attempts.toArray()).get('two@4')).toBe(68)
  })
})

describe('play it records', () => {
  it('keeps found, total and the average time', async () => {
    const { recordPlay } = await import('./db')
    const { playHistory } = await import('./stats')
    await db.attempts.clear()
    await recordPlay(4, 6, 2350, NOW)
    await recordPlay(6, 6, undefined, NOW)
    const h = playHistory(await db.attempts.toArray())
    expect(h).toEqual([
      { day: dayKey(NOW), correct: 4, total: 6, seconds: 2.4 },
      { day: dayKey(NOW), correct: 6, total: 6, seconds: null },
    ])
  })
})
