import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SELECTION,
  parseSelection,
  serializeSelection,
  type Selection,
} from './urlState';

const scaleSel = (over: Partial<Selection> = {}): Selection => ({
  ...DEFAULT_SELECTION,
  kind: 'scale',
  ...over,
});

describe('serializeSelection', () => {
  it('encodes a scale selection as key + scale', () => {
    expect(serializeSelection({ root: 'A', kind: 'scale', scale: 'major', chord: 'major' })).toBe(
      'key=A&scale=major',
    );
  });

  it('encodes a chord selection as key + chord', () => {
    expect(serializeSelection({ root: 'E', kind: 'chord', scale: 'major', chord: 'major7' })).toBe(
      'key=E&chord=major7',
    );
  });

  it('emits only the active kind, never a stray scale param', () => {
    const qs = serializeSelection({ root: 'G', kind: 'chord', scale: 'dorian', chord: 'minor7' });
    expect(qs).toContain('chord=minor7');
    expect(qs).not.toContain('scale=');
  });

  it('url-encodes a sharp root', () => {
    expect(serializeSelection({ root: 'C#', kind: 'scale', scale: 'major', chord: 'major' })).toBe(
      'key=C%23&scale=major',
    );
  });
});

describe('parseSelection', () => {
  it('parses a scale selection', () => {
    expect(parseSelection('key=A&scale=naturalMinor')).toEqual({
      root: 'A',
      kind: 'scale',
      scale: 'naturalMinor',
      chord: 'major',
    });
  });

  it('tolerates a leading "?"', () => {
    expect(parseSelection('?key=D&scale=dorian')).toEqual(scaleSel({ root: 'D', scale: 'dorian' }));
  });

  it('parses a chord selection', () => {
    expect(parseSelection('key=E&chord=major7')).toEqual({
      root: 'E',
      kind: 'chord',
      scale: 'major',
      chord: 'major7',
    });
  });

  it('decodes an encoded sharp root', () => {
    expect(parseSelection('key=C%23&scale=major')).toEqual(scaleSel({ root: 'C#' }));
  });

  it('falls back to defaults for an empty query', () => {
    expect(parseSelection('')).toEqual(DEFAULT_SELECTION);
    expect(parseSelection('?')).toEqual(DEFAULT_SELECTION);
  });

  it('falls back to the default root for an unknown root', () => {
    expect(parseSelection('key=H&scale=major')).toEqual(scaleSel({ root: DEFAULT_SELECTION.root }));
  });

  it('ignores an invalid scale type and uses defaults', () => {
    expect(parseSelection('key=A&scale=bogus')).toEqual({ ...DEFAULT_SELECTION, root: 'A' });
  });

  it('ignores an invalid chord type and uses defaults', () => {
    expect(parseSelection('key=A&chord=bogus')).toEqual({ ...DEFAULT_SELECTION, root: 'A' });
  });

  it('prefers scale over chord when both are present', () => {
    expect(parseSelection('key=A&scale=major&chord=minor7')).toEqual(
      scaleSel({ root: 'A', scale: 'major' }),
    );
  });

  it('falls through to the next valid kind when an earlier one is invalid', () => {
    expect(parseSelection('key=A&scale=bogus&chord=minor7')).toEqual({
      root: 'A',
      kind: 'chord',
      scale: 'major',
      chord: 'minor7',
    });
  });
});

describe('round-trips', () => {
  const cases: Selection[] = [
    { root: 'A', kind: 'scale', scale: 'major', chord: 'major' },
    { root: 'D', kind: 'scale', scale: 'dorian', chord: 'major' },
    { root: 'E', kind: 'chord', scale: 'major', chord: 'dominant7' },
    { root: 'F#', kind: 'chord', scale: 'major', chord: 'minor7' },
    { root: 'C#', kind: 'scale', scale: 'harmonicMinor', chord: 'major' },
  ];

  it.each(cases)('parse(serialize(x)) === x for %o', (sel) => {
    expect(parseSelection(serializeSelection(sel))).toEqual(sel);
  });

  it('serialize(parse(x)) is stable (idempotent) for a valid query', () => {
    const qs = 'key=G&chord=minor6';
    expect(serializeSelection(parseSelection(qs))).toBe(qs);
  });
});
