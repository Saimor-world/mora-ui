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
type Thing = 'tisch' | 'ofen' | 'brot' | 'regal' | 'tuer';
/** Die Dinge im Bild sind die Bedienung. Umriss in Bildpunkten der Vorlage (1672 × 941), tag = wo das Schild hängt. */
const THINGS: { id: Thing; at: Id; name: string; form: string; tag: [number, number] }[] = [
  { id: 'ofen', at: 'backstube', name: 'Ofen', form: '122,284 246,292 278,430 290,545 290,570 94,570 100,410', tag: [188, 405] },
  { id: 'brot', at: 'backstube', name: 'Brotregal', form: '292,400 384,372 384,322 498,314 498,492 292,490', tag: [408, 352] },
  { id: 'tisch', at: 'backstube', name: 'Arbeitstisch', form: '14,625 192,598 310,570 398,588 545,598 542,628 518,642 520,795 290,846 290,936 206,936 216,795 150,745 14,738', tag: [330, 672] },
  { id: 'regal', at: 'vorrat', name: 'Vorratsregal', form: '715,326 1052,384 1052,650 786,686 715,650', tag: [890, 505] },
  { id: 'tuer', at: 'kuehlraum', name: 'Kühltür', form: '1134,392 1170,380 1398,384 1414,410 1414,560 1318,590 1318,636 1134,636', tag: [1322, 475] },
];
/** Wohin die Kamera fährt (Prozent): so, dass alle Dinge des Ortes im Bild bleiben. */
const CAMERA: Record<Id, [number, number]> = { backstube: [12, 61], vorrat: [53, 54], kuehlraum: [80, 50] };
/** Orte, die man wirklich betritt: eigenes Innenbild (1920 × 1080), darin dieselben Dinge, ein Platz fürs Aufgabenblatt und die Tür hinaus. */
interface Shape { form: string; tag: [number, number] }
const INSIDE: Partial<Record<Id, { img: string; things: Partial<Record<Thing, Shape>>; door: Shape }>> = {
  backstube: {
    img: '/universe/worlds/kueche-backstube.webp',
    things: {
      ofen: { form: '216,330 358,330 402,455 446,640 396,750 200,752 134,640 166,455', tag: [286, 452] },
      brot: { form: '630,335 1196,335 1196,668 630,690', tag: [780, 392] },
      tisch: { form: '0,780 800,668 1203,703 1180,790 1160,1000 1080,1032 668,1050 395,1080 70,1080 66,880 0,850', tag: [900, 740] },
    },
    door: { form: '1256,274 1420,140 1700,132 1862,180 1886,440 1886,900 1735,882 1405,815 1256,830', tag: [1570, 540] },
  },
};
const shelfOf = (d: Doc): Id => ([PLACES[2], PLACES[1]].find((p) => p.docs.test(d.name)) ?? [PLACES[2], PLACES[1]].find((p) => p.docs.test(d.shelf)) ?? PLACES[0]).id;

/** Abteilungen, die schon eine eigene Welt haben. */
export const hasWorld = (title: string) => /k[üu]e?che|backstube/i.test(title);

const at2 = ([x, y]: [number, number]) => ({ ['--x' as string]: x / 1920, ['--y' as string]: y / 1080 }) as React.CSSProperties;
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
  const [thing, setThing] = useState<Thing | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null), root = useRef<HTMLDivElement>(null), left = useRef<Id | null>(null);
  const rest = waiting.length;
  useEffect(() => { if (near) (heading.current ?? root.current?.querySelector<HTMLElement>('.wplace__tag'))?.focus({ preventScroll: true }); }, [near, thing, picked, rest]);
  // Beim Weggehen landet der Fokus wieder auf dem Ort, von dem man kommt.
  useEffect(() => { if (!near && left.current) root.current?.querySelector<HTMLElement>(`[data-testid='world-${left.current}']`)?.focus({ preventScroll: true }); left.current = near; }, [near]);
  // Anfassen lässt sich nur, wo wirklich etwas liegt.
  const usable = THINGS.filter((t) => places.some((p) => p.id === t.at) && (t.id === 'tisch' ? jobs.length : t.id === 'ofen' ? !events || events.length : t.id === 'brot' ? docsAt('backstube').length : true));
  const touch = (t: { id: Thing; at: Id } | undefined) => { if (!t) return; setPicked(null); setFailed(false); setThing(t.id); setNear(t.at); };
  const go = (id: Id) => {
    // Einen Raum betritt man erst; was dran ist, liegt dort schon als Blatt auf dem Tisch.
    if (INSIDE[id]) { setPicked(null); setFailed(false); setThing(null); setNear(id); return; }
    const mine = usable.filter((t) => t.at === id); touch(mine.find((t) => t.id === 'tisch') ?? mine[0]); };
  // Am Fenster, nicht am Raum: Nach dem Abhaken liegt der Fokus kurz auf keinem Element.
  useEffect(() => {
    if (!near) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stepBack(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [near, thing]);
  const back = () => setNear(null);
  /** Ein Schritt zurück: erst das Blatt weglegen, dann den Raum verlassen. */
  const stepBack = () => { if (near && INSIDE[near] && thing) { setPicked(null); setFailed(false); setThing(null); } else back(); };
  const toggle = async (t: Task) => { setBusy(true); const ok = await onToggle(t); setBusy(false); setFailed(!ok); if (ok) setPicked(open(t) ? null : t.id); };

  const here = PLACES.find((p) => p.id === near), job = jobs.find((t) => t.id === picked) ?? jobs[0];
  const step = trail[at], next = trail[at + 1], alarm = alarms[0];
  const note = (id: Id) => {
    if (id === 'backstube' && waiting.length) return `${waiting.length} offen${when(waiting[0]) ? ` · ${when(waiting[0])}` : ''}`;
    if (id === 'kuehlraum' && alarms.length) return alarms.length === 1 ? '1 Meldung' : `${alarms.length} Meldungen`;
    const n = docsAt(id).length;
    return n ? (n === 1 ? '1 Unterlage' : `${n} Unterlagen`) : 'alles erledigt';
  };
  const hold = THINGS.find((t) => t.id === thing && t.at === near);
  const inside = near ? INSIDE[near] : undefined;
  const paper = inside && !thing && job && near === 'backstube' ? job : null;
  const papers = near && thing !== 'tisch' && thing !== 'ofen' ? docsAt(near) : [];
  const tagNote = (t: Thing) => t === 'tisch' ? (waiting.length ? `${waiting.length} offen` : 'erledigt') : t === 'ofen' ? (events ? `Heute ${events.length}` : 'nicht lesbar') : t === 'brot' ? `${docsAt('backstube').length} Unterlagen`.replace(/^1 .*/, '1 Unterlage') : '';

  return (
    <div className="droom" data-testid="dept-deck" style={{ padding: 0, pointerEvents: 'auto' }}>
      <div ref={root} className="wplace" data-testid="room-mode" data-mode={mode} data-view="welt" data-light={lit} data-near={near ?? undefined} data-inside={inside ? 'true' : undefined} data-alarm={alarms.length ? 'true' : undefined}>
        <div className="wplace__frame"><div className="wplace__view" style={{ ['--ox' as string]: `${near ? CAMERA[near][0] : 40}%`, ['--oy' as string]: `${near ? CAMERA[near][1] : 50}%` } as React.CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/universe/worlds/kueche.webp" alt="" draggable={false} />
          <i data-on={lit === 'backstube' ? 'true' : undefined} />
          <em className="wplace__fire" /><em className="wplace__steam" /><em className="wplace__cold" />
          {/* Fürs Zeigen und Klicken mit der Maus. Mit der Tastatur geht dasselbe über die Schilder. */}
          <svg viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden>
            <defs><filter id="wthing-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9" /></filter></defs>
            {usable.map((t) => <g key={t.id} data-thing={t.id} data-on={t.id === hold?.id ? 'true' : undefined} onClick={() => touch(t)}><title>{t.name}</title><polygon points={t.form} filter="url(#wthing-soft)" /><polygon points={t.form} /></g>)}
          </svg>
        </div></div>

        {/* Die Innenräume liegen schon bereit, damit beim Hineingehen nichts nachlädt. */}
        {places.map((p) => { const r = INSIDE[p.id]; return r ? (
          <div key={p.id} className="wplace__frame wplace__in" data-on={near === p.id ? 'true' : undefined} data-testid={`inside-${p.id}`} aria-hidden><div className="wplace__view">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.img} alt="" draggable={false} /><em className="wplace__fire" />
            <svg viewBox="0 0 1920 1080" preserveAspectRatio="none">
              {usable.filter((t) => r.things[t.id]).map((t) => <g key={t.id} data-thing={t.id} data-on={t.id === thing ? 'true' : undefined} onClick={() => touch(t)}><title>{t.name}</title><polygon points={r.things[t.id]!.form} filter="url(#wthing-soft)" /><polygon points={r.things[t.id]!.form} /></g>)}
              <g data-thing="raus" onClick={back}><title>Hinaus auf die Terrasse</title><polygon points={r.door.form} filter="url(#wthing-soft)" /><polygon points={r.door.form} /></g>
            </svg>
          </div></div>
        ) : null; })}
        {near && inside ? <>
          {usable.filter((t) => t.at === near && inside.things[t.id] && !(paper && t.id === 'tisch')).map((t) => (
            <button key={t.id} type="button" className="wplace__tag" data-testid={`thing-${t.id}`} aria-pressed={t.id === thing} style={at2(inside.things[t.id]!.tag)} onClick={() => touch(t)}><b>{t.name}</b><small>{tagNote(t.id)}</small></button>
          ))}
          {!thing ? <button type="button" className="wplace__tag" data-testid="thing-raus" style={at2(inside.door.tag)} onClick={back}><b>Hinaus</b><small>auf die Terrasse</small></button> : null}
          {paper ? (
            <article className="wplace__note" data-testid="world-paper" aria-label="Auf dem Arbeitstisch">
              <h3 ref={heading} tabIndex={-1}>{clean(paper.title)}</h3>
              <p>{[open(paper) ? null : 'Erledigt', paper.assignee, open(paper) ? when(paper) : null].filter(Boolean).join(' · ')}</p>
              {failed ? <p role="alert">Das konnte nicht gespeichert werden. Bitte nochmal versuchen.</p> : null}
              <div className="wplace__acts">
                <button type="button" className="wplace__go" disabled={busy} onClick={() => void toggle(paper)}>{open(paper) ? <><Check size={16} aria-hidden /> Erledigt</> : 'Wieder öffnen'}</button>
                <button type="button" data-testid="paper-more" onClick={() => touch(THINGS.find((t) => t.id === 'tisch'))}>{jobs.length > 1 ? `Alle ${jobs.length}` : 'Mehr'}</button>
              </div>
            </article>
          ) : null}
        </> : null}

        {!near ? places.map((p) => (
          <button key={p.id} type="button" className="wplace__spot" data-testid={`world-${p.id}`} data-lit={lit === p.id ? 'true' : undefined}
            style={{ ['--x' as string]: p.x, ['--y' as string]: p.y } as React.CSSProperties} onClick={() => go(p.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.id === 'kuehlraum' && alarms.length ? <img src="/nightwatch/eule.png" alt="" /> : null}
            <span><b>{p.name}</b><small>{note(p.id)}</small></span>
          </button>
        )) : null}

        {near && here && (thing || !inside) ? (
          <section className="wplace__sheet" data-side={here.x > 0.6 ? 'left' : 'right'} data-testid="world-sheet" aria-label={here.name}>
            <header><span>{near === 'backstube' && hold ? `${here.name} · ${hold.name}` : here.name}</span><button type="button" aria-label={inside ? 'Schließen' : `Zurück in ${title}`} onClick={stepBack}><X size={18} /></button></header>

            {thing === 'tisch' && job ? <>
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
            </> : <h3 ref={heading} tabIndex={-1}>{near === 'vorrat' ? 'Was wir über den Vorrat wissen' : near === 'kuehlraum' ? 'Regeln für den Kühlraum' : thing === 'ofen' ? 'Heute in der Backstube' : thing === 'brot' ? 'Was hier zum Nachlesen liegt' : 'Hier ist nichts offen'}</h3>}

            {near === 'kuehlraum' && !watch.isLoading && !watch.data ? <p>Meldungen der Nachtwache gerade nicht lesbar.</p> : null}
            {thing === 'ofen' && events?.length ? <><ul>{events.slice(0, 6).map((e) => <li key={e.id}><div><span>{clean(e.title)}</span><small>{e.time}</small></div></li>)}</ul></> : null}
            {thing === 'ofen' && !events ? <p>Kalender gerade nicht lesbar.</p> : null}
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
