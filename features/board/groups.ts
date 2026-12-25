import type { Links, Thing } from '@/lib/links/links';
import { isApproval } from '@/lib/demo/roomMode';

export interface BoardInput { links: Links; place?: string | null; today: string; now: string; me?: string | null; waiting: Set<string>; phases?: Record<string, string> }
export interface BoardView {
  needs: Thing[]; due: Thing[]; soon: Thing[]; undated: Thing[]; done: Thing[];
  events: Thing[]; later: Thing[]; mails: Thing[]; docs: Thing[];
  counts: { overdue: number; dueToday: number; waiting: number; open: number };
}
const when = (t: Thing) => `${t.date ?? '9999'} ${t.time ?? '99'}`;
const byWhen = (a: Thing, b: Thing) => when(a).localeCompare(when(b)) || a.title.localeCompare(b.title, 'de');

/** Teilt alles genau einmal auf: Jede Sache steht an einer Stelle, und jede Zahl zählt genau das, was man sieht. */
export function boardView({ links, place, today, now, me, waiting, phases = {} }: BoardInput): BoardView {
  const here = links.things.filter((t) => !place || t.places.includes(place));
  const of = (kind: Thing['kind']) => here.filter((t) => t.kind === kind);
  const tasks = of('task').sort(byWhen), open = tasks.filter((t) => !t.done);
  const isDue = (t: Thing) => Boolean(t.date && t.date <= today);
  const mine = (t: Thing) => isApproval({ title: t.title, assignee: t.person }) || Boolean(me && t.person?.toLowerCase().split(/\s+/).includes(me.toLowerCase()));
  const needsMe = open.filter((t) => isDue(t) && mine(t));
  const wait = of('mail').filter((m) => waiting.has(m.id));
  const rest = open.filter((t) => !needsMe.includes(t));
  const events = of('event').sort(byWhen);
  // „Danach“ ist der nächste Tag, an dem etwas steht, nicht irgendein ferner Termin.
  const next = events.find((e) => e.date! > today)?.date;
  return {
    needs: [...of('incident'), ...needsMe, ...wait],
    due: rest.filter(isDue), soon: rest.filter((t) => t.date && !isDue(t)), undated: rest.filter((t) => !t.date), done: tasks.filter((t) => t.done),
    events: events.filter((e) => e.date === today), later: events.filter((e) => e.date === next),
    mails: of('mail').filter((m) => !waiting.has(m.id)), docs: of('doc').sort((a, b) => a.title.localeCompare(b.title, 'de')),
    counts: { overdue: open.filter((t) => t.date && t.date < today).length, dueToday: open.filter((t) => t.date === today).length, waiting: wait.length, open: open.length },
  };
}
/** Vorbei ist ein Termin erst, wenn sein Ende bekannt vorbei ist oder er abgeschlossen wurde. */
export function isPast(e: Thing, today: string, now: string, phase?: string): boolean {
  if (phase === 'erledigt') return true;
  if (phase === 'laeuft' || !e.date || e.date > today) return false;
  if (e.date < today) return true;
  if (!e.time) return false;
  const [h, m] = e.time.split(':').map(Number), end = h * 60 + m + (e.duration ?? 0), [nh, nm] = now.split(':').map(Number);
  return end < nh * 60 + nm;
}
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Eine Zeile zum Stand, aus denselben Listen wie die Fläche. */
export function boardLine(v: BoardView, past: (e: Thing) => boolean, calendarKnown = true): string {
  const left = v.events.filter((e) => !past(e)).length;
  const parts = [v.counts.overdue ? `${v.counts.overdue} überfällig` : '', v.counts.dueToday ? `${v.counts.dueToday} heute fällig` : '',
    v.counts.waiting ? `${count(v.counts.waiting, 'Mail wartet', 'Mails warten')} auf Antwort` : '', calendarKnown && left ? `noch ${count(left, 'Termin', 'Termine')}` : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : v.counts.open ? `Heute nichts fällig · ${v.counts.open} offen` : 'Nichts offen';
}
