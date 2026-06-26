// URL as the source of truth for the current selection (DESIGN.md §3 & §7).
// Query params encode the picks — `?key=A&scale=major`, `?key=E&chord=major7`
// — so links are shareable and selections survive a reload. The parse/serialize
// pair is pure and exhaustively unit-tested; the `useUrlState` hook wires it to
// the History API. Invalid or missing params fall back to sensible defaults, so
// a hand-edited URL can never wedge the app.

import { useCallback, useEffect, useState } from 'react';
import { NOTE_NAMES_SHARP } from '../theory/notes';
import { SCALE_TYPES, type ScaleType } from '../theory/scales';
import { CHORD_TYPES, type ChordType } from '../theory/chords';

/** Whether the picked notes are a scale or a chord. */
export type Kind = 'scale' | 'chord';

/**
 * The full selection state mirrored to the URL. `scale` and `chord` are both
 * retained so toggling `kind` keeps each picker's last choice; only the one
 * matching `kind` is serialized.
 */
export interface Selection {
  root: string;
  kind: Kind;
  scale: ScaleType;
  chord: ChordType;
}

export const DEFAULT_SELECTION: Selection = {
  root: 'A',
  kind: 'scale',
  scale: 'major',
  chord: 'major',
};

const isRoot = (v: string | null): v is string =>
  v !== null && (NOTE_NAMES_SHARP as readonly string[]).includes(v);
const isScaleType = (v: string | null): v is ScaleType =>
  v !== null && (SCALE_TYPES as readonly string[]).includes(v);
const isChordType = (v: string | null): v is ChordType =>
  v !== null && (CHORD_TYPES as readonly string[]).includes(v);

/** Selection → query string (no leading `?`). Emits only the active kind. */
export function serializeSelection(sel: Selection): string {
  const params = new URLSearchParams();
  params.set('key', sel.root);
  if (sel.kind === 'scale') params.set('scale', sel.scale);
  else params.set('chord', sel.chord);
  return params.toString();
}

/**
 * Query string → selection, defaulting anything missing or invalid. Kind is
 * decided by the first present-and-valid type param, in the order scale → chord.
 */
export function parseSelection(search: string): Selection {
  const params = new URLSearchParams(search);
  const root = isRoot(params.get('key')) ? params.get('key')! : DEFAULT_SELECTION.root;

  const scale = params.get('scale');
  const chord = params.get('chord');

  if (isScaleType(scale)) return { ...DEFAULT_SELECTION, root, kind: 'scale', scale };
  if (isChordType(chord)) return { ...DEFAULT_SELECTION, root, kind: 'chord', chord };
  return { ...DEFAULT_SELECTION, root };
}

/**
 * Selection bound to the URL. Reads the current query on mount, writes updates
 * back via `history.replaceState` (replace, not push, so rapid picking doesn't
 * flood the back button), and re-reads on `popstate` (browser back/forward).
 */
export function useUrlState(): [Selection, (next: Selection) => void] {
  const [selection, setSelection] = useState<Selection>(() =>
    parseSelection(window.location.search),
  );

  const update = useCallback((next: Selection) => {
    setSelection(next);
    window.history.replaceState(null, '', `?${serializeSelection(next)}`);
  }, []);

  useEffect(() => {
    const onPop = () => setSelection(parseSelection(window.location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  return [selection, update];
}
