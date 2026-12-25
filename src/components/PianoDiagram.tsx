import { LEFT, RIGHT, type Keys } from '../lib/piano'
import { chordName, type Chord } from '../lib/theory/chords'
import { mod12 } from '../lib/theory/notes'

const WHITE = 20
const TALL = 84
const BLACK = new Set([1, 3, 6, 8, 10])
const isBlack = (n: number) => BLACK.has(mod12(n))

/** The keys from one note to another: white ones first, so the black ones lie over them. */
function keysBetween({ from, to }: { from: number; to: number }, x0: number) {
  let x = x0
  const all = Array.from({ length: to - from + 1 }, (_, i) => {
    const n = from + i
    if (isBlack(n)) return { n, x: x - 6, black: true }
    x += WHITE
    return { n, x: x - WHITE, black: false }
  })
  return { keys: [...all.filter((k) => !k.black), ...all.filter((k) => k.black)], end: x }
}

const left = keysBetween(LEFT, 1)
const right = keysBetween(RIGHT, left.end + 14)
const alone = keysBetween(RIGHT, 1)

/** A chord on the keyboard: a stretch for the left hand, and one for the right (`small`: the right only). */
export function PianoDiagram({ chord, keys, small }: { chord: Chord; keys: Keys; small?: boolean }) {
  const shown = small ? alone.keys : [...left.keys, ...right.keys]
  const width = (small ? alone.end : right.end) + 1
  const down = new Set([keys.left, ...keys.right])
  return (
    <svg className="diagram piano" viewBox={`0 0 ${width} ${TALL + 2}`} role="img" aria-label={`${chordName(chord)} on the piano`}>
      {shown.map(({ n, x, black }) => {
        const on = down.has(n)
        return <rect key={n} className={`pk${black ? ' black' : ''}${on ? ' down' : ''}${on && mod12(n) === chord.root ? ' root' : ''}`} x={x} y={1} width={black ? 12 : WHITE} height={black ? TALL * 0.6 : TALL} rx={2} />
      })}
    </svg>
  )
}
