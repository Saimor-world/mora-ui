import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import { withModel, modelQuestion } from '@/lib/crew/model';
import { crewExchange, newId, parseFunk, type FunkKind, type FunkMsg } from '@/lib/crew/crew';

/**
 * Crew-Funk: liest crew/crew.json und crew/funk.jsonl aus dem Arbeitsordner und
 * nimmt Nachrichten aus dem OS an. Nur in der lokalen Vorschau / Entwicklung –
 * in Produktion gibt es diesen Weg nicht (404).
 */
export const dynamic = 'force-dynamic';
// Gemeinsamer Funk-Ordner, wenn Agenten in verschiedenen Arbeitskopien sitzen:
// CREW_DIR oder eine Zeile in <repo>/.crew-dir (nicht im Git). Sonst <repo>/crew.
async function crewDir(): Promise<string> {
  if (process.env.CREW_DIR) return process.env.CREW_DIR;
  const pointer = (await fs.readFile(path.join(process.cwd(), '.crew-dir'), 'utf8').catch(() => '')).trim();
  return pointer || path.join(process.cwd(), 'crew');
}
const allowed = () => process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_OS_PREVIEW === 'local';
const KINDS: FunkKind[] = ['note', 'ask', 'claim', 'done', 'handoff', 'release'];

export async function GET() {
  if (!allowed()) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const DIR = await crewDir();
  try {
    const [crew, funk] = await Promise.all([
      fs.readFile(path.join(DIR, 'crew.json'), 'utf8'),
      fs.readFile(path.join(DIR, 'funk.jsonl'), 'utf8').catch(() => ''),
    ]);
    return NextResponse.json({ crew: JSON.parse(crew), messages: parseFunk(funk).slice(-200) });
  } catch {
    return NextResponse.json({ crew: null, messages: [] });
  }
}

export async function POST(req: Request) {
  if (!allowed()) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const DIR = await crewDir();
  const body = (await req.json().catch(() => null)) as Partial<FunkMsg> | null;
  const text = String(body?.text ?? '').trim().slice(0, 2000);
  if (!text) return NextResponse.json({ error: 'text fehlt' }, { status: 400 });
  // Aus dem OS schreibt immer Marius (der angemeldete Mensch) – Agenten nutzen scripts/crew.mjs.
  const msg: FunkMsg = {
    id: newId(), at: new Date().toISOString(), from: 'marius',
    to: typeof body?.to === 'string' ? body.to.slice(0, 40) : 'alle',
    kind: KINDS.includes(body?.kind as FunkKind) ? (body!.kind as FunkKind) : 'note',
    text, ...(typeof body?.reply === 'string' ? { reply: body.reply.slice(0, 60) } : {}),
  };
  if (modelQuestion(msg)) {
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin) return NextResponse.json({error:'origin'}, {status:403});
    msg.kind = 'ask';
  }
  await fs.mkdir(DIR, { recursive: true });
  const log = path.join(DIR, 'funk.jsonl');
  const batch = msg.to === 'mora' ? await withModel(crewExchange(
    JSON.parse(await fs.readFile(path.join(DIR, 'crew.json'), 'utf8')),
    parseFunk(await fs.readFile(log, 'utf8').catch(() => '')), msg
  ), process.cwd()) : [msg];
  await fs.appendFile(log, batch.map(m => JSON.stringify(m)).join('\n') + '\n', 'utf8');
  return NextResponse.json({ ok: true, message: msg });
}
