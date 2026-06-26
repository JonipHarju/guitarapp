// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useUrlState } from './urlState';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('useUrlState', () => {
  it('reads the initial selection from the URL', () => {
    window.history.replaceState(null, '', '/?key=E&chord=major7');
    const { result } = renderHook(() => useUrlState());
    expect(result.current[0]).toEqual({ root: 'E', kind: 'chord', scale: 'major', chord: 'major7' });
  });

  it('falls back to defaults when the URL has no params', () => {
    const { result } = renderHook(() => useUrlState());
    expect(result.current[0].root).toBe('A');
    expect(result.current[0].kind).toBe('scale');
  });

  it('writes updates back to the URL via the History API', () => {
    const { result } = renderHook(() => useUrlState());
    act(() => {
      result.current[1]({ root: 'C', kind: 'chord', scale: 'major', chord: 'minor' });
    });
    expect(result.current[0]).toEqual({ root: 'C', kind: 'chord', scale: 'major', chord: 'minor' });
    expect(window.location.search).toBe('?key=C&chord=minor');
  });

  it('re-reads the selection on browser back/forward (popstate)', () => {
    const { result } = renderHook(() => useUrlState());
    window.history.replaceState(null, '', '/?key=G&scale=dorian');
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current[0]).toEqual({ root: 'G', kind: 'scale', scale: 'dorian', chord: 'major' });
  });
});
