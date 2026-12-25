/** @jest-environment node */
import { mkdtempSync, copyFileSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { GET, POST } from '@/app/api/crew/route';

let dir: string;
const before = process.env.CREW_DIR;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'crew-'));
  copyFileSync(path.join(process.cwd(), 'crew/crew.json'), path.join(dir, 'crew.json'));
  writeFileSync(path.join(dir, 'funk.jsonl'), '');
  process.env.CREW_DIR = dir;
});
afterEach(() => {
  if (before === undefined) delete process.env.CREW_DIR; else process.env.CREW_DIR = before;
  rmSync(dir, { recursive: true, force: true });
});
const say = (body: object) => POST(new Request('http://localhost/api/crew', { method: 'POST', body: JSON.stringify(body) }));
const lines = () => readFileSync(path.join(dir, 'funk.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('eine Frage an MÔRA bekommt genau eine Antwort im Funk', async () => {
  expect((await say({ text: 'Wo stehen wir?', to: 'mora', kind: 'note' })).status).toBe(200);
  const [frage, antwort, ...rest] = lines();
  expect(rest).toHaveLength(0);
  expect(frage).toMatchObject({ from: 'marius', to: 'mora' });
  expect(antwort).toMatchObject({ from: 'mora', to: 'marius', reply: frage.id });
  const { messages } = await (await GET(new Request('http://localhost/api/crew'))).json();
  expect(messages).toHaveLength(2);
});

test('eine Nachricht an alle bleibt ohne Antwort von MÔRA', async () => {
  await say({ text: 'Wo stehen wir?', to: 'alle' });
  expect(lines()).toHaveLength(1);
});

test('zeigt, wer da ist: das offene OS meldet Marius, ein stiller Abruf niemanden', async () => {
  const seen = async (query = '') => Object.fromEntries((await (await GET(new Request(`http://localhost/api/crew${query}`))).json()).crew.members.map((m: { id: string; seen?: string }) => [m.id, !!m.seen]));
  expect(Object.values(await seen())).not.toContain(true);
  expect(await seen('?present=true')).toMatchObject({ marius: true, grok: false });
});
