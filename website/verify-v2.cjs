const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit}=require('../tests/node_modules/playwright');
const AxeBuilder=require('../tests/node_modules/@axe-core/playwright').default;
const output=path.resolve('test-results/website-v2'),url=process.env.FRI_WEB_URL||require('node:url').pathToFileURL(path.resolve(__dirname,'../FRI-website.html')).href;
const results=[];
async function check(name,fn){await fn();results.push(name);console.log('PASS '+name)}
(async()=>{await fs.mkdir(output,{recursive:true});for(const [engine,type] of [['chromium',chromium],['webkit',webkit]].filter(([name])=>!process.env.FRI_BROWSER||process.env.FRI_BROWSER===name)){
 const browser=await type.launch({headless:true});try{
 const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Media streams must not delay navigation readiness; the next assertion waits for actual UI.
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});await page.locator('#quiet').waitFor({state:'visible',timeout:20000});
 await check(engine+' intro sequence and XP choice',async()=>{const e=await page.evaluate(()=>FRI_WEBSITE.evidence.events);assert.deepEqual(e.map(x=>x.name),['loading','black','notification','popup','calendar','spam-start','spam-end','question']);const duration=e.find(x=>x.name==='spam-end').time-e.find(x=>x.name==='spam-start').time;assert.ok(duration>=1280&&duration<1700);assert.equal(await page.locator('#quiet button').count(),1);assert.equal(await page.locator('.xp-title').count(),1);await page.screenshot({path:path.join(output,engine+'-xp.png')})});
 await page.locator('#enter').click();await page.locator('#intro').waitFor({state:'hidden'});
 await page.evaluate(()=>FRI_WEBSITE.review.seek(0));
 await check(engine+' one full demo crosses fold',async()=>{assert.equal(await page.locator('.app-window').count(),1);const r=await page.locator('#live-app').boundingBox();assert.ok(r.y<1000&&r.y+r.height>1000);assert.equal(await page.locator('.sea-control,#pause-demo,#replay-demo,.scroll-down,.chapter-controls,.footer-bottom').count(),0);await page.screenshot({path:path.join(output,engine+'-hero.png')})});
 await check(engine+' compact download chooser and published platform builds',async()=>{
  assert.equal(await page.locator('#downloads a').count(),1);
  const version=require('../desktop/package.json').version;
  const windowsURL=`https://github.com/dakiemdarktharr/FRI/releases/download/v${version}-day-preview/FRI-${version}-win-x64.exe`;
  const platform=await page.evaluate(()=>navigator.userAgentData?.platform||navigator.platform);
  const primaryURL=/Mac/i.test(platform)?'https://github.com/dakiemdarktharr/FRI/releases/download/v0.13.1-day-preview/FRI-0.13.1-mac-universal-local.zip':/Linux/i.test(platform)?'/app/':windowsURL;
  assert.equal(await page.locator('#primary-download').getAttribute('href'),primaryURL);
  await page.locator('#platform-picker').click();
  assert.match(await page.locator('#dialog-content').textContent(),/Windows x64.*macOS preview.*Linux/s);
  assert.equal(await page.locator('#dialog-content a').first().getAttribute('href'),windowsURL);
  assert.equal(await page.locator('#dialog-content a').filter({hasText:'Linux'}).getAttribute('href'),'/app/');
  await page.locator('#mac-download').click();
  assert.equal(await page.locator('#dialog-content a').count(),2);
  assert.equal(await page.locator('#dialog-content a[href$=".zip"]').count(),1);
  assert.equal(await page.locator('#dialog-content a[href$=".dmg"]').count(),1);
  assert.equal(await page.locator('#dialog-content .download-detail').count(),0);
  const readiness=await page.locator('#dialog-content').textContent();
  assert.match(readiness,/Mac universal.*0\.13\.1 preview.*ad-hoc/i);
  assert.match(readiness,/Earlier Intel desktop.*0\.7\.0/i);
  assert.equal(await page.locator('#dialog-content a').first().getAttribute('href'),'https://github.com/dakiemdarktharr/FRI/releases/download/v0.13.1-day-preview/FRI-0.13.1-mac-universal-local.zip');
  assert.equal(await page.locator('#dialog-content a').last().getAttribute('href'),'https://github.com/dakiemdarktharr/FRI/releases/download/v0.7.0/FRI-0.7.0-mac-x64.dmg');
  await page.keyboard.press('Escape');
 });
 await check(engine+' scramble timing 1300ms hold + 300ms transition',async()=>{for(const [t,text,changing] of [[0,'Fri.',false],[1.29,'Fri.',false],[1.31,'transition',true],[1.59,'transition',true],[1.61,'Make time\nfor your life.',false],[3.21,'[mark]',false],[4.81,'Fri.',false]]){await page.evaluate(t=>FRI_WEBSITE.review.seek(t),t);const s=await page.evaluate(()=>FRI_WEBSITE.evidence.scramble);assert.equal(s.text,text);assert.equal(s.changing,changing)}});
 await check(engine+' demo collects clarifies refreshes and completes',async()=>{await page.evaluate(()=>FRI_WEBSITE.review.seek(2));assert.match(await page.locator('.demo-form').textContent(),/Bring your plans/);await page.evaluate(()=>FRI_WEBSITE.review.seek(6));assert.match(await page.locator('.demo-form').textContent(),/When does it start/);await page.evaluate(()=>FRI_WEBSITE.review.seek(13));assert.equal(await page.locator('.new-task').count(),1);assert.equal(await page.locator('.dark-tile.completed').count(),1);await page.locator('#demo').screenshot({path:path.join(output,engine+'-demo.png')})});
 await check(engine+' pricing route, tilt, back navigation',async()=>{await page.locator('.topbar [data-route="pricing"]').click();await page.waitForFunction(()=>FRI_WEBSITE.evidence.route==='pricing');await page.waitForTimeout(600);assert.equal(await page.locator('.plan-card').count(),2);assert.match(await page.locator('.premium-plan').textContent(),/Coming soon/);assert.equal(await page.locator('.premium-plan button').count(),0);const r=await page.locator('.free-plan').boundingBox();await page.mouse.move(r.x+25,r.y+25);assert.match(await page.locator('.free-plan').getAttribute('style'),/rotateX/);await page.screenshot({path:path.join(output,engine+'-pricing.png')});await page.goBack({waitUntil:"domcontentloaded"});await page.waitForFunction(()=>FRI_WEBSITE.evidence.route==='home')});
 await check(engine+' moving footer obscures no copy',async()=>{await page.locator('#footer').scrollIntoViewIfNeeded();await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));await page.evaluate(()=>FRI_WEBSITE.review.seek(5,{media:false}));assert.ok(await page.locator('.gallery-tile.muted').count()>0);const a=await page.locator('.gallery-tile').first().getAttribute('style');await page.evaluate(()=>FRI_WEBSITE.review.seek(7,{media:false}));assert.notEqual(await page.locator('.gallery-tile').first().getAttribute('style'),a);await page.screenshot({path:path.join(output,engine+'-footer.png')})});
 await check(engine+' mobile overflow and dialogs',async()=>{await page.setViewportSize({width:390,height:844});await page.evaluate(()=>scrollTo(0,0));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.locator('#platform-picker').click();await page.locator('#mac-download').click();await page.keyboard.press('Escape');assert.equal(await page.locator('#info-dialog').isVisible(),false);await page.screenshot({path:path.join(output,engine+'-mobile.png')})});
 if(engine==='chromium'){
  const a11y=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();await fs.writeFile(path.join(output,'accessibility.json'),JSON.stringify(a11y.violations,null,2));console.log('AXE',a11y.violations.map(x=>x.id));assert.deepEqual(a11y.violations.map(x=>x.id),[]);
  if(!process.env.FRI_SKIP_FRAMES){await page.setViewportSize({width:960,height:640});await page.evaluate(()=>scrollTo(0,0));await fs.mkdir(path.join(output,'frames'),{recursive:true});
  await check('276 consecutive halftone frames at 30fps',async()=>{for(let i=0;i<276;i++){const png=await page.evaluate(async t=>{await FRI_WEBSITE.review.seek(t);return document.querySelector('#sea').toDataURL()},(i+.5)/30);await fs.writeFile(path.join(output,'frames',String(i).padStart(4,'0')+'.png'),Buffer.from(png.split(',')[1],'base64'))}assert.equal(await page.evaluate(()=>FRI_WEBSITE.evidence.ocean),'video-halftone');assert.equal(await page.evaluate(()=>FRI_WEBSITE.evidence.reviewMediaUnavailable),false);assert.equal(await page.evaluate(()=>FRI_WEBSITE.evidence.reviewSeekTimeouts||0),0)});}
 }
 await check(engine+' no runtime errors',async()=>assert.deepEqual(errors,[]));
 await page.emulateMedia({reducedMotion:'reduce'});const n=await page.evaluate(()=>FRI_WEBSITE.evidence.seaFrames);await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>FRI_WEBSITE.evidence.seaFrames),n);
 }finally{await browser.close()}}
 await fs.writeFile(path.join(output,'results.json'),JSON.stringify({passed:results.length,checks:results},null,2));console.log(results.length+' passed');
})().catch(e=>{console.error(e);process.exitCode=1});
