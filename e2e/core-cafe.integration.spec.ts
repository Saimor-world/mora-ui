import { expect, test } from '@playwright/test';

// Opt-in only. Never run this write test against a deployed host or a real company.
const enabled = process.env.SAIMOR_E2E_CORE_CAFE === '1';
const stages = [
  { key: 'service', action: 'confirm_intake', label: 'Reservierung bestätigen', step: 'service_confirmed' },
  { key: 'kueche', action: 'bake_order', label: 'Produktion übergeben', step: 'backstube_baked' },
  { key: 'theke', action: 'prepare_pickup', label: 'Bedienung bestätigen', step: 'theke_ready' },
  { key: 'verwaltung', action: 'settle_invoice', label: 'Demo-Rechnung 142 € verbuchen', step: 'verwaltung_settled' },
] as const;
const isLoopback = (url: URL) => url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);

test('authenticated browser and real local CORE: four persisted café handovers', async ({ browser }, info) => {
  test.skip(!enabled, 'Explicit opt-in required; see docs/qa/core-cafe-integration.md');
  test.setTimeout(180_000);
  // Bound individual operations so a stalled request cannot hide the failing phase.
  const base = new URL(process.env.BASE_URL || 'http://localhost:3000');
  const core = new URL(process.env.SAIMOR_E2E_CORE_URL || 'http://127.0.0.1:8081');
  expect(isLoopback(base) && isLoopback(core), 'Only loopback targets allowed').toBe(true);
  const companyId = process.env.SAIMOR_E2E_DEMO_COMPANY_ID || '';
  const companyName = process.env.SAIMOR_E2E_DEMO_COMPANY_NAME || '';
  const auth = process.env.SAIMOR_E2E_STORAGE_STATE;
  expect(companyId).toMatch(/^e2e-cafe-[a-zA-Z0-9-]+$/);
  expect(companyName).toMatch(/^E2E Café /);
  expect(auth, 'Local test owner storageState file required').toBeTruthy();
  const dept = JSON.parse(process.env.SAIMOR_E2E_CAFE_DEPARTMENTS || '{}') as Record<string, string>;
  for (const stage of stages) expect(dept[stage.key]).toMatch(/^e2e-cafe-[a-zA-Z0-9-]+$/);
  expect(new Set(stages.map(s => dept[s.key])).size).toBe(4);

  const context = await browser.newContext({ baseURL: base.origin, storageState: auth, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  let phase = 'session';
  const browserReads: string[] = [];
  let page: import('@playwright/test').Page | undefined;
  try {
    const cookies = await context.cookies(base.origin);
    const token = cookies.find(c => c.name === 'mora_auth_token' || c.name === 'mora_session')?.value;
    expect(Boolean(token && token !== 'local_demo_fallback'), 'A real local test session cookie is required').toBe(true);
    const statePath = '/v3/operational/state?company_id=' + encodeURIComponent(companyId);
    const read = async () => {
      const result = await context.request.get('/api/core' + statePath, { timeout: 15_000 });
      expect(result.ok()).toBe(true);
      const envelope = await result.json();
      expect(envelope.meta).toMatchObject({ api_version: 'v3', truth_contract: 'authoritative_core_operational' });
      expect(envelope.data).toMatchObject({ company_id: companyId, company_name: companyName, is_demo: true });
      return envelope.data;
    };
    // Verify that the exact disposable company is present in the specified local CORE,
    // not merely behind an accidentally misconfigured proxy.
    phase = 'direct and proxied CORE state';
    const direct = await context.request.get(core.origin + statePath, { headers: { Authorization: 'Bearer ' + token }, timeout: 15_000 });
    expect(direct.ok()).toBe(true);
    const directData = (await direct.json()).data;
    const initial = await read();
    expect(directData).toEqual(initial);
    expect(initial.processes).toEqual([]);
    expect(initial.events).toEqual([]);
    expect(initial.ledger_entries).toEqual([]);
    expect(initial.base_till_cents).toBe(184200);

    phase = 'proxied authentication and company list';
    const profileReply = await context.request.get('/api/core/v3/auth/session', { timeout: 15_000, maxRedirects: 0 });
    expect(profileReply.status()).toBe(200);
    const profile = await profileReply.json();
    expect(profile.tenant_id).toBe('tenant-saimor-hq');
    expect(profile.role).toBe('owner');
    expect(profile.active_company_id).toMatch(/^e2e-cafe-hq-/);
    const companyReply = await context.request.get('/api/core/v3/companies?include_demo=true', { timeout: 15_000, maxRedirects: 0 });
    expect(companyReply.status()).toBe(200);
    const companyList = await companyReply.json();
    expect(companyList.data.some((entry: { id: string; is_demo: boolean }) => entry.id === companyId && entry.is_demo)).toBe(true);
    // Distinguish an inaccessible/empty CORE tree from a rendering failure.
    phase = 'proxied disposable department tree';
    const treeReply = await context.request.get('/api/core/v3/tree?company_id=' + encodeURIComponent(companyId), { timeout: 15_000, maxRedirects: 0 });
    expect(treeReply.status(), 'Disposable company tree HTTP status').toBe(200);
    const tree = await treeReply.json();
    expect(tree.meta?.api_version).toBe('v3');
    const treeIds = new Set((tree.data?.departments ?? []).map((entry: { id: string }) => entry.id));
    for (const stage of stages) {
      expect(treeIds.has(dept[stage.key]), 'CORE tree contains fixture department: ' + stage.key).toBe(true);
    }
    phase = 'browser navigation';
    const browserPage = await context.newPage();
    page = browserPage;
    browserPage.on('response', response => {
      const url = new URL(response.url());
      if (url.origin === base.origin && /^\/api\/core\/v3\/(auth\/session|auth\/me|companies|tree)$/.test(url.pathname)) {
        browserReads.push(url.pathname + ' ' + response.status());
      }
    });
    browserPage.on('pageerror', error => {
      // Only error class, never messages that might contain credentials or request data.
      browserReads.push('pageerror ' + error.name);
    });
    browserPage.setDefaultTimeout(15_000);
    browserPage.setDefaultNavigationTimeout(30_000);
    const writes: string[] = [];
    await browserPage.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== base.origin && !['data:', 'blob:'].includes(url.protocol)) return route.abort();
      if (req.method() !== 'GET' && url.pathname.includes('/v3/operational/')) {
        const payload = req.postDataJSON();
        if (payload?.company_id !== companyId || !/\/v3\/operational\/processes(?:\/[^/]+\/transition)?$/.test(url.pathname)) {
          writes.push('BLOCKED:' + url.pathname);
          return route.abort();
        }
        writes.push(payload.action || 'ensure');
      }
      return route.continue();
    });
    browserPage.on('dialog', dialog => dialog.accept());
    await browserPage.addInitScript(() => {
      localStorage.setItem('saimor_product_tour_dismissed', '1');
      localStorage.setItem('mora.onboarding.done', '1');
    });
    await browserPage.goto('/os#home');
    await expect(browserPage).toHaveURL(/\/os(?:[?#]|$)/);
    await expect(browserPage.getByTestId('os-shell')).toBeVisible();
    await expect(browserPage.getByTestId('os-preview-banner')).toHaveCount(0);
    const selectDemo = async () => {
      await browserPage.getByTestId('demo-switch').getByRole('button').first().click();
      const choice = browserPage.getByRole('menuitemradio').filter({ hasText: companyName });
      await expect(choice).toHaveCount(1);
      await choice.click();
      await expect(browserPage.getByTestId('demo-banner')).toContainText(companyName);
    };
    phase = 'select disposable company';
    await selectDemo();
    const room = browserPage.getByTestId('werkstatt');
    for (const [i, stage] of stages.entries()) {
      phase = 'enter station ' + stage.key;
      await browserPage.getByTestId('open-' + dept[stage.key]).click();
      await expect(room).toHaveAttribute('data-landed', '1');
      await expect(room).toHaveAttribute('data-dept', dept[stage.key]);
      phase = 'open CORE book ' + stage.key;
      await browserPage.getByTestId('wk-dock-core-cafe').click();
      const book = browserPage.getByTestId('wk-core-cafe');
      await expect(book).toBeVisible();
      phase = 'persist transition ' + stage.key;
      if (i === 0) {
        await book.getByRole('button', { name: 'Demo-Vorgang anlegen' }).click();
        await expect(book).toContainText('CORE-Version 1');
      }
      await book.getByRole('button', { name: stage.label, exact: true }).click();
      await expect(book).toContainText('CORE-Version ' + (i + 2));
      await expect(book.getByRole('button', { name: stage.label, exact: true })).toHaveCount(0);
      phase = 'verify persisted state ' + stage.key;
      const saved = await read();
      expect(saved.processes).toHaveLength(1);
      expect(saved.processes[0]).toMatchObject({ current_step: stage.step, version: i + 2 });
      expect(saved.events).toHaveLength(i + 1);
      expect(saved.events.find((event: { action: string }) => event.action === stage.action)).toMatchObject({ payload: { department_id: dept[stage.key] } });
      await browserPage.screenshot({ path: info.outputPath(stage.key + '-core.png') });
      phase = 'return from station ' + stage.key;
      await book.getByRole('button', { name: 'Schließen' }).click();
      await browserPage.getByTestId('wk-dock-back').click();
      await expect(room).toHaveCount(0);
      await browserPage.getByTestId('world-planet-close').click();
    }
    phase = 'reload and final reconciliation';
    await browserPage.reload();
    await selectDemo();
    const final = await read();
    expect(final).toMatchObject({ total_till_cents: 198400, booked_revenue_cents: 14200, receipts_count: 1 });
    expect(final.events).toHaveLength(4);
    expect(final.ledger_entries).toHaveLength(1);
    expect(final.ledger_entries[0]).toMatchObject({ amount_cents: 14200 });
    expect(writes).toEqual(['ensure', ...stages.map(s => s.action)]);
  } catch (error) {
    console.error('Paired café failed at phase:', phase);
    console.error('Browser session/company/tree response statuses:', browserReads.join(', ') || 'none');
    if (page) {
      console.error('Browser route:', new URL(page.url()).pathname);
      console.error('Rendered shell/status/company switch:', await page.getByTestId('os-shell').count(), await page.getByTestId('status-menu').count(), await page.getByTestId('demo-switch').count());
      await page.screenshot({ path: info.outputPath('failure-core.png'), timeout: 5000 }).catch(() => undefined);
    }
    throw error;
  } finally {
    await context.close().catch(() => undefined);
  }
});
