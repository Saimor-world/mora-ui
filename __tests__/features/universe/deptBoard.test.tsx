import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DeptBoard } from '@/features/universe/ui/DeptBoard';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';

const day = new Date(); const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let world: Record<string, unknown> = {};
jest.mock('@/lib/lea/useWorld', () => ({ useWorld: () => world }));
jest.mock('@/lib/lea/useDayActions', () => ({ isDemoOrLocalCompany: () => true, useDayActions: () => ({ setDone: jest.fn(), addTask: jest.fn() }) }));
jest.mock('@/lib/mora/useMindContext', () => ({ useMindContext: () => ({ now: new Date(), tasks: [], events: [], mails: [], docs: [], departments: [] }) }));

const folder = (id: string, title: string) => ({ id, title, files: [] });
const planet = (moons = [folder('f1', 'Entwürfe')]) => ({ id: 'design', title: 'Design', jobRoles: [], glass: 'sage', moons }) as unknown as DemoPlanet;
const finder = [
  { id: 'design', kind: 'department', name: 'Design', moons: [{ id: 'f1', name: 'Entwürfe', stars: [] }] },
  { id: 'recht', kind: 'department', name: 'Recht', moons: [{ id: 'f2', name: 'Verträge', stars: [] }] },
];
const snapshot = { calendar: { status: 'ok', events: [] }, mail: { status: 'ok', items: [
  { id: 'm1', department_id: 'design', subject: 'Rückfrage Logo', from: 'Kunde' }, { id: 'm2', subject: 'Privat' }] } } as unknown as TodaySnapshot;
const fn = { onRoom: jest.fn(), onDetails: jest.fn(), onDeck: jest.fn(), onMoon: jest.fn(), onPlace: jest.fn() };
const show = (over: Partial<React.ComponentProps<typeof DeptBoard>> = {}) => render(<QueryClientProvider client={new QueryClient()}>
  <DeptBoard planet={planet()} snapshot={snapshot} crew={[]} activeMoon={null} roomName="Studio" {...fn} {...over} />
</QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  world = { companyId: 'c1', finder, events: [], loading: false, tasks: [
    { id: 't1', title: 'Druck prüfen', status: 'backlog', folder_id: 'f1', due_date: iso(day) },
    { id: 't2', title: 'Vertrag lesen', status: 'backlog', folder_id: 'f2' }] };
});

it('zeigt nur, was in dieser Abteilung liegt, und nichts Persönliches', () => {
  show();
  expect(screen.getByTestId('thing-task:t1')).toHaveTextContent('Druck prüfen');
  expect(screen.getByTestId('thing-mail:m1')).toBeInTheDocument();
  expect(screen.queryByText(/Vertrag lesen|Privat/)).toBeNull();
  expect(screen.getByTestId('dept-line')).toHaveTextContent('1 heute fällig');
});

it('behält Ordner, Team, Raum und Details in Reichweite', () => {
  show({ planet: planet(Array.from({ length: 10 }, (_, i) => folder(`f${i + 1}`, `Ordner ${i + 1}`))), crew: Array.from({ length: 7 }, (_, i) => ({ id: `c${i}`, name: `Person ${i}` })) });
  const folders = screen.getByTestId('department-folder-map');
  fireEvent.click(within(folders).getByTestId('moon-f1'));
  expect(fn.onMoon).toHaveBeenCalledWith('f1', expect.anything());
  fireEvent.click(within(folders).getByRole('button', { name: '2 weitere' }));
  fireEvent.click(within(screen.getByTestId('dept-crew')).getByRole('button', { name: '2 weitere' }));
  fireEvent.click(screen.getByTestId('dept-open-deck'));
  expect(fn.onDeck).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByTestId('dept-room-enter')); fireEvent.click(screen.getByRole('button', { name: 'Details' }));
  expect(fn.onRoom).toHaveBeenCalledTimes(1); expect(fn.onDetails).toHaveBeenCalledTimes(1);
});

it('sagt ehrlich, wenn eine Quelle nicht lesbar ist, statt „nichts da“', () => {
  world = { ...world, calendarUnavailable: true, tasksUnavailable: true };
  show({ snapshot: null });
  expect(screen.getByText('Der Kalender ist gerade nicht lesbar.')).toBeInTheDocument();
  expect(screen.getByText('Die Post ist gerade nicht lesbar.')).toBeInTheDocument();
  expect(screen.getByTestId('dept-line')).toHaveTextContent('nicht vollständig lesbar');
  expect(screen.queryByText('Keine Termine heute.')).toBeNull();
});

it('hält die gewählte Sache fest, wenn man kurz woanders war', () => {
  const { unmount } = show();
  fireEvent.click(screen.getByTestId('thing-mail:m1'));
  unmount();
  show();
  expect(screen.getByTestId('thing-mail:m1')).toHaveAttribute('aria-pressed', 'true');
});
