import { complaint, forMail, forDoc, question, projectUpdates } from "@/lib/universe/caseSamples";
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { JournalPreview, useJournal } from '@/lib/os/JournalPreview';
import { isLocalPreview } from '@/lib/os-prototype/flags';
import { useScopeCompanyId } from '@/lib/demo/demoStore';
import { journal, quote } from '@/lib/universe/journalSample';
import { buildCanonicalShipWorld, buildShipTodaySnapshot } from '@/lib/universe/shipDepartments';

jest.mock('@/lib/os-prototype/flags',()=>({isLocalPreview:jest.fn(()=>true)}));
jest.mock('@/lib/demo/demoStore',()=>({useScopeCompanyId:jest.fn(()=>'company-local-demo')}));
jest.mock('@/lib/store/sessionStore',()=>({useSessionStore:(read:(state:{user:{tenant_id:string;id:string};sessionGeneration:number})=>unknown)=>read({user:{tenant_id:'tenant-demo',id:'user-demo-local'},sessionGeneration:1})}));
jest.mock('@/lib/os-prototype/shellStore',()=>({useOsShellStore:(read:(state:{rolePreview:string})=>unknown)=>read({rolePreview:'owner'})}));
jest.mock('@/lib/lea/universeFocus',()=>({universeNavigationScope:()=> 'sample'}));

function Probe(){
  const trial=useJournal();
  if(!trial)return <p>Kein Beispiel</p>;
  return <button onClick={()=>trial.change({draft:'Mein Entwurf'})}>{trial.desk.draft || 'Neu'}</button>;
}
function renderSample(preview=true){
  return render(<JournalPreview preview={preview} navigate={jest.fn()}><Probe/></JournalPreview>);
}
beforeEach(()=>{sessionStorage.clear();jest.mocked(isLocalPreview).mockReturnValue(true);jest.mocked(useScopeCompanyId).mockReturnValue('company-local-demo')});
it('does not expose local state to another company or outside local preview',()=>{
  const existing=renderSample();
  fireEvent.click(screen.getByText('Neu'));existing.unmount();
  jest.mocked(useScopeCompanyId).mockReturnValue('customer-1');
  const customer=renderSample();expect(screen.getByText('Kein Beispiel')).toBeVisible();customer.unmount();
  jest.mocked(useScopeCompanyId).mockReturnValue('company-local-demo');
  const live=renderSample(false);expect(screen.getByText('Kein Beispiel')).toBeVisible();live.unmount();
  jest.mocked(isLocalPreview).mockReturnValue(false);
  renderSample();expect(screen.getByText('Kein Beispiel')).toBeVisible();
});
it('restores a tab draft and ignores damaged data',()=>{
  const existing=renderSample();fireEvent.click(screen.getByText('Neu'));existing.unmount();
  const next=renderSample();expect(screen.getByText('Mein Entwurf')).toBeVisible();next.unmount();
  sessionStorage.setItem('saimor.local.cases.v2:sample','{"bad"');
  renderSample();expect(screen.getByText('Neu')).toBeVisible();
});
it('links the exact task, mail and document in the local ship world',()=>{
  const world=buildCanonicalShipWorld();
  const task=world.tasks.find(t=>t.id===journal.task);
  expect(task?.folder_id).toEqual(journal.folder);
  expect(world.nodes.find(n=>n.id===journal.doc)?.folder_id).toEqual(journal.folder);
  const snapshot=buildShipTodaySnapshot('company-local-demo','user-demo-local','tenant-demo');
  expect(snapshot.mail.items.find(m=>m.id===task?.source?.mail_id)?.subject).toBe(journal.subject);
  expect(snapshot.mail.items.some(m=>m.id===journal.reply)).toBe(false);
  expect([16,20,24].map(quote)).toEqual([2400,2720,3040]);
});
it('drops the mounted desk on a scope switch',()=>{
  const existing=renderSample();
  fireEvent.click(screen.getByText('Neu'));
  jest.mocked(useScopeCompanyId).mockReturnValue('customer-1');
  existing.rerender(<JournalPreview preview navigate={jest.fn()}><Probe/></JournalPreview>);
  expect(screen.getByText('Kein Beispiel')).toBeVisible();
  expect(screen.queryByText('Mein Entwurf')).toBeNull();
});
it('only projects linked updates in local HQ, without matching missing evidence',()=>{
  expect(forMail('ship-mail-2')).toBeUndefined();
  expect(forMail(question.mail)?.doc).toBeUndefined();
  expect(forDoc(undefined)).toBeUndefined();
  const original=buildShipTodaySnapshot('company-local-demo','user-demo-local','tenant-demo');
  const arrivals={[complaint.task]:'2026-12-12T11:24:00Z'};
  const now=projectUpdates(original,arrivals);
  expect(now.mail.items[0].id).toBe(complaint.reply);
  expect(now.calendar.events.find(e=>e.id===complaint.event?.id)?.time).toBe('16:00');
  expect(original.calendar.events.find(e=>e.id===complaint.event?.id)?.time).toBe('14:30');
  expect(projectUpdates(now,arrivals)).toBe(now);
  const foreign={...original,requested_scope:{...original.requested_scope,company_id:'customer-1'}};
  expect(projectUpdates(foreign,arrivals)).toBe(foreign);
});
