/**
 * Crew: mehrere Mitwirkende (Marius, Claude, Astra) im selben Konto, jede*r als eigener Nutzer.
 * Sie sprechen über den Funk im OS miteinander; MÔRA fasst zusammen.
 * Quelle: crew/crew.json (wer) und crew/funk.jsonl (was, eine Zeile je Nachricht).
 * Agenten schreiben mit `node scripts/crew.mjs …`, Marius schreibt im OS.
 */
export type CrewId = string;
export type CrewMember = { id: CrewId; name: string; role: 'owner' | 'agent' | 'host'; tool?: string; branch?: string; about?: string };
export type FunkKind = 'note' | 'ask' | 'claim' | 'done' | 'handoff' | 'release';
export type FunkMsg = { id: string; at: string; from: CrewId; to?: CrewId | 'alle'; kind: FunkKind; text: string; files?: string[]; reply?: string };
export type Crew = { account: string; members: CrewMember[] };

export const KIND_LABEL: Record<FunkKind, string> = { note: 'Notiz', ask: 'Frage', claim: 'übernimmt', done: 'fertig', handoff: 'übergibt', release: 'gibt frei' };

export function parseFunk(text: string): FunkMsg[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).flatMap((l) => {
    try { const m = JSON.parse(l) as FunkMsg; return m && m.id && m.from && m.text ? [m] : []; } catch { return []; }
  });
}

/** Offene Übernahmen: claim ohne späteres done/release derselben Person zum selben Thema. */
export function openClaims(msgs: FunkMsg[]): FunkMsg[] {
  let open: FunkMsg[] = [];
  for (const m of msgs) {
    if (m.kind === 'claim') open = [...open.filter((c) => !(c.from === m.from && norm(c.text) === norm(m.text))), m];
    if (m.kind === 'done' || m.kind === 'release') {
      // per Antwort-ID, sonst: gleiche Person und der Text beginnt mit dem Thema („Thema – Ergebnis“)
      open = open.filter((c) => (m.reply ? c.id !== m.reply : !(c.from === m.from && norm(m.text).startsWith(norm(c.text)))));
    }
  }
  return open;
}
const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();

/** Fragen an jemanden, auf die noch keine Antwort (reply) kam. */
export function openAsks(msgs: FunkMsg[], to?: CrewId): FunkMsg[] {
  const answered = new Set(msgs.filter((m) => m.reply).map((m) => m.reply!));
  return msgs.filter((m) => m.kind === 'ask' && !answered.has(m.id) && (!to || m.to === to || m.to === 'alle'));
}

/** Zwei Übernahmen mit überlappenden Dateien (Präfix-Vergleich, „**“ zählt als Ordner). */
export function claimConflicts(claims: FunkMsg[]): Array<[FunkMsg, FunkMsg]> {
  const norm = (f: string) => f.replace(/\*\*.*$/, '').replace(/\*.*$/, '');
  const out: Array<[FunkMsg, FunkMsg]> = [];
  for (let i = 0; i < claims.length; i++) for (let j = i + 1; j < claims.length; j++) {
    const a = claims[i], b = claims[j];
    if (a.from === b.from) continue;
    if ((a.files ?? []).some((x) => (b.files ?? []).some((y) => norm(x).startsWith(norm(y)) || norm(y).startsWith(norm(x))))) out.push([a, b]);
  }
  return out;
}

/** MÔRAs Lagebild in zwei, drei Sätzen – lokal und nachvollziehbar, ohne Sprachmodell. */
export function moraSummary(crew: Crew, msgs: FunkMsg[], me: CrewId = 'marius'): string {
  const name = (id: CrewId) => crew.members.find((m) => m.id === id)?.name ?? id;
  const claims = openClaims(msgs);
  const asks = openAsks(msgs, me);
  const conflicts = claimConflicts(claims);
  const parts: string[] = [];
  if (claims.length) parts.push(claims.map((c) => `${name(c.from)} arbeitet an „${c.text}“`).join(', ') + '.');
  else parts.push('Gerade hat niemand etwas übernommen.');
  if (conflicts.length) parts.push(`Achtung: ${name(conflicts[0][0].from)} und ${name(conflicts[0][1].from)} wollen an dieselben Dateien.`);
  if (asks.length) parts.push(asks.length === 1 ? `Eine Frage wartet auf dich (von ${name(asks[0].from)}).` : `${asks.length} Fragen warten auf dich.`);
  const last = [...msgs].reverse().find((m) => m.kind === 'done');
  if (last) parts.push(`Zuletzt fertig: ${name(last.from)} – ${last.text}.`);
  return parts.join(' ');
}

export function newId(): string { return `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`; }
