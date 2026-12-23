/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Read as files: vitest hands stylesheets over empty.
const page = readFileSync('index.html', 'utf8')
const css = readFileSync('src/index.css', 'utf8')

const block = (selector: string) => {
  const from = css.indexOf(`${selector} {`)
  return css.slice(from, css.indexOf('\n}', from))
}
const names = (text: string) => [...text.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1])
const dark = block(':root')
const light = block(":root[data-theme='light']")

describe('light and dark', () => {
  it('gives every colour a light one too', () => {
    expect(names(dark).length).toBeGreaterThan(50)
    const notColours = ['--mono', '--sans', '--h', '--r']
    expect(names(light).sort()).toEqual(names(dark).filter((n) => !notColours.includes(n)).sort())
  })

  it('uses only names that exist', () => {
    const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))
    expect([...used].filter((n) => !names(dark).includes(n))).toEqual([])
  })

  it('prints the same from both: paper wins over the light palette', () => {
    expect(css.slice(css.indexOf('@media print'))).toContain(":root, :root[data-theme='light'] {")
  })

  it('is set before the first paint', () => {
    const script = page.indexOf('dataset.theme')
    expect(script).toBeGreaterThan(page.indexOf('name="theme-color"'))
    expect(script).toBeLessThan(page.indexOf('</head>'))
  })
})
