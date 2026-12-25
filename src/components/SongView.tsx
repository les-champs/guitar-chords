import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Recording, Section, Song, SongChord } from '../lib/db'
import { hear, hearKeys } from '../lib/hand'
import { piano } from '../lib/audio/recordings'
import { audioContext, press, strum } from '../lib/audio/synth'
import { keysThatFit, rangeName, setMelody, tuneIn, tuneRange, type Range } from '../lib/melody'
import { atPiano, handsOf, keysText, songKeys, turn, type Keys } from '../lib/piano'
import { addTake, clockTime, soundOf } from '../lib/recordings'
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
  copySection,
  editSection,
  insertChords,
  lengthsFor,
  MAX_CAPO,
  maxBeats,
  moveChord,
  moveSection,
  newSection,
  nextSectionName,
  placeTake,
  removeChord,
  removeSection,
  rowsOf,
  SECTION_NAMES,
  setBeats,
  songKey,
  songTitle,
  songTuning,
  stepCursor,
  takeSection,
  timelineOf,
  transpose,
  tuningOf,
  type Cursor,
  type Step,
} from '../lib/song'
import type { EditOptions } from '../lib/songs'
import { chordFromId } from '../lib/theory/chords'
import { inFlats, keyLabel, numeralFor } from '../lib/theory/key'
import { voicingFrom, voicingsFor } from '../lib/theory/library'
import { mod12, pretty } from '../lib/theory/notes'
import { tuningById, tuningTag, type Tuning } from '../lib/theory/tunings'
import { formatFrets, voicingNotes } from '../lib/theory/voicings'
import { showToast } from '../lib/toast'
import { useDeck, type Deck } from '../lib/useDeck'
import { useKeys } from '../lib/useKeys'
import { useRecorder } from '../lib/useRecorder'
import { usePlayer } from '../lib/usePlayer'
import { ChordDiagram } from './ChordDiagram'
import { TunerKey, TuningSelect } from './Finder'
import { Lyrics } from './Lyrics'
import { Paper } from './Paper'
import { PianoDiagram } from './PianoDiagram'
import { Tune } from './Tune'
import { AddAudio, Takes } from './Recordings'
import { Field, Icon, Stepper } from './ui'

// ── Left panel ──

interface ListProps {
  songs: Song[]
  current: Song
  onPick: (id: number) => void
  onNew: () => void
  onSettings: () => void
  /** The open song's ⋯ menu. */
  onCapo: (capo: number) => void
  /** Move the song by semitones. */
  onShift: (by: number) => void
  voice: Range | null
  onDuplicate: () => void
  onDelete: () => void
  /** It's been a while since the last backup. */
  overdue: boolean
  /** The shape editor has the keyboard. */
  editing: boolean
}

export function SongList({ songs, current, onPick, onNew, onSettings, onCapo, onShift, voice, onDuplicate, onDelete, overdue, editing }: ListProps) {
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
          New song
        </button>
        <button className="key icon-key" onClick={onSettings} aria-label={overdue ? 'Settings (backup due)' : 'Settings'} title={overdue ? 'Settings: backup due' : 'Settings'}>
          <Icon name="gear" />
          {overdue && <span className="dot" />}
        </button>
      </div>
      <div className="list" ref={list}>
        {songs.map((s) => (
          <div key={s.id} className="song-row">
            <button className="row two" aria-current={s.id === current.id} onClick={() => onPick(s.id!)}>
              <span className="row-name">{songTitle(s)}</span>
              <span className="row-sub mono">{pretty(allChordsOf(s.piano ? atPiano(s) : s).slice(0, 8).map((c) => c.name).join(' ')) || ' '}</span>
            </button>
            {s.id === current.id && <SongMenu song={s} onCapo={onCapo} onShift={onShift} voice={voice} onVoice={onSettings} onDuplicate={onDuplicate} onDelete={onDelete} />}
          </div>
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
  /** The tuning you're working in. */
  tuning: Tuning
  /** `piano`: see and hear it at the piano instead. */
  onTuning: (id: string) => void
  voice: Range | null
  onTuner: () => void
  lefty: boolean
  /** This song's recordings. */
  recordings: Recording[]
  onFiles: (files: File[]) => void
  /** Audio files are being dragged over the page. */
  dropping: boolean
  /** While a shape is being edited: the neck, under the sheet. The editor has the keyboard then. */
  neck?: React.ReactNode
  /** Something was recorded: it should be kept safe. */
  onRecorded: () => void
}

export function SongScreen({ song, cursor, onCursor, edit, onTake, onReplace, tuning, onTuning, voice, onTuner, lefty, recordings, onFiles, dropping, neck, onRecorded }: ScreenProps) {
  // What's on show: at the piano, the chords as they sound. Changes are always made to the song itself.
  const shown = useMemo(() => (song.piano ? atPiano(song) : song), [song])
  const hands = useMemo(() => (song.piano ? songKeys(shown) : null), [song.piano, shown])
  const handAt = (c: Cursor) => hands?.[song.sections.findIndex((x) => x.id === c.section)]?.[c.at]
  const key = useMemo(() => songKey(shown), [shown])
  const picked = chordAt(song, cursor)
  const usual = songTuning(song)
  // The section it started from: picking a chord somewhere else doesn't move what's playing.
  const [playFrom, setPlayFrom] = useState(cursor.section)
  const from = song.sections.some((x) => x.id === playFrom) ? playFrom : song.sections[0].id
  const part = useMemo(() => timelineOf(song, from), [song, from])
  const player = usePlayer({
    part,
    play: (s, time) => {
      const c = chordAt(song, s)
      const k = handAt(s)
      if (k) press([k.left, ...k.right], time)
      else if (c)
        strum(
          voicingNotes(c.frets, tuningOf(c)).map((n) => (n == null ? null : n + song.capo)),
          'down',
          time,
        )
    },
    bar: song.bar,
    bpm: song.tempo,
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
    if (!sound || player.playing) return
    const k = handAt(c)
    if (k) hearKeys(k)
    else hear(chord.frets, tuningOf(chord), song.capo)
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
    if (picked && song.piano) {
      const next = turn(song, cursor, dir)
      edit((s) => turn(s, cursor, dir), { tag: `shape:${cursor.section}:${cursor.at}` })
      onTake(chordAt(next, cursor)!)
      return hearKeys(songKeys(atPiano(next))[song.sections.findIndex((x) => x.id === cursor.section)][cursor.at])
    }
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
    edit((s) => insertChords(s, cursor, [{ ...picked, over: undefined }]))
  }
  const add = (name: string) => {
    const section = newSection(name)
    onCursor({ section: section.id, at: -1 })
    edit((s) => addSection(s, section))
  }
  const capo = (d: number) => edit((s) => ({ ...s, capo: Math.max(0, Math.min(MAX_CAPO, s.capo + d)) }), { tag: 'capo' })
  /** Change every chord at once; the selected one stays in hand, as it is now. */
  const recast = (f: (s: Song) => Song, options?: EditOptions) => {
    edit(f, options)
    if (picked) onTake(chordAt(f(song), cursor)!)
  }
  // Its recordings: the ones in each section, and the rest under the sheet.
  const [placed, loose] = useMemo(() => {
    const byId = new Map(recordings.map((r) => [r.id!, r]))
    const placed = new Map(song.sections.map((x) => [x.id, (x.takes ?? []).flatMap((id) => byId.get(id) ?? [])]))
    return [placed, recordings.filter((r) => !takeSection(song, r.id!))]
  }, [recordings, song])
  const deck = useDeck(
    [...[...placed.values()].flat(), ...loose],
    (id, to) => edit((s) => placeTake(s, id, to)),
    (id) => edit((s) => placeTake(s, id, takeSection(s, id)?.id === cursor.section ? null : { section: cursor.section, before: null })),
  )
  // ── Recording, and writing down the tune in one ──
  const recorder = useRecorder(showToast)
  const record = () => {
    if (recorder.seconds != null) return recorder.stop()
    const { section } = cursor
    void recorder.start((sound, seconds) => {
      addTake(song.id!, sound, seconds, { section, before: null }, cursor).then(
        (id) => {
          deck.onPlay(id)
          onRecorded()
        },
        (e: unknown) => showToast(e instanceof Error ? e.message : String(e)),
      )
    })
  }
  const [writing, setWriting] = useState<number | null>(null)
  const write = async (id: number) => {
    const r = recordings.find((x) => x.id === id)
    if (!r || writing != null) return
    setWriting(id)
    try {
      const notes = await tuneIn(await (await soundOf(r))!.arrayBuffer())
      if (!notes.length) showToast('No single voice to follow in that one.')
      else edit((s) => setMelody(s, (takeSection(s, id) ?? s.sections.find((x) => x.id === cursor.section) ?? s.sections[0]).id, notes))
    } catch {
      showToast('That recording can’t be read.')
    }
    setWriting(null)
  }
  const tuned = song.piano || song.sections.some((x) => x.melody)
  useEffect(() => {
    if (tuned) void piano.load()
  }, [tuned])
  const shiftKey = (d: number) => recast((s) => transpose(s, d), { tag: 'key' })

  useKeys((k, e) => {
    if (k === ' ' && (!neck || player.playing)) play()
    else if (k === 'R') record()
    else if (k === 'w') {
      if (deck.now == null) return false
      void write(deck.now)
    }
    // Shift and an arrow is for finding a chord.
    else if (neck || (e.shiftKey && k.startsWith('Arrow'))) return false
    else if (k === 'ArrowRight' || k === 'ArrowLeft') along(k === 'ArrowRight' ? 1 : -1, e.altKey)
    else if (k === 'ArrowUp') flip(-1)
    else if (k === 'ArrowDown') flip(1)
    else if (k === 'Backspace' || k === 'Delete') remove()
    else if (k === 'd') twice()
    else if (k === 'r') onReplace()
    else if (k === 's') add(nextSectionName(song))
    else if (/^[1-8]$/.test(k)) beats(Number(k))
    else return false
  })

  // Keep the chord you're on (or hearing) in view, scrolling only the sheet.
  const sheet = useRef<HTMLDivElement>(null)
  const see = player.now ?? cursor
  const seeKey = `${see.section}:${see.at}:${allChordsOf(song).length}:${!!neck}`
  useEffect(() => {
    // Picked over the words: they stay where they are under the pointer.
    if (!player.now && document.activeElement?.closest('.overs')) return
    const box = sheet.current
    const at = box?.querySelector<HTMLElement>(`[data-tile="${see.section}:${see.at}"]`) ?? box?.querySelector<HTMLElement>(`[data-sec="${see.section}"]`)
    if (!box || !at) return
    const b = box.getBoundingClientRect()
    const r = at.getBoundingClientRect()
    if (r.top < b.top + 34) box.scrollTop += r.top - b.top - 34
    else if (r.bottom > b.bottom - 12) box.scrollTop += r.bottom - b.bottom + 12
  }, [seeKey]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className={`mod screen${neck ? ' editing' : ''}${dropping ? ' dropping' : ''}`} aria-label="Song">
      <div className="song-head">
        <Field key={song.id} className="song-title" value={song.title} onSave={(title) => edit((s) => ({ ...s, title }), { tag: 'title' })} placeholder="Untitled" label="Song title" />
        <Stepper label="Key" down="Transpose down" up="Transpose up" onDown={() => shiftKey(-1)} onUp={() => shiftKey(1)} atMin={!key} atMax={!key}>
          {key ? pretty(keyLabel(key)) : '–'}
        </Stepper>
        {!song.piano && (
        <Stepper label="Capo" down="Capo down a fret" up="Capo up a fret" onDown={() => capo(-1)} onUp={() => capo(1)} atMin={song.capo <= 0} atMax={song.capo >= MAX_CAPO} title={song.capo && key ? `Sounds in ${pretty(keyLabel({ ...key, pc: mod12(key.pc + song.capo) }))}` : undefined}>
          {song.capo}
          {song.capo > 0 && key && <i> → {pretty(keyLabel({ ...key, pc: mod12(key.pc + song.capo) }))}</i>}
        </Stepper>
        )}
        <TuningSelect tuning={tuning} onTuning={onTuning} piano={neck ? undefined : !!song.piano} />
      </div>

      <div className="lcd sheet" ref={sheet}>
        <Paper song={shown} lefty={lefty} />
        {usual && usual !== 'standard' && !song.piano && <div className="sheet-tuning mono">{pretty(tuningTag(tuningById(usual)))}</div>}
        {shown.sections.map((sec, i) => (
          <SheetSection
            key={sec.id}
            section={sec}
            takes={placed.get(sec.id)!}
            deck={deck}
            first={i === 0}
            last={i === song.sections.length - 1}
            only={song.sections.length === 1}
            song={shown}
            hands={hands?.[i]}
            voice={voice}
            onCopy={() => copySection(song.sections[i])}
            writing={writing}
            onWrite={(id) => void write(id)}
            usual={usual}
            cursor={cursor.section === sec.id ? cursor.at : null}
            now={player.now?.section === sec.id ? player.now : null}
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
            </button>
          ))}
        </div>
        <Field key={`note-${song.id}`} lines className="sheet-text sheet-note" value={song.note} onSave={(note) => edit((s) => ({ ...s, note }), { tag: 'note' })} placeholder="Notes" label="Notes" />
      </div>
      {neck}
      <Takes key={`takes-${song.id}`} list={loose} deck={deck} writing={writing} onWrite={(id) => void write(id)} />

      <div className="keys">
        <span className="group" role="group" aria-label="Length in beats">
          <span className="lbl">Beats</span>
          <span className="joined">
            {lengthsFor(song.bar).map((n) => (
              <button key={n} className={`key${picked?.beats === n ? ' on' : ''}`} aria-pressed={picked?.beats === n} disabled={!picked} onClick={() => beats(n)}>
                {n}
              </button>
            ))}
          </span>
        </span>
        <span className="gap" />
        <button className={`key${recorder.seconds != null ? ' on rec' : ''}`} aria-pressed={recorder.seconds != null} onClick={record}>
          {recorder.seconds == null ? 'Record' : `Stop ${clockTime(recorder.seconds)}`}
        </button>
        <AddAudio onFiles={onFiles} />
        {!song.piano && <TunerKey onClick={onTuner} />}
      </div>
    </section>
  )
}

/** Everything about the song as a whole that isn't needed every minute: beside its name in the list. */
function SongMenu({ song, onCapo, onShift, voice, onVoice, onDuplicate, onDelete }: { song: Song; onCapo: (capo: number) => void; onShift: (by: number) => void; voice: Range | null; onVoice: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', away)
    const close = (e: Event) => !menu.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('keydown', away)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', away)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])
  // The list scrolls and would cut the menu off, so it's placed on the window: under its key, or over it near the bottom.
  useLayoutEffect(() => {
    const el = menu.current
    if (!open || !el || !box.current) return
    const r = box.current.getBoundingClientRect()
    el.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - el.offsetWidth - 8))}px`
    const fits = r.bottom + 4 + el.offsetHeight + 8 <= window.innerHeight
    el.style.top = `${Math.max(8, fits ? r.bottom + 4 : r.top - 4 - el.offsetHeight)}px`
  }, [open])
  const capos = useMemo(() => (open && !song.piano ? capoOptions(song) : []), [open, song])
  const shown = song.piano ? atPiano(song) : song
  const key = songKey(shown)
  const tune = tuneRange(song)
  const fits = tune && voice ? keysThatFit(tune, voice) : []
  const run = (f: () => void) => () => {
    setOpen(false)
    f()
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(chartText(shown, key ? keyLabel(key) : '', song.piano ? handsOf(shown).map((h) => `${h.name.padEnd(8)} ${keysText(h.chord, h.keys)}`) : undefined))
      showToast('Chart copied.')
    } catch {
      showToast('The browser blocked copying.')
    }
  }
  return (
    <span className="menu-box" ref={box}>
      <button className={`more${open ? ' on' : ''}`} aria-haspopup="menu" aria-expanded={open} aria-label="Song menu" onClick={() => setOpen(!open)}>
        <Icon name="more" />
      </button>
      {open && (
        <div className="menu mod" role="menu" ref={menu}>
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
          {tune && <div className="lbl menu-lbl">Keys for your voice</div>}
          {tune && !voice && (
            <button role="menuitem" className="row" onClick={run(onVoice)}>
              Set your range…
            </button>
          )}
          {tune && voice && !fits.length && <div className="row menu-none">None fit</div>}
          {tune &&
            fits.map((by) => (
              <button key={by} role="menuitem" className="row two" onClick={run(() => onShift(by))}>
                <span className="row-name">{key ? pretty(keyLabel({ ...key, pc: mod12(key.pc + by) })) : `${by > 0 ? '+' : '−'}${Math.abs(by)}`}</span>
                <span className="row-sub mono">{pretty(rangeName({ low: tune.low + by, high: tune.high + by }, !!key && inFlats({ ...key, pc: key.pc + by })))}</span>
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
  /** The recordings in it. */
  takes: Recording[]
  deck: Deck
  first: boolean
  last: boolean
  only: boolean
  /** As it's shown: at the piano, not quite the song itself. */
  song: Song
  /** At the piano: the keys for each chord. */
  hands?: Keys[]
  voice: Range | null
  /** Another section like this one, from the song itself. */
  onCopy: () => Section
  writing: number | null
  onWrite: (id: number) => void
  usual: string | null
  /** The selected chord here, or null when you're in another section. */
  cursor: number | null
  now: Step | null
  lefty: boolean
  edit: ScreenProps['edit']
  onSelect: (c: Cursor, sound?: boolean) => void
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

function SheetSection({ section, takes, deck, first, last, only, song, hands, voice, onCopy, writing, onWrite, usual, cursor, now, lefty, edit, onSelect, onMove, onCursor }: SectionProps) {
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
                const copy = onCopy()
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
              <div key={`${i}-${r}`} className={`tile${hands ? ' keyed' : ''}${cursor === i ? ' on' : ''}${now?.at === i ? ' now' : ''}${head ? '' : ' rest'}${narrow <= 0.25 ? ' tiny' : narrow <= 0.5 ? ' half' : ''}`} style={{ gridColumn: `${start + 1} / span ${span}` }} data-tile={head ? `${id}:${i}` : undefined} onPointerDown={drag(i)}>
                <button
                  className="tile-main"
                  aria-pressed={cursor === i}
                  aria-label={`${c.name}${hands ? '' : ` ${formatFrets(c.frets)}`}, ${c.beats} beats`}
                  onClick={() => !dragged.current && onSelect({ section: id, at: i })}
                >
                  {head && (
                    <>
                      <span className="tile-top">
                        <span className="tile-name mono">{pretty(c.name)}</span>
                        {key && <span className="tile-num mono">{numeralFor(chord, key)}</span>}
                      </span>
                      {hands?.[i] ? <PianoDiagram chord={chord} keys={hands[i]} small={narrow <= 0.5} /> : <ChordDiagram chord={chord} voicing={voicingFrom(c.frets)} tuning={tuningOf(c)} lefty={lefty} compact />}
                      {!hands && c.tuning !== usual && <span className="tile-tuning">{pretty(tuningTag(tuningOf(c)) || 'Standard')}</span>}
                    </>
                  )}
                </button>
                {rows[r + 1]?.[0]?.i !== i && <span className="tile-edge" onPointerDown={stretch(i)} aria-hidden="true" />}
              </div>
            )
          })}
        </div>
      ))}
      <Takes list={takes} deck={deck} section={id} writing={writing} onWrite={onWrite} />
      {section.melody && <Tune section={id} notes={section.melody.map((n) => ({ ...n, midi: n.midi + song.capo }))} flats={!!key && inFlats(key)} voice={voice} here={cursor != null} edit={edit} />}
      <Lyrics section={section} bar={song.bar} cursor={cursor} now={now} onSelect={onSelect} edit={edit} />
    </section>
  )
}

