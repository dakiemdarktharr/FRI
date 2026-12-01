const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),fsSync=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const source=fsSync.readFileSync(path.join(__dirname,'source-browser.cjs'),'utf8');
const canceled=()=>Object.assign(Error('Source reading canceled.'),{code:'FRI_SOURCE_CANCELLED'});
async function fixture(t,overrides={}){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'fri-source-cancel-'));t.after(async()=>{const resolved=await fs.realpath(directory),temporary=await fs.realpath(os.tmpdir());if(!resolved.startsWith(temporary+path.sep)||!path.basename(resolved).startsWith('fri-source-cancel-'))throw Error('Unsafe fixture cleanup');await fs.rm(resolved,{recursive:true,force:true})});
 const windows=[],sessions=new Map();let windowReady;const created=new Promise(resolve=>windowReady=resolve);
 const makeSession=()=>({cookies:{get:async()=>[{name:'test-cookie',value:'synthetic-only',domain:'school.example',path:'/',secure:true,hostOnly:true}],set:async()=>{},flushStore:async()=>{}},webRequest:{onBeforeRequest(){}},on(){},setPermissionRequestHandler(){},setPermissionCheckHandler(){},clearStorageData:async()=>{},clearCache:async()=>{}});
 class BrowserWindow extends EventEmitter{constructor(options){super();this.options=options;this.webContents=new EventEmitter();this.webContents.session=options.webPreferences.session;this.webContents.setWindowOpenHandler=()=>{};this.webContents.executeJavaScript=async()=>({state:'ready',text:'Synthetic calendar',url:this.url,title:'Synthetic page',links:[]});this.webContents.getURL=()=>this.url;this.webContents.navigationHistory={canGoBack:()=>false};windows.push(this);windowReady(this)}loadURL(url){this.url=url;queueMicrotask(()=>this.webContents.emit('dom-ready'));return Promise.resolve()}setMenu(menu){this.menu=menu}setTitle(){}isDestroyed(){return !!this.destroyed}destroy(){this.destroyed=true;this.emit('closed')}close(){this.destroy()}reload(){}}
 const electron={BrowserWindow,Menu:{buildFromTemplate:value=>value},dialog:{showMessageBox:async()=>({response:0})},session:{fromPartition:key=>{if(!sessions.has(key))sessions.set(key,makeSession());return sessions.get(key)}},safeStorage:{isAsyncEncryptionAvailable:async()=>true,encryptStringAsync:async value=>Buffer.from(value),decryptStringAsync:async bytes=>({result:bytes.toString()})},...overrides.electron};
 const publicSource={validateSourceUrl:async input=>({url:new URL(input)}),readPublicDetails:async input=>({state:'ready',url:input,text:'Synthetic calendar',links:[]}),...overrides.publicSource};
 const module={exports:{}};vm.runInNewContext(source,{module,exports:module.exports,require:name=>name==='electron'?electron:name==='./public-source.cjs'?publicSource:name.startsWith('./')?require(path.join(__dirname,name)):require(name),URL,Buffer,AbortController,process,setTimeout,clearTimeout,setInterval,clearInterval,console});
 return {directory,windows,sessions,created,api:module.exports.createSourceBrowser({directory}),partitionFor:module.exports.partitionFor,electron};
}
test('cancel aborts public source request and prevents late results from publishing',async t=>{
 let started;const ready=new Promise(resolve=>started=resolve),h=await fixture(t,{publicSource:{readPublicDetails:(_url,_depth,{signal})=>new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(canceled()),{once:true});started()})}});
 const result=h.api.read('https://school.example/calendar');await ready;h.api.close();await assert.rejects(result,{code:'FRI_SOURCE_CANCELLED'});assert.equal(h.windows.length,0);
});
test('cancel stops linked-page traversal instead of creating work for the remaining links',async t=>{
 const calls=[];let started;const ready=new Promise(resolve=>started=resolve),h=await fixture(t,{publicSource:{readPublicDetails:(url,_depth,{signal})=>{calls.push(url);if(calls.length===1)return Promise.resolve({state:'ready',url,text:'Calendar links',links:[1,2,3].map(id=>({title:'Calendar '+id,url:'https://school.example/calendar/view.php?id='+id}))});return new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(canceled()),{once:true});started()})}}});
 const result=h.api.related('https://school.example/calendar');await ready;h.api.close();await assert.rejects(result,{code:'FRI_SOURCE_CANCELLED'});assert.equal(calls.length,2);
});
test('cancellation during address validation prevents a later hidden browser window',async t=>{
 let finish;const h=await fixture(t,{publicSource:{validateSourceUrl:input=>new Promise(resolve=>finish=()=>resolve({url:new URL(input)}))}}),result=h.api.open('https://school.example/calendar');h.api.close();finish();await assert.rejects(result,{code:'FRI_SOURCE_CANCELLED'});assert.equal(h.windows.length,0);
});
test('revoking a source waits for an in-flight encrypted session write then removes its late data',async t=>{
 let encryptStarted,finish;const ready=new Promise(resolve=>encryptStarted=resolve),h=await fixture(t,{electron:{safeStorage:{isAsyncEncryptionAvailable:async()=>true,decryptStringAsync:async bytes=>({result:bytes.toString()}),encryptStringAsync:value=>new Promise(resolve=>{finish=()=>resolve(Buffer.from(value));encryptStarted()})}}});
 const open=h.api.open('https://school.example/calendar'),window=await h.created;
 // Explicit source consent action, with synthetic session contents only.
 while(!window.menu)await new Promise(resolve=>setImmediate(resolve));const consent=window.menu[0].click();await ready;
 const forget=h.api.forget('https://school.example');finish();await forget;await consent;assert.equal((await open).state,'canceled');assert.equal((await h.api.list()).length,0);assert.equal((await fs.readdir(h.directory)).some(file=>file.endsWith('.cookies.encrypted')),false);
});
for(const method of ['cancel-menu','window-close'])test(method+' aborts an in-flight sign-in save before its late encryption result is committed',async t=>{
 let encryptStarted,finish;const ready=new Promise(resolve=>encryptStarted=resolve),h=await fixture(t,{electron:{safeStorage:{isAsyncEncryptionAvailable:async()=>true,decryptStringAsync:async bytes=>({result:bytes.toString()}),encryptStringAsync:value=>new Promise(resolve=>{finish=()=>resolve(Buffer.from(value));encryptStarted()})}}});
 const open=h.api.open('https://school.example/calendar'),window=await h.created;
 while(!window.menu)await new Promise(resolve=>setImmediate(resolve));const consent=window.menu[0].click();await ready;
 if(method==='cancel-menu')window.menu.find(item=>item.label==='Cancel import').click();else window.close();
 assert.equal((await open).state,'canceled');finish();await consent;
 assert.equal((await h.api.list()).length,0);assert.deepEqual(await fs.readdir(h.directory),[]);
});
test('corrupt connection metadata is preserved while revocation still removes the specified sign-in',async t=>{const h=await fixture(t),file=path.join(h.directory,'source-sessions.json'),cookie=path.join(h.directory,h.partitionFor('https://school.example').replace('persist:','')+'.cookies.encrypted');await fs.writeFile(file,'broken metadata');await fs.writeFile(cookie,'synthetic encrypted session');await assert.rejects(h.api.list(),/not been replaced/);await assert.rejects(h.api.forget('https://school.example'),/sign-in was removed.*not been replaced/);assert.equal(await fs.readFile(file,'utf8'),'broken metadata');await assert.rejects(fs.access(cookie),{code:'ENOENT'})});
test('public reader destroys the injected pending HTTP request handle on cancellation',async()=>{
 const https=require('node:https'),dns=require('node:dns/promises'),get=https.get,lookup=dns.lookup;let requested,destroyed=false;const started=new Promise(resolve=>requested=resolve);
 try{dns.lookup=async()=>[{address:'93.184.216.34',family:4}];https.get=()=>{const request=new EventEmitter();request.destroy=()=>{destroyed=true};requested();return request};const controller=new AbortController(),result=require('./public-source.cjs').readPublicDetails('https://example.com/calendar',0,{signal:controller.signal});await started;controller.abort();await assert.rejects(result,{code:'FRI_SOURCE_CANCELLED'});assert.equal(destroyed,true)}finally{https.get=get;dns.lookup=lookup}
});
