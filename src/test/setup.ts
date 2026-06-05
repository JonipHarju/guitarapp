// Shared test setup, loaded by Vitest before every test file (see vite.config.ts).

// jest-dom matchers (`toBeInTheDocument`, `toHaveClass`, …) for component tests.
import '@testing-library/jest-dom/vitest';

// The app lazily constructs an OscillatorPlayer (Web Audio) on the first note
// click. jsdom has no Web Audio, so stub a no-op AudioContext: component tests
// can exercise click-to-play wiring without a real synth.
class StubAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  resume() {
    return Promise.resolve();
  }
  createOscillator() {
    return {
      type: 'sine',
      frequency: { value: 0 },
      connect: () => ({ connect: () => {} }),
      start: () => {},
      stop: () => {},
    };
  }
  createGain() {
    return {
      gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      connect: () => ({ connect: () => {} }),
    };
  }
}

// Only define it where a DOM (jsdom) exists; the pure-theory Node tests don't
// touch audio and shouldn't gain a fake global.
if (typeof globalThis.window !== 'undefined' && !('AudioContext' in globalThis)) {
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = StubAudioContext;
}
