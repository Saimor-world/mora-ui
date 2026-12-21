// Run against NEXT_PUBLIC_OS_PREVIEW=local with node scripts/music-browser.mjs [port].
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const port = Number(process.argv[2] ?? 3000);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const origin = 'http://127.0.0.1:' + port;

// Four seconds of synthetic 220 Hz PCM. No recordings or user files.
function testTone() {
  const b = Buffer.alloc(44 + 16000 * 4);
  b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(b.length - 44, 40);
  for (let i = 44; i < b.length; i += 2) {
    b.writeInt16LE(Math.round(600 * Math.sin(2 * Math.PI * 220 * (i - 44) / 16000)), i);
  }
  return { name: 'Testton.wav', mimeType: 'audio/wav', buffer: b };
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.name));
  page.setDefaultTimeout(45000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith('/api/') && route.request().method() === 'GET'
      ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('saimor_product_tour_dismissed', '1');
    localStorage.setItem('mora.onboarding.done', '1');
    window.audioChecks = [];
    // Tap the master bus without changing the signal that reaches the destination.
    window.AudioContext = class extends window.AudioContext {
      constructor(...args) {
        super(...args);
        const tap = this.createAnalyser();
        window.audioChecks.push({ctx: this, tap});
        const create = this.createGain.bind(this);
        this.createGain = () => {
          const gain = create();
          const connect = gain.connect.bind(gain);
          gain.connect = (target, ...rest) => {
            if (target === this.destination) connect(tap);
            return connect(target, ...rest);
          };
          return gain;
        };
      }
    };
  });

  await page.goto(origin + '/os#universe', {timeout: 150000, waitUntil: 'domcontentloaded'});
  await page.locator('[data-testid=context-clock]:visible,button[title^="Tagesphase"]:visible').first().click();
  await page.getByTestId('music-src-bibliothek').click();
  const panel = page.getByTestId('cc-music');
  const button = name => panel.getByRole('button', {name, exact:true});
  await panel.getByLabel('Genre').selectOption('Akustikfolk');
  await panel.getByLabel('Stimmung').selectOption('flow');
  const list = panel.getByRole('list', {name:'Bibliothek'});
  assert.ok(await list.locator('li').count() > 4);
  await button('Neue Playlist').click();
  const first = list.locator('li').first();
  const title = (await first.locator('button').first().getAttribute('aria-label')).replace(/ abspielen$/, '');
  await first.locator('button').nth(1).click();
  await first.locator('button').first().click();
  await page.waitForFunction(() => window.audioChecks.some(({ctx,tap}) => {
    const samples = new Float32Array(tap.fftSize);
    tap.getFloatTimeDomainData(samples);
    return ctx.state === 'running' && samples.some(x => Math.abs(x) > 0.0002);
  }));
  await page.getByTestId('cc-ambient').click();
  await page.waitForFunction(() => window.audioChecks.at(-1).ctx.state === 'suspended');
  await page.getByTestId('cc-ambient').click();
  await page.waitForFunction(() => window.audioChecks.at(-1).ctx.state === 'running');
  await panel.getByLabel('Musik suchen').fill('zzzz');
  assert.equal(await list.locator('li').count(), 0);
  await panel.getByLabel('Musik suchen').fill('');
  await button('Weiter').click();
  await page.waitForFunction(() => window.audioChecks.length >= 2);
  await button('Auto · nach Tageszeit').click();
  await page.waitForFunction(() => window.audioChecks.length >= 3);

  await page.getByTestId('music-src-own').click();
  await panel.getByText(title, {exact:true}).first().waitFor();
  await page.getByTestId('music-file').setInputFiles(testTone());
  await panel.getByText(/Testton/).first().waitFor();
  if (await button('Zufall').getAttribute('aria-pressed') === 'true') await button('Zufall').click();
  await page.getByTestId('music-playlist').click();
  await page.waitForFunction(() => window.audioChecks.length >= 4);
  await button('Weiter').click();
  await panel.locator('.music__eyebrow').getByText(/Testton/).waitFor();
  await page.waitForFunction(() => window.audioChecks.length >= 5);
  const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('saimor_os_music')).playlists[0].trackIds);
  assert.equal(ids.length, 2);
  assert.ok(ids[0].startsWith('studio-') && ids[1].startsWith('t_'));
  assert.deepEqual(errors, []);
  console.log('OK · Suche, Filter, Audiosignal, Pause, Tagesautomatik und gemischte Playlist');
} finally {
  await browser.close();
}
