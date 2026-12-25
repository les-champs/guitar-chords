import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Section, Song } from '../lib/db'
import type { Cursor, Step } from '../lib/song'
import { pretty } from '../lib/theory/notes'
import { beforeOf, chordsOver, moveOver, nudgeOver, passesOf, putOver, setLyrics, wordsOf, type Before, type Over } from '../lib/words'
import type { EditOptions } from '../lib/songs'
import { Field } from './ui'

interface Props {
  section: Section
  bar: number
  /** The selected chord here, or null when you're in another section. */
  cursor: number | null
  now: Step | null
  onSelect: (c: Cursor, sound?: boolean) => void
  edit: (f: (s: Song) => Song, options?: EditOptions) => void
}

/** How far above a word its chord sits. */
const RISE = 17

/**
 * A section's lyrics, with its chords over their words. The words are one plain text field, always:
 * the same words lie over it unseen, only to measure where each one is, and the chords go there.
 */
export function Lyrics({ section, bar, cursor, now, onSelect, edit }: Props) {
  const { id, lyrics = '' } = section
  // While you drag a chord: the word it's over so far.
  const [drag, setDrag] = useState<Over | null>(null)
  const shown = useMemo(() => (drag ? putOver(section, bar, drag.i, drag.pass, drag.word) : section), [section, bar, drag])
  const words = useMemo(() => wordsOf(lyrics), [lyrics])
  const over = useMemo(() => chordsOver(shown, bar), [shown, bar])
  const passes = passesOf(shown, bar)
  const layer = useRef<HTMLDivElement>(null)
  const typing = useRef<Before | undefined>(undefined)
  const dragged = useRef(false)

  /** Each chord goes to its word, or as near as the chord before it leaves room for. */
  const lay = () => {
    const box = layer.current
    if (!box) return
    const frame = box.getBoundingClientRect()
    const spots = [...box.querySelectorAll<HTMLElement>('[data-word]')].map((e) => e.getBoundingClientRect())
    const rows = new Map<number, { el: HTMLElement; top: number; left: number; width: number }[]>()
    box.querySelectorAll<HTMLElement>('.over').forEach((el, n) => {
      const r = spots[over[n]?.word]
      if (!r) return
      const top = Math.round(r.top - frame.top)
      const left = r.left - frame.left + (words[over[n].word].end ? 8 : -3)
      rows.set(top, [...(rows.get(top) ?? []), { el, top, left, width: el.offsetWidth }])
    })
    for (const row of rows.values()) {
      let free = -3
      for (const c of row) {
        c.left = Math.max(c.left, free)
        free = c.left + c.width + 2
      }
      let edge = frame.width
      for (const c of row.reverse()) {
        c.left = Math.min(c.left, edge - c.width)
        edge = c.left - 2
        c.el.style.transform = `translate(${c.left}px, ${c.top - RISE}px)`
      }
    }
  }
  const latest = useRef(lay)
  useLayoutEffect(() => {
    latest.current = lay
    lay()
  })
  useEffect(() => {
    if (!layer.current) return
    const again = () => latest.current()
    const size = new ResizeObserver(again)
    size.observe(layer.current)
    void document.fonts?.ready.then(again)
    return () => size.disconnect()
  }, [over.length > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  /** The word under the pointer, or the nearest one; a chord's own line is the words below it. */
  const wordAt = (x: number, y: number) => {
    let best = { word: 0, far: Infinity }
    layer.current?.querySelectorAll('[data-word]').forEach((e, word) => {
      const r = e.getBoundingClientRect()
      const dy = Math.max(r.top - RISE - 5 - y, 0, y - r.bottom)
      const dx = Math.max(r.left - x, 0, x - r.right)
      const far = dy * 1000 + dx
      if (far < best.far) best = { word, far }
    })
    return best.word
  }

  const grab = (o: Over) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    const { clientX: x0, clientY: y0, currentTarget: key } = e
    let word: number | null = null
    dragged.current = false
    const move = (m: PointerEvent) => {
      if (!dragged.current) {
        if (Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return
        dragged.current = true
        onSelect({ section: id, at: o.i }, false)
        key.focus({ preventScroll: true })
      }
      word = wordAt(m.clientX, m.clientY)
      setDrag({ ...o, word })
    }
    const done = (drop: boolean) => () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      if (!dragged.current) return
      const to = word
      if (drop && to != null) edit((s) => moveOver(s, id, o.i, o.pass, to))
      // Let the saved place arrive before letting go of the dragged one.
      setTimeout(() => setDrag(null), 60)
    }
    const up = done(true)
    const cancel = done(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
  }

  const target = drag && over.find((o) => o.i === drag.i && o.pass === drag.pass)?.word
  return (
    <div className={`lyrics${over.length ? ' sung' : ''}`}>
      <Field
        lines
        tall={over.length > 0}
        className="sheet-text"
        value={lyrics}
        onFocus={() => (typing.current = beforeOf(section))}
        onSave={(text) => edit((s) => setLyrics(s, id, text, typing.current), { tag: `lyrics:${id}` })}
        placeholder="Lyrics"
        label={`${section.name} lyrics`}
      />
      {over.length > 0 && (
        <div className="overs" ref={layer}>
          <div className="sheet-text measure" aria-hidden="true">
            {lyrics.split('\n').map((line, l) => {
              const first = words.findIndex((w) => w.line === l)
              const parts = line.split(/(\s+)/)
              const spans = parts.map((t, k) => {
                if (!t.trim()) return t
                const word = first + parts.slice(0, k).filter((p) => p.trim()).length
                return (
                  <span key={k} data-word={word} className={target === word ? 'target' : undefined}>
                    {t}
                  </span>
                )
              })
              return (
                <div key={l}>
                  {spans}
                  {first < 0 ? '\u200b' : <span data-word="end" />}
                </div>
              )
            })}
          </div>
          {over.map((o) => {
            const { name } = section.chords[o.i]
            const playing = now?.at === o.i && now.pass % passes === o.pass
            const word = words[o.word]
            return (
              <button
                key={`${o.pass}:${o.i}`}
                className={`over mono${cursor === o.i ? ' on' : ''}${playing ? ' now' : ''}${drag?.i === o.i && drag.pass === o.pass ? ' held' : ''}`}
                aria-label={`${name} ${word.end ? 'after the line' : `on ${word.text}`}`}
                onPointerDown={grab(o)}
                onClick={(e) => {
                  if (dragged.current) return void (dragged.current = false)
                  // Safari doesn't focus a button you click, and the arrows move the one with the focus.
                  e.currentTarget.focus({ preventScroll: true })
                  onSelect({ section: id, at: o.i })
                }}
                onKeyDown={(e) => {
                  if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.shiftKey || e.metaKey || e.ctrlKey) return
                  e.preventDefault()
                  const dir = e.key === 'ArrowRight' ? 1 : -1
                  edit((s) => nudgeOver(s, id, o.i, o.pass, dir), { tag: `over:${id}` })
                }}
              >
                {pretty(name)}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
