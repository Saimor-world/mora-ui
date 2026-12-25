'use client';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { useSessionStore } from '@/lib/store/sessionStore';
import { isLocalPreview } from '@/lib/os-prototype/flags';
import { useOsShellStore } from '@/lib/os-prototype/shellStore';
import { universeNavigationScope, useUniverseFocus } from '@/lib/lea/universeFocus';
import { offer, samples, forTask, type Sample } from '@/lib/universe/caseSamples';

const initial = (item:Sample) => ({
  started:false, received:'', reviewed:false, pages:16, scope:item.scope, draft:'',
  layout:item.doc?'split':'mail', split:44, field:'', start:0,end:0,left:0,right:0,x:0,y:0,
});
type Desk = ReturnType<typeof initial>;
type State = {active:string; desks:Record<string,Desk>};
type Trial = {
  item:Sample; desk:Desk; temporary:boolean;
  change:(patch:Partial<Desk>)=>void; open:()=>void; reset:()=>void; select:()=>void;
  arrivals:Record<string,string>;
};
const Context = createContext<((item?:Sample)=>Trial)|null>(null);
export function useJournal(item?:Sample){return useContext(Context)?.(item) ?? null}

export function JournalPreview({ children, preview, navigate }: { navigate: (id:string)=>void; children:React.ReactNode; preview:boolean }) {
  const company=useScopeCompanyId();
  const user=useSessionStore(s=>s.user);
  const generation=useSessionStore(s=>s.sessionGeneration);
  const role=useOsShellStore(s=>s.rolePreview);
  if (!preview || !isLocalPreview() || company!=='company-local-demo' || user?.tenant_id!=='tenant-demo'
    || user.id!=='user-demo-local' || role!=='owner') return <>{children}</>;
  const key='saimor.local.cases.v2:'+universeNavigationScope();
  return <Session navigate={navigate} key={key+generation} storageKey={key}>{children}</Session>;
}

// Only synthetic fixtures in the isolated local preview. The mail draft store remains memory-only.
function load(key:string):State {
  const state:State={active:offer.task,desks:{}};
  try {
    const data=JSON.parse(sessionStorage.getItem(key)||'null');
    if(forTask(data?.active))state.active=data.active;
    for(const c of samples){
      const d=data?.desks?.[c.task];
      if(d && Object.entries(initial(c)).every(([k,v])=>typeof d[k]===typeof v)
        && [16,20,24].includes(d.pages) && (c.doc?['split','paper','mail']:['mail']).includes(d.layout)
        && d.split>=36 && d.split<=54) state.desks[c.task]=d;
    }
  } catch { /* Missing or damaged sample. */ }
  return state;
}
function Session({ storageKey,children,navigate }:{navigate:(id:string)=>void;storageKey:string;children:React.ReactNode}){
  const [temporary,setTemporary]=useState(false);
  const [state,set]=useState(()=>load(storageKey));
  useEffect(()=>{
    try {sessionStorage.setItem(storageKey,JSON.stringify(state))}catch{setTemporary(true)}
  },[storageKey,state]);
  const arrivals=React.useMemo(()=>Object.fromEntries(samples.map(c=>[c.task,state.desks[c.task]?.received||''])),[state.desks]);
  const bind=(item=forTask(state.active)??offer):Trial=>{
    const key=item.task;
    const select=()=>set(old=>old.active===key?old:{...old,active:key});
    const change=(patch:Partial<Desk>)=>set(old=>({active:key,desks:{...old.desks,[key]:{...(old.desks[key]??initial(item)),...patch}}}));
    return {item,desk:state.desks[key]??initial(item),temporary,arrivals,select,change,
      reset:()=>change(initial(item)),
      open:()=>{
        select();
        useUniverseFocus.getState().show({planetId:item.planet,taskId:key,from:'bridge',scopeKey:universeNavigationScope()});
        navigate('universe');
      }};
  };
  return <Context.Provider value={bind}>{children}</Context.Provider>;
}
