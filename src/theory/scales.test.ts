import { describe, expect, it } from 'vitest';
import { SCALE_FORMULAS, SCALE_TYPES, notesInScale, type ScaleType } from './scales';

describe('SCALE_TYPES', () => {
  it('exposes every formula, once', () => {
    expect(SCALE_TYPES).toHaveLength(Object.keys(SCALE_FORMULAS).length);
    expect(new Set(SCALE_TYPES).size).toBe(SCALE_TYPES.length);
    for (const type of SCALE_TYPES) expect(SCALE_FORMULAS[type]).toBeDefined();
  });

  it('numbers degrees 1..7 in order for every seven-note scale', () => {
    for (const type of SCALE_TYPES) {
      const formula = SCALE_FORMULAS[type];
      if (formula.length !== 7) continue; // pentatonics/blues skip degrees
      expect(formula.map(([, degree]) => degree)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    }
  });
});

describe('notesInScale — spelling of every scale', () => {
  // One representative key per scale, chosen so the spelling is clean and the
  // interval-correct letters are obvious. A typo in any SCALE_FORMULA entry
  // shows up here as a wrong note name.
  const cases: Array<[ScaleType, string, string[]]> = [
    ['major', 'C', ['C', 'D', 'E', 'F', 'G', 'A', 'B']],
    ['naturalMinor', 'A', ['A', 'B', 'C', 'D', 'E', 'F', 'G']],
    ['harmonicMinor', 'A', ['A', 'B', 'C', 'D', 'E', 'F', 'G#']],
    ['melodicMinor', 'A', ['A', 'B', 'C', 'D', 'E', 'F#', 'G#']],
    ['dorian', 'D', ['D', 'E', 'F', 'G', 'A', 'B', 'C']],
    ['phrygian', 'E', ['E', 'F', 'G', 'A', 'B', 'C', 'D']],
    ['lydian', 'F', ['F', 'G', 'A', 'B', 'C', 'D', 'E']],
    ['mixolydian', 'G', ['G', 'A', 'B', 'C', 'D', 'E', 'F']],
    ['locrian', 'B', ['B', 'C', 'D', 'E', 'F', 'G', 'A']],
    ['majorPentatonic', 'C', ['C', 'D', 'E', 'G', 'A']],
    ['minorPentatonic', 'A', ['A', 'C', 'D', 'E', 'G']],
    ['blues', 'A', ['A', 'C', 'D', 'Eb', 'E', 'G']],
  ];

  it.each(cases)('spells %s correctly', (scale, root, expected) => {
    expect(notesInScale(root, scale).map((n) => n.name)).toEqual(expected);
  });

  it('covers every scale type in the table above', () => {
    expect(cases.map(([scale]) => scale).sort()).toEqual([...SCALE_TYPES].sort());
  });
});

describe('notesInScale — annotation', () => {
  it('marks the tonic as the root and labels the blue note b5', () => {
    const blues = notesInScale('A', 'blues');
    expect(blues[0]).toMatchObject({ isRoot: true, label: 'R', name: 'A' });
    expect(blues.map((n) => n.label)).toEqual(['R', 'b3', '4', 'b5', '5', 'b7']);
  });

  it('returns 5 notes for a pentatonic', () => {
    expect(notesInScale('E', 'minorPentatonic')).toHaveLength(5);
  });
});
