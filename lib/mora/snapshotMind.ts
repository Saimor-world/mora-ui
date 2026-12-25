import type { TodaySnapshot } from '@/lib/api/todayClient';
import type { MindIncident, MindMail, MindTask, MindEvent } from './localMind';

/**
 * Brücke vom Tages-Snapshot (CORE /today) zur einen Aufmerksamkeits-Engine in localMind.
 * Pult, Heute und MÔRAs Zeigefinger lesen so dieselben Daten auf dieselbe Weise.
 * Nur lesbare Quellen zählen; nicht lesbare werden als Lücke benannt, nie als „nichts“.
 */
const readable = (status?: string) => status === 'ok' || status === 'empty';
const SOURCE_LABEL = { mail: 'Post', calendar: 'Kalender', tasks: 'Aufgaben', nightwatch: 'Nightwatch' } as const;

/** Belegte Termine von heute gelten, auch wenn die Wochenansicht gerade fehlt. Ein leerer Tag gilt so nicht als „frei“. */
export const calendarConfirmed = (s: TodaySnapshot | null | undefined): boolean => Boolean(s?.calendar.complete && s.calendar.status === 'ok' && s.calendar.events.length);

export function snapshotIncidents(s: TodaySnapshot | null | undefined): MindIncident[] {
  const nw = s?.nightwatch;
  if (!nw || !readable(nw.status)) return [];
  return nw.incidents.filter((i) => !i.acked).map((i) => ({
    id: i.id, title: i.title, severity: i.severity ?? null,
    department: (i as { department_id?: string | null }).department_id ?? null,
  }));
}

export function snapshotGaps(s: TodaySnapshot | null | undefined, sources: Array<keyof typeof SOURCE_LABEL> = ['mail', 'calendar', 'tasks']): string[] {
  if (!s) return [];
  return sources.filter((k) => s[k]?.status === 'disconnected' || s[k]?.status === 'unavailable').map((k) => SOURCE_LABEL[k]);
}

/** CORE ordnet Mails schon ein (needs_you / fyi / automated). Diese Einordnung hat Vorrang. */
export function snapshotMails(s: TodaySnapshot | null | undefined): MindMail[] {
  if (!s || !readable(s.mail.status)) return [];
  const cat = new Map((s.mail.understanding?.items ?? []).filter((i) => i.id).map((i) => [i.id as string, i.category]));
  return s.mail.items.map((m) => {
    const c = cat.get(m.id);
    return {
      id: m.id, subject: m.subject ?? '(ohne Betreff)', from: m.from ?? m.from_addr ?? '',
      body: (m as { body_text?: string | null }).body_text ?? m.snippet ?? '',
      department: m.department_id ?? null,
      time: m.received_at ?? null,
      ...(c ? { needsYou: c === 'needs_you' } : {}),
    };
  });
}

/** Fälligkeiten kommen mal als Tag, mal mit Uhrzeit; für „heute“ zählt nur der Tag. */
export const dueDay = (due?: string | null): string | null => due?.slice(0, 10) || null;

export function snapshotTasks(s: TodaySnapshot | null | undefined): MindTask[] {
  if (!s || !readable(s.tasks.status)) return [];
  const seen = new Set<string>();
  return [...s.tasks.overdue, ...s.tasks.due_today, ...s.tasks.items].filter((t) => !seen.has(t.id) && seen.add(t.id)).map((t) => ({
    id: t.id, title: t.title, status: t.status, due_date: dueDay(t.due_date), assignee: t.assignee ?? null, department: t.department_id ?? null,
  }));
}

export function snapshotEvents(s: TodaySnapshot | null | undefined): MindEvent[] {
  if (!s || !readable(s.calendar.status)) return [];
  return s.calendar.events.map((e) => {
    const x = e as { id: string; title: string; date?: string; time?: string; start?: string; department_id?: string | null };
    return { id: x.id, title: x.title, date: x.date ?? (x.start ?? '').slice(0, 10), time: x.time ?? (x.start ?? '').slice(11, 16), department: x.department_id ?? null };
  });
}
