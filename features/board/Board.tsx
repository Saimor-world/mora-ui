'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import { useIsPhone } from '@/lib/hooks/useIsPhone';
import { useDayStore } from '@/lib/lea/dayStore';
import { useDayActions } from '@/lib/lea/useDayActions';
import type { useWorld } from '@/lib/lea/useWorld';
import type { Links, Thing } from '@/lib/links/links';
import { isoDay, mailsNeedingYou, type MindContext } from '@/lib/mora/localMind';
import { boardLine, boardView, freshText, isPast } from './groups';
import { KindIcon, People, ThingDetail, whenOf } from './ThingDetail';
import './board.css';

type World = ReturnType<typeof useWorld>;
export interface BoardProps {
  world: World; snapshot?: TodaySnapshot | null; links: Links; mind: MindContext; place?: string | null; navigate: (id: string) => void;
  onOpenPlace: (id: string) => void; onDoc?: (folder: string, id: string) => void;
  /** Firmenpost nur, wer sie sehen darf. */
  showMail?: boolean;
  /** Eigene Aussage, wenn eine Quelle nicht lesbar ist: nie „nichts da“. */
  calendarState?: React.ReactNode; mailState?: React.ReactNode; tasksUnknown?: boolean;
}
const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Wer kurz woanders war, findet dieselbe Sache wieder offen. */
const left = new Map<string, string[]>();

export function useBoardView({ world, links, mind, place, calendarKnown = true, showMail = true }: { world: World; links: Links; mind: MindContext; place?: string | null; calendarKnown?: boolean; showMail?: boolean }) {
  const phases = useDayStore((s) => s.phases);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  return useMemo(() => {
    const today = isoDay(now), time = clock(now), past = (e: Thing) => isPast(e, today, time, phases[e.id]);
    const view = boardView({ links, place, today, now: time, me: mind.userName, waiting: new Set(mailsNeedingYou(mind).map((m) => m.id)), phases, showMail });
    return { view, past, time, line: boardLine(view, past, calendarKnown) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links, place, now, mind, phases, calendarKnown, showMail, world.tasks]);
}

/**
 * Die eine Arbeitsfläche: links der Tag, in der Mitte die Arbeit, rechts die gewählte Sache mit allem, was dazugehört.
 * „Heute“ zeigt die ganze Firma, eine Abteilung zeigt dieselbe Fläche nur für sich.
 */
export function Board({ world, snapshot, links, mind, place = null, navigate, onOpenPlace, onDoc, showMail = true, calendarState, mailState, tasksUnknown }: BoardProps) {
  const phone = useIsPhone();
  const [only, setOnly] = useState<string | null>(null), [search, setSearch] = useState('');
  const at = place ?? only;
  const { view: all, past, time } = useBoardView({ world, links, mind, place: at, showMail });
  const { setDone, addTask, addEvent, canAddEvent } = useDayActions(world.companyId ?? null);
  const spot = `${world.companyId ?? ''}:${place ?? ''}`;
  const [trail, setTrail] = useState<string[]>(() => (phone ? [] : left.get(spot) ?? [])), [hover, setHover] = useState<string | null>(null), [more, setMore] = useState<string[]>([]);
  const [note, setNote] = useState(''), [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false), [draft, setDraft] = useState({ title: '', folder: '', due: '', who: '' });
  const [planning, setPlanning] = useState<{ title: string; date: string; time: string; duration: number } | null>(null), [saved, setSaved] = useState('');

  useEffect(() => { left.set(spot, trail); }, [spot, trail]);

  const q = search.trim().toLocaleLowerCase('de');
  const hit = (list: Thing[]) => (q ? list.filter((t) => `${t.title} ${t.person ?? ''} ${t.decision ?? ''} ${links.folderName(t.folder)} ${t.places.map(links.placeName).join(' ')}`.toLocaleLowerCase('de').includes(q)) : list);
  const v = { ...all, needs: showMail ? all.needs : all.needs.filter((t) => t.kind !== 'mail') };
  const first = v.needs[0] ?? v.due[0] ?? v.events.find((e) => !past(e)) ?? v.soon[0] ?? v.undated[0] ?? v.docs[0];
  const chosen = trail.at(-1) && links.get(trail.at(-1)!) ? trail.at(-1)! : phone ? null : first?.key ?? null;
  const focus = hover ?? chosen, near = useMemo(() => new Set(focus ? links.related(focus).map((r) => r.thing.key) : []), [focus, links]);
  const select = (key: string) => setTrail([key]);
  const places = useMemo(() => (world.finder ?? []).filter((p) => p.kind === 'department'), [world.finder]);
  const folders = places.filter((p) => !at || p.id === at).flatMap((p) => p.moons.map((m) => ({ id: m.id, name: at ? m.name : `${links.placeName(p.id)} · ${m.name}` })));

  const tick = async (t: Thing) => {
    const task = world.tasks.find((x) => x.id === t.id); if (!task || busy) return;
    setBusy(t.id); const ok = await setDone(task, !t.done); setBusy(null);
    setNote(ok ? '' : 'Konnte nicht gespeichert werden. Bitte noch einmal.');
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy || !draft.title.trim() || !draft.folder) return;
    setBusy('neu'); const ok = await addTask(draft.title.trim(), draft.folder, draft.due || null, null, draft.who.trim() || null); setBusy(null);
    if (!ok) return setNote('Aufgabe nicht gespeichert. Dein Entwurf ist noch hier.');
    setDraft({ title: '', folder: '', due: '', who: '' }); setAdding(false); setNote('');
  };
  const plan = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy || !planning?.title.trim() || !planning.date) return;
    setBusy('termin'); setSaved('');
    const r = await addEvent({ title: planning.title.trim(), date: planning.date, duration: planning.duration, ...(planning.time ? { time: planning.time } : {}) }); setBusy(null);
    if (r !== 'ok') return setNote('Der Termin wurde nicht bestätigt. Schau kurz im Kalender nach, bevor du ihn noch einmal anlegst.');
    setSaved(`Gespeichert: ${planning.title.trim()}, ${whenOf({ kind: 'event', date: planning.date, time: planning.time || null } as Thing)}.`); setPlanning(null); setNote('');
  };
  const row = (t: Thing, sub: string, right?: React.ReactNode) => (
    <li key={t.key} data-kind={t.kind} data-on={t.key === chosen ? 'true' : undefined} data-near={near.has(t.key) ? 'true' : undefined} data-done={t.done ? 'true' : undefined} data-news={v.news.has(t.key) ? 'true' : undefined}
      onMouseEnter={() => setHover(t.key)} onMouseLeave={() => setHover(null)}>
      {t.kind === 'task' ? <button type="button" className="board__tick" role="checkbox" aria-checked={Boolean(t.done)} aria-label={`${t.title} ${t.done ? 'wieder öffnen' : 'abhaken'}`} disabled={busy === t.id} onClick={() => void tick(t)}><Check size={13} aria-hidden /></button>
        : <i className="board__mark"><KindIcon kind={t.kind} /></i>}
      <button type="button" className="board__row" aria-pressed={t.key === chosen} onClick={() => select(t.key)} data-testid={`thing-${t.key}`}>
        <span><b>{t.title}</b>{sub ? <small>{sub}</small> : null}</span>{right}
      </button>
    </li>
  );
  const where = (t: Thing) => (at ? links.folderName(t.folder) : t.places.map(links.placeName).join(', '));
  const work = (t: Thing) => row(t, v.news.has(t.key) ? `${v.news.get(t.key)!.person ?? 'Neue Mail'}: ${freshText(v.news.get(t.key)!.body).replace(/\s+/g, ' ') || v.news.get(t.key)!.title}` : [...new Set([q && t.decision?.toLocaleLowerCase('de').includes(q) ? `Beschlossen: ${t.decision}` : '', where(t), ...(t.person ?? '').split(' · '), t.kind === 'mail' ? 'wartet auf Antwort' : !t.done && !t.person && t.date && t.date <= isoDay(new Date()) ? 'niemand zuständig' : t.repliedAt && !t.done ? 'beantwortet' : ''])].filter(Boolean).join(' · '),
    t.kind === 'task' && t.date ? <time data-late={!t.done && t.date < isoDay(new Date()) ? 'true' : undefined}>{whenOf(t)}</time> : null);
  const group = (id: string, title: string, items: Thing[], opts: { fold?: boolean; empty?: string } = {}) => {
    const list = hit(items), open = more.includes(id) || Boolean(q), cap = opts.fold && !open ? 0 : open || list.length < 11 ? list.length : 8;
    if (!list.length && !(opts.empty && !q)) return null;
    return (
      <section key={id} aria-label={title} data-group={id}>
        <h3>{title}<small>{list.length}</small></h3>
        {list.length ? <ul>{list.slice(0, cap).map(work)}</ul> : <p>{opts.empty}</p>}
        {list.length > cap ? <button type="button" className="board__more" onClick={() => setMore([...more, id])}>{cap ? `${list.length - cap} weitere` : 'Anzeigen'}</button> : null}
      </section>
    );
  };
  const event = (e: Thing) => row(e, [at ? '' : where(e), e.duration ? `${e.duration} Min.` : ''].filter(Boolean).join(' · '));
  const gone = v.events.filter(past), ahead = v.events.filter((e) => !past(e));
  const slot = (e: Thing) => <div key={e.key} className="board__slot" data-past={past(e) ? 'true' : undefined}><time>{e.time ?? 'ganztägig'}</time><ul>{event(e)}</ul></div>;
  const detail = chosen ? <ThingDetail thingKey={chosen} news={all.news.get(chosen)} links={links} tasks={world.tasks} companyId={world.companyId ?? null} navigate={navigate} onDoc={onDoc}
    onOpenPlace={onOpenPlace} onSelect={(k) => setTrail([...(trail.length ? trail : [chosen]), k])} onBack={trail.length > 1 ? () => setTrail(trail.slice(0, -1)) : undefined} onClose={phone ? () => setTrail([]) : undefined} /> : null;

  return (
    <div className="board" data-testid="board" data-place={place ?? undefined}>
      <div className="board__bar">
        {!place && places.length ? <div className="board__places" role="group" aria-label="Abteilung wählen">
          <button type="button" aria-pressed={!only} onClick={() => setOnly(null)}>Ganze Firma</button>
          {places.map((p) => <button key={p.id} type="button" aria-pressed={only === p.id} onClick={() => setOnly(only === p.id ? null : p.id)}>{links.placeName(p.id)}</button>)}
        </div> : null}
        <label className="board__search"><Search size={15} aria-hidden /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Suchen" aria-label="In dieser Ansicht suchen" /></label>
        {folders.length ? <button type="button" className="board__go" aria-expanded={adding} onClick={() => { setAdding(!adding); setPlanning(null); }}><Plus size={15} aria-hidden /> Neue Aufgabe</button> : null}
        {canAddEvent && !place && !calendarState ? <button type="button" className="board__new" aria-expanded={Boolean(planning)} onClick={() => { setAdding(false); setSaved(''); setPlanning(planning ? null : { title: '', date: isoDay(new Date()), time: '', duration: 60 }); }}><Plus size={15} aria-hidden /> Neuer Termin</button> : null}
      </div>
      {planning ? <form className="board__add" onSubmit={(e) => void plan(e)} aria-label="Neuer Termin">
        <input required autoFocus value={planning.title} onChange={(e) => setPlanning({ ...planning, title: e.target.value })} placeholder="Was steht an?" aria-label="Neuer Termin" />
        <input required type="date" value={planning.date} onChange={(e) => setPlanning({ ...planning, date: e.target.value })} aria-label="Tag" />
        <input required type="time" value={planning.time} onChange={(e) => setPlanning({ ...planning, time: e.target.value })} aria-label="Uhrzeit" />
        <select value={planning.duration} onChange={(e) => setPlanning({ ...planning, duration: Number(e.target.value) })} aria-label="Dauer">{[15, 30, 45, 60, 90, 120, 180, 240].map((n) => <option key={n} value={n}>{n < 60 ? `${n} Min.` : `${String(n / 60).replace('.', ',')} Std.`}</option>)}</select>
        <button className="board__go" disabled={busy === 'termin' || !planning.title.trim()}>{busy === 'termin' ? 'Speichert …' : 'Eintragen'}</button>
      </form> : null}
      {saved ? <p role="status" className="board__saved">{saved}</p> : null}
      {adding ? <form className="board__add" onSubmit={(e) => void add(e)}>
        <input required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Was ist zu tun?" aria-label="Neue Aufgabe" />
        <select required value={draft.folder} onChange={(e) => setDraft({ ...draft, folder: e.target.value })} aria-label="Zielordner"><option value="">Ordner wählen</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
        <input type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} aria-label="Fällig am" />
        <input list="board-people" value={draft.who} onChange={(e) => setDraft({ ...draft, who: e.target.value })} placeholder="Wer macht es?" aria-label="Zuständig" /><People tasks={world.tasks} />
        <button className="board__go" disabled={busy === 'neu' || !draft.title.trim() || !draft.folder}>{busy === 'neu' ? 'Speichert …' : 'Anlegen'}</button>
      </form> : null}
      {note ? <p role="alert" className="board__note">{note}</p> : null}
      <div className="board__cols">
        <div className="board__day" aria-label="Der Tag" role="region">
          <section aria-label="Termine">
            <h3>Termine heute</h3>
            {calendarState ?? (v.events.length ? <>{hit(gone).map(slot)}<div className="board__now"><span>{time}</span></div>{hit(ahead).map(slot)}{!ahead.length ? <p>Für heute ist alles vorbei.</p> : null}</> : <p>Keine Termine heute.</p>)}
            {!calendarState && !ahead.length && v.later.length ? <><h4>{whenOf({ ...v.later[0], time: null })}</h4>{hit(v.later).map(slot)}</> : null}
          </section>
          {showMail ? <section aria-label="Post" data-testid="today-now-mail">
            <h3>Post</h3>
            {mailState ?? (hit(v.mails).length ? <ul>{hit(v.mails).slice(0, more.includes('post') ? 50 : 4).map((m) => row(m, m.person ?? '', m.unread ? <em>neu</em> : null))}</ul> : <p>{v.needs.some((t) => t.kind === 'mail') ? 'Alles andere ist gelesen oder steht unter „Braucht dich“.' : 'Nichts Neues.'}</p>)}
            {!mailState && hit(v.mails).length > 4 && !more.includes('post') ? <button type="button" className="board__more" onClick={() => setMore([...more, 'post'])}>{hit(v.mails).length - 4} weitere</button> : null}
          </section> : null}
          {(place || q) && v.docs.length ? <section aria-label="Dokumente"><h3>Dokumente<small>{hit(v.docs).length}</small></h3>
            <ul>{hit(v.docs).slice(0, more.includes('docs') ? 200 : 6).map((d) => row(d, links.folderName(d.folder)))}</ul>
            {hit(v.docs).length > 6 && !more.includes('docs') ? <button type="button" className="board__more" onClick={() => setMore([...more, 'docs'])}>{hit(v.docs).length - 6} weitere</button> : null}</section> : null}
        </div>
        <div className="board__work" aria-label="Zu tun" role="region">
          {tasksUnknown ? <p className="board__calm">Der Stand der Aufgaben ist gerade nicht vollständig lesbar.</p> : null}
          {group('needs', 'Braucht dich', v.needs, { empty: 'Gerade nichts. Alles Belegte ist im grünen Bereich.' })}
          {tasksUnknown ? null : [group('due', 'Heute im Team', v.due), group('soon', 'Demnächst', v.soon), group('undated', 'Ohne Datum', v.undated), group('done', 'Erledigt', v.done, { fold: true })]}
          {q && ![v.needs, v.due, v.soon, v.undated, v.done].some((l) => hit(l).length) ? <p className="board__calm">Hier passt nichts zu „{search.trim()}“.</p> : null}
        </div>
        {detail ? <div className="board__detail" role="region" aria-label="Ausgewählt">{detail}</div> : phone ? null : <div className="board__detail"><p className="board__calm">Wähl links etwas aus. Hier steht dann alles, was dazugehört.</p></div>}
      </div>
    </div>
  );
}
