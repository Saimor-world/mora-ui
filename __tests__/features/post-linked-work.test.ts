import { linkedWork } from '@/features/post/data/linkedWork';
import type { TodaySnapshot, TodayTask } from '@/lib/api/todayClient';

const scope = { tenantId: 'tenant-a', userId: 'user-a', companyId: 'company-a' };
const task: TodayTask = { id: 'task-a', title: 'Angebot prüfen', status: 'backlog', source: { kind: 'mail', mail_id: 'mail-a' } };
const unlinked: TodayTask = { id: 'task-b', title: 'Angebot prüfen', status: 'backlog' };
const snapshot = {
  requested_scope: { tenant_id: 'tenant-a', user_id: 'user-a', company_id: 'company-a' },
  tasks: { status: 'ok', complete: true, scope: { level: 'company', tenant_id: 'tenant-a', company_id: 'company-a' },
    items: [task, unlinked, { ...task, id: 'done', status: 'done' }], due_today: [task], overdue: [task] },
} as unknown as TodaySnapshot;

it('uses only explicit CORE mail references, deduplicates IDs, and excludes done work', () => {
  expect(linkedWork(snapshot, scope)).toEqual([task]);
});
it('rejects another tenant, user or company even with matching task IDs', () => {
  expect(linkedWork(snapshot, { ...scope, tenantId: 'tenant-b' })).toEqual([]);
  expect(linkedWork(snapshot, { ...scope, userId: 'user-b' })).toEqual([]);
  expect(linkedWork(snapshot, { ...scope, companyId: 'company-b' })).toEqual([]);
});
it('rejects stale, incomplete and inconsistent source scopes', () => {
  expect(linkedWork({ ...snapshot, tasks: { ...snapshot.tasks, status: 'stale' } }, scope)).toEqual([]);
  expect(linkedWork({ ...snapshot, tasks: { ...snapshot.tasks, complete: false } }, scope)).toEqual([]);
  expect(linkedWork({ ...snapshot, tasks: { ...snapshot.tasks, scope: { ...snapshot.tasks.scope, company_id: 'other' } } }, scope)).toEqual([]);
  expect(linkedWork(null, scope)).toEqual([]);
});
