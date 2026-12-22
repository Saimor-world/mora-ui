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

const coreGet = jest.fn();
jest.mock('@/lib/api/http', () => ({ ...jest.requireActual('@/lib/api/http'), coreGet: (...a: unknown[]) => coreGet(...a) }));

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
  jest.clearAllMocks(); setDone.mockResolvedValue(true); coreGet.mockResolvedValue([]); useCarried.setState({ carried: [] });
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
  show(2);
  const trail = screen.getByTestId('case-trail');
  expect(within(trail).getAllByRole('listitem').map((x) => x.dataset.done ?? '')).toEqual(['true', '', '', '']);
  expect(within(trail).getByRole('button', { name: 'Einkaufen' })).toHaveAttribute('aria-current', 'step');
  fireEvent.click(screen.getByTestId('case-next'));
  expect(onPlanet).toHaveBeenCalledWith('dep-finanzen');
  // Weitergehen erledigt keine Aufgabe.
  expect(setDone).not.toHaveBeenCalled();
});

it('hakt mit einem Klick die echte Aufgabe ab und sagt, wenn das nicht klappt', async () => {
  setDone.mockResolvedValue(false);
  show(1);
  fireEvent.click(screen.getByTestId('world-backstube'));
  expect(screen.getByRole('heading', { name: '40 Portionen & Backplan' })).toHaveFocus();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Erledigt' })); });
  expect(setDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'morgenrot-task-nordbahnhof-kueche' }), true);
  expect(screen.getByRole('alert')).toHaveTextContent('nicht gespeichert');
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

describe('Welt der Küche', () => {
  const kitchen = (files: [string, string][]) => ({ ...planets[1], moons: files.map(([title, name], i) => ({ id: i ? `fol-x${i}` : 'fol-kueche', title, files: [{ id: `n${i}`, name }] })) }) as unknown as DemoPlanet;
  const world = (planet: DemoPlanet) => render(<QueryClientProvider client={new QueryClient()}><DemoRoom planet={planet} planets={planets} snapshot={snap()} onPlanet={onPlanet} onDoc={jest.fn()} onMail={onMail} onAll={onAll} /></QueryClientProvider>);
  const light = () => screen.getByTestId('room-mode').dataset.light;

  it('zeigt nur Orte, an denen wirklich etwas liegt', async () => {
    const { unmount } = world(planets[1]);
    expect(screen.getByTestId('world-backstube')).toBeInTheDocument();
    expect(screen.queryByTestId('world-vorrat')).toBeNull();
    expect(screen.queryByTestId('world-kuehlraum')).toBeNull();
    unmount();
    world(kitchen([['Rezepte', 'Zimtschnecken'], ['Bestand', 'Mehl und Zucker'], ['Hygiene', 'Wochenplan']]));
    expect(screen.getByTestId('world-vorrat')).toHaveTextContent('1 Unterlage');
    expect(screen.getByTestId('world-kuehlraum')).toHaveTextContent('1 Unterlage');
  });

  it('führt das Licht erst zur Aufgabe, dann zur Meldung, bei Kritischem sofort dorthin', async () => {
    const alarm = { id: 'i1', title: 'Türsensor am Kühlraum', severity: 'warning', status: 'open', department_id: 'dep-kueche' };
    coreGet.mockResolvedValue([alarm, null, { ...alarm, id: 'i2', status: 'resolved' }, { ...alarm, id: 'i3', department_id: 'dep-service' }]);
    const first = world(planets[1]);
    expect(await screen.findByTestId('world-kuehlraum')).toHaveTextContent('1 Meldung');
    expect(light()).toBe('backstube');
    first.unmount();
    tasks[1].status = 'done';
    const second = world(planets[1]);
    await screen.findByTestId('world-kuehlraum');
    expect(light()).toBe('kuehlraum');
    second.unmount();
    tasks[1].status = 'backlog'; coreGet.mockResolvedValue([{ ...alarm, severity: 'critical' }]);
    world(planets[1]);
    await screen.findByTestId('world-kuehlraum');
    expect(light()).toBe('kuehlraum');
  });

  it('betritt die Backstube: Blatt auf dem Tisch, Dinge anfassen, Schritt für Schritt hinaus', () => {
    world(planets[1]);
    fireEvent.click(screen.getByTestId('world-backstube'));
    expect(screen.getByTestId('world-paper')).toHaveTextContent('40 Portionen & Backplan');
    expect(screen.queryByTestId('world-sheet')).toBeNull();
    fireEvent.click(screen.getByTestId('paper-more'));
    expect(screen.getByTestId('world-sheet')).toHaveTextContent('Arbeitstisch');
    expect(screen.queryByTestId('world-paper')).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('world-paper')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('thing-raus'));
    expect(screen.getByTestId('world-backstube')).toHaveFocus();
  });

  it('sagt, wenn die Nachtwache nichts Lesbares liefert', async () => {
    coreGet.mockResolvedValue({ detail: 'kaputt' });
    world(kitchen([['Hygiene', 'Wochenplan']]));
    fireEvent.click(screen.getByTestId('world-kuehlraum'));
    expect(await screen.findByText('Meldungen der Nachtwache gerade nicht lesbar.')).toBeInTheDocument();
  });
});
