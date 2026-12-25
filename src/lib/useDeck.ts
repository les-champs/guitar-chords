import { useState } from 'react'
import type { Recording } from './db'
import { readLocal } from './local'
import type { TakePlace } from './song'
import { showToast } from './toast'
import { useKeys } from './useKeys'

/** The recording you last played and where you were in it: it carries on from there. */
export interface Spot {
  id: number
  at: number
}
export const SPOT = 'recording'
const SKIP = 5

/** What every recording of the song shares. One plays at a time; chords can be played over it. */
export interface Deck {
  players: Map<number, HTMLAudioElement>
  toggle: (el: HTMLAudioElement | undefined) => void
  /** The one the keys are for: the last played, or just recorded. */
  now: number | undefined
  onPlay: (id: number) => void
  /** Put one in a section, or (null) back under the sheet. */
  onPlace: (id: number, to: TakePlace | null) => void
}

/** The keys, and what `Takes` needs. `list`: the song's recordings, from top to bottom. */
export function useDeck(list: Recording[], onPlace: Deck['onPlace'], onFlip: (id: number) => void): Deck {
  const [players] = useState(() => new Map<number, HTMLAudioElement>())
  const [last, setLast] = useState(() => readLocal<Spot | null>(SPOT, null)?.id)
  const now = (list.find((r) => r.id === last) ?? list[0])?.id
  const current = () => (now == null ? undefined : players.get(now))

  const toggle = (el: HTMLAudioElement | undefined) => {
    if (!el) return
    if (!el.paused) return el.pause()
    for (const other of players.values()) if (other !== el) other.pause()
    el.play().catch((e: unknown) => {
      // Paused again before it got going: nothing wrong.
      if (!(e instanceof Error && e.name === 'AbortError')) showToast('That recording can’t be played.')
    })
  }
  const skip = (seconds: number) => {
    const el = current()
    if (el) el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + seconds))
  }
  useKeys((k) => {
    if (now == null) return false
    if (k === 'p') toggle(current())
    else if (k === 'P') onFlip(now)
    else if (k === '[') skip(-SKIP)
    else if (k === ']') skip(SKIP)
    else return false
  })
  return { players, toggle, now, onPlay: setLast, onPlace }
}
