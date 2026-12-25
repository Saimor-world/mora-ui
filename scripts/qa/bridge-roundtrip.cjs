/* Local sample mode only. No outbound traffic or writes. */
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = process.env.SHOTS || 'artifacts/bridge';
const url = process.env.BRIDGE_URL || 'http://127.0.0.1:3011/os#universe';
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
fs.mkdirSync(out,{recursive:true});
async function check(browser,width,height,touch) {
  const page = await browser.newPage({
    ...(process.env.RECORD && width===1440 ? {recordVideo:{dir:process.env.RECORD,size:{width,height}}}:{}),
    viewport:{width,height},locale:'de-DE',timezoneId:'Europe/Berlin',
    reducedMotion:touch?'reduce':'no-preference',hasTouch:touch});
  const errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',route=>{
    const req = route.request(), u = new URL(req.url());
    if (u.origin!==new URL(url).origin || req.method()!=='GET') return route.abort();
    if (u.pathname.startsWith('/api/')) return route.fulfill({status:u.pathname.includes('session')?200:401,json:{}});
    return route.continue();
  });
  page.setDefaultTimeout(7500);
  const el = s=>page.locator(s).first(), id = s=>page.getByTestId(s);
  const act = async item=>touch?item.tap():item.click();
  const pause = async (ms=600)=>page.waitForTimeout(ms);
  const focused = async item=>{await pause();assert.ok(await item.evaluate(n=>document.activeElement===n),'Focus '+item)};
  const shot = async name=>{
    if (process.env.NO_SHOTS) return;
    await page.mouse.move(5,5);
    await pause();
    await page.screenshot({path:out+'/SAIMOR-'+name+'.jpg',quality:94});
  };
  const drag = async (selector,body)=>{
    const rect=await el(selector).boundingBox(), before=await el(body).boundingBox();
    const x=rect.x+rect.width*.4,y=rect.y+rect.height*.5;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+72,y+14,{steps:9});await page.mouse.up();await pause();
    const after=await el(body).boundingBox();
    assert.ok(after.x>before.x+25, 'drag '+selector+' '+before.x+' → '+after.x);
  };
  try {
    await page.goto(url,{timeout:60000});
    const task=id('bridge-entry-ship-task-k1'), mail=id('bridge-mail-ship-mail-2');
    await task.waitFor();await id('open-dept-kommando').waitFor();await pause(1500);
    await shot(touch?'iPad':width===1920?'Desktop':'Laptop');
    const hull=await el('.bridge__hull').boundingBox();
    console.log(width,'hull',hull.height,'px');
    assert.ok(hull.height/height<.37);
    assert.ok(await id('bridge-nightwatch').isVisible());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    if(width===1920) return;
    const focus=id('bridge-curve-focus');
    for (const pressed of ['true','false']) {await act(focus);assert.equal(await focus.getAttribute('aria-pressed'),pressed)}
    await act(mail);await id('post-back-entry').waitFor();
    assert.match(await el('.os-post-grid').innerText(),/Umfang der ersten Testphase/);
    await pause();
    const postBar = await el('[data-pane-id=os-post] .pane-titlebar').boundingBox();
    const launchCalendar = await el('[data-calendar-open]').boundingBox();
    assert.ok(launchCalendar.y >= postBar.y + postBar.height - 1, 'Calendar button sits below the Post title bar');
    if (!touch) await shot('Post');
    await act(el('[data-calendar-open]'));await id('calendar-day').waitFor();await pause();
    if (!touch) {await drag('[data-pane-id=os-calendar] .pane-titlebar','[data-pane-id=os-calendar]');await shot('Kalender')}
    await act(el('[aria-label="Termin entwerfen"]'));
    const draft=page.getByPlaceholder('Neuer Termin...');
    await draft.fill('Entwurf – nicht buchen');await act(el('[data-pane-id=os-calendar] .pane-control--minimize'));
    await pause();assert.equal(await draft.isVisible(),false);
    await act(el('.bridge-windows > button'));await act(page.locator('.bridge-windows__list button').filter({hasText:'Kalender'}));
    await draft.waitFor();assert.equal(await draft.inputValue(),'Entwurf – nicht buchen');
    await act(el('[data-pane-id=os-calendar] .pane-control--maximize'));await pause();
    assert.equal(Math.round((await el('[data-pane-id=os-calendar]').boundingBox()).width),width);
    await act(el('[data-pane-id=os-calendar] .pane-control--maximize'));await pause();await act(el('[data-pane-id=os-calendar] .pane-control--close'));
    await pause();await act(id('post-back-entry'));await focused(mail);console.log(width,'mail/calendar PASS');
    if(touch) await act(task);else await task.press('Enter');
    await id('work-task-title').waitFor();await pause(650);
    await act(id('work-task-status'));await page.getByText('Zurück auf offen',{exact:true}).waitFor();
    if(!touch) await shot('Aufgabe');
    const file=el('[data-file-id="ship-doc-roadmap"]');
    await act(file);await id('work-doc-read').waitFor();await pause();
    assert.match(await id('work-doc-read').innerText(),/Stabile Abteilungsräume/);
    if(!touch) {await shot('Dokument');await drag('.ws-head','[data-testid=work-surface]')}
    await act(id('work-doc-minimize'));await act(id('work-doc-restore'));
    await act(id('work-doc-open'));await el('.ws-surface--folio').waitFor();
    await act(id('work-doc-open'));await act(id('work-doc-close'));await focused(file);
    await act(id('work-task-erledigt'));await page.getByText('Wieder öffnen',{exact:true}).first().waitFor();
    assert.equal(await task.count(),0);
    await act(id('work-task-erledigt'));await pause();
    await page.keyboard.press('Escape');await focused(task);console.log(width,'task/document PASS');
    await act(id('open-dept-kommando'));await act(id('moon-f-strategie'));await pause();
    const title=id('work-new-title'),search=page.getByPlaceholder('Datei finden'),kind=page.getByLabel('Dateityp filtern');
    await title.fill('Entwurf für die Freigabe');await kind.selectOption('Dokument');await search.fill('Quartal');
    await act(page.getByText('Dateien im Orbit ansehen',{exact:true}));
    const orbit=id('orbit-doc-ship-doc-roadmap');await orbit.waitFor();
    if (!touch) await shot('Orbit');
    await act(orbit);await id('work-doc-meta').waitFor();await act(el('[data-testid=work-back]:visible'));await focused(orbit);
    assert.equal(await search.inputValue(),'Quartal');assert.equal(await kind.inputValue(),'Dokument');
    assert.equal(await title.inputValue(),'Entwurf für die Freigabe');
    await act(page.getByText('Zur Dateiliste',{exact:true}));await id('work-doc-ship-doc-roadmap').waitFor();
    await act(el('[data-testid=work-back]:visible'));await focused(id('moon-f-strategie'));
    await act(id('world-planet-close'));await pause(640);await focused(id('open-dept-kommando'));
    console.log(width,'orbit/list PASS');
    await act(el('[data-testid=bridge-today] h2 button'));await el('[data-agenda-id]').waitFor();
    if (!touch) await shot('Aufgaben');
    await act(page.getByText('Neue Aufgabe',{exact:true}));
    const name=page.getByLabel('Neue Aufgabe',{exact:true}), query=page.getByLabel('Aufgaben durchsuchen');
    await name.fill('Langer Prüftitel '+ 'Gemeinsame Freigabe '.repeat(9));await page.getByLabel('Zielordner').selectOption('f-strategie');
    await act(page.getByText('Anlegen',{exact:true}));
    await query.fill('Prüftitel');const row=el('[data-agenda-id]');await row.waitFor();await act(row);await id('work-task-title').waitFor();
    assert.ok((await id('work-task-title').inputValue()).startsWith('Langer Prüftitel'));
    await act(el('[data-testid=work-back]:visible'));await query.waitFor();assert.equal(await query.inputValue(),'Prüftitel');await focused(row);
    await query.fill('kein Treffer 002');await page.getByText('Kein Treffer für diese Suche.').waitFor();
    console.log(width,'create/search/return PASS');
    assert.deepEqual(errors,[]);
  } catch(e) {
    await page.screenshot({path:out+'/error-'+width+'.jpg'});throw e;
  } finally {await page.close()}
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try { for(const [w,h,t] of [[1920,1080,false],[1440,900,false],[1180,820,true]]) {
    if(!process.env.WIDTH || w===Number(process.env.WIDTH)) await check(browser,w,h,t);
  }}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
