// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Fretboard } from './Fretboard';
import type { AnnotatedNote } from '../theory/notes';
import type { MappedPosition } from '../theory/fretboard';

const note = (name: string, isRoot = false): AnnotatedNote => ({
  pitchClass: 0,
  name,
  interval: 0,
  degree: 1,
  label: isRoot ? 'R' : '3',
  isRoot,
});

const at = (stringIndex: number, fret: number, name: string, midi = 60, isRoot = false): MappedPosition => ({
  stringIndex,
  fret,
  midi,
  pitchClass: midi % 12,
  note: note(name, isRoot),
});

describe('Fretboard', () => {
  it('exposes the tuning and fret count in its accessible label', () => {
    render(<Fretboard tuning={{ name: 'Standard', openStrings: [40, 45, 50, 55, 59, 64] }} fretCount={22} />);
    expect(screen.getByRole('img', { name: /Standard.*22 frets/i })).toBeInTheDocument();
  });

  it('draws low E (string 0) below the high strings — tab orientation', () => {
    // Same fret on the lowest and highest string; the lowest must sit further
    // down the SVG (larger y). This pins the rowOf inversion.
    render(<Fretboard positions={[at(0, 5, 'LO'), at(5, 5, 'HI')]} />);
    const lowY = Number(screen.getByText('LO').getAttribute('y'));
    const highY = Number(screen.getByText('HI').getAttribute('y'));
    expect(lowY).toBeGreaterThan(highY);
  });

  it('renders one mark per position with the note label', () => {
    render(<Fretboard positions={[at(0, 3, 'G'), at(2, 5, 'A')]} />);
    expect(screen.getByText('G')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('plays a note when its mark is clicked', async () => {
    const onPlayNote = vi.fn();
    render(<Fretboard positions={[at(0, 5, 'A', 45)]} onPlayNote={onPlayNote} />);
    await userEvent.click(screen.getByText('A'));
    expect(onPlayNote).toHaveBeenCalledWith(45);
  });

  it('does not wire a click handler when no player is supplied', async () => {
    render(<Fretboard positions={[at(0, 5, 'A', 45)]} />);
    // Just clicking shouldn't throw; nothing to assert beyond "no crash".
    await userEvent.click(screen.getByText('A'));
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('marks muted strings with × at the nut', () => {
    render(<Fretboard positions={[]} mutedStrings={[1, 2]} />);
    expect(screen.getAllByText('×')).toHaveLength(2);
  });

  it('draws a vertical barre line across the covered strings', () => {
    const { container } = render(
      <Fretboard positions={[at(1, 3, 'C')]} barres={[{ fret: 3, fromString: 1, toString: 5 }]} />,
    );
    const barre = container.querySelector('line[class~="stroke-neutral-100/30"]') as SVGLineElement;
    expect(barre).not.toBeNull();
    // A finger-bar is one vertical stroke (same x at both ends).
    expect(barre.getAttribute('x1')).toBe(barre.getAttribute('x2'));
    // ...spanning between the rows of the outermost barred strings.
    expect(barre.getAttribute('y1')).not.toBe(barre.getAttribute('y2'));
  });
});
