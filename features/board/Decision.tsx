'use client';
import React, { useState } from 'react';
import { Gavel } from 'lucide-react';
import { useDayActions } from '@/lib/lea/useDayActions';
import { eventTime } from '@/lib/links/taskHistory';
import type { WorldTask } from '@/lib/lea/world';

/** Was zu dieser Aufgabe entschieden ist: ein Satz, von einem Menschen, jederzeit änderbar. Der vorige bleibt im Verlauf. */
export function Decision({ task, companyId }: { task: WorldTask; companyId: string | null }) {
  const { decide } = useDayActions(companyId), now = task.decision ?? null;
  const [draft, setDraft] = useState<string | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState('');
  const save = async (text: string) => {
    if (busy) return;
    if (text.trim() === (now?.text ?? '')) return setDraft(null);
    setBusy(true); setFailed('');
    const ok = await decide(task, text.trim()); setBusy(false);
    if (ok) setDraft(null); else setFailed(text.trim() ? 'Nicht gespeichert. Dein Text steht noch hier.' : 'Konnte nicht aufgehoben werden. Bitte noch einmal.');
  };
  if (draft !== null) return (
    <form className="thing__decision" aria-label="Beschluss festhalten" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) void save(draft); }}>
      <label>Was ist beschlossen?<textarea autoFocus required maxLength={1000} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Zum Beispiel: Wir liefern 55 Portionen, ohne Geschirr." /></label>
      <div><button className="board__go" disabled={busy || !draft.trim()}>{busy ? 'Speichert …' : 'Festhalten'}</button><button type="button" onClick={() => { setDraft(null); setFailed(''); }}>Abbrechen</button></div>
      {failed ? <p role="alert">{failed}</p> : null}
    </form>
  );
  if (!now) return <div className="thing__decision"><button type="button" onClick={() => setDraft('')}>Beschluss festhalten</button></div>;
  return (
    <section className="thing__decision" data-set="true" aria-label="Beschlossen" data-testid="thing-decision">
      <h4><Gavel size={15} aria-hidden /> Beschlossen</h4>
      <p>{now.text}</p>
      <small>{[now.mine ? 'von dir' : now.actor_name ? `von ${now.actor_name}` : '', eventTime(now.at)].filter(Boolean).join(', ')}</small>
      <div><button type="button" disabled={busy} onClick={() => setDraft(now.text)}>Ändern</button><button type="button" disabled={busy} onClick={() => void save('')}>Aufheben</button></div>
      {failed ? <p role="alert">{failed}</p> : null}
    </section>
  );
}
