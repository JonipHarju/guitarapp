// Scale positions — the "box" system, for both pentatonic and diatonic scales.
//
// Unlike scales/chords (pure pitch-class math), a position is a *playing
// convention*: a hand-sized, memorised shape. We can't fully derive the shapes
// because of the B string — it's tuned a major 3rd above G, not a 4th, so every
// shape shifts up one fret on the top two strings.
//
// The key trick: a major-scale CAGED box occupies the same fret region as the
// matching major-pentatonic box, just with the 4th and 7th filled in. So we
// encode only the 5 pentatonic box shapes (with the B-string shift baked in),
// and for each box's per-string fret span we include every note of the selected
// scale that lands there. Pentatonic scales then yield 2 notes per string;
// diatonic scales yield 2-3. The modes share the major-scale shapes (anchored on
// their parent major key), like major pentatonic reuses its relative minor.
//
// Standard tuning only (the B-string shift is tuning-specific).

import type { AnnotatedNote } from './notes';
import { midiToPitchClass, parseNoteName } from './notes';
import type { MappedPosition, Tuning } from './fretboard';
import { DEFAULT_FRET_COUNT, pitchAt, STANDARD_TUNING } from './fretboard';
import { notesInScale, type ScaleType } from './scales';

export interface ScalePosition {
  /** 1-based box number. */
  index: number;
  name: string;
  positions: MappedPosition[];
}

/**
 * Per-box, per-string `[lowFret, highFret]` offsets from the anchor (the
 * relative-minor root of the underlying pentatonic, on the low E string).
 * String index 0 = low E. Boxes connect, and the B string (index 4) carries the
 * +1 shift from box 3 up.
 */
const MINOR_PENTATONIC_BOXES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]],
  [[3, 5], [2, 5], [2, 5], [2, 4], [3, 5], [3, 5]],
  [[5, 7], [5, 7], [5, 7], [4, 7], [5, 8], [5, 7]],
  [[7, 10], [7, 10], [7, 9], [7, 9], [8, 10], [7, 10]],
  [[10, 12], [10, 12], [9, 12], [9, 12], [10, 12], [10, 12]],
];

/**
 * Semitones to subtract from the root to reach the box anchor (the relative
 * minor root of the scale's underlying pentatonic). These scales share the
 * major/pentatonic skeleton; the altered-minor scales below are derived
 * separately.
 */
const ANCHOR_OFFSET: Partial<Record<ScaleType, number>> = {
  minorPentatonic: 0,
  majorPentatonic: 3,
  major: 3, // ionian
  dorian: 5,
  phrygian: 7,
  lydian: 8,
  mixolydian: 10,
  naturalMinor: 0, // aeolian
  locrian: 2,
  blues: 0, // minor pentatonic + the b5 blue note; same skeleton
};

/**
 * Scales built from natural minor by raising one or more degrees a semitone.
 * Values are the offsets (from the root) of the natural-minor degrees to nudge
 * up a fret: harmonic minor raises the b7 to the leading tone; melodic minor
 * raises the b6 and b7. We take the (tested) natural-minor boxes and shift those
 * notes — exactly how you adapt the minor shape on the neck.
 */
const RAISED_FROM_NATURAL_MINOR: Partial<Record<ScaleType, number[]>> = {
  harmonicMinor: [10], // b7 -> 7
  melodicMinor: [8, 10], // b6 -> 6, b7 -> 7
};

export function hasPositions(scale: ScaleType): boolean {
  return scale in ANCHOR_OFFSET || scale in RAISED_FROM_NATURAL_MINOR;
}

function mod12(n: number): number {
  return ((n % 12) + 12) % 12;
}

/**
 * The 5 position boxes for a key, as ready-to-render positions, tiled across
 * every octave that fits entirely on the neck. Returns `[]` for scales without
 * a box system (see `hasPositions`).
 */
export function scalePositions(
  root: string,
  scale: ScaleType,
  tuning: Tuning = STANDARD_TUNING,
  fretCount: number = DEFAULT_FRET_COUNT,
): ScalePosition[] {
  const raised = RAISED_FROM_NATURAL_MINOR[scale];
  if (raised) return alteredMinorPositions(root, scale, raised, tuning, fretCount);

  const anchorOffset = ANCHOR_OFFSET[scale];
  if (anchorOffset === undefined) return [];

  const notesByPitchClass = new Map<number, AnnotatedNote>();
  for (const note of notesInScale(root, scale)) notesByPitchClass.set(note.pitchClass, note);

  const rootPc = parseNoteName(root);
  const anchorPc = mod12(rootPc - anchorOffset);
  const anchorFret = mod12(anchorPc - midiToPitchClass(tuning.openStrings[0]));

  return MINOR_PENTATONIC_BOXES.map((shape, boxIndex) => {
    const allOffsets = shape.flat();
    const minOffset = Math.min(...allOffsets);
    const maxOffset = Math.max(...allOffsets);

    // A box recurs every octave (12 frets); include every occurrence that fits
    // entirely on the neck.
    const positions: MappedPosition[] = [];
    for (let k = -2; k <= 3; k++) {
      const base = anchorFret + 12 * k;
      if (base + minOffset < 0 || base + maxOffset > fretCount) continue;
      shape.forEach(([lowOffset, highOffset], stringIndex) => {
        // Fill the span with whichever scale notes land there: 2 for pentatonic,
        // 2-3 for diatonic.
        for (let fret = base + lowOffset; fret <= base + highOffset; fret++) {
          const midi = pitchAt(tuning, stringIndex, fret);
          const pitchClass = midiToPitchClass(midi);
          const note = notesByPitchClass.get(pitchClass);
          if (note) positions.push({ stringIndex, fret, midi, pitchClass, note });
        }
      });
    }
    return { index: boxIndex + 1, name: `Position ${boxIndex + 1}`, positions };
  });
}

/**
 * Positions for a scale that is natural minor with some degrees raised a
 * semitone (harmonic/melodic minor). Start from the natural-minor boxes and
 * nudge each raised note up one fret, re-annotating with this scale's notes.
 */
function alteredMinorPositions(
  root: string,
  scale: ScaleType,
  raisedOffsets: number[],
  tuning: Tuning,
  fretCount: number,
): ScalePosition[] {
  const rootPc = parseNoteName(root);
  const raisedPitchClasses = new Set(raisedOffsets.map((offset) => mod12(rootPc + offset)));
  const notesByPitchClass = new Map<number, AnnotatedNote>();
  for (const note of notesInScale(root, scale)) notesByPitchClass.set(note.pitchClass, note);

  return scalePositions(root, 'naturalMinor', tuning, fretCount).map((box) => ({
    index: box.index,
    name: box.name,
    positions: box.positions.flatMap((p) => {
      const fret = raisedPitchClasses.has(p.pitchClass) ? p.fret + 1 : p.fret;
      if (fret > fretCount) return [];
      const midi = pitchAt(tuning, p.stringIndex, fret);
      const pitchClass = midiToPitchClass(midi);
      const note = notesByPitchClass.get(pitchClass);
      return note ? [{ stringIndex: p.stringIndex, fret, midi, pitchClass, note }] : [];
    }),
  }));
}
