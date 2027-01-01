const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {createStore,merge,validate}=require('./store.cjs'),{relocateIcons,intersects}=require('./widget-layout.cjs');
const task=(id='a')=>({id,title:'Private meeting',date:'2026-11-23',time:'09:00',duration:60,category:'Work',location:'Private place',notes:'Private notes',done:false});
const state=()=>({version:1,tasks:[task()],settings:{glass:true},tabs:['2026-11-23'],finished:[],widgets:['upnext']});
test('field merge preserves simultaneous widget completion and settings edits',()=>{const base=state(),live=state(),next=state();live.tasks[0].done=true;next.settings.glass=false;next.tasks[0].notes='Edited note';const merged=merge(live,base,next);assert.equal(merged.tasks[0].done,true);assert.equal(merged.tasks[0].notes,'Edited note');assert.equal(merged.settings.glass,false)});
test('deleted tasks are not resurrected by a stale window',()=>{const base=state(),live=state(),next=state();live.tasks=[];next.settings.glass=false;assert.deepEqual(merge(live,base,next).tasks,[])});
test('atomic encrypted store survives reopening and rejects corrupt ciphertext',async()=>{const folder=await fs.mkdtemp(path.join(os.tmpdir(),'fri-store-')),key=crypto.randomBytes(32);const secure={isAsyncEncryptionAvailable:async()=>true,encryptStringAsync:async text=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);return Buffer.concat([iv,...(()=>{const bytes=Buffer.concat([c.update(text),c.final()]);return [c.getAuthTag(),bytes]})()])},decryptStringAsync:async bytes=>{const d=crypto.createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));d.setAuthTag(bytes.subarray(12,28));return {result:Buffer.concat([d.update(bytes.subarray(28)),d.final()]).toString(),shouldReEncrypt:false}}};const s=createStore(folder,secure);await s.init();await s.commit(null,state());const encrypted=await fs.readFile(path.join(folder,'calendar.v1.encrypted'));assert.equal(encrypted.includes(Buffer.from('Private meeting')),false);const reopened=createStore(folder,secure);await reopened.init();assert.equal(reopened.read().state.tasks[0].title,'Private meeting');await fs.writeFile(path.join(folder,'calendar.v1.encrypted'),'broken');await assert.rejects(createStore(folder,secure).init(),/không bị ghi đè/);assert.equal(await fs.readFile(path.join(folder,'calendar.v1.encrypted'),'utf8'),'broken')});
test('invalid appointments cannot enter the native store',()=>{for(const change of [{id:'<script>'},{date:'2026-02-30'},{time:'27:00'},{title:''},{duration:-2}]){const s=state();Object.assign(s.tasks[0],change);assert.throws(()=>validate(s))}});
test('edge-trapped icons move to a free position on the other side',()=>{const widget={x:0,y:0,width:170,height:200},icons=[{id:1,x:10,y:10},{id:2,x:180,y:0}];const moves=relocateIcons(icons,[widget],{x:0,y:0,width:500,height:400},{width:80,height:80});assert.equal(moves.length,1);assert.equal(moves[0].id,1);assert.ok(moves[0].to.x>=170||moves[0].to.y>=200);assert.equal(intersects({...moves[0].to,width:80,height:80},widget),false)});
test('no available icon space leaves existing positions unchanged',()=>assert.deepEqual(relocateIcons([{id:1,x:0,y:0}],[{x:0,y:0,width:100,height:100}],{x:0,y:0,width:100,height:100}),[]));

test('icon reflow can use a second display without placing icons in the gap',()=>{const areas=[{x:0,y:0,width:100,height:100},{x:200,y:0,width:200,height:100}],moves=relocateIcons([{id:1,x:0,y:0}],[areas[0]],areas,{width:80,height:80});assert.equal(moves.length,1);assert.equal(moves[0].to.x,200)});

test('concurrent changes to different parts of one appointment time conflict',()=>{
 const base=state(),live=state(),next=state();live.tasks[0].date='2026-11-24';next.tasks[0].time='11:00';
 assert.throws(()=>merge(live,base,next),{code:'FRI_STALE_STATE'});
 next.tasks[0].date='2026-11-24';next.tasks[0].time='09:00';next.tasks[0].notes='fine';
 assert.deepEqual(merge(live,base,next).tasks,next.tasks);
});
test('widget order comes back with a backup',()=>{
 const base={...state(),widgets:['upnext','weather']},next={...base,widgets:['weather','upnext']};
 assert.deepEqual(merge(base,base,next).widgets,next.widgets);
 const without={...next};delete without.widgets;
 assert.equal(merge(base,base,without).widgets,undefined);
});

test('review: excluded application names survive restart at the length limit',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),C=require('../preview/inline-capture.cjs');
 let data='{}', handler, frame;
 class BrowserWindow {
  constructor(){this.webContents={setWindowOpenHandler(){},on(){},getURL(){return ''},send(){}}}
  removeMenu(){} on(){} loadURL(url){frame={url};this.webContents.mainFrame=frame;this.sender=this.webContents;BrowserWindow.last=this;return Promise.resolve()}
  isDestroyed(){return false} show(){} focus(){} moveTop(){}
 }
 const electron={BrowserWindow,app:{isPackaged:true,getPath:()=>'.',setAccessibilitySupportEnabled(){}},ipcMain:{handle:(_,fn)=>handler=fn},powerMonitor:{on(){}},Tray:class{on(){}setToolTip(){}setContextMenu(){}},Menu:{buildFromTemplate(){}},nativeTheme:{}};
 const mem={readFileSync:()=>data,writeFileSync:(_,d)=>data=d,renameSync(){}};
 const sandbox={__dirname:'.',module:{},process:{platform:'win32',env:{}},setInterval(){return 1},require:name=>name==='electron'?electron:name==='node:fs'?mem:name==='./ui/inline-capture.cjs'?C:require(name)};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'inline-assistant.cjs'),'utf8'),sandbox);
 const boot=()=>sandbox.module.exports.createInlineAssistant({}).open(),call=(op,input)=>handler({sender:BrowserWindow.last.sender,senderFrame:frame},op,input);

 const names=['a'.repeat(99),'b'.repeat(100)];boot();await call('exclude',names);
 await assert.rejects(call('exclude',['c'.repeat(101)]));boot();assert.deepEqual(Array.from((await call('state')).excluded),names);
});
