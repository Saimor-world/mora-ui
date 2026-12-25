import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TaskAgenda } from '@/features/today/ui/TaskAgenda';
import { CalendarEventPanel } from '@/apps/calendar/components/CalendarEventPanel';
import { dockFeed } from '@/lib/mora/dockFeed';
import { buildShipTodaySnapshot } from '@/lib/universe/shipDepartments';

const mockAdd = jest.fn();
jest.mock('@/lib/lea/useDayActions', () => ({ useDayActions: () => ({ addTask: mockAdd }) }));
jest.mock('@/lib/lea/universeFocus', () => ({ universeNavigationScope: () => 'current' }));

const agenda = () => render(<TaskAgenda date="2026-12-12" companyId="c" onOpen={jest.fn()}
  folders={[{id:'p',name:'Planung'}]} tasks={[
    {id:'late',title:'Korrektur',status:'open',assignee:'Maria', due_date:'2026-12-11'},
    {id:'ok',title:'Abnahme',status:'in_progress',due_date:'2026-12-12',folder_id:'p'},
    {id:'done',title:'Protokoll',status:'done',due_date:'2026-12-12',folder_id:'p'},
  ]}/>);

it('trennt erledigte von heute fälligen Aufgaben und sucht über Ordner und Person', () => {
  agenda();
  const query = screen.getByLabelText('Aufgaben durchsuchen');
  fireEvent.change(query,{target:{value:'maria'}});
  expect(screen.getByText('Korrektur')).toBeVisible();
  fireEvent.change(query,{target:{value:'Planung'}});
  fireEvent.click(screen.getByRole('button',{name:'Heute fällig 1'}));
  expect(screen.getByText('Abnahme')).toBeVisible();
  expect(screen.queryByText('Protokoll')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Erledigt 1'}));
  expect(screen.getByText('Protokoll')).toBeVisible();
});

it('behält den Aufgabenentwurf bei fehlender Bestätigung', async () => {
  mockAdd.mockResolvedValue(false);
  agenda();
  fireEvent.click(screen.getByText('Neue Aufgabe'));
  const title = screen.getByLabelText('Neue Aufgabe');
  fireEvent.change(title,{target:{value:'Lieferung prüfen'}});
  fireEvent.change(screen.getByLabelText('Zielordner'),{target:{value:'p'}});
  fireEvent.click(screen.getByText('Anlegen'));
  expect(await screen.findByRole('alert')).toHaveTextContent('nicht gespeichert');
  expect(title).toHaveValue('Lieferung prüfen');
});

it('behält den Entwurf beim richtigen Kalendertag und bucht nichts per Enter', async () => {
  const put = jest.fn().mockRejectedValue(new Error('offline'));
  const day = (n:number) => <CalendarEventPanel events={[]} selectedDate={new Date(2026,11,n)} onAddEvent={put}/>;
  const {rerender} = render(day(12));
  fireEvent.click(screen.getByLabelText('Termin entwerfen'));
  const draft = screen.getByLabelText('Terminentwurf');
  fireEvent.change(draft,{target:{value:'Gespräch'}});
  fireEvent.keyDown(draft,{key:'Enter'});
  expect(put).not.toHaveBeenCalled();
  rerender(day(13));
  fireEvent.click(screen.getByLabelText('Termin entwerfen'));
  expect(screen.getByLabelText('Terminentwurf')).toHaveValue('');
  rerender(day(12));
  fireEvent.click(screen.getByLabelText('Termin anlegen'));
  await waitFor(()=>expect(screen.getByLabelText('Termin anlegen')).toBeEnabled());
  expect(screen.getByLabelText('Terminentwurf')).toHaveValue('Gespräch');
});

it('verwirft fehlenden Quellkontext und abweichende Firmen', () => {
  const s = buildShipTodaySnapshot('company-local-demo','u','t');
  expect(dockFeed(s,s.mail,false)).toBe('preview');
  expect(dockFeed(s,{...s.mail,scope:{...s.mail.scope,company_id:'other'}},false)).toBeUndefined();
  expect(dockFeed(s,{...s.mail,scope:undefined!},false)).toBeUndefined();
  expect(dockFeed(s,{...s.mail,complete:false},false)).toBeUndefined();
});
