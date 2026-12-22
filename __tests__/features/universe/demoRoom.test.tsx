import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DemoRoom } from '@/features/universe/ui/DemoRoom';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { useCarried } from '@/lib/demo/caseTrail';

const setDone = jest.fn();
let tasks: Record<string, unknown>[] = [];
jest.mock('@/lib/lea/useWorld', () => ({ useWorld: () => ({ companyId: 'demo-morgenrot', tasks, finder: [] }) }));
jest.mock('@/lib/lea/useDayActions', () => ({ useDayActions: () => ({ setDone: (...a: unknown[]) => setDone(...a) }) }));

const place = (key: string, title: string) => ({ id: `dep-${key}`, title, jobRoles: [], glass: 'sage', moons: [{ id: `fol-${key}`, title: 'Alltag', files: [] }] }) as DemoPlanet;
const planets = [place('catering', 'Events & Catering'), place('kueche', 'Küche & Backstube'), place('einkauf', 'Einkauf & Rösterei'), place('finanzen', 'Buchhaltung & Kasse'), place('service', 'Service & Gastraum')];
const snap = (mail = 'ok', calendar = 'ok') => ({
  mail: { status: mail, items: [{ id: 'm1', subject: 'Catering für 40 Personen', from: 'Studio Nordbahnhof', snippet: 'Hallo' }] },
  calendar: { status: calendar, events: [] },
}) as unknown as TodaySnapshot;
const onPlanet = jest.fn(), onMail = jest.fn(), onAll = jest.fn();
const show = (i: number, snapshot = snap()) => render(<QueryClientProvider client={new QueryClient()}>
  <DemoRoom planet={planets[i]} planets={planets} snapshot={snapshot} onPlanet={onPlanet} onDoc={jest.fn()} onMail={onMail} onAll={onAll} />
</QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks(); setDone.mockResolvedValue(true); useCarried.setState({ carried: [] });
  // Wie in der echten Demo: Aufgaben kennen nur ihren Ordner, Post nur die verknüpfte Aufgabe.
  tasks = [
    { id: 'a', title: 'Angebot Studio Nordbahnhof', status: 'in_progress', folder_id: 'fol-catering', assignee: 'Jonas W.', source: { kind: 'mail', mail_id: 'm1' } },
    { id: 'morgenrot-task-nordbahnhof-kueche', title: '40 Portionen & Backplan', status: 'backlog', folder_id: 'fol-kueche' },
    { id: 'morgenrot-task-nordbahnhof-einkauf', title: '4 Kisten Hafermilch & 3 kg Filterkaffee', status: 'backlog', folder_id: 'fol-einkauf' },
    { id: 'd', title: 'Freigabe Rabatt Nordbahnhof', status: 'backlog', folder_id: 'fol-finanzen' },
    { id: 'e', title: 'Freigabe Kaffeelieferung', status: 'backlog', folder_id: 'fol-einkauf' },
  ];
});

it('führt den Auftrag durch vier Räume und zeigt den Stand der echten Aufgaben', () => {
  tasks[0].status = 'done';
  show(1);
  const trail = screen.getByTestId('case-trail');
  expect(within(trail).getAllByRole('listitem').map((x) => x.dataset.done ?? '')).toEqual(['true', '', '', '']);
  expect(within(trail).getByRole('button', { name: 'Vorbereiten' })).toHaveAttribute('aria-current', 'step');
  fireEvent.click(screen.getByTestId('case-next'));
  expect(onPlanet).toHaveBeenCalledWith('dep-einkauf');
  // Weitergehen erledigt keine Aufgabe.
  expect(setDone).not.toHaveBeenCalled();
});

it('hakt mit einem Klick die echte Aufgabe ab und sagt, wenn das nicht klappt', async () => {
  setDone.mockResolvedValue(false);
  show(1);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /40 Portionen/ })); });
  expect(setDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'morgenrot-task-nordbahnhof-kueche' }), true);
  expect(screen.getByText('nicht gespeichert')).toBeInTheDocument();
});

it('ordnet Post über die verknüpfte Aufgabe zu und lässt nicht zugeordnete nicht verschwinden', () => {
  const { unmount } = show(0);
  expect(screen.queryByText(/noch keinem Raum zugeordnet/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Ganz lesen' }));
  expect(onMail).toHaveBeenCalledWith('m1');
  unmount();
  delete tasks[0].source;
  show(4);
  expect(screen.getByText(/noch keinem Raum zugeordnet/)).toBeInTheDocument();
});

it('legt die Aufgabe an das passende Gefäß und nennt Füllstände Beispielwerte', async () => {
  show(2);
  expect(screen.getByText('Füllstände sind Beispielwerte')).toBeInTheDocument();
  const milk = screen.getByRole('heading', { name: 'Hafermilch' }).closest('li')!;
  await act(async () => { fireEvent.click(within(milk).getByRole('button', { name: 'Abhaken' })); });
  expect(setDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'morgenrot-task-nordbahnhof-einkauf' }), true);
});

it('zeigt immer nur eine Entscheidung, auch aus anderen Räumen', async () => {
  show(3);
  expect(screen.getByText('Entscheidung 1 von 2')).toBeInTheDocument();
  expect(screen.queryByText('Freigabe Kaffeelieferung')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Später' }));
  expect(screen.getByText('Kommt aus Einkauf & Rösterei')).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Freigeben' })); });
  expect(setDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'e' }), true);
});

it('sagt, wenn eine Quelle nicht lesbar ist, und erfindet keinen Vorgang', () => {
  tasks = [];
  const { unmount } = show(1, snap('error', 'error'));
  expect(screen.getAllByText('Kalender gerade nicht lesbar').length).toBeGreaterThan(0);
  expect(screen.queryByTestId('case-trail')).toBeNull();
  unmount();
  show(0, snap('error', 'error'));
  expect(screen.getByText('Post gerade nicht lesbar.')).toBeInTheDocument();
});

it('hält den Werkstatt-Text auf dem Gerät', () => {
  const { unmount } = show(1);
  fireEvent.click(screen.getByRole('button', { name: 'Werkstatt' }));
  fireEvent.change(screen.getByLabelText('Dein Werkstück'), { target: { value: 'Zimt, Mehl' } });
  unmount();
  show(1);
  fireEvent.click(screen.getByRole('button', { name: 'Werkstatt' }));
  expect(screen.getByLabelText('Dein Werkstück')).toHaveValue('Zimt, Mehl');
});
