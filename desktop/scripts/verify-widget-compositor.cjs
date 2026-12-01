// Opt-in real Explorer compositor verification. Run from the repository root.
// Uses an isolated profile; never changes wallpaper, personal data or other windows.
const {_electron}=require('../../tests/node_modules/playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 if(process.env.FRI_TEST_NATIVE_DESKTOP!=='1')throw Error('This opt-in test needs a clear desktop: set FRI_TEST_NATIVE_DESKTOP=1. It creates a temporary widget on the real desktop.');
 const suffix=process.env.FRI_PROBE_LABEL||'new',out=path.resolve('test-results/widget-compositor/'+suffix);fs.mkdirSync(out,{recursive:true});
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_HIDDEN:'1',FRI_TEST_NATIVE_DESKTOP:'1',FRI_TEST_USER_DATA:fs.mkdtempSync(path.join(out,'profile-'))};delete env.ELECTRON_RUN_AS_NODE;
 const app=await _electron.launch({executablePath:process.env.FRI_TEST_EXE||require('../node_modules/electron'),args:process.env.FRI_TEST_EXE?[]:[path.resolve('desktop')],env});
 try{
 const main=await app.firstWindow();await require('./read-usage-guide.cjs').readUsageGuide(main);await main.waitForFunction(()=>window.FRI_PREVIEW);
 await app.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.hide()});
 await new Promise(r=>setTimeout(r,700));
 const capture=async name=>{const data=await app.evaluate(async({desktopCapturer,screen})=>{const d=screen.getPrimaryDisplay(),s=(await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:Math.round(d.size.width*d.scaleFactor),height:Math.round(d.size.height*d.scaleFactor)}})).find(s=>s.display_id===String(d.id));return {size:s.thumbnail.getSize(),png:s.thumbnail.toPNG().toString('base64'),bitmap:s.thumbnail.toBitmap().toString('base64'),scale:d.scaleFactor}});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data.png,'base64'));return {...data,bitmap:Buffer.from(data.bitmap,'base64')};};
 const baseline=await capture('00-baseline');assert(baseline.size.width/baseline.scale>=1500&&baseline.size.height/baseline.scale>=1100,'Use a desktop of at least 1500 × 1100 DIP for this trajectory');let colored=0;for(let y=180;y<1050;y++)for(let x=370;x<1450;x++){const i=(Math.round(y*baseline.scale)*baseline.size.width+Math.round(x*baseline.scale))*4;if(baseline.bitmap[i]+baseline.bitmap[i+1]+baseline.bitmap[i+2]>90)colored++}assert(colored>400000,'Use a non-black wallpaper so black trails can be detected');const opened=app.waitForEvent('window');await main.evaluate(()=>friDesktop.createWidget());const select=await opened;await select.waitForLoadState();const next=app.waitForEvent('window');await select.keyboard.press('Enter').catch(e=>{if(!select.isClosed())throw e});const widget=await next;await widget.locator('#options').waitFor();
 await widget.evaluate(()=>friWidget.bounds({x:440,y:230,width:360,height:280}));await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/widget.html')).showInactive());
 const frames=[];
 const sample=async(name,b)=>{await new Promise(r=>setTimeout(r,90));const frame=await capture(name),scale=frame.scale;let changes=0,black=0;
  for(let y=180;y<1050;y++)for(let x=370;x<1450;x++){if(b&&x>=b.x-3&&x<b.x+b.width+3&&y>=b.y-3&&y<b.y+b.height+3)continue;const i=(Math.round(y*scale)*frame.size.width+Math.round(x*scale))*4,a=frame.bitmap,old=baseline.bitmap;if(Math.max(Math.abs(a[i]-old[i]),Math.abs(a[i+1]-old[i+1]),Math.abs(a[i+2]-old[i+2]))>8){changes++;if(a[i]<8&&a[i+1]<8&&a[i+2]<8&&old[i]+old[i+1]+old[i+2]>90)black++}}
  let cornerMismatch=0,blackFringe=0,partial=0;
  if(b){const native=await app.evaluate(async({BrowserWindow})=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/widget.html'));const i=await w.webContents.capturePage(undefined,{stayAwake:true});return {size:i.getSize(),bitmap:i.toBitmap().toString('base64')}});const pixels=Buffer.from(native.bitmap,'base64'),w=native.size.width,h=native.size.height;
   for(const [ox,oy] of [[0,0],[w-35,0],[0,h-35],[w-35,h-35]])for(let y=oy;y<oy+35;y++)for(let x=ox;x<ox+35;x++){const j=(y*w+x)*4,alpha=pixels[j+3],i=((Math.round(b.y*scale)+y)*frame.size.width+Math.round(b.x*scale)+x)*4,screen=frame.bitmap,old=baseline.bitmap;
    if(alpha===0&&Math.max(...[0,1,2].map(c=>Math.abs(screen[i+c]-old[i+c])))>8)cornerMismatch++;
    if(alpha>16&&alpha<239){partial++;if(screen[i]+screen[i+1]+screen[i+2]<24&&old[i]+old[i+1]+old[i+2]>90)blackFringe++;}
   }
  }
  frames.push({name,b,changes,black,cornerMismatch,blackFringe,partial});console.log(name,JSON.stringify({changes,black,cornerMismatch,blackFringe,partial}));};
 await sample('01-created',await widget.evaluate(()=>friWidget.bounds()));
 await widget.mouse.move(120,24);await widget.mouse.down();await widget.mouse.move(220,100,{steps:8});await widget.mouse.up();await sample('02-pointer-drag',await widget.evaluate(()=>friWidget.bounds()));
 const targets=[{x:750,y:230,width:360,height:280},{x:860,y:520,width:360,height:280},{x:520,y:610,width:360,height:280},{x:420,y:250,width:620,height:560},{x:700,y:350,width:240,height:170},{x:980,y:690,width:360,height:280}];
 for(let i=0;i<targets.length;i++){await widget.evaluate(b=>friWidget.bounds(b),targets[i]);await sample('0'+(i+3)+'-move-resize',await widget.evaluate(()=>friWidget.bounds()));}
 const closed=widget.waitForEvent('close');await widget.evaluate(()=>friWidget.action('remove')).catch(e=>{if(!widget.isClosed())throw e});await closed;await new Promise(r=>setTimeout(r,300));await sample('09-removed',null);
 fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({label:suffix,scale:baseline.scale,frames},null,2));
 assert(frames.filter(f=>f.b).every(f=>f.partial>12),'antialiased curved edges');assert(frames.every(f=>f.cornerMismatch===0&&f.blackFringe===0),'desktop wallpaper must show through corners without black edges');
 assert(frames.every(f=>f.black===0),'black wallpaper trails');assert(frames.every(f=>f.changes<20),'unexpected wallpaper changes');
 }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
