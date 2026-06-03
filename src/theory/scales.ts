// Scale definitions and lookup. Formulas are written once; the notes for
// every key are computed from them (see DESIGN.md §4.1).

import type { AnnotatedNote, Interval } from './notes';
import { notesFromFormula } from './notes';

/**
 * [semitones, degree] per note. The degree spells the letter (so e.g. lydian's
 * raised 4th comes out as a sharped fourth, not a flatted fifth). The only
 * thing hardcoded per scale.
 */
export const SCALE_FORMULAS = {
  major: [[0, 1], [2, 2], [4, 3], [5, 4], [7, 5], [9, 6], [11, 7]],
  naturalMinor: [[0, 1], [2, 2], [3, 3], [5, 4], [7, 5], [8, 6], [10, 7]],
  harmonicMinor: [[0, 1], [2, 2], [3, 3], [5, 4], [7, 5], [8, 6], [11, 7]],
  melodicMinor: [[0, 1], [2, 2], [3, 3], [5, 4], [7, 5], [9, 6], [11, 7]],
  dorian: [[0, 1], [2, 2], [3, 3], [5, 4], [7, 5], [9, 6], [10, 7]],
  phrygian: [[0, 1], [1, 2], [3, 3], [5, 4], [7, 5], [8, 6], [10, 7]],
  lydian: [[0, 1], [2, 2], [4, 3], [6, 4], [7, 5], [9, 6], [11, 7]],
  mixolydian: [[0, 1], [2, 2], [4, 3], [5, 4], [7, 5], [9, 6], [10, 7]],
  locrian: [[0, 1], [1, 2], [3, 3], [5, 4], [6, 5], [8, 6], [10, 7]],
  majorPentatonic: [[0, 1], [2, 2], [4, 3], [7, 5], [9, 6]],
  minorPentatonic: [[0, 1], [3, 3], [5, 4], [7, 5], [10, 7]],
  blues: [[0, 1], [3, 3], [5, 4], [6, 5], [7, 5], [10, 7]],
} as const satisfies Record<string, readonly Interval[]>;

export type ScaleType = keyof typeof SCALE_FORMULAS;

export const SCALE_TYPES = Object.keys(SCALE_FORMULAS) as ScaleType[];

/**
 * The notes of a scale, annotated with degree/interval. Instrument-agnostic
 * — this is step one of the two-step design; mapping onto the fretboard is a
 * separate concern (see fretboard.ts).
 */
export function notesInScale(tonic: string, scale: ScaleType): AnnotatedNote[] {
  return notesFromFormula(tonic, SCALE_FORMULAS[scale]);
}
