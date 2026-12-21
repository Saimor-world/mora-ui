'use client';
import { useDemoPhase } from '@/lib/os-prototype/skyClock';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { forMail } from '@/lib/universe/caseSamples';
import { useJournal } from '@/lib/os/JournalPreview';
import { ArrowRight, ArrowLeft, Link2 } from 'lucide-react';
import { flightOffset, useMoraPresence } from '@/lib/mora/moraPresence';
import { universeNavigationScope, useUniverseFocus } from '@/lib/lea/universeFocus';
import { openOriginalMail } from '@/features/post/originalMail';
import { dockFeed, dockFeedLabel } from '@/lib/mora/dockFeed';
import { useScopedToday } from '@/lib/os/useScopedToday';
import { isLocalPreview } from '@/lib/os-prototype/flags';
import { DocumentTransfer } from '@/features/universe/ui/DocumentTransfer';
import { openLegacyApp } from '@/lib/os-prototype/legacyApps';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { DOCK_ASK_SLOT } from '@/lib/mora/hubMood';
import { JadeMora, JADE_MORA_SRC } from '@/components/world/JadeMora';
import type { SpiritMood } from '@/components/world/MoraSpirit';
import type { TodaySnapshot, TodaySourceMeta, TodayTask } from '@/lib/api/todayClient';
import type { FeatureManifest } from '@/features/types';
import { Eye, AlarmClock, CalendarClock, CalendarDays, ChevronRight, Hammer, ListChecks, Mail, Users, Grid2X2, Keyboard, RefreshCw, Search, SunMoon, Timer } from 'lucide-react';
import { SCENES, sceneFor, type SceneId } from '@/lib/os-prototype/scene';
import { DAY_END, DAY_START, dayMarks, hhmm, instrumentLines, mailCounts, moraLine, stageCard, operationalStageCard, stations, untilText, upcomingEvents, countLabel, type InstrumentLine, type Station } from '@/lib/mora/bridgeData';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useDailyBriefing } from '@/lib/queries/useDailyBriefing';
import { useOperationalBook } from '@/lib/queries/useOperationalBook';
import { OperationalBook } from '@/features/werkstatt/ui/OperationalBook';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';
import { BridgeWindowList } from './BridgeWindowList';
import { BridgeReader, EventRow, TaskCheck } from './BridgeWork';
import './bridge-concept.css';
import './canopy.css';
import './bridge-command.css';
import {Canopy} from './Canopy';
import {FlightRadio} from './FlightRadio';

type Light = { id:string; label:string; date:string; kind:'Termin'|'Eintrag'; target:'calendar'|'today' };
export function bridgeLights(snapshot: TodaySnapshot | null): Light[] {
  if (!snapshot) return [];
  const lights: Light[] = [];
  if (snapshot.calendar.status === 'ok' && snapshot.calendar.complete) for (const e of snapshot.calendar.events) if (e.id && e.title && e.date) lights.push({id:e.id,label:e.title,date:`${e.date}${e.time ? ` ${e.time}` : ''}`,kind:'Termin',target:'calendar'});
  if (snapshot.tasks.status === 'ok' && snapshot.tasks.complete) for (const t of snapshot.tasks.items) if (t.id && t.title && t.due_date && t.status !== 'done') lights.push({id:t.id,label:t.title,date:t.due_date,kind:'Eintrag',target:'today'});
  return lights.sort((a,b)=>a.date.replace(' ','T').localeCompare(b.date.replace(' ','T')));
}
const available = (source?: TodaySourceMeta) => !!source?.complete && (source.status === 'ok' || source.status === 'empty');
function berlinNow():number {
  const parts = new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
  return Number(parts.find(x=>x.type==='hour')?.value ?? 0)*60+Number(parts.find(x=>x.type==='minute')?.value ?? 0);
}
/** y (viewBox 1440×300) der Rumpfkante bei x – die Tagesleiste liegt genau auf dieser Kurve. */
function hullY(x:number):number {
  const half=x<=720; const X=half?x:1440-x; let best=0, d=1e9;
  for(let i=0;i<=200;i++){const t=i/200,u=1-t;const bx=3*u*u*t*220+3*u*t*t*300+t*t*t*720;const by=3*u*u*t*5+3*u*t*t*64+t*t*t*64;if(Math.abs(bx-X)<d){d=Math.abs(bx-X);best=by;}}
  return best;
}
const dayX=(minute:number)=>5+(Math.min(DAY_END,Math.max(DAY_START,minute))-DAY_START)/(DAY_END-DAY_START)*90;

/** Ring eines Instruments: Anteil aus echten Zahlen (gelesen, erledigt, Tag vergangen), Nachtwache als Puls. */
const Ring=({frac,pulse}:{frac:number;pulse?:boolean})=>{const r=13,c=2*Math.PI*r;
  return <span className="bridge__ring" aria-hidden="true"><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r={r} className="bridge__ring-track" />{pulse?<polyline className="bridge__pulse" points="6,16 11,16 13,11 16,22 19,13 21,16 26,16" />:<circle cx="16" cy="16" r={r} className="bridge__ring-fill" strokeDasharray={`${Math.max(0,Math.min(1,frac))*c} ${c}`} transform="rotate(-90 16 16)" />}</svg></span>;};
type Orb={key:string;src:string;x:number;y:number;size:number};
/** Spiegelbilder der Glasplaneten: Position je Sekunde nachmessen (billig, kein Canvas). */
function useOrbReflections(water:React.RefObject<HTMLDivElement|null>):Orb[]{
  const [orbs,setOrbs]=useState<Orb[]>([]);
  useEffect(()=>{let last='';
    const measure=()=>{if (!water.current?.offsetWidth) return;const w=water.current.getBoundingClientRect();
      const next=[...document.querySelectorAll<HTMLElement>('.glass-orb')].filter(o=>!o.closest('.bridge')).map((o,i)=>{const r=o.getBoundingClientRect();const img=o.querySelector('img');
        // gespiegelt an der Wasserlinie, gestaucht wie auf echter Wasseroberfläche
        const x=r.left+r.width/2-w.left;const line=hullY(x/w.width*1440)/300*w.height;
        return {key:String(i),src:img?.getAttribute('src')??'',x,y:line+Math.max(4,(w.top+line-(r.top+r.height/2))*.22),size:r.width*.8};}).filter(o=>o.src&&o.size>0);
      const sig=next.map(o=>`${o.src}${Math.round(o.x)}:${Math.round(o.y)}`).join('|');if(sig!==last){last=sig;setOrbs(next);}};
    measure();const t=setInterval(measure,1000);window.addEventListener('resize',measure);
    return()=>{clearInterval(t);window.removeEventListener('resize',measure);};
  },[water]);
  return orbs;
}
/** Zusatz-Widgets: nur echte Snapshot-Werte; fehlt die Quelle, bleibt der Wert leer (—). */
type Widget={id:string;label:string;value:string;tone:'calm'|'amber'|'red';icon:typeof CalendarClock;sub?:string;target:'calendar'|'today'|'control'};
export function bridgeWidgets(snapshot:TodaySnapshot|null, phase:SceneId|null):Widget[]{
  const cal=snapshot&&available(snapshot.calendar)?snapshot.calendar:null;
  const tasks=snapshot&&available(snapshot.tasks)?snapshot.tasks:null;
  const next=cal?.next_event;
  const overdue=tasks?(tasks.counts.overdue??tasks.overdue.length):null;
  const count=cal?(cal.count??cal.events.filter(e=>e.date===snapshot?.date).length):null;
  const scene=phase?SCENES.find(x=>x.id===phase):null;
  return [
    {id:'next',label:'Als Nächstes',value:!cal?'—':next?`${next.time?`${next.time} `:''}${next.title.replace(/\[(fiktiv)\]|\((fiktiv)\)/gi,'').trim()}`:'Heute frei',tone:'calm',icon:CalendarClock,target:'calendar'},
    {id:'overdue',label:'Überfällig',value:overdue===null?'—':overdue?`${overdue} ${overdue===1?'Eintrag':'Einträge'}`:'Nichts',tone:overdue?'amber':'calm',icon:AlarmClock,target:'today'},
    {id:'events',label:'Termine',value:count===null?'—':String(count),tone:'calm',icon:CalendarDays,target:'calendar'},
    {id:'phase',label:'Zeit-Theme',value:scene?scene.label:'…',sub:scene?scene.range:undefined,tone:'calm',icon:SunMoon,target:'control'},
  ];
}
const clean=(t?:string|null)=>(t??'').replace(/\[(fiktiv)\]|\((fiktiv)\)/gi,'').trim();
/** Zweite Zeile je Kachel: nur echte Snapshot-Inhalte, sonst leer. */
export function tileSub(id:string, snapshot:TodaySnapshot|null):string{
  if(!snapshot)return '';
  const tasks=available(snapshot.tasks)?snapshot.tasks:null; const cal=available(snapshot.calendar)?snapshot.calendar:null;
  switch(id){
    case 'post':{if(!available(snapshot.mail))return '';const m=snapshot.mail.items.find(i=>!i.read)??snapshot.mail.items[0];return clean(m?.subject);}
    case 'today':{if(!tasks)return '';const t=tasks.due_today.find(i=>i.status!=='done');return t?clean(t.title):'';}
    case 'overdue':return tasks?.overdue[0]?clean(tasks.overdue[0].title):'';
    case 'next':return cal?.next_event?.location?clean(cal.next_event.location):'';
    case 'events':{if(!cal)return '';const n=cal.next_event?.id;const after=cal.events.filter(e=>e.date===snapshot.date&&e.id!==n&&(!cal.next_event?.time||(e.time??'')>cal.next_event.time));return after[0]?`Danach ${after[0].time?after[0].time+' ':''}${clean(after[0].title)}`:'';}
    case 'nightwatch':{if(!available(snapshot.nightwatch))return '';const at=snapshot.nightwatch.last_synced_at??snapshot.nightwatch.as_of;const d=at?new Date(at):null;return d&&!isNaN(d.getTime())?`Letzter Check ${d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:snapshot.timezone||undefined})}`:'';}
    default:return '';
  }
}
/** Ein Instrument im Dock: Kopf (Wert), bis zu drei echte Einträge, zwei echte Aktionen. */
const CHANNEL_ICON={post:Mail,today:ListChecks,team:Users,next:CalendarClock} as const;
type Instrument={id:'post'|'today'|'team'|'next';col:'outer'|'inner';label:string;value:string;detail:string;tone:Station['tone'];frac:number;lines:InstrumentLine[];offline:boolean;open:()=>void;openLabel:string};
type Props={items:FeatureManifest[]; activeId:string; onNavigate:(id:string)=>void; onMora:()=>void; onAsk?:(text:string)=>void; onMore:()=>void; onNotifications:()=>void; onSearch:()=>void; onControl?:()=>void; mood:SpiritMood; moraOpen:boolean; attention:number; phone:boolean; showLegacy:boolean };
const DISMISS_KEY='mora.bridge.dismissed';
function uniqueRows<T extends { id: string }>(entries: T[]): T[] {
  const seen = new Set<string>();
  return entries.filter(({ id }) => {
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function BridgeConcept({items,activeId,onNavigate,onMora,onMore,onNotifications,onSearch,onControl,mood,moraOpen,attention,phone,showLegacy}:Props) {
  const { snapshot, refresh, refreshing, loading, loadError }=useScopedToday({backgroundRefresh:true});
  const { data: briefing } = useDailyBriefing();
  const operations = useOperationalBook(undefined, !phone && (activeId === 'home' || activeId === 'universe'));
  const [bookScope, setBookScope] = useState<string | null>(null);
  const bookOpen = bookScope !== null && bookScope === operations.scope && operations.valid;
  const bookStatus = !operations.valid ? 'Kein Live-Kontext' : operations.query.isError ? 'Nicht verfügbar' : operations.query.isFetching ? 'Wird geladen' : operations.data ? (operations.data.ledger_entries.length ? `${operations.data.ledger_entries.length} im Überblick` : 'Keine Einträge im Überblick') : 'Kein Live-Stand';
  useEffect(() => { setBookScope(null); }, [operations.scope]);
  const briefingUnread = briefing?.metrics?.unread_mails ?? null;
  const mail = mailCounts(snapshot, briefingUnread);
  const nightwatchReady = available(snapshot?.nightwatch);
  const reportEnabled = showLegacy && !isLocalPreview();
  const incidents = nightwatchReady ? snapshot?.nightwatch.open_incidents ?? 0 : 0;
  const [now,setNow]=useState(berlinNow);
  useEffect(() => {
    const sync = () => setNow(berlinNow());
    const timer = setInterval(sync, 1000);
    document.addEventListener('visibilitychange', sync);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', sync); };
  }, []);
  const marks=useMemo(()=>dayMarks(snapshot, now, 8),[snapshot, now]);
  const line=useMemo(()=>moraLine(snapshot, now, briefingUnread),[snapshot, now, briefingUnread]);
  const gauges=useMemo(()=>stations(snapshot, briefingUnread),[snapshot, briefingUnread]);
  const role = useSessionStore(s => s.user?.role);
  const dayCard = useMemo(() => stageCard(snapshot, now, briefingUnread), [snapshot, now, briefingUnread]);
  const processCard = useMemo(() => operations.valid && !operations.query.isError && !operations.query.isFetching
    ? operationalStageCard(operations.data, operations.companyId, role) : null,
    [operations.valid, operations.query.isError, operations.query.isFetching, operations.data, operations.companyId, role]);
  // One calm hint at a time; critical incidents and today's urgent work retain priority.
  const card = dayCard?.urgent ? dayCard : processCard ?? dayCard;
  const [dismissed,setDismissed]=useState<string|null>(null);
  useEffect(()=>{try{setDismissed(sessionStorage.getItem(DISMISS_KEY));}catch{/* privat */}},[]);
  const [asking,setAsking]=useState(false);
  const shownCard=card && !(card.urgent && dismissed===card.id) ? card : null;
  // Aktiv: etwas Dringendes (bis „Später“) oder Frag MÔRA ist offen/fokussiert.
  const active=moraOpen || asking || !!shownCard?.urgent;
  const phaseOverride=useOsShellStore(s=>s.phaseOverride);
  const focusUntil=useOsShellStore(s=>s.focusUntil);
  useEffect(() => {
    if (!focusUntil) return;
    const timeout = window.setTimeout(() => {
      const store = useOsShellStore.getState();
      if (store.focusUntil === focusUntil) store.setFocusUntil(null);
    }, Math.max(0, focusUntil - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [focusUntil]);
  const [phase,setPhase]=useState<SceneId|null>(null);
  const demoPhase=useDemoPhase();
  useEffect(()=>{const p=demoPhase??phaseOverride??sceneFor(new Date()).id;setPhase(p);document.documentElement.dataset.phase=p;},[demoPhase,phaseOverride,now]);
  const scene=phase?SCENES.find(x=>x.id===phase)??null:null;
  const waterRef=useRef<HTMLDivElement>(null);
  const orbs=useOrbReflections(waterRef);
  const target=useMoraPresence(s=>s.target);
  const moraRef=useRef<HTMLButtonElement>(null);
  const [flight,setFlight]=useState<{x:number;y:number}|null>(null);
  useLayoutEffect(()=>{
    if(target.kind==='dock'){setFlight(null);return;}
    let flying=false, moved=0;
    const measure=()=>{const el=moraRef.current;if(!el)return;const prev=el.style.transform;el.style.transform='none';const home=el.getBoundingClientRect();el.style.transform=prev;const next=flightOffset(home,document.querySelector(target.selector)?.getBoundingClientRect()??null);flying=!!next;moved=Date.now();setFlight(next);};
    // Das Ziel kann sich nach dem Abflug noch setzen (Layout, Schrift). Nachmessen ohne den Flug zu stören:
    // Translate verschiebt die Mitte genau um den Versatz, also Heimat = aktuelle Mitte − Versatz. Korrigiert wird nur bei echter Abweichung.
    const settle=window.setInterval(()=>{const el=moraRef.current;const goal=document.querySelector(target.selector)?.getBoundingClientRect();if(!el||!goal||goal.width===0)return;
      // Noch nicht abgeflogen (Ziel war beim ersten Messen noch nicht da): jetzt starten.
      if(!flying){measure();return;}
      if(Date.now()-moved<1100)return; // noch im Flug (0,9 s)
      setFlight(f=>{if(!f)return f;const r=el.getBoundingClientRect();const hx=r.left+r.width/2-f.x,hy=r.top+r.height/2-f.y;
        const nx=Math.round(goal.left+goal.width/2-hx),ny=Math.round(goal.top+goal.height/2-hy);if(Math.abs(nx-f.x)<3&&Math.abs(ny-f.y)<3)return f;moved=Date.now();return {x:nx,y:ny};});},400);
    const raf=requestAnimationFrame(measure);window.addEventListener('resize',measure);
    return()=>{cancelAnimationFrame(raf);window.clearInterval(settle);window.removeEventListener('resize',measure);};
  },[target]);
  // Im Gespräch fliegt MÔRA in die Mitte über dem See und wird größer, sonst (Flug zu einem Planeten) kleiner.
  const [inTransit, setTransit] = useState(false);
  useEffect(() => {
    if (target.kind !== 'anchor' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setTransit(false);
      return;
    }
    setTransit(true);
    const timer = window.setTimeout(() => setTransit(false), 880);
    return () => window.clearTimeout(timer);
  }, [target]);
  const flightScale=target.kind==='anchor'&&target.reason==='stage'?(phone?1.1:1.3):.7;
  const openNightwatch=()=>useOsShellStore.getState().setNightwatchOpen(true);
  const openTarget=(t:'calendar'|'post'|'nightwatch'|'today'|'operational-book')=>{
    if (t === 'operational-book') {
      if (operations.valid && operations.current() && processCard) setBookScope(operations.scope);
      return;
    }
    if (t === 'post' && card?.kind === 'mail' && snapshot && postFeed) {
      const urgent = instrumentLines(snapshot, 'post', now, snapshot.mail.items.length).find(row => row.tone === 'amber');
      if (urgent) { openMail(urgent.id); return; }
    }
    return t==='calendar'?openLegacyApp('calendar'):t==='post'||t==='today'?onNavigate(t):openNightwatch();
  };
  const later=()=>{if(!card)return;setDismissed(card.id);setAsking(false);try{sessionStorage.setItem(DISMISS_KEY,card.id);}catch{/* privat */}};
  // Cockpit: 4 Hauptinstrumente (Universe, Post, Heute, Mehr). MÔRA sitzt in der Mitte des Sees.
  // Suche, Kalender, Mitteilungen und Kontrollzentrum liegen unter Mehr bzw. als ruhige Leiste.
  const MAIN_IDS = ['universe','post','today'] as const;
  const byId = new Map(items.map(item=>({id:item.id,name:item.title,icon:item.icon,action:()=>onNavigate(item.id)})).map(c=>[c.id,c]));
  const controls = [
    ...MAIN_IDS.map(id=>byId.get(id)).filter((c):c is NonNullable<typeof c>=>!!c),
    {id:'more',name:'Mehr',icon:Grid2X2,action:onMore},
  ];
  const rail = [
    byId.get('universe'), byId.get('post'), byId.get('today'), byId.get('knowledge'),
    { id: 'work', name: 'Werkstatt', icon: Hammer, action: () => openLegacyApp('work') },
    byId.get('finance'), byId.get('settings'), controls[controls.length - 1],
  ].filter((item): item is typeof controls[number] => !!item);
  const renderControl = (control:typeof controls[number], inRail = false) => {
    const Icon=control.icon;
    const count=control.id==='post' ? mail.unread : control.id==='today' && available(snapshot?.tasks) ? gauges[1].count : control.id==='notifications' ? attention+incidents : null;
    const next=snapshot?.calendar.next_event;
    const status=control.id==='calendar' && available(snapshot?.calendar) && next?.time ? `Heute ${next.time}` : null;
    const tip=status ? `${control.name} · ${status}` : control.name;
    const here=control.id===activeId || (control.id==='universe' && activeId==='home');
    return <button type="button" key={control.id} className="bridge__app" data-feature={control.id} title={tip} data-tip={tip} data-active={here?'true':undefined} onClick={control.action} aria-label={inRail && ['universe','more','finance','post','today'].includes(control.id) ? tip + " öffnen" : tip} aria-current={here?'page':undefined}><span className="bridge__app-icon"><Icon size={22} strokeWidth={1.5} /></span><span className="bridge__app-name">{control.name}</span>{typeof count==='number' && count>0 ? <b className="bridge__badge" data-kind={control.id==='post'?'mail':undefined} data-alert={control.id==='notifications' && incidents>0 ? 'true' : undefined}>{count>99?'99+':count}</b> : null}</button>;
  };

  const postFeed = dockFeed(snapshot, snapshot?.mail, Boolean(loading || loadError));
  const todayFeed = dockFeed(snapshot, snapshot?.tasks, Boolean(loading || loadError));
  const inbox = snapshot && postFeed && available(snapshot.mail) ? snapshot.mail.items : [];
  const [post,today,team]=gauges;
  const tasks=snapshot&&todayFeed&&available(snapshot.tasks)?snapshot.tasks:null;
  const cal=snapshot&&available(snapshot.calendar)?snapshot.calendar:null;
  const mailRows = uniqueRows([...inbox.filter(m => !m.read), ...inbox.filter(m => m.read)]);
  const dueRows = uniqueRows([...(tasks?.overdue ?? []), ...(tasks?.due_today ?? [])]
    .filter(entry => entry.status !== 'done' && entry.title));
  const bridgeScope = universeNavigationScope();
  const [peek, setPeek] = useState('');
  const [readId, setReadId] = useState('');
  const [doneTasks, setDoneTasks] = useState<Record<string, () => void>>({});
  const readMail = readId ? inbox.find(entry => entry.id === readId) ?? null : null;
  const trial = useJournal(forMail(peek));
  const sample = trial && activeId === 'universe' && inbox.some(entry => entry.id === trial.item.mail) ? trial : null;
  const reading = sample && forMail(peek) && inbox.find(entry => entry.id === peek);

  const readingId = reading ? reading.id : null;
  const unreadChange = sample?.desk.received && !sample.desk.reviewed;
  const currentTask = sample && [...(tasks?.items??[]),...(tasks?.due_today??[]),...(tasks?.overdue??[])].find(t=>t.id===sample.item.task);
  const rows = reading && currentTask ? [currentTask,...dueRows.filter(t=>t.id!==currentTask.id)] : dueRows;
  const guide = !!sample && !!(readingId || unreadChange) && !moraOpen;
  useEffect(()=>{
    if (!guide) return;
    const root = document.documentElement;
    const release = () => {
      const {target, goHome} = useMoraPresence.getState();
      if (target.kind === 'anchor' && target.reason === 'evidence') goHome();
    };
    const position = () => {
      if (root.hasAttribute('data-os-work')) release();
      else useMoraPresence.getState().goTo('[data-source-anchor]', 'evidence');
    };
    // A reply may arrive while the editor covers the original source.
    const observer = new MutationObserver(position);
    observer.observe(root, {attributes:true, attributeFilter:['data-os-work']});
    position();
    return () => { observer.disconnect(); release(); };
  },[guide,readingId,activeId,sample?.item.task]);
  const closePeek = () => {
    setPeek('');
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-testid="bridge-mail-' + peek + '"]')?.focus());
  };
  useEffect(() => { setPeek(''); }, [activeId, bridgeScope]);
  useEffect(() => {
    if (!readingId) return;
    trial?.select();
    document.querySelector<HTMLElement>('[data-testid="peek-close"]')?.focus({preventScroll:true});
  // The selection function is bound to the current fixture.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readingId]);
  const mailOrigin = useRef<{ id: string; scope: string } | null>(null);
  const openMail = (id: string) => {
    mailOrigin.current = { id, scope: universeNavigationScope() };
    openOriginalMail(id);
  };
  useEffect(() => {
    const origin = mailOrigin.current;
    if (!origin || activeId === 'post') return;
    mailOrigin.current = null;
    if ((activeId !== 'universe' && activeId !== 'home') || origin.scope !== universeNavigationScope()) return;
    // The feature changes before its suspense boundary has committed the new surface.
    let frame = 0;
    let attempts = 0;
    const restore = () => {
      if (origin.scope !== universeNavigationScope()) return;
      const button = document.querySelector<HTMLElement>('[data-testid="bridge-mail-' + CSS.escape(origin.id) + '"]')
        ?? document.querySelector<HTMLElement>('[data-testid="bridge-post"] button');
      if (button?.getClientRects().length) button.focus();
      else if (++attempts < 90) frame = requestAnimationFrame(restore);
    };
    frame = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(frame);
  }, [activeId]);
  const openDueRow = (entry: TodayTask) => {
    if (bridgeScope !== universeNavigationScope()) return;
    setPeek('');
    if (!entry.department_id) { onNavigate('today'); return; }
    useUniverseFocus.getState().show({ planetId: entry.department_id, taskId: entry.id, from: 'bridge', scopeKey: universeNavigationScope() });
    onNavigate('universe');
  };
  const nextMark=marks.find(m=>m.minute>=now)??null;
  const upcoming=upcomingEvents(snapshot,now);
  const nextEvent = snapshot?.calendar.events.find(event => event.id === upcoming[0]?.id);
  const until=untilText(snapshot,now);
  const readFrac=mail.unread!==null&&snapshot?.mail.items.length?1-Math.min(1,mail.unread/Math.max(snapshot.mail.items.length,mail.unread)):mail.unread===0?1:0;
  const instruments:Instrument[]=[
    {id:'post',col:'outer',label:'Post',value:mail.unread===null?post.value:countLabel(mail.unread,'Mail','Mails'),detail:post.detail,tone:post.tone,frac:readFrac,lines:instrumentLines(snapshot,'post',now),offline:mail.unread===null,open:()=>onNavigate('post'),openLabel:'Postfach'},
    {id:'today',col:'inner',label:'Heute',value:today.value,detail:today.detail,tone:today.tone,frac:today.progress??0,lines:instrumentLines(snapshot,'today',now),offline:!tasks,open:()=>onNavigate('today'),openLabel:'Einträge'},
    {id:'team',col:'inner',label:'Schichtplan',value:team.value,detail:team.detail,tone:team.tone,frac:team.tone==='calm'?1:.5,lines:instrumentLines(snapshot,'team',now),offline:!cal,open:()=>openLegacyApp('calendar'),openLabel:'Schichtplan'},
    {id:'next',col:'outer',label:'Als Nächstes',value:!cal?'—':upcoming.length?countLabel(upcoming.length,'Termin','Termine'):'Frei',detail:!cal?'':upcoming[0]?`${upcoming[0].when} ${upcoming[0].label}${upcoming[0].id===nextMark?.id&&until?` · ${until}`:''}`:'',tone:nextMark?.problem?'amber':'calm',frac:(now-DAY_START)/(DAY_END-DAY_START),lines:instrumentLines(snapshot,'next',now),offline:!cal,open:()=>openLegacyApp('calendar'),openLabel:'Kalender'},
  ];
  // 2–3 Lichtpunkte auf dem Wasser, nur wenn es etwas aus CORE gibt. Keine leeren Glas-Kacheln, kein „Nichts fällig“.
  const lakeLights = [
    !instruments[0].offline && (mail.unread ?? 0) > 0 ? instruments[0] : null,
    !instruments[1].offline && (typeof today.count === 'number' ? today.count > 0 : !/^Nichts /.test(today.value) && today.value !== 'Offline') ? instruments[1] : null,
    !instruments[3].offline && upcoming.length > 0 ? instruments[3] : null,
  ].filter((g): g is Instrument => !!g).slice(0, 3);
  const light = (g: Instrument) => {
    const Icon = CHANNEL_ICON[g.id];
    const m = /^(\d[\d.]*\+?)\s+(.+)$/.exec(g.value);
    return <article key={g.id} className="bridge__light" data-station={g.id} data-tone={g.tone} data-testid={`dock-light-${g.id}`}>
      <button type="button" className="bridge__glow" onClick={g.open} aria-label={`${g.label}: ${g.value}${g.detail?` · ${g.detail}`:''}`} title={g.detail||g.value}>
        <span className="bridge__glow-orb" aria-hidden="true"><Icon size={14} strokeWidth={1.7} /></span>
        {m ? <strong>{m[1]}</strong> : <strong>{g.value}</strong>}
        <small>{g.label}</small>
      </button>
    </article>;
  };
  const asOf=snapshot?.generated_at?new Date(snapshot.generated_at):null;
  const stand=asOf&&!isNaN(asOf.getTime())?asOf.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:snapshot?.timezone||'Europe/Berlin'}):null;
  const dateText=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Berlin'}).format(new Date());
  const focusLeft=focusUntil?Math.max(0,Math.ceil((focusUntil-Date.now())/60000)):0;
  const toggleFocus=()=>{const st=useOsShellStore.getState();st.setFocusUntil(st.focusUntil?null:Date.now()+25*60_000);};
  const nightwatch=gauges[3];
  // Tagesbogen: höchstens 4 Beschriftungen, keine im MÔRA-Bereich und keine direkt an „Jetzt“.
  const nowX=dayX(now);
  const arc=marks.map(m=>({...m,x:dayX(m.minute)})).filter(m=>Math.abs(m.x-50)>=11 && Math.abs(m.x-nowX)>=6)
    .reduce<(typeof marks[number]&{x:number})[]>((kept,m)=>kept.length<4 && kept.every(k=>Math.abs(k.x-m.x)>=16) ? [...kept,m] : kept,[])
    .sort((a,b)=>a.x-b.x);
  return <nav className="os-dock bridge" data-variant="c" aria-label="Hauptnavigation" data-testid="os-dock">
    <div className="bridge__body" data-guide={guide ? "yes":undefined} data-testid="dock" data-active={active?'true':undefined} data-stage={moraOpen?'true':undefined}>
      {activeId==='universe' && !phone && <Canopy/>}
      <DocumentTransfer mail={inbox} />
      <svg className="bridge__hull" viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="bridge-glass" x1="0" y1="0" x2="0" y2="1"><stop style={{stopColor:'var(--dw-top)'}} stopOpacity=".38" /><stop offset=".35" style={{stopColor:'var(--dw-mid)'}} stopOpacity=".7" /><stop offset="1" style={{stopColor:'var(--dw-bot)'}} stopOpacity=".95" /></linearGradient><linearGradient id="bridge-edge" x1="0" y1="0" x2="1" y2="0"><stop style={{stopColor:'var(--dw-rim)'}} stopOpacity=".12" /><stop offset=".3" style={{stopColor:'var(--dw-rim-hi)'}} stopOpacity=".6" /><stop offset=".5" style={{stopColor:'var(--dw-rim-hi)'}} stopOpacity="0" /><stop offset=".7" style={{stopColor:'var(--dw-rim-hi)'}} stopOpacity=".6" /><stop offset="1" style={{stopColor:'var(--dw-rim)'}} stopOpacity=".12" /></linearGradient></defs>
        <path d="M0 0 C220 5 300 64 720 64 C1140 64 1220 5 1440 0 L1440 300 L0 300 Z" fill="url(#bridge-glass)" />
        <path d="M0 0 C220 5 300 64 720 64 C1140 64 1220 5 1440 0" fill="none" stroke="url(#bridge-edge)" strokeWidth="6" strokeOpacity=".18" vectorEffect="non-scaling-stroke" /><path d="M0 0 C220 5 300 64 720 64 C1140 64 1220 5 1440 0" fill="none" stroke="url(#bridge-edge)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path className="deck-glint" d="M0 235 Q645 292 1440 235" stroke="url(#bridge-edge)" fill="none" strokeOpacity=".36"/>
      </svg>
      <div ref={waterRef} className="bridge__water" aria-hidden="true">
        <span className="bridge__reflect">{orbs.map(o=>(
          // eslint-disable-next-line @next/next/no-img-element
          <img key={o.key} src={o.src} alt="" style={{left:o.x,top:o.y,width:o.size,height:o.size*.6,marginLeft:-o.size/2}} />
        ))}</span>
        <span className="bridge__sparkle" /><span className="bridge__ripple" />
      </div>
      <span className="bridge__plate" aria-hidden="true" />
      <section className="bridge__day" aria-label="Tagesverlauf 6 bis 22 Uhr">
        {arc.map(m=><button key={m.id} type="button" className="bridge__mark" data-problem={m.problem?'true':undefined} data-past={m.minute<now?'true':undefined} data-edge={m.x<16?'start':m.x>84?'end':undefined} style={{left:`${m.x}%`,top:`${hullY(m.x*14.4)/3}%`}} onClick={()=>openLegacyApp('calendar')} aria-label={`${m.time} ${m.label}`}><span className="bridge__mark-label"><b>{m.time}</b> {m.label}</span></button>)}
        {now>=DAY_START && now<=DAY_END ? <span className="bridge__now" data-center={Math.abs(nowX-50)<12?'true':undefined} style={{left:`${nowX}%`,top:`${hullY(nowX*14.4)/3}%`}} aria-label={`Jetzt ${hhmm(now)}`} title={`Jetzt ${hhmm(now)}`}><i>{hhmm(now)}</i></span> : null}
        <div className="bridge__curve-controls">
          <button type="button" className="bridge__curve-control bridge__curve-control--schedule" data-testid="bridge-curve-calendar"
            onClick={() => openLegacyApp('calendar', { date: nextEvent?.date })} aria-label="Kalender öffnen" title={nextEvent?.title}>
            <CalendarDays size={18} aria-hidden />
            <span><small>{upcoming[0] ? 'Als Nächstes' : 'Kalender'}</small>
              <strong>{upcoming[0] ? [upcoming[0].when, clean(nextEvent?.title) || upcoming[0].label].filter(Boolean).join(' · ') :
                cal ? 'Keine weiteren Termine' : 'Terminstand nicht verfügbar'}</strong></span>
            <ChevronRight size={14} aria-hidden />
          </button>
          <button type="button" className="bridge__curve-control bridge__curve-control--focus" data-testid="bridge-curve-focus"
            aria-label="Nicht stören" aria-pressed={!!focusUntil} onClick={toggleFocus}>
            <Timer size={18} aria-hidden />
            <span><small>Fokus</small><strong>{focusUntil ? `${focusLeft} min · Nicht stören aktiv` : '25 min · Nicht stören'}</strong></span>
            <ChevronRight size={14} aria-hidden />
          </button>
        </div>
      </section>
      <div className="bridge-rail" role="group" aria-label="Arbeitsbereiche">{rail.map(c => renderControl(c, true))}</div>
      <section className="bridge__deck" aria-label="Lage" data-reading={reading || readMail ? 'yes' : undefined}
        onKeyDown={e => { if (reading && e.key === 'Escape') { e.stopPropagation(); closePeek(); } else if (readMail && e.key === 'Escape') { e.stopPropagation(); setReadId(''); } }}>
        {readMail && !reading ? <BridgeReader mail={readMail} onClose={() => { setReadId(''); requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-testid="bridge-peek-' + readMail.id + '"]')?.focus()); }} onOpen={() => { setReadId(''); openMail(readMail.id); }} /> : null}
        {reading && <section className="bridge-letter" aria-label="Nachricht auf der Brücke">
          <button type="button" onClick={closePeek} data-testid="peek-close"><ArrowLeft size={16}/> Post</button>
          <strong>{reading.from}</strong>
          <p>{reading.id === sample?.item.reply ? sample.item.followUp : sample?.item.request}</p>
          <button type="button" onClick={() => {setPeek('');openMail(reading.id);}}>Originalmail öffnen <ArrowRight size={15}/></button>
        </section>}
        {lakeLights.slice(0,2).map(light)}
        {byId.has('post') && <section className="cockpit-module cockpit-module--post" data-testid="bridge-post" data-feed={postFeed} aria-label="Post auf der Brücke">
          <h2><button type="button" onClick={() => onNavigate('post')} aria-label="Postfach öffnen">
            <Mail size={18} aria-hidden /> Post <small>{!postFeed || mail.unread === null ? loading ? 'Wird geladen' : 'Nicht verfügbar' : countLabel(mail.unread, 'ungelesen', 'ungelesen')}</small><ChevronRight size={16} aria-hidden />
          </button>
          {postFeed && <em className="cockpit-module__feed">{dockFeedLabel(postFeed)}</em>}
          </h2>
          <ul className="cockpit-queue" key={bridgeScope} aria-label="Nachrichten">
            {mailRows.map(entry => <li key={entry.id}>
              <button type="button" onClick={() => sample && forMail(entry.id) ? setPeek(entry.id) : openMail(entry.id)} data-testid={`bridge-mail-${entry.id}`} title={[entry.from, clean(entry.subject)].filter(Boolean).join(' · ')}>
                <i data-unread={!entry.read} aria-hidden /><span>{clean(entry.subject) || '(ohne Betreff)'}</span>
                <ChevronRight size={14} aria-hidden />
              </button>
              {!(sample && forMail(entry.id)) ? <button type="button" className="bridge-peek" data-testid={`bridge-peek-${entry.id}`} aria-label={`Hier lesen: ${clean(entry.subject) || 'Nachricht'}`} title="Hier lesen" onClick={() => setReadId(entry.id)}><Eye size={13} aria-hidden /></button> : null}
            </li>)}
          </ul>
          {!mailRows.length && postFeed && <p>Keine Nachrichten in der Übersicht</p>}
        </section>}
        {byId.has('today') && <section className="cockpit-module cockpit-module--today" data-testid="bridge-today" data-feed={todayFeed} aria-label="Heute auf der Brücke">
          <h2><button type="button" onClick={() => onNavigate('today')} aria-label="Tagesplan öffnen">
            <ListChecks size={19} aria-hidden /> Heute <small>{tasks ? (today.count === 0 ? 'Nichts fällig' : today.value) : loading ? 'Wird geladen' : 'Nicht verfügbar'}</small><ChevronRight size={16} aria-hidden />
          </button>
          {todayFeed && <em className="cockpit-module__feed">{dockFeedLabel(todayFeed)}</em>}
          </h2>
          <ul className="cockpit-queue" key={bridgeScope + (readingId ?? '')} aria-label="Aufgaben">
            {!reading ? upcoming.filter(u => /^\d\d:\d\d$/.test(u.when) || u.when === 'Heute').slice(0, 1).map(u => <li key={'ev-' + u.id} data-kind="event"><EventRow id={u.id} when={u.when} label={u.label} date={snapshot?.calendar.events.find(e => e.id === u.id)?.date} /></li>) : null}
            {rows.filter(entry => !doneTasks[entry.id]).map(entry => <li key={entry.id} data-checkable="true" data-connected={reading && entry.id === sample?.item.task ? "yes" : undefined}>
              <TaskCheck id={entry.id} title={clean(entry.title)} onDone={(id, undo) => setDoneTasks(d => ({ ...d, [id]: undo }))} />
              <button type="button" onClick={() => openDueRow(entry)} data-testid={`bridge-entry-${entry.id}`} title={clean(entry.title)}>
                {reading && entry.id === sample?.item.task ? <Link2 size={17} aria-label="Mit dieser Nachricht verknüpft" /> :
                  <i data-late={tasks?.overdue.some(task => task.id === entry.id)} aria-hidden />}
                <span>{clean(entry.title)}</span><ChevronRight size={14} aria-hidden />
              </button>
            </li>)}
          </ul>
          {Object.keys(doneTasks).length ? <button type="button" className="bridge-undo" data-testid="bridge-undo" onClick={() => { Object.values(doneTasks).forEach(u => u()); setDoneTasks({}); }}>Erledigt · rückgängig</button> : null}
        </section>}
        <div className="bridge__heart" data-mood={mood} data-attention={attention>0?'true':undefined}>
          <span className="bridge__beam" aria-hidden="true" />
          <span className="bridge__aura" aria-hidden="true"><i /><i /><i /><i /></span>
          <button ref={moraRef} data-presence={inTransit ? 'travelling' : flight ? 'accompanying' : asking || moraOpen || active ? 'attentive' : focusUntil ? 'quiet' : 'present'} type="button" className="bridge__mora" data-flying={flight?'true':undefined} style={flight?{transform:`translate(${flight.x}px, ${flight.y}px) scale(${flightScale})`}:undefined} aria-pressed={moraOpen} aria-label={guide && flight ? 'MÔRA · Originalbeleg öffnen' : 'MÔRA'} onClick={()=>{
            if(guide && flight && sample){setPeek('');openMail(readingId ?? (unreadChange ? sample.item.reply : sample.item.mail))}else onMora();
          }} data-testid="dock-mora" ><span data-testid="mora-mark"><JadeMora size={phone?84:130} mood={mood} /></span>{phone?null:<span className="bridge__mora-reflect" data-testid="mora-reflection" aria-hidden="true">{/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={JADE_MORA_SRC} alt="" width={100} height={100} draggable={false} /></span>}</button>
          <div className="bridge__field" data-field="mora" data-kind={shownCard?.kind} data-urgent={shownCard?.urgent?'true':undefined}>
            
            {sample ? <div className="bridge-next" aria-live="polite">
              <small>{unreadChange ? 'Seit der Pause' : sample.desk.started ? 'Fortsetzen' : reading ? 'Verknüpft' : 'Im Fokus'}</small>
              <strong>{unreadChange ? sample.item.topic : sample.desk.started ? sample.item.project : sample.item.budget ? '16 oder 24 Seiten?' : sample.item.event ? 'Andruck prüfen' : 'Rückruf planen'}</strong>
              <button type="button" data-testid="journal-open" onClick={() => {
                if (!reading && !sample.desk.started) setPeek(sample.item.mail);
                else {setPeek(''); sample.open();}
              }}>{sample.desk.started ? 'Weiterarbeiten' : reading ? (sample.item.paper??'Aufgabe')+' öffnen' : 'Anfrage lesen'} <ArrowRight size={16}/></button>
            </div> : <>
            <p className="bridge__voice" aria-live="polite">{shownCard ? shownCard.title : line}</p>
            {shownCard ? <>{shownCard.facts?.length ? <ul className="bridge__facts" data-testid="stage-facts">{shownCard.facts.map(f=><li key={f}>{f}</li>)}</ul> : null}<div className="bridge__field-card"><button type="button" data-primary="true" onClick={()=>openTarget(shownCard.primary.target)}>{shownCard.primary.label}</button>{shownCard.urgent?<button type="button" onClick={later}>Später</button>:null}</div></> : null}
            </>}
            <div id={DOCK_ASK_SLOT} className="bridge__ask" onFocus={()=>setAsking(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setAsking(false);}}>{activeId==='universe'&&!phone&&!moraOpen?<FlightRadio key={bridgeScope} ask={onMora}/>:(<button type="button" onClick={onMora} aria-label="MÔRA fragen" data-testid="dock-ask-open"><Search size={15} strokeWidth={1.75} aria-hidden="true" /><span>MÔRA</span><kbd>M</kbd></button>)}</div>
          </div>
        </div>
        {lakeLights.slice(2,3).map(light)}
      </section>
      <section className="cockpit-agents" aria-label="Agenten">
        <button type="button" className="cockpit-agent cockpit-agent--nightwatch" disabled={!nightwatchReady || !reportEnabled} data-testid="bridge-nightwatch" onClick={openNightwatch}>
          <svg className="cockpit-agent__perch" viewBox="0 0 110 38" aria-hidden="true">
            <path d="M1 34 C31 34 43 23 62 22 S92 22 109 10 M37 28 Q27 17 20 17 M75 22 Q83 14 84 7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M83 11 Q88 1 98 3 Q96 11 83 11 M25 19 Q14 19 10 13 Q20 10 25 19" fill="currentColor" />
          </svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nightwatch/eule.png" alt="" width={48} height={60} />
          <span>Nachtwache<small>{!reportEnabled ? 'Bericht inaktiv' : nightwatchReady ? nightwatch.value : 'Kein Status verfügbar'}</small></span>
        </button>
      </section>
      <div className="bridge__status" data-side="left">
        <span className="bridge__clock"><b>{hhmm(now)}</b><small>{dateText}</small>{stand?<small className="bridge__clock-source">{`Stand ${stand}`}</small>:null}</span>
        <button type="button" className="bridge__chip bridge__duplicate-control" data-quiet="true" onClick={()=>{void refresh();}} disabled={refreshing} aria-label="Lage neu laden" title={stand?`Stand ${stand} · neu laden`:'Lage laden'}><RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" data-spin={refreshing?'true':undefined} /></button>
        {scene ? <button type="button" className="bridge__chip" onClick={onControl??onMore} title={`Zeit-Theme ${scene.label} · ${scene.range} – Farbwelt und Themes im Kontrollzentrum`}><SunMoon size={14} strokeWidth={1.75} aria-hidden="true" /><span>{scene.label}</span></button> : null}
      </div>
      <div className="bridge__pill" role="toolbar" aria-label="Apps">{controls.map(c => renderControl(c))}</div>
      <div className="bridge__status" data-side="right">
        <BridgeWindowList />
        {operations.valid && <button className="bridge__chip" type="button" onClick={() => setBookScope(operations.scope)} data-testid="bridge-operational-book" title={bookStatus} aria-label="Betriebsbuch öffnen"><BookOpen size={16} aria-hidden /><span className="sr-only">{bookStatus}</span></button>}
        <button type="button" className="bridge__chip bridge-refresh" disabled={refreshing} onClick={() => void refresh()} aria-label="Daten aktualisieren">
          <RefreshCw size={14} aria-hidden /><span>{refreshing ? 'Lädt' : stand ? `Stand ${stand}` : 'Neu laden'}</span>
        </button>
        {nightwatchReady ? <button type="button" className="bridge__chip bridge__duplicate-control" data-tone={nightwatch.tone} onClick={openNightwatch} title={`Nachtwache: ${nightwatch.value}${tileSub('nightwatch',snapshot)?` · ${tileSub('nightwatch',snapshot)}`:''}`} aria-label={`Nachtwache: ${nightwatch.value}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nightwatch/eule.png" alt="" width={13} height={16} /><span>{nightwatch.value}</span></button> : null}
        <button type="button" className="bridge__chip bridge__duplicate-control" data-on={focusUntil?'true':undefined} onClick={toggleFocus} aria-pressed={!!focusUntil} title="Fokus: 25 Minuten ohne Unterbrechung (⌘⇧F)"><Timer size={14} strokeWidth={1.75} aria-hidden="true" /><span>{focusUntil?`Fokus · noch ${focusLeft} min`:'Fokus 25 min'}</span></button>
        <button type="button" className="bridge__chip" data-quiet="true" onClick={()=>useOsShellStore.getState().setShortcutsOpen(true)} aria-label="Tastenkürzel" title="Tastenkürzel (?)"><Keyboard size={14} strokeWidth={1.75} aria-hidden="true" /></button>
        {showLegacy ? <Link href="/home?classic=1" className="bridge__legacy" data-testid="legacy-shell-link">Klassisch</Link> : null}
      </div>
    </div>
    {bookOpen ? <OperationalBook companyId={operations.companyId} departmentId="" folderIds={[]} task={null} onClose={() => setBookScope(null)} /> : null}
    </nav>;
}
