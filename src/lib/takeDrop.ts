import type { TakePlace } from './song'

/**
 * Where a recording dragged over the page would land: a file from outside, or one that's already in
 * the song. Read off the page: `data-sec` (a section), `data-takes` (its recordings), `data-take` (one).
 */

/** In a section, or 'loose': with the song as a whole, under the sheet. Null: nowhere. */
export function takeDropAt(x: number, y: number): TakePlace | 'loose' | null {
  const under = document.elementsFromPoint(x, y)
  const section = under.find((e): e is HTMLElement => e instanceof HTMLElement && !!e.dataset.sec)
  if (!section) return !under.some((e) => e.matches('.sheet')) && under.some((e) => e.matches('.screen')) ? 'loose' : null
  // Before the first one whose middle is below the pointer.
  const next = [...section.querySelectorAll<HTMLElement>('[data-take]')].find((t) => {
    const r = t.getBoundingClientRect()
    return y < r.top + r.height / 2
  })
  return { section: section.dataset.sec!, before: next ? Number(next.dataset.take) : null }
}

/** The orange line there. */
export function showTakeDrop(to: ReturnType<typeof takeDropAt>) {
  document.querySelectorAll('.take-before, .take-end, .take-loose').forEach((e) => e.classList.remove('take-before', 'take-end', 'take-loose'))
  if (!to) return
  if (to === 'loose') (document.querySelector('.takes') ?? document.querySelector('.screen > .keys'))?.classList.add('take-loose')
  else if (to.before != null) document.querySelector(`[data-take="${to.before}"]`)?.classList.add('take-before')
  else document.querySelector(`[data-takes="${to.section}"]`)?.classList.add('take-end')
}

const EDGE = 40

/** Near the top or bottom of the sheet: bring more of it into view. */
export function scrollSheet(x: number, y: number, by: number) {
  const sheet = document.querySelector<HTMLElement>('.sheet')
  if (!sheet) return
  const r = sheet.getBoundingClientRect()
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return
  if (y < r.top + EDGE) sheet.scrollTop -= by
  else if (y > r.bottom - EDGE) sheet.scrollTop += by
}

/** Drag a recording by anything on it that isn't a control. */
export function dragTake(e: React.PointerEvent<HTMLElement>, name: string, onDrop: (to: TakePlace | null) => void) {
  if (e.button !== 0 || (e.target as Element).closest('button, input')) return
  // No text selected along the way. That also keeps a field you're typing in open, so close it.
  e.preventDefault()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  const { clientX: x0, clientY: y0 } = e
  const take = e.currentTarget
  let x = x0
  let y = y0
  let ghost: HTMLElement | null = null
  let timer: ReturnType<typeof setInterval> | undefined
  const onPointerMove = (m: PointerEvent) => {
    x = m.clientX
    y = m.clientY
    if (!ghost) {
      if (Math.hypot(x - x0, y - y0) < 6) return
      ghost = document.createElement('div')
      ghost.className = 'ghost'
      ghost.textContent = name
      document.body.append(ghost)
      take.classList.add('lifted')
      // Held still at an edge it keeps scrolling, and what's under the pointer changes.
      timer = setInterval(() => {
        scrollSheet(x, y, 8)
        showTakeDrop(takeDropAt(x, y))
      }, 16)
    }
    ghost.style.transform = `translate(${x + 10}px, ${y + 8}px)`
    showTakeDrop(takeDropAt(x, y))
  }
  const finish = (drop: boolean) => {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', onKey, true)
    clearInterval(timer)
    const to = drop && ghost ? takeDropAt(x, y) : null
    ghost?.remove()
    take.classList.remove('lifted')
    showTakeDrop(null)
    if (to) onDrop(to === 'loose' ? null : to)
  }
  const up = () => finish(true)
  const cancel = () => finish(false)
  const onKey = (k: KeyboardEvent) => {
    if (k.key !== 'Escape' || !ghost) return
    k.preventDefault()
    k.stopPropagation()
    cancel()
  }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', onKey, true)
}
