'use strict';
// An isolated browser profile verifies our deployed build; it never opens an
// existing user tab or reads the user's local calendar.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin=new URL(process.argv[2]),expected=process.argv[3],out=path.resolve(process.argv[4]||'output/day-deployment');
if(origin.protocol!=='https:'||!origin.hostname.endsWith('.vercel.app')||!/^[a-f0-9]{40}$/.test(expected||''))throw Error('Provide an FRI Vercel URL and full expected commit SHA');
(async()=>{
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch();
 try{
  const context=await browser.newContext({viewport:{width:390,height:900},locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const response=await page.request.get(new URL('/build.json',origin).href);assert.equal(response.status(),200);
  const provenance=await response.json();assert.equal(provenance.revision,expected);assert.equal(provenance.windows,require('../desktop/package.json').version);
  await page.goto(new URL('/#downloads',origin).href,{waitUntil:'domcontentloaded'});await page.locator('#intro').waitFor({state:'hidden'});
  const section=page.locator('#day-inline');await section.scrollIntoViewIfNeeded();
  assert.ok(await section.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await section.screenshot({path:path.join(out,'landing.png')});
  await section.getByRole('link',{name:'Try a sentence'}).click();await page.locator('#inline-title').waitFor();
  assert.equal(await page.locator('#inline-date').inputValue(),'2026-12-09');assert.equal(await page.locator('#inline-time').inputValue(),'15:00');
  await page.screenshot({path:path.join(out,'editor.png')});await page.locator('#inline-submit').click();
  await page.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1);await page.reload();await page.waitForFunction(()=>window.FRI_PREVIEW?.getState().tasks.length===1);
  const task=await page.evaluate(()=>{const t=FRI_PREVIEW.getState().tasks[0];return{title:t.title,date:t.date,time:t.time}});
  assert.equal(task.date,'2026-12-09');assert.equal(task.time,'15:00');assert.deepEqual(errors,[]);
  const receipt={checkedAt:new Date().toISOString(),url:origin.origin,provenance,status:'PASS',checks:['public-build-sha','mobile-Day-section','CTA-real-app-draft','date-time','explicit-save','reload-persistence','no-page-errors'],syntheticProfile:true,task};
  fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
