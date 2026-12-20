/**
 * Chord progressions: the patterns behind thousands of songs, written as Roman
 * numerals so they work in any key. I is the key's home chord, IV the chord four
 * notes up, and so on; upper case is major, lower case is minor; ♭ means one
 * semitone lower than the major scale's note; 7 adds a seventh.
 *
 * One numeral is one bar (four beats).
 */
export interface ProgressionDef {
  id: string
  name: string
  numerals: string[]
  /** The home chord is minor (i): keys are named as minor keys. */
  minor?: boolean
  group: 'start' | 'pop' | 'minor' | 'blues'
  /** Where you'll hear it and what to listen for. */
  feel: string
}

export const PROGRESSION_GROUPS: { id: ProgressionDef['group']; label: string }[] = [
  { id: 'start', label: 'Start here' },
  { id: 'pop', label: 'Pop and rock' },
  { id: 'minor', label: 'Minor keys' },
  { id: 'blues', label: 'Blues and jazz' },
]

export const PROGRESSIONS: ProgressionDef[] = [
  { id: 'two', name: 'Two-chord vamp', numerals: ['I', 'IV'], group: 'start', feel: 'Back and forth between home and the chord a fourth up. Endless in folk, soul and jam sessions: the easiest way to start playing in time.' },
  { id: 'three', name: 'Three-chord trick', numerals: ['I', 'IV', 'V', 'I'], group: 'start', feel: 'Home, away, tension, home. The backbone of rock and roll, country and folk: with these three chords you can play along to a huge number of songs.' },
  { id: 'pop', name: 'Pop four', numerals: ['I', 'V', 'vi', 'IV'], group: 'start', feel: 'The most used progression in modern pop. Bright, lifting, and it loops forever.' },
  { id: 'pop-minor', name: 'Pop four, minor start', numerals: ['vi', 'IV', 'I', 'V'], group: 'pop', feel: 'The same four chords starting on the minor one: wistful rather than bright.' },
  { id: 'fifties', name: 'Fifties', numerals: ['I', 'vi', 'IV', 'V'], group: 'pop', feel: 'Doo-wop and early rock ballads. Sweet and a bit nostalgic.' },
  { id: 'rock-flat7', name: 'Rock ♭VII', numerals: ['I', 'bVII', 'IV', 'I'], group: 'pop', feel: 'Borrows a chord from outside the key for a big, open, classic-rock sound.' },
  { id: 'canon', name: 'Canon', numerals: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'], group: 'pop', feel: 'A long, stepping-down pattern made famous by Baroque music and reused in countless pop songs and wedding marches.' },
  { id: 'circle', name: 'Circle', numerals: ['vi', 'ii', 'V', 'I'], group: 'pop', feel: 'Each chord pulls to the next, round the circle of fifths, landing home on the last bar.' },
  { id: 'minor-three', name: 'Minor three', numerals: ['i', 'iv', 'V', 'i'], minor: true, group: 'minor', feel: 'The minor version of the three-chord trick. The major V gives a strong pull back home.' },
  { id: 'minor-pop', name: 'Minor pop', numerals: ['i', 'bVI', 'bIII', 'bVII'], minor: true, group: 'minor', feel: 'Dark but driving. Heard all over film music, rock anthems and dance tracks.' },
  { id: 'andalusian', name: 'Andalusian', numerals: ['i', 'bVII', 'bVI', 'V'], minor: true, group: 'minor', feel: 'Steps down to a dramatic major chord. The sound of flamenco, surf rock and plenty of ballads.' },
  { id: 'blues', name: '12-bar blues', numerals: ['I7', 'I7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'], group: 'blues', feel: 'Twelve bars that started the blues, rock and roll and much of jazz. Listen for the move to IV in bar 5 and the turnaround at the end.' },
  { id: 'ii-v-i', name: 'Jazz ii–V–I', numerals: ['ii7', 'V7', 'Imaj7', 'Imaj7'], group: 'blues', feel: 'The most important move in jazz: minor seventh, dominant seventh, home.' },
  { id: 'turnaround', name: 'Turnaround', numerals: ['I', 'vi7', 'ii7', 'V7'], group: 'blues', feel: 'Gets you back to the top of a song. Swingy and smooth.' },
]
