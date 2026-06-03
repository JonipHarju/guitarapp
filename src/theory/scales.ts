// Scale definitions and lookup. Formulas are written once; the notes for
// every key are computed from them (see DESIGN.md §4.1).

import type { AnnotatedNote } from './notes';
import { notesFromFormula } from './notes';

/** Semitone offsets from the root. The only thing hardcoded per scale. */
export const SCALE_FORMULAS = {
  major: [0, 2, 4, 5, 7, 9, 11],
  naturalMinor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  majorPentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
} as const;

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
