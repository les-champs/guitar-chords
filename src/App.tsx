import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { ChordPanel } from './components/ChordPanel'
import { Settings as SettingsDialog } from './components/Settings'
import { Neck, ShapeEditor } from './components/ShapeEditor'
import { Shortcuts } from './components/Shortcuts'
import { SongList, SongScreen } from './components/SongView'
import { Toasts } from './components/Toasts'
import { Tuner } from './components/Tuner'
import { pick, strum } from './lib/audio/synth'
import { backupReminder, requestPersist } from './lib/backup'
import { buildInfo, EMPTY_SHAPE, MAX_START, refret, ROWS, shapeFrom } from './lib/builder'
import type { Shelved, Song, SongChord } from './lib/db'
import { fretWindow } from './lib/display'
import { shapeGroups, stepRoot, stepShape, warmUp, withHand, type FinderMode, type FoundShape } from './lib/finder'
import { asSongChord, hear, hearKeys, setHearing, shapesFor, type Hand } from './lib/hand'
import type { Range } from './lib/melody'
import { atPiano, keysFor, songKeys, turnsOf } from './lib/piano'
import { readPlace, START, type Place } from './lib/place'
import { addFile, useRecordings } from './lib/recordings'
import { addShape, findShape, removeShape, restoreShape, shelfTitle, useShelf } from './lib/shelf'
import { changeChord, chordAt, chordOf, fixCursor, insertChords, isEmpty, moveCapo, shiftChord, songKey, songTitle, songTuning, setInversion, transpose, type Cursor, type TakePlace } from './lib/song'
import { addSong, deleteSong, duplicateSong, editSong, redoSong, restoreSong, undoSong, useSongs, type EditOptions } from './lib/songs'
import { chordFromId, chordId, chordName, makeChord, withBass, type Chord } from './lib/theory/chords'
import { spellIn, type Key } from './lib/theory/key'
import { mod12, pretty } from './lib/theory/notes'
import { STANDARD, tuningById, type Tuning } from './lib/theory/tunings'
import { formatFrets, parseFrets, voicingNotes } from './lib/theory/voicings'
import { showTheme } from './lib/theme'
import { showToast } from './lib/toast'
import { useFileDrop } from './lib/useFileDrop'
import { typingIn, useKeys } from './lib/useKeys'
import { useStoredState } from './lib/useStoredState'
import { addChordType, removeChordType, restoreChordType, useUserChords } from './lib/userChords'

interface Settings {
  lefty: boolean
  /** Show 1 3 5 under the strings instead of note names. */
  intervals: boolean
  /** The tuning you're working in: the shapes, the editor and the tuner use it. */
  tuning: string
  /** Editing a shape: retuning keeps the shape's frets (new chord) or its notes (new frets). */
  buildKeep: 'frets' | 'notes'
  /** Picking a chord plays it. */
  hear: boolean
  /** Light mode; otherwise dark. */
  light: boolean
  /** The lowest and highest notes you sing comfortably, once you've said. */
  voice: Range | null
}

const DEFAULTS: Settings = { lefty: false, intervals: false, tuning: 'standard', buildKeep: 'frets', hear: true, light: false, voice: null }

export default function App() {
  const songs = useSongs()
  if (!songs?.length) return null
  return <Studio songs={songs} />
}

function Studio({ songs }: { songs: Song[] }) {
  const [storedPlace, setPlace] = useStoredState<Place>('place', START)
  const place = readPlace(storedPlace)
  const update = (p: Partial<Place>) => setPlace((was) => ({ ...readPlace(was), ...p }))
  const [storedSettings, setSettings] = useStoredState<Settings>('settings', DEFAULTS)
  const settings = { ...DEFAULTS, ...storedSettings }
  const set = (s: Partial<Settings>) => setSettings((was) => ({ ...DEFAULTS, ...was, ...s }))
  useEffect(() => setHearing(settings.hear), [settings.hear])
  useLayoutEffect(() => showTheme(settings.light), [settings.light])
  const toggleHear = () => {
    set({ hear: !settings.hear })
    showToast(settings.hear ? 'Chord sound off.' : 'Chord sound on.')
  }
  const [dialog, setDialog] = useState<'keys' | 'settings' | 'tuner' | null>(null)
  const shelf = useShelf()
  const recordings = useRecordings()
  const { types: chordTypes, version: userVersion } = useUserChords(shelf)
  const { edit: editing, mode } = place
  const { lefty } = settings

  // ── The song ──
  const song = useMemo(() => songs.find((s) => s.id === place.song) ?? songs[0], [songs, place.song])
  const atKeys = !!song.piano
  // Chords found at the piano still get a guitar shape, in standard tuning, for when you go back.
  const tuning = useMemo(() => (atKeys ? STANDARD : (tuningById(settings.tuning) ?? STANDARD)), [settings.tuning, atKeys])
  const cursor = fixCursor(song, place)
  // The browser tab has the site's name; while printing it's the song's, so a PDF is saved under that.
  useEffect(() => {
    const before = () => void (document.title = songTitle(song))
    const after = () => void (document.title = 'Songwriter')
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [song])
  const key = useMemo(() => songKey(song), [song])
  const setCursor = (c: Cursor) => update({ song: song.id!, section: c.section, at: c.at })
  const edit = (f: (s: Song) => Song, options: EditOptions = {}) => void editSong(song.id!, f, { cursor, ...options })
  const openSong = (s: Song) => {
    closeEditor()
    const first = s.sections[0]
    update({ song: s.id!, section: first.id, at: first.chords.length - 1 })
    // A song in another tuning brings its tuning along.
    const t = songTuning(s)
    if (t && t !== settings.tuning) {
      set({ tuning: t })
      update({ frets: null })
    }
  }
  const newSong = async () => {
    // A blank one is as good as new.
    const blank = songs.find((s) => isEmpty(s) && !recordings?.some((r) => r.song === s.id) && !s.title && !s.note && s.sections.length === 1 && !s.sections[0].lyrics && !s.sections[0].melody)
    const id = blank?.id ?? (await addSong({ piano: song.piano }))
    closeEditor()
    update({ song: id, section: null, at: -1 })
  }
  const removeSong = async () => {
    const i = songs.indexOf(song)
    const next = songs[i + 1] ?? songs[i - 1]
    if (next) openSong(next)
    const gone = await deleteSong(song.id!)
    if (gone) showToast(`Deleted ${songTitle(gone)}.`, { label: 'Undo', run: () => void restoreSong(gone).then(() => openSong(gone)) })
  }
  const undo = async (back: boolean) => {
    const c = await (back ? undoSong : redoSong)(song.id!, cursor)
    if (c) setCursor(c)
  }
  /**
   * Put chords in after the selected one, and select the last of them. The place is where the last
   * press left it (insertChords puts right one that's gone), not where the song on screen has got to:
   * quick presses go in one after another.
   */
  const addChords = (chords: SongChord[]) => {
    if (!chords.length) return
    const at: Cursor = place.section && place.song === song.id ? { section: place.section, at: place.at } : cursor
    setCursor({ section: at.section, at: at.at + chords.length })
    edit((s) => insertChords(s, at, chords), { cursor: at })
    const [first] = chords
    sound(chordOf(first), first.frets, tuningById(first.tuning) ?? STANDARD, first.inv)
  }

  // ── Its recordings ──
  const addFiles = async (files: File[], to: TakePlace | null = null) => {
    const wrong: string[] = []
    for (const f of files) {
      try {
        await addFile(song.id!, f, to, cursor)
      } catch (e) {
        wrong.push(e instanceof Error ? e.message : String(e))
      }
    }
    if (wrong.length) showToast(wrong.join(' '))
    if (files.length > wrong.length) void requestPersist()
  }
  const dropping = useFileDrop((files, to) => void addFiles(files, to))
  const songRecordings = useMemo(() => (recordings ?? []).filter((r) => r.song === song.id), [recordings, song.id])

  // ── The chord in hand ──
  const chord: Chord = useMemo(() => spellIn(chordFromId(place.chord) ?? makeChord(7, 'maj'), key), [place.chord, key, userVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  const hand: Hand | null = useMemo(() => {
    let frets: number[] | undefined
    try {
      if (place.frets) frets = parseFrets(place.frets)
    } catch {
      // Not a shape: its usual one.
    }
    frets ??= shapesFor(chord, tuning, song, shelf)[0]?.frets
    return frets ? { chord, frets, tuning, inv: place.inv ?? undefined } : null
  }, [chord, place.frets, place.inv, tuning, song, shelf])
  const take = (c: Chord, frets?: number[] | null, t = tuning) => {
    if (t.id !== tuning.id) set({ tuning: t.id })
    update({ chord: chordId(c), frets: frets ? formatFrets(frets) : null, inv: null })
  }

  // ── At the piano: the song keeps its guitar chords, and what's shown and heard has the capo worked in ──
  const up = (c: Chord) => {
    const k = key && { ...key, pc: mod12(key.pc + song.capo) }
    return spellIn(shiftChord(c, song.capo), k)
  }
  /** The keys for a chord coming after the selected one. */
  const before = useMemo(() => {
    if (!song.piano) return null
    const at = song.sections.findIndex((x) => x.id === cursor.section)
    return songKeys(atPiano(song))[at]?.[cursor.at] ?? null
  }, [song, cursor.section, cursor.at])
  const keysOf = (c: Chord, inv?: number) => keysFor(shiftChord(c, song.capo), before, inv)
  const sound = (c: Chord, frets: number[], t: Tuning, inv?: number) => (atKeys ? hearKeys(keysOf(c, inv)) : hear(frets, t, song.capo))
  const setPiano = (piano: boolean) => {
    closeEditor()
    if (piano) update({ frets: null })
    edit((s) => ({ ...s, piano: piano || undefined }))
  }
  const setTuning = (id: string) => {
    if (id === tuning.id) return
    set({ tuning: id })
    update({ frets: null })
  }
  /** Tuning up to look for chords: every chord on the root you're on, the ones this tuning is good for first. */
  const pickTuning = (id: string) => {
    if (id === 'piano') return setPiano(true)
    if (atKeys) setPiano(false)
    else if (id === tuning.id) return
    setTuning(id)
    if (id !== 'standard') update({ mode: 'root' })
  }
  const takeFrom = (c: SongChord) => {
    const known = chordFromId(c.chord)
    if (known && atKeys) update({ chord: chordId(known), frets: null, inv: c.inv ?? null })
    else if (known) take(known, c.frets, tuningById(c.tuning) ?? STANDARD)
  }
  const pickUp = (c: Chord, frets?: number[] | null, t = tuning) => {
    take(c, frets, t)
    const f = frets ?? shapesFor(c, t, song, shelf)[0]?.frets
    if (f) sound(c, f, t)
  }

  const picked = chordAt(song, cursor)
  /** Same sound, other shapes: the selected chord stays in hand, in its new shape. */
  const recapo = (to: number) => {
    edit((s) => moveCapo(s, to))
    const now = chordAt(moveCapo(song, to), cursor)
    if (now && !editing) takeFrom(now)
  }

  // ── Favorites and custom shapes ──
  const favorite = hand ? findShape(shelf, 'fav', chordId(hand.chord), hand.frets, hand.tuning.id) : undefined
  const removeShelved = async (s: Shelved) => {
    const gone = await removeShape(s.id!)
    if (gone) showToast(`Removed ${shelfTitle(gone)}.`, { label: 'Undo', run: () => void restoreShape(gone) })
  }
  const toggleFav = () => {
    if (!hand) return
    if (favorite) void removeShelved(favorite)
    else void addShape({ kind: 'fav', chord: chordId(hand.chord), frets: hand.frets, tuning: hand.tuning.id, title: chordName(hand.chord) })
  }

  // ── Finding a chord ──
  const listKey: Key = key ?? { pc: 0, minor: false }
  const setMode = (m: FinderMode) => update({ mode: m })
  // In the order they're in when you get to them: using or saving a shape doesn't move it under your hand.
  const listing = mode === 'saved' ? shelf : mode === 'root' ? chord.root : chordId(chord)
  const listTuning = mode === 'saved' ? '' : tuning.id
  const shelfReady = !!shelf
  const found = useMemo(
    () => (editing ? [] : shapeGroups(mode, { chord, tuning, key: listKey, song, shelf })),
    [editing, mode, listing, listTuning, listKey.pc, listKey.minor, song.id, shelfReady, chordTypes], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const groups = withHand(found, mode, hand)
  useEffect(() => (editing ? undefined : warmUp(tuning, chord.root)), [editing, tuning]) // eslint-disable-line react-hooks/exhaustive-deps
  /** One chord's shapes. */
  const pickChord = (c: Chord) => {
    pickUp(c)
    setMode('chord')
  }
  const pickRoot = (c: Chord) => {
    pickUp(c)
    setMode('root')
  }
  const pickShape = (s: FoundShape) => pickUp(s.chord, s.voicing.frets, s.tuning)
  const turnTo = (inv: number) => {
    update({ inv })
    hearKeys(keysOf(chord, inv))
  }
  const step = (dir: 1 | -1) => {
    if (atKeys && mode === 'chord') return turnTo((keysOf(chord, place.inv ?? undefined).inv + dir + turnsOf(chord)) % turnsOf(chord))
    const next = stepShape(groups, hand, dir)
    if (next) pickShape(next)
  }

  // ── Editing a shape ──
  const buildFrets = shapeFrom(place.build, tuning.notes.length)
  // Which of the names for the notes you picked. Until you do: the name it came with, if that's one of
  // them (Am7 and C6 are the same notes), else the likeliest.
  const [pickState, setPickState] = useState({ shape: '', pick: 0 })
  const named = pickState.shape === place.build
  const [build, buildPick] = useMemo(() => {
    const first = buildInfo(buildFrets, tuning, named ? pickState.pick : 0)
    const came = named ? -1 : first.ident.readings.findIndex((r) => chordId(r.chord) === place.chord)
    return came > 0 ? [buildInfo(buildFrets, tuning, came), came] : [first, named ? pickState.pick : 0]
  }, [place.build, place.chord, tuning, named, pickState.pick, userVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  const setBuild = (frets: number[]) => {
    // Bring the diagram to the notes when one lands outside it (typed, or clicked on the neck).
    const fretted = frets.filter((f) => f > 0)
    const inView = fretted.every((f) => f >= place.buildAt && f < place.buildAt + ROWS)
    update({ build: formatFrets(frets), buildAt: inView ? place.buildAt : Math.min(MAX_START, fretWindow(frets).start) })
  }
  const buildSounds = buildFrets.some((f) => f >= 0)
  const buildId = build.reading ? chordId(build.reading.chord) : ''
  const savedBuild = build.reading ? findShape(shelf, 'custom', buildId, buildFrets, tuning.id) : undefined
  const saveBuild = () => {
    if (!build.reading) return
    if (savedBuild) void removeShelved(savedBuild)
    else void addShape({ kind: 'custom', chord: buildId, frets: buildFrets, tuning: tuning.id, title: build.name })
  }
  /** The chord in hand, as the song would keep it: tells one hand from another. */
  const handShape = hand ? `${chordId(hand.chord)} ${formatFrets(hand.frets)} ${tuning.id}` : ''
  const openEditor = () => {
    // A shape you were still working on, from this same chord: carry on.
    if (place.left != null && place.left === handShape) return update({ edit: true, left: null })
    const frets = hand?.frets
    setPickState({ shape: '', pick: 0 })
    update({ edit: true, left: null, build: frets ? formatFrets(frets) : EMPTY_SHAPE, buildAt: frets ? Math.min(MAX_START, fretWindow(frets).start) : 1 })
  }
  /** Back to finding chords, with the shape you made in hand. */
  const closeEditor = () => {
    if (!editing) return
    const changed = named || place.build !== (hand ? formatFrets(hand.frets) : EMPTY_SHAPE)
    if (changed && build.reading) take(build.reading.chord, buildFrets)
    update({ edit: false, left: changed && buildSounds && !build.reading ? handShape : null })
  }
  const retuneBuild = (id: string) => {
    const next = tuningById(id)
    if (!next) return
    if (settings.buildKeep === 'notes') {
      const frets = refret(buildFrets, tuning, next)
      const lost = buildFrets.filter((f) => f >= 0).length - frets.filter((f) => f >= 0).length
      setBuild(frets)
      if (lost) showToast(`${lost} string${lost === 1 ? '' : 's'} out of reach: muted.`)
    }
    setTuning(id)
  }

  // ── What ↵ puts in, and R swaps in: the shape being edited, or the chord in hand ──
  const next: SongChord | null = editing ? (buildSounds ? { chord: buildId, name: build.name, frets: buildFrets, tuning: tuning.id, beats: song.bar } : null) : hand && asSongChord(hand, song.bar)
  const differs = !!picked && !!next && atKeys ? picked.chord !== next.chord || (next.inv != null && next.inv !== picked.inv) : !!picked && !!next && (picked.chord !== next.chord || picked.name !== next.name || picked.tuning !== next.tuning || picked.frets.join() !== next.frets.join())
  const replace = () => {
    if (!next || !differs) return
    const { chord, name, frets, tuning: t, inv } = next
    // The same chord turned another way keeps its guitar shape.
    edit((s) => (atKeys && picked?.chord === chord && inv != null ? setInversion(s, cursor, inv) : changeChord(s, cursor, { chord, name, frets, tuning: t, inv })))
    sound(chordOf(next), frets, tuning, inv)
  }

  // ── Keys that work everywhere ──
  useKeys((k, e) => {
    if (k === '?') setDialog('keys')
    else if (k === 't' && !atKeys) setDialog('tuner')
    else if (k === ',') setDialog('settings')
    else if (k === 'h') toggleHear()
    else if (k === 'l') set({ light: !settings.light })
    else if (editing) return false
    else if (k === 'i') setPiano(!atKeys)
    else if (k === 'v') setMode(mode === 'saved' ? 'root' : 'saved')
    else if (k === 'e') setMode(mode === 'chord' ? 'root' : 'chord')
    else if (e.shiftKey && (k === 'ArrowDown' || k === 'ArrowUp')) pickRoot(stepRoot(listKey, chord, k === 'ArrowDown' ? 1 : -1))
    else if (e.shiftKey && (k === 'ArrowRight' || k === 'ArrowLeft')) step(k === 'ArrowRight' ? 1 : -1)
    else return false
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (k === 'escape' && dialog === 'keys') setDialog(null)
      if (!(e.metaKey || e.ctrlKey)) return
      // In a field, ⌘Z undoes the typing, as anywhere else.
      if (k === 'z' && !typingIn(e.target) && !dialog) void undo(!e.shiftKey)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const made = [...songs.filter((s) => !isEmpty(s)), ...(shelf ?? []), ...chordTypes, ...(recordings ?? [])].map((x) => x.createdAt)
  const overdue = backupReminder(made.length ? Math.min(...made) : undefined)

  return (
    <div className="app">
      <section className="mod left" aria-label="Songs">
        <SongList
          songs={songs}
          current={song}
          onPick={(id) => openSong(songs.find((s) => s.id === id)!)}
          onNew={() => void newSong()}
          onSettings={() => setDialog('settings')}
          onCapo={recapo}
          onShift={(by) => {
            edit((s) => transpose(s, by))
            const now = chordAt(transpose(song, by), cursor)
            if (now && !editing) takeFrom(now)
          }}
          voice={settings.voice}
          onDuplicate={async () => {
            const id = await duplicateSong(song)
            update({ song: id, section: null, at: -1 })
          }}
          onDelete={() => void removeSong()}
          overdue={overdue}
          editing={editing}
        />
      </section>

      <SongScreen
        song={song}
        cursor={cursor}
        onCursor={setCursor}
        edit={edit}
        // While you edit a shape, clicking in the song only says where it goes.
        onTake={(c) => !editing && takeFrom(c)}
        onReplace={replace}
        tuning={tuning}
        onTuning={editing ? retuneBuild : pickTuning}
        voice={settings.voice}
        onRecorded={() => void requestPersist()}
        onTuner={() => setDialog('tuner')}
        lefty={lefty}
        recordings={songRecordings}
        onFiles={(files) => void addFiles(files)}
        dropping={dropping}
        neck={editing ? <Neck frets={buildFrets} info={build} tuning={tuning} lefty={lefty} onFrets={setBuild} /> : undefined}
      />

      {editing ? (
        <ShapeEditor
          frets={buildFrets}
          start={place.buildAt}
          tuning={tuning}
          info={build}
          pick={buildPick}
          lefty={lefty}
          intervals={settings.intervals}
          saved={!!savedBuild}
          keepNotes={settings.buildKeep === 'notes'}
          onFrets={setBuild}
          onStart={(buildAt) => update({ buildAt })}
          onPick={(n) => setPickState({ shape: place.build, pick: n })}
          onToggleIntervals={() => set({ intervals: !settings.intervals })}
          onKeepNotes={() => set({ buildKeep: settings.buildKeep === 'notes' ? 'frets' : 'notes' })}
          onSave={saveBuild}
          onCreate={async (t) => {
            const typeId = await addChordType({ suffix: t.suffix, name: t.name, tones: t.tones, minorish: t.minorish, optional: t.optional })
            const plain = makeChord(t.root, typeId)
            const c = build.ident.bass != null ? withBass(plain, build.ident.bass) : plain
            await addShape({ kind: 'custom', chord: chordId(c), frets: buildFrets, tuning: tuning.id, title: chordName(c) })
          }}
          onStrum={(how) => strum(voicingNotes(buildFrets, tuning).map((n) => (n == null ? null : n + song.capo)), how)}
          onNote={(m) => pick(m)}
          onAdd={() => next && addChords([next])}
          onReplace={differs ? replace : null}
          replacing={picked?.name ?? ''}
          onDone={closeEditor}
        />
      ) : (
        <ChordPanel
          song={song}
          shelf={shelf}
          chord={chord}
          hand={hand}
          onRoot={pickRoot}
          onShape={pickShape}
          mode={mode}
          onMode={setMode}
          groups={groups}
          tuning={tuning}
          onAdd={addChords}
          onReplace={differs ? replace : null}
          replacing={picked?.name ?? ''}
          listKey={atKeys ? { ...listKey, pc: mod12(listKey.pc + song.capo) } : listKey}
          onEdit={openEditor}
          fav={!!favorite}
          onFav={toggleFav}
          onRemoveSaved={(s) => void removeShelved(s)}
          types={chordTypes}
          songs={songs}
          onOpenType={pickChord}
          onRemoveType={async (t) => {
            const gone = await removeChordType(t.id)
            if (gone) showToast(`Removed ${pretty(t.suffix)}.`, { label: 'Undo', run: () => void restoreChordType(gone) })
          }}
          lefty={lefty}
          piano={atKeys ? { up, down: (c) => shiftChord(c, -song.capo), keysOf, onTurn: turnTo } : null}
        />
      )}

      {dialog === 'keys' && <Shortcuts onClose={() => setDialog(null)} />}
      {dialog === 'settings' && <SettingsDialog lefty={lefty} onLefty={(l) => set({ lefty: l })} hear={settings.hear} onHear={(h) => set({ hear: h })} light={settings.light} onLight={(l) => set({ light: l })} voice={settings.voice} onVoice={(voice) => set({ voice })} onKeys={() => setDialog('keys')} onClose={() => setDialog(null)} />}
      {dialog === 'tuner' && <Tuner tuning={tuning} onTuning={editing ? retuneBuild : pickTuning} onClose={() => setDialog(null)} />}
      <Toasts />
    </div>
  )
}
