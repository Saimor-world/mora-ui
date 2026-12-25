'use client';
import React, { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { fromChatAction, type ChatAction } from '@/lib/mora/localMind';
import { useMindActions } from '@/lib/mora/useMindActions';

/**
 * MÔRA-Aktionen nach Goks drei Regeln:
 *  navigate          → ein Klick, öffnet sofort
 *  local_reversible  → ein Klick, danach „Zurück“
 *  confirm_external  → zeigt erst den Entwurf; der Klick bereitet nur vor, gesendet wird nie etwas
 */
export function MindActionCards({ actions, navigate, onDone }: { actions: ChatAction[]; navigate: (id: string) => void; onDone: () => void }) {
  const run = useMindActions(navigate);
  const [state, setState] = useState<Record<string, { note: string; undo?: () => void }>>({});
  return (
    <>
      {actions.map((c, i) => {
        const mind = fromChatAction(c);
        if (!mind) return null;
        const done = state[c.id];
        const exec = async () => {
          const r = await run(mind);
          setState((m) => ({ ...m, [c.id]: { note: r.note, undo: r.undo } }));
          if (c.kind === 'navigate' && r.ok) onDone();
        };
        return (
          <article key={c.id} className="mora-stage__card" data-kind="action" data-action-kind={c.kind} style={{ '--i': i + 1 } as React.CSSProperties} data-testid="mora-action">
            <small>{c.kind === 'confirm_external' ? 'Entwurf · nichts wird gesendet' : c.kind === 'local_reversible' ? 'Aktion · rückgängig machbar' : 'Öffnen'}</small>
            <p><strong>{c.label}</strong> {mind.explanation ? <span>{mind.explanation}</span> : null}</p>
            {done ? (
              <span className="mora-stage__done"><Check size={14} aria-hidden /> {done.note}
                {done.undo ? <button type="button" onClick={() => { done.undo?.(); setState((m) => { const n = { ...m }; delete n[c.id]; return n; }); }}><RotateCcw size={12} aria-hidden /> Zurück</button> : null}
              </span>
            ) : (
              <button type="button" onClick={() => void exec()} data-primary={c.kind === 'local_reversible' ? 'true' : undefined}>
                {c.kind === 'confirm_external' ? 'Entwurf übernehmen' : c.kind === 'local_reversible' ? c.label : 'Öffnen'}
              </button>
            )}
          </article>
        );
      })}
    </>
  );
}
