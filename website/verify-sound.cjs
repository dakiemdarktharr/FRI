const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),{chromium,webkit}=require('../tests/node_modules/playwright');
for(const [name,engine]of Object.entries({chromium,webkit}))test(name+' demo is silent until opted in and shows the latest comfort scene',{timeout:45000},async t=>{
 const b=await engine.launch();t.after(()=>b.close());const p=await b.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/assets/ocean-loop.mp4',r=>r.abort());await p.goto(process.env.FRI_WEB_URL||pathToFileURL(path.resolve(__dirname,'../FRI-website.html')).href,{waitUntil:'domcontentloaded'});await p.locator('#enter').click();await p.locator('#intro').waitFor({state:'hidden'});
 assert.equal(await p.evaluate(()=>FriSound.enabled),false);await p.locator('#demo-sound').scrollIntoViewIfNeeded();await p.evaluate(()=>{window.heard=[];addEventListener('fri:sound',e=>heard.push(e.detail.cue))});
 await p.locator('#demo-sound').click();assert.equal(await p.locator('#demo-sound').getAttribute('aria-pressed'),'true');const supported=await p.evaluate(()=>!!(window.AudioContext||window.webkitAudioContext));assert.equal((await p.evaluate(()=>heard)).includes('click'),supported);
 await p.evaluate(()=>document.getElementById('motion-access').click());await p.waitForTimeout(6500);if(supported)assert((await p.evaluate(()=>heard)).includes('success'),'completion auditions real sound palette');
 await p.locator('#demo-sound').click();assert.equal(await p.evaluate(()=>FriSound.enabled),false);
 await p.evaluate(()=>FRI_WEBSITE.review.seek(15,{media:false}));assert.match(await p.locator('.demo-form').textContent(),/Sound effects/);
 for(const width of [1280,390]){await p.setViewportSize({width,height:900});await p.locator('#demo').scrollIntoViewIfNeeded();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);if(name==='chromium')await p.locator('#demo').screenshot({path:'test-results/sound-demo-'+width+'.png'});}
 assert.deepEqual(errors,[]);
});
