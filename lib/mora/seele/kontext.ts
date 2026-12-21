/**
 * MÔRAs Seele · synthetische Lern- und Prüfwelten (nur Demo-Daten, keine Kundendaten).
 * Eine Welt = derselbe Kontext, den die lokale Vorschau MÔRA gibt (MindContext).
 */
import { buildCanonicalShipWorld, buildShipTodaySnapshot, CANONICAL_SHIP_DEPARTMENTS } from '@/lib/universe/shipDepartments';
import { isoDay, mailsNeedingYou, type MindContext } from '@/lib/mora/localMind';

export interface Welt { id: string; ctx: MindContext }

/** Ein Demo-Kontext zu einem Zeitpunkt (gleicher Aufbau wie in der Vorschau). */
export function demoWelt(now: Date, userName = 'Marius'): MindContext {
  const world = buildCanonicalShipWorld(now);
  const snap = buildShipTodaySnapshot('company-local-demo', 'u', 't', now);
  const deptOf = new Map<string, string>();
  CANONICAL_SHIP_DEPARTMENTS.forEach((d) => d.tasks.forEach((t) => deptOf.set(t.id, d.id)));
  type Ev = { id: string; title: string; date?: string; time?: string };
  type Ml = { id: string; subject: string; from: string; body_text: string; department_id?: string };
  return {
    now,
    userName,
    tasks: world.tasks.map((t) => ({ ...t, department: deptOf.get(t.id) ?? null })),
    events: ((snap.calendar.events ?? []) as Ev[]).map((e) => ({ id: e.id, title: e.title, date: e.date ?? isoDay(now), time: e.time })),
    mails: (snap.mail.items as Ml[]).map((m) => ({ id: m.id, subject: m.subject, from: m.from, body: m.body_text, department: m.department_id })),
    docs: CANONICAL_SHIP_DEPARTMENTS.flatMap((d) => d.folders.flatMap((f) => f.docs.map((x) => ({ ...x, department: d.name, folder: f.name })))),
    departments: CANONICAL_SHIP_DEPARTMENTS.map((d) => ({ id: d.id, name: d.name })),
  };
}

/** Feste Zeitpunkte: Tage × Tageszeiten → unterschiedliche „nächste Termine“ und Fälligkeiten. */
export function demoWelten(tage: number[] = [20, 21, 22, 23, 24], stunden: Array<[number, number]> = [[8, 0], [9, 30], [13, 0], [16, 45], [20, 30]]): Welt[] {
  return tage.flatMap((d) => stunden.map(([h, m]) => ({ id: `schiff-2026-12-${d}-${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}`, ctx: demoWelt(new Date(2026, 11, d, h, m)) })));
}

export function weltById(id: string): MindContext {
  const m = /^schiff-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})$/.exec(id);
  if (!m) throw new Error(`unbekannte Welt: ${id}`);
  return demoWelt(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
}

const deptName = (ctx: MindContext, id?: string | null) => ctx.departments.find((d) => d.id === id || d.name === id)?.name ?? null;
const tag = (d: Date) => d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });

/** Der Kontext als kurzer Text – so bekommt ein Modell, was die Vorschau MÔRA mitgibt. */
export function kontextText(ctx: MindContext, ort = 'universe'): string {
  const heute = isoDay(ctx.now);
  const hm = ctx.now.toTimeString().slice(0, 5);
  const needs = new Set(mailsNeedingYou(ctx).map((m) => m.id));
  const termine = ctx.events.filter((e) => e.date === heute).map((e) => `${e.time ?? '–'} ${e.title}`);
  const offen = ctx.tasks.filter((t) => t.status !== 'done').slice(0, 12)
    .map((t) => `${t.title} (fällig ${t.due_date ?? '–'}${deptName(ctx, t.department) ? `, ${deptName(ctx, t.department)}` : ''}) [id:${t.id}]`);
  const post = ctx.mails.map((m) => `${m.from}: ${m.subject}${needs.has(m.id) ? ' – wartet auf dich' : ''} [id:${m.id}]`);
  const docs = ctx.docs.map((d) => `${d.title}${d.department ? ` (${d.department})` : ''} [id:${d.id}]`);
  return [
    `Jetzt: ${tag(ctx.now)} ${hm} · Ort: ${ort} · Person: ${ctx.userName ?? '–'}`,
    `Termine heute: ${termine.join('; ') || 'keine'}`,
    `Offene Aufgaben: ${offen.join('; ') || 'keine'}`,
    `Post: ${post.join('; ') || 'leer'}`,
    `Dokumente: ${docs.join('; ')}`,
    `Abteilungen: ${ctx.departments.map((d) => d.name).join(', ')}`,
    ...(ctx.gaps?.length ? [`Nicht lesbar: ${ctx.gaps.join(', ')}`] : []),
  ].join('\n');
}
