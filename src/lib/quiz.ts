import { PATH_ITEMS, pathItem, type PathItem } from './path'

const QUESTIONS = 6

export interface Question {
  item: PathItem
  choices: string[]
}

export function shuffle<T>(xs: T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Questions from your chords; wrong answers from your chords too, topped up from the next ones on the path. */
export function makeQuiz(keys: string[], n = QUESTIONS): Question[] {
  const pool = keys.map(pathItem).filter((i): i is PathItem => !!i)
  // One shape per chord name (no asking "F" twice in a row for the two F shapes).
  const unique = [...new Map(pool.map((i) => [i.name, i])).values()]
  const names = [...new Set([...unique.map((i) => i.name), ...PATH_ITEMS.map((i) => i.name)])]
  const picks: PathItem[] = []
  while (picks.length < n && unique.length) picks.push(...shuffle(unique))
  return picks.slice(0, n).map((item) => {
    const others = shuffle(names.filter((x) => x !== item.name).slice(0, Math.max(6, unique.length + 2))).slice(0, 3)
    return { item, choices: shuffle([item.name, ...others]) }
  })
}
