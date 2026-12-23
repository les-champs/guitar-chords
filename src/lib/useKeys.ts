import { useEffect, useRef } from 'react'

/** A field you type in, where letters are letters. */
export function typingIn(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
}

/**
 * Whether you're going round the buttons with Tab. A button that was only clicked keeps the focus too (not
 * in Safari), and browsers call that keyboard focus from the next key on, so asking the button won't do.
 */
let tabbing = false
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => e.key === 'Tab' && (tabbing = true), true)
  window.addEventListener('pointerdown', () => (tabbing = false), true)
}

/**
 * Whether a key is for the shortcuts: not while typing in a field, with ⌘/Ctrl held (Alt too,
 * except with an arrow), or while a dialog is open, unless they're that dialog's own.
 */
export function takesKey(e: KeyboardEvent, inDialog = false, byTab = tabbing): boolean {
  // Something else has used it already (a dialog closing on Escape, say).
  if (e.defaultPrevented) return false
  const arrow = e.key.startsWith('Arrow')
  if (typingIn(e.target) || e.metaKey || e.ctrlKey || (e.altKey && !arrow) || (e.repeat && !arrow)) return false
  // A button reached with Tab: Enter and space press it.
  if (byTab && (e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement) return false
  return inDialog || !document.querySelector('[aria-modal="true"]')
}

/**
 * Keyboard shortcuts while a panel is on screen (`inDialog`: the panel is a dialog).
 * Return false from the handler to let a key through.
 */
export function useKeys(handler: (key: string, e: KeyboardEvent) => boolean | void, inDialog = false) {
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (takesKey(e, inDialog) && ref.current(e.key, e) !== false) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [inDialog])
}
