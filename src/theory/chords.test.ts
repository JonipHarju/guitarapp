import { describe, expect, it } from 'vitest';
import { CHORD_FORMULAS, CHORD_TYPES, notesInChord, type ChordType } from './chords';

describe('CHORD_TYPES', () => {
  it('exposes every formula, once', () => {
    expect(CHORD_TYPES).toHaveLength(Object.keys(CHORD_FORMULAS).length);
    expect(new Set(CHORD_TYPES).size).toBe(CHORD_TYPES.length);
    for (const type of CHORD_TYPES) expect(CHORD_FORMULAS[type]).toBeDefined();
  });

  it('always starts every chord on the root (degree 1, 0 semitones)', () => {
    for (const type of CHORD_TYPES) expect(CHORD_FORMULAS[type][0]).toEqual([0, 1]);
  });
});

describe('notesInChord — spelling of every chord, rooted on C', () => {
  // C keeps the spelling honest: any wrong accidental in a CHORD_FORMULA entry
  // surfaces as a wrong note name here.
  const cases: Array<[ChordType, string[]]> = [
    ['major', ['C', 'E', 'G']],
    ['minor', ['C', 'Eb', 'G']],
    ['diminished', ['C', 'Eb', 'Gb']],
    ['augmented', ['C', 'E', 'G#']],
    ['sus2', ['C', 'D', 'G']],
    ['sus4', ['C', 'F', 'G']],
    ['major7', ['C', 'E', 'G', 'B']],
    ['minor7', ['C', 'Eb', 'G', 'Bb']],
    ['dominant7', ['C', 'E', 'G', 'Bb']],
    ['diminished7', ['C', 'Eb', 'Gb', 'Bbb']],
    ['minor7b5', ['C', 'Eb', 'Gb', 'Bb']],
    ['major6', ['C', 'E', 'G', 'A']],
    ['minor6', ['C', 'Eb', 'G', 'A']],
  ];

  it.each(cases)('spells C %s correctly', (chord, expected) => {
    expect(notesInChord('C', chord).map((n) => n.name)).toEqual(expected);
  });

  it('covers every chord type in the table above', () => {
    expect(cases.map(([chord]) => chord).sort()).toEqual([...CHORD_TYPES].sort());
  });
});

describe('notesInChord — degree labels and other roots', () => {
  it('labels the altered tones (aug #5, dim7 bb7, m7b5)', () => {
    expect(notesInChord('C', 'augmented').map((n) => n.label)).toEqual(['R', '3', '#5']);
    expect(notesInChord('C', 'diminished7').map((n) => n.label)).toEqual(['R', 'b3', 'b5', 'bb7']);
    expect(notesInChord('C', 'minor7b5').map((n) => n.label)).toEqual(['R', 'b3', 'b5', 'b7']);
  });

  it('spells an E major triad and a G dominant 7', () => {
    expect(notesInChord('E', 'major').map((n) => n.name)).toEqual(['E', 'G#', 'B']);
    expect(notesInChord('G', 'dominant7').map((n) => n.name)).toEqual(['G', 'B', 'D', 'F']);
  });
});
