const {readFileSync}=require('node:fs');
const {stripTypeScriptTypes}=require('node:module');
const assert=require('node:assert/strict');
// Run with Node 24+: node SAIMOR-OS-234-Aufgaben-Regression.cjs ORIGINAL.tsx PATCHED.tsx
const [, , before, after] = process.argv;
assert.ok(before && after, 'Pass the original and the patched LiveCockpit.tsx');
function load(version){
 const source=readFileSync(version==='base'?before:after,'utf8');
 const demo=source.slice(source.indexOf('  const '+(version==='base'?'effectiveIsDemo':'usesDemoTaskStorage')+' ='),source.indexOf('  // Compute user first name'));
 const handler=source.slice(source.indexOf('  const onTaskDone ='),source.indexOf('  const planetSignals ='));
 return new Function('return '+stripTypeScriptTypes(`(ctx) => {const {isDemo, demoCompanyName, demoId, user, snapshot, hasFiktivMarker, rawCompanyName, useCallback, scopeCompanyId, taskScope, universeNavigationScope, taskClient, taskKey, invalidateToday, isLocalPreview, isLocalDemoFallback, corePost}=ctx;\n${demo}\n${handler}\nreturn onTaskDone;}`))();
}
async function run(version,settings={}){
 let row=settings.missing?undefined:{id:'t-1', company_id:settings.rowCompany??'company-1',status:'open'};
 let calls=0, keys=0;
 const action=load(version)({isDemo:!!settings.demo, demoCompanyName:()=>null,demoId:null,user:null,snapshot:null,hasFiktivMarker:s=>s.includes('[FIKTIV]'),rawCompanyName:settings.name??'Studio Morgenrot',useCallback:f=>f,scopeCompanyId:'company-1',taskScope:'original',universeNavigationScope:()=>settings.changed&&calls?'changed':'original',taskClient:{getQueryData:()=>row?[row]:[],setQueryData:(_k,f)=>{row=f([row])[0]},invalidateQueries:()=>{keys++}},taskKey:[],invalidateToday:()=>{},isLocalPreview:()=>false,isLocalDemoFallback:()=>false,corePost:async(path,payload)=>{calls++;assert.equal(path,'/v3/tasks/t-1');assert.deepEqual(payload,{status:'done'});return settings.failed?null:{id:'t-1',company_id:'company-1', status:'done'}}});
 const success=await action('t-1');
 return {calls,success,status:row?.status,keys};
}
(async()=>{
 assert.deepEqual(await run('base'),{calls:0,success:true,status:'done',keys:0});
 for(const name of ['Studio Morgenrot','Studio [FIKTIV]','Studio Beispiel']) assert.deepEqual(await run('patched',{name}),{calls:1,success:true,status:'done',keys:1});
 assert.deepEqual(await run('patched',{demo:true}),{calls:0,success:true,status:'done',keys:0});
 assert.deepEqual(await run('patched',{failed:true}),{calls:1,success:false,status:'open',keys:0});
 assert.deepEqual(await run('patched',{changed:true}),{calls:1,success:false,status:'open',keys:0});
 assert.deepEqual(await run('patched',{rowCompany:'company-2'}),{calls:0,success:false,status:'open',keys:0});
 assert.deepEqual(await run('patched',{missing:true}),{calls:0,success:false,status:undefined,keys:0});
 console.log('Reproduced original false success; 8 patched cases passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
