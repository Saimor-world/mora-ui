import { create } from 'zustand';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useDemoStore, resolveScopeCompany } from '@/lib/demo/demoStore';
import { useNavStore } from '@/lib/store/navStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';

/** Navigation context only, never a substitute for CORE authorization. */
export function universeNavigationScope(): string {
  const { user, sessionGeneration } = useSessionStore.getState();
  const { demoCompanyId: demo, scopeGeneration: demoGeneration } = useDemoStore.getState();
  const company = resolveScopeCompany(demo, (user as { active_company_id?: string | null } | null)?.active_company_id ?? null, useNavStore.getState().activeCompanyId);
  return JSON.stringify([user?.tenant_id, user?.id, sessionGeneration, company, demo, demoGeneration, useOsShellStore.getState().rolePreview]);
}

/** Ziel, das das Universe beim nächsten Öffnen zeigen soll (z. B. aus Wissen). `from: 'home'` = Anflug vom Home-Himmel. */
export interface UniverseTarget { planetId: string; moonId?: string | null; starId?: string | null; docId?: string; taskId?: string | null; from?: 'home' | 'post' | 'bridge' | 'today'; scopeKey?: string }
interface S {
  target: UniverseTarget | null;
  show: (t: UniverseTarget) => void;
  take: () => UniverseTarget | null;
  /** Rückflug: Home startet nah an diesem Planeten und fährt hinaus (Umkehr des Anflugs). */
  returning: string | null;
  returnTo: (planetId: string) => void;
  takeReturn: () => string | null;
}
export const useUniverseFocus = create<S>((set, get) => ({
  target: null,
  show: (t) => set({ target: t }),
  take: () => { const t = get().target; if (t) set({ target: null }); return t?.from === 'post' && t.scopeKey !== universeNavigationScope() ? null : t; },
  returning: null,
  returnTo: (planetId) => set({ returning: planetId }),
  takeReturn: () => { const r = get().returning; if (r) set({ returning: null }); return r; },
}));
