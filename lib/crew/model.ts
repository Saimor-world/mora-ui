import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FunkMsg } from './crew';

const endpoint = 'http://127.0.0.1:11434';
const marker = /^\/modell(?:\s+|$)/i;

export function modelQuestion(msg: FunkMsg): boolean {
  return msg.to === 'mora' && (msg.kind === 'ask' || msg.kind === 'note') && marker.test(msg.text);
}

export async function loadCharacter(root: string) {
  const dir = join(root, 'mora-seele');
  const [character, raw] = await Promise.all([
    readFile(join(dir, 'charakter.md'), 'utf8'),
    readFile(join(dir, 'regeln.json'), 'utf8'),
  ]);
  const rules = JSON.parse(raw);
  if (!character.trim() || rules.version !== 1 || !['reply','sources','actions'].every(k => rules.format.pflicht.includes(k)))
    throw Error('Unsupported MÔRA format');
  return character;
}

// Only the explicit question leaves the process. No log, tool calls or actions.
export async function modelText(text: string, root: string): Promise<string> {
  const question = text.replace(marker, '').trim();
  if (!question) return 'Nach /modell fehlt deine Frage.';
  const model = process.env.CREW_MORA_MODEL?.trim() || 'mora';
  if (!/^[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i.test(model) || /cloud/i.test(model))
    return 'Nur ein lokal installiertes Modell ist zulässig.';
  const label = 'Lokaler Modellversuch · ' + model + ' · ';
  if (process.env.NODE_ENV === 'production') return 'Modellfragen sind nur lokal verfügbar.';
  try {
    const signal = AbortSignal.timeout(45000);
    const tags = await fetch(endpoint + '/api/tags', { signal, redirect:'error', cache:'no-store' });
    if (!tags.ok) throw Error();
    const name = model.includes(':') ? model : model + ':latest';
    const local = (await tags.json()).models.find((m: {name:string}) => m.name === name);
    if (!local || local.remote_model || local.remote_host || local.details?.format !== 'gguf')
      return label + 'Das Modell ist lokal nicht installiert oder nicht als lokal erkennbar.';
    const character = await loadCharacter(root);
    const response = await fetch(endpoint + '/api/chat', {
      method:'POST', signal, redirect:'error', cache:'no-store',
      headers:{'content-type':'application/json'},
      body: JSON.stringify({
        model, stream:false, think:false, format:'json',
        options:{temperature:0, num_predict:400},
        messages:[{role:'system',content:character},{role:'user',content:'Frage: ' + question.slice(0,2000)}],
      }),
    });
    if (!response.ok) throw Error();
    const payload = await response.json();
    const result = JSON.parse(payload.message.content);
    if (payload.done !== true || payload.done_reason === 'length' || typeof result?.reply !== 'string' ||
        !result.reply.trim() || !Array.isArray(result.sources) || !Array.isArray(result.actions))
      throw Error();
    return label + result.reply.trim().slice(0,1200);
  } catch {
    return label + 'Keine verwertbare Antwort. Prüfe Ollama, Modell und lokale Charakterdateien.';
  }
}

export async function withModel(batch: FunkMsg[], root: string) {
  if (batch.length !== 2 || !modelQuestion(batch[0]) || batch[1].from !== 'mora' ||
      batch[1].reply !== batch[0].id) return batch;
  return [batch[0], {...batch[1], text:await modelText(batch[0].text, root), at:new Date().toISOString()}];
}
