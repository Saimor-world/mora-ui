'use client';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ArrowRight, Coffee, Pause, Play, Plus, X } from 'lucide-react';
import { minute, remaining, restore, sessionFields, type Session } from '@/lib/os-prototype/focus';
import { useOsShellStore as useShell } from '@/lib/os-prototype/shellStore';
import css from './FocusSession.module.css';

const key = 'os.focus.v1';
const clock = (ms: number) => {
  const secs = Math.ceil(ms / 1000);
  return [Math.floor(secs / 60), secs % 60].map(n => String(n).padStart(2,'0')).join(':');
};
function useClock(session: Session | null) {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!session?.end) return;
    const interval = window.setInterval(() => refresh(n => n + 1), 500);
    return () => clearInterval(interval);
  }, [session]);
  return Date.now();
}

export function FocusController({ scope, ready }: { scope: string; ready: boolean }) {
  const session = useShell(s => s.session);
  const open = useShell(s => s.controlOpen);
  const hadIdentity = React.useRef(false);
  useLayoutEffect(() => {
    // The local preview and CORE both hydrate the user after the first render.
    if (!ready) {
      useShell.setState(sessionFields(null));
      if (hadIdentity.current) {
        try { sessionStorage.removeItem(key); } catch { /* private browsing */ }
      }
      return;
    }
    hadIdentity.current = true;
    let saved: Session | null = null;
    try { saved = restore(sessionStorage.getItem(key), scope, Date.now()); } catch { /* private browsing */ }
    useShell.setState(sessionFields(saved));
    function save(value: Session | null) {
      try {
        if (value) sessionStorage.setItem(key, JSON.stringify({ owner:scope, session:value }));
        else sessionStorage.removeItem(key);
      } catch { /* still works in memory */ }
    }
    save(saved);
    return useShell.subscribe((s, old) => { if (s.session !== old.session) save(s.session); });
  }, [scope, ready]);
  useEffect(() => {
    if (!session?.end) return;
    const check = () => {
      if (useShell.getState().session === session && !remaining(session, Date.now())) useShell.getState().focusAction('finish');
    };
    const id = window.setTimeout(check, Math.max(0, session.end - Date.now()));
    document.addEventListener('visibilitychange', check);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', check); };
  }, [session]);
  if (!session || open || (session.mode === 'focus' && session.end)) return null;
  return <Reminder session={session} />;
}

function Reminder({ session }: { session: Session }) {
  const now = useClock(session);
  const label = !session.left ? (session.mode === 'focus' ? 'Fokuszeit geschafft' : 'Pause vorbei')
    : session.end ? 'Pause · ' + clock(remaining(session,now)) : 'Angehalten · ' + clock(session.left);
  return <div className={css.reminder} data-testid="focus-reminder">
    <button type="button" onClick={() => useShell.getState().setControlOpen(true)}><Coffee size={16} />{label}<ArrowRight size={14} /></button>
    <button type="button" aria-label="Sitzung beenden" onClick={() => useShell.getState().focusAction('stop')}><X size={15} /></button>
  </div>;
}

export function FocusSession() {
  const s = useShell(st => st.session);
  const act = useShell(st => st.focusAction);
  const [minutes, choose] = useState(25);
  const now = useClock(s);
  const left = s ? remaining(s,now) : minutes * minute;
  const ratio = s ? left / s.total : 1;
  const rest = s?.mode === 'break';
  const done = s && !s.left;
  const phase = rest ? 'Pause' : 'Fokuszeit';
  const pause = s && s.rounds % 4 === 0 ? 15 : 5;
  return <section className={css.root} data-testid="focus-session" aria-label="Fokuszeit" data-rest={rest}>
    <div className={css.dial}>
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="67" stroke="currentColor" opacity=".14" fill="none" />
        {Array.from({ length:60 },(_,i) => <path key={i} transform={'rotate(' + i*6 + ' 80 80)'} d={i%5 ? 'M80 5v2' : 'M80 4v5'} stroke="currentColor" opacity={i%5 ? .32 : .8}/>)}
        <circle cx="80" cy="80" r="67" pathLength="1" strokeDasharray={ratio+' 1'} transform="rotate(-90 80 80)" stroke="currentColor" strokeWidth="2" fill="none" />
        <circle cx="80" cy="13" r="4" fill="currentColor" transform={'rotate(' + ratio*360 + ' 80 80)'} />
      </svg>
      <strong role="timer">{clock(left)}</strong>
      <small>{done ? 'Geschafft' : s && !s.end ? 'Angehalten' : phase}</small>
    </div>
    <div className={css.body}>
      <h3>{!s ? 'Zeit für eine Sache' : done ? rest ? 'Bereit für die nächste Runde?' : 'Zeit zum Durchatmen' : rest ? 'Blick in die Ferne' : 'Fokus · Runde ' + (s.rounds + 1)}</h3>
      <p>{!s ? 'Wähle die Länge deiner ersten Runde.' : done ? s.rounds + (s.rounds === 1 ? ' Runde abgeschlossen' : ' Runden abgeschlossen') : s.end ? phase + ' bis ' + new Date(s.end).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}) + ' Uhr' : 'Die Uhr steht still.'}</p>
      {!s && <div className={css.row}>{[15,25,45,60].map(n => <button key={n} type="button" aria-pressed={minutes === n} onClick={() => choose(n)}>{n} min</button>)}
        <input aria-label="Eigene Dauer in Minuten" type="range" min="5" max="90" step="5" value={minutes} onChange={e => choose(+e.target.value)} />
      </div>}
      <div className={css.row}>
        {!s ? <button className={css.primary} data-testid="focus-toggle" type="button" onClick={() => useShell.getState().setFocusUntil(Date.now() + minutes * minute)}><Play size={14}/>Fokus starten</button> :
          <>
            {done ? <>
              {!rest && <button className={css.primary} type="button" onClick={() => act('break')}><Coffee size={15}/>{pause} min Pause</button>}
              <button type="button" onClick={() => act('repeat')}>Neue Runde · {s.minutes} min</button>
            </> : <>
              <button className={css.primary} type="button" onClick={() => act(s.end ? 'pause' : 'resume')}>{s.end ? <><Pause size={14}/>Anhalten</> : <><Play size={14}/>Fortsetzen</>}</button>
              {s.total <= 115 * minute && <button type="button" onClick={() => act('extend')}><Plus size={14}/>5 min</button>}
            </>}
            <button type="button" data-testid="focus-toggle" onClick={() => act('stop')}>Beenden</button>
          </>}
      </div>
    </div>
  </section>;
}
