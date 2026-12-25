import type { Section, Song, SongChord } from './db'

/**
 * Chords over the words: which word each chord of a section lands on. Until you move one they're
 * spread over the lines by their lengths; moving one keeps all of the section's where they are
 * (`SongChord.over`), and from then on they stay with their words when the lyrics change.
 */

/** A place a chord can land on: a word, or the end of a line (after its last word). */
export interface Word {
  text: string
  /** Which line of the lyrics, blank ones counted too. */
  line: number
  /** Where it starts in its line, in letters. */
  from: number
  end: boolean
}

/** The words of the lyrics, with the end of each line as one more. Blank lines have none. */
export function wordsOf(lyrics = ''): Word[] {
  return lyrics.split('\n').flatMap((text, line) => {
    const words: Word[] = [...text.matchAll(/\S+/g)].map((m) => ({ text: m[0], line, from: m.index, end: false }))
    return words.length ? [...words, { text: '', line, from: text.trimEnd().length + 1, end: true }] : []
  })
}

/** A chord over the words: which chord, which time through the section, and the word (from `wordsOf`). */
export interface Over {
  i: number
  pass: number
  word: number
}

/** Little words are seldom where a chord changes: "I LEFT my name on the KITCHEN door". */
const LITTLE = new Set('a an the and or but so to of in on at by for from with as if is am are was be it its it’s i i’m i’ll i’ve my your his her our their me you he she we they that this'.split(' '))
const isLittle = (text: string) => LITTLE.has(text.toLowerCase().replaceAll("'", '’').replace(/[^\p{L}’]/gu, ''))

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** How long the section is, in beats: it always fills its last bar. */
const lengthOf = (x: Section, bar: number) => Math.ceil(x.chords.reduce((n, c) => n + c.beats, 0) / bar) * bar

/**
 * How many times through the chords the words go. A section played twice can have words for both
 * times, or one set sung twice: whichever makes a line closer to two bars, the usual length.
 */
export function passesOf(x: Section, bar: number): number {
  const times = x.repeat ?? 1
  if (times === 1) return 1
  if (x.chords.some((c) => c.over?.slice(1, times).some((w) => w != null))) return times
  const lines = new Set(wordsOf(x.lyrics).map((w) => w.line)).size
  if (!lines) return 1
  const off = (passes: number) => Math.abs(Math.log2((lengthOf(x, bar) * passes) / bar / lines / 2))
  return off(times) < off(1) ? times : 1
}

/** Every chord over its word, in the order they're played. */
export function chordsOver(x: Section, bar: number): Over[] {
  const words = wordsOf(x.lyrics)
  if (!words.length || !x.chords.length) return []
  const passes = passesOf(x, bar)
  const length = lengthOf(x, bar)
  const lines = [...new Set(words.map((w) => w.line))]

  /** The word sung about when a chord starts, if every line takes as long. */
  const guess = (beat: number) => {
    const at = (beat / (length * passes)) * lines.length
    const line = Math.min(lines.length - 1, Math.floor(at + 1e-9))
    const inLine = words.flatMap((w, n) => (w.line === lines[line] ? [n] : []))
    const letters = words[inLine[inLine.length - 1]].from
    const off = (n: number) => Math.abs(words[n].from / letters - (at - line)) + (isLittle(words[n].text) ? 0.2 : 0)
    let best = inLine[0]
    for (const n of inLine) if (!words[n].end && off(n) < off(best) - 1e-9) best = n
    return best
  }

  const all = Array.from({ length: passes }, (_, pass) => {
    let beat = pass * length
    return x.chords.map((c, i) => {
      const over = { i, pass, kept: c.over?.[pass] ?? null, guess: guess(beat) }
      beat += c.beats
      return over
    })
  }).flat()

  // In order, always: a chord never lands before the one it follows, or after one that's kept further on.
  let least = 0
  return all.map(({ i, pass, kept, guess }, n) => {
    const next = all.slice(n + 1).find((o) => o.kept != null)?.kept ?? words.length - 1
    const word = clamp(kept ?? Math.min(guess, Math.max(next, least)), least, words.length - 1)
    least = word
    return { i, pass, word }
  })
}

/** Put a chord over another word, as far as its neighbours let it. All of the section's stay put from then on. */
export function putOver(x: Section, bar: number, i: number, pass: number, word: number): Section {
  const all = chordsOver(x, bar)
  const n = all.findIndex((o) => o.i === i && o.pass === pass)
  if (n < 0) return x
  const to = clamp(word, all[n - 1]?.word ?? 0, all[n + 1]?.word ?? wordsOf(x.lyrics).length - 1)
  if (to === all[n].word) return x
  all[n] = { ...all[n], word: to }
  return { ...x, chords: x.chords.map((c, j) => ({ ...c, over: all.filter((o) => o.i === j).map((o) => o.word) })) }
}

const inSection = (s: Song, id: string, f: (x: Section) => Section): Song => {
  const sections = s.sections.map((x) => (x.id === id ? f(x) : x))
  return sections.some((x, i) => x !== s.sections[i]) ? { ...s, sections } : s
}

export const moveOver = (s: Song, id: string, i: number, pass: number, word: number): Song => inSection(s, id, (x) => putOver(x, s.bar, i, pass, word))

/** One word along or back. */
export const nudgeOver = (s: Song, id: string, i: number, pass: number, dir: 1 | -1): Song =>
  inSection(s, id, (x) => {
    const now = chordsOver(x, s.bar).find((o) => o.i === i && o.pass === pass)
    return now ? putOver(x, s.bar, i, pass, now.word + dir) : x
  })

// ── Changing the words ──

/**
 * Where each old word is in the new lyrics. A word that was changed is the one in its place; one taken
 * out is the word after it; null when its whole line went.
 */
export function followWords(before: string | undefined, after: string): (number | null)[] {
  const key = (w: Word) => (w.end ? '\n' : w.text)
  const a = wordsOf(before).map(key)
  const b = wordsOf(after).map(key)
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  // The longest run of words the two middles share, in order.
  const m = a.length - head - tail
  const n = b.length - head - tail
  const best = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) best[i][j] = a[head + i] === b[head + j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
  const to: (number | null)[] = a.map((_, i) => (i < head ? i : i >= a.length - tail ? i - a.length + b.length : null))
  /** Old words i0–i1 were replaced by new words j0–j1. */
  const replaced = (i0: number, i1: number, j0: number, j1: number) => {
    for (let i = i0; i < i1; i++) {
      if (j1 > j0) to[head + i] = head + j0 + Math.floor(((i - i0) * (j1 - j0)) / Math.max(i1 - i0, j1 - j0))
      else if (!a.slice(head + i0, head + i1).includes('\n') && b.length) to[head + i] = Math.min(head + j0, b.length - 1)
    }
  }
  let [i, j, i0, j0] = [0, 0, 0, 0]
  while (i < m && j < n) {
    if (a[head + i] === b[head + j]) {
      replaced(i0, i, j0, j)
      to[head + i++] = head + j++
      ;[i0, j0] = [i, j]
    } else if (best[i + 1][j] >= best[i][j + 1]) i++
    else j++
  }
  replaced(i0, m, j0, n)
  return to
}

/** The lyrics and where the chords were kept, from when you started typing. */
export interface Before {
  lyrics?: string
  over: SongChord['over'][]
}

export const beforeOf = (x: Section): Before => ({ lyrics: x.lyrics, over: x.chords.map((c) => c.over) })

/**
 * New lyrics, with the chords you've placed staying on their words. Compared with how it was when you
 * started typing, not one letter ago: a word retyped from nothing is still the same place.
 */
export function setLyrics(s: Song, id: string, lyrics: string, before?: Before): Song {
  return inSection(s, id, (x) => {
    if (!x.chords.some((c) => c.over) && !before?.over.some(Boolean)) return { ...x, lyrics }
    const from = before?.over.length === x.chords.length ? before : beforeOf(x)
    const to = followWords(from.lyrics, lyrics)
    return {
      ...x,
      lyrics,
      chords: x.chords.map((c, i) => {
        const over = from.over[i]?.map((w) => (w == null ? null : (to[w] ?? null)))
        return { ...c, over: over?.some((w) => w != null) ? over : undefined }
      }),
    }
  })
}

// ── On paper ──

export interface SungWord extends Word {
  /** The names of the chords over it. */
  chords: string[]
}

/** The lyrics line by line, each word with its chords. A blank line is an empty one. */
export function sungLines(x: Section, bar: number): SungWord[][] {
  const words = wordsOf(x.lyrics).map((w): SungWord => ({ ...w, chords: [] }))
  for (const o of chordsOver(x, bar)) words[o.word].chords.push(x.chords[o.i].name)
  return (x.lyrics ?? '').trimEnd().split('\n').map((_, line) => words.filter((w) => w.line === line))
}

/** The lyrics as plain text, with a line of chords above each line that has any. */
export function sungText(x: Section, bar: number): string {
  const lines = (x.lyrics ?? '').trimEnd().split('\n')
  return sungLines(x, bar)
    .flatMap((words, n) => {
      let above = ''
      for (const w of words) for (const name of w.chords) above = `${above ? `${above} ` : ''}`.padEnd(w.from) + name
      return above ? [above, lines[n].trimEnd()] : [lines[n].trimEnd()]
    })
    .join('\n')
}
