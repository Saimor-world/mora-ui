'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchOperationalState, ensureOperationalProcess, transitionOperationalProcess } from '@/lib/api/operationalClient';
import { isLocalDemoFallback } from '@/lib/api/http';
import { useDemoStore, useScopeCompanyId } from '@/lib/demo/demoStore';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import './operational-book.css';

const PROCESS_KEY = 'cafe-morgenrot-weber-v1';
const PROCESS_TYPE = 'kanzlei_weber_catering';
const STAGES = [
  { station: 'service-station', from: 'intake_open', to: 'service_confirmed', action: 'confirm_intake', label: 'Reservierung bestätigen', room: 'Gastraum' },
  { station: 'kueche-station', from: 'service_confirmed', to: 'backstube_baked', action: 'bake_order', label: 'Produktion übergeben', room: 'Backstube' },
  { station: 'theke-station', from: 'backstube_baked', to: 'theke_ready', action: 'prepare_pickup', label: 'Bedienung bestätigen', room: 'Theke' },
  { station: 'verwaltung-station', from: 'theke_ready', to: 'verwaltung_settled', action: 'settle_invoice', label: 'Demo-Rechnung 142 € verbuchen', room: 'Kontor' },
] as const;

export function useCoreCafeAvailable(companyId: string | null, station: string, workScope: string) {
  const selected = useDemoStore(s => s.demoCompanyId);
  const active = useScopeCompanyId();
  const user = useSessionStore(s => s.user);
  const preview = useOsShellStore(s => s.rolePreview);
  return Boolean(workScope === 'demo' && companyId && companyId === selected && companyId === active &&
    companyId !== 'demo-morgenrot' && companyId !== 'company-local-demo' &&
    user?.id && user.tenant_id && ['owner', 'admin', 'system_owner'].includes(String(user.role)) &&
    preview === 'owner' && !isLocalDemoFallback() && STAGES.some(s => s.station === station));
}

/** Explicit, isolated server-backed demo. Never reads or mutates the local simulation ledger. */
export function CoreCafeProcess({ companyId, departmentId, station, onClose }: {
  companyId: string; departmentId: string; station: string; onClose: () => void;
}) {
  const allowed = useCoreCafeAvailable(companyId, station, 'demo');
  const scope = useRef(universeNavigationScope()).current;
  const current = () => allowed && universeNavigationScope() === scope && !isLocalDemoFallback() &&
    useDemoStore.getState().demoCompanyId === companyId &&
    ['owner', 'admin', 'system_owner'].includes(String(useSessionStore.getState().user?.role));
  const key = ['core-cafe-process', scope, companyId] as const;
  const qc = useQueryClient();
  const query = useQuery({ queryKey: key, enabled: allowed && Boolean(departmentId) && current(), retry: false,
    staleTime: 0, queryFn: async () => {
      if (!current()) throw new Error('Arbeitskontext geändert');
      const data = await fetchOperationalState(companyId);
      if (!current() || !data.is_demo || data.company_id !== companyId) throw new Error('CORE-Demo nicht bestätigt');
      return data;
    },
  });
  const state = current() && query.isSuccess && query.data.is_demo ? query.data : null;
  const process = state?.processes.find(p => p.process_key === PROCESS_KEY);
  const validProcess = process?.process_type === PROCESS_TYPE && process.company_id === companyId ? process : null;
  const step = STAGES.find(s => s.station === station);
  const next = STAGES.find(s => s.from === validProcess?.current_step);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const busy = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) {
      if (typeof node.showModal === 'function') node.showModal(); else node.setAttribute('open', '');
    }
    return () => { if (node?.open && typeof node.close === 'function') node.close(); };
  }, []);
  const run = async () => {
    if (!current() || !state || query.isFetching || busy.current || !step || !departmentId) return;
    if (process && (!validProcess || next !== step || !Number.isSafeInteger(validProcess.version))) return;
    if (!process && station !== 'service-station') return;
    if (!window.confirm(process ? step.label + '? Nur CORE-Demo, keine echte Geldbewegung.' : 'Servergestützten Demo-Vorgang anlegen?')) return;
    busy.current = true;
    setSaving(true);
    setFeedback('');
    try {
      if (!validProcess) {
        const result = await ensureOperationalProcess({ company_id: companyId, process_key: PROCESS_KEY, process_type: PROCESS_TYPE, title: 'Kanzlei Weber · CORE-Demo' });
        if (!current()) return;
        if (!result.state.is_demo || result.process.current_step !== 'intake_open') throw new Error('Neuanlage nicht bestätigt');
      } else {
        const result = await transitionOperationalProcess(validProcess.id, {
          company_id: companyId, department_id: departmentId, station: step.station,
          action: step.action, expected_version: validProcess.version,
          idempotency_key: 'cafe-' + validProcess.id + '-' + step.action + '-' + validProcess.version,
        });
        if (!current()) return;
        if (!result.state.is_demo || result.event.from_step !== step.from || result.event.to_step !== step.to ||
            result.event.station !== step.station || result.event.payload?.department_id !== departmentId ||
            result.process.current_step !== step.to || result.process.version !== validProcess.version + 1 ||
            (step.action === 'settle_invoice' ? result.ledger_entry?.amount_cents !== 14200 : result.ledger_entry !== null)) {
          throw new Error('Übergabe nicht bestätigt');
        }
      }
      setFeedback('Durch CORE bestätigt.');
    } catch {
      if (current()) setFeedback('Nicht bestätigt. CORE-Stand neu laden; derselbe Prozessschritt wird mit derselben Kennung geprüft.');
    } finally {
      if (current()) await qc.invalidateQueries({ queryKey: key, exact: true });
      busy.current = false;
      setSaving(false);
    }
  };
  if (typeof document === 'undefined') return null;
  const progress = validProcess?.current_step === 'verwaltung_settled' ? 4 : STAGES.findIndex(s => s.from === validProcess?.current_step);
  return createPortal(<dialog ref={dialog} className="wk-operational-book" aria-label="CORE-Café-Demo" data-testid="wk-core-cafe"
    onCancel={e => { e.preventDefault(); if (!busy.current) onClose(); }}>
    <header><div><p className="wk-operational-book__eyebrow">CORE · Servergestützte Demo</p><h2>Kanzlei Weber</h2></div>
      <button type="button" disabled={saving} onClick={onClose}>Schließen</button></header>
    <p>Getrennter Testvorgang in der Demo-Firma. Keine echte Rechnung oder Zahlung; unabhängig von der lokalen Simulation.</p>
    {!current() ? <p role="status">Arbeitskontext nicht verfügbar.</p> : query.isPending ? <p role="status">CORE-Stand wird geladen …</p>
      : query.isError || !state ? <p role="alert">Keine bestätigte CORE-Demo. <button type="button" onClick={() => void query.refetch()}>Neu laden</button></p>
      : <>
        <ol className="wk-operational-book__entries">{STAGES.map((s, i) => <li key={s.action}>
          <strong>{s.room} · {i < progress ? 'Bestätigt' : next === s ? 'Nächster Schritt' : 'Wartet'}</strong>
        </li>)}</ol>
        {process && !validProcess ? <p role="alert">Prozesskennung widersprüchlich. Keine Änderung möglich.</p> : null}
        {validProcess ? <p>CORE-Version {validProcess.version}</p> : null}
        {(!process && station === 'service-station') || (validProcess && next === step) ?
          <button type="button" disabled={saving || query.isFetching} onClick={() => void run()}>{saving ? 'Wird bestätigt …' : process ? step?.label : 'Demo-Vorgang anlegen'}</button> :
          <p>{!process ? 'Vorgang zuerst im Gastraum anlegen.' : next ? 'Weiter in: ' + next.room : 'Kein weiterer Schritt in dieser Station.'}</p>}
        <button type="button" disabled={saving || query.isFetching} onClick={() => void query.refetch()}>CORE-Stand neu laden</button>
        {feedback ? <p role={feedback.startsWith('Nicht') ? 'alert' : 'status'}>{feedback}</p> : null}
      </>}
  </dialog>, document.body);
}
