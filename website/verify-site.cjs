// Visits home, pricing and the calendar like a person would, under the headers the host sends.
'use strict';
const {chromium,webkit}=require('../tests/node_modules/playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'public'),engine=process.env.FRI_BROWSER==='webkit'?webkit:chromium;
const rules=require('./vercel.json').headers.map(r=>[RegExp('^'+r.source+'$'),r.headers]);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.wasm':'application/wasm','.gz':'application/gzip'};
const server=http.createServer((req,res)=>{try{
  const url=decodeURIComponent(req.url.split('?')[0]);let file=path.join(root,url);if(file!==root&&!file.startsWith(root+path.sep))throw Error();
  if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  for(const [match,headers] of rules)if(match.test(url))for(const h of headers)if(h.key!=='Strict-Transport-Security')res.setHeader(h.key,h.value);
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
}catch{res.writeHead(404).end()}});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin=process.env.FRI_WEB_URL||`http://127.0.0.1:${server.address().port}/`,at=p=>new URL(p,origin).href;
  const browser=await engine.launch(),errors=[],sent=[];
  const visit=async(options={})=>{const page=await (await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Ho_Chi_Minh',reducedMotion:'reduce',...options})).newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('request',r=>{if(!['GET','HEAD'].includes(r.method())||(/^https?:/.test(r.url())&&!r.url().startsWith(origin)))sent.push(r.url())});return page};
  const ready=page=>page.waitForFunction(()=>!document.querySelector('#site').inert),plans=page=>page.locator('.plan.live').evaluateAll(e=>e.map(x=>x.getAttribute('aria-label')));
  const pass=name=>console.log('PASS '+name);
  try{
    const page=await visit();await page.goto(at('/'));await ready(page);
    assert.equal(await page.locator('h1').count(),1);assert.equal(await page.locator('html').getAttribute('lang'),'en');
    await page.locator('#drop-form input').fill('Dinner with An saturday 7pm');await page.locator('#drop-form .btn').click();
    await page.getByText('Keep it in my calendar').click();await page.waitForURL(/\/app\/?$/);await page.locator('.plan.live').first().waitFor();
    assert.deepEqual((await plans(page)).length,1);assert.match((await plans(page))[0],/Dinner with An, Saturday .* 7 pm/);pass('a typed plan goes from the home page into the calendar');
    await page.reload();await ready(page);await page.locator('.plan.live').first().waitFor();assert.equal((await plans(page)).length,1);pass('plans survive a reload');
    await page.locator('#dock-text').fill('<img src=x onerror=window.pwned=1> saturday 9am');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.plan.live').length===2);
    assert.equal(await page.evaluate(()=>window.pwned===undefined&&!document.querySelector('img[src=x]')),true);pass('a title is only ever shown as text');
    await page.locator('.plan.live',{hasText:'Dinner'}).focus();await page.keyboard.press('Enter');await page.locator('#del').click();await page.waitForFunction(()=>document.querySelectorAll('.plan.live').length===1);
    await page.locator('#toast button').click();await page.waitForFunction(()=>document.querySelectorAll('.plan.live').length===2);pass('delete and undo from the keyboard');
    await page.goto(at('/pricing/'));await ready(page);assert.match(await page.title(),/Pricing/);await page.locator('#lang').click();assert.equal(await page.locator('html').getAttribute('lang'),'vi');pass('pricing and the language switch');
    // One page for all sizes: WebKit on Linux now and then never opens the first page of a new
    // context (about 3 in 100 runs with one context per size), before any code of the site runs.
    const sized=await visit();
    for(const width of [320,390,768,1024,1440]){await sized.setViewportSize({width,height:800});for(const route of ['/','/pricing/','/app/']){await sized.goto(at(route));await ready(sized);assert.equal(await sized.evaluate(()=>innerWidth),width);assert.ok(await sized.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${route} scrolls sideways at ${width}`)}}
    await sized.context().close();
    pass('no sideways scrolling from 320 to 1440');
    const classic=await visit();await classic.goto(at('/app/classic/'));await classic.waitForFunction(()=>window.FRI_PREVIEW&&window.FRI_TOOLS);pass('the classic calendar still opens');
    const csp=(await (await browser.newContext()).request.get(at('/app/'))).headers()['content-security-policy']||'';assert.doesNotMatch(csp.match(/script-src[^;]*/)[0],/unsafe-inline/);pass('no inline scripts allowed');
    assert.deepEqual(errors,[]);assert.deepEqual(sent,[]);pass('no errors, nothing sent anywhere');
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
