import type { MicStatus } from '../lib/useMic'

interface Props {
  status: MicStatus
  error: string
  level: number
  /** What the mic is hearing, in words. */
  note?: string
}

/** A small strip: mic lamp, input level, and what it's doing. */
export function MicMeter({ status, error, level, note }: Props) {
  const text =
    status === 'error'
      ? error
      : status === 'starting'
        ? 'Starting the mic: allow it if the browser asks, then stay quiet a moment while it listens to the room.'
        : status === 'on'
          ? (note ?? 'Listening.')
          : 'Mic off.'
  return (
    <div className={`mic-meter ${status}`} role="status">
      <span className="mic-lamp" aria-hidden="true" />
      <span className="mic-level" aria-hidden="true">
        <span style={{ width: `${Math.round(level * 100)}%` }} />
      </span>
      <span className="mic-text">{text}</span>
    </div>
  )
}
