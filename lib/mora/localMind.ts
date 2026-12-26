/**
 * MÔRA · lokaler Verstand für die Vorschau.
 *
 * Ohne CORE-Sitzung (lokale Vorschau) beantwortet MÔRA Fragen aus genau den
 * Beispieldaten, die das OS gerade zeigt: Aufgaben, Termine, Post, Dokumente,
 * Abteilungen. Sie erfindet nichts dazu: Was nicht in diesen Daten steht, sagt
 * sie offen. Jede Antwort kann Aktionen tragen; was Außenwirkung hätte (Senden),
 * wird nur vorbereitet und braucht eine Bestätigung.
 *
 * Reine Funktionen, kein React, kein Netz: testbar und deterministisch.
 */
import { senderName } from './senderName';
import { isApproval } from '@/lib/demo/roomMode';

import type { Links } from '@/lib/links/links';
export interface MindTask { id: string; title: string; status: string; due_date?: string | null; assignee?: string | null; department?: string | null }
export interface MindEvent { id: string; title: string; date: string; time?: string; department?: string | null }
export interface MindMail { id: string; subject: string; from: string; body: string; department?: string | null; time?: string | null; /** CORE-Einordnung (needs_you), wenn vorhanden. */ needsYou?: boolean }
export interface MindDoc { id: string; title: string; content: string; department?: string | null; folder?: string | null }
export interface MindDepartment { id: string; name: string }
export interface MindIncident { id: string; title: string; severity?: string | null; department?: string | null }

export interface MindContext {
  /** Dieselben Sachen als Netz: Abteilung und belegte Verbindungen (lib/links). */
  links?: Links;
  now: Date;
  /** Wo die Person gerade ist (Feature-ID der Shell). */
  featureId?: string | null;
  userName?: string | null;
  tasks: MindTask[];
  events: MindEvent[];
  mails: MindMail[];
  docs: MindDoc[];
  departments: MindDepartment[];
  /** Offene, unbestätigte Vorfälle (Nightwatch). */
  incidents?: MindIncident[];
  /** Quellen, die gerade nicht lesbar sind: dort gilt „unbekannt“, nicht „nichts“. */
  gaps?: string[];
  /** Kein Kalender lesbar: Dann ist der Tag unbekannt, nicht frei. */
  calendarUnknown?: boolean;
  /** Abteilungen ohne Datenquelle (Bestand unbekannt). */
  departmentGaps?: MindDepartment[];
}

export type MindEffect = 'ansicht' | 'lokal' | 'aussenwirkung';

export type MindAction =
  | { id: string; kind: 'navigate'; label: string; explanation: string; effect: 'ansicht'; target: string }
  | { id: string; kind: 'complete-task'; label: string; explanation: string; effect: 'lokal'; taskId: string }
  | { id: string; kind: 'create-task'; label: string; explanation: string; effect: 'lokal'; title: string; due: string }
  | { id: string; kind: 'draft-reply'; label: string; explanation: string; effect: 'aussenwirkung'; mailId: string; text: string }
  | { id: string; kind: 'open-doc'; label: string; explanation: string; effect: 'ansicht'; docId: string }
  | { id: string; kind: 'open-mail'; label: string; explanation: string; effect: 'ansicht'; mailId: string };

export interface MindAnswer {
  intent: MindIntent;
  text: string;
  actions: MindAction[];
}

export type MindIntent =
  | 'help' | 'briefing' | 'next' | 'open' | 'mail' | 'complete' | 'create' | 'reply'
  | 'summary' | 'department' | 'plan' | 'search' | 'navigate' | 'unknown';

export interface MindNudge {
  id: string;
  title: string;
  /** Abteilung (= Planet im Universe), wenn bekannt. */
  department?: string | null;
  why: string;
  action?: MindAction;
}

/* ── Hilfen ─────────────────────────────────────────────────────────────── */

export const normText = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9@:.\- ]+/g, ' ').replace(/\s+/g, ' ').trim();

const STOP = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'und', 'oder', 'mit', 'fur', 'fuer', 'von', 'vom', 'zu', 'zum', 'zur', 'an', 'am', 'im', 'in', 'auf', 'bitte', 'mal', 'mir', 'mich', 'ich', 'du', 'was', 'wie', 'wer', 'ist', 'sind', 'hak', 'hake', 'ab', 'erledigt', 'fertig', 'aufgabe', 'neue', 'neu', 'antwort', 'antworte', 'entwirf', 'entwurf', 'schreib', 'schreibe', 'fass', 'zusammen', 'zusammenfassung', 'steht', 'drin', 'finde', 'such', 'suche', 'zeig', 'zeige', 'offne', 'oeffne', 'erinnere', 'notier', 'notiere', 'auf']);

const words = (s: string, keep: string[] = []) => normText(s).split(' ').filter((w) => w.length > 2 && (!STOP.has(w) || keep.includes(w)));

function score(query: string[], label: string): number {
  const ws = words(label, query);
  return query.reduce((n, q) => n + (ws.includes(q) ? 2 : ws.some((w) => q.length >= 4 && w.length >= 4 && (w.startsWith(q) || q.startsWith(w))) ? 1 : 0), 0);
}

function bestOf<T>(query: string[], items: T[], label: (t: T) => string): T | null {
  let top: T | null = null; let topScore = 0; let tie = false;
  for (const it of items) {
    const s = score(query, label(it));
    if (s > topScore) { top = it; topScore = s; tie = false; } else if (s === topScore && s > 0) tie = true;
  }
  return topScore > 0 && !tie ? top : null;
}

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const isDone = (t: MindTask) => /^(done|erledigt|closed|completed)$/i.test(t.status);
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function dayLabel(iso: string | null | undefined, now: Date): string {
  if (!iso) return 'ohne Datum';
  const today = isoDay(now);
  if (iso === today) return 'heute';
  if (iso === isoDay(addDays(now, 1))) return 'morgen';
  if (iso < today) return 'überfällig';
  const [, m, d] = iso.split('-');
  return `${Number(d)}.${Number(m)}.`;
}

const firstName = (from: string) => (/^\S+@\S+$/.test(from.trim()) ? senderName(from) : from.split(/[·,<]/)[0].trim().split(' ')[0] || from);
const list = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} und ${xs[xs.length - 1]}`;
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function openTasks(ctx: MindContext) {
  const today = isoDay(ctx.now);
  const open = ctx.tasks.filter((t) => !isDone(t));
  const overdue = open.filter((t) => t.due_date && t.due_date < today);
  const dueToday = open.filter((t) => t.due_date === today);
  const later = open.filter((t) => !t.due_date || t.due_date > today).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
  return { open, overdue, dueToday, later };
}

function eventsToday(ctx: MindContext) {
  const today = isoDay(ctx.now);
  return ctx.events.filter((e) => e.date === today).sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

function nextEvent(ctx: MindContext) {
  const now = hhmm(ctx.now);
  const today = isoDay(ctx.now);
  return [...ctx.events]
    .filter((e) => e.date > today || (e.date === today && (e.time ?? '00:00') >= now))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0] ?? null;
}

/** Mails, die eine Antwort brauchen: eine Frage oder Bitte im Text. */
export function mailsNeedingYou(ctx: MindContext): MindMail[] {
  // CORE ordnet ein → das gilt. Nur ohne Einordnung schätzen wir an der Mail selbst.
  // Hat der Inhaber im Gespräch zuletzt geschrieben, wartet dort niemand mehr auf ihn.
  const waiting = ctx.mails.filter((m) => !ctx.links?.get(`mail:${m.id}`)?.repliedAt).filter((m) => m.needsYou ?? /\?|bitte|kannst du|könnt ihr|konnt ihr|gib mir/i.test(m.body));
  // Drei Mails im selben Gespräch brauchen eine Antwort, nicht drei: Es zählt die neueste.
  const older = new Set<string>();
  for (const talk of ctx.links?.things ?? []) if (talk.kind === 'task' && talk.mailIds) {
    const open = talk.mailIds.filter((id) => waiting.some((m) => m.id === id));
    open.slice(0, -1).forEach((id) => older.add(id));
  }
  return waiting.filter((m) => !older.has(m.id));
}

const nav = (target: string, title: string): MindAction => ({ id: `nav-${target}`, kind: 'navigate', label: `${title} öffnen`, explanation: 'Wechselt nur die Ansicht.', effect: 'ansicht', target });
const complete = (t: MindTask): MindAction => ({ id: `done-${t.id}`, kind: 'complete-task', label: `„${t.title}“ abhaken`, explanation: 'Lokal und rückgängig machbar.', effect: 'lokal', taskId: t.id });

/* ── Antwortentwurf ─────────────────────────────────────────────────────── */

export function draftReply(mail: MindMail, userName?: string | null): string {
  const name = firstName(mail.from);
  const sign = userName ? `\n${userName}` : '';
  const body = normText(mail.body);
  let core: string;
  if (/seiten|angebot|erweitern/.test(body)) core = 'danke für die Anfrage. Die Erweiterung auf 24 Seiten ist möglich. Ich passe das Angebot an und schicke dir die neue Fassung heute noch.';
  else if (/probedruck|farb|blaustich|andruck/.test(body)) core = 'danke für den Hinweis. Wir vergleichen den Andruck mit dem freigegebenen Farbmuster und klären den Austausch mit der Druckerei. Bis morgen hast du eine Rückmeldung.';
  else if (/anruf|rucksprache|ruckruf|anrufen/.test(body)) core = 'passt dir heute um 16:30 Uhr? Ich rufe dich dann an.';
  else if (/vertrag|freigabe|starttermin/.test(body)) core = 'ich habe mir den Vertrag angesehen. Starttermin und Umfang der Testphase passen für mich, ich gebe ihn frei.';
  else if (/prufe|pruf|abnahme|review/.test(body)) core = 'danke, ich schaue es mir vor dem Review an und melde mich bis morgen.';
  else core = 'danke für deine Nachricht. Ich kümmere mich darum und melde mich bis morgen.';
  return `Hallo ${name},\n\n${core}\n\nViele Grüße${sign}`;
}

/* ── Zusammenfassung ────────────────────────────────────────────────────── */

export function summarizeDoc(doc: MindDoc): string[] {
  const lines = doc.content.split('\n').map((l) => l.trim()).filter(Boolean);
  const points = lines
    .filter((l) => /^(- |\* |\d+\. )/.test(l))
    .map((l) => l.replace(/^(- |\* |\d+\. )/, '').replace(/\*\*/g, ''))
    .slice(0, 4);
  if (points.length) return points;
  return lines.filter((l) => !l.startsWith('#')).slice(0, 3).map((l) => l.replace(/\*\*/g, ''));
}

/* ── Verstehen ──────────────────────────────────────────────────────────── */

const RX = {
  help: /^(hilfe|help|was kannst du|wie funktionierst du|was geht)|was kannst du/,
  plan: /\b(plan|planen|reihenfolge|priorisier|priorit|womit (soll ich )?anfangen|wie gehe ich vor)/,
  briefing: /\b(heute|steht an|mein tag|meinen tag|uberblick|briefing|was brauch|braucht mich|lage|guten morgen)\b/,
  next: /\b(nachst|naechst|als nachstes|wer kommt|nachster termin|wann ist)\b/,
  open: /\b(offen|to ?do|aufgaben|liegt an|erledigen|uberfallig)\b/,
  mail: /\b(post|mail|mails|nachricht|nachrichten|eingang|neues|posteingang)\b/,
  complete: /\b(hak|hake|abhaken|abgehakt|ist erledigt|erledigt|ist fertig|gemacht)\b/,
  create: /^(erinnere mich|erinner mich|neue aufgabe|aufgabe:|notier|notiere|merk dir|todo:|leg .* an|lege .* an)/,
  reply: /\b(antwort|antworte|beantworte|entwirf|entwurf|schreib|schreibe|zuruckschreiben)\b/,
  summary: /\b(fass|zusammen|zusammenfassung|worum geht|was steht in|kurzfassung|tl ?dr)\b/,
  search: /^(finde|such|suche|wo ist|wo finde)/,
  navigate: /^(offne|oeffne|geh zu|gehe zu|wechsel zu|zeig mir|zeige mir)\b/,
};

const NAV_TARGETS: Array<[RegExp, string, string]> = [
  [/\bpost|posteingang|mails?\b/, 'post', 'Post'],
  [/\bheute|aufgaben\b/, 'today', 'Heute'],
  [/\bwissen|dokumente\b/, 'knowledge', 'Wissen'],
  [/\buniverse|universum\b/, 'universe', 'Universe'],
  [/\bfinance|finanzen\b/, 'finance', 'Finance'],
  [/\beinstellung|garderobe\b/, 'settings', 'Einstellungen'],
  [/\bwerkstatt\b/, 'werkstatt', 'Werkstatt'],
];

function deptMentioned(t: string, ctx: MindContext): MindDepartment | null {
  for (const d of ctx.departments) {
    const n = normText(d.name);
    const head = n.split(' ')[0];
    if (t.includes(n) || (head.length >= 5 && new RegExp(`\\b${head}`).test(t))) return d;
  }
  return null;
}

/* ── Antworten ──────────────────────────────────────────────────────────── */

export function answerLocally(message: string, ctx: MindContext): MindAnswer {
  const t = normText(message);
  const q = words(message);

  if (!t || RX.help.test(t)) return help();

  if (RX.create.test(t)) return create(message, ctx);
  if (RX.complete.test(t) && !/\bwas\b/.test(t)) {
    const r = completeTask(q, ctx);
    if (r) return r;
  }
  if (RX.reply.test(t)) return reply(q, ctx);
  if (RX.summary.test(t)) return summary(q, ctx);
  if (RX.plan.test(t)) return plan(ctx);
  if (RX.search.test(t)) return search(q, ctx);
  if (RX.navigate.test(t)) {
    const d = deptMentioned(t, ctx);
    if (d) return department(d, ctx);
    for (const [rx, target, title] of NAV_TARGETS) if (rx.test(t)) return { intent: 'navigate', text: `Ich öffne **${title}**.`, actions: [nav(target, title)] };
  }
  if (RX.next.test(t)) return next(ctx);
  const d = deptMentioned(t, ctx);
  if (d) return department(d, ctx);
  if (RX.mail.test(t)) return mail(ctx);
  if (RX.open.test(t)) return open(ctx);
  if (RX.briefing.test(t)) return briefing(ctx);

  // Letzter Versuch: Stichwort in Aufgaben, Post oder Dokumenten.
  const s = search(q, ctx);
  if (s.intent === 'search' && s.actions.length) return s;
  return {
    intent: 'unknown',
    text: 'Dazu finde ich in den Beispieldaten nichts, und ohne CORE rate ich nicht.\n\nVersuch zum Beispiel: **Was steht heute an?**, **Plan meinen Tag**, **Antworte Lea**, **Fass die Architektur-Charta zusammen** oder **Erinnere mich morgen an den Probedruck**.',
    actions: [],
  };
}

function help(): MindAnswer {
  return {
    intent: 'help',
    text: 'Ich kenne deinen Tag: Aufgaben, Termine, Post und die Dokumente deiner Abteilungen.\n\nSag einfach, was du willst: **Was steht heute an?** · **Plan meinen Tag** · **Antworte Jonas** · **Hak den Rückruf ab** · **Erinnere mich morgen an X** · **Wie steht es in Design & Studio?** · **Fass die Quartalsziele zusammen**\n\nAnsichten öffne ich sofort. Was Außenwirkung hätte, etwa eine Mail senden, bereite ich nur vor. Du entscheidest.',
    actions: [],
  };
}

function briefing(ctx: MindContext): MindAnswer {
  const { overdue, dueToday } = openTasks(ctx);
  const ev = eventsToday(ctx);
  const needs = mailsNeedingYou(ctx);
  const nx = nextEvent(ctx);
  const head = [
    ev.length ? count(ev.length, 'Termin', 'Termine') : 'keine Termine',
    dueToday.length ? `${count(dueToday.length, 'Aufgabe', 'Aufgaben')} fällig` : 'nichts fällig',
    needs.length ? `${count(needs.length, 'Mail wartet', 'Mails warten')} auf dich` : 'keine offene Post',
  ];
  const parts = [`Heute: **${head.join(' · ')}**.${overdue.length ? ` Dazu ${count(overdue.length, 'überfällige Aufgabe', 'überfällige Aufgaben')}.` : ''}`];
  const top: string[] = [];
  if (needs[0]) top.push(`**${firstName(needs[0].from)}** wartet auf Antwort: ${needs[0].subject}`);
  if (dueToday[0]) top.push(`Fällig: **${dueToday[0].title}**`);
  if (nx) top.push(`Nächster Termin: **${nx.title}**${nx.time ? ` um ${nx.time}` : ''}`);
  if (top.length) parts.push(top.join('\n'));
  parts.push('Soll ich den Tag in eine Reihenfolge bringen? Sag **Plan meinen Tag**.');
  const actions: MindAction[] = [];
  if (needs[0]) actions.push(replyAction(needs[0], ctx));
  if (dueToday[0]) actions.push(complete(dueToday[0]));
  actions.push(nav('today', 'Heute'));
  return { intent: 'briefing', text: parts.join('\n\n'), actions };
}

function next(ctx: MindContext): MindAnswer {
  const nx = nextEvent(ctx);
  if (!nx) return { intent: 'next', text: 'Heute steht kein weiterer Termin an. Gute Gelegenheit für eine Fokuszeit.', actions: [nav('today', 'Heute')] };
  const when = nx.date === isoDay(ctx.now) ? `heute um **${nx.time ?? '—'}**` : `am ${dayLabel(nx.date, ctx.now)}${nx.time ? ` um ${nx.time}` : ''}`;
  const related = ctx.mails.find((m) => score(words(nx.title), `${m.subject} ${m.body}`) >= 2);
  const text = `Als Nächstes: **${nx.title}**, ${when}.${related ? `\n\nDazu passt die Mail von ${firstName(related.from)}: „${related.subject}“. Lies sie vorher kurz.` : ''}`;
  return { intent: 'next', text, actions: related ? [nav('post', 'Post')] : [nav('today', 'Heute')] };
}

function open(ctx: MindContext): MindAnswer {
  const { open, overdue, dueToday, later } = openTasks(ctx);
  if (!open.length) return { intent: 'open', text: 'Alles erledigt. Nichts ist mehr offen.', actions: [] };
  const lines = [...overdue.map((x) => `**${x.title}** · überfällig`), ...dueToday.map((x) => `**${x.title}** · heute`), ...later.slice(0, 3).map((x) => `${x.title} · ${dayLabel(x.due_date, ctx.now)}`)].slice(0, 6);
  return {
    intent: 'open',
    text: `Offen sind **${count(open.length, 'Aufgabe', 'Aufgaben')}**${dueToday.length ? `, davon ${dueToday.length} heute` : ''}.\n\n${lines.join('\n')}`,
    actions: [...(overdue[0] ?? dueToday[0] ? [complete((overdue[0] ?? dueToday[0])!)] : []), nav('today', 'Heute')],
  };
}

function mail(ctx: MindContext): MindAnswer {
  if (!ctx.mails.length) return { intent: 'mail', text: 'Dein Posteingang ist leer.', actions: [] };
  const needs = mailsNeedingYou(ctx);
  const rest = ctx.mails.filter((m) => !needs.includes(m));
  const parts = [`**${count(ctx.mails.length, 'Mail', 'Mails')}** im Eingang, **${needs.length}** davon ${needs.length === 1 ? 'braucht' : 'brauchen'} eine Antwort.`];
  parts.push(needs.slice(0, 4).map((m) => `**${firstName(m.from)}**: ${m.subject}`).join('\n'));
  if (rest.length) parts.push(`Nur zur Info: ${list(rest.slice(0, 3).map((m) => m.subject))}.`);
  return { intent: 'mail', text: parts.filter(Boolean).join('\n\n'), actions: [...(needs[0] ? [replyAction(needs[0], ctx)] : []), nav('post', 'Post')] };
}

function completeTask(q: string[], ctx: MindContext): MindAnswer | null {
  const pool = ctx.tasks.filter((x) => !isDone(x));
  const hit = bestOf(q, pool, (x) => x.title);
  if (!hit) return null;
  return { intent: 'complete', text: `Ich hake **${hit.title}** ab, sobald du bestätigst. Du kannst es danach jederzeit wieder öffnen.`, actions: [complete(hit)] };
}

function create(message: string, ctx: MindContext): MindAnswer {
  const raw = message.replace(/^\s*(erinnere? mich( bitte)?( daran)?|neue aufgabe:?|aufgabe:|notiere?:?|merk dir:?|todo:)\s*/i, '').trim();
  let due = isoDay(ctx.now);
  let title = raw;
  const tomorrow = /\bmorgen\b/i;
  const days: Array<[RegExp, number]> = [[/\bubermorgen\b|\bübermorgen\b/i, 2], [tomorrow, 1], [/\bnachste woche\b|\bnächste woche\b/i, 7], [/\bheute\b/i, 0]];
  for (const [rx, n] of days) if (rx.test(title)) { due = isoDay(addDays(ctx.now, n)); title = title.replace(rx, ''); break; }
  title = title.replace(/^\s*(an|dass|daran)\s+/i, '').replace(/\s+(an|zu)\s*$/i, '').replace(/\s{2,}/g, ' ').trim();
  if (!title) return { intent: 'create', text: 'Woran soll ich dich erinnern? Zum Beispiel: **Erinnere mich morgen an den Probedruck**.', actions: [] };
  title = title.charAt(0).toUpperCase() + title.slice(1);
  return {
    intent: 'create',
    text: `Neue Aufgabe: **${title}**, fällig ${dayLabel(due, ctx.now)}. Ein Klick, und sie steht in Heute.`,
    actions: [{ id: `create-${normText(title)}`, kind: 'create-task', label: 'Aufgabe anlegen', explanation: 'Lokal und rückgängig machbar.', effect: 'lokal', title, due }],
  };
}

function replyAction(m: MindMail, ctx: MindContext): MindAction {
  return { id: `reply-${m.id}`, kind: 'draft-reply', label: `Antwort an ${firstName(m.from)} vorbereiten`, explanation: 'Wird nur entworfen, nicht gesendet. Senden kannst nur du.', effect: 'aussenwirkung', mailId: m.id, text: draftReply(m, ctx.userName) };
}

function reply(q: string[], ctx: MindContext): MindAnswer {
  const pool = ctx.mails;
  const hit = bestOf(q, pool, (m) => `${m.from} ${m.subject}`) ?? (q.length === 0 ? mailsNeedingYou(ctx)[0] ?? null : null);
  if (!hit) {
    const names = list(mailsNeedingYou(ctx).slice(0, 4).map((m) => `**${firstName(m.from)}**`));
    return { intent: 'reply', text: names ? `Wem soll ich antworten? Es warten ${names}.` : 'Gerade wartet niemand auf eine Antwort.', actions: [] };
  }
  const text = draftReply(hit, ctx.userName);
  return {
    intent: 'reply',
    text: `Entwurf an **${firstName(hit.from)}** zu „${hit.subject}“:\n\n${text}\n\nGesendet wird nichts. Du prüfst den Entwurf in der Post und schickst ihn selbst.`,
    actions: [replyAction(hit, ctx)],
  };
}

function summary(q: string[], ctx: MindContext): MindAnswer {
  const doc = bestOf(q, ctx.docs, (d) => d.title);
  if (doc) {
    const pts = summarizeDoc(doc);
    return {
      intent: 'summary',
      text: `**${doc.title}**${doc.department ? ` · ${doc.department}` : ''}\n\n${pts.map((p) => `· ${p}`).join('\n')}`,
      actions: [{ id: `doc-${doc.id}`, kind: 'open-doc', label: 'Dokument öffnen', explanation: 'Wechselt nur die Ansicht.', effect: 'ansicht', docId: doc.id }],
    };
  }
  const m = bestOf(q, ctx.mails, (x) => `${x.from} ${x.subject}`);
  if (m) {
    const first = m.body.replace(/\s+/g, ' ').replace(/^hallo [^,]+,\s*/i, '');
    return { intent: 'summary', text: `**${firstName(m.from)}** · ${m.subject}\n\nKurz: ${first.length > 220 ? `${first.slice(0, 217)}…` : first}`, actions: [replyAction(m, ctx)] };
  }
  return { intent: 'summary', text: `Welches Dokument? Zum Beispiel ${list(ctx.docs.slice(0, 3).map((d) => `**${d.title}**`))}.`, actions: [nav('knowledge', 'Wissen')] };
}

function department(d: MindDepartment, ctx: MindContext): MindAnswer {
  const today = isoDay(ctx.now);
  const tasks = ctx.tasks.filter((t) => t.department === d.id && !isDone(t));
  const mails = ctx.mails.filter((m) => m.department === d.id);
  const docs = ctx.docs.filter((x) => x.department === d.name || x.department === d.id);
  const urgent = tasks.filter((t) => t.due_date && t.due_date <= today);
  const lines = [
    `**${d.name}**: ${count(tasks.length, 'offene Aufgabe', 'offene Aufgaben')}, ${count(mails.length, 'Mail', 'Mails')}, ${count(docs.length, 'Dokument', 'Dokumente')}.`,
  ];
  if (urgent.length) lines.push(`Heute wichtig: ${list(urgent.map((t) => `**${t.title}**`))}.`);
  else if (tasks[0]) lines.push(`Als Nächstes: **${tasks[0].title}** (${dayLabel(tasks[0].due_date, ctx.now)}).`);
  if (mails[0]) lines.push(`Neueste Post: ${firstName(mails[0].from)}, „${mails[0].subject}“.`);
  return { intent: 'department', text: lines.join('\n\n'), actions: [nav('universe', 'Universe'), ...(urgent[0] ? [complete(urgent[0])] : [])] };
}

function plan(ctx: MindContext): MindAnswer {
  const { overdue, dueToday } = openTasks(ctx);
  const ev = eventsToday(ctx).filter((e) => (e.time ?? '00:00') >= hhmm(ctx.now));
  const needs = mailsNeedingYou(ctx);
  const steps: string[] = [];
  let n = 1;
  if (needs.length) steps.push(`${n++}. **Post in 15 Minuten durch:** ${list(needs.slice(0, 3).map((m) => firstName(m.from)))} warten. Entwürfe bereite ich vor.`);
  for (const t of overdue.slice(0, 2)) steps.push(`${n++}. **${t.title}** zuerst: ist überfällig.`);
  const tasks = [...dueToday];
  for (const e of ev) {
    const t = tasks.shift();
    if (t) steps.push(`${n++}. **${t.title}** vor ${e.time ?? 'dem Termin'}.`);
    steps.push(`${n++}. ${e.time ?? ''} **${e.title}**`.replace('  ', ' '));
  }
  for (const t of tasks) steps.push(`${n++}. **${t.title}**`);
  if (!steps.length) return { intent: 'plan', text: 'Für heute ist nichts mehr geplant. Nimm dir eine Fokuszeit oder schau in die Post von morgen.', actions: [] };
  return {
    intent: 'plan',
    text: `So würde ich den Rest des Tages angehen:\n\n${steps.slice(0, 7).join('\n')}\n\nDas ist ein Vorschlag. Ändern kannst du alles in Heute.`,
    actions: [...(needs[0] ? [replyAction(needs[0], ctx)] : []), nav('today', 'Heute')],
  };
}

function search(q: string[], ctx: MindContext): MindAnswer {
  if (!q.length) return { intent: 'search', text: 'Wonach soll ich suchen?', actions: [] };
  const hits: Array<{ s: number; line: string; action: MindAction }> = [];
  for (const t of ctx.tasks) { const s = score(q, t.title); if (s) hits.push({ s, line: `Aufgabe: **${t.title}** · ${dayLabel(t.due_date, ctx.now)}`, action: complete(t) }); }
  for (const m of ctx.mails) { const s = score(q, `${m.from} ${m.subject} ${m.body}`); if (s) hits.push({ s, line: `Post: **${m.subject}** · ${firstName(m.from)}`, action: nav('post', 'Post') }); }
  for (const d of ctx.docs) { const s = score(q, `${d.title} ${d.content}`); if (s) hits.push({ s, line: `Dokument: **${d.title}**`, action: { id: `doc-${d.id}`, kind: 'open-doc', label: `${d.title} öffnen`, explanation: 'Wechselt nur die Ansicht.', effect: 'ansicht', docId: d.id } }); }
  hits.sort((a, b) => b.s - a.s);
  if (!hits.length) return { intent: 'search', text: `Zu „${q.join(' ')}“ finde ich nichts in Aufgaben, Post oder Dokumenten.`, actions: [] };
  const seen = new Set<string>();
  const actions = hits.map((h) => h.action).filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true))).slice(0, 2);
  return { intent: 'search', text: `Gefunden:\n\n${hits.slice(0, 5).map((h) => h.line).join('\n')}`, actions };
}

/* ── Vorschläge pro Fläche: „Das braucht dich“ ──────────────────────────── */

/**
 * `drafts: false` (Live-Betrieb): keine lokal formulierten Antwortentwürfe, nur „Mail öffnen“.
 * Entwürfe schreibt dort allein CORE; lokal wird nichts vorgetäuscht.
 */
export function nudgesFor(featureId: string | null | undefined, ctx: MindContext, limit = 3, opts: { drafts?: boolean } = {}): MindNudge[] {
  const drafts = opts.drafts !== false;
  const { overdue, dueToday } = openTasks(ctx);
  const needs = mailsNeedingYou(ctx);
  const nx = nextEvent(ctx);
  const out: MindNudge[] = [];
  const openMail = (m: MindMail): MindAction => ({ id: `mail-${m.id}`, kind: 'open-mail', label: 'Mail öffnen', explanation: 'Wechselt nur die Ansicht.', effect: 'ansicht', mailId: m.id });
  const mailNudge = (m: MindMail): MindNudge => ({ id: `n-mail-${m.id}`, title: `${firstName(m.from)} wartet auf Antwort`, why: m.subject, department: m.department ?? null, action: drafts ? replyAction(m, ctx) : openMail(m) });
  const taskNudge = (t: MindTask, why: string): MindNudge => ({ id: `n-task-${t.id}`, title: t.title, why, department: t.department ?? null, action: complete(t) });
  const eventNudge = nx ? { id: `n-ev-${nx.id}`, title: nx.title, why: nx.date === isoDay(ctx.now) ? `Heute um ${nx.time ?? '—'}` : `Am ${dayLabel(nx.date, ctx.now)}`, department: nx.department ?? null } : null;

  if (featureId === 'post') {
    needs.forEach((m) => out.push(mailNudge(m)));
  } else if (featureId === 'today') {
    overdue.forEach((t) => out.push(taskNudge(t, 'Überfällig')));
    if (eventNudge) out.push(eventNudge);
    dueToday.forEach((t) => out.push(taskNudge(t, 'Heute fällig')));
  } else if (featureId === 'knowledge') {
    for (const t of [...overdue, ...dueToday]) {
      const d = bestOf(words(t.title), ctx.docs, (x) => `${x.title} ${x.content}`);
      if (d && !out.some((o) => o.id === `n-doc-${d.id}`)) out.push({ id: `n-doc-${d.id}`, title: d.title, why: `Hilft bei: ${t.title}`, action: { id: `doc-${d.id}`, kind: 'open-doc', label: 'Öffnen', explanation: 'Wechselt nur die Ansicht.', effect: 'ansicht', docId: d.id } });
    }
  } else {
    // Überall sonst: dieselbe Gesamtsicht wie das Pult (eine Engine, keine zweite Wahrheit).
    return topAttention(ctx, limit, { drafts });
  }
  return out.slice(0, limit);
}

/* ── Gemeinsames Antwortformat (Goks Vorgabe für /v3/chat) ─────────────────────────
   { reply, sources[], actions[] }. kind:
     navigate          → sofort ausführen
     local_reversible  → ein Klick, mit Rückgängig
     confirm_external  → nur als Entwurf vorbereiten, nie automatisch ausführen
   localMind liefert exakt dieses Format; CORE soll es ebenso liefern. */
export type ChatActionKind = 'navigate' | 'local_reversible' | 'confirm_external';
export interface ChatAction {
  id: string;
  kind: ChatActionKind;
  label: string;
  target?: string;
  payload: Record<string, unknown>;
  requires_confirmation: boolean;
}
export interface ChatSource { kind: 'mail' | 'task' | 'calendar' | 'doc'; id: string; label: string }
export interface ChatEnvelope { reply: string; sources: ChatSource[]; actions: ChatAction[] }

const KIND_OF: Record<MindAction['effect'], ChatActionKind> = {
  ansicht: 'navigate', lokal: 'local_reversible', aussenwirkung: 'confirm_external',
};

export function toChatAction(a: MindAction): ChatAction {
  const { id, kind, label, explanation, effect, ...rest } = a as MindAction & Record<string, unknown>;
  const target = a.kind === 'navigate' ? a.target : a.kind === 'open-doc' ? 'knowledge' : (a.kind === 'open-mail' || a.kind === 'draft-reply') ? 'post' : undefined;
  return {
    id, label, kind: KIND_OF[effect],
    ...(target ? { target } : {}),
    payload: { op: kind, explanation, ...rest },
    requires_confirmation: effect === 'aussenwirkung',
  };
}

/** Rückweg: ChatAction (lokal oder von CORE) → ausführbare MindAction. Unbekanntes → null. */
export function fromChatAction(c: ChatAction): MindAction | null {
  const p = (c.payload ?? {}) as Record<string, unknown>;
  const explanation = typeof p.explanation === 'string' ? p.explanation : '';
  const base = { id: c.id, label: c.label, explanation };
  const s = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : null);
  switch (p.op) {
    case 'complete-task': return s('taskId') ? { ...base, kind: 'complete-task', effect: 'lokal', taskId: s('taskId')! } : null;
    case 'create-task': return s('title') ? { ...base, kind: 'create-task', effect: 'lokal', title: s('title')!, due: s('due') ?? '' } : null;
    case 'draft-reply': return s('mailId') && s('text') ? { ...base, kind: 'draft-reply', effect: 'aussenwirkung', mailId: s('mailId')!, text: s('text')! } : null;
    case 'open-doc': return s('docId') ? { ...base, kind: 'open-doc', effect: 'ansicht', docId: s('docId')! } : null;
    case 'open-mail': return s('mailId') ? { ...base, kind: 'open-mail', effect: 'ansicht', mailId: s('mailId')! } : null;
    default:
      return c.kind === 'navigate' && c.target ? { ...base, kind: 'navigate', effect: 'ansicht', target: c.target } : null;
  }
}

export function toChatEnvelope(answer: MindAnswer, ctx: MindContext): ChatEnvelope {
  const sources: ChatSource[] = [];
  const seen = new Set<string>();
  const push = (s: ChatSource) => { const k = `${s.kind}:${s.id}`; if (!seen.has(k)) { seen.add(k); sources.push(s); } };
  for (const a of answer.actions) {
    if (a.kind === 'complete-task') { const t = ctx.tasks.find((x) => x.id === a.taskId); if (t) push({ kind: 'task', id: t.id, label: t.title }); }
    if (a.kind === 'draft-reply' || a.kind === 'open-mail') { const m = ctx.mails.find((x) => x.id === a.mailId); if (m) push({ kind: 'mail', id: m.id, label: m.subject }); }
    if (a.kind === 'open-doc') { const d = ctx.docs.find((x) => x.id === a.docId); if (d) push({ kind: 'doc', id: d.id, label: d.title }); }
  }
  return { reply: answer.text, sources, actions: answer.actions.map(toChatAction) };
}

/* ── Aufmerksamkeit aus allen Daten ────────────────────────────────────────────────
   „Brauchen dich“ entsteht nicht aus einer Quelle, sondern aus allem, was das OS weiß:
   Mails, Aufgaben, Termine (samt Vorbereitung), Dokumente, Zuständigkeiten und die Last
   jeder Abteilung. Jedes Signal bekommt einen Wert, eine Begründung und – wo es geht –
   einen Planeten (Abteilung), damit das Universe zeigen kann, wo es gerade lebt. */
export type SignalKind = 'incident' | 'mail' | 'task' | 'event' | 'doc' | 'team' | 'department' | 'gap';
export interface MindSignal extends MindNudge { kind: SignalKind; score: number }

const minutesUntil = (e: MindEvent, now: Date) => {
  if (!e.time) return null;
  const [h, m] = e.time.split(':').map(Number);
  const at = new Date(now); at.setHours(h, m, 0, 0);
  return e.date === isoDay(now) ? Math.round((at.getTime() - now.getTime()) / 60000) : null;
};

export function attentionSignals(ctx: MindContext, opts: { drafts?: boolean } = {}): MindSignal[] {
  const drafts = opts.drafts !== false;
  const out: MindSignal[] = [];
  const today = isoDay(ctx.now);
  const tomorrow = isoDay(new Date(ctx.now.getTime() + 86_400_000));
  const { open, overdue, dueToday } = openTasks(ctx);
  const deptName = new Map(ctx.departments.map((d) => [d.id, d.name]));

  // Offene Vorfälle schlagen alles (wie bisher in lib/mora/attention.ts und Heute).
  (ctx.incidents ?? []).forEach((x) => out.push({
    kind: 'incident', score: x.severity === 'critical' ? 99 : 94, id: `s-inc-${x.id}`, department: x.department ?? null,
    title: x.title, why: x.severity === 'critical' ? 'Kritischer Vorfall · Nightwatch' : 'Offener Vorfall · Nightwatch',
    action: { id: `nav-labs-${x.id}`, kind: 'navigate', label: 'Ansehen', explanation: 'Öffnet Labs & System.', effect: 'ansicht', target: 'labs' },
  }));
  // Ehrlich bleiben: fehlt eine Quelle, sagt MÔRA das, statt „alles ruhig“ zu behaupten.
  [...(ctx.departmentGaps ?? [])].sort((a, b) => a.id.localeCompare(b.id)).forEach((d) => out.push({
    kind: 'gap', score: 32, id: `s-gap-${d.id}`, department: d.id, title: `${d.name} hat noch keine Datenquelle.`, why: 'Bestand unbekannt',
  }));
  if (ctx.gaps?.length) out.push({ kind: 'gap', score: 30, id: 's-gap', department: null, title: `${ctx.gaps.join(', ')} nicht verbunden`, why: 'Dort weiß ich gerade nichts – nicht „nichts los“' });

  // Mails, die auf eine Antwort warten (ältere zuerst wichtiger).
  mailsNeedingYou(ctx).forEach((m, i) => out.push({
    kind: 'mail', score: 78 - i * 6, id: `s-mail-${m.id}`, department: m.department ?? null,
    title: `${firstName(m.from)} wartet auf Antwort`, why: m.subject,
    action: drafts ? replyAction(m, ctx) : { id: `mail-${m.id}`, kind: 'open-mail', label: 'Mail öffnen', explanation: 'Wechselt nur die Ansicht.', effect: 'ansicht', mailId: m.id },
  }));

  // Aufgaben: überfällig > heute fällig; deine eigenen etwas wichtiger.
  const mine = (t: MindTask) => !!ctx.userName && !!t.assignee && normText(t.assignee).includes(normText(ctx.userName));
  overdue.forEach((t) => out.push({ kind: 'task', score: 88 + (mine(t) ? 6 : 0), id: `s-task-${t.id}`, department: t.department ?? null, title: t.title, why: 'Überfällig', action: complete(t) }));
  dueToday.forEach((t) => out.push({ kind: 'task', score: 60 + (mine(t) ? 8 : 0), id: `s-task-${t.id}`, department: t.department ?? null, title: t.title, why: mine(t) ? 'Heute fällig · bei dir' : 'Heute fällig', action: complete(t) }));
  // Auf eine Freigabe warten andere, auch wenn kein Datum daran steht. Abgehakt wird sie erst nach dem Ansehen.
  open.filter((t) => isApproval(t) && !overdue.includes(t) && !dueToday.includes(t)).forEach((t) => out.push({ kind: 'task', score: 56, id: `s-task-${t.id}`, department: t.department ?? null, title: t.title, why: 'Freigabe offen' }));

  // Termine bald: mit dem Dokument, das zur Vorbereitung passt.
  for (const e of ctx.events) {
    const mins = minutesUntil(e, ctx.now);
    if (mins === null || mins < 0 || mins > 180) continue;
    const doc = bestOf(words(e.title), ctx.docs, (d) => `${d.title} ${d.content}`);
    out.push({
      kind: 'event', score: mins <= 45 ? 92 : 70 - Math.round(mins / 10), id: `s-ev-${e.id}`, department: e.department ?? doc?.department ?? null,
      title: e.title, why: mins <= 1 ? 'Beginnt jetzt' : `In ${mins} min${doc ? ` · dazu: ${doc.title}` : ''}`,
      action: doc ? { id: `doc-${doc.id}`, kind: 'open-doc', label: 'Vorbereiten', explanation: 'Öffnet das passende Dokument.', effect: 'ansicht', docId: doc.id }
        : { id: `nav-today-${e.id}`, kind: 'navigate', label: 'Ansehen', explanation: 'Öffnet Heute.', effect: 'ansicht', target: 'today' },
    });
  }

  // Zuständigkeit fehlt: bald fällig, aber niemand trägt es.
  open.filter((t) => !t.assignee && t.due_date && t.due_date <= tomorrow).slice(0, 2).forEach((t) => out.push({
    kind: 'team', score: 58, id: `s-owner-${t.id}`, department: t.department ?? null,
    title: `Niemand trägt „${t.title}“`, why: t.due_date === today ? 'Heute fällig, ohne Zuständige' : 'Morgen fällig, ohne Zuständige',
  }));

  // Abteilungslast: wo sich Offenes staut.
  const load = new Map<string, { open: number; late: number }>();
  for (const t of open) if (t.department) {
    const l = load.get(t.department) ?? { open: 0, late: 0 };
    l.open += 1; if (t.due_date && t.due_date < today) l.late += 1;
    load.set(t.department, l);
  }
  for (const [dep, l] of load) if (l.open >= 5 || l.late >= 2) out.push({
    kind: 'department', score: 40 + l.late * 8 + l.open, id: `s-dep-${dep}`, department: dep,
    title: `${deptName.get(dep) ?? 'Eine Abteilung'} staut sich`, why: `${l.open} offen${l.late ? `, ${l.late} überfällig` : ''}`,
  });

  return out.sort((a, b) => b.score - a.score);
}

/** Die wichtigsten Signale, gemischt: höchstens zwei derselben Art. */
export function topAttention(ctx: MindContext, limit = 3, opts: { drafts?: boolean } = {}): MindSignal[] {
  const per = new Map<SignalKind, number>();
  const picked: MindSignal[] = [];
  for (const s of attentionSignals(ctx, opts)) {
    if ((per.get(s.kind) ?? 0) >= 2) continue;
    per.set(s.kind, (per.get(s.kind) ?? 0) + 1);
    picked.push(s);
    if (picked.length >= limit) break;
  }
  return picked;
}

/** Wie viele Sachen insgesamt jemanden brauchen. Eine Aufgabe und die wartende Mail dazu sind eine Sache. */
export function attentionTotal(ctx: MindContext): number {
  const waiting = new Set(mailsNeedingYou(ctx).map((m) => m.id));
  const sameCase = (id: string) => { const t = ctx.links?.get(`task:${id}`); return [t?.mailId, ...(t?.mailIds ?? [])].some((m) => m && waiting.has(m)); };
  return attentionSignals(ctx).filter((s) => ['incident', 'mail', 'event'].includes(s.kind) || (s.kind === 'task' && !sameCase(s.id.slice('s-task-'.length)))).length;
}

/** Puls je Abteilung (0–1): wie viel Aufmerksamkeit dort gerade liegt. */
export function departmentPulse(ctx: MindContext): Record<string, number> {
  const sum: Record<string, number> = {};
  for (const s of attentionSignals(ctx)) if (s.department) sum[s.department] = (sum[s.department] ?? 0) + s.score;
  const max = Math.max(1, ...Object.values(sum));
  return Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, Math.round((v / max) * 100) / 100]));
}

/** Je Abteilung eine kurze Zeile, was dort jemanden braucht. Ist nichts, fehlt die Zeile. */
export function departmentLines(ctx: MindContext): Record<string, string> {
  const { open, overdue, dueToday } = openTasks(ctx), waiting = mailsNeedingYou(ctx), out: Record<string, string> = {};
  for (const { id } of ctx.departments) {
    const n = (list: { department?: string | null }[]) => list.filter((x) => x.department === id).length;
    const say = (c: number, one: string, many: string) => (c ? `${c} ${c === 1 ? one : many}` : '');
    const line = [
      say(n(ctx.incidents ?? []), 'Meldung', 'Meldungen'), say(n(overdue), 'überfällig', 'überfällig'), say(n(waiting), 'Mail wartet', 'Mails warten'),
      say(n(open.filter((t) => isApproval(t) && !overdue.includes(t))), 'Freigabe offen', 'Freigaben offen'), say(n(dueToday.filter((t) => !isApproval(t))), 'heute fällig', 'heute fällig'),
    ].filter(Boolean).slice(0, 2).join(' · ');
    if (line) out[id] = line;
  }
  return out;
}
