'use strict';
const {app, BrowserWindow, ipcMain, Menu, dialog, shell, protocol, nativeTheme, session, screen, safeStorage, Notification} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const {createStore}=require('./store.cjs');
const {createWidgets}=require('./widgets.cjs');
const {createServices}=require('./services.cjs');
const {nativeGlass, attachGlass}=require('./glass.cjs');
const {autoUpdater} = require('electron-updater');

// A stable origin and userData directory keep calendar storage across installations.
app.setName('FRI');
app.setAppUserModelId('com.fri.calendar');
const testData = process.env.FRI_TEST_USER_DATA;
if (testData && process.env.FRI_TEST_MODE === '1') app.setPath('userData', path.resolve(testData));
protocol.registerSchemesAsPrivileged([{scheme:'app', privileges:{standard:true, secure:true, supportFetchAPI:true}}]);
const guideFile = path.join(__dirname, 'usage-guide.html');
const guideURL = require('node:url').pathToFileURL(guideFile).href;
const guideReceipt = path.join(app.getPath('userData'), 'usage-guide-read');
let guideCompleted = false;
let startAction = null;
let reviewWindow;
const startURL = 'app://fri/index.html';
const uiPath = path.join(__dirname, 'ui');
const isMac = process.platform === 'darwin';
const supportsAcrylic = process.platform === 'win32' && Number(os.release().split('.')[2]) >= 22621;
const material = nativeGlass ? 'liquid-glass' : isMac ? 'vibrancy' : supportsAcrylic ? 'acrylic' : 'solid';
let store, widgets, services, quitting=false;
let glassController, meetingAgent, inlineAssistant;
let win, updates, leaving=null, started=false, openWanted=false;

function trusted(event) {
  if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== startURL) throw new Error('Untrusted IPC sender');
}
const permittedLinks = new Set(['https://calendar.google.com/', 'https://open.spotify.com/', 'https://github.com/dakiemdarktharr/FRI', 'https://github.com/dakiemdarktharr/FRI/releases/latest']);
function openExternal(url) {
  if (typeof url !== 'string' || (!permittedLinks.has(new URL(url).href)&&!(new URL(url).protocol==='https:'&&new URL(url).hostname==='open.spotify.com'&&/^\/(track|album|episode)\/[A-Za-z0-9]+$/.test(new URL(url).pathname)))) throw new Error('External destination is not allowed');
  return shell.openExternal(url);
}
function emitState() { if(win&&!win.isDestroyed())win.webContents.send('fri:window-state',{maximized:win.isMaximized(),focused:win.isFocused()}); }
function windowAction(action) {
  if(!win||win.isDestroyed())return;
  switch(action){
    case 'minimize':win.minimize();break;
    case 'maximize':win.isMaximized()?win.unmaximize():win.maximize();break;
    case 'fullscreen':win.setFullScreen(!win.isFullScreen());break;
    case 'close':win.close();break;
    default:throw new Error('Unknown window action');
  }
}
function setGlass(enabled) {
  if(typeof enabled!=='boolean')throw new Error('Invalid material preference');
  if(glassController){glassController.setEnabled(enabled);return;}
  if(supportsAcrylic)win.setBackgroundMaterial(enabled?'acrylic':'none');
  if(isMac)win.setVibrancy(enabled?'under-window':null);
  win.setBackgroundColor(enabled&&material!=='solid'?'#00000000':'#151515');
}
function send(command){if(!guideCompleted || reviewWindow)return;if(command==='desktop-widget'){widgets?.select();return}
  // The Mac menu bar stays when the calendar window is closed or hidden.
  if(isMac&&!win?.isVisible()){showCalendar(command);return}
  win?.webContents.send('fri:command',command);}
function changed(){const payload=store.read();win?.webContents.send('fri:state',payload);widgets?.broadcast();}
function nativeMenu(){
  const item=(label,command,accelerator)=>({label,accelerator,click:()=>send(command)});
  const template=[
    ...(isMac?[{label:'FRI',submenu:[item('About FRI','about'),{type:'separator'},item('Settings…','settings','Cmd+,'),{type:'separator'},{role:'hide'},{role:'hideOthers'},{role:'unhide'},{type:'separator'},{role:'quit'}]}]:[]),
    {label:'File',submenu:[{label:'New plan',submenu:[item('Schedule','schedule','CommandOrControl+N'),item('One-time deadline','deadline')]},item('Add a source','intake'),item('Add ready plans','refresh'),item('Create FRI widget on desktop','desktop-widget'),{label:'Calendar backup',submenu:[item('Export calendar backup…','export'),item('Restore calendar backup…','import')]},{type:'separator'},{role:'close'}]},
    {label:'Edit',submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'},{type:'separator'},item('Search appointments','search','CommandOrControl+F'),item('Edit appointments','manage'),{label:'Planning tools',submenu:[item('Find time for a task','focus'),item('Calendar insights','insights'),item('Find time together','together')]},item('Settings','settings','CommandOrControl+,')]},
    {label:'View',submenu:[item('Toggle sidebar','sidebar','CommandOrControl+B'),item('My feed','day'),item('Week','week'),item('Month','month'),item('Year','year'),{type:'separator'},{role:'togglefullscreen'}]},
    {label:'Help',submenu:[item('Keyboard shortcuts','shortcuts'),{label:'Check for updates…',click:()=>send('updates')},item('About FRI','about')]}
  ];
  if(process.platform==='win32')template.find(menu=>menu.label==='Edit').submenu.push({label:'Day bên ngoài Fri…',click:()=>inlineAssistant?.open()});
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
// Edits wait in the renderer until they are written. Nothing may close it before that.
// A page that no longer answers cannot be saved, so it must not block leaving either.
function readyToLeave(){return leaving||=(async()=>{
  const target=win;let timer;
  try{
    if(target&&!target.isDestroyed()&&target.webContents.getURL()===startURL)
      await Promise.race([target.webContents.executeJavaScript('window.FRI_PREVIEW?.flush?.()'),new Promise(resolve=>{timer=setTimeout(resolve,10000)})]);
    await store?.settled().catch(()=>{});return true;
  }catch(error){
    if(target.isDestroyed())return true;
    target.show();const {response}=await dialog.showMessageBox(target,{type:'warning',title:'FRI',message:'Có thay đổi chưa lưu được',detail:error.message,buttons:['Ở lại','Thoát và bỏ thay đổi'],defaultId:0,cancelId:0});
    if(response!==1)return false;
    if(!target.isDestroyed())target.hide();return true;
  }finally{clearTimeout(timer)}
})().finally(()=>{leaving=null})}
function showCalendar(command){
  const ask=typeof command==='string'?command:null;
  if(!win){startAction=ask;createWindow();return}
  if(win.isMinimized())win.restore();win.show();win.focus();
  if(!ask)return;
  if(win.webContents.isLoadingMainFrame())startAction=ask;else win.webContents.send('fri:command',ask);
}
function createWindow({background=false}={}){
  const workArea=screen.getPrimaryDisplay().workAreaSize;
  const appearance=store.read().state?.settings;
  const glassEnabled=appearance?.workspaceAppearance===1&&appearance.glass===true;
  win=new BrowserWindow({
    width:Math.min(1440,Math.max(860,workArea.width-80)),height:Math.min(980,Math.max(640,workArea.height-80)),minWidth:640,minHeight:480,show:false,frame:false,roundedCorners:true,
    title:'FRI',autoHideMenuBar:true,backgroundColor:glassEnabled&&material!=='solid'?'#00000000':'#151515',
    ...(nativeGlass?{transparent:true}:supportsAcrylic?{backgroundMaterial:glassEnabled?'acrylic':'none'}:{}),
    ...(isMac?{vibrancy:glassEnabled?'under-window':null,visualEffectState:'active'}:{}),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,
      additionalArguments:[`--fri-version=${app.getVersion()}`,`--fri-material=${material}`]}
  });
  if(nativeGlass)glassController=attachGlass(win,glassEnabled);
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(({url})=>{try{openExternal(url)}catch{}return {action:'deny'};});
  win.webContents.on('will-navigate',(event,url)=>{if(url!==startURL)event.preventDefault();});
  win.webContents.on('will-attach-webview',event=>event.preventDefault());
  for(const event of ['maximize','unmaximize','focus','blur'])win.on(event,emitState);
  win.once('ready-to-show',()=>{if(!background&&!(process.env.FRI_TEST_MODE==='1'&&process.env.FRI_TEST_HIDDEN==='1'))win.show();emitState()});
  win.on('close',e=>{
    if(quitting)return;
    if(widgets?.count()||meetingAgent?.active()){e.preventDefault();win.hide();return}
    // Release the calendar renderer only after every pending edit is durable.
    // Day continues in this process against the same atomic encrypted store.
    e.preventDefault();const closing=win;closing.hide();if(leaving)return;
    readyToLeave().then(ok=>{if(ok&&win===closing&&!closing.isDestroyed()&&!closing.isVisible()&&!quitting)closing.destroy()});
  });
  win.on('closed',()=>{win=null});
  win.loadURL(guideCompleted ? startURL : guideURL);
}

if(!app.requestSingleInstanceLock()){app.quit();}else{
  app.on('second-instance',(_event,argv=[])=>{if(argv.includes('--day-background'))return;if(started)showCalendar();else openWanted=true});
  app.whenReady().then(async()=>{
    nativeTheme.themeSource='dark';
    store=createStore(app.getPath('userData'),safeStorage);
    try{await store.init()}catch(e){dialog.showErrorBox('FRI — Secure storage',e.message);app.quit();return}
    const csp=JSON.parse(fs.readFileSync(path.join(uiPath,'csp.json'),'utf8'));
    protocol.handle('app',request=>{
      const widgetFiles={'app://fri/widget.html':'widget.html','app://fri/widget-select.html':'widget-select.html'};
      if(widgetFiles[request.url]){const html=fs.readFileSync(path.join(__dirname,widgetFiles[request.url]),'utf8').replace(/\r\n?/g,'\n').replace('__SPOTIFY_LOGO__',()=>JSON.stringify(fs.readFileSync(path.join(__dirname,'ui/spotify-logo.svg'),'utf8'))).replace('<script>',()=>'<script>'+fs.readFileSync(path.join(__dirname,'ui/sound.js'),'utf8').replace(/\r\n?/g,'\n')+'\n'+fs.readFileSync(path.join(__dirname,'ui/palettes.js'),'utf8').replace(/\r\n?/g,'\n')+'\n').replace('<link rel="stylesheet" href="widget.css">',()=>'<style>'+fs.readFileSync(path.join(__dirname,'ui/typography-embedded.css'),'utf8')+fs.readFileSync(path.join(__dirname,'widget.css'),'utf8')+`body,button{font-family:BeVietnamPro,sans-serif}`+'</style>');const hash=require('node:crypto').createHash('sha256').update(html.match(/<script>([\s\S]*?)<\/script>/)[1]).digest('base64');return new Response(html,{headers:{'content-type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'sha256-"+hash+"'; style-src 'unsafe-inline'; font-src data:; img-src https://i.scdn.co https://*.spotifycdn.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}})}
      if(request.url!==startURL)return new Response('Not found',{status:404});
      return new Response(fs.readFileSync(path.join(uiPath,'index.html')),{headers:{'content-type':'text/html; charset=utf-8','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff'}});
    });
    // No renderer networking is needed for local calendar functionality.
    session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,callback)=>{const u=new URL(details.url);callback({cancel:!(details.resourceType==='image'&&u.protocol==='https:'&&(u.hostname==='i.scdn.co'||u.hostname.endsWith('.spotifycdn.com')))})});
    session.defaultSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
    session.defaultSession.setPermissionCheckHandler(()=>false);
    ipcMain.handle('fri:window',(e,action)=>{trusted(e);windowAction(action)});
    ipcMain.handle('fri:glass',(e,enabled)=>{trusted(e);setGlass(enabled)});
    ipcMain.handle('fri:external',(e,url)=>{trusted(e);return openExternal(url)});
    updates=require('./updates.cjs').createUpdates({updater:autoUpdater,version:app.getVersion(),platform:process.platform,packaged:app.isPackaged,testMode:process.env.FRI_TEST_MODE==='1',
      publish:state=>{if(win&&!win.isDestroyed())win.webContents.send('fri:update-state',state)},
      openReleases:()=>openExternal('https://github.com/dakiemdarktharr/FRI/releases/latest'),
      confirmInstall:async()=>{const choice=await dialog.showMessageBox(win,{type:'question',message:'Restart Fri to install the update?',detail:'Your calendar and settings stay on this device.',buttons:['Restart and install','Later'],defaultId:1,cancelId:1});return choice.response===0},
      prepareInstall:async()=>{if(!win||win.isDestroyed())throw Error('Calendar window is unavailable');await win.webContents.executeJavaScript('if (typeof window.FRI_PREVIEW?.flush !== "function") throw Error("Calendar is not ready"); window.FRI_PREVIEW.flush();');await store.settled()}
    });
    ipcMain.handle('fri:updates',(e,action='check')=>{trusted(e);return updates.call(action)});
    services=createServices({store,changed});
    ipcMain.handle('fri:load-state',e=>{trusted(e);return store.read()});
    ipcMain.handle('fri:save-state',async(e,base,next,replace)=>{trusted(e);const result=await store.commit(base,next,replace===true);changed();return result});
    ipcMain.handle('fri:inline-create',async(e,input,text)=>{trusted(e);const core=require('./ui/inline-capture.cjs'),proposal=core.analyze(text);if(!proposal)throw Error('Không còn dữ kiện lịch hợp lệ.');let result;try{await store.transaction(current=>{result=core.addToState(current,input,proposal,require('node:crypto').randomUUID());return result.state})}catch(error){return {error:error.message,code:error.code||'INVALID_DRAFT'}}changed();return result});
    ipcMain.handle('fri:widget',e=>{trusted(e);return widgets.select()});
    ipcMain.handle('fri:service',async(e,action,input)=>{trusted(e);return services.call(action,input)});
    widgets=createWidgets({store,getMain:()=>win,showMain:showCalendar,onChange:changed,onService:(action,input)=>{const settings=store.read().state.settings;return services.call(action,action==='maps'?settings.mapsRegion:input)}});
    if(process.platform==='win32'){
      inlineAssistant=require('./inline-assistant.cjs').createInlineAssistant({store,changed,showCalendar});
      ipcMain.handle('fri:inline-open',e=>{trusted(e);inlineAssistant.open();});
    }
    if(!isMac){
      meetingAgent=require('./meeting-agent.cjs').createMeetingAgent({showCalendar,getTheme:()=>store.read().state?.settings?.theme||'system',review:suggestion=>{
        showCalendar();
        const target=win.webContents;
        const sendReview=()=>{if(!target.isDestroyed())target.send('fri:meeting-review',suggestion);};
        if(target.isLoadingMainFrame())target.once('did-finish-load',sendReview);else sendReview();
      }});
      ipcMain.handle('fri:meeting-open',e=>{trusted(e);meetingAgent.open();});
    }
    guideCompleted = fs.existsSync(guideReceipt);
    ipcMain.handle('fri:take-start-action', event => { trusted(event); const action=startAction; startAction=null; return action; });
    ipcMain.handle('fri:guide-finish', (event, action='explore') => {
      const first=event.sender===win?.webContents && event.senderFrame===win.webContents.mainFrame && event.senderFrame.url===guideURL;
      const replay=event.sender===reviewWindow?.webContents && event.senderFrame===reviewWindow.webContents.mainFrame && event.senderFrame.url===guideURL+'#review';
      if ((!first&&!replay)||!['explore','sample','schedule'].includes(action)) throw new Error('Invalid first-plan action');
      if(replay){setTimeout(()=>{reviewWindow?.close();if(action!=='explore')win?.webContents.send('fri:command',action)},0);return;}
      fs.writeFileSync(guideReceipt, '');
      guideCompleted = true;
      startAction=action==='explore'?null:action;
      return win.loadURL(startURL).then(() => { widgets.restore(); meetingAgent?.resume(); });
    });
    ipcMain.handle('fri:guide-open', event => {
      trusted(event);
      if (reviewWindow) { reviewWindow.focus(); return; }
      reviewWindow = new BrowserWindow({
        parent: win, modal: true, title: 'Start with one plan · Fri', width: 660, height: 740,
        minWidth: 420, minHeight: 340, autoHideMenuBar: true, show: false,
        webPreferences: {preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false}
      });
      reviewWindow.removeMenu();
      reviewWindow.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
      reviewWindow.webContents.on('will-navigate', event => event.preventDefault());
      reviewWindow.once('ready-to-show', () => reviewWindow?.show());
      reviewWindow.once('closed', () => { reviewWindow = undefined; });
      return reviewWindow.loadFile(guideFile, {hash: 'review'});
    });
    started=true;nativeMenu();if(openWanted||!(process.argv.includes('--day-background')&&guideCompleted&&inlineAssistant?.active()&&store.read().state))createWindow();updates.start();
    if (guideCompleted) { widgets.restore(); meetingAgent?.resume(); }
    app.on('activate',()=>showCalendar());
  });
  app.on('window-all-closed',()=>{if(!isMac&&!inlineAssistant?.active()&&!meetingAgent?.active()&&!widgets?.count())app.quit()});
  app.on('before-quit',e=>{if(quitting)return;e.preventDefault();if(leaving)return leaving.then(ok=>{if(ok&&!quitting)app.quit()});readyToLeave().then(ok=>{if(!ok||quitting)return;quitting=true;meetingAgent?.shutdown();inlineAssistant?.shutdown();const placed=widgets?.cleanup();services?.stop();updates?.stop();glassController?.destroy();nativeGlass?.shutdown();Promise.allSettled([placed]).then(()=>store?.settled()).catch(()=>{}).finally(()=>app.quit())})});
}
