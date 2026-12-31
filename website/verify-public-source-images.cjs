'use strict';
// Public, licensed supplementary sources. This is a boundary check, not a new
// representative held-out corpus or a measurement of human completion time.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('../tests/node_modules/playwright');
const root=path.resolve('website/public'),fixtures=path.resolve('tests/fixtures/momo-ai/public-source-checks'),out=path.resolve('output/momo-implementation-2026-12-02');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const manifest=JSON.parse(fs.readFileSync(path.join(fixtures,'sources.json'))),report={startedAt:new Date().toISOString(),manifestSHA256:sha(fs.readFileSync(path.join(fixtures,'sources.json'))),scope:'Real bundled OCR plus parsing/planning, supplementary public sources, no calendar-save or representative accuracy claim',referenceNow:'2030-01-01T01:00:00Z',expectedLabelsSentToBrowser:false,results:[],blockedRequests:[],errors:[]};
 const server=http.createServer((req,res)=>{try{let file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)&&file!==root)throw Error();if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.gz':'application/gzip'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file))}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch();
 try{
  const context=await browser.newContext({timezoneId:'Asia/Ho_Chi_Minh'}),page=await context.newPage();await page.clock.setFixedTime(new Date(report.referenceNow));
  await page.route('**/*',r=>{const u=new URL(r.request().url());if(['http:','https:'].includes(u.protocol)&&(u.origin!==origin||!['GET','HEAD'].includes(r.request().method()))){report.blockedRequests.push(u.origin+u.pathname);return r.abort()}return r.continue()});page.on('pageerror',e=>report.errors.push(e.message));
  const response=await page.goto(origin+'/app/classic/');report.appSHA256=sha(await response.body());await page.waitForFunction(()=>window.FriInbox&&window.friBrowser);
  for(const source of manifest.sources){
   const bytes=fs.readFileSync(path.join(fixtures,source.file));assert.equal(sha(bytes),source.sha256);
   const result=await page.evaluate(async input=>{
    const start=performance.now();try{const ocr=await friBrowser.service('ocr',input.image),rows=FriInbox.parse(ocr.text,input.name,{ocr}).rows,lifecycle=FriSourceLifecycle.preview(rows,[],{now:input.now,history:[]}),planned=FriInbox.prepare([{id:input.name,rows:lifecycle.createRows}],[],{now:input.now});return {ocrMs:performance.now()-start,ocrText:ocr.text,confidence:ocr.confidence,rows,questions:rows.map(r=>FriImport.missing(r)).filter(Boolean),tasks:planned.tasks,proposals:lifecycle.proposals,held:[...lifecycle.held,...planned.held]}}catch(e){return {error:e.message,elapsedMs:performance.now()-start}}
   },{image:'data:'+source.mime+';base64,'+bytes.toString('base64'),name:source.file,now:Date.parse(report.referenceNow)});
   const pass=!result.error&&result.tasks.length===0&&result.proposals.length===0;
   report.results.push({file:source.file,sourceSHA256:source.sha256,sourcePage:source.sourcePage,expected:source.expectation,status:pass?'PASS':'FAIL',observation:result});console.log(source.file,pass?'PASS no automatic changes':'FAIL');
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.blockedRequests,[]);assert(report.results.every(r=>r.status==='PASS'));report.status='PASS supplementary boundary only';
 }catch(e){report.status='FAIL';report.failure=e.message;process.exitCode=1}finally{await browser.close();server.close();report.finishedAt=new Date().toISOString();fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'public-source-images.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,results:report.results.map(r=>({file:r.file,status:r.status,rows:r.observation.rows?.length,questions:r.observation.questions?.length,error:r.observation.error})),failure:report.failure},null,2))}
})().catch(e=>{console.error(e);process.exitCode=1});
