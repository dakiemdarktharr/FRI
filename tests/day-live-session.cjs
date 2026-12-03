'use strict';
// Starts only FRI with a disposable local calendar. Interact with third-party
// apps through the approved computer-use UI, then confirm a synthetic event.
const {_electron}=require('playwright'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const out=path.resolve(__dirname,'test-results/day-live');fs.mkdirSync(out,{recursive:true});
 const profile=fs.mkdtempSync(path.join(out,'profile-'));fs.writeFileSync(path.join(profile,'usage-guide-read'),'isolated live verification');
 fs.writeFileSync(path.join(profile,'inline-preferences.json'),JSON.stringify({automatic:true,paused:false,mode:'typing',login:false,ocr:false}));
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:profile,FRI_TEST_HIDDEN:'1'};delete env.ELECTRON_RUN_AS_NODE;
 const ea=await _electron.launch({executablePath:require('../desktop/node_modules/electron'),args:[path.resolve(__dirname,'../desktop')],env});
 const main=await ea.firstWindow();await main.waitForFunction(()=>!!window.FRI_PREVIEW);console.log('Isolated Day live session ready');
 fs.writeFileSync(path.join(out,'session.json'),JSON.stringify({profile,pid:await ea.evaluate(()=>process.pid),at:new Date().toISOString()},null,2));
 const deadline=Date.now()+15*60*1000;let last=0;
 while(Date.now()<deadline){
  await new Promise(r=>setTimeout(r,1000));
  if(JSON.parse(fs.readFileSync(path.join(out,'session.json'),'utf8')).profile!==profile)break;
  try{const data=await main.evaluate(()=>window.friDesktop.loadState()),tasks=data.state?.tasks||[];
   if(tasks.length!==last){last=tasks.length;console.log('Confirmed appointments:',last);fs.writeFileSync(path.join(out,'saved-events.json'),JSON.stringify({at:new Date().toISOString(),scope:'Isolated FRI local calendar; inspect source-app UI evidence separately',tasks},null,2))}
  }catch{break}
 }
 try{await ea.evaluate(({app})=>app.quit());await ea.close()}catch{}
})().catch(e=>{console.error(e);process.exitCode=1});
