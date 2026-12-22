import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

// Der Demo-Einstieg unter seiner echten Adresse, aber umgeleitet auf den lokalen Server.
// Alle Daten kommen aus dieser Datei; die echte Demo wird nie angesprochen.
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:3321');
test.use({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 },
  launchOptions: { args: [`--host-resolver-rules=MAP demo.saimor.xyz 127.0.0.1:${base.port}, MAP owner.saimor.xyz 127.0.0.1:${base.port}`] } });
test.setTimeout(90_000);

const company = 'cafe', scope = { tenant_id: 'tenant-morgenrot', user_id: 'gast', company_id: company };

async function open(page: Page, host: string, opts: { session?: boolean; path?: string; calendar?: 'ok' | 'aus' } = {}) {
  expect(['localhost', '127.0.0.1']).toContain(base.hostname);
  const origin = `http://${host}:${base.port}`;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (opts.session !== false) await page.context().addCookies([{ name: 'mora_session', value: randomUUID(), url: origin, httpOnly: true }]);
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (opts.session === false) return route.fulfill({ status: 401, json: { detail: 'nicht angemeldet' } });
    const path = url.pathname.replace(/^\/api\/core/, ''), reply = (json: unknown) => route.fulfill({ json });
    if (path === '/v3/auth/session') return reply({ ...scope, full_name: 'Marius', role: 'owner', active_company_id: company, active_company_name: 'Café Morgenrot', operational_state: 'operational', is_demo: false });
    if (path === '/v3/tree') return reply({ departments: ['Backstube', 'Service & Gastraum', 'Einkauf & Rösterei', 'Buchhaltung & Kasse'].map((name, i) => ({ id: `d${i}`, name, spaces: [{ id: `s${i}`, name: 'Alltag', department_id: `d${i}` }] })) });
    if (path === '/v3/folders') return reply(['Rezepte', 'Schichten', 'Lieferanten', 'Belege'].map((name, i) => ({ id: `f${i}`, name, space_id: `s${i}` })));
    if (path === '/v3/tasks') return reply([
      { id: 't', title: 'Mehl bestellen', status: 'in_progress', assignee: 'Mira S.', company_id: company, folder_id: 'f2', department_id: 'd2' },
      { id: 't2', title: 'Zimtschnecken vorbereiten', status: 'in_progress', assignee: 'Tarek B.', company_id: company, folder_id: 'f0', department_id: 'd0' },
      { id: 't3', title: 'Freigabe Kaffeelieferung', status: 'backlog', assignee: 'Inhaber', company_id: company, folder_id: 'f3', department_id: 'd3' }]);
    if (path === '/v3/calendar/read-model' && opts.calendar === 'aus') return route.fulfill({ status: 502, json: { error: 'core_upstream_unreachable' } });
    if (path === '/v3/today') {
      const now = new Date().toISOString(), date = now.slice(0, 10);
      const meta = { scope: { ...scope, level: 'company' }, complete: true, connection: 'local', status: 'ok', source: 'fixture', as_of: now, stale_after_seconds: 300 };
      const cal = opts.calendar === 'aus' ? { ...meta, status: 'unavailable', complete: false, events: [], next_event: null, count: null, date } : { ...meta, status: 'empty', events: [], next_event: null, count: 0, date };
      return reply({ status: opts.calendar === 'aus' ? 'partial' : 'ok', generated_at: now, date, timezone: 'Europe/Berlin', requested_scope: scope,
        mail: { ...meta, items: [{ id: 'm', subject: 'Tisch für zwölf am Samstag', from: 'Nora Beispiel', department_id: 'd1', read: false }], inbox_loaded: 1, sample_limit: 2 }, calendar: cal, nightwatch: { ...meta, open_incidents: 0, health_score: 100, incidents: [] },
        tasks: { ...meta, items: [], due_today: [], overdue: [], counts: { open: 1, due_today: 0, overdue: 0, in_progress: 0 } } });
    }
    return reply([]);
  });
  await page.goto(origin + (opts.path ?? '/os'));
}

test('Demo: direkt im OS, kurze Führung, nach dem Neuladen Ruhe', async ({ page }) => {
  await open(page, 'demo.saimor.xyz');
  const tour = page.getByTestId('demo-tour');
  await expect(tour).toHaveAttribute('data-stop', 'planeten', { timeout: 30_000 });
  await expect(tour).toContainText('Willkommen bei Café Morgenrot');
  await expect(page.getByTestId('onboarding')).toHaveCount(0);
  for (const stop of ['planeten', 'brauchen', 'mora', 'raeume']) {
    await expect(tour).toHaveAttribute('data-stop', stop);
    await page.waitForTimeout(400);
    const card = (await tour.getByRole('dialog').boundingBox())!, spot = (await tour.locator('.dtour__spot').boundingBox())!;
    expect(card.x >= 0 && card.y >= 0 && card.x + card.width <= 1280 && card.y + card.height <= 800).toBe(true);
    if (stop !== 'planeten') expect(card.y + card.height <= spot.y + 1 || card.y >= spot.y + spot.height - 1).toBe(true);
    await page.screenshot({ path: test.info().outputPath(`${stop}.png`) });
    await page.getByTestId('demo-tour-next').click();
  }
  await expect(tour).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.ck-planet').first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await expect(tour).toHaveCount(0);
});

test('eine echte Firma bekommt weiter ihre Einrichtung', async ({ page }) => {
  await open(page, 'owner.saimor.xyz');
  await expect(page.getByTestId('onboarding')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('demo-tour')).toHaveCount(0);
});

test('unlesbarer Kalender heißt im Pult nicht „frei“', async ({ page }) => {
  await open(page, 'demo.saimor.xyz', { calendar: 'aus' });
  await expect(page.getByTestId('deck-free')).toContainText('Kalender gerade nicht lesbar', { timeout: 30_000 });
  await expect(page.getByTestId('deck-free')).not.toContainText('Keine Termine');
});

test('Startseite: genau ein Knopf zum Anmelden', async ({ page }) => {
  await open(page, 'demo.saimor.xyz', { session: false, path: '/' });
  await expect(page.getByText('Mit deinem Demo-Zugang ins Beispielunternehmen')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Eintreten', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('start.png') });
  await page.getByText('Anmelden', { exact: true }).click();
  await expect(page.getByPlaceholder('name@firma.de')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('anmelden.png') });
});

test('Räume: jeder Planet zeigt seine Arbeitsweise, nichts liegt darüber', async ({ page }) => {
  await open(page, 'demo.saimor.xyz');
  await expect(page.getByTestId('demo-tour')).toBeVisible({ timeout: 30_000 });
  for (let i = 0; i < 4; i++) await page.getByTestId('demo-tour-next').click();
  await expect(page.getByTestId('deck-team')).toContainText(/Mira|Tarek/);
  await page.screenshot({ path: test.info().outputPath('universe.png') });
  for (const [name, mode] of [['Backstube', 'tagesfluss'], ['Service & Gastraum', 'resonanz'], ['Einkauf & Rösterei', 'versorgung'], ['Buchhaltung & Kasse', 'klarheit']]) {
    await page.locator('.ck-planet', { hasText: name }).click();
    await page.locator('.cdeck-planet__enter').click();
    await expect(page.getByTestId('room-mode')).toHaveAttribute('data-mode', mode);
    await page.waitForTimeout(900);
    await page.screenshot({ path: test.info().outputPath(`raum-${mode}.png`) });
    // Nichts verrutscht: Kein Rahmen darf durch Fokus oder Klick gescrollt sein.
    expect(await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => (e.scrollLeft || e.scrollTop) && getComputedStyle(e).overflow === 'hidden').map((e) => `${e.tagName}.${e.className} ${e.scrollLeft}/${e.scrollTop}`))).toEqual([]);
    const core = (await page.locator('.ws-core').boundingBox())!, room = (await page.getByTestId('room-mode').boundingBox())!;
    expect(room.y >= core.y && room.y + room.height <= core.y + core.height).toBe(true);
    await page.getByTestId('os-dock').getByRole('button', { name: 'Universe' }).click();
    await expect(page.getByTestId('room-mode')).toHaveCount(0);
  }
});

test('eine echte Firma sieht weder Raum-Modi noch Beispielwerte', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('saimor_os_onboarding_done', '1'));
  await open(page, 'owner.saimor.xyz');
  await expect(page.locator('.ck-planet').first()).toBeAttached({ timeout: 30_000 });
  await expect(page.getByTestId('deck-team')).toHaveCount(0);
  await expect(page.getByTestId('room-mode')).toHaveCount(0);
});
