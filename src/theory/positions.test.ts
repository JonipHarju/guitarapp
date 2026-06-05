import { describe, expect, it } from 'vitest';
import { hasPositions, scalePositions } from './positions';
import { notesInScale, type ScaleType } from './scales';
import { parseSpn } from './notes';
import { STANDARD_TUNING, type Tuning } from './fretboard';

const SEVEN_STRING: Tuning = {
  name: '7-string',
  openStrings: ['B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpn),
};
const DROP_D: Tuning = {
  name: 'Drop D',
  openStrings: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpn),
};
const DROPPED_HIGH_E: Tuning = {
  name: 'high E -> D',
  openStrings: ['E2', 'A2', 'D3', 'G3', 'B3', 'D4'].map(parseSpn),
};
const ALL_C1: Tuning = {
  name: 'all C1',
  openStrings: Array.from({ length: 6 }, () => parseSpn('C1')),
};

const fretsOn = (box: { positions: { stringIndex: number; fret: number }[] }, s: number) =>
  box.positions.filter((p) => p.stringIndex === s).map((p) => p.fret).sort((a, b) => a - b);

describe('scalePositions — pentatonic', () => {
  it('returns 5 boxes built from whole 2-note-per-string occurrences', () => {
    const boxes = scalePositions('A', 'minorPentatonic');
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
    const [box1] = scalePositions('A', 'minorPentatonic');
    expect(fretsOn(box1, 0).slice(0, 2)).toEqual([5, 8]); // A (root) and C
    const root = box1.positions.find((p) => p.stringIndex === 0 && p.fret === 5);
    expect(root?.note.isRoot).toBe(true);
  });

  it('tiles a box across octaves when it fits (E minor box 1 at nut and 12th fret)', () => {
    const lowE = fretsOn(scalePositions('E', 'minorPentatonic')[0], 0);
    expect(lowE).toContain(0); // open position
    expect(lowE).toContain(12); // same shape an octave up
  });

  it('never places a note past the neck (D# box 5 has no octave-up copy)', () => {
    for (const box of scalePositions('D#', 'minorPentatonic')) {
      expect(box.positions.every((p) => p.fret >= 0 && p.fret <= 24)).toBe(true);
    }
  });

  it('keeps the B-string shift (box 3 sits a fret higher on the B string)', () => {
    const box3 = scalePositions('A', 'minorPentatonic')[2];
    expect(fretsOn(box3, 0).slice(0, 2)).toEqual([10, 12]);
    expect(fretsOn(box3, 4).slice(0, 2)).toEqual([10, 13]); // shifted up vs the low E
  });

  it('shares its relative minor boxes for major pentatonic, with the major root marked', () => {
    const [box1] = scalePositions('C', 'majorPentatonic');
    expect(fretsOn(box1, 0).slice(0, 2)).toEqual([5, 8]);
    const root = box1.positions.find((p) => p.stringIndex === 0 && p.fret === 8); // C
    expect(root?.note.isRoot).toBe(true);
  });
});

describe('scalePositions — diatonic', () => {
  it('fills the box with the 4th/7th (C major box 1 low E = A, B, C)', () => {
    const [box1] = scalePositions('C', 'major');
    expect(fretsOn(box1, 0).slice(0, 3)).toEqual([5, 7, 8]); // A, B, C
  });

  it('only ever contains notes from the scale', () => {
    const scalePcs = new Set(notesInScale('C', 'major').map((n) => n.pitchClass));
    for (const box of scalePositions('C', 'major')) {
      expect(box.positions.every((p) => scalePcs.has(p.pitchClass))).toBe(true);
    }
  });

  it('puts modes on the same shapes as their parent major (D dorian = C major frets)', () => {
    const major = scalePositions('C', 'major');
    const dorian = scalePositions('D', 'dorian');
    for (let b = 0; b < 5; b++) {
      const majorFrets = major[b].positions.map((p) => `${p.stringIndex}:${p.fret}`).sort();
      const dorianFrets = dorian[b].positions.map((p) => `${p.stringIndex}:${p.fret}`).sort();
      expect(dorianFrets).toEqual(majorFrets);
    }
    // ...but the highlighted root differs: D for dorian, C for major.
    expect(dorian[0].positions.some((p) => p.note.isRoot && p.note.name === 'D')).toBe(true);
  });

  it('reports which scales have a box system', () => {
    expect(hasPositions('major')).toBe(true);
    expect(hasPositions('dorian')).toBe(true);
    expect(hasPositions('blues')).toBe(true);
    expect(hasPositions('harmonicMinor')).toBe(true);
    expect(hasPositions('melodicMinor')).toBe(true);
  });
});

describe('scalePositions — blues', () => {
  const bluesPcs = new Set(notesInScale('A', 'blues').map((n) => n.pitchClass));

  it('stays within the scale and includes the b5 blue note', () => {
    const boxes = scalePositions('A', 'blues');
    expect(boxes).toHaveLength(5);
    for (const box of boxes) {
      expect(box.positions.every((p) => bluesPcs.has(p.pitchClass))).toBe(true);
    }
    // The blue note (Eb / pitch class 3) shows up somewhere across the boxes.
    const allPcs = new Set(boxes.flatMap((b) => b.positions.map((p) => p.pitchClass)));
    expect(allPcs.has(3)).toBe(true);
  });
});

describe('scalePositions — altered minor', () => {
  it('raises the b7 for harmonic minor (G# present, G absent)', () => {
    const scalePcs = new Set(notesInScale('A', 'harmonicMinor').map((n) => n.pitchClass));
    const allPcs = new Set(
      scalePositions('A', 'harmonicMinor').flatMap((b) => b.positions.map((p) => p.pitchClass)),
    );
    for (const pc of allPcs) expect(scalePcs.has(pc)).toBe(true);
    expect(allPcs.has(8)).toBe(true); // G# (the raised 7th)
    expect(allPcs.has(7)).toBe(false); // natural-minor G is gone
  });

  it('raises both the b6 and b7 for melodic minor (F#/G# present, F/G absent)', () => {
    const scalePcs = new Set(notesInScale('A', 'melodicMinor').map((n) => n.pitchClass));
    const allPcs = new Set(
      scalePositions('A', 'melodicMinor').flatMap((b) => b.positions.map((p) => p.pitchClass)),
    );
    for (const pc of allPcs) expect(scalePcs.has(pc)).toBe(true);
    expect(allPcs.has(6)).toBe(true); // F#
    expect(allPcs.has(8)).toBe(true); // G#
    expect(allPcs.has(5)).toBe(false); // F gone
    expect(allPcs.has(7)).toBe(false); // G gone
  });

  it('keeps altered-minor boxes on the neck for any fret count', () => {
    // Raising a degree pushes it up a fret, which can run a top-of-neck note
    // past a short board; those notes are dropped, not drawn off the end.
    for (const scale of ['harmonicMinor', 'melodicMinor'] as const) {
      const scalePcs = new Set(notesInScale('A', scale).map((n) => n.pitchClass));
      for (let fretCount = 12; fretCount <= 24; fretCount++) {
        for (const box of scalePositions('A', scale, STANDARD_TUNING, fretCount)) {
          for (const p of box.positions) {
            expect(p.fret).toBeLessThanOrEqual(fretCount);
            expect(scalePcs.has(p.pitchClass)).toBe(true);
          }
        }
      }
    }
  });
});

describe('scalePositions — no box system', () => {
  it('returns [] for a scale that has neither a template nor an altered-minor rule', () => {
    // Defensive guard: every real ScaleType has positions, so this needs a cast.
    expect(scalePositions('A', 'notAScale' as ScaleType)).toEqual([]);
    expect(hasPositions('notAScale' as ScaleType)).toBe(false);
  });
});

describe('scalePositions — custom tunings', () => {
  it('keeps the familiar boxes on a standard 7-string, extended onto the low B', () => {
    const boxes = scalePositions('A', 'minorPentatonic', SEVEN_STRING);
    expect(boxes).toHaveLength(5); // real boxes, not the general generator's per-degree windows

    const scalePcs = new Set(notesInScale('A', 'minorPentatonic').map((n) => n.pitchClass));
    const usedStrings = new Set<number>();
    for (const box of boxes) {
      for (const p of box.positions) {
        expect(scalePcs.has(p.pitchClass)).toBe(true);
        expect(p.fret).toBeGreaterThanOrEqual(0);
        expect(p.fret).toBeLessThanOrEqual(24);
        usedStrings.add(p.stringIndex);
      }
    }

    // The standard low E is string index 1 here; box 1 still shows the classic
    // 5th-fret shape there, unchanged from a 6-string.
    const lowE = boxes[0].positions.filter((p) => p.stringIndex === 1).map((p) => p.fret).sort((a, b) => a - b);
    expect(lowE.slice(0, 2)).toEqual([5, 8]);
    // ...and the box now extends onto the added low B (string 0).
    expect(usedStrings.has(0)).toBe(true);
  });

  it('keeps the standard strings and adapts only the retuned one (drop D)', () => {
    const boxes = scalePositions('A', 'minorPentatonic', DROP_D);
    expect(boxes).toHaveLength(5);

    const std = scalePositions('A', 'minorPentatonic'); // standard tuning
    // Strings 1-5 are still standard, so their notes are unchanged from standard.
    for (let b = 0; b < 5; b++) {
      for (let s = 1; s <= 5; s++) {
        expect(fretsOn(boxes[b], s)).toEqual(fretsOn(std[b], s));
      }
    }
    // The retuned low string (0, now D) adapts but stays in scale.
    const scalePcs = new Set(notesInScale('A', 'minorPentatonic').map((n) => n.pitchClass));
    for (const box of boxes) {
      expect(box.positions.every((p) => scalePcs.has(p.pitchClass))).toBe(true);
    }
  });

  it('does not reshuffle positions when only the high E is dropped a tone', () => {
    const dropped = scalePositions('A', 'minorPentatonic', DROPPED_HIGH_E);
    const std = scalePositions('A', 'minorPentatonic');
    expect(dropped).toHaveLength(5);
    // Box 1 low E is still the classic 5th-fret shape; only string 5 changes.
    expect(fretsOn(dropped[0], 0).slice(0, 2)).toEqual([5, 8]);
    for (let s = 0; s <= 4; s++) {
      expect(fretsOn(dropped[0], s)).toEqual(fretsOn(std[0], s));
    }
  });

  it('does not crash or go out of scale for a degenerate tuning (all C1)', () => {
    const boxes = scalePositions('A', 'harmonicMinor', ALL_C1);
    expect(boxes).toHaveLength(5);
    const scalePcs = new Set(notesInScale('A', 'harmonicMinor').map((n) => n.pitchClass));
    for (const box of boxes) {
      expect(box.positions.every((p) => scalePcs.has(p.pitchClass))).toBe(true);
    }
  });

  it('still uses the hardcoded boxes for standard tuning (A minor pent box 1 = 5,8)', () => {
    const [box1] = scalePositions('A', 'minorPentatonic');
    expect(fretsOn(box1, 0).slice(0, 2)).toEqual([5, 8]);
  });
});
