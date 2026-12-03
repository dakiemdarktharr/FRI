const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,webkit}=require('../tests/node_modules/playwright');
const root=path.resolve(__dirname,'public'),output=path.resolve(__dirname,'../test-results/promo-film');
fs.mkdirSync(output,{recursive:true});
function serve(){
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'),name=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(name!==root&&!name.startsWith(root+path.sep)){res.writeHead(403).end();return}
  try{
   const file=fs.statSync(name).isDirectory()?path.join(name,'index.html'):name,size=fs.statSync(file).size;
   const type={'.html':'text/html','.mp4':'video/mp4','.js':'text/javascript'}[path.extname(file)]||'application/octet-stream';
   const range=/bytes=(\d+)-(\d*)/.exec(req.headers.range||'');
   res.setHeader('Content-Type',type);res.setHeader('Accept-Ranges','bytes');
   if(range){const start=Number(range[1]),end=Math.min(Number(range[2]||size-1),size-1);res.writeHead(206,{'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});fs.createReadStream(file,{start,end}).pipe(res)}
   else{res.setHeader('Content-Length',size);fs.createReadStream(file).pipe(res)}
  }catch{res.writeHead(404).end()}
 });
 return new Promise(r=>server.listen(0,'127.0.0.1',()=>r(server)));
}
for(const [name,engine] of Object.entries({chromium,webkit}).filter(([n])=>!process.env.FRI_BROWSER||n===process.env.FRI_BROWSER))test(name+' film enters quietly, follows visibility and keeps one external sound control',{timeout:90000},async t=>{
 const server=await serve();t.after(()=>{server.closeAllConnections();server.close()});
 const browser=await engine.launch();t.after(()=>browser.close());
 // Windows WebKit reports CSS-sized media and cannot snapshot this video surface.
 // Linux CI retains the decoded-size assertions and visual captures.
 const mediaCapture=!(name==='webkit'&&process.platform==='win32');
 const origin=process.env.FRI_WEB_URL||`http://127.0.0.1:${server.address().port}`;
 const p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));if(name==='chromium')await p.route('**/assets/ocean-loop.mp4',r=>r.abort());
 await p.goto(origin+'/#downloads',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.FRI_WEBSITE?.evidence.entered);
 await p.locator('#intro').waitFor({state:'hidden'});
 assert.equal(await p.locator('#demo + #film').count(),1);
 assert.equal(await p.locator('#home .hero-promise').count(),0);
 assert.equal(await p.locator('#film-title').textContent(),'Your chaos has a time slot.');
 assert.deepEqual(await p.locator('#brand-film').evaluate(v=>({paused:v.paused,time:v.currentTime,muted:v.muted,controls:v.controls,inline:v.playsInline,loop:v.loop})),{paused:true,time:0,muted:true,controls:false,inline:true,loop:true});
 const enter=()=>p.locator('#brand-film').evaluate(v=>v.scrollIntoView({block:'center',behavior:'instant'}));
 await enter();await p.waitForFunction(()=>{const v=document.querySelector('#brand-film');return !v.paused&&v.currentTime>.1});
 assert.match(await p.locator('#brand-film').evaluate(v=>v.currentSrc),/\/assets\/fri-film\.mp4$/);
 if(mediaCapture)assert.equal(await p.locator('#brand-film').evaluate(v=>v.videoWidth),1920);
 await p.setViewportSize({width:1440,height:1200});
 await p.locator('#motion-access').evaluate(b=>b.click());
 if(mediaCapture)await p.locator('#film').screenshot({path:path.join(output,name+'-desktop.png')});
 await p.locator('#motion-access').evaluate(b=>b.click());await p.setViewportSize({width:1440,height:1000});
 const button=p.locator('#film-sound');await button.click();await p.waitForFunction(()=>!document.querySelector('#brand-film').muted&&!document.querySelector('#brand-film').paused);
 assert.equal(await button.getAttribute('aria-pressed'),'true');await button.press('Space');await p.waitForFunction(()=>document.querySelector('#brand-film').muted);
 await p.locator('#demo-sound').evaluate(b=>b.click());await button.click();
 assert.equal(await p.locator('#demo-sound').getAttribute('aria-pressed'),'false');
 await p.locator('#demo-sound').evaluate(b=>b.click());await p.waitForFunction(()=>document.querySelector('#brand-film').muted);
 await p.locator('#demo-sound').evaluate(b=>b.click());
 await p.locator('#brand-film').evaluate(v=>{v.currentTime=v.duration-.2});await p.waitForFunction(()=>document.querySelector('#brand-film').currentTime<2);
 await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await p.waitForFunction(()=>document.querySelector('#brand-film').paused);
 const stopped=await p.locator('#brand-film').evaluate(v=>v.currentTime);await p.waitForTimeout(200);assert.equal(await p.locator('#brand-film').evaluate(v=>v.currentTime),stopped);
 await enter();await p.waitForFunction(()=>!document.querySelector('#brand-film').paused);
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
 // A pending native play() can settle after visibilitychange; sync rechecks
 // allowed() in that promise. Wait for the resulting pause, then prove it holds.
 await p.waitForFunction(()=>document.hidden&&document.querySelector('#brand-film').paused,null,{timeout:2000});
 const hiddenTime=await p.locator('#brand-film').evaluate(v=>v.currentTime);
 await p.waitForTimeout(200);assert.equal(await p.locator('#brand-film').evaluate(v=>v.currentTime),hiddenTime);
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});await p.waitForFunction(()=>!document.querySelector('#brand-film').paused);
 await p.emulateMedia({reducedMotion:'reduce'});await p.waitForFunction(()=>document.querySelector('#brand-film').paused);
 await p.locator('#motion-access').evaluate(b=>b.click());await p.waitForFunction(()=>!document.querySelector('#brand-film').paused);
 await p.locator('[data-route=pricing]').first().click();await p.waitForFunction(()=>document.querySelector('#home-page').hidden&&document.querySelector('#brand-film').paused,null,{timeout:2000});
 await p.goBack({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>!document.querySelector('#home-page').hidden);
 for(const width of [320,390,768,1440]){
  await p.setViewportSize({width,height:1000});await enter();
  const [video,control]=await p.evaluate(()=>['#brand-film','#film-sound'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON()));
  assert(Math.abs(video.width/video.height-16/9)<.01);assert(control.y>=video.bottom+10);assert(Math.abs(control.right-video.right)<1);assert(control.height>=44&&control.width>=44);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});mobile.on('pageerror',e=>errors.push(e.message));if(name==='chromium')await mobile.route('**/assets/ocean-loop.mp4',r=>r.abort());
 await mobile.goto(origin+'/#downloads',{waitUntil:'domcontentloaded'});await mobile.waitForFunction(()=>FRI_WEBSITE.evidence.entered);await mobile.locator('#intro').waitFor({state:'hidden'});
 await mobile.locator('#brand-film').evaluate(v=>v.scrollIntoView({block:'center',behavior:'instant'}));await mobile.waitForFunction(()=>{const v=document.querySelector('#brand-film');return !v.paused&&v.currentTime>.1});
 assert.match(await mobile.locator('#brand-film').evaluate(v=>v.currentSrc),/\/assets\/fri-film-mobile\.mp4$/);
 if(mediaCapture)assert.equal(await mobile.locator('#brand-film').evaluate(v=>v.videoWidth),1280);
 await mobile.locator('#film-sound').tap();assert.equal(await mobile.locator('#brand-film').evaluate(v=>v.muted),false);
 if(mediaCapture)await mobile.locator('#film').screenshot({path:path.join(output,name+'-mobile.png')});
 const fallback=await browser.newPage({viewport:{width:1280,height:900}});if(name==='chromium')await fallback.route('**/assets/ocean-loop.mp4',r=>r.abort());
 await fallback.addInitScript(()=>{const play=HTMLMediaElement.prototype.play;let blocked=false;HTMLMediaElement.prototype.play=function(){if(this.id==='brand-film'&&!blocked){blocked=true;return Promise.reject(new DOMException('Policy fixture','NotAllowedError'))}return play.call(this)}});
 await fallback.goto(origin+'/#downloads',{waitUntil:'domcontentloaded'});await fallback.waitForFunction(()=>FRI_WEBSITE.evidence.entered);await fallback.locator('#intro').waitFor({state:'hidden'});
 await fallback.locator('#brand-film').evaluate(v=>v.scrollIntoView({block:'center',behavior:'instant'}));await fallback.waitForFunction(()=>document.querySelector('#film-status').textContent.includes('paused by'));
 await fallback.locator('#film-sound').click();await fallback.waitForFunction(()=>!document.querySelector('#brand-film').paused);
 assert.deepEqual(errors,[]);
 if(!mediaCapture)console.log('NOTE: Windows WebKit checks media state/layout only; decoded dimensions and screenshots run in Linux CI.');
 console.log('PASS',name,'autoplay, native control-free video, sound/keyboard, loop, offscreen/hidden/route pause, reduced motion, four widths, mobile source and policy retry');
});
