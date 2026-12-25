'use client';
import { useQuery } from '@tanstack/react-query';
import { fetchOperationalState } from '@/lib/api/operationalClient';
import { isLocalDemoFallback } from '@/lib/api/http';
import { capturePersonalSourceScope, useDemoScopeActive, usePersonalSourceKey } from '@/lib/demo/demoSourceGuard';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import { isDemoSessionUser } from '@/lib/hooks/useIsSaimorInternal';

/** Shared read-only projection of CORE. No local ledger, no fallback figures. */
export function useOperationalBook(expectedCompany?: string | null, enabled = true, initialScope?: string) {
  const identity = usePersonalSourceKey();
  const demo = useDemoScopeActive();
  const user = useSessionStore(s => s.user);
  const companyId = useScopeCompanyId();
  const rolePreview = useOsShellStore(s => s.rolePreview);
  const scope = universeNavigationScope();
  const current = capturePersonalSourceScope(identity);
  const valid = Boolean(user?.id && user.tenant_id && companyId &&
    (expectedCompany === undefined || companyId === expectedCompany) &&
    !demo && !isDemoSessionUser(user) && !isLocalDemoFallback() &&
    rolePreview === 'owner' && (initialScope === undefined || initialScope === scope));
  const key = ['operational-book', identity, companyId, scope] as const;
  const query = useQuery({
    queryKey: key,
    enabled: valid && enabled,
    retry: false,
    staleTime: 20_000,
    queryFn: async () => {
      if (!valid || !enabled || !companyId || !current() || universeNavigationScope() !== scope) throw new Error('Arbeitskontext geändert');
      const data = await fetchOperationalState(companyId);
      if (!current() || universeNavigationScope() !== scope) throw new Error('Arbeitskontext geändert');
      return data;
    },
  });
  const data = valid && enabled && query.isSuccess && !query.data.is_demo ? query.data : null;
  return { companyId, scope, current, valid, key, query, data };
}
