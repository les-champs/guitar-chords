import Dexie, { type Table } from 'dexie'

/**
 * Everything the app remembers, kept in this browser (IndexedDB).
 * Nothing is sent anywhere; Export/Import backup moves it between browsers.
 */

/** One chord in a song, exactly as you put it there. */
export interface SongChord {
  /** The chord's id ("9:m7", "0:maj/7"); empty for a shape no chord type names. */
  chord: string
  /** Its name when you added it ("B♭", or the name you gave a custom shape). */
  name: string
  /** The exact shape, one fret per string, and the tuning it's played in. */
  frets: number[]
  tuning: string
  /** How long it lasts. */
  beats: number
  /** Set while the song is transposed: the chord as you wrote it, and how many semitones it has moved since. Moving back gives exactly this. */
  home?: { chord: string; name: string; frets: number[]; by: number }
}

/** Verse, chorus … */
export interface Section {
  id: string
  name: string
  chords: SongChord[]
  /** Times it's played before moving on (absent: once). */
  repeat?: number
  lyrics?: string
}

export interface Song {
  id?: number
  title: string
  /** Always at least one. */
  sections: Section[]
  /** The key, when you've set it yourself; otherwise it's worked out from the chords. Named by the shapes you play (a capo raises it). */
  key?: { pc: number; minor: boolean }
  /** Beats in a bar: 4 (4/4), 3 (3/4) or 6 (6/8). */
  bar: number
  tempo: number
  /** Raises everything you hear; the shapes and their names stay as they are. */
  capo: number
  note: string
  createdAt: number
  /** The list shows the last edited first. */
  updatedAt: number
}

/**
 * The old notebook (before songs): a chord shape, a progression from the library in a key,
 * or a progression you wrote. Copied into songs once and then left alone (`moved`).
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
  /** Already copied into songs. */
  moved?: boolean
}

/** One chord in an old notebook progression. */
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
 * A chord shape kept for later: a favourite (any shape, hearted with F) or a custom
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
  songs!: Table<Song, number>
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
    this.version(5).stores({ songs: '++id, updatedAt' })
  }
}

export const db = new FretDB()

export interface Backup {
  app: 'fret'
  version: 1
  exportedAt: number
  /** Your songs (backups made before songs existed have none). */
  songs?: Song[]
  /** The old notebook. */
  saved?: Saved[]
  /** Chord types you made (backups made before the builder have none). */
  chordTypes?: ChordType[]
  /** Favourite and custom chord shapes (backups made before them have none). */
  shelf?: Shelved[]
}

export async function exportAll(): Promise<Backup> {
  const [songs, saved, chordTypes, shelf] = await Promise.all([db.songs.toArray(), db.saved.toArray(), db.chordTypes.toArray(), db.shelf.toArray()])
  return { app: 'fret', version: 1, exportedAt: Date.now(), songs, saved, chordTypes, shelf }
}

/**
 * Replace what a backup holds with its contents. Anything newer than the backup is left as it is:
 * a backup from before songs existed keeps your songs, and its notebook is then copied in beside them.
 */
export async function importAll(data: unknown) {
  const b = data as Partial<Backup>
  if (b?.app !== 'fret') throw new Error('This file is not a backup from here.')
  await db.transaction('rw', [db.songs, db.saved, db.chordTypes, db.shelf], async () => {
    if (Array.isArray(b.songs)) {
      await db.songs.clear()
      await db.songs.bulkPut(b.songs)
    }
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
