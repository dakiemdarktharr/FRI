const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium,webkit}=require('../tests/node_modules/playwright');
const palette=require('../brand/sounds.cjs');
test('sound palette is short, click-free, deterministic and has headroom',()=>{
 for(const name of Object.keys(palette.cues)){
  const pcm=palette.samples(name),peak=Math.max(...pcm.map(Math.abs));
  assert(pcm.length<=44100*.3);assert(peak>.001&&peak<.06);assert(Math.abs(pcm[0])<1e-6&&Math.abs(pcm.at(-1))<1e-6);
  assert.deepEqual(pcm,palette.samples(name));
 }
});
for(const [name,engine]of Object.entries({chromium,webkit}))test(name+' sound follows input, mute, reload and keyboard without network',{timeout:60000},async t=>{
 const b=await engine.launch();t.after(()=>b.close());const p=await b.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://**/*',r=>r.abort());await p.goto(pathToFileURL(path.resolve(__dirname,'../FRI-liquid-glass.html')).href);await p.waitForFunction(()=>window.FRI_COMMAND);
 const supportsAudio=await p.evaluate(()=>!!(window.AudioContext||window.webkitAudioContext));if(!supportsAudio)t.diagnostic('This Windows WebKit build has no Web Audio; verifying silent fallback and settings.');
 await p.evaluate(()=>{window.heard=[];addEventListener('fri:sound',e=>heard.push(e.detail.cue))});
 assert.equal(await p.evaluate(()=>FriSound.play('notification')),false,'load is silent');
 await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#sound-setting').uncheck();assert.equal(await p.evaluate(()=>FriSound.enabled),false);
 assert.equal(await p.evaluate(()=>FriSound.play('success')),false);
 await p.reload();await p.waitForFunction(()=>window.FRI_COMMAND);assert.equal(await p.evaluate(()=>FriSound.enabled),false,'mute persists');
 await p.evaluate(()=>{window.heard=[];addEventListener('fri:sound',e=>heard.push(e.detail.cue));FRI_COMMAND('settings')});
 await p.locator('#sound-setting').check();assert.equal(await p.evaluate(()=>FriSound.enabled),true);assert.equal((await p.evaluate(()=>heard)).includes('click'),supportsAudio);
 await p.locator('[data-action=close-modal]').last().click();await p.waitForTimeout(350);
 await p.locator('#add-source').hover();await p.waitForTimeout(180);assert.equal((await p.evaluate(()=>heard)).includes('hover'),supportsAudio);
 await p.evaluate(()=>heard=[]);await p.locator('#add-source').focus();await p.keyboard.press('Enter');await p.locator('#source-intake').waitFor();assert.equal((await p.evaluate(()=>heard)).includes('click'),supportsAudio);
 await p.locator('[data-action=close-modal]').click();
 assert.equal(await p.evaluate(()=>FriSound.play('notification',{message:'Plans ready'})),supportsAudio);
 assert.equal(await p.evaluate(()=>FriSound.play('notification',{message:'Plans ready'})),false,'repeated notifications throttled');
 await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#sound-setting').uncheck();await p.screenshot({path:path.resolve(__dirname,'../test-results/sound-settings-'+name+'.png')});
 assert.equal(await p.evaluate(()=>FriSound.play('hover')),false);assert.deepEqual(errors,[]);
});
test('sound engine renders real PCM through Web Audio and releases idle resources',async t=>{
 const b=await chromium.launch();t.after(()=>b.close());const p=await b.newPage();await p.setContent('<button id="on">On</button><button id="disabled" disabled>Disabled</button>');
 await p.addScriptTag({path:path.resolve(__dirname,'../brand/sounds.cjs')});
 await p.evaluate(()=>{window.created=0;window.audioClosed=0;window.output=[];const Real=AudioContext;window.AudioContext=class extends Real{constructor(...args){super(...args);created++}close(){audioClosed++;return super.close()}createBuffer(...args){const b=super.createBuffer(...args),copy=b.copyToChannel.bind(b);b.copyToChannel=(data,...rest)=>{output.push(Math.max(...data.map(Math.abs)));return copy(data,...rest)};return b}}});
 await p.addScriptTag({path:path.resolve(__dirname,'sound.js')});await p.clock.install();await p.locator('#on').click();assert.equal(await p.evaluate(()=>created),1);assert((await p.evaluate(()=>output[0]))>.001);
 await p.clock.fastForward(16000);assert.equal(await p.evaluate(()=>audioClosed),1);
 await p.locator('#on').click();assert.equal(await p.evaluate(()=>created),2);await p.evaluate(()=>FriSound.setEnabled(false));assert.equal(await p.evaluate(()=>audioClosed),2);
});
