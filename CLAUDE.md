# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Interactive web app to help guitar players find scales and chords on the fretboard. Pick a root + scale/chord, see the notes light up across the neck, isolate pentatonic position boxes, or step through the playable chord-shape voicings. Intended to be deployed as a public site eventually.

See `DESIGN.md` for the full design doc — architecture rationale, key decisions, milestones, and the long-term north-star (comprehensive chord catalog + notes→name recognition). Keep it updated as decisions change.

## Commands

- `npm run dev` — Vite dev server on http://localhost:5173
- `npm run build` — runs `tsc -b` (typecheck) then `vite build`. Use this to catch typing/wiring errors without a browser.
- `npm run lint` — ESLint (flat config)
- `npm run preview` — preview the production build locally
- `npm test` — Vitest, single run (use this to verify the theory layer)
- `npm run test:watch` — Vitest in watch mode

The theory layer (`src/theory/`) is unit-tested; tests live alongside the code as `*.test.ts`. Prefer adding/extending a test when touching theory — bugs there are silent on the UI but caught instantly by a test (e.g. an out-of-scale note in a position box).

## Stack notes

- **Vite 8 + React 19 + TypeScript 6**, **Vitest** for tests
- **Tailwind CSS v4**, integrated via the `@tailwindcss/vite` plugin in `vite.config.ts` and imported in `src/index.css` (`@import "tailwindcss";`). There is no `tailwind.config.js` — v4 customization is done via `@theme` blocks inside CSS, not a JS config file.
- ESLint uses `tseslint.configs.recommended` (not the type-checked variant). The README notes the upgrade path to `recommendedTypeChecked` if/when we want type-aware lint rules.
- React StrictMode is enabled in `src/main.tsx`.

## v1 scope (status)

- ✅ Scales on the fretboard — pick a key + scale type, highlight matching notes across all 6 strings
- ✅ Scale positions — 5-box system, tiled across octaves, for all scales (pentatonics, major modes, blues, harmonic/melodic minor); 3-notes-per-string still to do
- ✅ Chord shapes / fingerings — computed voicings (`theory/voicings.ts`): windowed search + playability filter + "common" curation, with All/inversions toggles and a voicing stepper. Chords also still light up the whole neck ("All notes").
- ✅ Click a fret position to play the note (Web Audio) — `OscillatorPlayer` behind the `NotePlayer` interface; `Fretboard` fires `onPlayNote(midi)` per dot, and a "play" button arpeggiates the whole scale/chord (`noteSequence`).
- ◻️ Shareable URL state (`?key=A&scale=minor`) — planned, not started
- ✅ Tunings — 6/7/8 strings with a per-string custom tuning editor (+ reset to standard); the theory is fully tuning-agnostic.

## Architecture

Current layout (the dependency rule below is enforced by discipline, not tooling):

- `src/theory/` — pure TypeScript music theory, **no React imports**, unit-tested headless:
  - `notes.ts` — pitch model (pitch classes 0–11, MIDI numbers, scientific pitch notation), name parsing, key-aware spelling, `AnnotatedNote`, `displayName`.
  - `scales.ts` / `chords.ts` — formulas + `notesInScale` / `notesInChord`, returning annotated note groups.
  - `fretboard.ts` — `Tuning`, `STANDARD_TUNING`, `pitchAt`, and `positionsForNotes` (maps a note group onto neck positions).
  - `positions.ts` — box shapes + `scalePositions` / `hasPositions` (all scales; adapts per-string to any tuning — see the Music-theory model section).
  - `voicings.ts` — `chordVoicings` (computed chord shapes: windowed search + playability filter + curation — see the Music-theory model section).
  - `index.ts` — barrel export.
- `src/components/` — React/SVG presentation over the theory layer. `Fretboard.tsx` renders a `MappedPosition[]` it's handed (+ optional `mutedStrings` for `×` markers and `barres` for finger-bars — chord-diagram extras for a single voicing); it owns no theory math.
- `src/App.tsx` — wires pickers (root / scale / chord / position / voicing) to theory functions and feeds the results to `Fretboard`. Holds the chord-voicing UI state (Common/All mode, inversions toggle, voicing index) and resets the voicing index whenever the count can change (root/chord/kind/tuning/mode/inversions). Owns the lazily-initialized `NotePlayer` (`playerRef`), passes `onPlayNote` to the `Fretboard`, and arpeggiates the current note set on the "play" button via `noteSequence`.
- `src/audio/` — Web Audio playback behind a swappable `NotePlayer` interface. `OscillatorPlayer` is the v1 implementation (one `AudioContext`, oscillator + gain envelope per note, lazily created on first user gesture). A sampled-guitar player can drop in later behind the same interface with no component changes.

The discipline is: **music-theory math must not import from React, and components must not own theory state.** Components consume `src/theory/` functions and pass results to JSX. This keeps the theory unit-testable and the UI swappable.

## Music-theory model (key concepts)

These are the non-obvious decisions behind the theory layer — read before changing it (full rationale in `DESIGN.md`):

- **Two-step separation.** "What notes" (instrument-agnostic — `notesInScale`/`notesInChord` return pitch-class sets) is kept separate from "where on the fretboard" (`positionsForNotes` maps any note group onto the neck). The mapper doesn't care where the notes came from; the note functions don't know about guitars.
- **Computed, not hardcoded.** Only the *formulas* are written down (scale/chord interval lists, tuning open strings, the 5 pentatonic box shapes). Every key's notes/positions are derived by mod-12 arithmetic. Don't hardcode per-key note tables.
- **Interval-correct spelling.** Scale/chord formulas are `[semitones, degree]` pairs, not bare semitones. The **degree** picks the letter (a "7th" is always some B above C), the **semitones** pick the accidental. This is why C dim7 spells `C–E♭–G♭–B𝄫` (not `D#`/`F#`/`A`) and why degree labels (`R`, `b3`, `bb7`) are correct.
- **Display vs. theory spelling.** The theory layer always keeps the literally correct spelling; the UI renders via `displayName()`, which collapses awkward double accidentals to their plain enharmonic (`B𝄫` → `A`) while leaving normal spellings alone. Pitch class (= fret position) is never affected by spelling.
- **Positions are convention, not pure math.** The pentatonic boxes can't be fully derived because the **B string** is tuned a major 3rd above G (not a 4th), shifting shapes up one fret on the top strings. So the 5 shapes are encoded as per-string fret offsets; boxes are then tiled across every octave that fits on the neck. **Positions adapt to any tuning per string (graceful degradation).** `scalePositions` aligns the standard template to the top 6 strings (extras added below) and anchors boxes to the standard low E. Each string: if it's at standard pitch → exact box shape; if retuned/extra → the box's fret window is filled with whatever scale notes land there. So standard tuning keeps all shapes, a standard 7/8-string keeps them on the top 6 (extra low strings filled), and retuning one string (drop D, dropping the high E) adapts only that string without reshuffling the rest. Degenerate tunings just fill every string (harmless). This is one unified path — there's no separate generator for custom tunings.
  - **Caveat — harmonic/melodic minor fingerings are heuristic.** Those two aren't from vetted shapes: `alteredMinorPositions` takes the natural-minor boxes and nudges the raised degree(s) up a fret (♭7→7, and ♭6→6 for melodic). The **notes are provably correct** (tests enforce in-scale membership), but the resulting *fingering* can be stretchy/unconventional — e.g. harmonic minor's augmented 2nd shows up as a 3-fret reach on one string (F→G#), widening the box a fret. It's an ergonomics nuance, not wrong notes. Major modes + pentatonics + blues use trusted shapes; only these two are derived this way. If conventional fingerings matter later, encode dedicated shapes for them.
- **Chord voicings are computed, not hardcoded** (unlike positions — no CAGED tables). `chordVoicings` slides a hand-sized fret window (`MAX_FRET_SPAN`) across the neck and, on each contiguous string run, takes every chord-tone combo that fits and sounds all the tones. Two filters tame the ~100s of raw shapes: (1) **playability** — a finger model (open strings free; an index barre at the lowest fret = one finger, but only with no open string under it) drops anything over `maxFingers` (4); the model is intentionally *conservative* (never under-counts). (2) **curation** ("common" mode, default) keeps the best shape per **(bass string, bass fret, open-vs-closed)** group — that open/closed split is why open C and the 3rd-fret barre both survive despite sharing a bass note. Inversions are tagged and **off by default**. Open strings only appear near the nut (they only fit a window when `base == 0`). Caveat: "common" still surfaces some 3-string fragments; tighten by requiring ≥4 strings if it matters.

## Conventions worth knowing

- **Render the fretboard as SVG, not Canvas.** Each fret/note becomes a real DOM node — much easier to make interactive (click-to-play) and accessible. Performance is a non-issue at this scale.
- **Scientific pitch notation** when octave matters (e.g. `E2` = open low E string). Pitch-class-only contexts can use bare note names (`E`, `F#`). Pitches with octave are stored as **MIDI integers** (`Midi` type): C4 = 60, open low E (E2) = 40. `pitchAt` etc. are then just integer math.
- **String indexing is low-to-high, and inverted from how guitarists count.** `tuning.openStrings[0]` is the **lowest** string (low E); index 5 is high E. Guitarists call the high E "string 1," so don't expose the raw index as a string number. The `Fretboard` renders **low E on the bottom** (tab orientation): visual row 0 = high E at the top, so `row = stringCount - 1 - stringIndex`. This off-by-inversion is the easiest thing to get backwards.
- **`DEFAULT_FRET_COUNT` (24) must match the board's rendered `fretCount`.** Theory positions and the SVG are computed independently; if they disagree on fret count, highlights fall off the drawn neck. Both default to 24 — change them together.
- **Root buttons are sharp-spelled only** (`NOTE_NAMES_SHARP`). Known limitation: picking an exotic root like `D#` yields theory-correct but ugly double-sharp spellings (`D# E# F##…`). Intentional for now, not a bug — offer flat equivalents (`Eb`) if it ever matters.
- **Styling: Tailwind utilities only.** Avoid `*.css` files except `index.css`. If something genuinely can't be expressed in utilities, prefer Tailwind's `@theme` or `@layer` blocks inside `index.css` over standalone CSS files. SVG elements use `fill-*`/`stroke-*` utility classes; geometry stays as attributes.
- **Strict TypeScript is on** (via `tsconfig.app.json`). Add explicit types at module boundaries (theory ↔ UI ↔ audio); inference is fine inside a module.
