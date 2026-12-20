# Fret · guitar chords

A one-page guitar chord trainer that runs in the browser: no account, no server. It opens exactly where you left off.

## Run it on your computer

```sh
npm install --cache /tmp/npm-cache   # first time only
npm run dev
```

Then open the address it prints (http://localhost:5173 or similar).

## What's here (all four steps of the plan)

- **Songs**: 14 chord progressions (three-chord trick, pop four, 12-bar blues, Andalusian …) as Roman numerals, in any key, with a capo suggestion that turns hard keys into easy open shapes. Play along with strummed backing, or take a **progression run**: a count-in, then the progression in time with the next chord shown a bar ahead. The mic checks each bar (or you say how it went), and a clean run sets your best tempo. Once your chords make a progression, runs show up in the daily session.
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
- **Keyboard**: space hear · U up-strum · A one by one · ←/→ shape · ↑/↓ chord · N all notes · I intervals · ⌘K or / search · ? all keys.

Still to come: the daily practice session and progress tracking, the microphone check and tuner, the four tests, progressions, and a custom tuning editor.

## For changes

```sh
npm test        # music theory, shapes and sound checks
npm run build   # type-check and build the site into dist/
npm run lint
```

Pushing to `main` on GitHub runs the tests and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`).

Code map: `src/lib/theory` (notes, chords, tunings, the shape generator), `src/data/voicings.ts` (hand-picked shapes), `src/lib/audio` (synth, metronome), `src/components` (the panels).
