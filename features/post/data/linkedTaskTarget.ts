import type { TodayTask } from '@/lib/api/todayClient';
import type { WorldTask } from '@/lib/lea/world';
import { hasMail } from '@/lib/links/mailSource';
import type { UniverseTarget } from '@/lib/lea/universeFocus';

type TaskLocation = WorldTask & { department_id?: string | null };
type World = {
  enabled: boolean; loading: boolean; failed: boolean; tasksUnavailable: boolean;
  companyId: string | null;
  tasks: TaskLocation[];
  finder: ReadonlyArray<{ id: string; kind: string; moons: ReadonlyArray<{ id: string }> }>;
};

/** Never guess the destination. Today proves the relationship, the existing World resolves its location. */
export function linkedTaskTarget(task: TodayTask, mailId: string, companyId: string | null, world: World, scopeKey: string): UniverseTarget | null {
  if (!companyId || !scopeKey || !mailId || !world.enabled || world.loading || world.failed || world.tasksUnavailable || world.companyId !== companyId) return null;
  if (task.source?.kind !== 'mail' || !hasMail(task.source, mailId)) return null;
  const actual = world.tasks.find(t => t.id === task.id);
  if (!actual || actual.status === 'done' || actual.source?.kind !== 'mail' || !hasMail(actual.source, mailId) || (actual.company_id && actual.company_id !== companyId)) return null;
  const depts = world.finder.filter(p => p.kind === 'department');
  const folder = actual.folder_id;
  const department = actual.department_id;
  const byFolder = folder ? depts.filter(p => p.moons.some(m => m.id === folder)) : [];
  if (folder && byFolder.length !== 1) return null;
  const byDept = department ? depts.find(p => p.id === department) : undefined;
  if (department && !byDept) return null;
  if (byDept && byFolder[0] && byDept.id !== byFolder[0].id) return null;
  const planet = byFolder[0] ?? byDept;
  if (!planet) return null;
  return { planetId: planet.id, taskId: actual.id, from: 'post', scopeKey };
}
