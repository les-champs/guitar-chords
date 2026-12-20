import { useEffect, useRef, useState } from 'react'
import { downloadBackup, formatAgo, isPersisted, lastBackup, requestPersist, restoreBackup } from '../lib/backup'
import { showToast } from '../lib/toast'

interface Props {
  lefty: boolean
  onLefty: (on: boolean) => void
  onClose: () => void
}

/** Settings: left-handed diagrams and backups. */
export function Settings({ lefty, onLefty, onClose }: Props) {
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
          <input type="checkbox" checked={lefty} onChange={(e) => onLefty(e.target.checked)} />
          <span>
            <b>Left-handed diagrams</b>
          </span>
        </label>

        <div className="setting-block">
          <b>Backup</b>
          <small className="fine">Last backup: {formatAgo(backedUp)}.</small>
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
              Keep my data safe
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
