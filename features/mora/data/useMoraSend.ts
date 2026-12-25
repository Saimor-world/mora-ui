'use client';
import { useMutation } from '@tanstack/react-query';
import type { AgentMessage } from '@/lib/api/moraAgentClient';
import { useMoraConversation } from './conversationStore';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import type { ChatAction, ChatSource, MindContext } from '@/lib/mora/localMind';
import { useOptionalMindContext } from '@/lib/mora/useMindContext';
import { mora } from '@/lib/mora/core';

type SendResult = { text: string; sources?: ChatSource[]; actions?: ChatAction[]; local?: boolean };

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
      // Die eine Tür zu MÔRA: der Kern wählt das Gehirn (Vorschau nur mit Vorschau-Kontext).
      const r = await mora.ask(message, {
        surface: surface.featureId,
        history,
        preview: localCtx,
        context: {
          route_path: `/os#${surface.featureId}${surface.detail ? `:${surface.detail}` : ''}`,
          pane_id: `os-${surface.featureId}`,
          ...(companyId ? { company_id: companyId } : {}),
        },
      });
      return { text: r.reply, sources: r.sources, actions: r.actions, local: r.brain === 'vorschau' };
    },
    onSuccess: (r) => {
      add({ role: 'mora', text: r.text, sources: r.sources, actions: r.actions, local: r.local });
    },
    onError: () => {
      add({ role: 'system', text: 'MÔRA ist gerade nicht erreichbar (CORE /v3/chat). Deine Nachricht wurde nicht verarbeitet.' });
    },
  });
}
