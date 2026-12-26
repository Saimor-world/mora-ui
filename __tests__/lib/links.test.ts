import { buildLinks, type LinkInput } from '@/lib/links/links';
import { repliedLine } from '@/lib/links/mailSource';
import { signalKey } from '@/lib/links/signalKey';
import { mailsNeedingYou, type MindContext } from '@/lib/mora/localMind';
import { boardLine, boardView, freshText, isPast, newsLine } from '@/features/board/groups';
import { taskLineOf } from '@/lib/lea/live';

const input = (over: Partial<LinkInput> = {}): LinkInput => ({
  places: [{ id: 'kueche', name: 'Küche & Backstube', folders: [{ id: 'f0', name: 'Rezepte' }] }, { id: 'einkauf', name: 'Einkauf & Rösterei', folders: [{ id: 'f2', name: 'Lieferanten' }] }, { id: 'events', name: 'Events & Catering', folders: [{ id: 'f4', name: 'Anfragen' }] }],
  tasks: [
    { id: 't1', title: 'Angebot kalkulieren', status: 'in_progress', folder_id: 'f4', due_date: '2026-12-22T07:00', assignee: 'Jonas Weber', source: { mail_id: 'm1' } },
    { id: 't2', title: 'Freigabe Kaffeelieferung Rösterei Höhenblick', status: 'backlog', folder_id: 'f2', due_date: '2026-12-21', assignee: 'Inhaber' },
    { id: 't3', title: 'Teig ansetzen', status: 'done', folder_id: 'f0', due_date: '2026-12-22' },
  ],
  mails: [{ id: 'm1', subject: 'Catering', from: 'anfrage@studio-nordbahnhof.demo', body_text: 'Geht das?' }, { id: 'm2', subject: 'Lieferung', from_addr: 'post@roesterei-hoehenblick.demo', read: false }],
  events: [{ id: 'e1', title: 'Verkostung mit Jonas Weber', date: '2026-12-22', time: '10:00', duration: 60 }, { id: 'e2', title: 'Frühschicht Backstube', date: '2026-12-23', time: '06:30' }],
  docs: [{ id: 'd1', title: 'Menü', folder: 'f4' }, { id: 'd2', title: 'Rezept', folder: 'f0' }],
  incidents: [{ id: 'i1', title: 'Kühlung Backstube: Türsensor' }], ...over,
});
const names = (l: ReturnType<typeof buildLinks>, key: string) => l.related(key).map((r) => [r.thing.key, r.reason]);

describe('Verknüpfungen', () => {
  const l = buildLinks(input());
  it('findet die Abteilung über Ordner, verknüpfte Aufgabe oder den wörtlichen Namen', () => {
    expect(['task:t1', 'mail:m1', 'mail:m2', 'event:e2', 'event:e1', 'doc:d2', 'incident:i1'].map((k) => l.get(k)!.places)).toEqual([['events'], ['events'], [], ['kueche'], [], ['kueche'], ['kueche']]);
  });
  it('nennt zu jeder Verbindung den belegten Grund, in beide Richtungen', () => {
    expect(names(l, 'task:t1')).toEqual([['mail:m1', 'Daraus ist diese Aufgabe entstanden'], ['event:e1', 'Jonas Weber ist dabei'], ['doc:d1', 'Liegt auch in Anfragen']]);
    expect(names(l, 'mail:m1')).toEqual([['task:t1', 'Aus dieser Mail entstanden']]);
    expect(names(l, 'mail:m2')).toEqual([['task:t2', 'Gehört auch zu Roesterei Hoehenblick']]);
    const talk = input(); talk.tasks[0].source = { mail_id: 'm1', mail_ids: ['m1', 'm2'] };
    const t = buildLinks(talk);
    expect(names(t, 'task:t1').slice(0, 2)).toEqual([['mail:m1', 'Daraus ist diese Aufgabe entstanden'], ['mail:m2', 'Aus demselben Gespräch']]);
    expect(names(t, 'mail:m2')).toContainEqual(['task:t1', 'Aus demselben Gespräch']);
    expect(t.get('mail:m2')!.places).toEqual(['events']);
    for (const a of l.things) for (const r of l.related(a.key)) expect(l.related(r.thing.key).map((x) => x.thing.key)).toContain(a.key);
  });
  it('rät nicht: mehrdeutige Wörter und Vornamen verbinden nichts', () => {
    const two = buildLinks(input({ places: [{ id: 'a', name: 'Küche Nord', folders: [] }, { id: 'b', name: 'Küche Süd', folders: [] }], events: [{ id: 'x', title: 'Putzen Küche', date: '2026-12-22' }], tasks: [{ id: 'y', title: 'Anruf', status: 'backlog', assignee: 'Jonas', due_date: '2026-12-22' }], docs: [], mails: [], incidents: [] }));
    expect(two.get('event:x')!.places).toEqual([]);
    expect(two.related('event:x')).toEqual([]);
  });
  it('kommt mit leeren Daten zurecht', () => {
    expect(buildLinks({ places: [], tasks: [], mails: [], events: [], docs: [], incidents: [] }).things).toEqual([]);
  });
});

it('findet zur Meldung im Pult die Sache dahinter', () => {
  expect(['s-task-t1', 's-mail-m1', 's-ev-e1', 's-inc-i1', 's-owner-t2', 's-dep-kueche'].map(signalKey)).toEqual(['task:t1', 'mail:m1', 'event:e1', 'incident:i1', 'task:t2', null]);
});

describe('Arbeitsfläche', () => {
  const links = buildLinks(input()), base = { links, today: '2026-12-22', now: '09:00', me: 'Marius', waiting: new Set(['m1']) };
  it('zeigt jede Sache genau einmal, und die Zahlen passen dazu', () => {
    const v = boardView(base), all = [v.needs, v.due, v.soon, v.undated, v.done, v.events, v.later, v.mails, v.docs, v.folded].flat().map((t) => t.key);
    expect(new Set(all).size).toBe(all.length);
    expect(all.sort()).toEqual(links.things.map((t) => t.key).sort());
    expect(v.needs.map((t) => t.key)).toEqual(['incident:i1', 'task:t1', 'task:t2']);
    expect(v.news.get('task:t1')!.key).toBe('mail:m1');
    expect(boardLine(v, () => false)).toBe('1 überfällig · 1 heute fällig · 1 Mail wartet auf Antwort · noch 1 Termin');
    expect(boardLine(v, () => false, false)).not.toContain('Termin');
  });
  it('zählt eine Fälligkeit mit Uhrzeit als heute, überall gleich', () => {
    const line = taskLineOf(input().tasks as never, new Date('2026-12-22T12:00:00Z'), 'Europe/Berlin');
    expect([line.dueToday, line.overdue]).toEqual([1, 1]);
  });
  it('filtert dieselbe Fläche auf eine Abteilung', () => {
    const v = boardView({ ...base, place: 'events' });
    expect([v.needs, v.due, v.docs].map((x) => x.map((t) => t.key))).toEqual([['task:t1'], [], ['doc:d1']]);
  });
  it('nennt einen Termin erst nach seinem Ende vorbei', () => {
    const e = links.get('event:e1')!;
    expect([isPast(e, '2026-12-22', '10:30'), isPast(e, '2026-12-22', '11:01'), isPast(e, '2026-12-22', '11:01', 'laeuft'), isPast(e, '2026-12-22', '09:00', 'erledigt')]).toEqual([false, true, false, true]);
  });
});

describe('eigene Antwort im Gespräch', () => {
  const answered = (replied_at?: string) => { const i = input(); i.tasks[0].source = { mail_id: 'm1', mail_ids: ['m1', 'm2'], replied_at }; return buildLinks(i); };
  const waiting = (l: ReturnType<typeof buildLinks>) => mailsNeedingYou({ links: l, tasks: [], events: [], docs: [], departments: [],
    mails: ['m1', 'm2'].map((id) => ({ id, subject: 'x', from: 'y', body: 'Geht das?', needsYou: true })) } as unknown as MindContext).map((m) => m.id);
  it('gilt für die Aufgabe und jede Mail des Gesprächs', () => {
    const at = '2026-12-22T08:12:00+00:00', l = answered(at);
    expect(['task:t1', 'mail:m1', 'mail:m2', 'task:t2'].map((k) => l.get(k)!.repliedAt ?? null)).toEqual([at, at, at, null]);
  });
  it('nimmt beantwortete Mails aus „wartet auf Antwort“, und nur diese', () => {
    expect(waiting(buildLinks(input()))).toEqual(['m1', 'm2']);
    // Ein Gespräch, eine offene Antwort: die auf die neueste Mail.
    expect(waiting(answered())).toEqual(['m2']);
    expect(waiting(answered('2026-12-22T08:12:00+00:00'))).toEqual([]);
  });
  it('sagt den Tag so, wie man ihn sagt', () => {
    const now = new Date(2026, 11, 28, 18, 0), at = (day: number, h: number, m: number) => repliedLine(new Date(2026, 11, day, h, m).toISOString(), now);
    expect([at(28, 9, 5), at(27, 23, 59), at(3, 7, 0)]).toEqual(['Du hast heute um 09:05 Uhr geantwortet.', 'Du hast gestern um 23:59 Uhr geantwortet.', 'Du hast am 3.12. um 07:00 Uhr geantwortet.']);
    expect([repliedLine(null), repliedLine('kaputt')]).toEqual(['', 'Du hast geantwortet.']);
  });
});

describe('Der Morgen danach', () => {
  const talk = (source: object, task: object = {}, last: object = {}) => buildLinks(input({
    tasks: [{ id: 'a', title: 'Angebot Weber', status: 'backlog', folder_id: 'f4', due_date: '2026-12-28', source: { mail_id: 'x1', mail_ids: ['x1', 'x2'], ...source }, ...task }],
    mails: [{ id: 'x1', subject: 'Catering', from: 'Clara Weber', read: false }, { id: 'x2', subject: 'Re: Catering', from: 'Clara Weber', body_text: 'Wir brauchen es schon morgen Mittag.', read: false, ...last }],
    events: [], docs: [], incidents: [],
  }));
  const view = (links: ReturnType<typeof buildLinks>, over = {}) => boardView({ links, today: '2026-12-27', now: '08:00', me: 'Marius', waiting: new Set<string>(), ...over });
  const keys = (l: { key: string }[]) => l.map((t) => t.key);

  it('neue Mail zur offenen Aufgabe: ein Vorgang, die Mail steht nur dort, die Frist bleibt', () => {
    const v = view(talk({}));
    expect([keys(v.needs), keys(v.mails), v.soon, v.undated]).toEqual([['task:a'], [], [], []]);
    expect([v.news.get('task:a')!.body, v.needs[0].date]).toEqual(['Wir brauchen es schon morgen Mittag.', '2026-12-28']);
    expect(boardLine(v, () => false)).toBe('1 neue Mail');
    expect([v.news.get('task:a')!.asks, view(talk({}), { waiting: new Set(['x2']) }).news.get('task:a')!.asks]).toEqual([false, true]);
    expect(boardLine(view(talk({}), { waiting: new Set(['x2']) }), () => false)).toBe('1 Mail wartet auf Antwort');
  });
  it('schon beantwortet oder gelesen: nichts Neues, und die alten Mails stehen nicht noch einmal da', () => {
    const v = view(talk({ replied_at: '2026-12-26T17:00:00Z' }));
    expect([keys(v.needs), keys(v.soon), keys(v.mails), v.news.size]).toEqual([[], ['task:a'], [], 0]);
    expect(view(talk({}, {}, { read: true })).news.size).toBe(0);
  });
  it('heute fällig ohne Zuständigen liegt bei dir, mit fremdem Namen im Team', () => {
    const due = (assignee?: string) => view(talk({ replied_at: '2026-12-26T17:00:00Z' }, { due_date: '2026-12-27', assignee }));
    expect(keys(due().needs)).toEqual(['task:a']);
    expect([keys(due('Mira Sommer').needs), keys(due('Mira Sommer').due)]).toEqual([[], ['task:a']]);
  });
  it('wer die Firmenpost nicht sehen darf, sieht auch an der Aufgabe keine Mail', () => {
    const v = view(talk({}), { showMail: false });
    expect([v.news.size, keys(v.needs), keys(v.soon)]).toEqual([0, [], ['task:a']]);
  });
  it('zeigt nur das neu Geschriebene, nicht die zitierte Mail darunter', () => {
    expect(freshText('Gern, bis morgen!\n\nAm 26.12.2026 um 17:00 schrieb Marius:\n> Hallo')).toBe('Gern, bis morgen!');
    expect(freshText('> nur Zitat')).toBe('> nur Zitat');
    expect(freshText(null)).toBe('');
    const line = (body: string) => newsLine({ key: 'mail:x', kind: 'mail', id: 'x', title: 'Catering', places: [], person: 'Clara Weber', body });
    expect([line('Guten Tag Frau Berg,\n\nwir sind\njetzt 55.'), line('Hallo zusammen, geht das?'), line('')]).toEqual(['Clara Weber: wir sind jetzt 55.', 'Clara Weber: Hallo zusammen, geht das?', 'Clara Weber: Catering']);
  });
});
