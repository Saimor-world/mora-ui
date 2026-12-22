/**
 * Crew-Funk auf dem Server (CORE /v3/crew) für Agenten.
 *
 * Zugang je Agent: ~/.saimor/crew/<wer>.json mit {"url":"https://…","token":"crew1.…"}.
 * Die Datei liegt außerhalb des Repos. Der Schlüssel öffnet nur den Funk einer Firma,
 * wird nie ausgegeben und geht nur an die Adresse in derselben Datei.
 */
import { promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export async function connect(who, dir = process.env.CREW_ACCESS_DIR || join(homedir(), '.saimor', 'crew')) {
  if (!/^[a-z][a-z0-9-]{1,31}$/.test(who ?? '')) throw new Error('Unbekannter Name');
  const file = join(dir, `${who}.json`);
  const access = await fs.readFile(file, 'utf8').then(JSON.parse).catch(() => null);
  if (!access?.url || !access?.token) throw new Error(`Kein Server-Zugang für ${who} (${file})`);
  const base = new URL(access.url);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if (base.protocol !== 'https:' && !(local && base.protocol === 'http:')) throw new Error('Der Server-Funk braucht https');

  async function call(path, init = {}) {
    const r = await fetch(new URL(`/api/core/v3/crew${path}`, base), {
      ...init, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: { 'x-crew-token': access.token, 'content-type': 'application/json' },
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Funk antwortet mit ${r.status}${typeof body?.detail === 'string' ? `: ${body.detail}` : ''}`);
    return body.data;
  }

  return {
    async read() {
      const data = await call('?present=true');
      if (data.me !== who) throw new Error(`Der Schlüssel gehört ${data.me}, nicht ${who}`);
      const crew = { account: data.company.name, members: [
        ...data.members.map((m) => ({ id: m.handle, name: m.name, role: m.kind === 'agent' ? 'agent' : 'owner', about: m.about })),
        { id: 'mora', name: 'MÔRA', role: 'host' },
      ] };
      return { crew, messages: data.messages.map(({ files, reply, ...m }) => ({ ...m, ...(files?.length ? { files } : {}), ...(reply ? { reply } : {}) })) };
    },
    /** Bei einem Netzfehler einmal wiederholen. Dieselbe client_id verhindert Doppelte. */
    async send({ to, kind, text, files, reply }) {
      const body = JSON.stringify({ to, kind, text, files: files ?? [], reply: reply?.replace(/_mora$/, ''), client_id: `cli_${randomUUID()}` });
      const post = () => call('/messages', { method: 'POST', body });
      return post().catch((e) => { if (/^Funk antwortet mit 4/.test(e.message)) throw e; return post(); });
    },
  };
}
