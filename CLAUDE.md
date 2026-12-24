# Songwriter

One-page songwriting tool for guitar. Live at https://les-champs.github.io/guitar-chords/ (public repo les-champs/guitar-chords). Runs fully in the browser: no server, no account. It must open exactly where the user left off.

## Who it's for

- The owner is a guitar beginner and a coding beginner. Claude builds everything; explain results in plain words (what they can do now, where to click), not code talk.
- The owner uses **Safari** on a laptop, keyboard first, right-handed.
- The site is a **professional songwriting tool**, not a chord learning site. The **song** is the centre; finding and editing chords is there to feed it.
- The learning features (Today daily session, learning path, spaced review, quizzes, progression runs, Stats) were removed on purpose on 2026-12-20. On 2026-12-23 the owner also crossed out, in Chords: the difficulty meter, the long chord name, the position tag, the whole-neck drawing and the "What changed" panel. Don't add any of them back. (The neck stays in the shape editor, where it's for clicking notes in.)
- Later on 2026-12-23 the owner had the site search (⌘K), the Progressions screen, the site name and the whole header line removed, and the other screens folded into the song page. Don't bring back tabs, a header or a name on screen (the site is called "Songwriter", renamed from "Fret" on 2026-12-23: that shows in the browser tab only, which takes the song's title while printing so PDFs are named after the song).
- Also on 2026-12-23 the owner had the buttons for shape (up/down), moving a chord (left/right), play, loop, click, time signature and tempo removed. Don't bring them back. Space, ↑ ↓ and ⌥← ⌥→ still work; loop, click, time signature and tempo are gone altogether. Songs still store `bar` and `tempo`, and older ones play and lay out by them.
- Later still on 2026-12-23 the owner had the shortcut hints on buttons, the undo and redo buttons, the selected chord's Duplicate and Remove buttons, and the key menu in the right panel removed. Don't bring them back: the keys still work (⌘Z ⇧⌘Z, D, ⌫). The ⋯ menu sits beside the open song's name in the list, the tuning right of the capo (also while editing a shape), the tuner at the right end of the row under the sheet.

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
- **Ask the owner before pushing.** Commit messages start with `Songwriter: ` and describe the change in plain words.
- After a push, check the Actions run went green and the live site shows the change.

## Stack

Vite + React 19 + TypeScript, Dexie (IndexedDB), vitest + fake-indexeddb, oxlint. `vite.config.ts` uses `base: './'` so the build works under `/guitar-chords/`.

## How it works

**One page, three places**: your songs (and the settings gear) on the left, the sheet in the middle, the chord on the right. New features go in the place they belong to, not on a screen of their own.

One rule everywhere: **click anything to hear it (it's then "in hand"); ↵, or the orange key, puts it in the song.** No modes, no confirm steps. The orange key always says what it will add.

- The **selected chord is the cursor**: the next one goes in after it (`Place.section` + `at`; -1 = before the first). It moves along with every add.
- **Finding a chord is one path: root → every chord on it, one shape each, four to a row**, in the working tuning. The chord's name (E) opens all its shapes. The owner also had the type buttons (All, maj, m, 7 … More, Bass) removed: don't bring them back. There used to be five tabs (In key, Tuning, All, Favorites, Custom); the owner found them hard to navigate (2026-12-23), so don't bring back tabs, and keep every shape of a chord one key away. The key only orders and dims (`fitsKey`), the tuning only changes the shapes. Saved is a key.
- **Editing a shape** (B, `place.edit`) swaps the right panel for `ShapeEditor` and lays the neck under the sheet. It works on its own copy (`place.build`): ↵ and R use that (`next` in `App`), and closing takes it in hand. Clicking in the song meanwhile only moves the cursor, so a shape you're making is never lost to a click. An unnamed shape can't be in hand, so it waits (`place.left`) until B is pressed on the same chord.
- One **working tuning** (`settings.tuning`) for shapes, the editor and the tuner. Strings are tuned one by one in the tuner. Picking something kept in another tuning switches to it.

## Code map

- `src/lib/song.ts`: everything you can do to a song, as pure functions (`insertChords`, `moveChord`, `transpose`, `moveCapo`, `rowsOf` …). New song features start here, with a test.
- `src/lib/songs.ts`: saving songs (table `songs`), undo and redo, and copying the old notebook in. `oldNotebook.ts` reads the old entries.
- `src/lib/recordings.ts` + `src/components/Recordings.tsx`: audio files kept with a song (tables `recordings`, the list, and `audio`, the bytes). Where one sits in the song is `Section.takes` (ids, changed with `placeTake`); in no section, it's shown under the sheet. `useFileDrop.ts`: dropping files on the page. `takeDrop.ts`: where a dragged one lands. `useDeck.ts`: playing them, and their keys.
- `src/lib/finder.ts`: which shapes are on show (`FinderMode`: `chord`, `root`, `saved`) and stepping through them. `src/components/Finder.tsx`: its roots, shape list and tuning menu, used by `ChordPanel`.
- `src/lib/hand.ts`: the chord in hand, and `shapesFor` (which shapes are offered, in which order).
- `src/lib/usePlayer.ts` + `src/lib/audio/metronome.ts`: playing in time. `synth.ts`: the sound, from `recordings.ts` (a real guitar, `src/assets/guitar`), with `pluck.ts` as the stand-in until they load. `pitch.ts`, `mic.ts`: the tuner.
- `src/lib/theory/`: notes, chords, `key.ts` (key detection, chords in a key, numerals), tunings, shape generator (`voicings.ts`), chord naming (`identify.ts`), numerals and capo choice (`progressions.ts`).
- `src/data/voicings.ts`: ~120 hand-checked shapes (slash chords too). `src/data/progressions.ts`: the old progression library. It has no screen any more, but `oldNotebook.ts` needs it to read progressions kept in the old notebook and old backups: don't delete it.
- `src/lib/theory/native.ts`: the chords a tuning is good for: they come first in their chord's shapes (`voicingsFor`) and near the top of their root's list. Hand-picked ones from `src/data/tuningShapes.ts` (shared by the same tuning lower or higher), then ones it works out from the retuned strings, for custom tunings too. Every hand-picked shape is checked for name and fingers by its test.
- `src/lib/db.ts`: Dexie db `fret` (the old name; it and `app: 'fret'` in backups must stay, or saved songs and old backups are lost). `shelf.ts` (table `shelf`: favorites/custom), `userChords.ts` (table `chordTypes`), `backup.ts`. The old learning tables (`progress`, `attempts`, `sessions`) are still declared so existing databases open; nothing uses them.
- `src/App.tsx`: the song, the hand, the shape being edited, and what the panels share. `src/lib/place.ts`: where you are, and reading places kept by older versions. `src/components/`: `SongView` (list, sheet), `ChordPanel` (finding a chord), `ShapeEditor` (editing a shape, and the neck), `Tuner`, `Settings`, `Shortcuts`, `ui.tsx` (icons, steppers, selects, text fields).

## Things that are easy to break

- **Saved data**: never change an existing Dexie version; add a new version with an upgrade. Every table must be included in backups, and restoring an older backup must leave newer tables alone.
- **The old notebook** (table `saved`) was copied into `songs` once; copied entries are marked `moved`. Never delete or change them: they're the owner's safety copy.
- **Recordings in sections**: `takes` can name one that's gone (removed, or an undone step), so always look ids up; removing it leaves the id, so Undo puts it back in its place. A recording is in one section at most: copying a section drops them (`copySection`), copying a song renumbers them.
- **Recordings**: removing one, or its song, leaves its bytes until the page next opens (`tidyRecordings`), so Undo works; a duplicated song shares them. Don't delete bytes anywhere else. A song with only a recording is not blank. Bytes are kept as an ArrayBuffer (safer than a Blob in Safari) and loaded before you press play, because Safari only starts sound during the press.
- **Exact shapes**: a song keeps each chord as chord id, name, exact `frets` and `tuning`. Never swap in another shape or go back to storing typed text. `transpose` keeps the original in `home`, so going back is exact; `changeChord` drops it.
- **Change songs only through `editSong`** (it reads and writes in one go, so quick edits can't lose each other, and it feeds undo). Pass the same `tag` for edits that should undo together (typing, capo, flipping shapes).
- **The screen lags the database** a little: when adding, use `place.section`/`place.at`, not the clamped `cursor`, or quick presses land in the wrong order.
- **Playing because something was picked** goes through `hear` (`hand.ts`), which the "Play chords when clicked" setting silences. Keys that mean "play" call `strum` directly and always sound.
- **Shortcuts** go through `useKeys`, which stops while a dialog is open. A dialog's own keys need `useKeys(handler, true)`. While a shape is edited the editor has the keyboard: the song's keys check for that (`neck`, `editing`). A key handled once is used up (`defaultPrevented`), so Escape closes one thing at a time.
- **The shape list keeps its order while you're in it**: `App` works out `found` when you arrive (chord, root, tuning), not when the song or favorites change, so adding or saving a shape doesn't move it under the pointer.
- **`moveCustomsOut`** (old backups) compares with the sixteen shapes the app listed back then. Don't let it use the full list, or shapes the owner built get dropped.
- **Shape generator scoring** is hand-tuned so chart shapes rank first. Change weights carefully and rerun tests.
- **Safari layout**: big diagrams (`.stage-diagram`) are absolutely positioned inside their box because Safari sized the SVG wrong. Keep that pattern for any large SVG.
- **Resume**: where you are lives in localStorage (`place`, read by `readPlace`), the open editor included. Anything new you can be in the middle of must resume too.
- **Printing** shows only the sheet (`@media print` at the end of `index.css`): hide new controls there.

## Look and feel

Instrument-panel style: panels, raised keys, LCD screens, one orange accent (also used for roots), Inter + DM Mono, one key height (`--h`), one set of radii. Orange means "this is where it goes" or "this puts it in" (and chord roots), nothing else. Keep new UI in this style, and check it at 1280×710 (the owner's window) first, in both modes. Every action gets a keyboard shortcut, listed in the `?` panel and the README.

**Two modes** (the owner picked both on 2026-12-23, from mockups): dark (the default: graphite panels, green screens) and light (putty panels, dark keys, paper screens). Both palettes are at the top of `index.css`, name for name. Never write a colour anywhere else: name it there, in both. What sits on a key uses `--key-ink` / `--key-muted`, not `--ink` / `--muted` (keys stay dark in light mode), and orange as small writing uses `--lamp-text`. The setting is `settings.light`, put on `<html>` by `theme.ts`, and by a script in `index.html` before the first paint.

**Keep it quiet.** The owner is the only user and knows how the site works. No explanatory paragraphs, "How it works" panels, or hint sentences; empty states are a few words ("None yet."). No labels that repeat something already on screen. No shortcut hints on buttons or in their tooltips: keys are listed under `?` only. Song examples were removed on purpose: don't add them back.

## Keep docs current

When a feature changes, update `README.md` (features + keys) and this file if a rule or gotcha changes.
