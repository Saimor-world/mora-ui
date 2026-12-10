import { linkedTaskTarget } from '@/features/post/data/linkedTaskTarget';
import type { TodayTask } from '@/lib/api/todayClient';

const task: TodayTask = { id: 'task-a', title: 'Angebot prüfen', status: 'backlog', source: { kind: 'mail', mail_id: 'mail-a' } };
const actual = { ...task, company_id: 'company-a', department_id: 'dept-a', folder_id: 'folder-a' };
const world = { enabled: true, loading: false, failed: false, tasksUnavailable: false, companyId: 'company-a',
  tasks: [actual], finder: [{ id: 'dept-a', kind: 'department', moons: [{ id: 'folder-a' }] }, { id: 'dept-b', kind: 'department', moons: [] }] };
const resolve = (w = world) => linkedTaskTarget(task, 'mail-a', 'company-a', w, 'scope-a');

it('opens the actual existing task in its department, not a second object', () => {
  expect(resolve()).toEqual({ planetId: 'dept-a', taskId: 'task-a', from: 'post', scopeKey: 'scope-a' });
});
it('rejects missing tasks, a wrong company and mismatched mail references', () => {
  expect(resolve({ ...world, tasks: [] })).toBeNull();
  expect(resolve({ ...world, companyId: 'company-b' })).toBeNull();
  expect(resolve({ ...world, tasks: [{ ...actual, source: { kind: 'mail', mail_id: 'mail-b' } }] })).toBeNull();
});
it('does not guess inaccessible or conflicting work locations', () => {
  expect(resolve({ ...world, tasks: [{ ...actual, department_id: 'dept-b' }] })).toBeNull();
  expect(resolve({ ...world, tasks: [{ ...actual, folder_id: 'missing' }] })).toBeNull();
  expect(resolve({ ...world, tasks: [{ ...actual, folder_id: '', department_id: '' }] })).toBeNull();
  expect(resolve({ ...world, tasksUnavailable: true })).toBeNull();
});
