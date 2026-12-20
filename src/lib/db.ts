import Dexie, { type Table } from 'dexie'

/**
 * Everything the app remembers, kept in this browser (IndexedDB).
 * Nothing is sent anywhere; Export/Import backup moves it between browsers.
 */

/**
 * Something you kept in your notebook for songwriting: a chord shape, a progression
 * from the library in a key, or a progression you wrote yourself.
 */
export interface Saved {
  id?: number
  kind: 'chord' | 'prog' | 'own'
  /** Chord: its id ("9:m7"), the shape's frets, and the tuning it was saved in. */
  chord?: string
  frets?: number[]
  tuning?: string
  /** Library progression: which one ("pop", "pop~walk"), in which key. */
  prog?: string
  key?: number
  /** Progressions: the capo you picked, or null/absent for the easiest. */
  capo?: number | null
  /** Your own progression: the chords as you typed them, bars split by spaces ("Am F C,G G"). */
  chords?: string
  /**
   * Older own progressions: the shape picked for each chord, in playing order (standard
   * tuning; null = easiest). Newer ones keep `items` instead; `ownItems` reads both.
   */
  shapes?: (number[] | null)[]
  /**
   * Your own progression, chord by chord in playing order: which chord, and the exact shape
   * and tuning you picked. When present it is the truth; `chords` is then just its names.
   */
  items?: OwnChord[]
  /** Your own progression: how many semitones you've moved it from how you typed it. */
  shift?: number
  /** Your name for it (own progressions; others show their own name when empty). */
  title?: string
  note: string
  /** Lower comes first. */
  order: number
  createdAt: number
}

/** One chord in a progression of your own, exactly as you added it. */
export interface OwnChord {
  /** The chord's id ("9:m7", "0:maj/7", "2:mylx3k9" for a chord type of yours). */
  chord: string
  /** Its name when you added it ("B♭", or the name you gave a custom shape). */
  name: string
  /** The exact shape you picked, in `tuning`. Absent: the app picks the easiest (standard tuning). */
  frets?: number[]
  /** The tuning the shape is played in ("standard", "dadgad", "custom:38,45,…"). */
  tuning?: string
  /** Shares a bar with the chord before it (two beats each). */
  shared?: boolean
}

/** A chord type you made in the builder: its name after the root, and its notes as intervals from the root. */
export interface ChordType {
  /** "my" + a stamp: saved chords refer to it ("0:mylx3k9"). */
  id: string
  /** Written after the root: "add♯11", "(no3)". */
  suffix: string
  /** Spoken name: "lydian sparkle". */
  name: string
  /** [semitones above the root, scale step] for each note. */
  tones: [number, number][]
  minorish?: boolean
  optional?: number[]
  createdAt: number
}

/**
 * A chord shape kept in Chords: a favourite (any shape, starred with F) or a custom
 * shape you made and saved in the builder.
 */
export interface Shelved {
  id?: number
  kind: 'fav' | 'custom'
  /** Its chord id ("9:m7"), the shape's frets, and the tuning it was kept in. */
  chord: string
  frets: number[]
  tuning: string
  /** The name as the library wrote it when you kept it ("Bb", not "A#"). */
  title: string
  /** Lower comes first. */
  order: number
  createdAt: number
}

class FretDB extends Dexie {
  saved!: Table<Saved, number>
  chordTypes!: Table<ChordType, string>
  shelf!: Table<Shelved, number>
  constructor() {
    super('fret')
    // Version 1 held the learning features (since removed). Its tables stay so existing
    // databases keep opening; nothing reads or writes them any more.
    this.version(1).stores({
      progress: 'key, due',
      attempts: '++id, day, kind, pair, item',
      sessions: 'day',
    })
    this.version(2).stores({ saved: '++id, order' })
    this.version(3).stores({ chordTypes: 'id' })
    this.version(4).stores({ shelf: '++id, kind, order' })
  }
}

export const db = new FretDB()

export interface Backup {
  app: 'fret'
  version: 1
  exportedAt: number
  /** Your notebook (backups made before it existed have none). */
  saved?: Saved[]
  /** Chord types you made (backups made before the builder have none). */
  chordTypes?: ChordType[]
  /** Favourite and custom chord shapes (backups made before them have none). */
  shelf?: Shelved[]
}

export async function exportAll(): Promise<Backup> {
  const [saved, chordTypes, shelf] = await Promise.all([db.saved.toArray(), db.chordTypes.toArray(), db.shelf.toArray()])
  return { app: 'fret', version: 1, exportedAt: Date.now(), saved, chordTypes, shelf }
}

/**
 * Replace what a backup holds with its contents. A backup from before the notebook (or the
 * builder) existed leaves those as they are. Older backups' practice history is ignored.
 */
export async function importAll(data: unknown) {
  const b = data as Partial<Backup>
  if (b?.app !== 'fret') throw new Error('This file is not a Fret backup.')
  await db.transaction('rw', [db.saved, db.chordTypes, db.shelf], async () => {
    if (Array.isArray(b.saved)) {
      await db.saved.clear()
      await db.saved.bulkPut(b.saved)
    }
    if (Array.isArray(b.chordTypes)) {
      await db.chordTypes.clear()
      await db.chordTypes.bulkPut(b.chordTypes)
    }
    if (Array.isArray(b.shelf)) {
      await db.shelf.clear()
      await db.shelf.bulkPut(b.shelf)
    }
  })
}
