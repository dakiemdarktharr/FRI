'use strict';
const {app,BrowserWindow,ipcMain,screen,Tray,Menu,powerMonitor,nativeTheme}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{randomUUID,createHash}=require('node:crypto');
const Core=require('./ui/inline-capture.cjs');
const fileURL=name=>pathToFileURL(path.join(__dirname,name)).href;
const filenames={settings:'inline-settings.html',chip:'inline-chip.html',editor:'inline-editor.html'};
const blocked=name=>/^(?:FRI(?:$|\s*·)|Day\s*·|Codex\b|ChatGPT\b)|overlay|password|mật khẩu|sign[ -]?in|đăng nhập|payment|thanh toán|1password|bitwarden|keepass|lastpass|incognito|inprivate|private browsing/i.test(name);
function createInlineAssistant({store,changed,showCalendar}){
 const windows=new Map(),suppressed=new Set();let selected=null,enabled=false,paused=false,locked=false,quitting=false,busy=false,timer,reader,engine,overlay,tray,proposal,previous='',stable=0,ocrAllowed=true,pollGeneration=0,lastVisibleRead=0,failures=0,retryAt=0,loginState=null,lastNotice='',saveError='';
 let ocrResult=null,reviewDraft=null,activeEdit=null,lastDraft=null,excluded=[],lastError='',capability='waiting',mode='typing',loginWanted=true;const edits=Core.createEditTracker({delay:300});
 // Test-only, text-free timing receipts. Production never records typed text.
 let measuredText='',measuredId='',measuredRevision='';
 const metric=(phase,data={})=>{if(process.env.FRI_TEST_MODE==='1')app.emit('fri:day-metric',{phase,at:Date.now(),...data})};
 const loginOptions={name:process.env.FRI_TEST_MODE==='1'?'FRI-test-'+path.basename(app.getPath('userData')):'com.fri.calendar',args:app.isPackaged?['--day-background']:[app.getAppPath(),'--day-background']};
 const setLogin=value=>{loginState=null;app.setLoginItemSettings({...loginOptions,openAtLogin:value})};
 // The registry is read once, then again when it may have changed, not on every poll.
 const loginEnabled=()=>loginState??=app.getLoginItemSettings(loginOptions).launchItems.some(item=>item.name===loginOptions.name&&item.scope==='user'&&item.enabled);
 const settingsFile=path.join(app.getPath('userData'),'inline-preferences.json');
 const validExclusion=s=>typeof s==='string'&&/^[\p{L}\d ._-]{1,100}$/u.test(s);
 try{const settings=JSON.parse(fs.readFileSync(settingsFile,'utf8'));loginWanted=settings.login!==false;mode=settings.mode==='visible'?'visible':'typing';ocrAllowed=settings.ocr!==false;enabled=settings.automatic===true;paused=settings.paused===true;excluded=Array.isArray(settings.excluded)?settings.excluded.filter(validExclusion).slice(0,64):[]}catch{}
 function persist(){const pending=settingsFile+'.pending';try{fs.writeFileSync(pending,JSON.stringify({automatic:enabled,paused,ocr:ocrAllowed,excluded,mode,login:loginWanted}),{mode:0o600});fs.renameSync(pending,settingsFile);saveError=''}catch{saveError='Chưa lưu được thiết lập Day. Lựa chọn này chỉ dùng cho lần mở này.';try{fs.unlinkSync(pending)}catch{}}}
 let foreground;
 function isCurrent(){try{foreground ||= require('koffi').load('user32.dll').func('uintptr_t __stdcall GetForegroundWindow()');return selected&&BigInt(foreground())===BigInt(selected.hwnd)}catch{return false}}
 function notify(){const data={enabled,paused,locked,ocr:ocrAllowed,mode,capability,label:selected?.name||'',excluded,error:saveError||lastError,login:enabled?loginEnabled():loginWanted},text=JSON.stringify(data);if(text!==lastNotice){lastNotice=text;windows.get('settings')?.webContents.send('fri:inline-data',data)}return data}
 function support(value){if(capability!==value){capability=value;notify()}}
 const alive=win=>win&&!win.isDestroyed();
 function closeHint(){const chip=windows.get('chip');if(alive(chip))chip.destroy();if(alive(overlay))overlay.close();overlay=null;if(proposal){proposal=null;menu()}}
 function destroyReader(){reader?.stop();reader=null;const old=engine;engine=null;if(old)void old.then(worker=>worker.stop()).catch(()=>{})}
 function reset(keepEditing=false){pollGeneration++;previous='';stable=0;ocrResult=null;activeEdit=null;capability='waiting';if(!keepEditing){lastDraft=null;suppressed.clear();edits.reset()}closeHint()}
 function active(){return enabled}
 function menu(){if(!tray)return;tray.setToolTip(paused?'Fri · Day đã tạm dừng':'Fri · Day nhãn nhỏ');tray.setContextMenu(Menu.buildFromTemplate([
  {label:'Day bên ngoài Fri…',click:()=>open()}, {label:'Mở lịch Fri',click:showCalendar},
  {label:'Xem gợi ý đang có',enabled:!!proposal,click:()=>review()},
  {label:paused?'Tiếp tục nhận diện':'Tạm dừng nhận diện',enabled,click:()=>pause()},
  {label:'Tắt nhận diện tự động',enabled,click:()=>forget()}, {type:'separator'}, {label:'Dừng Day và thoát hoàn toàn',click:()=>app.quit()}
 ]))}
 function pause(){paused=!paused;selected=null;reset();if(paused)destroyReader();persist();notify();menu()}
 function forget(){enabled=false;selected=null;paused=false;reset();destroyReader();suppressed.clear();setLogin(false);persist();notify();menu()}
 function make(kind,options={}){
  if(alive(windows.get(kind)))return windows.get(kind);
  const draft=kind==='editor'?reviewDraft:proposal;
  const win=new BrowserWindow({...options,show:false,title:kind==='editor'?'Day · Tạo lịch mới':'FRI · Day',backgroundColor:kind==='chip'?'#00000000':nativeTheme.shouldUseDarkColors?'#1e292e':'#ffffff',webPreferences:{preload:path.join(__dirname,'inline-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,spellcheck:false}});
  windows.set(kind,win);win.removeMenu();win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());
  win.on('closed',()=>{if(windows.get(kind)===win)windows.delete(kind)});
  if(kind==='editor')win.on('closed',()=>{if(draft)suppressed.add(Core.key(draft));reviewDraft=null;closeHint()});
  win.loadURL(fileURL(filenames[kind])).then(()=>{if(!alive(win))return;if(kind==='chip'&&(proposal!==draft||!isCurrent())){win.close();return}win.webContents.send('fri:inline-data',kind==='settings'?notify():{proposal:draft});if(kind==='chip'){win.setAlwaysOnTop(true,'pop-up-menu');win.showInactive();win.moveTop();metric('chip-visible')}else{if(kind==='editor')win.setAlwaysOnTop(true,'pop-up-menu');win.show();win.moveTop();win.focus()}}).catch(()=>{if(alive(win))win.destroy()});
  return win;
 }
 function open(){
  if(process.platform!=='win32')throw Error('Dùng ứng dụng Fri native trên macOS.');
  loginState=null;start();
  const win=make('settings',{width:520,height:620,minWidth:380,minHeight:460});if(win.webContents.getURL()){win.show();win.focus();notify()}
 }
 function start(){app.setAccessibilitySupportEnabled(true);if(!tray){tray=new Tray(path.join(__dirname,'resources/icon.png'));tray.on('click',()=>open());menu()}if(!timer)timer=setInterval(()=>void tick(),200)}
 function toDips(rect){return screen.screenToDipRect(null,{x:Math.round(rect[0]),y:Math.round(rect[1]),width:Math.round(rect[2]),height:Math.round(rect[3])})}
 async function show(item,physicalRects){
  if(!selected||paused||locked||!isCurrent()||alive(windows.get('editor'))||suppressed.has(Core.key(item)))return;
  const rects=physicalRects.map(toDips).filter(r=>r.width>0&&r.height>0&&r.width<10000&&r.height<3000);if(!rects.length)return;
  const anchor=rects[0],area=screen.getDisplayMatching(anchor).workArea;
  // Offscreen or obscured rectangles must never create stray overlays.
  if(anchor.x+anchor.width<area.x||anchor.x>area.x+area.width||anchor.y+anchor.height<area.y||anchor.y>area.y+area.height)return;
  closeHint();proposal={...item,rects,sourceId:selected.id};menu();
  const bounds=Core.placement(anchor,{width:item.language==='en'?174:194,height:52},area);
  // showInactive keeps typing focus on appearance. Allow activation only when
  // the user chooses the label, so assistive technology can reach its buttons.
  delete bounds.side;make('chip',{...bounds,frame:false,transparent:true,hasShadow:false,resizable:false,skipTaskbar:true,alwaysOnTop:true,focusable:true});
  const left=Math.min(...rects.map(r=>r.x)),top=Math.min(...rects.map(r=>r.y)),right=Math.max(...rects.map(r=>r.x+r.width)),bottom=Math.max(...rects.map(r=>r.y+r.height));
  overlay=new BrowserWindow({x:left,y:top,width:Math.max(1,right-left),height:Math.max(1,bottom-top+2),show:false,frame:false,transparent:true,focusable:false,skipTaskbar:true,alwaysOnTop:true,hasShadow:false,resizable:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  overlay.setIgnoreMouseEvents(true);overlay.setEnabled(false);overlay.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  const html='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><body style="margin:0;background:transparent">'+rects.map(r=>'<div style="position:absolute;pointer-events:none;box-sizing:border-box;background:#468e9426;border-bottom:2px solid #468e94;border-radius:3px;height:'+(r.height+1)+'px;left:'+(r.x-left)+'px;top:'+(r.y-top)+'px;width:'+r.width+'px"></div>').join('');
  const target=overlay;await target.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));if(alive(target)&&isCurrent()){target.setAlwaysOnTop(true,'pop-up-menu');target.showInactive();target.moveTop();metric('highlight-visible')}
 }
 const query=(hwnd=0,needle='',capture=false,range={})=>reader.query(hwnd,needle,{capture,excluded,typedOnly:mode==='typing',...range,ownProcess:process.pid,testFixture:process.env.FRI_TEST_MODE==='1'});
 async function ocr(){
  if(!ocrAllowed||!selected||!isCurrent())return null;
  const generation=pollGeneration,source=await query(selected.hwnd,'',true);
  if(!source.active||source.sensitive||!source.png||generation!==pollGeneration||!isCurrent())return null;
  const bytes=Buffer.from(source.png,'base64');source.png=null;
  const hash=createHash('sha256').update(bytes).digest('hex');
  if(!ocrResult||ocrResult.hash!==hash){
   engine ||= require('./inline-ocr.cjs').createInlineOCR(app.getPath('userData'));
   const starting=engine;let worker;try{worker=await starting}catch(error){if(engine===starting)engine=null;throw error}
   const rows=await worker.detect(bytes);
   if(generation!==pollGeneration||!isCurrent())return null;
   ocrResult={hash,rows};
  }
  const score=r=>(r.item.date?3:0)+(r.item.time?2:0);
  const row=ocrResult.rows.filter(r=>!suppressed.has(Core.key(r.item))).sort((a,b)=>score(b)-score(a))[0];if(!row)return null;
  const [x,y,w,h]=source.bounds;
  return {item:row.item,rects:(row.rects||[row.bounds]).map(b=>[x+b.x0*w/source.width,y+b.y0*h/source.height,(b.x1-b.x0)*w/source.width,(b.y1-b.y0)*h/source.height])};
 }
 async function tick(){
  if(quitting||busy||Date.now()<retryAt)return;
  if(mode==='visible'&&Date.now()-lastVisibleRead<900)return;
  if(mode==='visible')lastVisibleRead=Date.now();
  if(!enabled||paused||locked){if(!alive(windows.get('editor')))closeHint();return}
  if(alive(windows.get('editor')))return;
  // Explicitly focusing the suggestion (mouse or assistive technology) starts
  // a review interaction. Do not discard its source while its button is used.
  if(alive(windows.get('chip'))&&windows.get('chip').isFocused())return;
  busy=true;let generation=pollGeneration;
  try{
   reader ||= require('./inline-reader.cjs').createReader();
   const readingAt=Date.now(),observation=await query();metric('read',{ms:Date.now()-readingAt});
   if(generation!==pollGeneration)return;
   failures=0;if(lastError){lastError='';notify()}
   if(!observation.active||observation.sensitive||blocked(observation.title||'')){selected=null;reset(!observation.sensitive||observation.kind==='unavailable');support(observation.blocked||observation.sensitive?'excluded':'waiting');notify();return}
   // Focus can leave the app between messages. Keep the last control baseline
   // in memory so the next edit can be distinguished from its unchanged draft.
   // The tracker still resets for a different control/parent; lock/off clears it.
   if(selected?.hwnd!==observation.hwnd||mode==='visible'&&selected?.name!==observation.title){reset(mode==='typing');generation=pollGeneration;selected={id:'window:'+observation.hwnd,hwnd:observation.hwnd,name:observation.title,process:observation.process};notify()}
   else if(selected.name!==observation.title){selected.name=observation.title;notify()}
   if(!isCurrent()){closeHint();return}
   if(mode==='typing'){
    support(observation.kind==='too-large'?'too-large':!observation.editable||!observation.controlId||observation.caret<0?'unsupported':'ready');
    // Preserve a named editor's baseline across an AX node replacement. Never
    // use this logical identity to locate text: the second probe below must
    // still match the exact current physical node, text and caret.
    const editorId=observation.editSessionId||observation.controlId;
    // Dismiss only this revision of this draft. Sending/clearing/retyping or
    // replacing a rich editor must re-arm the same words on the next message.
    if(!lastDraft||lastDraft.id!==editorId||lastDraft.text!==observation.text||lastDraft.revision!==observation.controlId)suppressed.clear();
    lastDraft={id:editorId,text:observation.text,revision:observation.controlId};
    if(process.env.FRI_TEST_MODE==='1'&&(measuredId!==editorId||measuredText!==observation.text||measuredRevision!==observation.controlId)){const baseline=measuredId!==editorId;measuredId=editorId;measuredText=observation.text;measuredRevision=observation.controlId;metric('edit-observed',{baseline,length:observation.text.length,caret:observation.caret,process:observation.process,digest:createHash('sha256').update(observation.text.trimEnd()).digest('hex')})}
    const unchanged=activeEdit&&observation.editable&&observation.caret>=0&&activeEdit.id===editorId&&activeEdit.text===observation.text&&activeEdit.caret===observation.caret;
    // The freshness deadline prevents reinterpreting an old edit. It must not
    // time out a suggestion that is already visible beside an unchanged draft.
    const item=edits.observe({...observation,controlId:editorId,revision:observation.controlId})||(unchanged?activeEdit.item:null);
    if(!item||suppressed.has(Core.key(item))){activeEdit=null;closeHint();return}
    activeEdit={id:editorId,text:observation.text,caret:observation.caret,item};
    const located=await query(selected.hwnd,item.text,false,{expectedControl:observation.controlId,rangeStart:item.sourceSpan.start});
    if(generation!==pollGeneration||!isCurrent()||!located.active||located.controlId!==observation.controlId||located.text!==observation.text||located.caret!==observation.caret){closeHint();return}
    if(!located.rects?.length){support('no-geometry');closeHint();return}
    lastError='';
    if(!proposal||Core.key(proposal)!==Core.key(item)||JSON.stringify(proposal.rects)!==JSON.stringify(located.rects.map(toDips)))await show(item,located.rects);
    return;
   }
   if(previous===observation.text)stable++;else{previous=observation.text;stable=0;suppressed.clear();closeHint()}
   let item=Core.scan(observation.text).find(p=>!suppressed.has(Core.key(p))),rects;
   if(item&&stable>=1){
    const located=await query(selected.hwnd,item.text.slice(item.span.start,item.span.end));rects=located.rects;
    if(!located.active||located.text!==observation.text||!rects?.length)item=null;
   }else item=null;
   if(!item){const detected=await ocr();if(detected){item=detected.item;rects=detected.rects}}
   if(generation!==pollGeneration||!isCurrent())return;
   lastError='';
   if(item&&rects?.length){if(!proposal||Core.key(proposal)!==Core.key(item)||JSON.stringify(proposal.rects)!==JSON.stringify(rects.map(toDips)))await show(item,rects)}else closeHint();
  }catch{closeHint();reader?.stop();reader=null;
   // Pausing, locking or another setting ends the reader on purpose.
   if(generation!==pollGeneration||!enabled||paused||locked)return;
   // Starting the reader costs a new process. Wait longer after each failure.
   retryAt=Date.now()+Math.min(30000,500*2**Math.min(failures++,6));lastError='Day chưa đọc được cửa sổ này. Đang thử lại.';notify();}
  finally{busy=false}
 }
 ipcMain.handle('fri:inline',async(event,action,value)=>{
  const kind=[...windows].find(([,w])=>alive(w)&&w.webContents===event.sender)?.[0];
  if(!kind||event.senderFrame!==event.sender.mainFrame||event.senderFrame.url!==fileURL(filenames[kind]))throw Error('Untrusted Day window');
 const permitted={settings:['state','enable','pause','forget','ocr','login','exclude','mode'],chip:['review','dismiss'],editor:['save','cancel']};
  if(!permitted[kind].includes(action))throw Error('Action unavailable');
  if(action==='state')return notify();
  if(action==='enable'){
   if(value?.consent!==true)throw Error('Bật nhận diện tự động để tiếp tục.');
   loginWanted=value.login!==false;setLogin(loginWanted);enabled=true;paused=false;ocrAllowed=value.ocr!==false;reset();persist();start();notify();menu();return true;
  }
  if(action==='exclude'){if(!Array.isArray(value)||value.length>64||value.some(s=>!validExclusion(s)))throw Error('Nhập tên ứng dụng hợp lệ.');excluded=[...new Set(value)];reset();persist();notify();return true}
  if(action==='pause'){pause();return true}if(action==='forget'){forget();return true}
  if(action==='ocr'){if(typeof value!=='boolean')throw Error('Invalid preference');ocrAllowed=value;persist();reset();if(!value)destroyReader();return notify()}
  if(action==='mode'){if(!['typing','visible'].includes(value))throw Error('Invalid mode');mode=value;reset();destroyReader();persist();return notify()}
  if(action==='login'){if(typeof value!=='boolean')throw Error('Invalid preference');loginWanted=value;if(enabled)setLogin(value);persist();return notify()}
  if(action==='dismiss'){if(proposal){suppressed.add(Core.key(proposal));if(suppressed.size>128)suppressed.delete(suppressed.values().next().value)}closeHint();return true}
  if(action==='review')return review();
  if(action==='cancel'){windows.get('editor')?.close();if(proposal)suppressed.add(Core.key(proposal));closeHint();return true}
  if(action==='save'){
   if(!reviewDraft)throw Error('Gợi ý không còn hiệu lực.');
   let result;const draft=reviewDraft;
   try{await store.transaction(current=>{result=Core.addToState(current,value,draft,randomUUID());return result.state})}catch(error){if(error.code==='FRI_INLINE_OVERLAP')return {overlap:true,message:error.message};throw error}
   changed();suppressed.add(Core.key(draft));return {id:result.id,duplicate:result.duplicate};
  }
 });
 function review(){
  if(!proposal||proposal.sourceId!==selected?.id||paused||locked)return false;
  const draft=proposal;reviewDraft=draft;windows.get('chip')?.close();overlay?.close();overlay=null;
  const area=screen.getDisplayMatching(draft.rects[0]).workArea,bounds=Core.placement(draft.rects[0],{width:408,height:560},area);
  make('editor',{...bounds,minWidth:320,minHeight:400,resizable:true,alwaysOnTop:true,skipTaskbar:false});return true;
 }
 const suspend=()=>{locked=true;reset();destroyReader();notify()},resume=()=>{locked=false;reset();notify()};
 for(const event of ['suspend','lock-screen'])powerMonitor.on(event,suspend);
 for(const event of ['resume','unlock-screen'])powerMonitor.on(event,resume);
 if(enabled)start();
 return {open,active,shutdown(){quitting=true;clearInterval(timer);reset();destroyReader();for(const w of windows.values())if(alive(w))w.destroy();windows.clear();tray?.destroy();tray=null;ipcMain.removeHandler('fri:inline');for(const e of ['suspend','lock-screen'])powerMonitor.removeListener(e,suspend);for(const e of ['resume','unlock-screen'])powerMonitor.removeListener(e,resume)}};
}
module.exports={createInlineAssistant,blocked};
