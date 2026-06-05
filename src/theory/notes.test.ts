import { describe, expect, it } from 'vitest';
import {
  displayName,
  midiToOctave,
  midiToSpn,
  nameForPitchClass,
  notesFromFormula,
  parseNoteName,
  parseSpn,
  preferFlats,
} from './notes';

describe('parseNoteName', () => {
  it('parses naturals', () => {
    expect(parseNoteName('C')).toBe(0);
    expect(parseNoteName('A')).toBe(9);
    expect(parseNoteName('B')).toBe(11);
  });

  it('applies accidentals and wraps', () => {
    expect(parseNoteName('C#')).toBe(1);
    expect(parseNoteName('Db')).toBe(1);
    expect(parseNoteName('Cb')).toBe(11); // wraps below C
    expect(parseNoteName('B#')).toBe(0); // wraps above B
    expect(parseNoteName('F##')).toBe(7);
  });

  it('rejects garbage', () => {
    expect(() => parseNoteName('H')).toThrow();
    expect(() => parseNoteName('')).toThrow();
  });
});

describe('scientific pitch notation', () => {
  it('round-trips open standard-tuning strings', () => {
    expect(parseSpn('E2')).toBe(40); // low E
    expect(parseSpn('A2')).toBe(45);
    expect(parseSpn('E4')).toBe(64); // high E
    expect(midiToSpn(40)).toBe('E2');
    expect(midiToSpn(64)).toBe('E4');
  });

  it('places middle C at 60', () => {
    expect(parseSpn('C4')).toBe(60);
  });

  it('handles low and negative octaves', () => {
    expect(parseSpn('C0')).toBe(12);
    expect(parseSpn('C-1')).toBe(0); // the MIDI floor
    expect(midiToOctave(0)).toBe(-1);
    expect(midiToOctave(60)).toBe(4);
    expect(midiToSpn(0)).toBe('C-1');
  });

  it('round-trips accidental pitches', () => {
    expect(parseSpn('C#4')).toBe(61);
    expect(parseSpn('Bb3')).toBe(58);
    expect(midiToSpn(61, true)).toBe('Db4'); // flat spelling when asked
  });

  it('rejects malformed scientific pitch', () => {
    expect(() => parseSpn('C')).toThrow(); // no octave
    expect(() => parseSpn('H4')).toThrow(); // bad letter
    expect(() => parseSpn('')).toThrow();
    expect(() => parseSpn('4C')).toThrow();
  });
});

describe('spelling', () => {
  it('chooses sharps or flats by key', () => {
    expect(preferFlats('A')).toBe(false);
    expect(preferFlats('F')).toBe(true);
    expect(preferFlats('Bb')).toBe(true);
    expect(preferFlats('F#')).toBe(false);
    expect(preferFlats('C')).toBe(false); // bare natural, not a flat tonic
    expect(preferFlats('G#')).toBe(false); // explicit sharp wins
  });

  it('names pitch classes accordingly', () => {
    expect(nameForPitchClass(1, false)).toBe('C#');
    expect(nameForPitchClass(1, true)).toBe('Db');
  });

  it('wraps out-of-range pitch classes', () => {
    expect(nameForPitchClass(12)).toBe('C');
    expect(nameForPitchClass(-1)).toBe('B');
  });
});

describe('notesFromFormula', () => {
  const MAJOR = [[0, 1], [2, 2], [4, 3], [5, 4], [7, 5], [9, 6], [11, 7]] as const;

  it('computes A major as A B C# D E F# G#', () => {
    const names = notesFromFormula('A', MAJOR).map((n) => n.name);
    expect(names).toEqual(['A', 'B', 'C#', 'D', 'E', 'F#', 'G#']);
  });

  it('annotates degree, interval, label, and root', () => {
    const notes = notesFromFormula('C', [[0, 1], [4, 3], [7, 5]]);
    expect(notes[0]).toMatchObject({ degree: 1, interval: 0, label: 'R', isRoot: true });
    expect(notes[2]).toMatchObject({ pitchClass: 7, degree: 5, interval: 7, label: '5', isRoot: false });
  });

  it('spells by degree, not nearest accidental (C dim7 = C Eb Gb Bbb)', () => {
    const dim7 = notesFromFormula('C', [[0, 1], [3, 3], [6, 5], [9, 7]]);
    expect(dim7.map((n) => n.name)).toEqual(['C', 'Eb', 'Gb', 'Bbb']);
    expect(dim7.map((n) => n.label)).toEqual(['R', 'b3', 'b5', 'bb7']);
  });

  it('labels a raised fifth as #5, not b6', () => {
    const aug = notesFromFormula('C', [[0, 1], [4, 3], [8, 5]]);
    expect(aug.map((n) => n.name)).toEqual(['C', 'E', 'G#']);
    expect(aug.map((n) => n.label)).toEqual(['R', '3', '#5']);
  });

  it('wraps extreme degree alterations to the shorter accidental side', () => {
    // Pathological intervals (never produced by real scales/chords) exercise the
    // ±12 wrap that keeps a label from running to many accidentals.
    expect(notesFromFormula('C', [[8, 1]])[0].label).toBe('bbbb1'); // +8 → −4
    expect(notesFromFormula('C', [[2, 7]])[0].label).toBe('###7'); // −9 → +3
  });

  it('produces double sharps for an exotic root (D# major has F## and C##)', () => {
    const MAJOR = [[0, 1], [2, 2], [4, 3], [5, 4], [7, 5], [9, 6], [11, 7]] as const;
    const notes = notesFromFormula('D#', MAJOR);
    expect(notes.map((n) => n.name)).toEqual(['D#', 'E#', 'F##', 'G#', 'A#', 'B#', 'C##']);
    // ...and displayName collapses only the double accidentals (E#/B# read fine).
    expect(notes.map(displayName)).toEqual(['D#', 'E#', 'G', 'G#', 'A#', 'B#', 'D']);
  });
});

describe('displayName', () => {
  it('collapses double accidentals to the plain enharmonic', () => {
    expect(displayName({ name: 'Bbb', pitchClass: 9 })).toBe('A');
    expect(displayName({ name: 'F##', pitchClass: 7 })).toBe('G');
  });

  it('leaves ordinary spellings untouched', () => {
    expect(displayName({ name: 'Eb', pitchClass: 3 })).toBe('Eb');
    expect(displayName({ name: 'C#', pitchClass: 1 })).toBe('C#');
    expect(displayName({ name: 'A', pitchClass: 9 })).toBe('A');
  });
});
