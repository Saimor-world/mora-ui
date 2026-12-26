import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TaskHistory } from '@/features/board/TaskHistory';
import { openOriginalMail } from '@/features/post/originalMail';
import { CoreError, coreGet } from '@/lib/api/http';

jest.mock('@/lib/api/http', () => ({ ...jest.requireActual('@/lib/api/http'), coreGet: jest.fn() }));
jest.mock('@/features/post/originalMail', () => ({ openOriginalMail: jest.fn() }));

const get = jest.mocked(coreGet), at = new Date().toISOString();
const event = (id: string, over = {}) => ({ id, at, kind: 'changed', field: 'title', old: `Alt ${id}`, new: 'Neu', actor: 'person', mine: true, ...over });
const answer = (events: object[], complete = true) => get.mockResolvedValue({ task_id: 't1', complete, events });
const tree = (version = '1') => <TaskHistory task={{ id: 't1', title: 'Angebot', status: 'backlog' }} companyId="c1" folderName={() => ''} version={version} />;
const show = () => { const client = new QueryClient(); const wrap = (node: React.ReactNode) => <QueryClientProvider client={client}>{node}</QueryClientProvider>; const view = render(wrap(tree())); return (version: string) => view.rerender(wrap(tree(version))); };

beforeEach(() => { get.mockReset(); jest.mocked(openOriginalMail).mockReset(); });
afterEach(cleanup);

it('trennt den Vorschlag von MÔRA von der Handlung der Person', async () => {
  answer([event('a', { field: 'status', old: 'backlog', new: 'done', suggested_by: 'mora' })]);
  show();
  expect(await screen.findByText(/Du hast die Aufgabe erledigt/)).toHaveTextContent('Vorschlag von MÔRA, bestätigt von dir');
  expect(get).toHaveBeenCalledWith('/v3/tasks/t1/history', { throwAuthErrors: true });
});

it('zeigt zuerst das Neueste und auf Klick alles', async () => {
  answer(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => event(id)));
  show();
  expect(await screen.findAllByRole('listitem')).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Alle 6 anzeigen' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(6);
});

it('öffnet die Mail, die etwas ausgelöst hat', async () => {
  answer([event('a', { kind: 'mail_added', field: null, actor: 'sync', mine: false, mail_id: 'm2' })]);
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Mail ansehen' }));
  expect(openOriginalMail).toHaveBeenCalledWith('m2');
});

it('sagt, wenn der Anfang fehlt', async () => {
  answer([event('a')], false);
  show();
  expect(await screen.findByText('Was davor war, wurde noch nicht festgehalten.')).toBeVisible();
});

it('holt den Verlauf nach jeder Änderung neu', async () => {
  answer([event('a')]);
  const change = show();
  await screen.findByText(/Alt a/);
  answer([event('b'), event('a')]);
  change('2');
  expect(await screen.findByText(/Alt b/)).toBeVisible();
});

it('bleibt weg, wenn CORE noch keinen Verlauf kennt, und verschweigt keinen Fehler', async () => {
  get.mockRejectedValue(new CoreError('fehlt', 404));
  show();
  await waitFor(() => expect(get).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByTestId('task-history')).toBeNull());
  cleanup();
  get.mockResolvedValue(null);
  show();
  expect(await screen.findByText(/lässt sich gerade nicht laden/)).toBeVisible();
  answer([event('a')]);
  fireEvent.click(screen.getByRole('button', { name: 'Noch einmal' }));
  expect(await screen.findByText(/Alt a/)).toBeVisible();
});
