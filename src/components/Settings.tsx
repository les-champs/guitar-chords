import { useEffect, useRef, useState } from 'react'
import { downloadBackup, formatAgo, isPersisted, lastBackup, requestPersist, restoreBackup } from '../lib/backup'
import { showToast } from '../lib/toast'
import type { Range } from '../lib/melody'
import { Icon } from './ui'
import { Voice } from './Voice'

interface Props {
  lefty: boolean
  onLefty: (on: boolean) => void
  hear: boolean
  onHear: (on: boolean) => void
  light: boolean
  onLight: (on: boolean) => void
  voice: Range | null
  onVoice: (r: Range) => void
  onKeys: () => void
  onClose: () => void
}

/** Settings: chord sound, left-handed diagrams, light mode, your voice's range and backups. */
export function Settings({ lefty, onLefty, hear, onHear, light, onLight, voice, onVoice, onKeys, onClose }: Props) {
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [backedUp, setBackedUp] = useState(lastBackup())
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    void isPersisted().then(setPersisted)
  }, [])

  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mod dialog" role="dialog" aria-modal="true" aria-label="Settings" onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), onClose())}>
        <div className="mod-head">
          <b>Settings</b>
          <button className="key icon-key" onClick={onClose} aria-label="Close" autoFocus>
            <Icon name="close" size={16} />
          </button>
        </div>

        <label className="switch">
          <input type="checkbox" checked={hear} onChange={(e) => onHear(e.target.checked)} />
          <span>Play chords when clicked</span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={lefty} onChange={(e) => onLefty(e.target.checked)} />
          <span>Left-handed diagrams</span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={light} onChange={(e) => onLight(e.target.checked)} />
          <span>Light mode</span>
        </label>

        <Voice voice={voice} onVoice={onVoice} />

        <div className="setting-block">
          <button className="key" onClick={onKeys}>
            Keyboard shortcuts
          </button>
        </div>

        <div className="setting-block">
          <span className="lbl">Last backup: {formatAgo(backedUp)}</span>
          <div className="keys">
            <button
              className="key"
              onClick={async () => {
                await downloadBackup()
                setBackedUp(lastBackup())
              }}
            >
              Download backup
            </button>
            <button className="key" onClick={() => file.current?.click()}>
              Restore…
            </button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  await restoreBackup(f)
                  showToast('Backup restored.')
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'That file could not be read.')
                }
              }}
            />
          </div>
          {persisted === false && (
            <button
              className="key"
              onClick={async () => {
                setPersisted(await requestPersist())
              }}
            >
              Keep my data safe
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
