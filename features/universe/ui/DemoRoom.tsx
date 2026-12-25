'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, DoorOpen, Feather, LayoutGrid, RotateCcw } from 'lucide-react';
import { JadeMora } from '@/components/world/JadeMora';
import { fetchNodeDetails } from '@/lib/api/orgClient';
import type { TodayCalendarEvent, TodayMailItem, TodaySnapshot } from '@/lib/api/todayClient';
import { CASE_NAME, caseTrail, taskInCase, useCarried } from '@/lib/demo/caseTrail';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { stripFiktiv } from '@/lib/demo/morgenrot/stripFiktiv';
import { readable } from '@/lib/demo/readable';
import { dayParts, isApproval, partOf, roomModeFor, type RoomMode } from '@/lib/demo/roomMode';
import { useDayActions } from '@/lib/lea/useDayActions';
import { useWorld } from '@/lib/lea/useWorld';
import { sceneFor } from '@/lib/demo/scenes';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import type { WorldTask } from '@/lib/lea/world';
import { isoDay } from '@/lib/mora/localMind';
import { senderName } from '@/lib/mora/senderName';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { Board } from '@/features/board/Board';
import { useLinks } from '@/lib/links/useLinks';
import { useMindContext } from '@/lib/mora/useMindContext';
import { World, hasWorld } from './World';
import './demo-room.css';

export type View = 'arbeit' | 'raum' | 'werkstatt' | 'gedaechtnis';
export type Task = WorldTask & { in_case?: boolean; department_id?: string | null };
let nextView: View = 'arbeit';
const clean = (s: string) => (stripFiktiv(s) || s).replace(/(\d) (?=[%€])/g, '$1\u00a0');
const ask = (text: string) => { const st = useOsShellStore.getState(); st.setMoraDraft(text); st.setMoraOpen(true); };
/** Die Unterlagen einer Abteilung, für Raum, Werkstatt und Gedächtnis gleich: im selben Ordner liegt jeder Name nur einmal. */
const docsOf = (planet: DemoPlanet, skip: Set<string>) => {
  const once = new Set<string>();
  return planet.moons.flatMap((m) => m.files.filter((f) => { const key = `${m.id}|${clean(f.name)}`; return !skip.has(f.id) && !once.has(key) && Boolean(once.add(key)); })
    .map((f) => ({ id: f.id, name: clean(f.name), folder: m.id, shelf: m.title })));
};
/**
 * Ein Raum der Demo: groß, ruhig, genau ein Thema (Idee: Head), im Inneren des Planeten.
 * Alles kommt aus den Daten der Firma; Abhaken geht über dieselben Aktionen wie Pult und Heute.
 */
export function DemoRoom({ planet, planets, snapshot, onLeave = () => undefined, onPlanet, onDoc, onMail }: {
  planet: DemoPlanet; planets: DemoPlanet[]; snapshot?: TodaySnapshot | null;
  onPlanet: (id: string) => void; onDoc: (folderId: string, docId: string, el: Element) => void; onMail: (id: string) => void; onLeave?: () => void;
}) {
  const title = clean(planet.title), mode = roomModeFor(title);
  // Zuerst die Arbeit; der Raum ist eine Ansicht daneben. Wer im Raum weitergeht, bleibt im Raum.
  const [view, setView] = useState<View>(nextView);
  useEffect(() => { nextView = 'arbeit'; }, []);
  const mind = useMindContext();
  const world = useWorld();
  const links = useLinks(world, snapshot);
  const day = useDayActions(world.companyId ?? null);
  // Was man hier gerade abgehakt hat, bleibt sichtbar und lässt sich zurücknehmen.
  const [touched, setTouched] = useState<string[]>([]);
  const toggle = async (t: Task) => {
    const ok = await day.setDone(t, t.status !== 'done');
    if (ok) setTouched((x) => [...x, t.id]);
    return ok;
  };
  // CORE kennt bei Aufgaben oft nur den Ordner, bei Post nur die verknüpfte Aufgabe: daraus folgt die Abteilung.
  const all = useMemo(() => {
    const home = new Map(planets.flatMap((p) => p.moons.map((m) => [m.id, p.id] as const)));
    return (world.tasks as Task[]).map((t) => (t.department_id ? t : { ...t, department_id: home.get(t.folder_id ?? '') ?? null }));
  }, [world.tasks, planets]);
  const mine = all.filter((t) => t.department_id === planet.id);
  const shown = (list: Task[]) => list.filter((t) => t.status !== 'done' || touched.includes(t.id)).map((t) => ({ ...t, in_case: taskInCase(t, mails) }));
  const mailOk = ['ok', 'empty'].includes(snapshot?.mail?.status ?? ''), calOk = ['ok', 'empty'].includes(snapshot?.calendar?.status ?? '');
  const mails = mailOk ? snapshot!.mail.items.filter((m) => m.id).map((m) => (m.department_id ? m : { ...m, department_id: all.find((t) => t.source?.mail_id === m.id || t.source?.mail_id?.startsWith(`${m.id}-`))?.department_id ?? null })) : [];
  const today = isoDay(new Date());
  // Manche Termine liegen nur als Eintrag in einem Kalender-Ordner; sie tragen ihre Abteilung in den Angaben.
  const entries = useMemo(() => world.finder.flatMap((p) => p.moons.flatMap((m) => m.stars)).filter((s) => s.kind === 'event').flatMap((s): TodayCalendarEvent[] => {
    const meta = (s.raw as { metadata?: Record<string, unknown> }).metadata ?? {};
    const start = String(meta.start ?? meta.start_time ?? ''), date = String(meta.date ?? start).slice(0, 10);
    const time = String(meta.time ?? start.slice(11, 16)).slice(0, 5);
    return date ? [{ id: s.id, title: s.name, date, time: /^\d\d:\d\d$/.test(time) ? time : undefined, department_id: (meta.department_id as string | undefined) ?? null }] : [];
  }), [world.finder]);
  // Ohne Abteilung zählt ein Termin nur, wenn der Raum wörtlich im Titel steht („Frühschicht Gastraum & Backstube“). Sonst wird nichts geraten.
  const words = title.toLowerCase().split(/[^a-zäöüß]+/).filter((w) => w.length > 4);
  const isHere = (e: TodayCalendarEvent) => (e.department_id ? e.department_id === planet.id : (e.title ?? '').toLowerCase().split(/[^a-zäöüß]+/).some((w) => words.includes(w)));
  const booked = calOk ? snapshot!.calendar.events : [];
  const events = [...booked, ...entries.filter((e) => !booked.some((b) => b.id === e.id || (b.title === e.title && b.date === e.date)))].filter((e) => isHere(e) && e.date === today);

  const notDocs = new Set([...all, ...entries].map((t) => t.id));
  // Wächter und Meldungen der Nachtwache sind keine Unterlagen.
  for (const p of world.finder) for (const m of p.moons) for (const s of m.stars) if (String((s.raw as { type?: string }).type ?? '').startsWith('nightwatch')) notDocs.add(s.id);
  const { carried, carry } = useCarried();
  const trail = caseTrail(planets.map((p) => ({ id: p.id, title: clean(p.title) })), all, mails, carried);
  const at = trail.findIndex((s) => s.place.id === planet.id);
  const step = trail[at], next = trail[at + 1];

  const homeOf = (t: Task) => clean(planets.find((p) => p.id === t.department_id)?.title ?? '');
  // Freigaben landen in der Buchhaltung, auch wenn die Aufgabe in einem anderen Raum liegt.
  const onTable = mode === 'klarheit' ? [...all.filter(isApproval), ...mine.filter((t) => !isApproval(t))] : mine;
  // Post ohne Abteilung geht nicht verloren: Sie liegt dort, wo mit Gästen gesprochen wird.
  const mailsHere = mails.filter((m) => m.department_id === planet.id || (!m.department_id && mode === 'resonanz')).map((m) => ({ ...m, from: senderName(m.from || m.from_addr || '') || 'unbekannt', lost: !m.department_id }));
  if (view === 'raum') return (
    <World scene={hasWorld(title) ? undefined : sceneFor(title)} mails={mailsHere} mailOk={mailOk || mode !== 'resonanz'} onMail={onMail} onLeave={onLeave} onPlace={onPlanet}
      roomOf={(t) => (t.department_id && t.department_id !== planet.id ? homeOf(t) : '')}
      planetId={planet.id} title={title} mode={mode} trail={trail} at={at} tasks={shown(onTable)} events={calOk || events.length ? events : null}
      docs={docsOf(planet, notDocs)}
      onToggle={toggle} onDoc={onDoc} onView={setView} ask={ask} clean={clean}
      onNext={next && step ? () => { carry(step.mode); nextView = 'raum'; onPlanet(next.place.id); } : null} />
  );

  return (
    <div className="droom" data-testid="dept-deck">
      <div className="droom__stage" data-testid="room-mode" data-mode={mode} data-view={view}>
        <header className="droom__head">
          <button type="button" className="droom__mora" data-testid="planet-mora" onClick={() => ask(`Was braucht mich in ${title}?`)} aria-label={`MÔRA ist hier in ${title} – mit ihr sprechen`}>
            <JadeMora size={46} mood={mine.some((t) => t.status !== 'done') ? 'waiting' : 'idle'} />
          </button>
          <div className="droom__title">
            <h2 tabIndex={-1} data-testid="dept-heading">{title}</h2>
            <p>{view === 'arbeit' ? 'Alles, was hier ansteht, und was dazugehört' : view === 'werkstatt' ? 'In Ruhe an einem Stück arbeiten' : 'Was die Firma weiß, und wo es wirkt'}</p>
          </div>
          <nav className="droom__tabs" aria-label="Ansicht">
            <button type="button" aria-pressed={view === 'arbeit'} onClick={() => setView('arbeit')}><LayoutGrid size={14} aria-hidden /> Arbeit</button>
            <button type="button" onClick={() => setView('raum')}><DoorOpen size={14} aria-hidden /> Raum</button>
            <button type="button" aria-pressed={view === 'werkstatt'} onClick={() => setView('werkstatt')}><Feather size={14} aria-hidden /> Werkstatt</button>
            <button type="button" aria-pressed={view === 'gedaechtnis'} onClick={() => setView('gedaechtnis')}><BookOpen size={14} aria-hidden /> Gedächtnis</button>
          </nav>
        </header>

        <div className="droom__body" key={view}>
          {view === 'arbeit' ? <Board world={world} snapshot={snapshot} links={links} mind={mind} place={planet.id} onOpenPlace={(id) => { if (id !== planet.id) onPlanet(id); }}
            navigate={(id) => useOsShellStore.getState().setActiveFeature(id as never)} onDoc={(folder, id) => onDoc(folder, id, document.activeElement ?? document.body)}
            calendarState={calOk ? undefined : <p>Der Kalender ist gerade nicht lesbar.</p>} mailState={mailOk ? undefined : <p>Die Post ist gerade nicht lesbar.</p>} tasksUnknown={world.tasksUnavailable} />
            : view === 'werkstatt' ? <Workshop planet={planet} title={title} skip={notDocs} /> : (
            <Memory planet={planet} planets={planets} skip={notDocs} onPlanet={onPlanet} onDoc={onDoc} />
          )}
        </div>
      </div>
    </div>
  );
}

const useDoc = (id: string | null) => useQuery({ queryKey: ['work-node', universeNavigationScope(), id], queryFn: () => fetchNodeDetails(id!), enabled: Boolean(id), staleTime: 30_000 });
const textOf = (n: unknown) => { const c = (n as { content?: unknown } | undefined)?.content; return typeof c === 'string' ? readable(c) : ''; };

/** Ruhiges Schreiben. Der Text bleibt auf diesem Gerät. */
function Workshop({ planet, title, skip }: { planet: DemoPlanet; title: string; skip: Set<string> }) {
  const key = `saimor_demo_werkstatt:${universeNavigationScope()}:${planet.id}`;
  const [text, setText] = useState(''), [saved, setSaved] = useState(true);
  useEffect(() => { try { setText(localStorage.getItem(key) ?? ''); } catch { /* ohne Speicher einfach leer */ } }, [key]);
  const write = (v: string) => { setText(v); try { localStorage.setItem(key, v); setSaved(true); } catch { setSaved(false); } };
  const docs = docsOf(planet, skip).slice(0, 6);
  const [busy, setBusy] = useState<string | null>(null), [miss, setMiss] = useState<string | null>(null);
  const load = async (id: string, name: string) => {
    setBusy(id); setMiss(null);
    try {
      const body = textOf(await fetchNodeDetails(id));
      if (!body) throw new Error('leer');
      write(`${text.trim() ? `${text.trimEnd()}\n\n` : ''}${body}`);
    } catch { setMiss(`„${clean(name)}“ hat keinen lesbaren Text.`); }
    setBusy(null);
  };
  return (
    <section className="droom__shop" aria-label="Werkstatt">
      <div className="droom__paper">
        <textarea value={text} onChange={(e) => write(e.target.value)} aria-label="Dein Werkstück" placeholder={`Ein Rezept, ein Angebot oder ein Gedanke für ${title} …`} />
        <small>{saved ? 'Bleibt auf diesem Gerät' : 'Konnte nicht gespeichert werden'}</small>
      </div>
      <aside>
        <h3>Vorlagen aus diesem Raum</h3>
        {docs.length ? docs.map((d) => <button key={d.id} type="button" disabled={busy !== null} onClick={() => void load(d.id, d.name)}>{d.name}</button>) : <p>Hier liegt noch kein Dokument.</p>}
        {miss ? <p role="status">{miss}</p> : null}
        <button type="button" className="droom__go" disabled={!text.trim()} onClick={() => ask(`Hilf mir bei diesem Entwurf für ${title}: ${text.slice(0, 400)}`)}>MÔRA dazuholen</button>
      </aside>
    </section>
  );
}

/** Wissen als Inseln: Jede Abteilung ist eine, ihre Dokumente liegen darauf. */
function Memory({ planet, planets, skip, onPlanet, onDoc }: { planet: DemoPlanet; planets: DemoPlanet[]; skip: Set<string>; onPlanet: (id: string) => void; onDoc: (folderId: string, docId: string, el: Element) => void }) {
  const islands = useMemo(() => planets.map((p) => ({ p, docs: docsOf(p, skip) })), [planets, skip]);
  const first = islands.find((x) => x.p.id === planet.id)?.docs[0] ?? null;
  const [picked, pick] = useState<string | null>(first?.id ?? null);
  const at = islands.find((x) => x.docs.some((d) => d.id === picked)), doc = at?.docs.find((d) => d.id === picked);
  const node = useDoc(doc?.id ?? null);
  return (
    <section className="droom__memory" aria-label="Gedächtnis">
      <div className="droom__isles">
        {islands.map(({ p, docs }) => (
          <div key={p.id} data-here={p.id === planet.id ? 'true' : undefined}>
            <h3>{clean(p.title)}</h3>
            {docs.slice(0, 3).map((d) => <button key={d.id} type="button" aria-pressed={d.id === picked} onClick={() => pick(d.id)}>{d.name}</button>)}
            {docs.length > 3 ? <small>und {docs.length - 3} weitere</small> : !docs.length ? <small>noch leer</small> : null}
          </div>
        ))}
      </div>
      {doc && at ? <article className="droom__letter">
        <small>{clean(at.p.title)}</small><h3>{doc.name}</h3>
        <p className="droom__text">{node.isLoading ? 'Wird geladen …' : textOf(node.data).slice(0, 600) || 'Keine Textvorschau.'}</p>
        <div>{at.p.id === planet.id
          ? <button type="button" className="droom__go" onClick={(e) => onDoc(doc.folder, doc.id, e.currentTarget)}>Öffnen</button>
          : <button type="button" className="droom__go" onClick={() => onPlanet(at.p.id)}>Zum Raum <ArrowRight size={14} aria-hidden /></button>}</div>
      </article> : <p className="droom__calm">Wähl ein Dokument.</p>}
    </section>
  );
}
