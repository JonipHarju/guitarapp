import { describe, expect, it } from 'vitest';
import { MAX_FRET_SPAN, chordVoicings } from './voicings';
import { notesInChord, CHORD_TYPES } from './chords';
import { parseSpn } from './notes';
import type { ChordVoicing } from './voicings';
import type { Tuning } from './fretboard';

const SEVEN_STRING: Tuning = {
  name: '7-string',
  openStrings: ['B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpn),
};
const EIGHT_STRING: Tuning = {
  name: '8-string',
  openStrings: ['F#1', 'B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpn),
};
const DROP_D: Tuning = {
  name: 'Drop D',
  openStrings: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpn),
};

/** Serialise a voicing as `string:fret` pairs (low → high) for easy matching. */
const shape = (v: ChordVoicing) => v.positions.map((p) => `${p.stringIndex}:${p.fret}`).join(',');
const hasShape = (vs: ChordVoicing[], s: string) => vs.some((v) => shape(v) === s);

describe('chordVoicings — invariants', () => {
  it('only ever uses chord tones, one note per contiguous string', () => {
    for (const chord of CHORD_TYPES) {
      const chordPcs = new Set(notesInChord('C', chord).map((n) => n.pitchClass));
      const voicings = chordVoicings('C', chord);
      expect(voicings.length).toBeGreaterThan(0);
      for (const v of voicings) {
        const strings = v.positions.map((p) => p.stringIndex);
        expect(v.positions.every((p) => chordPcs.has(p.pitchClass))).toBe(true);
        for (let i = 1; i < strings.length; i++) expect(strings[i]).toBe(strings[i - 1] + 1);
      }
    }
  });

  it('sounds every chord tone in every voicing (no omitted notes)', () => {
    for (const chord of CHORD_TYPES) {
      const chordPcs = new Set(notesInChord('G', chord).map((n) => n.pitchClass));
      for (const v of chordVoicings('G', chord, undefined, undefined, { common: false })) {
        expect(new Set(v.positions.map((p) => p.pitchClass))).toEqual(chordPcs);
      }
    }
  });

  it('never asks for a reach wider than MAX_FRET_SPAN', () => {
    for (const chord of CHORD_TYPES) {
      for (const v of chordVoicings('D', chord, undefined, undefined, { common: false })) {
        const frets = v.positions.map((p) => p.fret);
        expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(MAX_FRET_SPAN);
        expect(v.baseFret).toBe(Math.min(...frets));
      }
    }
  });
});

describe('chordVoicings — playability', () => {
  it('never returns a shape needing more than 4 fingers (any mode)', () => {
    for (const chord of CHORD_TYPES) {
      for (const root of ['C', 'F#', 'A']) {
        const all = chordVoicings(root, chord, undefined, undefined, {
          common: false,
          includeInversions: true,
        });
        for (const v of all) expect(v.fingers).toBeLessThanOrEqual(4);
      }
    }
  });

  it('respects a tighter maxFingers', () => {
    const easy = chordVoicings('F', 'major', undefined, undefined, { common: false, maxFingers: 3 });
    for (const v of easy) expect(v.fingers).toBeLessThanOrEqual(3);
  });

  it('counts an open chord as cheap and a full barre as four fingers', () => {
    const openE = chordVoicings('E', 'major').find((v) => shape(v) === '0:0,1:2,2:2,3:1,4:0,5:0');
    expect(openE?.fingers).toBe(3);
    expect(openE?.barre).toBeNull();

    // F major barre (133211): index barre at fret 1 spanning all 6 strings + 3 fingers = 4.
    const fBarre = chordVoicings('F', 'major', undefined, undefined, { common: false }).find(
      (v) => shape(v) === '0:1,1:3,2:3,3:2,4:1,5:1',
    );
    expect(fBarre?.fingers).toBe(4);
    expect(fBarre?.barre).toEqual({ fret: 1, fromString: 0, toString: 5 });
  });

  it('spans the barre between the outermost notes on the barred fret', () => {
    // A-shape C barre (x35553): index barre at fret 3, strings 1 and 5 → covers 1–5.
    const cBarre = chordVoicings('C', 'major').find((v) => shape(v) === '1:3,2:5,3:5,4:5,5:3');
    expect(cBarre?.barre).toEqual({ fret: 3, fromString: 1, toString: 5 });
  });
});

describe('chordVoicings — common curation', () => {
  it('keeps one shape per bass position + open/closed, and stays small', () => {
    const voicings = chordVoicings('C', 'major');
    const keys = voicings.map((v) => {
      const b = v.positions[0];
      return `${b.stringIndex}:${b.fret}:${v.positions.some((p) => p.fret === 0) ? 'o' : 'c'}`;
    });
    expect(new Set(keys).size).toBe(keys.length); // no duplicate grips
    expect(voicings.length).toBeLessThanOrEqual(16); // a handful, not hundreds
  });

  it('keeps the open and barre shapes that share a bass note (open C and the 3rd-fret barre)', () => {
    const voicings = chordVoicings('C', 'major');
    expect(hasShape(voicings, '1:3,2:2,3:0,4:1,5:0')).toBe(true); // open C  x32010
    expect(hasShape(voicings, '1:3,2:5,3:5,4:5,5:3')).toBe(true); // A-shape barre x35553
  });

  it('only shows root-in-bass shapes by default', () => {
    for (const v of chordVoicings('A', 'major')) expect(v.inversion).toBe(0);
  });

  it('reveals inversions when asked', () => {
    const withInv = chordVoicings('E', 'major', undefined, undefined, { includeInversions: true });
    expect(withInv.some((v) => v.inversion === 0)).toBe(true);
    expect(withInv.some((v) => v.inversion > 0)).toBe(true);
  });

  it('drastically trims the 8-string explosion', () => {
    const all = chordVoicings('E', 'minor7', EIGHT_STRING, undefined, {
      common: false,
      includeInversions: true,
    });
    const common = chordVoicings('E', 'minor7', EIGHT_STRING);
    expect(all.length).toBeGreaterThan(common.length * 3); // raw set is far larger
    expect(common.length).toBeLessThanOrEqual(12);
  });
});

describe('chordVoicings — concrete shapes', () => {
  it('finds the open E major shape (0 2 2 1 0 0)', () => {
    expect(hasShape(chordVoicings('E', 'major'), '0:0,1:2,2:2,3:1,4:0,5:0')).toBe(true);
  });

  it('finds the open C major shape (x 3 2 0 1 0) on strings 1–5', () => {
    expect(hasShape(chordVoicings('C', 'major'), '1:3,2:2,3:0,4:1,5:0')).toBe(true);
  });

  it('finds the open A minor shape (x 0 2 2 1 0)', () => {
    expect(hasShape(chordVoicings('A', 'minor'), '1:0,2:2,3:2,4:1,5:0')).toBe(true);
  });

  it('finds a drop-D D shape rooted on the D string (x x 0 2 3 2)', () => {
    expect(hasShape(chordVoicings('D', 'major', DROP_D), '2:0,3:2,4:3,5:2')).toBe(true);
  });
});

describe('chordVoicings — tunings', () => {
  it('adapts to a 7-string without leaving the chord', () => {
    const voicings = chordVoicings('E', 'minor7', SEVEN_STRING);
    const chordPcs = new Set(notesInChord('E', 'minor7').map((n) => n.pitchClass));
    expect(voicings.length).toBeGreaterThan(0);
    for (const v of voicings) expect(v.positions.every((p) => chordPcs.has(p.pitchClass))).toBe(true);
  });
});
