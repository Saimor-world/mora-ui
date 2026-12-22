'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, X } from 'lucide-react';
import { JadeMora } from '@/components/world/JadeMora';
import { coreGet } from '@/lib/api/http';
import type { TodayCalendarEvent, TodayMailItem } from '@/lib/api/todayClient';
import { CASE_NAME, type TrailStep } from '@/lib/demo/caseTrail';
import { isApproval, type RoomMode } from '@/lib/demo/roomMode';
import type { Scene } from '@/lib/demo/scenes';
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
const INSIDE: Record<Id, { img: string; side: 'left' | 'right'; paper: [number, number]; things: Partial<Record<Thing, Shape>>; door: Shape }> = {
  vorrat: {
    img: '/universe/worlds/kueche-vorrat.webp', side: 'left', paper: [800, 785],
    things: { regal: { form: '818,150 1030,165 1920,0 1920,860 1620,815 1240,740 1000,695 818,672', tag: [1395, 335] } },
    door: { form: '200,95 330,50 480,45 640,120 765,170 765,680 628,695 300,660 190,745', tag: [430, 440] },
  },
  kuehlraum: {
    img: '/universe/worlds/kueche-kuehlraum.webp', side: 'left', paper: [480, 860],
    things: { tuer: { form: '912,80 1290,150 1310,165 1310,880 912,805', tag: [1130, 625] } },
    door: { form: '1316,160 1790,95 1790,1010 1445,940 1440,900 1316,876', tag: [1560, 430] },
  },
  backstube: {
    img: '/universe/worlds/kueche-backstube.webp', side: 'right', paper: [922, 761],
    things: {
      ofen: { form: '216,330 358,330 402,455 446,640 396,750 200,752 134,640 166,455', tag: [286, 452] },
      brot: { form: '630,335 1196,335 1196,668 630,690', tag: [780, 392] },
      tisch: { form: '0,780 800,668 1203,703 1180,790 1160,1000 1080,1032 668,1050 395,1080 70,1080 66,880 0,850', tag: [900, 740] },
    },
    door: { form: '1256,274 1420,140 1700,132 1862,180 1886,440 1886,900 1735,882 1405,815 1256,830', tag: [1570, 540] },
  },
};
/** Die Nische der anderen Räume ist breiter als der Backofen. */
const NICHE: Shape = { form: '110,360 200,320 430,320 510,440 510,680 420,704 60,752 60,520', tag: [286, 430] };
const shelfOf = (d: Doc): Id => ([PLACES[2], PLACES[1]].find((p) => p.docs.test(d.name)) ?? [PLACES[2], PLACES[1]].find((p) => p.docs.test(d.shelf)) ?? PLACES[0]).id;

/** Abteilungen, die schon eine eigene Welt haben. */
export const hasWorld = (title: string) => /k[üu]e?che|backstube/i.test(title);

const at2 = ([x, y]: [number, number]) => ({ ['--x' as string]: x / 1920, ['--y' as string]: y / 1080 }) as React.CSSProperties;
const open = (t: Task) => t.status !== 'done';
const count = (n: number) => ['', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs'][n] || String(n);
const things = (n: number) => (n === 1 ? 'Eine Sache wartet' : `${count(n)[0].toUpperCase()}${count(n).slice(1)} Sachen warten`);

interface Props {
  /** Ohne Szene: die Küche mit ihrer Terrasse und drei Räumen. Mit Szene: ein Raum nach dem gemeinsamen Plan. */
  scene?: Scene; mails: (TodayMailItem & { lost?: boolean })[]; mailOk: boolean; onMail: (id: string) => void; onLeave: () => void; roomOf: (t: Task) => string; onPlace: (id: string) => void;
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
export function World({ scene, mails, mailOk, onMail, onLeave, roomOf, onPlace, planetId, title, mode, trail, at, tasks, events, docs, onToggle, onNext, onDoc, onAll, onView, ask, clean }: Props) {
  const today = isoDay(new Date());
  const due = (t: Task) => t.due_date?.slice(0, 10) ?? '';
  const when = (t: Task) => { const d = due(t); return !d ? '' : d < today ? 'überfällig' : d === today ? 'heute' : new Date(`${d}T12:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }); };
  // Offenes zuerst, darin was heute fällig oder überfällig ist, dann der laufende Auftrag, dann die nächste Frist.
  const urgent = (t: Task) => open(t) && Boolean(due(t)) && due(t) <= today;
  const jobs = [...tasks].sort((a, b) => Number(open(b)) - Number(open(a)) || Number(urgent(b)) - Number(urgent(a)) || Number(b.in_case ?? false) - Number(a.in_case ?? false) || (due(a) || '9').localeCompare(due(b) || '9'));
  const waiting = jobs.filter(open);

  const watch = useQuery({
    queryKey: ['os', 'nightwatch', 'world', universeNavigationScope()], staleTime: 5 * 60_000,
    queryFn: async () => { const x = await coreGet('/v3/nightwatch/incidents', { isOptional: true }); return Array.isArray(x) ? (x as (NightwatchIncidentItem | null)[]).filter((i): i is NightwatchIncidentItem => Boolean(i?.id)) : null; },
  });
  const alarms = (watch.data ?? []).filter((i) => isOpen(i) && ((i.affected_department_id ?? i.department_id) ? (i.affected_department_id ?? i.department_id) === planetId : /k[üu]e?hl/i.test(i.title ?? '')));

  const docsAt = (id: Id) => (scene ? (id === 'backstube' ? docs : []) : docs.filter((d) => shelfOf(d) === id));
  const places = scene ? [{ ...PLACES[0], name: title }] : PLACES.filter((p) => docsAt(p.id).length || (p.id === 'backstube' ? tasks.length || events?.length : p.id === 'kuehlraum' && alarms.length));
  const lit: Id | 'weiter' = alarms.some((i) => /^crit/i.test(i.severity ?? '')) ? (scene ? 'backstube' : 'kuehlraum') : waiting.length ? 'backstube' : alarms.length ? (scene ? 'backstube' : 'kuehlraum') : 'weiter';

  const [near, setNear] = useState<Id | null>(scene ? 'backstube' : null);
  const [thing, setThing] = useState<Thing | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null), root = useRef<HTMLDivElement>(null), left = useRef<Id | null>(null);
  const rest = waiting.length;
  const arrived = useRef(Boolean(scene));
  useEffect(() => { if (arrived.current) { arrived.current = false; return; } if (near) (heading.current ?? root.current?.querySelector<HTMLElement>('.wplace__tag'))?.focus({ preventScroll: true }); }, [near, thing, picked, rest]);
  // Beim Weggehen landet der Fokus wieder auf dem Ort, von dem man kommt.
  useEffect(() => { if (!near && left.current) root.current?.querySelector<HTMLElement>(`[data-testid='world-${left.current}']`)?.focus({ preventScroll: true }); left.current = near; }, [near]);
  // Anfassen lässt sich nur, wo wirklich etwas liegt.
  const usable = THINGS.filter((t) => places.some((p) => p.id === t.at) && (t.id === 'tisch' ? jobs.length || mails.length || (scene && alarms.length) : t.id === 'ofen' ? scene || !events || events.length : t.id === 'brot' ? docsAt('backstube').length : true));
  const nameOf = (t: { id: Thing; name: string }) => (!scene ? t.name : t.id === 'ofen' ? scene.today : t.id === 'brot' ? scene.shelf : scene.table);
  const touch = (t: { id: Thing; at: Id } | undefined) => { if (!t) return; setPicked(null); setFailed(false); setThing(t.id); setNear(t.at); };
  const go = (id: Id) => {
    // Einen Raum betritt man erst; was dran ist, liegt dort schon als Blatt auf dem Tisch.
    setPicked(null); setFailed(false); setThing(null); setNear(id);
  };
  // Am Fenster, nicht am Raum: Nach dem Abhaken liegt der Fokus kurz auf keinem Element.
  useEffect(() => {
    if (!near || (scene && !thing)) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stepBack(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, thing, scene]);
  const back = () => (scene ? onLeave() : setNear(null));
  /** Ein Schritt zurück: erst das Blatt weglegen, dann den Raum verlassen. */
  const stepBack = () => { if (thing) { setPicked(null); setFailed(false); setThing(null); } else back(); };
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
  const plan = (id: Id) => (scene ? { ...INSIDE.backstube, img: scene.img, things: { ...INSIDE.backstube.things, ofen: NICHE } } : INSIDE[id]);
  const inside = near ? plan(near) : undefined;
  const paper = inside && !thing && job && near === 'backstube' ? job : null;
  // In den anderen Räumen liegt vorn, was zählt: erst die Meldung, sonst die Unterlage.
  const doc = near && near !== 'backstube' ? docsAt(near)[0] : undefined;
  const memo = !inside || thing || (near === 'backstube' && !scene && !mails.length) ? null : near === 'backstube' ? (job ? null : mails[0] ? { title: clean(mails[0].subject ?? 'Post'), text: `Post von ${clean(mails[0].from ?? 'unbekannt')}`, go: 'Lesen', run: () => onMail(mails[0].id) } : { title: 'Hier ist alles erledigt.', text: 'Was neu hereinkommt, liegt dann hier.', go: 'MÔRA fragen', run: () => ask(`Was könnte ich in ${title} als Nächstes angehen?`) }) : near === 'kuehlraum' && alarm ? { title: clean(alarm.title || 'Offene Meldung'), text: clean(alarm.summary ?? ''), go: 'Was soll ich prüfen?', run: () => ask(`Die Nachtwache meldet „${clean(alarm.title ?? '')}“. Was soll ich zuerst prüfen?`) }
    : doc ? { title: doc.name, text: 'Unterlage', go: 'Öffnen', run: (el: Element) => onDoc(doc.folder, doc.id, el) } : null;
  const blind = near === 'kuehlraum' && !watch.isLoading && !watch.data ? <p>Meldungen der Nachtwache gerade nicht lesbar.</p> : null;
  const lies = inside ? at2(inside.paper) : undefined;
  const papers = near && thing !== 'tisch' && thing !== 'ofen' ? docsAt(near) : [];
  // Am Tisch: die Kamera steht dicht über der Platte, eine Karte ist aufgeklappt, die anderen liegen daneben.
  const desk = near === 'backstube' && thing === 'tisch';
  const recipes = docsAt('backstube');
  const cards = [
    ...jobs.slice(0, 6).map((t) => ({ id: t.id, name: clean(t.title), sub: open(t) ? when(t) || t.assignee || 'offen' : 'erledigt', kind: 'Aufgabe' })),
    ...mails.slice(0, 3).map((m) => ({ id: `mail-${m.id}`, name: clean(m.subject ?? 'Post'), sub: m.lost ? 'noch keinem Raum zugeordnet' : clean(m.from ?? ''), kind: 'Post' })),
    ...(scene ? alarms.slice(0, 2).map((i) => ({ id: `alarm-${i.id}`, name: clean(i.title ?? 'Meldung'), sub: 'offen', kind: 'Nachtwache' })) : []),
    ...(events?.length ? [{ id: 'heute', name: 'Heute', sub: events.length === 1 ? '1 Termin' : `${events.length} Termine`, kind: 'Kalender' }] : []),
    ...(recipes.length ? [{ id: 'unterlagen', name: scene ? 'Unterlagen' : 'Rezepte & Unterlagen', sub: recipes.length === 1 ? '1 Unterlage' : `${recipes.length} Unterlagen`, kind: 'Nachlesen' }] : []),
  ];
  const card = cards.find((c) => c.id === picked)?.id ?? job?.id ?? cards[0]?.id;
  const mail = mails.find((m) => `mail-${m.id}` === card), bell = alarms.find((i) => `alarm-${i.id}` === card);
  const act = (t: Task) => (isApproval(t) ? 'Freigeben' : 'Erledigt');
  // Was man schon beim Hereinkommen liest, ohne etwas anzuklicken.
  const glance = (t: Thing): [string, string][] => t === 'ofen' ? (events ?? []).slice(0, 3).map((e) => [e.time ?? '', clean(e.title)]) : t === 'brot' ? recipes.slice(0, 3).map((d) => ['', d.name]) : [];
  // MÔRA sagt in einem Atemzug, wie es hier steht. Nur aus dem, was wirklich in den Daten liegt.
  const late = waiting.filter((t) => due(t) && due(t) < today).length, now = waiting.filter((t) => due(t) === today).length;
  const clock = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  const coming = (events ?? []).filter((e) => e.time && e.time >= clock).sort((a, b) => a.time!.localeCompare(b.time!))[0];
  const says = [
    waiting.length ? `${things(waiting.length)}${late ? `, ${count(late)} ${late === 1 ? 'ist' : 'sind'} überfällig` : now ? `, ${count(now)} für heute` : ''}.` : alarms.length ? 'Die Nachtwache hat etwas gemeldet.' : mails.length ? 'Neue Post liegt auf dem Tisch.' : events ? 'Hier ist nichts offen.' : 'Kalender gerade nicht lesbar.',
    mailOk ? '' : 'Post gerade nicht lesbar.',
    coming ? `Um ${coming.time} kommt „${clean(coming.title)}“.` : '',
  ].filter(Boolean).join(' ');
  const soon = jobs.filter((t) => t.id !== job?.id && open(t)).slice(0, 2);
  const tagNote = (t: Thing) => t === 'tisch' ? (waiting.length ? `${waiting.length} offen` : 'erledigt') : t === 'ofen' ? (!events ? 'nicht lesbar' : !events.length ? 'heute frei' : events.length === 1 ? 'Heute 1 Termin' : `Heute ${events.length} Termine`) : t === 'tuer' && alarms.length ? (alarms.length === 1 ? '1 Meldung' : `${alarms.length} Meldungen`) : `${docsAt(THINGS.find((x) => x.id === t)!.at).length} Unterlagen`.replace(/^1 .*/, '1 Unterlage');

  return (
    <div className="droom" data-testid="dept-deck" style={{ padding: 0, pointerEvents: 'auto' }}>
      <div ref={root} className="wplace" data-testid="room-mode" data-mode={mode} data-view="welt" data-light={lit} data-near={near ?? undefined} data-scene={scene ? 'plan' : 'kueche'} data-inside={inside ? 'true' : undefined} data-desk={desk ? 'true' : undefined} data-alarm={alarms.length ? 'true' : undefined}>
        {scene ? null : <div className="wplace__frame"><div className="wplace__view" style={{ ['--ox' as string]: `${near ? CAMERA[near][0] : 40}%`, ['--oy' as string]: `${near ? CAMERA[near][1] : 50}%` } as React.CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/universe/worlds/kueche.webp" alt="" draggable={false} />
          <i data-on={lit === 'backstube' ? 'true' : undefined} />
          <em className="wplace__fire" /><em className="wplace__steam" /><em className="wplace__cold" />
          {/* Fürs Zeigen und Klicken mit der Maus. Mit der Tastatur geht dasselbe über die Schilder. */}
          <svg viewBox="0 0 1672 941" preserveAspectRatio="none" aria-hidden>
            <defs><filter id="wthing-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9" /></filter></defs>
            {usable.map((t) => <g key={t.id} data-thing={t.id} data-on={t.id === hold?.id ? 'true' : undefined} onClick={() => touch(t)}><title>{t.name}</title><polygon points={t.form} filter="url(#wthing-soft)" /><polygon points={t.form} /></g>)}
          </svg>
        </div></div>}

        {/* Die Innenräume liegen schon bereit, damit beim Hineingehen nichts nachlädt. */}
        {places.map((p) => { const r = plan(p.id); return (
          <div key={p.id} className="wplace__frame wplace__in" data-on={near === p.id ? 'true' : undefined} data-testid={`inside-${p.id}`} aria-hidden><div className="wplace__view">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.img} alt="" draggable={false} />{p.id === 'backstube' ? (scene ? null : <em className="wplace__fire" />) : p.id === 'kuehlraum' && alarms.length ? <em className="wplace__cold" /> : null}
            <svg viewBox="0 0 1920 1080" preserveAspectRatio="none">
              {usable.filter((t) => r.things[t.id]).map((t) => <g key={t.id} data-thing={t.id} data-on={t.id === thing ? 'true' : undefined} onClick={() => touch(t)}><title>{nameOf(t)}</title><polygon points={r.things[t.id]!.form} filter="url(#wthing-soft)" /><polygon points={r.things[t.id]!.form} /></g>)}
              <g data-thing="raus" onClick={back}><title>Hinaus auf die Terrasse</title><polygon points={r.door.form} filter="url(#wthing-soft)" /><polygon points={r.door.form} /></g>
            </svg>
          </div></div>
        ); })}
        {/* Die Tischplatte von Nahem. */}
        <div className="wplace__frame wplace__in wplace__top" data-on={desk ? 'true' : undefined} aria-hidden><div className="wplace__view">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/universe/worlds/${scene ? 'raum' : 'kueche'}-tisch.webp`} alt="" draggable={false} />
        </div></div>
        {near && inside ? <>
          {usable.filter((t) => t.at === near && inside.things[t.id] && !desk && !((paper || memo) && t.id === 'tisch')).map((t) => { const lines = near === 'backstube' ? glance(t.id) : []; return (
            <button key={t.id} type="button" className="wplace__tag" data-lines={lines.length ? 'true' : undefined} data-testid={`thing-${t.id}`} aria-pressed={t.id === thing} style={at2(inside.things[t.id]!.tag)} onClick={() => touch(t)}><b>{nameOf(t)}</b><small>{tagNote(t.id)}</small>{lines.map(([time, text], i) => <span key={i}>{time ? <time>{time}</time> : null}{text}</span>)}</button>
          ); })}
          {!thing ? <button type="button" className="wplace__tag" data-testid="thing-raus" style={at2(inside.door.tag)} onClick={back}><b>Hinaus</b><small>{near === 'backstube' && !scene && alarms.length ? `Kühlraum: ${alarms.length === 1 ? '1 Meldung' : `${alarms.length} Meldungen`}` : scene ? 'ins Universe' : 'auf die Terrasse'}</small></button> : null}
          {paper ? (
            <article className="wplace__note" data-task style={lies} data-testid="world-paper" aria-label="Auf dem Arbeitstisch">
              <h3 ref={heading} tabIndex={-1} title={clean(paper.title)}>{clean(paper.title)}</h3>
              <p>{[roomOf(paper), open(paper) ? null : 'Erledigt', paper.assignee, open(paper) ? when(paper) : null].filter(Boolean).join(' · ')}</p>
              {failed ? <p role="alert">Das konnte nicht gespeichert werden. Bitte nochmal versuchen.</p> : null}
              {soon.length ? <ul className="wplace__soon" aria-label="Danach">{soon.map((t) => <li key={t.id}><span>{clean(t.title)}</span><small>{when(t)}</small></li>)}</ul> : null}
              <div className="wplace__acts">
                <button type="button" className="wplace__go" disabled={busy} onClick={() => void toggle(paper)}>{open(paper) ? <><Check size={16} aria-hidden /> {act(paper)}</> : 'Wieder öffnen'}</button>
                <button type="button" data-testid="paper-more" onClick={() => touch(THINGS.find((t) => t.id === 'tisch'))}>{cards.length > 1 ? `An den Tisch (${cards.length})` : 'An den Tisch'}</button>
              </div>
            </article>
          ) : memo ? (
            <article className="wplace__note" style={lies} data-testid="world-paper" aria-label={here?.name}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {near === 'kuehlraum' && alarm ? <img src="/nightwatch/eule.png" alt="Die Nachtwache" /> : null}
              <h3 ref={heading} tabIndex={-1}>{memo.title}</h3>
              {memo.text ? <p>{memo.text}</p> : null}{blind}
              <div className="wplace__acts"><button type="button" className="wplace__go" onClick={(e) => memo.run(e.currentTarget)}>{memo.go}</button>{near === 'backstube' && cards.length > 1 ? <button type="button" data-testid="paper-more" onClick={() => touch(THINGS.find((t) => t.id === 'tisch'))}>An den Tisch ({cards.length})</button> : null}</div>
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

        {desk && card ? (
          <section className="wplace__desk" data-testid="world-desk" aria-label="Arbeitstisch" onClick={(e) => { if (e.target === e.currentTarget) stepBack(); }}>
            <article key={card} className="wplace__card" data-testid="desk-card">
              {card === 'heute' ? <>
                <small>Kalender</small><h3 ref={heading} tabIndex={-1}>Heute</h3>
                <ul>{events!.slice(0, 7).map((e) => <li key={e.id}><div><span>{clean(e.title)}</span><small>{e.time}</small></div></li>)}</ul>
              </> : card === 'unterlagen' ? <>
                <small>Nachlesen</small><h3 ref={heading} tabIndex={-1}>{scene ? 'Unterlagen' : 'Rezepte & Unterlagen'}</h3>
                <ul>{recipes.slice(0, 7).map((d) => <li key={d.id}><button type="button" onClick={(e) => onDoc(d.folder, d.id, e.currentTarget)}><span>{d.name}</span><small>Öffnen</small></button></li>)}</ul>
              </> : mail ? <>
                <small>Post von {clean(mail.from ?? 'unbekannt')}</small><h3 ref={heading} tabIndex={-1}>{clean(mail.subject ?? 'Post')}</h3>
                {mail.lost ? <p>Diese Post ist noch keinem Raum zugeordnet.</p> : null}{mail.snippet ? <p>{clean(mail.snippet)}</p> : null}
                <div className="wplace__acts"><button type="button" className="wplace__go" onClick={() => onMail(mail.id)}>Lesen</button><button type="button" onClick={() => ask(`Hilf mir, auf „${clean(mail.subject ?? '')}“ zu antworten.`)}>MÔRA fragen</button></div>
              </> : bell ? <>
                <small>Nachtwache</small><h3 ref={heading} tabIndex={-1}>{clean(bell.title ?? 'Meldung')}</h3>
                {bell.summary ? <p>{clean(bell.summary)}</p> : null}
                <div className="wplace__acts"><button type="button" className="wplace__go" onClick={() => ask(`Die Nachtwache meldet „${clean(bell.title ?? '')}“. Was soll ich zuerst prüfen?`)}>Was soll ich prüfen?</button></div>
              </> : !job ? null : <>
                <small>{open(job) ? 'Aufgabe' : 'Erledigt'}</small><h3 ref={heading} tabIndex={-1}>{clean(job.title)}</h3>
                <dl>{([['Raum', roomOf(job)], ['Wer', job.assignee], ['Bis', open(job) ? when(job) : ''], ['Auftrag', job.in_case ? CASE_NAME : '']] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                {failed ? <p role="alert">Das konnte nicht gespeichert werden. Bitte nochmal versuchen.</p> : null}
                <div className="wplace__acts">
                  <button type="button" className="wplace__go" disabled={busy} onClick={() => void toggle(job)}>{open(job) ? <><Check size={16} aria-hidden /> {act(job)}</> : 'Wieder öffnen'}</button>
                  <button type="button" onClick={() => ask(`Hilf mir bei „${clean(job.title)}“. Was ist der erste Schritt?`)}>MÔRA fragen</button>
                </div>
              </>}
            </article>
            <div className="wplace__cards">
              {cards.filter((c) => c.id !== card).map((c) => (
                <button key={c.id} type="button" data-testid={`card-${c.id}`} data-done={c.sub === 'erledigt' ? 'true' : undefined} onClick={() => { setFailed(false); setPicked(c.id); }}><small>{c.kind}</small><b>{c.name}</b><span>{c.sub}</span></button>
              ))}
              <button type="button" className="wplace__rise" data-testid="desk-back" onClick={stepBack}>Zurück in den Raum</button>
            </div>
          </section>
        ) : null}

        {near && here && !desk && (thing || !inside) ? (
          <section className="wplace__sheet" data-side={inside?.side} data-testid="world-sheet" aria-label={here.name}>
            <header><span>{near === 'backstube' && hold ? `${here.name} · ${nameOf(hold)}` : here.name}</span><button type="button" aria-label={inside ? 'Schließen' : `Zurück in ${title}`} onClick={stepBack}><X size={18} /></button></header>

            {near === 'kuehlraum' && alarm ? <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="wplace__owl"><img src="/nightwatch/eule.png" alt="Die Nachtwache" /><div><h3 ref={heading} tabIndex={-1}>{clean(alarm.title || 'Offene Meldung')}</h3><p>{clean(alarm.summary ?? '')}</p></div></div>
              <div className="wplace__acts"><button type="button" className="wplace__go" onClick={() => ask(`Die Nachtwache meldet „${clean(alarm.title ?? '')}“. Was soll ich zuerst prüfen?`)}>Was soll ich prüfen?</button></div>
              {alarms.length > 1 ? <ul>{alarms.slice(1, 4).map((i) => <li key={i.id}><div><span>{clean(i.title ?? '')}</span></div></li>)}</ul> : null}
            </> : <h3 ref={heading} tabIndex={-1}>{near === 'vorrat' ? 'Was wir über den Vorrat wissen' : near === 'kuehlraum' ? 'Regeln für den Kühlraum' : thing === 'ofen' ? (events && !events.length ? 'Heute steht nichts im Kalender' : 'Heute') : thing === 'brot' ? 'Was hier zum Nachlesen liegt' : 'Hier ist nichts offen'}</h3>}

            {blind}
            {thing === 'ofen' && events?.length ? <><ul>{events.slice(0, 6).map((e) => <li key={e.id}><div><span>{clean(e.title)}</span><small>{e.time}</small></div></li>)}</ul></> : null}
            {thing === 'ofen' && !events ? <p>Kalender gerade nicht lesbar.</p> : null}
            {papers.length ? <><h4>Unterlagen</h4><ul>{papers.slice(0, 4).map((d) => <li key={d.id}><button type="button" onClick={(e) => onDoc(d.folder, d.id, e.currentTarget)}><span>{d.name}</span><small>Öffnen</small></button></li>)}</ul></> : null}
          </section>
        ) : null}

        <header className="wplace__head">
          <button type="button" className="wplace__mora" data-testid="planet-mora" onClick={() => ask(`Was braucht mich in ${title}?`)} aria-label={`MÔRA ist hier in ${title} – mit ihr sprechen`}><JadeMora size={92} mood={waiting.length ? 'waiting' : 'idle'} /></button>
          <div><h2 tabIndex={-1} data-testid="dept-heading">{title}</h2><p data-testid="mora-says">{says}</p></div>
        </header>

        <footer className="wplace__foot">
          {step ? <span className="wplace__trail" data-testid="case-trail"><b>{CASE_NAME}</b><ol>{trail.map((s, i) => <li key={s.mode} data-done={s.done ? 'true' : undefined} data-here={i === at ? 'true' : undefined}><button type="button" aria-label={s.label} title={`${s.label}: ${s.place.title}`} aria-current={i === at ? 'step' : undefined} onClick={() => { if (i !== at) onPlace(s.place.id); }}>{s.done ? <Check size={12} aria-hidden /> : null}</button></li>)}</ol></span> : null}
          {onNext && next ? <button type="button" data-testid="case-next" data-lit={lit === 'weiter' ? 'true' : undefined} onClick={onNext}>Weiter: {next.place.title} <ArrowRight size={14} aria-hidden /></button> : null}
          <nav aria-label="Ansicht"><button type="button" onClick={() => onView('werkstatt')}>Werkstatt</button><button type="button" onClick={() => onView('gedaechtnis')}>Gedächtnis</button><button type="button" onClick={onAll}>Alles</button></nav>
        </footer>
      </div>
    </div>
  );
}
