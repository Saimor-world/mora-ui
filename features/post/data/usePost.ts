'use client';
import { useQuery } from '@tanstack/react-query';
import { coreGet, normalizeList } from '@/lib/api/http';
import { capturePersonalSourceScope, useDemoScopeActive, usePersonalSourceKey } from '@/lib/demo/demoSourceGuard';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { OriginalMailError } from '../originalMail';

/** Same CORE contracts the legacy Mail / Calendar apps read — wrapped as React Query. */
export interface PostMessage { lab_draft_authorized?: boolean; id: string; company_id?: string; subject?: string; from_addr?: string; /** Nur wenn SAIMÔR im selben Gespräch antworten kann. */ reply_to?: string | null; from?: string; date?: string; snippet?: string; body_text?: string; read?: boolean }
export interface PostEvent { id: string; title: string; date: string; time?: string; duration?: number }

/** null = CORE gave no answer (offline / not configured) — never shown as "empty". */
async function readList<T>(path: string, keys: string[], identity: string): Promise<T[] | null> {
  const data = await coreGet(path, { isOptional: true, throwAuthErrors: true, dedupeScope: identity });
  if (data == null) return null;
  return normalizeList<T>(data, keys);
}

export function usePostInbox() {
  const company = useScopeCompanyId();
  const tenant = useSessionStore((s) => s.user?.tenant_id ?? null);
  const demo = useDemoScopeActive();
  const identity = usePersonalSourceKey();
  return useQuery({
    queryKey: ['os', 'post', 'inbox', tenant, demo, identity, company],
    gcTime: 0,
    // Demo-Bühne: kein echtes Postfach.
    queryFn: async () => {
      if (demo) return [] as PostMessage[];
      const current = capturePersonalSourceScope(identity);
      if (!current()) return null;
      const data = await readList<PostMessage>('/v3/mail/messages' + (company ? '?company_id=' + encodeURIComponent(company) : ''), ['messages', 'items', 'data'], identity);
      return current() ? data?.filter(mail => mail.company_id == null || mail.company_id === company) ?? null : null;
    },
    enabled: Boolean(tenant),
    staleTime: 60_000,
  });
}

export function usePostCalendar() {
  const company = useScopeCompanyId();
  const tenant = useSessionStore((s) => s.user?.tenant_id ?? null);
  const demo = useDemoScopeActive();
  const identity = usePersonalSourceKey();
  return useQuery({
    queryKey: ['os', 'post', 'calendar', tenant, demo, identity, company],
    gcTime: 0,
    queryFn: async () => {
      if (demo) return [] as PostEvent[];
      const current = capturePersonalSourceScope(identity);
      if (!current()) return null;
      const data = await readList<PostEvent>('/v3/calendar/events', ['events', 'appointments', 'calendar', 'data'], identity);
      return current() ? data : null;
    },
    enabled: Boolean(tenant),
    staleTime: 60_000,
  });
}

export function useOriginalMail(id: string | null, live: boolean) {
  const user = useSessionStore(s => s.user);
  const company = useScopeCompanyId();
  const demo = useDemoScopeActive();
  const identity = usePersonalSourceKey();
  return useQuery({
    queryKey: ['os', 'post', 'original', user?.tenant_id, user?.id, company, id, identity],
    gcTime: 0,
    enabled: Boolean(live && !demo && id && user?.tenant_id && user.id),
    retry: false,
    queryFn: async (): Promise<PostMessage> => {
      const current = capturePersonalSourceScope(identity);
      if (!live || !id || !current()) throw new OriginalMailError('unavailable');
      const mail = await coreGet(`/v3/mail/messages/${encodeURIComponent(id)}` + (company ? '?company_id=' + encodeURIComponent(company) : ''), { throwAuthErrors: true, dedupeScope: identity });
      if (!current()) throw new OriginalMailError('unavailable');
      // null = keine Antwort (offline); eine andere Kennung ist nie das angeforderte Original.
      if (!mail) throw new OriginalMailError('failed');
      if (mail.id !== id) throw new OriginalMailError('unavailable');
      if (company && mail.company_id !== company) throw new OriginalMailError('unavailable');
      return mail;
    },
  });
}
