import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChordScreen } from './components/ChordScreen'
import { CommandPalette, type Action } from './components/CommandPalette'
import { Library } from './components/Library'
import { listOrder, type LibraryMode } from './lib/display'
import { Shortcuts } from './components/Shortcuts'
import { Side } from './components/Side'
import { pick, strum } from './lib/audio/synth'
import { chordFromId, chordId, chordLongName, makeChord, type Chord } from './lib/theory/chords'
import { allChords, usefulChords, voicingsFor } from './lib/theory/library'
import { STANDARD, TUNINGS, tuningById, tuningLabel } from './lib/theory/tunings'
import { voicingNotes } from './lib/theory/voicings'
import { useStoredState } from './lib/useStoredState'

/** Where you were: reopening the page puts you straight back here. */
interface Place {
  chord: string
  shape: number
  mode: LibraryMode
}

interface Settings {
  lefty: boolean
  /** Show every place on the neck where the chord's notes are. */
  neck: boolean
  /** Show 1 3 5 under the strings instead of note names. */
  intervals: boolean
  tuning: string
}

const START: Place = { chord: chordId(makeChord(4, 'm')), shape: 0, mode: 'useful' }
const DEFAULTS: Settings = { lefty: false, neck: false, intervals: false, tuning: 'standard' }

const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
}

export default function App() {
  const [place, setPlace] = useStoredState<Place>('place', START)
  const [storedSettings, setSettings] = useStoredState<Settings>('settings', DEFAULTS)
  const settings = { ...DEFAULTS, ...storedSettings }
  const [palette, setPalette] = useState(false)
  const [help, setHelp] = useState(false)

  const chord: Chord = chordFromId(place.chord) ?? chordFromId(START.chord)!
  const tuning = tuningById(settings.tuning) ?? STANDARD
  const useful = useMemo(() => usefulChords(), [])
  const all = useMemo(() => allChords(), [])
  // Keep the name as the library writes it (Bb, G#m), not just the pitch.
  const named = useful.find((c) => c.id === chordId(chord))?.chord ?? chord
  const voicings = useMemo(() => voicingsFor(chord, tuning), [chord.root, chord.quality.id, tuning]) // eslint-disable-line react-hooks/exhaustive-deps
  const shape = Math.min(place.shape, Math.max(0, voicings.length - 1))
  const voicing = voicings[shape]

  const update = (p: Partial<Place>) => setPlace({ ...place, ...p })
  const set = (s: Partial<Settings>) => setSettings({ ...settings, ...s })
  const goChord = (id: string) => update({ chord: id, shape: 0 })
  const goShape = (i: number) => update({ shape: Math.max(0, Math.min(voicings.length - 1, i)) })

  const doStrum = useCallback(
    (how: 'down' | 'up' | 'arp') => {
      if (voicing) strum(voicingNotes(voicing.frets, tuning), how)
    },
    [voicing, tuning],
  )
  const pluckString = (s: number, fret?: number) => {
    const f = fret ?? voicing?.frets[s] ?? 0
    if (f >= 0) pick(tuning.notes[s] + f, s)
  }

  const step = (dir: 1 | -1) => {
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
      if (palette || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key
      if (k === ' ' || k === 'p') doStrum('down')
      else if (k === 'u') doStrum('up')
      else if (k === 'a') doStrum('arp')
      else if (k === 'ArrowRight') goShape(shape + 1)
      else if (k === 'ArrowLeft') goShape(shape - 1)
      else if (k === 'ArrowDown') step(1)
      else if (k === 'ArrowUp') step(-1)
      else if (k === 'n') set({ neck: !settings.neck })
      else if (k === 'i') set({ intervals: !settings.intervals })
      else if (k === '/') setPalette(true)
      else if (k === '?') setHelp((h) => !h)
      else if (k === 'Escape') setHelp(false)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const actions: Action[] = [
    { id: 'hear', title: 'Hear the chord', keys: 'space', words: 'play strum sound', run: () => doStrum('down') },
    { id: 'useful', title: 'List the most useful chords', words: 'library beginner', run: () => update({ mode: 'useful' }) },
    { id: 'all', title: 'List every chord by root', words: 'library all', run: () => update({ mode: 'all' }) },
    { id: 'neck', title: settings.neck ? 'Hide the other chord notes on the neck' : 'Show every chord note on the neck', keys: 'N', words: 'fretboard', run: () => set({ neck: !settings.neck }) },
    { id: 'intervals', title: settings.intervals ? 'Show note names under the strings' : 'Show intervals (1 3 5) under the strings', keys: 'I', words: 'theory degrees', run: () => set({ intervals: !settings.intervals }) },
    { id: 'lefty', title: settings.lefty ? 'Draw diagrams right-handed' : 'Mirror diagrams for a left-handed guitar', words: 'left hand lefty flip', run: () => set({ lefty: !settings.lefty }) },
    ...TUNINGS.filter((t) => t.id !== tuning.id).map((t) => ({ id: `tuning-${t.id}`, title: `Tuning: ${t.name}`, words: tuningLabel(t.notes), run: () => set({ tuning: t.id }) })),
    { id: 'keys', title: 'Keyboard shortcuts', keys: '?', words: 'help', run: () => setHelp(true) },
  ]

  return (
    <div className="app">
      <Library mode={place.mode} onMode={(mode) => update({ mode })} useful={useful} current={named} onPick={goChord} />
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
        onStrum={doStrum}
        onPluck={pluckString}
      />
      <Side chord={named} voicing={voicing} tuning={tuning} onTuning={(id) => set({ tuning: id })} onNote={(m) => pick(m)} />

      <footer className="lcd status mono">
        <button className="status-cmd" onClick={() => setPalette(true)}>
          <span className="prompt">›</span> {chordLongName(named)} · shape {shape + 1} of {voicings.length} · {tuning.name.toLowerCase()} tuning
        </button>
        <span className="status-keys">space hear · ←→ shape · ↑↓ chord · ⌘K search · ? keys</span>
      </footer>

      {palette && <CommandPalette chords={all} actions={actions} onPick={(c) => goChord(chordId(c))} onClose={() => setPalette(false)} />}
      {help && <Shortcuts onClose={() => setHelp(false)} />}
    </div>
  )
}
