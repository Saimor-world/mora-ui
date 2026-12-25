import React from 'react';
import { act, fireEvent, render as mount, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DemoRoom } from '@/features/universe/ui/DemoRoom';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { useCarried } from '@/lib/demo/caseTrail';

// Die Abteilung öffnet mit der Arbeit; diese Tests prüfen den Raum daneben.
const render = (ui: React.ReactElement) => { const out = mount(ui), go = screen.queryByRole('button', { name: 'Raum' }); if (go) fireEvent.click(go); return out; };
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
const onPlanet = jest.fn(), onMail = jest.fn();
const show = (i: number, snapshot = snap()) => render(<QueryClientProvider client={new QueryClient()}>
  <DemoRoom planet={planets[i]} planets={planets} snapshot={snapshot} onPlanet={onPlanet} onDoc={jest.fn()} onMail={onMail} />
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
  fireEvent.click(screen.getByTestId('paper-more'));
  expect(screen.queryByText(/noch keinem Raum zugeordnet/)).toBeNull();
  fireEvent.click(screen.getByTestId('card-mail-m1'));
  expect(screen.getByTestId('desk-card')).toHaveTextContent('Studio Nordbahnhof');
  fireEvent.click(screen.getByRole('button', { name: 'Lesen' }));
  expect(onMail).toHaveBeenCalledWith('m1');
  unmount();
  delete tasks[0].source;
  show(4);
  fireEvent.click(screen.getByTestId('world-paper').querySelector('button')!);
  expect(onMail).toHaveBeenCalledTimes(2);
});

it('legt Freigaben aus allen Räumen auf den Tisch der Buchhaltung', async () => {
  show(3);
  expect(screen.getByTestId('world-paper')).toHaveTextContent('Freigabe Rabatt Nordbahnhof');
  fireEvent.click(screen.getByTestId('paper-more'));
  fireEvent.click(screen.getByTestId('card-e'));
  expect(screen.getByTestId('desk-card')).toHaveTextContent('Einkauf & Rösterei');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Freigeben' })); });
  expect(setDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'e' }), true);
});

it('legt oben auf den Tisch, was heute fällig ist, erst danach den laufenden Auftrag', () => {
  const now = new Date(), date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  tasks[4] = { ...tasks[4], due_date: date };
  show(3);
  expect(screen.getByTestId('world-paper').querySelector('h3')).toHaveTextContent('Freigabe Kaffeelieferung');
  expect(screen.getByTestId('mora-says')).toHaveTextContent('Zwei Sachen warten, eine für heute.');
});

it('hat auch für eine unbekannte Abteilung einen Raum mit denselben vier Dingen', () => {
  tasks = [{ id: 'x', title: 'Entwurf schicken', status: 'backlog', folder_id: 'fol-design' }];
  const studio = place('design', 'Gestaltung');
  const onLeave = jest.fn();
  render(<QueryClientProvider client={new QueryClient()}><DemoRoom planet={studio} planets={[studio]} snapshot={snap()} onPlanet={onPlanet} onDoc={jest.fn()} onMail={onMail} onLeave={onLeave} /></QueryClientProvider>);
  expect(screen.getByTestId('world-paper')).toHaveTextContent('Entwurf schicken');
  expect(screen.getByTestId('inside-backstube').querySelector('img')).toHaveAttribute('src', expect.stringContaining('ort-team'));
  expect(screen.getByTestId('mora-says')).toHaveTextContent('Eine Sache wartet.');
  fireEvent.click(screen.getByTestId('thing-raus'));
  expect(onLeave).toHaveBeenCalled();
});

it('sagt, wenn eine Quelle nicht lesbar ist, und erfindet keinen Vorgang', () => {
  tasks = [];
  const { unmount } = show(1, snap('error', 'error'));
  expect(screen.getByTestId('mora-says')).toHaveTextContent('Kalender gerade nicht lesbar');
  expect(screen.queryByTestId('case-trail')).toBeNull();
  unmount();
  show(0, snap('error', 'error'));
  expect(screen.getByTestId('mora-says')).toHaveTextContent('Post gerade nicht lesbar.');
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

it('zeigt in Werkstatt und Gedächtnis jedes Dokument einmal und ohne Formatzeichen', async () => {
  const file = (id: string, name: string) => ({ id, name });
  const catering = { ...planets[0], moons: [
    { id: 'fol-catering', title: 'Alltag', files: [file('n1', 'Notiz'), file('n2', 'Notiz'), file('n3', 'Pakete')] },
    { id: 'fol-archiv', title: 'Archiv', files: [file('n4', 'Pakete')] },
  ] } as unknown as DemoPlanet;
  coreGet.mockImplementation(async (url: string) => (/n\d/.test(url) ? { id: 'n1', content: '# Pakete\n\n- **Morgenlicht:** 16,50 €' } : []));
  render(<QueryClientProvider client={new QueryClient()}><DemoRoom planet={catering} planets={[catering, ...planets.slice(1)]} snapshot={snap()} onPlanet={onPlanet} onDoc={jest.fn()} onMail={onMail} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Werkstatt' }));
  // Gleicher Name in einem anderen Ordner ist ein anderes Dokument und bleibt.
  expect(screen.getAllByRole('button', { name: 'Notiz' })).toHaveLength(1);
  expect(screen.getAllByRole('button', { name: 'Pakete' })).toHaveLength(2);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Notiz' })); });
  expect(screen.getByLabelText('Dein Werkstück')).toHaveValue('Pakete\n\n• Morgenlicht: 16,50 €');
  fireEvent.click(screen.getByRole('button', { name: 'Gedächtnis' }));
  expect(screen.getAllByRole('button', { name: 'Notiz' })).toHaveLength(1);
  expect(await screen.findByText(/• Morgenlicht: 16,50 €/)).toBeInTheDocument();
});

describe('Welt der Küche', () => {
  const kitchen = (files: [string, string][]) => ({ ...planets[1], moons: files.map(([title, name], i) => ({ id: i ? `fol-x${i}` : 'fol-kueche', title, files: [{ id: `n${i}`, name }] })) }) as unknown as DemoPlanet;
  const world = (planet: DemoPlanet) => render(<QueryClientProvider client={new QueryClient()}><DemoRoom planet={planet} planets={planets} snapshot={snap()} onPlanet={onPlanet} onDoc={jest.fn()} onMail={onMail} /></QueryClientProvider>);
  const light = () => screen.getByTestId('room-mode').dataset.light;

  it('zeigt nur Orte, an denen wirklich etwas liegt', async () => {
    const { unmount } = world(planets[1]);
    expect(screen.getByTestId('world-backstube')).toBeInTheDocument();
    expect(screen.queryByTestId('world-vorrat')).toBeNull();
    expect(screen.queryByTestId('world-kuehlraum')).toBeNull();
    unmount();
    const files = kitchen([['Rezepte', 'Zimtschnecken'], ['Bestand', 'Mehl und Zucker'], ['Hygiene', 'Wochenplan']]);
    files.moons[2].files.push({ ...files.moons[2].files[0], id: 'doppelt' });
    world(files);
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
    expect(screen.getByTestId('desk-card')).toHaveTextContent('40 Portionen & Backplan');
    expect(screen.queryByTestId('world-paper')).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('world-paper')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('thing-raus'));
    expect(screen.getByTestId('world-backstube')).toHaveFocus();
  });

  it('zeigt vor dem ersten Klick, was ansteht, und klappt am Tisch Karten auf', () => {
    tasks.push({ id: 'zimt', title: 'Zimtschnecken vorbereiten', status: 'backlog', folder_id: 'fol-kueche' });
    world(kitchen([['Rezepte', 'Zimtschnecken: Rezept'], ['Rezepte', 'Brotteig']]));
    fireEvent.click(screen.getByTestId('world-backstube'));
    expect(screen.getByTestId('thing-brot')).toHaveTextContent('Zimtschnecken: Rezept');
    expect(screen.getByTestId('world-paper')).toHaveTextContent('Zimtschnecken vorbereiten');
    fireEvent.click(screen.getByTestId('paper-more'));
    expect(screen.queryByTestId('world-sheet')).toBeNull();
    fireEvent.click(screen.getByTestId('card-zimt'));
    expect(screen.getByTestId('desk-card')).toHaveTextContent('Zimtschnecken vorbereiten');
    fireEvent.click(screen.getByTestId('card-unterlagen'));
    expect(within(screen.getByTestId('desk-card')).getByRole('button', { name: /Brotteig/ })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('desk-back'));
    expect(screen.getByTestId('world-paper')).toBeInTheDocument();
  });

  it('zeigt am Ofen Termine ohne Abteilung nur, wenn der Raum im Titel steht', () => {
    const now = new Date(), date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const s = snap(); s.calendar.events = [{ id: 'x', title: 'Frühschicht Gastraum & Backstube', date, time: '07:00' }, { id: 'y', title: 'Schicht Tarek B.', date }, { id: 'z', title: 'Backstube putzen', date, department_id: 'dep-service' }] as never;
    show(1, s);
    fireEvent.click(screen.getByTestId('world-backstube'));
    fireEvent.click(screen.getByTestId('thing-ofen'));
    expect(screen.getByTestId('world-sheet')).toHaveTextContent('Frühschicht Gastraum & Backstube');
    expect(screen.getByTestId('world-sheet')).not.toHaveTextContent(/Tarek|putzen/);
  });

  it('sagt, wenn die Nachtwache nichts Lesbares liefert', async () => {
    coreGet.mockResolvedValue({ detail: 'kaputt' });
    world(kitchen([['Hygiene', 'Wochenplan']]));
    fireEvent.click(screen.getByTestId('world-kuehlraum'));
    expect(await screen.findByText('Meldungen der Nachtwache gerade nicht lesbar.')).toBeInTheDocument();
  });
});

it('öffnet mit der Arbeit der Abteilung und zeigt zur Aufgabe die Mail, aus der sie entstand', async () => {
  mount(<QueryClientProvider client={new QueryClient()}><DemoRoom planet={planets[0]} planets={planets} snapshot={snap()} onPlanet={onPlanet} onDoc={jest.fn()} onMail={onMail} /></QueryClientProvider>);
  expect(screen.getByRole('button', { name: 'Arbeit' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByTestId('board')).toBeInTheDocument();
  expect(screen.queryByTestId('world-paper')).toBeNull();
});
