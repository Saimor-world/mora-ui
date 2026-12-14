'use client';
import React, { useContext, useState } from 'react';
import { QueryClientContext, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, CalendarDays } from 'lucide-react';
import type { TodayMailItem } from '@/lib/api/todayClient';
import type { WorldTask } from '@/lib/lea/world';
import { useDayActions } from '@/lib/lea/useDayActions';
import { useWorldTaskQueryKey } from '@/lib/lea/worldTaskKey';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';

/**
 * Arbeiten auf der Brücke. Nur additiv: lesen, einen Antwortentwurf (nur Sitzung, kein Versand) vorbereiten,
 * Aufgaben abhaken, Termine öffnen. Alles andere öffnet in seiner App.
 */
export function BridgeReader({ mail, onClose, onOpen }: { mail: TodayMailItem; onClose: () => void; onOpen: () => void }) {
  const [draft, setDraft] = useState('');
  const who = (mail.from || mail.from_addr || '').split('·')[0].trim();
  return <section className="bridge-letter bridge-letter--read" aria-label="Nachricht auf der Brücke" data-testid="bridge-reader">
    <button type="button" onClick={onClose} data-testid="peek-close"><ArrowLeft size={15} aria-hidden /> Post</button>
    <strong>{who || 'Absender unbekannt'}</strong>
    <h3>{mail.subject || '(ohne Betreff)'}</h3>
    <p>{mail.snippet || 'Der Text ist hier nicht verfügbar – in der Post öffnen.'}</p>
    <textarea aria-label="Antwortentwurf" placeholder="Antwort vorbereiten …" rows={2} value={draft} onChange={e => setDraft(e.target.value)} />
    <div className="bridge-letter__act">
      <small>{draft.trim() ? 'Entwurf nur in dieser Sitzung · wird nicht gesendet' : 'Senden geschieht nur in der Post'}</small>
      <button type="button" onClick={onOpen}>In der Post öffnen <ArrowRight size={14} aria-hidden /></button>
    </div>
  </section>;
}

function Check_({ id, title, onDone }: { id: string; title: string; onDone: (id: string, undo: () => void) => void }) {
  const company = useScopeCompanyId();
  const qc = useQueryClient();
  const key = useWorldTaskQueryKey(company);
  const { setDone } = useDayActions(company);
  const [busy, setBusy] = useState(false);
  const task = qc.getQueryData<WorldTask[]>(key)?.find(t => t.id === id);
  if (!task) return null;
  return <button type="button" className="bridge-check" disabled={busy} aria-label={`Erledigt: ${title}`} title="Erledigt" data-testid={`bridge-done-${id}`}
    onClick={async e => { e.stopPropagation(); setBusy(true); const ok = await setDone(task, true); setBusy(false); if (ok) onDone(id, () => void setDone(task, false)); }}>
    <Check size={12} strokeWidth={2.4} aria-hidden />
  </button>;
}
/** Abhaken nur, wenn die Aufgabe im geladenen Bestand liegt und ein Datencache da ist. */
export function TaskCheck(props: { id: string; title: string; onDone: (id: string, undo: () => void) => void }) {
  return useContext(QueryClientContext) ? <Check_ {...props} /> : null;
}

export function EventRow({ id, when, label, date }: { id: string; when: string; label: string; date?: string }) {
  return <button type="button" data-testid={`bridge-event-${id}`} onClick={() => openLegacyApp('calendar', { date })} title={label}>
    <i className="bridge-event__i" aria-hidden><CalendarDays size={12} /></i><span>{label}</span><small>{when}</small>
  </button>;
}
