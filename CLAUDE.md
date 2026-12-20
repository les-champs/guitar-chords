# Fret · guitar chords

One-page guitar chord and progression site. Live at https://les-champs.github.io/guitar-chords/ (public repo les-champs/guitar-chords). Runs fully in the browser: no server, no account. It must open exactly where the user left off.

## Who it's for

- The owner is a guitar beginner and a coding beginner. Claude builds everything; explain results in plain words (what they can do now, where to click), not code talk.
- The owner uses **Safari** on a laptop, keyboard first, right-handed.
- The main purpose of the site is the **progression library** and the **notebook** for songwriting.
- The learning features (Today daily session, learning path, spaced review, quizzes, progression runs, Stats) were removed on purpose on 2026-12-20. Don't add them back.

## Fixing bugs: the rules (most important section)

The owner has reported fixes that didn't actually fix anything. Before saying a bug is fixed:

1. **Reproduce it first**, following the owner's exact steps in the running app (not just reading code). If you can't reproduce it, say so and ask for the steps; don't guess and ship.
2. Find the cause, fix it, and **add a test** that fails before the fix and passes after.
3. **Re-run the owner's exact steps** in the app and confirm the result on screen.
4. Check it in **Safari** if layout or behaviour could differ (headless Chrome does not show Safari bugs). If you could not check Safari, say so plainly.
5. When reporting back, say exactly what you checked and what you didn't. Never say "fixed" for something you only believe is fixed.
6. A fix must cover every path to the bug, not only the first one found (for example: favorites, custom shapes *and* plain library chords; adding *and* editing *and* changing key).

## Commands

```sh
npm install --cache /tmp/npm-cache   # ~/.npm has root-owned files; always pass --cache
npm run dev                          # http://localhost:5173
npm test                             # vitest
npm run build                        # tsc -b + vite build into dist/
npm run lint                         # oxlint
```

Run test, build and lint before every commit. All three must pass.

## Deploying

- Pushing to `main` runs `.github/workflows/deploy.yml` (tests, build, publish to GitHub Pages). A push is a deploy.
- **Ask the owner before pushing.** Commit messages start with `Fret: ` and describe the change in plain words.
- After a push, check the Actions run went green and the live site shows the change.

## Stack

Vite + React 19 + TypeScript, Dexie (IndexedDB), vitest + fake-indexeddb, oxlint. `vite.config.ts` uses `base: './'` so the build works under `/guitar-chords/`.

## Code map

- `src/lib/theory/`: notes, chords, tunings, shape generator (`voicings.ts`), chord naming (`identify.ts`), progressions + capo finder (`progressions.ts`), retuning.
- `src/data/voicings.ts`: ~120 hand-checked shapes (slash chords too). `src/data/progressions.ts`: the progression library (how to write an entry is at the top).
- `src/lib/audio/`: Karplus-Strong synth (`pluck.ts`), mic (tuner only), YIN tuner (`pitch.ts`), metronome.
- `src/lib/db.ts`: Dexie db `fret`. `notebook.ts` (table `saved`), `shelf.ts` (table `shelf`: favorites/custom), `userChords.ts` (table `chordTypes`), `backup.ts`. Dexie version 1 still declares the old learning tables (`progress`, `attempts`, `sessions`) so existing databases open; nothing uses them and backups leave them out.
- `src/components/`: one file per panel.

## Things that are easy to break

- **Saved data**: never change an existing Dexie version; add a new version with an upgrade. Every table must be included in backups, and restoring an older backup must leave newer tables alone.
- **Exact shapes**: own progressions keep `Saved.items` (one `OwnChord` per chord: chord id, display name, exact `frets`, `tuning`, `shared` bar flag). Never go back to storing chords as typed text: custom chord names can contain commas, and the tuning would be lost. `ownItems()` reads older entries (`chords` text + `shapes`); always save through `ownPatch()` (it also resets `capo`, so a picked shape is never hidden behind an old capo choice). Playback and diagrams use each chord's own tuning (`Fingering.tunings`). Adding happens only through `src/components/OwnEditor.tsx` (+ Add chord: Favorites / Custom / All chords → shape picker).
- **Shape generator scoring** is hand-tuned so chart shapes rank first. Change weights carefully and rerun tests.
- **Safari layout**: big diagrams (`.stage-diagram`) are absolutely positioned inside their box because Safari sized the SVG wrong. Keep that pattern for any large SVG.
- **Resume**: the current view and selection live in localStorage (`place`). New views must resume too.

## Look and feel

Instrument-panel style: graphite modules, raised keys, green LCD screens (`#0e1a14` background, `#a6f0bf` text), one orange accent (`#ff6a3d`, also used for roots), Inter + DM Mono, keyboard-hint row and bottom command line. Keep new UI in this style. Every action gets a keyboard shortcut, listed in the `?` panel and the README.

**Keep it quiet.** The owner is the only user and knows how the site works. No explanatory paragraphs, "How it works" panels, or hint sentences; empty states are a few words ("None yet."). No labels that repeat the tab name or something already on screen. The bottom bar lists only keys that aren't already shown on a button. Song examples were removed on purpose: don't add them back.

## Keep docs current

When a feature changes, update `README.md` (features + keys) and this file if a rule or gotcha changes.
