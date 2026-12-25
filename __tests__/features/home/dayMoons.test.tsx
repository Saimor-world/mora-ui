import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PlanetSystem } from '@/features/home/cockpit/Scene';
import { dayMoonsFor, planetDayActivity } from '@/lib/universe/dayMoons';
import { demoTodaySnapshot } from '@/lib/demo/morgenrot/demoToday';

const planets = [{ id: 'd-theke', title: 'Theke', moons: [] }, { id: 'd-einkauf', title: 'Einkauf', moons: [] }] as never;

describe('Monde = Tagesdinge der Abteilung', () => {
  it('jede Abteilung mit Tagesdingen bekommt Monde', () => {
    const m = dayMoonsFor(demoTodaySnapshot('demo-morgenrot', 'u', 't'));
    expect(m.get('d-theke')?.length).toBeGreaterThan(0);
    expect([...m.values()].every((l) => l.length <= 4)).toBe(true);
  });

  it('Mond klappt auf, Aufgabe lässt sich abhaken', async () => {
    const onTaskDone = jest.fn().mockResolvedValue(true);
    const moons = new Map([['d-theke', [{ id: 't-1', kind: 'task' as const, title: 'Milch bestellen', taskId: '1' }]]]);
    render(<PlanetSystem planets={planets} attention={new Set()} company="Café" compact moons={moons} onTaskDone={onTaskDone} onOpen={() => {}} />);
    fireEvent.click(screen.getByTestId('day-moon-t-1'));
    expect(screen.getByTestId('day-moon-card-t-1')).toHaveTextContent('Milch bestellen');
    fireEvent.click(screen.getByTestId('day-moon-done-t-1'));
    fireEvent.click(screen.getByTestId('day-moon-done-t-1'));
    expect(onTaskDone).toHaveBeenCalledTimes(1);
    expect(onTaskDone).toHaveBeenCalledWith('1');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Erledigt' })).toHaveAttribute('aria-pressed', 'true'));
  });
});

it('leaves a refused change open and accepts a confirmed retry', async () => {
  const save = jest.fn().mockRejectedValueOnce(new Error('abgelehnt')).mockResolvedValueOnce(true);
  const moons = new Map([['d-theke', [{ id: 't-1', kind: 'task' as const, title: 'Eintrag Mira', taskId: '1' }]]]);
  render(<PlanetSystem planets={planets} attention={new Set()} company="Test" compact moons={moons} onTaskDone={save} onOpen={() => {}} />);
  fireEvent.click(screen.getByTestId('day-moon-t-1'));
  const button = screen.getByRole('button', { name: 'Erledigt' });
  fireEvent.click(button);
  expect(await screen.findByRole('alert')).toHaveTextContent('Änderung nicht bestätigt');
  expect(button).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(button);
  await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
  expect(screen.queryByRole('alert')).toBeNull();
});


it('projects only readable, explicitly attributed open objects in priority order', () => {
  const snapshot = demoTodaySnapshot('demo-morgenrot', 'u', 't');
  const due = snapshot.tasks.due_today[0];
  snapshot.tasks.overdue = [{ ...due, id: 'late', status: 'backlog', department_id: 'd-theke' }];
  snapshot.tasks.due_today = [
    { ...due, id: 'today', status: 'backlog', department_id: 'd-theke' },
    { ...due, id: 'late', status: 'backlog', department_id: 'd-theke' },
    { ...due, id: 'done', status: 'done', department_id: 'd-theke' },
    { ...due, id: 'unassigned', department_id: null },
  ];
  snapshot.tasks.items = [];
  snapshot.mail.items = [
    { id: 'read', subject: 'Already read', read: true, department_id: 'd-theke' },
    { id: 'unknown', subject: 'Unknown read state', department_id: 'd-theke' },
    { id: 'unread', subject: 'Unread', read: false, department_id: 'd-theke' },
  ];
  snapshot.calendar.events = [
    { id: 'cancelled', title: 'Cancelled', date: snapshot.date, status: 'cancelled', department_id: 'd-theke' },
    { id: 'other-day', title: 'Other day', date: '1900-01-01', department_id: 'd-theke' },
  ];
  const entries = dayMoonsFor(snapshot).get('d-theke');
  expect(entries?.map(m => m.id)).toEqual(['t-late', 't-today', 'm-unread']);
  expect(planetDayActivity(entries)).toBe('overdue');
  snapshot.tasks.status = 'stale';
  expect(dayMoonsFor(snapshot).get('d-theke')?.map(m => m.id)).toEqual(['m-unread']);
  expect(planetDayActivity(dayMoonsFor(snapshot).get('d-theke'))).toBe('routine');
  snapshot.mail.complete = false;
  expect(dayMoonsFor(snapshot).get('d-theke')).toBeUndefined();
});

it('shows activity without moving the department when urgency changes', () => {
  const moons = new Map([['d-theke', [{ id: 't-1', kind: 'task' as const, title: 'Test task', taskId: '1', urgency: 'routine' as const }]]]);
  const { rerender } = render(<PlanetSystem planets={planets} attention={new Set()} company="Test" compact moons={moons} onOpen={() => {}} />);
  const button = screen.getByTestId('open-d-theke');
  const position = [button.style.left, button.style.top];
  expect(screen.getByTestId('planet-activity-d-theke')).toHaveTextContent('Offen');
  const urgent = new Map([['d-theke', [{ ...moons.get('d-theke')![0], urgency: 'overdue' as const }]]]);
  rerender(<PlanetSystem planets={planets} attention={new Set(['d-theke'])} company="Test" compact moons={urgent} onOpen={() => {}} />);
  expect(screen.getByTestId('planet-activity-d-theke')).toHaveTextContent('Überfällig');
  expect([button.style.left, button.style.top]).toEqual(position);
});
