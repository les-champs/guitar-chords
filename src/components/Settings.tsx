import { useEffect, useRef, useState } from 'react'
import { downloadBackup, formatAgo, isPersisted, lastBackup, requestPersist, restoreBackup } from '../lib/backup'
import { showToast } from '../lib/toast'
import { replanToday } from '../lib/useData'

interface Props {
  daily: boolean
  lefty: boolean
  mic: boolean
  onDaily: (on: boolean) => void
  onLefty: (on: boolean) => void
  onMic: (on: boolean) => void
  onClose: () => void
}

/** Settings: daily session on/off, left-handed diagrams, and backups. */
export function Settings({ daily, lefty, mic, onDaily, onLefty, onMic, onClose }: Props) {
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [backedUp, setBackedUp] = useState(lastBackup())
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    void isPersisted().then(setPersisted)
  }, [])

  return (
    <div className="backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mod dialog" role="dialog" aria-modal="true" aria-label="Settings" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="mod-head">
          <span className="lbl">Settings</span>
          <button className="key small" onClick={onClose} aria-label="Close" autoFocus>
            ✕
          </button>
        </div>

        <label className="switch">
          <input type="checkbox" checked={daily} onChange={(e) => onDaily(e.target.checked)} />
          <span>
            <b>Daily session</b>
            <small>A ready-made plan each day. Off: free practice, you pick the drills.</small>
          </span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={mic} onChange={(e) => onMic(e.target.checked)} />
          <span>
            <b>Use the mic</b>
            <small>Adds Play it to your sessions (play the chord, the mic checks it) and lets the mic count chord changes. Sound is analysed live in this browser and never recorded or sent. Takes effect from the next session; “Plan today’s session again” below adds it today.</small>
          </span>
        </label>
        <label className="switch">
          <input type="checkbox" checked={lefty} onChange={(e) => onLefty(e.target.checked)} />
          <span>
            <b>Left-handed diagrams</b>
            <small>Mirror chord charts and the neck.</small>
          </span>
        </label>

        <div className="setting-block">
          <b>Backup</b>
          <small className="fine">Your progress lives only in this browser. Last backup: {formatAgo(backedUp)}.</small>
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
              Restore from file…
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
              className="key small"
              onClick={async () => {
                setPersisted(await requestPersist())
              }}
            >
              Ask the browser to keep my data safe
            </button>
          )}
          {persisted && <small className="fine">The browser has agreed to keep this site's data.</small>}
        </div>

        <div className="setting-block">
          <b>Today's plan</b>
          <div className="keys">
            <button
              className="key small"
              onClick={async () => {
                await replanToday()
                showToast("Today's session was planned again.")
                onClose()
              }}
            >
              Plan today's session again
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
