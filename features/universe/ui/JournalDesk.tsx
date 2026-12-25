'use client';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Check, ChevronRight, FileText, Maximize2, Minimize2, Minus, PencilLine, RotateCcw, X } from 'lucide-react';
import { useJournal } from '@/lib/os/JournalPreview';
import { euro, quote } from '@/lib/universe/journalSample';
import { useDayActions } from '@/lib/lea/useDayActions';
import type { WorkTask } from '@/lib/universe/deptWork';
import { universeNavigationScope } from '@/lib/lea/universeFocus';
import { openOriginalMail } from '@/features/post/originalMail';
import './journal.css';

type Trial = NonNullable<ReturnType<typeof useJournal>>;
type Area = React.SyntheticEvent<HTMLTextAreaElement>;

function remember(trial:Trial, field:string, e:Area) {
  const { selectionStart, selectionEnd } = e.currentTarget;
  trial.change({field, start:selectionStart, end:selectionEnd});
}

export function CasePaper({trial}: {trial:Trial}) {
  const {item,desk,change}=trial;
  if (!item.doc) return null;
  if (item.budget===undefined) return <article className="offer report-paper">
    <small>{item.client}　/　{item.number}</small>
    <h2>{item.project}</h2>
    <label htmlFor="journal-scope"><PencilLine size={17}/> {item.paper}</label>
    <textarea id="journal-scope" data-testid="journal-scope" rows={8} value={desk.scope}
      onBlur={e=>remember(trial,'scope',e)} onSelect={e=>remember(trial,'scope',e)} onChange={e=>change({scope:e.currentTarget.value})}/>
  </article>;
  return <Offer trial={trial} budget={item.budget}/>;
}

function Offer({trial,budget}: {trial:Trial;budget:number}) {
  const { desk, change } = trial;
  const amount = quote(desk.pages);
  return <article className="offer" aria-label="Angebot Sommerjournal">
    <div className="offer-heading">
      <svg viewBox="0 0 640 168" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="lake" x2="0" y2="1"><stop stopColor="#fce4c6"/><stop offset="1" stopColor="#d7a181"/></linearGradient>
          <linearGradient id="water" x2="0" y2="1"><stop stopColor="#b5caba"/><stop offset="1" stopColor="#749e97"/></linearGradient>
        </defs>
        <path fill="url(#lake)" d="M0 0h640v168H0z"/>
        <circle cx="477" cy="69" r="44" fill="#fffae1"/>
        <path fill="#c79079" d="M0 118L291 105 371 74 401 77 487 103 596 56 640 66V168H0Z"/>
        <path fill="#728885" d="M0 119L270 110 359 116 418 102 463 106 576 70 640 45V168H0Z"/>
        <path fill="#335b58" d="M0 112L220 118 325 124 478 115 640 68V168H0Z"/>
        <path fill="url(#water)" d="M0 124H640V168H0Z"/>
        <path fill="#214641" d="M0 114Q160 118 277 129L400 137 243 145 351 168H0ZM640 84L577 111 494 129 555 131 530 136 640 149Z"/>
        <path stroke="#fff3cd" opacity=".8" d="M438 128h54m-40 5h24m-55 5h58m-22 6h33m-79 7h60m-35 7h52"/>
      </svg>
      <div><small>HAUS AM SEE &nbsp; / &nbsp; A-026</small><h2>Sommerjournal</h2></div>
    </div>
    <div className="offer-copy">
      <label htmlFor="journal-scope"><PencilLine size={16}/>Leistungsumfang</label>
      <textarea id="journal-scope" aria-label="Leistungsumfang" data-testid="journal-scope" rows={3} value={desk.scope}
        onBlur={e => remember(trial,'scope',e)} onSelect={e => remember(trial,'scope',e)}
        onChange={e => change({scope:e.currentTarget.value})}/>
      <div className="offer-pages" role="group" aria-label="Umfang auswählen">
        {[16,20,24].map(p => <button key={p} type="button" aria-pressed={p === desk.pages} data-testid={'pages-' + p} onClick={() => change({pages:p})}>{p} Seiten</button>)}
      </div>
      <dl>
        <div><dt>Konzept &amp; Satz · 16 Seiten</dt><dd>{euro(quote(16))}</dd></div>
        <div><dt>{desk.pages - 16} weitere Seiten × 80 €</dt><dd>{euro(amount - quote(16))}</dd></div>
        <div><dt>Gesamt netto</dt><dd data-testid="journal-price" aria-live="polite">{euro(amount)}</dd></div>
      </dl>
      {desk.received && <p className="offer-delta" role="status" data-over={amount > budget}>
        {euro(Math.abs(amount - budget))} {amount > budget ? 'über' : 'unter'} dem neuen Budget von {euro(budget)}
      </p>}
    </div>
  </article>;
}

export function CaseDesk({trial, task, ready, back, onBack, onDetails}: {
  trial: Trial; task: WorkTask; ready: boolean; back: string; onBack: () => void; onDetails: () => void;
}) {
  const { item, desk, change, temporary } = trial;
  const { setDone } = useDayActions('company-local-demo');
  const [failed,setFailed] = useState(false);
  const [resetting,setResetting] = useState(false);
  const split = useRef<HTMLDivElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const separate = (ratio:number) => change({split:Math.min(54,Math.max(36,Math.round(ratio)))});
  const mail = (id:string) => openOriginalMail(id, {planetId:item.planet, taskId:item.task, from:'bridge', scopeKey:universeNavigationScope()});
  useEffect(() => {
    if (!desk.started && ready && !resetting) change({started:true});
  }, [change,desk.started,ready,resetting]);
  useLayoutEffect(() => {
    if (!ready || restored.current) return;
    const frame = requestAnimationFrame(() => {
      restored.current = true;
      if (left.current) left.current.scrollTop = desk.left;
      if (right.current) right.current.scrollTop = desk.right;
      const area = (desk.field === 'draft' ? left : right).current?.querySelector('textarea');
      if (desk.field && area?.getClientRects().length) {
        area.focus({preventScroll:true});
        area.setSelectionRange(desk.start,desk.end);
      }
    });
    return () => cancelAnimationFrame(frame);
  },[ready,desk.left,desk.right,desk.field,desk.start,desk.end]);
  const sentence = (p:number) => p + ' Seiten liegt das Angebot bei ' + euro(quote(p)) + ' netto.';
  const previousQuote = item.budget && [16,20,24].find(p => p !== desk.pages && desk.draft.includes(sentence(p)));
  const oldTime = item.event && desk.received && desk.draft.includes('um '+item.event.before+' Uhr') ? item.event : null;
  const insert = () => {
    if (desk.draft) return;
    const note = item.budget ? 'für ' + sentence(desk.pages) + ' Passt das für euch?' :
      item.event ? 'wir prüfen den Andruck und bringen das Farbmuster um ' + (desk.received ? item.event.after : item.event.before) + ' Uhr mit.' : 'ich melde mich wegen der Übergabe.';
    change({draft:'Hallo '+item.name+',\n\n'+note+'\n\nViele Grüße\nMarius'});
    left.current?.querySelector('textarea')?.focus();
  };
  return <div className="journal-desk" data-testid="journal-desk">
    <header className="ws-head journal-head">
      <button type="button" data-testid="journal-pause" onClick={onBack}><ArrowLeft size={17}/>{back === 'Universe' ? 'Unterbrechen' : back}</button>
      <span>{item.department} <ChevronRight size={14}/> {item.client}</span>
      <div>
        {resetting ? <>
          <button type="button" onClick={() => setResetting(false)}>Abbrechen</button>
          <button type="button" onClick={() => {trial.reset();onBack();}}>Entwürfe löschen</button>
        </> : <>
          <button type="button" title="Entwürfe und simulierte Mail zurücksetzen" aria-label="Beispiel zurücksetzen" onClick={() => setResetting(true)}><RotateCcw size={16}/></button>
          <button type="button" data-testid="journal-min" aria-label={item.paper+" minimieren"} hidden={!item.doc || desk.layout==='mail'} onClick={() => change({layout:'mail'})}><Minus size={18}/></button>
          <button type="button" data-testid="journal-max" hidden={!item.doc} aria-label={desk.layout==='split'?item.paper+' maximieren':'Geteilte Ansicht'} onClick={() => change({layout:desk.layout==='split'?'paper':'split'})}>{desk.layout==='split'?<Maximize2 size={16}/>:<Minimize2 size={16}/>}</button>
          <button type="button" aria-label="Arbeitsfläche schließen" onClick={onBack}><X size={18}/></button>
        </>}
      </div>
    </header>
    <div className="journal-split" ref={split} data-layout={desk.layout} style={{'--ratio':desk.split + '%'} as React.CSSProperties}>
      <div className="journal-mail" ref={left} hidden={desk.layout==='paper'} onScroll={e=>change({left:e.currentTarget.scrollTop})}>
        <div className="journal-task">
          <button type="button" aria-pressed={task.done} aria-label={task.done?'Wieder öffnen':'Aufgabe erledigen'} onClick={async()=>setFailed(!await setDone(task.raw,!task.done))}>{task.done && <Check size={18}/>}</button>
          <button type="button" onClick={onDetails} data-testid="journal-details">
            <small>Aufgabe · {task.done ? 'Erledigt' : task.dueToday ? 'Heute' : task.due || 'Offen'}</small>
            <strong>{task.title}<ArrowUpRight size={18}/></strong>
          </button>
        </div>
        {failed && <p role="alert">Status konnte nicht geändert werden.</p>}
        {item.doc && desk.layout === 'mail' && <button type="button" className="journal-restore" data-testid="journal-restore" onClick={() => change({layout:'split'})}><FileText size={17}/> {item.paper} wiederherstellen</button>}
        <button type="button" className="journal-sender" onClick={()=>mail(item.mail)} aria-label="Originalmail öffnen"><span>{item.sender.split(' · ')[0].split(' ').map(word=>word[0]).join('')}</span>{item.sender}<ArrowUpRight size={16}/></button>
        <p>{item.request}</p>
        {item.event && <p className="case-event" data-testid="case-event">{item.event.title} · {desk.received && <del>{item.event.before}</del>} <b>{desk.received?item.event.after:item.event.before} Uhr</b></p>}
        {item.reply && !desk.received && <button className="case-sim" type="button" data-testid="case-live" onClick={()=>change({received:new Date().toISOString()})}>Änderung simulieren</button>}
        {desk.received && <aside data-testid="journal-update" data-reviewed={desk.reviewed}>
          <button type="button" onClick={()=>mail(item.reply)}>{desk.reviewed?item.topic:'Neue Nachricht'} · {item.name} <ArrowUpRight size={14}/></button>
          <p>{item.followUp}</p>
          {!desk.reviewed && <button type="button" onClick={()=>change({reviewed:true})}><Check size={15}/> Zur Kenntnis genommen</button>}
        </aside>}
        <div className="journal-reply">
          <label htmlFor="journal-draft">Antwort an {item.name}</label>
          {!desk.draft && <button type="button" onClick={insert}>Textvorschlag einfügen</button>}
        </div>
        <textarea id="journal-draft" data-testid="journal-draft" rows={5} value={desk.draft}
          placeholder={'Hallo '+item.name+', …'} onBlur={e=>remember(trial,'draft',e)} onSelect={e=>remember(trial,'draft',e)} onChange={e=>change({draft:e.currentTarget.value})}/>
        {oldTime && <p className="journal-check" role="status">Die Antwort nennt noch {oldTime.before} Uhr. <button type="button" onClick={()=>change({draft:desk.draft.replace('um '+oldTime.before+' Uhr','um '+oldTime.after+' Uhr')})}>Uhrzeit anpassen</button></p>}
        {previousQuote && <p className="journal-check" role="status">Die Antwort nennt noch {previousQuote} Seiten. <button type="button" onClick={()=>change({draft:desk.draft.replace(sentence(previousQuote),sentence(desk.pages))})}>Umfang und Preis anpassen</button></p>}
        <footer>{temporary ? 'Nur im Arbeitsspeicher' : 'Entwurf in diesem Tab'} · Kein Versand</footer>
      </div>
      {desk.layout==='split' && <div role="separator" aria-label="Spaltenbreite" aria-orientation="vertical" aria-valuenow={desk.split} aria-valuemin={36} aria-valuemax={54}
        tabIndex={0} data-testid="journal-divider" onKeyDown={e=>{
          if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
          e.preventDefault();separate(desk.split + (e.key==='ArrowRight'?2:-2));
        }} onPointerDown={e=>{ e.currentTarget.setPointerCapture(e.pointerId);e.stopPropagation(); }}
        onPointerMove={e=>{
          if(!e.currentTarget.hasPointerCapture(e.pointerId) || !split.current) return;
          const r=split.current.getBoundingClientRect();separate((e.clientX-r.left)*100/r.width);
        }}/>}
      {item.doc && <div className="journal-paper" ref={right} hidden={!item.doc || desk.layout==='mail'} onScroll={e=>change({right:e.currentTarget.scrollTop})}>
        <div className="journal-paper-head"><FileText size={17}/> {item.paper} <span>Entwurf · {item.number}</span></div>
        <CasePaper trial={trial}/>
      </div>}
    </div>
  </div>;
}
