/** @jest-environment node */
import { crewSource, loadCrew, readCoreCrew, sendCrew } from '@/lib/crew/source';

const env = { ...process.env };
let calls: Array<{ url: string; body?: Record<string, unknown> }> = [];
let answer: () => Response;
const core = (data: unknown, status = 200) => new Response(JSON.stringify({ data, meta: { api_version: 'v3' } }), { status, headers: { 'content-type': 'application/json' } });
const members = [{ handle: 'marius', name: 'Marius', kind: 'human', active: true }, { handle: 'claude', name: 'Claude (KI)', kind: 'agent', active: true }, { handle: 'alt', name: 'Alt', kind: 'agent', active: false }];
const msg = (id: string, from: string, to: string, kind: string, text: string) => ({ id, at: '2026-12-22T10:00:00Z', from, to, kind, text });

beforeEach(() => {
  process.env = { ...env, NEXT_PUBLIC_CREW_SOURCE: 'core' }; calls = [];
  answer = () => core({ company: { name: 'Café' }, me: 'marius', members, messages: [] });
  global.fetch = jest.fn(async (url: unknown, init?: RequestInit) => { calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined }); return answer(); }) as unknown as typeof fetch;
});
afterAll(() => { process.env = env; });

test('Produktion nutzt den CORE, Entwicklung und Vorschau die lokale Datei', () => {
  delete process.env.NEXT_PUBLIC_CREW_SOURCE; delete process.env.NEXT_PUBLIC_OS_PREVIEW;
  expect(crewSource()).toBe('local');
  (process.env as Record<string, string>).NODE_ENV = 'production';
  expect(crewSource()).toBe('core');
  process.env.NEXT_PUBLIC_OS_PREVIEW = 'local';
  expect(crewSource()).toBe('local');
});

test('liest Firma, eigene Rolle und Mitglieder vom Server, nie aus der lokalen Datei', async () => {
  const s = await loadCrew('co 1');
  expect(calls.map((c) => c.url)).toEqual([expect.stringContaining('/v3/crew?company_id=co%201')]);
  expect(s).toMatchObject({ me: 'marius', crew: { account: 'Café' } });
  expect(s!.crew.members.map((m) => [m.id, m.role, !!m.left])).toEqual([['marius', 'owner', false], ['claude', 'agent', false], ['alt', 'agent', true], ['mora', 'host', false]]);
});

test('ohne Mitgliedschaft, ohne Firma und bei fremden Antworten bleibt der Funk weg', async () => {
  for (const raw of [null, {}, { me: null, members: [], messages: [] }, { me: 'x' }]) expect(readCoreCrew(raw)).toBeNull();
  expect(await loadCrew(null)).toBeNull();
  answer = () => core(null, 404);
  expect(await loadCrew('co')).toBeNull();
});

test('MÔRAs Antwort entsteht beim Lesen, stabil und nur aus dem Verlauf davor', () => {
  const messages = [msg('a', 'claude', 'alle', 'claim', 'Funk'), msg('b', 'marius', 'mora', 'ask', 'Was macht Claude?'), msg('c', 'claude', 'alle', 'claim', 'Später')];
  const read = () => readCoreCrew({ me: 'marius', members, messages })!.messages;
  expect(read().map((m) => m.id)).toEqual(['a', 'b', 'b_mora', 'c']);
  expect(read()[2]).toMatchObject({ from: 'mora', to: 'marius', reply: 'b', at: messages[1].at });
  expect(read()[2].text).toContain('Funk');
  expect(read()[2].text).not.toContain('Später');
  expect(read()).toEqual(read());
  // „Claude (KI)“ wird auch als „Claude“ erkannt.
  expect(read()[2].text).toContain('Claude (KI) arbeitet gerade an „Funk“');
});

test('sendet ohne Absender und gilt erst nach Bestätigung als angekommen', async () => {
  answer = () => core({ id: 'f_1' }, 201);
  await sendCrew('co', { text: 'Hi', to: 'alle', kind: 'note', clientId: 'ui_12345678' });
  expect(calls[0].body).toEqual({ company_id: 'co', client_id: 'ui_12345678', text: 'Hi', to: 'alle', kind: 'note' });
  answer = () => core({});
  await expect(sendCrew('co', { text: 'Hi', to: 'alle', kind: 'note', clientId: 'ui_12345678' })).rejects.toThrow();
  answer = () => core(null, 429);
  await expect(sendCrew('co', { text: 'Hi', to: 'alle', kind: 'note', clientId: 'ui_12345678' })).rejects.toThrow();
  await expect(sendCrew(null, { text: 'Hi', to: 'alle', kind: 'note', clientId: 'ui_12345678' })).rejects.toThrow();
});
