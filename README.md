# Songwriter

A songwriting tool for guitar that runs in the browser: no account, no server. It opens exactly where you left off.

**It's one page: your songs on the left, the one you're writing in the middle, the chord on the right. Click anything to hear it. Press ↵ to put it in your song.**

## Run it on your computer

```sh
npm install --cache /tmp/npm-cache   # first time only
npm run dev
```

Then open the address it prints (http://localhost:5173 or similar).

## What's here

- **Song**: the sheet in the middle.
  - Type a chord (`Am7`, `C/G`) or a whole row (`Am F C G`) and press ↵. Or click one: a root, then a chord on it. It goes in after the selected chord (the orange line), in exactly the shape you picked, tuning included.
  - Sections (verse, chorus, bridge …), each with its own chords, times played and lyrics. Chords are as wide as they are long: drag one to move it, drag its right edge to change its length, or use the keys.
  - Change key: open shapes stay playable, shapes that can slide do, and going back gives you your exact shapes again. Capo, with "same sound, easier shapes" suggestions in the ⋯ menu. The tuning is beside it.
  - Space plays it from the section you're in. Edits are heard while it plays.
  - Everything can be undone (⌘Z). ⋯, beside the open song's name in the list, has copy as text, print or save as PDF, duplicate and delete.
- **Recordings**: drop voice memos or other audio files on a section and they sit in it, under its chords. Dropped anywhere else, or added with Add audio (M), they're kept with the whole song, under the sheet. Drag one by its dots to another section, up or down within one, or back under the sheet (⇧P puts it in the section you're in, or takes it out). P plays or pauses the last one you played, [ and ] go back and on 5 seconds, and chords can be played over it. They stay in this browser and are in the backup, which gets bigger with them.
- **Finding a chord**: pick a root and see every chord on it, one shape each, in the tuning you're in, the ones that tuning is good for first.
  - The roots start with the seven chords of the song's key. Whatever fits the key is bright; the rest is dim.
  - **E**, or the chord's name, shows all its shapes.
  - **Saved** has your favorites (♥), custom shapes and chord types of your own, from any tuning.
- **Editing a shape** (Edit, or B): the chord opens large in the same panel, with the whole neck under the sheet. Click frets on either (or type `x32010`) and it's named as you go. ↵ puts it in the song, R swaps the selected chord for it, Save keeps it in Saved. Notes no chord type has? Name it and it becomes a chord type of your own, in every key. Clicking in the song meanwhile only moves where it goes. Done (esc) leaves the shape in hand.
- **Tunings**: the usual ones in the menu above the song, or nudge any string in the tuner. Changing the tuning lists the root's chords, the ones that tuning is good for first, your own tunings included. While you edit a shape, Keep notes moves the frets so it sounds the same. A chord in another tuning than the rest of the song says so.
- **Tuner** (the fork at the bottom right of the song): pluck a string to see how far off it is; ▲▼ tune a string's target up or down. The mic is analysed live in the browser, never recorded or sent.
- **Sound**: recordings of a real acoustic guitar ([credits](src/assets/guitar/CREDITS.md)), strummed so you can hear each string. H, or Settings, stops chords from playing when you click them; the play keys still work.
- **Light or dark**: L, or Settings.
- **Your data** stays in this browser. Settings (the gear beside New song) has backup download and restore.

## Keys

Anytime: ⌘Z ⇧⌘Z undo, redo · M add audio · P play or pause a recording · ⇧P put it in this section, or take it out · [ ] back, on 5 seconds · T tuner · H chord sound on click · L light or dark · , settings · ? all keys.

- **Song**: space play · ← → chord · ↑ ↓ shape · 1–8 beats · ⌥← ⌥→ move · D duplicate · R replace with the chord in hand · ⌫ remove · S add a section · N new song
- **Finding a chord**: A type a chord · ↵ put it in the song · ⇧↑ ⇧↓ root · ⇧← ⇧→ along the list · E all shapes of the chord · V saved · F favorite · B edit the shape
- **Editing a shape** (the song's keys are off meanwhile): space hear it · A one by one · U up-strum · ← → along the neck · X clear · I intervals · K keep the notes when retuning · N name it · S save · ↵ add · R replace · esc done
- **Tuner**: 1–6 one string · 0 any string · ↑ ↓ tune that string up or down

## For changes

```sh
npm test        # songs, music theory, shapes and sound checks
npm run build   # type-check and build the site into dist/
npm run lint
```

Pushing to `main` on GitHub runs the tests and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`). `CLAUDE.md` has the code map and the rules.
