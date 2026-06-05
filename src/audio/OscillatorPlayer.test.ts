// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OscillatorPlayer } from './OscillatorPlayer';

// A spying stand-in for Web Audio: records the oscillator(s) created, how many
// contexts were constructed, and the resume() calls — so we can assert the
// synth math and lifecycle without real audio.
function mockAudio() {
  const oscillators: { frequency: { value: number }; started: boolean; stopped: boolean }[] = [];
  let contexts = 0;
  let resumed = 0;
  let initialState = 'running';

  class MockAudioContext {
    state: string;
    currentTime = 0;
    destination = {};
    constructor() {
      contexts++;
      this.state = initialState;
    }
    resume() {
      resumed++;
      this.state = 'running';
      return Promise.resolve();
    }
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: { value: 0 },
        started: false,
        stopped: false,
        connect: () => ({ connect: () => {} }),
        start() {
          osc.started = true;
        },
        stop() {
          osc.stopped = true;
        },
      };
      oscillators.push(osc);
      return osc;
    }
    createGain() {
      return {
        gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
        connect: () => ({ connect: () => {} }),
      };
    }
  }

  return {
    MockAudioContext,
    oscillators,
    contexts: () => contexts,
    resumed: () => resumed,
    suspendNextContext: () => {
      initialState = 'suspended';
    },
  };
}

describe('OscillatorPlayer', () => {
  let audio: ReturnType<typeof mockAudio>;

  beforeEach(() => {
    audio = mockAudio();
    vi.stubGlobal('AudioContext', audio.MockAudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('converts MIDI to the right frequency (A4 = 440 Hz, A5 = 880 Hz)', () => {
    const player = new OscillatorPlayer();
    player.play(69);
    player.play(81);
    expect(audio.oscillators[0].frequency.value).toBeCloseTo(440);
    expect(audio.oscillators[1].frequency.value).toBeCloseTo(880);
  });

  it('starts and stops an oscillator for each note', () => {
    new OscillatorPlayer().play(60);
    expect(audio.oscillators).toHaveLength(1);
    expect(audio.oscillators[0].started).toBe(true);
    expect(audio.oscillators[0].stopped).toBe(true);
  });

  it('creates the AudioContext lazily and reuses it across notes', () => {
    const player = new OscillatorPlayer();
    expect(audio.contexts()).toBe(0); // nothing until the first play
    player.play(60);
    player.play(62);
    expect(audio.contexts()).toBe(1); // one shared context
  });

  it('resumes a context that starts suspended (autoplay policy)', () => {
    audio.suspendNextContext();
    new OscillatorPlayer().play(60);
    expect(audio.resumed()).toBe(1);
  });
});
