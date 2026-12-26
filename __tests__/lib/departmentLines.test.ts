import { attentionSignals, attentionTotal, departmentLines, type MindContext } from '@/lib/mora/localMind';
import { boardView } from '@/features/board/groups';
import { buildLinks, type LinkInput } from '@/lib/links/links';

const task = (id: string, department: string, extra = {}) => ({ id, title: id, status: 'backlog', department, due_date: null, assignee: 'Mira', ...extra });
const ctx = (over: Partial<MindContext>) => ({
  now: new Date('2026-12-26T09:00:00'), tasks: [], events: [], mails: [], docs: [],
  departments: ['kueche', 'service', 'kasse', 'team'].map((id) => ({ id, name: id })), ...over,
}) as unknown as MindContext;

it('sagt je Abteilung kurz, was dort jemanden braucht', () => {
  const lines = departmentLines(ctx({
    tasks: [task('Backplan', 'kueche', { due_date: '2026-12-26' }), task('Dienstplan', 'team', { due_date: '2026-12-24' }), task('Freigabe Angebot', 'kasse'), task('Freigabe Rabatt', 'kasse'), task('Irgendwann', 'service')],
    incidents: [{ id: 'i', title: 'Türsensor', department: 'kueche' }],
  }));
  expect(lines).toEqual({ kueche: '1 Meldung · 1 heute fällig', team: '1 überfällig', kasse: '2 Freigaben offen' });
});

it('schweigt, wo nichts ansteht, und zählt Erledigtes nicht', () => {
  expect(departmentLines(ctx({ tasks: [task('Freigabe Angebot', 'kasse', { status: 'done' })] }))).toEqual({});
});

it('eine offene Freigabe steht unter „Braucht dich“, auch ohne Datum', () => {
  const links = buildLinks({ places: [], mails: [], events: [], docs: [], incidents: [],
    tasks: [{ id: 'f', title: 'Freigabe Kaffeelieferung', status: 'backlog', assignee: 'Inhaber' }, { id: 'n', title: 'Regal streichen', status: 'backlog', assignee: 'Mira' }] } as unknown as LinkInput);
  const v = boardView({ links, today: '2026-12-26', now: '09:00', me: 'Marius', waiting: new Set() });
  expect([v.needs.map((t) => t.id), v.undated.map((t) => t.id)]).toEqual([['f'], ['n']]);
});

it('Planet und Pult zählen dieselben Freigaben; Aufgabe und Mail dazu sind eine Sache', () => {
  const tasks = [task('Freigabe Angebot', 'kasse'), task('Angebot', 'service', { due_date: '2026-12-26' })];
  const mails = [{ id: 'm', subject: 'Anfrage', from: 'Nora', body: 'Können Sie uns ein Angebot schicken?', needsYou: true, department: 'service' }];
  const links = { get: (k: string) => (k === 'task:Angebot' ? { mailId: 'm' } : undefined) };
  const c = ctx({ tasks, mails, links } as unknown as Partial<MindContext>);
  expect(attentionSignals(c).filter((s) => s.why === 'Freigabe offen').map((s) => s.title)).toEqual(['Freigabe Angebot']);
  expect(attentionTotal(c)).toBe(2);
});
