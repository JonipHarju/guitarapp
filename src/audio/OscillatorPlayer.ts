import type { Midi } from '../theory/notes';
import type { NotePlayer } from './NotePlayer';

/**
 * Simplest possible synth: one oscillator + gain envelope per note over a
 * single shared AudioContext. The context is created lazily on the first
 * `play` call — browser autoplay policy blocks audio until a user gesture.
 */
export class OscillatorPlayer implements NotePlayer {
  private ctx: AudioContext | null = null;

  play(midi: Midi, durationMs = 700): void {
    this.ctx ??= new AudioContext();
    const ctx = this.ctx;
    // The context can start (or get) suspended; resume on each gesture.
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const freq = 440 * 2 ** ((midi - 69) / 12);
    const dur = durationMs / 1000;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;

    // Quick attack, exponential decay — avoids the click of a hard on/off.
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.3, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }
}
