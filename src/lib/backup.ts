import { dayKey } from './day'
import { exportAll, importAll, type Backup } from './db'
import { readLocal, writeLocal } from './local'
import { ensureSong, moveNotebookIn } from './songs'
import { moveCustomsOut } from './userChords'

const LAST_BACKUP = 'last-backup'
export const BACKUP_REMINDER_DAYS = 7

export function backupFile(data: Backup): Blob {
  // One piece per recording: all of them in one string can be more than a browser allows.
  const { audio = [], ...rest } = data
  const sounds = audio.map((a, i) => `${i ? ',' : ''}\n${JSON.stringify(a)}`)
  return new Blob([JSON.stringify(rest, null, 1).slice(0, -2), ',\n "audio": [', ...sounds, ']\n}'], { type: 'application/json' })
}

/** Download everything as a JSON file and remember when. */
export async function downloadBackup() {
  const data = await exportAll()
  const blob = backupFile(data)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `songwriter-backup-${dayKey()}.json`
  a.click()
  // A big one takes a while to save.
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  writeLocal(LAST_BACKUP, Date.now())
}

export async function restoreBackup(file: File) {
  await importAll(JSON.parse(await file.text()))
  // An older backup may still keep builder shapes in the notebook, and has a notebook instead of songs.
  await moveCustomsOut(true)
  await moveNotebookIn()
  await ensureSong()
}

export function lastBackup(): number | null {
  return readLocal<number | null>(LAST_BACKUP, null)
}

/** Remind about backups only once something you made has been kept for a week. */
export function backupReminder(firstMade: number | undefined, now = Date.now()): boolean {
  return firstMade != null && now - firstMade > BACKUP_REMINDER_DAYS * 86_400_000 && backupOverdue(true, now)
}

export function backupOverdue(hasData: boolean, now = Date.now()): boolean {
  if (!hasData) return false
  const last = lastBackup()
  return last == null || now - last > BACKUP_REMINDER_DAYS * 86_400_000
}

export function formatAgo(time: number | null, now = Date.now()): string {
  if (time == null) return 'never'
  const days = Math.floor((now - time) / 86_400_000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

/** Ask the browser not to clear this site's data when space runs low. */
export async function requestPersist(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}

export async function isPersisted(): Promise<boolean> {
  try {
    return (await navigator.storage?.persisted?.()) ?? false
  } catch {
    return false
  }
}
