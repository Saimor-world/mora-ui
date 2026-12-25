'use client';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { useBoardView } from '@/features/board/Board';
import { KindIcon, whenOf } from '@/features/board/ThingDetail';
import { useThingSheet } from '@/features/board/ThingSheet';
import { useWorld } from '@/lib/lea/useWorld';
import type { Thing } from '@/lib/links/links';
import { useLinks } from '@/lib/links/useLinks';
import { useMindContext } from '@/lib/mora/useMindContext';
import { isOpen, nightReport } from '@/lib/nightwatch/visit';
import type { NightwatchIncidentItem } from '@/lib/openflow/nightwatch';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useScopedToday } from '@/lib/os/useScopedToday';
import { QUESTIONS, whatIsLeft, whatIsNext, type Question } from './answers';
import './nightwatch.css';

const readable = (s?: string) => s === 'ok' || s === 'empty';
const SHOWN = 4;

/** Die Nachtwache im Gespräch: drei Fragen, Antworten nur aus dem, was wirklich in den Daten steht. */
export function NightRound({ incidents, loading, critical, onClose, navigate, onOverview }: {
  /** null: CORE hat keinen Stand geliefert. */
  incidents: NightwatchIncidentItem[] | null; loading: boolean; critical: boolean;
  onClose: () => void; navigate: (id: string) => void; onOverview?: () => void;
}) {
  const [ask, setAsk] = useState<Question>('nacht');
  const { snapshot } = useScopedToday(), world = useWorld(), mind = useMindContext(), links = useLinks(world, snapshot ?? null);
  const calendarKnown = !world.calendarUnavailable || readable(snapshot?.calendar?.status);
  const { view, past } = useBoardView({ world, links, mind, calendarKnown });
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const mora = (text: string) => { const st = useOsShellStore.getState(); st.setMoraDraft(text); st.setMoraOpen(true); onClose(); };
  const show = (key: string, place?: string) => { onClose(); useThingSheet.getState().open(key, place); };
  const open = (incidents ?? []).filter((i): i is NightwatchIncidentItem => Boolean(i?.id) && isOpen(i));
  const answer = ask === 'liegt' ? whatIsLeft(view, !world.tasksUnavailable, readable(snapshot?.mail?.status)) : ask === 'kommt' ? whatIsNext(view, past, calendarKnown) : null;
  const points = nightReport(incidents, new Date());
  const where = (t: Thing) => t.places.map(links.placeName).join(', ');
  const busy = ask === 'nacht' ? loading : world.loading;

  return (
    <aside className="nwatch" data-crit={critical ? 'true' : undefined} role="dialog" aria-labelledby="nwatch-title" data-testid="nightwatch-visit">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="nwatch__owl" src="/nightwatch/eule.png" alt="" width={96} height={118} />
      <button type="button" className="nwatch__close" onClick={onClose} aria-label="Nachtwache schließen"><X size={16} aria-hidden /></button>
      <h2 id="nwatch-title" ref={head} tabIndex={-1}>Nachtwache</h2>
      <div className="nwatch__ask" role="group" aria-label="Die Nachtwache fragen">
        {QUESTIONS.map(([id, label]) => <button key={id} type="button" aria-pressed={ask === id} onClick={() => setAsk(id)}>{label}</button>)}
      </div>
      <div className="nwatch__says" aria-live="polite" data-testid="nightwatch-says" data-ask={ask}>
        {busy ? <p>Ich sehe nach …</p> : answer ? <>
          <p>{answer.says}</p>
          {answer.items.length ? <ul>{answer.items.slice(0, SHOWN).map((t) => <li key={t.key}><button type="button" onClick={() => show(t.key, t.places[0])}>
            <KindIcon kind={t.kind} /><span><b>{t.title}</b><small>{[where(t), t.person].filter(Boolean).join(' · ')}</small></span><time>{t.kind === 'mail' ? 'Antwort' : whenOf(t)}</time>
          </button></li>)}</ul> : null}
          {answer.items.length > SHOWN ? <button type="button" className="nwatch__more" onClick={() => { onClose(); navigate('today'); }}>Alle {answer.items.length} in „Heute“ <ArrowRight size={14} aria-hidden /></button> : null}
        </> : <>
          {open.length ? <ul>{open.slice(0, SHOWN).map((i) => { const key = `incident:${i.id}`, thing = links.get(key), name = thing?.title ?? i.title ?? i.host ?? 'Vorfall'; return (
            <li key={i.id}><button type="button" onClick={() => (thing ? show(key, thing.places[0]) : mora(`Die Nachtwache meldet „${name}“. Was soll ich zuerst prüfen?`))}>
              <KindIcon kind="incident" /><span><b>{name}</b>{i.summary ? <small>{i.summary}</small> : null}</span></button></li>); })}</ul> : null}
          {points.filter((p) => !open.length || (p.tone === 'ok')).map((p) => <p key={p.text} data-tone={p.tone}>{p.text}</p>)}
        </>}
      </div>
      <div className="nwatch__acts">
        {ask === 'nacht' && open.length ? <button type="button" onClick={() => mora(`Die Nachtwache meldet „${open[0].title ?? 'einen Vorfall'}“. Was soll ich zuerst prüfen?`)}>Was soll ich zuerst prüfen?</button> : null}
        {onOverview ? <button type="button" onClick={onOverview}>Lagebild öffnen</button> : null}
      </div>
    </aside>
  );
}
