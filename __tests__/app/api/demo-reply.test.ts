/** @jest-environment node */
// Ohne Sprachmodell antwortet MÔRA in der Demo aus den Demo-Daten. Nie anderswo, nie mit Erfundenem.
import { NextRequest } from 'next/server';

const env = { ...process.env };
let calls: string[] = [];
let broken = false;
let reply = '[Mora KI Mock Response] hallo';
beforeEach(() => {
  jest.resetModules(); calls = []; broken = false; reply = '[Mora KI Mock Response] hallo';
  process.env = { ...env, NODE_ENV: 'production', SAIMOR_CORE_URL: 'http://demo-core:8081' } as NodeJS.ProcessEnv;
  global.fetch = jest.fn(async (input: unknown) => {
    const url = String(input); calls.push(url);
    if (url.endsWith('/v3/chat')) return Response.json({ data: { reply, provider: 'mock' } });
    if (broken) return new Response('', { status: 503 });
    if (url.includes('/v3/tasks')) return Response.json({ data: [
      { id: '1', title: 'Freigabe Kaffeelieferung', status: 'backlog', assignee: 'Inhaber', folder_id: 'einkauf-1' },
      { id: '2', title: 'Hafermilch zählen', status: 'in_progress', assignee: 'Mira S.', folder_id: 'einkauf-1' },
      { id: '3', title: 'Altes', status: 'done', folder_id: 'einkauf-1' }] });
    if (url.includes('/v3/mail')) return Response.json({ data: { messages: [{ subject: 'Rösterei: Lieferung' }] } });
    return Response.json({ data: [{ id: 'd', name: 'Einkauf & Rösterei' }] });
  }) as unknown as typeof fetch;
});
afterAll(() => { process.env = env; });

async function ask(host: string, message: string) {
  const { POST } = await import('@/app/api/core/[...slug]/route');
  const res = await POST(new NextRequest(`https://${host}/api/core/v3/chat`, { method: 'POST', headers: { host }, body: JSON.stringify({ message, context: { company_id: 'cafe' } }) }), { params: Promise.resolve({ slug: ['v3', 'chat'] }) } as never);
  return (await res.json()).data as { reply: string; provider: string };
}

test('Frage zum Einkauf: nur Offenes aus den Daten, für die aktive Firma', async () => {
  const a = await ask('demo.saimor.xyz', 'Wie steht es im Einkauf?');
  expect(a.reply).toContain('Hafermilch zählen (Mira S., in Arbeit)');
  expect(a.reply).toContain('Rösterei: Lieferung');
  expect(a.reply).not.toContain('Altes');
  expect(a.provider).toBe('demo-uebersicht');
  expect(calls.slice(1).every((u) => u.startsWith('http://demo-core:8081/') && u.includes('company_id=cafe'))).toBe(true);
});

test('fällt CORE aus, sagt sie das und erfindet nichts', async () => {
  broken = true;
  const a = await ask('demo.saimor.xyz', 'Was steht heute an?');
  expect(a.reply).toContain('Die Aufgaben kann ich gerade nicht lesen.');
  expect(a.reply).toContain('Die Post kann ich gerade nicht lesen.');
});

test.each(['owner.saimor.xyz', 'hq.saimor.world'])('%s bleibt unberührt', async (host) => {
  expect((await ask(host, 'Einkauf?')).reply).toBe(reply);
  expect(calls).toHaveLength(1);
});

test('eine echte Modell-Antwort bleibt, wie sie ist', async () => {
  reply = 'Echte Antwort';
  expect((await ask('demo.saimor.xyz', 'Einkauf?')).reply).toBe('Echte Antwort');
  expect(calls).toHaveLength(1);
});
