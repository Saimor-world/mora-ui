'use client';

import { useState } from 'react';
import { Check, Mail, Orbit, RotateCcw } from 'lucide-react';
import type { MindAction, MindSignal } from '@/lib/mora/localMind';
import { useMindActions } from '@/lib/mora/useMindActions';
import './needs-list.css';

/**
 * „Brauchen dich“ – eine Liste, überall gleich (Pult, Heute).
 * Signale kommen aus der einen Engine (localMind attentionSignals); Aktionen laufen über useMindActions.
 */
export function NeedsList({ signals, onNavigate, hot, onHot, onPick, empty = 'Nichts offen. Genieß die Ruhe.' }: {
  signals: MindSignal[];
  onNavigate: (id: string) => void;
  hot?: string | null;
  onHot?: (id: string | null) => void;
  /** Zeigt die Sache mit allem, was dazugehört, ohne die Ansicht zu wechseln. */
  onPick?: (id: string) => void;
  empty?: string;
}) {
  const run = useMindActions(onNavigate);
  const [notes, setNotes] = useState<Record<string, { note: string; undo?: () => void }>>({});
  const act = async (id: string, a: MindAction) => {
    const r = await run(a);
    setNotes((m) => ({ ...m, [id]: { note: r.note, undo: r.undo } }));
  };
  const openPlanet = (dep: string) => {
    const el = document.querySelector<HTMLElement>(`[data-planet-key="${dep}"]`);
    if (el) el.click(); else onNavigate('universe');
  };
  if (!signals.length) return <p className="cdeck__quiet">{empty}</p>;
  return (
    <ul className="needs">
      {signals.map((n) => {
        const done = notes[n.id];
        const leave = () => onHot?.(null);
        return (
          <li key={n.id} data-done={done ? 'true' : undefined} data-signal-id={n.id} data-kind={n.kind} data-hot={hot === n.id ? 'true' : undefined}
            onMouseEnter={() => onHot?.(n.id)} onMouseLeave={leave} onFocus={() => onHot?.(n.id)} onBlur={leave}>
            <i className="cdeck__kind" aria-hidden="true" />
            <span className="cdeck__need">
              {onPick && !['gap', 'department'].includes(n.kind) ? <button type="button" className="needs__pick" onClick={() => onPick(n.id)}>{n.title}</button> : <strong>{n.title}</strong>}
              <small>{done ? done.note : n.why}</small>
            </span>
            {done?.undo ? (
              <button type="button" className="cdeck__act" data-quiet="true" onClick={() => { done.undo?.(); setNotes((m) => { const c = { ...m }; delete c[n.id]; return c; }); }}><RotateCcw size={13} aria-hidden /> Zurück</button>
            ) : done ? <Check size={16} className="cdeck__ok" aria-hidden /> : n.action ? (
              <button type="button" className="cdeck__act" onClick={() => void act(n.id, n.action!)} title={n.action.explanation} data-effect={n.action.effect}>
                {n.action.kind === 'draft-reply' ? 'Entwurf' : n.action.kind === 'complete-task' ? 'Abhaken' : n.action.kind === 'open-mail' ? <><Mail size={13} aria-hidden /> Öffnen</> : n.action.label}
              </button>
            ) : n.department ? (
              <button type="button" className="cdeck__act" data-quiet="true" onClick={() => openPlanet(n.department!)} title="Zur Abteilung"><Orbit size={13} aria-hidden /> Ansehen</button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
