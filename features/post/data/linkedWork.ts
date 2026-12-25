import type { TodaySnapshot, TodayTask } from '@/lib/api/todayClient';

export type WorkScope = { tenantId: string | null; userId: string | null; companyId: string | null };

/** Read-only projection of existing CORE relationships, not a second task store.
 * Today returns bounded lists, so absence here never proves that no task exists.
 */
export function linkedWork(snapshot: TodaySnapshot | null, scope: WorkScope): TodayTask[] {
  if (!snapshot || !scope.tenantId || !scope.userId) return [];
  const requested = snapshot.requested_scope;
  if (!requested || requested.tenant_id !== scope.tenantId || requested.user_id !== scope.userId || requested.company_id !== scope.companyId) return [];
  const tasks = snapshot.tasks;
  if (!tasks || tasks.status !== 'ok' || !tasks.complete || tasks.scope.tenant_id !== scope.tenantId) return [];
  if (scope.companyId ? tasks.scope.level !== 'company' || tasks.scope.company_id !== scope.companyId : tasks.scope.level !== 'tenant') return [];
  const unique = new Map<string, TodayTask>();
  for (const task of [...tasks.items, ...tasks.due_today, ...tasks.overdue]) {
    if (task?.id && task.source?.kind === 'mail' && task.source.mail_id && task.status !== 'done' && !unique.has(task.id)) unique.set(task.id, task);
  }
  return [...unique.values()];
}
