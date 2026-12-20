import type { Chord } from '../lib/theory/chords'
import { spelledTones } from '../lib/theory/chords'
import { mod12, pretty } from '../lib/theory/notes'
import type { Tuning } from '../lib/theory/tunings'
import type { Voicing } from '../lib/theory/voicings'
import { fretWindow } from '../lib/display'

interface Props {
  chord: Chord
  voicing: Voicing
  tuning: Tuning
  /** Mirror for a left-handed player. */
  lefty?: boolean
  /** A small thumbnail: no labels, no interaction. */
  compact?: boolean
  /** Called with the string number (0 = low E) when a string is clicked. */
  onPluck?: (string: number) => void
  /** Show the interval (1, 3, 5) under each string instead of the note name. */
  intervals?: boolean
  /** Leave out the note names under the strings and the root rings (for quizzes). */
  hideNotes?: boolean
  /** Which frets to draw (the builder moves this itself); otherwise it fits the shape. */
  frame?: { start: number; rows: number }
  /** Builder: called with the string and fret clicked (fret 0: above the nut, for open or muted). */
  onCell?: (string: number, fret: number) => void
}

const W = 260
const X0 = 36
const STEP = 37.6
const Y0 = 62
const ROW = 46

/** A classic vertical chord chart: strings up and down, the nut at the top, dots with finger numbers. */
export function ChordDiagram({ chord, voicing, tuning, lefty, compact, onPluck, intervals, hideNotes, frame, onCell }: Props) {
  const { frets, fingers, barre } = voicing
  const { start, rows } = frame ?? fretWindow(frets)
  const n = frets.length
  const x = (s: number) => X0 + (lefty ? n - 1 - s : s) * STEP
  const yMid = (f: number) => Y0 + (f - start + 0.5) * ROW
  const bottom = Y0 + rows * ROW
  const H = compact || hideNotes ? bottom + 10 : bottom + 64
  const tones = spelledTones(chord)
  const nameOf = (midi: number) => (hideNotes ? undefined : tones.find((t) => t.pc === mod12(midi)))
  const label = `${hideNotes ? 'Mystery' : chord.rootName + chord.quality.suffix} chord diagram, frets ${frets.map((f) => (f < 0 ? 'x' : f)).join(' ')}`

  return (
    <svg className={`diagram${compact ? ' compact' : ''}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {/* Frets and strings */}
      {Array.from({ length: rows + 1 }, (_, r) => (
        <line key={`f${r}`} className="dg-fret" x1={X0} x2={X0 + (n - 1) * STEP} y1={Y0 + r * ROW} y2={Y0 + r * ROW} />
      ))}
      {frets.map((_, s) => (
        <line key={`s${s}`} className="dg-string" x1={x(s)} x2={x(s)} y1={Y0} y2={bottom} style={{ strokeWidth: 1.4 + (n - 1 - s) * 0.25 }} />
      ))}
      {start === 1 ? (
        <line className="dg-nut" x1={X0 - 2} x2={X0 + (n - 1) * STEP + 2} y1={Y0} y2={Y0} />
      ) : (
        <text className="dg-fretno" x={lefty ? X0 + (n - 1) * STEP + 19 : X0 - 19} y={yMid(start) + 6} textAnchor={lefty ? 'start' : 'end'}>
          {start}
        </text>
      )}

      {/* Open and muted markers above the nut */}
      {frets.map((f, s) =>
        f === 0 ? (
          <circle key={`o${s}`} className={`dg-open${nameOf(tuning.notes[s])?.interval === '1' ? ' root' : ''}`} cx={x(s)} cy={Y0 - 24} r={8} />
        ) : f < 0 ? (
          <g key={`m${s}`} className="dg-mute">
            <line x1={x(s) - 7} x2={x(s) + 7} y1={Y0 - 31} y2={Y0 - 17} />
            <line x1={x(s) + 7} x2={x(s) - 7} y1={Y0 - 31} y2={Y0 - 17} />
          </g>
        ) : null,
      )}

      {/* Barre */}
      {barre && barre.fret >= start && barre.fret < start + rows && (
        <rect
          className="dg-barre"
          x={Math.min(x(barre.from), x(barre.to)) - 15}
          width={Math.abs(x(barre.to) - x(barre.from)) + 30}
          y={yMid(barre.fret) - 15}
          height={30}
          rx={15}
        />
      )}

      {/* Fretted notes */}
      {frets.map((f, s) => {
        if (f <= 0 || f < start || f >= start + rows) return null
        const underBarre = barre && f === barre.fret && s >= barre.from && s <= barre.to && fingers[s] === (barre.finger ?? 1)
        const root = nameOf(tuning.notes[s] + f)?.interval === '1'
        return (
          <g key={`d${s}`}>
            {!underBarre && <circle className={`dg-dot${root ? ' root' : ''}`} cx={x(s)} cy={yMid(f)} r={15} />}
            {underBarre && root && <circle className="dg-dot root ring-only" cx={x(s)} cy={yMid(f)} r={15} />}
            {!compact && fingers[s] > 0 && (!underBarre || s === (lefty ? barre!.to : barre!.from)) && (
              <text className="dg-finger" x={x(s)} y={yMid(f) + 6} textAnchor="middle">
                {fingers[s]}
              </text>
            )}
          </g>
        )
      })}

      {/* Note names under each string, and click targets for plucking */}
      {!compact &&
        !hideNotes &&
        frets.map((f, s) => {
          const t = f >= 0 ? nameOf(tuning.notes[s] + f) : undefined
          return (
            <g key={`n${s}`}>
              <text className={`dg-note${t?.interval === '1' ? ' root' : ''}`} x={x(s)} y={bottom + 28} textAnchor="middle">
                {f < 0 ? '×' : t ? pretty(intervals ? t.interval : t.note) : '?'}
              </text>
              {onPluck && f >= 0 && (
                <rect
                  className="dg-hit"
                  x={x(s) - STEP / 2}
                  width={STEP}
                  y={Y0 - 40}
                  height={bottom - Y0 + 84}
                  onClick={() => onPluck(s)}
                >
                  <title>{`Play the ${t ? t.note : ''} on this string`}</title>
                </rect>
              )}
            </g>
          )
        })}

      {/* Builder: a click target on every fret of every string, and above the nut */}
      {onCell &&
        frets.map((f, s) => (
          <g key={`c${s}`}>
            <rect className="dg-cell" x={x(s) - STEP / 2} width={STEP} y={Y0 - 40} height={38} onClick={() => onCell(s, 0)}>
              <title>{f === 0 ? 'Open string: click to mute it' : 'Click for an open string'}</title>
            </rect>
            {Array.from({ length: rows }, (_, r) => (
              <rect key={r} className="dg-cell" x={x(s) - STEP / 2} width={STEP} y={Y0 + r * ROW} height={ROW} onClick={() => onCell(s, start + r)}>
                <title>{f === start + r ? 'Click to take this note off' : `Fret ${start + r}`}</title>
              </rect>
            ))}
          </g>
        ))}
    </svg>
  )
}
