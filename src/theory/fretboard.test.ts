import { describe, expect, it } from 'vitest';
import {
  allPositions,
  DEFAULT_FRET_COUNT,
  standardTuning,
  STANDARD_TUNING,
  pitchAt,
  positionsForNotes,
} from './fretboard';
import { midiToSpn } from './notes';
import { notesInScale } from './scales';

describe('pitchAt (standard tuning)', () => {
  it('reads open strings low to high', () => {
    const open = STANDARD_TUNING.openStrings.map((_, s) => midiToSpn(pitchAt(STANDARD_TUNING, s, 0)));
    expect(open).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  });

  it('puts A2 at the 5th fret of the low E string', () => {
    expect(midiToSpn(pitchAt(STANDARD_TUNING, 0, 5))).toBe('A2');
  });
});

describe('standardTuning', () => {
  const names = (count: number) => standardTuning(count).openStrings.map((m) => midiToSpn(m));

  it('is plain EADGBE for 6 strings', () => {
    expect(names(6)).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
    expect(standardTuning(6).openStrings).toEqual(STANDARD_TUNING.openStrings);
  });

  it('adds a low B for the 7th string and F# for the 8th, keeping the top 6', () => {
    expect(names(7)).toEqual(['B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
    expect(names(8)).toEqual(['F#1', 'B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  });
});

describe('allPositions', () => {
  it('covers every string × (fretCount + 1) open-through-fretted spot', () => {
    const fretCount = 12;
    const positions = allPositions(STANDARD_TUNING, fretCount);
    expect(positions).toHaveLength(6 * (fretCount + 1)); // +1 for the open string
    expect(positions.every((p) => p.fret >= 0 && p.fret <= fretCount)).toBe(true);
    // Pitch class is consistent with the string's open pitch plus the fret.
    expect(positions.every((p) => p.pitchClass === (STANDARD_TUNING.openStrings[p.stringIndex] + p.fret) % 12)).toBe(true);
  });
});

describe('positionsForNotes', () => {
  it('maps every open string of an Em pentatonic to a highlighted root/note', () => {
    const notes = notesInScale('E', 'minorPentatonic'); // E G A B D
    const mapped = positionsForNotes(notes, STANDARD_TUNING, DEFAULT_FRET_COUNT);

    // Open low E (string 0, fret 0) should match, tagged as the root.
    const openLowE = mapped.find((p) => p.stringIndex === 0 && p.fret === 0);
    expect(openLowE?.note.isRoot).toBe(true);

    // Every mapped position's pitch class is one of the scale's notes.
    const scalePcs = new Set(notes.map((n) => n.pitchClass));
    expect(mapped.every((p) => scalePcs.has(p.pitchClass))).toBe(true);
  });

  it('finds the same note in multiple places', () => {
    const notes = notesInScale('C', 'major');
    const mapped = positionsForNotes(notes, STANDARD_TUNING, DEFAULT_FRET_COUNT);
    const middleCs = mapped.filter((p) => p.note.name === 'C' && midiToSpn(p.midi) === 'C4');
    expect(middleCs.length).toBeGreaterThan(1); // C4 is reachable on more than one string
  });
});
