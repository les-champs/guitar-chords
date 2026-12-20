import { useEffect, useRef } from 'react'

/**
 * Keyboard shortcuts while a panel is on screen. Ignored while typing in a field,
 * with ⌘/Ctrl/Alt held, or while a dialog (search, settings) is open.
 * Return false from the handler to let a key through.
 */
export function useKeys(handler: (key: string, e: KeyboardEvent) => boolean | void) {
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (document.querySelector('[aria-modal="true"]')) return
      if (ref.current(e.key, e) !== false) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
