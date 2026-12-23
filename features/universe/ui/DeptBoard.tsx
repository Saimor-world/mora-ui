'use client';
import React from 'react';
import { FolderOpen, LayoutGrid, SlidersHorizontal, DoorOpen } from 'lucide-react';
import { JadeMora } from '@/components/world/JadeMora';
import { Board, useBoardView } from '@/features/board/Board';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { stripFiktiv } from '@/lib/demo/morgenrot/stripFiktiv';
import { useWorld } from '@/lib/lea/useWorld';
import { useLinks } from '@/lib/links/useLinks';
import { useMindContext } from '@/lib/mora/useMindContext';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import type { DeptMember, Origin } from './Workbench';
import './demo-room.css';
import './dept-board.css';

const clean = (s: string) => stripFiktiv(s) || s;
const FOLDERS = 8, CREW = 5;
const readable = (status?: string) => status === 'ok' || status === 'empty';
const originOf = (el: Element): Origin => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: Math.max(b.width, b.height) }; };

/** Eine echte Abteilung: dieselbe Arbeitsfläche wie Heute, nur für sich. Ordner, Team und Raum liegen eine Zeile darüber. */
export function DeptBoard({ planet, snapshot, crew, watch, activeMoon, roomName, onRoom, onDetails, onDeck, onMoon, onPlace }: {
  planet: DemoPlanet; snapshot?: TodaySnapshot | null; crew: DeptMember[]; watch?: Set<string>; activeMoon: string | null; roomName: string;
  onRoom?: () => void; onDetails?: () => void; onDeck: () => void; onMoon: (id: string, origin: Origin | null, docId?: string) => void; onPlace?: (id: string) => void;
}) {
  const world = useWorld(), mind = useMindContext(), links = useLinks(world, snapshot ?? null);
  const title = clean(planet.title), place = planet.id;
  const calendarKnown = !world.calendarUnavailable || readable(snapshot?.calendar?.status), mailKnown = readable(snapshot?.mail?.status);
  const { view, line } = useBoardView({ world, links, mind, place, calendarKnown });
  const go = (id: string) => useOsShellStore.getState().setActiveFeature(id as never);
  const folders = planet.moons, shown = folders.slice(0, FOLDERS);
  return (
    <div className="droom" data-testid="dept-deck">
      <div className="droom__stage" data-testid="dept-board" data-view="arbeit">
        <header className="droom__head">
          <button type="button" className="droom__mora" data-testid="planet-mora" aria-label={`MÔRA ist hier in ${title} – mit ihr sprechen`}
            onClick={() => { const st = useOsShellStore.getState(); st.setMoraDraft(`Was braucht mich in ${title}?`); st.setMoraOpen(true); }}>
            <JadeMora size={46} mood={view.needs.length ? 'waiting' : 'idle'} />
          </button>
          <div className="droom__title">
            <h2 tabIndex={-1} data-testid="dept-heading">{title}</h2>
            <p data-testid="dept-line">{world.loading ? 'Stand wird geladen' : world.tasksUnavailable ? 'Der Stand der Aufgaben ist gerade nicht vollständig lesbar' : line}</p>
          </div>
          <nav className="droom__tabs" aria-label="Ansicht">
            <button type="button" aria-pressed><LayoutGrid size={14} aria-hidden /> Arbeit</button>
            <button type="button" onClick={onDeck} data-testid="dept-open-deck"><FolderOpen size={14} aria-hidden /> Ordner &amp; Team</button>
            {onRoom ? <button type="button" onClick={onRoom} data-testid="dept-room-enter"><DoorOpen size={14} aria-hidden /> {roomName === title ? 'Arbeitsraum' : roomName}</button> : null}
            {onDetails ? <button type="button" onClick={onDetails}><SlidersHorizontal size={14} aria-hidden /> Details</button> : null}
          </nav>
        </header>
        {shown.length || crew.length ? (
          <div className="dept-strip">
            {shown.length ? <nav data-testid="department-folder-map" aria-label="Ordner dieser Abteilung">
              {shown.map((m) => {
                const off = Boolean(m.loadError || m.disabled);
                return <button key={m.id} type="button" data-testid={`moon-${m.id}`} aria-pressed={activeMoon === m.id} disabled={off} title={off ? m.hint || 'Ordner gerade nicht ladbar' : undefined}
                  data-watch={watch?.has(m.id) ? 'true' : undefined} onClick={(e) => onMoon(m.id, originOf(e.currentTarget))}><FolderOpen size={13} aria-hidden /> {clean(m.title)}</button>;
              })}
              {folders.length > FOLDERS ? <button type="button" onClick={onDeck}>{folders.length - FOLDERS} weitere</button> : null}
            </nav> : <span />}
            {crew.length ? <p data-testid="dept-crew" aria-label={`Team ${title}`}>
              {crew.slice(0, CREW).map((c) => <span key={c.id} data-online={c.status === 'online' ? 'true' : undefined} title={[clean(c.name), c.role && clean(c.role)].filter(Boolean).join(' · ')}>{clean(c.name)}</span>)}
              {crew.length > CREW ? <button type="button" onClick={onDeck}>{crew.length - CREW} weitere</button> : null}
            </p> : null}
          </div>
        ) : null}
        <div className="droom__body">
          <Board world={world} snapshot={snapshot} links={links} mind={mind} place={place} navigate={go}
            onOpenPlace={(id) => { if (id !== place) onPlace?.(id); }} onDoc={(folder, id) => onMoon(folder, originOf(document.activeElement ?? document.body), id)}
            tasksUnknown={world.tasksUnavailable} calendarState={calendarKnown ? undefined : <p>Der Kalender ist gerade nicht lesbar.</p>} mailState={mailKnown ? undefined : <p>Die Post ist gerade nicht lesbar.</p>} />
        </div>
      </div>
    </div>
  );
}
