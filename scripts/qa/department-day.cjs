/* Local sample only. No model or external transfer. */
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:3011';
async function check(browser, width) {
  const page = await browser.newPage({viewport:{width,height:820},hasTouch:width===1180,reducedMotion:'reduce'});
  page.setDefaultTimeout(5500);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin && r.request().method()==='GET'?r.continue():r.abort());
  try {
    await page.goto(origin+'/os#universe');
    await page.getByTestId('open-dept-studio').click();
    await page.getByTestId('dept-heading').waitFor();
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.jade-mora')).filter(el=>el.getBoundingClientRect().width>0).length===1);
    const radio=page.locator('.flight-radio input');
    await radio.fill('MÔRA, zeig mir die Dokumente');
    await radio.press('Enter');
    const file=page.locator('.ws-day-list button[data-file-id]').first();
    await file.waitFor();
    assert.equal(await page.locator('.ws-day-filters [aria-pressed=true]').textContent(),'Dokumente');
    await file.press('Shift+Enter');
    const transfer=page.locator('dialog[open]');
    await transfer.waitFor();
    await page.keyboard.press('Escape');
    await transfer.waitFor({state:'hidden'});
    await page.getByTestId('dept-heading').waitFor();
    assert(await file.evaluate(n=>document.activeElement===n));
    await file.click();
    await page.getByRole('button',{name:'Dokument schließen',exact:true}).click();
    await page.waitForFunction(()=>document.activeElement?.dataset.testid?.startsWith('dept-doc-'));
    assert.equal(await page.locator('.ws-day-filters [aria-pressed=true]').textContent(),'Dokumente');
    console.log(width,'department, radio, handoff, document and return PASS');
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--no-sandbox']});
  try {for(const width of [1180,1440])await check(browser,width);}
  finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
