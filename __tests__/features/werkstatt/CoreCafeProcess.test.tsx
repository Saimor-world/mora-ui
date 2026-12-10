import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CoreCafeProcess } from '@/features/werkstatt/ui/CoreCafeProcess';
import { fetchOperationalState, ensureOperationalProcess, transitionOperationalProcess } from '@/lib/api/operationalClient';
import type { OperationalStateDto } from '@/lib/api/operationalClient';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useDemoStore } from '@/lib/demo/demoStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

jest.mock('@/lib/api/operationalClient', () => ({
  fetchOperationalState: jest.fn(), ensureOperationalProcess: jest.fn(), transitionOperationalProcess: jest.fn(),
}));
jest.mock('@/lib/api/http', () => ({ ...jest.requireActual('@/lib/api/http'), isLocalDemoFallback: () => false }));

const read = jest.mocked(fetchOperationalState);
const create = jest.mocked(ensureOperationalProcess);
const transition = jest.mocked(transitionOperationalProcess);
const company = 'server-demo-a';
const process = { id: 'proc-a', company_id: company, process_key: 'cafe-morgenrot-weber-v1', process_type: 'kanzlei_weber_catering', current_step: 'theke_ready', version: 4 };
const state = { company_id: company, is_demo: true, processes: [process], events: [], ledger_entries: [] } as unknown as OperationalStateDto;
const clients: QueryClient[] = [];
beforeEach(() => {
  read.mockReset().mockResolvedValue(state);
  create.mockReset();
  transition.mockReset();
  useDemoStore.getState().setDemoCompany(company);
  useSessionStore.setState({ user: { id: 'owner-a', tenant_id: 'tenant-a', active_company_id: 'live-a', role: 'owner' } as never });
  useOsShellStore.setState({ rolePreview: 'owner' });
});
afterEach(() => {
  clients.splice(0).forEach(c => c.clear());
  useDemoStore.getState().setDemoCompany(null);
});
function show(station = 'verwaltung-station') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><CoreCafeProcess companyId={company} departmentId="dept-a" station={station} onClose={jest.fn()} /></QueryClientProvider>);
}

it('does not expose server demo writes if CORE reports a real company', async () => {
  read.mockResolvedValue({ ...state, is_demo: false });
  show();
  expect(await screen.findByText(/Keine bestätigte CORE-Demo/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /142/ })).not.toBeInTheDocument();
  expect(create).not.toHaveBeenCalled();
  expect(transition).not.toHaveBeenCalled();
});
it('only enables the current station and reloads the exact persisted demo settlement', async () => {
  const settled = { ...state, processes: [{ ...state.processes[0], version: 5, current_step: 'verwaltung_settled' }] };
  transition.mockImplementation(async (_id, payload) => {
    read.mockResolvedValue(settled);
    return { state: settled, process: settled.processes[0], event: { from_step: 'theke_ready', to_step: 'verwaltung_settled', station: payload.station, payload: { department_id: 'dept-a' } }, ledger_entry: { amount_cents: 14200 } } as never;
  });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Demo-Rechnung 142 € verbuchen' }));
    expect(await screen.findByText('Durch CORE bestätigt.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('CORE-Version 5')).toBeInTheDocument());
    expect(transition).toHaveBeenCalledTimes(1);
    expect(transition).toHaveBeenCalledWith('proc-a', { company_id: company, department_id: 'dept-a', station: 'verwaltung-station', action: 'settle_invoice', expected_version: 4, idempotency_key: 'cafe-proc-a-settle_invoice-4' });
    expect(screen.queryByRole('button', { name: /142/ })).not.toBeInTheDocument();
  } finally { confirm.mockRestore(); }
});
it('blocks an out-of-order station and discards the display after leaving the demo', async () => {
  show('kueche-station');
  expect(await screen.findByText('Weiter in: Kontor')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Produktion übergeben' })).not.toBeInTheDocument();
  act(() => useDemoStore.getState().setDemoCompany(null));
  expect(screen.getByText('Arbeitskontext nicht verfügbar.')).toBeInTheDocument();
  expect(screen.queryByText('CORE-Version 4')).not.toBeInTheDocument();
  expect(transition).not.toHaveBeenCalled();
});
