'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Radio, Send, X } from 'lucide-react';
import { getMoraPresence, setMoraPresence } from '@/lib/universe/moraPresence';
import { KIND_LABEL, moraSummary, openAsks, openClaims, type Crew, type CrewId, type FunkMsg } from '@/lib/crew/crew';

/**
 * Crew-Funk im OS: Marius, Claude und Astra im selben Konto, jede*r als eigener Nutzer.
 * Agenten schreiben per `node scripts/crew.mjs`, Marius hier. MÔRA fasst oben zusammen.
 * Nur in der lokalen Vorschau (die API antwortet sonst 404 – dann bleibt der Knopf weg).
 */
const HUE: Record<string, number> = { marius: 28, claude: 18, astra: 262, mora: 150 };
const hueOf = (id: CrewId) => HUE[id] ?? ([...id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) % 360);

function useFunk(open: boolean) {
  const [crew, setCrew] = useState<Crew | null>(null);
  const [msgs, setMsgs] = useState<FunkMsg[]>([]);
  const [ok, setOk] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/crew', { cache: 'no-store' });
      if (!r.ok) { setOk(false); return; }
      // Nur eine echte Crew-Antwort annehmen: Eine fremde Antwort darf die Leiste nie zum Absturz bringen.
      const j = (await r.json()) as { crew?: Crew | null; messages?: unknown } | null;
      const c = j?.crew && Array.isArray(j.crew.members) ? j.crew : null;
      setOk(!!c); setCrew(c); setMsgs(Array.isArray(j?.messages) ? (j!.messages as FunkMsg[]) : []);
    } catch { setOk(false); }
  }, []);
  useEffect(() => { void load(); const t = window.setInterval(load, open ? 4000 : 30000); return () => clearInterval(t); }, [load, open]);
  return { crew, msgs, ok, reload: load };
}

const SEEN_KEY = 'saimor.crew.seen';
const readSeen = () => { try { return localStorage.getItem(SEEN_KEY) ?? ''; } catch { return ''; } };

export function CrewChip({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const { crew, msgs, ok, reload } = useFunk(open);
  const asks = useMemo(() => openAsks(msgs, 'marius').length, [msgs]);
  // Neu ist, was andere seit dem letzten Öffnen geschrieben haben.
  const [seen, setSeen] = useState('');
  useEffect(() => { setSeen(readSeen()); }, []);
  useEffect(() => {
    if (!open || !msgs.length) return;
    const last = msgs[msgs.length - 1].at;
    try { localStorage.setItem(SEEN_KEY, last); } catch { /* privat: dann eben ohne Merker */ }
    setSeen(last);
  }, [open, msgs]);
  const fresh = useMemo(() => msgs.filter((m) => m.from !== 'marius' && m.at > seen).length, [msgs, seen]);
  // Wartet jemand aus der Crew auf dich, sieht man es MÔRA an („braucht dich“) – nur aus der Ruhe heraus.
  useEffect(() => {
    const cur = getMoraPresence().state;
    if (asks && cur === 'calm') setMoraPresence({ state: 'needs' });
    if (!asks && cur === 'needs') setMoraPresence({ state: 'calm' });
  }, [asks]);
  if (!ok || !crew) return null;
  const agents = crew.members.filter((m) => m.role === 'agent');
  return (
    <>
      <button type="button" className="cdeck__chip crew-chip" data-compact={compact ? 'true' : undefined} onClick={() => setOpen((v) => !v)} aria-expanded={open} data-testid="crew-chip" title="Crew-Funk" aria-label={`Crew-Funk${asks ? `, ${asks} Frage${asks > 1 ? 'n' : ''} an dich` : fresh ? `, ${fresh} neu` : ''}`}>
        <span className="crew-faces" aria-hidden>{agents.map((a) => <i key={a.id} style={{ ['--h' as string]: hueOf(a.id) }}>{a.name[0]}</i>)}</span>
        {compact ? null : 'Crew'}{asks ? <b className="crew-chip__badge">{asks}</b> : fresh ? <b className="crew-chip__badge" data-kind="fresh">{fresh > 99 ? '99+' : fresh}</b> : null}
      </button>
      {open ? <CrewPanel crew={crew} msgs={msgs} onClose={() => setOpen(false)} onSent={reload} /> : null}
    </>
  );
}

function CrewPanel({ crew, msgs, onClose, onSent }: { crew: Crew; msgs: FunkMsg[]; onClose: () => void; onSent: () => void }) {
  const [text, setText] = useState('');
  const [to, setTo] = useState<CrewId | 'alle'>('alle');
  const [ask, setAsk] = useState(false);
  const [replyTo, setReplyTo] = useState<FunkMsg | null>(null);
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle');
  const [moraOpen, setMoraOpen] = useState(false);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const list = useRef<HTMLOListElement | null>(null);
  const name = (id?: CrewId) => (id === 'alle' || !id ? 'alle' : crew.members.find((m) => m.id === id)?.name ?? id);
  const claims = openClaims(msgs);
  const summary = moraSummary(crew, msgs, 'marius');
  const lastSeen = (id: CrewId) => [...msgs].reverse().find((m) => m.from === id)?.at;

  useEffect(() => { list.current?.scrollTo?.({ top: list.current.scrollHeight }); }, [msgs.length]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  // Eine Nachricht geht nie still verloren: Erst wenn der Funk sie angenommen hat, wird das Feld leer.
  const send = async () => {
    const t = text.trim(); if (!t || state === 'sending') return;
    setState('sending');
    try {
      const r = await fetch('/api/crew', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: t, to: replyTo?.from ?? to, kind: ask ? 'ask' : 'note', reply: replyTo?.id }) });
      if (!r.ok) throw new Error(String(r.status));
      setText(''); setReplyTo(null); setAsk(false); setState('idle'); onSent();
    } catch {
      setState('failed');
    }
    field.current?.focus();
  };
  const reply = (m: FunkMsg) => { setReplyTo(m); field.current?.focus(); };

  return (
    <section className="crew" role="dialog" aria-label="Crew-Funk" data-testid="crew-panel">
      <header className="crew__head">
        <span className="crew__title"><Radio size={14} aria-hidden /> Crew-Funk <small>{crew.account}</small></span>
        <button type="button" className="crew__close" onClick={onClose} aria-label="Schließen"><X size={14} /></button>
      </header>

      {/* MÔRAs Lage ist ein Vorspann, kein Ersatz für den Verlauf: zwei Zeilen, auf Klick ganz. */}
      <button type="button" className="crew__mora" data-testid="crew-mora" aria-expanded={moraOpen} onClick={() => setMoraOpen((v) => !v)} title={moraOpen ? 'Kürzer' : 'Ganz lesen'}><span className="crew__mora-text"><b>MÔRA</b> {summary}</span></button>

      <ul className="crew__members">
        {crew.members.filter((m) => m.role !== 'host').map((m) => {
          const seen = lastSeen(m.id);
          return (
            <li key={m.id} style={{ ['--h' as string]: hueOf(m.id) }} data-live={seen && Date.now() - new Date(seen).getTime() < 15 * 60_000 ? 'true' : undefined}
              title={`${m.name} · ${m.role === 'owner' ? 'entscheidet' : m.tool ?? 'Agent'}${m.branch ? ` · ${m.branch}` : ''} · ${seen ? `zuletzt ${new Date(seen).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : 'noch still'}`}>
              <i className="crew__face">{m.name[0]}</i>
              <span><b>{m.name}</b><small>{m.role === 'owner' ? 'entscheidet' : m.tool ?? 'Agent'}{m.branch ? ` · ${m.branch}` : ''}</small><small>{seen ? `zuletzt ${new Date(seen).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : 'noch still'}</small></span>
            </li>
          );
        })}
      </ul>

      {claims.length ? (
        <div className="crew__claims">
          {claims.map((c) => <span key={c.id} style={{ ['--h' as string]: hueOf(c.from) }}><i />{name(c.from)}: {c.text}</span>)}
        </div>
      ) : null}

      <ol className="crew__log" ref={list}>
        {msgs.slice(-40).map((m) => (
          <li key={m.id} data-from={m.from} data-kind={m.kind} style={{ ['--h' as string]: hueOf(m.from) }}>
            <i className="crew__face">{name(m.from)[0]}</i>
            <div>
              <small>{name(m.from)}{m.to && m.to !== 'alle' ? ` → ${name(m.to)}` : ''} · {KIND_LABEL[m.kind]} · {new Date(m.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</small>
              <p>{m.text}</p>
              {m.files?.length ? <code>{m.files.join(' · ')}</code> : null}
              {m.from !== 'marius' ? <button type="button" className="crew__reply" data-kind={m.kind === 'ask' ? 'ask' : undefined} onClick={() => reply(m)}>Antworten</button> : null}
            </div>
          </li>
        ))}
        {!msgs.length ? <li className="crew__empty">Noch still im Funk.</li> : null}
      </ol>

      <form className="crew__say" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        {replyTo ? <span className="crew__replying">Antwort an {name(replyTo.from)} <button type="button" onClick={() => setReplyTo(null)} aria-label="Antwort verwerfen"><X size={11} /></button></span> : (
          <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="An wen">
            <option value="alle">an alle</option>
            {crew.members.filter((m) => m.role === 'agent' || m.id === 'mora').map((m) => <option key={m.id} value={m.id}>an {m.name}</option>)}
          </select>
        )}
        <textarea ref={field} rows={1} value={text} autoFocus
          onChange={(e) => { setText(e.target.value); if (state === 'failed') setState('idle'); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
          placeholder={(replyTo?.from ?? to) === 'mora' ? 'Funkfrage oder /modell für das lokale Modell …' : replyTo ? `Antwort an ${name(replyTo.from)} …` : 'Nachricht an die Crew …'} aria-label="Nachricht" data-testid="crew-input" />
        <button type="button" className="crew__ask" aria-pressed={ask} onClick={() => setAsk(!ask)} title="Als Frage markieren (die Crew muss antworten)">?</button>
        <button type="submit" className="crew__send" aria-label="Senden" disabled={!text.trim() || state === 'sending'}><Send size={14} /></button>
      </form>
      {state === 'failed' ? <p className="crew__failed" role="alert" data-testid="crew-failed">Nicht angekommen. Dein Text ist noch da. Enter versucht es noch mal.</p> : null}
    </section>
  );
}
