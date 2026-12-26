import { senderName } from '@/lib/mora/senderName';

/**
 * Was gehört wohin, und was gehört zusammen? Eine Antwort für Universe, Heute, Abteilungen und MÔRA.
 * Jede Verbindung steht wörtlich in den Daten und nennt ihren Grund. Nichts wird geraten.
 */
export type ThingKind = 'task' | 'mail' | 'event' | 'doc' | 'incident';
export interface Thing {
  key: string; kind: ThingKind; id: string; title: string;
  /** Abteilungen, zu denen die Sache gehört; leer heißt: in den Daten steht keine. */
  places: string[];
  folder?: string | null; date?: string | null; time?: string | null; duration?: number | null;
  person?: string | null; done?: boolean; status?: string; body?: string; mailId?: string | null; mailIds?: string[]; unread?: boolean;
  /** Letztes Wort im Gespräch hat der Inhaber, seit diesem Zeitpunkt. */
  repliedAt?: string | null;
  /** Mail: Zeitpunkt der Ankunft, soweit bekannt. */
  at?: string | null;
  /** Aufgabe: was dazu entschieden ist. */
  decision?: string | null;
}
export interface LinkPlace { id: string; name: string; folders: { id: string; name: string }[] }
export interface LinkInput {
  places: LinkPlace[];
  tasks: { id: string; title: string; status: string; due_date?: string | null; folder_id?: string | null; department_id?: string | null; assignee?: string | null; source?: { mail_id: string; mail_ids?: string[]; replied_at?: string } | null; decision?: { text: string } | null }[];
  mails: { id: string; subject?: string | null; from?: string | null; from_addr?: string | null; to_addr?: string | null; snippet?: string | null; body_text?: string | null; read?: boolean; department_id?: string | null; received_at?: string | null; date?: string | null }[];
  events: { id: string; title: string; date: string; time?: string | null; duration?: number | null; department_id?: string | null; attendees?: string[] | null }[];
  docs: { id: string; title: string; folder: string }[];
  incidents: { id: string; title: string; department_id?: string | null }[];
}
export interface Related { thing: Thing; reason: string }
export interface Links { things: Thing[]; get: (key: string) => Thing | undefined; related: (key: string) => Related[]; placeName: (id: string) => string; folderName: (id?: string | null) => string }

export const keyOf = (kind: ThingKind, id: string) => `${kind}:${id}`;
/** Umlaute und ihre Umschrift zählen gleich: „Rösterei Höhenblick“ ist „roesterei-hoehenblick“. */
export const plainKey = (s: string) => ` ${s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const DONE = /^(done|erledigt|closed|completed)$/i;
const host = (address?: string | null) => address?.match(/@([^\s>]+)/)?.[1]?.toLowerCase() ?? '';
const clean = (person?: string | null) => (person ?? '').replace(/\s*\((fiktiv|demo)\)\s*$/i, '').trim();

export function buildLinks(input: LinkInput): Links {
  const placeById = new Map(input.places.map((p) => [p.id, p])), folderHome = new Map<string, string>(), folderNames = new Map<string, string>();
  for (const p of input.places) for (const f of p.folders) { folderHome.set(f.id, p.id); folderNames.set(f.id, f.name); }
  // Wörter eines Abteilungsnamens gelten nur, wenn sie zu genau einer Abteilung gehören.
  const words = new Map<string, string | null>();
  for (const p of input.places) for (const w of new Set(plainKey(p.name).trim().split(' '))) if (w.length > 4) words.set(w, words.has(w) ? null : p.id);
  const known = (id?: string | null) => (id && placeById.has(id) ? [id] : []);
  const named = (title: string) => [...new Set(plainKey(title).trim().split(' ').flatMap((w) => words.get(w) ?? []))];

  const things: Thing[] = [];
  const add = (t: Omit<Thing, 'key'>) => { things.push({ ...t, key: keyOf(t.kind, t.id) }); };
  const fromMail = (mailId: string, source?: { mail_id: string } | null) => Boolean(source?.mail_id && (source.mail_id === mailId || source.mail_id.startsWith(`${mailId}-`)));

  for (const t of input.tasks) {
    const home = folderHome.get(t.folder_id ?? '');
    add({ kind: 'task', id: t.id, title: t.title, places: home ? [home] : known(t.department_id), folder: t.folder_id ?? null, date: t.due_date?.slice(0, 10) || null,
      time: t.due_date?.match(/T(\d\d:\d\d)/)?.[1] ?? null, person: clean(t.assignee) || null, done: DONE.test(t.status), status: t.status,
      mailId: input.mails.find((m) => fromMail(m.id, t.source))?.id ?? t.source?.mail_id ?? null, mailIds: t.source?.mail_ids, repliedAt: t.source?.replied_at ?? null, decision: t.decision?.text ?? null });
  }
  for (const m of input.mails) {
    const place = known(m.department_id);
    const fromTasks = things.filter((t) => t.kind === 'task' && (t.mailId === m.id || t.mailIds?.includes(m.id)));
    const viaTask = fromTasks.find((t) => t.places.length)?.places ?? [];
    add({ kind: 'mail', id: m.id, title: m.subject || '(ohne Betreff)', places: place.length ? place : viaTask, person: senderName(m.from || m.from_addr || '') || null,
      body: m.body_text || m.snippet || '', date: (m.received_at ?? m.date)?.slice(0, 10) ?? null, unread: m.read === false, at: m.received_at ?? m.date ?? null, repliedAt: fromTasks.find((t) => t.repliedAt)?.repliedAt ?? null });
  }
  for (const e of input.events) add({ kind: 'event', id: e.id, title: e.title, places: known(e.department_id).length ? known(e.department_id) : named(e.title), date: e.date, time: e.time ?? null, duration: e.duration ?? null });
  for (const d of input.docs) { const home = folderHome.get(d.folder); add({ kind: 'doc', id: d.id, title: d.title, places: home ? [home] : [], folder: d.folder }); }
  for (const i of input.incidents) add({ kind: 'incident', id: i.id, title: i.title, places: known(i.department_id).length ? known(i.department_id) : named(i.title) });

  // Geschäftspartner: der volle Name eines Absenders außerhalb des eigenen Hauses.
  const partners = new Map<string, string>();
  for (const m of input.mails) {
    const from = host(m.from_addr || m.from), own = host(m.to_addr), name = senderName(m.from || m.from_addr || ''), key = plainKey(name);
    if (name && !(from && from === own) && (key.trim().includes(' ') || key.trim().length >= 8)) partners.set(key, name);
  }
  const eventPeople = new Map(input.events.map((e) => [e.id, (e.attendees ?? []).map((a) => plainKey(clean(a)))]));
  const text = new Map(things.map((t) => [t.key, plainKey(t.kind === 'mail' ? `${t.person ?? ''} ${t.title}` : t.title)]));
  const partnersOf = new Map(things.map((t) => [t.key, [...partners.keys()].filter((p) => text.get(t.key)!.includes(p))]));
  const byKey = new Map(things.map((t) => [t.key, t]));

  const link = (a: Thing, b: Thing): [number, string] | null => {
    if (a.kind === 'task' && b.kind === 'mail' && a.mailId === b.id) return [0, 'Daraus ist diese Aufgabe entstanden'];
    if (a.kind === 'mail' && b.kind === 'task' && b.mailId === a.id) return [0, 'Aus dieser Mail entstanden'];
    if ((a.kind === 'task' && b.kind === 'mail' && a.mailIds?.includes(b.id)) || (a.kind === 'mail' && b.kind === 'task' && b.mailIds?.includes(a.id))) return [0, 'Aus demselben Gespräch'];
    const partner = partnersOf.get(a.key)!.find((p) => partnersOf.get(b.key)!.includes(p));
    if (partner) return [1, `Gehört auch zu ${partners.get(partner)}`];
    const [task, event] = a.kind === 'task' ? [a, b] : [b, a];
    if (task.kind === 'task' && event.kind === 'event' && task.person && task.date === event.date) {
      const who = plainKey(task.person);
      if (who.trim().includes(' ') && (text.get(event.key)!.includes(who) || eventPeople.get(event.id)?.includes(who))) return [2, a === task ? `${task.person} ist dabei` : `Aufgabe von ${task.person}`];
    }
    if (a.folder && a.folder === b.folder && (a.kind === 'doc') !== (b.kind === 'doc')) return [3, `Liegt auch in ${folderNames.get(a.folder) ?? 'diesem Ordner'}`];
    if ((a.kind === 'incident') !== (b.kind === 'incident')) {
      const other = a.kind === 'incident' ? b : a;
      if (other.kind === 'task' && a.places.some((p) => b.places.includes(p))) return [4, `Auch in ${placeById.get(a.places.find((p) => b.places.includes(p))!)!.name}`];
    }
    return null;
  };
  const cache = new Map<string, Related[]>();
  return {
    things, get: (key) => byKey.get(key),
    related: (key) => {
      const a = byKey.get(key); if (!a) return [];
      if (!cache.has(key)) cache.set(key, things.filter((b) => b !== a).flatMap((b) => { const l = link(a, b); return l ? [{ rank: l[0] + (b.done ? 10 : 0), thing: b, reason: l[1] }] : []; })
        .sort((x, y) => x.rank - y.rank || (x.thing.date ?? '9').localeCompare(y.thing.date ?? '9')).map(({ thing, reason }) => ({ thing, reason })));
      return cache.get(key)!;
    },
    placeName: (id) => placeById.get(id)?.name ?? '', folderName: (id) => folderNames.get(id ?? '') ?? '',
  };
}
