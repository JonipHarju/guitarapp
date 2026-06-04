// Step two of the two-step design: map an (instrument-agnostic) note group
// onto physical fretboard positions. This is the only module that knows
// about strings, frets, and tuning.

import type { AnnotatedNote, Midi, PitchClass } from './notes';
import { midiToPitchClass, parseSpn } from './notes';

export interface Tuning {
  name: string;
  /**
   * Open-string pitches, ordered low to high. Index 0 is the lowest string
   * (low E in standard tuning). Display string numbers run the other way
   * (guitarists call the high E "string 1"), so derive those in the UI.
   */
  openStrings: Midi[];
}

export const STANDARD_TUNING: Tuning = {
  name: 'Standard (EADGBE)',
  openStrings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpn),
};

/**
 * Standard tuning for a given string count: 6-string EADGBE, with the
 * conventional low strings (B1, then F#1) added below for 7/8-string. The top 6
 * stay standard, so the hardcoded position boxes keep working.
 */
export function standardTuning(stringCount: number): Tuning {
  const base = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
  const lowAdditions = ['B1', 'F#1']; // 7th string, then 8th
  const low = lowAdditions.slice(0, Math.max(0, stringCount - base.length)).reverse();
  return { name: 'Standard', openStrings: [...low, ...base].map(parseSpn) };
}

export const DEFAULT_FRET_COUNT = 24;

/** The pitch sounding at a given string/fret. Fret 0 = open string. */
export function pitchAt(tuning: Tuning, stringIndex: number, fret: number): Midi {
  return tuning.openStrings[stringIndex] + fret;
}

/** A physical spot on the neck. */
export interface FretPosition {
  stringIndex: number;
  fret: number;
  midi: Midi;
  pitchClass: PitchClass;
}

/** A position that matched a note group, carrying that note's annotation. */
export interface MappedPosition extends FretPosition {
  note: AnnotatedNote;
}

/** Every position on the board (all strings × frets 0..fretCount). */
export function allPositions(tuning: Tuning, fretCount = DEFAULT_FRET_COUNT): FretPosition[] {
  const positions: FretPosition[] = [];
  for (let stringIndex = 0; stringIndex < tuning.openStrings.length; stringIndex++) {
    for (let fret = 0; fret <= fretCount; fret++) {
      const midi = pitchAt(tuning, stringIndex, fret);
      positions.push({ stringIndex, fret, midi, pitchClass: midiToPitchClass(midi) });
    }
  }
  return positions;
}

/**
 * Map a note group onto the fretboard: every position whose pitch class is in
 * the group, tagged with the matching annotated note. Reused by every feature
 * (scales, chords, …) — it doesn't care where the note group came from.
 */
export function positionsForNotes(
  notes: AnnotatedNote[],
  tuning: Tuning,
  fretCount = DEFAULT_FRET_COUNT,
): MappedPosition[] {
  const byPitchClass = new Map<PitchClass, AnnotatedNote>();
  for (const note of notes) byPitchClass.set(note.pitchClass, note);

  return allPositions(tuning, fretCount).flatMap((pos) => {
    const note = byPitchClass.get(pos.pitchClass);
    return note ? [{ ...pos, note }] : [];
  });
}
