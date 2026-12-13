'use client';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Mail, CalendarDays, ListChecks, FileText, Landmark, Radar, X, ArrowUpRight, History, ShieldCheck, Check, Clock } from 'lucide-react';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import { openOriginalMail } from '@/features/post/originalMail';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import { flyToPlanet, visiblePlanets } from '@/lib/mora/planetFlight';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import {
  MORA_INTENT_EVENT, busiest, docRows, eventRows, mailRows, releases, taskRows, traces, FINANCE_DEPT,
  type MoraIntent, type Row,
} from '@/lib/mora/moraHome';
import './mora-home.css';

/** Wo MÔRA wohnt: Mitte (Viewport-px) und Radius. Quer: über dem Fokusfeld; hoch: in der Mulde des Decks. */
export type MoraGeo = { cx: number; cy: number; r: number; portrait: boolean };
const clamp = (a: number, v: number, b: number) => Math.max(a, Math.min(b, v));
export function moraGeometry(vw: number, vh: number, heart: { left: number; top: number; width: number } | null): MoraGeo | null {
  if (!heart || vw < 768) return null;
  const portrait = vh > vw * 1.05;
  if (portrait) { const r = Math.round(clamp(60, vw * 0.095, 92)); return { cx: Math.round(vw / 2), cy: Math.round(heart.top + 58), r, portrait }; }
  const r = Math.round(clamp(60, vw * 0.068, 104));
  return { cx: Math.round(heart.left + heart.width / 2), cy: Math.round(heart.top - r - 6), r, portrait };
}
export function useMoraHome(heart: React.RefObject<HTMLElement | null>, enabled: boolean): MoraGeo | null {
  const [geo, setGeo] = useState<MoraGeo | null>(null);
  useLayoutEffect(() => {
    if (!enabled) { setGeo(null); return; }
    let last = '';
    const measure = () => {
      const h = heart.current?.getBoundingClientRect();
      const g = moraGeometry(window.innerWidth, window.innerHeight, h && h.width ? h : null);
      const sig = JSON.stringify(g); if (sig !== last) { last = sig; setGeo(g); }
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (heart.current && ro) ro.observe(heart.current);
    window.addEventListener('resize', measure);
    const t = window.setInterval(measure, 1200);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); window.clearInterval(t); };
  }, [heart, enabled]);
  return geo;
}

const TOOLS: { id: MoraIntent; label: string; Icon: typeof Mail; angle: number }[] = [
  { id: 'mails', label: 'Post', Icon: Mail, angle: 198 },
  { id: 'termine', label: 'Termine', Icon: CalendarDays, angle: 160 },
  { id: 'aufgaben', label: 'Aufgaben', Icon: ListChecks, angle: 124 },
  { id: 'dokumente', label: 'Dokumente', Icon: FileText, angle: 56 },
  { id: 'finanzen', label: 'Finanzen', Icon: Landmark, angle: 20 },
  { id: 'los', label: 'Wo ist am meisten los?', Icon: Radar, angle: -18 },
];
const TITLE: Record<MoraIntent, string> = { mails: 'Post', termine: 'Termine', aufgaben: 'Aufgaben', dokumente: 'Dokumente', finanzen: 'Finanzen & Recht', los: 'Lage' };
type Panel = MoraIntent | 'spuren' | 'freigabe';
type Phase = 'idle' | 'work' | 'open' | 'closing';
const FREIGABE_KEY = 'saimor.mora.freigaben.v1';
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type Props = { geo: MoraGeo; snapshot: TodaySnapshot | null; onNavigate: (id: string) => void; place: string };

/** MÔRAs Zuhause: Hologramm-Kegel aus dem Dock, Werkzeuge in Reichweite, Spuren und Freigaben, Projektionen aus ihrem Körper. */
export function MoraHome({ geo, snapshot, onNavigate, place }: Props) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [tool, setTool] = useState<Panel | null>(null);
  const [say, setSay] = useState('');
  const [decided, setDecided] = useState<Record<string, 'ok' | 'later'>>({});
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, reduced() ? 0 : ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { try { setDecided(JSON.parse(sessionStorage.getItem(FREIGABE_KEY) || '{}') || {}); } catch { /* lokal leer */ } }, []);
  const decide = (id: string, v: 'ok' | 'later') => setDecided(d => { const n = { ...d, [id]: v }; try { sessionStorage.setItem(FREIGABE_KEY, JSON.stringify(n)); } catch { /* nur im Speicher */ } return n; });

  useEffect(() => { const b = document.querySelector<HTMLElement>('.bridge__mora--home'); if (!b) return; if (phase === 'work') b.dataset.work = 'true'; else delete b.dataset.work; }, [phase]);
  const trail = useMemo(() => traces(snapshot), [snapshot]);
  const waiting = useMemo(() => releases(snapshot), [snapshot]);
  const open = waiting.filter(r => decided[r.id] !== 'ok');

  const close = useCallback(() => {
    if (phase !== 'open' && phase !== 'work') return;
    timers.current.forEach(clearTimeout); timers.current = [];
    setPhase('closing'); setTool(null);
    later(() => { setPanel(null); setPhase('idle'); }, 460);
  }, [phase]);

  const run = useCallback((p: Panel) => {
    timers.current.forEach(clearTimeout); timers.current = [];
    setSay('');
    if (p === 'los') {
      const b = busiest(snapshot);
      const target = b && visiblePlanets().find(x => x.id === b.id || x.name === b.name);
      setPanel(null); setTool('los'); setPhase('work');
      if (!b) { setSay('Mir fehlt gerade die Lage. Lade die Daten neu.'); later(() => { setTool(null); setPhase('idle'); }, 2600); return; }
      setSay(`Bei ${b.name} ist am meisten los: ${[b.mails && `${b.mails} neue Mails`, b.tasks && `${b.tasks} offene Einträge`, b.events && `${b.events} Termin${b.events > 1 ? 'e' : ''}`].filter(Boolean).join(', ')}.${target ? ' Ich fliege hin.' : ''}`);
      later(() => {
        setTool(null); setPhase('idle');
        if (target && place === 'universe') flyToPlanet(target.id, universeNavigationScope(), () => setSay(''));
        else later(() => setSay(''), 3200);
      }, 1500);
      return;
    }
    setPanel(p); setTool(p); setPhase('work');
    later(() => setPhase('open'), 1100);
    later(() => setTool(null), 1900);
  }, [snapshot, place]);

  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<MoraIntent>).detail; if (d) run(d); };
    window.addEventListener(MORA_INTENT_EVENT, on);
    return () => window.removeEventListener(MORA_INTENT_EVENT, on);
  }, [run]);
  useEffect(() => {
    if (!panel) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const down = (e: PointerEvent) => { const t = e.target as HTMLElement; if (!t.closest('.mh-proj,.mh-tool,.mh-pebble,.bridge__mora,.flight-radio')) close(); };
    window.addEventListener('keydown', key, true); window.addEventListener('pointerdown', down, true);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('pointerdown', down, true); };
  }, [panel, close]);

  const { cx, cy, r, portrait } = geo;
  const toolR = r + 40;
  const pebbleDx = portrait ? Math.min(250, cx - 120) : r * 2 + 150;
  const pebbleY = portrait ? cy - r - 86 : cy - 18;
  const go = (row: Row) => {
    close();
    if (row.kind === 'mail') openOriginalMail(row.id);
    else if (row.kind === 'task') onNavigate('today');
    else if (row.kind === 'event') openLegacyApp('calendar', { date: row.date });
    else openLegacyApp('document', { nodeId: row.id });
  };
  const rows: Row[] = !panel ? [] : panel === 'mails' ? mailRows(snapshot) : panel === 'termine' ? eventRows(snapshot) : panel === 'aufgaben' ? taskRows(snapshot)
    : panel === 'dokumente' ? docRows(snapshot) : panel === 'finanzen' ? [...taskRows(snapshot, 3, FINANCE_DEPT), ...docRows(snapshot, 3, FINANCE_DEPT)] : [];
  const lead = !panel ? '' : panel === 'mails' ? (() => { const n = snapshot?.mail.items.filter(m => !m.read).length ?? 0; return n ? `${n} ungelesen. Die neuesten habe ich schon den Abteilungen zugeordnet.` : 'Alles gelesen.'; })()
    : panel === 'termine' ? (snapshot?.calendar.next_event ? `Als Nächstes: ${snapshot.calendar.next_event.time ?? ''} ${snapshot.calendar.next_event.title}`.replace(/\s+/g, ' ') : 'Heute ist nichts mehr eingetragen.')
    : panel === 'aufgaben' ? `${rows.length ? 'Das liegt oben auf.' : 'Nichts offen.'}`
    : panel === 'dokumente' ? 'Unterlagen der Abteilungen, die heute Post bekommen haben.'
    : panel === 'finanzen' ? 'Offene Einträge und Unterlagen aus Finanzen & Recht.'
    : panel === 'spuren' ? 'Was ich weitergeführt habe, während du weg warst. Jede Spur mit Beleg.'
    : panel === 'freigabe' ? 'Das habe ich vorbereitet. Es geht erst weiter, wenn du es freigibst.' : '';
  const full: Record<string, [string, () => void]> = {
    mails: ['Post öffnen', () => { close(); onNavigate('post'); }], termine: ['Kalender öffnen', () => { close(); openLegacyApp('calendar'); }],
    aufgaben: ['Heute öffnen', () => { close(); onNavigate('today'); }], finanzen: ['Abteilung anfliegen', () => { close(); const t = visiblePlanets().find(p => p.id === FINANCE_DEPT); if (t) flyToPlanet(t.id, universeNavigationScope(), () => undefined); }],
  };
  const ToolIcon = TOOLS.find(t => t.id === tool)?.Icon ?? (tool === 'spuren' ? History : tool === 'freigabe' ? ShieldCheck : null);
  const projW = portrait ? Math.min(660, window.innerWidth - 40) : Math.min(700, window.innerWidth * 0.56);
  const projBottom = cy - r - 22;
  const style = { '--cx': cx + 'px', '--cy': cy + 'px', '--r': r + 'px' } as React.CSSProperties;

  return <div className="mh" style={style} data-phase={phase} data-portrait={portrait ? 'true' : undefined} data-testid="mora-home">
    <span className="mh-cone" aria-hidden><i /><i /></span>
    <span className="mh-emitter" aria-hidden />
    <svg className="mh-threads" aria-hidden width="100%" height="100%">
      {[-1, 1].map(s => { const x2 = cx + s * pebbleDx, y2 = pebbleY; return <path key={s} d={`M${cx + s * r * 0.86},${cy + r * 0.2} Q${cx + s * (pebbleDx * 0.55)},${Math.max(y2, cy) + r * 0.7} ${x2 - s * 60},${y2 + 22}`} />; })}
    </svg>
    <span className="mh-orbit" data-on={ToolIcon ? 'true' : undefined} aria-hidden>{ToolIcon ? <i><ToolIcon size={18} strokeWidth={1.8} /></i> : null}</span>
    {TOOLS.map(t => {
      const a = (t.angle * Math.PI) / 180, x = cx + toolR * Math.cos(a), y = cy - toolR * Math.sin(a);
      return <button key={t.id} type="button" className="mh-tool" data-tool={t.id} data-on={tool === t.id || panel === t.id ? 'true' : undefined} style={{ left: x, top: y }}
        aria-label={`MÔRA: ${t.label}`} title={t.label} onClick={() => (panel === t.id && phase === 'open' ? close() : run(t.id))} data-testid={`mora-tool-${t.id}`}>
        <t.Icon size={18} strokeWidth={1.75} aria-hidden />
      </button>;
    })}
    <button type="button" className="mh-pebble" data-side="left" style={{ left: cx - pebbleDx, top: pebbleY }} data-on={panel === 'spuren' ? 'true' : undefined}
      onClick={() => (panel === 'spuren' && phase === 'open' ? close() : run('spuren'))} data-testid="mora-spuren" aria-label={`Während du weg warst: ${trail.length} Spuren`}>
      <History size={16} aria-hidden /><span><small>Während du weg warst</small><b>{trail.length ? `${trail.length} Spuren mit Beleg` : 'Keine neuen Spuren'}</b></span>
    </button>
    <button type="button" className="mh-pebble" data-side="right" data-tone={open.length ? 'warm' : undefined} style={{ left: cx + pebbleDx, top: pebbleY }} data-on={panel === 'freigabe' ? 'true' : undefined}
      onClick={() => (panel === 'freigabe' && phase === 'open' ? close() : run('freigabe'))} data-testid="mora-freigabe" aria-label={`Wartet auf deine Freigabe: ${open.length}`}>
      <ShieldCheck size={16} aria-hidden /><span><small>Wartet auf dich</small><b>{open.length ? `${open.length} Freigaben` : 'Nichts offen'}</b></span>
    </button>
    {say ? <p className="mh-say" role="status" style={{ left: cx, top: cy - r - 34 }}>{say}</p> : null}
    {panel && phase !== 'idle' ? <section className="mh-proj" role="dialog" aria-label={`MÔRA zeigt: ${panel === 'spuren' ? 'Spuren' : panel === 'freigabe' ? 'Freigaben' : TITLE[panel]}`} data-testid="mora-projection"
      data-show={phase === 'open' ? 'true' : undefined} data-closing={phase === 'closing' ? 'true' : undefined}
      style={{ left: cx - projW / 2, width: projW, bottom: `calc(100vh - ${projBottom}px)`, maxHeight: Math.max(220, projBottom - (portrait ? 90 : 64)), '--ox': projW / 2 + 'px' } as React.CSSProperties}>
      <span className="mh-proj__scan" aria-hidden />
      <header>
        <small>MÔRA zeigt</small>
        <h3>{panel === 'spuren' ? 'Während du weg warst' : panel === 'freigabe' ? 'Wartet auf deine Freigabe' : TITLE[panel]}</h3>
        <p>{lead}</p>
        <button type="button" className="mh-x" onClick={close} aria-label="Zurück zu MÔRA" data-testid="mora-projection-close"><X size={18} aria-hidden /></button>
      </header>
      {panel === 'spuren' ? <ol className="mh-list">{trail.map(t => <li key={t.id}><span className="mh-time"><Clock size={12} aria-hidden />{t.time || '—'}</span><span className="mh-text">{t.text}</span>
          {t.evidence ? <button type="button" className="mh-ev" onClick={() => { close(); openOriginalMail(t.evidence!.id); }}>{t.evidence.label}<ArrowUpRight size={13} aria-hidden /></button> : null}</li>)}
          {!trail.length ? <li className="mh-empty">Seit heute Morgen ist nichts Neues angekommen.</li> : null}</ol>
      : panel === 'freigabe' ? <ol className="mh-list">{waiting.map(w => <li key={w.id} data-done={decided[w.id] === 'ok' ? 'true' : undefined}>
          <span className="mh-text"><b>{w.title}</b><small>{w.why}</small></span>
          <button type="button" className="mh-ev" onClick={() => { close(); openOriginalMail(w.evidence.id); }}>{w.evidence.label}<ArrowUpRight size={13} aria-hidden /></button>
          {decided[w.id] === 'ok' ? <span className="mh-ok"><Check size={14} aria-hidden /> freigegeben · lokal vermerkt</span>
            : <span className="mh-acts"><button type="button" data-primary="true" onClick={() => decide(w.id, 'ok')}>Freigeben</button><button type="button" onClick={() => decide(w.id, 'later')} data-on={decided[w.id] === 'later' ? 'true' : undefined}>{decided[w.id] === 'later' ? 'Später ✓' : 'Später'}</button></span>}
        </li>)}{!waiting.length ? <li className="mh-empty">Nichts wartet auf dich.</li> : null}</ol>
      : <ol className="mh-list">{rows.map(row => <li key={row.kind + row.id}><button type="button" className="mh-row" onClick={() => go(row)} data-testid={`mora-row-${row.id}`}>
          <i data-unread={row.unread ? 'true' : undefined} data-late={row.late ? 'true' : undefined} aria-hidden /><span className="mh-text"><b>{row.title}</b><small>{row.meta}</small></span><ArrowUpRight size={14} aria-hidden /></button></li>)}
          {!rows.length ? <li className="mh-empty">Dazu liegt gerade nichts vor.</li> : null}</ol>}
      {panel in full ? <footer><button type="button" className="mh-full" onClick={full[panel][1]}>{full[panel][0]}<ArrowUpRight size={14} aria-hidden /></button></footer> : null}
    </section> : null}
  </div>;
}
