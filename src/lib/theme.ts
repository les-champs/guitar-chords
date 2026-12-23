/** The browser's own bar takes the page's colour. */
const BAR = { dark: '#222326', light: '#bab7af' }

/**
 * Light or dark: the palettes are at the top of `index.css`. `index.html` does the same before the
 * first paint (reading `settings`), so opening the page in light mode never flashes dark.
 */
export function showTheme(light: boolean) {
  const theme = light ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme])
}
