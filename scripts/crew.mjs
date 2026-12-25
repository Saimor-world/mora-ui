#!/usr/bin/env node
/**
 * Crew-Funk für Agenten (Claude, Astra, …) – dasselbe Protokoll, das das OS anzeigt.
 *
 *   node scripts/crew.mjs <wer> note    "Text"            [--an astra|claude|grok|marius|alle]
 *   node scripts/crew.mjs <wer> ask     "Frage"           [--an marius]
 *   node scripts/crew.mjs <wer> claim   "Thema"           --dateien "lib/music/**,public/music/**"
 *   node scripts/crew.mjs <wer> done    "Thema – Ergebnis" [--antwort <id>]
 *   node scripts/crew.mjs <wer> release "Thema"
 *   node scripts/crew.mjs <wer> handoff "Was übergeben wird" --an claude
 *   node scripts/crew.mjs teilen <ordner>  gemeinsamen Funk-Ordner nutzen (mehrere Arbeitskopien)
 *   node scripts/crew.mjs hook <wer>       Git-Hook einrichten: jeder Commit meldet sich im Funk
 *   node scripts/crew.mjs commit <wer>     letzten Commit melden (macht der Hook von selbst)
 *   node scripts/crew.mjs inbox grok [--follow]  direkte Nachrichten und Rundfunk
 *   node scripts/crew.mjs da <wer>         nur zeigen, dass du da bist (inbox, status und Senden tun das von selbst)
 *   node scripts/crew.mjs log [n]          letzte Nachrichten
 *   node scripts/crew.mjs status [wer]     offene Übernahmen, Fragen an <wer>, Konflikte
 *
 * Mit --server geht dieselbe Meldung an den Funk im CORE statt in die lokale Datei:
 *   node scripts/crew.mjs claude note "Text" --server      node scripts/crew.mjs log 20 --server --als claude
 * Zugang je Agent in ~/.saimor/crew/<wer>.json (siehe scripts/crew-server.mjs). Beide Verläufe bleiben getrennt.
 *
 * Regeln: vor dem Anfassen von Dateien „claim“ mit --dateien; bei Konflikt erst klären.
 * Nichts pushen, mergen oder deployen – das entscheidet Marius.
 */
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// CREW_DIR: gemeinsamer Ordner, wenn Agenten in verschiedenen Arbeitskopien sitzen (sonst <repo>/crew).
// Zeile in <repo>/.crew-dir (nicht im Git) zeigt auf einen gemeinsamen Ordner.
const POINTER = (await fs.readFile(path.join(ROOT, '.crew-dir'), 'utf8').catch(() => '')).trim();
const DIR = process.env.CREW_DIR || POINTER || path.join(ROOT, 'crew');
const FUNK = path.join(DIR, 'funk.jsonl');
const KINDS = ['note', 'ask', 'claim', 'done', 'handoff', 'release'];
import { execFileSync } from 'child_process';
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();

const SERVER = process.argv.includes('--server');
const args = process.argv.slice(2).filter((a) => a !== '--server');
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));

const server = SERVER ? await import('./crew-server.mjs').then(async ({ connect }) => {
  if (['teilen', 'hook'].includes(args[0])) throw new Error('Das gibt es nur für den lokalen Funk.');
  const link = await connect(flag('als') ?? (args[0] === 'inbox' || args[0] === 'status' || args[0] === 'commit' || args[0] === 'da' ? args[1] : args[0]));
  return { ...link, first: await link.read() };
}).catch((e) => { console.error(e.message); process.exit(1); }) : null;
const crew = server ? server.first.crew : JSON.parse(await fs.readFile(path.join(DIR, 'crew.json'), 'utf8'));
const members = new Map(crew.members.map((m) => [m.id, m]));
const resolveMember = id => crew.members.find(m =>
  [m.id, m.name, ...(m.aliases ?? [])].some(n => n.toLowerCase() === id?.toLowerCase()))?.id ?? id;
const readFunk = async () => server ? (await import('../lib/crew/crew.ts')).withMoraReplies(crew, (await server.read()).messages) : (await fs.readFile(FUNK, 'utf8').catch(() => '')).split(/\r?\n/).filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const name = (id) => members.get(id)?.name ?? id;
const topic = (t) => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
const norm = (f) => f.replace(/\*\*.*$/, '').replace(/\*.*$/, '');
const time = (iso) => new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' });

function openClaims(msgs) {
  let open = [];
  for (const m of msgs) {
    if (m.kind === 'claim') open = [...open.filter((c) => !(c.from === m.from && topic(c.text) === topic(m.text))), m];
    if (m.kind === 'done' || m.kind === 'release') open = open.filter((c) => (m.reply ? c.id !== m.reply : !(c.from === m.from && topic(m.text).startsWith(topic(c.text)))));
  }
  return open;
}

const [first, second, third] = positional;
if (!first || first === 'help') { console.log((await fs.readFile(fileURLToPath(import.meta.url), 'utf8')).split('*/')[0]); process.exit(0); }

// Anwesenheit: Änderungsdatum von <funk-ordner>/da/<wer>. Auf dem Server macht das der CORE beim Lesen.
const here = async (id) => {
  if (server || !members.has(id)) return;
  await fs.mkdir(path.join(DIR, 'da'), { recursive: true }).then(() => fs.writeFile(path.join(DIR, 'da', id), '')).catch(() => undefined);
};
if (first === 'da') {
  const me = resolveMember(second);
  if (!members.has(me)) { console.error('Unbekanntes Mitglied'); process.exit(1); }
  await here(me);
  console.log(`${name(me)} ist da.`);
  process.exit(0);
}

if (first === 'teilen') {
  // node scripts/crew.mjs teilen <ordner>  → diese Kopie nutzt ab jetzt den gemeinsamen Funk
  if (!second) { console.error('Aufruf: node scripts/crew.mjs teilen <gemeinsamer-ordner>'); process.exit(1); }
  await fs.writeFile(path.join(ROOT, '.crew-dir'), path.resolve(second) + '\n', 'utf8');
  console.log(`Diese Kopie funkt jetzt über ${path.resolve(second)}`);
  process.exit(0);
}

if (first === 'hook') {
  if (!members.has(second)) { console.error(`Aufruf: node scripts/crew.mjs hook <${[...members.keys()].join('|')}>`); process.exit(1); }
  const hooks = path.resolve(ROOT, git('rev-parse', '--git-path', 'hooks'));
  const file = path.join(hooks, 'post-commit');
  const line = `node scripts/crew.mjs commit ${second} >/dev/null 2>&1 || true # crew-funk`;
  const old = await fs.readFile(file, 'utf8').catch(() => '');
  const body = old.includes('# crew-funk') ? old.replace(/^.*# crew-funk$/m, line) : `${old || '#!/bin/sh\n'}${old && !old.endsWith('\n') ? '\n' : ''}${line}\n`;
  await fs.mkdir(hooks, { recursive: true });
  await fs.writeFile(file, body, { encoding: 'utf8', mode: 0o755 });
  console.log(`Hook eingerichtet: Commits in dieser Arbeitskopie melden sich als ${name(second)} im Funk.`);
  process.exit(0);
}

if (first === 'commit') {
  const who = process.env.CREW_ME || second;
  if (!members.has(who)) process.exit(0);
  const [hash, subject] = git('log', '-1', '--format=%h%x09%s').split('\t');
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  const files = git('show', '--name-only', '--format=', 'HEAD').split(/\r?\n/).filter(Boolean);
  const msg = { id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), from: who, to: 'alle', kind: 'commit',
    text: `${hash} auf ${branch}: ${subject} (${files.length} Datei${files.length === 1 ? '' : 'en'})`, files: files.slice(0, 12) };
  if (server) await server.send(msg);
  else {
    await fs.mkdir(DIR, { recursive: true });
    await fs.appendFile(FUNK, JSON.stringify(msg) + '\n', 'utf8');
  }
  console.log(`Commit ${hash} im Funk gemeldet.`);
  process.exit(0);
}

if (first === 'inbox') {
  const me = resolveMember(second);
  if (!members.has(me)) { console.error('Unbekanntes Mitglied'); process.exit(1); }
  const seen = new Set();
  const poll = async initial => {
    await here(me);
    const incoming = (await readFunk()).filter(m => m.id && !seen.has(m.id) && m.from !== me &&
      (!m.to || m.to === 'alle' || resolveMember(m.to) === me));
    for (const m of incoming) seen.add(m.id);
    for (const m of initial ? incoming.slice(-20) : incoming) console.log(JSON.stringify(m));
  };
  await poll(true);
  while (args.includes('--follow')) {
    await new Promise(resolve => setTimeout(resolve, server ? 10_000 : 2000));
    await poll(false);
  }
  process.exit(0);
}

if (first === 'log') {
  const n = Number(second) || 20;
  for (const m of (await readFunk()).slice(-n)) console.log(`${time(m.at)}  ${name(m.from)} → ${m.to ? name(m.to) : 'alle'} · ${m.kind}: ${m.text}${m.files ? `  [${m.files.join(', ')}]` : ''}   (${m.id})`);
  process.exit(0);
}

if (first === 'status') {
  const msgs = await readFunk(); const me = resolveMember(second); await here(me);
  const claims = openClaims(msgs);
  console.log('Offene Übernahmen:'); for (const c of claims) console.log(`  · ${name(c.from)}: ${c.text}${c.files ? `  [${c.files.join(', ')}]` : ''}`); if (!claims.length) console.log('  – keine');
  // Each recipient answers broadcasts independently. Never show one's own question.
  const answered = new Set(msgs.filter(m => m.reply && (!me || m.from === me)).map(m => m.reply));
  const asks = msgs.filter(m => m.kind === 'ask' && !answered.has(m.id) &&
    (!me || (m.from !== me && (!m.to || m.to === me || m.to === 'alle'))));
  console.log(me ? `Offene Fragen an ${name(me)}:` : 'Offene Fragen:'); for (const a of asks) console.log(`  · ${name(a.from)}: ${a.text}   (${a.id})`); if (!asks.length) console.log('  – keine');
  for (let i = 0; i < claims.length; i++) for (let j = i + 1; j < claims.length; j++) {
    const a = claims[i], b = claims[j]; if (a.from === b.from) continue;
    if ((a.files ?? []).some((x) => (b.files ?? []).some((y) => norm(x).startsWith(norm(y)) || norm(y).startsWith(norm(x))))) console.log(`KONFLIKT: ${name(a.from)} und ${name(b.from)} wollen an dieselben Dateien.`);
  }
  process.exit(0);
}

const who = resolveMember(first), kind = second, text = third;
if (!members.has(who)) { console.error(`Unbekannt: ${who}. Crew: ${[...members.keys()].join(', ')}`); process.exit(1); }
if (!KINDS.includes(kind) || !text) { console.error('Aufruf: node scripts/crew.mjs <wer> <note|ask|claim|done|release|handoff> "Text" [--an wer] [--dateien a,b] [--antwort id]'); process.exit(1); }
await here(who);
const to = resolveMember(flag('an') ?? 'alle');
if (to !== 'alle' && !members.has(to)) { console.error('Unbekannter Empf�nger'); process.exit(1); }
const files = flag('dateien')?.split(',').map((s) => s.trim()).filter(Boolean);
if (kind === 'claim') {
  const mine = files ?? [];
  const clash = openClaims(await readFunk()).filter((c) => c.from !== who && (c.files ?? []).some((x) => mine.some((y) => norm(x).startsWith(norm(y)) || norm(y).startsWith(norm(x)))));
  if (clash.length) { console.error(`Nicht übernommen – überschneidet sich mit ${clash.map((c) => `${name(c.from)} („${c.text}“)`).join(', ')}. Erst im Funk klären.`); process.exit(2); }
}
const msg = { id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), from: who, to, kind, text, ...(files ? { files } : {}), ...(flag('antwort') ? { reply: flag('antwort') } : {}) };
if (server) {
  const saved = await server.send(msg).catch((e) => { console.error(`Nicht angekommen. ${e.message}`); process.exit(1); });
  const answer = to === 'mora' ? (await readFunk()).find((m) => m.id === `${saved.id}_mora`) : null;
  if (answer) console.log(JSON.stringify(answer));
  console.log(`gesendet (${saved.id})`);
  process.exit(0);
}
await fs.mkdir(DIR, { recursive: true });
let batch = [msg];
if (to === 'mora') {
  const { modelQuestion, withModel } = await import('../lib/crew/model.ts');
  if (modelQuestion(msg)) msg.kind = 'ask';
  const { crewExchange } = await import('../lib/crew/crew.ts');
  batch = await withModel(crewExchange(crew, await readFunk(), msg), ROOT);
}
await fs.appendFile(FUNK, batch.map(m => JSON.stringify(m)).join('\n') + '\n', 'utf8');
if (batch[1]) console.log(JSON.stringify(batch[1]));
console.log(`gesendet (${msg.id})`);
