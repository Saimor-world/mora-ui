/**
 * MÔRA-Kern · die eine Tür zu MÔRA (Phase 0, docs/MORA-GEBURT.md).
 *
 * Jede Oberfläche, die mit MÔRA spricht, spricht über dieses Modul – nie direkt mit
 * CORE-Endpunkten. Dahinter gibt es genau ein Gehirn, und welches es ist, entscheidet
 * die Umgebung sichtbar, nie still:
 *   · 'vorschau' – lokale Vorschau mit Beispieldaten (localMind + Crew-Funk), nur wenn
 *                  die Vorschau einen MindContext liefert (Gok: nie stiller Live-Ersatz)
 *   · 'core'     – CORE (heute /v3/chat & Co.; später das eigene MÔRA-Modell)
 * Der Kern setzt auch MÔRAs einen Zustand (lib/universe/moraPresence): denkt · arbeitet ·
 * fertig – damit sie sich überall gleich anfühlt. `confirm_external` führt er nie aus.
 */
import { corePost } from '@/lib/api/coreClient';
import { buildChatContext, moraAgentClient, type AgentMessage, type ChatContext } from '@/lib/api/moraAgentClient';
import { executeAgenticLoop, type AgentResponse } from '@/lib/api/cognitionClient';
import { answerLocally, toChatEnvelope, type ChatAction, type ChatSource, type MindContext } from './localMind';
import { answerCrew, isCrewQuestion, type Crew, type FunkMsg } from '@/lib/crew/crew';
import { setMoraPresence, type MoraState } from '@/lib/universe/moraPresence';

export type MoraBrain = 'core' | 'vorschau';
export interface MoraReply { reply: string; sources: ChatSource[]; actions: ChatAction[]; brain: MoraBrain }

/** Pfad des Antwort-Streams (der Stream selbst lebt in lib/hooks/useMoraStream). */
export const MORA_STREAM_PATH = '/v3/chat/stream';

type Quiet = { quiet?: boolean };

/** Zustand für die Dauer eines Gesprächs. Hintergrund-Abrufe bleiben still (quiet). */
async function withMood<T>(state: MoraState, quiet: boolean | undefined, run: () => Promise<T>): Promise<T> {
  if (quiet) return run();
  setMoraPresence({ state });
  try {
    const r = await run();
    setMoraPresence({ state: 'done' });
    return r;
  } catch (e) {
    setMoraPresence({ state: 'calm' });
    throw e;
  }
}

/** CORE darf schon heute das gemeinsame Format liefern ({ reply, sources, actions }). */
export function readCoreReply(result: unknown): Omit<MoraReply, 'brain'> | null {
  const r = (result ?? {}) as Record<string, unknown>;
  const text = typeof r.reply === 'string' ? r.reply : typeof r.response === 'string' ? r.response : typeof r.message === 'string' ? r.message : null;
  if (!text) return null;
  const actions = Array.isArray(r.actions) ? (r.actions as ChatAction[]).filter((a) => a && typeof a.id === 'string' && typeof a.label === 'string') : [];
  // confirm_external wird nur angeboten, nie vom Kern ausgeführt – die Oberfläche fragt nach.
  const sources = Array.isArray(r.sources) ? (r.sources as ChatSource[]) : [];
  return { reply: text, sources, actions };
}

async function readCrew(): Promise<{ crew: Crew; messages: FunkMsg[] } | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const r = await fetch('/api/crew', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = (await r.json()) as { crew: Crew | null; messages: FunkMsg[] };
    return j.crew ? { crew: j.crew, messages: j.messages } : null;
  } catch { return null; }
}

export interface AskOptions extends Quiet {
  /** Wo gefragt wird (Feature-ID), z. B. 'universe'. */
  surface: string;
  history?: AgentMessage[];
  sessionId?: string;
  context?: ChatContext;
  /** Nur die lokale Vorschau setzt das – dann antwortet das Vorschau-Gehirn. */
  preview?: MindContext | null;
}

export const mora = {
  /** Frage an MÔRA → immer { reply, sources, actions, brain }. */
  async ask(message: string, opts: AskOptions): Promise<MoraReply> {
    return withMood('thinking', opts.quiet, async () => {
      if (opts.preview) {
        const funk = await readCrew();
        if (funk && isCrewQuestion(message, funk.crew)) return { reply: answerCrew(message, funk.crew, funk.messages), sources: [], actions: [], brain: 'vorschau' as const };
        const env = toChatEnvelope(answerLocally(message, { ...opts.preview, now: new Date(), featureId: opts.surface }), opts.preview);
        return { reply: env.reply, sources: env.sources, actions: env.actions, brain: 'vorschau' as const };
      }
      // Gleicher Auftrag wie der gemeinsame Client (Kontext, Verlauf, Synthese) – aber die
      // Antwort wird im vollen Format gelesen, damit Quellen und Aktionen nicht verloren gehen.
      const context = { ...(buildChatContext() ?? {}), ...(opts.context ?? {}), ...(opts.sessionId ? { session_id: opts.sessionId } : {}) };
      const raw = await corePost('/v3/chat', { message, context, history: opts.history ?? [], include_synthesis: true, provider_preference: 'auto', temperature: 0.7 });
      const read = readCoreReply(raw);
      if (!read) throw new Error('MÔRA hat keine Antwort geliefert');
      return { ...read, brain: 'core' as const };
    });
  },

  /** Rohantwort von CORE /v3/chat – für Oberflächen, die selbst JSON aus der Antwort lesen. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- wie corePost: Aufrufer lesen ihre eigene Form
  raw<T = any>(body: { message?: string; history?: AgentMessage[]; context?: ChatContext } & Record<string, unknown>, opts: Quiet = {}): Promise<T> {
    return withMood('thinking', opts.quiet, () => corePost('/v3/chat', body) as Promise<T>);
  },

  /** Gespräch über den gemeinsamen Client (Verlauf, Synthese, Kontext zusammengeführt). */
  chat(request: Parameters<typeof moraAgentClient.chat>[0], opts: Quiet = {}) {
    return withMood('thinking', opts.quiet, () => moraAgentClient.chat(request));
  },

  /** Antwort in einem Modus (Recherche, Entwurf …): CORE /v3/chat/mode. */
  mode(body: Record<string, unknown>, opts: Quiet = {}): Promise<unknown> {
    return withMood('thinking', opts.quiet, () => corePost('/v3/chat/mode', body));
  },

  /** MÔRA handelt mit Werkzeugen (Agenten-Schleife): sie „arbeitet“. */
  agent(intent: string, view?: Parameters<typeof executeAgenticLoop>[1], work?: Parameters<typeof executeAgenticLoop>[2], opts: Quiet = {}): Promise<AgentResponse> {
    // Nur übergebene Argumente weiterreichen – die Schleife unterscheidet „fehlt“ von „undefined“.
    const args = [intent, view, work].slice(0, work !== undefined ? 3 : view !== undefined ? 2 : 1) as Parameters<typeof executeAgenticLoop>;
    return withMood('working', opts.quiet, () => executeAgenticLoop(...args));
  },

  /** Deutungs-Feld (Vorschläge zum Arbeitsplatz). Läuft oft im Hintergrund → standardmäßig still. */
  field(body: Record<string, unknown>, opts: Quiet = { quiet: true }): Promise<unknown> {
    return withMood('thinking', opts.quiet, () => corePost('/v3/mora/field', body));
  },

  /** Ein vom Menschen bestätigter Feld-Vorschlag wird ausgeführt: MÔRA arbeitet sichtbar. */
  fieldExecute(body: Record<string, unknown>, opts: Quiet = {}): Promise<unknown> {
    return withMood('working', opts.quiet, () => corePost('/v3/mora/field/execute', body));
  },
};
