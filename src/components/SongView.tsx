import { useEffect, useMemo, useRef, useState } from 'react'
import type { Section, Song, SongChord } from '../lib/db'
import { hear } from '../lib/hand'
import { audioContext } from '../lib/audio/synth'
import { scrollToCurrent } from '../lib/display'
import {
  addSection,
  allChordsOf,
  BARS_PER_ROW,
  capoOptions,
  changeChord,
  chartText,
  chordAt,
  chordOf,
  editSection,
  insertChords,
  lengthsFor,
  MAX_CAPO,
  maxBeats,
  moveCapo,
  moveChord,
  moveSection,
  newId,
  newSection,
  nextSectionName,
  removeChord,
  removeSection,
  rowsOf,
  SECTION_NAMES,
  setBar,
  setBeats,
  songKey,
  songTitle,
  songTuning,
  stepCursor,
  TIME,
  timelineOf,
  transpose,
  tuningOf,
  type Cursor,
} from '../lib/song'
import type { EditOptions } from '../lib/songs'
import { chordFromId } from '../lib/theory/chords'
import { keyLabel, numeralFor } from '../lib/theory/key'
import { voicingFrom, voicingsFor } from '../lib/theory/library'
import { mod12, pretty } from '../lib/theory/notes'
import { tuningById, tuningTag } from '../lib/theory/tunings'
import { formatFrets, voicingNotes } from '../lib/theory/voicings'
import { showToast } from '../lib/toast'
import { useKeys } from '../lib/useKeys'
import { usePlayer } from '../lib/usePlayer'
import { ChordDiagram } from './ChordDiagram'
import { Field, Icon, Select, Stepper } from './ui'

// ── Left panel ──

interface ListProps {
  songs: Song[]
  current: Song
  onPick: (id: number) => void
  onNew: () => void
  onSettings: () => void
  /** It's been a while since the last backup. */
  overdue: boolean
  /** The shape editor has the keyboard. */
  editing: boolean
}

export function SongList({ songs, current, onPick, onNew, onSettings, overdue, editing }: ListProps) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => scrollToCurrent(list.current), [current.id])
  useKeys((k) => {
    if (k === 'n' && !editing) onNew()
    else return false
  })
  return (
    <>
      <div className="source-head">
        <button className="key fill" onClick={onNew}>
          New song <kbd>N</kbd>
        </button>
        <button className="key icon-key" onClick={onSettings} aria-label={overdue ? 'Settings (backup due)' : 'Settings'} title={overdue ? 'Settings: backup due' : 'Settings ,'}>
          <Icon name="gear" />
          {overdue && <span className="dot" />}
        </button>
      </div>
      <div className="list" ref={list}>
        {songs.map((s) => (
          <button key={s.id} className="row two" aria-current={s.id === current.id} onClick={() => onPick(s.id!)}>
            <span className="row-name">{songTitle(s)}</span>
            <span className="row-sub mono">{pretty(allChordsOf(s).slice(0, 8).map((c) => c.name).join(' ')) || ' '}</span>
          </button>
        ))}
      </div>
    </>
  )
}

// ── Middle panel ──

interface ScreenProps {
  song: Song
  cursor: Cursor
  onCursor: (c: Cursor) => void
  edit: (f: (s: Song) => Song, options?: EditOptions) => void
  /** A chord of the song goes in hand when you select it. */
  onTake: (c: SongChord) => void
  /** Swap the selected chord for the one in hand. */
  onReplace: () => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  loop: boolean
  onLoop: () => void
  click: boolean
  onClick: () => void
  lefty: boolean
  onDuplicate: () => void
  onDelete: () => void
  /** While a shape is being edited: the neck, under the sheet. The editor has the keyboard then. */
  neck?: React.ReactNode
}

export function SongScreen({ song, cursor, onCursor, edit, onTake, onReplace, canUndo, canRedo, onUndo, onRedo, loop, onLoop, click, onClick, lefty, onDuplicate, onDelete, neck }: ScreenProps) {
  const key = useMemo(() => songKey(song), [song])
  const picked = chordAt(song, cursor)
  const usual = songTuning(song)
  // The section it started from: picking a chord somewhere else doesn't move a loop that's playing.
  const [playFrom, setPlayFrom] = useState(cursor.section)
  const from = song.sections.some((x) => x.id === playFrom) ? playFrom : song.sections[0].id
  const part = useMemo(() => timelineOf(song, from, loop), [song, from, loop])
  const player = usePlayer({
    part,
    notes: (s) => {
      const c = chordAt(song, s)
      return c ? voicingNotes(c.frets, tuningOf(c)).map((n) => (n == null ? null : n + song.capo)) : []
    },
    bar: song.bar,
    bpm: song.tempo,
    loop,
    click,
  })
  const play = () => {
    if (!player.playing) setPlayFrom(cursor.section)
    // Browsers only let sound start during the key press itself.
    audioContext()
    // The section to play from has to be in place before it starts.
    requestAnimationFrame(player.toggle)
  }

  const select = (c: Cursor, sound = true) => {
    onCursor(c)
    const chord = chordAt(song, c)
    if (!chord) return
    onTake(chord)
    if (sound && !player.playing) hear(chord.frets, tuningOf(chord), song.capo)
  }
  const move = (to: Cursor, from: Cursor = cursor) => {
    const r = moveChord(song, from, to)
    if (r.song === song) return
    onCursor(r.cursor)
    edit((s) => moveChord(s, from, to).song)
  }
  /** One place along, and into the next section from the end of this one. */
  const nudge = (dir: 1 | -1) => {
    if (!picked) return
    const i = song.sections.findIndex((x) => x.id === cursor.section)
    const n = song.sections[i].chords.length
    if (dir === 1 && cursor.at === n - 1) {
      if (song.sections[i + 1]) move({ section: song.sections[i + 1].id, at: -1 })
    } else if (dir === -1 && cursor.at === 0) {
      const prev = song.sections[i - 1]
      if (prev) move({ section: prev.id, at: prev.chords.length - 1 })
    } else move({ section: cursor.section, at: dir === 1 ? cursor.at + 1 : cursor.at - 2 })
  }
  const along = (dir: 1 | -1, carry: boolean) => {
    if (carry) nudge(dir)
    else select(stepCursor(song, cursor, dir))
  }
  const flip = (dir: 1 | -1) => {
    const chord = picked && chordFromId(picked.chord)
    if (!picked || !chord) return
    const shapes = voicingsFor(chord, tuningOf(picked))
    if (!shapes.length) return
    const i = shapes.findIndex((v) => v.frets.join() === picked.frets.join())
    const { frets } = shapes[i < 0 ? 0 : (i + dir + shapes.length) % shapes.length]
    edit((s) => changeChord(s, cursor, { frets }), { tag: `shape:${cursor.section}:${cursor.at}` })
    onTake({ ...picked, frets })
    hear(frets, tuningOf(picked), song.capo)
  }
  const beats = (n: number) => picked && edit((s) => setBeats(s, cursor, n), { tag: `beats:${cursor.section}:${cursor.at}` })
  const remove = () => {
    if (!picked) return
    onCursor({ section: cursor.section, at: cursor.at === 0 && song.sections.find((x) => x.id === cursor.section)!.chords.length > 1 ? 0 : cursor.at - 1 })
    edit((s) => removeChord(s, cursor))
  }
  const twice = () => {
    if (!picked) return
    onCursor({ section: cursor.section, at: cursor.at + 1 })
    edit((s) => insertChords(s, cursor, [{ ...picked }]))
  }
  const add = (name: string) => {
    const section = newSection(name)
    onCursor({ section: section.id, at: -1 })
    edit((s) => addSection(s, section))
  }
  const tempo = (d: number) => edit((s) => ({ ...s, tempo: Math.max(30, Math.min(240, s.tempo + d)) }), { tag: 'tempo' })
  const capo = (d: number) => edit((s) => ({ ...s, capo: Math.max(0, Math.min(MAX_CAPO, s.capo + d)) }), { tag: 'capo' })
  /** Change every chord at once; the selected one stays in hand, as it is now. */
  const recast = (f: (s: Song) => Song, options?: EditOptions) => {
    edit(f, options)
    if (picked) onTake(chordAt(f(song), cursor)!)
  }
  const shiftKey = (d: number) => recast((s) => transpose(s, d), { tag: 'key' })

  useKeys((k, e) => {
    if (k === ' ' && (!neck || player.playing)) play()
    // Shift and an arrow is for finding a chord.
    else if (neck || (e.shiftKey && k.startsWith('Arrow'))) return false
    else if (k === 'ArrowRight' || k === 'ArrowLeft') along(k === 'ArrowRight' ? 1 : -1, e.altKey)
    else if (k === 'ArrowUp') flip(-1)
    else if (k === 'ArrowDown') flip(1)
    else if (k === 'Backspace' || k === 'Delete') remove()
    else if (k === 'd') twice()
    else if (k === 'r') onReplace()
    else if (k === 's') add(nextSectionName(song))
    else if (k === 'l') onLoop()
    else if (k === 'm') onClick()
    else if (k === '+' || k === '=') tempo(2)
    else if (k === '-') tempo(-2)
    else if (/^[1-8]$/.test(k)) beats(Number(k))
    else return false
  })

  // Keep the chord you're on (or hearing) in view, scrolling only the sheet.
  const sheet = useRef<HTMLDivElement>(null)
  const see = player.now ?? cursor
  const seeKey = `${see.section}:${see.at}:${allChordsOf(song).length}:${!!neck}`
  useEffect(() => {
    const box = sheet.current
    const at = box?.querySelector<HTMLElement>(`[data-tile="${see.section}:${see.at}"]`) ?? box?.querySelector<HTMLElement>(`[data-sec="${see.section}"]`)
    if (!box || !at) return
    const b = box.getBoundingClientRect()
    const r = at.getBoundingClientRect()
    if (r.top < b.top + 34) box.scrollTop += r.top - b.top - 34
    else if (r.bottom > b.bottom - 12) box.scrollTop += r.bottom - b.bottom + 12
  }, [seeKey]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className={`mod screen${neck ? ' editing' : ''}`} aria-label="Song">
      <div className="song-head">
        <Field key={song.id} className="song-title" value={song.title} onSave={(title) => edit((s) => ({ ...s, title }), { tag: 'title' })} placeholder="Untitled" label="Song title" />
        <Stepper label="Key" down="Transpose down" up="Transpose up" onDown={() => shiftKey(-1)} onUp={() => shiftKey(1)} atMin={!key} atMax={!key}>
          {key ? pretty(keyLabel(key)) : '–'}
        </Stepper>
        <Stepper label="Capo" down="Capo down a fret" up="Capo up a fret" onDown={() => capo(-1)} onUp={() => capo(1)} atMin={song.capo <= 0} atMax={song.capo >= MAX_CAPO} title={song.capo && key ? `Sounds in ${pretty(keyLabel({ ...key, pc: mod12(key.pc + song.capo) }))}` : undefined}>
          {song.capo}
          {song.capo > 0 && key && <i> → {pretty(keyLabel({ ...key, pc: mod12(key.pc + song.capo) }))}</i>}
        </Stepper>
        <span className="pair">
          <button className="key icon-key" onClick={onUndo} disabled={!canUndo} aria-label="Undo" title="Undo ⌘Z">
            <Icon name="undo" />
          </button>
          <button className="key icon-key" onClick={onRedo} disabled={!canRedo} aria-label="Redo" title="Redo ⇧⌘Z">
            <Icon name="redo" />
          </button>
        </span>
        <SongMenu song={song} onCapo={(to) => recast((s) => moveCapo(s, to))} onDuplicate={onDuplicate} onDelete={onDelete} />
      </div>

      <div className="lcd sheet" ref={sheet}>
        <div className="print-head">
          <h1>{songTitle(song)}</h1>
          <p>{[key && `Key ${pretty(keyLabel(key))}`, song.capo > 0 && `Capo ${song.capo}`, TIME[song.bar], `${song.tempo} bpm`].filter(Boolean).join(' · ')}</p>
        </div>
        {usual && usual !== 'standard' && <div className="sheet-tuning mono">{pretty(tuningTag(tuningById(usual)))}</div>}
        {song.sections.map((sec, i) => (
          <SheetSection
            key={sec.id}
            section={sec}
            first={i === 0}
            last={i === song.sections.length - 1}
            only={song.sections.length === 1}
            song={song}
            usual={usual}
            cursor={cursor.section === sec.id ? cursor.at : null}
            now={player.now?.section === sec.id ? player.now.at : null}
            lefty={lefty}
            edit={edit}
            onSelect={select}
            onMove={(from, to) => move(to, from)}
            onCursor={onCursor}
          />
        ))}
        <div className="sheet-add" role="group" aria-label="Add a section">
          {SECTION_NAMES.map((n) => (
            <button key={n} className="chip" onClick={() => add(n)}>
              + {n}
              {n === nextSectionName(song) && <kbd>S</kbd>}
            </button>
          ))}
        </div>
        <Field key={`note-${song.id}`} lines className="sheet-text sheet-note" value={song.note} onSave={(note) => edit((s) => ({ ...s, note }), { tag: 'note' })} placeholder="Notes" label="Notes" />
      </div>
      {neck}

      <div className="keys" role="group" aria-label="Selected chord">
        <span className="group">
          <span className="lbl">Beats</span>
          <span className="joined">
            {lengthsFor(song.bar).map((n) => (
              <button key={n} className={`key${picked?.beats === n ? ' on' : ''}`} aria-pressed={picked?.beats === n} disabled={!picked} onClick={() => beats(n)}>
                {n}
              </button>
            ))}
          </span>
        </span>
        <span className="group">
          <span className="lbl">Shape</span>
          <span className="joined">
            <button className="key icon-key" disabled={!picked} onClick={() => flip(-1)} aria-label="Previous shape" title="Previous shape ↑">
              <Icon name="up" size={16} />
            </button>
            <button className="key icon-key" disabled={!picked} onClick={() => flip(1)} aria-label="Next shape" title="Next shape ↓">
              <Icon name="down" size={16} />
            </button>
          </span>
        </span>
        <span className="group">
          <span className="lbl">Move</span>
          <span className="joined">
            <button className="key icon-key" disabled={!picked} onClick={() => nudge(-1)} aria-label="Move left" title="Move left ⌥←">
              <Icon name="left" size={16} />
            </button>
            <button className="key icon-key" disabled={!picked} onClick={() => nudge(1)} aria-label="Move right" title="Move right ⌥→">
              <Icon name="right" size={16} />
            </button>
          </span>
        </span>
        <span className="gap" />
        <button className="key" disabled={!picked} onClick={twice}>
          Duplicate <kbd>D</kbd>
        </button>
        <button className="key" disabled={!picked} onClick={remove}>
          Remove <kbd>⌫</kbd>
        </button>
      </div>

      <div className="keys transport">
        <button className={`key play${player.playing ? ' on' : ''}`} aria-pressed={player.playing} onClick={play} disabled={!player.playing && !allChordsOf(song).length}>
          {player.playing ? 'Stop' : 'Play'} <kbd>space</kbd>
        </button>
        <button className={`key${loop ? ' on' : ''}`} aria-pressed={loop} onClick={onLoop} title="Loop the section you're in">
          Loop <kbd>L</kbd>
        </button>
        <button className={`key${click ? ' on' : ''}`} aria-pressed={click} onClick={onClick}>
          Click <kbd>M</kbd>
        </button>
        <span className="gap" />
        <Select className="time" value={song.bar} onPick={(v) => edit((s) => setBar(s, Number(v)))} aria-label="Time signature">
          {Object.entries(TIME).map(([n, t]) => (
            <option key={n} value={n}>
              {t}
            </option>
          ))}
        </Select>
        <Stepper label="Tempo" down="Slower" up="Faster" onDown={() => tempo(-2)} onUp={() => tempo(2)}>
          {song.tempo}
        </Stepper>
      </div>
    </section>
  )
}

/** Everything about the song as a whole that isn't needed every minute. */
function SongMenu({ song, onCapo, onDuplicate, onDelete }: { song: Song; onCapo: (capo: number) => void; onDuplicate: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', away)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', away)
    }
  }, [open])
  const capos = useMemo(() => (open ? capoOptions(song) : []), [open, song])
  const key = songKey(song)
  const run = (f: () => void) => () => {
    setOpen(false)
    f()
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(chartText(song, key ? keyLabel(key) : ''))
      showToast('Chart copied.')
    } catch {
      showToast('The browser blocked copying.')
    }
  }
  return (
    <span className="menu-box" ref={box}>
      <button className={`key icon-key${open ? ' on' : ''}`} aria-haspopup="menu" aria-expanded={open} aria-label="Song menu" onClick={() => setOpen(!open)}>
        <Icon name="more" />
      </button>
      {open && (
        <div className="menu mod" role="menu">
          <button role="menuitem" className="row" onClick={run(() => void copy())}>
            Copy as text
          </button>
          <button role="menuitem" className="row" onClick={run(() => window.print())}>
            Print or save as PDF
          </button>
          <button role="menuitem" className="row" onClick={run(onDuplicate)}>
            Duplicate song
          </button>
          {capos.length > 0 && <div className="lbl menu-lbl">Same sound, easier shapes</div>}
          {capos.map((o) => (
            <button key={o.capo} role="menuitem" className="row two" onClick={run(() => onCapo(o.capo))}>
              <span className="row-name">{o.capo ? `Capo ${o.capo}` : 'No capo'}</span>
              <span className="row-sub mono">{pretty(o.names)}</span>
            </button>
          ))}
          <button role="menuitem" className="row danger" onClick={run(onDelete)}>
            Delete song
          </button>
        </div>
      )}
    </span>
  )
}

// ── The sheet ──

interface SectionProps {
  section: Section
  first: boolean
  last: boolean
  only: boolean
  song: Song
  usual: string | null
  /** The selected chord here, or null when you're in another section. */
  cursor: number | null
  now: number | null
  lefty: boolean
  edit: ScreenProps['edit']
  onSelect: (c: Cursor) => void
  onMove: (from: Cursor, to: Cursor) => void
  onCursor: (c: Cursor) => void
}

/** Where a dragged chord would land: after which chord, in which section. */
function dropAt(x: number, y: number): Cursor | null {
  const under = document.elementsFromPoint(x, y)
  const tile = under.find((e): e is HTMLElement => e instanceof HTMLElement && !!e.dataset.tile)
  if (tile) {
    const [section, i] = tile.dataset.tile!.split(':')
    const r = tile.getBoundingClientRect()
    return { section, at: x < r.left + r.width / 2 ? Number(i) - 1 : Number(i) }
  }
  const sec = under.find((e): e is HTMLElement => e instanceof HTMLElement && !!e.dataset.sec)
  return sec ? { section: sec.dataset.sec!, at: Number(sec.dataset.count) - 1 } : null
}

const showDrop = (c: Cursor | null) => {
  document.querySelectorAll('.drop-after, .drop-before').forEach((e) => e.classList.remove('drop-after', 'drop-before'))
  if (!c) return
  const at = document.querySelector(`[data-tile="${c.section}:${c.at}"]`)
  if (at) at.classList.add('drop-after')
  else (document.querySelector(`[data-tile="${c.section}:0"]`) ?? document.querySelector(`[data-sec="${c.section}"] .bars`))?.classList.add('drop-before')
}

function SheetSection({ section, first, last, only, song, usual, cursor, now, lefty, edit, onSelect, onMove, onCursor }: SectionProps) {
  const { id, chords } = section
  // While you pull a chord's edge: its length so far.
  const [pull, setPull] = useState<{ i: number; beats: number } | null>(null)
  const shown = pull ? chords.map((c, i) => (i === pull.i ? { ...c, beats: pull.beats } : c)) : chords
  const rows = rowsOf(shown, song.bar)
  const columns = song.bar * BARS_PER_ROW
  const key = songKey(song)
  const times = section.repeat ?? 1
  const dragged = useRef(false)

  const drag = (i: number) => (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const { clientX: x0, clientY: y0 } = e
    const tile = e.currentTarget as HTMLElement
    let to: Cursor | null = null
    let ghost: HTMLElement | null = null
    dragged.current = false
    const onPointerMove = (m: PointerEvent) => {
      if (!ghost && Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return
      if (!ghost) {
        dragged.current = true
        ghost = document.createElement('div')
        ghost.className = 'ghost mono'
        ghost.textContent = pretty(chords[i].name)
        document.body.append(ghost)
        tile.classList.add('lifted')
      }
      ghost.style.transform = `translate(${m.clientX + 10}px, ${m.clientY + 8}px)`
      to = dropAt(m.clientX, m.clientY)
      showDrop(to)
    }
    const done = (drop: boolean) => () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      ghost?.remove()
      tile.classList.remove('lifted')
      showDrop(null)
      if (drop && ghost && to) onMove({ section: id, at: i }, to)
    }
    const up = done(true)
    const cancel = done(false)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
  }

  const stretch = (i: number) => (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    const row = (e.currentTarget as HTMLElement).closest('.bars')!
    const beat = row.getBoundingClientRect().width / columns
    const x0 = e.clientX
    let beats = chords[i].beats
    const onPointerMove = (m: PointerEvent) => {
      beats = Math.max(1, Math.min(maxBeats(song.bar), chords[i].beats + Math.round((m.clientX - x0) / beat)))
      setPull({ i, beats })
    }
    const done = () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', done)
      window.removeEventListener('pointercancel', done)
      onCursor({ section: id, at: i })
      if (beats !== chords[i].beats) edit((s) => setBeats(s, { section: id, at: i }, beats))
      // Let the saved length arrive before letting go of the pulled one.
      setTimeout(() => setPull(null), 60)
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', done)
    window.addEventListener('pointercancel', done)
  }

  return (
    <section className={`sec${cursor != null ? ' on' : ''}`} data-sec={id} data-count={chords.length} aria-label={section.name}>
      <header className="sec-head">
        <Field fit className="sec-name" value={section.name} onSave={(name) => edit((s) => editSection(s, id, { name }), { tag: `name:${id}` })} label="Section name" />
        {(cursor != null || times > 1) && (
          <button className={`chip${times > 1 ? ' lit' : ''}`} onClick={() => edit((s) => editSection(s, id, { repeat: times >= 4 ? undefined : times + 1 }), { tag: `times:${id}` })} title="Times played">
            ×{times}
          </button>
        )}
        <span className="gap" />
        {cursor != null && (
          <span className="sec-tools">
            <button
              className="chip"
              hidden={!chords.length}
              onClick={() => {
                const copy = { ...section, id: newId() }
                onCursor({ section: copy.id, at: copy.chords.length - 1 })
                edit((s) => addSection(s, copy, id))
              }}
            >
              Duplicate
            </button>
            {!only && (
              <>
                <button className="chip" aria-label={`Move ${section.name} up`} title="Move up" disabled={first} onClick={() => edit((s) => moveSection(s, id, -1))}>
                  <Icon name="up" size={14} />
                </button>
                <button className="chip" aria-label={`Move ${section.name} down`} title="Move down" disabled={last} onClick={() => edit((s) => moveSection(s, id, 1))}>
                  <Icon name="down" size={14} />
                </button>
              </>
            )}
            {(!only || chords.length > 0) && (
              <button className="chip" aria-label={`Remove ${section.name}`} title="Remove section" onClick={() => edit((s) => removeSection(s, id))}>
                <Icon name="close" size={14} />
              </button>
            )}
          </span>
        )}
      </header>

      {(rows.length ? rows : [[]]).map((row, r) => (
        <div
          key={r}
          className={`bars${cursor === -1 && r === 0 ? ' at-start' : ''}`}
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          onPointerDown={(e) => e.target === e.currentTarget && onCursor({ section: id, at: chords.length - 1 })}
        >
          {row.map(({ i, start, span, first: head }) => {
            const c = shown[i]
            const chord = chordOf(c)
            const narrow = span / song.bar
            return (
              <div key={`${i}-${r}`} className={`tile${cursor === i ? ' on' : ''}${now === i ? ' now' : ''}${head ? '' : ' rest'}${narrow <= 0.25 ? ' tiny' : narrow <= 0.5 ? ' half' : ''}`} style={{ gridColumn: `${start + 1} / span ${span}` }} data-tile={head ? `${id}:${i}` : undefined} onPointerDown={drag(i)}>
                <button
                  className="tile-main"
                  aria-pressed={cursor === i}
                  aria-label={`${c.name} ${formatFrets(c.frets)}, ${c.beats} beats`}
                  onClick={() => !dragged.current && onSelect({ section: id, at: i })}
                >
                  {head && (
                    <>
                      <span className="tile-top">
                        <span className="tile-name mono">{pretty(c.name)}</span>
                        {key && <span className="tile-num mono">{numeralFor(chord, key)}</span>}
                      </span>
                      <ChordDiagram chord={chord} voicing={voicingFrom(c.frets)} tuning={tuningOf(c)} lefty={lefty} compact />
                      {c.tuning !== usual && <span className="tile-tuning">{pretty(tuningTag(tuningOf(c)) || 'Standard')}</span>}
                    </>
                  )}
                </button>
                {rows[r + 1]?.[0]?.i !== i && <span className="tile-edge" onPointerDown={stretch(i)} aria-hidden="true" />}
              </div>
            )
          })}
        </div>
      ))}
      <Field lines className="sheet-text" value={section.lyrics ?? ''} onSave={(lyrics) => edit((s) => editSection(s, id, { lyrics }), { tag: `lyrics:${id}` })} placeholder="Lyrics" label={`${section.name} lyrics`} />
    </section>
  )
}

