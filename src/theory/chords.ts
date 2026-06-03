// Chord definitions and lookup. Same pattern as scales: formulas once, notes
// for every root computed.

import type { AnnotatedNote } from './notes';
import { notesFromFormula } from './notes';

/** Semitone offsets from the root. */
export const CHORD_FORMULAS = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  major7: [0, 4, 7, 11],
  minor7: [0, 3, 7, 10],
  dominant7: [0, 4, 7, 10],
  diminished7: [0, 3, 6, 9],
  minor7b5: [0, 3, 6, 10],
  major6: [0, 4, 7, 9],
  minor6: [0, 3, 7, 9],
} as const;

export type ChordType = keyof typeof CHORD_FORMULAS;

export const CHORD_TYPES = Object.keys(CHORD_FORMULAS) as ChordType[];

/** The notes of a chord, annotated with degree/interval. Instrument-agnostic. */
export function notesInChord(root: string, chord: ChordType): AnnotatedNote[] {
  return notesFromFormula(root, CHORD_FORMULAS[chord]);
}
