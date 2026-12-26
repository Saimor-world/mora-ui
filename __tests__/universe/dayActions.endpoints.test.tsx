import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const corePost = jest.fn();
jest.mock('@/lib/api/http', () => ({ corePost: (...a: unknown[]) => corePost(...a) }));
const invalidateToday = jest.fn();
jest.mock('@/lib/os/useScopedToday', () => ({ invalidateToday: () => invalidateToday() }));

import { useDayActions } from '@/lib/lea/useDayActions';
import { worldTaskQueryKey } from '@/lib/lea/worldTaskKey';
import { useSessionStore } from '@/lib/store/sessionStore';
const key = () => { const s = useSessionStore.getState(); return worldTaskQueryKey('comp-1', s.user?.tenant_id, s.user?.id, s.sessionGeneration); };

const task = { id: 't1', title: 'Roadmap Q1', status: 'backlog', due_date: '2026-11-06', folder_id: 'f-brief' } as never;

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(key(), [task]);
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useDayActions('comp-1'), { wrapper });
  return { qc, result };
}

describe('Arbeitsfläche → CORE (dieselben Endpunkte wie Heute)', () => {
  beforeEach(() => { corePost.mockReset(); invalidateToday.mockReset(); });

  it('legt eine Aufgabe im Ordner mit Fälligkeit an: POST /v3/tasks', async () => {
    corePost.mockResolvedValue({ data: { id: 'task_new', title: 'Neu', status: 'backlog', due_date: '2026-11-12', folder_id: 'f-brief' } });
    const { qc, result } = setup();
    await act(async () => { expect(await result.current.addTask('Neu', 'f-brief', '2026-11-12')).toBe(true); });
    expect(corePost).toHaveBeenCalledWith('/v3/tasks', { title: 'Neu', due_date: '2026-11-12', folder_id: 'f-brief', company_id: 'comp-1' });
    expect((qc.getQueryData(key()) as { id: string }[]).map((t) => t.id)).toEqual(['t1', 'task_new']);
    expect(invalidateToday).toHaveBeenCalled();
  });

  it('sendet assignee beim Anlegen und bestätigt ihn aus CORE', async () => {
    corePost.mockResolvedValue({ data: { id: 'task_new', title: 'Neu', status: 'backlog', folder_id: 'f-brief', assignee: 'Marius', company_id: 'comp-1' } });
    const { result } = setup();
    await act(async () => { expect(await result.current.addTask('Neu', 'f-brief', null, 'dept-fin', 'Marius')).toBe(true); });
    expect(corePost).toHaveBeenCalledWith('/v3/tasks', { title: 'Neu', due_date: undefined, folder_id: 'f-brief', company_id: 'comp-1', assignee: 'Marius' });
  });

  it('vermerkt einen bestätigten Vorschlag von MÔRA, sonst nichts', async () => {
    corePost.mockResolvedValue({ data: { id: 'task_new', title: 'Mehl', status: 'backlog' } });
    const { result } = setup();
    await act(async () => { await result.current.addTask('Mehl', null, null, null, null, 'mora'); });
    expect(corePost.mock.calls[0][1]).toMatchObject({ title: 'Mehl', suggested_by: 'mora' });
    corePost.mockResolvedValue({ data: { id: 't1', status: 'done' } });
    await act(async () => { await result.current.setDone(task, true, 'mora'); });
    expect(corePost.mock.calls[1]).toEqual(['/v3/tasks/t1', { status: 'done', suggested_by: 'mora' }]);
    corePost.mockResolvedValue({ data: { id: 't1', status: 'backlog' } });
    await act(async () => { await result.current.setDone(task, false); });
    expect(corePost.mock.calls[2]).toEqual(['/v3/tasks/t1', { status: 'backlog' }]);
  });

  it('rejects unsupported department-only placement without creating an orphan in CORE', async () => {
    const { qc, result } = setup();
    await act(async () => { expect(await result.current.addTask('Abteilungsaufgabe', null, null, 'dept-fin')).toBe(false); });
    expect(corePost).not.toHaveBeenCalled();
    expect(qc.getQueryData(key())).toEqual([task]);
    expect(invalidateToday).not.toHaveBeenCalled();
  });

  it('does not invent a folder assignment that CORE did not confirm', async () => {
    corePost.mockResolvedValue({ data: { id: 'task_new', title: 'Neu', status: 'backlog', folder_id: null } });
    const { qc, result } = setup();
    await act(async () => { expect(await result.current.addTask('Neu', 'f-brief', null, 'dept-fin')).toBe(false); });
    expect(qc.getQueryData(key())).toEqual([task]);
    expect(invalidateToday).not.toHaveBeenCalled();
  });

  it('does not acknowledge an edit until the returned task and value match', async () => {
    const { qc, result } = setup();
    corePost.mockResolvedValueOnce({ data: { id: 'other-task', title: 'Neu' } })
      .mockResolvedValueOnce({ data: { id: 't1', title: 'Alt' } })
      .mockResolvedValueOnce({ data: { id: 't1', title: 'Neu', company_id: 'other-company' } })
      .mockResolvedValueOnce({ data: { id: 't1', title: 'Neu', company_id: 'comp-1' } });
    await act(async () => {
      for (let i = 0; i < 3; i++) expect(await result.current.update(task, { title: 'Neu' })).toBe(false);
    });
    expect(qc.getQueryData(key())).toEqual([task]);
    expect(invalidateToday).not.toHaveBeenCalled();
    await act(async () => { expect(await result.current.update(task, { title: 'Neu' })).toBe(true); });
    expect(qc.getQueryData(key())).toMatchObject([{ id: 't1', title: 'Neu' }]);
  });

  it('verwirft eine Titeländerung, wenn CORE die Mailquelle austauscht', async () => {
    const linked = { ...(task as object), source: { kind: 'mail', mail_id: 'mail-b' }, assignee: 'Marius' } as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(key(), [linked]);
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useDayActions('comp-1'), { wrapper });
    corePost.mockResolvedValue({ data: { id: 't1', title: 'Neu', company_id: 'comp-1', assignee: 'Marius', source: { kind: 'mail', mail_id: 'mail-a' } } });
    await act(async () => { expect(await result.current.update(linked, { title: 'Neu' })).toBe(false); });
    expect(qc.getQueryData(key())).toEqual([linked]);
  });

  it('hakt ab und nimmt zurück: POST /v3/tasks/{id} {status}', async () => {
    corePost.mockResolvedValue({ data: { ...(task as object), status: 'done' } });
    const { qc, result } = setup();
    await act(async () => { await result.current.setDone(task, true); });
    expect(corePost).toHaveBeenLastCalledWith('/v3/tasks/t1', { status: 'done' });
    expect((qc.getQueryData(key()) as { status: string }[])[0].status).toBe('done');
    corePost.mockResolvedValue({ data: { ...(task as object), status: 'backlog' } });
    await act(async () => { expect(await result.current.setDone(task, false)).toBe(true); });
    expect(corePost).toHaveBeenLastCalledWith('/v3/tasks/t1', { status: 'backlog' });
  });

  it('stellt in_progress wieder her statt immer backlog', async () => {
    const progress = { id: 't2', title: 'In Arbeit', status: 'in_progress', due_date: null, folder_id: 'f-brief' } as never;
    corePost.mockResolvedValue({ data: { ...(progress as object), status: 'done' } });
    const qc = new (require('@tanstack/react-query').QueryClient)({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(key(), [progress]);
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useDayActions('comp-1'), { wrapper });
    await act(async () => { await result.current.setDone(progress, true); });
    expect(corePost).toHaveBeenLastCalledWith('/v3/tasks/t2', { status: 'done' });
    corePost.mockResolvedValue({ data: { ...(progress as object), status: 'in_progress' } });
    await act(async () => { await result.current.setDone({ ...(progress as object), status: 'done' } as never, false); });
    expect(corePost).toHaveBeenLastCalledWith('/v3/tasks/t2', { status: 'in_progress' });
    expect((qc.getQueryData(key()) as { status: string }[])[0].status).toBe('in_progress');
  });

  it('setzt die Fälligkeit: POST /v3/tasks/{id} {due_date}', async () => {
    corePost.mockResolvedValue({ data: { ...(task as object), due_date: '2026-11-10' } });
    const { qc, result } = setup();
    await act(async () => { await result.current.update(task, { due_date: '2026-11-10' }); });
    expect(corePost).toHaveBeenCalledWith('/v3/tasks/t1', { due_date: '2026-11-10' });
    expect((qc.getQueryData(key()) as { due_date: string }[])[0].due_date).toBe('2026-11-10');
  });

  it('rollt bei Fehler zurück', async () => {
    corePost.mockRejectedValue(new Error('offline'));
    const { qc, result } = setup();
    await act(async () => { expect(await result.current.setDone(task, true)).toBe(false); });
    expect((qc.getQueryData(key()) as { status: string }[])[0].status).toBe('backlog');
    expect(invalidateToday).not.toHaveBeenCalled();
  });
});


it('does not mark a task done until the exact task and status are confirmed', async () => {
  corePost.mockResolvedValueOnce({ data: { id: 'another-task', status: 'done' } })
    .mockResolvedValueOnce({ data: { id: 't1', status: 'backlog' } })
    .mockResolvedValueOnce({ data: { id: 't1', status: 'done' } });
  const { qc, result } = setup();
  const other = worldTaskQueryKey('comp-1', 'other-tenant', 'other-user', 100);
  qc.setQueryData(other, [task]);
  await act(async () => {
    expect(await result.current.setDone(task, true)).toBe(false);
    expect(await result.current.setDone(task, true)).toBe(false);
  });
  expect(qc.getQueryData(key())).toEqual([task]);
  await act(async () => { expect(await result.current.setDone(task, true)).toBe(true); });
  expect(qc.getQueryData(key())).toMatchObject([{ id: 't1', status: 'done' }]);
  expect(qc.getQueryData(other)).toEqual([task]);
});
