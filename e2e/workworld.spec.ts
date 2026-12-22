import { test, expect } from '@playwright/test';

for (const width of [1440,390]) {
  test('Arbeitswelt · vom eigenen Satz zum Arbeitsort · '+width, async ({page, baseURL})=>{
    test.skip(!baseURL || !['localhost','127.0.0.1'].includes(new URL(baseURL).hostname),'Nur lokale Vorschau');
    test.setTimeout(150000);
    await page.setViewportSize({width,height:width>600?900:844});
    await page.route('**/*',route=>{
      const url = new URL(route.request().url());
      return url.origin===new URL(baseURL!).origin && !url.pathname.startsWith('/api/')
        ? route.continue() : route.abort();
    });
    const errors: string[]=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto('/os?ansicht=arbeitswelt');
    const d=page.getByTestId('workworld');
    await expect(d).toBeVisible({timeout:40000});
    const click=(name:string)=>d.getByRole('button',{name,exact:true}).click();
    await d.getByRole('textbox').fill('Ich bin Bäcker. Frühstück für 52 Gäste vorbereiten');
    await click('Ich führe ein Team');
    await click('Aufgabe prüfen');
    await expect(d.getByLabel('Aufgabe',{exact:true})).toHaveValue('Frühstück für 52 Gäste vorbereiten');
    await expect(d.getByRole('combobox',{name:'Betrieb',exact:true})).toHaveValue('Bäckerei');
    await click('Lokal anlegen');
    await expect(d.getByRole('heading',{level:2})).toHaveText('Frühstück für 52 Gäste vorbereiten');
    await expect(d).not.toContainText('Quartalsplanung');
    await expect.poll(()=>d.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
    if(process.env.WORLD_SHOTS) {
      await page.evaluate(()=>document.fonts.ready);
      await d.evaluate(async node=>{const img=new Image();img.src=getComputedStyle(node).backgroundImage.split('"')[1];await img.decode();node.scrollTop=0;});
      await page.screenshot({path:process.env.WORLD_SHOTS+'/Arbeitswelt-'+width+'.png'});
    }
    // Nichts liegt übereinander, und die Aufgabe ist ohne Scrollen erreichbar.
    const card=(await d.locator('main').boundingBox())!, places=(await d.getByRole('navigation').boundingBox())!;
    expect(card.x+card.width<=places.x || card.y+card.height<=places.y+1).toBe(true);
    const tick=(await d.getByRole('button',{name:'Abhaken',exact:true}).boundingBox())!;
    expect(tick.y+tick.height).toBeLessThan(width>600?900:844);
    const nav=d.getByRole('navigation');
    await nav.getByText('Kühlraum').click();
    await expect(d.getByRole('heading',{level:2})).toHaveCount(0);
    await nav.getByText('Backstube').click();
    await click('Abhaken');
    await click('Erledigt · 1');
    await click('Wieder öffnen');
    await click('Offen · 1');
    await expect(d.getByRole('heading',{level:2})).toHaveText('Frühstück für 52 Gäste vorbereiten');
    await click('Betrieb ändern');
    await click('Tischlerei');
    await click('Arbeitswelt öffnen');
    await expect(d).not.toContainText('Frühstück für 52 Gäste');
    await expect(nav.getByText('Zeichentisch')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(d).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

