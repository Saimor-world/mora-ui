import { journal } from './journalSample';
import type { TodaySnapshot } from '@/lib/api/todayClient';

export type Sample = {
  planet:string; department:string; task:string; title:string; folder:string; doc?:string;
  client:string; project:string; name:string; sender:string; mail:string; subject:string; request:string;
  reply:string; followUp:string; topic:string; scope:string; paper?:string; number?:string;
  budget?:number; event?:{id:string; title:string; before:string; after:string};
};
export const offer:Sample = {
  ...journal, department:'Design & Studio', title:'Angebot fürs Sommerjournal anpassen', client:'Haus am See',
  project:'Sommerjournal', name:'Lea', topic:'Budget bestätigt',paper:'Angebot',number:'A-026',
};
export const complaint:Sample = {
  planet:'dept-betrieb',department:'Betrieb & Kunden',folder:'f-druck',task:'ship-task-proof',doc:'ship-doc-proof',
  name:'Jonas',sender:'Jonas Kern · Studio Fink',client:'Studio Fink',project:'Plakatserie',title:'Probedruck reklamieren',
  mail:'ship-mail-proof',subject:'Farbstich im Probedruck',request:'Die Plakate haben einen Blaustich. Könnt ihr den Andruck mit dem freigegebenen Farbmuster vergleichen und den Austausch klären?',
  paper:'Prüfprotokoll',number:'P-184',scope:'Auflage 240 Stück · Format A2\n\nReferenz: freigegebener Andruck vom 3. Dezember.\n\nOffen: Farbabweichung bei Tageslicht prüfen und Ersatz mit der Druckerei klären.',
  event:{id:'ship-ev-1',title:'Farbabnahme · Studio Fink',before:'14:30',after:'16:00'},
  reply:'ship-mail-proof-time',topic:'Farbabnahme verschoben',followUp:'Die Druckerei hat den Termin von 14:30 auf 16:00 Uhr verlegt. Bitte bringt das Originalmuster mit.',
};
export const question:Sample = {
  planet:'dept-kommando',department:'Leitung',folder:'f-vertraege',task:'ship-task-call',title:'Rückruf abstimmen',
  sender:'Nina Berg · Kontor',name:'Nina',client:'Kontor',project:'Rückruf',mail:'ship-mail-call',subject:'Kurze Rücksprache',
  request:'Wann kann ich dich zur Übergabe anrufen?',scope:'',reply:'ship-mail-call-time',topic:'Neue Durchwahl',
  followUp:'Du erreichst mich jetzt über die Zentrale.',
};
export const samples = [offer,complaint,question];
export const forMail = (id:string) => samples.find(c=>c.mail===id || c.reply===id);
export const forTask = (id?:string) => samples.find(c=>c.task===id);
export const forDoc = (id?:string) => id ? samples.find(c=>c.doc===id) : undefined;

export function projectUpdates(snapshot:TodaySnapshot, received:Record<string,string>) {
  const {mail,calendar}=snapshot;
  if(snapshot.requested_scope.company_id!=='company-local-demo' || mail.connection!=='local-hq') return snapshot;
  const incoming=samples.flatMap(c=>{
    const original=mail.items.find(m=>m.id===c.mail);
    const time=received[c.task];
    if(!original || !time || mail.items.some(m=>m.id===c.reply))return [];
    return [{...original,id:c.reply,subject:c.project+' · '+c.topic,received_at:time,body_text:c.followUp,read:false}];
  }).sort((a,b)=>b.received_at.localeCompare(a.received_at));
  if(!incoming.length)return snapshot;
  const events=calendar.events.map(e=>{
    const change=samples.find(c=>received[c.task] && c.event?.id===e.id)?.event;
    return change ? {...e,time:change.after,start:snapshot.date+'T'+change.after+':00'} : e;
  });
  return {...snapshot,mail:{...mail,items:[...incoming,...mail.items],inbox_loaded:mail.items.length+incoming.length,
    total:(mail.total??mail.items.length)+incoming.length,unread_count:(mail.unread_count??0)+incoming.length},
    calendar:{...calendar,events,next_event:events.find(e=>e.id===calendar.next_event?.id)??calendar.next_event}};
}
