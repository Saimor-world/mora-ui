'use client';
import { demoCompanyName, useDemoStore } from '@/lib/demo/demoStore';
import '../cockpit.css';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CockpitWindow } from './Window';
import { OPEN_PLANET_SIZE, PlanetSystem } from './Scene';
import { homeMycelium } from '@/lib/universe/homeMycelium';
import { dayMoonsFor, readableDaySource } from '@/lib/universe/dayMoons';
import { corePost, isLocalDemoFallback } from '@/lib/api/http';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { HomeOverview } from '../widgets/HomeOverview';
import { HomeFocus } from '../widgets/HomeFocus';
import { widgetsFromToday } from '../widgets/adapters';
import { invalidateToday, useScopedToday } from '@/lib/os/useScopedToday';
import { useNightwatchIncidents } from '@/lib/queries/useNightwatchIncidents';
import { useSessionStore } from '@/lib/store/sessionStore';
import { isDemoSessionUser, useShowsDemoChrome } from '@/lib/hooks/useIsSaimorInternal';
import { firstName } from '@/lib/auth/displayName';
import type { FeatureSurfaceProps } from '../../types';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import type { FPlanet } from '@/lib/lea/finder';
import { coreTreeToPlanets, deriveLiveAttention, finderToCockpitPlanets } from './coreAdapter';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { hasFiktivMarker, stripFiktiv } from '@/lib/demo/morgenrot/stripFiktiv';
import { universeNavigationScope, useUniverseFocus } from '@/lib/lea/universeFocus';
import { unassignedHomeId } from '@/lib/universe/deptWork';
import { focusCards, type FocusCard } from '@/lib/mora/bridgeData';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { isLocalPreview } from '@/lib/os-prototype/flags';
import { QueryClientContext } from '@tanstack/react-query';
import { useWorldTaskQueryKey } from '@/lib/lea/worldTaskKey';
import type { WorldTask } from '@/lib/lea/world';
import { useOperationalLedger } from '@/lib/universe/operationalLedger';

/** „Mi., 4. Nov.“ aus dem Snapshot-Datum, sonst heute. Keine erfundene Uhrzeit. */
export function headerDate(raw?: string | null, now: Date = new Date()): string {
  const parsed = raw ? new Date(raw) : null;
  const d = parsed && !isNaN(parsed.getTime()) ? parsed : now;
  return `${d.toLocaleDateString('de-DE', { weekday: 'short' })}, ${d.getDate()}. ${d.toLocaleDateString('de-DE', { month: 'short' })}`;
}

function usePhone() {
  const [p, setP] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(max-width: 820px)');
    const f = () => setP(q.matches);
    f();
    q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, []);
  return p;
}

export interface LiveCockpitProps {
  navigate: FeatureSurfaceProps['navigate'];
  initialView?: 'home' | 'universe';
  companyName?: string;
  departments?: any[];
  finderPlanets?: FPlanet[];
  finderLoading?: boolean;
  finderFailed?: boolean;
  snapshot?: TodaySnapshot | null;
  viewerName?: string | null;
  isDemo?: boolean;
  /** Fester Ort für Aufgaben ohne Abteilung und Ordner – derselbe wie im Universe (unassignedHomeId). */
  taskHomeId?: string | null;
}

export function LiveCockpit({
  navigate,
  initialView = 'home',
  companyName: propCompanyName,
  departments: propDepartments,
  finderPlanets,
  finderLoading = false,
  finderFailed = false,
  snapshot: propSnapshot,
  viewerName: propViewerName,
  isDemo = false,
  taskHomeId,
}: LiveCockpitProps) {
  const user = useSessionStore((s) => s.user);
  const demoId = useDemoStore((s) => s.demoCompanyId);
  const setDemoCompany = useDemoStore((s) => s.setDemoCompany);
  const isCafeScope = demoId === 'demo-morgenrot';
  const hqDemoChrome = useShowsDemoChrome();
  // The explicitly local synthetic preview must offer a real scope switch after boot.
  // Never grant this UI to a customer session or a deployed build.
  const localDemoChrome = isLocalPreview() && user?.tenant_id === 'tenant-demo' && user?.active_company_id === 'company-local-demo';
  const showsDemoChrome = hqDemoChrome || localDemoChrome;
  const { state: opLedger, record: recordOp } = useOperationalLedger(isCafeScope ? 'demo-morgenrot' : 'saimor-hq');
  const { snapshot: liveSnapshot, loading: liveLoading, loadError } = useScopedToday();
  const snapshot = propSnapshot !== undefined ? propSnapshot : liveSnapshot;

  const phone = usePhone();
  // Compute company name: strip literal [FIKTIV]/(FIKTIV), show badge via effectiveIsDemo
  const rawCompanyName =
    propCompanyName ||
    demoCompanyName(demoId) ||
    (user as { active_company_name?: string | null } | null)?.active_company_name ||
    'Dein Unternehmen';
  const companyName = stripFiktiv(rawCompanyName) || 'Dein Unternehmen';
  // Presentation heuristics must never decide whether a task is saved to CORE.
  const usesDemoTaskStorage =
    isDemo ||
    !!demoCompanyName(demoId) ||
    user?.tenant_id === 'tenant-demo-morgenrot' ||
    snapshot?.requested_scope?.tenant_id === 'tenant-demo-morgenrot';
  const effectiveIsDemo =
    usesDemoTaskStorage || hasFiktivMarker(rawCompanyName) || /morgenrot/i.test(rawCompanyName);

  // Compute user first name for honest personalized greeting from session
  const cleanViewerName = propViewerName ? stripFiktiv(propViewerName) : null;
  const first = cleanViewerName?.split(/\s+/)[0] || firstName(user);

  // Real company departments: from props (e.g. Morgenrot) or from useWorld().finder (same source as Universe)
  const rawDepts = useMemo(() => {
    return propDepartments && propDepartments.length > 0 ? propDepartments : [];
  }, [propDepartments]);

  const planets: DemoPlanet[] = useMemo(() => {
    const fromCore = coreTreeToPlanets(rawDepts);
    if (fromCore.length > 0) return fromCore;
    const fromWorld = finderPlanets ? finderToCockpitPlanets(finderPlanets) : [];
    if (fromWorld.length > 0) return fromWorld;
    // An online Home never invents departments that cannot be opened in CORE.
    // The explicitly marked Offline component owns the separate fictional seed.
    return [];
  }, [rawDepts, finderPlanets]);

  const { data: nightwatchIncidents = [] } = useNightwatchIncidents(false);
  const { attention, items } = useMemo(
    () => deriveLiveAttention(snapshot, navigate, nightwatchIncidents),
    [snapshot, navigate, nightwatchIncidents]
  );

  const scopeCompanyId = useScopeCompanyId();
  const taskClient = useContext(QueryClientContext);
  const taskKey = useWorldTaskQueryKey(scopeCompanyId);
  const dayMoons = useMemo(() => dayMoonsFor(snapshot), [snapshot]);
  const threads = useMemo(() => homeMycelium(planets, snapshot), [planets, snapshot]);
  // A stale bridge card cannot write into another active company.
  const taskScope = universeNavigationScope();
  const onTaskDone = useCallback(async (id: string) => {
    if (!scopeCompanyId || taskScope !== universeNavigationScope()) return false;
    const tasks = taskClient?.getQueryData<WorldTask[]>(taskKey);
    const task = tasks?.find(t => t.id === id);
    if (task?.company_id && task.company_id !== scopeCompanyId) return false;
    const apply = () => {
      taskClient?.setQueryData<WorldTask[]>(taskKey, current => current?.map(t => t.id === id ? { ...t, status: 'done' } : t));
      invalidateToday();
      return true;
    };
    if (scopeCompanyId === 'demo-morgenrot' && isLocalPreview()) return task ? apply() : false;
    if (usesDemoTaskStorage || scopeCompanyId === 'company-local-demo' || scopeCompanyId.startsWith('demo-') || isLocalDemoFallback()) {
      // Never acknowledge a synthetic write without a corresponding cache row.
      return task ? apply() : false;
    }
    // A real write must originate in the current scoped task list.
    if (!task) return false;
    const response = await corePost(`/v3/tasks/${encodeURIComponent(id)}`, { status: 'done' }, { throwAuthErrors: true });
    const updated = (response?.data ?? response) as WorldTask | null;
    if (taskScope !== universeNavigationScope() || updated?.id !== id || updated.status !== 'done' ||
        (updated.company_id && updated.company_id !== scopeCompanyId)) return false;
    void taskClient?.invalidateQueries({ queryKey: ['tasks'] });
    return apply();
  }, [usesDemoTaskStorage, scopeCompanyId, taskClient, taskKey, taskScope]);

  const planetSignals = useMemo(() => {
    const map = new Map<string, { isAlarm: boolean; reason: string }>();
    planets.forEach((p) => {
      const incs = nightwatchIncidents.filter((i) => i.department_id === p.id && i.status !== 'resolved' && !(i as { acked?: boolean }).acked);
      const crit = incs.find((i) => i.severity === 'critical' || i.severity === 'fatal');
      if (crit) {
        map.set(p.id, { isAlarm: true, reason: crit.title || 'Kritischer Vorfall' });
        return;
      }
      if (incs.length > 0) {
        map.set(p.id, { isAlarm: false, reason: incs[0].title || 'Vorfall in Prüfung' });
        return;
      }
      const overdue = (readableDaySource(snapshot?.tasks) ? snapshot?.tasks?.overdue ?? [] : []).filter((t) => t.department_id === p.id && t.status !== 'done');
      if (overdue.length > 0) {
        map.set(p.id, { isAlarm: false, reason: overdue[0].title || `${overdue.length} überfälliger Eintrag` });
        return;
      }
      const due = (readableDaySource(snapshot?.tasks) ? snapshot?.tasks?.due_today ?? [] : []).filter((t) => t.department_id === p.id && t.status !== 'done');
      if (due.length > 0) {
        map.set(p.id, { isAlarm: false, reason: due[0].title || `${due.length} heute fällig` });
        return;
      }
      if (attention.has(p.id)) {
        map.set(p.id, { isAlarm: false, reason: 'Braucht dich' });
      }
      if (map.has(p.id)) return;
      // Routine objects are represented by their moons, not a second warning.
    });
    return map;
  }, [planets, nightwatchIncidents, snapshot?.tasks, attention]);

  // Nur das Datum: die Uhrzeit steht live in der Brücke (vorher fest „07:00“ – widersprach der Dock-Uhr).
  const timeHeader = useMemo(() => headerDate(snapshot?.calendar?.date), [snapshot?.calendar?.date]);

  // Leise Zeichen aus echten Daten: Zahl = überfällige Aufgaben der Abteilung, Ring = offene Nachtwache.
  const planetMarks = useMemo(() => {
    const map = new Map<string, { overdue: number; watch: boolean }>();
    planets.forEach((p) => {
      const overdue = new Set((readableDaySource(snapshot?.tasks) ? snapshot?.tasks?.overdue ?? [] : []).filter(t => t.department_id === p.id && t.status !== 'done').map(t => t.id)).size;
      const watch = nightwatchIncidents.some((i) => i.department_id === p.id && i.status !== 'resolved' && !(i as { acked?: boolean }).acked);
      if (overdue || watch) map.set(p.id, { overdue, watch });
    });
    return map;
  }, [planets, snapshot?.tasks, nightwatchIncidents]);

  // Home is an overview, not a second Universe. Every entry goes to the same
  // CORE-backed FinderVerse used by Heute and the dock, with the real target ID.
  // Ein Raum: die Kamera fliegt auf den Planeten zu, dann öffnet derselbe Himmel die Abteilung.
  const [dive, setDive] = useState<{ id: string; x: number; y: number; dx: number; dy: number; k: number } | null>(null);
  // Rückflug aus der Abteilung: Home startet nah am Planeten (ohne Übergang) und fährt dann hinaus.
  // Nur lesen (StrictMode ruft Initialisierer doppelt); verbraucht wird der Rückflug im Effekt unten.
  const [returning, setReturning] = useState<string | null>(() => useUniverseFocus.getState().returning);
  const diveFor = useCallback((id: string) => {
    const el = typeof document !== 'undefined' ? document.querySelector<HTMLElement>(`[data-testid="open-${CSS.escape(id)}"] .glass-orb`) : null;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const scene = (el.closest('.ck-scene') as HTMLElement | null)?.getBoundingClientRect() ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const x = r.left + r.width / 2 - scene.left, y = r.top + r.height / 2 - scene.top;
    // Ziel = Ort und Größe des offenen Planeten in StationPlanet (Mitte, 18 % Höhe, Skalierung 0.66) → nahtlose Übergabe ohne Doppelsprung.
    el.closest('.ck-planet')?.classList.add('is-dive');
    return { el, d: { id, x, y, dx: scene.width / 2 - x, dy: scene.height * 0.18 - y, k: (OPEN_PLANET_SIZE * 0.66) / Math.max(24, r.width) } };
  }, []);
  const openTaskMoon = useCallback((planetId: string, taskId: string) => {
    if (!planets.some((p) => p.id === planetId)) return;
    useUniverseFocus.getState().show({ planetId, taskId, from: 'home' });
    navigate('universe');
  }, [planets, navigate]);
  const diveCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => { diveCleanupRef.current?.(); }, []);
  const openDepartment = useCallback((id: string) => {
    if (!planets.some((p) => p.id === id)) return;
    diveCleanupRef.current?.();
    useUniverseFocus.getState().show({ planetId: id, taskId: null, from: 'home' });
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hit = reduced ? null : diveFor(id);
    if (!hit) { navigate('universe'); return; }
    setDive(hit.d);
    // Weiter erst, wenn die Kamera angekommen ist (transitionend), sonst spätestens nach 1,6 s.
    const sceneEl = hit.el.closest('.ck-scene') as HTMLElement | null;
    let done = false;
    let timer = 0;
    const cleanup = () => {
      done = true;
      window.clearTimeout(timer);
      sceneEl?.removeEventListener('transitionend', onEnd);
      diveCleanupRef.current = null;
    };
    const go = () => { if (done) return; cleanup(); navigate('universe'); };
    const onEnd = (e: TransitionEvent) => { if (e.target === sceneEl && e.propertyName === 'transform') go(); };
    sceneEl?.addEventListener('transitionend', onEnd);
    timer = window.setTimeout(go, 360);
    diveCleanupRef.current = cleanup;
  }, [planets, navigate, diveFor]);
  // Die Abteilungen schon im Ruhezustand vorladen, damit der Anflug ohne Ladepause in den Planeten übergeht.
  useEffect(() => {
    if (process.env.NODE_ENV === 'test') return;
    const t = window.setTimeout(() => { void import('@/features/universe/index').catch(() => undefined); }, 1200);
    return () => window.clearTimeout(t);
  }, []);
  // Rückflug: warten, bis der Himmel vermessen ist (Planet an seinem echten Platz), dann nah ansetzen und hinausfahren.
  useLayoutEffect(() => {
    if (!returning) return;
    useUniverseFocus.getState().takeReturn();
    let raf = 0, tries = 0, last = '';
    const settle = () => {
      const el = document.querySelector<HTMLElement>(`[data-testid="open-${CSS.escape(returning)}"] .glass-orb`);
      const r = el?.getBoundingClientRect();
      const key = r ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}` : '';
      if (!r || !r.width || key !== last) { last = key; if (++tries < 40) { raf = requestAnimationFrame(settle); return; } }
      const hit = diveFor(returning);
      if (!hit) { setReturning(null); return; }
      setDive(hit.d); // noch mit data-return: ohne Übergang, sieht aus wie die Abteilung
      // Erst Übergänge wieder einschalten (Bild unverändert), dann im nächsten Bild hinausfahren –
      // beides in einem Schritt startet in Chrome keinen Übergang.
      const after2 = (fn: () => void) => { raf = requestAnimationFrame(() => { raf = requestAnimationFrame(fn); }); };
      after2(() => { flyOut.current = true; setReturning(null); });
    };
    raf = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(raf);
  }, [returning, diveFor]);
  const flyOut = useRef(false);
  // Drehpunkt bleibt beim Hinausfahren derselbe, sonst springt das Bild.
  const lastDive = useRef<{ x: number; y: number } | null>(null);
  if (dive) lastDive.current = { x: dive.x, y: dive.y };
  useEffect(() => {
    if (returning || !flyOut.current) return;
    flyOut.current = false;
    let raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => setDive(null)); });
    const t = window.setTimeout(() => document.querySelectorAll('.ck-planet.is-dive').forEach((b) => b.classList.remove('is-dive')), 1400);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(t); };
  }, [returning]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('ort');
    if (!id && initialView !== 'universe') return;
    if (finderLoading) return;
    const target = planets.find((p) => p.id === id);
    if (target) {
      const moonId = params.get('ordner');
      useUniverseFocus.getState().show({ planetId: target.id, moonId: target.moons.some((m) => m.id === moonId) ? moonId : null });
    } else useUniverseFocus.getState().take();
    // Consume the old shortcut so returning Home cannot replay the handoff.
    if (id) {
      const url = new URL(window.location.href);
      url.searchParams.delete('ort');
      url.searchParams.delete('ordner');
      window.history.replaceState(window.history.state, '', url.toString());
    }
    navigate('universe');
  }, [initialView, navigate, planets, finderLoading]);

  const focus = useMemo(() => focusCards(snapshot ?? null), [snapshot]);

  const resolveTaskPlanetId = useCallback((t?: { department_id?: string | null; folder_id?: string | null } | null) => {
    if (!t) return null;
    if (t.department_id && planets.some((p) => p.id === t.department_id)) return t.department_id;
    const byFolder = t.folder_id ? planets.find((p) => p.moons.some((m) => m.id === t.folder_id))?.id : null;
    if (byFolder) return byFolder;
    // Ohne Abteilung und Ordner: immer derselbe feste Ort wie im Universe, nie ein Umweg über Heute.
    return taskHomeId && planets.some((p) => p.id === taskHomeId) ? taskHomeId : unassignedHomeId(planets);
  }, [planets, taskHomeId]);

  const openFocus = (target: FocusCard['target']) => {
    if (target === 'post') navigate('post');
    else if (target === 'tasks') {
      const t = (snapshot?.tasks?.overdue ?? [])[0] ?? (snapshot?.tasks?.due_today ?? [])[0];
      const planetId = resolveTaskPlanetId(t);
      if (t && planetId) openTaskMoon(planetId, t.id);
      else navigate('today');
    }
    else if (target === 'calendar') openLegacyApp('calendar');
    else useOsShellStore.getState().setNightwatchOpen(true);
  };

  const handleWidgetOpen = (widgetId: string) => {
    if (widgetId === 'tasks' || widgetId === 'overdue-tasks') {
      const list = widgetId === 'overdue-tasks' ? (snapshot?.tasks?.overdue ?? []) : [...(snapshot?.tasks?.overdue ?? []), ...(snapshot?.tasks?.due_today ?? [])];
      const t = list[0];
      const planetId = resolveTaskPlanetId(t);
      if (t && planetId) openTaskMoon(planetId, t.id);
      else navigate('today');
    } else if (widgetId === 'calendar') {
      navigate('post');
    } else if (widgetId === 'mail') {
      navigate('post');
    } else {
      navigate('universe');
    }
  };

  return (
    <div
      className="ck"
      data-testid="home"
      data-scope="owner"
      data-view="home"
      data-phone={phone ? '1' : '0'}
      data-folder="0"
      data-dive={dive ? dive.id : undefined}
      data-return={returning ? '1' : undefined}
      style={dive ? ({ ['--dive-x' as string]: `${dive.x}px`, ['--dive-y' as string]: `${dive.y}px`, ['--dive-dx' as string]: `${dive.dx}px`, ['--dive-dy' as string]: `${dive.dy}px`, ['--dive-k' as string]: dive.k.toFixed(3) } as React.CSSProperties)
        : lastDive.current ? ({ ['--dive-x' as string]: `${lastDive.current.x}px`, ['--dive-y' as string]: `${lastDive.current.y}px` } as React.CSSProperties) : undefined}
    >
      <div className="ck-space" aria-hidden />
      <div className="ck-mist" aria-hidden><i /><i /><i /></div>

      {/* 3D Scene canvas */}
      <div className="ck-scene ck-scene--system ck-scene--behind">
        {!phone ? (
          <PlanetSystem
            planets={planets}
            attention={attention}
            signals={planetSignals}
            marks={planetMarks}
            company={companyName}
            compact
            quiet
            skyScale={2}
            moons={dayMoons}
            threads={threads}
            onTaskDone={onTaskDone}
            onOpenTask={(taskId) => {
              const t = [...(snapshot?.tasks?.overdue ?? []), ...(snapshot?.tasks?.due_today ?? []), ...(snapshot?.tasks?.items ?? [])].find((x) => x.id === taskId);
              const planetId = t ? resolveTaskPlanetId(t) : null;
              if (planetId) openTaskMoon(planetId, taskId);
            }}
            onOpen={openDepartment}
          />
        ) : null}
      </div>

      <CockpitWindow />

      {/* Top HUD */}
      <header className="ck-top">
        <div className="ck-brand">
          <span>{companyName}</span>
        </div>
        <div className="ck-top__r">
          {showsDemoChrome ? (
          <div
            className="ck-scope-switch"
            role="group"
            aria-label="Arbeitswelt wählen"
            data-testid="home-scope-switcher"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: 3,
              borderRadius: 999,
              background: 'rgba(6, 16, 20, 0.76)',
              border: '1px solid rgba(184, 212, 202, 0.22)',
            }}
          >
            <button
              type="button"
              onClick={() => setDemoCompany(null)}
              aria-pressed={!isCafeScope}
              data-testid="home-scope-hq"
              title="SAIMÔR HQ (Leitung, Technik, Atelier, Betrieb, Kontor)"
              style={{
                fontSize: 12,
                fontWeight: !isCafeScope ? 600 : 500,
                padding: '4px 12px',
                borderRadius: 999,
                border: 'none',
                cursor: 'pointer',
                background: !isCafeScope ? 'rgba(214, 168, 72, 0.26)' : 'transparent',
                color: !isCafeScope ? '#f6d992' : 'rgba(220, 232, 226, 0.72)',
              }}
            >
              SAIMÔR HQ
            </button>
            <button
              type="button"
              onClick={() => setDemoCompany('demo-morgenrot')}
              aria-pressed={isCafeScope}
              data-testid="home-scope-cafe"
              title="Café-Betrieb (Küche & Backstube, Service & Gastraum, Theke & Schicht, Verwaltung)"
              style={{
                fontSize: 12,
                fontWeight: isCafeScope ? 600 : 500,
                padding: '4px 12px',
                borderRadius: 999,
                border: 'none',
                cursor: 'pointer',
                background: isCafeScope ? 'rgba(111, 199, 164, 0.26)' : 'transparent',
                color: isCafeScope ? '#a7f3d0' : 'rgba(220, 232, 226, 0.72)',
              }}
            >
              Café-Demo
            </button>
          </div>
          ) : null}
          <span className="ck-time">{timeHeader}</span>
          {effectiveIsDemo && (showsDemoChrome || isDemoSessionUser(user as { role?: string | null; tenant_id?: string | null } | null)) ? (
            <span
              className="ck-fict fiktiv-badge"
              title="Café Morgenrot, Mitarbeitende, Schichten und Zahlen sind erfunden."
            >
              Fiktive Demo
            </span>
          ) : null}
        </div>
      </header>

      {/* Left panel: HomeOverview with live tiles */}
        <section className="ck-panel" aria-label="Home">
          <div data-testid="morgenrot-online">
            <HomeOverview
              titleClass="ck-h1"
              sublineClass="ck-sub"
              widgets={widgetsFromToday(snapshot)}
              onOpenWidget={handleWidgetOpen}
            >
              {phone ? (
                <div className="ck-home-strip">
                  <PlanetSystem
                    planets={planets}
                    attention={attention}
                    company={companyName}
                    compact
                    strip
                    onOpen={openDepartment}
                  />
                </div>
              ) : null}

              {/* Desktop: Planeten und Monde tragen den Tag, keine Karten über dem Himmel. */}
              {phone ? <HomeFocus cards={focus} phone onOpen={openFocus} /> : null}

              {phone && items.length ? (
                <ol className="ck-list">
                  {items.map((it) => (
                    <li key={it.id} className="ck-item">
                      <div className="ck-item__txt">
                        <div className="ck-item__t">{it.title}</div>
                        {it.detail ? <div className="ck-item__d" style={it.isWarning ? { color: 'var(--amber, #f59e0b)' } : undefined}>{it.detail}</div> : null}
                      </div>
                      <button
                        type="button"
                        className={it.primary ? 'ck-btn ck-btn--p' : 'ck-btn'}
                        onClick={() => it.onAction?.()}
                      >
                        {it.action}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : null}

              {/* Department pills for direct access and testing */}
              <div className="mr-depts" aria-label="Abteilungen">
                {planets.length ? (
                  planets.map((d) => (
                    <button
                      type="button"
                      key={d.id}
                      className="mr-dept"
                      data-testid="morgenrot-department"
                      onClick={() => openDepartment(d.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      {d.title}
                    </button>
                  ))
                ) : (
                  null
                )}
              </div>

              {opLedger.auditTrail.length > 0 ? (
                <div
                  className="ck-bridge-ledger"
                  data-testid="home-bridge-ledger-sync"
                  style={{
                    marginTop: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(10, 22, 26, 0.84)',
                    border: '1px solid rgba(214, 168, 72, 0.38)',
                    color: '#f3ece0',
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ color: '#f6d992', textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: 11 }}>
                      {isCafeScope && opLedger.kanzleiWeber.step4Booked
                        ? 'MÔRA · Vorgang Kanzlei Weber abgeschlossen'
                        : `Raum-Synchronisation (${opLedger.auditTrail.length} Buchungen)`}
                    </strong>
                    {isCafeScope ? (
                      <span>
                        Kasse: <b>{(opLedger.baseTillEur + opLedger.bookedRevenueEur).toFixed(2).replace('.', ',')} €</b>
                      </span>
                    ) : null}
                  </div>
                  <p style={{ margin: '5px 0 0', lineHeight: 1.35 }}>
                    {isCafeScope && opLedger.kanzleiWeber.step4Booked
                      ? opLedger.kanzleiWeber.oatMilkReorderPrepared
                        ? 'Die Reservierung Kanzlei Weber (142,00 €) ist verbucht & dokumentiert. Hafermilch-Nachbestellung (36 L) vorbereitet ✓'
                        : 'Die Reservierung ist abgeschlossen. Der Umsatz (142,00 €) wurde verbucht, der Vorgang dokumentiert. Für morgen könnte Hafermilch knapp werden (16 / 24 L). Soll ich eine Nachbestellung vorbereiten?'
                      : `${opLedger.auditTrail[0].timestamp} Uhr · ${opLedger.auditTrail[0].departmentTitle}: ${opLedger.auditTrail[0].action} → ${opLedger.auditTrail[0].result}`}
                  </p>
                  {isCafeScope && opLedger.kanzleiWeber.step4Booked && !opLedger.kanzleiWeber.oatMilkReorderPrepared ? (
                    <button
                      type="button"
                      data-testid="home-mora-reorder-btn"
                      onClick={() =>
                        recordOp({
                          idempotencyKey: 'mora-oatmilk-reorder-prep',
                          actor: 'MÔRA & Marius',
                          departmentId: 'd-verw',
                          departmentTitle: 'Verwaltung & Büro',
                          action: 'Hafermilch-Nachbestellung (36 L Barista) auf der Brücke freigegeben',
                          result: 'Nachbestellung im Kontor-Lieferantenbogen hinterlegt & dokumentiert',
                          safetyLevel: 'buchung',
                          mutate: (d) => {
                            d.kanzleiWeber.oatMilkReorderPrepared = true;
                          },
                        })
                      }
                      style={{
                        marginTop: 7,
                        padding: '4px 10px',
                        borderRadius: 6,
                        border: '1px solid #d6a848',
                        background: '#2e5e3e',
                        color: '#fff',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Nachbestellung vorbereiten →
                    </button>
                  ) : null}
                </div>
              ) : null}
            </HomeOverview>
          </div>
        </section>
    </div>
  );
}
