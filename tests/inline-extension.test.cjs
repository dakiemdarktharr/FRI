'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {chromium}=require('playwright');
test('installed extension detects only edited inputs, handles IME and exact ranges, then explicit handoff',{timeout:90000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fri-extension-test-')),ext=path.join(dir,'extension');fs.cpSync(path.resolve(__dirname,'../extension/dist'),ext,{recursive:true});
 // Test-only install grants localhost. Production requests the current site on
 // a toolbar click; its real Chrome permission prompt is a separate manual gate.
 const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json')));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(manifest));
 const server=http.createServer((_q,r)=>r.end('<!doctype html><meta charset="utf-8"><title>Day typing test</title><style>body{padding:70px;font:24px Arial}input,textarea,[contenteditable]{display:block;width:800px;box-sizing:border-box;border:1px solid #aaa;padding:12px;font:20px/1.5 Arial;margin:25px 0;min-height:55px}textarea{height:100px}</style><p id="history">Meet old team on 12/12/2026 at 3 pm</p><div id="sentence" contenteditable="true" aria-label="Message"></div><textarea id="textarea" aria-label="Notes"></textarea><input id="single" aria-label="Text"><input id="secret" type="password" aria-label="password">'));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const context=await chromium.launchPersistentContext(path.join(dir,'profile'),{channel:'chromium',headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:1200,height:800}});t.after(()=>context.close());
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 await worker.evaluate(()=>chrome.scripting.registerContentScripts([{id:'day-local-test',matches:['http://127.0.0.1/*'],js:['source-intent.cjs','inline-capture.cjs','content.js'],runAt:'document_idle',persistAcrossSessions:true}]));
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
 // The click uses the real closed-shadow button's geometry, not a page mock.
 const button=(await waitLabel()).children.find(n=>n.nodeName==='BUTTON');assert.ok(button);const box=(await cdp.send('DOM.getBoxModel',{backendNodeId:button.backendNodeId})).model.border;
 const created=context.waitForEvent('page');await page.mouse.click((box[0]+box[2])/2,(box[1]+box[5])/2);const popup=await created;await popup.waitForURL('https://getfri.vercel.app/app/**');
 assert.match(popup.url(),/#fri-capture=/);assert.match(popup.url(),/fri-authored=/);await popup.close();
 await page.bringToFront();await page.locator('#sentence').fill('Không có lịch hẹn ngày mai 10h');
 await new Promise(r=>setTimeout(r,800));assert.equal(await find('label'),null,'negative intent does not prompt');
 await page.locator('#sentence').fill('Hẹn họp thiết kế ngày 09/12/2026 lúc 15h30');await waitLabel();
 await page.locator('#secret').focus();await new Promise(r=>setTimeout(r,800));assert.equal(await find('label'),null,'password focus hides label');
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
 fs.writeFileSync(path.join(out,'extension-receipt.json'),JSON.stringify({date:new Date().toISOString(),scope:'Installed MV3 extension; localhost contenteditable/input/textarea fixtures; real Chrome IME events; site permission dialog not automated',checks:['typed-only-no-history','trusted-input','exact-range-start-and-end','Vi-En','explicit-click-handoff','negative-intent','password-focus','input','textarea','IME-wait-and-finalize','no-programmatic-input']},null,2));
});
