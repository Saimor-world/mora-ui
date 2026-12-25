import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OperationalBook, operationalNoteTask } from '@/features/werkstatt/ui/OperationalBook';
import { createOperationalLedgerEntry, fetchOperationalState, transitionOperationalProcess } from '@/lib/api/operationalClient';
import type { OperationalStateDto } from '@/lib/api/operationalClient';
import type { WorkTask } from '@/lib/universe/deptWork';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useDemoStore } from '@/lib/demo/demoStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

jest.mock('@/lib/api/operationalClient', () => ({
  fetchOperationalState: jest.fn(), createOperationalLedgerEntry: jest.fn(), transitionOperationalProcess: jest.fn(),
}));
jest.mock('@/lib/api/http', () => ({ ...jest.requireActual('@/lib/api/http'), isLocalDemoFallback: () => false }));
const read = jest.mocked(fetchOperationalState);
const write = jest.mocked(createOperationalLedgerEntry);
const transition = jest.mocked(transitionOperationalProcess);
const task = {
  id: 'task-a', title: 'Synthetic task', status: 'backlog', done: false, due: null,
  overdue: false, dueToday: false, folderId: 'folder-a', assignee: null,
  raw: { id: 'task-a', title: 'Synthetic task', status: 'backlog', company_id: 'company-a', folder_id: 'folder-a' },
} as WorkTask;
const state = {
  company_id: 'company-a', company_name: 'Synthetic company', is_demo: false, currency: 'EUR',
  base_till_cents: 0, booked_revenue_cents: 0, total_till_cents: 0, receipts_count: 0,
  processes: [], events: [], ledger_entries: [
    { id: 'entry-a', reference_id: 'task-a', label: 'Matching note', actor_name: 'Synthetic user', created_at: '2026-12-01', amount_cents: 0 },
    { id: 'entry-b', reference_id: 'task-b', label: 'Unrelated note', actor_name: 'Synthetic user', created_at: '2026-12-01', amount_cents: 0 },
  ],
} as unknown as OperationalStateDto;
const clients: QueryClient[] = [];
const originalUuid = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
beforeEach(() => {
  read.mockReset().mockResolvedValue(state);
  write.mockReset();
  transition.mockReset();
  useDemoStore.getState().setDemoCompany(null);
  useSessionStore.setState({ user: { id: 'user-a', tenant_id: 'tenant-a', active_company_id: 'company-a', role: 'owner' } as never, sessionGeneration: 1 });
  useOsShellStore.setState({ rolePreview: 'owner' });
  Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: () => '11111111-2222-4333-8444-555555555555' });
});
afterEach(() => {
  clients.splice(0).forEach(client => client.clear());
  useDemoStore.getState().setDemoCompany(null);
  if (originalUuid) Object.defineProperty(crypto, 'randomUUID', originalUuid);
  else Reflect.deleteProperty(crypto, 'randomUUID');
});
function show(selected: WorkTask | null = task) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><OperationalBook companyId="company-a" departmentId="dept-a" folderIds={['folder-a']} task={selected} onClose={jest.fn()} /></QueryClientProvider>);
}

it('reads CORE and filters by the exact task reference rather than a title', async () => {
  show();
  expect(await screen.findByText('Matching note')).toBeInTheDocument();
  expect(screen.queryByText('Unrelated note')).not.toBeInTheDocument();
  expect(read).toHaveBeenCalledWith('company-a');
});
it('refuses task notes for an ambiguous or cross-company task', () => {
  expect(operationalNoteTask(task, 'company-a', 'dept-a', ['folder-a'])).toBe('task-a');
  expect(operationalNoteTask(task, 'company-b', 'dept-a', ['folder-a'])).toBeNull();
  expect(operationalNoteTask(task, 'company-a', 'dept-b', ['folder-b'])).toBeNull();
});
it('keeps the original idempotency key on retry, confirms only the matching response', async () => {
  write.mockRejectedValueOnce(new Error('offline')).mockImplementationOnce(async payload => ({
    ledger_entry: { reference_id: payload.reference_id, label: payload.label },
    state, receipt: { persisted: true },
  } as never));
  show();
  const field = await screen.findByLabelText('Betriebsnotiz zu dieser Aufgabe');
  fireEvent.change(field, { target: { value: 'Synthetic handover' } });
  fireEvent.click(screen.getByRole('button', { name: 'Notiz verbindlich speichern' }));
  expect(await screen.findByText('Speicherung nicht bestätigt. Wiederholen prüft denselben Auftrag.')).toBeInTheDocument();
  expect(screen.queryByText('Durch CORE bestätigt.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Denselben Auftrag erneut prüfen' }));
  expect(await screen.findByText('Durch CORE bestätigt.')).toBeInTheDocument();
  expect(write.mock.calls[0][0]).toMatchObject({ company_id: 'company-a', department_id: 'dept-a', reference_id: 'task-a', amount_cents: 0 });
  expect(write.mock.calls[1][0]).toEqual(write.mock.calls[0][0]);
});
it('discards a late reply on demo entry and does not display prior private entries', async () => {
  let finish!: (value: OperationalStateDto) => void;
  read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  show();
  await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
  act(() => useDemoStore.getState().setDemoCompany('demo-morgenrot'));
  await act(async () => { finish(state); });
  expect(screen.queryByText('Matching note')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Betriebsnotiz zu dieser Aufgabe')).not.toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});


it('shows only CORE supplied process progress and the matching latest handover in the overview', async () => {
  read.mockResolvedValue({
    ...state,
    processes: [{ id: 'process-a', company_id: 'company-a', title: 'Freigabe Testvorgang', current_step: 'approved', version: 3 }],
    events: [
      { id: 'event-1', company_id: 'company-a', process_id: 'process-a', to_step: 'submitted', actor_name: 'Earlier actor', created_at: '2026-12-01T10:00:00Z' },
      { id: 'event-2', company_id: 'company-a', process_id: 'process-a', to_step: 'approved', actor_name: 'Approving actor', created_at: '2026-12-01T11:00:00Z' },
      { id: 'event-3', company_id: 'company-a', process_id: 'different-process', to_step: 'booked', actor_name: 'Unrelated actor', created_at: '2026-12-01T12:00:00Z' },
    ],
  } as OperationalStateDto);
  show(null);
  expect(await screen.findByText('Freigabe Testvorgang')).toBeInTheDocument();
  expect(screen.getByTestId('wk-core-process-process-a')).toHaveTextContent('Freigegeben · Version 3');
  expect(screen.getByTestId('wk-core-process-process-a')).toHaveTextContent('Approving actor');
  expect(screen.queryByText(/Unrelated actor/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Earlier actor/)).not.toBeInTheDocument();
});

it('does not place unrelated company processes into a task-specific book', async () => {
  read.mockResolvedValue({
    ...state, processes: [{ id: 'process-a', title: 'Unrelated process', current_step: 'draft', version: 1 }],
  } as OperationalStateDto);
  show();
  expect(await screen.findByText('Matching note')).toBeInTheDocument();
  expect(screen.queryByTestId('wk-core-processes')).not.toBeInTheDocument();
});


it('confirms an existing submitted process only through its verified department and retries the same approval request', async () => {
  const submitted = { ...state, processes: [
    { id: 'proc-a', company_id: 'company-a', title: 'Freigabe A', process_type: 'standard_approval', current_step: 'submitted', version: 2 },
    { id: 'proc-b', company_id: 'company-a', title: 'Andere Abteilung', process_type: 'standard_approval', current_step: 'submitted', version: 2 },
  ], events: [
    { process_id: 'proc-a', to_step: 'submitted', station: 'verwaltung-station', payload: { department_id: 'dept-a' }, actor_name: 'A', created_at: '2026-12-01T10:00:00Z' },
    { process_id: 'proc-b', to_step: 'submitted', station: 'verwaltung-station', payload: { department_id: 'dept-b' }, actor_name: 'B', created_at: '2026-12-01T10:00:00Z' },
  ] } as unknown as OperationalStateDto;
  const approved = { ...submitted, processes: [{ ...submitted.processes[0], current_step: 'approved', version: 3 }, submitted.processes[1]] };
  read.mockResolvedValue(submitted);
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    transition.mockRejectedValueOnce(new Error('network')).mockImplementationOnce(async (_id, payload) => {
      read.mockResolvedValue(approved);
      return { process: approved.processes[0], event: { from_step: 'submitted', to_step: 'approved', station: payload.station, payload: { department_id: 'dept-a' } }, ledger_entry: null } as never;
    });
    show(null);
    const button = await screen.findByRole('button', { name: 'Verbindlich freigeben' });
    expect(screen.getAllByRole('button', { name: 'Verbindlich freigeben' })).toHaveLength(1);
    fireEvent.click(button);
    expect(await screen.findByText(/Freigabe nicht bestätigt/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Denselben Freigabeauftrag erneut prüfen' }));
    expect(await screen.findByText('Freigabe durch CORE bestätigt.')).toBeInTheDocument();
    expect(transition.mock.calls[0][0]).toBe('proc-a');
    expect(transition.mock.calls[0][1]).toMatchObject({ company_id: 'company-a', department_id: 'dept-a', action: 'approve', station: 'verwaltung-station', expected_version: 2 });
    expect(transition.mock.calls[1]).toEqual(transition.mock.calls[0]);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('wk-core-process-proc-a')).toHaveTextContent('Freigegeben · Version 3'));
  } finally { confirm.mockRestore(); }
});
