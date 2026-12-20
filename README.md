# Fret · guitar chords

A one-page guitar chord trainer that runs in the browser: no account, no server. It opens exactly where you left off.

## Run it on your computer

```sh
npm install --cache /tmp/npm-cache   # first time only
npm run dev
```

Then open the address it prints (http://localhost:5173 or similar).

## What's here (all four steps of the plan)

- **Progressions**: a library of 91 named progressions in 13 groups (pop and rock loops, borrowed chords, minor keys, modal vamps, moving bass lines, blues, jazz, soul and gospel, folk and ragtime, classical and early music, cadences, Latin and world), about 270 with their variations. Each has a plain description, other names it goes by, famous songs that use it, and versions: hand-written variations (quick-change blues, tritone substitution, walking bass …) plus a minor version and a sevenths version worked out automatically where they make sense. Search by name, song, numerals (ii V I) or chords (type Am F C G to find the progression and its key). Every progression plays in any key, with a capo suggestion that turns hard keys into easy open shapes.
- **Slash chords and split bars**: chords with a moving bass (C/G, G/B, Am/G) have hand-picked shapes and the generator finds the rest; bars with two chords give each two beats.
- **Play along** with strummed backing, or take a **progression run**: a count-in, then the progression in time with the next chord shown ahead. The mic checks each chord (or you say how it went), and a clean run sets your best tempo. Once your chords make a progression, runs show up in the daily session.
- **Build**: click a shape together on the diagram or the neck (or type it, `x32010`) and Fret names it as you go, with the other names for the same notes (Am7 is also C6/A), and says whether Chords already has that shape. Save keeps the shape in Chords › Custom and adds it to that chord's shapes. Notes no chord type has? Pick the root, name it (`add♯11`) and it becomes a chord type of your own: in every key, under Chords › All › Yours, in search, and typed in your own progressions. In Chords, B brings any shape into the builder.
- **Favorites and Custom**: S (or ♡ Favorite) on any chord shape keeps that exact shape in Chords › Favorites. Shapes you save in the builder go to Chords › Custom, with your own chord types. ↑/↓ steps through them.
- **Notebook** for songwriting: press S (or ☆ Save) on any progression to keep it, in the key you're looking at. Write your own with **+ Add chord** (A): tabs for your ♥ Favorites, your Custom shapes and All chords (pick a root, a type and an optional bass note, then the exact shape from its diagrams; you can also type a name). Every chord goes in exactly as you picked it, shape and tuning included, so a shape you built in DADGAD plays and shows in DADGAD. Click a chord in the Bars row to change its shape, × takes it out, ½ shares a bar with the chord before. Move the progression to any key (your shapes slide up the neck, or keep their exact shape with a capo when they use open strings), or copy a library progression to change its chords. Each entry has a notes box (lyrics, verse or chorus, strumming), and you can reorder or remove entries. It's kept in this browser and goes into backups.
- **Custom tunings**: nudge any string up or down a semitone at a time. **What changed** shows how your standard shape moves to keep the same notes.

- **Mic** (turn on in Settings): **Play it** shows a chord name, you play it, and the mic confirms it and times how fast you found it. In the changes drill the mic can count your changes. Sound is analysed live in the browser, never recorded or sent. The mic tells right chords from wrong ones well but can miss one muted string, so you can always grade yourself.
- **Tuner** (Tune button, or T): pluck a string to see how far off it is, for whichever tuning you picked (drop D, open G …). Click a string to hear its target note.

- **Today**: a daily session of about 10 minutes, planned for you: chords due for review, a new chord when you're ready for it, a one-minute changes drill, and a name-the-chord quiz (from the diagram, or by ear). Turn it off in Settings for free practice, where you pick the drill.
- **Learning path**: 46 chords in 8 stages, from Em and Am through barres to jazzier colours. A new chord unlocks when the chords you have are steady and your latest pair reaches its changes-per-minute target.
- **Memory**: reviews are spaced with FSRS, so a chord you know well comes back less often.
- **Stats**: chords learned, streak, changes per minute over time for each pair, quiz scores, and a practice calendar.
- **Your data** stays in this browser. Settings has backup download and restore.

- **Library**: the most useful chords in the order they're usually learned (open chords first, then barres and colour chords), or every chord type for all 12 roots.
- **Shapes**: about 120 hand-checked chart shapes for standard tuning, plus a generator that works out playable shapes for any chord in any tuning (drop D, DADGAD, open G …).
- **Diagrams**: a classic chord chart with finger numbers and barres, and the whole neck sideways, with every chord note optionally shown. Roots are ringed in orange.
- **Sound**: chords and single notes are synthesised plucked strings (no recordings). Click any string to hear it alone.
- **Keyboard**: space hear · U up-strum · A one by one · ←/→ shape · ↑/↓ chord · S favorite · N all notes · I intervals · ⌘K or / search · ? all keys. In Progressions: space play along · ←/→ key · ↑/↓ tempo · V version · [ ] next progression · F find · R run · S save. In the Notebook: ↑/↓ entry · ←/→ key · W write · E edit · A add a chord (while editing) · C copy · O open.

## For changes

```sh
npm test        # music theory, shapes and sound checks
npm run build   # type-check and build the site into dist/
npm run lint
```

Pushing to `main` on GitHub runs the tests and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`).

Code map: `src/lib/theory` (notes, chords, tunings, the shape generator, progressions and search), `src/data/progressions.ts` (the progression library: how to write an entry is at the top of the file), `src/data/voicings.ts` (hand-picked shapes, slash chords included), `src/lib/audio` (synth, metronome), `src/components` (the panels).
