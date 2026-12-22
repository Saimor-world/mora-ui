'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, Feather, LayoutGrid, RotateCcw } from 'lucide-react';
import { JadeMora } from '@/components/world/JadeMora';
import { fetchNodeDetails } from '@/lib/api/orgClient';
import type { TodayCalendarEvent, TodayMailItem, TodaySnapshot } from '@/lib/api/todayClient';
import { CASE_NAME, caseTrail, taskInCase, useCarried } from '@/lib/demo/caseTrail';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { stripFiktiv } from '@/lib/demo/morgenrot/stripFiktiv';
import { dayParts, isApproval, partOf, roomModeFor, type RoomMode } from '@/lib/demo/roomMode';
import { useDayActions } from '@/lib/lea/useDayActions';
import { useWorld } from '@/lib/lea/useWorld';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import type { WorldTask } from '@/lib/lea/world';
import { isoDay } from '@/lib/mora/localMind';
import { senderName } from '@/lib/mora/senderName';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { World, hasWorld } from './World';
import './demo-room.css';

export type View = 'raum' | 'werkstatt' | 'gedaechtnis';
export type Task = WorldTask & { in_case?: boolean; department_id?: string | null };
const clean = (s: string) => (stripFiktiv(s) || s).replace(/(\d) (?=[%€])/g, '$1\u00a0');
const ask = (text: string) => { const st = useOsShellStore.getState(); st.setMoraDraft(text); st.setMoraOpen(true); };
const NAMES: Record<RoomMode, [string, string]> = {
  tagesfluss: ['Tagesfluss', 'Vom Morgen bis zum Abend'],
  resonanz: ['Resonanz', 'Wer gerade auf Antwort wartet'],
  versorgung: ['Versorgung', 'Was da ist und was knapp wird'],
  klarheit: ['Klarheit', 'Eine Entscheidung nach der anderen'],
};
/** Bestand gibt es in CORE noch nicht: feste Beispielwerte, auf der Fläche so beschriftet. */
const STOCK = [['Espresso', 32, /espresso|kaffee/i], ['Hafermilch', 44, /hafer/i], ['Mehl', 78, /mehl/i], ['Becher', 86, /becher/i]] as const;

/**
 * Ein Raum der Demo: groß, ruhig, genau ein Thema (Idee: Head), im Inneren des Planeten.
 * Alles kommt aus den Daten der Firma; Abhaken geht über dieselben Aktionen wie Pult und Heute.
 */
export function DemoRoom({ planet, planets, snapshot, onPlanet, onDoc, onMail, onAll }: {
  planet: DemoPlanet; planets: DemoPlanet[]; snapshot?: TodaySnapshot | null;
  onPlanet: (id: string) => void; onDoc: (folderId: string, docId: string, el: Element) => void; onMail: (id: string) => void; onAll: () => void;
}) {
  const title = clean(planet.title), mode = roomModeFor(title);
  const [view, setView] = useState<View>('raum');
  const world = useWorld();
  const day = useDayActions(world.companyId ?? null);
  // Was man hier gerade abgehakt hat, bleibt sichtbar und lässt sich zurücknehmen.
  const [touched, setTouched] = useState<string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const toggle = async (t: Task) => {
    const ok = await day.setDone(t, t.status !== 'done');
    setFailed(ok ? null : t.id);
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
  const booked = calOk ? snapshot!.calendar.events : [];
  const events = [...booked, ...entries.filter((e) => !booked.some((b) => b.id === e.id || (b.title === e.title && b.date === e.date)))].filter((e) => e.department_id === planet.id && e.date === today);
  const here = [...new Set(mine.filter((t) => t.status === 'in_progress' && t.assignee).map((t) => t.assignee!))];

  const notDocs = new Set([...all, ...entries].map((t) => t.id));
  const { carried, carry } = useCarried();
  const trail = caseTrail(planets.map((p) => ({ id: p.id, title: clean(p.title) })), all, mails, carried);
  const at = trail.findIndex((s) => s.place.id === planet.id);
  const step = trail[at], next = trail[at + 1];
  const [name, sub] = NAMES[mode];

  if (view === 'raum' && hasWorld(title)) return (
    <World planetId={planet.id} title={title} mode={mode} trail={trail} at={at} tasks={shown(mine)} events={calOk || events.length ? events : null}
      docs={planet.moons.flatMap((m) => m.files.filter((f) => !notDocs.has(f.id)).map((f) => ({ id: f.id, name: clean(f.name), folder: m.id, shelf: m.title })))}
      onToggle={toggle} onDoc={onDoc} onAll={onAll} onView={setView} ask={ask} clean={clean}
      onNext={next && step ? () => { carry(step.mode); onPlanet(next.place.id); } : null} />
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
            <p>{view === 'raum' ? sub : view === 'werkstatt' ? 'In Ruhe an einem Stück arbeiten' : 'Was die Firma weiß, und wo es wirkt'}{here.length && view === 'raum' ? <span> · Gerade dran: {here.join(', ')}</span> : null}</p>
          </div>
          <nav className="droom__tabs" aria-label="Ansicht">
            <button type="button" aria-pressed={view === 'raum'} onClick={() => setView('raum')}>{name}</button>
            <button type="button" aria-pressed={view === 'werkstatt'} onClick={() => setView('werkstatt')}><Feather size={14} aria-hidden /> Werkstatt</button>
            <button type="button" aria-pressed={view === 'gedaechtnis'} onClick={() => setView('gedaechtnis')}><BookOpen size={14} aria-hidden /> Gedächtnis</button>
            <button type="button" onClick={onAll} title="Alle Aufgaben, Termine, Post und Dokumente"><LayoutGrid size={14} aria-hidden /> Alles</button>
          </nav>
        </header>

        {trail.length && view === 'raum' ? (
          <section className="droom__trail" data-testid="case-trail" aria-label={`Vorgang ${CASE_NAME}`}>
            <span className="droom__case"><small>Ein Auftrag, vier Räume</small><b>{CASE_NAME}</b></span>
            <ol>
              {trail.map((s) => (
                <li key={s.mode} data-done={s.done ? 'true' : undefined} data-here={s.place.id === planet.id ? 'true' : undefined}>
                  <button type="button" aria-current={s.place.id === planet.id ? 'step' : undefined} onClick={() => { if (s.place.id !== planet.id) onPlanet(s.place.id); }} title={s.task ? `${s.place.title}: ${s.task.title}` : s.place.title}>
                    <i aria-hidden>{s.done ? <Check size={12} /> : null}</i>{s.label}
                  </button>
                </li>
              ))}
            </ol>
            {step && next ? (
              <button type="button" className="droom__go" data-testid="case-next" onClick={() => { carry(step.mode); onPlanet(next.place.id); }}>Weiter: {next.place.title} <ArrowRight size={14} aria-hidden /></button>
            ) : null}
          </section>
        ) : null}

        <div className="droom__body" key={view}>
          {view === 'werkstatt' ? <Workshop planet={planet} title={title} skip={notDocs} /> : view === 'gedaechtnis' ? (
            <Memory planet={planet} planets={planets} skip={notDocs} onPlanet={onPlanet} onDoc={onDoc} />
          ) : mode === 'tagesfluss' ? <>
            <DayFlow events={events} known={calOk || events.length > 0} />
            <Pebbles tasks={shown(mine)} failed={failed} onToggle={toggle} />
          </> : mode === 'resonanz' ? <>
            <Resonance mails={mails} planetId={planet.id} known={mailOk} waiting={snapshot?.mail?.understanding?.items ?? []} onMail={onMail} />
            {shown(mine).length ? <Pebbles tasks={shown(mine)} failed={failed} onToggle={toggle} /> : null}
          </> : mode === 'versorgung' ? <Supply tasks={shown(mine)} failed={failed} onToggle={toggle} />
            : <Clarity tasks={shown(all.filter(isApproval))} rest={shown(mine.filter((t) => !isApproval(t)))} planets={planets} failed={failed} onToggle={toggle} />}
        </div>
      </div>
    </div>
  );
}

type Act = { failed: string | null; onToggle: (t: Task) => void };

/** Aufgaben als Kiesel: ein Klick hakt ab, ein zweiter holt zurück. */
function Pebbles({ tasks, failed, onToggle }: { tasks: Task[] } & Act) {
  if (!tasks.length) return <p className="droom__calm">Hier ist nichts offen.</p>;
  return (
    <ul className="droom__pebbles" data-testid="room-tasks">
      {tasks.map((t) => {
        const done = t.status === 'done';
        return <li key={t.id}><button type="button" data-done={done ? 'true' : undefined} data-case={t.in_case ? 'true' : undefined} onClick={() => onToggle(t)} aria-pressed={done} title={done ? 'Wieder öffnen' : 'Abhaken'}>
          <i aria-hidden>{done ? <RotateCcw size={12} /> : <Check size={12} />}</i><span>{clean(t.title)}</span>
          <small>{failed === t.id ? 'nicht gespeichert' : done ? 'erledigt' : t.assignee}</small>
        </button></li>;
      })}
    </ul>
  );
}

const X0 = 70, W = 860, FROM = 6, TO = 21;
const point = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  const t = Math.min(1, Math.max(0, (h + (m || 0) / 60 - FROM) / (TO - FROM)));
  return { x: X0 + W * t, y: 150 * (1 - t) ** 2 - 2 * t * (1 - t) * 70 + 150 * t ** 2 };
};

/** Der Tag als Bogen: Termine sitzen dort, wo sie wirklich liegen, die Sonne steht auf jetzt. */
function DayFlow({ events, known }: { events: TodayCalendarEvent[]; known: boolean }) {
  const now = new Date(), clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const parts = dayParts(events, isoDay(now)), timed = parts.flatMap((p) => p.items).filter((e) => e.time), sun = point(clock);
  return (
    <section className="droom__day" aria-label="Tageslauf">
      <svg viewBox="0 0 1000 170" aria-hidden>
        <path d={`M ${X0} 150 Q ${X0 + W / 2} -70 ${X0 + W} 150`} />
        {timed.map((e) => { const p = point(e.time!); return <circle key={e.id} cx={p.x} cy={p.y} r="7" data-past={e.time! < clock ? 'true' : undefined} />; })}
        <g className="droom__sun"><circle cx={sun.x} cy={sun.y} r="24" /><circle cx={sun.x} cy={sun.y} r="13" /><text x={sun.x} y={sun.y + 44} textAnchor="middle">{clock}</text></g>
      </svg>
      <ol>
        {parts.map((p, i) => (
          <li key={p.id} data-now={i === partOf(clock) ? 'true' : undefined}>
            <h3>{p.label}{i === partOf(clock) ? <small>jetzt</small> : null}</h3>
            {!known ? <p>Kalender gerade nicht lesbar</p> : p.items.length ? p.items.map((e) => <div key={e.id}><time>{e.time ?? 'heute'}</time><span>{clean(e.title)}</span></div>) : <p>Luft zum Atmen</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Gespräche als Blasen: Je dringender, desto größer und wärmer. */
function Resonance({ mails, planetId, known, waiting, onMail }: { mails: TodayMailItem[]; planetId: string; known: boolean; waiting: { id?: string | null; category: string }[]; onMail: (id: string) => void }) {
  const own = mails.filter((m) => m.department_id === planetId);
  // Post ohne Zuordnung geht nicht verloren: Sie zeigt sich, wenn der Raum sonst leer wäre.
  const loose = mails.filter((m) => !m.department_id);
  const open = own.length ? own : loose;
  const warm = (m: TodayMailItem) => waiting.some((w) => w.id === m.id && w.category === 'needs_you');
  const list = [...open].sort((a, b) => Number(warm(b)) - Number(warm(a)) || Number(a.read ?? false) - Number(b.read ?? false)).slice(0, 5);
  const [picked, pick] = useState<string | null>(null);
  const mail = list.find((m) => m.id === picked) ?? list[0];
  if (!mail) return <p className="droom__calm">{known ? 'Gerade wartet kein Gespräch.' : 'Post gerade nicht lesbar.'}</p>;
  return (
    <section className="droom__talks" aria-label="Gespräche">
      <div className="droom__bubbles" data-count={list.length}>
        {list.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === mail.id} data-warm={warm(m) ? 'true' : undefined} data-read={m.read ? 'true' : undefined} onClick={() => pick(m.id)}>
            <small>{warm(m) ? 'Braucht dich' : m.read ? 'Gelesen' : 'Neu'}</small><b>{clean(m.subject || 'Ohne Betreff')}</b>
          </button>
        ))}
      </div>
      <article className="droom__letter">
        <small>{clean(senderName(mail.from || mail.from_addr || 'Nachricht'))}{own.length ? '' : ' · noch keinem Raum zugeordnet'}</small>
        <h3>{clean(mail.subject || 'Ohne Betreff')}</h3>
        {mail.snippet ? <p>{mail.snippet}</p> : null}
        <div>
          <button type="button" className="droom__go" onClick={() => ask(`Schreib mir einen kurzen, freundlichen Antwortentwurf auf „${mail.subject || 'die letzte Nachricht'}“.`)}>Antwort entwerfen</button>
          <button type="button" className="droom__soft" onClick={() => onMail(mail.id)}>Ganz lesen</button>
        </div>
      </article>
    </section>
  );
}

/** Vorräte als Gefäße. Die Füllstände sind Beispielwerte, die Aufgaben darunter sind echt. */
function Supply({ tasks, failed, onToggle }: { tasks: Task[] } & Act) {
  const used = new Set<string>();
  // Nennt eine Aufgabe mehrere Waren, gehört sie zur zuerst genannten.
  const home = (t: Task) => STOCK.map(([name, , re]) => ({ name, at: t.title.search(re) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.name;
  const vessels = STOCK.map(([name, level]) => {
    const task = tasks.find((t) => home(t) === name);
    if (task) used.add(task.id);
    return { name, level, task };
  });
  const rest = tasks.filter((t) => !used.has(t.id));
  return <>
    <section className="droom__supply" aria-label="Vorräte, Beispielwerte">
      <ul>
        {vessels.map(({ name, level, task }) => {
          const done = task?.status === 'done';
          return <li key={name} data-low={level < 50 && !done ? 'true' : undefined}>
            <span className="droom__vessel" style={{ ['--level' as string]: `${level}%` } as React.CSSProperties}><i aria-hidden /><b>{level} %</b></span>
            <h3>{name}</h3>
            {task ? <>
              <p>{failed === task.id ? 'Nicht gespeichert, bitte nochmal' : clean(task.title)}</p>
              <button type="button" className={done ? 'droom__soft' : 'droom__go'} onClick={() => onToggle(task)}>{done ? 'Erledigt · zurück' : isApproval(task) ? 'Freigeben' : 'Abhaken'}</button>
            </> : <p>{level < 50 ? 'Wird knapp, noch keine Aufgabe' : 'Reicht gerade'}</p>}
          </li>;
        })}
      </ul>
      <small>Füllstände sind Beispielwerte</small>
    </section>
    {rest.length ? <Pebbles tasks={rest} failed={failed} onToggle={onToggle} /> : null}
  </>;
}

/** Freigaben der ganzen Firma, einzeln. „Freigeben“ hakt die Aufgabe ab, mehr passiert nicht. */
function Clarity({ tasks, rest, planets, failed, onToggle }: { tasks: Task[]; rest: Task[]; planets: DemoPlanet[] } & Act) {
  const [i, go] = useState(0);
  const t = tasks.length ? tasks[((i % tasks.length) + tasks.length) % tasks.length] : null;
  const from = t ? planets.find((p) => p.id === t.department_id) : null, done = t?.status === 'done';
  return <>
    <section className="droom__choice" aria-label="Entscheidungen">
      {t ? <>
        <div className="droom__count">
          {tasks.length > 1 ? <button type="button" aria-label="Vorherige Entscheidung" onClick={() => go(i - 1)}><ChevronLeft size={18} /></button> : null}
          <span>{tasks.length > 1 ? `Entscheidung ${tasks.indexOf(t) + 1} von ${tasks.length}` : 'Eine Entscheidung'}</span>
          {tasks.length > 1 ? <button type="button" aria-label="Nächste Entscheidung" onClick={() => go(i + 1)}><ChevronRight size={18} /></button> : null}
        </div>
        <h3>{clean(t.title)}</h3>
        <p>{failed === t.id ? 'Konnte nicht gespeichert werden. Bitte nochmal versuchen.' : done ? 'Freigegeben. Du kannst es noch zurücknehmen.' : from ? `Kommt aus ${clean(from.title)}` : 'Wartet auf dich'}</p>
        <div className="droom__acts">
          <button type="button" className={done ? 'droom__soft' : 'droom__go'} onClick={() => onToggle(t)}>{done ? 'Zurücknehmen' : 'Freigeben'}</button>
          {tasks.length > 1 ? <button type="button" className="droom__soft" onClick={() => go(i + 1)}>{done ? 'Nächste' : 'Später'}</button> : null}
          {!done ? <button type="button" className="droom__soft" onClick={() => ask(`Prüf bitte kritisch und ehrlich: „${clean(t.title)}“. Was spricht dafür, was dagegen?`)}>MÔRA prüfen lassen</button> : null}
        </div>
      </> : <><h3>Alles entschieden</h3><p>Hier wartet nichts auf dich.</p></>}
    </section>
    {rest.length ? <Pebbles tasks={rest} failed={failed} onToggle={onToggle} /> : null}
  </>;
}

const useDoc = (id: string | null) => useQuery({ queryKey: ['work-node', universeNavigationScope(), id], queryFn: () => fetchNodeDetails(id!), enabled: Boolean(id), staleTime: 30_000 });
const textOf = (n: unknown) => { const c = (n as { content?: unknown } | undefined)?.content; return typeof c === 'string' ? c.trim() : ''; };

/** Ruhiges Schreiben. Der Text bleibt auf diesem Gerät. */
function Workshop({ planet, title, skip }: { planet: DemoPlanet; title: string; skip: Set<string> }) {
  const key = `saimor_demo_werkstatt:${universeNavigationScope()}:${planet.id}`;
  const [text, setText] = useState(''), [saved, setSaved] = useState(true);
  useEffect(() => { try { setText(localStorage.getItem(key) ?? ''); } catch { /* ohne Speicher einfach leer */ } }, [key]);
  const write = (v: string) => { setText(v); try { localStorage.setItem(key, v); setSaved(true); } catch { setSaved(false); } };
  const docs = planet.moons.flatMap((m) => m.files).filter((f) => !skip.has(f.id)).slice(0, 6);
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
        {docs.length ? docs.map((d) => <button key={d.id} type="button" disabled={busy !== null} onClick={() => void load(d.id, d.name)}>{clean(d.name)}</button>) : <p>Hier liegt noch kein Dokument.</p>}
        {miss ? <p role="status">{miss}</p> : null}
        <button type="button" className="droom__go" disabled={!text.trim()} onClick={() => ask(`Hilf mir bei diesem Entwurf für ${title}: ${text.slice(0, 400)}`)}>MÔRA dazuholen</button>
      </aside>
    </section>
  );
}

/** Wissen als Inseln: Jede Abteilung ist eine, ihre Dokumente liegen darauf. */
function Memory({ planet, planets, skip, onPlanet, onDoc }: { planet: DemoPlanet; planets: DemoPlanet[]; skip: Set<string>; onPlanet: (id: string) => void; onDoc: (folderId: string, docId: string, el: Element) => void }) {
  const islands = useMemo(() => planets.map((p) => ({ p, docs: p.moons.flatMap((m) => m.files.filter((f) => !skip.has(f.id)).map((f) => ({ id: f.id, name: clean(f.name), folder: m.id }))) })), [planets, skip]);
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
