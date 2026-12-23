import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { StationPlanet } from '@/features/universe/ui/Workbench';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { deptWork } from '@/lib/universe/deptWork';

jest.mock('@/lib/mora/useMindContext', () => ({ useLocalMindEnabled: () => false, useMindContext: () => ({ now: new Date(), tasks: [], events: [], mails: [], docs: [], departments: [] }) }));
jest.mock('@/lib/mora/useMindActions', () => ({ useMindActions: () => async () => ({ ok: true, note: '' }) }));
jest.mock('@/features/home/cockpit/Scene', () => ({ planetColor: () => ({}) }));
jest.mock('@/components/world/GlassOrb', () => ({GlassOrb:()=>null,glassVariantFor:()=>1,glassMaterialFor:()=>null}));
// Hier geht es um die Ansicht „Ordner & Team“; die Arbeitsfläche davor hat eigene Tests.
jest.mock('@/features/universe/ui/DeptBoard', () => ({ DeptBoard: ({ onDeck }: { onDeck: () => void }) => <button onClick={onDeck}>Ordner und Team</button> }));
jest.mock('@/lib/hooks/useIsSaimorInternal', () => ({useWorkScope:()=>null}));

const planet = {id:'design',title:'Design',jobRoles:[],glass:'sage',moons:[{id:'p',title:'Planung',files:[
  {id:'file',name:'Budget November',meta:'pdf',body:[]},
]}]} as DemoPlanet;
const event = {id:'e',department_id:'design',title:'Briefing',date:'2026-12-14'};
const snapshot = {
  calendar:{status:'ok',events:[event,{id:'x',department_id:'other',title:'Fremder Termin'}]},
  mail:{status:'ok',items:[{id:'m',department_id:'design',subject:'Rückfrage'},{id:'private',subject:'Privat'}]},
} as unknown as TodaySnapshot;
const work = deptWork(planet, [
  {id:'task',title:'Druck prüfen',status:'backlog',folder_id:'p'},
  {id:'loose',title:'Ohne Zuordnung',status:'backlog'},
],event.date,{includeUnassigned:true});
it('hält die Abteilung frei von persönlichen und fremden Einträgen und öffnet die konkrete Auswahl',()=>{
  const onMoon=jest.fn(),onTask=jest.fn(),onEvent=jest.fn();
  const props={planet,work,activeMoon:null,onMoon,onTask,onEvent};
  const {rerender}=render(<StationPlanet {...props} snapshot={snapshot}/>);
  fireEvent.click(screen.getByText('Ordner und Team'));
  expect(screen.queryByText(/Privat|Fremder Termin|Ohne Zuordnung/)).toBeNull();
  fireEvent.click(screen.getByText('Druck prüfen'));
  expect(onTask).toHaveBeenCalledWith('task',expect.anything());
  fireEvent.click(screen.getByText('Briefing'));
  expect(onEvent).toHaveBeenCalledWith(event);
  expect(screen.getByText('Rückfrage')).toBeVisible();
  rerender(<StationPlanet {...props} snapshot={null}/>);
  expect(screen.queryByText('Rückfrage')).toBeNull();
  const input=screen.getByRole('searchbox');
  fireEvent.change(input,{target:{value:'november'}});
  expect(screen.queryByText('Druck prüfen')).toBeNull();
  fireEvent.click(screen.getByText('Budget November'));
  expect(onMoon).toHaveBeenCalledWith('p',expect.anything(),'file');
  fireEvent.keyDown(input,{key:'Escape'});
  expect(input).toHaveValue('');
});
