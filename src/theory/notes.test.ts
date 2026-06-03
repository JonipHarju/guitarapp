import { describe, expect, it } from 'vitest';
import {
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
  it('computes A major as A B C# D E F# G#', () => {
    const names = notesFromFormula('A', [0, 2, 4, 5, 7, 9, 11]).map((n) => n.name);
    expect(names).toEqual(['A', 'B', 'C#', 'D', 'E', 'F#', 'G#']);
  });

  it('annotates degree, interval, and root', () => {
    const notes = notesFromFormula('C', [0, 4, 7]);
    expect(notes[0]).toMatchObject({ pitchClass: 0, degree: 1, interval: 0, isRoot: true });
    expect(notes[2]).toMatchObject({ pitchClass: 7, degree: 3, interval: 7, isRoot: false });
  });
});
