// Scale positions — the pentatonic "5 box" system.
//
// Unlike scales/chords (pure pitch-class math), a position is a *playing
// convention*: a hand-sized, memorised shape. We can't fully derive the shapes
// because of the B string — it's tuned a major 3rd above G, not a 4th, so every
// shape shifts up one fret on the top two strings. So the 5 shapes are encoded
// here (with that shift baked in) the way scale formulas are; everything else —
// where the box sits, which note is the root — is then computed.
//
// Standard tuning only (the B-string shift is tuning-specific).

import type { AnnotatedNote } from './notes';
import { midiToPitchClass, parseNoteName } from './notes';
import type { MappedPosition, Tuning } from './fretboard';
import { DEFAULT_FRET_COUNT, pitchAt, STANDARD_TUNING } from './fretboard';
import { notesInScale } from './scales';

export type PentatonicScale = 'minorPentatonic' | 'majorPentatonic';

export interface ScalePosition {
  /** 1-based box number. */
  index: number;
  name: string;
  positions: MappedPosition[];
}

/**
 * Per-box, per-string `[lowOffset, highOffset]` fret offsets from the anchor
 * (the relative-minor root on the low E string). String index 0 = low E.
 * Boxes connect — each string's high note is the next box's low note — and the
 * B string (index 4) carries the +1 shift from box 3 up.
 */
const MINOR_PENTATONIC_BOXES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]],
  [[3, 5], [2, 5], [2, 5], [2, 4], [3, 5], [3, 5]],
  [[5, 7], [5, 7], [5, 7], [4, 7], [5, 8], [5, 7]],
  [[7, 10], [7, 10], [7, 9], [7, 9], [8, 10], [7, 10]],
  [[10, 12], [10, 12], [9, 12], [9, 12], [10, 12], [10, 12]],
];

function mod12(n: number): number {
  return ((n % 12) + 12) % 12;
}

/**
 * The 5 pentatonic boxes for a key, as ready-to-render positions. Works for
 * both minor and major pentatonic: major pentatonic shares its relative
 * minor's boxes (same five notes), so we anchor the shapes on the relative
 * minor root and let root highlighting come from the annotated notes.
 */
export function pentatonicBoxes(
  root: string,
  scaleType: PentatonicScale,
  tuning: Tuning = STANDARD_TUNING,
  fretCount: number = DEFAULT_FRET_COUNT,
): ScalePosition[] {
  const notesByPitchClass = new Map<number, AnnotatedNote>();
  for (const note of notesInScale(root, scaleType)) notesByPitchClass.set(note.pitchClass, note);

  const rootPc = parseNoteName(root);
  const anchorPc = scaleType === 'majorPentatonic' ? mod12(rootPc - 3) : rootPc;
  const anchorFret = mod12(anchorPc - midiToPitchClass(tuning.openStrings[0]));

  return MINOR_PENTATONIC_BOXES.map((shape, boxIndex) => {
    const allOffsets = shape.flat();
    const minOffset = Math.min(...allOffsets);
    const maxOffset = Math.max(...allOffsets);

    // A box shape recurs every octave (12 frets). Include every occurrence that
    // fits entirely on the neck — so low keys get the octave-up copy and high
    // keys don't (where it would run past the last fret).
    const positions: MappedPosition[] = [];
    for (let k = -2; k <= 3; k++) {
      const base = anchorFret + 12 * k;
      if (base + minOffset < 0 || base + maxOffset > fretCount) continue;
      shape.forEach(([lowOffset, highOffset], stringIndex) => {
        for (const offset of [lowOffset, highOffset]) {
          const fret = base + offset;
          const midi = pitchAt(tuning, stringIndex, fret);
          const pitchClass = midiToPitchClass(midi);
          const note = notesByPitchClass.get(pitchClass);
          if (note) positions.push({ stringIndex, fret, midi, pitchClass, note });
        }
      });
    }
    return { index: boxIndex + 1, name: `Box ${boxIndex + 1}`, positions };
  });
}
