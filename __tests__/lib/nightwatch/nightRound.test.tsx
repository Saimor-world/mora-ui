import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NightRound } from '@/components/nightwatch/NightRound';
import { whatIsLeft, whatIsNext } from '@/components/nightwatch/answers';
import type { BoardView } from '@/features/board/groups';
import { useThingSheet } from '@/features/board/ThingSheet';
import type { Thing } from '@/lib/links/links';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

const thing = (key: string, title: string, over: Partial<Thing> = {}) => ({ key, kind: key.split(':')[0], id: key.split(':')[1], title, places: [], ...over }) as Thing;
const door = thing('incident:n1', 'Kühlung: Tür offen', { places: ['d0'] });
const board = (over: object = {}) => ({ needs: [], due: [], events: [], later: [], counts: { open: 0 }, ...over }) as unknown as BoardView;
let view = board(), world: Record<string, unknown> = {}, snapshot: unknown = null;
jest.mock('@/features/board/Board', () => ({ useBoardView: () => ({ view, past: () => false }) }));
jest.mock('@/lib/lea/useWorld', () => ({ useWorld: () => world }));
jest.mock('@/lib/mora/useMindContext', () => ({ useMindContext: () => ({}) }));
jest.mock('@/lib/os/useScopedToday', () => ({ useScopedToday: () => ({ snapshot }) }));
jest.mock('@/lib/links/useLinks', () => ({ useLinks: () => ({ get: (k: string) => (k === door.key ? door : undefined), placeName: (id: string) => ({ d0: 'Küche', d4: 'Catering' })[id] ?? '' }) }));

const ok = { mail: { status: 'ok' }, calendar: { status: 'ok' } };
const show = (over: Partial<React.ComponentProps<typeof NightRound>> = {}) => {
  const p = { incidents: [], loading: false, critical: false, onClose: jest.fn(), navigate: jest.fn(), ...over };
  render(<NightRound {...p} />); return p;
};
beforeEach(() => { view = board(); world = { loading: false }; snapshot = ok; useThingSheet.getState().close(); useOsShellStore.setState({ moraDraft: null, moraOpen: false }); });

it('nennt eine offene Meldung und öffnet sie mit einem Klick', () => {
  const p = show({ incidents: [{ id: 'n1', title: 'Kühlung: Tür offen', summary: 'Seit 05:40 Uhr offen.', severity: 'warning', status: 'open' }] });
  fireEvent.click(screen.getByRole('button', { name: /Kühlung: Tür offen/ }));
  expect(p.onClose).toHaveBeenCalled();
  expect(useThingSheet.getState().trail).toEqual(['incident:n1']);
});

it('behauptet ohne Stand nie eine ruhige Nacht', () => {
  show({ incidents: null });
  expect(screen.getByTestId('nightwatch-says')).toHaveTextContent('keinen Stand geliefert');
  expect(screen.getByTestId('nightwatch-says')).not.toHaveTextContent('ruhig');
});

it('fragt MÔRA nur als Entwurf und nur, wenn etwas offen ist', () => {
  const p = show({ incidents: [{ id: 'x', title: 'Server langsam', status: 'open' }] });
  fireEvent.click(screen.getByRole('button', { name: 'Was soll ich zuerst prüfen?' }));
  expect(useOsShellStore.getState()).toMatchObject({ moraOpen: true, moraDraft: expect.stringContaining('Server langsam') });
  expect(p.onClose).toHaveBeenCalled();
});

it('zeigt offene Arbeit mit Abteilung und führt bei mehr als vier nach Heute', () => {
  view = board({ due: ['a', 'b', 'c', 'd', 'e'].map((id) => thing(`task:${id}`, `Sache ${id}`, { places: ['d4'] })) });
  const p = show();
  fireEvent.click(screen.getByRole('button', { name: 'Was liegt noch?' }));
  const says = screen.getByTestId('nightwatch-says');
  expect(says).toHaveTextContent('5 Sachen liegen noch.');
  expect(within(says).getAllByRole('listitem')).toHaveLength(4);
  expect(within(says).getAllByText('Catering')).toHaveLength(4);
  fireEvent.click(within(says).getByRole('button', { name: /Alle 5 in/ }));
  expect(p.navigate).toHaveBeenCalledWith('today');
});

it('schließt mit Escape, das Lagebild gibt es nur auf Wunsch', () => {
  const p = show();
  expect(screen.queryByRole('button', { name: 'Lagebild öffnen' })).toBeNull();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(p.onClose).toHaveBeenCalledTimes(1);
});

it('sagt bei unlesbaren Quellen, was fehlt, statt „nichts“', () => {
  expect(whatIsLeft(board(), false, true).says).toBe('Ich kann die Aufgaben gerade nicht vollständig lesen.');
  expect(whatIsLeft(board({ needs: [thing('mail:m', 'Post')] }), true, false)).toMatchObject({ items: [], says: expect.stringContaining('die Post') });
  expect(whatIsLeft(board(), true, true).says).toBe('Nichts. Alles ist erledigt.');
  expect(whatIsLeft(board({ counts: { open: 1 } }), true, true).says).toContain('1 offene Aufgabe hat noch Zeit');
  expect(whatIsNext(board(), () => false, false).says).toContain('nicht lesen');
  const e = [thing('event:1', 'Früh'), thing('event:2', 'Spät')];
  expect(whatIsNext(board({ events: e }), (x) => x.id === '1', true)).toEqual({ says: 'Heute kommt noch ein Termin.', items: [e[1]] });
});
