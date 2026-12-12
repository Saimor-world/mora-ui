'use client';
import { useId, useRef, useState } from 'react';
import { PanelsTopLeft } from 'lucide-react';
import { usePaneStore } from '@/lib/store/paneStore';

/** Uses the existing window manager. No parallel open-window state or app loader. */
export function BridgeWindowList() {
  const panes = usePaneStore(s => s.panes);
  const active = usePaneStore(s => s.activePaneId);
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const windows = panes.filter(p => p.id.startsWith('os-'));
  if (!windows.length) return null;
  const minimized = windows.filter(p => p.minimized).length;
  return (
    <div className="bridge-windows"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
      }}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !expanded) return;
        event.stopPropagation();
        setExpanded(false);
        trigger.current?.focus();
      }}>
      <button ref={trigger} type="button" className="bridge__chip" aria-controls={listId}
        aria-expanded={expanded} aria-label={`Fenster: ${windows.length - minimized} sichtbar, ${minimized} minimiert`}
        onClick={() => setExpanded(value => !value)}>
        <PanelsTopLeft size={15} aria-hidden="true" /><span>Fenster</span><b aria-hidden="true">{windows.length}</b>
      </button>
      {expanded ? (
        <ul className="bridge-windows__list" id={listId} aria-label="Arbeitsfenster">
          {windows.map(pane => (
            <li key={pane.id}>
              <button type="button" aria-current={active === pane.id && !pane.minimized ? 'true' : undefined}
                onClick={() => {
                  const manager = usePaneStore.getState();
                  if (pane.minimized) manager.restorePane(pane.id);
                  else manager.focusPane(pane.id);
                  setExpanded(false);
                  trigger.current?.focus();
                }}>
                <span>{pane.title}</span><small>{pane.minimized ? 'Minimiert' : active === pane.id ? 'Im Vordergrund' : 'Offen'}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
