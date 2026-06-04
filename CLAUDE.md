# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Interactive web app to help guitar players find scales and chords on the fretboard. Pick a root + scale/chord, see the notes light up across the neck, isolate pentatonic position boxes. Intended to be deployed as a public site eventually.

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
- ◻️ Chord shapes / fingerings — theory exists (`notesInChord`) and chords light up the neck, but no dedicated chord-shape UI yet
- ◻️ Click a fret position to play the note (Web Audio) — not started
- ◻️ Shareable URL state (`?key=A&scale=minor`) — planned, not started
- Standard tuning (EADGBE) only; custom tunings (drop D, DADGAD, etc.) are post-v1

## Architecture

Current layout (the dependency rule below is enforced by discipline, not tooling):

- `src/theory/` — pure TypeScript music theory, **no React imports**, unit-tested headless:
  - `notes.ts` — pitch model (pitch classes 0–11, MIDI numbers, scientific pitch notation), name parsing, key-aware spelling, `AnnotatedNote`, `displayName`.
  - `scales.ts` / `chords.ts` — formulas + `notesInScale` / `notesInChord`, returning annotated note groups.
  - `fretboard.ts` — `Tuning`, `STANDARD_TUNING`, `pitchAt`, and `positionsForNotes` (maps a note group onto neck positions).
  - `positions.ts` — box shapes + `scalePositions` / `hasPositions` (pentatonics + major modes; diatonic boxes reuse the pentatonic shapes).
  - `index.ts` — barrel export.
- `src/components/` — React/SVG presentation over the theory layer. `Fretboard.tsx` renders a `MappedPosition[]` it's handed; it owns no theory math.
- `src/App.tsx` — wires pickers (root / scale / chord / position) to theory functions and feeds the results to `Fretboard`.
- `src/audio/` — not created yet (Web Audio wrappers will go here, behind a swappable `NotePlayer` interface).

The discipline is: **music-theory math must not import from React, and components must not own theory state.** Components consume `src/theory/` functions and pass results to JSX. This keeps the theory unit-testable and the UI swappable.

## Music-theory model (key concepts)

These are the non-obvious decisions behind the theory layer — read before changing it (full rationale in `DESIGN.md`):

- **Two-step separation.** "What notes" (instrument-agnostic — `notesInScale`/`notesInChord` return pitch-class sets) is kept separate from "where on the fretboard" (`positionsForNotes` maps any note group onto the neck). The mapper doesn't care where the notes came from; the note functions don't know about guitars.
- **Computed, not hardcoded.** Only the *formulas* are written down (scale/chord interval lists, tuning open strings, the 5 pentatonic box shapes). Every key's notes/positions are derived by mod-12 arithmetic. Don't hardcode per-key note tables.
- **Interval-correct spelling.** Scale/chord formulas are `[semitones, degree]` pairs, not bare semitones. The **degree** picks the letter (a "7th" is always some B above C), the **semitones** pick the accidental. This is why C dim7 spells `C–E♭–G♭–B𝄫` (not `D#`/`F#`/`A`) and why degree labels (`R`, `b3`, `bb7`) are correct.
- **Display vs. theory spelling.** The theory layer always keeps the literally correct spelling; the UI renders via `displayName()`, which collapses awkward double accidentals to their plain enharmonic (`B𝄫` → `A`) while leaving normal spellings alone. Pitch class (= fret position) is never affected by spelling.
- **Positions are convention, not pure math.** The pentatonic boxes can't be fully derived because the **B string** is tuned a major 3rd above G (not a 4th), shifting shapes up one fret on the top strings. So the 5 shapes are encoded as per-string fret offsets; boxes are then tiled across every octave that fits on the neck. Standard tuning only.

## Conventions worth knowing

- **Render the fretboard as SVG, not Canvas.** Each fret/note becomes a real DOM node — much easier to make interactive (click-to-play) and accessible. Performance is a non-issue at this scale.
- **Scientific pitch notation** when octave matters (e.g. `E2` = open low E string). Pitch-class-only contexts can use bare note names (`E`, `F#`).
- **Styling: Tailwind utilities only.** Avoid `*.css` files except `index.css`. If something genuinely can't be expressed in utilities, prefer Tailwind's `@theme` or `@layer` blocks inside `index.css` over standalone CSS files.
- **Strict TypeScript is on** (via `tsconfig.app.json`). Add explicit types at module boundaries (theory ↔ UI ↔ audio); inference is fine inside a module.
