/**
 * Crew: mehrere Mitwirkende (Marius, Claude, Astra) im selben Konto, jede*r als eigener Nutzer.
 * Sie sprechen über den Funk im OS miteinander; MÔRA fasst zusammen.
 * Quelle: crew/crew.json (wer) und crew/funk.jsonl (was, eine Zeile je Nachricht).
 * Agenten schreiben mit `node scripts/crew.mjs …`, Marius schreibt im OS.
 */
export type CrewId = string;
export type CrewMember = { id: CrewId; name: string; role: 'owner' | 'agent' | 'host'; aliases?: string[]; tool?: string; branch?: string; about?: string; left?: boolean; seen?: string };
export type FunkKind = 'note' | 'ask' | 'claim' | 'done' | 'handoff' | 'release' | 'commit';
export type FunkMsg = { id: string; at: string; from: CrewId; to?: CrewId | 'alle'; kind: FunkKind; text: string; files?: string[]; reply?: string };
export type Crew = { account: string; members: CrewMember[] };

export const KIND_LABEL: Record<FunkKind, string> = { note: 'Notiz', ask: 'Frage', claim: 'übernimmt', done: 'fertig', handoff: 'übergibt', release: 'gibt frei', commit: 'committet' };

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
  // Each recipient answers broadcasts independently. Never show one's own question.
  const answered = new Set(msgs.filter(m => m.reply && (!to || m.from === to)).map(m => m.reply));
  return msgs.filter(m => m.kind === 'ask' && !answered.has(m.id) &&
    (!to || (m.from !== to && (!m.to || m.to === to || m.to === 'alle'))));
}

/**
 * Fragen, die wirklich auf diese Person warten. Fragen „an alle“ stellen sich meist Agenten
 * untereinander; auf einen Menschen warten nur die, die an ihn gerichtet sind.
 */
export function asksFor(crew: Crew, msgs: FunkMsg[], me: CrewId): FunkMsg[] {
  const human = crew.members.find((m) => m.id === me)?.role === 'owner';
  return openAsks(msgs, me).filter((m) => !human || m.to === me);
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
  const asks = asksFor(crew, msgs, me);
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

/* ── MÔRA im Gespräch ───────────────────────────────────────────────────── */

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function mentionsAgent(member: CrewMember, text: string) {
  const tokens = text.split(/[^a-z0-9]+/);
  return member.role === 'agent' && [member.id, member.name, ...(member.aliases ?? [])].some(name => tokens.includes(fold(name)));
}

/** Fragt jemand nach der Crew (oder nach einem Crew-Mitglied, das kein Mensch ist)? */
export function isCrewQuestion(message: string, crew?: Crew | null): boolean {
  const t = fold(message);
  if (/\b(crew|funk|commits?|wer arbeitet|woran arbeit)/.test(t)) return true;
  return !!crew?.members.some((m) => mentionsAgent(m, t));
}

/** MÔRAs Antwort auf eine Crew-Frage, nur aus dem Funk – nichts erfunden. */
export function answerCrew(message: string, crew: Crew, msgs: FunkMsg[], me: CrewId = 'marius'): string {
  const t = fold(message);
  const name = (id?: CrewId) => crew.members.find((m) => m.id === id)?.name ?? id ?? '';
  const when = (iso: string) => new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const who = crew.members.find((m) => mentionsAgent(m, t));
  if (who) {
    const mine = msgs.filter((m) => m.from === who.id);
    if (!mine.length) return `Von **${who.name}** ist noch nichts im Funk. Sobald ${who.name} sich meldet oder committet, sage ich es dir.`;
    const claim = openClaims(msgs).find((c) => c.from === who.id);
    const last = mine.slice(-3).reverse().map((m) => `· ${when(m.at)} · ${KIND_LABEL[m.kind]}: ${m.text}`).join('\n');
    const asks = asksFor(crew, msgs, me).filter((a) => a.from === who.id);
    return [
      claim ? `**${who.name}** arbeitet gerade an „${claim.text}“.` : `**${who.name}** hat gerade nichts übernommen.`,
      `Zuletzt:\n${last}`,
      asks.length ? `${who.name} wartet auf eine Antwort von dir: „${asks[0].text}“` : '',
    ].filter(Boolean).join('\n\n');
  }
  if (/\bcommits?\b/.test(t)) {
    const commits = msgs.filter((m) => m.kind === 'commit').slice(-5).reverse();
    return commits.length ? `Letzte Commits:\n${commits.map((m) => `· ${name(m.from)} · ${when(m.at)} · ${m.text}`).join('\n')}` : 'Im Funk ist noch kein Commit gemeldet.';
  }
  const asks = asksFor(crew, msgs, me);
  return [moraSummary(crew, msgs, me), asks.length ? asks.map((a) => `· ${name(a.from)} fragt: „${a.text}“`).join('\n') : ''].filter(Boolean).join('\n\n');
}

/** One local reply to an explicit direct question. No model or external transport. */
export function crewExchange(crew: Crew, history: FunkMsg[], request: FunkMsg): FunkMsg[] {
  if (request.to !== 'mora' || request.from === 'mora' ||
      !crew.members.some(m => m.id === 'mora' && m.role === 'host') ||
      !crew.members.some(m => m.id === request.from) ||
      !(request.kind === 'ask' || (request.kind === 'note' && request.text.trim().endsWith('?')))) return [request];
  const facts = history.filter(m => m.from !== 'mora' && m.to !== 'mora');
  const question = fold(request.text);
  const known = isCrewQuestion(question, crew) || /\b(stand|status|fragen|neuigkeiten|konflikte|stehen wir)\b/.test(question);
  const answer = known ? answerCrew(request.text, crew, facts, request.from)
    : 'Ich kann hier den Crew-Stand, offene Fragen und gemeldete Commits nachschlagen. Frag mich zum Beispiel „Was macht Grok?“';
  return [request, { id:newId(), at:new Date().toISOString(), from:'mora', to:request.from, kind:'note',
    reply:request.id, text:('Aus dem lokalen Funk · ' + answer.replace(/\*\*/g, '')).slice(0,2000) }];
}

/**
 * MÔRAs Antworten auf direkte Fragen entstehen beim Lesen aus dem Verlauf bis zur Frage.
 * So kann niemand in ihrem Namen schreiben, und gespeichert wird nur, was jemand gesagt hat.
 */
export function withMoraReplies(crew: Crew, messages: FunkMsg[]): FunkMsg[] {
  return messages.flatMap((m, i) => {
    if (m.to !== 'mora') return [m];
    const answer = crewExchange(crew, messages.slice(0, i), m)[1];
    return answer ? [m, { ...answer, id: `${m.id}_mora`, at: m.at, text: answer.text.replace('Aus dem lokalen Funk', 'Aus dem Funk') }] : [m];
  });
}
