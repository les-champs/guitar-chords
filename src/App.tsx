import { useEffect, useMemo, useState } from 'react'
import { BuilderList, BuilderScreen, BuilderSide } from './components/Builder'
import { buildInfo, EMPTY_SHAPE, MAX_START, refret, ROWS, shapeFrom } from './lib/builder'
import { ChordScreen } from './components/ChordScreen'
import { CommandPalette, type Action } from './components/CommandPalette'
import { Library } from './components/Library'
import { NotebookList, NotebookScreen, NotebookSide } from './components/Notebook'
import { ProgressSide } from './components/ProgressSide'
import { ProgressionList, ProgressionScreen, ProgressionSide } from './components/Progressions'
import { Queue } from './components/Queue'
import { PracticeView, SessionView } from './components/session/SessionView'
import { Settings as SettingsDialog } from './components/Settings'
import { Shortcuts } from './components/Shortcuts'
import { Side } from './components/Side'
import { StatsView } from './components/StatsView'
import { Toasts } from './components/Toasts'
import { Tuner } from './components/Tuner'
import { backupReminder, downloadBackup } from './lib/backup'
import { addSaved, writeNew, findChord, findProg, removeSaved, restoreSaved, savedTitle, useNotebook } from './lib/notebook'
import { addShape, findShape, removeShape, restoreShape, shelfTitle, useShelf } from './lib/shelf'
import type { Shelved } from './lib/db'
import { showToast } from './lib/toast'
import { listOrder, type LibraryMode } from './lib/display'
import { stepLabel } from './lib/session'
import { COMMON_KEYS, COMMON_MINOR_KEYS, keyName, numeralsText, progressionById, PROGRESSIONS } from './lib/theory/progressions'
import { useData, useTodaySession } from './lib/useData'
import { pick, strum } from './lib/audio/synth'
import { chordFromId, chordId, chordLongName, chordName, makeChord, withBass, type Chord } from './lib/theory/chords'
import { allChords, usefulChords, voicingsFor } from './lib/theory/library'
import { STANDARD, TUNINGS, tuningById, tuningLabel } from './lib/theory/tunings'
import { formatFrets, voicingNotes } from './lib/theory/voicings'
import { useStoredState } from './lib/useStoredState'
import { addChordType, removeChordType, restoreChordType, useUserChords } from './lib/userChords'
import { fretWindow } from './lib/display'

/** Where you were: reopening the page puts you straight back here. */
type View = 'today' | 'library' | 'build' | 'songs' | 'notebook' | 'stats'

interface Place {
  view: View
  chord: string
  shape: number
  mode: LibraryMode
  /** Progressions: which one ("pop", or a variation "pop~walk"), in which key (null: a common key), with which capo (null: easiest). */
  prog: string
  progKey: number | null
  capo: number | null
  /** Notebook: the entry you're looking at. */
  saved: number | null
  /** Builder: the shape on the diagram ("x32010"), and the first fret the diagram shows. */
  build: string
  buildAt: number
}

interface Settings {
  lefty: boolean
  /** Show every place on the neck where the chord's notes are. */
  neck: boolean
  /** Show 1 3 5 under the strings instead of note names. */
  intervals: boolean
  tuning: string
  /** The daily session; off means free practice. */
  daily: boolean
  /** Use the mic to check what you play (Play it, mic-counted changes). */
  mic: boolean
  /** Builder: retuning keeps the shape's frets (new chord) or its notes (new frets). */
  buildKeep: 'frets' | 'notes'
}

const START: Place = { view: 'today', chord: chordId(makeChord(4, 'm')), shape: 0, mode: 'useful', prog: 'three', progKey: null, capo: null, saved: null, build: EMPTY_SHAPE, buildAt: 1 }
const DEFAULTS: Settings = { lefty: false, neck: false, intervals: false, tuning: 'standard', daily: true, mic: false, buildKeep: 'frets' }
const VIEWS: { id: View; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'library', label: 'Chords' },
  { id: 'build', label: 'Build' },
  { id: 'songs', label: 'Progressions' },
  { id: 'notebook', label: 'Notebook' },
  { id: 'stats', label: 'Stats' },
]

const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
}

export default function App() {
  const [storedPlace, setPlace] = useStoredState<Place>('place', START)
  const place = { ...START, ...storedPlace }
  const [storedSettings, setSettings] = useStoredState<Settings>('settings', DEFAULTS)
  const settings = { ...DEFAULTS, ...storedSettings }
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [tuner, setTuner] = useState(false)
  const data = useData()
  const notebook = useNotebook()
  const savedItem = notebook?.find((s) => s.id === place.saved) ?? notebook?.[0]
  const shelf = useShelf()
  const { types: chordTypes, version: userVersion } = useUserChords(notebook, shelf)
  const session = useTodaySession(settings.daily, data, settings.mic)
  const view = place.view
  const prog = progressionById(place.prog) ?? PROGRESSIONS[0]
  const progKey = place.progKey ?? (prog.minor ? COMMON_MINOR_KEYS[0] : COMMON_KEYS[0])

  const chord: Chord = chordFromId(place.chord) ?? chordFromId(START.chord)!
  const tuning = tuningById(settings.tuning) ?? STANDARD
  const useful = useMemo(() => usefulChords(), [])
  const all = useMemo(() => allChords(), [userVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  // Keep the name as the library writes it (Bb, G#m), not just the pitch.
  const named = useful.find((c) => c.id === chordId(chord))?.chord ?? chord
  const voicings = useMemo(() => voicingsFor(chord, tuning), [place.chord, chord.quality.id, tuning, userVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  const shape = Math.min(place.shape, Math.max(0, voicings.length - 1))
  const voicing = voicings[shape]

  const update = (p: Partial<Place>) => setPlace({ ...place, ...p })
  const set = (s: Partial<Settings>) => setSettings({ ...settings, ...s })
  const goChord = (id: string) => update({ chord: id, shape: 0 })
  const goShape = (i: number) => update({ shape: Math.max(0, Math.min(voicings.length - 1, i)) })
  /** Open a progression. Keeps the key while you browse (when both are major, or both minor) unless a key is given. */
  const goProg = (id: string, key?: number) => {
    const next = progressionById(id)
    if (!next) return
    const keep = place.progKey != null && !!next.minor === !!prog.minor
    update({ view: 'songs', prog: id, progKey: key ?? (keep ? place.progKey : null), capo: null })
  }

  const goSaved = (id: number | null) => update({ view: 'notebook', saved: id })

  // ── Builder ──
  const buildFrets = shapeFrom(place.build, tuning.notes.length)
  // Which of the names for the notes you picked; back to the first whenever the shape changes.
  const [pickState, setPickState] = useState({ shape: '', pick: 0 })
  const buildPick = pickState.shape === place.build ? pickState.pick : 0
  const build = useMemo(() => buildInfo(buildFrets, tuning, buildPick), [place.build, tuning, buildPick, userVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  const setBuild = (frets: number[]) => {
    // Bring the diagram to the notes when one lands outside it (typed, or clicked on the neck).
    const fretted = frets.filter((f) => f > 0)
    const inView = fretted.every((f) => f >= place.buildAt && f < place.buildAt + ROWS)
    const at = inView ? place.buildAt : Math.min(MAX_START, fretWindow(frets).start)
    update({ build: formatFrets(frets), buildAt: at })
  }
  const buildChordId = build.reading ? chordId(build.reading.chord) : ''
  // Shapes saved in the builder go to Chords › Custom.
  const savedBuild = build.reading ? findShape(shelf, 'custom', buildChordId, buildFrets, tuning.id) : undefined
  const saveBuild = async () => {
    if (!build.reading) return
    if (savedBuild?.id) {
      const gone = await removeShape(savedBuild.id)
      if (gone) showToast(`Removed ${shelfTitle(gone)} from your custom shapes.`, { label: 'Undo', run: () => void restoreShape(gone) })
      return
    }
    const name = chordName(build.reading.chord)
    const item = { kind: 'custom' as const, chord: buildChordId, frets: buildFrets, tuning: tuning.id, title: name }
    await addShape(item)
    showToast(`Saved ${name} to Chords › Custom.`, { label: 'Open', run: () => openShelved(item) })
  }
  /** Open a favorite or custom shape in Chords, in its tuning, with its list showing. */
  const openShelved = (s: Pick<Shelved, 'kind' | 'chord' | 'frets' | 'tuning'>) => {
    const c = chordFromId(s.chord)
    if (!c) return
    const t = tuningById(s.tuning) ?? STANDARD
    const i = voicingsFor(c, t).findIndex((v) => v.frets.join() === s.frets.join())
    if (t.id !== settings.tuning) set({ tuning: t.id })
    update({ view: 'library', mode: s.kind === 'fav' ? 'favs' : 'custom', chord: s.chord, shape: Math.max(0, i) })
  }
  const removeShelved = async (s: Shelved) => {
    const gone = await removeShape(s.id!)
    if (gone) showToast(`Removed ${shelfTitle(gone)} from your ${gone.kind === 'fav' ? 'favorites' : 'custom shapes'}.`, { label: 'Undo', run: () => void restoreShape(gone) })
  }
  // Favorite: the chord shape on screen, in this tuning.
  const favChord = voicing ? findShape(shelf, 'fav', chordId(chord), voicing.frets, tuning.id) : undefined
  const toggleFav = async () => {
    if (!voicing) return
    if (favChord?.id) return removeShelved(favChord)
    const name = chordName(named)
    await addShape({ kind: 'fav', chord: chordId(chord), frets: voicing.frets, tuning: tuning.id, title: name })
    showToast(`Added ${name} to your favorites.`, { label: 'Show', run: () => update({ mode: 'favs' }) })
  }
  /** Open a chord in Chords at this shape, if it's listed there. */
  const openShape = (id: string, frets: number[]) => {
    const c = chordFromId(id)
    if (!c) return
    const i = voicingsFor(c, tuning).findIndex((v) => v.frets.join() === frets.join())
    update({ view: 'library', chord: id, shape: Math.max(0, i) })
    if (i < 0) showToast("That shape isn't in Chords yet: Save it in the builder to add it.")
  }
  const toBuilder = () => {
    if (!voicing) return
    update({ view: 'build', build: formatFrets(voicing.frets), buildAt: Math.min(MAX_START, fretWindow(voicing.frets).start) })
  }

  // Save to the notebook, or take back out: the chord shape on screen, or the progression in its key.
  const savedChord = voicing ? findChord(notebook, chordId(chord), voicing.frets, tuning.id) : undefined
  const savedProg = findProg(notebook, prog.id, progKey)
  const toggleSave = async (what: 'chord' | 'prog') => {
    const existing = what === 'chord' ? savedChord : savedProg
    if (existing?.id) {
      const gone = await removeSaved(existing.id)
      if (gone) showToast(`Removed ${savedTitle(gone)} from your notebook.`, { label: 'Undo', run: () => void restoreSaved(gone) })
      return
    }
    if (what === 'chord' && !voicing) return
    const id =
      what === 'chord'
        ? await addSaved({ kind: 'chord', chord: chordId(chord), frets: voicing!.frets, tuning: tuning.id, title: chordName(named) })
        : await addSaved({ kind: 'prog', prog: prog.id, key: progKey, capo: place.capo })
    const name = what === 'chord' ? chordName(named) : prog.name
    showToast(`Saved ${name} to your notebook.`, { label: 'Open', run: () => goSaved(id) })
  }

  const doStrum = (how: 'down' | 'up' | 'arp') => {
    if (voicing) strum(voicingNotes(voicing.frets, tuning), how)
  }
  const pluckString = (s: number, fret?: number) => {
    const f = fret ?? voicing?.frets[s] ?? 0
    if (f >= 0) pick(tuning.notes[s] + f, s)
  }

  const stepChord = (dir: 1 | -1) => {
    if (place.mode === 'favs' || place.mode === 'custom') {
      // Step through the kept shapes themselves.
      const items = (shelf ?? []).filter((s) => s.kind === (place.mode === 'favs' ? 'fav' : 'custom'))
      if (!items.length) return
      const i = items.findIndex((s) => s.chord === chordId(chord) && s.tuning === tuning.id && s.frets.join() === voicing?.frets.join())
      openShelved(items[i < 0 ? (dir === 1 ? 0 : items.length - 1) : (i + dir + items.length) % items.length])
      return
    }
    const order = listOrder(place.mode, useful, chord)
    const i = order.indexOf(chordId(chord))
    const next = order[(i + dir + order.length) % order.length]
    if (next) goChord(next)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
        return
      }
      if (palette || showSettings || tuner || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key
      if (k === '/') setPalette(true)
      else if (k === '?') setHelp((h) => !h)
      else if (k === 'Escape' && help) setHelp(false)
      else if (k === 't' && view !== 'today') setTuner(true)
      else if (view !== 'library') return
      else if (k === 's') void toggleSave('chord')
      else if (k === 'f') void toggleFav()
      else if (k === 'b') toBuilder()
      else if (k === ' ' || k === 'p') doStrum('down')
      else if (k === 'u') doStrum('up')
      else if (k === 'a') doStrum('arp')
      else if (k === 'ArrowRight') goShape(shape + 1)
      else if (k === 'ArrowLeft') goShape(shape - 1)
      else if (k === 'ArrowDown') stepChord(1)
      else if (k === 'ArrowUp') stepChord(-1)
      else if (k === 'n') set({ neck: !settings.neck })
      else if (k === 'i') set({ intervals: !settings.intervals })
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const go = (v: View) => update({ view: v })
  const actions: Action[] = [
    ...VIEWS.filter((v) => v.id !== view).map((v) => ({ id: `view-${v.id}`, title: `Go to ${v.label}`, words: v.id === 'today' ? 'session practice' : v.id === 'stats' ? 'progress history' : v.id === 'songs' ? 'songs progressions library play along run' : v.id === 'notebook' ? 'saved mine songwriting list' : v.id === 'build' ? 'builder make name identify what chord is this shape' : 'chords library', run: () => go(v.id) })),
    { id: 'hear', title: 'Hear the chord', keys: 'space', words: 'play strum sound', run: () => doStrum('down') },
    { id: 'useful', title: 'List the most useful chords', words: 'library beginner', run: () => update({ mode: 'useful' }) },
    { id: 'all', title: 'List every chord by root', words: 'library all', run: () => update({ mode: 'all' }) },
    { id: 'favs', title: 'List my favorite chord shapes', words: 'library favourites favorites starred hearts', run: () => update({ view: 'library', mode: 'favs' }) },
    { id: 'customs', title: 'List my custom chord shapes', words: 'library custom mine builder made own', run: () => update({ view: 'library', mode: 'custom' }) },
    ...(view === 'library' && voicing ? [{ id: 'fav-chord', title: favChord ? 'Remove this shape from my favorites' : 'Add this shape to my favorites', keys: 'F', words: 'favourite favorite heart love keep', run: () => void toggleFav() }] : []),
    { id: 'neck', title: settings.neck ? 'Hide the other chord notes on the neck' : 'Show every chord note on the neck', keys: 'N', words: 'fretboard', run: () => set({ neck: !settings.neck }) },
    { id: 'intervals', title: settings.intervals ? 'Show note names under the strings' : 'Show intervals (1 3 5) under the strings', keys: 'I', words: 'theory degrees', run: () => set({ intervals: !settings.intervals }) },
    { id: 'lefty', title: settings.lefty ? 'Draw diagrams right-handed' : 'Mirror diagrams for a left-handed guitar', words: 'left hand lefty flip', run: () => set({ lefty: !settings.lefty }) },
    ...TUNINGS.filter((t) => t.id !== tuning.id).map((t) => ({ id: `tuning-${t.id}`, title: `Tuning: ${t.name}`, words: tuningLabel(t.notes), run: () => set({ tuning: t.id }) })),
    { id: 'daily', title: settings.daily ? 'Turn off the daily session (free practice)' : 'Turn on the daily session', words: 'free practice plan', run: () => set({ daily: !settings.daily }) },
    ...(view === 'library' && voicing ? [{ id: 'to-builder', title: 'Change this shape in the builder', keys: 'B', words: 'build edit make new chord', run: toBuilder }] : []),
    ...(view === 'library' && voicing ? [{ id: 'save-chord', title: savedChord ? 'Remove this shape from my notebook' : 'Save this chord shape to my notebook', keys: 'S', words: 'notebook keep favourite songwriting', run: () => void toggleSave('chord') }] : []),
    ...(view === 'songs' ? [{ id: 'save-prog', title: savedProg ? 'Remove this progression from my notebook' : 'Save this progression (in this key) to my notebook', keys: 'S', words: 'notebook keep favourite songwriting', run: () => void toggleSave('prog') }] : []),
    { id: 'write', title: 'Write my own progression', words: 'notebook new songwriting chords type', run: () => void writeNew(goSaved) },
    ...(notebook ?? []).map((n) => ({ id: `saved-${n.id}`, title: `Notebook: ${savedTitle(n)}`, words: 'notebook saved mine ' + (n.note ?? ''), run: () => goSaved(n.id!) })),
    ...PROGRESSIONS.map((p) => ({ id: `prog-${p.id}`, title: `Progression: ${p.name}`, words: [p.numerals.join(' '), ...(p.entry.aka ?? []), ...p.songs].join(' ') + ' song', run: () => goProg(p.id) })),
    { id: 'tuner', title: 'Tuner', keys: view === 'today' ? undefined : 'T', words: 'tune strings pitch mic', run: () => setTuner(true) },
    { id: 'mic', title: settings.mic ? 'Stop using the mic in sessions' : 'Use the mic to check what I play', words: 'microphone listen play it', run: () => set({ mic: !settings.mic }) },
    { id: 'settings', title: 'Settings', words: 'backup left handed', run: () => setShowSettings(true) },
    { id: 'backup', title: 'Download a backup', words: 'export save', run: () => void downloadBackup() },
    { id: 'keys', title: 'Keyboard shortcuts', keys: '?', words: 'help', run: () => setHelp(true) },
  ]

  const step = session ? session.steps[session.index] : undefined
  const status =
    view === 'build'
      ? `builder · ${build.reading ? chordLongName(build.reading.chord) : build.ident.pcs.length >= 2 ? 'not in the library yet' : 'click the strings'} · ${formatFrets(buildFrets)}`
      : view === 'library'
      ? `${chordLongName(named)} · shape ${shape + 1} of ${voicings.length} · ${tuning.name.toLowerCase()} tuning`
      : view === 'stats'
        ? `${data?.progress.length ?? 0} chords learned · streak ${data?.streak ?? 0}`
        : view === 'songs'
          ? `${prog.name.toLowerCase()} in ${keyName(progKey, prog.minor)} · ${numeralsText(prog, ' ')}`
        : view === 'notebook'
          ? `notebook · ${notebook?.length ?? 0} kept${savedItem ? ` · ${savedTitle(savedItem).toLowerCase()}` : ''}`
        : !settings.daily
          ? `free practice · streak ${data?.streak ?? 0}`
          : step
            ? `next: ${stepLabel(step).what.toLowerCase()} ${stepLabel(step).detail} · streak ${data?.streak ?? 0}`
            : `done for today · streak ${data?.streak ?? 0}`
  const hints =
    view === 'library'
      ? 'space hear · ←→ shape · ↑↓ chord · F favorite · S save · B build · ⌘K search'
      : view === 'build'
        ? 'space hear · A one by one · ←→ frets · X clear · S save · O open · I 1 3 5'
      : view === 'songs'
        ? 'space play · ←→ key · ↑↓ tempo · V version · [ ] next · F find · R run · S save'
        : view === 'notebook'
          ? savedItem?.kind === 'chord'
            ? 'space hear · ↑↓ entry · O open · W write · ⌘K search'
            : `space play · ←→ key · ↑↓ entry · ${savedItem?.kind === 'own' ? 'E edit' : 'C copy · O open'} · W write`
        : view === 'stats'
          ? 'T tuner · ⌘K search · ? keys'
          : '⌘K search · ? keys'
  const overdue = backupReminder(data?.attempts.length ? Math.min(...data.attempts.map((a) => a.at)) : undefined)

  return (
    <div className="app">
      <section className="mod left" aria-label="Navigation">
        <div className="mod-head">
          <span className="brand">Fret</span>
          <button className="key small tuner-key" onClick={() => setTuner(true)} title="Tuner (T)">
            Tune
          </button>
          <button className="key small gear" onClick={() => setShowSettings(true)} aria-label={overdue ? 'Settings (backup due)' : 'Settings'}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8 3.5-.1-1.2 2-1.6-2-3.4-2.4 1a8 8 0 0 0-2-1.2L15 3h-4l-.4 2.6a8 8 0 0 0-2 1.2l-2.5-1-2 3.4 2 1.6a8 8 0 0 0 0 2.4l-2 1.6 2 3.4 2.5-1a8 8 0 0 0 2 1.2L11 21h4l.4-2.6a8 8 0 0 0 2-1.2l2.5 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
            {overdue && <span className="dot" />}
          </button>
        </div>
        <div className="seg views" role="tablist" aria-label="View">
          {VIEWS.map((v) => (
            <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => go(v.id)}>
              {v.id === 'today' && !settings.daily ? 'Practice' : v.label}
            </button>
          ))}
        </div>
        {view === 'build' ? (
          <BuilderList
            frets={buildFrets}
            onFrets={setBuild}
            types={chordTypes}
            saved={notebook}
            shelf={shelf}
            onOpenType={(id) => update({ view: 'library', mode: 'all', chord: `0:${id}`, shape: 0 })}
            onRemoveType={async (t) => {
              const gone = await removeChordType(t.id)
              if (gone) showToast(`Removed ${t.suffix} from your chords.`, { label: 'Undo', run: () => void restoreChordType(gone) })
            }}
          />
        ) : view === 'library' ? (
          <Library
            mode={place.mode}
            onMode={(mode) => update({ mode })}
            useful={useful}
            current={named}
            onPick={goChord}
            frets={voicing?.frets}
            tuning={tuning.id}
            shelf={shelf}
            types={chordTypes}
            onOpenShape={openShelved}
            onRemoveShape={(s) => void removeShelved(s)}
          />
        ) : view === 'songs' ? (
          <>
            <ProgressionList current={prog} onPick={goProg} />
          </>
        ) : view === 'notebook' ? (
          <NotebookList items={notebook} current={savedItem} onPick={goSaved} />
        ) : (
          <Queue record={session} data={data} daily={settings.daily} />
        )}
      </section>

      {view === 'library' && (
        <ChordScreen
          chord={named}
          voicings={voicings}
          shape={shape}
          onShape={goShape}
          tuning={tuning}
          lefty={settings.lefty}
          neck={settings.neck}
          intervals={settings.intervals}
          onToggleNeck={() => set({ neck: !settings.neck })}
          onToggleIntervals={() => set({ intervals: !settings.intervals })}
          saved={!!savedChord}
          onSave={() => void toggleSave('chord')}
          fav={!!favChord}
          onFav={() => void toggleFav()}
          onStrum={doStrum}
          onPluck={pluckString}
          onBuild={toBuilder}
        />
      )}
      {view === 'build' && (
        <BuilderScreen
          frets={buildFrets}
          start={place.buildAt}
          tuning={tuning}
          info={build}
          pick={buildPick}
          lefty={settings.lefty}
          intervals={settings.intervals}
          saved={!!savedBuild}
          onFrets={setBuild}
          onStart={(buildAt) => update({ buildAt })}
          onPick={(pick) => setPickState({ shape: place.build, pick })}
          onToggleIntervals={() => set({ intervals: !settings.intervals })}
          onSave={() => void saveBuild()}
          onOpen={() => build.reading && openShape(buildChordId, buildFrets)}
          onStrum={(how) => strum(voicingNotes(buildFrets, tuning), how)}
          onNote={(m) => pick(m)}
        />
      )}
      {view === 'today' &&
        (!data ? (
          <section className="mod screen" aria-busy="true" />
        ) : !settings.daily ? (
          <PracticeView data={data} lefty={settings.lefty} micOn={settings.mic} />
        ) : session ? (
          <SessionView record={session} data={data} lefty={settings.lefty} micOn={settings.mic} onLibrary={() => go('library')} />
        ) : (
          <section className="mod screen" aria-busy="true" />
        ))}
      {view === 'songs' && (
        <ProgressionScreen
          key={prog.id}
          prog={prog}
          keyPc={progKey}
          capo={place.capo}
          data={data}
          lefty={settings.lefty}
          micOn={settings.mic}
          onKey={(pc) => update({ progKey: pc, capo: null })}
          onCapo={(capo) => update({ capo })}
          onPick={goProg}
          saved={!!savedProg}
          onSave={() => void toggleSave('prog')}
        />
      )}
      {view === 'notebook' && (
        <NotebookScreen
          item={savedItem}
          data={data}
          lefty={settings.lefty}
          onPick={goSaved}
          onOpenChord={(c, frets, t) => {
            const vs = chordFromId(c) ? voicingsFor(chordFromId(c)!, tuningById(t) ?? STANDARD) : []
            const i = vs.findIndex((v) => v.frets.join() === frets.join())
            if (t !== settings.tuning) set({ tuning: t })
            update({ view: 'library', chord: c, shape: Math.max(0, i) })
          }}
          onOpenProg={(id, key) => goProg(id, key)}
          chords={all}
          shelf={shelf}
        />
      )}
      {view === 'stats' && <StatsView data={data} />}

      {view === 'build' ? (
        <BuilderSide
          info={build}
          tuning={tuning}
          keep={settings.buildKeep}
          onKeep={(buildKeep) => set({ buildKeep })}
          onNote={(m) => pick(m)}
          onTuning={(id) => {
            const next = tuningById(id)
            if (!next) return
            if (settings.buildKeep === 'notes') {
              const frets = refret(buildFrets, tuning, next)
              const lost = buildFrets.filter((f) => f >= 0).length - frets.filter((f) => f >= 0).length
              setBuild(frets)
              if (lost) showToast(`${lost === 1 ? 'One note is' : `${lost} notes are`} out of reach in ${next.name.toLowerCase()} tuning, so ${lost === 1 ? 'that string is' : 'those strings are'} muted.`)
            }
            set({ tuning: id })
          }}
          onCreate={async (t) => {
            const typeId = await addChordType({ suffix: t.suffix, name: t.name, tones: t.tones, minorish: t.minorish, optional: t.optional })
            const plain = makeChord(t.root, typeId)
            const c = build.ident.bass != null ? withBass(plain, build.ident.bass) : plain
            const name = chordName(c)
            const item = { kind: 'custom' as const, chord: chordId(c), frets: buildFrets, tuning: tuning.id, title: name }
            await addShape(item)
            showToast(`Added ${name} to your chords and saved this shape in Chords › Custom.`, { label: 'Open', run: () => openShelved(item) })
          }}
        />
      ) : view === 'library' ? (
        <Side chord={named} voicing={voicing} tuning={tuning} onTuning={(id) => set({ tuning: id })} onNote={(m) => pick(m)} lefty={settings.lefty} />
      ) : view === 'songs' ? (
        <ProgressionSide prog={prog} keyPc={progKey} data={data} onPick={goProg} />
      ) : view === 'notebook' ? (
        <NotebookSide item={savedItem} items={notebook} onPick={goSaved} />
      ) : (
        <ProgressSide data={data} />
      )}

      <footer className="lcd status mono">
        <button className="status-cmd" onClick={() => setPalette(true)}>
          <span className="prompt">›</span> {status}
        </button>
        <span className="status-keys">{hints}</span>
      </footer>

      {palette && <CommandPalette chords={all} actions={actions} onPick={(c) => update({ chord: chordId(c), shape: 0, view: 'library' })} onClose={() => setPalette(false)} />}
      {help && <Shortcuts onClose={() => setHelp(false)} />}
      {showSettings && (
        <SettingsDialog
          daily={settings.daily}
          lefty={settings.lefty}
          mic={settings.mic}
          onDaily={(daily) => set({ daily })}
          onLefty={(lefty) => set({ lefty })}
          onMic={(mic) => set({ mic })}
          onClose={() => setShowSettings(false)}
        />
      )}
      {tuner && <Tuner tuning={view === 'library' || view === 'build' ? tuning : STANDARD} onClose={() => setTuner(false)} />}
      <Toasts />
    </div>
  )
}
