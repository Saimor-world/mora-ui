/* Additional entry points on the packaged preview. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url='http://127.0.0.1:3011/os#universe';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    await phone.goto(url);
    await phone.getByTestId('phone-companion').waitFor({timeout:10000});
    assert.equal(await phone.getByTestId('journal-desk').count(),0);
    console.log('390 phone companion PASS');
    await phone.close();
    const page=await browser.newPage({viewport:{width:1024,height:768},hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(7500);
    const id=s=>page.getByTestId(s);
    try {
      await page.goto(url);await id('open-dept-studio').tap();await id('moon-f-journal').tap();
      await page.getByPlaceholder('Datei finden').fill('Sommer');
      await page.getByText('Dateien im Orbit ansehen',{exact:true}).tap();
      await id('orbit-doc-ship-doc-journal').tap();
      await id('pages-20').tap();await id('journal-scope').fill('Auswahl aus dem Dateiorbit');
      await page.locator('[data-testid=work-back]:visible').tap();
      await id('orbit-doc-ship-doc-journal').waitFor();
      assert.equal(await page.getByPlaceholder('Datei finden').inputValue(),'Sommer');
      await page.locator('[data-testid=work-back]:visible').tap();
      await id('world-planet-close').tap();
      await id('bridge-entry-ship-task-journal').tap();
      await id('journal-desk').waitFor();
      assert.equal(await id('journal-scope').inputValue(),'Auswahl aus dem Dateiorbit');
      assert.equal(await id('journal-price').innerText(),'2.720 €');
      console.log('1024 Studio → Orbit → Angebot → Aufgabe PASS');
    }catch(error){await page.screenshot({path:process.env.SHOTS+'/entry.jpg'});throw error}
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
