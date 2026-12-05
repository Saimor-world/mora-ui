import { renderHook } from '@testing-library/react';
import { usePalette } from '@/lib/mora/palette';

describe('usePalette', () => {
  beforeEach(() => { window.localStorage.clear(); window.history.replaceState(null, '', '/'); });
  it('defaults to Morgenlicht (3)', () => {
    const { result } = renderHook(() => usePalette());
    expect(result.current).toBe('3');
    expect(document.documentElement.dataset.palette).toBe('3');
  });
  it('?palette=1 still switches to Klare Nacht', () => {
    window.history.replaceState(null, '', '/?palette=1');
    const { result } = renderHook(() => usePalette());
    expect(result.current).toBe('1');
  });
});
