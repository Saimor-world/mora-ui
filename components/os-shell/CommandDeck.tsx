'use client';
import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUp, Check, Grid2X2, Keyboard, Mail, RotateCcw, Timer, SunMoon, Orbit } from 'lucide-react';
import { JadeMora } from '@/components/world/JadeMora';
import type { SpiritMood } from '@/components/world/MoraSpirit';
import type { FeatureManifest } from '@/features/types';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { SCENES, sceneFor, greetingFor, greetingForPhase, type SceneId } from '@/lib/os-prototype/scene';
import { useScopedToday } from '@/lib/os/useScopedToday';
import { attentionTotal, topAttention, departmentLines, departmentPulse, isoDay, type MindAction, type MindNudge } from '@/lib/mora/localMind';
import { AttentionThreads, DayArc, usePlanetPulse, type ThreadLink } from './DeckInstruments';
import { ThingSheet, useThingSheet } from '@/features/board/ThingSheet';
import { signalKey } from '@/lib/links/signalKey';
import { useLocalMindEnabled, useMindContext } from '@/lib/mora/useMindContext';
import { NeedsList } from './NeedsList';
import { PlanetPreview } from './PlanetPreview';
import { DataSky } from './DataSky';
import { CrewChip } from './CrewPanel';
import { useDemoPhase } from '@/lib/os-prototype/skyClock';
import { usePlanetAim } from '@/lib/universe/planetAim';
import { useMoraPresence } from '@/lib/mora/moraPresence';
import { getMoraPresence, setMoraPresence, MORA_STATE_LABEL, useMoraPresence as useMoraState } from '@/lib/universe/moraPresence';
import { useDemoEntry } from '@/lib/os-prototype/useDemoEntry';
import { teamPulse } from '@/lib/demo/roomMode';
import './command-deck.css';

/**
 * Kommandobrücke (Block 1): ersetzt auf Universe/Home das alte Brücken-Pult.
 *
 *   Jetzt  |  MÔRA (eine Eingabe)  |  Brauchen dich
 *   ─────── Statuszeile: Uhr · Phase · App-Pille · Stand · Nachtwache ───────
 *
 * Eine Eingabe für alles: Enter fragt MÔRA (dieselbe Bühne wie ⌘K/⌘J/Kugel).
 * „Brauchen dich“ leitet sich nur aus den Daten ab, die das OS gerade zeigt.
 * Antwortentwürfe gibt es lokal ausschließlich in der Vorschau.
 */
type Props = {
  items: FeatureManifest[];
  activeId: string;
  onNavigate: (id: string) => void;
  onMora: () => void;
  onAsk?: (text: string) => void;
  onMore: () => void;
  onControl?: () => void;
  mood: SpiritMood;
  moraOpen: boolean;
  showLegacy?: boolean;
};

const MAIN_IDS = ['universe', 'post', 'today'] as const;
const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const SUGGEST = ['Plan meinen Tag', 'Was steht heute an?'];
const EMPTY: Record<string, number> = {};
const NONE: string[] = [];

/**
 * Das Cockpit: Man sitzt im Schiff und schaut durch die geschwungene Scheibe hinaus.
 * Seitliche Scheibenstreben (volle Höhe) und das Armaturenbrett mit Rumpfkante, die zur
 * Mitte hin absinkt; in der Mulde sitzt MÔRA. Form wie bisher (Canopy), Farben aus Tokens:
 * tagsüber Perlmutt und Roségold, abends/nachts Pflaume und Stahl.
 */
const EDGE = 'M-10 20 C245 14 436 86 720 86 S1195 14 1450 20';
function CockpitFrame({ wave, day }: { wave: number; day: boolean }) {
  return (
    <div className="cdeck__cockpit" aria-hidden="true">
      <svg className="cdeck__pillars" viewBox="0 0 1440 900" preserveAspectRatio="none">
        <defs>
          <linearGradient id="cd-alloy"><stop style={{ stopColor: 'var(--cd-alloy-1)' }} /><stop offset=".54" style={{ stopColor: 'var(--cd-alloy-2)' }} /><stop offset=".8" style={{ stopColor: 'var(--cd-alloy-3)' }} /><stop offset=".94" style={{ stopColor: 'var(--cd-rim-hi)' }} /><stop offset="1" style={{ stopColor: 'var(--cd-alloy-2)' }} /></linearGradient>
          <g id="cd-pillar">
            <path d="M0 0H142 Q44 12 27 125 C8 310 9 484 68 650 L0 689Z" fill="url(#cd-alloy)" />
            <path d="M108 0 Q38 10 23 119 Q-3 445 55 642" fill="none" style={{ stroke: 'var(--cd-rim-hi)' }} strokeOpacity=".7" />
          </g>
        </defs>
        <use href="#cd-pillar" transform="scale(.3 1)" />
        <use href="#cd-pillar" transform="translate(1440) scale(-.3 1)" />
      </svg>
      <svg className="cdeck__face" viewBox="0 0 1440 340" preserveAspectRatio="none">
        <defs>
          <linearGradient id="cd-face" x2="0" y2="1"><stop style={{ stopColor: 'var(--cd-face-1)' }} /><stop offset=".3" style={{ stopColor: 'var(--cd-face-2)' }} /><stop offset="1" style={{ stopColor: 'var(--cd-face-3)' }} /></linearGradient>
          <linearGradient id="cd-rim"><stop style={{ stopColor: 'var(--cd-alloy-1)' }} /><stop offset=".14" style={{ stopColor: 'var(--cd-rim-hi)' }} /><stop offset=".34" style={{ stopColor: 'var(--cd-alloy-3)' }} /><stop offset=".5" style={{ stopColor: 'var(--cd-rim-mid)' }} /><stop offset=".66" style={{ stopColor: 'var(--cd-alloy-3)' }} /><stop offset=".86" style={{ stopColor: 'var(--cd-rim-hi)' }} /><stop offset="1" style={{ stopColor: 'var(--cd-alloy-1)' }} /></linearGradient>
          <radialGradient id="cd-glow" cx=".5" cy="0" r=".55"><stop style={{ stopColor: 'var(--cd-glow)' }} stopOpacity=".32" /><stop offset="1" style={{ stopColor: 'var(--cd-glow)' }} stopOpacity="0" /></radialGradient>
          <clipPath id="cd-face-clip"><path d={EDGE + ' V345 H-10Z'} /></clipPath>
          <linearGradient id="cd-vignette"><stop stopColor="#000" stopOpacity=".16" /><stop offset=".18" stopColor="#000" stopOpacity="0" /><stop offset=".82" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".16" /></linearGradient>
        </defs>
        <path d={EDGE + ' V345 H-10Z'} fill="url(#cd-face)" />
        <path d={EDGE + ' V345 H-10Z'} fill="url(#cd-vignette)" />
        <ellipse cx="720" cy="96" rx="300" ry="120" fill="url(#cd-glow)" clipPath="url(#cd-face-clip)" />
        <path d={EDGE} transform="translate(0 22)" style={{ stroke: 'var(--cd-seam)' }} strokeWidth="1" strokeDasharray="2 7" fill="none" />
        <path d={EDGE} style={{ stroke: 'var(--cd-alloy-1)' }} strokeWidth="30" fill="none" />
        <path d={EDGE} stroke="url(#cd-rim)" strokeWidth="20" fill="none" />
        <path d={EDGE} transform="translate(0 -9)" style={{ stroke: 'var(--cd-rim-hi)' }} strokeWidth="2" fill="none" />
        <path d={EDGE} transform="translate(0 6)" style={{ stroke: 'var(--cd-rim-hi)' }} strokeOpacity=".55" strokeWidth="1.2" fill="none" />
        {/* Sonnenglanz, der langsam über die Kante wandert (nur tagsüber). */}
        {day ? <path d={EDGE} transform="translate(0 -9)" className="cdeck__glint" pathLength={1000} fill="none" /> : null}
        {/* Lichtwelle von MÔRA aus über die Kante, wenn man sie fragt. */}
        {wave ? <g key={wave} className="cdeck__wave"><path d="M720 86 S1195 14 1450 20" pathLength={1000} fill="none" /><path d="M720 86 C436 86 245 14 -10 20" pathLength={1000} fill="none" /></g> : null}
      </svg>
    </div>
  );
}

export function CommandDeck({ items, activeId, onNavigate, onMora, onAsk, onMore, onControl, mood, moraOpen, showLegacy }: Props) {
  const local = useLocalMindEnabled();
  const ctx = useMindContext();
  const { snapshot } = useScopedToday({ backgroundRefresh: true });
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);

  // Tagesphase: wie bisher am <html> gespiegelt (Alt-CSS liest html[data-phase]).
  const away = useMoraPresence((s) => s.target.kind === 'anchor');
  const moraState = useMoraState().state;
  const phaseOverride = useOsShellStore((s) => s.phaseOverride);
  const demoPhase = useDemoPhase();
  const phase: SceneId = demoPhase ?? phaseOverride ?? sceneFor(now).id;
  useEffect(() => { document.documentElement.dataset.phase = phase; }, [phase]);
  const scene = SCENES.find((s) => s.id === phase) ?? null;
  const night = phase === 'lounge' || phase === 'night';

  // Raum/Werkstatt offen (html[data-os-work]) oder Arbeitsseite → nur die schmale Pille.
  const [work, setWork] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setWork(root.hasAttribute('data-os-work'));
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ['data-os-work'] });
    return () => mo.disconnect();
  }, []);
  const compact = work || !(activeId === 'universe' || activeId === 'home');

  const focusUntil = useOsShellStore((s) => s.focusUntil);
  const focusLeft = focusUntil ? Math.max(0, Math.ceil((focusUntil - now.getTime()) / 60000)) : 0;
  const toggleFocus = () => { const st = useOsShellStore.getState(); st.setFocusUntil(st.focusUntil ? null : Date.now() + 25 * 60_000); };

  const today = isoDay(now);
  const next = useMemo(() => [...ctx.events]
    .filter((e) => e.date > today || (e.date === today && (e.time ?? '00:00') >= hm(now)))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0] ?? null, [ctx.events, today, now]);
  const laterToday = ctx.events.filter((e) => e.date === today && next && e.id !== next.id && (e.time ?? '') > (next.time ?? '')).length;

  // „Brauchen dich“ aus allen Daten (Mails, Aufgaben, Termine, Dokumente, Zuständigkeit, Abteilungslast).
  const nudges = useMemo(() => topAttention(ctx, 3, { drafts: local }), [ctx, local]);
  const needs = useMemo(() => Math.max(nudges.length, attentionTotal(ctx)), [ctx, nudges]);
  const pulse = useMemo(() => departmentPulse(ctx), [ctx]);
  useEffect(() => { usePlanetAim.getState().setLines(departmentLines(ctx)); return () => usePlanetAim.getState().setLines({}); }, [ctx]);
  const demoEntry = useDemoEntry();
  const team = useMemo(() => (demoEntry ? teamPulse(ctx.tasks, ctx.userName, 4) : []), [demoEntry, ctx]);
  // Die Uhr tickt alle 30 Sekunden: dann ist die nächste Person dran.
  const pulseNow = team.length ? team[Math.floor(now.getTime() / 30_000) % team.length] : null;
  const [hot, setHot] = useState<string | null>(null);
  // Angepeilter Planet (Hover/Klick) und Signal-Hover leiten dieselben Lichtfäden.
  const aimedPlanet = usePlanetAim((st) => st.hovered ?? st.aimed);
  useEffect(() => { usePlanetAim.getState().setEnabled(!compact); return () => usePlanetAim.getState().setEnabled(false); }, [compact]);
  // Eine Sache zeigt ihre Planeten und alles, was dazugehört; ein Planet zeigt, was unten zu ihm gehört.
  const links = ctx.links;
  // Eine offene Karte bleibt mit ihrem Planeten verbunden, bis man auf etwas anderes zeigt.
  const sheetKey = useThingSheet((s) => s.trail.at(-1) ?? null);
  const { hotDepts, threads } = useMemo(() => {
    const spot = (key: string) => {
      const signal = nudges.find((n) => signalKey(n.id) === key);
      return signal ? `[data-signal-id="${signal.id}"]` : key === `event:${next?.id}` ? '[data-signal-id="deck-next"]' : `[data-thing-key="${key}"]`;
    };
    const planet = (id: string) => `.ck-planet[data-planet-key="${id}"]`;
    const placesOf = (key: string) => links?.get(key)?.places ?? [];
    const key = hot ?? (aimedPlanet ? null : sheetKey);
    if (key) {
      const from = hot ? spot(hot) : '.thing-sheet';
      const out: ThreadLink[] = placesOf(key).map((p) => ({ id: p, place: p, from, to: planet(p) }));
      for (const { thing } of links?.related(key) ?? []) if (!thing.done && thing.places.some((p) => !placesOf(key).includes(p))) out.push({ id: thing.key, place: thing.places[0], from, to: planet(thing.places[0]) });
      return { hotDepts: [...new Set(out.map((l) => l.place))], threads: out };
    }
    if (!aimedPlanet) return { hotDepts: [] as string[], threads: [] as ThreadLink[] };
    const keys = [...nudges.map((n) => signalKey(n.id)), ...(next ? [`event:${next.id}`] : [])].filter((k): k is string => Boolean(k));
    return { hotDepts: [aimedPlanet], threads: keys.filter((k) => placesOf(k).includes(aimedPlanet)).map((k) => ({ id: k, place: aimedPlanet, from: spot(k), to: planet(aimedPlanet) })) };
  }, [hot, sheetKey, aimedPlanet, nudges, next, links]);
  const watching = links?.things.filter((t) => t.kind === 'incident').length ?? 0;
  const openSheet = useThingSheet((s) => s.open);
  const openThing = (key: string) => openSheet(key, links?.get(key)?.places[0]);
  const [wave, setWave] = useState(0);

  const [draft, setDraft] = useState('');
  const inputRef = React.useRef<HTMLInputElement>(null);
  // Bühne offen → weiter hier tippen (die Bühne hat keine eigene Eingabe mehr).
  useEffect(() => { if (moraOpen) inputRef.current?.focus({ preventScroll: true }); }, [moraOpen]);
  const ask = (text: string) => {
    const t = text.trim();
    if (!t) { if (!moraOpen) onMora(); return; }
    setDraft('');
    setWave((w) => w + 1);
    if (onAsk) onAsk(t); else onMora();
  };

  const unread = snapshot?.mail?.items?.filter((m) => !m.read).length ?? 0;
  const due = (snapshot?.tasks?.due_today?.filter((t) => t.status !== 'done').length ?? 0) + (snapshot?.tasks?.overdue?.length ?? 0);
  const byId = new Map(items.map((m) => [m.id, m]));
  const apps = [...MAIN_IDS.map((id) => byId.get(id)).filter((m): m is FeatureManifest => !!m)];
  const asOf = snapshot?.generated_at ? new Date(snapshot.generated_at) : null;
  const stand = asOf && !isNaN(asOf.getTime()) ? hm(asOf) : null;
  const dateText = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }).format(now);

  const greeting = (demoPhase ? greetingForPhase(demoPhase, ctx.userName) : greetingFor(now, ctx.userName)).replace(/\.$/, '');
  const line = needs === 0 ? 'alles ruhig. Genieß es.'
    : needs === 1 ? 'eine Sache braucht dich.'
    : `${['zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'][needs - 2] ?? needs} Dinge brauchen dich.`;

 const pill = (
    <div className="cdeck__pill" role="toolbar" aria-label="Apps">
      {apps.map((m) => {
        const Icon = m.icon;
        const here = m.id === activeId || (m.id === 'universe' && activeId === 'home');
        const count = m.id === 'post' ? unread : m.id === 'today' ? due : 0;
        return (
          <button key={m.id} type="button" className="cdeck__app" data-feature={m.id} data-active={here ? 'true' : undefined} aria-current={here ? 'page' : undefined}
            onClick={() => { if (here && m.id === 'universe') window.dispatchEvent(new Event('saimor:universe-overview')); onNavigate(m.id); }} aria-label={m.title} title={m.title}>
            <Icon size={18} strokeWidth={1.6} aria-hidden /><span>{m.title}</span>{count > 0 ? <b>{count > 99 ? '99+' : count}</b> : null}
          </button>
        );
      })}
      <button type="button" className="cdeck__app" data-feature="more" onClick={onMore} aria-label="Mehr" title="Mehr"><Grid2X2 size={18} strokeWidth={1.6} aria-hidden /><span>Mehr</span></button>
    </div>
  );

  // Die Karte einer Sache geht überall auf, nicht nur auf der Brücke; ein Seitenwechsel schließt sie.
  const sheet = links ? <ThingSheet key={activeId} links={links} navigate={onNavigate} night={night} /> : null;
  usePlanetPulse(compact ? EMPTY : pulse, compact ? NONE : hotDepts);

  if (compact) {
    return (
      <nav className="cdeck" aria-label="Hauptnavigation" data-testid="os-dock" data-variant="pill" data-mode="pill" data-room={work ? 'true' : undefined} data-tone={night ? 'night' : 'day'}>
        <div className="cdeck__bar">
          <button type="button" className="cdeck__mini" onClick={onMora} aria-pressed={moraOpen} aria-label="MÔRA" title={away ? 'MÔRA ist bei dir hier drinnen (⌘K)' : 'MÔRA (⌘K)'} data-away={away ? 'true' : undefined} data-testid="dock-mora">
            {/* MÔRA gibt es nur einmal: ist sie unterwegs (im Planeten), bleibt hier nur ihr leeres Echo. */}
            <span data-testid="mora-mark">{away ? <i className="cdeck__echo" aria-hidden /> : <JadeMora size={30} mood={mood} />}</span>
          </button>
          {pill}
          {/* Der Funk ist überall erreichbar, auch aus einem Raum heraus. */}
          <CrewChip compact />
        </div>
        {sheet}
      </nav>
    );
  }

  return (
    <nav className="cdeck" data-mode="deck" aria-label="Hauptnavigation" data-testid="os-dock" data-variant="deck" data-tone={night ? 'night' : 'day'}>
      <CockpitFrame wave={wave} day={!night} />
      <DataSky ctx={ctx} onPoint={setHot} />
      <AttentionThreads links={threads} />
      {sheet}
      <PlanetPreview ctx={ctx} pulse={pulse} onNavigate={onNavigate} night={night} />
      <div className="cdeck__deck" data-testid="deck" data-stage={moraOpen ? 'true' : undefined}>
        <section className="cdeck__zone cdeck__now" aria-label="Jetzt">
          <small className="cdeck__kicker">Jetzt</small>
          <DayArc now={now} events={ctx.events} nextId={next?.id ?? null} today={today} onPoint={(id) => setHot(id ? `event:${id}` : null)} onPick={(id) => openThing(`event:${id}`)} />
          {next ? (
            <button type="button" className="cdeck__next" data-signal-id="deck-next" data-testid="deck-next" onClick={() => (links?.get(`event:${next.id}`) ? openThing(`event:${next.id}`) : onNavigate('today'))}
              onMouseEnter={() => setHot(`event:${next.id}`)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(`event:${next.id}`)} onBlur={() => setHot(null)}>
              <span className="cdeck__time">{next.date === today ? next.time ?? '—' : next.date.slice(8) + '.' + next.date.slice(5, 7) + '.'}</span>
              <span className="cdeck__what">{next.title}</span>
              <span className="cdeck__sub">{next.date === today ? (laterToday ? `danach noch ${laterToday} ${laterToday === 1 ? 'Termin' : 'Termine'}` : 'letzter Termin heute') : 'nächster Termin'}</span>
            </button>
          ) : (
            <div className="cdeck__next" data-testid="deck-free">{ctx.calendarUnknown
              ? <><span className="cdeck__time">offen</span><span className="cdeck__what">Kalender gerade nicht lesbar</span></>
              : <><span className="cdeck__time">frei</span><span className="cdeck__what">Keine Termine mehr heute</span></>}</div>
          )}
        </section>

        <section className="cdeck__zone cdeck__mora" aria-label="MÔRA">
          <p className="cdeck__line" aria-live="polite"><span>{greeting}</span> – {line}</p>
          {/* MÔRA als Hologramm: ein Emitter im Pult projiziert sie als Licht in die Scheibe. */}
          <button type="button" className="cdeck__orb cdeck__holo" onClick={onMora} aria-pressed={moraOpen} aria-label="MÔRA" data-testid="dock-mora" data-mood={mood} data-state={moraState}>
            <span className="cdeck__holo-beam" aria-hidden>{[0, 1, 2, 3, 4, 5].map((i) => <b key={i} style={{ ['--i' as string]: i } as React.CSSProperties} />)}</span>
            <span className="cdeck__holo-figure" data-testid="mora-mark">
              <span className="cdeck__holo-core"><JadeMora size={92} mood={mood} /></span>
              <i className="cdeck__holo-scan" aria-hidden />
            </span>
            <span className="cdeck__holo-pad" aria-hidden />
            {moraState !== 'calm' ? <span className="cdeck__holo-state" data-state={moraState} aria-live="polite" data-testid="mora-state">{MORA_STATE_LABEL[moraState]}</span> : null}
          </button>
          <form className="cdeck__ask" onSubmit={(e) => { e.preventDefault(); ask(draft); }} data-testid="deck-ask">
            <input ref={inputRef} value={draft} onChange={(e) => setDraft(e.target.value)}
              onFocus={() => { if (getMoraPresence().state === 'calm' || getMoraPresence().state === 'needs') setMoraPresence({ state: 'listening' }); }}
              onBlur={() => { if (getMoraPresence().state === 'listening') setMoraPresence({ state: 'calm' }); }}
              placeholder="Sag MÔRA, was du willst …" aria-label="Sag MÔRA, was du willst" autoComplete="off" />
            <kbd aria-hidden>⌘K</kbd>
            <button type="submit" aria-label="An MÔRA senden" data-ready={draft.trim() ? 'true' : undefined}><ArrowUp size={16} aria-hidden /></button>
          </form>
          <div className="cdeck__suggest">
            {SUGGEST.map((s) => <button key={s} type="button" onClick={() => ask(s)}>{s}</button>)}
          </div>
        </section>

        <section className="cdeck__zone cdeck__needs" aria-label="Brauchen dich" data-testid="deck-needs">
          <small className="cdeck__kicker">Brauchen dich{needs > nudges.length ? <button type="button" className="cdeck__all" data-testid="deck-all" onClick={() => onNavigate('today')}>{nudges.length} von {needs} · alle ansehen</button> : null}</small>
          <NeedsList signals={nudges} onNavigate={onNavigate} hot={nudges.find((n) => signalKey(n.id) === hot)?.id ?? null} onHot={(id) => setHot(id ? signalKey(id) : null)} onPick={(id) => { const key = signalKey(id); if (key && links?.get(key)) openThing(key); }} />
        </section>
      </div>

      <div className="cdeck__status">
        <span className="cdeck__clock"><b>{hm(now)}</b> <small>{dateText}</small></span>
        {scene ? <button type="button" className="cdeck__chip" onClick={onControl ?? onMore} title={`Tagesphase ${scene.label} · ${scene.range}`}><SunMoon size={14} aria-hidden /> {scene.label}</button> : null}
        <button type="button" className="cdeck__chip" data-on={focusUntil ? 'true' : undefined} aria-pressed={!!focusUntil} onClick={toggleFocus} data-testid="deck-focus">
            <Timer size={14} aria-hidden /> {focusUntil ? `Fokus · noch ${focusLeft} min` : 'Fokus 25 min'}
          </button>
        {pill}
        {stand ? <span className="cdeck__stand">Stand {stand}</span> : null}
        {pulseNow ? (
          <button type="button" className="cdeck__chip cdeck__team" disabled={!pulseNow.department} onClick={() => usePlanetAim.getState().aim(pulseNow.department)}
            data-doing={pulseNow.doing ? 'true' : undefined} data-testid="deck-team"
            title={'Im Team: ' + team.map((p) => `${p.name} · ${p.doing ? p.title : `als Nächstes: ${p.title}`}`).join(', ')}>
            <i aria-hidden /><b>{pulseNow.name}</b><span>{pulseNow.title}</span>
          </button>
        ) : null}
        <CrewChip />
        <button type="button" className="cdeck__chip cdeck__owl" onClick={() => useOsShellStore.getState().setNightwatchOpen(true)} aria-label={watching ? `Nachtwache öffnen, ${watching === 1 ? '1 Meldung' : `${watching} Meldungen`}` : 'Nachtwache öffnen'} title="Nachtwache" data-testid="deck-owl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nightwatch/eule.png" alt="" width={24} height={30} />{watching ? <b>{watching}</b> : null}
        </button>
        <button type="button" className="cdeck__chip" onClick={() => useOsShellStore.getState().setShortcutsOpen(true)} aria-label="Tastenkürzel" title="Tastenkürzel (?)"><Keyboard size={14} aria-hidden /></button>
        {showLegacy ? <Link href="/home?classic=1" className="cdeck__chip" data-testid="legacy-shell-link">Klassisch</Link> : null}
      </div>
    </nav>
  );
}
