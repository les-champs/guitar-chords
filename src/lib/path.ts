import { PATH } from '../data/path'
import { chordId, chordName, parseChord, type Chord } from './theory/chords'
import { voicingsFor } from './theory/library'
import { STANDARD } from './theory/tunings'
import { assignFingers, difficulty, formatFrets, parseFrets, type Voicing } from './theory/voicings'

/** One step on the path: a chord and the shape to learn for it. */
export interface PathItem {
  /** "4:m@022000": chord id and shape. Saved in progress records. */
  key: string
  chord: Chord
  voicing: Voicing
  name: string
  stage: number
  /** Position along the whole path, from 0. */
  index: number
}

export const itemKey = (chord: Chord, frets: number[]) => `${chordId(chord)}@${formatFrets(frets)}`

/** The curated version of the shape (with its fingering), or one worked out for it. */
function shapeFor(chord: Chord, frets: number[]): Voicing {
  const key = frets.join(',')
  const known = voicingsFor(chord, STANDARD, 4).find((v) => v.frets.join(',') === key)
  if (known) return known
  const hand = assignFingers(frets) ?? { fingers: frets.map(() => 0) }
  return { frets, ...hand, difficulty: difficulty(frets, hand) }
}

export const PATH_ITEMS: PathItem[] = PATH.flatMap((stage, s) =>
  stage.items.map(([name, fretStr]) => {
    const chord = parseChord(name)
    if (!chord) throw new Error(`Bad chord on the path: ${name}`)
    const frets = parseFrets(fretStr)
    return { key: itemKey(chord, frets), chord, voicing: shapeFor(chord, frets), name: chordName(chord), stage: s, index: 0 }
  }),
).map((item, index) => ({ ...item, index }))

const byKey = new Map(PATH_ITEMS.map((i) => [i.key, i]))

export function pathItem(key: string): PathItem | undefined {
  return byKey.get(key)
}

/** "G ↔ C". Pair keys are the two item keys, sorted, joined by "|". */
export function pairKey(a: string, b: string): string {
  return [a, b].sort().join('|')
}

export function pairItems(key: string): [PathItem, PathItem] | null {
  const [a, b] = key.split('|').map((k) => byKey.get(k))
  return a && b ? [a, b] : null
}

export function pairName(key: string): string {
  const items = pairItems(key)
  return items ? `${items[0].name} ↔ ${items[1].name}` : key
}

/** An item's label when the same chord appears twice on the path (small F vs. barre F). */
export function itemLabel(item: PathItem): string {
  const twins = PATH_ITEMS.filter((i) => i.name === item.name)
  if (twins.length < 2) return item.name
  return `${item.name} (${formatFrets(item.voicing.frets)})`
}
