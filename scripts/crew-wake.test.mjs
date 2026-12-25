import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wakeBatch} from './crew-wake.mjs';
const m=(id,kind='ask',from='claude',to='alle',reply)=>({id,kind,from,to,reply,text:'Test'});
const events=(rows,wait)=>wakeBatch([m('start'),...rows],'astra','start',wait).events;
test('direct, broadcast and owner messages only, no echoes',()=>{
  assert.deepEqual(events([m('1'),m('2','handoff','grok','astra'),m('3','note','marius'),
    m('4','note'),m('5','claim'),m('6','release'),m('7','commit'),m('8','ask','astra'),
    m('9','ask','grok','claude'),m('1')]).map(e=>e.message.id),['1','2','3']);
});
test('a different agent answering does not silence Astra',()=>{
  const rows=[m('q'),m('r','note','grok','claude','q')];
  assert.equal(events(rows).length,1);
  assert.equal(events([...rows,m('a','note','astra','claude','q')]).length,0);
});
test('only awaited results trigger',()=>{
  assert.equal(events([m('d','done','grok','astra','q')]).length,0);
  assert.equal(events([m('d','done','grok','astra','q')],['q']).length,1);
});
test('escalate the fourth round, never replay missing history',()=>{
  const rows=['1','2','3','4'].map(id=>m(id,'ask','grok','astra',String(+id-1)));
  assert.deepEqual(events(rows).map(e=>e.needsOwner),[false,false,false,true]);
  assert.throws(()=>wakeBatch(rows,'astra','absent'));
  assert.equal(wakeBatch(rows,'astra','4').events.length,0);
});

test('CLI status and wake filter agree on a partially answered broadcast', async () => {
  const {mkdtemp, writeFile, rm} = await import('node:fs/promises');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const {execFileSync} = await import('node:child_process');
  const dir = await mkdtemp(join(tmpdir(), 'crew-status-'));
  try {
    const members = ['marius','grok','astra'].map(id=>({id,name:id,role:id==='marius'?'owner':'agent'}));
    await writeFile(join(dir,'crew.json'),JSON.stringify({members}));
    const rows = [m('start','note'),m('question','ask','marius'),m('response','note','grok','marius','question')];
    await writeFile(join(dir,'funk.jsonl'),rows.map(row=>JSON.stringify(row)).join('\n')+'\n');
    for (const id of ['astra','grok','marius']) {
      const status = execFileSync(process.execPath,['scripts/crew.mjs','status',id],
        {env:{...process.env,CREW_DIR:dir},encoding:'utf8'});
      assert.equal(status.includes('(question)'), wakeBatch(rows,id,'start').events.length === 1);
    }
  } finally { await rm(dir,{recursive:true,force:true}); }
});
