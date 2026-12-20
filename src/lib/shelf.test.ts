import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { searchChords, searchShelf } from './chordSearch'
import { db, exportAll, importAll } from './db'
import { addSaved } from './notebook'
import { addShape, findShape, removeShape, restoreShape } from './shelf'
import { allChords } from './theory/library'
import { moveCustomsOut } from './userChords'

beforeEach(async () => {
  await Promise.all([db.saved.clear(), db.shelf.clear(), db.chordTypes.clear()])
})

describe('favorites and custom shapes', () => {
  it('keeps, finds, removes and restores a shape', async () => {
    const id = await addShape({ kind: 'fav', chord: '9:m', frets: [-1, 0, 2, 2, 1, 0], tuning: 'standard', title: 'Am' })
    const items = await db.shelf.toArray()
    expect(findShape(items, 'fav', '9:m', [-1, 0, 2, 2, 1, 0], 'standard')?.id).toBe(id)
    expect(findShape(items, 'custom', '9:m', [-1, 0, 2, 2, 1, 0], 'standard')).toBeUndefined()
    const gone = await removeShape(id)
    expect(await db.shelf.count()).toBe(0)
    await restoreShape(gone!)
    expect(await db.shelf.count()).toBe(1)
  })
  it('goes into backups', async () => {
    await addShape({ kind: 'custom', chord: '0:maj', frets: [-1, 3, 5, 5, 5, 3], tuning: 'standard', title: 'C' })
    const backup = await exportAll()
    expect(backup.shelf).toHaveLength(1)
    await db.shelf.clear()
    await importAll(backup)
    expect(await db.shelf.count()).toBe(1)
  })
  it('moves builder shapes out of the notebook, and leaves library shapes there', async () => {
    // Am as the chart has it: stays. A C shape the library doesn't list: moves to Custom.
    await addSaved({ kind: 'chord', chord: '9:m', frets: [-1, 0, 2, 2, 1, 0], tuning: 'standard', title: 'Am' })
    await addSaved({ kind: 'chord', chord: '0:maj', frets: [-1, 3, -1, 5, 5, 3], tuning: 'standard', title: 'C' })
    await addSaved({ kind: 'own', chords: 'C G', title: 'Mine' })
    await moveCustomsOut(true)
    const saved = await db.saved.toArray()
    expect(saved.map((s) => s.title).sort()).toEqual(['Am', 'Mine'])
    const shelf = await db.shelf.toArray()
    expect(shelf.map((s) => [s.kind, s.title, s.frets.join()])).toEqual([['custom', 'C', '-1,3,-1,5,5,3']])
    // Running again changes nothing.
    await moveCustomsOut(true)
    expect(await db.shelf.count()).toBe(1)
  })
})

describe('finding a chord', () => {
  const all = allChords()
  it('puts the exact name first', () => {
    expect(searchChords('Cmaj7', all)[0].name).toBe('Cmaj7')
    expect(searchChords('f#m', all)[0].name).toBe('F#m')
    expect(searchChords('C/G', all)[0].name).toBe('C/G')
  })
  it('finds by description', () => {
    const hits = searchChords('minor seventh', all, 20).map((c) => c.name)
    expect(hits).toContain('Am7')
    expect(searchChords('d sus', all, 20).every((c) => /sus/.test(c.name))).toBe(true)
  })
  it('finds a chord type on its own', () => {
    const hits = searchChords('maj7', all).map((c) => c.name)
    expect(hits.length).toBeGreaterThan(3)
    expect(hits.every((n) => n.endsWith('maj7'))).toBe(true)
  })
  it('finds your shapes by name, and all of them when nothing is typed', () => {
    const items = [
      { id: 1, kind: 'fav' as const, chord: '9:m', frets: [-1, 0, 2, 2, 1, 0], tuning: 'standard', title: 'Am', order: 0, createdAt: 0 },
      { id: 2, kind: 'custom' as const, chord: '0:maj', frets: [-1, 3, -1, 5, 5, 3], tuning: 'standard', title: 'C', order: 1, createdAt: 0 },
    ]
    expect(searchShelf('', items)).toHaveLength(2)
    expect(searchShelf('am', items).map((h) => h.item.id)).toEqual([1])
    expect(searchShelf('favorite', items).map((h) => h.item.id)).toEqual([1])
  })
})
