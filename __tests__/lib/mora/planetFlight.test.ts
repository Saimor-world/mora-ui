import {destination} from '@/lib/mora/planetFlight';
jest.mock('@/lib/lea/universeFocus',()=>({universeNavigationScope:()=> 'example'}));
const planets=[{name:'Design & Studio',id:'s'},{name:'Design & Technik',id:'t'},{name:'Leitung',id:'l'}];
it.each(['MÔRA, öffne Design und Studio!', 'Zeig mir den Planeten Studio', 'Studio', 'Bitte öffne die Abteilung Design & Studio.'])('lands on one explicit match for %s',line=>{
  expect(destination(line,planets)).toEqual([planets[0]]);
});
it('keeps ambiguity visible and prioritizes full names',()=>{
  expect(destination('öffne Design',planets)).toHaveLength(2);
  expect(destination('Design',[...planets,{name:'Design',id:'d'}])).toEqual([{name:'Design',id:'d'}]);
});
it.each(['','Öffne Design und sende Mail', 'Schließe Studio','Lösche Leitung','Öffne Fremdfirma'])('ignores %s',line=>{
  expect(destination(line,planets)).toEqual([]);
});
