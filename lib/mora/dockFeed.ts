import type { TodaySnapshot, TodaySourceMeta } from '@/lib/api/todayClient';

export type DockFeed = 'preview' | 'cached' | 'core';

export function dockFeed(snapshot: TodaySnapshot | null, source: TodaySourceMeta | undefined, cached: boolean): DockFeed | undefined {
  if (!snapshot || !source?.complete || (source.status !== 'ok' && source.status !== 'empty')) return;
  const scope = snapshot.requested_scope;
  if (!scope?.company_id || !source.scope || source.scope.tenant_id !== scope.tenant_id) return;
  if (source.scope.level === 'company' && scope.company_id !== source.scope.company_id) return;
  if (source.scope.level === 'user' && scope.user_id !== source.scope.user_id) return;
  if (source.scope.level !== 'company' && source.scope.level !== 'user') return;
  if (source.scope.company_id && scope.company_id !== source.scope.company_id) return;
  if (source.scope.level === 'user' && !scope.user_id) return;
  if (scope.company_id === 'company-local-demo' || scope.company_id.startsWith('demo-') || source.connection === 'local-hq') return 'preview';
  return cached ? 'cached' : 'core';
}

export function dockFeedLabel(feed?: DockFeed) {
  return feed === 'preview' ? 'Beispieldaten' : feed === 'cached' ? 'Letzter gespeicherter Stand' : feed === 'core' ? 'Aus CORE' : '';
}
