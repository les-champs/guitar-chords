import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, exportAll, importAll } from './db'
import { addSaved, chordsText, findChord, findProg, moveSaved, parseBars, removeSaved, restoreSaved, savedSub, savedTitle, sequenceOf, shiftChord, shiftText } from './notebook'
import { chordName, parseChord } from './theory/chords'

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
})
