import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { StationPlanet } from '@/features/universe/ui/Workbench';
import type { TodaySnapshot } from '@/lib/api/todayClient';
import type { DemoPlanet } from '@/lib/demo/morgenrot/structure';
import { deptWork } from '@/lib/universe/deptWork';

jest.mock('@/lib/mora/useMindContext', () => ({ useLocalMindEnabled: () => false, useMindContext: () => ({ now: new Date(), tasks: [], events: [], mails: [], docs: [], departments: [] }) }));
jest.mock('@/lib/mora/useMindActions', () => ({ useMindActions: () => async () => ({ ok: true, note: '' }) }));
jest.mock('@/features/home/cockpit/Scene', () => ({ planetColor: () => ({}) }));
jest.mock('@/components/world/GlassOrb', () => ({GlassOrb:()=>null,glassVariantFor:()=>1,glassMaterialFor:()=>null}));
jest.mock('@/lib/hooks/useIsSaimorInternal', () => ({useWorkScope:()=>null}));

const planet = {id:'design',title:'Design',jobRoles:[],glass:'sage',moons:[{id:'p',title:'Planung',files:[
  {id:'f1',name:'Budget November',meta:'pdf',body:[]},
]}]} as DemoPlanet;
const mails = Array.from({length:7},(_,i)=>({id:'m'+i,department_id:'design',subject:'Anfrage '+i}));
const snapshot = {
  calendar:{status:'ok',events:[{id:'e',department_id:'design',title:'Briefing',date:'2026-12-14'}]},
  mail:{status:'ok',items:mails},
} as unknown as TodaySnapshot;
const work = deptWork(planet,[{id:'t',title:'Druck prüfen',status:'backlog',folder_id:'p'}],'2026-12-14',{includeUnassigned:true});
const props = {planet,work,activeMoon:null,onMoon:jest.fn(),onTask:jest.fn(),onEvent:jest.fn(),snapshot};

describe('Abteilung als Welt aus Orten', () => {
  it('zeigt jeden Arbeitsbereich als eigenen Ort mit Zahl und begrenzter Vorschau', () => {
    render(<StationPlanet {...props}/>);
    const post = screen.getByRole('region',{name:'Post'});
    expect(within(post).getByText('7')).toBeInTheDocument();
    expect(within(post).getAllByRole('button').filter(b=>b.dataset.testid?.startsWith('dept-Post-'))).toHaveLength(5);
    expect(screen.getByRole('region',{name:'Zu tun'})).toHaveTextContent('Druck prüfen');
    expect(screen.getByRole('region',{name:'Termine'})).toHaveTextContent('Briefing');
    expect(screen.getByRole('region',{name:'Dokumente'})).toHaveTextContent('Budget November');
  });
  it('faltet einen Ort mit "Alle n" auf und lässt die anderen zurücktreten', () => {
    render(<StationPlanet {...props}/>);
    fireEvent.click(screen.getByRole('button',{name:'Alle 7'}));
    expect(screen.queryByRole('region',{name:'Termine'})).toBeNull();
    expect(screen.getByRole('button',{name:'Post'})).toHaveAttribute('aria-pressed','true');
    expect(screen.getAllByText(/^Anfrage \d$/)).toHaveLength(7);
  });
  it('sagt ehrlich, wenn ein Ort leer ist oder seine Quelle fehlt', () => {
    render(<StationPlanet {...props} snapshot={{calendar:{status:'error',events:[]},mail:{status:'ok',items:[]}} as unknown as TodaySnapshot}/>);
    expect(screen.getByRole('region',{name:'Termine'})).toHaveTextContent('Quelle derzeit nicht verfügbar');
    expect(screen.getByRole('region',{name:'Post'})).toHaveTextContent('Keine Post');
  });
  it('zeigt den Raum-Modus nur, wenn er eingeschaltet ist, und öffnet dort die echte Nachricht', () => {
    const { rerender } = render(<StationPlanet {...props}/>);
    expect(screen.queryByTestId('room-mode')).toBeNull();
    rerender(<StationPlanet {...props} roomMode planet={{...planet,title:'Service & Gastraum'} as DemoPlanet}/>);
    expect(screen.getByTestId('room-mode')).toHaveTextContent('Anfrage 0');
    rerender(<StationPlanet {...props} roomMode planet={{...planet,title:'Einkauf'} as DemoPlanet}/>);
    expect(screen.getByTestId('room-mode')).toHaveTextContent('Beispielwerte');
    rerender(<StationPlanet {...props} roomMode planet={{...planet,title:'Backstube'} as DemoPlanet} snapshot={{calendar:{status:'error',events:[]},mail:{status:'ok',items:[]}} as unknown as TodaySnapshot}/>);
    expect(screen.getByTestId('room-mode')).toHaveTextContent('nicht lesbar');
  });
});
