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
  page.setDefaultTimeout(5800);
  try{
    await page.goto(url);await id('journal-continue').waitFor();await page.evaluate(()=>document.fonts.ready);await pause(1100);
    assert.ok(await id('os-preview-banner').isVisible());
    await shot('Universe');
    const original='bridge-mail-ship-mail-journal',draft=id('journal-draft');
    await action(original);await id('peek-close').waitFor();await el('[data-connected=yes]').waitFor();await shot('Anfrage');
    if(!film){await page.keyboard.press('Escape');await pause(100);assert.ok(await id(original).evaluate(n=>n===document.activeElement));await id(original).press('Enter')}
    await action('journal-open');await id('journal-desk').waitFor();await pause();
    await action('pages-24');
    assert.equal(await id('journal-price').innerText(),'3.040 €');
    const field=id('journal-scope');
    await field.fill('Konzept, Bildauswahl und Satz inklusive Zimmerstrecke. Zwei Korrekturrunden und druckfertige PDF.');
    await action(label('Textvorschlag einfügen'));
    await draft.press('Control+End');await draft.pressSequentially(' F.',{delay:80});
    const text=await draft.inputValue();
    assert.match(text,/24 Seiten/);
    await shot('Angebot');
    if(!film){
      await action('journal-min');await action('journal-restore');await action('journal-max');
      assert.ok(!await draft.isVisible());await action('journal-max');
      await id('journal-divider').press('ArrowRight');
      const head=await el('.journal-head').boundingBox();
      await page.mouse.move(head.x+head.width*.32,head.y+21);await page.mouse.down();await page.mouse.move(head.x+head.width*.32+29,head.y+28,{steps:6});await page.mouse.up();
    }
    const rect=await id('work-surface').boundingBox();
    if(!film)assert.ok(rect.x>(width-rect.width)/2+15,'window moved');
    await draft.focus();await draft.press('Control+Home');await draft.press('ArrowDown');await draft.press('ArrowDown');await draft.press('Home');await draft.press('Shift+End');
    const selection=()=>draft.evaluate(n=>[n===document.activeElement,n.selectionStart,n.selectionEnd]);
    const before=await selection();
    assert.ok(before[0]&&before[2]>before[1]);
    await action('journal-pause');await id('journal-simulate').waitFor();
    await action(el('[data-testid=bridge-today] h2 button'));await el('[data-agenda-id]').waitFor();await pause();
    const search=page.getByLabel('Aufgaben durchsuchen');
    await search.fill('Quartal');await pause(film?1350:180);
    await search.blur();await page.keyboard.press('u');await id('journal-simulate').waitFor();
    await action('journal-simulate');await id('bridge-mail-ship-mail-journal-budget').waitFor();await shot('Pause');
    if(!film){await page.reload();await id('journal-continue').waitFor();await pause();assert.equal(await id('journal-simulate').count(),0)}
    await action('journal-open');await id('journal-update').waitFor();await pause(800);
    assert.equal(await draft.inputValue(),text);
    assert.match(await field.inputValue(),/Zimmerstrecke/);
    assert.match(await el('.offer-delta').innerText(),/240 € über/);
    assert.deepEqual(await selection(),before);
    const after=await id('work-surface').boundingBox();
    assert.ok(Math.abs(rect.x-after.x)<2 && Math.abs(rect.y-after.y)<2, JSON.stringify({rect,after}));
    assert.equal(await id('journal-divider').getAttribute('aria-valuenow'),film?'44':'46');
    await shot('Wiederaufnahme');
    await action('pages-20');
    assert.match(await el('.offer-delta').innerText(),/80 € unter/);
    assert.equal(await draft.inputValue(),text);
    await action(label('Umfang und Preis anpassen'));
    assert.equal(await draft.inputValue(),text.replace('24 Seiten','20 Seiten').replace('3.040','2.720'));
    await action(label('Zur Kenntnis genommen'));await shot('Angepasst');
    if(!film){
      await action(el('.journal-mail aside button'));await id('post-back-entry').waitFor();
      assert.match(await el('.os-mail__pane-body').innerText(),/maximal 2.800/);
      await action('post-back-entry');await id('journal-desk').waitFor();await pause();
      await action(label('Originalmail öffnen'));await id('post-back-entry').waitFor();
      assert.match(await el('.os-mail__pane-body').innerText(),/24 Seiten/);
      await action('post-back-entry');await id('journal-desk').waitFor();await pause();
      await action('journal-details');await id('work-task-title').waitFor();await action('work-back');await id('journal-desk').waitFor();
      await action(label('Aufgabe erledigen'));await label('Wieder öffnen').waitFor();await action(label('Wieder öffnen'));await label('Aufgabe erledigen').waitFor();
      await action(label('Beispiel zurücksetzen'));await action(label('Entwürfe löschen'));await id('journal-continue').waitFor();await pause();
      await action('journal-continue');await draft.waitFor();assert.equal(await draft.inputValue(),'');assert.equal(await id('journal-update').count(),0);
    }
    assert.deepEqual(errors,[]);
    console.log(width,height,touch?'touch reduced motion':'mouse keyboard','PASS');
  }catch(e){await page.screenshot({path:out+'/error-journal-'+width+'.jpg'});console.log(errors.slice(0,4));throw e}
  finally{await page.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {for(const [w,h,t] of [[1440,900,false],[1180,820,true],[1920,1080,false]])if(!process.env.WIDTH||+process.env.WIDTH===w)await check(browser,w,h,t)}
  finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
