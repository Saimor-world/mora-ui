import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

// Der Demo-Einstieg unter seiner echten Adresse, aber umgeleitet auf den lokalen Server.
// Alle Daten kommen aus dieser Datei; die echte Demo wird nie angesprochen.
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:3321');
test.use({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 },
  launchOptions: { args: [`--host-resolver-rules=MAP demo.saimor.xyz 127.0.0.1:${base.port}, MAP owner.saimor.xyz 127.0.0.1:${base.port}`] } });
test.setTimeout(90_000);

const company = 'demo-morgenrot', scope = { tenant_id: 'tenant-morgenrot', user_id: 'gast', company_id: company };

// Aufgebaut wie die echte Demo: Aufgaben kennen nur ihren Ordner, Post nur die verknüpfte Aufgabe.
const PLACES = ['Küche & Backstube', 'Service & Gastraum', 'Einkauf & Rösterei', 'Buchhaltung & Kasse', 'Events & Catering', 'Team & Schichtplan'];
const NODES = [['f0', 'Zimtschnecken: Rezept'], ['f0', 'Hygieneplan'], ['f0', 'Bestand Mehl und Zucker'], ['f1', 'Tischplan'], ['f2', 'Preisliste Höhenblick'], ['f3', 'Kassenbuch Dezember'], ['f4', 'Menü für 40 Personen'], ['f5', 'Schichtregeln']]
  .map(([folder_id, title], i) => ({ id: `n${i}`, title, type: 'document', folder_id, company_id: company, content: `# ${title}\n\n- **Hinweis:** Ein Beispieltext aus dem Café Morgenrot.\n- Zweite Zeile` }));
const EVENTS = [['d0', 'Backstart', '06:00'], ['d0', 'Übergabe Mittag', '12:30'], ['d0', 'Teig für morgen', '17:00'], ['d1', 'Tisch für zwölf', '12:30'], ['d5', 'Schichtwechsel', '14:00']];
const MAILS = [
  { id: 'm1', subject: 'Catering für 40 Personen am Freitag', from: 'anfrage@studio-nordbahnhof.demo', snippet: 'Hallo zusammen, wir planen unser Teamfrühstück und freuen uns auf ein Angebot.' },
  { id: 'm2', subject: 'Tisch für zwölf, zwei vegan', from: 'Nora Beispiel', snippet: 'Geht Samstag um halb eins?', department_id: 'd1' },
  { id: 'm3', subject: 'Danke für den schönen Abend', from: 'Familie Muster', snippet: 'Es war wunderbar bei euch.', department_id: 'd1' },
];
type DemoTask = { due_date?: string; id: string; title: string; status: string; assignee: string; folder_id: string; company_id: string; source?: object };
let tasks: DemoTask[] = [];
const dayOf = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
test.beforeEach(() => {
  neueTermine = [];
  tasks = ([['t1', 'Angebot Studio Nordbahnhof kalkulieren', 'in_progress', 'Jonas W.', 'f4'], ['nordbahnhof-kueche', '40 Portionen & Backplan für Freitag', 'in_progress', 'Tarek B.', 'f0'], ['t3', 'Zimtschnecken vorbereiten', 'backlog', 'Tarek B.', 'f0'],
    ['nordbahnhof-einkauf', '4 Kisten Hafermilch & 3 kg Filterkaffee', 'backlog', 'Mira S.', 'f2'], ['t5', 'Freigabe Angebot Nordbahnhof & 5 % Rabatt', 'backlog', 'Inhaber', 'f3'], ['t6', 'Freigabe Kaffeelieferung Höhenblick', 'backlog', 'Inhaber', 'f2'], ['t7', 'Dienstplan nächste Woche', 'backlog', 'Hannah R.', 'f5']] as const)
    .map(([id, title, status, assignee, folder_id]) => ({ id, title, status, assignee, folder_id, company_id: company, ...(id === 't1' ? { due_date: `${dayOf(0)}T07:00`, source: { kind: 'mail', mail_id: 'm1' } } : id === 't7' ? { due_date: dayOf(-1) } : {}) }));
});

let neueTermine: { id: string; title: string; date: string; time: string; duration: number }[] = [];
async function open(page: Page, host: string, opts: { session?: boolean; path?: string; calendar?: 'ok' | 'aus'; demoUser?: boolean; alarm?: boolean; termineAus?: boolean } = {}) {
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
    if (path === '/v3/auth/session') return reply({ ...scope, full_name: 'Marius', role: 'owner', active_company_id: company, active_company_name: 'Café Morgenrot', operational_state: 'operational', is_demo: Boolean(opts.demoUser) });
    if (path === '/v3/tree') return reply({ departments: PLACES.map((name, i) => ({ id: `d${i}`, name, spaces: [{ id: `s${i}`, name: 'Alltag', department_id: `d${i}` }] })) });
    if (path === '/v3/folders') return reply(['Rezepte', 'Schichten', 'Lieferanten', 'Belege', 'Anfragen', 'Dienstpläne'].map((name, i) => ({ id: `f${i}`, name, space_id: `s${i}` })));
    if (path === '/v3/nodes') return reply(NODES);
    if (/^\/v3\/nodes\/n\d$/.test(path)) return reply(NODES.find((n) => path.endsWith(n.id)));
    if (/^\/v3\/tasks\/./.test(path) && route.request().method() === 'POST') {
      const task = tasks.find((t) => path.endsWith(`/${t.id}`))!;
      Object.assign(task, route.request().postDataJSON());
      return reply(task);
    }
    const letters = MAILS.map((m) => ({ ...m, company_id: company, read: false, date: new Date().toISOString(), body_text: m.snippet }));
    if (path === '/v3/mail/messages') return reply(letters);
    if (path.startsWith('/v3/mail/messages/')) return reply(letters.find((m) => path.endsWith(`/${m.id}`)) ?? null);
    if (path === '/v3/tasks' && route.request().method() === 'POST') {
      const task = { id: `neu${tasks.length}`, status: 'backlog', ...(route.request().postDataJSON() as { title: string; folder_id: string; due_date: string }) };
      tasks.push(task as (typeof tasks)[number]); return reply(task);
    }
    if (path === '/v3/tasks') return reply(tasks);
    if (path === '/v3/calendar/events' && route.request().method() === 'POST') {
      if (opts.termineAus) return route.fulfill({ status: 502, json: { detail: 'aus' } });
      const event = { id: `neu${neueTermine.length}`, ...(route.request().postDataJSON() as { title: string; date: string; time: string; duration: number }) };
      neueTermine.push(event); return reply({ ...event, status: 'created' });
    }
    if (path === '/v3/nightwatch/incidents') return reply([{ id: 'nw1', title: 'Kühlung Backstube: Türsensor meldet offen', summary: 'Die Tür zum Kühlraum meldet seit 05:40 Uhr offen.', severity: 'warning', status: 'open', department_id: 'd0' }]);
    if (path === '/v3/calendar/read-model' && opts.calendar === 'aus') return route.fulfill({ status: 502, json: { error: 'core_upstream_unreachable' } });
    if (path === '/v3/calendar/read-model') {
      const q = url.searchParams, start = q.get('start_date')!, end = q.get('end_date')!, stamp = new Date().toISOString();
      return reply({ requested_scope: scope, scope: { ...scope, level: 'company' }, source: 'core_calendar', status: 'ok', complete: true, truncated: false, limit: 500, count: 1 + neueTermine.length, as_of: stamp, last_synced_at: null, stale_after_seconds: 300,
        window: { start_date: start, end_date: end, timezone: 'Europe/Berlin', selection: 'start_date' }, coverage: { start_date: start, end_date: end },
        events: [{ id: 'spaeter', title: 'Verkostung Nordbahnhof', date: end, time: '10:00', duration: 60, location: null }, ...neueTermine.map((e) => ({ ...e, location: null }))] });
    }
    if (path === '/v3/today') {
      const now = new Date().toISOString(), date = now.slice(0, 10);
      const meta = { scope: { ...scope, level: 'company' }, complete: true, connection: 'local', status: 'ok', source: 'fixture', as_of: now, stale_after_seconds: 300 };
      const cal = opts.calendar === 'aus' ? { ...meta, status: 'unavailable', complete: false, events: [], next_event: null, count: null, date } : { ...meta, events: EVENTS.map((e, i) => ({ id: `e${i}`, title: e[1], date, time: e[2], department_id: e[0] })), next_event: null, count: EVENTS.length, date };
      return reply({ status: opts.calendar === 'aus' ? 'partial' : 'ok', generated_at: now, date, timezone: 'Europe/Berlin', requested_scope: scope,
        mail: { ...meta, items: MAILS.map((m) => ({ ...m, read: false })), understanding: { waiting: 1, counts: { needs_you: 1, fyi: 0, automated: 0 }, headline: '', items: [{ id: 'm1', subject: '', summary: '', category: 'needs_you', action_items: [] }] }, inbox_loaded: 1, sample_limit: 2 }, calendar: cal, nightwatch: { ...meta, open_incidents: opts.alarm ? 1 : 0, health_score: opts.alarm ? 90 : 100, incidents: opts.alarm ? [{ id: 'nw1', title: 'Kühlung Backstube: Türsensor meldet offen', severity: 'warning', status: 'open', department_id: 'd0' }] : [] },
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
    // Die Karte folgt ihrem Ziel und setzt sich dabei kurz neu: messen, sobald sie steht.
    await expect(async () => {
      const card = await tour.getByRole('dialog').boundingBox({ timeout: 1000 }), spot = await tour.locator('.dtour__spot').boundingBox({ timeout: 1000 });
      if (!card || !spot) throw new Error('Karte oder Lichtkreis fehlt');
      expect(card.x >= 0 && card.y >= 0 && card.x + card.width <= 1280 && card.y + card.height <= 800).toBe(true);
      if (stop !== 'planeten') expect(card.y + card.height <= spot.y + 1 || card.y >= spot.y + spot.height - 1).toBe(true);
    }).toPass({ timeout: 5000 });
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

async function skipTour(page: Page) {
  await expect(page.getByTestId('demo-tour')).toBeVisible({ timeout: 30_000 });
  for (let i = 0; i < 4; i++) await page.getByTestId('demo-tour-next').click();
}
async function enterWork(page: Page, name: string) {
  await page.locator('.ck-planet', { hasText: name }).click();
  await page.locator('.cdeck-planet__enter').click();
  await expect(page.getByTestId('board')).toBeVisible();
}
async function enter(page: Page, name: string) {
  await enterWork(page, name);
  await room(page).getByRole('button', { name: 'Raum', exact: true }).click();
}
const shoot = async (page: Page, name: string) => { await page.waitForTimeout(700); await page.screenshot({ path: test.info().outputPath(`${name}.png`) }); };
const room = (page: Page) => page.getByTestId('room-mode');

test('ein Auftrag läuft durch vier Räume, jeder Haken kommt auf dem Server an', async ({ page }) => {
  await open(page, 'demo.saimor.xyz');
  await skipTour(page);
  // Die Anzeige wechselt mit der Uhrzeit durch das Team, der Hinweistext nennt alle.
  await expect(page.getByTestId('deck-team')).toHaveAttribute('title', /Jonas.*Tarek/);
  await enter(page, 'Events & Catering');
  for (const [mode, act, id, next] of [['resonanz', 'Erledigt', 't1', 'Küche'], ['tagesfluss', 'Erledigt', 'nordbahnhof-kueche', 'Einkauf'], ['versorgung', 'Erledigt', 'nordbahnhof-einkauf', 'Buchhaltung'], ['klarheit', 'Freigeben', 't5', null]] as const) {
    await expect(room(page)).toHaveAttribute('data-mode', mode);
    // Die Küche hat eine Terrasse mit mehreren Räumen, alle anderen stehen gleich im Raum.
    if (mode === 'tagesfluss') await page.getByTestId('world-backstube').click();
    await expect(page.getByTestId('world-paper')).toBeVisible();
    await page.waitForTimeout(1300);
    await shoot(page, `raum-${mode}`);
    expect(await bare(page)).toEqual([]);
    expect([mode, await clashes(page)]).toEqual([mode, []]);
    // Jedes Bild ist wirklich da.
    expect(await page.locator('.wplace__view > img').evaluateAll((els) => els.filter((e) => !(e as HTMLImageElement).naturalWidth).map((e) => e.getAttribute('src')))).toEqual([]);
    await page.getByTestId('world-paper').getByRole('button', { name: act }).click();
    await expect.poll(() => tasks.find((t) => t.id === id)!.status).toBe('done');
    await expect(page.locator('.wplace__trail li[data-here]')).toHaveAttribute('data-done', 'true');
    await page.getByTestId('paper-more').or(page.getByTestId('thing-tisch')).first().click();
    await page.waitForTimeout(1300);
    await shoot(page, `raum-${mode}-tisch`);
    expect(await bare(page)).toEqual([]);
    expect([mode, 'tisch', await clashes(page)]).toEqual([mode, 'tisch', []]);
    if (next) await page.getByRole('button', { name: new RegExp(`Weiter: ${next}`) }).click();
  }
  await expect(page.locator('.wplace__trail li[data-done]')).toHaveCount(4);
  await shoot(page, 'fertig');
});

test('niedriger Laptop: Pult und Räume passen, Absender sind lesbar, der nächste Termin steht da', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1530, height: 730 });
  await open(page, 'demo.saimor.xyz', { demoUser: true });
  await skipTour(page);
  await expect(page.getByTestId('deck-next')).toContainText('Verkostung Nordbahnhof');
  await expect(page.getByTestId('universe-fiktiv-badge')).toHaveCount(0);
  const needs = page.getByTestId('deck-needs');
  await expect(needs).toContainText('Studio Nordbahnhof');
  await expect(needs).not.toContainText('@');
  // Kein Name bricht mitten im Wort oder auf drei Zeilen um.
  expect(Math.max(...await page.locator('.ck-scene--system .ck-planet b').evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetHeight / parseFloat(getComputedStyle(e).lineHeight))))).toBeLessThan(2.2);
  await shoot(page, 'laptop-universe');
  // Nach dem Rückflug stehen die Planeten genau dort, wo sie vorher standen.
  const spots = () => page.locator('.ck-scene--system .ck-planet').evaluateAll((els) => els.map((e) => [(e as HTMLElement).style.left, (e as HTMLElement).style.top, getComputedStyle(e).getPropertyValue('--orb')].join(' ')));
  const before = await spots();
  await enter(page, 'Events & Catering');
  await page.getByTestId('world-planet-close').click();
  await expect(room(page)).toHaveCount(0);
  await page.waitForTimeout(1600);
  expect(await spots()).toEqual(before);
  await shoot(page, 'laptop-zurueck');
  expect(await needs.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  for (const [name, shot] of [['Events & Catering', 'laptop-catering'], ['Küche & Backstube', 'laptop-kueche'], ['Einkauf & Rösterei', 'laptop-einkauf'], ['Buchhaltung & Kasse', 'laptop-kasse'], ['Service & Gastraum', 'laptop-service'], ['Team & Schichtplan', 'laptop-team']]) {
    await enter(page, name);
    await page.evaluate(() => document.documentElement.setAttribute('data-phase', 'day'));
    await page.waitForTimeout(900);
    await shoot(page, shot);
    expect(await room(page).evaluate((e) => Math.max(e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth))).toBeLessThanOrEqual(1);
    await page.getByTestId('os-dock').getByRole('button', { name: 'Universe' }).click();
    await expect(room(page)).toHaveCount(0);
  }
});

test('Arbeit, Werkstatt und Gedächtnis sind in jeder Abteilung', async ({ page }) => {
  await open(page, 'demo.saimor.xyz');
  await skipTour(page);
  await shoot(page, 'universe');
  await enter(page, 'Küche & Backstube');
  await room(page).getByRole('button', { name: 'Werkstatt' }).click();
  await room(page).getByRole('button', { name: 'Zimtschnecken: Rezept' }).click();
  await expect(page.getByLabel('Dein Werkstück')).toHaveValue(/Beispieltext/);
  await expect(room(page).getByRole('button', { name: 'Zimtschnecken vorbereiten' })).toHaveCount(0);
  await shoot(page, 'werkstatt');
  await room(page).getByRole('button', { name: 'Gedächtnis' }).click();
  await room(page).getByRole('button', { name: 'Menü für 40 Personen' }).click();
  await expect(room(page)).toContainText('• Hinweis: Ein Beispieltext aus dem Café Morgenrot.');
  await shoot(page, 'gedaechtnis');
  await room(page).getByRole('button', { name: 'Zum Raum' }).click();
  await expect(room(page)).toHaveAttribute('data-mode', 'resonanz');
  await expect(page.getByRole('region', { name: 'Dokumente' })).toContainText('Menü für 40 Personen');
  // Die Mail steht nicht extra da, sondern an der Aufgabe, die aus ihr entstand.
  await expect(page.getByRole('region', { name: 'Braucht dich' })).toContainText('Studio Nordbahnhof: Hallo zusammen, wir planen unser Teamfrühstück');
  await shoot(page, 'arbeit');
  await page.getByTestId('os-dock').getByRole('button', { name: 'Universe' }).click();
  await expect(room(page)).toHaveCount(0);
  await enter(page, 'Service & Gastraum');
  await shoot(page, 'service');
  await page.evaluate(() => document.documentElement.setAttribute('data-phase', 'night'));
  await shoot(page, 'nacht');
  await page.setViewportSize({ width: 900, height: 1000 });
  await shoot(page, 'schmal');
  expect(await room(page).evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
});

test('eine echte Firma sieht weder Raum-Modi noch Beispielwerte', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('saimor_os_onboarding_done', '1'));
  await open(page, 'owner.saimor.xyz');
  await expect(page.locator('.ck-planet').first()).toBeAttached({ timeout: 30_000 });
  await expect(page.getByTestId('deck-team')).toHaveCount(0);
  await expect(page.getByTestId('room-mode')).toHaveCount(0);
  // Auch ihre Abteilungen öffnen mit der Arbeitsfläche; Ordner, Team und Raum bleiben erreichbar.
  await page.getByTestId('onboarding-skip').click();
  await enterWork(page, 'Events & Catering');
  const dept = page.getByTestId('dept-board');
  await expect(dept.getByTestId('dept-line')).toContainText('1 heute fällig');
  await expect(dept.getByTestId('thing-task:t1')).toBeVisible();
  await expect(dept.getByTestId('thing-task:t7')).toHaveCount(0);
  await dept.getByTestId('thing-task:t1').click();
  await expect(dept.getByTestId('thing-related')).toContainText('Catering für 40 Personen');
  for (const [w, h] of [[1530, 730], [1280, 800], [900, 1000]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(400);
    await shoot(page, `firma-${w}`);
    expect([w, await dept.evaluate((e) => e.scrollWidth - e.clientWidth)]).toEqual([w, 0]);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await dept.getByTestId('dept-open-deck').click();
  await expect(page.getByRole('region', { name: 'Dokumente' })).toContainText('Menü für 40 Personen');
  await shoot(page, 'firma-ordner');
  await page.getByRole('button', { name: 'Zurück zur Arbeit' }).click();
  await expect(dept).toBeVisible();
});

/** Was sich im Raum gegenseitig verdeckt. */
// Schilder und Karten ohne eigenes Papier: vor dem Bild kann man sie nicht lesen.
const bare = (page: Page) => page.locator('.wplace__tag, .wplace__note, .wplace__card, .wplace__cards button').evaluateAll((els) => els.filter((e) => { const c = getComputedStyle(e); return c.backgroundImage === 'none' && c.backgroundColor === 'rgba(0, 0, 0, 0)'; }).map((e) => e.textContent));
const clashes = (page: Page) => page.locator('.wplace__tag, .wplace__note, .wplace__sheet, .wplace__card, .wplace__cards button, .wplace__head, .wplace__foot, .cdeck__bar, [data-testid="world-planet-close"]').evaluateAll((els) => {
  const box = els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, name: (e.textContent ?? '').slice(0, 24) }; }).filter((x) => x.r > x.l);
  return box.flatMap((a, i) => box.slice(i + 1).filter((b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1).map((b) => `${a.name} / ${b.name}`));
});

test('Welt der Küche: Orte sind frei, erreichbar und führen mit einem Klick zur Sache', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, 'demo.saimor.xyz', { demoUser: true });
  await skipTour(page);
  await enter(page, 'Küche & Backstube');
  await page.evaluate(() => document.documentElement.setAttribute('data-phase', 'day'));
  for (const [w, h] of [[1530, 730], [1280, 800], [1920, 1000], [900, 1000]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(400);
    await shoot(page, `welt-${w}`);
    const boxes = await page.locator('.wplace__spot > span, .wplace__foot, .wplace__head, .cdeck__bar, [data-testid="world-planet-close"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, name: e.textContent }; }).filter((x) => x.r > x.l));
    const bad = boxes.flatMap((a, i) => [...(a.l < 0 || a.t < 0 || a.r > w || a.b > h ? [`außerhalb: ${a.name}`] : []), ...boxes.slice(i + 1).filter((b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1).map((b) => `${a.name} / ${b.name}`)]);
    expect([w, bad]).toEqual([w, []]);
    for (const spot of ['backstube', 'vorrat', 'kuehlraum']) {
      await page.getByTestId(`world-${spot}`).click();
      await page.waitForTimeout(1300);
      const sheet = (await page.getByTestId('world-paper').boundingBox())!, dock = (await page.locator('.cdeck__bar').boundingBox())!;
      await shoot(page, `welt-${w}-${spot}`);
      expect([w, spot, await clashes(page)]).toEqual([w, spot, []]);
      expect([w, spot, sheet.x >= 0 && sheet.y >= 0 && sheet.x + sheet.width <= w && sheet.y + sheet.height <= Math.max(dock.y + 1, 0)]).toEqual([w, spot, true]);
      if (spot === 'backstube') {
        // Auch mit sehr langen Texten schiebt sich nichts übereinander.
        await page.getByTestId('world-paper').evaluate((e) => {
          e.querySelector('h3')!.textContent = 'Freigabe: Catering-Angebot & 5 % Rabatt für das Studio Nordbahnhof mit vierzig veganen Portionen und Lieferung am Freitag';
          e.querySelector('p')!.textContent = 'Events & Catering · Inhaberin oder Inhaber · Donnerstag, 24.12.';
          const li = e.querySelector('.wplace__soon li')!; li.parentElement!.append(li.cloneNode(true));
        });
        await page.waitForTimeout(200); await shoot(page, `lang-${w}`);
        expect([w, 'lang', await clashes(page)]).toEqual([w, 'lang', []]);
        // Am Tisch: heran, Karten liegen frei, alles bleibt erreichbar.
        await page.getByTestId('paper-more').click();
        await page.waitForTimeout(1500);
        await shoot(page, `tisch-${w}`);
        expect([w, 'tisch', await clashes(page)]).toEqual([w, 'tisch', []]);
        expect(await page.getByTestId('world-desk').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(8);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('world-paper')).toBeVisible();
      }
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(`world-${spot}`)).toBeFocused();
    }
  }
  await page.setViewportSize({ width: 1530, height: 730 });
  // Die Dinge im Bild selbst sind anfassbar: Ofen, Vorratsregal, Kühltür.
  for (const [thing, x, y, says] of [['ofen', 180, 500, 'Ofen'], ['regal', 900, 600, 'Vorratskammer'], ['tuer', 1200, 480, 'Kühlraum']] as const) {
    // Erst klicken, wenn die Kamera steht.
    await expect.poll(() => page.locator('.wplace__view').first().evaluate((e) => [getComputedStyle(e).scale, e.getAnimations().length].join())).toBe('none,0');
    const view = (await page.locator('.wplace__view').first().boundingBox())!;
    await page.mouse.move(view.x + (x / 1672) * view.width, view.y + (y / 941) * view.height);
    if (thing === 'ofen') { await page.waitForTimeout(400); await shoot(page, 'welt-zeigen'); }
    await page.mouse.down(); await page.mouse.up();
    await expect(page.getByTestId('world-sheet').locator('header')).toContainText(says);
    if (thing !== 'ofen') { await page.waitForTimeout(1300); await shoot(page, `welt-${thing}`); expect(await clashes(page)).toEqual([]); }
    if (thing === 'ofen') {
      await page.waitForTimeout(1200); await shoot(page, 'welt-ofen');
      expect(await clashes(page)).toEqual([]);
      await page.getByTestId('thing-tisch').click();
      await expect(page.getByTestId('desk-card')).toBeVisible();
      await page.getByTestId('card-unterlagen').click();
      await page.waitForTimeout(900); await shoot(page, 'tisch-karte');
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('world-paper')).toBeVisible();
    await page.getByTestId('thing-raus').click();
    // Der verlassene Raum darf dem nächsten Klick nicht im Weg liegen.
    expect(await page.locator('.wplace__in').evaluateAll((els) => els.filter((e) => getComputedStyle(e).pointerEvents !== 'none').length)).toBe(0);
  }
  await page.getByTestId('world-planet-close').click();
  await expect(room(page)).toHaveCount(0);
  await enter(page, 'Küche & Backstube');
  await page.evaluate(() => document.documentElement.setAttribute('data-phase', 'night'));
  await shoot(page, 'welt-nacht');
  await page.getByTestId('world-backstube').click();
  await page.waitForTimeout(1500);
  await shoot(page, 'welt-nacht-innen');
});

test('Jede Abteilung hat ihren eigenen Raum, und nichts verdeckt sich', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, 'demo.saimor.xyz', { demoUser: true });
  await skipTour(page);
  const seen = new Set<string | null>();
  for (const [name, shot] of [['Service & Gastraum', 'service'], ['Einkauf & Rösterei', 'einkauf'], ['Events & Catering', 'catering'], ['Buchhaltung & Kasse', 'kasse'], ['Team & Schichtplan', 'team']]) {
    await page.setViewportSize({ width: 1530, height: 730 });
    await enter(page, name);
    await page.evaluate(() => document.documentElement.setAttribute('data-phase', 'day'));
    const img = page.getByTestId('inside-backstube').locator('img');
    seen.add(await img.getAttribute('src'));
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
    for (const [w, h] of [[1530, 730], [1280, 800], [1920, 1000], [900, 1000]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(500);
      await shoot(page, `ort-${shot}-${w}`);
      expect.soft([shot, w, await clashes(page)]).toEqual([shot, w, []]);
      expect.soft([shot, w, await bare(page)]).toEqual([shot, w, []]);
      for (const thing of ['ofen', 'brot']) {
        await page.getByTestId(`thing-${thing}`).click();
        await expect(page.getByTestId('world-sheet').locator('header')).toContainText(name);
        await page.waitForTimeout(250);
        expect.soft([shot, w, thing, await clashes(page)]).toEqual([shot, w, thing, []]);
        if (w === 1280 && thing === 'ofen') await shoot(page, `ort-${shot}-blatt`);
        await page.keyboard.press('Escape');
      }
    }
    await page.getByTestId('world-planet-close').click();
    await expect(room(page)).toHaveCount(0);
  }
  expect(seen.size).toBe(5);
});

test('Universe: Zeigen verbindet Sache und Planet in beide Richtungen, ein Klick öffnet sie mit allem, was dazugehört', async ({ page }) => {
  await page.setViewportSize({ width: 1530, height: 800 });
  await open(page, 'demo.saimor.xyz', { demoUser: true });
  await skipTour(page);
  const threads = page.getByTestId('deck-threads').locator('g'), needs = page.getByTestId('deck-needs'), lit = page.locator('.ck-planet[data-thread="on"]');
  await expect(threads).toHaveCount(0);
  await needs.locator('li', { hasText: 'Nordbahnhof' }).first().hover();
  await expect(lit).toContainText(['Events & Catering']);
  await expect.poll(() => threads.count()).toBeGreaterThan(0);
  await shoot(page, 'faden-sache');
  await page.mouse.move(5, 300);
  await expect(threads).toHaveCount(0);
  await page.locator('.ck-planet', { hasText: 'Events & Catering' }).hover();
  await expect.poll(() => threads.count()).toBeGreaterThan(0);
  await expect(page.getByTestId('planet-preview')).toContainText('1 Aufgabe · 1 Mail');
  await shoot(page, 'faden-planet');
  await page.mouse.move(5, 300);
  await needs.locator('li', { hasText: 'Nordbahnhof' }).first().locator('.needs__pick').click();
  const sheet = page.getByTestId('thing-sheet');
  await expect(sheet).toContainText('Catering für 40 Personen');
  await sheet.getByRole('button', { name: /Angebot Studio Nordbahnhof kalkulieren/ }).click();
  await expect(sheet).toContainText('Daraus ist diese Aufgabe entstanden');
  await shoot(page, 'karte');
  await sheet.getByRole('button', { name: 'Zurück' }).click();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('Heute: jede Sache einmal, Zahlen stimmen, Haken kommt an; Abteilung nutzt dieselbe Fläche', async ({ page }) => {
  await page.setViewportSize({ width: 1530, height: 800 });
  await open(page, 'demo.saimor.xyz', { demoUser: true });
  await skipTour(page);
  await page.getByTestId('os-dock').getByRole('button', { name: 'Heute' }).click();
  const board = page.getByTestId('board');
  await expect(board).toBeVisible();
  await expect(page.getByTestId('today-line')).toContainText('1 überfällig · 1 heute fällig · 2 Mails warten auf Antwort');
  const keys = await board.locator('[data-testid^="thing-task:"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect([keys.length, new Set(keys).size]).toEqual([7, 7]);
  await board.getByTestId('thing-task:t1').click();
  await expect(board.getByTestId('thing-related')).toContainText('Catering für 40 Personen');
  await expect(board.getByTestId('thing-news')).toContainText('Neu von Studio Nordbahnhof');
  await expect(board.locator('.board__row').filter({ hasText: 'Catering für 40 Personen' })).toHaveCount(0);
  for (const phase of ['day', 'night']) {
    await page.evaluate((p) => { document.documentElement.setAttribute('data-phase', p); document.querySelector('.os-root')!.setAttribute('data-phase', p); }, phase);
    for (const [w, h] of [[1530, 730], [1280, 800], [1920, 1000], [900, 1000]]) {
      await page.setViewportSize({ width: w, height: h });
      await shoot(page, `heute-${phase}-${w}`);
      expect([w, await board.evaluate((e) => [e, ...e.querySelectorAll('.board__cols > div')].filter((x) => x.scrollWidth > x.clientWidth + 1).length)]).toEqual([w, 0]);
    }
  }
  await page.setViewportSize({ width: 1530, height: 800 });
  await board.getByRole('checkbox', { name: 'Zimtschnecken vorbereiten abhaken' }).click();
  await expect.poll(() => tasks.find((t) => t.id === 't3')!.status).toBe('done');
  await board.getByRole('button', { name: 'Einkauf & Rösterei', exact: true }).click();
  await expect(board.getByTestId('thing-task:t1')).toHaveCount(0);
  await page.getByTestId('today-universe-card').click();
  await enterWork(page, 'Events & Catering');
  await shoot(page, 'abteilung');
  await page.evaluate(() => { document.documentElement.setAttribute('data-phase', 'day'); document.querySelector('.os-root')!.setAttribute('data-phase', 'day'); });
  await shoot(page, 'abteilung-tag');
});

test('Tablet hochkant: Auf Arbeitsseiten verdeckt die Leiste nichts', async ({ page }, info) => {
  for (const [width, height] of [[768, 1024], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    for (const place of ['today', 'post', 'universe']) {
      await open(page, 'owner.saimor.xyz', { path: `/os#${place}` });
      const welcome = page.getByTestId('onboarding').getByRole('button', { name: /Überspringen/ });
      if (width === 768 && place === 'today') await welcome.click();
      await expect(welcome).toHaveCount(0);
      const dock = page.getByTestId('os-dock');
      await expect(dock).toBeVisible();
      await expect(place === 'universe' ? page.getByTestId('deck-needs').getByRole('listitem').first() : page.getByTestId(`feature-${place}`)).toBeVisible();
      await page.waitForTimeout(800);
      await page.screenshot({ path: info.outputPath(`tablet-${width}-${place}.png`) });
      if (place !== 'universe') {
        await expect(dock).toHaveAttribute('data-variant', 'pill');
        const free = await page.evaluate(() => {
          const pill = document.querySelector('.cdeck__bar')!.getBoundingClientRect(), page = document.querySelector('.os-shell__content')!.getBoundingClientRect();
          return { under: Math.round(page.bottom - pill.top), left: pill.left, right: innerWidth - pill.right, wide: document.documentElement.scrollWidth - innerWidth, share: page.height / innerHeight };
        });
        expect(free.under).toBeLessThanOrEqual(0);
        expect(Math.min(free.left, free.right)).toBeGreaterThanOrEqual(0);
        expect(free.wide).toBeLessThanOrEqual(0);
        expect(free.share).toBeGreaterThan(0.75);
      } else {
        // Dasselbe Pult wie am Desktop: gefüllt, nichts abgeschnitten, nichts auf der Marke, MÔRA in der Mitte.
        await expect(page.locator('.os-brand')).toBeVisible();
        await expect(page.locator('.ck-brand__phone')).toBeHidden();
        await expect(dock).toHaveAttribute('data-variant', 'deck');
        await expect(page.getByTestId('deck-needs').getByRole('listitem')).toHaveCount(3);
        await expect(page.locator('.cdeck__now .cdeck__next')).toBeVisible();
        // Zwei Freigaben an den Planeten: Das Pult sagt, dass es nur einen Teil zeigt.
        await expect(page.getByTestId('deck-all')).toHaveText('3 von 5 · alle ansehen');
        const deck = await page.evaluate(() => {
          const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
          const list = [...document.querySelectorAll('.cdeck__needs li')].at(-1)!.getBoundingClientRect(), status = box('.cdeck__status'), orb = box('.cdeck__holo'), pill = box('.cdeck__pill'), ask = box('.cdeck__ask');
          const parts = [...document.querySelectorAll('.cdeck__status > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
          const planets = [...document.querySelectorAll('.ck-planet')].map((e) => e.getBoundingClientRect().bottom);
          return { listEnds: Math.min(pill.top, box('.cdeck__needs').bottom + 1) - list.bottom, order: list.top - ask.bottom, orb: Math.abs(orb.x + orb.width / 2 - innerWidth / 2), left: parts[0].left, right: innerWidth - parts.at(-1)!.right,
            gaps: Math.min(...parts.slice(1).map((r, i) => r.left - parts[i].right)), sky: box('.cdeck__face').top - Math.max(...planets), status: status.height };
        });
        expect(deck.listEnds).toBeGreaterThanOrEqual(0);
        expect(deck.order).toBeGreaterThan(0);
        expect(deck.orb).toBeLessThan(24);
        expect(Math.min(deck.left, deck.right)).toBeGreaterThanOrEqual(0);
        expect(deck.gaps).toBeGreaterThanOrEqual(0);
        expect(deck.sky).toBeGreaterThan(-24);
      }
    }
  }
});

test('Nachtwache antwortet aus den Daten, und die Karte öffnet sich, wo man gerade ist', async ({ page }) => {
  await page.setViewportSize({ width: 1530, height: 800 });
  await open(page, 'demo.saimor.xyz', { demoUser: true, alarm: true });
  await skipTour(page);
  const night = page.getByTestId('nightwatch-visit'), says = page.getByTestId('nightwatch-says'), sheet = page.getByTestId('thing-sheet');
  const phase = (p: string) => page.evaluate((x) => { document.documentElement.setAttribute('data-phase', x); document.querySelector('.os-root')!.setAttribute('data-phase', x); }, p);
  await expect(night).toHaveCount(0);
  await page.getByTestId('deck-owl').click();
  await expect(says).toContainText('Kühlung Backstube');
  await shoot(page, 'nachtwache-nacht-frage');
  await night.getByRole('button', { name: 'Was liegt noch?' }).click();
  await expect(says).toContainText('liegen noch');
  await expect(says.getByRole('listitem').first()).toBeVisible();
  for (const p of ['day', 'night']) {
    await phase(p);
    for (const [w, h] of [[1530, 800], [1280, 720], [900, 1000]]) {
      await page.setViewportSize({ width: w, height: h });
      const box = (await night.boundingBox())!;
      expect([w, box.x >= 0, box.y >= 50, box.x + box.width <= w, box.y + box.height <= h]).toEqual([w, true, true, true, true]);
      await shoot(page, `nachtwache-${p}-${w}`);
    }
  }
  await page.setViewportSize({ width: 1530, height: 800 });
  await night.getByRole('button', { name: 'Letzte Nacht' }).click();
  await says.getByRole('button', { name: /Kühlung Backstube/ }).click();
  await expect(night).toHaveCount(0);
  await expect(sheet).toContainText('Kühlung Backstube');
  await page.keyboard.press('Escape');

  // Post: die Aufgabe zur Mail liegt daneben, die Mail bleibt offen.
  await page.goto(`${new URL(page.url()).origin}/os#post`);
  await page.reload();
  const mail = page.getByTestId('post-mail-pane');
  await page.getByTestId('post-mail-row').filter({ hasText: 'Catering für 40' }).click();
  await mail.getByTestId('related-here').getByRole('button', { name: /Angebot Studio Nordbahnhof/ }).click();
  await expect(sheet).toContainText('Daraus ist diese Aufgabe entstanden');
  await expect(mail).toContainText('Catering für 40 Personen');
  await expect(mail.getByTestId('post-linked-work')).toHaveCount(0); // nicht zweimal dasselbe
  const [a, b] = [(await sheet.boundingBox())!, (await mail.boundingBox())!];
  expect(a.x + a.width <= b.x + 24 || b.x + b.width <= a.x + 24).toBe(true);
  await shoot(page, 'post-gehoert-dazu');
  await page.getByTestId('os-dock').getByRole('button', { name: 'Heute' }).click();
  await expect(sheet).toHaveCount(0);
});

test('Arbeitstag: Aufgabe anlegen, zuweisen und verschieben, Termin eintragen – alles auf einer Fläche und nach dem Neuladen noch da', async ({ page }) => {
  neueTermine = [];
  await page.setViewportSize({ width: 1530, height: 800 });
  await open(page, 'demo.saimor.xyz', { demoUser: true });
  await skipTour(page);
  const today = () => page.getByTestId('os-dock').getByRole('button', { name: 'Heute' }).click();
  await today();
  const board = page.getByTestId('board'), detail = page.getByTestId('thing-detail');
  const morgen = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });

  await board.getByRole('button', { name: 'Neue Aufgabe' }).click();
  await board.getByRole('textbox', { name: 'Neue Aufgabe' }).fill('Menükarten drucken');
  await board.getByLabel('Zielordner').selectOption('f4');
  await board.getByLabel('Zuständig').fill('Jonas');
  await shoot(page, 'arbeitstag-aufgabe');
  await board.getByRole('button', { name: 'Anlegen' }).click();
  await board.getByRole('button', { name: /^Menükarten drucken/ }).click();
  await expect(detail).toContainText('Jonas');

  await detail.getByRole('button', { name: 'Bearbeiten' }).click();
  await detail.getByLabel('Aufgabe', { exact: true }).fill('Menükarten drucken und falten');
  await detail.getByLabel('Fällig').fill(morgen);
  await detail.getByLabel('Zuständig').fill('');
  await shoot(page, 'arbeitstag-bearbeiten');
  await detail.getByRole('button', { name: 'Speichern' }).click();
  await expect(detail.getByRole('heading', { name: 'Menükarten drucken und falten' })).toBeVisible();
  await expect(detail).toContainText('morgen');
  await expect(detail).not.toContainText('Jonas');

  await board.getByRole('button', { name: 'Neuer Termin' }).click();
  await board.getByRole('textbox', { name: 'Neuer Termin' }).fill('Abholung Druckerei');
  await board.getByLabel('Uhrzeit').fill('23:30');
  await shoot(page, 'arbeitstag-termin');
  await board.getByRole('button', { name: 'Eintragen' }).click();
  await expect(board.getByRole('status')).toContainText('Gespeichert: Abholung Druckerei, heute, 23:30 Uhr');
  await expect(board.getByRole('region', { name: 'Der Tag' })).toContainText('Abholung Druckerei');
  await shoot(page, 'arbeitstag-fertig');

  await page.reload();
  await today();
  await expect(board).toContainText('Menükarten drucken und falten');
  await expect(board.getByRole('region', { name: 'Der Tag' })).toContainText('Abholung Druckerei');
});

test('ein nicht bestätigter Termin wird nicht als gespeichert gemeldet, der Entwurf bleibt stehen', async ({ page }) => {
  neueTermine = [];
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, 'demo.saimor.xyz', { demoUser: true, termineAus: true });
  await skipTour(page);
  await page.getByTestId('os-dock').getByRole('button', { name: 'Heute' }).click();
  const board = page.getByTestId('board');
  await board.getByRole('button', { name: 'Neuer Termin' }).click();
  await board.getByRole('textbox', { name: 'Neuer Termin' }).fill('Abholung');
  await board.getByLabel('Uhrzeit').fill('12:00');
  await board.getByRole('button', { name: 'Eintragen' }).click();
  await expect(board.getByText('Der Termin wurde nicht bestätigt.', { exact: false })).toBeVisible();
  await expect(board.getByRole('textbox', { name: 'Neuer Termin' })).toHaveValue('Abholung');
});
