import { expect, test, type Page } from '@playwright/test';

// Lokale Vorschau ohne CORE und ohne Anmeldung: nur Beispieldaten, nie die echte Umgebung.
const SIZES = [{ width: 1440, height: 900 }, { width: 1180, height: 820 }];

async function openPreview(page: Page, baseURL: string | undefined) {
  const local = new URL(baseURL ?? 'http://localhost:3000');
  expect(['localhost', '127.0.0.1']).toContain(local.hostname);
  const seen = { errors: [] as string[], writes: [] as string[] };
  page.on('pageerror', (error) => seen.errors.push(error.message));
  await page.route('**/*', (route) => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() !== 'GET' && /\/v3\/(?:operational|tasks|mail|calendar)(?:\/|$)/.test(url.pathname)) {
      seen.writes.push(`${request.method()} ${url.pathname}`);
      return route.abort();
    }
    return url.origin === local.origin || url.protocol === 'data:' || url.protocol === 'blob:' ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('saimor_product_tour_dismissed', '1');
    localStorage.setItem('mora.onboarding.done', '1');
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/os#home');
  await expect(page.getByTestId('os-preview-banner')).toContainText('keine echten Daten');
  await expect(page.getByTestId('os-dock')).toBeVisible();
  await expect(page.locator('.ck-planet').first()).toBeVisible();
  return seen;
}

for (const viewport of SIZES) {
  const size = `${viewport.width}x${viewport.height}`;

  test(`Brücke ${size}: alles im Bild, nichts verdeckt, jeder Knopf erreichbar`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    const seen = await openPreview(page, info.project.use.baseURL);
    await expect(page.getByTestId('deck-needs').getByRole('listitem').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath('bruecke.png') });

    const layout = await page.evaluate(() => {
      const shown = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => el.offsetParent && el.getBoundingClientRect().width);
      const name = (el: HTMLElement) => el.dataset.testid || el.textContent?.trim().slice(0, 30) || el.className;
      const deck = shown('[data-testid="deck-next"], [data-testid="deck-ask"], [data-testid="deck-needs"], [data-testid="deck-focus"], [data-testid="deck-team"], [data-testid="deck-owl"], [data-testid="legacy-shell-link"]');
      const labels = shown('.ck-planet b');
      const outside = [...deck, ...labels].filter((el) => { const r = el.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(name);
      const covered = [deck, labels].flatMap((group) => group.flatMap((el, i) => group.slice(i + 1).flatMap((other) => {
        const a = el.getBoundingClientRect(), b = other.getBoundingClientRect();
        return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3 ? [`${name(el)} / ${name(other)}`] : [];
      })));
      return { deck: deck.length, labels: labels.length, outside, covered };
    });
    expect(layout.deck).toBeGreaterThanOrEqual(5);
    expect(layout.labels).toBeGreaterThanOrEqual(5);
    expect(layout.outside).toEqual([]);
    expect(layout.covered).toEqual([]);

    // Der Probeklick findet auch durchsichtige Ebenen, die einen Knopf verdecken.
    const controls = page.locator('[data-testid="os-dock"] button:visible:enabled, .ck-planet:visible, [data-testid="home-scope-switcher"] button:visible');
    expect(await controls.count()).toBeGreaterThan(12);
    for (const control of await controls.all()) {
      // Das Kärtchen eines Planeten geht zu, sobald die Maus ihn verlässt.
      await page.mouse.move(viewport.width / 2, viewport.height * 0.55);
      await expect(page.getByTestId('planet-preview')).toHaveCount(0);
      await control.click({ trial: true, timeout: 5000 });
    }
    expect(seen).toEqual({ errors: [], writes: [] });
  });

  test(`Vorschau ${size}: Firmen bleiben getrennt, Erledigtes bleibt erledigt, nichts verlässt den Browser`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    const seen = await openPreview(page, info.project.use.baseURL);
    const hq = page.getByTestId('home-scope-hq'), cafe = page.getByTestId('home-scope-cafe'), dock = page.getByTestId('os-dock'), board = page.getByTestId('board');
    const planets = async () => (await page.locator('.ck-planet b').allInnerTexts()).sort();
    const today = async () => { await dock.getByRole('button', { name: /^Heute/ }).click(); await expect(board).toBeVisible(); };
    const universe = async () => { await dock.getByRole('button', { name: 'Universe' }).click(); await expect(page.locator('.ck-planet').first()).toBeVisible(); };

    await expect(hq).toHaveAttribute('aria-pressed', 'true');
    let hqPlanets: string[] = [];
    await expect.poll(async () => { hqPlanets = await planets(); return hqPlanets.length; }).toBe(5);
    await cafe.click();
    await expect(cafe).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('demo-banner')).toBeVisible();
    await expect.poll(async () => { const names = await planets(); return names.length > 2 && !names.some((name) => hqPlanets.includes(name)); }).toBe(true);

    await today();
    const box = board.getByRole('checkbox', { checked: false }).first();
    const label = (await box.getAttribute('aria-label'))!, title = label.replace(/ abhaken$/, '');
    await page.screenshot({ path: info.outputPath('cafe-heute.png') });
    await box.click();
    await expect(board.getByRole('checkbox', { name: label })).toHaveCount(0);

    await universe();
    await page.getByRole('button', { name: 'zurück zu SAIMÔR' }).click();
    await expect.poll(planets).toEqual(hqPlanets);
    await expect(page.getByTestId('demo-banner')).toHaveCount(0);
    await today();
    await expect(board).not.toContainText(title);

    await page.evaluate(() => { location.hash = '#home'; });
    await cafe.click();
    await expect(cafe).toHaveAttribute('aria-pressed', 'true');
    await today();
    await expect(board.getByRole('checkbox').first()).toBeVisible();
    await expect(board.getByRole('checkbox', { name: label })).toHaveCount(0);
    expect(seen).toEqual({ errors: [], writes: [] });
  });
}
