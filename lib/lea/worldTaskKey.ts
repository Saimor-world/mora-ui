'use client';
import { useMemo } from 'react';
import { useSessionStore } from '@/lib/store/sessionStore';

export const worldTaskQueryKey = (companyId: string | null, tenantId: string | undefined, userId: string | undefined, generation: number) =>
  ['lea-world', 'tasks', companyId, tenantId, userId, generation] as const;

export function useWorldTaskQueryKey(companyId: string | null) {
  const tenant = useSessionStore(s => s.user?.tenant_id);
  const user = useSessionStore(s => s.user?.id);
  const generation = useSessionStore(s => s.sessionGeneration);
  const local = typeof window !== 'undefined' && process.env.NODE_ENV !== 'test' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  return useMemo(() => worldTaskQueryKey(companyId, tenant || (local ? 'tenant-demo' : undefined), user || (local ? 'user-demo-local' : undefined), generation), [companyId, tenant, user, generation, local]);
}
