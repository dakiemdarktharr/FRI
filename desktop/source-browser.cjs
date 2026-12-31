'use strict';
const {BrowserWindow,Menu,session,dialog,safeStorage}=require('electron'),fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {validateSourceUrl,readPublicDetails}=require('./public-source.cjs');
const partitionFor=origin=>'persist:fri-source-'+crypto.createHash('sha256').update(origin).digest('hex').slice(0,24);
const {relatedLinks,isCalendarView,READ_PAGE}=require('./source-policy.cjs');
function createSourceBrowser({directory}){
 const file=path.join(directory,'source-sessions.json'),windows=new Set(),guarded=new Set();
 let generation=0,cookieQueue=Promise.resolve();const operations=new Set(),revoking=new Set();
 const withCookies=work=>{const operation=cookieQueue.then(work);cookieQueue=operation.catch(()=>{});return operation};
 const cancelled=()=>Object.assign(Error('Source reading canceled.'),{code:'FRI_SOURCE_CANCELLED'});
 const check=operation=>{if(operation&&(operation.generation!==generation||operation.signal.aborted))throw cancelled()};
 async function run(work){const controller=new AbortController(),operation={generation,signal:controller.signal,cancel:()=>controller.abort()};operations.add(controller);try{check(operation);return await work(operation)}finally{operations.delete(controller)}}
 function cancel(){generation++;for(const controller of operations)controller.abort();operations.clear();for(const window of windows)if(!window.isDestroyed())window.destroy()}
 const atomic=async(file,bytes,operation)=>{check(operation);const temporary=file+'.'+crypto.randomUUID()+'.pending';try{await fs.writeFile(temporary,bytes,{mode:0o600});check(operation);await fs.rename(temporary,file)}finally{await fs.unlink(temporary).catch(()=>{})}};
 const cookieFile=origin=>path.join(directory,partitionFor(origin).replace('persist:','')+'.cookies.encrypted');
 async function persistCookies(origin,s,operation,host=''){check(operation);if(!await safeStorage.isAsyncEncryptionAvailable())throw Error('Unlock the system keychain to remember this sign-in.');check(operation);const bytes=await safeStorage.encryptStringAsync(JSON.stringify((await s.cookies.get({})).filter(cookie=>{const domain=cookie.domain.replace(/^\./,'');return !host||host===domain||host.endsWith('.'+domain)})));check(operation);await atomic(cookieFile(origin),bytes,operation);check(operation);await s.cookies.flushStore()}
 async function restoreCookies(origin,s){try{const decoded=await safeStorage.decryptStringAsync(await fs.readFile(cookieFile(origin)));for(const c of JSON.parse(decoded.result)){if(c.expirationDate&&c.expirationDate<Date.now()/1000)continue;const hostname=c.domain.replace(/^\./,'');const item={url:(c.secure?'https:':'http:')+'//'+hostname+(c.path||'/'),name:c.name,value:c.value,path:c.path,secure:c.secure,httpOnly:c.httpOnly,sameSite:c.sameSite};if(!c.hostOnly)item.domain=c.domain;if(c.expirationDate)item.expirationDate=c.expirationDate;await s.cookies.set(item)}}catch(e){if(e.code!=='ENOENT')throw Error('This saved sign-in could not be unlocked. Reconnect the source.')}}
 const readList=async()=>{try{const values=JSON.parse(await fs.readFile(file,'utf8'));if(!Array.isArray(values)||values.length>100||values.some(value=>{try{const url=new URL(value);return typeof value!=='string'||url.protocol!=='https:'||url.username||url.password||url.origin!==value}catch{return true}}))throw Error('Invalid source list');return values}catch(error){if(error.code==='ENOENT')return [];throw Error('Saved source connections could not be read. They have not been replaced.')}};
 async function remember(origin,operation){check(operation);const values=await readList();check(operation);if(!values.includes(origin)){if(values.length>=100)throw Error('Remove an unused source connection before adding another.');values.push(origin);await atomic(file,JSON.stringify(values),operation)}}
 function isolate(origin){const partition=partitionFor(origin),s=session.fromPartition(partition);if(guarded.has(partition))return s;guarded.add(partition);
  s.setPermissionRequestHandler((_w,_p,cb)=>cb(false));s.setPermissionCheckHandler(()=>false);
  s.on('will-download',(event)=>event.preventDefault());
  const cache=new Map();s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','file://*/*','ftp://*/*']},async(d,cb)=>{try{const u=new URL(d.url);if(u.protocol!=='https:'){cb({cancel:true});return}const until=cache.get(u.origin)||0;if(until<Date.now()){await validateSourceUrl(u.origin);cache.set(u.origin,Date.now()+30000)}cb({cancel:false})}catch{cb({cancel:true})}});
  return s;
 }
 async function make(url,visible,operation){const {url:u}=await validateSourceUrl(url,{signal:operation?.signal});check(operation);if(revoking.has(u.origin))throw cancelled();const s=isolate(u.origin);await withCookies(async()=>{check(operation);await restoreCookies(u.origin,s);check(operation)});check(operation);const w=new BrowserWindow({title:'FRI source · '+u.hostname,width:1100,height:800,show:visible&&process.env.FRI_TEST_HIDDEN!=='1',autoHideMenuBar:false,webPreferences:{session:s,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,spellcheck:false}});windows.add(w);w.on('closed',()=>windows.delete(w));w.webContents.on('will-attach-webview',e=>e.preventDefault());
  w.webContents.setWindowOpenHandler(({url:next})=>{validateSourceUrl(next).then(()=>w.loadURL(next)).catch(()=>{});return {action:'deny'}});
  w.webContents.on('will-navigate',(e,to)=>{try{if(new URL(to).protocol!=='https:')e.preventDefault()}catch{e.preventDefault()}});
  w.webContents.on('did-navigate',(_e,to)=>{try{w.setTitle('FRI source · '+new URL(to).origin)}catch{}});
  return {w,s,origin:u.origin};
 }
 async function capture(w,operation){check(operation);const result=await w.webContents.executeJavaScript(READ_PAGE);check(operation);const {url}=await validateSourceUrl(result.url,{signal:operation?.signal});check(operation);result.origin=url.origin;return result}
 async function ready(w,operation){let previous='',stable=0,result;for(let i=0;i<24;i++){check(operation);result=await capture(w,operation);if(result.state!=='ready')return result;if(result.text===previous&&result.text.trim())stable++;else stable=0;if(stable>=2)return result;previous=result.text;await new Promise(r=>setTimeout(r,250))}check(operation);return result}
 async function load(w,url,operation){
  check(operation);
  // Read at DOM-ready: analytics/media must not hold a usable calendar hostage.
  await new Promise((resolve,reject)=>{let done=false;const finish=error=>{if(done)return;done=true;clearTimeout(timer);w.webContents.removeListener('dom-ready',onReady);operation?.signal.removeEventListener('abort',onAbort);error?reject(error):resolve()};const onReady=()=>finish(),onAbort=()=>finish(cancelled());const timer=setTimeout(()=>finish(Error('Source loading timed out. Open it to retry.')),20000);operation?.signal.addEventListener('abort',onAbort,{once:true});w.webContents.once('dom-ready',onReady);w.loadURL(url).catch(e=>{if(e.code!=='ERR_ABORTED')finish(e)})});
  check(operation);return ready(w,operation);
 }
 async function rendered(input,operation){const {w,s,origin}=await make(input,false,operation);try{const result=await load(w,input,operation);check(operation);const remembered=(await readList()).includes(origin);check(operation);if(result.state==='ready'&&remembered)await withCookies(async()=>{check(operation);await persistCookies(origin,s,operation);check(operation)});check(operation);return result}finally{if(!w.isDestroyed())w.destroy()}}
 async function read(input,operation){check(operation);const {url}=await validateSourceUrl(input,{signal:operation.signal});check(operation);if(revoking.has(url.origin))throw cancelled();const remembered=(await readList()).includes(url.origin);check(operation);const result=remembered?await rendered(url.href,operation):await readPublicDetails(url.href,0,{signal:operation.signal});check(operation);return result}

 const api={
  close:cancel,
  async list(){return (await readList()).map(origin=>({origin}))},
  async forget(origin){const url=new URL(origin);if(url.protocol!=='https:'||url.username||url.password)throw Error('Choose a connected HTTPS source.');revoking.add(url.origin);cancel();try{return await withCookies(async()=>{let values,listError;try{values=await readList()}catch(error){listError=error}const s=isolate(url.origin);await s.clearStorageData();await s.clearCache();await fs.unlink(cookieFile(url.origin)).catch(e=>{if(e.code!=='ENOENT')throw e});if(listError)throw Error('This sign-in was removed. '+listError.message);await atomic(file,JSON.stringify(values.filter(v=>v!==url.origin)));return true})}finally{revoking.delete(url.origin)}},
  read(input){return run(operation=>read(input,operation))},
  related(input){return run(async operation=>{
   let first=await read(input,operation);if(first.state==='ready'&&!first.links&&!/^\s*BEGIN:VCALENDAR/i.test(first.text))first=await rendered(input,operation);check(operation);if(first.state!=='ready')return first;
   const pages=[first],seen=new Set([first.url]),queue=relatedLinks(first).map(link=>({...link,depth:1})),warnings=[];let size=first.text.length;
   while(queue.length&&pages.length<12&&size<120000){check(operation);const link=queue.shift();if(seen.has(link.url))continue;seen.add(link.url);try{const page=await read(link.url,operation);check(operation);if(page.state!=='ready'){warnings.push('A linked page needs sign-in. Open that page to continue.');continue}pages.push(page);size+=page.text.length;if(link.depth<2)queue.push(...relatedLinks(page).map(l=>({...l,depth:link.depth+1})))}catch{check(operation);warnings.push('A linked page could not be read. Open it separately to retry.')}}
   if(queue.length)warnings.push('Some linked pages were not read in this batch. Import their links separately.');
   // A dashboard/course listing is navigation, not evidence that a class occurs at its enrolment dates.
   const specific=pages.filter(p=>isCalendarView(p.url)&&!new URL(p.url).pathname.startsWith('/course/'));
   const selected=specific.length?specific:pages,text=selected.map(p=>'SOURCE PAGE: '+(p.title||'')+'\n'+p.text).join('\n\n');
   if(text.length>60000)warnings.push('Source text exceeded 60,000 characters. Import individual calendar pages for the remainder.');
   check(operation);return {...first,text:text.slice(0,60000),pages:selected,pagesRead:pages.length,warnings};
  })},
  open(input){return run(async operation=>{
   const {w,s,origin}=await make(input,true,operation);
   return new Promise((resolve,reject)=>{let settled=false,watcher,checking=false,seenLogin=false,retries=0,lastRetry=0,automatic=true;
    const finish=value=>{if(settled)return;settled=true;clearInterval(watcher);if(value.state==='canceled')operation.cancel();resolve(value);w.close()};
    const use=async()=>{try{const result=await ready(w,operation);check(operation);if(result.state==='sign-in'){await dialog.showMessageBox(w,{type:'info',message:'Sign in on this website first.',detail:'FRI does not read password fields. Once your calendar or assignments are visible, choose Read this page.'});return}if(result.state==='redirecting'){await load(w,input,operation);return}if(!result.text.trim()){await dialog.showMessageBox(w,{message:'This page has no readable calendar text yet.',detail:'Wait for it to load, or open the calendar/assignment page.'});return}await withCookies(async()=>{check(operation);await persistCookies(origin,s,operation);check(operation);await remember(origin,operation);check(operation);// The site opened may hand over to another one. Its own refresh reads its own sign-in.
     if(result.origin!==origin){await persistCookies(result.origin,s,operation,new URL(result.origin).hostname);check(operation);await remember(result.origin,operation)}check(operation)});finish(result)}catch{if(operation.signal.aborted||w.isDestroyed())return;automatic=false;await dialog.showMessageBox(w,{message:'This page could not be read or its session could not be saved.',detail:'Try a calendar page or export an ICS file from the service.'})}};
    w.setMenu(Menu.buildFromTemplate([{label:'Read this page',click:use},{label:'Back',click:()=>{if(w.webContents.navigationHistory.canGoBack())w.webContents.navigationHistory.goBack()}},{label:'Reload',click:()=>w.reload()},{label:'Show address',click:()=>dialog.showMessageBox(w,{message:'Current source',detail:w.webContents.getURL()})},{label:'Cancel import',click:()=>finish({state:'canceled'})}]));
    w.on('closed',()=>{clearInterval(watcher);if(!settled){settled=true;operation.cancel();resolve({state:'canceled'})}});
    watcher=setInterval(async()=>{if(settled||checking||w.isDestroyed())return;checking=true;try{const page=await capture(w,operation);if(page.state==='sign-in')seenLogin=true;
     if(page.state==='redirecting'){seenLogin=true;if(retries<3&&Date.now()-lastRetry>4000*(retries+1)){retries++;lastRetry=Date.now();await load(w,input,operation)}}
     // After a failure only the person's own click tries again; a message every second helps nobody.
     else if(automatic&&page.state==='ready'&&new URL(page.url).origin===origin&&(relatedLinks(page).length||isCalendarView(page.url)&&/\d{1,2}[:h]\d{2}/.test(page.text))){await use()}
    }catch{}finally{checking=false}},750);
    load(w,input,operation).catch(()=>{if(!settled&&!w.isDestroyed())w.setTitle('FRI source · Connection slow — Reload to retry')});
   });
  })}
 };return api;
}
module.exports={createSourceBrowser,partitionFor,READ_PAGE,relatedLinks};
