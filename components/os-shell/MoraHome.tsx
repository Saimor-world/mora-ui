'use client';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mail, CalendarDays, Circle, FileText, History, ShieldCheck, Check } from 'lucide-react';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import { openOriginalMail } from '@/features/post/originalMail';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import { flyToPlanet, visiblePlanets } from '@/lib/mora/planetFlight';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import { MORA_FETCH_EVENT, busiest, moraFetch, releases, traces, type Row } from '@/lib/mora/moraHome';
import { JadeMora } from '@/components/world/JadeMora';
import { deskPlace } from '@/lib/mora/desk';
import { WorkDesk } from './WorkDesk';
import './mora-home.css';

/**
 * Wo MÔRA gerade ist: dort, wo du arbeitest – nie an zwei Orten.
 * universe: ruhig im Raum über dem Wasser · deck: neben dem geöffneten Planeten · work: neben der Arbeitsfläche.
 */
export type MoraZone = 'universe' | 'deck' | 'work';
export type MoraGeo = { cx: number; cy: number; r: number; portrait: boolean; zone: MoraZone; side: 1 | -1; holo?: boolean; ey?: number };
type Box = { left: number; top: number; width: number; height?: number };
const clamp = (a: number, v: number, b: number) => Math.max(a, Math.min(b, v));
export function moraGeometry(vw: number, vh: number, heart: Box | null, zone: MoraZone = 'universe', area: Box | null = null, bridge = false): MoraGeo | null {
  if (vw < 768) return null;
  const portrait = vh > vw * 1.05;
  if (zone !== 'universe') {
    if (!area || !area.width) return null;
    const r = zone === 'deck' ? 22 : 18, h = area.height ?? 0, right = area.left + area.width;
    // Begleitend: neben der Fläche, nie darüber. Kein Platz rechts → links. Kein Platz → zurückgezogen in die Ecke.
    if (right + r * 2 + 28 < vw) return { cx: Math.round(right + r + 18), cy: Math.round(area.top + h * 0.62), r, portrait, zone, side: 1 };
    if (area.left > r * 2 + 28) return { cx: Math.round(area.left - r - 18), cy: Math.round(area.top + h * 0.62), r, portrait, zone, side: -1 };
    if (area.top + h + r * 2 + 120 < vh) return { cx: Math.round(right - r - 24), cy: Math.round(area.top + h + r + 18), r, portrait, zone, side: -1 };
    return { cx: Math.round(right - r - 10), cy: Math.round(area.top + h - r - 10), r: 14, portrait, zone, side: -1 };
  }
  if (!heart) return null;
  const r = Math.round(clamp(28, Math.min(vw, vh) * 0.04, 42));
  const cx0 = Math.round(portrait ? vw / 2 : heart.left + heart.width / 2);
  // Auf der Brücke: Projektion aus dem Emitter am Brückenrand (Hologramm). Sonst: frei im Raum über dem Wasser.
  if (bridge) { const ey = Math.round(heart.top + 4); return { cx: cx0, cy: ey - r - 22, r, portrait, zone, side: 1, holo: true, ey }; }
  const cy = Math.round(heart.top - (portrait ? 96 : 92) - r);
  return { cx: Math.round(portrait ? vw / 2 : heart.left + heart.width / 2), cy, r, portrait, zone, side: 1 };
}
export const MORA_BRIDGE_ATTR = 'data-mora-bridge';
const zoneNow = (): MoraZone => { const w = document.documentElement.getAttribute('data-os-work'); return !w ? 'universe' : w === 'deck' ? 'deck' : 'work'; };
export function useMoraHome(heart: React.RefObject<HTMLElement | null>, enabled: boolean): MoraGeo | null {
  const [geo, setGeo] = useState<MoraGeo | null>(null);
  useLayoutEffect(() => {
    if (!enabled) { setGeo(null); return; }
    let last = '';
    const measure = () => {
      const zone = zoneNow();
      const h = heart.current?.getBoundingClientRect();
      const areaEl = zone === 'deck' ? document.querySelector('.ws-station .ws-room-door') : zone === 'work' ? document.querySelector('[data-testid="work-surface"]') : null;
      const a = areaEl?.getBoundingClientRect();
      const g = moraGeometry(window.innerWidth, window.innerHeight, h && h.width ? h : null, zone, a && a.width ? a : null, zone === 'universe' && document.documentElement.hasAttribute(MORA_BRIDGE_ATTR));
      const sig = JSON.stringify(g); if (sig !== last) { last = sig; setGeo(g); }
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (heart.current && ro) ro.observe(heart.current);
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => { measure(); window.setTimeout(measure, 450); window.setTimeout(measure, 1100); }) : null;
    mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-os-work', MORA_BRIDGE_ATTR] });
    window.addEventListener('resize', measure);
    const t = window.setInterval(measure, 900);
    return () => { ro?.disconnect(); mo?.disconnect(); window.removeEventListener('resize', measure); window.clearInterval(t); };
  }, [heart, enabled]);
  return geo;
}

/** Ein echtes Arbeitsobjekt neben ihr: Mail, Termin, Dokument, Eintrag – oder Spur/Freigabe mit Beleg. */
type Obj = { id: string; kind: Row['kind'] | 'trace' | 'release'; title: string; meta: string; excerpt?: string; mailId?: string; date?: string };
type Choice = { obj: Obj; planet: string; name: string; x: number; y: number };
const FREIGABE_KEY = 'saimor.mora.freigaben.v1';
const PLACE_KEY = 'saimor.mora.vorgemerkt.v1';
const ICON = { mail: Mail, event: CalendarDays, task: Circle, doc: FileText, trace: History, release: ShieldCheck } as const;
const KIND = { mail: 'Mail', event: 'Termin', task: 'Eintrag', doc: 'Dokument', trace: 'Spur', release: 'Freigabe' } as const;
const store = (k: string, v: unknown) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* nur im Speicher */ } };
const load = <T,>(k: string, d: T): T => { try { return JSON.parse(sessionStorage.getItem(k) || 'null') ?? d; } catch { return d; } };

type Props = { geo: MoraGeo; snapshot: TodaySnapshot | null; onNavigate: (id: string) => void; onMora?: () => void; place: string };

/**
 * Gesten (eine Bedeutung je Geste):
 * Tippen = öffnen, wo es hingehört · Ziehen auf einen Planeten = ablegen (verschieben / verknüpfen / nur anzeigen)
 * · Zurück zu MÔRA ziehen = weglegen · Escape / außerhalb tippen = alles weglegen. Nichts blockiert, alles unterbrechbar.
 */
export function MoraHome({ geo, snapshot, onNavigate, onMora, place }: Props) {
  const [objs, setObjs] = useState<Obj[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [beat, setBeat] = useState(0);
  const [say, setSay] = useState('');
  const [attentive, setAttentive] = useState(false);
  const [decided, setDecided] = useState<Record<string, true>>({});
  const [choice, setChoice] = useState<Choice | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; target: { id: string; name: string } | null; home: boolean } | null>(null);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => () => clear(), []);
  useEffect(() => { setDecided(load(FREIGABE_KEY, {})); }, []);
  const trail = useMemo(() => traces(snapshot, 3), [snapshot]);
  const waiting = useMemo(() => releases(snapshot).slice(0, 3), [snapshot]);
  const { cx, cy, r, portrait, zone, side } = geo;

  // Erscheinen an einem neuen Ort: kurzer Lichtstrahl, dann nur noch sie.
  useEffect(() => { setBeat(b => b + 1); }, [zone]);
  // Aufmerksam: wenn du sie ansprichst (Funkfeld) oder sie gerade etwas bringt.
  useEffect(() => {
    const on = (e: FocusEvent) => setAttentive(!!(e.target as HTMLElement)?.closest?.('.flight-radio'));
    const off = (e: FocusEvent) => { if ((e.target as HTMLElement)?.closest?.('.flight-radio')) setAttentive(false); };
    document.addEventListener('focusin', on); document.addEventListener('focusout', off);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
  }, []);
  // Wo du arbeitest, ist sie: Brücke (Listen, Fokus, Kalender) → Hologramm auf der Brücke; Himmel/Planeten → zurück in den Raum.
  useEffect(() => {
    const root = document.documentElement;
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!t?.closest || t.closest('.mh-obj,.mh-choice,.bridge__mora,.flight-radio,.bridge__pill,.bridge__ask')) return;
      if (t.closest('.bridge__deck,.bridge__inst,.bridge__heart')) root.setAttribute(MORA_BRIDGE_ATTR, 'true');
      else if (t.closest('.os-shell')) root.removeAttribute(MORA_BRIDGE_ATTR);
    };
    window.addEventListener('pointerdown', down, true);
    return () => { window.removeEventListener('pointerdown', down, true); root.removeAttribute(MORA_BRIDGE_ATTR); };
  }, []);
  useEffect(() => { setBeat(b => b + 1); const b = document.querySelector<HTMLElement>('.bridge__mora--home'); if (b) { if (geo.holo) b.dataset.holo = 'true'; else delete b.dataset.holo; } }, [geo.holo]);
  const state = zone === 'work' ? (r < 16 ? 'zurueckgezogen' : 'begleitend') : zone === 'deck' ? 'begleitend' : attentive || objs.length ? 'aufmerksam' : 'anwesend';
  useEffect(() => { const b = document.querySelector<HTMLElement>('.bridge__mora--home'); if (b) b.dataset.state = state; }, [state]);

  const putAway = useCallback(() => {
    clear(); setChoice(null); setSay('');
    setLeaving(true);
    later(() => { setObjs([]); setLeaving(false); }, 320);
  }, []);
  const bring = useCallback((next: Obj[], line = '') => {
    clear(); setChoice(null); setLeaving(false); setSay(line); setObjs(next); setBeat(b => b + 1);
  }, []);

  const handle = useCallback((line: string): boolean => {
    const f = moraFetch(line, snapshot);
    if (f.kind === 'none') return false;
    if (f.kind === 'los') {
      const b = busiest(snapshot);
      const target = b && visiblePlanets().find(x => x.id === b.id || x.name === b.name);
      if (!b || !target || place !== 'universe') return false;
      clear(); setObjs([]); setSay(`Bei ${b.name} ist am meisten los.`);
      flyToPlanet(target.id, universeNavigationScope(), () => setSay(''));
      return true;
    }
    if (f.kind === 'spuren') bring(trail.map(t => ({ id: t.id, kind: 'trace', title: t.text, meta: t.time ? `${t.time} · Beleg: Originalmail` : 'Beleg: Originalmail', mailId: t.evidence?.id })), trail.length ? '' : 'Seit heute Morgen ist nichts Neues angekommen.');
    else if (f.kind === 'freigabe') bring(waiting.map(w => ({ id: w.id, kind: 'release', title: w.title, meta: w.why, mailId: w.evidence.id })), waiting.length ? '' : 'Nichts wartet auf dich.');
    else if (f.kind === 'items') bring(f.items.map((r: Row) => ({ id: r.id, kind: r.kind, title: r.title, meta: r.meta, excerpt: r.excerpt, date: r.date, mailId: r.kind === 'mail' ? r.id : undefined })));
    return true;
  }, [snapshot, place, trail, waiting, bring]);

  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ line: string; handled: boolean }>).detail; if (d && handle(d.line)) d.handled = true; };
    window.addEventListener(MORA_FETCH_EVENT, on);
    return () => window.removeEventListener(MORA_FETCH_EVENT, on);
  }, [handle]);
  useEffect(() => { if (zone !== 'universe' && objs.length) putAway(); }, [zone]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!objs.length && !choice) return;
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (choice) setChoice(null); else putAway(); };
    const down = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.mh-obj,.mh-choice,.flight-radio,.au-sheet,.au-win,.au-pebble')) putAway(); };
    window.addEventListener('keydown', key, true); window.addEventListener('pointerdown', down, true);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('pointerdown', down, true); };
  }, [objs.length, choice, putAway]);

  /** Tippen: dort öffnen, wo es hingehört. */
  const open = (o: Obj) => {
    clear(); setObjs([]); setChoice(null); setSay('');
    if (o.mailId) openOriginalMail(o.mailId);
    else if (o.kind === 'event') openLegacyApp('calendar', { date: o.date });
    else if (o.kind === 'task') onNavigate('today');
    else if (o.kind === 'doc') openLegacyApp('document', { nodeId: o.id });
  };
  const place_ = (c: Choice, how: 'verschieben' | 'verknuepfen' | 'anzeigen') => {
    setChoice(null);
    if (how === 'anzeigen') { setObjs([]); flyToPlanet(c.planet, universeNavigationScope(), () => undefined); return; }
    // Vorschau: nur lokal vorgemerkt. In CORE wird nichts verschoben oder verknüpft.
    const all = load<Record<string, string>>(PLACE_KEY, {}); all[c.obj.id] = `${how}:${c.planet}`; store(PLACE_KEY, all);
    setObjs(os => os.filter(x => x.id !== c.obj.id));
    setSay(`${how === 'verschieben' ? 'Zum Verschieben' : 'Zum Verknüpfen'} mit ${c.name} vorgemerkt · nur lokal, nichts gespeichert`);
    later(() => setSay(''), 3600);
  };

  const near = (x: number, y: number) => Math.hypot(x - cx, y - cy) < r * 2.2;
  const planetAt = (x: number, y: number) => {
    for (const el of document.elementsFromPoint?.(x, y) ?? []) { const b = (el as HTMLElement).closest?.<HTMLElement>('[data-planet-key]'); if (b?.dataset.planetKey) return { id: b.dataset.planetKey, name: b.dataset.planetName || '' }; }
    return null;
  };
  const start = useRef<{ x: number; y: number; id: string; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent, o: Obj) => {
    if ((e.target as HTMLElement).closest('.mh-obj__act')) return;
    start.current = { x: e.clientX, y: e.clientY, id: o.id, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current; if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.moved && Math.hypot(dx, dy) < 8) return;
    s.moved = true;
    setDrag({ id: s.id, dx, dy, target: place === 'universe' ? planetAt(e.clientX, e.clientY) : null, home: near(e.clientX, e.clientY) });
  };
  const onUp = (e: React.PointerEvent, o: Obj) => {
    const s = start.current; start.current = null;
    if (!s) return;
    if (!s.moved) { open(o); return; }
    const d = drag; setDrag(null);
    if (d?.home) { const rest = objs.filter(x => x.id !== o.id); if (rest.length) setObjs(rest); else putAway(); return; }
    if (d?.target) { setChoice({ obj: o, planet: d.target.id, name: d.target.name, x: e.clientX, y: e.clientY }); return; }
    // Freier Raum: hier ablegen. Es bleibt liegen (auch nach Neuladen), bis du es wegräumst.
    if (zone === 'universe' && (o.kind === 'mail' || o.kind === 'doc' || o.kind === 'event' || o.kind === 'task')) {
      deskPlace({ id: o.id, kind: o.kind, title: o.title, meta: o.meta, excerpt: o.excerpt, mailId: o.mailId, date: o.date, x: e.clientX / window.innerWidth - 0.08, y: e.clientY / window.innerHeight - 0.05 });
      const rest = objs.filter(x => x.id !== o.id); setObjs(rest);
    }
  };

  // Neben ihrem Licht: eine kleine, ruhige Spalte echter Objekte (höchstens drei).
  const w = 232, gapY = 10;
  const heights = objs.map(o => (o.excerpt ? 108 : 74) + (o.kind === 'release' ? 34 : 0));
  const total = heights.reduce((a, b) => a + b, 0) + gapY * Math.max(0, objs.length - 1);
  const left0 = portrait ? cx - w / 2 : cx + r + 26;
  let top0 = portrait ? cy - r - 24 - total : cy - total / 2;
  const style = { '--cx': cx + 'px', '--cy': cy + 'px', '--r': r + 'px', '--ey': (geo.ey ?? cy + r + 22) + 'px' } as React.CSSProperties;

  const body = <div className="mh" style={style} data-zone={zone} data-state={state} data-holo={geo.holo ? 'true' : undefined} data-portrait={portrait ? 'true' : undefined} data-testid="mora-home">
    {geo.holo ? <><span className="mh-emitter" aria-hidden /><span className="mh-cone" aria-hidden /></> : null}
    {zone === 'universe' ? <WorkDesk mora={{ cx, cy, r }} onNavigate={onNavigate} snapshot={snapshot} /> : null}
    {beat ? <span key={beat} className="mh-beam" aria-hidden /> : null}
    {zone !== 'universe' ? <button type="button" className="mh-self" data-state={state} style={{ left: cx - r, top: cy - r, width: r * 2, height: r * 2 }} onClick={onMora} aria-label="MÔRA" title="MÔRA" data-testid="mora-here">
      <JadeMora size={r * 2} />
    </button> : null}
    {say ? <p className="mh-say" role="status" style={{ left: cx, top: cy + r + 14 }}>{say}</p> : null}
    {objs.length ? <div className="mh-objs" role="group" aria-label="Von MÔRA gebracht" data-testid="mora-hand" data-away={leaving ? 'true' : undefined}>
      {objs.map((o, i) => {
        const Icon = ICON[o.kind];
        const d = drag?.id === o.id ? drag : null;
        const done = o.kind === 'release' && decided[o.id];
        const top = top0; top0 += heights[i] + gapY;
        return <div key={o.id} className="mh-obj" role="button" tabIndex={0} data-kind={o.kind} data-testid={`mora-card-${o.id}`}
          data-drag={d ? 'true' : undefined} data-drop={d?.home ? 'home' : d?.target ? 'planet' : undefined}
          aria-label={`${KIND[o.kind]}: ${o.title}`}
          style={{ left: left0, top, width: w, '--i': i, '--fx': `${cx - (left0 + w / 2)}px`, '--fy': `${cy - (top + heights[i] / 2)}px`,
            ...(d ? { transform: `translate(${d.dx}px, ${d.dy}px) scale(${d.home ? .6 : 1.03})` } : {}) } as React.CSSProperties}
          onPointerDown={e => onDown(e, o)} onPointerMove={onMove} onPointerUp={e => onUp(e, o)} onPointerCancel={() => { start.current = null; setDrag(null); }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(o); } }}>
          <span className="mh-obj__k"><Icon size={12} aria-hidden />{KIND[o.kind]}{o.kind === 'mail' || o.kind === 'event' || o.kind === 'doc' || o.kind === 'task' ? <em>{o.meta}</em> : null}</span>
          <b>{o.title}</b>
          {o.excerpt ? <p>{o.excerpt}</p> : o.kind === 'trace' || o.kind === 'release' ? <small>{o.meta}</small> : null}
          {o.kind === 'release' ? (done ? <span className="mh-obj__ok"><Check size={12} aria-hidden /> freigegeben · lokal</span>
            : <button type="button" className="mh-obj__act" onClick={e => { e.stopPropagation(); setDecided(x => { const n = { ...x, [o.id]: true as const }; store(FREIGABE_KEY, n); return n; }); }}>Freigeben</button>) : null}
        </div>;
      })}
    </div> : null}
    {d0(drag) ? <span className="mh-drophint" style={{ left: cx, top: cy - r - 22 }} aria-hidden>{drag!.home ? 'Loslassen: weglegen' : drag!.target ? `Loslassen: zu ${drag!.target.name}` : ''}</span> : null}
    {choice ? <div className="mh-choice" role="dialog" aria-label={`${choice.obj.title} bei ${choice.name} ablegen`} style={{ left: clamp(12, choice.x - 110, window.innerWidth - 232), top: clamp(12, choice.y + 14, window.innerHeight - 160) }} data-testid="mora-choice">
      <small>{choice.name}</small>
      <button type="button" onClick={() => place_(choice, 'verschieben')}>Verschieben</button>
      <button type="button" onClick={() => place_(choice, 'verknuepfen')}>Verknüpfen</button>
      <button type="button" data-primary="true" onClick={() => place_(choice, 'anzeigen')}>Nur anzeigen</button>
    </div> : null}
  </div>;
  return typeof document !== 'undefined' ? createPortal(body, document.body) : body;
}
const d0 = (d: { home: boolean; target: unknown } | null) => !!d && (d.home || !!d.target);
