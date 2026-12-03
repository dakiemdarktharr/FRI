'use strict';
const {app,BrowserWindow,ipcMain,desktopCapturer,screen,Tray,Menu,powerMonitor,nativeTheme,session,nativeImage}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{randomUUID,createHash}=require('node:crypto');
const Core=require('./ui/inline-capture.cjs');
const fileURL=name=>pathToFileURL(path.join(__dirname,name)).href;
const filenames={settings:'inline-settings.html',chip:'inline-chip.html',editor:'inline-editor.html'};
const blocked=name=>/^(?:FRI(?:$|\s*·)|Day\s*·|Codex\b|ChatGPT\b)|overlay|password|mật khẩu|sign[ -]?in|đăng nhập|payment|thanh toán|1password|bitwarden|keepass|lastpass/i.test(name);
function createInlineAssistant({store,changed,showCalendar}){
 const windows=new Map(),suppressed=new Set();let selected=null,paused=false,locked=false,quitting=false,busy=false,timer,reader,engine,overlay,tray,proposal,previous='',stable=0,ocrAllowed=false,pollGeneration=0;
 let captureRequest=null,frame=null,ocrResult=null,observationAt=0,sensitive=true,reviewDraft=null;
 const capture=session.fromPartition('fri-inline-window');
 capture.setDisplayMediaRequestHandler((request,callback)=>{
  const expected=captureRequest;captureRequest=null;
  if(!expected||!selected||expected!==selected.id||!ocrAllowed||request.audioRequested||request.frame!==windows.get('settings')?.webContents.mainFrame||request.frame.url!==fileURL(filenames.settings)){callback(null);return}
  desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false}).then(sources=>{
   const source=sources.find(s=>s.id===expected&&s.id===selected?.id&&s.name===selected?.name&&!blocked(s.name));callback(source?{video:source}:null);
  }).catch(()=>callback(null));
 });
 capture.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_d,cb)=>cb({cancel:true}));
 capture.setPermissionRequestHandler((wc,p,cb)=>cb(wc===windows.get('settings')?.webContents&&p==='display-capture'));
 capture.setPermissionCheckHandler((wc,p)=>wc===windows.get('settings')?.webContents&&p==='display-capture');
 const settingsFile=path.join(app.getPath('userData'),'inline-preferences.json');
 try{const settings=JSON.parse(fs.readFileSync(settingsFile,'utf8'));ocrAllowed=settings.ocr===true}catch{}
 function persist(){fs.writeFileSync(settingsFile,JSON.stringify({ocr:ocrAllowed}),{mode:0o600})}
 let foreground;
 function isCurrent(){try{foreground ||= require('koffi').load('user32.dll').func('uintptr_t __stdcall GetForegroundWindow()');return selected&&BigInt(foreground())===BigInt(selected.hwnd)}catch{return false}}
 function notify(){const data={enabled:!!selected,sourceId:selected?.id||'',paused,locked,ocr:ocrAllowed,label:selected?.name||'',login:app.getLoginItemSettings().openAtLogin};windows.get('settings')?.webContents.send('fri:inline-data',data);return data}
 const alive=win=>win&&!win.isDestroyed();
 function closeHint(){const chip=windows.get('chip');if(alive(chip))chip.close();if(alive(overlay))overlay.close();overlay=null;proposal=null;}
 function destroyReader(){reader?.stop();reader=null;const old=engine;engine=null;if(old)void old.then(worker=>worker.stop()).catch(()=>{})}
 function reset(){pollGeneration++;previous='';stable=0;frame=null;ocrResult=null;observationAt=0;sensitive=true;closeHint()}
 function active(){return !!selected}
 function menu(){if(!tray)return;tray.setToolTip(paused?'Fri · Day đã tạm dừng':'Fri · Day nhãn nhỏ');tray.setContextMenu(Menu.buildFromTemplate([
  {label:'Day bên ngoài Fri…',click:()=>open()}, {label:'Mở lịch Fri',click:showCalendar},
  {label:paused?'Tiếp tục nhận diện':'Tạm dừng nhận diện',enabled:!!selected,click:()=>pause()},
  {label:'Quên cửa sổ',enabled:!!selected,click:()=>forget()}, {type:'separator'}, {label:'Thoát Fri',click:()=>app.quit()}
 ]))}
 function pause(){paused=!paused;reset();if(paused)destroyReader();notify();menu()}
 function forget(){selected=null;paused=false;reset();destroyReader();suppressed.clear();notify();menu()}
 function make(kind,options={}){
  if(alive(windows.get(kind)))return windows.get(kind);
  const draft=kind==='editor'?reviewDraft:proposal;
  const win=new BrowserWindow({...options,show:false,title:kind==='editor'?'Day · Tạo lịch mới':'FRI · Day',backgroundColor:kind==='chip'?'#00000000':nativeTheme.shouldUseDarkColors?'#1e292e':'#ffffff',webPreferences:{...(kind==='settings'?{session:capture,backgroundThrottling:false}:{}),preload:path.join(__dirname,'inline-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,spellcheck:false}});
  windows.set(kind,win);win.removeMenu();win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());
  win.on('closed',()=>{if(windows.get(kind)===win)windows.delete(kind)});
  if(kind==='settings'){
   win.on('close',e=>{if(!quitting&&active()){e.preventDefault();win.hide()}});
   win.webContents.on('render-process-gone',()=>forget());
  }
  if(kind==='editor')win.on('closed',()=>{if(draft)suppressed.add(Core.key(draft));reviewDraft=null;closeHint()});
  win.loadURL(fileURL(filenames[kind])).then(()=>{if(!alive(win))return;if(kind==='chip'&&(proposal!==draft||!isCurrent())){win.close();return}win.webContents.send('fri:inline-data',kind==='settings'?notify():{proposal:draft});if(kind==='chip'){win.setAlwaysOnTop(true,'pop-up-menu');win.showInactive();win.moveTop()}else win.show()}).catch(()=>{if(alive(win))win.destroy()});
  return win;
 }
 function open(){
  if(process.platform!=='win32')throw Error('Dùng ứng dụng Fri native trên macOS.');
  if(!tray){tray=new Tray(path.join(__dirname,'resources/icon.png'));tray.on('click',()=>open());menu()}
  const win=make('settings',{width:520,height:620,minWidth:380,minHeight:460});if(win.webContents.getURL()){win.show();win.focus();notify()}
  if(!timer)timer=setInterval(()=>void tick(),700);
 }
 async function list(){return (await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false})).filter(s=>s.id.startsWith('window:')&&!blocked(s.name)).map(({id,name})=>({id,name}))}
 function toDips(rect){return screen.screenToDipRect(null,{x:Math.round(rect[0]),y:Math.round(rect[1]),width:Math.round(rect[2]),height:Math.round(rect[3])})}
 async function show(item,physicalRects){
  if(!selected||paused||locked||!isCurrent()||alive(windows.get('editor'))||suppressed.has(Core.key(item)))return;
  const rects=physicalRects.map(toDips).filter(r=>r.width>0&&r.height>0&&r.width<10000&&r.height<3000);if(!rects.length)return;
  const anchor=rects[0],area=screen.getDisplayMatching(anchor).workArea;
  // Offscreen or obscured rectangles must never create stray overlays.
  if(anchor.x+anchor.width<area.x||anchor.x>area.x+area.width||anchor.y+anchor.height<area.y||anchor.y>area.y+area.height)return;
  closeHint();proposal={...item,rects,sourceId:selected.id};
  const bounds=Core.placement(anchor,{width:item.language==='en'?174:194,height:52},area);
  delete bounds.side;make('chip',{...bounds,frame:false,transparent:true,hasShadow:false,resizable:false,skipTaskbar:true,alwaysOnTop:true,focusable:false});
  const left=Math.min(...rects.map(r=>r.x)),top=Math.min(...rects.map(r=>r.y)),right=Math.max(...rects.map(r=>r.x+r.width)),bottom=Math.max(...rects.map(r=>r.y+r.height));
  overlay=new BrowserWindow({x:left,y:top,width:Math.max(1,right-left),height:Math.max(1,bottom-top+2),show:false,frame:false,transparent:true,focusable:false,skipTaskbar:true,alwaysOnTop:true,hasShadow:false,resizable:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  overlay.setIgnoreMouseEvents(true);overlay.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  const html='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><body style="margin:0;background:transparent">'+rects.map(r=>'<div style="position:absolute;pointer-events:none;background:#468e94;border-radius:2px;height:2px;left:'+(r.x-left)+'px;top:'+(r.y-top+r.height-1)+'px;width:'+r.width+'px"></div>').join('');
  const target=overlay;await target.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));if(alive(target)&&isCurrent()){target.setAlwaysOnTop(true,'pop-up-menu');target.showInactive();target.moveTop()}
 }
 async function ocr(source){
  const current=frame,generation=pollGeneration;
  if(!ocrAllowed||!current||current.sourceId!==selected?.id||Date.now()-current.at>2500||!source.bounds||source.sensitive)return null;
  if(!ocrResult||ocrResult.hash!==current.hash){
   engine ||= require('./inline-ocr.cjs').createInlineOCR(app.getPath('userData'));
   const rows=await(await engine).detect(current.bytes);
   if(generation!==pollGeneration||current.hash!==frame?.hash||!isCurrent())return null;
   ocrResult={hash:current.hash,rows};
  }
  const score=r=>(r.item.date?3:0)+(r.item.time?2:0);
  const row=ocrResult.rows.filter(r=>!suppressed.has(Core.key(r.item))).sort((a,b)=>score(b)-score(a))[0];if(!row)return null;
  const b=row.bounds,[x,y,w,h]=source.bounds;
  return {item:row.item,rects:[[x+b.x0*w/current.width,y+b.y0*h/current.height,(b.x1-b.x0)*w/current.width,(b.y1-b.y0)*h/current.height]]};
 }
 async function tick(){
  if(quitting||busy)return;
  if(!selected||paused||locked||!isCurrent()){if(!alive(windows.get('editor')))closeHint();previous='';stable=0;frame=null;ocrResult=null;observationAt=0;return}
  if(alive(windows.get('editor')))return;
  busy=true;const generation=pollGeneration;
  try{
   const matched=(await list()).find(s=>s.id===selected?.id&&s.name===selected?.name);
   if(!matched){forget();return}
   reader ||= require('./inline-reader.cjs').createReader();
   const observation=await reader.query(selected.hwnd);
   observationAt=Date.now();sensitive=observation.sensitive!==false;
   if(generation!==pollGeneration||!observation.active||observation.sensitive||!isCurrent()){closeHint();return}
   if(previous===observation.text)stable++;else{previous=observation.text;stable=0;closeHint()}
   let item=Core.analyze(observation.text,{typed:false}),rects;
   if(item&&stable>=1){
    const located=await reader.query(selected.hwnd,item.text.slice(item.span.start,item.span.end));rects=located.rects;
    if(!located.active||located.text!==observation.text||!rects?.length)item=null;
   }else item=null;
   if(!item){const detected=await ocr(observation);if(detected){item=detected.item;rects=detected.rects}}
   if(generation!==pollGeneration||!isCurrent())return;
   if(item&&rects?.length){if(!proposal||Core.key(proposal)!==Core.key(item)||JSON.stringify(proposal.rects)!==JSON.stringify(rects.map(toDips)))await show(item,rects)}else closeHint();
  }catch{closeHint();reader?.stop();reader=null;}
  finally{busy=false}
 }
 ipcMain.handle('fri:inline',async(event,action,value)=>{
  const kind=[...windows].find(([,w])=>alive(w)&&w.webContents===event.sender)?.[0];
  if(!kind||event.senderFrame!==event.sender.mainFrame||event.senderFrame.url!==fileURL(filenames[kind]))throw Error('Untrusted Day window');
  const permitted={settings:['windows','state','enable','pause','forget','ocr','login','capture-request','capture-active','frame'],chip:['review','dismiss'],editor:['save','cancel']};
  if(!permitted[kind].includes(action))throw Error('Action unavailable');
  if(action==='windows')return list();if(action==='state')return notify();
  if(action==='capture-request'){if(!selected||!ocrAllowed||paused||locked)throw Error('Chọn cửa sổ và bật OCR trước.');captureRequest=selected.id;return selected.id}
  const canCapture=()=>!!selected&&ocrAllowed&&!paused&&!locked&&isCurrent()&&!sensitive&&Date.now()-observationAt<2200;
  if(action==='capture-active')return canCapture()?{sourceId:selected.id,generation:pollGeneration}:null;
  if(action==='frame'){
   if(!canCapture()||value?.sourceId!==selected.id||value.generation!==pollGeneration||!(value.bytes instanceof Uint8Array)||value.bytes.length>6*1024*1024)return false;
   const bytes=Buffer.from(value.bytes),image=nativeImage.createFromBuffer(bytes),size=image.getSize();
   if(!size.width||size.width>1600||!size.height||size.height>1600)return false;
   const hash=createHash('sha256').update(bytes).digest('hex');
   if(frame&&hash!==frame.hash)ocrResult=null;
   frame={sourceId:selected.id,at:Date.now(),bytes,hash,...size};return true;
  }
  if(action==='enable'){
   const source=(await list()).find(s=>s.id===value?.id);if(!source)throw Error('Chọn lại cửa sổ đang mở.');
   const hwnd=source.id.match(/^window:(\d+):/)?.[1];if(!hwnd)throw Error('Cửa sổ không được hỗ trợ.');
   forget();selected={...source,hwnd};ocrAllowed=value.ocr===true;persist();notify();menu();return true;
  }
  if(action==='pause'){pause();return true}if(action==='forget'){forget();return true}
  if(action==='ocr'){if(typeof value!=='boolean')throw Error('Invalid preference');ocrAllowed=value;persist();reset();if(!value)destroyReader();return notify()}
  if(action==='login'){if(typeof value!=='boolean')throw Error('Invalid preference');app.setLoginItemSettings({openAtLogin:value});return notify()}
  if(action==='dismiss'){if(proposal){suppressed.add(Core.key(proposal));if(suppressed.size>128)suppressed.delete(suppressed.values().next().value)}closeHint();return true}
  if(action==='review'){
   if(!proposal||proposal.sourceId!==selected?.id||paused||locked)throw Error('Gợi ý không còn hiệu lực.');
   const draft=proposal;reviewDraft=draft;windows.get('chip')?.close();overlay?.close();overlay=null;
   const area=screen.getDisplayMatching(draft.rects[0]).workArea,bounds=Core.placement(draft.rects[0],{width:408,height:560},area);
   make('editor',{...bounds,minWidth:320,minHeight:400,resizable:true,alwaysOnTop:true,skipTaskbar:false});return true;
  }
  if(action==='cancel'){windows.get('editor')?.close();if(proposal)suppressed.add(Core.key(proposal));closeHint();return true}
  if(action==='save'){
   if(!reviewDraft)throw Error('Gợi ý không còn hiệu lực.');
   let result;const draft=reviewDraft;
   try{await store.transaction(current=>{result=Core.addToState(current,value,draft,randomUUID());return result.state})}catch(error){if(error.code==='FRI_INLINE_OVERLAP')return {overlap:true,message:error.message};throw error}
   changed();suppressed.add(Core.key(draft));return {id:result.id,duplicate:result.duplicate};
  }
 });
 const suspend=()=>{locked=true;reset();destroyReader();notify()},resume=()=>{locked=false;reset();notify()};
 for(const event of ['suspend','lock-screen'])powerMonitor.on(event,suspend);
 for(const event of ['resume','unlock-screen'])powerMonitor.on(event,resume);
 return {open,active,shutdown(){quitting=true;clearInterval(timer);forget();for(const w of windows.values())if(alive(w))w.destroy();windows.clear();tray?.destroy();tray=null;ipcMain.removeHandler('fri:inline');for(const e of ['suspend','lock-screen'])powerMonitor.removeListener(e,suspend);for(const e of ['resume','unlock-screen'])powerMonitor.removeListener(e,resume)}};
}
module.exports={createInlineAssistant,blocked};
