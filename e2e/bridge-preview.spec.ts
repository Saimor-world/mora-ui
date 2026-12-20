import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1440, height: 900 }, { width: 1180, height: 820 }]) {
  test(`local bridge ${viewport.width}x${viewport.height}: readable controls and honest operational status`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // This is a local synthetic preview, never a production or authenticated test.
    const local = new URL(String(info.project.use.baseURL ?? 'http://localhost:3000'));
    expect(['localhost', '127.0.0.1']).toContain(local.hostname);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === local.origin || url.protocol === 'data:' || url.protocol === 'blob:'
        ? route.continue() : route.abort();
    });
    await page.addInitScript(() => {
      localStorage.setItem('saimor_product_tour_dismissed', '1');
      localStorage.setItem('mora.onboarding.done', '1');
    });
    await page.goto('/os#home');
    await expect(page.getByTestId('os-preview-banner')).toBeVisible();
    const bridge = page.getByTestId('os-dock');
    await expect(bridge).toBeVisible();
    const book = page.getByTestId('bridge-operational-book');
    await expect(book).toHaveCount(0);
    await expect(page.getByTestId('os-preview-banner')).toContainText('keine echten Daten');
    await expect(page.getByTestId('bridge-post')).toBeVisible();
    await expect(page.getByTestId('bridge-today')).toBeVisible();
    const bounds = await page.evaluate(() => {
      const elements = [...document.querySelectorAll<HTMLElement>('.cockpit-wing, .cockpit-module, .cockpit-agents')].filter(el => el.offsetParent && el.getBoundingClientRect().width);
      return elements.flatMap(el => {
        const r = el.getBoundingClientRect();
        return r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 ? [el.className] : [];
      });
    });
    await page.screenshot({ path: info.outputPath('bridge.png'), fullPage: false });
    expect(bounds).toEqual([]);
    // Badges intentionally extend beyond the circular icon. Check the text within each badge.
    const clipped = await page.locator('.bridge__pill .bridge__badge, .bridge__curve-control').evaluateAll(elements =>
      elements.filter(el => (el as HTMLElement).offsetParent).flatMap(el => {
        const node = el as HTMLElement;
        return node.scrollWidth > node.clientWidth + 2 ? [node.textContent?.trim()] : [];
      })
    );
    expect(clipped).toEqual([]);
    // Adjacent console surfaces must not obscure each other or the footer.
    const conflicts = await page.evaluate(() => {
      const blocks = [...document.querySelectorAll<HTMLElement>('.cockpit-wing, .cockpit-module, .bridge__heart > .bridge__field, .cockpit-agents, .bridge__status, .bridge__pill')]
        .filter(el => el.offsetParent && el.getBoundingClientRect().width);
      return blocks.flatMap((el, i) => blocks.slice(i + 1).flatMap(other => {
        const a = el.getBoundingClientRect(), b = other.getBoundingClientRect();
        const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return width > 3 && height > 3 ? [el.className + ' / ' + other.className] : [];
      }));
    });
    expect(conflicts).toEqual([]);
    await expect(bridge.locator('.bridge__duplicate-control').first()).toBeHidden();
    // Hit testing catches transparent layers and partially obscured controls.
    // Each queue scrolls independently. Exercise Playwright's hit test after scrolling.
    const controls = page.locator('.bridge__pill button:visible:enabled, .cockpit-module button:visible:enabled, button.cockpit-agent:visible:enabled, .bridge__field-card button:visible:enabled, .bridge__ask button:visible:enabled, .cockpit-mora-tools button:visible:enabled');
    expect(await controls.count()).toBeGreaterThan(0);
    for (const control of await controls.all()) {
      await control.click({ trial: true, timeout: 5000 });
    }

  });
}


for (const viewport of [{ width: 1440, height: 900 }, { width: 1180, height: 820 }]) {
  test(`Morgenrot local journey ${viewport.width}x${viewport.height}: bridge, departments, task continuity and scope isolation`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const local = new URL(String(info.project.use.baseURL ?? 'http://localhost:3000'));
    expect(['localhost', '127.0.0.1']).toContain(local.hostname);
    const errors: string[] = [];
    const taskWrites: string[] = [];
    const operationalWrites: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== 'GET' && /\/v3\/operational(?:\/|$)/.test(url.pathname)) {
        operationalWrites.push(url.pathname);
        return route.abort();
      }
      if (request.method() !== 'GET' && /\/v3\/tasks(?:\/|$)/.test(url.pathname)) {
        taskWrites.push(url.pathname);
        return route.abort();
      }
      return url.origin === local.origin || url.protocol === 'data:' || url.protocol === 'blob:'
        ? route.continue() : route.abort();
    });
    await page.addInitScript(() => {
      localStorage.setItem('saimor_product_tour_dismissed', '1');
      localStorage.setItem('mora.onboarding.done', '1');
    });
    await page.goto('/os#home');
    await expect(page.getByTestId('os-preview-banner')).toBeVisible();
    // Boot resets persisted demo selections. Select the local café as a person would.
    const cafe = page.getByTestId('home-scope-cafe');
    await expect(page.getByTestId('home-scope-hq')).toHaveAttribute('aria-pressed', 'true');
    await expect(cafe).toBeVisible();
    const peek = page.locator('[data-testid^="bridge-peek-"]').first();
    await peek.click();
    const draft = page.getByRole('textbox', { name: 'Antwortentwurf' });
    await draft.fill('Nur im HQ');

    await cafe.click();
    await expect(cafe).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('bridge-reader')).toHaveCount(0);
    await expect(page.locator('textarea').filter({ hasText: 'Nur im HQ' })).toHaveCount(0);
    await expect(page.getByTestId('demo-banner')).toBeVisible();
    await expect(page.getByTestId('open-d-service')).toBeVisible();
    const bridgeTask = page.getByTestId('bridge-entry-demo-t2');
    await expect(bridgeTask).toContainText(/Kanzlei Weber/);
    await page.getByTestId('open-d-service').click();
    await page.getByTestId('dept-room-enter').click();
    // The department offers its primary room on the deck.
    await expect(page.getByTestId('universe-unified')).toBeVisible();
    const room = page.getByTestId('werkstatt');
    await expect(room).toHaveAttribute('data-landed', '1');
    await expect(room).toHaveAttribute('data-dept', 'd-service');
    await expect(room.getByTestId('wk-room-sign')).toContainText('Service');
    // The full bridge belongs outside the room; navigation and MÔRA stay available.
    await expect(page.getByTestId('bridge-post')).toBeHidden();
    await expect(page.locator('.cockpit-module--today')).toBeHidden();
    await expect(page.locator('.bridge__pill')).toBeVisible();
    await expect(page.getByTestId('wk-dock-mora')).toBeVisible();
    const roomImage = room.getByTestId('wk-room').locator('.wk-stage__img');
    await expect.poll(() => roomImage.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await roomImage.evaluate((el: HTMLImageElement) => el.decode());
    await page.evaluate(() => document.fonts.ready);

    await page.screenshot({ path: info.outputPath('service-room.png'), fullPage: false });
    const action = page.getByTestId('wk-dock-weiterarbeiten');
    await expect(action).toContainText('Kanzlei Weber');
    await action.click();
    const sheet = page.getByTestId('wk-task-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('wk-task-title')).toHaveValue(/Kanzlei Weber/);
    await page.screenshot({ path: info.outputPath('service-task.png'), fullPage: false });
    const done = sheet.getByTestId('wk-task-done');
    await expect(done).toHaveAttribute('aria-pressed', 'false');
    await done.click();
    await expect(done).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('wk-dock-back').click();
    await expect(room).toHaveAttribute('data-place', 'room');
    await expect(room.getByTestId('wk-card-demo-t2')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('service-room-after.png'), fullPage: false });
    await page.getByTestId('wk-dock-back').click();
    await expect(room).toHaveCount(0);
    // The department remains open after exiting; it must not re-enter itself.
    await expect(page.getByTestId('dept-room-enter')).toBeVisible();
    await page.getByTestId('world-planet-close').click();
    await expect(page.getByTestId('open-d-service')).toBeVisible();
    await expect(bridgeTask).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('bridge-after-task.png'), fullPage: false });

    // A second department remains independent: the service completion cannot
    // remove the kitchen's work. Move through HQ and back without losing state.
    const kitchenTask = page.getByTestId('bridge-entry-demo-t1');
    await expect(kitchenTask).toContainText(/Zimtschnecken/);
    await page.getByTestId('home-scope-hq').click();
    await expect(page.getByTestId('home-scope-hq')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('open-d-service')).toHaveCount(0);
    await expect(kitchenTask).toHaveCount(0);
    await expect(page.getByTestId('bridge-reader')).toHaveCount(0);
    await peek.click();
    await expect(draft).toHaveValue('');
    await page.getByTestId('peek-close').click();
    await expect(page.getByTestId('demo-banner')).toHaveCount(0);
    await cafe.click();
    await expect(page.getByTestId('open-d-service')).toBeVisible();
    await expect(bridgeTask).toHaveCount(0);
    await expect(kitchenTask).toBeVisible();

    // Complete from the bridge this time; the kitchen board must reflect it.

    const kitchenDone = page.getByTestId('bridge-done-demo-t1');
    await expect(kitchenDone).toBeVisible();
    await kitchenDone.click();
    await expect(kitchenTask).toHaveCount(0);
    await page.getByTestId('open-d-kueche').click();
    await page.getByTestId('dept-room-enter').click();
    await expect(room).toHaveAttribute('data-landed', '1');
    await expect(room).toHaveAttribute('data-dept', 'd-kueche');
    await expect(room.getByTestId('wk-card-demo-t1')).toHaveCount(0);
    await expect(room.getByTestId('wk-card-demo-t-k2')).toBeVisible();
    const kitchenImage = room.getByTestId('wk-room').locator('.wk-stage__img');
    await expect.poll(() => kitchenImage.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await kitchenImage.evaluate((el: HTMLImageElement) => el.decode());
    await page.screenshot({ path: info.outputPath('kitchen-after-bridge-task.png'), fullPage: false });
    await page.getByTestId('wk-dock-back').click();
    await expect(room).toHaveCount(0);
    await page.getByTestId('world-planet-close').click();
    await expect(page.getByTestId('open-d-service')).toBeVisible();
    await expect(kitchenTask).toHaveCount(0);
    await expect(bridgeTask).toHaveCount(0);
    await expect(page.getByTestId('bridge-post')).toBeVisible();
    await expect(page.getByTestId('bridge-today')).toBeVisible();
    await page.screenshot({ path: info.outputPath('bridge-after-two-departments.png'), fullPage: false });

    // The scenario is a causal process, not four unrelated checkboxes.
    const openStation = async (id: string) => {
      await page.getByTestId(`open-${id}`).click();
      await page.getByTestId('dept-room-enter').click();
      await expect(room).toHaveAttribute('data-landed', '1');
      await expect(room).toHaveAttribute('data-dept', id);
      await page.getByTestId('wk-dock-station').click();
      await expect(page.getByTestId('wk-weber-e2e-bar')).toBeVisible();
      await expect(page.getByTestId('wk-dock-core-cafe')).toHaveCount(0);
      await expect(page.getByTestId('wk-scope-truth-badge')).toContainText('Simulation');
    };
    const returnToBridge = async () => {
      await page.getByTestId('wk-dock-back').click();
      await expect(room).toHaveAttribute('data-place', 'room');
      await page.getByTestId('wk-dock-back').click();
      await expect(room).toHaveCount(0);
      await page.getByTestId('world-planet-close').click();
      await expect(page.getByTestId('open-d-service')).toBeVisible();
    };
    const step = page.getByTestId('wk-weber-step-cta');
    await openStation('d-verw');
    await expect(step).toBeDisabled();
    await expect(page.getByTestId('wk-verwaltung-close-till-btn')).toBeDisabled();
    await expect(page.getByTestId('wk-verwaltung-live-till')).toContainText('1842,00 €');
    await returnToBridge();
    await openStation('d-kueche');
    await expect(step).toBeDisabled();
    await returnToBridge();
    await openStation('d-service');
    await expect(step).toBeEnabled();
    await step.click();
    await expect(page.getByTestId('wk-weber-state-1')).toContainText('✓');
    await expect(page.getByTestId('wk-floor-pay-t46')).toBeDisabled();
    await returnToBridge();
    await openStation('d-kueche');
    await expect(step).toBeEnabled();
    await step.click();
    await expect(page.getByTestId('wk-weber-state-2')).toContainText('✓');
    await returnToBridge();
    await openStation('d-theke');
    await expect(step).toBeEnabled();
    await step.click();
    await expect(page.getByTestId('wk-weber-state-3')).toContainText('✓');
    await returnToBridge();
    await openStation('d-verw');
    await expect(step).toBeEnabled();
    await step.click();
    await expect(page.getByTestId('wk-weber-state-4')).toContainText('✓');
    await step.click();
    await expect(page.getByTestId('wk-verwaltung-live-till')).toContainText('1984,00 €');
    await page.screenshot({ path: info.outputPath('weber-settlement.png'), fullPage: false });
    await returnToBridge();
    await page.getByTestId('open-d-service').click();
    await page.getByTestId('dept-room-enter').click();
    await expect(room).toHaveAttribute('data-landed', '1');
    await expect(page.getByTestId('wk-mora-reorder-btn')).toBeVisible();
    await page.screenshot({ path: info.outputPath('weber-follow-up.png'), fullPage: false });
    expect(taskWrites).toEqual([]);
    expect(operationalWrites).toEqual([]);
    expect(errors).toEqual([]);
  });
}
