'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { coreGet } from '@/lib/api/http';
import type { NightwatchIncidentItem } from '@/lib/openflow/nightwatch';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import { NightRound } from './NightRound';
import { isCritical, rollVisit, visitDelay, VISIT_KEY, type VisitState } from '@/lib/nightwatch/visit';

function readState(): VisitState | null {
  try { return JSON.parse(window.localStorage.getItem(VISIT_KEY) || 'null'); } catch { return null; }
}
function writeState(s: VisitState) {
  try { window.localStorage.setItem(VISIT_KEY, JSON.stringify(s)); } catch { /* private mode */ }
}

/**
 * Die Nachtwache lässt sich überall ansprechen, wo man angemeldet ist. Von selbst kommt sie nur mit `visits`:
 * einmal am Tag etwa fünf Minuten nach dem ersten Öffnen, sofort bei einem kritischen Vorfall.
 */
export function NightwatchVisit({ enabled, visits = false, navigate }: { enabled: boolean; visits?: boolean; navigate: (id: string) => void }) {
  const open = useOsShellStore((s) => s.nightwatchOpen);
  const setOpen = useOsShellStore((s) => s.setNightwatchOpen);
  const [state, setState] = useState<VisitState | null>(null);
  const q = useQuery({
    queryKey: ['os', 'nightwatch', 'night-report', universeNavigationScope()],
    queryFn: async () => {
      const data = await coreGet('/v3/nightwatch/incidents?include_resolved=true', { isOptional: true });
      return data == null ? null : (Array.isArray(data) ? data as NightwatchIncidentItem[] : []);
    },
    enabled: enabled && (visits || open),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
  });
  const critical = Boolean(q.data?.some(isCritical));

  useEffect(() => {
    if (!enabled || !visits) return;
    const s = rollVisit(readState(), new Date());
    writeState(s); setState(s);
  }, [enabled, visits]);

  useEffect(() => {
    if (!enabled || !visits || !state || !q.isFetched) return;
    const delay = visitDelay(state, new Date(), critical);
    if (delay == null) return;
    const t = window.setTimeout(() => setOpen(true), delay);
    return () => window.clearTimeout(t);
  }, [enabled, visits, state, critical, q.isFetched, setOpen]);

  const dismiss = useCallback(() => {
    setOpen(false);
    if (state) { const next = { ...state, dismissed: true }; writeState(next); setState(next); }
  }, [setOpen, state]);

  if (!enabled || !open) return null;
  return <NightRound incidents={q.isSuccess ? q.data ?? null : null} loading={q.isLoading} critical={critical} onClose={dismiss} navigate={navigate}
    onOverview={visits ? () => { dismiss(); openLegacyApp('nightwatch'); } : undefined} />;
}
