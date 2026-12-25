'use client';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react';
import { useWorld } from '@/lib/lea/useWorld';
import { useDayActions } from '@/lib/lea/useDayActions';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useDemoStore } from '@/lib/demo/demoStore';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { isLocalDemoFallback } from '@/lib/api/http';
import { resolveSurfaceProfile } from '@/lib/os/surfaceProfile';
import { openOriginalMail } from '@/features/post/originalMail';
import { profiles, personal, profileFor, suggest, taskFrom } from './profiles';
import { useQueryClient } from '@tanstack/react-query';
import { useWorldTaskQueryKey } from '@/lib/lea/worldTaskKey';
import type { WorldTask } from '@/lib/lea/world';
import './workworld.css';

type Props = { org: string; preview: boolean; close: () => void; ask: (text: string) => void; universe: () => void };
type World = ReturnType<typeof useWorld>;

export function WorkWorld(props: Props) {
  const world = useWorld();
  const user = useSessionStore(s => s.user);
  const demo = useDemoStore(s => s.demoCompanyId);
  const epoch = useDemoStore(s => s.scopeGeneration);
  const role = useOsShellStore(s => s.rolePreview);
  const identity = JSON.stringify([user?.tenant_id, user?.id, world.companyId, demo, role]);
  return <Workspace key={JSON.stringify([identity, epoch, world.sessionGeneration])} {...props} world={world}
    preference={'saimor.workworld.v1.' + identity} demo={!!demo} />;
}

function Workspace({world, org, preview, preference, demo, close, ask, universe}: Props & {
  world: World; preference: string; demo: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const {companyId} = world;
  const actions = useDayActions(companyId);
  const query = useQueryClient();
  const taskKey = useWorldTaskQueryKey(companyId);
  const sandbox = preview && companyId === 'company-local-demo';
  const [rooms, mapRoom] = useState<Record<string,string>>(() => {
    try { return JSON.parse(sessionStorage.getItem(preference+'.places') || '{}') ?? {}; } catch { return {}; }
  });
  const [saved] = useState(() => {
    try { return JSON.parse(localStorage.getItem(preference) || 'null'); } catch { return null; }
  });
  const [page, go] = useState<'start'|'confirm'|'desk'>(saved ? 'desk' : 'start');
  const [profile, choose] = useState(() => profileFor(saved?.name));
  const [team, setTeam] = useState(saved?.team === true);
  const [words, type] = useState('');
  const [title, edit] = useState('');
  const [folder, select] = useState('');
  const [due, date] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, say] = useState('');
  const [place, visit] = useState('');
  const [history, showHistory] = useState(false);
  const [highlight, focus] = useState('');
  const lock = useRef(false);
  const local = demo || companyId === 'company-local-demo' || isLocalDemoFallback() ||
    (!!companyId?.startsWith('demo-') && !resolveSurfaceProfile(window.location.hostname).isPublicDemoSurface);
  const ready = world.enabled && !!companyId && !world.tasksUnavailable && (!preview || local);
  // Virtual places exist only in the isolated local preview. Never submit them to CORE.
  const virtual = profile.places.map((label,i)=>({label, id:profile.name+'-'+i,department:''}));
  const tasks = ready ? world.tasks.filter(t => !t.company_id || t.company_id === companyId)
    .filter(t=> !sandbox || virtual.some(v=>v.id===rooms[t.id]))
    .map(t=>sandbox ? {...t,folder_id:rooms[t.id]} : t) : [];
  const folders = sandbox ? virtual : (ready && !world.failed ? world.finder : []).filter(p => p.kind === 'department')
    .flatMap(p => p.moons.map(m => ({id:m.id, label:p.name + ' · ' + m.name, department:p.id})))
    .filter((f,_,all) => f.id && all.filter(x => x.id === f.id).length === 1);
  const target = folders.find(f => f.id === folder);
  const done = (s:string) => /^(done|completed|closed|erledigt)$/i.test(s);
  const visible = tasks.filter(t => (!place || t.folder_id === place) && done(t.status) === history)
    .sort((a,b) => Number(b.id === highlight) - Number(a.id === highlight) ||
      (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const current = visible[0];
  const destinations = folders.map(f=>({...f,count:tasks.filter(t=>t.folder_id===f.id && !done(t.status)).length}))
    .filter(f=>sandbox || f.count>0 || f.id===place).sort((a,b)=>sandbox ? 0 : b.count-a.count).slice(0,3);
  const photo = profile.scene === 'backstube' ? '/universe/worlds/kueche.webp' : '/werkstatt/room-' + profile.scene + '-morgen.webp';
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const remember = () => {
    try { localStorage.setItem(preference, JSON.stringify({name:profile.name, team})); }
    catch { say('Die Ansicht bleibt nur bis zum Schließen erhalten.'); }
  };
  function review() {
    const match = suggest(words);
    if (match !== personal) changeProfile(match.name);
    edit(taskFrom(words));
    say(''); go('confirm');
  }
  async function change(create: boolean) {
    if (lock.current || !ready || (create ? !title.trim() || (!!folder && !target) : !current)) return;
    lock.current = true; setBusy(true); say('');
    try {
      const oldIds = new Set(world.tasks.map(t=>t.id));
      const ok = create ? await actions.addTask(title.trim(), sandbox ? null : target?.id, due || null, sandbox ? null : target?.department)
        : await actions.setDone(current, !history);
      if (!ok) { say('Keine Bestätigung. Bitte den Aufgabenstand prüfen, bevor du es erneut versuchst.'); return; }
      if (create) {
        const created = query.getQueryData<WorldTask[]>(taskKey)?.find(t=>!oldIds.has(t.id) && t.title===title.trim() && (!t.company_id || t.company_id===companyId));
        if (created && sandbox) {
          const next = {...rooms, [created.id]:target?.id ?? virtual[0].id};
          mapRoom(next);
          try { sessionStorage.setItem(preference+'.places',JSON.stringify(next)); } catch { /* ephemeral */ }
        }
        focus(created?.id ?? '');
        remember(); visit(target?.id ?? ''); showHistory(false); type(''); edit(''); date(''); go('desk');
        say('Aufgabe angelegt · ' + title.trim());
      } else {
        say(history ? 'Wieder offen.' : 'Erledigt. Unter „Erledigt“ kannst du die Aufgabe wieder öffnen.');
      }
      if (!create) focus(current.id);
    } catch { say('Der Stand ist unklar. Bitte die Aufgaben prüfen.'); }
    finally { lock.current = false; setBusy(false); }
  }
  const changeProfile = (name:string) => { choose(profileFor(name)); select(''); visit(''); focus(''); };
  const pick = <label>Betrieb<select value={profile.name} onChange={e => changeProfile(e.target.value)}>
    {[personal,...profiles].map(p => <option key={p.name}>{p.name}</option>)}</select></label>;
  return <dialog ref={dialog} className="ww" aria-label="Meine Arbeitswelt" data-testid="workworld"
    onCancel={e => {e.preventDefault(); if (!busy) close();}} onKeyDown={e => e.stopPropagation()}
    style={{backgroundImage:'url("' + photo + '"), url("/werkstatt/dawn-universe.webp")'}}>
    <div className="ww-inner">
      <header><span>SAIMÔR　 /　 {sandbox ? 'Branchenbeispiel' : org}{local ? ' · Lokale Vorschau' : ''}</span>
        <button disabled={busy} onClick={close} aria-label="Arbeitswelt schließen"><X size={20}/></button></header>
      <main>
        {page === 'start' && <>
                    <h1>Was machst du, und was liegt heute an?</h1>
          <textarea autoFocus maxLength={240} aria-label="Dein Betrieb und deine Aufgabe" value={words} onChange={e=>type(e.target.value)}
            placeholder="Ich bin Schreiner. Den Entwurf für die Einbauküche mit Lea abstimmen."/>
          <div className="ww-row">{['Tischlerei','Bäckerei','Kreativagentur'].map(name =>
            <button key={name} aria-pressed={name===profile.name} onClick={()=>changeProfile(name)}>{name}</button>)}</div>
          {pick}
          <div className="ww-row"><button aria-pressed={!team} onClick={()=>setTeam(false)}>Ich gründe</button>
            <button aria-pressed={team} onClick={()=>setTeam(true)}>Ich führe ein Team</button></div>
          <p>{team ? profile.team : profile.start}</p>
          <button className="ww-primary" onClick={()=>{if(words.trim()) review(); else {remember();go('desk');}}}>
            {words.trim() ? 'Aufgabe prüfen' : 'Arbeitswelt öffnen'} <ArrowRight size={17}/></button>
          <p className="ww-hint">Lokaler Vorschlag aus deinen Worten. Nur Branche und Perspektive werden als Einstellung gespeichert.</p>
        </>}
        {page === 'confirm' && <fieldset disabled={busy}>
          <button onClick={()=>go('start')}><ArrowLeft size={16}/> Zurück</button>
          <h1>Passt das so?</h1>{pick}
          <label>Aufgabe<textarea value={title} aria-label="Aufgabe" maxLength={240} onChange={e=>edit(e.target.value)}/></label>
          <label>Ort im Betrieb<select value={sandbox && !folder ? virtual[0].id : folder} onChange={e=>select(e.target.value)}>
            {!sandbox && <option value="">Meine Aufgaben · ohne Ordner</option>}
            {folders.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
          <label>Fällig am · optional<input type="date" value={due} onChange={e=>date(e.target.value)}/></label>
          <button className="ww-primary" disabled={!ready || !title.trim() || (!!folder && !target)} onClick={()=>change(true)}>
            {busy ? 'Speichere …' : local ? 'Lokal anlegen' : 'Aufgabe speichern'} <Check size={18}/></button>
        </fieldset>}
        {page === 'desk' && <fieldset disabled={busy}>
          <small>{profile.name}　 /　 {team ? 'Team' : 'Gründung'}</small>
          {place && <button onClick={()=>{visit('');focus('');say('');}}><ArrowLeft size={16}/> Alle Orte</button>}
          <h1>{team ? 'Was braucht dein Ja?' : 'Dein nächster Schritt'}</h1>
          <div className="ww-row">{[false,true].map(h=><button key={String(h)} aria-pressed={h===history}
            onClick={()=>{showHistory(h);focus('');say('');}}>{h?'Erledigt':'Offen'} · {tasks.filter(t=>done(t.status)===h && (!place || t.folder_id===place)).length}</button>)}</div>
          {!sandbox && folders.length>0 && <label>Arbeitsort<select value={place} onChange={e=>{visit(e.target.value);focus('');say('');}}>
            <option value="">Alle Orte</option>{folders.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label>}
          {current ? <>
            <h2>{current.title}</h2><p>{[current.due_date?.slice(0,10) || 'Ohne Frist',current.assignee,folders.find(f=>f.id===current.folder_id)?.label].filter(Boolean).join(' · ')}</p>
            <div className="ww-row"><button className="ww-primary" onClick={()=>change(false)}>{history?<RotateCcw size={17}/>:<Check size={17}/>}{history?'Wieder öffnen':'Abhaken'}</button>
              {current.source?.kind==='mail' && current.source.mail_id && <button onClick={()=>{close();openOriginalMail(current.source!.mail_id);}}>Originalmail</button>}
              <button onClick={()=>{close();ask('Was ist der nächste Schritt für „'+current.title+'“?');}}>MÔRA fragen</button></div>
            {visible.length>1 && <label>Andere Aufgabe wählen<select value={current.id} onChange={e=>{focus(e.target.value);say('');}}>
              {visible.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
          </> : ready && <p>{history?'Noch keine erledigten Aufgaben.':place ? 'Hier ist gerade nichts offen.' : team ? profile.team : profile.start}</p>}
          <div className="ww-row"><button className={current || history ? undefined : 'ww-primary'} onClick={()=>{select(place);edit('');date('');say('');go('confirm');}}>+ Aufgabe</button>
            <button onClick={()=>{close();universe();}}>Zum Universe</button>
            <button onClick={()=>{say('');go('start');}}>Betrieb ändern</button></div>
        </fieldset>}
        {!ready && page!=='start' && <p role="status">{world.loading?'Aufgaben werden geladen …':'Keine bestätigte Aufgabenquelle. Bitte Firma und Anmeldung prüfen.'}</p>}
        <p role="status" className="ww-status">{feedback}</p>
      </main>
      {page === 'desk' && destinations.length>0 && <nav aria-label="Orte deiner Arbeitswelt">
        {destinations.map(f=><button type="button" disabled={busy} key={f.id} aria-pressed={place===f.id}
          onClick={()=>{visit(place===f.id ? '' : f.id); focus(''); showHistory(false); say('');}}>
          <span>{f.count}</span>{f.label}</button>)}
      </nav>}
      <footer>{sandbox ? 'Beispielaufgaben bleiben bis zum Neuladen im lokalen OS.' : profile===personal || page==='desk'?'': 'Ortsideen　 ·　 '+profile.places.join('　 /　 ')}</footer>
    </div>
  </dialog>;
}

