/** "2026-12-20" for the local date (not UTC, so the day changes at your midnight). */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The day before a day key. */
export function prevDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d - 1))
}

/** Days from a to b (b later is positive). */
export function daysBetween(a: string, b: string): number {
  const toDate = (k: string) => {
    const [y, m, d] = k.split('-').map(Number)
    return new Date(y, m - 1, d).getTime()
  }
  return Math.round((toDate(b) - toDate(a)) / 86_400_000)
}
