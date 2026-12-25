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
  /** The word of the lyrics it lands on, each time through the section (words.ts), once you've placed them. Absent: worked out from the lengths. */
  over?: (number | null)[]
  /** At the piano: which of its notes is lowest in the right hand (piano.ts), when you've picked that. */
  inv?: number
}

/** A note of a tune: its pitch as written (the capo raises it), when it starts and how long it lasts, in seconds. */
export interface MelodyNote {
  midi: number
  start: number
  length: number
}

/** Verse, chorus … */
export interface Section {
  id: string
  name: string
  chords: SongChord[]
  /** Times it's played before moving on (absent: once). */
  repeat?: number
  lyrics?: string
  /** Recordings that sit in this section, in order (their ids). One in no section belongs to the song as a whole. */
  takes?: number[]
  /** Its tune, as sung (melody.ts). */
  melody?: MelodyNote[]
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
  /** Shown and played as a piano part; the guitar shapes are kept. */
  piano?: boolean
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

/** A voice memo or other audio file kept with a song. */
export interface Recording {
  id?: number
  song: number
  /** Where its sound is, in `audio` (a duplicated song shares it). */
  audio: number
  name: string
  /** "audio/mp4". */
  type: string
  /** 0 when the file doesn't say. */
  seconds: number
  createdAt: number
}

/** The sound itself, as the file had it. */
export interface Sound {
  id?: number
  bytes: ArrayBuffer
}

class FretDB extends Dexie {
  songs!: Table<Song, number>
  saved!: Table<Saved, number>
  chordTypes!: Table<ChordType, string>
  shelf!: Table<Shelved, number>
  recordings!: Table<Recording, number>
  audio!: Table<Sound, number>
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
    this.version(6).stores({ recordings: '++id, song', audio: '++id' })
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
  /** Recordings, and their sound as base64 (backups made before them have none). */
  recordings?: Recording[]
  audio?: { id: number; data: string }[]
}

function toBase64(bytes: ArrayBuffer): string {
  const b = new Uint8Array(bytes)
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

function fromBase64(data: string): ArrayBuffer {
  const s = atob(data)
  const b = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
  return b.buffer
}

export async function exportAll(): Promise<Backup> {
  const [songs, saved, chordTypes, shelf] = await Promise.all([db.songs.toArray(), db.saved.toArray(), db.chordTypes.toArray(), db.shelf.toArray()])
  const ids = new Set(songs.map((s) => s.id))
  const recordings = (await db.recordings.toArray()).filter((r) => ids.has(r.song))
  const sounds = await db.audio.bulkGet([...new Set(recordings.map((r) => r.audio))])
  const audio = sounds.flatMap((a) => (a ? [{ id: a.id!, data: toBase64(a.bytes) }] : []))
  return { app: 'fret', version: 1, exportedAt: Date.now(), songs, saved, chordTypes, shelf, recordings, audio }
}

/**
 * Replace what a backup holds with its contents. Anything newer than the backup is left as it is:
 * a backup from before songs existed keeps your songs, and its notebook is then copied in beside them.
 */
export async function importAll(data: unknown) {
  const b = data as Partial<Backup>
  if (b?.app !== 'fret') throw new Error('This file is not a backup from here.')
  const { songs, recordings } = b
  const sounds = Array.isArray(recordings) ? (b.audio ?? []).map((a) => ({ id: a.id, bytes: fromBase64(a.data) })) : []
  await db.transaction('rw', [db.songs, db.saved, db.chordTypes, db.shelf, db.recordings, db.audio], async () => {
    if (Array.isArray(songs)) {
      const before = await db.songs.toArray()
      await db.songs.clear()
      await db.songs.bulkPut(songs)
      if (!Array.isArray(recordings)) await keepRecorded(before, songs)
    }
    if (Array.isArray(recordings)) {
      await db.recordings.clear()
      await db.audio.clear()
      await db.audio.bulkPut(sounds)
      await db.recordings.bulkPut(recordings)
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

/**
 * After restoring songs from a backup made before recordings: a song that has recordings but isn't in the
 * backup stays, under a new number, or its recordings would end up with whichever song has its old one.
 */
async function keepRecorded(before: Song[], restored: Song[]) {
  const recorded = new Set((await db.recordings.toArray()).map((r) => r.song))
  for (const { id, ...song } of before) {
    if (!recorded.has(id!) || restored.some((s) => s.id === id && s.createdAt === song.createdAt)) continue
    const now = await db.songs.add(song)
    await db.recordings.where('song').equals(id!).modify({ song: now })
  }
}
