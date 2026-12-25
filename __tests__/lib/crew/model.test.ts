/** @jest-environment node */
import { mkdtemp, copyFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { POST } from '@/app/api/crew/route';
import { parseFunk } from '@/lib/crew/crew';
import { modelText } from '@/lib/crew/model';

const original = { ...process.env };
const realFetch = global.fetch;
const mockFetch = jest.fn();
let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'crew-model-'));
  await copyFile(join(process.cwd(),'crew/crew.json'), join(dir,'crew.json'));
  process.env.CREW_DIR = dir;
  process.env.CREW_MORA_MODEL = 'mora';
  global.fetch = mockFetch.mockReset();
});
afterEach(async () => {
  global.fetch = realFetch;
  for (const key of ['CREW_DIR','CREW_MORA_MODEL']) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
  await rm(dir, {recursive:true,force:true});
});
const send = (text:string, to='mora', origin='http://localhost') => POST(new Request('http://localhost/api/crew',{
  method:'POST', headers:{origin}, body:JSON.stringify({text,to,kind:'note'}),
}));
const tags = {models:[{name:'mora:latest',details:{format:'gguf'}}]};
const ok = (payload:unknown) => new Response(JSON.stringify(payload));
test('only explicit local questions call Ollama, exactly one linked text response, no actions', async () => {
  await send('Privater Testverlauf','alle');
  await send('Was macht Head?');
  await send('/modell Rundfunk','alle');
  expect(mockFetch).not.toHaveBeenCalled();
  mockFetch.mockResolvedValueOnce(ok(tags)).mockResolvedValueOnce(ok({done:true,message:{
    content:JSON.stringify({reply:'Guten Morgen',sources:[],actions:[{kind:'navigate',id:'unexecuted'}]})
  }}));
  expect((await send('/modell Hallo')).status).toBe(200);
  expect(mockFetch).toHaveBeenCalledTimes(2);
  const [url, options] = mockFetch.mock.calls[1];
  expect(url).toBe('http://127.0.0.1:11434/api/chat');
  expect(options.redirect).toBe('error');
  expect(JSON.parse(options.body).messages).toEqual([
    {role:'system',content:await readFile('mora-seele/charakter.md','utf8')},
    {role:'user',content:'Frage: Hallo'},
  ]);
  const log = parseFunk(await readFile(join(dir,'funk.jsonl'),'utf8'));
  expect(log).toHaveLength(6);
  expect(log[5]).toMatchObject({from:'mora',to:'marius',reply:log[4].id,text:'Lokaler Modellversuch · mora · Guten Morgen'});
});
test('rejects foreign origins and remote models without forwarding the question', async () => {
  expect((await send('/modell Hallo','mora','https://example.test')).status).toBe(403);
  process.env.CREW_MORA_MODEL = 'mora:cloud';
  expect(await modelText('/modell Hallo','.')).toMatch(/lokal installiert/);
  expect(mockFetch).not.toHaveBeenCalled();
});
test('missing model and malformed output never silently substitute a different model', async () => {
  mockFetch.mockResolvedValueOnce(ok({models:[]})).mockResolvedValueOnce(ok(tags))
    .mockResolvedValueOnce(ok({done:true,message:{content:'{}'}}));
  expect(await modelText('/modell Hallo','.')).toMatch(/nicht installiert/);
  expect(await modelText('/modell Hallo','.')).toMatch(/Keine verwertbare Antwort/);
  expect(mockFetch).toHaveBeenCalledTimes(3);
});
