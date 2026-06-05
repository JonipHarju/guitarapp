import type { Midi } from '../theory/notes';

/**
 * Plays a single pitch. The one seam between the UI and sound generation:
 * components call `play` and never touch Web Audio directly, so the synth
 * implementation (oscillator now, sampled guitar later) can be swapped with no
 * component changes.
 */
export interface NotePlayer {
  play(midi: Midi, durationMs?: number): void;
}
