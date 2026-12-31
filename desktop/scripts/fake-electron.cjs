'use strict';
// Test helper: runs the real main-process modules against a small stand-in for Electron,
// so window, tray and quit order can be checked in milliseconds. Not part of the app.
const Module=require('node:module'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{EventEmitter}=require('node:events');
const desktop=path.resolve(__dirname,'..');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,label='condition'){for(let i=0;i<400;i++){if(await check())return;await sleep(10)}throw Error('Timed out: '+label)}
const safeStorage={isAsyncEncryptionAvailable:async()=>true,encryptStringAsync:async text=>Buffer.from('test:'+text),decryptStringAsync:async bytes=>({result:bytes.toString().slice(5),shouldReEncrypt:false})};
const task=(id,date,time,extra={})=>({id,title:'Lịch '+id,date,time,duration:30,category:'Personal',location:'',notes:'',done:false,...extra});
const calendar=(tasks=[],settings={})=>({version:1,tasks,settings,tabs:[],finished:[]});
function fake(t,{closeDelay=0}={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'fri-fake-')),stubs={},windows=[],handlers=new Map(),trays=[],log=[],dialogs=[],env={...process.env},argv=[...process.argv];
 class Window extends EventEmitter{
  constructor(options){super();this.options=options;this.visible=false;this.dead=false;this.sent=[];this.box={x:options.x||0,y:options.y||0,width:options.width||800,height:options.height||600};const self=this;
   this.webContents=Object.assign(new EventEmitter(),{mainFrame:{url:''},loading:true,setWindowOpenHandler(){},send(...message){self.sent.push(message)},getURL(){return this.mainFrame.url},isLoadingMainFrame(){return this.loading},isDestroyed:()=>self.dead,executeJavaScript:async code=>{log.push(['script',code]);return self.script?.(code)}});windows.push(this)}
  loadURL(url){this.webContents.mainFrame.url=url;return sleep(1).then(()=>{if(this.dead)return;this.webContents.loading=false;this.webContents.emit('dom-ready');this.webContents.emit('did-finish-load');this.emit('ready-to-show')})}
  loadFile(file){return this.loadURL('file:///'+file)}
  getBounds(){return {...this.box}}setBounds(box){this.box={...this.box,...box}}
  isDestroyed(){return this.dead}isVisible(){return this.visible}isFocused(){return false}isMinimized(){return false}isMaximized(){return false}
  show(){this.visible=true}showInactive(){this.visible=true}hide(){this.visible=false}focus(){}restore(){}reload(){}moveTop(){}setAlwaysOnTop(){}setIgnoreMouseEvents(){}setEnabled(){}removeMenu(){}setMenuBarVisibility(){}setMenu(menu){this.menu=menu}setTitle(){}setBackgroundMaterial(){}setBackgroundColor(){}
  close(){if(this.dead)return;let stopped=false;this.emit('close',{preventDefault(){stopped=true}});if(stopped)return;if(closeDelay)setTimeout(()=>this.destroy(),closeDelay);else this.destroy()}
  destroy(){if(this.dead)return;this.dead=true;this.visible=false;this.emit('closed');if(windows.every(w=>w.dead))app.emit('window-all-closed')}
 }
 const area={x:0,y:0,width:1440,height:1000},display={bounds:area,workArea:area,workAreaSize:area};
 const app=Object.assign(new EventEmitter(),{isPackaged:false,exited:false,login:new Map(),loginReads:0,setName(){},setAppUserModelId(){},setPath(){},getPath:()=>directory,getAppPath:()=>desktop,getVersion:()=>'0.0.0',requestSingleInstanceLock:()=>true,whenReady:()=>sleep(1),setAccessibilitySupportEnabled(){},
  quit(){let stopped=false;app.emit('before-quit',{preventDefault(){stopped=true}});if(!stopped)app.exited=true},
  setLoginItemSettings({name='com.fri.calendar',args=[],openAtLogin}){if(openAtLogin)app.login.set(name,{name,args,scope:'user',enabled:true});else app.login.delete(name)},
  getLoginItemSettings(){app.loginReads++;return {openAtLogin:app.login.size>0,launchItems:[...app.login.values()]}}});
 class Tray extends EventEmitter{constructor(){super();trays.push(this)}setToolTip(){}setContextMenu(menu){this.menu=menu}destroy(){}item(pattern){return this.menu.find(item=>pattern.test(item.label||''))}}
 const session=()=>Object.assign(new EventEmitter(),{jar:[],webRequest:{onBeforeRequest(){}},setPermissionRequestHandler(){},setPermissionCheckHandler(){},setDisplayMediaRequestHandler(){},cookies:{get:async()=>[],set:async()=>{},flushStore:async()=>{}},clearCache:async()=>{},clearStorageData:async()=>{}}),sessions=new Map();
 const electron={app,BrowserWindow:Window,Tray,safeStorage,Menu:{buildFromTemplate:template=>template,setApplicationMenu(){}},nativeImage:{createFromPath:()=>({resize:()=>({})})},protocol:{registerSchemesAsPrivileged(){},handle(){}},nativeTheme:{shouldUseDarkColors:false},shell:{openExternal:async()=>{},openPath:async()=>''},powerMonitor:new EventEmitter(),desktopCapturer:{getSources:async()=>[]},
  dialog:{answer:0,showErrorBox:(...message)=>dialogs.push(message),showMessageBox:async(...message)=>{dialogs.push(message);return {response:electron.dialog.answer}}},
  ipcMain:{handle:(name,fn)=>handlers.set(name,fn),removeHandler:name=>handlers.delete(name)},
  session:{defaultSession:session(),fromPartition:name=>{if(!sessions.has(name))sessions.set(name,session());return sessions.get(name)}},
  screen:{getPrimaryDisplay:()=>display,getDisplayMatching:()=>display,getDisplayNearestPoint:()=>display,getAllDisplays:()=>[display],getCursorScreenPoint:()=>({x:0,y:0}),screenToDipRect:(_window,rect)=>rect,dipToScreenRect:(_window,rect)=>rect},
  Notification:Object.assign(class{show(){}},{isSupported:()=>true})};
 stubs.electron=electron;
 const load=Module._load;Module._load=function(id,...rest){return Object.hasOwn(stubs,id)?stubs[id]:load.call(this,id,...rest)};
 const forget=()=>{for(const file of Object.keys(require.cache))if(path.dirname(file)===desktop&&!/\.test\.cjs$/.test(file))delete require.cache[file]};forget();
 t.after(async()=>{app.quit();await sleep(30);for(const window of windows)window.destroy();Module._load=load;forget();for(const key of Object.keys(process.env))if(!(key in env))delete process.env[key];Object.assign(process.env,env);process.argv.splice(0,process.argv.length,...argv);fs.rmSync(directory,{recursive:true,force:true})});
 const at=name=>path.join(directory,name);
 return {electron,app,windows,trays,handlers,log,dialogs,stubs,directory,at,load:name=>require(path.join(desktop,name)),
  open:suffix=>windows.filter(w=>!w.dead&&(!suffix||w.webContents.getURL().endsWith(suffix))),
  tray:pattern=>trays.find(tray=>tray.menu?.some(item=>pattern.test(item.label||''))),
  invoke:async(window,name,...values)=>handlers.get(name)({sender:window.webContents,senderFrame:window.webContents.mainFrame},...values),
  async saved(){const store=this.load('store.cjs').createStore(directory,safeStorage);return (await store.init()).state},
  async start({state=calendar(),day,background=false}={}){
   process.env.FRI_TEST_MODE='1';process.env.FRI_TEST_HIDDEN='1';fs.writeFileSync(at('usage-guide-read'),'');
   if(day)fs.writeFileSync(at('inline-preferences.json'),JSON.stringify({automatic:true,paused:true,login:false,mode:'typing',...day}));
   const store=this.load('store.cjs').createStore(directory,safeStorage);await store.init();await store.commit(null,state);
   stubs['./windows-desktop.cjs']={windowsDesktop:()=>null};stubs['electron-updater']={autoUpdater:new EventEmitter()};stubs['./glass.cjs']={nativeGlass:null};stubs['./services.cjs']={createServices:()=>({stop(){},call(){}})};stubs['./meeting-agent.cjs']={createMeetingAgent:()=>({active:()=>false,resume(){},shutdown(){},open(){}})};
   if(background)process.argv.push('--day-background');this.load('main.cjs');
  }};
}
module.exports={fake,sleep,until,safeStorage,task,calendar};
