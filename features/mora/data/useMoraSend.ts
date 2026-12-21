'use client';
import { useMutation } from '@tanstack/react-query';
import { moraAgentClient, type AgentMessage } from '@/lib/api/moraAgentClient';
import { useMoraConversation } from './conversationStore';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { answerLocally, toChatEnvelope, type ChatAction, type ChatEnvelope, type ChatSource, type MindContext } from '@/lib/mora/localMind';
import { useOptionalMindContext } from '@/lib/mora/useMindContext';
import { setMoraPresence } from '@/lib/universe/moraPresence';
import { answerCrew, isCrewQuestion, type Crew, type FunkMsg } from '@/lib/crew/crew';

/** Crew-Funk lesen (nur lokale Vorschau; sonst null). */
async function readCrew(): Promise<{ crew: Crew; messages: FunkMsg[] } | null> {
  try {
    const r = await fetch('/api/crew', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = (await r.json()) as { crew: Crew | null; messages: FunkMsg[] };
    return j.crew ? { crew: j.crew, messages: j.messages } : null;
  } catch { return null; }
}

type SendResult = { text: string; sources?: ChatSource[]; actions?: ChatAction[]; local?: boolean };

/** CORE darf schon heute das gemeinsame Format liefern ({ reply, sources, actions }). */
function readCore(result: Record<string, unknown>): SendResult | null {
  const text = typeof result.reply === 'string' ? result.reply : typeof result.response === 'string' ? result.response : null;
  if (!text) return null;
  const actions = Array.isArray(result.actions) ? (result.actions as ChatAction[]).filter((a) => a && typeof a.id === 'string' && typeof a.label === 'string') : undefined;
  const sources = Array.isArray(result.sources) ? (result.sources as ChatSource[]) : undefined;
  return { text, actions, sources };
}

/**
 * Sends a message through the SAME client the legacy chat/Dock use
 * (lib/api/moraAgentClient → POST /v3/chat). The surface context is added to the
 * request so CORE/MÔRA knows where the user is. No tool execution happens here.
 */
export function useMoraSend(surface: { featureId: string; contextLabel: string; detail?: string | null }) {
  const add = useMoraConversation((s) => s.add);
  // Gleiche Firma wie Heute/Termine/Aufgaben – im Demo also die Demo-Firma, nicht HQ.
  const companyId = useScopeCompanyId();
  // Nur in der lokalen Vorschau gesetzt: dann antwortet die lokale Engine auf Beispieldaten.
  const localCtx: MindContext | null = useOptionalMindContext();
  return useMutation({
    mutationFn: async (message: string): Promise<SendResult> => {
      const history = useMoraConversation.getState().turns
        .filter((t) => t.role !== 'system')
        .slice(-10)
        .map((t): AgentMessage => ({ role: t.role === 'user' ? 'user' : 'assistant', content: t.text }));
      add({ role: 'user', text: message, context: surface.contextLabel });
      if (localCtx) {
        // Crew-Mitglieder stehen im Funk (crew.json) – deshalb erst lesen, dann erkennen.
        const funk = await readCrew();
        if (funk && isCrewQuestion(message, funk.crew)) return { text: answerCrew(message, funk.crew, funk.messages), local: true };
        const env: ChatEnvelope = toChatEnvelope(answerLocally(message, { ...localCtx, now: new Date(), featureId: surface.featureId }), localCtx);
        return { text: env.reply, sources: env.sources, actions: env.actions, local: true };
      }
      const result = await moraAgentClient.chat({
        message,
        history,
        context: {
          route_path: `/os#${surface.featureId}${surface.detail ? `:${surface.detail}` : ''}`,
          pane_id: `os-${surface.featureId}`,
          ...(companyId ? { company_id: companyId } : {}),
        },
      });
      const read = result ? readCore(result as unknown as Record<string, unknown>) : null;
      if (!read) throw new Error('MÔRA hat keine Antwort geliefert');
      return read;
    },
    onMutate: () => { setMoraPresence({ state: 'thinking' }); },
    onSuccess: (r) => {
      setMoraPresence({ state: 'done' });
      add({ role: 'mora', text: r.text, sources: r.sources, actions: r.actions, local: r.local });
    },
    onError: () => {
      setMoraPresence({ state: 'calm' });
      add({ role: 'system', text: 'MÔRA ist gerade nicht erreichbar (CORE /v3/chat). Deine Nachricht wurde nicht verarbeitet.' });
    },
  });
}
