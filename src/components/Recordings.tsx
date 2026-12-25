import { useEffect, useRef, useState } from 'react'
import type { Recording } from '../lib/db'
import { readLocal, writeLocal } from '../lib/local'
import { clockTime, removeRecording, renameRecording, restoreRecording, soundOf } from '../lib/recordings'
import type { TakePlace } from '../lib/song'
import { dragTake } from '../lib/takeDrop'
import { showToast } from '../lib/toast'
import { SPOT, type Deck, type Spot } from '../lib/useDeck'
import { useKeys } from '../lib/useKeys'
import { Field, Icon } from './ui'

/** The recordings in one place: a section, or under the sheet (those of the song as a whole). */
export function Takes({ list, deck, section, writing, onWrite }: { list: Recording[]; deck: Deck; section?: string; writing: number | null; onWrite: (id: number) => void }) {
  if (!list.length && !section) return null
  const { players } = deck
  return (
    <div className={section ? 'sec-takes' : 'lcd takes'} role="group" aria-label="Recordings" data-takes={section}>
      {list.map((r) => (
        <Take
          key={r.id}
          recording={r}
          onPlayer={(el) => {
            if (el) players.set(r.id!, el)
            else players.delete(r.id!)
          }}
          onToggle={() => deck.toggle(players.get(r.id!))}
          onPlay={() => deck.onPlay(r.id!)}
          onPlace={(to) => deck.onPlace(r.id!, to)}
          writing={writing === r.id}
          onWrite={() => onWrite(r.id!)}
        />
      ))}
    </div>
  )
}

interface TakeProps {
  recording: Recording
  onPlayer: (el: HTMLAudioElement | null) => void
  onToggle: () => void
  onPlay: () => void
  onPlace: (to: TakePlace | null) => void
  /** Its tune is being worked out. */
  writing: boolean
  onWrite: () => void
}

function Take({ recording: r, onPlayer, onToggle, onPlay, onPlace, writing, onWrite }: TakeProps) {
  const audio = useRef<HTMLAudioElement>(null)
  const [url, setUrl] = useState<string>()
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [seconds, setSeconds] = useState(r.seconds)

  // Ready before you press play: Safari only lets sound start during the press itself.
  useEffect(() => {
    let made: string | undefined
    let left = false
    void soundOf(r).then((blob) => {
      if (!blob || left) return
      made = URL.createObjectURL(blob)
      setUrl(made)
    })
    return () => {
      left = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [r.audio, r.createdAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const register = useRef(onPlayer)
  useEffect(() => {
    const el = audio.current!
    const tell = register.current
    tell(el)
    const keep = () => !el.paused && writeLocal(SPOT, { id: r.id!, at: el.currentTime })
    window.addEventListener('pagehide', keep)
    return () => {
      window.removeEventListener('pagehide', keep)
      keep()
      el.pause()
      tell(null)
    }
  }, [r.id])

  const name = r.name || 'Recording'
  return (
    <div className={`take${playing ? ' on' : ''}`} data-take={r.id} onPointerDown={(e) => dragTake(e, name, onPlace)}>
      <span className="take-grip" title="Move">
        <Icon name="grip" size={14} />
      </span>
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget
          if (Number.isFinite(el.duration)) setSeconds(el.duration)
          const spot = readLocal<Spot | null>(SPOT, null)
          if (spot && spot.id === r.id && spot.at < el.duration) {
            el.currentTime = spot.at
            setAt(spot.at)
          }
        }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onSeeked={(e) => {
          setAt(e.currentTarget.currentTime)
          if (e.currentTarget.paused) writeLocal(SPOT, { id: r.id!, at: e.currentTarget.currentTime })
        }}
        onPlay={() => {
          setPlaying(true)
          onPlay()
        }}
        onPause={(e) => {
          setPlaying(false)
          writeLocal(SPOT, { id: r.id!, at: e.currentTarget.ended ? 0 : e.currentTarget.currentTime })
        }}
        onEnded={(e) => {
          e.currentTarget.currentTime = 0
        }}
      />
      <button className="chip" aria-label={`${playing ? 'Pause' : 'Play'} ${name}`} disabled={!url} onClick={onToggle}>
        <Icon name={playing ? 'pause' : 'play'} size={14} fill />
      </button>
      <Field className="take-name" value={r.name} onSave={(n) => void renameRecording(r.id!, n)} placeholder="Recording" label="Recording name" />
      <input
        type="range"
        className="take-bar"
        aria-label={`Place in ${name}`}
        aria-valuetext={clockTime(at)}
        min={0}
        max={seconds || 1}
        step="any"
        value={Math.min(at, seconds || 1)}
        style={{ backgroundSize: `${(100 * Math.min(at, seconds)) / (seconds || 1)}% 4px, 100% 4px` }}
        onChange={(e) => {
          setAt(Number(e.target.value))
          if (audio.current) audio.current.currentTime = Number(e.target.value)
        }}
        // The keyboard goes back to the song.
        onPointerUp={(e) => e.currentTarget.blur()}
      />
      <span className="mono take-time">
        {clockTime(at)} / {clockTime(seconds)}
      </span>
      <button className="chip" aria-label={`Notes of the tune in ${name}`} disabled={!url || writing} onClick={onWrite}>
        {writing ? 'Listening' : 'Notes'}
      </button>
      <button
        className="chip"
        aria-label={`Remove ${name}`}
        title="Remove"
        onClick={() => {
          void removeRecording(r.id!)
          showToast(`Removed ${name}.`, { label: 'Undo', run: () => void restoreRecording(r) })
        }}
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}

/** Choose audio files for the song (M). */
export function AddAudio({ onFiles }: { onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  useKeys((k) => {
    if (k === 'm') input.current?.click()
    else return false
  })
  return (
    <>
      <button className="key" onClick={() => input.current?.click()}>
        Add audio
      </button>
      <input
        ref={input}
        type="file"
        accept="audio/*,.m4a,.qta"
        multiple
        hidden
        aria-label="Audio files"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          onFiles(files)
        }}
      />
    </>
  )
}
