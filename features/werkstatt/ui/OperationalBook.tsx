'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createOperationalLedgerEntry, fetchOperationalState } from '@/lib/api/operationalClient';
import { isLocalDemoFallback } from '@/lib/api/http';
import { capturePersonalSourceScope, useDemoScopeActive, usePersonalSourceKey } from '@/lib/demo/demoSourceGuard';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { useSessionStore } from '@/lib/store/sessionStore';
import { isDemoSessionUser } from '@/lib/hooks/useIsSaimorInternal';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import type { WorkTask } from '@/lib/universe/deptWork';

type Note = Parameters<typeof createOperationalLedgerEntry>[0];

export function operationalBookRows<T extends { reference_id: string | null }>(rows: T[], taskId?: string): T[] {
  return taskId ? rows.filter(row => row.reference_id === taskId) : rows;
}

export function operationalNoteTask(task: WorkTask | null, companyId: string, departmentId: string, folderIds: readonly string[]): string | null {
  if (!task || !task.id || task.raw.id !== task.id || task.raw.company_id !== companyId) return null;
  const raw = task.raw as { department_id?: string | null };
  // CORE resolves the actual department from the folder hierarchy. The UI never guesses.
  if (raw.department_id && raw.department_id !== departmentId) return null;
  return task.raw.folder_id && folderIds.includes(task.raw.folder_id) ? task.id : null;
}

export function OperationalBook({ companyId, departmentId, folderIds, task, onClose }: {
  companyId: string | null; departmentId: string; folderIds: readonly string[]; task: WorkTask | null; onClose: () => void;
}) {
  const identity = usePersonalSourceKey();
  const demo = useDemoScopeActive();
  const user = useSessionStore(s => s.user);
  const company = useScopeCompanyId();
  const rolePreview = useOsShellStore(s => s.rolePreview);
  const scope = universeNavigationScope();
  const initialScope = useRef(scope);
  const current = capturePersonalSourceScope(identity);
  const valid = Boolean(user?.id && user.tenant_id && companyId && companyId === company &&
    !demo && !isDemoSessionUser(user) && !isLocalDemoFallback() && rolePreview === 'owner' && scope === initialScope.current);
  const qc = useQueryClient();
  const key = ['operational-book', identity, companyId, scope] as const;
  const query = useQuery({
    queryKey: key,
    enabled: valid,
    retry: false,
    staleTime: 0,
    queryFn: async () => {
      if (!valid || !companyId || !current() || universeNavigationScope() !== scope) throw new Error('Arbeitskontext geändert');
      const data = await fetchOperationalState(companyId);
      if (!current() || universeNavigationScope() !== scope) throw new Error('Arbeitskontext geändert');
      return data;
    },
  });
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<Note | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) {
      if (typeof node.showModal === 'function') node.showModal();
      else node.setAttribute('open', '');
    }
    return () => { if (node?.open && typeof node.close === 'function') node.close(); };
  }, []);
  const taskId = companyId ? operationalNoteTask(task, companyId, departmentId, folderIds) : null;
  const canWrite = valid && query.isSuccess && !query.data.is_demo && Boolean(taskId || (!task && departmentId));
  const save = async () => {
    if (!canWrite || !companyId || busy.current || !current() || universeNavigationScope() !== scope) return;
    if (!pending && !note.trim()) return;
    if (!pending && typeof crypto?.randomUUID !== 'function') {
      setFeedback({ kind: 'error', text: 'Sichere Auftragskennung nicht verfügbar. Keine Notiz gesendet.' });
      return;
    }
    const payload: Note = pending ?? {
      company_id: companyId, department_id: departmentId,
      idempotency_key: 'note-' + crypto.randomUUID(),
      kind: 'operational_note', station: departmentId, label: note.trim(),
      amount_cents: 0, safety_level: 'routine', reference_id: taskId,
    };
    busy.current = true;
    setSaving(true);
    setPending(payload);
    setFeedback(null);
    try {
      const result = await createOperationalLedgerEntry(payload);
      if (!current() || universeNavigationScope() !== scope) return;
      if (result.ledger_entry.reference_id !== payload.reference_id || result.ledger_entry.label !== payload.label) {
        throw new Error('Speicherbestätigung passt nicht zur Notiz');
      }
      setPending(null);
      setNote('');
      setFeedback({ kind: 'success', text: 'Durch CORE bestätigt.' });
      await qc.invalidateQueries({ queryKey: key, exact: true });
    } catch {
      if (current() && universeNavigationScope() === scope) setFeedback({ kind: 'error', text: 'Speicherung nicht bestätigt. Wiederholen prüft denselben Auftrag.' });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  if (typeof document === 'undefined') return null;
  const data = valid && query.isSuccess ? query.data : null;
  const rows = task && !taskId ? [] : operationalBookRows(data?.ledger_entries ?? [], taskId ?? undefined);
  return createPortal(
    <dialog ref={dialog} className="wk-operational-book" aria-label="Betriebsbuch" data-testid="wk-operational-book"
      onCancel={e => { e.preventDefault(); if (!busy.current && (!pending || window.confirm('Speicherung nicht bestätigt. Betriebsbuch schließen?'))) onClose(); }}>
      <header>
        <div><p className="wk-operational-book__eyebrow">CORE · Betriebsbuch</p><h2>{valid && taskId && task ? task.title : 'Betriebliche Ereignisse'}</h2></div>
        <button type="button" onClick={() => { if (!pending || window.confirm('Die Speicherung ist noch nicht bestätigt. Prüfe den CORE-Stand, bevor du die Notiz erneut anlegst. Betriebsbuch schließen?')) onClose(); }} disabled={saving} aria-label="Betriebsbuch schließen">Schließen</button>
      </header>
      {!valid ? <p role="status">In dieser Ansicht ist kein bestätigter CORE-Firmenkontext verfügbar. Keine Live-Daten.</p>
        : query.isPending ? <p role="status">Betriebsbuch wird geladen …</p>
        : query.isError ? <p role="alert">Betriebsbuch nicht verfügbar. <button type="button" onClick={() => void query.refetch()}>Neu laden</button></p>
        : data ? <>
          <p className="wk-operational-book__eyebrow">CORE · {data.is_demo ? 'Demo-Daten' : 'Bestätigter Stand'} · {data.totals_scope === 'accessible_departments' ? 'Zugängliche Abteilungen' : 'Aktueller Firmenkontext'}</p>
          <p>Letzte verfügbare Einträge{task ? ' zu dieser Aufgabe' : ''}. Die Übersicht ist begrenzt, kein vollständiger Verlauf.</p>
          <ul className="wk-operational-book__entries">
            {rows.map(row => <li key={row.id}><strong>{row.label}</strong><small>{row.created_at} · {row.actor_name}{row.amount_cents ? ' · ' + (row.amount_cents / 100).toLocaleString('de-DE', { style: 'currency', currency: row.currency }) : ''}</small></li>)}
          </ul>
          {!rows.length ? <p>Keine passenden Einträge im aktuellen Überblick.</p> : null}
          {canWrite ? <form onSubmit={e => { e.preventDefault(); void save(); }}>
            <label htmlFor="wk-operational-note">Betriebsnotiz{task ? ' zu dieser Aufgabe' : ''}</label>
            <small>Gemeinsamer Abteilungseintrag. Keine privaten Informationen eintragen.</small>
            <textarea id="wk-operational-note" value={note} onChange={e => setNote(e.target.value)} maxLength={240} rows={3} disabled={saving || Boolean(pending)} />
            <button type="submit" disabled={saving || (!note.trim() && !pending)}>{saving ? 'Speichert …' : pending ? 'Denselben Auftrag erneut prüfen' : 'Notiz verbindlich speichern'}</button>
            {feedback ? <p role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.text}</p> : null}
            {pending && !saving ? <small>Vor einem neuen Auftrag nach einem Abbruch erst den gespeicherten Stand prüfen.</small> : null}
          </form> : <p>Notizen sind hier nur bei eindeutig bestätigtem Firmen- und Aufgabenbezug möglich.</p>}
        </> : null}
    </dialog>, document.body);
}
