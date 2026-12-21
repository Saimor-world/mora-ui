const { chromium } = require('@playwright/test');
/**
 * Screenshot-Sicherheitsnetz (Block 1). Fotografiert alle OS-Flächen in der lokalen Vorschau
 * (Beispieldaten), Desktop 1440×900 plus Handy, nach visual-audit/<name>/.
 *   Vorbereitung:  $env:NEXT_PUBLIC_OS_PROTOTYPE="1"; $env:NEXT_PUBLIC_OS_PREVIEW="local"; npm run dev
 *   Aufruf:        npm run visual:audit -- vorher      (danach: … nachher, dann vergleichen)
 *   Nur einzelne:  $env:ONLY="universe,post"; npm run visual:audit -- nachher
 */
const OUT = 'visual-audit/' + (process.argv[2] || 'before'); require('fs').mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
(async () => {
  const browser = await chromium.launch();
  const page = async (hash, w = 1440, h = 900) => {
    const c = await browser.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage();
    await p.addInitScript(() => localStorage.setItem('saimor_product_tour_dismissed', '1'));
    await p.goto('http://localhost:3000/os#' + hash); await p.waitForTimeout(7000); return p; };
  const shot = async (p, n) => { await p.waitForTimeout(1200); await p.screenshot({ path: `${OUT}/${n}.png` }); console.log('ok', n); };
  const jsc = (l) => l.first().evaluate(e => e.click());
  const run = async (n, f) => { if (ONLY && !ONLY.includes(n)) return; try { await f(); } catch (e) { console.log('FAIL', n, e.message.split('\n')[0]); } };
  for (const h of ['home','universe','today','post','knowledge','werkstatt','finance','mora','settings','labs'])
    await run(h, async () => { const p = await page(h); await shot(p, h); await p.context().close(); });
  await run('room', async () => { const p = await page('universe');
    await jsc(p.locator('button[data-testid^="open-"]:visible,button[data-testid^="world-planet-"]:visible')); await shot(p, 'dept');
    await jsc(p.getByTestId('dept-room-enter')); await shot(p, 'room');
    await jsc(p.getByTestId('wk-dock-mora')); await shot(p, 'room-mora'); await p.context().close(); });
  await run('phone', async () => { const p = await page('today', 390, 844); await shot(p, 'phone'); await p.context().close(); });
  await browser.close();
})();
