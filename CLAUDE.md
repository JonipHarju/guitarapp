# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Interactive web app to help guitar players find scales and chords on the fretboard. Greenfield — currently a Vite scaffold with Tailwind wired in. Intended to be deployed as a public site eventually.

## Commands

- `npm run dev` — Vite dev server on http://localhost:5173
- `npm run build` — runs `tsc -b` (typecheck) then `vite build`. Use this to catch typing/wiring errors without a browser.
- `npm run lint` — ESLint (flat config)
- `npm run preview` — preview the production build locally

No tests yet. When tests are added, plan to use Vitest (Vite-native).

## Stack notes

- **Vite 8 + React 19 + TypeScript 6**
- **Tailwind CSS v4**, integrated via the `@tailwindcss/vite` plugin in `vite.config.ts` and imported in `src/index.css` (`@import "tailwindcss";`). There is no `tailwind.config.js` — v4 customization is done via `@theme` blocks inside CSS, not a JS config file.
- ESLint uses `tseslint.configs.recommended` (not the type-checked variant). The README notes the upgrade path to `recommendedTypeChecked` if/when we want type-aware lint rules.
- React StrictMode is enabled in `src/main.tsx`.

## v1 scope

- Scales on the fretboard — pick a key + scale type, highlight matching notes across all 6 strings
- Chord shapes — common fingerings
- Click a fret position to play the note (Web Audio)
- Scale positions / shapes (CAGED-style or position boxes)
- Standard tuning (EADGBE) only; custom tunings (drop D, DADGAD, etc.) are post-v1

## Architecture (forward-looking)

The repo is essentially empty beyond the scaffold. Organize new code as:

- `src/theory/` — pure TypeScript music theory: notes, intervals, scales, chord formulas. **No React imports.** Designed to be exercised by unit tests without a DOM.
- `src/components/` — React components (Fretboard, ScalePicker, ChordPicker, etc.). A thin presentation layer over `src/theory/`.
- `src/audio/` — Web Audio / Tone.js wrappers, isolated from rendering.

The discipline is: **music-theory math must not import from React, and components must not own theory state.** Components consume `src/theory/` functions and pass results to JSX. This keeps the theory unit-testable and the UI swappable.

## Conventions worth knowing

- **Render the fretboard as SVG, not Canvas.** Each fret/note becomes a real DOM node — much easier to make interactive (click-to-play) and accessible. Performance is a non-issue at this scale.
- **Scientific pitch notation** when octave matters (e.g. `E2` = open low E string). Pitch-class-only contexts can use bare note names (`E`, `F#`).
- **Styling: Tailwind utilities only.** Avoid `*.css` files except `index.css`. If something genuinely can't be expressed in utilities, prefer Tailwind's `@theme` or `@layer` blocks inside `index.css` over standalone CSS files.
- **Strict TypeScript is on** (via `tsconfig.app.json`). Add explicit types at module boundaries (theory ↔ UI ↔ audio); inference is fine inside a module.
