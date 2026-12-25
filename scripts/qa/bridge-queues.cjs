/* Local preview. Verify overflow, focus return and independent queue positions. */
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function run(browser, width, height, touch) {
  const page = await browser.newPage({viewport:{width,height}, hasTouch:touch, reducedMotion:'reduce'});
  page.setDefaultTimeout(7500);
  await page.route('**/*', route => {
    const req = route.request();
    return new URL(req.url()).origin === 'http://127.0.0.1:3011' && req.method() === 'GET'
      ? route.continue() : route.abort();
  });
  const id = key => page.getByTestId(key);
  const act = button => touch ? button.tap() : button.press('Enter');
  try {
    await page.goto('http://127.0.0.1:3011/os#universe');
    const mail = id('bridge-mail-ship-mail-call');
    await mail.waitFor();
    await page.waitForTimeout(600);
    const queues = page.locator('.bridge__deck .cockpit-queue');
    assert.equal(await queues.count(),2);
    for(const list of await queues.all()) {
      const [count,box,row,overflow] = await list.evaluate(el => [
        el.children.length, el.clientHeight, el.firstElementChild.offsetHeight, el.scrollHeight > el.clientHeight,
      ]);
      assert.ok(count>3 && overflow && Math.abs(box-3*row)<3, JSON.stringify({count,box,row,overflow}));
    }
    const last = queues.last().locator('button').last();
    await last.focus();
    await page.waitForTimeout(350);
    assert.ok(await queues.last().evaluate(el=>el.scrollTop>0));
    assert.equal(await queues.first().evaluate(el=>el.scrollTop),0);
    await act(mail);
    await id('peek-close').waitFor();
    await act(id('peek-close'));
    await page.waitForFunction(()=>document.activeElement?.dataset.testid==='bridge-mail-ship-mail-call');
    assert.ok(await mail.evaluate(el=>{
      const r=el.getBoundingClientRect(), box=el.closest('ul').getBoundingClientRect();
      return r.top>=box.top-2 && r.bottom<=box.bottom+2;
    }));
    console.log(width, 'PASS');
  } finally {await page.close()}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {await run(browser,1180,820,true);await run(browser,1920,1080,false)}
  finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
