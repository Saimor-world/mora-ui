'use client';

import { coreRequest, CoreError } from '@/lib/api/http';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useMemo } from 'react';
import { useDemoStore } from '@/lib/demo/demoStore';
import { invalidateToday } from '@/lib/os/useScopedToday';
import { isUniverseV2Enabled } from '@/lib/universe/morgen';
import { ContinuityPanel, type ContinuityRequest } from './ContinuityPanel';

async function call(path: string, body?: object): Promise<unknown> {
  try {
    const result = await coreRequest(path, { method: body ? 'POST' : 'GET', body, throwAuthErrors: true });
    if (!result) throw new Error('Kalender-Fäden sind nicht verfügbar.');
    return typeof result === 'object' && 'data' in result ? result.data : result;
  } catch (error) {
    if (error instanceof CoreError && error.status === 409) {
      throw new Error('Der Vorschlag hat sich geändert. Bitte Kalender erneut prüfen.');
    }
    throw new Error('Kalender-Fäden sind nicht verfügbar. Prüfe Anmeldung und Kalenderverbindung.');
  }
}

/** Calendar continuity belongs to the authenticated person, never the demo company. */
function makeRequest(tenant: string, userId: string, generation: number, demoGeneration: number): ContinuityRequest {
  const assertScope = () => {
    const session = useSessionStore.getState();
    const demo = useDemoStore.getState();
    if (demo.demoCompanyId) throw new Error('Kalender-Fäden sind in der Demo nicht verfügbar.');
    if (session.user?.tenant_id !== tenant || session.user?.id !== userId ||
        session.sessionGeneration !== generation || demo.scopeGeneration !== demoGeneration) {
      throw new Error('Der Arbeitskontext hat sich geändert. Bitte den Stand neu laden.');
    }
  };
  const scopedCall = async (path: string, body?: object) => {
    assertScope();
    const result = await call(path, body);
    assertScope();
    return result;
  };
  return async (operation, body) => {
    if (operation === 'list') return scopedCall('/v3/continuity/threads');
    if (operation === 'scan') {
      const start = new Date().toISOString().slice(0, 10);
      const end = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
      await scopedCall(`/v1/calendar/fabric/sync?start_date=${start}&end_date=${end}`, {});
      return scopedCall('/v3/continuity/calendar/scan', {});
    }
    if (!body) throw new Error('Vorschlag fehlt.');
    const receipt = await scopedCall(`/v3/continuity/threads/${encodeURIComponent(body.id)}/approve`, { proposal_hash: body.proposal_hash });
    // The existing CORE receipt is the authority; do not invent a company task.
    if (receipt && typeof receipt === 'object' && 'task_id' in receipt && typeof receipt.task_id === 'string' && receipt.task_id.trim()) invalidateToday();
    return receipt;
  };
}

export function CalendarContinuity() {
  const user = useSessionStore(state => state.user);
  const generation = useSessionStore(state => state.sessionGeneration);
  const demo = useDemoStore(s => s.demoCompanyId);
  const demoGeneration = useDemoStore(s => s.scopeGeneration);
  const tenant = user?.tenant_id ?? '';
  const userId = user?.id ?? '';
  const request = useMemo(() => makeRequest(tenant, userId, generation, demoGeneration), [tenant, userId, generation, demoGeneration]);
  if (!user || !tenant || !userId || demo) return null;
  if (isUniverseV2Enabled()) {
    // Universe v2: Fäden sind ein Werkzeug, kein Hauptinhalt – zugeklappt als ruhige Zeile unter „Heute“.
    return <details className="uv2-faeden" data-uv2-faeden>
      <summary><span>Kalender-Fäden</span><em>Vorbereitung für die nächsten drei Tage</em></summary>
      <ContinuityPanel key={`${tenant}:${userId}:${generation}:${demoGeneration}`} request={request} />
    </details>;
  }
  return <div className="mt-6 rounded-2xl border border-white/10 p-4 text-sm text-white/75 [&_button]:m-1 [&_button]:rounded-lg [&_button]:border [&_button]:border-white/20 [&_button]:px-3 [&_button]:py-2 [&_p]:my-2 [&_article]:mt-4">
    <ContinuityPanel key={`${tenant}:${userId}:${generation}:${demoGeneration}`} request={request} />
  </div>;
}
