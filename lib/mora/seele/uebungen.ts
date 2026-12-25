/**
 * Übungsgespräche: localMind als Lehrerin auf synthetischen Welten. Behalten wird nur,
 * was die eigenen Kriterien besteht – MÔRA lernt keine Fehler der Lehrerin.
 */
import { answerLocally, toChatEnvelope, type MindContext } from '@/lib/mora/localMind';
import { bewerte, faelleFuer, zufall } from './pruefung';
import { kontextText } from './kontext';
import type { Kategorie } from './saetze';
import { SAETZE } from './saetze';

export interface Uebung {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  meta: { kategorie: Kategorie; welt: string; quelle: 'localMind'; version: number };
}

/** Höchstens so viele Übungen je Kategorie – sonst lernt sie vor allem Abhaken und Suchen. */
export const PRO_KATEGORIE = 350;

export function baueUebungen(welten: Array<{ id: string; ctx: MindContext }>, charakter: string, seed = 2112): { uebungen: Uebung[]; verworfen: number } {
  const uebungen: Uebung[] = [];
  let verworfen = 0;
  for (const w of welten) {
    const kontext = kontextText(w.ctx);
    for (const kat of Object.keys(SAETZE) as Kategorie[]) {
      for (const f of faelleFuer(kat, w.ctx, 'uebung')) {
        const env = toChatEnvelope(answerLocally(f.frage, w.ctx), w.ctx);
        if (!bewerte(env, { id: '', kategorie: kat, welt: w.id, ...f }).ok) { verworfen++; continue; }
        uebungen.push({
          messages: [
            { role: 'system', content: charakter.trim() },
            { role: 'user', content: `${kontext}\n\nFrage: ${f.frage}` },
            { role: 'assistant', content: JSON.stringify(env) },
          ],
          meta: { kategorie: kat, welt: w.id, quelle: 'localMind', version: 1 },
        });
      }
    }
  }
  // Ausgleichen: je Kategorie deterministisch gemischt und gekappt.
  const r = zufall(seed);
  const nachKat = new Map<Kategorie, Uebung[]>();
  for (const u of uebungen) nachKat.set(u.meta.kategorie, [...(nachKat.get(u.meta.kategorie) ?? []), u]);
  const ausgeglichen = [...nachKat.values()].flatMap((liste) => liste.map((u) => [r(), u] as const).sort((a, b) => a[0] - b[0]).slice(0, PRO_KATEGORIE).map(([, u]) => u));
  return { uebungen: ausgeglichen, verworfen };
}
