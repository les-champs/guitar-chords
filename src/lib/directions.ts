/** Plain-words directions for playing a chord shape. */
const FINGER = ['', 'index', 'middle', 'ring', 'little']
const STRING = ['low E (thickest)', 'A', 'D', 'G', 'B', 'high E (thinnest)']

/** Plain-words directions for a shape: which finger goes where, and which strings to strum. */
export function directions(frets: number[], fingers: number[]): string[] {
  const out: string[] = []
  const barreFinger = fingers.find((f, s) => f > 0 && fingers.filter((g, t) => g === f && frets[t] === frets[s]).length > 1)
  if (barreFinger) {
    const strings = frets.map((_, s) => s).filter((s) => fingers[s] === barreFinger)
    out.push(`Lay your ${FINGER[barreFinger]} finger flat across fret ${frets[strings[0]]}, from the ${STRING[strings[0]]} to the ${STRING[strings.at(-1)!]} string.`)
  }
  frets.forEach((f, s) => {
    if (f > 0 && fingers[s] !== barreFinger) out.push(`${cap(FINGER[fingers[s]])} finger: ${STRING[s]} string, fret ${f}.`)
  })
  const first = frets.findIndex((f) => f >= 0)
  const muted = frets.map((f, s) => (f < 0 ? s : -1)).filter((s) => s >= 0)
  out.push(first > 0 ? `Strum from the ${STRING[first]} string down; skip the ${muted.filter((s) => s < first).map((s) => STRING[s].split(' ')[0]).join(' and ')} string${first > 1 ? 's' : ''}.` : 'Strum all six strings.')
  const inner = muted.filter((s) => s > first)
  if (inner.length) out.push(`Mute the ${inner.map((s) => STRING[s].split(' ')[0]).join(' and ')} string by touching it lightly with a fretting finger.`)
  return out
}

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
