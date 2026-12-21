import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { OrbWardrobe } from '@/features/settings/ui/OrbWardrobe';
import { DEFAULT_ORB_WARDROBE, loadOrbWardrobe, normalizeOrbWardrobe } from '@/lib/mora/orbWardrobe';

describe('Glaskugel-Garderobe', () => {
  beforeEach(() => window.localStorage.clear());

  it('normalises unknown or partial choices to the defaults', () => {
    expect(normalizeOrbWardrobe(null)).toEqual(DEFAULT_ORB_WARDROBE);
    expect(normalizeOrbWardrobe({ light: 'rose', ring: 'hat', companion: 7 })).toEqual({ ...DEFAULT_ORB_WARDROBE, light: 'rose' });
  });

  it('shows only the glass orb and saves a choice locally', () => {
    const { container } = render(<OrbWardrobe />);
    expect(container.querySelector('img[src^="/mora/pixel/"]')).toBeNull();
    expect(container.querySelector('img[src="/mora/jade-light.webp"]')).not.toBeNull();
    act(() => { fireEvent.click(screen.getByTestId('orbwd-ring-halo')); });
    expect(loadOrbWardrobe('me').ring).toBe('halo');
    expect(screen.getByTestId('orbwd-ring-halo')).toHaveAttribute('aria-pressed', 'true');
    act(() => { fireEvent.click(screen.getByTestId('orbwd-reset')); });
    expect(loadOrbWardrobe('me')).toEqual(DEFAULT_ORB_WARDROBE);
  });
});
