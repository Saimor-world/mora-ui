/* Exercise the compiled, loopback-only sample. No API interception or real connectors. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const out=process.env.SHOTS || 'artifacts/journal';
const url='http://127.0.0.1:3011/os#universe';
fs.mkdirSync(out,{recursive:true});
async function check(browser,width,height,touch){
  const film=width===1440 && process.env.RECORD;
  const page=await browser.newPage({viewport:{width,height},locale:'de-DE',timezoneId:'Europe/Berlin',
    reducedMotion:touch?'reduce':'no-preference',hasTouch:touch,
    ...(film?{recordVideo:{dir:film,size:{width,height}}}:{})});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{
    if(req.url().startsWith('http') && (!req.url().startsWith('http://127.0.0.1:3011/') || req.method()!=='GET'))errors.push(req.method()+' '+req.url());
  });
  const id=s=>page.getByTestId(s), el=s=>page.locator(s).first(), label=s=>page.getByRole('button',{name:s,exact:true});
  const action=async item=>{const target=typeof item==='string'?id(item):item;await (touch?target.tap():target.click());if(film)await pause(520)};
  const pause=(ms=550)=>page.waitForTimeout(ms);
  const shot=async n=>{await page.mouse.move(3,3);await pause(film?1300:400);await page.screenshot({path:out+'/'+n+'-'+width+'.jpg',quality:94})};
  page.setDefaultTimeout(14000);
  try{
    await page.goto(url);await id('journal-continue').waitFor();await page.evaluate(()=>document.fonts.ready);await pause(1100);
    assert.ok(await id('os-preview-banner').isVisible());
    await shot('Universe');
    const draft=id('journal-draft'),paper=id('journal-scope');
    await action('bridge-mail-ship-mail-proof');
    await el('[data-connected=yes]').waitFor();await pause(1500);
    await label('MÔRA · Originalbeleg öffnen').waitFor();
    await shot('Bezug');
    await action('journal-open');await paper.waitFor();
    assert.match(await paper.inputValue(),/Auflage 240/);
    await paper.fill((await paper.inputValue())+'\n\nMuster für den Vergleich liegt bereit.');
    await action(label('Textvorschlag einfügen'));
    const original=await draft.inputValue();
    assert.match(original,/14:30/);await shot('Protokoll');
    await action('journal-min');await action('journal-restore');
    if(touch){
      await action('case-live');
    }else{
      await action('journal-pause');await action('journal-simulate');await pause(1600);
      await shot('Termin');
      await action(label('MÔRA · Originalbeleg öffnen'));await id('post-back-entry').waitFor();
      assert.match(await el('.os-mail__pane-body').innerText(),/16:00/);
      await pause(900);await action('post-back-entry');await id('journal-continue').waitFor();
      if(!film){await page.reload();await id('journal-continue').waitFor();await pause()}
      await action('journal-continue');
    }
    await id('journal-update').waitFor();await pause();
    assert.equal(await draft.inputValue(),original);assert.match(await paper.inputValue(),/liegt bereit/);
    assert.match(await id('case-event').innerText(),/16:00/);
    await shot('Rueckkehr');
    await action(label('Uhrzeit anpassen'));assert.equal(await draft.inputValue(),original.replace('14:30','16:00'));
    await shot('Korrektur');
    if(!film){
      await action('journal-pause');await id('journal-continue').waitFor();
      await action(el('[data-testid=bridge-post] h2 button'));
      await action(page.locator('.os-mail__row').filter({hasText:'Pilotkunde'}));
      await el('.os-mail__pane-body').waitFor();
      assert.equal(await page.getByRole('button',{name:/Aufgabe öffnen/}).count(),0);
      await action(page.locator('.os-mail__row').filter({hasText:'Kurze Rücksprache'}));
      await action(label('Aufgabe öffnen'));await draft.waitFor();
      assert.equal(await paper.count(),0);assert.equal(await draft.inputValue(),'');
      await shot('Rueckruf');
      await page.evaluate(()=>sessionStorage.setItem('saimor_demo_company','demo-morgenrot'));
      await page.goto('http://127.0.0.1:3011/os?firma=demo-morgenrot#universe');await pause(1700);
      await id('dock').waitFor();
      assert.equal(await id('journal-continue').count(),0);assert.equal(await draft.count(),0);
      await page.getByText('Café Morgenrot',{exact:true}).first().waitFor();await shot('Firma');
    }
    assert.deepEqual(errors,[]);
    console.log(width,height,touch?'touch reduced motion':'mouse keyboard','PASS');
  }catch(e){await page.screenshot({path:out+'/error-case-'+width+'.jpg'});console.log(errors.slice(0,4));throw e}
  finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {for(const [w,h,t] of [[1440,900,false],[1180,820,true],[1920,1080,false]])if(!process.env.WIDTH||+process.env.WIDTH===w)await check(browser,w,h,t)}
  finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
