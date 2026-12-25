/**
 * Woher der Crew-Funk kommt:
 *  - lokal (Entwicklung/Vorschau): /api/crew liest die gemeinsame Datei auf diesem Rechner.
 *  - Server: CORE /v3/crew. Wer schreibt, bestimmt dort die Sitzung, nie der Browser.
 * Die beiden Verläufe werden nie vermischt und springen nie still ineinander um.
 */
import { coreGet, corePost } from '@/lib/api/http';
import { withMoraReplies, type Crew, type CrewId, type FunkKind, type FunkMsg } from './crew';

export type CrewSource = 'local' | 'core';
export interface CrewState { crew: Crew; me: CrewId; messages: FunkMsg[] }
export interface CrewDraft { text: string; to: CrewId | 'alle'; kind: FunkKind; reply?: string; clientId: string }

export function crewSource(): CrewSource {
  const wanted = process.env.NEXT_PUBLIC_CREW_SOURCE;
  if (wanted === 'core' || wanted === 'local') return wanted;
  return process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_OS_PREVIEW !== 'local' ? 'core' : 'local';
}

const MORA = { id: 'mora', name: 'MÔRA', role: 'host' as const, about: 'Fasst zusammen, erinnert, vermittelt.' };

type CoreMember = { handle: string; name: string; kind: 'human' | 'agent'; about?: string; active?: boolean; last_seen_at?: string | null };
type CoreCrew = { company?: { name?: string }; me?: string | null; members?: CoreMember[]; messages?: FunkMsg[] };

export function readCoreCrew(raw: unknown): CrewState | null {
  const data = raw as CoreCrew | null;
  if (!data || typeof data.me !== 'string' || !Array.isArray(data.members)) return null;
  const crew: Crew = {
    account: data.company?.name ?? '',
    members: [
      // Auch Ehemalige bleiben benannt, damit alte Nachrichten lesbar sind.
      ...data.members.map((m) => ({ id: m.handle, name: m.name, role: m.kind === 'agent' ? 'agent' as const : 'owner' as const, about: m.about, ...(m.last_seen_at ? { seen: m.last_seen_at } : {}), ...(m.active === false ? { left: true } : {}) })),
      MORA,
    ],
  };
  return { crew, me: data.me, messages: withMoraReplies(crew, Array.isArray(data.messages) ? data.messages : []) };
}

/** Da ist nur, wer das OS wirklich vor sich hat, nicht ein vergessener Tab im Hintergrund. */
const present = () => typeof document !== 'undefined' && document.visibilityState === 'visible';

export async function loadCrew(companyId: string | null): Promise<CrewState | null> {
  if (crewSource() === 'core') {
    if (!companyId) return null;
    return readCoreCrew(await coreGet(`/v3/crew?company_id=${encodeURIComponent(companyId)}${present() ? '&present=true' : ''}`, { isOptional: true }));
  }
  if (typeof fetch !== 'function') return null;
  try {
    const r = await fetch(`/api/crew${present() ? '?present=true' : ''}`, { cache: 'no-store' });
    if (!r.ok) return null;
    // Nur eine echte Crew-Antwort annehmen: Eine fremde Antwort darf die Leiste nie zum Absturz bringen.
    const j = (await r.json()) as { crew?: Crew | null; messages?: unknown } | null;
    if (!j?.crew || !Array.isArray(j.crew.members)) return null;
    return { crew: j.crew, me: 'marius', messages: Array.isArray(j.messages) ? (j.messages as FunkMsg[]) : [] };
  } catch { return null; }
}

/** Wirft, wenn die Nachricht nicht angenommen wurde. Dieselbe clientId darf gefahrlos noch einmal gesendet werden. */
export async function sendCrew(companyId: string | null, draft: CrewDraft): Promise<void> {
  const { clientId, ...message } = draft;
  if (crewSource() === 'core') {
    if (!companyId) throw new Error('Keine Firma gewählt');
    const saved = await corePost('/v3/crew/messages', { company_id: companyId, client_id: clientId, ...message });
    if (!saved?.id) throw new Error('Funk hat nicht bestätigt');
    return;
  }
  const r = await fetch('/api/crew', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(message) });
  if (!r.ok) throw new Error(String(r.status));
}

export const newClientId = () => `ui_${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`}`;
