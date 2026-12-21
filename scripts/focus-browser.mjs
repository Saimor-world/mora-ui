import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const origin = 'http://127.0.0.1:' + Number(process.argv[2] ?? 3338);
const browser = await chromium.launch();
try {
  for (const width of [1440,1024]) {
    const page = await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.name));
    page.setDefaultTimeout(45000);
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      return u.origin === origin && !u.pathname.startsWith('/api/') && route.request().method() === 'GET'
        ? route.continue() : route.abort();
    });
    await page.addInitScript(() => {
      localStorage.setItem('saimor_product_tour_dismissed','1');
      localStorage.setItem('mora.onboarding.done','1');
    });
    const panel = page.getByTestId('focus-session');
    const click = name => panel.getByRole('button',{name,exact:true}).click();
    const open = async () => {
      await page.locator('[data-testid=context-clock]:visible,button[title^="Tagesphase"]:visible').first().click();
      await panel.waitFor();
    };
    await page.goto(origin+'/os#universe',{timeout:180000,waitUntil:'domcontentloaded'});
    await page.getByTestId('os-shell').waitFor({timeout:120000});
    await open();
    await click('45 min');
    assert.equal(await panel.getByRole('timer').innerText(),'45:00');
    if (process.argv[3]) await panel.screenshot({path:process.argv[3]+'/focus-'+width+'.png'});
    await click('Fokus starten');
    await click('Anhalten');
    await click('5 min');
    const saved = await panel.getByRole('timer').innerText();
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByTestId('focus-reminder').getByRole('button').first().click();
    assert.equal(await panel.getByRole('timer').innerText(),saved);
    await click('Fortsetzen');
    await page.keyboard.press('Escape');
    const later = Date.now() + 51 * 60000;
    await page.clock.setFixedTime(new Date(later));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByText('Fokuszeit geschafft').click();
    await click('5 min Pause');
    await page.keyboard.press('Escape');
    await page.getByTestId('focus-reminder').getByText(/Pause ·/).waitFor();
    await page.clock.setFixedTime(new Date(later + 6 * 60000));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByText('Pause vorbei').click();
    await click('Neue Runde · 45 min');
    await panel.getByText('Fokus · Runde 2').waitFor();
    await click('Beenden');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+Shift+f');
    await open();
    assert.match(await panel.getByRole('timer').innerText(), /25:00/);
    await click('Beenden');
    await panel.getByText('Fokus starten').waitFor();
    assert.deepEqual(errors,[]);
    console.log(width,'passed');
    await page.close();
  }
} finally { await browser.close(); }
