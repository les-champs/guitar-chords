import { useEffect, useRef, useState } from 'react'
import type { TakePlace } from './song'
import { scrollSheet, showTakeDrop, takeDropAt } from './takeDrop'

/**
 * Files dragged from elsewhere and dropped anywhere on the page: in a section, or (null) anywhere else,
 * for the song as a whole. True while they're over the page but not over a section, which shows its own line.
 */
export function useFileDrop(onFiles: (files: File[], to: TakePlace | null) => void): boolean {
  const [over, setOver] = useState(false)
  const drop = useRef(onFiles)
  useEffect(() => {
    drop.current = onFiles
  })
  useEffect(() => {
    let gone: ReturnType<typeof setTimeout> | undefined
    const blocked = () => !!document.querySelector('[aria-modal="true"]')
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const placeOf = (e: DragEvent) => {
      const to = takeDropAt(e.clientX, e.clientY)
      return to === 'loose' ? null : to
    }
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return
      // Always ours: left alone, the browser would open the file instead of the page.
      e.preventDefault()
      e.dataTransfer!.dropEffect = blocked() ? 'none' : 'copy'
      if (!blocked()) scrollSheet(e.clientX, e.clientY, 14)
      const to = blocked() ? null : placeOf(e)
      showTakeDrop(to)
      setOver(!blocked() && !to)
      // Leaving the window isn't reported reliably, but these stop coming.
      clearTimeout(gone)
      gone = setTimeout(() => {
        showTakeDrop(null)
        setOver(false)
      }, 500)
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      clearTimeout(gone)
      showTakeDrop(null)
      setOver(false)
      if (!blocked()) drop.current([...e.dataTransfer!.files], placeOf(e))
    }
    window.addEventListener('dragover', onOver)
    window.addEventListener('drop', onDrop)
    return () => {
      clearTimeout(gone)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [])
  return over
}
