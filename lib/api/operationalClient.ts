import { CoreError, coreRequest } from './http';

export interface OperationalProcessDto {
  id: string;
  company_id: string;
  process_key: string;
  process_type: string;
  title: string;
  current_step: string;
  version: number;
  state: Record<string, unknown>;
  created_by_user_id: string;
  updated_by_user_id: string;
  created_at: string;
  updated_at: string;
}

export interface OperationalProcessEventDto {
  id: string;
  company_id: string;
  process_id: string;
  idempotency_key: string;
  action: string;
  from_step: string | null;
  to_step: string;
  station: string;
  safety_level: 'routine' | 'buchung' | 'freigabe';
  actor_user_id: string;
  actor_name: string;
  actor_role: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface OperationalLedgerEntryDto {
  id: string;
  company_id: string;
  process_id: string | null;
  idempotency_key: string;
  kind: string;
  station: string;
  label: string;
  amount_cents: number;
  currency: string;
  safety_level: 'routine' | 'buchung' | 'freigabe';
  reference_id: string | null;
  actor_user_id: string;
  actor_name: string;
  actor_role: string;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface OperationalStateDto {
  company_id: string;
  company_name: string;
  is_demo: boolean;
  currency: string;
  base_till_cents: number;
  booked_revenue_cents: number;
  cash_movement_cents?: number;
  founder_contribution_cents?: number;
  operating_expense_cents?: number;
  unclassified_movement_cents?: number;
  totals_scope?: 'company' | 'accessible_departments';
  total_till_cents: number;
  receipts_count: number;
  processes: OperationalProcessDto[];
  events: OperationalProcessEventDto[];
  ledger_entries: OperationalLedgerEntryDto[];
}

export interface OperationalReceiptDto {
  kind: string;
  id?: string;
  process_id?: string;
  company_id: string;
  persisted: boolean;
  replayed?: boolean;
}

interface OperationalEnvelope<T> {
  data: T;
  meta: { api_version: string; generated_at: string; truth_contract?: string };
  receipt?: OperationalReceiptDto;
}

async function strictOperationalCall<T>(
  path: string,
  options: { method: 'GET' | 'POST' | 'PUT'; body?: unknown }
): Promise<OperationalEnvelope<T>> {
  const res = await coreRequest(path, {
    method: options.method,
    body: options.body,
    throwAuthErrors: true,
    preserveEnvelope: true,
  });

  if (!res || typeof res !== 'object' || !('data' in res) || !res.data || typeof res.data !== 'object') {
    throw new CoreError('CORE nicht erreichbar oder ungültige Server-Antwort', 503);
  }
  const envelope = res as OperationalEnvelope<T>;
  if (envelope.meta?.api_version !== 'v3' || envelope.meta?.truth_contract !== 'authoritative_core_operational') {
    throw new CoreError('CORE-Datenvertrag nicht bestätigt', 502);
  }
  return envelope;
}

function requireState(state: OperationalStateDto, companyId: string): void {
  if (!state || state.company_id !== companyId || typeof state.is_demo !== 'boolean' ||
      !Array.isArray(state.processes) || !Array.isArray(state.events) || !Array.isArray(state.ledger_entries) ||
      ![...state.processes, ...state.events, ...state.ledger_entries].every(row => row?.company_id === companyId) ||
      ![state.base_till_cents, state.booked_revenue_cents, state.total_till_cents, state.receipts_count].every(Number.isSafeInteger)) {
    throw new CoreError('CORE-Betriebsstand unvollständig oder falscher Firmenkontext', 502);
  }
}

function requireReceipt(receipt: OperationalReceiptDto | undefined, companyId: string, kind: string, id: string | undefined): OperationalReceiptDto {
  if (!id || receipt?.persisted !== true || receipt.company_id !== companyId || receipt.kind !== kind || receipt.id !== id) {
    throw new CoreError('CORE-Speicherbestätigung fehlt oder passt nicht zum Vorgang', 502);
  }
  return receipt;
}

export async function fetchOperationalState(companyId: string): Promise<OperationalStateDto> {
  const envelope = await strictOperationalCall<OperationalStateDto>(
    `/v3/operational/state?company_id=${encodeURIComponent(companyId)}`,
    { method: 'GET' }
  );
  requireState(envelope.data, companyId);
  return envelope.data;
}

export async function ensureOperationalProcess(payload: {
  company_id: string;
  process_key: string;
  process_type: string;
  title: string;
}): Promise<{ process: OperationalProcessDto; state: OperationalStateDto; receipt: OperationalReceiptDto }> {
  const envelope = await strictOperationalCall<{ process: OperationalProcessDto; state: OperationalStateDto }>(
    '/v3/operational/processes',
    { method: 'POST', body: payload }
  );
  const { process, state } = envelope.data;
  requireState(state, payload.company_id);
  if (process?.company_id !== payload.company_id || process.process_key !== payload.process_key || process.process_type !== payload.process_type) {
    throw new CoreError('CORE-Prozess passt nicht zum Auftrag', 502);
  }
  return { process, state, receipt: requireReceipt(envelope.receipt, payload.company_id, 'operational.process.ensured', process.id) };
}

export async function transitionOperationalProcess(
  processId: string,
  payload: {
    company_id: string;
    action: string;
    station: string;
    expected_version: number;
    idempotency_key: string;
    amount_cents?: number;
    department_id?: string | null;
    payload?: Record<string, unknown>;
  }
): Promise<{
  process: OperationalProcessDto;
  event: OperationalProcessEventDto;
  ledger_entry: OperationalLedgerEntryDto | null;
  state: OperationalStateDto;
  receipt: OperationalReceiptDto;
}> {
  const envelope = await strictOperationalCall<{
    process: OperationalProcessDto;
    event: OperationalProcessEventDto;
    ledger_entry: OperationalLedgerEntryDto | null;
    state: OperationalStateDto;
  }>(`/v3/operational/processes/${encodeURIComponent(processId)}/transition`, {
    method: 'POST',
    body: payload,
  });
  const { process, event, ledger_entry, state } = envelope.data;
  requireState(state, payload.company_id);
  if (process?.id !== processId || process.company_id !== payload.company_id ||
      event?.company_id !== payload.company_id || event.process_id !== processId ||
      event.action !== payload.action || event.idempotency_key !== payload.idempotency_key ||
      (ledger_entry != null && (ledger_entry.company_id !== payload.company_id || ledger_entry.process_id !== processId || ledger_entry.idempotency_key !== payload.idempotency_key))) {
    throw new CoreError('CORE-Übergang passt nicht zum Auftrag', 502);
  }
  const receipt = requireReceipt(envelope.receipt, payload.company_id, 'operational.process.transitioned', event.id);
  if (receipt.process_id !== processId) throw new CoreError('CORE-Prozessbestätigung widersprüchlich', 502);
  return { process, event, ledger_entry, state, receipt };
}

export async function createOperationalLedgerEntry(payload: {
  company_id: string;
  idempotency_key: string;
  kind: string;
  station: string;
  label: string;
  amount_cents: number;
  safety_level: 'routine' | 'buchung' | 'freigabe';
  reference_id?: string | null;
  department_id?: string | null;
  meta?: Record<string, unknown>;
}): Promise<{
  ledger_entry: OperationalLedgerEntryDto;
  state: OperationalStateDto;
  receipt: OperationalReceiptDto;
}> {
  const envelope = await strictOperationalCall<{
    ledger_entry: OperationalLedgerEntryDto;
    state: OperationalStateDto;
  }>('/v3/operational/ledger/entries', {
    method: 'POST',
    body: payload,
  });
  const { ledger_entry, state } = envelope.data;
  requireState(state, payload.company_id);
  if (ledger_entry?.company_id !== payload.company_id ||
      ledger_entry.idempotency_key !== payload.idempotency_key ||
      ledger_entry.kind !== payload.kind || ledger_entry.amount_cents !== payload.amount_cents ||
      ledger_entry.label !== payload.label.trim() || ledger_entry.station !== payload.station.trim() ||
      (ledger_entry.reference_id ?? null) !== (payload.reference_id ?? null) ||
      (payload.department_id && ledger_entry.meta?.department_id !== payload.department_id.trim())) {
    throw new CoreError('CORE-Buchung passt nicht zum Auftrag', 502);
  }
  return { ledger_entry, state, receipt: requireReceipt(envelope.receipt, payload.company_id, 'operational.ledger.recorded', ledger_entry.id) };
}
