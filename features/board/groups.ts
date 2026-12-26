import type { Links, Thing } from '@/lib/links/links';
import { isApproval } from '@/lib/demo/roomMode';

export interface BoardInput { links: Links; place?: string | null; today: string; now: string; me?: string | null; waiting: Set<string>; phases?: Record<string, string>; /** Firmenpost nur, wer sie sehen darf. */ showMail?: boolean }
/** Neue Mail an ihrer Aufgabe. `asks` heißt: Darin wartet jemand auf Antwort; sonst ist sie nur neu. */
export type News = Thing & { asks: boolean };
export interface BoardView {
  needs: Thing[]; due: Thing[]; soon: Thing[]; undated: Thing[]; done: Thing[];
  events: Thing[]; later: Thing[]; mails: Thing[]; docs: Thing[];
  /** Aufgabe → neue Mail in ihrem Gespräch. Diese Mail steht dann nur an der Aufgabe. */
  news: Map<string, News>;
  /** Mails, die an ihrer Aufgabe hängen und deshalb nicht noch einmal einzeln dastehen. */
  folded: Thing[];
  counts: { overdue: number; dueToday: number; waiting: number; news: number; open: number };
}
const when = (t: Thing) => `${t.date ?? '9999'} ${t.time ?? '99'}`;
const byWhen = (a: Thing, b: Thing) => when(a).localeCompare(when(b)) || a.title.localeCompare(b.title, 'de');

/** Teilt alles genau einmal auf: Jede Sache steht an einer Stelle, und jede Zahl zählt genau das, was man sieht. */
export function boardView({ links, place, today, now, me, waiting, phases = {}, showMail = true }: BoardInput): BoardView {
  const here = links.things.filter((t) => !place || t.places.includes(place));
  const of = (kind: Thing['kind']) => here.filter((t) => t.kind === kind);
  const tasks = of('task').sort(byWhen), open = tasks.filter((t) => !t.done);
  const isDue = (t: Thing) => Boolean(t.date && t.date <= today);
  const mine = (t: Thing) => isApproval({ title: t.title, assignee: t.person }) || Boolean(me && t.person?.toLowerCase().split(/\s+/).includes(me.toLowerCase()));
  const mails = of('mail'), news = new Map<string, News>(), inTask = new Set<string>();
  if (showMail) for (const t of open) {
    // Das Gespräch in Reihenfolge; ohne Liste zählt nur die Mail, aus der die Aufgabe entstand.
    const talk = (t.mailIds?.length ? t.mailIds : t.mailId ? [t.mailId] : []).flatMap((id) => mails.find((m) => m.id === id) ?? []), last = talk.at(-1);
    if (!last || (!t.repliedAt && !waiting.has(last.id) && !(last.unread && talk.length > 1))) continue;
    if (!t.repliedAt) { if (inTask.has(last.key)) continue; news.set(t.key, { ...last, asks: waiting.has(last.id) }); }
    talk.forEach((m) => inTask.add(m.key));
  }
  // Auf eine Freigabe warten andere, auch wenn kein Datum daran steht.
  // Fällig und niemand eingetragen: Das liegt bei dir, sonst bliebe es unbemerkt liegen.
  const needsMe = open.filter((t) => news.has(t.key) || isApproval({ title: t.title, assignee: t.person }) || (isDue(t) && (mine(t) || !t.person))).sort((a, b) => Number(news.has(b.key)) - Number(news.has(a.key)));
  const free = mails.filter((m) => !inTask.has(m.key)), wait = free.filter((m) => waiting.has(m.id));
  const rest = open.filter((t) => !needsMe.includes(t));
  const events = of('event').sort(byWhen);
  // „Danach“ ist der nächste Tag, an dem etwas steht, nicht irgendein ferner Termin.
  const next = events.find((e) => e.date! > today)?.date;
  return {
    needs: [...of('incident'), ...needsMe, ...wait],
    due: rest.filter(isDue), soon: rest.filter((t) => t.date && !isDue(t)), undated: rest.filter((t) => !t.date), done: tasks.filter((t) => t.done),
    events: events.filter((e) => e.date === today), later: events.filter((e) => e.date === next),
    mails: free.filter((m) => !waiting.has(m.id)), news, folded: mails.filter((m) => inTask.has(m.key)), docs: of('doc').sort((a, b) => a.title.localeCompare(b.title, 'de')),
    counts: { overdue: open.filter((t) => t.date && t.date < today).length, dueToday: open.filter((t) => t.date === today).length, waiting: mails.filter((m) => waiting.has(m.id)).length, news: [...news.values()].filter((m) => !m.asks).length, open: open.length },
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
    v.counts.waiting ? `${count(v.counts.waiting, 'Mail wartet', 'Mails warten')} auf Antwort` : '', v.counts.news ? count(v.counts.news, 'neue Mail', 'neue Mails') : '', calendarKnown && left ? `noch ${count(left, 'Termin', 'Termine')}` : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : v.counts.open ? `Heute nichts fällig · ${v.counts.open} offen` : 'Nichts offen';
}

/** Was jemand neu geschrieben hat, ohne die zitierten alten Mails darunter. */
export function freshText(body?: string | null): string {
  const lines = (body ?? '').split(/\r?\n/), cut = lines.findIndex((l) => /^\s*>|^\s*(Am|On)\b.*(schrieb|wrote)\b.*:?\s*$|^\s*-{2,}\s*(Ursprüngliche|Original)/i.test(l));
  return (cut > 0 ? lines.slice(0, cut) : lines).join('\n').trim();
}

/** Dasselbe in einer Zeile für die Liste: Eine Anrede für sich allein nimmt dort nur Platz weg. */
export function newsLine(mail: Thing): string {
  const said = freshText(mail.body).split(/\r?\n/).filter((l) => l.trim());
  if (said.length > 1 && /^\s*(hallo|hi|moin|guten (tag|morgen|abend)|liebe[rs]?|sehr geehrte[rs]?)\b[^.?!]{0,60}[,!]?\s*$/i.test(said[0])) said.shift();
  return `${mail.person ?? 'Neue Mail'}: ${said.join(' ').replace(/\s+/g, ' ') || mail.title}`;
}
