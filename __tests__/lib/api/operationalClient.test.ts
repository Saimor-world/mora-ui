import { coreRequest } from '@/lib/api/http';
import { createOperationalLedgerEntry, fetchOperationalState, transitionOperationalProcess } from '@/lib/api/operationalClient';

jest.mock('@/lib/api/http', () => ({ ...jest.requireActual('@/lib/api/http'), coreRequest: jest.fn() }));
const request = jest.mocked(coreRequest);
const company = 'company-a';
const state = {
  company_id: company, company_name: 'Synthetic company', is_demo: false, currency: 'EUR',
  base_till_cents: 0, booked_revenue_cents: 14200, total_till_cents: 14200, receipts_count: 1,
  processes: [], events: [], ledger_entries: [],
};
const meta = { api_version: 'v3', truth_contract: 'authoritative_core_operational' };
const payload = {
  company_id: company, idempotency_key: 'book-1', kind: 'pos_receipt',
  station: 'theke-station', label: 'Synthetic receipt', amount_cents: 14200, safety_level: 'buchung' as const,
};
const entry = { ...payload, id: 'entry-1', process_id: null };
const receipt = { id: entry.id, company_id: company, kind: 'operational.ledger.recorded', persisted: true };
const envelope = { data: { ledger_entry: entry, state }, meta, receipt };
beforeEach(() => request.mockReset());

it('accepts a matching authoritative CORE receipt', async () => {
  request.mockResolvedValue(envelope);
  await expect(createOperationalLedgerEntry(payload)).resolves.toMatchObject({ ledger_entry: entry, receipt });
  expect(request).toHaveBeenCalledWith('/v3/operational/ledger/entries', expect.objectContaining({ method: 'POST', preserveEnvelope: true, throwAuthErrors: true }));
});
it.each([
  { ...envelope, receipt: undefined },
  { ...envelope, receipt: { ...receipt, persisted: false } },
  { ...envelope, receipt: { ...receipt, id: 'wrong' } },
  { ...envelope, receipt: { ...receipt, company_id: 'other' } },
  { ...envelope, data: { ...envelope.data, ledger_entry: { ...entry, amount_cents: 1 } } },
  { ...envelope, meta: { api_version: 'v3' } },
])('rejects incomplete or mismatched confirmation', async (value) => {
  request.mockResolvedValue(value);
  await expect(createOperationalLedgerEntry(payload)).rejects.toMatchObject({ status: 502 });
});
it('does not accept an unrelated company snapshot or embedded row', async () => {
  request.mockResolvedValueOnce({ data: { ...state, company_id: 'other' }, meta })
    .mockResolvedValueOnce({ data: { ...state, ledger_entries: [{ ...entry, company_id: 'other' }] }, meta });
  await expect(fetchOperationalState(company)).rejects.toMatchObject({ status: 502 });
  await expect(fetchOperationalState(company)).rejects.toMatchObject({ status: 502 });
});
it('rejects an absent CORE answer instead of inventing a local receipt', async () => {
  request.mockResolvedValue(null);
  await expect(createOperationalLedgerEntry(payload)).rejects.toMatchObject({ status: 503 });
});
it('rejects a receipt for a different process', async () => {
  request.mockResolvedValue({
    data: { process: { id: 'proc-a', company_id: company }, event: { id: 'event-a', company_id: company, process_id: 'proc-a', action: 'submit', idempotency_key: 'submit-a' }, ledger_entry: null, state },
    meta, receipt: { id: 'event-a', company_id: company, kind: 'operational.process.transitioned', persisted: true, process_id: 'proc-b' },
  });
  await expect(transitionOperationalProcess('proc-a', { company_id: company, action: 'submit', station: 'service-station', expected_version: 1, idempotency_key: 'submit-a' })).rejects.toMatchObject({ status: 502 });
});

it('rejects a confirmed ledger entry referencing a different task or department', async () => {
  const note = { ...payload, reference_id: 'task-a', department_id: 'dept-a' };
  const expected = { ...entry, reference_id: 'task-a', meta: { department_id: 'dept-a' } };
  request.mockResolvedValueOnce({ ...envelope, data: { ...envelope.data, ledger_entry: { ...expected, reference_id: 'task-b' } } })
    .mockResolvedValueOnce({ ...envelope, data: { ...envelope.data, ledger_entry: { ...expected, meta: { department_id: 'dept-b' } } } })
    .mockResolvedValueOnce({ ...envelope, data: { ...envelope.data, ledger_entry: expected } });
  await expect(createOperationalLedgerEntry(note)).rejects.toMatchObject({ status: 502 });
  await expect(createOperationalLedgerEntry(note)).rejects.toMatchObject({ status: 502 });
  await expect(createOperationalLedgerEntry(note)).resolves.toMatchObject({ ledger_entry: expected });
});
