import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Decision } from '@/features/board/Decision';
import type { WorldTask } from '@/lib/lea/world';

const decide = jest.fn();
jest.mock('@/lib/lea/useDayActions', () => ({ useDayActions: () => ({ decide }) }));

const task = (decision: WorldTask['decision'] = null): WorldTask => ({ id: 't1', title: 'Angebot', status: 'backlog', decision });
const kept = { text: '55 Portionen, ohne Geschirr', at: new Date().toISOString(), mine: true };
const show = (t = task()) => render(<Decision task={t} companyId="c1" />);

beforeEach(() => decide.mockReset().mockResolvedValue(true));
afterEach(cleanup);

it('hält einen Satz fest und lässt leere Beschlüsse nicht zu', async () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Beschluss festhalten' }));
  expect(screen.getByRole('button', { name: 'Festhalten' })).toBeDisabled();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: ' Wir liefern am Montag. ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Festhalten' }));
  await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  expect(decide).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }), 'Wir liefern am Montag.');
});

it('behält den Text, wenn CORE nicht bestätigt', async () => {
  decide.mockResolvedValue(false);
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Beschluss festhalten' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Montag' } });
  fireEvent.click(screen.getByRole('button', { name: 'Festhalten' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Nicht gespeichert');
  expect(screen.getByRole('textbox')).toHaveValue('Montag');
});

it('zeigt, was gilt und von wem, und lässt sich ändern und aufheben', async () => {
  show(task(kept));
  expect(screen.getByTestId('thing-decision')).toHaveTextContent(/55 Portionen, ohne Geschirr.*von dir, heute/);
  fireEvent.click(screen.getByRole('button', { name: 'Ändern' }));
  expect(screen.getByRole('textbox')).toHaveValue(kept.text);
  fireEvent.click(screen.getByRole('button', { name: 'Festhalten' }));
  expect(decide).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole('button', { name: 'Aufheben' }));
  await waitFor(() => expect(decide).toHaveBeenCalledWith(expect.anything(), ''));
});
