import {universeNavigationScope} from '@/lib/lea/universeFocus';

export type Destination={id:string;name:string}
const words=(s:string)=>s.toLocaleLowerCase('de').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/&/g,' und ').replace(/[.,!?„“"]/g,' ').replace(/\s+/g,' ').trim();
export function destination(line:string, destinations:Destination[]){
 const query=words(line).replace(/^mora /,'').replace(/^bitte /,'').replace(/^(offne|zeige? mir|flieg[e]? zu|geh[e]? zu|bring mich zu|zum|zur) /,'').replace(/^bitte /,'').replace(/^(in |zu )?(die abteilung |den planeten |planet |der |dem )/,'').replace(/ bitte$/,'');
 if(!query)return [];
 const exact=destinations.filter(d=>words(d.name)===query);
 return exact.length?exact:destinations.filter(d=>words(d.name).split(' und ').includes(query)&&query.length>=3);
}
export function visiblePlanets(){
 return Array.from(document.querySelectorAll<HTMLButtonElement>('.ck-universe-unified .ck-scene--system button[data-planet-key]'))
 .filter(b=>b.offsetWidth && getComputedStyle(b).visibility === 'visible' && !b.disabled && b.dataset.planetName && !b.closest('[inert],[hidden]'))
 .map(button=>({button,id:button.dataset.planetKey!,name:button.dataset.planetName!}));
}
let abort: (()=>void)|undefined;
export const stopFlight=()=>abort?.();

// Resolve the destination again at landing. No selectors or routes supplied by a model.
export function flyToPlanet(id:string,scope:string,complete:(ok:boolean)=>void){
 stopFlight();
 const planet=visiblePlanets().find(p=>p.id===id);
 const jade=document.querySelector<HTMLElement>('.os-shell[data-place=universe] .bridge__mora');
 if(!planet||!jade?.offsetWidth||scope!==universeNavigationScope()||document.hidden||document.documentElement.hasAttribute('data-os-work'))return false;
 const globe=planet.button.querySelector<HTMLElement>('.glass-orb')??planet.button;
 const home=jade.getBoundingClientRect(),end=globe.getBoundingClientRect();
 const x=end.x+end.width/2-home.x-home.width/2,y=end.y+end.height/2-home.y-home.height/2;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const events=new AbortController();
 const signal=events.signal;
 let timer:number;
 const travel=reduced?null:jade.animate([
 {transform:getComputedStyle(jade).transform,opacity:1},
 {transform:'translate('+x*.32+'px,'+(y*.57-32)+'px) scale(.92)',offset:.44},
 {transform:'translate('+x+'px,'+y+'px) scale(.53)',offset:.84,opacity:1},
 {transform:'translate('+x+'px,'+y+'px) scale(.08)',opacity:0}
 ],{duration:1380,easing:'cubic-bezier(.36,.02,.21,1)',fill:'forwards'});
 const finish=(land=false)=>{
  if(signal.aborted)return;
  events.abort();clearTimeout(timer);abort=undefined;
  const valid=land&&scope===universeNavigationScope()&&jade.isConnected&&!document.hidden&&
    !document.documentElement.hasAttribute('data-os-work')&&visiblePlanets().some(p=>p.id===id&&p.button===planet.button&&p.name===planet.name);
  delete planet.button.dataset.arriving;delete jade.dataset.crossing;
  if(valid)planet.button.click();
  complete(valid);
  if(valid&&travel)requestAnimationFrame(()=>{travel.cancel();if(jade.isConnected)jade.animate([{opacity:0},{opacity:1}],{duration:420})});
  else travel?.cancel();
 };
 abort=()=>finish();
 jade.dataset.crossing='true';planet.button.dataset.arriving='true';
 window.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish()}},{capture:true,signal});
 window.addEventListener('pointerdown',()=>finish(),{capture:true,signal});
 window.addEventListener('resize',()=>finish(),{signal});
 document.addEventListener('visibilitychange',()=>finish(),{signal});
 timer=window.setTimeout(()=>finish(true),reduced?0:1390);
 return true;
}
