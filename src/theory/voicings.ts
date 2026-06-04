// Chord voicings — practical, playable ways to grab a chord as a shape.
//
// Generation is *computed*, not from hardcoded shape tables (see the "computed,
// not hardcoded" ethos in CLAUDE.md): we slide a hand-sized fret window across
// the neck and, on each contiguous run of strings, take every chord-tone fret
// combination that fits the window and sounds all the chord's tones.
//
// Raw enumeration alone is useless — it yields hundreds of shapes, most of them
// unplayable. Two layers tame it:
//
//   1. Playability (hard filter). Each shape is fingered by a simple hand model
//      (open strings free; an index barre at the lowest fret is one finger).
//      Anything needing more than `maxFingers` (default 4) is dropped — that
//      removes the 5-and-6-independent-finger monstrosities.
//
//   2. Curation ("common" mode, the default). Guitarists don't think "every
//      combination"; they think "play this chord with its root on the 6th
//      string / 5th string / …". So we keep the single best shape per
//      root-in-bass position. That collapses the list to the handful of
//      canonical grips (it re-derives the CAGED shapes by computation) instead
//      of hundreds. Inversions (non-root bass) are off by default.
//
// Open strings only land in a window when base == 0, so open shapes stay near
// the nut and movable shapes up the neck come out closed — both fall out of the
// windowing for free. A voicing reuses `MappedPosition[]`, so the `Fretboard`
// renders one with no special handling.

import type { AnnotatedNote } from './notes';
import { midiToPitchClass } from './notes';
import type { MappedPosition, Tuning } from './fretboard';
import { DEFAULT_FRET_COUNT, pitchAt, STANDARD_TUNING } from './fretboard';
import { notesInChord, type ChordType } from './chords';

/** Widest reach a single voicing may span, in frets. 3 ⇒ a 4-fret hand window. */
export const MAX_FRET_SPAN = 3;

/** An index-finger barre: one finger laid across a string range at one fret. */
export interface Barre {
  fret: number;
  /** Lowest string the barre covers (inclusive). */
  fromString: number;
  /** Highest string the barre covers (inclusive). */
  toString: number;
}

export interface ChordVoicing {
  /** One position per played string, ordered low → high (contiguous strings). */
  positions: MappedPosition[];
  /** Lowest fret used (0 = open position). */
  baseFret: number;
  /** 0 = root in the bass, 1 = 1st inversion, 2 = 2nd, … (by the bass note). */
  inversion: number;
  /** Fingers the shape needs (an index barre at the lowest fret counts as one). */
  fingers: number;
  /** The index barre the shape relies on, or `null` if it needs none. */
  barre: Barre | null;
}

export interface VoicingOptions {
  /** Keep only the best shape per root-in-bass position (the canonical grips). */
  common?: boolean;
  /** Also include voicings whose bass note isn't the root (inversions). */
  includeInversions?: boolean;
  /** Reject shapes needing more than this many fingers. */
  maxFingers?: number;
}

/** Cartesian product of per-string fret choices: [[a],[b,c]] → [[a,b],[a,c]]. */
function product<T>(choices: T[][]): T[][] {
  return choices.reduce<T[][]>(
    (acc, options) => acc.flatMap((combo) => options.map((o) => [...combo, o])),
    [[]],
  );
}

const span = (v: ChordVoicing) =>
  Math.max(...v.positions.map((p) => p.fret)) - Math.min(...v.positions.map((p) => p.fret));

/**
 * Grouping key for curation. Bass position alone isn't enough: the open C shape
 * (x32010) and the A-shape C barre at the 3rd fret (x35553) both root C on the
 * A string at fret 3, yet they're two distinct canonical grips. What separates
 * them is open vs. closed — so an open-position and a closed shape on the same
 * bass note are kept as separate shapes.
 */
const groupKey = (v: ChordVoicing) => {
  const bass = v.positions[0];
  const open = v.positions.some((p) => p.fret === 0);
  return `${bass.stringIndex}:${bass.fret}:${open ? 'open' : 'closed'}`;
};

/**
 * How many fingers the shape needs. Open strings (fret 0) are free; an index
 * barre across the lowest fretted fret collapses every note there to one
 * finger, but only when no open string lies under the barre (a barre would fret
 * it). Deliberately a touch conservative — it never under-counts, so a shape it
 * calls playable really is.
 */
function fingering(positions: MappedPosition[]): { fingers: number; barre: Barre | null } {
  const fretted = positions.filter((p) => p.fret >= 1);
  if (fretted.length === 0) return { fingers: 0, barre: null };
  const hasOpen = positions.some((p) => p.fret === 0);
  const minFret = Math.min(...fretted.map((p) => p.fret));
  const atMin = fretted.filter((p) => p.fret === minFret);
  if (hasOpen || atMin.length < 2) return { fingers: fretted.length, barre: null };
  // The index finger lies under every string between the outermost notes here.
  const strings = atMin.map((p) => p.stringIndex);
  const barre: Barre = { fret: minFret, fromString: Math.min(...strings), toString: Math.max(...strings) };
  return { fingers: fretted.length - (atMin.length - 1), barre };
}

/**
 * Practical voicings of a chord across the neck (see the file header for the
 * method and the two filtering layers). Tuning-agnostic. Sorted nut → up.
 */
export function chordVoicings(
  root: string,
  chord: ChordType,
  tuning: Tuning = STANDARD_TUNING,
  fretCount: number = DEFAULT_FRET_COUNT,
  options: VoicingOptions = {},
): ChordVoicing[] {
  const { common = true, includeInversions = false, maxFingers = 4 } = options;

  const chordNotes = notesInChord(root, chord);
  const noteByPitchClass = new Map<number, AnnotatedNote>();
  for (const note of chordNotes) noteByPitchClass.set(note.pitchClass, note);
  const chordPitchClasses = new Set(noteByPitchClass.keys());
  const stringCount = tuning.openStrings.length;

  // Chord tones in pitch order, so the bass note's place in the stack names the
  // inversion (root = 0, third = 1, …).
  const stackOrder = [...chordNotes].sort((a, b) => a.interval - b.interval);
  const inversionOf = (bass: AnnotatedNote) =>
    stackOrder.findIndex((n) => n.pitchClass === bass.pitchClass);

  const positionAt = (stringIndex: number, fret: number): MappedPosition => {
    const midi = pitchAt(tuning, stringIndex, fret);
    const pitchClass = midiToPitchClass(midi);
    return { stringIndex, fret, midi, pitchClass, note: noteByPitchClass.get(pitchClass)! };
  };

  const seen = new Set<string>();
  let voicings: ChordVoicing[] = [];

  for (let base = 0; base <= fretCount; base++) {
    const hi = Math.min(base + MAX_FRET_SPAN, fretCount);

    // Chord-tone frets available on each string inside this window.
    const candidates: number[][] = [];
    for (let s = 0; s < stringCount; s++) {
      const frets: number[] = [];
      for (let fret = base; fret <= hi; fret++) {
        if (chordPitchClasses.has(midiToPitchClass(pitchAt(tuning, s, fret)))) frets.push(fret);
      }
      candidates.push(frets);
    }

    // Walk every contiguous run of strings that all have a candidate, and every
    // fret combination within it.
    for (let lowString = 0; lowString < stringCount; lowString++) {
      if (candidates[lowString].length === 0) continue;
      for (let highString = lowString; highString < stringCount; highString++) {
        if (candidates[highString].length === 0) break;

        const run = candidates.slice(lowString, highString + 1);
        for (const combo of product(run)) {
          // Need every chord tone sounding somewhere in the voicing.
          const covered = new Set(
            combo.map((fret, i) => midiToPitchClass(pitchAt(tuning, lowString + i, fret))),
          );
          if (covered.size !== chordPitchClasses.size) continue;

          const positions = combo.map((fret, i) => positionAt(lowString + i, fret));
          const key = positions.map((p) => `${p.stringIndex}:${p.fret}`).join(',');
          if (seen.has(key)) continue;
          seen.add(key);

          const { fingers, barre } = fingering(positions);
          if (fingers > maxFingers) continue; // playability filter

          voicings.push({
            positions,
            baseFret: Math.min(...positions.map((p) => p.fret)),
            inversion: inversionOf(positions[0].note),
            fingers,
            barre,
          });
        }
      }
    }
  }

  if (!includeInversions) voicings = voicings.filter((v) => v.inversion === 0);

  if (common) {
    // Best shape per group (see groupKey): fuller chords first (the canonical
    // grips), then easier (fewer fingers), then more compact.
    const byQuality = (a: ChordVoicing, b: ChordVoicing) =>
      b.positions.length - a.positions.length ||
      a.fingers - b.fingers ||
      span(a) - span(b) ||
      a.baseFret - b.baseFret;

    const taken = new Set<string>();
    voicings = [...voicings].sort(byQuality).filter((v) => {
      const key = groupKey(v);
      if (taken.has(key)) return false;
      taken.add(key);
      return true;
    });
  }

  voicings.sort(
    (a, b) =>
      a.baseFret - b.baseFret ||
      a.positions[0].stringIndex - b.positions[0].stringIndex ||
      a.positions.length - b.positions.length,
  );
  return voicings;
}
