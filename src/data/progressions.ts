/**
 * The progression library: the chord patterns behind thousands of songs,
 * written as Roman numerals so they work in any key.
 *
 * How to write one (the `n` field):
 * - Each word is one bar of four beats: 'I V vi IV' is four bars.
 * - Two chords in one bar share it, two beats each: 'ii7,V7'.
 * - I is the key's home chord, IV the chord on the fourth note of the scale,
 *   and so on. Upper case is major, lower case minor.
 * - Numerals count from the tonic's MAJOR scale, even in minor keys: in A minor,
 *   C is ♭III and F is ♭VI. ♭ (written b) is one semitone lower, # one higher.
 * - After the numeral comes the chord type: 7, maj7, 6, 9, sus4, sus2, add9, 7b9,
 *   ° (diminished), °7, ø (half-diminished), + (augmented). Lower case i7 is a
 *   minor seventh, imaj7 minor with a major seventh.
 * - A slash gives the bass note, as a step of the key's scale: in C, 'V/7' is G
 *   with B in the bass (G/B), 'I/5' is C/G, 'i/b7' in A minor is Am/G.
 */
export type GroupId = 'start' | 'pop' | 'borrowed' | 'minor' | 'modal' | 'bass' | 'blues' | 'jazz' | 'soul' | 'folk' | 'classical' | 'cadence' | 'world'

export interface VariationDef {
  id: string
  name: string
  /** Bars, as described above. */
  n: string
  /** The home chord is minor (i): keys are named as minor keys. */
  minor?: boolean
  about: string
}

export interface ProgressionEntry {
  id: string
  name: string
  /** Other names people use for it. */
  aka?: string[]
  n: string
  minor?: boolean
  group: GroupId
  /** Where you'll hear it and what to listen for. */
  about: string
  vars?: VariationDef[]
  /** Other entries worth comparing (ids). */
  see?: string[]
}

export const PROGRESSION_GROUPS: { id: GroupId; label: string }[] = [
  { id: 'start', label: 'Start here' },
  { id: 'pop', label: 'Pop and rock loops' },
  { id: 'borrowed', label: 'Borrowed chords: rock and film' },
  { id: 'minor', label: 'Minor keys' },
  { id: 'modal', label: 'Modal vamps' },
  { id: 'bass', label: 'Moving bass lines' },
  { id: 'blues', label: 'Blues' },
  { id: 'jazz', label: 'Jazz' },
  { id: 'soul', label: 'Soul, gospel and R&B' },
  { id: 'folk', label: 'Folk, country and ragtime' },
  { id: 'classical', label: 'Classical and early music' },
  { id: 'cadence', label: 'Cadences and endings' },
  { id: 'world', label: 'Latin and world' },
]

export const LIBRARY: ProgressionEntry[] = [
  // ── Start here ──
  {
    id: 'two',
    name: 'Two-chord vamp',
    aka: ['I–IV vamp'],
    n: 'I IV',
    group: 'start',
    about: 'Back and forth between home and the chord a fourth up. Endless in folk, soul and jam sessions: the easiest way to start playing in time.',
    vars: [
      { id: 'one-five', name: 'I–V', n: 'I V', about: 'Home and the fifth: the bounce of country, polka and children’s songs.' },
      { id: 'sevenths', name: 'Bluesy sevenths', n: 'I7 IV7', about: 'Both chords as dominant sevenths: the funk and blues version of the vamp.' },
      { id: 'minor', name: 'Minor', n: 'i iv', minor: true, about: 'Minor home, minor fourth: moody and steady.' },
    ],
    see: ['dorian-vamp', 'mixolydian-vamp'],
  },
  {
    id: 'three',
    name: 'Three-chord trick',
    aka: ['I–IV–V', 'Bergamasca'],
    n: 'I IV V I',
    group: 'start',
    about: 'Home, away, tension, home. The backbone of rock and roll, country and folk: with these three chords you can play along to a huge number of songs.',
    vars: [
      { id: 'v-iv', name: 'I–V–IV–I', n: 'I V IV I', about: 'The same three chords with the V before the IV: the rock order, a little more laid back.' },
      { id: 'v7', name: 'With V7', n: 'I IV V7 I', about: 'A seventh on the V makes it pull home harder: the classic folk and hymn ending.' },
      { id: 'eight', name: 'Eight-bar form', n: 'I I IV IV V V I I', about: 'Two bars on each chord: how most campfire songs pace it.' },
    ],
    see: ['brown-eyed', 'la-bamba', 'blues'],
  },
  {
    id: 'pop',
    name: 'Pop four',
    aka: ['Axis progression', 'I–V–vi–IV', 'Four-chord song'],
    n: 'I V vi IV',
    group: 'start',
    about: 'The most used progression in modern pop. Bright, lifting, and it loops forever. Start it on a different chord and you get three more famous progressions.',
    vars: [
      { id: 'walk', name: 'Walking bass', n: 'I V/7 vi IV', about: 'The V with its third in the bass (G/B in G) steps the bass down to vi: a tiny change that makes it sound like a band.' },
      { id: 'from-iv', name: 'From IV', n: 'IV I V vi', about: 'The same loop starting on IV: it sounds like it’s still climbing when it ends.' },
      { id: 'from-v', name: 'From V', n: 'V vi IV I', about: 'Starting on the V: restless at the start, settled at the end.' },
      { id: 'wagon', name: 'Eight-bar song form', n: 'I V vi IV I V IV IV', about: 'Once round, then the second half swaps vi for IV: the shape of countless singalongs.' },
      { id: 'colour', name: 'Open colours', n: 'Iadd9 Vsus4 vi7 IVmaj7', about: 'Add9, sus4, minor seventh and major seventh shapes for a shimmering acoustic sound.' },
    ],
    see: ['pop-minor', 'fifties', 'canon'],
  },
  {
    id: 'pop-minor',
    name: 'Pop four, minor start',
    aka: ['vi–IV–I–V', 'Sensitive female progression'],
    n: 'vi IV I V',
    group: 'start',
    about: 'The same four chords as the pop four, starting on the minor one: wistful rather than bright. Heard from the minor chord it is also the minor-key loop i–♭VI–♭III–♭VII.',
    vars: [
      { id: 'vi-iv-v', name: 'vi–IV–V', n: 'vi IV V V', about: 'Leaves out the home chord, so it never quite settles.' },
      { id: 'sevenths', name: 'Sevenths', n: 'vi7 IVmaj7 I V7sus4', about: 'Softer: minor seventh, major seventh, and a suspended V.' },
    ],
    see: ['pop', 'minor-pop'],
  },
  {
    id: 'fifties',
    name: 'Fifties',
    aka: ['Doo-wop', 'Ice cream changes', 'I–vi–IV–V', 'Heart and Soul'],
    n: 'I vi IV V',
    group: 'start',
    about: 'Doo-wop and early rock ballads. Sweet and a bit nostalgic: the bass moves home, down to vi, then climbs back.',
    vars: [
      { id: 'ii', name: 'With ii (I–vi–ii–V)', n: 'I vi ii V', about: 'The jazzier cousin: ii in place of IV makes a smooth circle back home.' },
      { id: 'half', name: 'Two chords a bar', n: 'I,vi IV,V', about: 'Twice as fast: the whole loop in two bars, as many doo-wop songs and piano practice pieces play it.' },
      { id: 'v7', name: 'With V7', n: 'I vi IV V7', about: 'A seventh on the last chord for a stronger pull back to the top.' },
    ],
    see: ['turnaround', 'pop'],
  },
  {
    id: 'minor-three',
    name: 'Minor three',
    aka: ['i–iv–V'],
    n: 'i iv V i',
    minor: true,
    group: 'start',
    about: 'The minor version of the three-chord trick. The major V gives a strong pull back home.',
    vars: [
      { id: 'natural', name: 'Natural minor (v)', n: 'i iv v i', minor: true, about: 'With a minor v the pull home is gentler: folk and modal.' },
      { id: 'v7', name: 'With V7', n: 'i iv V7 i', minor: true, about: 'A dominant seventh on V: the classic tango and gypsy-jazz ending.' },
      { id: 'ii', name: 'With ii° (i–ii°–V–i)', n: 'i ii° V7 i', minor: true, about: 'The minor-key ii–V–i: dark and dramatic.' },
    ],
    see: ['three', 'minor-ii-v-i'],
  },

  // ── Pop and rock loops ──
  {
    id: 'puff',
    name: 'I–iii–IV',
    n: 'I iii IV I',
    group: 'pop',
    about: 'Home, then a minor chord on the third step that leads gently to IV. Folky and warm.',
    vars: [
      { id: 'to-v', name: 'I–iii–IV–V', n: 'I iii IV V', about: 'Ends on V for a loop that keeps going.' },
      { id: 'ii', name: 'I–iii–ii–V', n: 'I iii ii V', about: 'Steps down to ii and turns round on V.' },
    ],
  },
  {
    id: 'rising',
    name: 'IV–V–vi',
    aka: ['Rising to the minor'],
    n: 'IV V vi vi',
    group: 'pop',
    about: 'Climbs IV, V and lands on the minor vi instead of home: the hopeful-then-sad lift of countless choruses.',
    vars: [
      { id: 'back', name: 'IV–V–vi–IV', n: 'IV V vi IV', about: '“The fourth, the fifth, the minor fall, the major lift.”' },
      { id: 'home', name: 'IV–V–I', n: 'IV V I I', about: 'The same climb landing home: an ending you can feel coming.' },
    ],
    see: ['deceptive'],
  },
  {
    id: 'ascending',
    name: 'Stepping up the scale',
    n: 'I ii iii IV IV iii ii I',
    group: 'pop',
    about: 'Up the scale one chord at a time and back down: so simple it sounds like a hymn.',
    vars: [
      { id: 'up', name: 'Up to V', n: 'I ii iii IV V V I I', about: 'Climbs all the way to V and drops home.' },
    ],
  },
  {
    id: 'open-sus',
    name: 'Open-string sus loop',
    n: 'vi7 I Vsus4 II7sus4',
    group: 'pop',
    about: 'Four shapes that share ringing top strings (the 3rd fret of the B and high E strings, in G), so the chords blur into a drone. The sound of 90s acoustic rock.',
    vars: [
      { id: 'plain', name: 'Plain chords', n: 'vi I V II', about: 'Without the suspensions: you can hear the bare progression under the shimmer.' },
    ],
  },
  {
    id: 'knockin',
    name: 'I–V–ii / I–V–IV',
    n: 'I V ii ii I V IV IV',
    group: 'pop',
    about: 'Home, fifth, then a minor ii the first time and IV the second: the gentle back-and-forth of a much-covered folk-rock song.',
    vars: [{ id: 'short', name: 'I–V–IV only', n: 'I V IV IV', about: 'Just the second line, looped.' }],
  },
  {
    id: 'climb',
    name: 'I–ii–IV–V',
    n: 'I ii IV V',
    group: 'pop',
    about: 'A steady climb to the V, leaving out iii. Bright and optimistic.',
    vars: [
      { id: 'iii', name: 'I–ii–iii–IV', n: 'I ii iii IV', about: 'Straight up the scale, stopping on IV.' },
      { id: 'v-down', name: 'I–IV–ii–V', n: 'I IV ii V', about: 'IV then ii before the V: a little turn before coming home.' },
    ],
  },
  {
    id: 'circle',
    name: 'Circle',
    aka: ['vi–ii–V–I'],
    n: 'vi ii V I',
    group: 'pop',
    about: 'Each chord pulls to the next, round the circle of fifths, landing home on the last bar.',
    vars: [
      { id: 'sevenths', name: 'Jazz sevenths', n: 'vi7 ii7 V7 Imaj7', about: 'With sevenths: the start of hundreds of jazz standards.' },
      { id: 'secondary', name: 'With VI7 and II7', n: 'VI7 II7 V7 I', about: 'Major chords with sevenths all the way round: each one a dominant pulling to the next.' },
    ],
    see: ['diatonic-circle', 'ragtime'],
  },

  // ── Borrowed chords: rock and film ──
  {
    id: 'rock-flat7',
    name: 'Rock ♭VII',
    aka: ['I–♭VII–IV–I', 'Mixolydian loop'],
    n: 'I bVII IV I',
    group: 'borrowed',
    about: 'Borrows a chord from outside the key (♭VII) for a big, open, classic-rock sound. On guitar it’s often D–C–G–D or E–D–A–E.',
    vars: [
      { id: 'v', name: 'With V', n: 'I bVII IV V', about: 'Ends on V for a stronger turn back to the top.' },
      { id: 'minor', name: 'Minor', n: 'i bVII iv i', minor: true, about: 'The same shape from a minor home: darker, more folk.' },
    ],
    see: ['gloria', 'double-plagal', 'mixolydian-vamp'],
  },
  {
    id: 'gloria',
    name: 'I–♭VII–IV',
    aka: ['Gloria chords'],
    n: 'I bVII IV IV',
    group: 'borrowed',
    about: 'Three chords, each a step down in the bass: the garage-rock riff. Played fast, the first two often share a bar.',
    vars: [
      { id: 'split', name: 'Two beats, two beats, four', n: 'I,bVII IV', about: 'The first two chords share a bar, the IV gets a whole bar: the Southern-rock strut.' },
    ],
  },
  {
    id: 'hey-joe',
    name: 'Chain of fifths',
    aka: ['Hey Joe progression', '♭VI–♭III–♭VII–IV–I'],
    n: 'bVI bIII bVII IV I I',
    group: 'borrowed',
    about: 'Five major chords, each a fifth above the last, climbing round to home. On guitar: C G D A E, all open shapes.',
    see: ['double-plagal'],
  },
  {
    id: 'watchtower',
    name: 'Aeolian vamp',
    aka: ['i–♭VII–♭VI–♭VII'],
    n: 'i bVII bVI bVII',
    minor: true,
    group: 'borrowed',
    about: 'Down two steps and back up: a hypnotic minor rock loop that never resolves.',
    vars: [
      { id: 'home', name: 'Back to i', n: 'i bVII bVI bVII i i', minor: true, about: 'Lands back home after the climb.' },
      { id: 'down', name: 'Down only', n: 'i bVII bVI bVI', minor: true, about: 'Just the descent, holding the ♭VI.' },
    ],
  },
  {
    id: 'teen-spirit',
    name: 'i–iv–♭III–♭VI',
    n: 'i iv bIII bVI',
    minor: true,
    group: 'borrowed',
    about: 'Four power chords jumping by fourths: grunge’s most famous riff. Try it with power chords (5) for the real sound.',
    vars: [{ id: 'power', name: 'Power chords', n: 'I5 IV5 bIII5 bVI5', minor: true, about: 'Root and fifth only, no third: heavy and neutral.' }],
  },
  {
    id: 'creep',
    name: 'Major–minor IV',
    aka: ['I–III–IV–iv'],
    n: 'I III IV iv',
    group: 'borrowed',
    about: 'Two borrowed chords: a major III that lifts, then IV turning minor, which sinks. Beautiful and a bit tragic.',
    see: ['plagal'],
  },
  {
    id: 'epic',
    name: 'Epic minor',
    aka: ['i–♭VI–♭VII–i'],
    n: 'i bVI bVII i',
    minor: true,
    group: 'borrowed',
    about: 'The minor chord rises through two big major chords and back: the sound of film trailers, power metal and video game boss fights.',
    vars: [
      { id: 'iv', name: 'i–♭VI–♭VII–iv', n: 'i bVI bVII iv', minor: true, about: 'Ends on iv, so it keeps rolling.' },
    ],
    see: ['mario', 'minor-pop'],
  },
  {
    id: 'sus-moves',
    name: 'Sus moves',
    n: 'Isus4,I Isus4,I IVsus4,IV IVsus2,IV',
    group: 'borrowed',
    about: 'Each chord with a suspended fourth (or second) that falls back into place: a rhythmic, ringing guitar trick more than a progression.',
    vars: [
      { id: 'v', name: 'With V', n: 'Isus4,I IVsus2,IV Vsus4,V Vsus4,V', about: 'Through I, IV and V, each one suspended then resolved.' },
    ],
  },
  {
    id: 'major-iii',
    name: 'Major III lift',
    aka: ['I–III–IV–I'],
    n: 'I III IV I',
    group: 'borrowed',
    about: 'The III chord is major instead of minor, which pushes hard into IV. A bright, surprising lift.',
    vars: [{ id: 'vi', name: 'I–III–vi–IV', n: 'I III vi IV', about: 'III leading to vi, where it really wants to go.' }],
    see: ['creep'],
  },

  // ── Minor keys ──
  {
    id: 'minor-pop',
    name: 'Minor pop',
    aka: ['i–♭VI–♭III–♭VII'],
    n: 'i bVI bIII bVII',
    minor: true,
    group: 'minor',
    about: 'Dark but driving. Heard all over film music, rock anthems and dance tracks. It’s the pop four’s chords, heard from the minor chord.',
    vars: [
      { id: 'biii-first', name: 'i–♭III–♭VII–♭VI', n: 'i bIII bVII bVI', minor: true, about: 'Same chords, different order: up to ♭III then down.' },
      { id: 'sevenths', name: 'Sevenths', n: 'i7 bVImaj7 bIIImaj7 bVII', minor: true, about: 'Softer, jazzier colours on the same loop.' },
    ],
    see: ['pop-minor', 'epic'],
  },
  {
    id: 'andalusian',
    name: 'Andalusian',
    aka: ['i–♭VII–♭VI–V', 'Andalusian cadence'],
    n: 'i bVII bVI V',
    minor: true,
    group: 'minor',
    about: 'Steps down to a dramatic major chord. The sound of flamenco, surf rock and plenty of ballads.',
    vars: [
      { id: 'half', name: 'Two chords a bar', n: 'i,bVII bVI,V', minor: true, about: 'The whole descent in two bars: punchy, as in Hit the Road Jack.' },
      { id: 'v7', name: 'With V7', n: 'i bVII bVI V7', minor: true, about: 'A seventh on the last chord for more bite.' },
    ],
    see: ['phrygian', 'lament'],
  },
  {
    id: 'hotel',
    name: 'Eight-chord minor descent',
    n: 'i V bVII IV bVI bIII iv V',
    minor: true,
    group: 'minor',
    about: 'A long chain that keeps landing somewhere unexpected before swinging back to V. On guitar it’s usually played with a capo.',
  },
  {
    id: 'rising-sun',
    name: 'Minor climb',
    n: 'i bIII IV bVI i bIII V V',
    minor: true,
    group: 'minor',
    about: 'Up through ♭III to a major IV, then a sad ♭VI; the second line swaps in V. Usually picked in 6/8.',
    vars: [{ id: 'short', name: 'First line only', n: 'i bIII IV bVI', minor: true, about: 'Just the climbing first half.' }],
  },
  {
    id: 'smooth',
    name: 'i–♭VI–V',
    n: 'i bVI V V',
    minor: true,
    group: 'minor',
    about: 'Minor home, a big ♭VI, then a tense major V: Latin rock’s favourite loop.',
    vars: [{ id: 'v7', name: 'With V7', n: 'i bVI V7 V7', minor: true, about: 'A seventh on V for more tension.' }],
  },
  {
    id: 'jolene',
    name: 'i–♭III–♭VII',
    n: 'i bIII bVII i',
    minor: true,
    group: 'minor',
    about: 'Up to the relative major and back through ♭VII: insistent and a little haunting.',
    vars: [
      { id: 'dorian', name: 'Dorian (major IV)', n: 'i bIII bVII IV', minor: true, about: 'Ends on a major IV, which brightens the loop: the Dorian sound.' },
    ],
  },
  {
    id: 'minor-v',
    name: 'i–v–♭VII',
    n: 'i v7 bVII i',
    minor: true,
    group: 'minor',
    about: 'A minor v instead of the major V gives it a soulful, unresolved feel.',
    vars: [{ id: 'triads', name: 'Plain triads', n: 'i v bVII i', minor: true, about: 'The same chords without the seventh.' }],
  },
  {
    id: 'minor-cycle',
    name: 'Minor cycle',
    aka: ['i–iv–♭VII–♭III'],
    n: 'i iv bVII bIII',
    minor: true,
    group: 'minor',
    about: 'Four chords round the circle of fifths in a minor key, landing on the bright relative major. Disco, jazz and pop ballads all use it.',
    vars: [
      { id: 'bvi', name: 'On to ♭VI', n: 'i iv bVII bIII bVI bVI V V', minor: true, about: 'Carries on to ♭VI and turns round on V.' },
      { id: 'sevenths', name: 'Sevenths', n: 'i7 iv7 bVII7 bIIImaj7', minor: true, about: 'Jazz colours on the same four chords.' },
    ],
    see: ['diatonic-circle'],
  },

  // ── Modal vamps ──
  {
    id: 'dorian-vamp',
    name: 'Dorian vamp',
    aka: ['i–IV'],
    n: 'i IV',
    minor: true,
    group: 'modal',
    about: 'A minor chord and a MAJOR IV: that major IV is the Dorian mode’s bright spot. Latin rock, funk and jam bands live here.',
    vars: [
      { id: 'sevenths', name: 'i7–IV9', n: 'i7 IV9', minor: true, about: 'With a minor seventh and a ninth chord: the funk version.' },
      { id: 'four', name: 'i–IV–i–♭VII', n: 'i IV i bVII', minor: true, about: 'Adds ♭VII on the way back.' },
    ],
  },
  {
    id: 'dorian-ii',
    name: 'i7–ii7',
    n: 'i7 ii7',
    minor: true,
    group: 'modal',
    about: 'Two minor sevenths a step apart: a smooth Dorian sway for jazz-soul and singer-songwriter grooves.',
    vars: [{ id: 'vi', name: 'i7–vi7', n: 'i7 vi7', minor: true, about: 'Drops to a minor vi seventh instead: the Dorian sixth.' }],
  },
  {
    id: 'mixolydian-vamp',
    name: 'Mixolydian vamp',
    aka: ['I–♭VII'],
    n: 'I bVII',
    group: 'modal',
    about: 'A major chord and the major chord a whole step below: open, droning, psychedelic. On guitar it’s great over open strings.',
    vars: [
      { id: 'v', name: 'I–v', n: 'I v', about: 'A minor v instead: also Mixolydian, softer.' },
    ],
    see: ['rock-flat7'],
  },
  {
    id: 'lydian',
    name: 'Lydian lift',
    aka: ['I–II'],
    n: 'I II',
    group: 'modal',
    about: 'Home and a MAJOR II a step up: dreamy, floating, a bit magical. Film composers use it for wonder and flight.',
    vars: [
      { id: 'maj7', name: 'Imaj7–II', n: 'Imaj7 II', about: 'A major seventh on I: even more floating.' },
      { id: 'iv', name: 'I–II–IV–I', n: 'I II IV I', about: 'Lifts to II, then settles through IV.' },
    ],
  },
  {
    id: 'phrygian',
    name: 'Phrygian vamp',
    aka: ['i–♭II'],
    n: 'i bII',
    minor: true,
    group: 'modal',
    about: 'A minor chord and the major chord a semitone above: dark, Spanish, menacing. Metal and flamenco both love it.',
    vars: [
      { id: 'dominant', name: 'Phrygian dominant (I–♭II)', n: 'I bII', about: 'With a major home chord: the sound of Middle Eastern and surf guitar.' },
      { id: 'iii', name: 'i–♭II–♭III–♭II', n: 'i bII bIII bII', minor: true, about: 'Climbs one more step and back.' },
    ],
    see: ['andalusian'],
  },
  {
    id: 'aeolian-two',
    name: 'i–♭VII',
    n: 'i bVII',
    minor: true,
    group: 'modal',
    about: 'A minor chord and the major chord a step below: the sea shanty and folk-rock rocking chair.',
    vars: [{ id: 'bvi', name: 'i–♭VI', n: 'i bVI', minor: true, about: 'Swaps to ♭VI, the chord a major third below: wistful.' }],
  },
  {
    id: 'so-what',
    name: 'Modal jazz',
    aka: ['So What changes'],
    n: 'i7 i7 i7 i7 bii7 bii7 i7 i7',
    minor: true,
    group: 'modal',
    about: 'One minor seventh chord for a long time, then up a semitone and back. The space is the point: players improvise over the Dorian scale.',
  },

  // ── Moving bass lines ──
  {
    id: 'descending-bass',
    name: 'Descending bass',
    aka: ['Walkdown'],
    n: 'I V/7 vi I/5 IV I/3 ii V',
    group: 'bass',
    about: 'The chords change while the bass walks straight down the scale, one note per bar. Slash chords (G/B, C/G …) keep the bass stepping. Grand and stately.',
    vars: [
      { id: 'short', name: 'Four bars', n: 'I V/7 vi vi/5', about: 'Just the first four steps: C G/B Am Am/G in C.' },
      { id: 'iv', name: 'Down to IV', n: 'I V/7 vi vi/5 IV IV V V', about: 'Walks down to IV and turns round on V.' },
    ],
    see: ['canon'],
  },
  {
    id: 'major-walkdown',
    name: 'Chromatic walkdown',
    n: 'I I/b7 I/6 I/b6',
    group: 'bass',
    about: 'The home chord stays put while the bass slides down by semitones underneath it: a psychedelic, swirling sound.',
    vars: [
      { id: 'to-iv', name: 'Down to IV', n: 'I I/7 I/b7 IV/6', about: 'C C/B C/B♭ F/A: the bass slides down to the IV chord.' },
    ],
  },
  {
    id: 'minor-walkdown',
    name: 'Minor walkdown',
    n: 'i i/b7 IV/6 bVImaj7',
    minor: true,
    group: 'bass',
    about: 'A minor chord with the bass walking down step by step underneath. In A minor: Am, Am/G, D/F#, Fmaj7.',
    vars: [
      { id: 'chromatic', name: 'Chromatic', n: 'i i/7 bIII/b7 IV/6 bVImaj7 bVImaj7', minor: true, about: 'Every semitone on the way down: Am, Am/G#, C/G, D/F#, Fmaj7. The famous fingerpicked intro sound.' },
    ],
    see: ['lament', 'line-cliche'],
  },
  {
    id: 'lament',
    name: 'Lament bass',
    aka: ['Chromatic ground', 'Passus duriusculus'],
    n: 'i i/7 i/b7 i/6 bVI V V V',
    minor: true,
    group: 'bass',
    about: 'The bass creeps down by semitones from the home note to the fifth: the oldest musical sign of grief, from Baroque opera to rock ballads.',
    vars: [
      { id: 'diatonic', name: 'Diatonic', n: 'i i/b7 bVI V', minor: true, about: 'Only scale notes in the bass: the plain descending tetrachord, which is the Andalusian.' },
    ],
    see: ['andalusian', 'minor-walkdown'],
  },
  {
    id: 'line-cliche',
    name: 'Minor line cliché',
    aka: ['i–i(maj7)–i7–i6'],
    n: 'i imaj7 i7 i6',
    minor: true,
    group: 'bass',
    about: 'The chord holds still while one inner note slides down by semitones (A, G#, G, F# in Am). Smoky, cinematic, very jazz.',
    vars: [
      { id: 'iv', name: 'Into iv', n: 'i imaj7 i7 i6 iv iv V7 V7', minor: true, about: 'The slide leads on to iv and a V7 turnaround.' },
    ],
  },
  {
    id: 'major-cliche',
    name: 'Major line cliché',
    aka: ['I–Imaj7–I7–IV'],
    n: 'I Imaj7 I7 IV',
    group: 'bass',
    about: 'The top of the home chord slides down a semitone at a time, turning it into a seventh that leads to IV.',
    vars: [
      { id: 'up', name: 'Rising (I–I+–I6–I+)', n: 'I I+ I6 I+', about: 'The fifth rises instead: augmented, sixth, augmented. A vaudeville and showtune favourite.' },
      { id: 'six', name: 'I–Imaj7–I7–I6', n: 'I Imaj7 I7 I6', about: 'Keeps sliding down to the sixth.' },
    ],
  },
  {
    id: 'minor-cliche-up',
    name: 'Rising minor cliché',
    aka: ['Spy chord vamp'],
    n: 'i bVI/1 i6 bVI/1',
    minor: true,
    group: 'bass',
    about: 'The fifth of the minor chord rises a semitone and back (B, C, C#, C in Em): the slinky spy-film vamp.',
  },
  {
    id: 'walk-up',
    name: 'Walk-up to IV',
    n: 'I I/3 IV IV',
    group: 'bass',
    about: 'The bass walks up from the root through the third to IV: the country and gospel move into the chorus.',
    vars: [
      { id: 'ii', name: 'Through ii', n: 'I,ii I/3,IV V V', about: 'C Dm C/E F, two beats each, then G: the full stepwise walk.' },
      { id: 'to-v', name: 'Walk to V', n: 'I IV/6 V V', about: 'From I through IV with its third in the bass to V.' },
    ],
  },
  {
    id: 'pedal',
    name: 'Pedal point',
    aka: ['Drone bass'],
    n: 'I IV/1 V/1 I',
    group: 'bass',
    about: 'The bass stays on the home note while the chords above it change: tension builds without the ground moving. Great with an open low string.',
    vars: [
      { id: 'v', name: 'On V', n: 'V IV/5 I/5 V', about: 'Pedal on the fifth: a long build that wants to resolve home.' },
    ],
  },

  // ── Blues ──
  {
    id: 'blues',
    name: '12-bar blues',
    n: 'I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7',
    group: 'blues',
    about: 'Twelve bars that started the blues, rock and roll and much of jazz. Listen for the move to IV in bar 5 and the turnaround at the end.',
    vars: [
      { id: 'quick', name: 'Quick change', n: 'I7 IV7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7', about: 'Jumps to IV in bar 2 and back: the most common blues variant.' },
      { id: 'turnaround', name: 'Split turnaround', n: 'I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7,IV7 I7,V7', about: 'Bars 11 and 12 split in two: I–IV–I–V, the turnaround a bass player expects.' },
      { id: 'triads', name: 'Rock and roll triads', n: 'I I I I IV IV I I V IV I V', about: 'Plain major chords, no sevenths: the early rock and roll sound.' },
      { id: 'v-v', name: 'V–V ending', n: 'I7 I7 I7 I7 IV7 IV7 I7 I7 V7 V7 I7 I7', about: 'Bars 9 and 10 both on V: older country-blues phrasing.' },
      { id: 'stormy', name: 'Passing chords', n: 'I7 IV7 I7 I7 IV7 IV7 I7,ii7 iii7,biii7 ii7 V7 I7 V7', about: 'Bars 7–9 walk down through ii, iii and ♭iii: the sophisticated slow-blues version.' },
    ],
    see: ['minor-blues', 'jazz-blues', 'eight-bar'],
  },
  {
    id: 'eight-bar',
    name: '8-bar blues',
    n: 'I7 V7 IV7 IV7 I7 V7 I7 V7',
    group: 'blues',
    about: 'A shorter blues that gets to IV in bar 3. Feels quicker and more song-like than the 12-bar.',
    vars: [
      { id: 'heartbreak', name: 'I–IV–V form', n: 'I I I I IV IV V7 I', about: 'Four bars of home, two of IV, then V and home.' },
      { id: 'gospel', name: 'Gospel 8-bar', n: 'I I7 IV iv I V7 I I', about: 'With a minor iv for a churchy sigh.' },
    ],
  },
  {
    id: 'sixteen-bar',
    name: '16-bar blues',
    n: 'I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 V7 IV7 V7 IV7 I7 V7',
    group: 'blues',
    about: 'The 12-bar with the V–IV part stretched out: the tension at the end goes on longer before resolving.',
  },
  {
    id: 'minor-blues',
    name: 'Minor blues',
    n: 'i7 i7 i7 i7 iv7 iv7 i7 i7 bVI7 V7 i7 V7',
    minor: true,
    group: 'blues',
    about: 'The 12-bar form in a minor key. The ♭VI–V in bars 9–10 is the moody heart of it.',
    vars: [
      { id: 'ii-v', name: 'With ii°–V', n: 'i7 i7 i7 i7 iv7 iv7 i7 i7 iiø V7 i7 V7', minor: true, about: 'The jazz version: a half-diminished ii before the V.' },
      { id: 'triads', name: 'Plain minor', n: 'i i i i iv iv i i bVI V i V', minor: true, about: 'Without sevenths: rock and soul minor blues.' },
    ],
  },
  {
    id: 'jazz-blues',
    name: 'Jazz blues',
    n: 'I7 IV7 I7 I7 IV7 #iv°7 I7 VI7 ii7 V7 I7,VI7 ii7,V7',
    group: 'blues',
    about: 'The 12-bar with jazz detours: a diminished passing chord in bar 6, VI7 pulling into ii–V, and a two-chord turnaround.',
    vars: [
      {
        id: 'bird',
        name: 'Bird blues',
        n: 'Imaj7 viiø,III7 vi7,II7 v7,I7 IV7 iv7,bVII7 iii7,VI7 biii7,bVI7 ii7 V7 I7,VI7 ii7,V7',
        about: 'Charlie Parker’s version: a chain of ii–Vs walking down by semitones. A real workout.',
      },
    ],
  },
  {
    id: 'blues-turnarounds',
    name: 'Blues turnarounds',
    n: 'I7,IV7 I7,V7',
    group: 'blues',
    about: 'The last two bars of a blues, which send you back to the top. Learn a few and drop them into any 12-bar.',
    vars: [
      { id: 'bvi', name: 'I–♭VI7–V7', n: 'I7 bVI7,V7', about: 'Slides into V from a semitone above (C7 to B7 in E).' },
      { id: 'vi', name: 'I–VI7–ii–V', n: 'I7,VI7 ii7,V7', about: 'The jazz turnaround.' },
    ],
  },

  // ── Jazz ──
  {
    id: 'ii-v-i',
    name: 'ii–V–I',
    aka: ['Two-five-one'],
    n: 'ii7 V7 Imaj7 Imaj7',
    group: 'jazz',
    about: 'The most important move in jazz: minor seventh, dominant seventh, home. Standards are mostly chains of these in different keys.',
    vars: [
      { id: 'short', name: 'Two bars', n: 'ii7,V7 Imaj7', about: 'The ii and V share a bar: how it usually goes by in a tune.' },
      { id: 'tritone', name: 'Tritone substitution', n: 'ii7 bII7 Imaj7 Imaj7', about: 'The V7 is swapped for the dominant chord a tritone away (D♭7 for G7): the bass slides down by semitones.' },
      { id: 'ninths', name: 'Ninths and thirteenths', n: 'ii9 V13 Imaj9 Imaj9', about: 'The lush version: extensions on every chord.' },
      { id: 'altered', name: 'Flat nine', n: 'ii7 V7b9 Imaj7 Imaj7', about: 'A ♭9 on the V for extra tension.' },
    ],
    see: ['minor-ii-v-i', 'backdoor', 'coltrane'],
  },
  {
    id: 'minor-ii-v-i',
    name: 'Minor ii–V–i',
    n: 'iiø V7b9 i6 i6',
    minor: true,
    group: 'jazz',
    about: 'The minor-key version: half-diminished ii, a V7 with a ♭9, and a minor home chord. Darker and more dramatic.',
    vars: [
      { id: 'plain', name: 'Plain sevenths', n: 'iiø V7 i7 i7', minor: true, about: 'Without the altered colours.' },
      { id: 'mmaj7', name: 'Minor-major home', n: 'iiø V7b9 imaj7 imaj7', minor: true, about: 'Lands on a minor chord with a major seventh: film noir.' },
    ],
  },
  {
    id: 'turnaround',
    name: 'I–vi–ii–V turnaround',
    aka: ['1-6-2-5'],
    n: 'I vi7 ii7 V7',
    group: 'jazz',
    about: 'Gets you back to the top of a song. Swingy and smooth.',
    vars: [
      { id: 'vi7', name: 'With VI7', n: 'I VI7 ii7 V7', about: 'Make vi a dominant seventh (A7 in C) and it pulls harder into ii.' },
      { id: 'iii', name: 'iii–vi–ii–V', n: 'iii7 vi7 ii7 V7', about: 'Starts on iii instead of I: four chords round the circle of fifths.' },
      { id: 'dim', name: 'Passing diminished', n: 'Imaj7 #i°7 ii7 V7', about: 'A diminished chord a semitone above I leads up to ii.' },
      { id: 'ladybird', name: 'Tritone turnaround', n: 'Imaj7 bIIImaj7 bVImaj7 bIImaj7', about: 'Four major sevenths that slide by surprising steps.' },
      { id: 'half', name: 'Two chords a bar', n: 'Imaj7,vi7 ii7,V7', about: 'The whole turnaround in two bars, as at the end of most standards.' },
    ],
  },
  {
    id: 'rhythm-changes',
    name: 'Rhythm changes',
    n: 'I,vi7 ii7,V7 I,vi7 ii7,V7 I,I7 IV,#iv°7 I,V7 I',
    group: 'jazz',
    about: 'The A section of a famous Gershwin tune, reused for hundreds of bebop tunes: fast turnarounds, a trip to IV, and home.',
    vars: [
      { id: 'bridge', name: 'The bridge', n: 'III7 III7 VI7 VI7 II7 II7 V7 V7', about: 'The middle section: dominant chords round the circle of fifths, two bars each.' },
    ],
    see: ['ragtime'],
  },
  {
    id: 'coltrane',
    name: 'Coltrane changes',
    aka: ['Giant Steps cycle'],
    n: 'ii7,bIII7 bVImaj7,VII7 IIImaj7,V7 Imaj7',
    group: 'jazz',
    about: 'A ii–V–I with two extra key centres a major third apart (C, A♭, E in C). Fast, bright and notoriously hard to improvise on.',
  },
  {
    id: 'backdoor',
    name: 'Backdoor ii–V',
    n: 'iv7 bVII7 Imaj7 Imaj7',
    group: 'jazz',
    about: 'Comes home from below instead of from V: minor iv seventh, ♭VII7, home. Warm and a bit nostalgic.',
    vars: [{ id: 'iv', name: 'IV–iv–I', n: 'IVmaj7 iv7 Imaj7 Imaj7', about: 'Through IV turning minor: the minor plagal cadence in jazz clothes.' }],
  },
  {
    id: 'diatonic-circle',
    name: 'Circle of fifths',
    aka: ['Diatonic cycle'],
    n: 'vi7 ii7 V7 Imaj7 IVmaj7 viiø III7 vi7',
    group: 'jazz',
    about: 'Every chord in the key, each a fifth below the last, all the way round. It sounds inevitable, like falling downstairs gracefully.',
    vars: [
      { id: 'autumn', name: 'From ii', n: 'ii7 V7 Imaj7 IVmaj7 viiø III7 vi7 vi7', about: 'Starts on ii and ends on vi: the shape of a famous standard.' },
      { id: 'minor', name: 'Minor', n: 'i iv bVII bIII bVI iiø V i', minor: true, about: 'The same cycle heard from the minor chord: disco and jazz both love it.' },
      { id: 'baroque', name: 'Baroque sequence', n: 'I IV vii° iii vi ii V I', about: 'The triad version, as in a Vivaldi or Handel sequence.' },
    ],
  },
  {
    id: 'a-train',
    name: 'II7 lift',
    aka: ['Take the A Train changes'],
    n: 'I I II7 II7 ii7 V7 I I',
    group: 'jazz',
    about: 'Home, then a major II7 that lifts unexpectedly before the ii–V brings it back. Swing-era essential.',
    vars: [
      { id: 'ipanema', name: 'With ♭II7', n: 'Imaj7 Imaj7 II7 II7 ii7 bII7 Imaj7 bII7', about: 'Swap the V7 for ♭II7 and you get the bossa nova sway of a famous Brazilian tune.' },
    ],
  },
  {
    id: 'chained-ii-v',
    name: 'Chained ii–Vs',
    n: 'ii7,V7 ii7,V7 iii7,VI7 iii7,VI7 vi7,II7 bvi7,bII7 Imaj7 Imaj7',
    group: 'jazz',
    about: 'A ii–V repeated, then moved up a step, then down by semitones: the elegant restlessness of Duke Ellington.',
  },
  {
    id: 'blue-bossa',
    name: 'Minor bossa',
    n: 'i7 i7 iv7 iv7 iiø V7 i7 i7 biii7 bVI7 bIImaj7 bIImaj7 iiø V7 i7 iiø,V7',
    minor: true,
    group: 'jazz',
    about: 'A minor tune with a short trip to the key a semitone up (D♭ major in C minor) in the middle. The first tune many jazz students learn.',
  },

  // ── Soul, gospel and R&B ──
  {
    id: 'two-of-us',
    name: 'Just the Two of Us',
    aka: ['IVmaj7–III7–vi7'],
    n: 'IVmaj7 III7 vi7 v7,I7',
    group: 'soul',
    about: 'Major seventh, a dominant III7 that pulls to vi, then a sneaky v7–I7 back to IV. Smooth R&B and city pop live on it.',
    vars: [{ id: 'short', name: 'Without the v–I', n: 'IVmaj7 III7 vi7 vi7', about: 'Just the first three chords.' }],
  },
  {
    id: 'gospel',
    name: 'Gospel turnaround',
    n: 'I I7/3 IV #iv°7 I/5 VI7 ii7 V7',
    group: 'soul',
    about: 'A bass line that climbs C, E, F, F# to G under the chords, then falls through VI7–ii–V. The church organ sound.',
    vars: [
      { id: 'short', name: 'I–IV–#iv°–I', n: 'I IV #iv°7 I/5', about: 'Just the climb: IV, a diminished passing chord, and home over its fifth.' },
      { id: 'amen', name: 'Amen ending', n: 'IV IV/1 I I', about: 'The plagal “amen” at the end of a gospel song.' },
    ],
  },
  {
    id: 'neo-soul',
    name: 'Descending sevenths',
    n: 'IVmaj7 iii7 ii7 Imaj7',
    group: 'soul',
    about: 'Straight down the scale in seventh chords: lush and laid back, the neo-soul and lo-fi sound.',
    vars: [
      { id: 'ninths', name: 'Ninths', n: 'IVmaj9 iii7 ii9 Imaj9', about: 'With ninths for even more colour.' },
      { id: 'climb', name: 'ii–iii–IV', n: 'ii7 iii7 IVmaj7 IVmaj7', about: 'Climbing instead of falling.' },
    ],
  },
  {
    id: 'ii-v-vamp',
    name: 'ii–V vamp',
    n: 'ii7 V7',
    group: 'soul',
    about: 'Two chords that never resolve: the funk and R&B groove that keeps a song floating.',
    vars: [
      { id: 'sus', name: 'ii7–V7sus4', n: 'ii7 V7sus4', about: 'The V suspended: even more open.' },
      { id: 'ninths', name: 'Ninth chords', n: 'ii9 V9', about: 'Ninths on both: the funk guitar voicing.' },
    ],
  },
  {
    id: 'motown',
    name: 'I–IV with a lift',
    n: 'I IV I IV ii7 IV V V',
    group: 'soul',
    about: 'The I–IV sway of a Motown verse, then a climb through ii and IV to V for the chorus.',
    see: ['fifties'],
  },

  // ── Folk, country and ragtime ──
  {
    id: 'brown-eyed',
    name: 'I–IV–I–V',
    aka: ['Folk four'],
    n: 'I IV I V',
    group: 'folk',
    about: 'Home and away twice, the second time to V. The sunny pattern of folk, reggae and country.',
    vars: [
      { id: 'eight', name: 'Eight bars', n: 'I IV I V I IV V I', about: 'Once round, then the second half resolves home.' },
      { id: 'minor', name: 'Minor', n: 'i iv i V', minor: true, about: 'The same pattern in a minor key.' },
    ],
  },
  {
    id: 'ragtime',
    name: 'Ragtime',
    aka: ['I–VI7–II7–V7', 'Salty dog'],
    n: 'I VI7 II7 V7',
    group: 'folk',
    about: 'Each chord is a dominant seventh pulling into the next, round the circle of fifths. Bouncy, old-time and great fun to fingerpick.',
    vars: [
      { id: 'iii', name: 'From III7', n: 'III7 VI7 II7 V7', about: 'One more link in the chain: the full ragtime cycle.' },
      { id: 'georgia', name: 'VI7–II7–V7–I', n: 'VI7 VI7 II7 II7 V7 V7 I I', about: 'Starts on VI7 and takes two bars per chord.' },
    ],
    see: ['rhythm-changes', 'circle'],
  },
  {
    id: 'country-ii7',
    name: 'Country II7',
    n: 'I I II7 II7 V7 V7 I I',
    group: 'folk',
    about: 'A major II7 (D7 in C) leading to V: the classic country and bluegrass lift.',
    vars: [{ id: 'iv', name: 'Via IV', n: 'I I IV IV II7 V7 I I', about: 'IV first, then II7 and V7 home.' }],
  },
  {
    id: 'campfire',
    name: 'Campfire song',
    n: 'I I IV I I I V7 V7 I I IV I I V7 I I',
    group: 'folk',
    about: 'A sixteen-bar song shape built from just three chords: the way traditional songs stretch I, IV and V7 over a verse.',
    vars: [{ id: 'short', name: 'Eight bars', n: 'I IV I V7 I IV V7 I', about: 'The same idea in half the length.' }],
  },

  // ── Classical and early music ──
  {
    id: 'canon',
    name: 'Canon',
    aka: ['Pachelbel’s Canon', 'Romanesca'],
    n: 'I V vi iii IV I IV V',
    group: 'classical',
    about: 'A long, stepping-down pattern made famous by Baroque music and reused in countless pop songs and wedding marches.',
    vars: [
      { id: 'bass', name: 'With the walking bass', n: 'I V/7 vi iii/5 IV I/3 IV V', about: 'The bass walks down the scale under it, as in the original.' },
      { id: 'half', name: 'Two chords a bar', n: 'I,V vi,iii IV,I IV,V', about: 'The original rhythm: eight chords in four bars.' },
      { id: 'short', name: 'First half', n: 'I V vi iii', about: 'Just the first four chords, looped.' },
    ],
    see: ['descending-bass', 'pop'],
  },
  {
    id: 'folia',
    name: 'La Folia',
    n: 'i V i bVII bIII bVII i V i V i bVII bIII bVII i,V i',
    minor: true,
    group: 'classical',
    about: 'A Renaissance dance pattern so popular that composers wrote variations on it for 300 years. Proud, solemn, Spanish.',
    vars: [{ id: 'half', name: 'First half', n: 'i V i bVII bIII bVII i V', minor: true, about: 'Eight bars, ending on V.' }],
  },
  {
    id: 'passamezzo-antico',
    name: 'Passamezzo antico',
    n: 'i bVII i V bIII bVII i,V i',
    minor: true,
    group: 'classical',
    about: 'A 16th-century ground bass that dancers and lute players improvised over. You’ll recognise it from an English folk song.',
    see: ['passamezzo-moderno', 'folia'],
  },
  {
    id: 'passamezzo-moderno',
    name: 'Passamezzo moderno',
    n: 'I IV I V I IV I,V I',
    group: 'classical',
    about: 'The major-key twin of the passamezzo antico: the ancestor of the three-chord trick.',
    see: ['three'],
  },
  {
    id: 'monte',
    name: 'Monte',
    aka: ['Montgomery Ward bridge'],
    n: 'I7 IV II7 V',
    group: 'classical',
    about: 'Climbs a step at a time, each chord led in by its own dominant seventh. Classical composers called it the Monte (mountain); jazz players use it as a bridge.',
  },
  {
    id: 'fonte',
    name: 'Fonte',
    n: 'VI7 ii V7 I',
    group: 'classical',
    about: 'The opposite of the Monte: two steps that fall (to ii, then to I), each led in by its dominant. Elegant and courtly.',
  },
  {
    id: 'prinner',
    name: 'Prinner',
    n: 'IV I/3 V/2 I',
    group: 'classical',
    about: 'The bass walks down 4, 3, 2, 1 to home: the gentle answering phrase of Mozart and Haydn.',
  },

  // ── Cadences and endings ──
  {
    id: 'perfect',
    name: 'Perfect cadence',
    aka: ['Authentic cadence', 'V–I'],
    n: 'IV V7 I I',
    group: 'cadence',
    about: 'V to I: the strongest ending there is. Almost every piece of Western music ends this way.',
    vars: [
      { id: 'cadential', name: 'Cadential six-four', n: 'ii I/5 V7 I', about: 'The home chord over its fifth (C/G) just before V: the classical concerto ending.' },
      { id: 'minor', name: 'Minor', n: 'iv V7 i i', minor: true, about: 'The minor version: the major V makes the ending clear.' },
    ],
  },
  {
    id: 'plagal',
    name: 'Plagal cadence',
    aka: ['Amen cadence', 'IV–I'],
    n: 'I IV I I',
    group: 'cadence',
    about: 'IV to I: the “amen” at the end of hymns. Softer than V–I.',
    vars: [
      { id: 'minor-iv', name: 'Minor plagal (iv–I)', n: 'I IV iv I', about: 'IV turns minor before home: a bittersweet sigh.' },
      { id: 'sevenths', name: 'IVmaj7–Imaj7', n: 'IVmaj7 IVmaj7 Imaj7 Imaj7', about: 'The soft-rock version.' },
    ],
    see: ['creep', 'backdoor'],
  },
  {
    id: 'half-cadence',
    name: 'Half cadence',
    aka: ['Ending on V'],
    n: 'I IV V V',
    group: 'cadence',
    about: 'A phrase that stops on V, like a question waiting for an answer.',
    vars: [{ id: 'phrygian', name: 'Phrygian half cadence', n: 'i iv/b6 V V', minor: true, about: 'In minor, the bass falls a semitone (F to E in A minor) onto V: a Baroque favourite.' }],
  },
  {
    id: 'deceptive',
    name: 'Deceptive cadence',
    aka: ['Interrupted cadence', 'V–vi'],
    n: 'IV V7 vi vi',
    group: 'cadence',
    about: 'You expect V to go home, but it lands on vi instead: a musical plot twist that keeps the song going.',
    vars: [
      { id: 'bvi', name: 'To ♭VI', n: 'ii V7 bVI bVI', about: 'Lands on the big borrowed ♭VI: more dramatic.' },
      { id: 'minor', name: 'Minor', n: 'iv V7 bVI bVI', minor: true, about: 'In minor, V goes to ♭VI.' },
    ],
  },
  {
    id: 'picardy',
    name: 'Picardy third',
    n: 'iv V7 i I',
    minor: true,
    group: 'cadence',
    about: 'A minor piece ends on a MAJOR home chord: sudden light at the very end. Bach did it constantly.',
  },
  {
    id: 'neapolitan',
    name: 'Neapolitan cadence',
    n: 'i bII/4 V7 i',
    minor: true,
    group: 'cadence',
    about: 'The major chord a semitone above home (D♭ in C minor), usually with its third in the bass, then V7 and home. Operatic and intense.',
    vars: [{ id: 'root', name: 'Root position', n: 'i bII V7 i', minor: true, about: 'The ♭II with its root in the bass: blunter, more rock.' }],
  },
  {
    id: 'mario',
    name: 'Mario cadence',
    aka: ['Aeolian cadence', '♭VI–♭VII–I'],
    n: 'bVI bVII I I',
    group: 'cadence',
    about: 'Two big borrowed chords climbing to a major home: a triumphant ending heard in video game fanfares and stadium rock.',
    vars: [{ id: 'minor', name: 'To minor i', n: 'bVI bVII i i', minor: true, about: 'Landing on the minor home chord: heroic but dark.' }],
    see: ['epic'],
  },
  {
    id: 'double-plagal',
    name: 'Double plagal',
    aka: ['♭VII–IV–I'],
    n: 'bVII IV I I',
    group: 'cadence',
    about: 'Two IV–I moves in a row (♭VII is the IV of IV): the big singalong ending of 60s rock.',
    see: ['rock-flat7', 'hey-joe'],
  },
  {
    id: 'aug-sixth',
    name: 'Augmented sixth',
    aka: ['German sixth'],
    n: 'iv bVI7 V i',
    minor: true,
    group: 'cadence',
    about: 'A ♭VI7 (a German augmented sixth, in classical terms) squeezes onto V from both sides at once. Romantic-era drama.',
  },

  // ── Latin and world ──
  {
    id: 'la-bamba',
    name: 'I–IV–V–IV',
    aka: ['La Bamba loop', 'Montuno'],
    n: 'I IV V IV',
    group: 'world',
    about: 'The three-chord trick as a loop that bounces between IV and V. Mexican son, Cuban montuno and garage rock all run on it.',
    vars: [
      { id: 'half', name: 'Two chords a bar', n: 'I,IV V,IV', about: 'The whole loop in two bars, as it’s usually played.' },
      { id: 'louie', name: 'With a minor v', n: 'I IV v IV', about: 'A minor v softens it: the most famous garage-rock riff.' },
    ],
  },
  {
    id: 'royal-road',
    name: 'Royal road',
    aka: ['Ōdō shinkō', 'J-pop progression', 'IV–V–iii–vi'],
    n: 'IVmaj7 V7 iii7 vi',
    group: 'world',
    about: 'The favourite progression of Japanese pop and anime songs: IV and V climb, then it falls to iii and vi, tugging at the heart.',
    vars: [
      { id: 'triads', name: 'Plain triads', n: 'IV V iii vi', about: 'The same progression without sevenths.' },
      { id: 'resolve', name: 'Resolving home', n: 'IVmaj7 V7 iii7 vi7 ii7 V7 I I', about: 'Carries on through ii–V to I.' },
    ],
  },
  {
    id: 'bossa',
    name: 'Bossa nova ii–V',
    n: 'Imaj7 Imaj7 ii7 V7',
    group: 'world',
    about: 'A major seventh home chord, swayed with a ii–V. Play it with a bossa nova thumb-and-fingers rhythm.',
    vars: [{ id: 'tritone', name: 'With ♭II7', n: 'Imaj7 Imaj7 ii7 bII7', about: 'The tritone substitute makes the bass slide down by semitones.' }],
    see: ['a-train'],
  },
  {
    id: 'flamenco',
    name: 'Flamenco cadence',
    aka: ['Phrygian cadence'],
    n: 'iv bIII bII I',
    group: 'world',
    about: 'Down the scale to a major home chord a semitone below ♭II. In E: Am G F E, the sound of Spanish guitar.',
    vars: [{ id: 'vamp', name: 'I–♭II vamp', n: 'I bII bII I', about: 'Rocking between the home chord and the chord a semitone up.' }],
    see: ['andalusian', 'phrygian'],
  },
]
