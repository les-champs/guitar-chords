import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const ICONS = {
  fork: 'M8 3v6.500a4 4 0 0 0 8 0V3M12 13.500V21',
  gear: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8 3.5-.1-1.2 2-1.6-2-3.4-2.4 1a8 8 0 0 0-2-1.2L15 3h-4l-.4 2.6a8 8 0 0 0-2 1.2l-2.5-1-2 3.4 2 1.6a8 8 0 0 0 0 2.4l-2 1.6 2 3.4 2.5-1a8 8 0 0 0 2 1.2L11 21h4l.4-2.6a8 8 0 0 0 2-1.2l2.5 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  left: 'm14.5 6-6 6 6 6',
  right: 'm9.5 6 6 6-6 6',
  up: 'm6 14.5 6-6 6 6',
  down: 'm6 9.5 6 6 6-6',
  minus: 'M6 12h12',
  plus: 'M12 6v12M6 12h12',
  play: 'M8 5.5v13l10-6.500Z',
  pause: 'M8 6v12M16 6v12',
  close: 'm7 7 10 10M17 7 7 17',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.400-7.500 10-7.500 10Z',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
} as const

export function Icon({ name, size = 18, fill }: { name: keyof typeof ICONS; size?: number; fill?: boolean }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={ICONS[name]} fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'more' || name === 'grip' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

interface StepperProps {
  label: string
  /** What the two keys do, for screen readers and tooltips. */
  down: string
  up: string
  onDown: () => void
  onUp: () => void
  atMin?: boolean
  atMax?: boolean
  children: React.ReactNode
  title?: string
}

/** A readout with a key on each side: key, capo. */
export function Stepper({ label, down, up, onDown, onUp, atMin, atMax, children, title }: StepperProps) {
  return (
    <span className="stepper" role="group" aria-label={label}>
      <span className="lbl">{label}</span>
      <button className="key" aria-label={down} title={down} onClick={onDown} disabled={atMin}>
        <Icon name="minus" size={14} />
      </button>
      <span className="lcd mono readout" title={title}>
        {children}
      </span>
      <button className="key" aria-label={up} title={up} onClick={onUp} disabled={atMax}>
        <Icon name="plus" size={14} />
      </button>
    </span>
  )
}

/** A select that hands the keyboard back once you've picked, so shortcuts carry on working. */
export function Select({ className = '', onPick, ...props }: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & { onPick: (value: string) => void }) {
  return (
    <span className={`select ${className}`}>
      <select
        {...props}
        onChange={(e) => {
          onPick(e.target.value)
          e.target.blur()
        }}
      />
      <Icon name="down" size={14} />
    </span>
  )
}

interface FieldProps {
  value: string
  onSave: (text: string) => void
  className?: string
  placeholder?: string
  label: string
  /** Several lines, growing with the text. */
  lines?: boolean
  /** As wide as what's in it. */
  fit?: boolean
  onFocus?: () => void
  /** Changes when the lines get taller or lower: it measures itself again. */
  tall?: boolean
}

/** Text that saves as you type. Keeps its own copy while you're in it, so saving never moves the caret. */
export function Field({ value, onSave, className, placeholder, label, lines, fit, onFocus, tall }: FieldProps) {
  const [text, setText] = useState(value)
  const el = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  // Changed from outside (undo, another song): show that, unless you're typing here.
  useEffect(() => {
    if (document.activeElement !== el.current) queueMicrotask(() => setText(value))
  }, [value])
  useLayoutEffect(() => {
    const t = el.current
    if (!lines || !t) return
    const fit = () => {
      t.style.height = '0'
      t.style.height = `${t.scrollHeight}px`
    }
    fit()
    // Narrower or wider (the window, a scrollbar): the lines break elsewhere.
    let width = t.clientWidth
    const size = new ResizeObserver(() => {
      if (t.clientWidth !== width) fit()
      width = t.clientWidth
    })
    size.observe(t)
    return () => size.disconnect()
  }, [text, lines, tall])
  const props = {
    ref: el,
    className,
    placeholder,
    'aria-label': label,
    value: text,
    spellCheck: false,
    onFocus,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setText(e.target.value)
      onSave(e.target.value)
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Escape' || (e.key === 'Enter' && !lines)) (e.target as HTMLElement).blur()
    },
  }
  if (lines) return <textarea rows={1} {...props} />
  if (!fit) return <input {...props} />
  return (
    <span className="fit" data-text={text || placeholder}>
      <input size={1} {...props} />
    </span>
  )
}
