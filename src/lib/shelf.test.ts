import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, exportAll, importAll, type Saved } from './db'
import { addShape, findShape, removeShape, restoreShape } from './shelf'
import { moveCustomsOut } from './userChords'

const addSaved = (s: Partial<Saved>) => db.saved.add({ note: '', order: 0, createdAt: 0, ...s } as Saved)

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
