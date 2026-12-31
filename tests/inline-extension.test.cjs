'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),vm=require('node:vm');
const {chromium}=require('playwright');
test('installed extension detects only edited inputs, handles IME and exact ranges, then explicit handoff',{timeout:180000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fri-extension-test-')),ext=path.join(dir,'extension');fs.cpSync(path.resolve(__dirname,'../extension/dist'),ext,{recursive:true});
 // Test-only install grants localhost. Production requests the current site on
 // a toolbar click; its real Chrome permission prompt is a separate manual gate.
 const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json')));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(manifest));
 const server=http.createServer((_q,r)=>r.end('<!doctype html><meta charset="utf-8"><title>Day typing test</title><style>body{padding:70px;font:24px Arial}input,textarea,[contenteditable]{display:block;width:800px;box-sizing:border-box;border:1px solid #aaa;padding:12px;font:20px/1.5 Arial;margin:25px 0;min-height:55px}textarea{height:100px}</style><p id="history">Meet old team on 12/12/2026 at 3 pm</p><div id="sentence" contenteditable="true" aria-label="Message"></div><textarea id="textarea" aria-label="Notes"></textarea><input id="single" aria-label="Text"><input id="secret" type="password" aria-label="password">'));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 // The handoff opens the public address, and a popup starts loading before a test can
 // intercept it. This copy opens the same path on this checkout's build instead.
 const site=path.resolve(__dirname,'../website/public'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.wasm':'application/wasm'};
 const app=http.createServer((q,r)=>{const name=decodeURIComponent(new URL(q.url,'http://localhost').pathname),file=path.resolve(site,'.'+name+(name.endsWith('/')?'index.html':''));if(!file.startsWith(site+path.sep)||!fs.existsSync(file)){r.writeHead(404).end();return}r.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'}).end(fs.readFileSync(file))});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const home='http://localhost:'+app.address().port+'/app/',script=path.join(ext,'background.js'),shipped=fs.readFileSync(script,'utf8');
 assert.equal(shipped.split("const target='https://getfri.vercel.app/app/';").length,2,'the shipped extension opens the public calendar');
 fs.writeFileSync(script,shipped.replace('https://getfri.vercel.app/app/',home));
 const context=await chromium.launchPersistentContext(path.join(dir,'profile'),{channel:'chromium',headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:1200,height:800}});t.after(()=>context.close());
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 await worker.evaluate(()=>chrome.scripting.registerContentScripts([{id:'day-local-test',matches:['http://127.0.0.1/*'],js:['source-intent.js','inline-capture.js','content.js'],runAt:'document_idle',persistAcrossSessions:true}]));
 const page=await context.newPage();await page.goto('http://127.0.0.1:'+server.address().port);await page.bringToFront();
 const cdp=await context.newCDPSession(page);
 const find=async className=>{
  const {root}=await cdp.send('DOM.getDocument',{depth:-1,pierce:true});
  function walk(n){const attrs=n.attributes||[];if(attrs.some((a,i)=>a==='class'&&attrs[i+1]?.split(' ').includes(className)))return n;for(const c of [...(n.children||[]),...(n.shadowRoots||[])]){const found=walk(c);if(found)return found}return null}return walk(root);
 };
 const waitLabel=async()=>{for(let i=0;i<40;i++){const label=await find('label');if(label)return label;await new Promise(r=>setTimeout(r,100))}throw Error('No automatic label')};
 await new Promise(r=>setTimeout(r,800));assert.equal(await find('label'),null,'no scan of visible chat history');
 await page.locator('#sentence').click();await page.locator('#sentence').pressSequentially('Meet design team on 12/12/2026 at 3 pm',{delay:10});
 const label=await waitLabel();const line=await find('line');assert.ok(line);
 const model=await cdp.send('DOM.getBoxModel',{nodeId:line.nodeId});
 const expected=await page.locator('#sentence').evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);const r=range.getBoundingClientRect();return {x:r.x,right:r.right}});
 assert.ok(Math.abs(model.model.border[0]-expected.x)<2,'underline starts at the event clause');
 assert.ok(Math.abs(model.model.border[2]-expected.right)<2,'underline ends at the event clause');
 assert.equal(await page.evaluate(()=>getSelection().toString()),'','no selection required');
 const out=path.resolve(__dirname,'test-results/inline');fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'extension-automatic.png')});
 await new Promise(r=>setTimeout(r,31000));assert.ok(await find('label'),'unchanged draft stays actionable after 30 seconds');
 // The click uses the real closed-shadow button's geometry, not a page mock.
 const button=(await waitLabel()).children.find(n=>n.nodeName==='BUTTON');assert.ok(button);const box=(await cdp.send('DOM.getBoxModel',{backendNodeId:button.backendNodeId})).model.border;
 await worker.evaluate(()=>chrome.runtime.onMessage.addListener(message=>{if(message.type==='fri-review')globalThis.lastReview=message}));
 const created=context.waitForEvent('page');await page.mouse.click((box[0]+box[2])/2,(box[1]+box[5])/2);const popup=await created;await popup.waitForURL(home+'**');
 // The live app consumes and clears its fragment immediately. Verify the
 // actual handoff payload and resulting form instead of racing history cleanup.
 const handoff=await worker.evaluate(()=>globalThis.lastReview);assert.equal(handoff.text,'Meet design team on 12/12/2026 at 3 pm');assert.ok(Number.isFinite(Date.parse(handoff.sourceTimestamp)));
 const draft=name=>popup.locator('#edit [name='+name+']');await draft('title').waitFor();assert.equal(await draft('title').inputValue(),'Meet design team');assert.equal(await draft('date').inputValue(),'2026-12-12');assert.equal(await draft('time').inputValue(),'15:00');await popup.close();
 // Adding/dismissing the first message must not blacklist its words forever.
 await page.bringToFront();await page.locator('#sentence').fill('');await page.locator('#sentence').pressSequentially('Meet design team on 12/12/2026 at 3 pm',{delay:10});await waitLabel();
 await page.locator('#sentence').press('Escape');await new Promise(r=>setTimeout(r,500));assert.equal(await find('label'),null,'dismissed revision stays hidden');
 await page.locator('#sentence').press('ControlOrMeta+A');await page.locator('#sentence').pressSequentially('Meet design team on 12/12/2026 at 3 pm',{delay:10});await waitLabel();
 await page.bringToFront();await page.locator('#sentence').fill('Không có lịch hẹn ngày mai 10h');
 await new Promise(r=>setTimeout(r,800));assert.equal(await find('label'),null,'negative intent does not prompt');
 await page.locator('#sentence').fill('ngày mai 10:00 không họp nhé');
 await new Promise(r=>setTimeout(r,800));assert.equal(await find('label'),null,'chat negation after date does not prompt');
 await page.locator('#sentence').fill('');await page.locator('#sentence').pressSequentially('ngày mai 10:00 hợp nhé',{delay:10});await waitLabel();
 const tint=await find('highlight');assert.ok(tint,'recognized text has a soft highlight as well as an underline');
 const tintBox=(await cdp.send('DOM.getBoxModel',{nodeId:tint.nodeId})).model.border;
 const textBox=await page.locator('#sentence').evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const b=r.getBoundingClientRect();return {left:b.left,top:b.top,right:b.right,bottom:b.bottom}});
 assert.ok(Math.abs(tintBox[0]-textBox.left)<2&&Math.abs(tintBox[1]-textBox.top)<2&&Math.abs(tintBox[2]-textBox.right)<2&&Math.abs(tintBox[5]-textBox.bottom)<2,'tint covers the exact recognized text bounds');
 await page.screenshot({path:path.join(out,'extension-chat-relative.png')});
 await page.locator('#sentence').fill('Hẹn họp thiết kế ngày 09/12/2026 lúc 15h30');await waitLabel();
 await page.locator('#secret').focus();await new Promise(r=>setTimeout(r,800));assert.equal(await find('label'),null,'password focus hides label');
 // Rich text spans several nodes and wraps. A layout shift with no input must
 // move the underline too; a clipped editor must withdraw it.
 await page.locator('#sentence').evaluate(el=>{el.style.width='350px';el.innerHTML='<p>Câu trước không liên quan.</p><p><b>Hẹn họp</b> kỹ thuật ngày 18/12/2026 lúc 09h30</p>';el.focus();const r=document.createRange();r.selectNodeContents(el.lastChild);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r)});
 await page.locator('#sentence').pressSequentially(' nhé',{delay:15});await waitLabel();
 const wrapped=await page.locator('#sentence p:last-child').evaluate(el=>{const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);const r=document.createRange();r.setStart(nodes[0],0);r.setEnd(nodes.at(-1),nodes.at(-1).length);return [...r.getClientRects()].map(r=>({x:r.x,y:r.bottom-1,width:r.width}))});
 assert.ok(new Set(wrapped.map(r=>r.y)).size>1,'fixture genuinely wraps');
 let firstLine=await find('line'),firstBox=(await cdp.send('DOM.getBoxModel',{nodeId:firstLine.nodeId})).model.border;
 assert.ok(Math.abs(firstBox[0]-wrapped[0].x)<2);assert.ok(Math.abs(firstBox[1]-wrapped[0].y)<2);
 await page.locator('#history').evaluate(el=>el.style.marginBottom='60px');await new Promise(r=>setTimeout(r,700));
 firstLine=await find('line');firstBox=(await cdp.send('DOM.getBoxModel',{nodeId:firstLine.nodeId})).model.border;
 const moved=await page.locator('#sentence p:last-child b').boundingBox();assert.ok(firstBox[1]>wrapped[0].y+10);assert.ok(Math.abs(firstBox[0]-moved.x)<2,'layout shift follows the source');
 await page.locator('#sentence').evaluate(el=>{el.style.height='35px';el.style.overflow='hidden'});await new Promise(r=>setTimeout(r,700));assert.equal(await find('label'),null,'clipped rich text has no stray highlight');
 await page.locator('#sentence').evaluate(el=>{el.style.cssText='';el.textContent=''});await page.locator('#history').evaluate(el=>el.style.cssText='');
 await page.locator('#textarea').click();await page.locator('#textarea').pressSequentially('Hẹn học nhóm ngày 10/12/2026 lúc 16h',{delay:8});await waitLabel();
 assert.equal(await page.locator('#textarea').evaluate(el=>el.selectionStart===el.selectionEnd),true,'no selection is made');
 await page.screenshot({path:path.join(out,'extension-textarea.png')});
 await page.locator('#single').click();await page.locator('#single').pressSequentially('Call design team tomorrow at 4 pm',{delay:8});await waitLabel();
 // Chrome's real composition protocol produces trusted input/composition events.
 await page.locator('#textarea').fill('');await page.locator('#textarea').focus();
 const composingText='Hẹn họp nhóm ngày mai lúc 10h';
 await page.evaluate(()=>{window.imeEvents=[];for(const name of ['compositionstart','compositionend','input'])document.addEventListener(name,e=>window.imeEvents.push({type:e.type,inputType:e.inputType,composing:e.isComposing,trusted:e.isTrusted,value:e.target.value,caret:e.target.selectionEnd}))});
 await cdp.send('Input.imeSetComposition',{text:composingText,selectionStart:composingText.length,selectionEnd:composingText.length});
 await new Promise(r=>setTimeout(r,850));assert.equal(await find('label'),null,'no suggestion during IME composition');
 await cdp.send('Input.insertText',{text:composingText});
 // CDP emits an untrusted compositionend in this Chromium build. A real trusted
 // non-composing keystroke ends that synthetic session without weakening guards.
 await page.locator('#textarea').press('Space');await waitLabel();
 // Page scripts are not trusted keyboard input and cannot seed a suggestion.
 await page.locator('#sentence').evaluate(el=>{el.textContent='Hẹn phỏng vấn ngày mai 10h';el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:el.textContent}))});
 await page.locator('#sentence').focus();await new Promise(r=>setTimeout(r,850));assert.equal(await find('label'),null);
 fs.writeFileSync(path.join(out,'extension-receipt.json'),JSON.stringify({date:new Date().toISOString(),scope:'Installed MV3 extension; localhost contenteditable/input/textarea fixtures; real Chrome IME events; site permission dialog not automated',checks:['typed-only-no-history','trusted-input','exact-range-start-and-end','Vi-En','explicit-click-handoff','negative-intent','password-focus','input','textarea','rich-text-nodes-and-wrapping','layout-shift-without-input','clipped-source-withdrawal','IME-wait-and-finalize','no-programmatic-input']},null,2));
});
test('one press of the toolbar button starts Day in the page that is already open',{timeout:60000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fri-extension-press-')),ext=path.join(dir,'extension');fs.cpSync(path.resolve(__dirname,'../extension/dist'),ext,{recursive:true});
 const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json')));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(manifest));
 const server=http.createServer((_q,r)=>r.end('<!doctype html><title>Open page</title><textarea></textarea>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const context=await chromium.launchPersistentContext(path.join(dir,'profile'),{channel:'chromium',headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});t.after(()=>context.close());
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),url='http://127.0.0.1:'+server.address().port+'/',page=await context.newPage();await page.goto(url);await page.bringToFront();
 // Only the permission question is answered here. Registering and starting the scripts is Chrome's own work.
 await worker.evaluate(()=>{chrome.permissions.request=async()=>true;chrome.permissions.remove=async()=>true});
 const press=()=>worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url:url+'*'});chrome.action.onClicked.dispatch(tab)},url);
 const state=()=>worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url:url+'*'});return {badge:await chrome.action.getBadgeText({tabId:tab.id}),sites:(await chrome.scripting.getRegisteredContentScripts()).length}},url);
 const settled=async want=>{let got;for(let i=0;i<50;i++){got={...await state(),labels:await page.locator('fri-day-label').count()};if(JSON.stringify(got)===JSON.stringify(want))return;await new Promise(r=>setTimeout(r,100))}assert.deepEqual(got,want)};
 await press();await settled({badge:'ON',sites:1,labels:1});
 await press();await settled({badge:'',sites:0,labels:0});
});
test('every website has its own switch, also next to a script registered by an earlier version',async()=>{
 const source=fs.readFileSync(path.resolve(__dirname,'../extension/background.js'),'utf8');
 async function worker(old=[]){
  let click;const scripts=new Map(old.map(s=>[s.id,s])),allowed=new Set(old.flatMap(s=>s.matches)),badges=[],event={addListener(){}};
  const chrome={runtime:{onInstalled:event,onMessage:event},contextMenus:{onClicked:event},windows:{},action:{onClicked:{addListener:f=>{click=f}},setBadgeText:b=>badges.push(b.text)},tabs:{query:async()=>[]},
   permissions:{request:async({origins})=>{origins.forEach(o=>allowed.add(o));return true},remove:async({origins})=>{origins.forEach(o=>allowed.delete(o));return true},onRemoved:event},
   scripting:{getRegisteredContentScripts:async f=>[...scripts.values()].filter(s=>!f||f.ids.includes(s.id)),unregisterContentScripts:async({ids})=>ids.forEach(id=>scripts.delete(id)),registerContentScripts:async list=>list.forEach(s=>{if(scripts.has(s.id))throw Error('Duplicate script ID');scripts.set(s.id,s)}),executeScript:async()=>{}}};
  vm.runInNewContext(source,{chrome,URL,Date,encodeURIComponent});
  return {press:url=>click({id:1,url}),on:()=>[...scripts.values()].flatMap(s=>[...s.matches]).sort(),allowed:()=>[...allowed].sort(),badges};
 }
 for(const [a,b] of [['https://a-b.example','https://a.b.example'],['http://localhost:3000','http://localhost:4000'],['http://site.example','https://site.example']]){
  const both=[a+'/*',b+'/*'].sort(),w=await worker();await w.press(a+'/page');await w.press(b+'/');
  assert.deepEqual(w.on(),both,'the second site does not switch off the first');assert.deepEqual(w.allowed(),both);
  await w.press(a+'/');assert.deepEqual(w.on(),[b+'/*']);assert.deepEqual(w.allowed(),[b+'/*']);
 }
 const w=await worker([{id:'day-a-b-example',matches:['https://a-b.example/*']}]);
 await w.press('https://a.b.example/');assert.deepEqual(w.on(),['https://a-b.example/*','https://a.b.example/*']);
 await w.press('https://a-b.example/');assert.deepEqual(w.on(),['https://a.b.example/*'],'an older registration can still be switched off');assert.deepEqual(w.badges,[]);
});
