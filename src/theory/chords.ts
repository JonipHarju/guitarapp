// Chord definitions and lookup. Same pattern as scales: formulas once, notes
// for every root computed.

import type { AnnotatedNote, Interval } from './notes';
import { notesFromFormula } from './notes';

/**
 * [semitones, degree] per chord tone. The degree gives interval-correct
 * spelling — e.g. dim7's 𝄫7 (degree 7, 9 semitones) spells C dim7 as
 * C–E♭–G♭–B𝄫, and aug's #5 stays a sharped fifth.
 */
export const CHORD_FORMULAS = {
  major: [[0, 1], [4, 3], [7, 5]],
  minor: [[0, 1], [3, 3], [7, 5]],
  diminished: [[0, 1], [3, 3], [6, 5]],
  augmented: [[0, 1], [4, 3], [8, 5]],
  sus2: [[0, 1], [2, 2], [7, 5]],
  sus4: [[0, 1], [5, 4], [7, 5]],
  major7: [[0, 1], [4, 3], [7, 5], [11, 7]],
  minor7: [[0, 1], [3, 3], [7, 5], [10, 7]],
  dominant7: [[0, 1], [4, 3], [7, 5], [10, 7]],
  diminished7: [[0, 1], [3, 3], [6, 5], [9, 7]],
  minor7b5: [[0, 1], [3, 3], [6, 5], [10, 7]],
  major6: [[0, 1], [4, 3], [7, 5], [9, 6]],
  minor6: [[0, 1], [3, 3], [7, 5], [9, 6]],
} as const satisfies Record<string, readonly Interval[]>;

export type ChordType = keyof typeof CHORD_FORMULAS;

export const CHORD_TYPES = Object.keys(CHORD_FORMULAS) as ChordType[];

/** The notes of a chord, annotated with degree/interval. Instrument-agnostic. */
export function notesInChord(root: string, chord: ChordType): AnnotatedNote[] {
  return notesFromFormula(root, CHORD_FORMULAS[chord]);
}
