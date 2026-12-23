import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { takesKey } from './useKeys'

/** Just enough of a page: elements, and whether a dialog is open. */
class El {
  isContentEditable = false
  tagName: string
  constructor(tagName: string) {
    this.tagName = tagName
  }
}
class Btn extends El {}
let dialog = false
beforeEach(() => {
  dialog = false
  vi.stubGlobal('HTMLElement', El)
  vi.stubGlobal('HTMLButtonElement', Btn)
  vi.stubGlobal('document', { querySelector: () => (dialog ? {} : null) })
})
afterEach(() => vi.unstubAllGlobals())

const key = (k: string, e: object = {}) => ({ key: k, target: new El('BODY'), metaKey: false, ctrlKey: false, altKey: false, repeat: false, ...e }) as unknown as KeyboardEvent

describe('keyboard shortcuts', () => {
  it('leave typing, ⌘ keys and held letters alone', () => {
    expect(takesKey(key('a'))).toBe(true)
    for (const tag of ['INPUT', 'SELECT', 'TEXTAREA']) expect(takesKey(key('a', { target: new El(tag) }))).toBe(false)
    expect(takesKey(key('a', { metaKey: true }))).toBe(false)
    expect(takesKey(key('a', { altKey: true }))).toBe(false)
    expect(takesKey(key('Enter', { repeat: true }))).toBe(false)
    expect(takesKey(key('ArrowLeft', { altKey: true, repeat: true }))).toBe(true)
  })
  it('let Enter and space press a button reached with Tab, not one that was clicked', () => {
    for (const k of ['Enter', ' ']) {
      expect(takesKey(key(k, { target: new Btn('BUTTON') }), false, true)).toBe(false)
      expect(takesKey(key(k, { target: new Btn('BUTTON') }), false, false)).toBe(true)
    }
    expect(takesKey(key('a', { target: new Btn('BUTTON') }), false, true)).toBe(true)
  })
  it('leave a key alone that something else has used', () => {
    expect(takesKey(key('Escape', { defaultPrevented: true }))).toBe(false)
  })
  it('of the page stop while a dialog is open, and the dialog keeps its own', () => {
    dialog = true
    expect(takesKey(key('Escape'))).toBe(false)
    expect(takesKey(key('Escape'), true)).toBe(true)
    expect(takesKey(key('6'), true)).toBe(true)
  })
})
