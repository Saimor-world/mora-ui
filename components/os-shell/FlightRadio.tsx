'use client';
import React,{useEffect,useRef,useState} from 'react';
import {Mic,ArrowUpRight,AudioLines,X} from 'lucide-react';
import {destination,visiblePlanets,flyToPlanet,stopFlight} from '@/lib/mora/planetFlight';
import {universeNavigationScope} from '@/lib/lea/universeFocus';

type Speech={lang:string;processLocally?:boolean;start():void;abort():void;onend:()=>void;onerror:()=>void;onresult:(e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void};
type Browser={SpeechRecognition?:new()=>Speech;webkitSpeechRecognition?:new()=>Speech};
export function FlightRadio({ask}:{ask:()=>void}){
 const [text,set]=useState(''),[hint,say]=useState(''),[listening,listen]=useState(false),[flying,fly]=useState(false);
 const speech=useRef<Speech|null>(null),input=useRef<HTMLInputElement>(null);
 const [atDesk,setAtDesk]=useState(false);
 useEffect(()=>{
  const root=document.documentElement;
  const sync=()=>setAtDesk(root.dataset.osWork==='deck');
  const observer=new MutationObserver(sync);
  observer.observe(root,{attributes:true,attributeFilter:['data-os-work']});
  sync();return ()=>observer.disconnect();
 },[]);
 const scope=universeNavigationScope();
 function stop(){const r=speech.current;speech.current=null;r?.abort();listen(false)}
 useEffect(()=>()=>{const r=speech.current;speech.current=null;r?.abort();stopFlight()},[scope]);
 function go(line:string){
  stop();
  if(scope!==universeNavigationScope())return;
  if(document.documentElement.dataset.osWork==='deck' && document.querySelector('.ws-day-search')){
    const phrase=line.replace(/^(?:m[ôo]ra[, ]+)?(?:zeig(?:e)?(?: mir)?|suche(?: nach)?|öffne)\s+(?:(?:die|meine|alle)\s+)?/i,'').trim();
    if(phrase)window.dispatchEvent(new CustomEvent('saimor:department-search',{detail:phrase}));
    set('');say('');return;
  }
  const planets=visiblePlanets(),matches=destination(line,planets);
  if(matches.length!==1){say(!planets.length?'Zurück ins Universe, um einen Planeten zu wählen.':matches.length?'Bitte den ganzen Namen nennen.':'Sichtbare Abteilung nennen, z. B. „'+planets[0].name+'“.');return}
  const target=matches[0];
  fly(true);say('Anflug · '+target.name);
  if(!flyToPlanet(target.id,scope,ok=>{fly(false);say('');if(ok)set('')})){fly(false);say('Ziel aktuell nicht erreichbar.')}
 }
 function talk(){
  if(speech.current){stop();say('');return}
  const b=window as Browser,C=b.SpeechRecognition??b.webkitSpeechRecognition;
  const fallback=()=>{stop();say('Lokale Spracheingabe fehlt. Ziel tippen oder Tastaturdiktat nutzen.');input.current?.focus()};
  if(!C)return fallback();
  try{
   const r=new C();if(!('processLocally' in r))return fallback();
   r.lang='de-DE';r.processLocally=true;speech.current=r;
   r.onresult=e=>{if(speech.current!==r)return;const s=e.results[0]?.[0]?.transcript??'';set(s);go(s)};
   r.onerror=()=>{if(speech.current===r)fallback()};
   r.onend=()=>{if(speech.current===r){speech.current=null;listen(false);say('')}};
   listen(true);say('Ich höre zu …');r.start();
  }catch{fallback()}
 }
 return <form className="flight-radio" aria-label="Funk mit MÔRA" onSubmit={e=>{e.preventDefault();if(!flying)go(text)}} onKeyDown={e=>{if(e.key==='Escape'){stop();set('');say('');input.current?.blur();e.stopPropagation()}}}>
 <button type="button" onClick={ask} aria-label="MÔRA fragen" title="MÔRA fragen" data-testid="dock-ask-open"><AudioLines/></button>
 <input ref={input} value={text} readOnly={flying} placeholder={atDesk?'MÔRA, zeig mir …':'MÔRA, öffne …'} aria-label={atDesk?'Mit MÔRA in der Abteilung suchen':'Planet mit MÔRA öffnen'} maxLength={140} onChange={e=>{set(e.target.value);say('')}}/>
 {text&&!listening?<button type="submit" aria-label="Anflug starten"><ArrowUpRight/></button>:<button type="button" onClick={talk} aria-pressed={listening} aria-label="Lokaler Sprechfunk" title="Lokale Spracherkennung starten">{listening?<X/>:<Mic/>}</button>}
 {hint&&<output onClick={()=>{if(!flying){stop();say('');input.current?.focus()}}}>{hint}</output>}
 </form>
}
