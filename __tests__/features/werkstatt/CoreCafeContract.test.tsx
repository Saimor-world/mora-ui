import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CoreCafeProcess } from '@/features/werkstatt/ui/CoreCafeProcess';
import { coreRequest } from '@/lib/api/http';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useDemoStore } from '@/lib/demo/demoStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

jest.mock('@/lib/api/http', () => ({ ...jest.requireActual('@/lib/api/http'), coreRequest: jest.fn(), isLocalDemoFallback: () => false }));
const request = jest.mocked(coreRequest);
const company = 'contract-demo';
const meta = { api_version: 'v3', truth_contract: 'authoritative_core_operational' };
const stages = [
  ['service-station', 'confirm_intake', 'intake_open', 'service_confirmed', 'Reservierung bestätigen'],
  ['kueche-station', 'bake_order', 'service_confirmed', 'backstube_baked', 'Produktion übergeben'],
  ['theke-station', 'prepare_pickup', 'backstube_baked', 'theke_ready', 'Bedienung bestätigen'],
  ['verwaltung-station', 'settle_invoice', 'theke_ready', 'verwaltung_settled', 'Demo-Rechnung 142 € verbuchen'],
] as const;

it('drives four rooms through the real operational client and strict CORE envelopes', async () => {
  const priorUser = useSessionStore.getState().user;
  const priorDemo = useDemoStore.getState().demoCompanyId;
  const priorRole = useOsShellStore.getState().rolePreview;
  useSessionStore.setState({ user: { id: 'contract-owner', tenant_id: 'tenant-a', active_company_id: 'live-a', role: 'owner' } as never });
  useDemoStore.getState().setDemoCompany(company);
  useOsShellStore.setState({ rolePreview: 'owner' });
  let version = 1;
  let current = 'intake_open';
  let created = false;
  const events: Record<string, unknown>[] = [];
  const ledger: Record<string, unknown>[] = [];
  const process = () => ({ id: 'proc-a', company_id: company, process_key: 'cafe-morgenrot-weber-v1', process_type: 'kanzlei_weber_catering', title: 'Kanzlei Weber', current_step: current, version });
  const state = () => ({
    company_id: company, company_name: 'Synthetic contract', is_demo: true, currency: 'EUR',
    base_till_cents: 184200, total_till_cents: 184200 + ledger.length * 14200,
    booked_revenue_cents: ledger.length * 14200, receipts_count: ledger.length,
    processes: created ? [process()] : [], events: [...events], ledger_entries: [...ledger],
  });
  const writes: string[] = [];
  request.mockImplementation(async (path, opts) => {
    expect(opts).toMatchObject({ preserveEnvelope: true, throwAuthErrors: true });
    if (path === '/v3/operational/state?company_id=contract-demo') return { meta, data: state() };
    if (path === '/v3/operational/processes') {
      expect(opts?.body).toMatchObject({ company_id: company, process_key: 'cafe-morgenrot-weber-v1', process_type: 'kanzlei_weber_catering' });
      created = true;
      return { meta, data: { process: process(), state: state() }, receipt: { kind: 'operational.process.ensured', id: 'proc-a', company_id: company, persisted: true } };
    }
    expect(path).toBe('/v3/operational/processes/proc-a/transition');
    const [station, action, from, to] = stages[version - 1];
    const payload = opts?.body;
    expect(payload).toEqual({ company_id: company, station, action, department_id: 'dept-' + station, expected_version: version, idempotency_key: 'cafe-proc-a-' + action + '-' + version });
    const event = { id: 'event-' + version, company_id: company, process_id: 'proc-a', action, station, from_step: from, to_step: to, idempotency_key: payload.idempotency_key, payload: { department_id: payload.department_id } };
    let entry = null;
    if (action === 'settle_invoice') {
      entry = { id: 'ledger-a', company_id: company, process_id: 'proc-a', idempotency_key: payload.idempotency_key, amount_cents: 14200 };
      ledger.push(entry);
    }
    events.push(event);
    writes.push(action);
    version++;
    current = to;
    return { meta, data: { process: process(), event, ledger_entry: entry, state: state() }, receipt: { kind: 'operational.process.transitioned', id: event.id, process_id: 'proc-a', company_id: company, persisted: true } };
  });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    for (const [station, , , , label] of stages) {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const view = render(<QueryClientProvider client={client}><CoreCafeProcess companyId={company} departmentId={'dept-' + station} station={station} onClose={jest.fn()} /></QueryClientProvider>);
      try {
        if (station === 'service-station') {
          fireEvent.click(await screen.findByRole('button', { name: 'Demo-Vorgang anlegen' }));
          await screen.findByText('CORE-Version 1');
        }
        const action = await screen.findByRole('button', { name: label });
        await waitFor(() => expect(action).toBeEnabled());
        fireEvent.click(action);
        await waitFor(() => expect(screen.getByText('CORE-Version ' + version)).toBeInTheDocument());
        expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
      } finally { view.unmount(); client.clear(); }
    }
    expect(writes).toEqual(stages.map(s => s[1]));
    expect(state()).toMatchObject({ total_till_cents: 198400, booked_revenue_cents: 14200, receipts_count: 1 });
    expect(events).toHaveLength(4);
  } finally {
    confirm.mockRestore();
    request.mockReset();
    useSessionStore.setState({ user: priorUser });
    useDemoStore.getState().setDemoCompany(priorDemo);
    useOsShellStore.setState({ rolePreview: priorRole });
  }
});
