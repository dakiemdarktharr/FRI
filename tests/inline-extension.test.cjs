'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {chromium}=require('playwright');
test('installed extension automatically scans visible DOM, anchors text and hands off only on click',{timeout:90000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fri-extension-test-')),ext=path.join(dir,'extension');fs.cpSync(path.resolve(__dirname,'../extension/dist'),ext,{recursive:true});
 // Test-only install grants localhost. Production requests the current site on
 // a toolbar click; its real Chrome permission prompt is a separate manual gate.
 const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json')));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(manifest));
 const server=http.createServer((_q,r)=>r.end('<!doctype html><meta charset="utf-8"><title>Day DOM test</title><body style="padding:160px 70px;font:24px Arial"><p id="sentence">Meet design team on 12/12/2026 at 3 pm</p><input type="password" aria-label="password">'));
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
 const label=await waitLabel();const line=await find('line');assert.ok(line);
 const model=await cdp.send('DOM.getBoxModel',{nodeId:line.nodeId});
 const expected=await page.locator('#sentence').evaluate(el=>{const range=document.createRange();const text=el.firstChild;range.setStart(text,text.textContent.indexOf('12/12/2026'));range.setEnd(text,text.length);return range.getBoundingClientRect().x});
 assert.ok(Math.abs(model.model.border[0]-expected)<2,'underline starts at date, not sentence start');
 assert.equal(await page.evaluate(()=>getSelection().toString()),'','no selection required');
 const out=path.resolve(__dirname,'test-results/inline');fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'extension-automatic.png')});
 // The click uses the real closed-shadow button's geometry, not a page mock.
 const button=(await waitLabel()).children.find(n=>n.nodeName==='BUTTON');assert.ok(button);const box=(await cdp.send('DOM.getBoxModel',{backendNodeId:button.backendNodeId})).model.border;
 const created=context.waitForEvent('page');await page.mouse.click((box[0]+box[2])/2,(box[1]+box[5])/2);const popup=await created;await popup.waitForURL('https://getfri.vercel.app/app/**');
 assert.match(popup.url(),/#fri-capture=/);await popup.close();
 await page.bringToFront();await page.locator('#sentence').evaluate(el=>el.textContent='Không có lịch hẹn ngày mai 10h');
 await new Promise(r=>setTimeout(r,800));assert.equal(await find('label'),null,'negative intent does not prompt');
 await page.locator('#sentence').evaluate(el=>el.textContent='Hẹn họp thiết kế ngày 09/12/2026 lúc 15h30');await waitLabel();
 await page.locator('input').focus();await new Promise(r=>setTimeout(r,800));assert.equal(await find('label'),null,'password focus hides label');
 fs.writeFileSync(path.join(out,'extension-receipt.json'),JSON.stringify({date:new Date().toISOString(),scope:'Installed MV3 extension; localhost DOM fixture; browser site-permission dialog not automated',checks:['automatic-without-selection','DOM-mutation','exact-range-position','Vi-En','explicit-click-handoff','negative-intent','password-focus']},null,2));
});
