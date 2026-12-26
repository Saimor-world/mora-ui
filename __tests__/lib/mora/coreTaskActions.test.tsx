import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readCoreReply } from '@/lib/mora/core';
import { MindActionCards } from '@/features/mora/ui/MindActionCards';

const addTask = jest.fn(async () => true);
const setDone = jest.fn(async () => true);
const task = { id: 't1', title: 'Angebot Weber', status: 'backlog' };
jest.mock('@/lib/lea/useWorld', () => ({ useWorld: () => ({ companyId: 'c1', tasks: [task] }) }));
jest.mock('@/lib/lea/useDayActions', () => ({ useDayActions: () => ({ addTask, setDone }) }));

// Genau so liefert CORE (services/mora_task_actions.py) seine Vorschläge.
const fromCore = {
  reply: 'Vorbereitet.',
  sources: [{ kind: 'task', id: 't1', label: 'Angebot Weber' }],
  actions: [
    { id: 'create-1', kind: 'local_reversible', label: 'Aufgabe anlegen', requires_confirmation: true, payload: { op: 'create-task', title: 'Mehl bestellen', due: '2026-12-24', explanation: '„Mehl bestellen“, fällig Donnerstag, 24.12.' } },
    { id: 'done-t1', kind: 'local_reversible', label: '„Angebot Weber“ abhaken', requires_confirmation: true, payload: { op: 'complete-task', taskId: 't1', explanation: 'Rückgängig machbar.' } },
  ],
};

test('MÔRAs Aufgaben-Vorschläge aus CORE laufen erst nach dem Klick', async () => {
  const reply = readCoreReply(fromCore)!;
  render(<MindActionCards actions={reply.actions} navigate={jest.fn()} onDone={jest.fn()} />);
  expect(screen.getAllByTestId('mora-action')).toHaveLength(2);
  expect(addTask).not.toHaveBeenCalled();
  expect(setDone).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Aufgabe anlegen' }));
  await waitFor(() => expect(addTask).toHaveBeenCalledWith('Mehl bestellen', null, '2026-12-24', null, null, 'mora'));
  fireEvent.click(screen.getByRole('button', { name: '„Angebot Weber“ abhaken' }));
  await waitFor(() => expect(setDone).toHaveBeenCalledWith(task, true, 'mora'));
});
