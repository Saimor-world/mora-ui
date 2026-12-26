import { create } from 'zustand';
import { useSessionStore } from '@/lib/store/sessionStore';

/** Angefangene Antworten je Mail. Nur im Arbeitsspeicher: Mailtext landet nie im Browserspeicher. */
export interface ReplyDraft {
  body: string; open: boolean; busy: 'drafting' | 'sending' | null;
  problem?: ReplyProblem;
  /** Neueste Mail im Gespräch, von der der Inhaber weiß. Nur bis dahin gilt seine Freigabe. */
  lastId?: string;
  sentAt?: string;
}
export interface ReplyProblem { code: string; text: string; lastId?: string }
export const EMPTY_REPLY: ReplyDraft = { body: '', open: false, busy: null };

interface ReplyState { drafts: Record<string, ReplyDraft>; patch(key: string, change: Partial<ReplyDraft>): void }
export const useReplyDrafts = create<ReplyState>((set) => ({
  drafts: {},
  patch: (key, change) => set((s) => ({ drafts: { ...s.drafts, [key]: { ...(s.drafts[key] ?? EMPTY_REPLY), ...change } } })),
}));
useSessionStore.subscribe((state, previous) => {
  if (state.sessionGeneration !== previous.sessionGeneration) useReplyDrafts.setState({ drafts: {} });
});

/** MÔRA markiert fehlende Angaben mit eckigen Klammern. Die dürfen nicht unbemerkt rausgehen. */
export const openPlaceholders = (body: string): string[] => [...new Set(body.match(/\[[^\[\]\n]{1,80}\]/g) ?? [])];

const UNCLEAR = 'Es ist unklar, ob die Antwort rausging. Du kannst es noch einmal versuchen, doppelt gesendet wird nichts.';
/** Was der Inhaber nach einem Fehler wissen muss: Ist etwas rausgegangen oder nicht? */
export function replyProblem(error: unknown): ReplyProblem {
  const { status, details } = (error ?? {}) as { status?: number; details?: { code?: unknown; message?: unknown; last_id?: unknown } | null };
  if (typeof details?.code === 'string' && typeof details.message === 'string') {
    return { code: details.code, text: details.code === 'send_unclear' ? UNCLEAR : details.message, ...(typeof details.last_id === 'string' ? { lastId: details.last_id } : {}) };
  }
  if (status === 401 || status === 403) return { code: 'denied', text: 'Du bist nicht mehr angemeldet. Es wurde nichts gesendet.' };
  if (status && status >= 400 && status < 500) return { code: 'not_sent', text: 'Die Antwort wurde nicht angenommen. Es wurde nichts gesendet.' };
  return { code: 'send_unclear', text: UNCLEAR };
}
