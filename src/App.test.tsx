// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { OscillatorPlayer } from './audio';

// The chord voicing stepper shows "<n> shapes" with no shape selected, and
// "<i> / <n>" once one is. App resets the selection back to "all shapes"
// whenever the available count could change (root / chord / mode / inversions /
// tuning) — CLAUDE.md flags this as the easy thing to get wrong. These tests
// drive that logic through the UI.

const stepperReadout = () => screen.getByText(/^(\d+ shapes|\d+ \/ \d+)$/);
const isShapeSelected = () => /\d+ \/ \d+/.test(stepperReadout().textContent ?? '');

async function enterChordModeAndSelectShape(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'chord' }));
  expect(isShapeSelected()).toBe(false); // starts on "all notes"
  await user.click(screen.getByRole('button', { name: 'Next voicing' }));
  expect(isShapeSelected()).toBe(true); // now on a concrete shape
}

describe('App — chord voicing stepper reset', () => {
  let user: ReturnType<typeof userEvent.setup>;
  beforeEach(() => {
    user = userEvent.setup();
    render(<App />);
  });

  it('steps into and around the voicing list', async () => {
    await enterChordModeAndSelectShape(user);
    expect(stepperReadout().textContent).toMatch(/^1 \/ \d+$/);
  });

  it('resets when the root changes', async () => {
    await enterChordModeAndSelectShape(user);
    await user.click(screen.getByRole('button', { name: 'C' }));
    expect(isShapeSelected()).toBe(false);
  });

  it('resets when the chord type changes', async () => {
    await enterChordModeAndSelectShape(user);
    await user.click(screen.getByRole('button', { name: 'minor 7' }));
    expect(isShapeSelected()).toBe(false);
  });

  it('resets when the voicing mode toggles to "all"', async () => {
    await enterChordModeAndSelectShape(user);
    await user.click(screen.getByRole('button', { name: 'all' }));
    expect(isShapeSelected()).toBe(false);
  });

  it('resets when inversions are toggled on', async () => {
    await enterChordModeAndSelectShape(user);
    await user.click(screen.getByRole('checkbox', { name: /inversions/i }));
    expect(isShapeSelected()).toBe(false);
  });

  it('resets when the tuning (string count) changes', async () => {
    await enterChordModeAndSelectShape(user);
    // The "7" button is in the Strings row.
    await user.click(screen.getByRole('button', { name: '7' }));
    expect(isShapeSelected()).toBe(false);
  });

  it('starts fresh (no shape) after leaving chord mode and returning', async () => {
    await enterChordModeAndSelectShape(user);
    await user.click(screen.getByRole('button', { name: 'scale' }));
    await user.click(screen.getByRole('button', { name: 'chord' }));
    expect(isShapeSelected()).toBe(false);
  });

  it('steps backward with ◀ and returns to "all notes"', async () => {
    await enterChordModeAndSelectShape(user); // on shape 1 / N
    await user.click(screen.getByRole('button', { name: 'Previous voicing' }));
    expect(isShapeSelected()).toBe(true); // ◀ wraps to the last shape, still selected
    await user.click(screen.getByRole('button', { name: 'All notes' }));
    expect(isShapeSelected()).toBe(false);
  });
});

describe('App — basic rendering', () => {
  it('shows the selected scale notes as cards (A major by default)', () => {
    render(<App />);
    const heading = screen.getByRole('heading', { name: /A major/i });
    expect(heading).toBeInTheDocument();
    // The fretboard renders with an accessible label.
    expect(screen.getByRole('img', { name: /fretboard/i })).toBeInTheDocument();
  });

  it('switches the note picker from scales to chords', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('button', { name: 'dorian' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'chord' }));
    expect(screen.getByRole('button', { name: 'diminished 7' })).toBeInTheDocument();
  });

  it('highlights a different scale when its button is clicked', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'dorian' }));
    expect(screen.getByRole('heading', { name: /A dorian/i })).toBeInTheDocument();
  });

  it('selects a position box, then clears it back to All', async () => {
    const user = userEvent.setup();
    render(<App />);
    const pos1 = screen.getByRole('button', { name: 'Position 1' });
    await user.click(pos1);
    expect(pos1).toHaveClass('bg-emerald-500'); // active styling = selected
    const all = screen.getByRole('button', { name: 'All' });
    await user.click(all);
    expect(all).toHaveClass('bg-emerald-500');
  });

  it('resets the tuning and retunes a single string via its dropdown', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Reset tuning' }));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: '38' } }); // low string -> D2
    expect((selects[0] as HTMLSelectElement).value).toBe('38');
  });
});

describe('App — click-to-play', () => {
  let playSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    // Replace the synth so no Web Audio is touched; we only assert the pitches.
    playSpy = vi.spyOn(OscillatorPlayer.prototype, 'play').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('plays the pitch under a clicked fretboard mark', async () => {
    const user = userEvent.setup();
    render(<App />);
    const board = screen.getByRole('img', { name: /fretboard/i });
    const mark = board.querySelector('g[class*="cursor-pointer"] text');
    await user.click(mark as Element);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(typeof playSpy.mock.calls[0][0]).toBe('number');
  });

  it('arpeggiates a scale: one ascending note per degree, 380ms apart', () => {
    vi.useFakeTimers();
    render(<App />); // A major by default
    fireEvent.click(screen.getByRole('button', { name: /Play scale/i }));
    vi.advanceTimersByTime(7 * 380);
    // Root anchored in C3..B3 (48 + pitch class), each later note the next one up.
    expect(playSpy.mock.calls.map((c: number[]) => c[0])).toEqual([57, 59, 61, 62, 64, 66, 68]);
  });

  it('strums a chord: its tones close together (25ms apart)', () => {
    vi.useFakeTimers();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'chord' })); // A major triad
    fireEvent.click(screen.getByRole('button', { name: /Play chord/i }));
    vi.advanceTimersByTime(3 * 25);
    expect(playSpy.mock.calls.map((c: number[]) => c[0])).toEqual([57, 61, 64]); // A C# E
  });
});
