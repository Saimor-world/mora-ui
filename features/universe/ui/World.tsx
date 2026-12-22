'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, X } from 'lucide-react';
import { JadeMora } from '@/components/world/JadeMora';
import { coreGet } from '@/lib/api/http';
import type { TodayCalendarEvent } from '@/lib/api/todayClient';
import { CASE_NAME, type TrailStep } from '@/lib/demo/caseTrail';
import type { RoomMode } from '@/lib/demo/roomMode';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import { isoDay } from '@/lib/mora/localMind';
import { isOpen } from '@/lib/nightwatch/visit';
import type { NightwatchIncidentItem } from '@/lib/openflow/nightwatch';
import type { Task, View } from './DemoRoom';
import './world-place.css';

type Id = 'backstube' | 'vorrat' | 'kuehlraum';
interface Doc { id: string; name: string; folder: string; shelf: string }
/** Wo die Orte im Bild liegen (Anteil von Breite und Höhe). Unterlagen finden ihren Ort über Name und Ordner. */
const PLACES: { id: Id; name: string; x: number; y: number; docs: RegExp }[] = [
  { id: 'backstube', name: 'Backstube', x: 0.17, y: 0.5, docs: /./ },
  { id: 'vorrat', name: 'Vorratskammer', x: 0.53, y: 0.46, docs: /bestand|vorrat|lager|inventur|liefer/i },
  { id: 'kuehlraum', name: 'Kühlraum', x: 0.78, y: 0.42, docs: /hygiene|k[üu]e?hl|temperatur|haccp/i },
];
const shelfOf = (d: Doc): Id => ([PLACES[2], PLACES[1]].find((p) => p.docs.test(d.name)) ?? [PLACES[2], PLACES[1]].find((p) => p.docs.test(d.shelf)) ?? PLACES[0]).id;

/** Abteilungen, die schon eine eigene Welt haben. */
export const hasWorld = (title: string) => /k[üu]e?che|backstube/i.test(title);

const open = (t: Task) => t.status !== 'done';
const things = (n: number) => (n === 1 ? 'Eine Sache wartet' : `${n === 2 ? 'Zwei' : n === 3 ? 'Drei' : n} Sachen warten`);

interface Props {
  planetId: string; title: string; mode: RoomMode; trail: TrailStep[]; at: number;
  /** Aufgaben dieser Abteilung, samt der gerade abgehakten. */
  tasks: Task[];
  /** null heißt: Kalender gerade nicht lesbar. */
  events: TodayCalendarEvent[] | null; docs: Doc[];
  onToggle: (t: Task) => Promise<boolean>; onNext: (() => void) | null;
  onDoc: (folderId: string, docId: string, el: Element) => void; onAll: () => void; onView: (v: View) => void;
  ask: (text: string) => void; clean: (s: string) => string;
}

/**
 * Die Welt einer Abteilung (Bild: Astra). Man kommt an und sieht ihre Orte. Einen Ort gibt es nur,
 * wenn dort wirklich etwas liegt. Was dran ist, leuchtet, und ein Klick führt direkt hin.
 */
export function World({ planetId, title, mode, trail, at, tasks, events, docs, onToggle, onNext, onDoc, onAll, onView, ask, clean }: Props) {
  const today = isoDay(new Date());
  const due = (t: Task) => t.due_date?.slice(0, 10) ?? '';
  const when = (t: Task) => { const d = due(t); return !d ? '' : d < today ? 'überfällig' : d === today ? 'heute' : new Date(`${d}T12:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }); };
  // Offenes zuerst, darin der laufende Auftrag, dann die nächste Frist.
  const jobs = [...tasks].sort((a, b) => Number(open(b)) - Number(open(a)) || Number(b.in_case ?? false) - Number(a.in_case ?? false) || (due(a) || '9').localeCompare(due(b) || '9'));
  const waiting = jobs.filter(open);

  const watch = useQuery({
    queryKey: ['os', 'nightwatch', 'world', universeNavigationScope()], staleTime: 5 * 60_000,
    queryFn: async () => { const x = await coreGet('/v3/nightwatch/incidents', { isOptional: true }); return Array.isArray(x) ? (x as (NightwatchIncidentItem | null)[]).filter((i): i is NightwatchIncidentItem => Boolean(i?.id)) : null; },
  });
  const alarms = (watch.data ?? []).filter((i) => isOpen(i) && ((i.affected_department_id ?? i.department_id) ? (i.affected_department_id ?? i.department_id) === planetId : /k[üu]e?hl/i.test(i.title ?? '')));

  const docsAt = (id: Id) => docs.filter((d) => shelfOf(d) === id);
  const places = PLACES.filter((p) => docsAt(p.id).length || (p.id === 'backstube' ? tasks.length || events?.length : p.id === 'kuehlraum' && alarms.length));
  const lit: Id | 'weiter' = alarms.some((i) => /^crit/i.test(i.severity ?? '')) ? 'kuehlraum' : waiting.length ? 'backstube' : alarms.length ? 'kuehlraum' : 'weiter';

  const [near, setNear] = useState<Id | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null), root = useRef<HTMLDivElement>(null), left = useRef<Id | null>(null);
  const rest = waiting.length;
  useEffect(() => { if (near) heading.current?.focus({ preventScroll: true }); }, [near, picked, rest]);
  // Beim Weggehen landet der Fokus wieder auf dem Ort, von dem man kommt.
  useEffect(() => { if (!near && left.current) root.current?.querySelector<HTMLElement>(`[data-testid='world-${left.current}']`)?.focus({ preventScroll: true }); left.current = near; }, [near]);
  const go = (id: Id) => { setPicked(null); setFailed(false); setNear(id); };
  // Am Fenster, nicht am Raum: Nach dem Abhaken liegt der Fokus kurz auf keinem Element.
  useEffect(() => {
    if (!near) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [near]);
  const back = () => setNear(null);
  const toggle = async (t: Task) => { setBusy(true); const ok = await onToggle(t); setBusy(false); setFailed(!ok); if (ok) setPicked(open(t) ? null : t.id); };

  const here = PLACES.find((p) => p.id === near), job = jobs.find((t) => t.id === picked) ?? jobs[0];
  const step = trail[at], next = trail[at + 1], alarm = alarms[0];
  const note = (id: Id) => {
    if (id === 'backstube' && waiting.length) return `${waiting.length} offen${when(waiting[0]) ? ` · ${when(waiting[0])}` : ''}`;
    if (id === 'kuehlraum' && alarms.length) return alarms.length === 1 ? '1 Meldung' : `${alarms.length} Meldungen`;
    const n = docsAt(id).length;
    return n ? (n === 1 ? '1 Unterlage' : `${n} Unterlagen`) : 'alles erledigt';
  };
  const papers = near ? docsAt(near) : [];

  return (
    <div className="droom" data-testid="dept-deck" style={{ padding: 0, pointerEvents: 'auto' }}>
      <div ref={root} className="wplace" data-testid="room-mode" data-mode={mode} data-view="welt" data-light={lit} data-near={near ?? undefined}>
        <div className="wplace__frame" aria-hidden><div className="wplace__view" style={{ ['--ox' as string]: `${(here?.x ?? 0.4) * 100}%`, ['--oy' as string]: `${(here?.y ?? 0.5) * 100}%` } as React.CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/universe/worlds/kueche.webp" alt="" draggable={false} />
          <i data-on={lit === 'backstube' ? 'true' : undefined} />
        </div></div>

        {!near ? places.map((p) => (
          <button key={p.id} type="button" className="wplace__spot" data-testid={`world-${p.id}`} data-lit={lit === p.id ? 'true' : undefined}
            style={{ ['--x' as string]: p.x, ['--y' as string]: p.y } as React.CSSProperties} onClick={() => go(p.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.id === 'kuehlraum' && alarms.length ? <img src="/nightwatch/eule.png" alt="" /> : null}
            <span><b>{p.name}</b><small>{note(p.id)}</small></span>
          </button>
        )) : null}

        {near && here ? (
          <section className="wplace__sheet" data-side={here.x > 0.6 ? 'left' : 'right'} data-testid="world-sheet" aria-label={here.name}>
            <header><span>{here.name}</span><button type="button" aria-label={`Zurück in ${title}`} onClick={back}><X size={18} /></button></header>

            {near === 'backstube' && job ? <>
              <h3 ref={heading} tabIndex={-1}>{clean(job.title)}</h3>
              <p>{[open(job) ? null : 'Erledigt', job.assignee, open(job) ? when(job) : null, job.in_case ? `Auftrag ${CASE_NAME}` : null].filter(Boolean).join(' · ')}</p>
              <div className="wplace__acts">
                <button type="button" className="wplace__go" disabled={busy} onClick={() => void toggle(job)}>{open(job) ? <><Check size={16} aria-hidden /> Erledigt</> : 'Wieder öffnen'}</button>
                <button type="button" onClick={() => ask(`Hilf mir bei „${clean(job.title)}“. Was ist der erste Schritt?`)}>MÔRA fragen</button>
              </div>
              {failed ? <p role="alert">Das konnte nicht gespeichert werden. Bitte nochmal versuchen.</p> : null}
              {jobs.length > 1 ? <><h4>Außerdem hier</h4><ul data-testid="room-tasks">{jobs.filter((t) => t.id !== job.id).slice(0, 4).map((t) => (
                <li key={t.id}><button type="button" data-done={open(t) ? undefined : 'true'} onClick={() => { setFailed(false); setPicked(t.id); }}><span>{clean(t.title)}</span><small>{open(t) ? when(t) || t.assignee : 'erledigt'}</small></button></li>
              ))}</ul></> : null}
            </> : near === 'kuehlraum' && alarm ? <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="wplace__owl"><img src="/nightwatch/eule.png" alt="Die Nachtwache" /><div><h3 ref={heading} tabIndex={-1}>{clean(alarm.title || 'Offene Meldung')}</h3><p>{clean(alarm.summary ?? '')}</p></div></div>
              <div className="wplace__acts"><button type="button" className="wplace__go" onClick={() => ask(`Die Nachtwache meldet „${clean(alarm.title ?? '')}“. Was soll ich zuerst prüfen?`)}>Was soll ich prüfen?</button></div>
              {alarms.length > 1 ? <ul>{alarms.slice(1, 4).map((i) => <li key={i.id}><div><span>{clean(i.title ?? '')}</span></div></li>)}</ul> : null}
            </> : <h3 ref={heading} tabIndex={-1}>{near === 'vorrat' ? 'Was wir über den Vorrat wissen' : near === 'kuehlraum' ? 'Regeln für den Kühlraum' : 'Hier ist nichts offen'}</h3>}

            {near === 'kuehlraum' && !watch.isLoading && !watch.data ? <p>Meldungen der Nachtwache gerade nicht lesbar.</p> : null}
            {near === 'backstube' && events?.length ? <><h4>Heute</h4><ul>{events.slice(0, 3).map((e) => <li key={e.id}><div><span>{clean(e.title)}</span><small>{e.time}</small></div></li>)}</ul></> : null}
            {near === 'backstube' && !events ? <p>Kalender gerade nicht lesbar.</p> : null}
            {papers.length ? <><h4>Unterlagen</h4><ul>{papers.slice(0, 4).map((d) => <li key={d.id}><button type="button" onClick={(e) => onDoc(d.folder, d.id, e.currentTarget)}><span>{d.name}</span><small>Öffnen</small></button></li>)}</ul></> : null}
          </section>
        ) : null}

        <header className="wplace__head">
          <h2 tabIndex={-1} data-testid="dept-heading">{title}</h2>
          <p>{waiting.length ? things(waiting.length) : alarms.length ? 'Die Nachtwache hat etwas gemeldet' : events ? 'Hier ist nichts offen' : 'Kalender gerade nicht lesbar'}</p>
        </header>

        <footer className="wplace__foot">
          <button type="button" className="wplace__mora" data-testid="planet-mora" onClick={() => ask(`Was braucht mich in ${title}?`)} aria-label={`MÔRA ist hier in ${title} – mit ihr sprechen`}><JadeMora size={44} mood={waiting.length ? 'waiting' : 'idle'} /></button>
          {step ? <span className="wplace__trail" data-testid="case-trail"><b>{CASE_NAME}</b><span>Schritt {at + 1} von {trail.length}</span></span> : null}
          {onNext && next ? <button type="button" data-testid="case-next" data-lit={lit === 'weiter' ? 'true' : undefined} onClick={onNext}>Weiter: {next.place.title} <ArrowRight size={14} aria-hidden /></button> : null}
          <nav aria-label="Ansicht"><button type="button" onClick={() => onView('werkstatt')}>Werkstatt</button><button type="button" onClick={() => onView('gedaechtnis')}>Gedächtnis</button><button type="button" onClick={onAll}>Alles</button></nav>
        </footer>
      </div>
    </div>
  );
}
