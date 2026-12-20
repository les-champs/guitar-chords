/**
 * The beginner path: chord shapes in the order to learn them, in stages.
 *
 * Each item is a chord name and the shape to learn (standard tuning), so the
 * small F and the full barre F are separate steps. `target` is the clean changes
 * per minute (switching between the newest chord and the one before) needed
 * before the next chord unlocks.
 */
export interface Stage {
  title: string
  target: number
  items: [name: string, frets: string][]
}

export const PATH: Stage[] = [
  {
    title: 'First chords',
    target: 20,
    items: [
      ['Em', '022000'],
      ['Am', 'x02210'],
      ['E', '022100'],
      ['A', 'x02220'],
      ['D', 'xx0232'],
    ],
  },
  {
    title: 'The big three',
    target: 22,
    items: [
      ['G', '320003'],
      ['C', 'x32010'],
      ['Dm', 'xx0231'],
    ],
  },
  {
    title: 'Sevenths',
    target: 24,
    items: [
      ['E7', '020100'],
      ['A7', 'x02020'],
      ['D7', 'xx0212'],
      ['G7', '320001'],
      ['C7', 'x32310'],
      ['B7', 'x21202'],
    ],
  },
  {
    title: 'Colour chords',
    target: 26,
    items: [
      ['Am7', 'x02010'],
      ['Em7', '022030'],
      ['Cadd9', 'x32033'],
      ['Asus2', 'x02200'],
      ['Asus4', 'x02230'],
      ['Dsus2', 'xx0230'],
      ['Dsus4', 'xx0233'],
      ['Fmaj7', 'xx3210'],
      ['Cmaj7', 'x32000'],
      ['Dm7', 'xx0211'],
    ],
  },
  {
    title: 'Power chords',
    target: 30,
    items: [
      ['E5', '022xxx'],
      ['A5', 'x022xx'],
      ['D5', 'xx023x'],
      ['G5', '355xxx'],
    ],
  },
  {
    title: 'First barres',
    target: 18,
    items: [
      ['F', 'xx3211'],
      ['F', '133211'],
      ['Bm', 'x24432'],
    ],
  },
  {
    title: 'Barres anywhere',
    target: 22,
    items: [
      ['F#m', '244222'],
      ['Bb', 'x13331'],
      ['B', 'x24442'],
      ['C#m', 'x46654'],
      ['Gm', '355333'],
      ['Cm', 'x35543'],
      ['G', '355433'],
      ['A', '577655'],
    ],
  },
  {
    title: 'Jazzier colours',
    target: 24,
    items: [
      ['Bm7', 'x24232'],
      ['F#m7', '242222'],
      ['Gmaj7', '320002'],
      ['Amaj7', 'x02120'],
      ['Dmaj7', 'xx0222'],
      ['E9', '020102'],
      ['Cmaj9', 'x32430'],
    ],
  },
]
