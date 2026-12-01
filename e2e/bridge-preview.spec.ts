import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1440, height: 900 }, { width: 1180, height: 820 }]) {
  test(`local bridge ${viewport.width}x${viewport.height}: readable wings and honest operational status`, async ({ page }, info) => {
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
    await expect(book).toBeVisible();
    await expect(book).toBeDisabled();
    await expect(book).toContainText('Kein Live-Kontext');
    const bounds = await page.evaluate(() => {
      const elements = [...document.querySelectorAll<HTMLElement>('.cockpit-wing, .cockpit-module, .cockpit-agents')].filter(el => el.offsetParent && el.getBoundingClientRect().width);
      return elements.flatMap(el => {
        const r = el.getBoundingClientRect();
        return r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 ? [el.className] : [];
      });
    });
    await page.screenshot({ path: info.outputPath('bridge.png'), fullPage: false });
    expect(bounds).toEqual([]);
    const clipped = await page.locator('.cockpit-wing button, .cockpit-wing__unavailable').evaluateAll(elements =>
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
    const blocked = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.cockpit-wing button:not(:disabled), .cockpit-module, .cockpit-agent:is(button), .bridge__field-card button, .bridge__ask button, .cockpit-mora-tools button')]
        .filter(el => el.offsetParent && el.getBoundingClientRect().width)
        .flatMap(el => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return hit && el.contains(hit) ? [] : [el.textContent?.trim() || el.className];
        })
    );
    expect(blocked).toEqual([]);
  });
}
