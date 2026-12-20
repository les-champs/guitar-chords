import type { Shelved } from './db'
import { shelfSub, shelfTitle } from './shelf'
import { chordFromId, chordId, chordLongName, chordName, parseChord, type Chord } from './theory/chords'
import type { LibraryChord } from './theory/library'

/** Lower case, ♯/♭ written as #/b: so "F♯m" and "f#m" match. */
export const norm = (s: string) => s.toLowerCase().replace(/♯/g, '#').replace(/♭/g, 'b').trim()

/**
 * Chords matching what you typed: an exact name first ("Bm7", "C/G"), then names that
 * start with it or are that chord type ("maj7"), then spoken names that contain every word
 * ("f# minor", "sus").
 * Most useful first.
 */
export function searchChords(query: string, chords: LibraryChord[], limit = 8): LibraryChord[] {
  const q = norm(query)
  if (!q) return []
  const out: LibraryChord[] = []
  const parsed = parseChord(query)
  if (parsed) {
    const id = chordId(parsed)
    // Slash chords aren't in the list (there are too many): make one up.
    out.push(chords.find((c) => c.id === id) ?? { chord: parsed, id, name: chordName(parsed), tier: 4, rank: 0 })
  }
  const words = q.split(/\s+/)
  const matched = chords.filter((c) => {
    if (out.some((o) => o.id === c.id)) return false
    const name = norm(c.name)
    const long = norm(chordLongName(c.chord))
    // Just the chord type ("maj7", "sus4", "m7b5"): that type on every root.
    const types = [c.chord.quality.suffix, ...(c.chord.quality.aliases ?? [])].map(norm).filter(Boolean)
    return name.startsWith(q) || types.some((t) => t === q) || long.includes(q) || words.every((w) => long.includes(w))
  })
  out.push(...[...matched].sort((a, b) => a.rank - b.rank).slice(0, Math.max(0, limit - out.length)))
  return out
}

export interface ShelfHit {
  item: Shelved
  chord: Chord
}

/** Your favourite and custom shapes whose name matches (all of them when nothing is typed). */
export function searchShelf(query: string, items: Shelved[] | undefined): ShelfHit[] {
  const q = norm(query)
  const words = q.split(/\s+/)
  const out: ShelfHit[] = []
  for (const item of items ?? []) {
    const chord = chordFromId(item.chord)
    if (!chord) continue
    const name = norm(shelfTitle(item))
    const text = `${name} ${norm(chordLongName(chord))} ${shelfSub(item)} ${item.kind === 'fav' ? 'favourite favorite' : 'custom mine'}`
    if (!q || name.startsWith(q) || words.every((w) => text.includes(w))) out.push({ item, chord })
  }
  return out
}
