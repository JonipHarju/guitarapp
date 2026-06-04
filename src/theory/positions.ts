// Scale positions — the "box" system, adapting to any tuning.
//
// Unlike scales/chords (pure pitch-class math), a scale position is a playing
// convention — a memorised, hand-sized shape — so it can't be fully derived.
// The reason is the B string: tuned a major 3rd above G (not a 4th), so shapes
// shift up one fret on the top two strings. The 5 pentatonic box shapes are
// therefore encoded as per-string `[lowFret, highFret]` spans (with that shift
// baked in), the way scale formulas are hardcoded.
//
// Adapting to any tuning: we align the standard 6-string template to the top 6
// strings (extra strings are added below for 7/8-string). A string still at its
// standard pitch gets the exact box shape; a retuned or extra string has the
// box's fret window filled with whatever scale notes land there. So standard
// tunings keep the familiar shapes, and custom tunings adapt one string at a
// time — dropping the high E only changes that string, not the whole layout.
//
// Box content per string: 2 notes for pentatonic, 2-3 for diatonic (the major
// scale's CAGED box is its major-pentatonic box with the 4th/7th filled in).
// Blues = minor pentatonic + ♭5; harmonic/melodic minor = natural minor with
// raised degrees (handled by alteredMinorPositions).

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
 * raises the b6 and b7.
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
 * every octave that fits entirely on the neck. Adapts to any tuning (see file
 * header). Returns `[]` for scales without a box system (see `hasPositions`).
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

  // Align the standard template to the top 6 strings (extras are added below).
  // A string at its standard pitch → exact box shape (returns its shape row);
  // otherwise → null, and its span gets filled instead.
  const template = STANDARD_TUNING.openStrings;
  const stringCount = tuning.openStrings.length;
  const lowStrings = Math.max(0, stringCount - template.length);
  const shapeRow = (s: number): number | null => {
    const j = s - lowStrings;
    return j >= 0 && j < template.length && tuning.openStrings[s] === template[j] ? j : null;
  };

  const rootPc = parseNoteName(root);
  const anchorPc = mod12(rootPc - anchorOffset);
  // Anchored to the standard low E, so the box positions stay put regardless of
  // how individual strings are retuned.
  const anchorFret = mod12(anchorPc - midiToPitchClass(template[0]));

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

      const addNote = (stringIndex: number, fret: number) => {
        const midi = pitchAt(tuning, stringIndex, fret);
        const pitchClass = midiToPitchClass(midi);
        const note = notesByPitchClass.get(pitchClass);
        if (note) positions.push({ stringIndex, fret, midi, pitchClass, note });
      };

      for (let s = 0; s < stringCount; s++) {
        const row = shapeRow(s);
        if (row !== null) {
          // Standard string: the exact box shape (2 notes pentatonic, 2-3 diatonic).
          const [lowOffset, highOffset] = shape[row];
          for (let fret = base + lowOffset; fret <= base + highOffset; fret++) addNote(s, fret);
        } else {
          // Retuned or extra string: fill the box's fret window with what lands there.
          for (let fret = base + minOffset; fret <= base + maxOffset; fret++) addNote(s, fret);
        }
      }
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
