import { dayKey } from './day'
import { exportAll, importAll } from './db'
import { readLocal, writeLocal } from './local'
import { moveCustomsOut } from './userChords'

const LAST_BACKUP = 'last-backup'
export const BACKUP_REMINDER_DAYS = 7

/** Download everything as a JSON file and remember when. */
export async function downloadBackup() {
  const data = await exportAll()
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `fret-backup-${dayKey()}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  writeLocal(LAST_BACKUP, Date.now())
}

export async function restoreBackup(file: File) {
  await importAll(JSON.parse(await file.text()))
  // An older backup may still keep builder shapes in the notebook.
  await moveCustomsOut(true)
}

export function lastBackup(): number | null {
  return readLocal<number | null>(LAST_BACKUP, null)
}

/** Remind about backups only once there's a week of practice worth losing. */
export function backupReminder(firstPractice: number | undefined, now = Date.now()): boolean {
  return firstPractice != null && now - firstPractice > BACKUP_REMINDER_DAYS * 86_400_000 && backupOverdue(true, now)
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
