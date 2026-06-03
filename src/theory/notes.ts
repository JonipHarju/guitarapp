// Pure music-theory primitives: pitch classes, note names, and pitches.
// No React, no DOM — exercised by unit tests directly.

/** A pitch class: integer 0–11, where C=0, C#=1, … B=11. Octave-agnostic. */
export type PitchClass = number;

/**
 * A pitch with octave, as a MIDI note number. Middle C (C4) = 60.
 * `pitchAt` and friends are then just integer arithmetic.
 */
export type Midi = number;

export const NOTE_NAMES_SHARP = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
] as const;

export const NOTE_NAMES_FLAT = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
] as const;

/** Natural pitch class for each letter A–G. */
const LETTER_PITCH_CLASS: Readonly<Record<string, PitchClass>> = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};

/** Tonics conventionally spelled with flats (when given as a bare letter). */
const FLAT_TONICS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb']);

/** True modulo — keeps results in 0–11 even for negative input. */
function mod12(n: number): PitchClass {
  return ((n % 12) + 12) % 12;
}

/**
 * Parse a bare note name (no octave) like "A", "C#", "Db", "F##" into a
 * pitch class. Throws on malformed input.
 */
export function parseNoteName(name: string): PitchClass {
  const match = /^([A-Ga-g])([#b]*)$/.exec(name.trim());
  if (!match) throw new Error(`Invalid note name: "${name}"`);
  let pc = LETTER_PITCH_CLASS[match[1].toUpperCase()];
  for (const accidental of match[2]) pc += accidental === '#' ? 1 : -1;
  return mod12(pc);
}

/**
 * Whether a key should be spelled with flats. If the tonic name carries an
 * explicit accidental we honour it; bare letters use the conventional choice.
 */
export function preferFlats(tonic: string): boolean {
  const trimmed = tonic.trim();
  if (trimmed.includes('b')) return true;
  if (trimmed.includes('#')) return false;
  return FLAT_TONICS.has(trimmed.toUpperCase().charAt(0));
}

/** Display name for a pitch class, choosing sharp or flat spelling. */
export function nameForPitchClass(pc: PitchClass, flats = false): string {
  return (flats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP)[mod12(pc)];
}

export function midiToPitchClass(midi: Midi): PitchClass {
  return mod12(midi);
}

export function midiToOctave(midi: Midi): number {
  return Math.floor(midi / 12) - 1;
}

/** Scientific pitch notation for a MIDI number, e.g. 40 → "E2". */
export function midiToSpn(midi: Midi, flats = false): string {
  return `${nameForPitchClass(midiToPitchClass(midi), flats)}${midiToOctave(midi)}`;
}

/** Parse scientific pitch notation like "E2" or "C#4" into a MIDI number. */
export function parseSpn(spn: string): Midi {
  const match = /^([A-Ga-g][#b]*)(-?\d+)$/.exec(spn.trim());
  if (!match) throw new Error(`Invalid scientific pitch: "${spn}"`);
  const pc = parseNoteName(match[1]);
  const octave = parseInt(match[2], 10);
  return (octave + 1) * 12 + pc;
}

/**
 * A note tagged with its role within a scale or chord. This is the "what
 * notes" output of the theory layer — instrument-agnostic. The fretboard
 * mapper carries the annotation through so the UI can colour the root,
 * third, etc. differently.
 */
export interface AnnotatedNote {
  /** Pitch class 0–11. */
  pitchClass: PitchClass;
  /** Spelled display name, e.g. "C#". */
  name: string;
  /** Semitones above the root. */
  interval: number;
  /** 1-based position within the formula. */
  degree: number;
  /** Convenience flag for degree === 1. */
  isRoot: boolean;
}

/** Build an annotated note group from a root and a semitone formula. */
export function notesFromFormula(tonic: string, formula: readonly number[]): AnnotatedNote[] {
  const root = parseNoteName(tonic);
  const flats = preferFlats(tonic);
  return formula.map((interval, i) => {
    const pitchClass = mod12(root + interval);
    return {
      pitchClass,
      name: nameForPitchClass(pitchClass, flats),
      interval,
      degree: i + 1,
      isRoot: i === 0,
    };
  });
}
