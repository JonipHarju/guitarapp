import { describe, expect, it } from 'vitest';
import { notesInScale } from './scales';
import { notesInChord } from './chords';

describe('notesInScale', () => {
  it('spells A natural minor', () => {
    const names = notesInScale('A', 'naturalMinor').map((n) => n.name);
    expect(names).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  });

  it('spells C major with no accidentals', () => {
    const names = notesInScale('C', 'major').map((n) => n.name);
    expect(names).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  });

  it('returns 5 notes for a pentatonic', () => {
    expect(notesInScale('E', 'minorPentatonic')).toHaveLength(5);
  });
});

describe('notesInChord', () => {
  it('spells an E major triad', () => {
    const names = notesInChord('E', 'major').map((n) => n.name);
    expect(names).toEqual(['E', 'G#', 'B']);
  });

  it('spells a G dominant 7', () => {
    const names = notesInChord('G', 'dominant7').map((n) => n.name);
    expect(names).toEqual(['G', 'B', 'D', 'F']);
  });
});
