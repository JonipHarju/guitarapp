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

/** Letter names in order, indexed to match `DEGREE_NATURAL_PC`. */
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

/**
 * Semitones above the tonic for a perfect/major interval of each diatonic
 * degree (index = degree, 1–7). Used to derive a degree's accidental label.
 */
const MAJOR_DEGREE_SEMITONES = [0, 0, 2, 4, 5, 7, 9, 11];

/**
 * A scale/chord interval: semitones above the root, paired with its diatonic
 * degree (1 = unison/root, 2 = second, 3 = third, …). The degree picks the
 * letter name; the semitones then decide the accidental. This is what lets us
 * spell a C dim7 as C–E♭–G♭–B𝄫 instead of C–D#–F#–A.
 */
export type Interval = readonly [semitones: number, degree: number];

function letterIndexOf(name: string): number {
  const letter = name.trim().charAt(0).toUpperCase();
  return LETTERS.indexOf(letter as (typeof LETTERS)[number]);
}

/** Render a signed accidental count as `#`/`b` repeats ("" for natural). */
function accidentals(offset: number): string {
  return offset > 0 ? '#'.repeat(offset) : 'b'.repeat(-offset);
}

/**
 * Spell a note by its interval from the root: the degree fixes the letter,
 * then the accidental is whatever makes the pitch class come out right.
 */
function spell(tonic: string, semitones: number, degree: number): { name: string; pitchClass: PitchClass } {
  const pitchClass = mod12(parseNoteName(tonic) + semitones);
  const letterIndex = (letterIndexOf(tonic) + (degree - 1)) % 7;
  const letter = LETTERS[letterIndex];
  let offset = mod12(pitchClass - LETTER_PITCH_CLASS[letter]);
  if (offset > 6) offset -= 12; // prefer flats over 6+ sharps (e.g. 𝄫7)
  return { name: letter + accidentals(offset), pitchClass };
}

/** Degree label like "R", "b3", "b5", "bb7", "#5". */
function degreeLabel(semitones: number, degree: number): string {
  if (semitones === 0 && degree === 1) return 'R';
  let alteration = mod12(semitones) - MAJOR_DEGREE_SEMITONES[degree];
  if (alteration > 6) alteration -= 12;
  if (alteration < -6) alteration += 12;
  return `${accidentals(alteration)}${degree}`;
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
  /** Interval-correct spelled name, e.g. "Eb", "Bbb". */
  name: string;
  /** Semitones above the root. */
  interval: number;
  /** Diatonic degree 1–7. */
  degree: number;
  /** Degree label, e.g. "R", "b3", "bb7". */
  label: string;
  /** Convenience flag for the unison. */
  isRoot: boolean;
}

/**
 * Friendly label for display (fretboard, note cards). Keeps the theory
 * spelling for ordinary notes (`Eb`, `Gb`, `C#` read fine) but collapses
 * awkward double accidentals to their plain enharmonic — so a C dim7's `Bbb`
 * shows as `A`. The pitch class (and thus the fret position) is unchanged;
 * this is purely a label choice. The degree label (`bb7`) still conveys the
 * harmonic role.
 */
export function displayName(note: Pick<AnnotatedNote, 'name' | 'pitchClass'>): string {
  if (note.name.includes('bb')) return NOTE_NAMES_FLAT[note.pitchClass];
  if (note.name.includes('##')) return NOTE_NAMES_SHARP[note.pitchClass];
  return note.name;
}

/** Build an annotated note group from a root and a list of intervals. */
export function notesFromFormula(tonic: string, formula: readonly Interval[]): AnnotatedNote[] {
  return formula.map(([semitones, degree]) => {
    const { name, pitchClass } = spell(tonic, semitones, degree);
    return {
      pitchClass,
      name,
      interval: semitones,
      degree,
      label: degreeLabel(semitones, degree),
      isRoot: semitones === 0 && degree === 1,
    };
  });
}
