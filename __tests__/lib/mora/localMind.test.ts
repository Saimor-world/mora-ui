import { answerLocally, nudgesFor, draftReply, type MindContext } from '@/lib/mora/localMind';
import { buildCanonicalShipWorld, buildShipTodaySnapshot, CANONICAL_SHIP_DEPARTMENTS } from '@/lib/universe/shipDepartments';

const now = new Date(2026, 11, 20, 9, 30);

function ctx(): MindContext {
  const world = buildCanonicalShipWorld(now);
  const snap = buildShipTodaySnapshot('company-local-demo', 'u', 't', now);
  const deptOf = new Map<string, string>();
  CANONICAL_SHIP_DEPARTMENTS.forEach((d) => d.tasks.forEach((t) => deptOf.set(t.id, d.id)));
  return {
    now,
    userName: 'Marius',
    tasks: world.tasks.map((t) => ({ ...t, department: deptOf.get(t.id) ?? null })),
    events: (snap.calendar.events ?? []).map((e: any) => ({ id: e.id, title: e.title, date: e.date ?? '2026-12-20', time: e.time })),
    mails: snap.mail.items.map((m: any) => ({ id: m.id, subject: m.subject, from: m.from, body: m.body_text, department: m.department_id })),
    docs: CANONICAL_SHIP_DEPARTMENTS.flatMap((d) => d.folders.flatMap((f) => f.docs.map((x) => ({ ...x, department: d.name, folder: f.name })))),
    departments: CANONICAL_SHIP_DEPARTMENTS.map((d) => ({ id: d.id, name: d.name })),
  };
}

describe('MÔRA lokaler Verstand', () => {
  it('fasst den Tag aus den Beispieldaten zusammen', () => {
    const a = answerLocally('Was steht heute an?', ctx());
    expect(a.intent).toBe('briefing');
    expect(a.text).toMatch(/Termine/);
    expect(a.actions.some((x) => x.kind === 'draft-reply')).toBe(true);
  });

  it('nennt den nächsten Termin', () => {
    const a = answerLocally('Wer kommt als Nächstes?', ctx());
    expect(a.intent).toBe('next');
    expect(a.text).toMatch(/Teamrunde/);
  });

  it('entwirft eine Antwort, sendet aber nichts', () => {
    const a = answerLocally('Antworte Lea', ctx());
    expect(a.intent).toBe('reply');
    expect(a.text).toMatch(/24 Seiten/);
    expect(a.actions[0]).toMatchObject({ kind: 'draft-reply', effect: 'aussenwirkung' });
  });

  it('hakt eine Aufgabe nur als Vorschlag ab', () => {
    const a = answerLocally('Hak den Rückruf ab', ctx());
    expect(a.intent).toBe('complete');
    expect(a.actions[0]).toMatchObject({ kind: 'complete-task', effect: 'lokal' });
  });

  it('legt eine Erinnerung für morgen an', () => {
    const a = answerLocally('Erinnere mich morgen an den Probedruck', ctx());
    expect(a.actions[0]).toMatchObject({ kind: 'create-task', due: '2026-12-21' });
    expect((a.actions[0] as any).title).toMatch(/^Den Probedruck|^Probedruck/);
  });

  it('fasst ein Dokument zusammen', () => {
    const a = answerLocally('Fass die Architektur-Charta zusammen', ctx());
    expect(a.intent).toBe('summary');
    expect(a.text).toMatch(/Werkstatt/);
  });

  it('kennt Abteilungen und plant den Tag', () => {
    expect(answerLocally('Wie steht es in Design & Studio?', ctx()).intent).toBe('department');
    const plan = answerLocally('Plan meinen Tag', ctx());
    expect(plan.intent).toBe('plan');
    expect(plan.text).toMatch(/1\./);
  });

  it('rät nicht, wenn nichts passt', () => {
    expect(answerLocally('Wie wird das Wetter in Lissabon?', ctx()).intent).toBe('unknown');
  });

  it('schlägt pro Fläche vor, was dich braucht', () => {
    const post = nudgesFor('post', ctx());
    expect(post.length).toBeGreaterThan(0);
    expect(post[0].action?.kind).toBe('draft-reply');
    expect(nudgesFor('today', ctx()).length).toBeGreaterThan(0);
  });

  it('unterschreibt ohne Namen neutral', () => {
    expect(draftReply({ id: 'm', subject: 'x', from: 'Nina Berg · Kontor', body: 'Wann kann ich dich anrufen?' }, null)).toMatch(/Viele Grüße$/);
  });
});

describe('gemeinsames Antwortformat (Gok)', () => {
  const { toChatEnvelope, fromChatAction } = jest.requireActual('@/lib/mora/localMind');
  it('Entwurf ist confirm_external mit Bestätigung, Abhaken local_reversible, Rückweg verlustfrei', () => {
    const c = ctx();
    const env = toChatEnvelope(answerLocally("Antworte Lea", c), c);
    expect(typeof env.reply).toBe('string');
    const draft = env.actions.find((a: { kind: string }) => a.kind === 'confirm_external');
    expect(draft).toMatchObject({ requires_confirmation: true, target: 'post' });
    expect(env.sources.some((s: { kind: string }) => s.kind === 'mail')).toBe(true);
    expect(fromChatAction(draft)).toMatchObject({ kind: 'draft-reply', effect: 'aussenwirkung' });
    expect(fromChatAction({ id: 'x', kind: 'navigate', label: 'Post', target: 'post', payload: {}, requires_confirmation: false })).toMatchObject({ kind: 'navigate', target: 'post' });
    expect(fromChatAction({ id: 'y', kind: 'confirm_external', label: 'Zahlen', payload: { op: 'pay' }, requires_confirmation: true })).toBeNull();
  });
});

describe('Aufmerksamkeit aus allen Daten', () => {
  const { attentionSignals, topAttention, departmentPulse } = jest.requireActual('@/lib/mora/localMind');
  it('mischt Quellen, Vorfälle zuerst, ehrlich bei Lücken, Puls je Abteilung', () => {
    const c = { ...ctx(), incidents: [{ id: 'i1', title: 'Backup fehlgeschlagen', severity: 'critical', department: 'dept-produkt' }], gaps: ['Kalender'] };
    const all = attentionSignals(c);
    expect(all[0]).toMatchObject({ kind: 'incident', department: 'dept-produkt' });
    expect(new Set(all.map((s: { kind: string }) => s.kind)).size).toBeGreaterThan(2);
    expect(all.some((s: { kind: string }) => s.kind === 'gap')).toBe(true);
    const top = topAttention(c, 3);
    expect(top).toHaveLength(3);
    const kinds = top.map((s: { kind: string }) => s.kind);
    for (const k of new Set(kinds)) expect(kinds.filter((x: string) => x === k).length).toBeLessThanOrEqual(2);
    const pulse = departmentPulse(c);
    expect(Math.max(...(Object.values(pulse) as number[]))).toBe(1);
  });
});
