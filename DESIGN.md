# Design Document — Guitar Fretboard App

> Living document. Captures the agreed plan: what we're building, the key
> decisions, and the order we build in. Update it as decisions change.

## 1. Goal

An interactive web app that helps guitar players find **scales** and **chords**
on the fretboard. Pick a key and a scale/chord, see the matching notes light up
across all six strings, and click a position to hear the note. Eventually a
public site.

## 2. Architecture

Three layers, with a strict dependency rule:

```
src/theory/   pure music-theory math   (no React, no DOM)
     ▲
src/components/  React / SVG presentation  (consumes theory, owns no theory math)
     ▲
src/audio/    Web Audio wrappers, behind an interface  (isolated from rendering)
```

**The discipline:** theory math must never import React; components must never
own theory state — they call theory functions and render the result. This keeps
the theory unit-testable headless and the UI swappable.

## 3. Key decisions

| Area | Decision | Rationale |
|------|----------|-----------|
| **Audio** | Not a v1 focus. A simple Web Audio **oscillator** behind a swappable `NotePlayer` interface. | Trivial to implement now; a sampled real-guitar player drops in later behind the same interface with zero component changes. |
| **State** | **URL is the source of truth** for selections (`?key=A&scale=minor`). Transient UI state stays local React state. | Shareable / bookmarkable links — valuable for a public site. Selections survive reload. |
| **Build order** | Fretboard that can display notes **first**, then scale highlighting on top. | The fretboard is the surface every feature renders onto. Later features = "compute a note set → hand it to the fretboard," not rewrites. |
| **Rendering** | SVG, not Canvas. | Each note is a real DOM node → easy click-to-play and accessibility. Perf is a non-issue at this scale. |
| **Styling** | Tailwind utilities only; `@theme`/`@layer` in `index.css` if needed. | Per project conventions. |
| **Tuning** | Custom tunings + extended range (6/7/8-string) supported. | `Tuning` is just `openStrings: Midi[]`; the core was tuning-agnostic, so only positions needed work (per-string graceful degradation — see §4.2). |
| **Chord shapes** | **Computed** voicings (windowed search + playability filter + curation), not hardcoded CAGED tables. | Works uniformly for every chord type and any tuning; re-derives the canonical grips while staying true to "computed, not hardcoded" (see §4.3). |
| **Arpeggios** | **Sweep shapes** — one note per string across the neck, a separate generator from voicings; computed first, hand-encoded CAGED templates only if the auto-fingerings are unidiomatic (see §4.4). | A sweep is a one-note-per-string *path*, the geometric opposite of a grip, so it can't reuse `chordVoicings`; notes are free (`notesInChord`), only shape selection is new. |

## 4. The theory layer (`src/theory/`)

The core. Pure functions over plain data — no classes-with-behavior, no React.

### 4.0 Two-step separation (the central idea)

The theory layer does **two distinct jobs**, kept separate:

1. **"What notes" — instrument-agnostic.** Given a key + scale/chord, return the
   group of notes. This is just music theory on paper — the same answer a piano
   player would give. It knows *nothing* about guitars, strings, or frets.

   ```
   notesInScale("A", "minor")  →  { A, B, C, D, E, F, G }
   notesInChord("E", "maj7")   →  { E, G#, B, D# }
   ```

2. **"Where on the fretboard" — instrument-specific.** Given a note group + a
   tuning + a fret count, return every position on the neck where those notes
   fall. This is the only part that knows about strings and frets.

   ```
   positionsForNotes(noteSet, STANDARD_TUNING, 22)
     →  [ { string: 5, fret: 0, pitch: "E2" }, { string: 5, fret: 5, pitch: "A2" }, … ]
   ```

**Why separate:** step 1 never has to think about guitars (so it works for any
tuning, or even another instrument later), and step 2 doesn't care where the
note group came from — scale, chord, arpeggio, a single note all flow through the
*same* mapper. Data flow into the UI mirrors this exactly:
`note-set → positions → SVG`.

**Annotation:** step 1 returns notes tagged with their **scale degree / interval**
(e.g. `{ pitchClass: 9, degree: 1, label: "R" }` for the root), not a bare set.
The mapper carries the tag through, so the fretboard can color the root
differently from the 3rd, 5th, etc.

**Pitch model**
- **Pitch class** = integer `0–11` internally (`C=0, C#=1, … B=11`). Cheap math.
- **Note name / spelling** = chosen per key (e.g. key of A uses `C#`, key of Db
  uses `Db`). A spelling helper maps pitch class → display name given a key.
- **Pitch** (octave matters) = scientific pitch notation, e.g. `E2` = open low E.
  Represented as `{ pitchClass, octave }` or a MIDI-style integer.

**Intervals & formulas**
- Scales as semitone patterns from the root, e.g. major `[0,2,4,5,7,9,11]`,
  natural minor `[0,2,3,5,7,8,10]`, pentatonics, etc.
- Chords as interval sets, e.g. major triad `[0,4,7]`, minor `[0,3,7]`, `7` `[0,4,7,10]`.
- `notesInScale(root, scaleType)` → annotated note group (pitch class + degree).
- `notesInChord(root, chordType)` → annotated note group.
- Both **derived from formulas, not hardcoded per key** (see §4.1).

**Fretboard math**
- Tuning = ordered list of open-string pitches. Standard = `[E2,A2,D3,G3,B3,E4]`.
- `pitchAt(string, fret)` → Pitch. Fret 0 = open string. (Just `openPitch + fret`.)
- `positionsForNotes(noteSet, tuning, fretCount)` → all positions where those
  notes fall — the step-2 mapper, reused by every feature.
- Frets: render ~22 by default, configurable.

### 4.2 Scale positions (`theory/positions.ts`)

Unlike scales/chords (pure pitch-class math), a scale *position* is a playing
**convention** — a memorised, hand-sized shape — so it can't be fully derived.
The reason is the **B string**: it's tuned a major 3rd above G, not a perfect
4th, so every shape shifts up one fret on the top two strings. We therefore
encode the 5 pentatonic box shapes as per-string `[lowFret, highFret]` *spans*
(with that shift baked in), the way scale formulas are hardcoded.

The key reuse: a major-scale CAGED box occupies the **same fret region** as the
matching major-pentatonic box, just with the 4th/7th filled in. So
`scalePositions` takes each box span and includes every note of the *selected*
scale that lands there — 2 per string for pentatonic, 2-3 for diatonic — from the
same five shapes. Modes share the major-scale shapes, anchored on their parent
major key (`ANCHOR_OFFSET`), the way major pentatonic reuses its relative minor.
Each box is **tiled across octaves** (every occurrence that fits fully on the
neck). Two scales don't share that skeleton and are derived differently:
**blues** = minor pentatonic + ♭5, so it reuses the minor-pentatonic anchor and
the fill picks up the blue note; **harmonic/melodic minor** = natural minor with
raised degrees, so we take the natural-minor boxes and nudge the ♭7 (and ♭6 for
melodic) up a fret. So `hasPositions` covers all scales.

**Any tuning (graceful degradation).** Positions adapt per string rather than
all-or-nothing. We align the standard 6-string template to the **top 6 strings**
(extras are added below for 7/8-string) and anchor the boxes to the standard low
E, so positions stay put regardless of retuning. Then, per string: if it's at
its **standard pitch**, it gets the exact box shape; if it's **retuned or
extra**, the box's fret window is filled with whatever scale notes land there.
So:
- Standard tuning → all familiar shapes (unchanged).
- Standard 7/8-string → shapes on the top 6, extra low strings filled.
- Drop the low E (or *high* E) a tone → only that one string adapts; the other
  five keep their exact shapes and the box numbering doesn't move.
- Fully degenerate (all strings same) → every string fills; harmless, no crash.

This unified builder replaced the earlier "standard boxes OR a separate general
generator" split — one path, no jarring jump when you nudge a single string.
3-notes-per-string is future work.

### 4.1 Computed, not hardcoded

Notes are **derived by logic**, not stored per key. The only things written down
are the *definitions*, of which there are a handful:

- **Scale/chord formulas** — `major = [0,2,4,5,7,9,11]`, `maj7 = [0,4,7,11]`, etc.
  ~12 scales + ~12 chord types, written once.
- **Open-string pitches** of a tuning — 6 values for standard.

- **Arpeggios** Exception to be made probably here, some base arpeggio shapes are probably needed to be hardcoded **TODO**

Everything else is modular arithmetic over pitch classes (mod 12):

```
notesInScale(root, formula) = formula.map(interval => (root + interval) % 12)
pitchAt(string, fret)       = openPitch[string] + fret
```

So we never hardcode "A major = A B C# D E F# G#" — we compute it from the root
`A` and the major formula. Same code gives every key for free.

The one part that needs more logic is **spelling** (when to call a note `C#` vs
`Db` vs `B𝄫`). We solve this by tagging each formula entry with its **diatonic
degree** as well as its semitones: `[semitones, degree]`. The degree fixes the
*letter* (a "third" is always some kind of E above C), and the semitones decide
the *accidental*. This makes spelling interval-correct — e.g. C dim7 spells
`C–E♭–G♭–B𝄫`, not `C–D#–F#–A` — and yields proper degree labels (`R`, `b3`,
`b5`, `bb7`) for free.

**Display vs. theory spelling.** The theory layer always keeps the literally
correct spelling. For the UI (note cards, fretboard) we render via
`displayName()`, which keeps ordinary spellings (`Eb`, `Gb`, `C#`) but collapses
awkward double accidentals to their plain enharmonic — so `B𝄫` shows as `A` on
the neck. The pitch class (and fret position) is identical either way; this is
purely a friendlier label for players, with the degree label (`bb7`) still
carrying the harmonic meaning.

This layer is exercised by **Vitest** unit tests (Vite-native). Examples: open
low E is `E2`; 5th fret of low E is `A2`; A-major scale contains `C#` not `Db`.

### 4.3 Chord voicings (`theory/voicings.ts`)

The chord analogue of scale positions — "every practical way to grab this chord
as a shape" — but, unlike positions, **computed, not hardcoded** (no CAGED shape
tables). `chordVoicings(root, chord, tuning, fretCount, options)` returns
ready-to-render `MappedPosition[]` groups, so the `Fretboard` draws a voicing
with no special handling.

**Generation.** Slide a hand-sized fret window (`MAX_FRET_SPAN = 3` ⇒ a 4-fret
reach) across the neck. On each **contiguous run of strings**, take every
chord-tone fret combination inside the window that sounds **all** the chord's
tones (one note per string). Two musical properties fall out for free: the span
limit means no voicing exceeds a hand's reach, and because fret 0 only sits in a
window when `base == 0`, **open strings only appear near the nut** — movable
shapes up the neck come out fully fretted (closed), the way they're really
played.

Raw enumeration yields ~100 shapes on a 6-string (700+ on an 8-string), most
unplayable or redundant. **Two layers tame it:**

1. **Playability (hard filter).** A simple hand model fingers each shape — open
   strings are free; an index barre at the lowest fretted fret collapses every
   note there to one finger (but only when no open string lies under it, since a
   barre would fret it). Shapes needing more than `maxFingers` (default 4) are
   dropped — that removes the 5-and-6-independent-finger monstrosities. Each
   voicing carries `fingers` and `barre` (the barre is a `{ fret, fromString,
   toString }` span — the strings the index finger lies across — or `null`,
   which the `Fretboard` draws as a bar). The model is deliberately a touch
   *conservative* (it never under-counts), so a shape it calls playable really
   is; the cost is that a few genuinely-playable stretchy grips get excluded.

2. **Curation ("common" mode, the default).** Guitarists don't think "every
   combination"; they think "play this chord with its root on the 6th string /
   5th string / …". So we keep the **single best shape per group**, where the
   group key is **(bass string, bass fret, open-vs-closed)** — the open C
   (`x32010`) and the A-shape C barre at the 3rd fret (`x35553`) share a bass
   note yet are distinct grips, separated by open-vs-closed. "Best" prefers
   fuller chords, then fewer fingers, then more compact. This collapses the list
   to the handful of canonical grips (≈6–13) — effectively re-deriving the CAGED
   shapes by computation. `options.common = false` returns the full playable set
   ("All" mode).

**Inversions** (a non-root bass note) are tagged (`inversion`: 0 = root in bass,
1 = 1st, …) and **off by default** (`options.includeInversions`), since "the
chord" usually means root-in-bass. Fully **tuning-agnostic** — the same windowed
search works on any `Tuning`.

Known nuance: "common" still surfaces some **3-string fragments** (a partial
triad rooted high up). They're valid but more "grip two notes" than "play the
chord"; if they ever feel like noise, require ≥4 strings or only curate bass
notes on the lowest strings.

### 4.4 Arpeggio sweep shapes (`theory/arpeggios.ts`) — planned

**What it is, and why it's a third thing.** An *arpeggio* plays a chord's tones
one at a time rather than together. A **sweep arpeggio** is a specific shape for
it: **exactly one note per string**, laid out so the pick rakes continuously
across the neck without two notes ringing together. Geometrically it is the
*opposite* of a chord voicing — a voicing is a compact grip where notes sound
simultaneously (multiple notes per string allowed, ≤4-fret reach); a sweep is a
one-note-per-string **path** that rolls across several frets and octaves. So it
is neither `scalePositions` (a hand-sized memorised box) nor `chordVoicings` (a
grip); it gets its own module, structured to look like a scale position so the UI
and `Fretboard` need (almost) no new code:

```ts
export interface ArpeggioShape {
  index: number;                // 1-based, CAGED-ordered
  name: string;                 // "Shape 1" (or "E-shape", …)
  positions: MappedPosition[];  // exactly one per played string, low → high
}
export function arpeggioShapes(
  root: string, chord: ChordType, tuning?: Tuning, fretCount?: number,
): ArpeggioShape[]
```

**Computed first, templated only if needed** (the same call we already made for
positions vs. voicings). The notes are free — they are exactly
`notesInChord(root, chord)`'s pitch classes; the whole job is *shape selection*.
Two routes:

- **Computed (preferred).** Anchor to each CAGED position (reuse the anchoring
  idea from `scalePositions` — `mod12` from the root to a low-E box fret). Walk
  the strings low → high; on each string pick the **single** chord tone whose
  fret is nearest a rolling center that climbs as we ascend, forcing one note per
  string and a monotonic path. Tile across every octave that fits the neck (same
  loop shape as `scalePositions`). Pure mod-12 + `pitchAt`, so it is
  **tuning-agnostic for free**, and it stays true to "computed, not hardcoded."
- **Templated (fallback).** Hand-encode the classic CAGED sweep shapes (3- and
  5-string triad/7th arpeggios) as per-string fret offsets, exactly like
  `MINOR_PENTATONIC_BOXES`. More idiomatic, but one template set *per chord
  quality* and it only adapts to retuning via the same graceful-degradation fill.

We build computed first; if the auto-picked fingerings come out unidiomatic we
add templates for the qualities that need them.

**The honest caveat** (mirrors §4.2's harmonic/melodic-minor note): the computed
path guarantees **provably correct notes** — tests enforce in-chord membership
and one-note-per-string — but the *fingering* it chooses is heuristic and may be
stretchy on some qualities. Notes right, ergonomics approximate; templates are
the escape hatch if that matters.

**Playback.** The arpeggiating machinery already exists in `App.tsx`
(`noteSequence` + a per-kind gap). A sweep needs two small additions: a **third
gap** (~60–100 ms, between the chord strum's 25 ms and the scale arpeggio's
380 ms) and ordering by **string** (low → high), with a **down-sweep** appended
(`[...up, ...down.reverse()]`) so it rakes both directions the way it's played.

**UI.** Add `'arpeggio'` as a third `kind` alongside `'scale' | 'chord'`, with a
shape **stepper** reusing the voicing/position-stepper pattern. The `Fretboard`
is untouched — it just renders the `MappedPosition[]`.

**Tests** (the payoff — silent on the UI, instant in a test): every position is
in-chord; **exactly one note per string**; frets ascend monotonically across the
played strings; shapes are correct under a non-standard tuning; octave tiling
stays on the neck.

**Effort:** ~½–1 day for the computed module + tests, ~1–2 hrs UI, ~30 min
playback; +½ day if templates are needed.

## 5. The component layer (`src/components/`)

- **`Fretboard`** — SVG. Horizontal layout: strings = horizontal lines, frets =
  vertical lines, inlay markers at 3·5·7·9·12·15·17·19·21. Each note position is
  a `<circle>` + label. Takes a `MappedPosition[]` to highlight; optional
  `mutedStrings` draws an `×` at the nut and `barres` draws finger-bars under the
  dots (chord-diagram feel for a single voicing). Click a position → fires a
  callback (later wired to audio).
- **`ScalePicker`** — choose key + scale type. Writes to the URL.
- **`ChordPicker`** — choose chord (post scale-highlighting).
- Components receive computed note sets from `src/theory/` as props; they hold no
  theory math themselves.

## 6. The audio layer (`src/audio/`)

```ts
interface NotePlayer {
  play(pitch: Pitch, durationMs?: number): void;
}
```

- v1: `OscillatorPlayer` — one `AudioContext`, an `OscillatorNode` + gain
  envelope per note. Lazily initialized on first user gesture (browser autoplay
  policy).
- Later: `SampledGuitarPlayer` implementing the same interface. No component changes.

## 7. URL state

- Query params encode selections, e.g. `?key=A&scale=minor` or `?key=E&chord=maj7`.
- Small parse/serialize helpers (pure, testable) + a hook (`useUrlState` or similar)
  that reads params and pushes updates via the History API.
- Invalid/missing params fall back to sensible defaults.

## 8. Milestones (build order)

- **M0 — Setup.** Add Vitest. Create `src/theory/`, `src/components/`, `src/audio/`.
  Clear out the Vite demo content in `App.tsx`.
- **M1 — Theory core.** Pitch model, intervals, `notesInScale`, tuning,
  `pitchAt(string, fret)`. Unit tests. *No UI.*
- **M2 — Static fretboard.** `Fretboard` SVG rendering note names on every
  position. The "fretboard that shows notes." *(First visible milestone.)*
- **M3 — Scale highlighting.** `ScalePicker` + URL state → selected scale's notes
  light up, rest dim. The core "aha." *(First real feature, end-to-end.)*
- **M4 — Click-to-play.** Wire `OscillatorPlayer` to fret clicks.
- **M5 — Chords.** `notesInChord` + `ChordPicker`, reuse the fretboard.
- **M6 — Scale positions.** 5-box system done (`theory/positions.ts`) for **all
  scales** — pentatonics + major modes (reuse the pentatonic shapes), blues
  (pentatonic + blue note), and harmonic/melodic minor (natural-minor boxes with
  raised degrees). 3-notes-per-string still to come.
- **M7 — Chord shapes.** Computed voicings done (`theory/voicings.ts`): windowed
  search → playability filter → "common" curation, with All/inversions toggles
  and a voicing stepper in the UI (see §4.3). Click-to-play and URL state still
  to come.
- **M8 — Arpeggio sweep shapes.** *Planned* (see §4.4). New `theory/arpeggios.ts`
  generating one-note-per-string sweep paths (computed; CAGED templates as a
  fallback), a third `'arpeggio'` kind with a shape stepper, and sweep playback
  (third gap + string-order + down-sweep). Notes come from `notesInChord`; only
  shape selection and the UI wiring are new.

Post-v1: sampled guitar audio, more scale/chord types.

## 8a. North-star / vision (post-v1)

The long-term goal: **comprehensively cover chords** — eventually every named
chord quality across every root (triads, 6ths, 7ths, 9/11/13ths, sus, add,
altered dominants, quartal, …), displayed on the fretboard. The architecture is
built for this: a chord is just intervals from a root, and `positionsForNotes`
maps *any* note set onto the neck regardless of where it came from, so growing
the catalog never touches the rendering or fretboard code — it's one data table
that expands.

What "all chords" means and what it takes:

- **Scope is finite.** The useful target is the standard chord dictionary
  (hundreds of symbols), not brute enumeration. (For reference, there are only
  `2^12` possible pitch-class sets total; almost none are musically named.)
- **Degree system past the octave** — extend labels/spelling so 9/11/13 chords
  render correctly. One-time tweak.
- **Richer catalog entries** — each chord carries its symbol (`maj7#11`), full
  name, aliases, and category (triad / seventh / extended / altered) to drive
  display and search.
- **Picker UI that scales** — categories + search/filter instead of a flat wall
  of buttons.

**The frontier feature — reverse lookup (notes → name).** Today we do *name →
notes* (easy). The endgame centerpiece is the inverse: select a set of notes or
fret positions and have the app identify the chord(s) — e.g. "that's a
Cmaj7#11." A chord-recognition algorithm is the meaty piece that would make an
"all chords" app feel magic.

## 9. Stack reference

Vite 8 · React 19 · TypeScript 6 (strict) · Tailwind v4 (`@tailwindcss/vite`, no
JS config) · ESLint flat config · Vitest (to be added).

- `npm run dev` — dev server (5173)
- `npm run build` — `tsc -b` typecheck + `vite build`
- `npm run lint` — ESLint
- `npm run preview` — preview prod build
