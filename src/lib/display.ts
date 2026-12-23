/** The window of frets to draw: from the nut when the shape fits in five frets, else from its lowest fret. */
export function fretWindow(frets: number[]): { start: number; rows: number } {
  const fretted = frets.filter((f) => f > 0)
  if (!fretted.length) return { start: 1, rows: 5 }
  const max = Math.max(...fretted)
  const min = Math.min(...fretted)
  const start = max <= 5 ? 1 : min
  return { start, rows: Math.max(5, max - start + 1) }
}

/**
 * Scroll a list so its current row is in view, moving only the list itself
 * (scrollIntoView would also scroll the page when the layout is stacked).
 */
export function scrollToCurrent(list: HTMLElement | null) {
  const row = list?.querySelector<HTMLElement>('[aria-current="true"]')
  if (!list || !row) return
  const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop
  if (top < list.scrollTop + 24) list.scrollTop = top - 24
  else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + row.offsetHeight - list.clientHeight + 8
}
