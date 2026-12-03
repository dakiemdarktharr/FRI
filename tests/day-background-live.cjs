'use strict';
// Own-app harness only. Type synthetic text in a third-party app with the
// approved computer-use UI. Never automate or record its chat history here.
const {_electron}=require('playwright'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const out=path.resolve(process.env.FRI_LIVE_OUT||path.join(__dirname,'test-results/day-background-live'));
 fs.mkdirSync(out,{recursive:true});
 const profile=fs.mkdtempSync(path.join(out,'profile-'));
 fs.writeFileSync(path.join(profile,'usage-guide-read'),'isolated live verification');
 fs.writeFileSync(path.join(profile,'inline-preferences.json'),JSON.stringify({automatic:true,paused:false,mode:'typing',login:false,ocr:false}));
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:profile,FRI_TEST_HIDDEN:'1'};delete env.ELECTRON_RUN_AS_NODE;
 const executablePath=process.env.FRI_TEST_EXE||require('../desktop/node_modules/electron');
 const ea=await _electron.launch({executablePath,args:process.env.FRI_TEST_EXE?[]:[path.resolve(__dirname,'../desktop')],env});
 const receipt={at:new Date().toISOString(),profile,pid:await ea.evaluate(()=>process.pid),executablePath,scope:'Live third-party typing; zero FRI BrowserWindows before detection; isolated calendar',events:[]};
 const reader=require('../desktop/inline-reader.cjs').createReader();
 const write=()=>fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2));
 try{
  const main=await ea.firstWindow();await main.waitForFunction(()=>!!window.FRI_PREVIEW);
  await main.evaluate(()=>window.FRI_PREVIEW.flush());
  const closed=main.waitForEvent('close');
  await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='app://fri/index.html').close());await closed;
  receipt.initialWindows=await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length);
  if(receipt.initialWindows!==0)throw Error('Expected no FRI windows before source typing');
  receipt.zeroWindowsAt=new Date().toISOString();write();console.log('Day running; zero FRI windows; isolated profile:',profile);
  await ea.evaluate(({app})=>{globalThis.dayMetrics=[];app.on('fri:day-metric',m=>{globalThis.dayMetrics.push(m);if(globalThis.dayMetrics.length>2000)globalThis.dayMetrics.shift()})});
  let armedAt=0;
  const matrix=process.env.FRI_CASE_MATRIX?JSON.parse(fs.readFileSync(process.env.FRI_CASE_MATRIX,'utf8')):[];let matrixIndex=0,matrixAfter=Date.now();
  const deadline=Date.now()+20*60*1000;let previous='';
  while(Date.now()<deadline){
   await new Promise(r=>setTimeout(r,350));
   const windows=await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().map(w=>({id:w.id,visible:w.isVisible(),kind:w.webContents.getURL().includes('inline-chip.html')?'suggestion':w.webContents.getURL().includes('inline-editor.html')?'confirmation':w.webContents.getURL().includes('468e94')?'highlight':'other'})));
   const signature=JSON.stringify(windows);
   if(signature!==previous){previous=signature;receipt.events.push({at:new Date().toISOString(),windows});write();console.log('FRI windows:',windows.map(w=>w.kind).join(',')||'none');}
   const editor=ea.windows().find(p=>p.url().endsWith('inline-editor.html'));
   if(editor&&!editor.isClosed()&&await editor.locator('#success').isVisible().catch(()=>false)){
    if(!receipt.confirmedAt){receipt.confirmedAt=new Date().toISOString();await editor.screenshot({path:path.join(out,'confirmed.png')});write();console.log('Confirmed in isolated calendar');}
   }
   const commandFile=path.join(out,'command.json');
   if(matrix[matrixIndex]&&!fs.existsSync(commandFile)){
    const next=matrix[matrixIndex],digest=require('node:crypto').createHash('sha256').update(next.draft).digest('hex');
    const seen=await ea.evaluate(()=>globalThis.dayMetrics?.findLast(m=>m.phase==='edit-observed'));
    if(seen?.digest===digest&&!seen.baseline&&seen.process==='Zalo'&&seen.at>matrixAfter&&Date.now()-seen.at>=1800){
     fs.writeFileSync(commandFile,JSON.stringify({action:'check',...next}));matrixIndex++;
    }
   }
   if(fs.existsSync(commandFile)){
    const command=JSON.parse(fs.readFileSync(commandFile,'utf8'));fs.unlinkSync(commandFile);
    if(command.action==='arm'){armedAt=Date.now();await ea.evaluate(()=>{globalThis.dayMetrics=[]});console.log('Armed timing case',command.id);}
    if(command.action==='check'){
     const result={id:command.id,at:new Date().toISOString(),expected:command.expected,pass:true,windows};
     try{
      if(!/^[a-z0-9-]{1,64}$/.test(command.id))throw Error('Invalid check ID');
      const chip=ea.windows().find(p=>p.url().endsWith('inline-chip.html'));
      const review=ea.windows().find(p=>p.url().endsWith('inline-editor.html'));
      if(command.expected==='none'&&windows.length)throw Error('Unexpected FRI window');
      if(command.expected==='suggestion'&&(!chip||!windows.some(w=>w.kind==='highlight')))throw Error('Missing suggestion or highlight');
      if(command.expected==='suggestion'){
       const metrics=await ea.evaluate(()=>globalThis.dayMetrics||[]),visible=metrics.findLast(m=>m.phase==='highlight-visible'),edit=metrics.findLast(m=>m.phase==='edit-observed'&&m.at<=(visible?.at||0));
       if(visible&&edit&&edit.at>=armedAt){result.timing={observedEditToHighlightMs:visible.at-edit.at,editObservedAt:edit.at,highlightAt:visible.at,pollIntervalMs:200,definition:'Latest changed focused text observed by Day to native highlight shown; excludes up to one poll before observation and display compositor latency'};if(visible.at-edit.at>1500)throw Error('Highlight exceeded 1500 ms after observed edit');}
       const reads=metrics.filter(m=>m.phase==='read').map(m=>m.ms).sort((a,b)=>a-b);result.readerMs={samples:reads.length,min:reads[0],p50:reads[Math.floor(reads.length*.5)],p95:reads[Math.floor(reads.length*.95)],max:reads.at(-1)};
      }
      if(command.expected==='editor'&&!review)throw Error('Missing confirmation editor');
      if(command.draft!==undefined){
       const observed=await reader.query(0,'',{typedOnly:true,ownProcess:receipt.pid});
       if(observed.process!=='Zalo'||observed.text?.trimEnd()!==command.draft)throw Error('Focused Zalo draft differs from synthetic case');
       result.source={process:observed.process,controlId:observed.controlId,editSessionId:observed.editSessionId,caret:observed.caret,length:observed.text.length};
       if(command.clause){
        const rangeStart=observed.text.indexOf(command.clause);
        const located=await reader.query(observed.hwnd,command.clause,{typedOnly:true,ownProcess:receipt.pid,expectedControl:observed.controlId,rangeStart});
        if(!located.rects?.length)throw Error('No exact native text bounds');
        result.source.rangeStart=rangeStart;result.source.rects=located.rects;
        result.highlight=await ea.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('468e94'));return w?{bounds:w.getBounds(),focusable:w.isFocusable()}:null});
        if(!result.highlight||result.highlight.focusable)throw Error('Highlight missing or stealing focus');
       }
      }
      const page=command.expected==='editor'?review:chip;
      if(page){
       result.ui=await page.evaluate(()=>({width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,animation:getComputedStyle(document.querySelector('.inline-chip')||document.querySelector('.inline-editor-panel')).animationName}));
       if(result.ui.overflow)throw Error('Horizontal UI clipping');
       await page.screenshot({path:path.join(out,command.id+'.png')});
      }
      if(chip&&command.reviewFields){
       await chip.locator('#add').click();let form;
       for(let n=0;n<50&&!form;n++){form=ea.windows().find(p=>p.url().endsWith('inline-editor.html'));if(!form)await new Promise(r=>setTimeout(r,50));}
       await form.locator('#event-title').waitFor();
       result.fields={title:await form.locator('#event-title').inputValue(),date:await form.locator('#date').inputValue(),time:await form.locator('#time').inputValue(),duration:Number(await form.locator('#duration').inputValue()),source:await form.locator('#source').textContent()};
       for(const [key,value]of Object.entries(command.reviewFields))if(result.fields[key]!==value)throw Error('Incorrect '+key+': '+result.fields[key]);
       if(command.save){await form.locator('#save').click();await form.locator('#success').waitFor({state:'visible'});result.saved=true;result.successText=await form.locator('#success').textContent();}else await form.locator('#cancel').click();
      }
      if(chip&&command.dismiss){await chip.locator('#dismiss').click();result.dismissed=true;}
      if(review){
       result.fields={title:await review.locator('#event-title').inputValue(),date:await review.locator('#date').inputValue(),time:await review.locator('#time').inputValue(),source:await review.locator('#source').textContent()};
       for(const [key,value] of Object.entries(command.fields||{}))if(result.fields[key]!==value)throw Error('Incorrect '+key);
       result.saveVisible=await review.locator('#save').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight});
       if(!result.saveVisible)throw Error('Save action clipped');
      }
     }catch(error){result.pass=false;result.error=error.message}
     (receipt.cases||=[]).push(result);matrixAfter=Date.now();write();console.log('Check',result.id,result.pass?'PASS':'FAIL',result.error||'');
    }
    if(command.action==='inspect-saved'){
     await ea.evaluate(({app})=>app.emit('second-instance',{},[]));
     let page;
     for(let n=0;n<50&&!page;n++){page=ea.windows().find(p=>p.url()==='app://fri/index.html');if(!page)await new Promise(r=>setTimeout(r,100));}
     await page.waitForFunction(()=>!!window.FRI_PREVIEW);receipt.saved=(await page.evaluate(()=>window.friDesktop.loadState())).state.tasks;write();console.log('Saved appointments:',receipt.saved.length);
     const close=page.waitForEvent('close');await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='app://fri/index.html').close());await close;
    }
    if(command.action==='stop')break;
   }
  }
 }finally{reader.stop();receipt.endedAt=new Date().toISOString();write();try{await ea.evaluate(({app})=>app.quit());await ea.close()}catch{}}
})().catch(error=>{console.error(error);process.exitCode=1;});
