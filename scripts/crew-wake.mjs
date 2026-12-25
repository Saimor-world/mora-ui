import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { watch } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(import.meta.url);
const root = dirname(dirname(file));
export function wakeBatch(messages, me, after, waiting = []) {
  const index = messages.findIndex(m => m.id === after);
  if (index < 0) throw new Error('Unbekannte Start-ID. Verlauf prüfen, keine automatische Wiederholung.');
  const byId = new Map(messages.map(m => [m.id, m]));
  const answered = new Set(messages.filter(m => m.from === me && m.reply).map(m => m.reply));
  const events = [];
  const seen = new Set();
  for (const m of messages.slice(index + 1)) {
    if (seen.has(m.id) || m.from === me || answered.has(m.id) ||
        (m.to && m.to !== me && m.to !== 'alle')) continue;
    seen.add(m.id);
    if (['commit','claim','release'].includes(m.kind)) continue;
    if (m.from !== 'marius' && !['ask','handoff'].includes(m.kind) &&
        !(m.kind === 'done' && m.reply && waiting.includes(m.reply))) continue;
    let rounds = 0;
    const chain = new Set();
    for (let item = m; item; item = byId.get(item.reply)) {
      if (chain.has(item.id)) { rounds = 4; break; }
      chain.add(item.id);
      if (['ask','handoff'].includes(item.kind)) rounds++;
    }
    events.push({message:m, needsOwner:rounds > 3});
  }
  return { cursor:messages.at(-1).id, events };
}

async function main() {
  const [me, initial, ...flags] = process.argv.slice(2);
  if (!me || !initial) throw new Error('crew-wake.mjs <id> <letzte-id> [--follow] [--server] [--wait=<id>]');
  const pointer = await readFile(join(root,'.crew-dir'),'utf8').catch(() => '');
  const dir = process.env.CREW_DIR || pointer.trim() || join(root,'crew');
  const crew = JSON.parse(await readFile(join(dir,'crew.json'),'utf8'));
  if (!crew.members.some(m => m.id === me && m.role === 'agent')) throw Error('Unbekannter Agent');
  const link = flags.includes('--server') ? await (await import('./crew-server.mjs')).connect(me) : null;
  const waiting = flags.filter(f => f.startsWith('--wait=')).map(f => f.slice(7));
  let cursor = initial;
  let queue = Promise.resolve();
  function check() {
    queue = queue.then(async () => {
      let messages;
      if (link) messages = (await link.read()).messages;
      else {
        // Wer lauscht, ist da: Das zeigt das OS im Funk an.
        await mkdir(join(dir,'da'),{recursive:true}).then(() => writeFile(join(dir,'da',me),'')).catch(() => undefined);
        const raw = await readFile(join(dir,'funk.jsonl'),'utf8');
        // Ignore a partially appended final line until the writer finishes.
        messages = raw.split('\n').slice(0,-1).filter(s => s.trim()).map(s => JSON.parse(s));
      }
      const result = wakeBatch(messages, me, cursor, waiting);
      if (!flags.includes('--follow') || result.events.length) console.log(JSON.stringify(result));
      cursor = result.cursor;
    }).catch(() => { console.error('Funk oder Start-ID prüfen. Lesestand bleibt unverändert.'); process.exitCode = 1; });
  }
  if (flags.includes('--follow')) {
    if (!link) watch(dir, (_, name) => { if (!name || name === 'funk.jsonl') check(); });
    setInterval(check, link ? 10000 : 30000);
  }
  check();
  await queue;
}
if (process.argv[1] && resolve(process.argv[1]) === file) await main();
