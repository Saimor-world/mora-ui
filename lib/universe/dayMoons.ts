import type { TodaySnapshot, TodaySourceMeta } from '@/lib/api/todayClient';

export type DayMoon = { id: string; kind: 'task' | 'mail' | 'event'; title: string; when?: string; taskId?: string; urgency?: 'overdue' | 'today' | 'routine' };

export function readableDaySource(source?: Pick<TodaySourceMeta, 'status' | 'complete'> | null): boolean {
  return source?.status === 'ok' && source.complete === true;
}

/** Bounded, explicitly attributed daily objects. No inferred departments or stale source claims. */
export function dayMoonsFor(snapshot: TodaySnapshot | null | undefined, max = 4): Map<string, DayMoon[]> {
  const map = new Map<string, DayMoon[]>();
  if (!snapshot) return map;
  const push = (dept: string | null | undefined, m: DayMoon) => {
    if (!dept || !m.title.trim()) return;
    const l = map.get(dept) ?? [];
    if (l.length < max && !l.some(x => x.id === m.id)) l.push(m);
    if (l.length) map.set(dept, l);
  };
  if (readableDaySource(snapshot.tasks)) {
    const seen = new Set<string>();
    for (const [tasks, urgency] of [
      [snapshot.tasks.overdue, 'overdue'],
      [snapshot.tasks.due_today, 'today'],
      [snapshot.tasks.items, 'routine'],
    ] as const) {
      for (const t of tasks ?? []) {
        if (!t.id || t.status === 'done' || seen.has(t.id)) continue;
        seen.add(t.id);
        push(t.department_id, { id: `t-${t.id}`, kind: 'task', title: t.title, when: t.due_date ?? undefined, taskId: t.id, urgency });
      }
    }
  }
  if (readableDaySource(snapshot.calendar)) {
    for (const e of snapshot.calendar.events ?? []) {
      if (!e.id || e.date !== snapshot.date || ['cancelled', 'canceled', 'abgesagt'].includes((e.status ?? '').toLowerCase())) continue;
      push(e.department_id, { id: `e-${e.id}`, kind: 'event', title: e.title, when: e.time, urgency: 'today' });
    }
  }
  if (readableDaySource(snapshot.mail)) {
    for (const m of snapshot.mail.items ?? []) {
      if (!m.id || m.read !== false) continue;
      push(m.department_id, { id: `m-${m.id}`, kind: 'mail', title: m.subject ?? '', urgency: 'routine' });
    }
  }
  return map;
}

export function planetDayActivity(moons?: DayMoon[]): 'overdue' | 'today' | 'routine' | undefined {
  if (moons?.some(m => m.urgency === 'overdue')) return 'overdue';
  if (moons?.some(m => m.urgency === 'today')) return 'today';
  return moons?.length ? 'routine' : undefined;
}
