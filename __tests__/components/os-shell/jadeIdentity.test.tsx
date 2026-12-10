import React from 'react';
import { render, renderHook, screen } from '@testing-library/react';
import { JadeMora, JadeMoraMark, JADE_MORA_SRC } from '@/components/world/JadeMora';
import { useDockVariant } from '@/lib/mora/dockVariant';

describe('canonical OS appearance', () => {
  afterEach(() => {
    localStorage.removeItem('mora.dock2');
    window.history.replaceState(null, '', '/');
    delete document.documentElement.dataset.dock;
  });

  it('uses the same asset in the bridge and compact mark while preserving active state', () => {
    const { container } = render(<><JadeMora size={130} /><JadeMoraMark size={34} active /></>);
    expect(Array.from(container.querySelectorAll('img')).map(img => img.getAttribute('src'))).toEqual([JADE_MORA_SRC, JADE_MORA_SRC]);
    expect(JADE_MORA_SRC).toBe('/mora/jade-light.webp');
    expect(screen.getByTestId('mora-mark')).toHaveAttribute('data-active', 'true');
  });

  it('defaults to Cockpit C even when the browser remembers an old variant', () => {
    localStorage.setItem('mora.dock2', 'a');
    window.history.replaceState(null, '', '/os#home');
    const { result } = renderHook(() => useDockVariant());
    expect(result.current).toBe('c');
    expect(document.documentElement.dataset.dock).toBe('c');
  });

  it('allows explicit comparison without carrying it into another visit', () => {
    window.history.replaceState(null, '', '/os?dock=b#home');
    const first = renderHook(() => useDockVariant());
    expect(first.result.current).toBe('b');
    first.unmount();
    expect(localStorage.getItem('mora.dock2')).toBeNull();
    window.history.replaceState(null, '', '/os#today');
    const second = renderHook(() => useDockVariant());
    expect(second.result.current).toBe('c');
  });
});
