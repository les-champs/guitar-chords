import { spelledTones, type Chord } from '../lib/theory/chords'
import { mod12, pretty } from '../lib/theory/notes'
import type { Tuning } from '../lib/theory/tunings'
import type { Voicing } from '../lib/theory/voicings'

interface Props {
  chord: Chord
  voicing: Voicing
  tuning: Tuning
  lefty?: boolean
  /** Also mark every other place on the neck where the chord's notes are. */
  showAll?: boolean
  onPluck?: (string: number, fret: number) => void
  /** Builder: called with the string and fret clicked anywhere on the neck (0 = the open string). */
  onFret?: (string: number, fret: number) => void
}

const FRETS = 15
const W = 900
const NUT = 46
const END = W - 14
const TOP = 18
const GAP = 24
const INLAYS = [3, 5, 7, 9, 15]

/** Fret positions shrink up the neck like a real guitar's. */
const fretX = (f: number) => NUT + ((END - NUT) * (1 - 2 ** (-f / 12))) / (1 - 2 ** (-FRETS / 12))
const midX = (f: number) => (f === 0 ? NUT - 22 : (fretX(f - 1) + fretX(f)) / 2)

/** The whole neck sideways, high string on top (as in tab), with the shape lit up. */
export function Fretboard({ chord, voicing, tuning, lefty, showAll, onPluck, onFret }: Props) {
  const n = tuning.notes.length
  const H = TOP * 2 + GAP * (n - 1) + 22
  // String 0 (low E) at the bottom.
  const y = (s: number) => TOP + (n - 1 - s) * GAP
  const tones = spelledTones(chord)
  const toneOf = (midi: number) => tones.find((t) => t.pc === mod12(midi))
  const flip = (px: number) => (lefty ? W - px : px)
  const mid = (TOP + y(0)) / 2

  return (
    <svg className="fretboard" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${chord.rootName}${chord.quality.suffix} on the whole neck`}>
      {INLAYS.map((f) => (
        <circle key={f} className="fb-inlay" cx={flip(midX(f))} cy={mid} r={5} />
      ))}
      <circle className="fb-inlay" cx={flip(midX(12))} cy={mid - GAP} r={5} />
      <circle className="fb-inlay" cx={flip(midX(12))} cy={mid + GAP} r={5} />
      {Array.from({ length: FRETS }, (_, i) => i + 1).map((f) => (
        <line key={f} className="fb-fret" x1={flip(fretX(f))} x2={flip(fretX(f))} y1={TOP - 6} y2={y(0) + 6} />
      ))}
      <line className="fb-nut" x1={flip(NUT)} x2={flip(NUT)} y1={TOP - 8} y2={y(0) + 8} />
      {tuning.notes.map((_, s) => (
        <line key={s} className="fb-string" x1={flip(NUT)} x2={flip(END)} y1={y(s)} y2={y(s)} style={{ strokeWidth: 1 + (n - 1 - s) * 0.3 }} />
      ))}
      {[3, 5, 7, 9, 12, 15].map((f) => (
        <text key={f} className="fb-num" x={flip(midX(f))} y={H - 4} textAnchor="middle">
          {f}
        </text>
      ))}

      {showAll &&
        tuning.notes.flatMap((open, s) =>
          Array.from({ length: FRETS + 1 }, (_, f) => {
            const t = toneOf(open + f)
            if (!t || voicing.frets[s] === f) return null
            return (
              <g key={`a${s}-${f}`} className="fb-ghost">
                <circle className={t.interval === '1' ? 'root' : ''} cx={flip(midX(f))} cy={y(s)} r={9} />
                <text x={flip(midX(f))} y={y(s) + 4} textAnchor="middle">
                  {pretty(t.note)}
                </text>
              </g>
            )
          }),
        )}

      {voicing.frets.map((f, s) => {
        if (f < 0) return null
        const t = toneOf(tuning.notes[s] + f)
        return (
          <g key={`v${s}`} className="fb-note" onClick={() => onPluck?.(s, f)}>
            <circle className={t?.interval === '1' ? 'root' : ''} cx={flip(midX(f))} cy={y(s)} r={10.5} />
            <text x={flip(midX(f))} y={y(s) + 4} textAnchor="middle">
              {t ? pretty(t.note) : ''}
            </text>
          </g>
        )
      })}

      {onFret &&
        tuning.notes.flatMap((_, s) =>
          Array.from({ length: FRETS + 1 }, (_, f) => {
            const a = flip(f === 0 ? NUT - 44 : fretX(f - 1))
            const b = flip(f === 0 ? NUT : fretX(f))
            return (
              <rect key={`h${s}-${f}`} className="fb-cell" x={Math.min(a, b)} width={Math.abs(b - a)} y={y(s) - GAP / 2} height={GAP} onClick={() => onFret(s, f)}>
                <title>{voicing.frets[s] === f ? 'Click to take this note off' : f === 0 ? 'Open string' : `Fret ${f}`}</title>
              </rect>
            )
          }),
        )}
    </svg>
  )
}
