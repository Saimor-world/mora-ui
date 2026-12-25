import { act, renderHook } from '@testing-library/react';
import { emitHubMood, moodForState, useHubMood } from '@/lib/mora/hubMood';
import { getMoraPresence, setMoraPresence } from '@/lib/universe/moraPresence';

describe('MÔRA · ein Zustand für Hologramm und Herz', () => {
  afterEach(() => act(() => setMoraPresence({ state: 'calm' })));
  test('Figur folgt dem einen Zustand', () => {
    const { result } = renderHook(() => useHubMood());
    expect(result.current).toBe('idle');
    act(() => setMoraPresence({ state: 'thinking' }));
    expect(result.current).toBe('thinking');
    act(() => setMoraPresence({ state: 'needs' }));
    expect(result.current).toBe('waiting');
  });
  test('alte Meldewege landen im selben Zustand', () => {
    act(() => emitHubMood('listening'));
    expect(getMoraPresence().state).toBe('listening');
    expect(moodForState('working')).toBe('speaking');
  });
});
