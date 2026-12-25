// Run against the local sample build. No actual microphone or remote API.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url='http://127.0.0.1:3011/os#universe';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu','--no-sandbox']});
 try{
  for(const touch of [false,true]){
   const page=await browser.newPage({viewport:touch?{width:1180,height:820}:{width:1440,height:900},hasTouch:touch,reducedMotion:touch?'reduce':'no-preference'});
   page.setDefaultTimeout(7500);
   await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin&&r.request().method()==='GET'?r.continue():r.abort());
   if(touch)await page.addInitScript(()=>{
    window.SpeechRecognition=class {
     processLocally=false;
     abort(){}
     start(){
      if(!this.processLocally)throw Error('Local mode required');
      this.onresult({results:[[{transcript:'Öffne Design und Studio'}]]});
     }
    };
   });
   await page.goto(url);
   const id=x=>page.getByTestId(x),radio=page.locator('.flight-radio input');
   await id('open-dept-studio').waitFor();
   await page.waitForTimeout(900);
   await radio.fill('Öffne Unbekannt');await radio.press('Enter');
   await page.locator('.flight-radio output').waitFor();
   assert.equal(await id('dept-heading').count(),0);
   await radio.fill('');
   if(touch){
    await page.getByLabel('Lokaler Sprechfunk').tap();
   }else{
    await radio.pressSequentially('MÔRA, öffne Design und Studio');
    await radio.press('Enter');
    await page.locator('[data-arriving]').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1550);
    assert.equal(await id('dept-heading').count(),0);
    await radio.press('Enter');
   }
   await id('dept-heading').waitFor();
   assert.equal(await id('dept-heading').textContent(),'Design & Studio');
   await page.close();
   console.log(touch?'Touch, reduced motion and simulated speech OK':'Keyboard, cancellation and flight OK');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
