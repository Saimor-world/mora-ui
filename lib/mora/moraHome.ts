/**
 * MÔRAs Zuhause auf der Brücke: was sie greifbar hat, was sie zeigt, was sie weitergeführt hat
 * und was auf eine Freigabe wartet. Nur aus dem echten Snapshot (lokal: Beispieldaten), nichts erfunden.
 */
import type { TodaySnapshot, TodayMailItem, TodayTask, TodayCalendarEvent } from '@/lib/api/todayClient';
import { CANONICAL_SHIP_DEPARTMENTS } from '@/lib/universe/shipDepartments';

export type MoraIntent = 'mails' | 'termine' | 'aufgaben' | 'dokumente' | 'finanzen' | 'los';
export const MORA_INTENTS: MoraIntent[] = ['mails', 'termine', 'aufgaben', 'dokumente', 'finanzen', 'los'];

const norm = (s: string) => s.toLocaleLowerCase('de').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Freier Satz → Werkzeug. Nur feste Stichwörter, kein Modell. */
export function moraIntent(line: string): MoraIntent | null {
  const t = norm(line);
  if (!t.trim()) return null;
  if (/(am meisten los|meisten los|wo ist .*los|wo brennt|was ist los|lage)/.test(t)) return 'los';
  if (/(mail|post|nachricht|posteingang|inbox)/.test(t)) return 'mails';
  if (/(termin|kalender|heute an|steht an|meeting)/.test(t)) return 'termine';
  if (/(aufgabe|to-?do|erledigen|faellig|eintrag)/.test(t)) return 'aufgaben';
  if (/(dokument|unterlage|datei|ordner|akte)/.test(t)) return 'dokumente';
  if (/(finanz|geld|budget|rechnung|liquid|konto)/.test(t)) return 'finanzen';
  return null;
}

export const clean = (t?: string | null) => (t ?? '').replace(/\[(fiktiv)\]|\((fiktiv)\)/gi, '').trim();
const ok = (s?: { status?: string; complete?: boolean } | null) => !!s?.complete && (s.status === 'ok' || s.status === 'empty');
const hm = (iso?: string | null) => (iso && /T(\d\d:\d\d)/.exec(iso)?.[1]) || '';

export function deptName(id?: string | null): string {
  if (!id) return '';
  const seed = CANONICAL_SHIP_DEPARTMENTS.find(d => d.id === id);
  if (seed) return seed.name;
  if (typeof document !== 'undefined') {
    const b = document.querySelector<HTMLElement>(`[data-planet-key="${CSS.escape(id)}"]`);
    if (b?.dataset.planetName) return b.dataset.planetName;
  }
  return '';
}

export type Row = { id: string; title: string; meta: string; kind: 'mail' | 'task' | 'event' | 'doc'; unread?: boolean; late?: boolean; date?: string; excerpt?: string };
/** Erste echte Zeilen eines Textes (Markdown entfernt), nichts dazuerfunden. */
export function excerptOf(text?: string | null, title = '', n = 150): string {
  const lines = (text ?? '').split('\n').map(l => l.replace(/^#+\s*|^[-*]\s+|\*\*|__|`/g, '').trim()).filter(Boolean);
  const body = lines.filter((l, i) => !(i === 0 && title && norm(title).includes(norm(l)))).join(' · ');
  return body.length > n ? body.slice(0, n - 1).trimEnd() + '…' : body;
}

export function mailRows(s: TodaySnapshot | null, n = 5): Row[] {
  if (!s || !ok(s.mail)) return [];
  return [...s.mail.items].sort((a, b) => (b.received_at ?? '').localeCompare(a.received_at ?? '')).slice(0, n)
    .map((m: TodayMailItem) => ({ id: m.id, kind: 'mail', title: clean(m.subject) || '(ohne Betreff)', unread: !m.read, excerpt: excerptOf((m as { snippet?: string }).snippet || (m as { body_text?: string }).body_text),
      meta: [clean(m.from).split('·')[0].trim(), hm(m.received_at), deptName(m.department_id)].filter(Boolean).join(' · ') }));
}
export function eventRows(s: TodaySnapshot | null, n = 5): Row[] {
  if (!s || !ok(s.calendar)) return [];
  return [...s.calendar.events].sort((a, b) => `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`)).slice(0, n)
    .map((e: TodayCalendarEvent) => ({ id: e.id, kind: 'event', title: clean(e.title), date: e.date,
      meta: [e.time ? `${e.time} Uhr` : 'ganztägig', clean(e.location), deptName(e.department_id)].filter(Boolean).join(' · ') }));
}
function allTasks(s: TodaySnapshot | null): TodayTask[] {
  if (!s || !ok(s.tasks)) return [];
  const seen = new Set<string>();
  return [...s.tasks.overdue, ...s.tasks.due_today, ...s.tasks.items].filter(t => t.id && !seen.has(t.id) && seen.add(t.id) && t.status !== 'done');
}
export function taskRows(s: TodaySnapshot | null, n = 5, dept?: string): Row[] {
  const late = new Set((s && ok(s.tasks) ? s.tasks.overdue : []).map(t => t.id));
  const today = s?.date;
  return allTasks(s).filter(t => !dept || t.department_id === dept).slice(0, n)
    .map(t => ({ id: t.id, kind: 'task', title: clean(t.title), late: late.has(t.id),
      meta: [late.has(t.id) ? 'überfällig' : t.due_date === today ? 'heute fällig' : t.due_date ? `fällig ${t.due_date.split('-').reverse().slice(0, 2).join('.')}.` : '', deptName(t.department_id)].filter(Boolean).join(' · ') }));
}
/** Dokumente aus den Abteilungen, die heute Post bekommen haben (Reihenfolge der Post). */
export function docRows(s: TodaySnapshot | null, n = 5, dept?: string): Row[] {
  const order = dept ? [dept] : Array.from(new Set((s && ok(s.mail) ? s.mail.items : []).map(m => m.department_id).filter(Boolean) as string[]));
  const out: Row[] = [];
  for (const id of order) {
    const d = CANONICAL_SHIP_DEPARTMENTS.find(x => x.id === id);
    for (const f of d?.folders ?? []) for (const doc of f.docs) out.push({ id: doc.id, kind: 'doc', title: clean(doc.title), meta: `${d!.name} · ${clean(f.name)}` });
  }
  return out.slice(0, n);
}
export const FINANCE_DEPT = 'dept-finanzen';

export type Busy = { id: string; name: string; score: number; mails: number; tasks: number; events: number };
/** Wo ist am meisten los: ungelesene Post + offene Einträge (fällig doppelt) + Termine je Abteilung. */
export function busiest(s: TodaySnapshot | null): Busy | null {
  if (!s) return null;
  const m = new Map<string, Busy>();
  const get = (id?: string | null) => { if (!id) return null; if (!m.has(id)) m.set(id, { id, name: deptName(id), score: 0, mails: 0, tasks: 0, events: 0 }); return m.get(id)!; };
  if (ok(s.mail)) for (const x of s.mail.items) { const b = get(x.department_id); if (b && !x.read) { b.mails++; b.score++; } }
  const due = new Set([...(ok(s.tasks) ? s.tasks.due_today : []), ...(ok(s.tasks) ? s.tasks.overdue : [])].map(t => t.id));
  for (const t of allTasks(s)) { const b = get(t.department_id); if (b) { b.tasks++; b.score += due.has(t.id) ? 2 : 1; } }
  if (ok(s.calendar)) for (const e of s.calendar.events) { const b = get(e.department_id); if (b) { b.events++; b.score++; } }
  return [...m.values()].filter(b => b.name).sort((a, b) => b.score - a.score)[0] ?? null;
}

/** Spuren: was seit heute Morgen bei MÔRA angekommen ist und was sie daraus gemacht hat – mit Beleg. */
export type Trace = { id: string; time: string; text: string; evidence?: { kind: 'mail'; id: string; label: string } };
export function traces(s: TodaySnapshot | null, n = 5): Trace[] {
  if (!s) return [];
  const mails = ok(s.mail) ? s.mail.items : [];
  const subject = (id: string) => clean(mails.find(x => x.id === id)?.subject);
  const out: Trace[] = [];
  for (const t of allTasks(s)) {
    const src = (t as TodayTask).source;
    if (src?.kind === 'mail' && subject(src.mail_id)) {
      const mail = mails.find(x => x.id === src.mail_id);
      out.push({ id: 'task-' + t.id, time: hm(mail?.received_at), text: `Aus „${subject(src.mail_id)}“ den Eintrag „${clean(t.title)}“ vorbereitet`, evidence: { kind: 'mail', id: src.mail_id, label: 'Originalmail' } });
    }
  }
  for (const x of mails) {
    const d = deptName(x.department_id);
    if (d && !out.some(o => o.evidence?.id === x.id)) out.push({ id: 'mail-' + x.id, time: hm(x.received_at), text: `„${clean(x.subject)}“ gelesen und ${d} zugeordnet`, evidence: { kind: 'mail', id: x.id, label: 'Originalmail' } });
  }
  return out.sort((a, b) => b.time.localeCompare(a.time)).slice(0, n);
}

/** Wartet auf Marius: vorbereitete Einträge aus Mails und Mails, die ausdrücklich um Prüfung/Freigabe bitten. */
export type Release = { id: string; title: string; why: string; evidence: { kind: 'mail'; id: string; label: string } };
export function releases(s: TodaySnapshot | null): Release[] {
  if (!s) return [];
  const mails = ok(s.mail) ? s.mail.items : [];
  const out: Release[] = [];
  for (const t of allTasks(s)) {
    const src = t.source;
    const mail = src?.kind === 'mail' ? mails.find(x => x.id === src.mail_id) : undefined;
    if (mail) out.push({ id: 'task-' + t.id, title: clean(t.title), why: `Vorschlag aus der Mail von ${clean(mail.from).split('·')[0].trim() || 'unbekannt'}`, evidence: { kind: 'mail', id: mail.id, label: 'Beleg: ' + clean(mail.subject) } });
  }
  for (const m of mails) if (/(freigabe|abnahme|pruef|prüf)/i.test(norm(m.subject ?? '')) && !out.some(o => o.evidence.id === m.id))
    out.push({ id: 'mail-' + m.id, title: clean(m.subject), why: `${clean(m.from).split('·')[0].trim()} bittet um deine Prüfung`, evidence: { kind: 'mail', id: m.id, label: 'Beleg: Originalmail' } });
  return out;
}

/** Alle Unterlagen aller Abteilungen (für die Suche „ich möchte … sehen“). */
export function allDocRows(): Row[] {
  const out: Row[] = [];
  for (const d of CANONICAL_SHIP_DEPARTMENTS) for (const f of d.folders ?? []) for (const doc of f.docs)
    out.push({ id: doc.id, kind: 'doc', title: clean(doc.title), meta: `${d.name} · ${clean(f.name)}`, excerpt: excerptOf(doc.content, doc.title) });
  return out;
}

/** Was MÔRA auf einen Satz hin aus dem Dock holt: höchstens drei Dinge, oder Spuren/Freigaben/Lage, oder nichts. */
export type MoraFetch =
  | { kind: 'items'; items: Row[]; say: string }
  | { kind: 'spuren' | 'freigabe' | 'los'; say: string }
  | { kind: 'none'; say: string };
const STOP = new Set(('mora zeig zeige zeigst mir mal bitte die der das den dem des von vom zum zur ich moechte will wuerde gern gerne sehen anschauen ansehen oeffne oeffnen hol hole her ' +
  'mein meine meinen was wie wo gibt es ist sind fuer und mit an auf aus heute jetzt neue neuen neueste letzte letzten ' +
  'mail mails email e-mail post nachricht nachrichten termin termine kalender dokument dokumente unterlage unterlagen datei dateien aufgabe aufgaben eintrag eintraege').split(' '));
const KIND_HINT: [RegExp, Row['kind']][] = [[/(mail|post|nachricht|schreiben von)/, 'mail'], [/(termin|kalender|meeting|treffen)/, 'event'], [/(aufgabe|to-?do|eintrag|erledigen)/, 'task'], [/(dokument|unterlage|datei|angebot|vertrag|konzept|manifest|akte)/, 'doc']];
export function moraFetch(line: string, s: TodaySnapshot | null): MoraFetch {
  const t = norm(line).replace(/[^\p{L}\p{N}\s-]/gu, ' ');
  if (!t.trim()) return { kind: 'none', say: '' };
  if (/(was hast du (gemacht|erledigt|getan)|waehrend ich weg|was ist passiert|spuren|was war los)/.test(t)) return { kind: 'spuren', say: 'Das habe ich weitergeführt, während du weg warst.' };
  if (/(was wartet|wartet auf mich|freigabe|freigeben|was muss ich (pruefen|entscheiden))/.test(t)) return { kind: 'freigabe', say: 'Das wartet auf deine Freigabe.' };
  if (/(am meisten los|wo brennt|wo ist .*los)/.test(t)) return { kind: 'los', say: '' };
  const hint = KIND_HINT.find(([re]) => re.test(t))?.[1];
  const words = t.split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
  const pool: Row[] = [...mailRows(s, 50), ...eventRows(s, 50), ...taskRows(s, 50), ...allDocRows()];
  const score = (r: Row) => { const h = norm(`${r.title} ${r.meta}`); return words.reduce((n, w) => n + (h.includes(w) ? 1 : 0), 0); };
  let items: Row[];
  if (words.length) {
    const hits = pool.map(r => ({ r, n: score(r) + (r.kind === hint ? 0.5 : 0) })).filter(x => x.n >= 1).sort((a, b) => b.n - a.n);
    const best = hits[0]?.n ?? 0;
    items = hits.filter(x => x.n >= best - 0.5).map(x => x.r);
    if (hint && items.some(r => r.kind === hint)) items = items.filter(r => r.kind === hint);
  } else items = hint ? pool.filter(r => r.kind === hint) : [];
  items = items.slice(0, 3);
  if (!items.length) return { kind: 'none', say: hint ? 'Dazu finde ich gerade nichts.' : 'Das finde ich nicht. Meinst du eine Mail, einen Termin, ein Dokument oder eine Abteilung?' };
  return { kind: 'items', items, say: '' };
}
/** Anfrage an MÔRA (synchron): true, wenn sie etwas holt oder antwortet. */
export const MORA_FETCH_EVENT = 'saimor:mora-fetch';
export function requestMoraFetch(line: string): boolean {
  if (typeof window === 'undefined') return false;
  const detail = { line, handled: false };
  window.dispatchEvent(new CustomEvent(MORA_FETCH_EVENT, { detail }));
  return detail.handled;
}

/** Der echte Inhalt eines Objekts für sein Fenster im Raum – nur, was in den Daten steht. */
export type ObjectText = { head: string; meta: string; body: string[] };
export function objectText(o: { id: string; kind: Row['kind']; mailId?: string }, s: TodaySnapshot | null): ObjectText | null {
  if (o.kind === 'mail') {
    const m = s && ok(s.mail) ? s.mail.items.find(x => x.id === (o.mailId ?? o.id)) : undefined;
    if (!m) return null;
    const text = (m as { body_text?: string }).body_text || (m as { snippet?: string }).snippet || '';
    return { head: clean(m.subject) || '(ohne Betreff)', meta: [clean(m.from), hm(m.received_at)].filter(Boolean).join(' · '), body: text.split(/\n{2,}/).map(t => t.trim()).filter(Boolean) };
  }
  if (o.kind === 'event') {
    const e = s && ok(s.calendar) ? s.calendar.events.find(x => x.id === o.id) : undefined;
    if (!e) return null;
    return { head: clean(e.title), meta: [e.date?.split('-').reverse().join('.'), e.time ? `${e.time} Uhr` : 'ganztägig'].filter(Boolean).join(' · '), body: [clean(e.location), deptName(e.department_id)].filter(Boolean) };
  }
  if (o.kind === 'task') {
    const t = allTasks(s).find(x => x.id === o.id);
    if (!t) return null;
    return { head: clean(t.title), meta: [t.due_date ? `fällig ${t.due_date.split('-').reverse().join('.')}` : '', deptName(t.department_id)].filter(Boolean).join(' · '), body: [] };
  }
  for (const d of CANONICAL_SHIP_DEPARTMENTS) for (const f of d.folders ?? []) for (const doc of f.docs) if (doc.id === o.id) {
    const lines = (doc.content ?? '').split(/\n{2,}/).map(l => l.replace(/^#+\s*|\*\*|__|`/gm, '').trim()).filter(Boolean);
    return { head: clean(doc.title), meta: `${d.name} · ${clean(f.name)}`, body: lines.filter((l, i) => !(i === 0 && norm(doc.title).includes(norm(l)))) };
  }
  return null;
}
