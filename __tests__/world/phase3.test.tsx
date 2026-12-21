import React from 'react';
import { render } from '@testing-library/react';
import { canPreviewRole, visiblePlanetIds } from '@/components/os-shell/RolePreview';
import { layoutOrbits, placeOnOrbit } from '@/lib/universe/worldOrbits';

// Beispiel-Daten, keine echten Kundinnen.


describe('Rollen-Vorschau', () => {
  const planets = [{ id: 'd1', kind: 'department' }, { id: 'd2', kind: 'department' }, { id: 'tasks', kind: 'tasks' }];
  it('Inhaberin sieht alles', () => expect(visiblePlanetIds('owner', planets, null, 'tasks')).toBeNull());
  it('Abteilung/Mitglied: aktive (sonst erste) Abteilung + Aufgaben', () => {
    expect([...visiblePlanetIds('member', planets, null, 'tasks')!]).toEqual(['d1', 'tasks']);
    expect([...visiblePlanetIds('department', planets, 'd2', 'tasks')!]).toEqual(['d2', 'tasks']);
  });
  it('nur Inhaber-Rollen dürfen umschalten', () => {
    expect(canPreviewRole('Owner')).toBe(true);
    expect(canPreviewRole('member')).toBe(false);
    expect(canPreviewRole('')).toBe(false);
  });
});
