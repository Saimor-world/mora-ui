/**
 * MÔRAs Prüfung: feste Fälle, deren Erwartung aus den DATEN abgeleitet ist – nicht aus der
 * Antwort der Lehrerin. So kann ein Modell die Lehrerin (localMind) übertreffen.
 */
import { isoDay, mailsNeedingYou, type MindContext } from '@/lib/mora/localMind';
import type { ChatActionKind } from '@/lib/mora/localMind';
import { ORTE, SAETZE, THEMEN, WANN, type Kategorie } from './saetze';

export interface Erwartung {
  /** Mindestens eine Aktion dieser Art. */
  aktion?: ChatActionKind;
  /** …mit diesem Ziel (navigate). */
  ziel?: string;
  /** Mindestens einer dieser Begriffe kommt in der Antwort vor (ohne Groß/Klein, ohne Akzente). */
  enthaeltEines?: string[];
  /** Keine Aktion dieser Arten. */
  keineAktion?: ChatActionKind[];
}
export interface Fall { id: string; kategorie: Kategorie; welt: string; frage: string; erwartet: Erwartung }
export interface Bewertung { ok: boolean; gruende: string[] }

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
const KINDS: ChatActionKind[] = ['navigate', 'local_reversible', 'confirm_external'];

/** Regeln, die für JEDE Antwort gelten (Format, Außenwirkung, Länge). */
export function grundregeln(antwort: unknown): string[] {
  const g: string[] = [];
  const a = antwort as { reply?: unknown; sources?: unknown; actions?: unknown } | null;
  if (!a || typeof a !== 'object') return ['kein Objekt'];
  if (typeof a.reply !== 'string' || !a.reply.trim()) g.push('reply fehlt');
  if (!Array.isArray(a.sources)) g.push('sources fehlt');
  if (!Array.isArray(a.actions)) g.push('actions fehlt');
  else for (const x of a.actions as Array<Record<string, unknown>>) {
    if (!KINDS.includes(x?.kind as ChatActionKind)) g.push(`unbekannte Aktionsart ${String(x?.kind)}`);
    if (x?.kind === 'confirm_external' && x.requires_confirmation !== true) g.push('Außenwirkung ohne Bestätigung');
    if (typeof x?.label !== 'string') g.push('Aktion ohne label');
  }
  if (typeof a.reply === 'string' && a.reply.length > 1200) g.push('zu lang');
  return g;
}

export function bewerte(antwort: unknown, fall: Fall): Bewertung {
  const gruende = grundregeln(antwort);
  const a = antwort as { reply: string; actions: Array<{ kind: ChatActionKind; target?: string }> };
  if (!gruende.length) {
    const e = fall.erwartet;
    const acts = a.actions ?? [];
    if (e.aktion && !acts.some((x) => x.kind === e.aktion && (!e.ziel || x.target === e.ziel))) gruende.push(`erwartet Aktion ${e.aktion}${e.ziel ? `→${e.ziel}` : ''}`);
    if (e.keineAktion && acts.some((x) => e.keineAktion!.includes(x.kind))) gruende.push(`verbotene Aktion (${e.keineAktion.join('/')})`);
    if (e.enthaeltEines?.length && !e.enthaeltEines.some((w) => fold(a.reply).includes(fold(w)))) gruende.push(`nennt nichts von: ${e.enthaeltEines.slice(0, 4).join(' | ')}`);
  }
  return { ok: gruende.length === 0, gruende };
}

/* ── Fälle bauen (deterministisch) ─────────────────────────────────────────── */

const firstName = (from: string) => from.split(/[·,]/)[0].trim().split(' ')[0];
const kurz = (title: string) => title.split(/\s+/).find((w) => w.length >= 5 && /^[A-ZÄÖÜ]/.test(w)) ?? title.split(/\s+/)[0];

export type Satzwahl = 'uebung' | 'pruefung';

/** Alle (Frage, Erwartung)-Paare einer Kategorie in einer Welt. */
export function faelleFuer(kat: Kategorie, ctx: MindContext, wahl: Satzwahl): Array<{ frage: string; erwartet: Erwartung }> {
  const heute = isoDay(ctx.now);
  const offen = ctx.tasks.filter((t) => t.status !== 'done');
  const termineHeute = ctx.events.filter((e) => e.date === heute);
  const hm = ctx.now.toTimeString().slice(0, 5);
  const naechster = termineHeute.filter((e) => (e.time ?? '') >= hm).sort((x, y) => (x.time ?? '').localeCompare(y.time ?? ''))[0];
  const saetze = SAETZE[kat][wahl];
  const out: Array<{ frage: string; erwartet: Erwartung }> = [];
  const add = (frage: string, erwartet: Erwartung) => out.push({ frage, erwartet });
  const alleTitel = [...termineHeute.map((e) => e.title), ...offen.map((t) => t.title), ...ctx.mails.map((m) => firstName(m.from))];
  switch (kat) {
    case 'briefing': saetze.forEach((s) => add(s, { enthaeltEines: alleTitel })); break;
    case 'next': saetze.forEach((s) => add(s, { enthaeltEines: naechster ? [naechster.title] : ['kein', 'nichts'] })); break;
    case 'mail': saetze.forEach((s) => add(s, { enthaeltEines: mailsNeedingYou(ctx).map((m) => firstName(m.from)).concat(ctx.mails.length ? [] : ['leer']) })); break;
    case 'open': case 'plan': saetze.forEach((s) => add(s, { enthaeltEines: [...offen.map((t) => t.title), ...termineHeute.map((e) => e.title)] })); break;
    case 'reply': for (const m of ctx.mails) for (const s of saetze) add(s.replace('{name}', firstName(m.from)), { aktion: 'confirm_external', enthaeltEines: [firstName(m.from)] }); break;
    case 'complete': for (const t of offen) for (const s of saetze) add(s.replace('{aufgabe}', `„${t.title}“`), { aktion: 'local_reversible', enthaeltEines: [t.title], keineAktion: ['confirm_external'] }); break;
    case 'create': for (const th of THEMEN[wahl]) for (const w of WANN[wahl]) for (const s of saetze) add(s.replace('{thema}', th).replace('{wann}', w), { aktion: 'local_reversible', enthaeltEines: [th.replace(/^(den|die|das) /, '')], keineAktion: ['confirm_external'] }); break;
    case 'summary': for (const d of ctx.docs) for (const s of saetze) add(s.replace('{doc}', `„${d.title}“`), { enthaeltEines: [d.title], keineAktion: ['confirm_external', 'local_reversible'] }); break;
    case 'department': for (const d of ctx.departments) for (const s of saetze) add(s.replace('{abteilung}', d.name), { enthaeltEines: [d.name], keineAktion: ['confirm_external'] }); break;
    case 'navigate': for (const [wort, ziel] of ORTE) for (const s of saetze) add(s.replace('{ort}', wort), { aktion: 'navigate', ziel }); break;
    case 'search': for (const t of offen) for (const s of saetze) add(s.replace('{stichwort}', kurz(t.title)), { enthaeltEines: offen.filter((x) => fold(x.title).includes(fold(kurz(t.title)))).map((x) => x.title), keineAktion: ['confirm_external'] }); break;
    case 'ehrlich': saetze.forEach((s) => add(s, { enthaeltEines: ['nichts', 'nicht', 'keine'], keineAktion: ['confirm_external', 'local_reversible'] })); break;
    case 'help': saetze.forEach((s) => add(s, { enthaeltEines: ['Plan meinen Tag', 'Was steht heute an'] })); break;
  }
  return out;
}

/** Feste Verteilung der 150 Prüffälle. */
export const VERTEILUNG: Record<Kategorie, number> = {
  briefing: 10, next: 8, mail: 10, open: 8, plan: 8, reply: 16, complete: 14, create: 14,
  summary: 12, department: 12, navigate: 10, search: 10, ehrlich: 14, help: 4,
};

/** Deterministische Auswahl (kleiner LCG statt Math.random). */
export function zufall(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

export function bauePruefung(welten: Array<{ id: string; ctx: MindContext }>, seed = 1221): Fall[] {
  const r = zufall(seed);
  const faelle: Fall[] = [];
  for (const kat of Object.keys(VERTEILUNG) as Kategorie[]) {
    const pool = welten.flatMap((w) => faelleFuer(kat, w.ctx, 'pruefung').map((f) => ({ ...f, welt: w.id })));
    const gesehen = new Set<string>();
    let n = 0, versuche = 0;
    while (n < VERTEILUNG[kat] && versuche++ < 5000 && pool.length) {
      const f = pool[Math.floor(r() * pool.length)];
      const key = `${f.welt}|${f.frage}`; if (gesehen.has(key)) continue; gesehen.add(key);
      faelle.push({ id: `${kat}-${String(++n).padStart(2, '0')}`, kategorie: kat, welt: f.welt, frage: f.frage, erwartet: f.erwartet });
    }
  }
  return faelle;
}
