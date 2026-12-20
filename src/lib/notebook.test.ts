import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, exportAll, importAll, type OwnChord } from './db'
import { addSaved, chordsText, findChord, findProg, moveSaved, parseBars, removeSaved, restoreSaved, savedSub, savedTitle, sequenceOf, shiftChord, shiftText, moveShape, ownItems, ownPatch, itemsOf } from './notebook'
import { chordName, parseChord, setCustomQualities } from './theory/chords'

const names = (cs: { root: number }[]) => cs.map((c) => chordName(c as never))

describe('typing your own progression', () => {
  it('reads bars, shared bars and slash chords, and tidies names', () => {
    expect(parseBars('am F  C,G g/b')).toEqual({ bars: ['Am', 'F', 'C,G', 'G/B'], bad: [] })
    expect(parseBars('C | G - Am | F').bars).toEqual(['C', 'G', 'Am', 'F'])
    expect(parseBars('Am, F, C, G').bars).toEqual(['Am', 'F', 'C', 'G'])
    expect(parseBars('C,D,E,F').bars).toEqual(['C,D,E,F'])
  })
  it('says what it could not read', () => {
    expect(parseBars('C Hm G').bad).toEqual(['Hm'])
    expect(parseBars('C,D,E').bad[0]).toMatch(/1, 2 or 4/)
  })
  it('moves chords to another key', () => {
    expect(chordName(shiftChord(parseChord('Am')!, 2))).toBe('Bm')
    expect(chordName(shiftChord(parseChord('C/G')!, 2))).toBe('D/A')
    expect(chordName(shiftChord(parseChord('Bb')!, 0))).toBe('Bb')
    expect(shiftText(0)).toBe('as written')
    expect(shiftText(2)).toBe('up 2 frets')
    expect(shiftText(11)).toBe('down 1 fret')
  })
})

describe('notebook', () => {
  beforeEach(async () => {
    await db.saved.clear()
  })

  it('keeps chords and progressions, newest first, and finds them again', async () => {
    const a = await addSaved({ kind: 'chord', chord: '9:m', frets: [-1, 0, 2, 2, 1, 0], tuning: 'standard', title: 'Am' })
    const b = await addSaved({ kind: 'prog', prog: 'pop', key: 7 })
    const list = await db.saved.orderBy('order').toArray()
    expect(list.map((s) => s.id)).toEqual([b, a])
    expect(findChord(list, '9:m', [-1, 0, 2, 2, 1, 0], 'standard')?.id).toBe(a)
    expect(findChord(list, '9:m', [5, 7, 7, 5, 5, 5], 'standard')).toBeUndefined()
    expect(findProg(list, 'pop', 7)?.id).toBe(b)
    expect(findProg(list, 'pop', 0)).toBeUndefined()
    expect(savedTitle(list[1])).toBe('Am')
    expect(savedSub(list[1])).toBe('x02210')
  })

  it('reorders, removes and puts back', async () => {
    const a = await addSaved({ kind: 'own', chords: 'C G' })
    const b = await addSaved({ kind: 'own', chords: 'Am F' })
    await moveSaved(b, 1)
    expect((await db.saved.orderBy('order').toArray()).map((s) => s.id)).toEqual([a, b])
    const gone = await removeSaved(a)
    expect(await db.saved.count()).toBe(1)
    await restoreSaved(gone!)
    expect((await db.saved.orderBy('order').toArray()).map((s) => s.id)).toEqual([a, b])
  })

  it('plays your own progression in any key, with a capo when it helps', async () => {
    const id = await addSaved({ kind: 'own', chords: 'C G Am F', shift: 3 })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(names(seq.heard)).toEqual(['Eb', 'Bb', 'Cm', 'Ab'])
    // A capo turns the flat key into open shapes; capo 3 gives back the shapes as written.
    expect(seq.options[0].capo).toBeGreaterThan(0)
    expect(names(seq.options.find((o) => o.capo === 3)!.shapes)).toEqual(['C', 'G', 'Am', 'F'])
  })

  it('copies a library progression as chords you can change', async () => {
    const id = await addSaved({ kind: 'prog', prog: 'pop', key: 7 })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(chordsText(seq)).toBe('G D Em C')
  })

  it('goes into backups and comes back; older backups leave it alone', async () => {
    await addSaved({ kind: 'own', chords: 'C G', note: 'chorus' })
    const backup = await exportAll()
    expect(backup.saved).toHaveLength(1)
    await db.saved.clear()
    await importAll(backup)
    expect((await db.saved.toArray())[0].note).toBe('chorus')
    await importAll({ ...backup, saved: undefined })
    expect(await db.saved.count()).toBe(1)
  })

  it('restores backups made while the app still had practice history, and refuses other files', async () => {
    const backup = await exportAll()
    expect(backup).not.toHaveProperty('progress')
    const old = { app: 'fret', version: 1, exportedAt: 0, progress: [{ key: '4:m@022000', due: '2026-12-21T04:00:00.000Z' }], attempts: [{ at: 0, day: '2026-12-20', kind: 'new' }], sessions: [], saved: [{ id: 7, kind: 'own', chords: 'Am F', note: 'verse', order: 0, createdAt: 0 }] }
    await importAll(old)
    expect((await db.saved.toArray()).map((s) => s.note)).toEqual(['verse'])
    await expect(importAll({ app: 'other', saved: [] })).rejects.toThrow('not a Fret backup')
  })
})

describe('the shapes you pick for your own progression', () => {
  it('plays your shape, and the easiest one where you picked none', async () => {
    // Am as a barre at fret 5, picked from your favorites; F left to the app.
    const id = await addSaved({ kind: 'own', chords: 'Am F', shapes: [[5, 7, 7, 5, 5, 5], null] })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(seq.mine).toBe(true)
    expect(seq.options[0].capo).toBe(0)
    expect(seq.options[0].voicings[0].frets).toEqual([5, 7, 7, 5, 5, 5])
    expect(seq.options[0].voicings[1].frets).toEqual(seq.options.find((o) => o.capo === 0)!.voicings[1].frets)
  })
  it('moves your shape with the key, when it can move', async () => {
    expect(moveShape([5, 7, 7, 5, 5, 5], 2)).toEqual([7, 9, 9, 7, 7, 7])
    expect(moveShape([5, 7, 7, 5, 5, 5], 11)).toEqual([4, 6, 6, 4, 4, 4])
    expect(moveShape([-1, 0, 2, 2, 1, 0], 2)).toBeNull()
    const id = await addSaved({ kind: 'own', chords: 'Am', shapes: [[5, 7, 7, 5, 5, 5]], shift: 2 })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(chordName(seq.heard[0])).toBe('Bm')
    expect(seq.options[0].voicings[0].frets).toEqual([7, 9, 9, 7, 7, 7])
  })
  it('keeps your exact open-string shapes in another key, with a capo', async () => {
    // Am as 002210 can't slide up the neck: up 2 frets it stays 002210 with capo 2, never a generated Bm.
    const id = await addSaved({ kind: 'own', chords: 'C Am G7', shapes: [[-1, 3, 5, 5, 5, 3], [0, 0, 2, 2, 1, 0], null], shift: 2 })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(seq.mine).toBe(true)
    expect(seq.heard.map(chordName)).toEqual(['D', 'Bm', 'A7'])
    expect(seq.options[0].capo).toBe(2)
    expect(seq.options[0].voicings[0].frets).toEqual([-1, 3, 5, 5, 5, 3])
    expect(seq.options[0].voicings[1].frets).toEqual([0, 0, 2, 2, 1, 0])
    expect(seq.options[0].shapes.map(chordName)).toEqual(['C', 'Am', 'G7'])
    expect(seq.options.filter((o) => o.capo === 2)).toHaveLength(1)
  })
  it('keeps your exact shape when you change it, and shows the change', async () => {
    const id = await addSaved({ kind: 'own', chords: 'G7', shapes: [[3, 5, 3, 4, 3, 3]] })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(seq.options[0].voicings[0].frets).toEqual([3, 5, 3, 4, 3, 3])
  })
  it('keeps the old behaviour when no shapes are picked', async () => {
    const id = await addSaved({ kind: 'own', chords: 'C G' })
    expect(sequenceOf((await db.saved.get(id))!)!.mine).toBe(false)
  })
})

describe('chords added exactly as you built them', () => {
  beforeEach(async () => {
    await db.saved.clear()
    setCustomQualities([])
  })
  afterEach(() => setCustomQualities([]))

  it('reads progressions saved the old way (typed chords and standard shapes)', async () => {
    const id = await addSaved({ kind: 'own', chords: 'Am F,C G', shapes: [[5, 7, 7, 5, 5, 5], null, null, null] })
    const items = ownItems((await db.saved.get(id))!)
    expect(items.map((i) => i.name)).toEqual(['Am', 'F', 'C', 'G'])
    expect(items[0]).toMatchObject({ frets: [5, 7, 7, 5, 5, 5], tuning: 'standard' })
    expect(items[1].frets).toBeUndefined()
    expect(items.map((i) => !!i.shared)).toEqual([false, false, true, false])
  })

  it('keeps the tuning a custom shape was built in, and plays it in that tuning', async () => {
    // Dsus2 as built in DADGAD: 000000 (all open strings).
    const items: OwnChord[] = [
      { chord: '2:sus2', name: 'Dsus2', frets: [0, 0, 0, 0, 0, 0], tuning: 'dadgad' },
      { chord: '7:maj', name: 'G', frets: [3, 2, 0, 0, 0, 3], tuning: 'standard' },
    ]
    const id = await addSaved({ kind: 'own', ...ownPatch(items) })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(seq.mine).toBe(true)
    expect(seq.options[0].voicings.map((v) => v.frets)).toEqual([
      [0, 0, 0, 0, 0, 0],
      [3, 2, 0, 0, 0, 3],
    ])
    expect(seq.options[0].tunings?.map((t) => t.id)).toEqual(['dadgad', 'standard'])
  })

  it('keeps a chord type of yours, even with a comma in its name', async () => {
    setCustomQualities([{ id: 'mytest', suffix: 'add9,11', name: 'test chord', tones: [[0, 1], [4, 3], [7, 5], [14, 2], [17, 4]], group: 'mine', custom: true }])
    const items: OwnChord[] = [
      { chord: '0:mytest', name: 'Cadd9,11', frets: [-1, 3, 2, 0, 3, 1], tuning: 'standard' },
      { chord: '9:m', name: 'Am' },
    ]
    const id = await addSaved({ kind: 'own', ...ownPatch(items) })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(seq.bars).toBe(2)
    expect(seq.names).toEqual(['Cadd9,11', 'Am'])
    expect(seq.heard[0].quality.id).toBe('mytest')
    expect(seq.options[0].voicings[0].frets).toEqual([-1, 3, 2, 0, 3, 1])
  })

  it('leaves out a chord whose type you deleted, without breaking the rest', async () => {
    const items: OwnChord[] = [
      { chord: '0:mygone', name: 'Cweird', frets: [-1, 3, 2, 0, 1, 0], tuning: 'standard' },
      { chord: '9:m', name: 'Am', frets: [-1, 0, 2, 2, 1, 0], tuning: 'standard' },
    ]
    const id = await addSaved({ kind: 'own', ...ownPatch(items) })
    const seq = sequenceOf((await db.saved.get(id))!)!
    expect(seq.names).toEqual(['Am'])
    expect(seq.options[0].voicings[0].frets).toEqual([-1, 0, 2, 2, 1, 0])
  })

  it('shows your custom name, and goes back to your own shapes when the chords change', async () => {
    const patch = ownPatch([{ chord: '9:m7', name: 'C6/A', frets: [-1, 0, 2, 0, 1, 0], tuning: 'standard' }])
    expect(patch.capo).toBeNull()
    expect(patch.chords).toBe('C6/A')
    const id = await addSaved({ kind: 'own', ...patch })
    const s = (await db.saved.get(id))!
    expect(savedSub(s)).toBe('C6/A')
    // Moved to another key, the name follows the key.
    expect(sequenceOf({ ...s, shift: 2 })!.names).toEqual(['Bm7'])
  })

  it('copies a library progression chord by chord, bars and all', async () => {
    const id = await addSaved({ kind: 'prog', prog: 'pop', key: 0 })
    const items = itemsOf(sequenceOf((await db.saved.get(id))!)!)
    expect(items.map((i) => i.name)).toEqual(['C', 'G', 'Am', 'F'])
    expect(items.every((i) => !i.frets)).toBe(true)
  })

  it('goes into backups and comes back', async () => {
    await addSaved({ kind: 'own', ...ownPatch([{ chord: '2:sus2', name: 'Dsus2', frets: [0, 0, 0, 0, 0, 0], tuning: 'dadgad' }]) })
    const backup = JSON.parse(JSON.stringify(await exportAll()))
    await db.saved.clear()
    await importAll(backup)
    const [s] = await db.saved.toArray()
    expect(s.items).toEqual([{ chord: '2:sus2', name: 'Dsus2', frets: [0, 0, 0, 0, 0, 0], tuning: 'dadgad' }])
  })
})
