'use client';
import './workbench.css';
import './department-world.css';
import { useJournal } from '@/lib/os/JournalPreview';
import { forDoc, forTask } from '@/lib/universe/caseSamples';
import { CaseDesk, CasePaper } from './JournalDesk';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, FileText, Filter, Maximize2, Minimize2, Minus, X, PenLine, Plus, StickyNote } from 'lucide-react';
import { GlassOrb, glassMaterialFor, glassVariantFor } from '@/components/world/GlassOrb';
import { CrewRelicAvatar } from '@/components/world/CrewRelicAvatar';
import { planetColor } from '@/features/home/cockpit/Scene';
import type { DemoMoon, DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { stripFiktiv } from '@/lib/demo/morgenrot/stripFiktiv';
import { fetchNodeDetails } from '@/lib/api/orgClient';
import { useUpdateNode } from '@/lib/queries/useNodes';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import { mailSourceId, openOriginalMail } from '@/features/post/originalMail';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import { useDayActions } from '@/lib/lea/useDayActions';
import { extractHeadings, renderMarkdown } from '@/lib/docs/markdown';
import { shortDate } from '@/lib/lea/world';
import { DueDate } from './DueDate';
import { DemoRoom } from './DemoRoom';
import { RelatedHere } from '@/features/board/RelatedHere';
import { DeptBoard } from './DeptBoard';
import type { DeptWork, MoonWork, WorkTask } from '@/lib/universe/deptWork';
import { getDepartmentRoomContext } from '@/lib/universe/shipDepartments';
import { useMoraPresence } from '@/lib/mora/moraPresence';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { useWorkScope } from '@/lib/hooks/useIsSaimorInternal';
import { NeedsList } from '@/components/os-shell/NeedsList';
import { attentionSignals } from '@/lib/mora/localMind';
import { useMindContext } from '@/lib/mora/useMindContext';

import { byUrgency } from '@/lib/universe/deptWork';
import type { TodaySnapshot, TodayCalendarEvent } from '@/lib/api/todayClient';
import { JADE_MORA_SRC, JadeMora } from '@/components/world/JadeMora';

const ORB = 70;
/** Die Orte einer Abteilung: jeder Arbeitsbereich ein eigener Platz um die Mitte. */
const PLACES = [
  { kind: 'Zu tun', id: 'tasks', empty: 'Nichts offen' },
  { kind: 'Termine', id: 'events', empty: 'Keine Termine' },
  { kind: 'Post', id: 'mail', empty: 'Keine Post' },
  { kind: 'Dokumente', id: 'docs', empty: 'Keine Dokumente' },
] as const;
const PLACE_PREVIEW = 5;
const clean = (s: string) => stripFiktiv(s) || s;
const taskDepartment = (t: WorkTask) => (t.raw as {department_id?: string | null}).department_id;
export const kindLabel = (meta: string, name = '') => {
  const s = `${meta} ${name}`;
  if (/\.pdf\b|\bpdf\b/i.test(s)) return 'PDF';
  if (/\.docx?\b|\bdocx?\b|\bword\b/i.test(s)) return 'Word';
  if (/note/i.test(s)) return 'Notiz';
  if (/document|file|\bdoc\b/i.test(s)) return 'Dokument';
  return 'Dokument';
};
type DocNode = { id?: string; title?: string; name?: string; content?: string; type?: string; updated_at?: string; metadata?: Record<string, unknown>; folder_id?: string | null };
/** Eine Art je Dokument, gleich im Regal und im Blattkopf: Herkunft (Word/PDF) vor Typ vor Dateiname. */
export const docKind = (meta: string, name = '', node?: DocNode | null) => {
  const origin = typeof node?.metadata?.origin === 'string' ? node.metadata.origin : '';
  return kindLabel([origin, node?.type ?? '', meta].join(' '), node?.name || name);
};
/** Titel ohne angehängte Art („Wochenplan (PDF)“ + Art PDF → „Wochenplan“). */
export const docTitle = (name: string, kind: string) => name.replace(new RegExp(`\\s*\\(${kind}\\)\\s*$`, 'i'), '') || name;
/** Kopfzeile eines Dokuments: Ort · Art · Stand. Nie der Dateiname. */
export const docMetaLine = (place: string, kind: string, saved: string | null, edited: Date | null) =>
  [place, kind, saved ? `gesichert ${saved}` : edited && !Number.isNaN(edited.getTime()) ? edited.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) : null]
    .filter(Boolean).join(' · ');
const dueLabel = (t: WorkTask) => (!t.due ? '' : t.dueToday ? 'heute' : t.overdue ? `seit ${shortDate(t.due)}` : shortDate(t.due));

/** Wohin ein Objekt fliegt: Mittelpunkt des angeklickten Elements im Fenster. */
export type Origin = { x: number; y: number; r: number };
export const originOf = (el: Element | null | undefined): Origin | null => {
  if (!el) return null;
  const b = el.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: Math.max(b.width, b.height) };
};

export type RoomKind = 'werkstatt' | 'studio' | 'bar';
export type DeptMember = {
  id: string;
  name: string;
  role?: string;
  status?: 'online' | 'offline';
  isCaptain?: boolean;
};

/**
 * Die Abteilung als Arbeitsplatz:
 * - der Planet in der Mitte, seine Ordner auf dem Abteilungsdeck,
 * - Captain (Abteilungsleitung) & Crew (Mitarbeiter) sichtbar an Bord,
 * - Räume der Abteilung (Werkstatt, Studio, Bar) direkt betretbar.
 */
export function StationPlanet({
  planet, work, space, snapshot, onEvent, crew = [], colorIndex, activeMoon, surfaceOpen = false, leaving, watch, onMoon, onTask, onOpenDept, onEnter, onEnterRoom, roomMode = false, planets = [], onPlanet, onLeave,
}: {
  planet: DemoPlanet;
  work: DeptWork;
  space?: string | null;
  snapshot?: TodaySnapshot | null;
  onEvent?: (event: TodayCalendarEvent) => void;
  crew?: DeptMember[];
  colorIndex?: number;
  activeMoon: string | null;
  surfaceOpen?: boolean;
  leaving?: boolean;
  watch?: Set<string>;
  onMoon: (id: string, origin: Origin | null, docId?: string) => void;
  onTask: (id: string, origin: Origin | null) => void;
  onOpenDept?: () => void;
  /** In den Raum der Abteilung (Werkstatt): Klick auf den Planeten selbst. */
  onEnter?: () => void;
  /** Gezielt einen Raum der Abteilung betreten (Werkstatt, Studio, Bar). */
  onEnterRoom?: (kind: RoomKind) => void;
  /** Demo: Der Planet öffnet als Raum mit einem Thema (Tagesfluss, Resonanz, Versorgung, Klarheit); Sonst öffnet er mit der Arbeitsfläche. */
  roomMode?: boolean;
  planets?: DemoPlanet[];
  onPlanet?: (id: string) => void;
  onLeave?: () => void;
}) {
  const title = clean(planet.title);
  const variant = glassVariantFor(title);
  const [sectionsOpen, setSectionsOpen] = useState(true);
  const [everything, setEverything] = useState(false);
  const [query, search] = useState('');
  const [filter, select] = useState('Alle');
  const [limit, setLimit] = useState(12);
  useEffect(() => {
    if (surfaceOpen || leaving) return;
    const show = (event: Event) => {
      const phrase = (event as CustomEvent<string>).detail;
      const kind = /^(post|mails?|nachrichten)$/i.test(phrase) ? 'Post'
        : /^aufgaben$/i.test(phrase) ? 'Zu tun'
        : /^termine$/i.test(phrase) ? 'Termine'
        : /^(dokumente|dateien)$/i.test(phrase) ? 'Dokumente' : 'Alle';
      select(kind);
      search(kind === 'Alle' ? phrase : '');
      setLimit(12);
      setEverything(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.ws-day-list button, .ws-day-list [role=status]')?.focus());
    };
    window.addEventListener('saimor:department-search', show);
    return () => window.removeEventListener('saimor:department-search', show);
  }, [surfaceOpen, leaving]);
  const folders = planet.moons.filter((folder) => !folder.disabled && !folder.loadError);
  const tasks = [...work.loose.filter(t => taskDepartment(t) === planet.id),
    ...folders.flatMap(folder => (work.moons.get(folder.id)?.open ?? []).filter(t =>
      t.folderId === folder.id && (!taskDepartment(t) || taskDepartment(t) === planet.id)))].sort(byUrgency);
  const documents = folders.flatMap(folder => (work.moons.get(folder.id)?.docs ?? []).map(doc => ({folder, doc})));
  const mail = snapshot?.mail?.status === 'ok' ? snapshot.mail.items.filter(m => m.id && (m.department_id ? m.department_id === planet.id : roomMode && tasks.some(t => t.raw.source?.mail_id === m.id))) : [];
  const events = snapshot?.calendar?.status === 'ok' ? snapshot.calendar.events.filter(e => e.id && e.department_id === planet.id) : [];
  type Row = {kind: string; id: string; label: string; detail: string; open: (origin: Origin | null) => void};
  const rows: Row[] = [
    ...tasks.map((t): Row => ({kind:'Zu tun', id:t.id, label:t.title, detail:t.dueToday ? 'Heute' : t.due ? (t.overdue ? 'Überfällig · ' : '') + shortDate(t.due) : '', open:o=>onTask(t.id,o)})),
    ...events.map((e): Row => ({kind:'Termine', id:e.id, label:e.title, detail:[e.date,e.time].filter(Boolean).join(' · '), open:()=>onEvent?.(e)})),
    ...mail.map((m): Row => ({kind:'Post', id:m.id, label:m.subject || 'Ohne Betreff', detail:m.from || m.from_addr || '', open:()=>openOriginalMail(m.id,{planetId:planet.id,scopeKey:universeNavigationScope()})})),
    ...documents.map(({doc,folder}): Row => ({kind:'Dokumente',id:doc.id,label:doc.name,detail:clean(folder.title),open:o=>onMoon(folder.id,o,doc.id)})),
  ];
  const needle = query.trim().toLocaleLowerCase('de');
  const match = (str: string) => str.toLocaleLowerCase('de').includes(needle);
  const visible = rows.filter(r => (filter === 'Alle' || filter === r.kind) && match(r.label + ' ' + r.detail));
  const reset = () => {search('');select('Alle');setLimit(12)};
  const enterRoom = (k: RoomKind) => {
    if (onEnterRoom) onEnterRoom(k);
    else if (onEnter) onEnter();
  };
  const workScope = useWorkScope();
  // Dieselbe Engine wie Pult und Heute: was in dieser Abteilung gerade braucht.
  const mind = useMindContext();
  const needs = useMemo(() => attentionSignals(mind).filter((x) => x.department === planet.id).slice(0, 3), [mind, planet.id]);
  const captain = crew.find((c) => c.isCaptain) ?? null;
  const members = crew.filter((c) => c !== captain);
  const roomCtx = useMemo(() => getDepartmentRoomContext(planet.id, title, workScope), [planet.id, title, workScope]);

  // Im Abteilungs-Deck zieht sich der große Wasser-Rumpf des Docks zurück, damit Deck, Ordner und Räume frei stehen.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!leaving && !root.hasAttribute('data-os-work')) {
      root.setAttribute('data-os-work', 'deck');
    }
    return () => {
      if (root.getAttribute('data-os-work') === 'deck') {
        root.removeAttribute('data-os-work');
      }
    };
  }, [leaving, surfaceOpen]);

  return (
    <div className={`ck-open ck-open--orbit ws-station ws-world${leaving ? ' is-leaving' : ''}`} data-glass={variant} data-testid={`planet-${planet.id}`} ref={(el) => { if (el) el.inert = surfaceOpen; }} style={colorIndex !== undefined ? planetColor(colorIndex) : undefined}>
      <div className="ws-world__air" aria-hidden><i /><i /><i /><u /></div>
      <div className="ck-open__core" aria-hidden>
        <GlassOrb size={ORB} variant={variant} className="ck-opal ck-opal--true">
          <span className="ck-opal__milk" aria-hidden />
          <span className="ck-opal__iris" aria-hidden />
          <span className="ck-opal__spec" aria-hidden />
        </GlassOrb>
      </div>
      {everything && (onEnter || onEnterRoom) ? <button type="button" className="ws-enter" onClick={() => enterRoom(roomCtx.primaryRoom)} aria-label={`${title}: ${roomCtx.roomName} betreten`} data-testid="planet-enter" style={{ width: ORB, height: ORB }} /> : null}
      <div className="ws-shell" aria-hidden>
        {/* Die Innenwand dieses Planeten: eigenes Gestein in seiner Glasfarbe, mit Lichtadern (public/universe/inside). */}
        <span className="ws-shell__skin" style={{ ['--skin-day' as string]: `url(/universe/inside/${variant}-day.webp)`, ['--skin-night' as string]: `url(/universe/inside/${variant}-night.webp)` } as React.CSSProperties} />
        <i className="ws-shell__wall" /><i className="ws-shell__lat" /><i className="ws-shell__glow" />
        {glassMaterialFor(title) ? <i className="ws-shell__band" /> : null}
        <span className="ws-shell__motes">{Array.from({ length: 14 }, (_, i) => <b key={i} style={{ ['--i' as string]: i } as React.CSSProperties} />)}</span>
      </div>
      {roomMode && !everything ? <DemoRoom planet={planet} planets={planets} snapshot={snapshot} onLeave={onLeave}
        onPlanet={(id) => onPlanet?.(id)} onDoc={(folder, doc, el) => onMoon(folder, originOf(el), doc)}
        onMail={(id) => openOriginalMail(id, { planetId: planet.id, scopeKey: universeNavigationScope() })} /> :
      !everything ? <DeptBoard planet={planet} snapshot={snapshot} crew={crew} watch={watch} activeMoon={activeMoon} roomName={roomCtx.roomName}
        onRoom={onEnter || onEnterRoom ? () => enterRoom(roomCtx.primaryRoom) : undefined} onDetails={onOpenDept} onDeck={() => setEverything(true)} onMoon={onMoon} onPlace={onPlanet} /> :
      <div className="ws-deck ws-deck--core" data-testid="dept-deck">
        {/* Im Inneren des Planeten: die Wand wölbt sich rundum, die Abteilung liegt in Schichten.
            Kruste oben (Ordner als Lichtknoten), Kern in der Mitte (Name, was hier braucht),
            Mantel ringsum (Zu tun, Termine, Post, Dokumente als Kammern), Crew unten am Rand. */}
        <header className="ws-crust" aria-label={`Ordner ${title}`}>
            {sectionsOpen && planet.moons.length > 0 ? (
              <nav id="dept-folder-map" className="ws-folder-map" data-testid="department-folder-map" aria-label="Ordner dieser Abteilung">
                {planet.moons.filter(m => match(clean(m.title))).map((m) => {
                  const disabled = Boolean(m.loadError || m.disabled);
                  return <button key={m.id} type="button" data-testid={'moon-' + m.id} aria-pressed={activeMoon === m.id} disabled={disabled}
                    title={disabled ? m.hint || 'Ordner gerade nicht ladbar' : undefined}
                    onClick={(event) => onMoon(m.id, originOf(event.currentTarget))}>
                    <span className="ws-folder-map__node" data-watch={watch?.has(m.id) ? 'true' : undefined} aria-hidden />
                    <span>{clean(m.title)}</span>
                  </button>;
                })}
              </nav>
            ) : null}
            <div className="ws-deck__tools">
              {<button type="button" className="ws-back-room" onClick={() => { setEverything(false); requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-testid=dept-heading]')?.focus({ preventScroll: true })); }}>{roomMode ? 'Zurück in den Raum' : 'Zurück zur Arbeit'}</button>}
              {planet.moons.length > 0 ? <button type="button" aria-expanded={sectionsOpen} aria-controls="dept-folder-map" onClick={() => setSectionsOpen((v) => !v)}>{sectionsOpen ? 'Ordner ausblenden' : 'Ordner anzeigen'}</button> : null}
              {onOpenDept ? <button type="button" onClick={onOpenDept}>Abteilungsdetails</button> : null}
            </div>
        </header>
        <section className="ws-core" aria-label={title}>
          <svg className="ws-hud" viewBox="-100 -100 200 200" aria-hidden>
            <defs><path id={`hud-arc-${planet.id}`} d="M -86 0 A 86 86 0 0 1 86 0" /></defs>
            <circle r="96" className="ws-hud__ticks" />
            <circle r="90" className="ws-hud__ring" />
            <circle r="99" className="ws-hud__dash" />
            <circle r="90" className="ws-hud__load" pathLength={100} strokeDasharray={`${Math.min(100, needs.length * 12 + 4)} 100`} />
            <text className="ws-hud__label"><textPath href={`#hud-arc-${planet.id}`} startOffset="50%" textAnchor="middle">{`KERN · ${title.toUpperCase()} · ${needs.length} BRAUCHEN DICH`}</textPath></text>
          </svg>
          {/* MÔRA ist hier – nicht als Hologramm wie im Pult, sondern leibhaftig im Planeten. Sie weiß, wo sie steht. */}
          <button type="button" className="ws-mora" data-testid="planet-mora"
            onClick={() => { const st = useOsShellStore.getState(); st.setMoraDraft(`Was braucht mich in ${title}?`); st.setMoraOpen(true); }}
            aria-label={`MÔRA ist hier in ${title} – mit ihr sprechen`}>
            <span className="ws-mora__figure" aria-hidden><JadeMora size={40} mood={needs.length ? 'waiting' : 'idle'} /></span>
            <span className="ws-mora__say">
              <b>Ich bin hier bei dir.</b>
              <small>{needs.length ? `${needs.length === 1 ? 'Eine Sache braucht' : `${needs.length} Dinge brauchen`} dich in ${title}.` : roomMode && tasks.length ? `${tasks.length === 1 ? 'Eine Aufgabe ist' : `${tasks.length} Aufgaben sind`} offen, nichts davon eilt.` : `In ${title} ist es gerade ruhig.`}</small>
            </span>
          </button>
          <span className="ws-deck__eyebrow">Im Inneren</span>
          <div className="ws-deck__title ws-title">
            <h2 tabIndex={-1} data-testid="dept-heading">{title}</h2>
            {space && clean(space) !== title ? <small>{clean(space)}</small> : null}
          </div>
            {(onEnter || onEnterRoom) && <nav data-testid="dept-rooms">
              <button type="button" className="ws-day-room" onClick={()=>enterRoom(roomCtx.primaryRoom)} data-testid="dept-room-enter" title={roomCtx.roomSubtitle}>
                {roomCtx.roomName === title ? 'Arbeitsraum' : roomCtx.roomName} ↗
              </button>
            </nav>}
          {needs.length ? (
            <div className="ws-needs" data-testid="dept-needs">
              <h3>Brauchen dich hier</h3>
              <NeedsList signals={needs} onNavigate={(id) => useOsShellStore.getState().setActiveFeature?.(id)} />
            </div>
          ) : roomMode && tasks.length ? null : <p className="ws-core__calm">Hier ist gerade alles ruhig.</p>}
          <div className="ws-panel__bar">
            <input type="search" className="ws-day-search" placeholder="In der Abteilung suchen" aria-label="In der Abteilung suchen"
              data-clear-on-esc="1" value={query} onChange={e=>{search(e.target.value);setLimit(12)}}
              onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(query || filter!=='Alle')reset();else e.currentTarget.blur()}}}/>
          <div className="ws-day-filters" role="group" aria-label="Ansicht">
            {['Alle','Zu tun','Post','Termine','Dokumente'].map(kind=>
              <button key={kind} type="button" aria-pressed={filter === kind} onClick={()=>{select(kind);setLimit(12)}}>{kind}</button>)}
          </div>
          </div>
        </section>
        <div className="ws-day-list ws-mantle" data-filter={filter} key={JSON.stringify([needle, filter])}>
          {PLACES.filter(place => filter === 'Alle' || filter === place.kind).map(place => {
            const all = visible.filter(r => r.kind === place.kind);
            if (!all.length && (needle || !visible.length)) return null;
            const shown = filter === 'Alle' ? all.slice(0, PLACE_PREVIEW) : all.slice(0, limit);
            const unavailable = (place.kind === 'Post' && !['ok','empty'].includes(snapshot?.mail?.status ?? '')) ||
              (place.kind === 'Termine' && !['ok','empty'].includes(snapshot?.calendar?.status ?? ''));
            return <section key={place.kind} className="ws-place" data-place={place.id} data-count={all.length} aria-label={place.kind}>
              <header>
                <h3>{place.kind}</h3>
                <b>{all.length}</b>
                {filter === 'Alle' && all.length > PLACE_PREVIEW ? <button type="button" className="ws-place__more" onClick={()=>{select(place.kind);setLimit(12)}}>Alle {all.length}</button> : null}
              </header>
              <div className="ws-place__items">
                {shown.map(r=>{
                  const file = r.kind === 'Dokumente';
                  return <button key={r.kind+r.id} type="button" draggable={file} title={clean(r.label)}
                    data-file-id={file && !surfaceOpen ? r.id : undefined} disabled={r.kind==='Termine' && !onEvent}
                    data-testid={(file ? 'dept-doc-' : r.kind === 'Zu tun' ? 'task-light-' : 'dept-'+r.kind+'-')+r.id}
                    onClick={e=>r.open(originOf(e.currentTarget))}>
                    <span>{clean(r.label)}</span><small>{r.detail}</small>
                  </button>;
                })}
                {!all.length ? <p>{unavailable ? 'Quelle derzeit nicht verfügbar' : place.empty}</p> : null}
                {filter !== 'Alle' && all.length > limit ? <button type="button" onClick={()=>setLimit(n=>n+12)}>Weitere anzeigen</button> : null}
              </div>
            </section>;
          })}
          {!visible.length ? <p className="ws-day-empty" role="status" tabIndex={-1}>{needle ? 'Keine Treffer' :
            (filter === 'Post' && !['ok','empty'].includes(snapshot?.mail?.status ?? '')) ||
            (filter === 'Termine' && !['ok','empty'].includes(snapshot?.calendar?.status ?? '')) ?
            'Quelle derzeit nicht verfügbar' : 'Keine zugeordneten Einträge'}</p> : null}
        </div>
        <footer className="ws-rim">
          {crew.length > 0 ? (
            <div className="ws-crew" data-testid="dept-crew" aria-label={`Crew ${title}`}>
              {captain && match(captain.name) ? (
                <span className="ws-crew__chip ws-crew__chip--captain" data-online={captain.status === 'online' ? '1' : undefined} data-testid="dept-captain">
                  <CrewRelicAvatar id={captain.id} name={clean(captain.name)} isCaptain status={captain.status} size={24} testId={`crew-avatar-${captain.id}`} />
                  <b>{clean(captain.name)}</b>
                  {captain.role ? <small>{clean(captain.role)}</small> : null}
                </span>
              ) : null}
              {members.filter(m => match(m.name)).map((m) => (
                <span key={m.id} className="ws-crew__chip" data-online={m.status === 'online' ? '1' : undefined}>
                  <CrewRelicAvatar id={m.id} name={clean(m.name)} status={m.status} size={22} testId={`crew-avatar-${m.id}`} />
                  <span>{clean(m.name)}</span>
                  {m.role ? <small>{clean(m.role)}</small> : null}
                </span>
              ))}
            </div>
          ) : null}
        </footer>
      </div>}
    </div>
  );
}

type View = { kind: 'moon'; task?: string } | { kind: 'doc'; id: string; folio?: boolean } | { kind: 'task'; id: string };

/**
 * Nahansicht: das angeklickte Objekt kommt nach vorn und wird zur lesbaren Arbeitsfläche – im selben Raum,
 * der Himmel dahinter wird nur leiser. Keine Box über der Szene, kein Weiß.
 */
export function WorkSurface({
  planet, moon, work, task, origin, companyId, owner, colorIndex, onClose, returnLabel, initialDocId,
}: {
  planet: DemoPlanet;
  moon: DemoMoon | null;
  work: DeptWork;
  /** Direkt eine Aufgabe (Licht angeklickt). */
  task?: WorkTask | null;
  origin: Origin | null;
  companyId: string | null;
  owner: string;
  colorIndex?: number;
  returnLabel?: string;
  initialDocId?: string;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>(() => {
    if (task) return {kind:'task', id:task.id};
    if (moon && initialDocId && work.moons.get(moon.id)?.docs.some(d=>d.id===initialDocId)) return {kind:'doc', id:initialDocId};
    return {kind:'moon'};
  });
  const [fromStation, setFromStation] = useState(view.kind === 'doc');
  const [phase, setPhase] = useState<'from' | 'in' | 'out'>('from');
  const ref = useRef<HTMLElement>(null);
  const item = forTask(task?.id);
  const trial = useJournal(item);
  const [details, setDetails] = useState(false);
  const related = trial && companyId === 'company-local-demo' && item && planet.id === item.planet;
  const journalView = related && !details && view.kind === 'task' ? trial : null;
  const flushDoc = useRef<(() => void) | null>(null);
  const [vars, setVars] = useState<React.CSSProperties>({});
  const [minimized, minimize] = useState<Extract<View, {kind: 'doc'}> | null>(null);
  const doc = view.kind === 'doc' ? view : minimized;
  const paper = forDoc(doc?.id);
  const paperTrial = useJournal(paper);
  const openDoc = (id: string) => {
    if (minimized && minimized.id !== id) flushDoc.current?.();
    setView(minimized?.id === id ? minimized : {kind: 'doc', id});
    minimize(null);
  };
  const drag = useRef<{x: number; y: number; rect: DOMRect} | null>(null);
  useLayoutEffect(() => {
    const reset = () => ref.current?.style.removeProperty('translate');
    reset();
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, [view]);
  const x = journalView?.desk.x, y = journalView?.desk.y;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || x === undefined || y === undefined) {el?.style.removeProperty('translate');return;}
    const place = () => {
      const room = Math.max(0, (window.innerWidth-el.offsetWidth)/2-6);
      const top = Math.max(46, Math.min(window.innerHeight-el.offsetHeight-70, el.offsetTop + y));
      el.style.translate = (Math.max(-room,Math.min(room,x)) - el.offsetWidth/2) + 'px ' + (top - el.offsetTop) + 'px';
    };
    place();
    window.addEventListener('resize',place);
    return () => window.removeEventListener('resize',place);
  }, [x,y,view]);
  const returnDoc = useRef<string | null>(null);
  const closeTimer = useRef<number | null>(null);
  useEffect(() => () => { if (closeTimer.current !== null) window.clearTimeout(closeTimer.current); }, []);

  useLayoutEffect(() => {
    if (view.kind === 'doc') {
      ref.current?.focus({ preventScroll: true });
    } else if (returnDoc.current) {
      const match = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('[data-file-id]') ?? [])
        .find((button) => button.dataset.fileId === returnDoc.current);
      (match ?? ref.current)?.focus({ preventScroll: true });
      returnDoc.current = null;
    }
  }, [view.kind]);

  // Anflug vom Objekt: Layout-Box ohne Transform, sonst landet der Startpunkt falsch.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const top = parseFloat(getComputedStyle(el).top) || 0;
    const left = (window.innerWidth - width) / 2;
    const cx = left + width / 2;
    const cy = top + height / 2;
    const o = origin ?? { x: cx, y: cy, r: 80 };
    const k = (n: number) => Math.max(0.04, Math.min(0.5, o.r / Math.max(1, n))).toFixed(3);
    setVars({
      ['--fx' as string]: `${Math.round(o.x - cx)}px`,
      ['--fy' as string]: `${Math.round(o.y - cy)}px`,
      ['--fkx' as string]: k(width),
      ['--fky' as string]: k(height),
    });
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setPhase('in')));
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // A resumed editor may have restored its selection during the entry transition.
    if (phase === 'in' && !ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
  }, [phase]);

  const size = view.kind === 'task' ? 'task' : view.kind === 'doc' && view.folio ? 'folio' : 'full';

  // MÔRA: außerhalb der Lesefläche parkieren (nie über Plane/Topbar/Dock). Ohne Dock-Dateien.
  const [rest, setRest] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      if (phase !== 'in') return;
      const hull = document.querySelector('.bridge__hull')?.getBoundingClientRect()
        ?? document.querySelector('.bridge')?.getBoundingClientRect();
      const surfaceEl = document.querySelector('.ws-surface') as HTMLElement | null;
      // getBoundingClientRect während Anflug ist transformiert – Layout-Box nutzen.
      let surface: DOMRect | null = null;
      if (surfaceEl) {
        const r = surfaceEl.getBoundingClientRect();
        const transformed = surfaceEl.getAttribute('data-phase') !== 'in';
        if (transformed) {
          const top = parseFloat(getComputedStyle(surfaceEl).top) || r.top;
          const bottomClear = parseFloat(surfaceEl.style.getPropertyValue('--ws-bottom')) || 0;
          const width = surfaceEl.offsetWidth;
          const left = (window.innerWidth - width) / 2;
          // Aufgabe und Liste sind so hoch wie ihr Inhalt; Dokumente reichen bis zur Leiste.
          const height = size === 'task' || view.kind === 'moon' ? surfaceEl.offsetHeight : Math.max(0, window.innerHeight - top - bottomClear);
          surface = { left, top, right: left + width, bottom: top + height, width, height, x: left, y: top, toJSON() {} } as DOMRect;
        } else {
          surface = r;
        }
      }
      if (!hull || hull.top < 200) { setRest(null); return; }
      const work = size === 'folio' || size === 'task' || size === 'full';
      // Visuelle Halbachse der fliegenden Figur (~scale .7 × zoom .72 × ~150px) + Luft
      const half = work ? 56 : 60; // Mitte + visuelle Halbbreite der scale-.7-Figur
      const topbar = document.querySelector('.ck-top')?.getBoundingClientRect();
      const topRight = document.querySelector('.ck-top__r')?.getBoundingClientRect();
      const topClear = Math.max(topbar?.bottom ?? 52, topRight?.bottom ?? 0) + half + 10;
      const bottomClear = hull.top - half - 16;
      const edgeR = window.innerWidth - half - 12;
      const edgeL = half + 12;
      let x: number;
      let y: number;
      if (surface) {
        const rightGap = window.innerWidth - surface.right;
        const leftGap = surface.left;
        const need = half * 2 + 12;
        if (rightGap >= need) {
          x = Math.min(edgeR, surface.right + half + 28);
          y = Math.min(Math.max((surface.top + surface.bottom) / 2, topClear), bottomClear);
        } else if (leftGap >= need) {
          x = Math.max(edgeL, surface.left - half - 28);
          y = Math.min(Math.max((surface.top + surface.bottom) / 2, topClear), bottomClear);
        } else {
          // Kein Seitenraum: über der Plane, rechts – Figur darf die Fläche nicht schneiden.
          x = edgeR;
          const above = surface.top - half - 14;
          y = above >= topClear ? above : topClear;
        }
        // Harte Kollisionsprüfung – solange Überlapper, nach oben/außen schieben.
        const hits = () => (
          x + half > surface.left + 1 && x - half < surface.right - 1 &&
          y + half > surface.top + 1 && y - half < surface.bottom - 1
        );
        if (hits()) {
          x = edgeR;
          y = Math.max(topClear, surface.top - half - 14);
        }
        if (hits()) {
          x = edgeL;
          y = Math.max(topClear, surface.top - half - 14);
        }
        if (hits()) {
          // Kein freier Himmel: Figur bleibt ruhig im Dock (nicht über der Lesefläche).
          setRest(null);
          useMoraPresence.getState().goHome();
          return;
        }
      } else {
        x = edgeR;
        y = Math.min(Math.max((topClear + bottomClear) / 2, topClear), bottomClear);
      }
      setRest({ x: Math.round(Math.min(edgeR, Math.max(edgeL, x))), y: Math.round(y) });
    };
    const raf = requestAnimationFrame(() => place());
    const raf2 = requestAnimationFrame(() => {
      requestAnimationFrame(() => { place(); });
    });
    window.addEventListener('resize', place);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => place()) : null;
    const surf = document.querySelector('.ws-surface');
    if (surf && ro) ro.observe(surf);
    const t = window.setTimeout(place, 50);
    const t2 = window.setTimeout(place, 320);
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(raf2); window.clearTimeout(t); window.clearTimeout(t2); window.removeEventListener('resize', place); ro?.disconnect(); };
  }, [view, size, phase]);

  useLayoutEffect(() => {
    if (!rest) {
      useMoraPresence.getState().goHome();
      return;
    }
    // Dock-Flug neu anstoßen: kurz home, dann Anker (sonst bleibt alter Versatz hängen).
    useMoraPresence.getState().goHome();
    const id = window.setTimeout(() => {
      useMoraPresence.getState().goTo('[data-mora-anchor="work"]', 'work');
    }, 40);
    return () => window.clearTimeout(id);
  }, [rest]);

  const close = useCallback(() => {
    if (closeTimer.current !== null) return;
    flushDoc.current?.();
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { onClose(); return; }
    setPhase('out');
    closeTimer.current = window.setTimeout(onClose, 320);
  }, [onClose]);
  const leaveDoc = (id: string) => {
    setFromStation(false);
    returnDoc.current = id;
    setView(task ? {kind: 'task', id: task.id} : {kind: 'moon'});
  };
  const back = useCallback(() => {
    if (view.kind === 'doc' && view.folio) { flushDoc.current?.(); setView({ kind: 'doc', id: view.id }); return; }
    if (view.kind === 'doc' && fromStation) { close(); return; }
    if (view.kind === 'doc') { flushDoc.current?.(); returnDoc.current = view.id; setView(task ? { kind: 'task', id: task.id } : { kind: 'moon' }); return; }
    if (view.kind === 'moon' && view.task) { setView({ kind: 'moon' }); return; }
    if (related && details) {setDetails(false);return;}
    close();
  }, [view, close, task, related, details, fromStation]);

  // Esc: eine Ebene zurück. Capture, damit das Universe nicht gleichzeitig hinausfliegt.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[data-ws-pop], [data-pane-id]:not([hidden]), .bridge-windows__list, .thing-sheet, .nwatch') || useOsShellStore.getState().moraOpen) return; // offener Datumswähler schließt zuerst sich selbst
      const t = e.target as HTMLElement | null;
      if (t && t.tagName === 'INPUT' && (t as HTMLInputElement).value && t.dataset.clearOnEsc) return;
      e.preventDefault();
      back();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [back]);

  const mw: MoonWork | undefined = moon ? work.moons.get(moon.id) : undefined;
  const allTasks = useMemo(() => {
    const list: WorkTask[] = [...work.loose];
    work.moons.forEach((w) => list.push(...w.open, ...w.done));
    return list;
  }, [work]);
  const current = view.kind === 'task' ? allTasks.find((t) => t.id === view.id) ?? (task?.id === view.id ? task : null) : null;
  const folderOf = (t: WorkTask | null) => (t?.folderId ? planet.moons.find((m) => m.id === t.folderId) ?? null : null);
  // Lesefläche: Unterkante immer über Hull-Oberkante (getBoundingClientRect + ResizeObserver), 16px Luft.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => {
      const work = document.documentElement.hasAttribute('data-os-work');
      const topbar = work ? null : document.querySelector('.ck-top')?.getBoundingClientRect();
      const topRight = work ? null : document.querySelector('.ck-top__r')?.getBoundingClientRect();
      const topEdge = work ? 64 : Math.max(topbar?.bottom ?? 0, topRight?.bottom ?? 0, 48) + 8;
      // Plane deckt Dock-Chrome (z-index 70): Unterkante knapp über Icon-Leiste → max. Lesehöhe.
      const pill = document.querySelector('.bridge__pill')?.getBoundingClientRect();
      const hull = document.querySelector('.bridge__hull')?.getBoundingClientRect()
        ?? document.querySelector('.bridge')?.getBoundingClientRect();
      // Nur Icon-Leiste als Boden – Status-Chips liegen auf gleicher Höhe, Status-Box ist höher.
      const floor = pill?.top ?? (hull && hull.top > 120 ? hull.top + 260 : window.innerHeight - 88);
      const gap = 8;
      const bottomClear = Math.max(72, Math.round(window.innerHeight - floor + gap));
      el.style.setProperty('--ws-top', `${Math.round(size === 'task' ? topEdge + 4 : topEdge)}px`);
      el.style.setProperty('--ws-bottom', `${bottomClear}px`);
    };
    apply();
    const raf = requestAnimationFrame(apply);
    window.addEventListener('resize', apply);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    const hullEl = document.querySelector('.bridge__hull') ?? document.querySelector('.bridge');
    const pillEl = document.querySelector('.bridge__pill');
    if (hullEl && ro) ro.observe(hullEl);
    if (pillEl && ro) ro.observe(pillEl);
    ro?.observe(el);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', apply); ro?.disconnect(); };
  }, [size, phase]);


  // Dock-Kollaps erst nach der Landung, Rückfahrt setzt ihn zu Beginn von „out“ wieder frei.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (phase === 'in') root.setAttribute('data-os-work', size);
    else root.removeAttribute('data-os-work');
    return () => { root.removeAttribute('data-os-work'); };
  }, [size, phase]);

  return (
    <section
      ref={ref}
      tabIndex={-1}
      className={`ws-surface ws-surface--${size}`}
      lang="de"
      data-phase={phase}
      data-testid="work-surface"
      data-view={view.kind}
      data-journal={journalView ? 'yes' : undefined}
      onPointerDown={event => {
        const node = event.target as HTMLElement;
        if (event.button !== 0 || size === 'folio' || !node.closest('.ws-head') || node.closest('input,button')) return;
        const el = event.currentTarget;
        el.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, rect: el.getBoundingClientRect() };
      }}
      onPointerMove={event => {
        if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const { rect, x, y } = drag.current;
        const left = Math.max(6, Math.min(window.innerWidth - rect.width - 6, rect.left + event.clientX - x));
        const top = Math.max(46, Math.min(window.innerHeight - rect.height - 70, rect.top + event.clientY - y));
        const el = event.currentTarget;
        el.style.translate = (left - el.offsetLeft) + 'px ' + (top - el.offsetTop) + 'px';
      }}
      onLostPointerCapture={event => {
        if (drag.current && journalView) {
          const el = event.currentTarget;
          const r = el.getBoundingClientRect();
          journalView.change({x:r.left-(window.innerWidth-r.width)/2,y:r.top-el.offsetTop});
        }
        drag.current = null;
      }}
      aria-label={view.kind === 'task' ? current?.title : clean(moon?.title ?? planet.title)}
      style={{ ...vars, ...(colorIndex !== undefined ? planetColor(colorIndex) : {}) }}
    >
      <span className="ws-face" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ws-face__glass" src={`/universe/glass/${glassVariantFor(clean(planet.title))}.png`} alt="" draggable={false} />
        <i className="ws-face__shade" />
      </span>
      <span className="ws-morph" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ws-morph__glass" src={`/universe/glass/${glassVariantFor(clean(planet.title))}.png`} alt="" draggable={false} />
      </span>
      {rest ? createPortal(<span key={`${rest.x},${rest.y}`} className="mora-anchor mora-anchor--rest" data-mora-anchor="work" style={{ left: rest.x, top: rest.y }} aria-hidden />, document.body) : null}
      {moon && !task ? (
        <div className="ws-retained-moon" hidden={view.kind !== 'moon'}>
        <MoonDesk planet={planet} moon={moon} w={mw} companyId={companyId} owner={owner} expanded={view.kind === 'moon' ? view.task ?? null : null}
          onBack={close} onDoc={openDoc} onTask={(id) => setView(view.kind === 'moon' && view.task === id ? { kind: 'moon' } : { kind: 'moon', task: id })} />
        </div>
      ) : null}
      {doc && moon ? (
        <div className="ws-retained-doc" hidden={view.kind !== 'doc'}>
          {paperTrial && paper ? <>
            <Head onBack={back} backLabel={fromStation ? clean(planet.title) : task ? 'Aufgabe' : clean(moon.title)} actions={<>
              <button type="button" className="ws-back" aria-label="Dokument minimieren" onClick={()=>{minimize(doc);leaveDoc(doc.id);}}><Minus size={17}/></button>
              <button type="button" className="ws-back" aria-label={doc.folio?'Normalgröße':'Dokument maximieren'} onClick={()=>setView({...doc,folio:!doc.folio})}><Maximize2 size={17}/></button>
              <button type="button" className="ws-back" aria-label="Dokument schließen" onClick={()=>fromStation ? close() : leaveDoc(doc.id)}><X size={17}/></button>
            </>}>{paper.paper} · Entwurf in diesem Tab</Head>
            <div className="journal-paper"><CasePaper trial={paperTrial}/></div>
          </> : <DocDesk key={doc.id} backLabel={fromStation ? clean(planet.title) : task ? "Aufgabe" : undefined} id={doc.id} moon={moon} name={mw?.docs.find(d => d.id === doc.id)?.name ?? ''} folio={Boolean(doc.folio)}
            onBack={back} onFolio={() => setView({ ...doc, folio: !doc.folio })} flushRef={flushDoc}
            onMinimize={() => { minimize(doc); leaveDoc(doc.id); }}
            onClose={() => { if (fromStation) close(); else { flushDoc.current?.(); leaveDoc(doc.id); } }} />}
        </div>
      ) : null}
      {journalView && current ? (
        <CaseDesk trial={journalView} task={current} ready={phase==='in'} onBack={back}
          back={returnLabel ?? clean(planet.title)} onDetails={() => setDetails(true)}/>
      ) : view.kind === 'task' && current ? (
        <TaskDesk
          task={current}
          planet={planet}
          folder={folderOf(current)}
          docs={(current.folderId ? work.moons.get(current.folderId)?.docs : undefined) ?? []}
          owner={current.assignee ?? 'Nicht zugewiesen'}
          companyId={companyId}
          onBack={back}
          backLabel={related ? "Angebot" : returnLabel ?? clean(planet.title)}
          onOpenDoc={moon ? openDoc : undefined}
        />
      ) : null}
      {phase === 'in' ? (
        <WorkBar
          kind={view.kind === 'task' ? 'task' : view.kind === 'doc' ? paperTrial && paper ? 'offer' : 'doc' : 'list'}
          task={current}
          owner={owner}
          companyId={companyId}
          folders={planet.moons}
          restore={minimized ? { name: mw?.docs.find(d => d.id === minimized.id)?.name ?? 'Dokument', run: () => openDoc(minimized.id) } : undefined}
        />
      ) : null}
    </section>
  );
}


function WorkBar({ kind, task, companyId, folders, restore }: {
  restore?: { name: string; run: () => void };
  kind: 'task' | 'list' | 'doc' | 'offer';
  task?: WorkTask | null;
  owner: string;
  companyId: string | null;
  folders: DemoMoon[];
}) {
  const { assignFolder } = useDayActions(companyId);
  const [more, setMore] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [moveError, setMoveError] = useState(false);
  const askMora = () => useOsShellStore.getState().setMoraOpen(true);
  const actions = kind === 'task' ? [
    ...(folders.length > 1 ? [{ id: 'move', label: 'Verschieben', run: () => { setMoveError(false); setMore(!more); } }] : []),
  ] : kind === 'list' ? [
    { id: 'new', label: 'Neuer Eintrag', Icon: Plus, run: () => document.querySelector<HTMLInputElement>('[data-testid="work-new-title"]')?.focus() },
    { id: 'filter', label: urgent ? 'Alle Aufgaben' : 'Bis heute', Icon: Filter, run: () => {
      const el = document.querySelector<HTMLElement>('.ws-surface');
      if (!el) return;
      el.dataset.filter = urgent ? '' : 'open';
      setUrgent(!urgent);
    } },
  ] : kind === 'offer' ? [
    { id: 'edit', label: 'Bearbeiten', run: () => document.getElementById('journal-scope')?.focus() },
  ] : [
    { id: 'edit', label: 'Bearbeiten', run: () => document.querySelector<HTMLButtonElement>('[data-testid="work-doc-edit"]')?.click() },
  ];
  return createPortal(
    <div className="ws-workbar" role="toolbar" aria-label="Aktionen zur offenen Fläche" data-testid="work-bar">
      <button type="button" className="ws-workbar__mora" onClick={askMora} aria-label="MÔRA öffnen" data-testid="work-bar-mora">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={JADE_MORA_SRC} alt="" width={26} height={26} draggable={false} />
        <span>MÔRA</span>
      </button>
      <span className="ws-workbar__group">
        {restore && <button className="ws-workbar__btn ws-restore" type="button" onClick={restore.run} data-testid="work-doc-restore" title={restore.name} aria-label={'Dokument wiederherstellen: ' + restore.name}><FileText size={16}/> <span>{restore.name}</span></button>}
        <button type="button" className="ws-workbar__btn" data-testid="work-bar-calendar" onClick={() => openLegacyApp('calendar', { date: task?.due ?? undefined })}>Kalender</button>
        {actions.map((a) => (
          <button key={a.id} type="button" className="ws-workbar__btn" data-testid={`work-bar-${a.id}`} onClick={a.run}>{'Icon' in a && a.Icon ? <a.Icon size={15} strokeWidth={1.75} /> : null}{a.label}</button>
        ))}
      </span>
      {more && kind === 'task' && task && folders.length ? (
        <div className="ws-workbar__menu" role="group" aria-label="Zielordner">
          {moveError && <p role="alert">Verschieben nicht bestätigt.</p>}
          {folders.map((f) => (
            <button key={f.id} type="button" disabled={task.folderId === f.id} onClick={async () => {
              const ok = await assignFolder(task.raw, f.id);
              setMoveError(!ok); if (ok) setMore(false);
            }}>{clean(f.title)}</button>
          ))}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}

function Head({ onBack, backLabel, children, actions }: { onBack: () => void; backLabel: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="ws-head" data-actions={actions ? '1' : undefined}>
      <button type="button" className="ws-back" onClick={onBack} aria-label={`Zurück zu ${backLabel}`} data-testid="work-back"><ArrowLeft size={17} /></button>
      <div className="ws-head__t">{children}</div>
      {actions ? <div className="ws-head__act">{actions}</div> : null}
    </header>
  );
}

function TaskList({ open, done, expanded, owner, companyId, onToggle, onOpen }: {
  open: WorkTask[]; done: WorkTask[]; expanded: string | null; owner: string; companyId: string | null;
  onToggle: (t: WorkTask) => void; onOpen: (id: string) => void;
}) {
  const overdue = open.filter((t) => t.overdue);
  const today = open.filter((t) => !t.overdue && t.dueToday);
  const later = open.filter((t) => !t.overdue && !t.dueToday);
  const groups: { key: string; label: string; items: WorkTask[] }[] = [
    { key: 'overdue', label: 'Überfällig', items: overdue },
    { key: 'today', label: 'Heute', items: today },
    { key: 'later', label: 'Später', items: later },
  ].filter((g) => g.items.length);
  const flat = groups.flatMap((g) => g.items);
  const [focus, setFocus] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const openKey = open.map((t) => t.id).join('|');
  useEffect(() => { setFocus(0); }, [openKey]);
  const onKey = (e: React.KeyboardEvent) => {
    if (!flat.length || e.target !== e.currentTarget) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocus((i) => Math.min(flat.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFocus((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); onOpen(flat[focus]?.id); }
    else if (e.key === ' ') { e.preventDefault(); const t = flat[focus]; if (t) onToggle(t); }
  };
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${focus}"]`) as HTMLElement | null;
    if (el && document.activeElement === listRef.current) {
      const group = el.closest('details'); if (group) group.open = true;
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [focus]);
  const row = (t: WorkTask, idx: number, doneRow = false) => (
    <div key={t.id} className="ws-row ws-row--task" data-overdue={t.overdue ? '1' : undefined} data-done={doneRow ? '1' : undefined} data-focus={focus === idx && !doneRow ? '1' : undefined} data-idx={doneRow ? undefined : idx} data-testid={`work-task-${t.id}`}>
      <button type="button" className="ws-check" aria-pressed={doneRow} aria-label={doneRow ? `${t.title} wieder öffnen` : `${t.title} erledigen`} onClick={() => onToggle(t)} data-testid={`work-check-${t.id}`}>{doneRow ? <Check size={13} strokeWidth={2.6} /> : null}</button>
      <button type="button" className="ws-row__t" aria-expanded={expanded === t.id} onClick={() => onOpen(t.id)}>{t.title}</button>
      {t.assignee ? <span className="ws-who">{t.assignee}</span> : null}
      {t.due ? <span className="ws-due">{dueLabel(t)}</span> : null}
      {expanded === t.id ? <div className="ws-row__more" ref={(el) => el?.scrollIntoView({ block: 'nearest', behavior: 'auto' })}><TaskFacts task={t} owner={t.assignee ?? 'Nicht zugewiesen'} companyId={companyId} compact /></div> : null}
    </div>
  );
  let idx = 0;
  return (
    <div className="ws-list ws-list--tasks" ref={listRef} tabIndex={0} role="group" aria-label="Aufgaben" onKeyDown={onKey} data-testid="work-task-list">
      {groups.map((g) => g.key === 'later' ? (
        <details key={g.key} className="ws-group" data-group={g.key}>
          <summary className="ws-group__label">{g.label} <span>{g.items.length}</span></summary>
          {g.items.map((t) => { const i = idx++; return row(t, i); })}
        </details>
      ) : (
        <div key={g.key} className="ws-group" data-group={g.key}>
          <p className="ws-group__label">{g.label} <span>{g.items.length}</span></p>
          {g.items.map((t) => { const i = idx++; return row(t, i); })}
        </div>
      ))}
      {done.length ? (
        <details className="ws-group" data-group="done" open={done.some((t) => expanded === t.id) || undefined}>
          <summary>{done.length === 1 ? '1 erledigt' : `${done.length} erledigt`}</summary>
          {done.map((t) => row(t, -1, true))}
        </details>
      ) : null}
    </div>
  );
}

function MoonDesk({ planet, moon, w, companyId, owner, expanded, onBack, onDoc, onTask }: {
  planet: DemoPlanet; moon: DemoMoon; w?: MoonWork; companyId: string | null; owner: string; expanded: string | null;
  onBack: () => void; onDoc: (id: string) => void; onTask: (id: string) => void;
}) {
  const { setDone, addTask } = useDayActions(companyId);
  // Gerade abgehakte bleiben durchgestrichen stehen (zurücknehmbar), bis die Fläche schließt.
  const [error,setError] = useState('');
  const [showFileMap, setShowFileMap] = useState(false);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const docs = w?.docs ?? [];
  const [resolvedKinds, setResolvedKinds] = useState<Record<string,string>>({});
  const noteKind = useCallback((id: string, kind: string) => {
    setResolvedKinds(old => old[id] === kind ? old : {...old, [id]:kind});
  }, []);
  const kindOf = (doc: {id:string; name:string; meta:string}) => resolvedKinds[doc.id] ?? docKind(doc.meta,doc.name);
  const [fileSearch, setFileSearch] = useState('');
  const [fileKind, setFileKind] = useState('');
  const [listPageRequested, setListPage] = useState(0);
  const [orbitPage, setOrbitPage] = useState(0);
  const filterNeedle = fileSearch.trim().toLocaleLowerCase('de');
  const fileKinds = [...new Set(docs.map(kindOf))];
  const selectedKind = fileKinds.some(kind => kind === fileKind) ? fileKind : '';
  const visibleDocs = docs.filter((doc) => (!filterNeedle || clean(doc.name).toLocaleLowerCase('de').includes(filterNeedle)) &&
    (!selectedKind || kindOf(doc) === selectedKind));
  const listPages = Math.ceil(visibleDocs.length / 12);
  const listPage = Math.max(0, Math.min(listPageRequested, listPages - 1));
  const resetList = () => { setListPage(0); setOrbitPage(0); };

  const open = w?.open ?? [];
  const done = w?.done ?? [];
  const toggle = async (t: WorkTask) => {
    setError(await setDone(t.raw, !t.done) ? '' : 'Änderung nicht gespeichert.');
  };
  const create = async () => {
    const v = title.trim();
    if (!v || busy) return;
    setBusy(true);
    const ok = await addTask(v, moon.id, due || null);
    setBusy(false);
    setError(ok ? '' : 'Aufgabe nicht gespeichert. Dein Entwurf ist noch hier.');
    if (ok) { setTitle(''); setDue(''); }
  };
  return (
    <>
      <Head onBack={onBack} backLabel={clean(planet.title)}>
        <h2>{clean(moon.title)}</h2>
        <p>{clean(planet.title)}{w?.overdue ? <em> · {w.overdue} überfällig</em> : null}</p>
      </Head>
      <div className="ws-desk">
        <div className="ws-col ws-col--tasks" data-testid="work-tasks">
          <h3>Aufgaben <span>{open.length}</span></h3>
          <TaskList
            open={open}
            done={done}
            expanded={expanded}
            owner={owner}
            companyId={companyId}
            onToggle={(task) => void toggle(task)}
            onOpen={onTask}
          />
          <form className="ws-new" onSubmit={(e) => { e.preventDefault(); void create(); }}>
            <span className="ws-check ws-check--ghost" aria-hidden />
            <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && title) { e.preventDefault(); setTitle(''); } }} placeholder="Neuer Eintrag" aria-label="Neuer Eintrag" data-clear-on-esc="1" data-testid="work-new-title" />
            <DueDate value={due || null} onChange={(v) => setDue(v ?? '')} clearable testId="work-new-due" />
            <button type="submit" className="ws-action" disabled={busy || !title.trim()} aria-label="Aufgabe anlegen"><Plus size={18}/></button>
          </form>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="ws-col ws-col--docs" data-testid="work-docs">
          <h3>Dokumente <span>{docs.length}</span></h3>
          {docs.length > 0 ? (
            <div className="ws-file-tools">
              <input aria-label="Datei in diesem Ordner finden" placeholder="Datei finden" data-clear-on-esc="1" value={fileSearch}
                onChange={(event) => { setFileSearch(event.currentTarget.value); resetList(); }}
                onKeyDown={(event) => { if (event.key === 'Escape' && fileSearch) { event.preventDefault(); setFileSearch(''); resetList(); } }} />
              {fileKinds.length > 1 ? <select aria-label="Dateityp filtern" value={selectedKind} onChange={(event) => { setFileKind(event.currentTarget.value); resetList(); }}>
                <option value="">Alle Dateitypen</option>
                {fileKinds.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
              </select> : null}
              <button type="button" className="ws-map-switch" aria-pressed={showFileMap} onClick={() => setShowFileMap((v) => !v)}>{showFileMap ? 'Zur Dateiliste' : 'Dateien im Orbit ansehen'}</button>
              {(filterNeedle || selectedKind) && visibleDocs.length > 0 ? <small role="status">{visibleDocs.length} von {docs.length} Dateien</small> : null}
            </div>
          ) : null}
          {docs.length === 0 ? <p className="ws-file-empty">Keine Dokumente im Ordner</p> :
            visibleDocs.length === 0 ? <div className="ws-file-empty"><p role="status">Keine passende Datei</p>
              <button className="ws-map-switch" type="button" onClick={() => { setFileSearch(''); setFileKind(''); resetList(); }}>Filter zurücksetzen</button>
            </div> : showFileMap ? (
              <FolderFileOrbit key={JSON.stringify([filterNeedle, fileKind])} folder={clean(moon.title)} docs={visibleDocs} onOpen={onDoc} sharedFilter pageIndex={orbitPage} onPage={setOrbitPage} />
            ) : (
              <>
                <div className="ws-list">{visibleDocs.slice(listPage * 12, (listPage + 1) * 12).map((d) => <ShelfDoc noteKind={noteKind} key={d.id} doc={d} onOpen={onDoc} />)}</div>
                {listPages > 1 && <div className="ws-file-map__pager">
                  <button type="button" disabled={listPage === 0} onClick={() => setListPage(listPage - 1)}>Vorherige Dateien</button>
                  <span aria-live="polite">{listPage + 1} / {listPages}</span>
                  <button type="button" disabled={listPage >= listPages - 1} onClick={() => setListPage(listPage + 1)}>Weitere Dateien</button>
                </div>}
              </>
            )}
        </div>
      </div>
    </>
  );
}

/** Nur die vorhandene Ordnerzuordnung, keine zusätzlichen Zugriffe oder behaupteten Verknüpfungen. */
export function FolderFileOrbit({ folder, docs, onOpen, sharedFilter, pageIndex, onPage }: { folder: string; docs: { id: string; name: string }[]; onOpen: (id: string) => void; sharedFilter?: boolean; pageIndex?: number; onPage?: (page: number) => void }) {
  const pageSize = 4;
  const [localPage, setLocalPage] = useState(0);
  const requested = pageIndex ?? localPage;
  const setRequested = onPage ?? setLocalPage;
  const [search, setSearch] = useState('');
  const needle = search.trim().toLocaleLowerCase('de');
  const results = needle ? docs.filter((doc) => clean(doc.name).toLocaleLowerCase('de').includes(needle)) : docs;
  const pages = Math.ceil(results.length / pageSize);
  const page = Math.max(0, Math.min(requested, pages - 1));
  return (
    <div className="ws-file-map" aria-label={'Dateien in ' + folder}>
      {!sharedFilter && docs.length > pageSize ? (
        <input aria-label="Datei in diesem Ordner finden" placeholder="Datei finden" data-clear-on-esc="1" value={search}
          onKeyDown={(event) => { if (event.key === 'Escape' && search) { event.preventDefault(); setSearch(''); setRequested(0); } }}
          onChange={(event) => { setSearch(event.currentTarget.value); setRequested(0); }} />
      ) : null}
      {!pages ? <p role="status">Keine passende Datei</p> : null}
      <div className="ws-file-map__sky">
        <span className="ws-file-map__center" title={folder}>{folder}</span>
        {results.slice(page * pageSize, (page + 1) * pageSize).map((doc, index) => (
          <button type="button" key={doc.id} data-slot={index} draggable data-file-id={doc.id} data-testid={'orbit-doc-' + doc.id} onClick={() => onOpen(doc.id)} title={clean(doc.name)}>
            <span className="ws-file-map__node" aria-hidden><FileText size={13} /></span>
            <span>{clean(doc.name)}</span>
          </button>
        ))}
      </div>
      {pages > 1 ? <div className="ws-file-map__pager">
        <button type="button" disabled={page === 0} onClick={() => setRequested(page - 1)}>Zurück</button>
        <span aria-live="polite">{page + 1} / {pages}</span>
        <button type="button" disabled={page === pages - 1} onClick={() => setRequested(page + 1)}>Weiter</button>
      </div> : null}
    </div>
  );
}

/** Ein Dokument im Regal: Titel bis zwei Zeilen (Silbentrennung), Art als eigene leise Zeile darunter. */
async function readWorkNode(id: string) {
  const node = await fetchNodeDetails(id);
  if (!node || (node.id && node.id !== id)) throw new Error('Das Dokument ist nicht verfügbar.');
  return node;
}

function ShelfDoc({ doc, onOpen, noteKind }: { noteKind: (id:string, kind:string) => void; doc: { id: string; name: string; meta: string }; onOpen: (id: string) => void }) {
  const q = useQuery({ queryKey: ['work-node', universeNavigationScope(), doc.id], queryFn: () => readWorkNode(doc.id), staleTime: 30_000 });
  const kind = docKind(doc.meta, doc.name, q.data as DocNode | undefined);
  useEffect(() => { if (q.data) noteKind(doc.id, kind); }, [doc.id,kind,noteKind,q.data]);
  const title = docTitle(clean(doc.name), kind);
  return (
    <button type="button" className="ws-row ws-row--doc" onClick={() => onOpen(doc.id)} data-testid={`work-doc-${doc.id}`} draggable data-file-id={doc.id} title={title}>
      {kind === 'Notiz' ? <StickyNote size={15} aria-hidden /> : <FileText size={15} aria-hidden />}
      <span className="ws-shelf__txt">
        <b>{title}</b>
        <small data-testid={`work-doc-kind-${doc.id}`}>{kind}</small>
      </span>
    </button>
  );
}

function isPdfDoc(name: string, type?: string | null) {
  const n = (name || '').toLowerCase();
  const ty = (type || '').toLowerCase();
  return ty === 'pdf' || n.endsWith('.pdf');
}

function DocDesk({ id, moon, name, folio, onBack, onFolio, flushRef, backLabel, onMinimize, onClose }: {
  onMinimize: () => void; onClose: () => void;
  id: string; moon: DemoMoon; name: string; folio?: boolean; backLabel?: string;
  onBack: () => void; onFolio: () => void; flushRef: React.MutableRefObject<(() => void) | null>;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const scope = universeNavigationScope();
  const q = useQuery({ queryKey: ['work-node', scope, id], queryFn: () => readWorkNode(id), staleTime: 30_000 });
  const upd = useUpdateNode(moon.id);
  const [title, setTitle] = useState<string | null>(null);
  const [body, setBody] = useState<string | null>(null);
  const [saveFailed,setSaveFailed] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const dirty = useRef(false);
  const readRef = useRef<HTMLDivElement>(null);
  const node = q.data as DocNode | undefined;
  const t = title ?? (node?.title || name);
  const c = body ?? (node?.content ?? '');
  const fileName = node?.name || name;
  const pdf = isPdfDoc(fileName, node?.type) || docKind('', name, node) === 'PDF';
  const headings = useMemo(() => (pdf || editing ? [] : extractHeadings(c)), [c, pdf, editing]);
  const save = useCallback(() => {
    if (!dirty.current) return;
    dirty.current = false;
    upd.mutate({ id, payload: { title: t, content: c } }, {
      onError: () => { setSaveFailed(true); setSaved(null); },
      onSuccess: () => {
        setSaveFailed(false);
        setSaved(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
        qc.setQueryData(['work-node', scope, id], (old: object | undefined) => ({ ...(old ?? {}), title: t, content: c }));
        qc.invalidateQueries({ queryKey: ['lea-world', 'nodes'] });
      },
    });
  }, [id, t, c, upd, qc, scope]);
  flushRef.current = save;
  useEffect(() => {
    if (!dirty.current) return;
    const h = window.setTimeout(save, 900);
    return () => window.clearTimeout(h);
  }, [t, c, save]);
  useEffect(() => () => { flushRef.current = null; }, [flushRef]);
  const edited = node?.updated_at ? new Date(node.updated_at) : null;
  const kind = docKind('', fileName, node);
  const jump = (hid: string) => {
    const root = readRef.current;
    const el = root?.querySelector(`#${CSS.escape(hid)}`) as HTMLElement | null;
    el?.scrollIntoView({ block: 'start', behavior: 'auto' });
  };
  useEffect(() => {
    const root = readRef.current;
    if (!root || !folio) return;
    const sync = () => {
      const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 4;
      root.dataset.atEnd = atEnd ? '1' : '0';
    };
    sync();
    root.addEventListener('scroll', sync, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(root);
    return () => { root.removeEventListener('scroll', sync); ro?.disconnect(); };
  }, [folio, c, pdf, editing]);
  return (
    <>
      <Head onBack={onBack} backLabel={backLabel ?? clean(moon.title)} actions={<>
        {pdf ? null : (
          <button type="button" className="ws-back" disabled={!node || q.isError} aria-pressed={editing} aria-label={editing ? 'Fertig' : 'Bearbeiten'} onClick={() => { if (editing) save(); setEditing((v) => !v); }} data-testid="work-doc-edit">{editing ? <Check size={16} /> : <PenLine size={16} />}</button>
        )}
        <button type="button" className="ws-back" aria-label="Dokument minimieren" onClick={onMinimize} data-testid="work-doc-minimize"><Minus size={17}/></button>
        <button type="button" className="ws-back" aria-label={folio ? 'Normalgröße' : 'Dokument maximieren'} onClick={onFolio} data-testid="work-doc-open">{folio ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>
        <button type="button" className="ws-back" aria-label="Dokument schließen" onClick={onClose} data-testid="work-doc-close"><X size={17}/></button>
      </>}>
        {folio && !editing ? null : (
          <input className="ws-doc__title" readOnly={!editing} value={t} onChange={(e) => { dirty.current = true; setTitle(e.target.value); }} aria-label="Titel" data-testid="work-doc-title" />
        )}
        <p data-testid="work-doc-meta">{docMetaLine(clean(moon.title), kind, saved, edited)}</p>
      </Head>
      {saveFailed && <p role="alert">Änderung nicht gespeichert. <button type="button" className="ws-action" onClick={() => {dirty.current = true; save();}}>Erneut versuchen</button></p>}
      <div className="ws-docview" data-folio={folio ? '1' : undefined} data-pdf={pdf ? '1' : undefined} data-editing={editing ? '1' : undefined}>
        {folio && headings.length > 1 ? (
          <nav className="ws-docview__toc" aria-label="Inhalt">
            <p className="ws-docview__toc-label">Inhalt</p>
            <ol>
              {headings.map((h) => (
                <li key={h.id} data-level={h.level}>
                  <button type="button" onClick={() => jump(h.id)}>{h.text}</button>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        <div className="ws-docview__main" ref={readRef}>
          {q.isError ? <p role="alert">Dokument konnte nicht geladen werden. <button className="ws-action" type="button" onClick={() => void q.refetch()}>Erneut versuchen</button></p> : pdf ? (
            /^data:application\/pdf;base64,JVBERi0/.test(c)
              ? <iframe className="ws-doc__pdf" title={t} src={c} data-testid="work-doc-pdf" />
              : <p role="status">{q.isLoading ? 'PDF wird geladen …' : 'Keine PDF-Vorschau verfügbar.'}</p>
          ) : editing ? (
            <textarea className="ws-doc__body" value={c} onChange={(e) => { dirty.current = true; setBody(e.target.value); }} aria-label={t} data-testid="work-doc-body" disabled={q.isLoading} spellCheck autoFocus />
          ) : (
            <div className="ws-doc__read" role="document" tabIndex={0} aria-label={t} data-testid="work-doc-read" aria-busy={q.isLoading}
              onDoubleClick={() => setEditing(true)}
              dangerouslySetInnerHTML={{ __html: renderMarkdown(c) }} />
          )}
        </div>
      </div>
      {editing ? null : <RelatedHere thingKey={`doc:${id}`} />}
    </>
  );
}

function TaskDesk({ task, planet, folder, docs, owner, companyId, onBack, backLabel, onOpenDoc }: {
  task: WorkTask; planet: DemoPlanet; folder: DemoMoon | null; docs: { id: string; name: string; meta: string }[];
  owner: string; companyId: string | null; onBack: () => void; backLabel: string; onOpenDoc?: (id: string) => void;
}) {
  const { setDone, update } = useDayActions(companyId);
  const [title, setTitle] = useState(task.title);
  useEffect(() => setTitle(task.title), [task.title]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [allDocs, setAllDocs] = useState(false);
  const source = mailSourceId(task.raw);
  const save = async (change: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    const ok = await change();
    setBusy(false);
    setError(ok ? '' : 'Änderung nicht gespeichert. Bitte erneut versuchen.');
    return ok;
  };
  const commitTitle = async () => {
    const v = title.trim();
    if (!v || v === task.title || !await save(() => update(task.raw, { title: v }))) setTitle(task.title);
  };
  const crumb = [clean(planet.title), folder ? clean(folder.title) : null].filter(Boolean).join('  /  ');
  const toggle = () => void save(() => setDone(task.raw, !task.done));
  const inProgress = task.status === 'in_progress';
  return (
    <>
      <Head onBack={onBack} backLabel={backLabel}>
        <p className="ws-head__ctx" title={crumb}>Aufgabe · {crumb}</p>
      </Head>
      <div className="ws-task" data-done={task.done ? '1' : undefined} data-overdue={task.overdue ? '1' : undefined} data-testid="work-task-view">
        <button type="button" className="ws-check ws-check--big" aria-pressed={task.done} aria-label={task.done ? 'Wieder öffnen' : 'Erledigen'} disabled={busy} onClick={toggle} data-testid="work-task-done">{task.done ? <Check size={20} strokeWidth={2.4} /> : null}</button>
        <textarea className="ws-task__title" value={title} rows={2} disabled={busy} onChange={(e) => setTitle(e.target.value)} onBlur={commitTitle}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
          aria-label="Eintrag" data-testid="work-task-title" />
      </div>
      {task.overdue && !task.done ? (
        <p className="ws-overdue-flag" data-testid="work-task-overdue">Überfällig seit {task.due ? shortDate(task.due) : '–'}</p>
      ) : null}
      <TaskFacts task={task} owner={owner} companyId={companyId} />
      {error && <p role="alert">{error}</p>}
      <div className="ws-task-actions">
        <button type="button" className="ws-action" data-testid="work-task-erledigt" disabled={busy} onClick={toggle}><Check size={18} />{task.done ? 'Wieder öffnen' : 'Als erledigt markieren'}</button>
        {!task.done && <button type="button" disabled={busy} className="ws-action" data-testid="work-task-status"
          onClick={() => void save(() => update(task.raw, {status: inProgress ? 'backlog' : 'in_progress'}))}>
          {inProgress ? 'Zurück auf offen' : 'Arbeit starten'}
        </button>}
        {source && <button type="button" className="ws-action" onClick={() => openOriginalMail(source, {
          planetId: planet.id, taskId: task.id, from: 'post', scopeKey: universeNavigationScope(),
        })}>Originalmail öffnen</button>}
      </div>
      <div className="ws-task-context">
        {docs.length ? (
          <section>
            <h3>Dokumente im selben Ordner</h3>
            <ul>
              {docs.slice(0, allDocs ? docs.length : 6).map((d) => (
                <li key={d.id}>
                  <button type="button" draggable title={clean(d.name)} data-file-id={d.id} onClick={() => onOpenDoc?.(d.id)}><FileText size={19}/>{clean(d.name)}</button>
                </li>
              ))}
            </ul>
            {docs.length > 6 && <button type="button" className="ws-action" onClick={() => setAllDocs(!allDocs)}>{allDocs ? 'Weniger zeigen' : 'Alle ' + docs.length + ' Dokumente'}</button>}
          </section>
        ) : null}
      </div>
    </>
  );
}

function TaskFacts({ task, owner, companyId, compact = false }: { task: WorkTask; owner: string; companyId: string | null; compact?: boolean }) {
  const { update } = useDayActions(companyId);
  const [failed, setFailed] = useState(false);
  return (
    <dl className="ws-facts" data-testid={`work-facts-${task.id}`}>
      <div><dt>Fällig</dt><dd>
        <DueDate value={task.due} onChange={async (v) => { if (v) setFailed(!await update(task.raw, { due_date: v })); }} clearable="disabled" testId="work-task-due" />
        {failed && <span role="alert">Datum nicht gespeichert</span>}
      </dd></div>
      <div><dt>Verantwortlich</dt><dd>{owner || '–'}</dd></div>
      {/* In der Liste zeigt der Kreis den Status schon; ausführlich nur in der Einzelansicht. */}
      {compact ? null : <div><dt>Status</dt><dd>{task.done ? 'erledigt' : task.status === 'in_progress' ? 'in Arbeit' : 'offen'}</dd></div>}
    </dl>
  );
}
