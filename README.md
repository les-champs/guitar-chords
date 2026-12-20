# Fret · guitar chords

A one-page guitar chord trainer that runs in the browser: no account, no server. It opens exactly where you left off.

## Run it on your computer

```sh
npm install --cache /tmp/npm-cache   # first time only
npm run dev
```

Then open the address it prints (http://localhost:5173 or similar).

## What's here (step 1 of the plan)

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
