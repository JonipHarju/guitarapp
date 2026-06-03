import { describe, expect, it } from 'vitest';
import { pentatonicBoxes } from './positions';
import { notesInScale } from './scales';

describe('pentatonicBoxes', () => {
  it('returns 5 boxes built from whole 2-note-per-string occurrences', () => {
    const boxes = pentatonicBoxes('A', 'minorPentatonic');
    expect(boxes).toHaveLength(5);
    for (const box of boxes) {
      expect(box.positions.length % 12).toBe(0); // whole occurrences (6 strings × 2)
      expect(box.positions.length).toBeGreaterThanOrEqual(12);
      const perString = box.positions.length / 6;
      for (let s = 0; s < 6; s++) {
        expect(box.positions.filter((p) => p.stringIndex === s)).toHaveLength(perString);
      }
    }
  });

  it('places A minor pentatonic box 1 at the classic 5th-fret shape', () => {
    const [box1] = pentatonicBoxes('A', 'minorPentatonic');
    const lowE = box1.positions.filter((p) => p.stringIndex === 0).map((p) => p.fret).sort((a, b) => a - b);
    expect(lowE.slice(0, 2)).toEqual([5, 8]); // A (root) and C
    const root = box1.positions.find((p) => p.stringIndex === 0 && p.fret === 5);
    expect(root?.note.isRoot).toBe(true);
  });

  it('tiles a box across octaves when it fits (E minor box 1 at nut and 12th fret)', () => {
    const [box1] = pentatonicBoxes('E', 'minorPentatonic');
    const lowE = box1.positions.filter((p) => p.stringIndex === 0).map((p) => p.fret);
    expect(lowE).toContain(0); // open position
    expect(lowE).toContain(12); // same shape an octave up
  });

  it('never places a note past the neck (D# box 5 has no octave-up copy)', () => {
    for (const box of pentatonicBoxes('D#', 'minorPentatonic')) {
      expect(box.positions.every((p) => p.fret >= 0 && p.fret <= 24)).toBe(true);
    }
  });

  it('keeps the B-string shift (box 3 sits a fret higher on the B string)', () => {
    const box3 = pentatonicBoxes('A', 'minorPentatonic')[2];
    const eString = box3.positions.filter((p) => p.stringIndex === 0).map((p) => p.fret).sort((a, b) => a - b);
    const bString = box3.positions.filter((p) => p.stringIndex === 4).map((p) => p.fret).sort((a, b) => a - b);
    expect(eString.slice(0, 2)).toEqual([10, 12]);
    expect(bString.slice(0, 2)).toEqual([10, 13]); // shifted up vs the low E
  });

  it('only ever contains notes from the scale', () => {
    const scalePcs = new Set(notesInScale('E', 'minorPentatonic').map((n) => n.pitchClass));
    for (const box of pentatonicBoxes('E', 'minorPentatonic')) {
      expect(box.positions.every((p) => scalePcs.has(p.pitchClass))).toBe(true);
    }
  });

  it('shares its relative minor boxes for major pentatonic, with the major root marked', () => {
    // C major pentatonic = A minor pentatonic notes; box 1 anchors on A (fret 5).
    const [box1] = pentatonicBoxes('C', 'majorPentatonic');
    const lowE = box1.positions.filter((p) => p.stringIndex === 0).map((p) => p.fret).sort((a, b) => a - b);
    expect(lowE.slice(0, 2)).toEqual([5, 8]);
    const root = box1.positions.find((p) => p.stringIndex === 0 && p.fret === 8); // C
    expect(root?.note.isRoot).toBe(true);
  });
});
