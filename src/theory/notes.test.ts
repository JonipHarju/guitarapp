import { describe, expect, it } from 'vitest';
import {
  displayName,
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
});

describe('spelling', () => {
  it('chooses sharps or flats by key', () => {
    expect(preferFlats('A')).toBe(false);
    expect(preferFlats('F')).toBe(true);
    expect(preferFlats('Bb')).toBe(true);
    expect(preferFlats('F#')).toBe(false);
  });

  it('names pitch classes accordingly', () => {
    expect(nameForPitchClass(1, false)).toBe('C#');
    expect(nameForPitchClass(1, true)).toBe('Db');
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
