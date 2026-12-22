/** @jest-environment node */
// Eine Demo unter eigener Adresse darf weder das Cookie der Produktion setzen noch deren CORE ansprechen.
import { NextRequest } from 'next/server';

const env = { ...process.env };
const calls: string[] = [];
beforeEach(() => {
  jest.resetModules(); calls.length = 0;
  process.env = { ...env, NODE_ENV: 'production', SAIMOR_CORE_URL: 'http://demo-core:8081' } as NodeJS.ProcessEnv;
  delete process.env.NEXT_PUBLIC_MORA_AGENT_URL; delete process.env.NEXT_PUBLIC_CORE_API_URL; delete process.env.NEXT_PUBLIC_SAIMOR_CORE_URL;
  global.fetch = jest.fn(async (url: unknown) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ success: true, session_token: 'sess_demo' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
});
afterAll(() => { process.env = env; });

async function entryCookie(host: string) {
  const { POST } = await import('@/app/api/auth/website-entry-login/route');
  const res = await POST(new NextRequest(`https://${host}/api/auth/website-entry-login`, { method: 'POST', headers: { host }, body: JSON.stringify({ entryToken: 't' }) }));
  return res.headers.get('set-cookie') ?? '';
}

test('auf demo.saimor.xyz gilt die Sitzung nur dort', async () => {
  const c = await entryCookie('demo.saimor.xyz');
  expect(c).toContain('mora_auth_token=sess_demo');
  expect(c).not.toContain('Domain=');
});

test('auf hq.saimor.world bleibt das geteilte Cookie', async () => {
  expect(await entryCookie('hq.saimor.world')).toContain('Domain=.saimor.world');
});

test('Agent-Aufrufe gehen an den eingestellten CORE, nie still an die Produktion', async () => {
  const { GET } = await import('@/app/api/core/[...slug]/route');
  await GET(new NextRequest('https://demo.saimor.xyz/api/core/v1/mora/agent/status'), { params: Promise.resolve({ slug: ['v1', 'mora', 'agent', 'status'] }) } as never);
  expect(calls).toEqual(['http://demo-core:8081/v1/mora/agent/status']);
});

test('MÔRA darf nachdenken, eine Statusabfrage nicht, und Antworten laufen ohne Zeitlimit weiter', async () => {
  const waits: number[] = [];
  const real = global.setTimeout;
  const spy = jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => { waits.push(ms ?? 0); return real(fn, ms); }) as never);
  const cleared = jest.spyOn(global, 'clearTimeout');
  const { GET, POST } = await import('@/app/api/core/[...slug]/route');
  const call = (method: 'GET' | 'POST', path: string) => (method === 'GET' ? GET : POST)(
    new NextRequest(`https://demo.saimor.xyz/api/core/${path}`, { method, ...(method === 'POST' ? { body: '{}' } : {}) }), { params: Promise.resolve({ slug: path.split('/') }) } as never);
  for (const [m, p] of [['GET', 'v1/health'], ['GET', 'v3/today'], ['POST', 'v3/tasks'], ['POST', 'v3/chat/stream']] as const) await call(m, p);
  expect(waits.filter((w) => w >= 4000)).toEqual([4000, 15000, 30000, 90000]);
  expect(cleared.mock.calls.length).toBeGreaterThanOrEqual(4);
  spy.mockRestore(); cleared.mockRestore();
});
