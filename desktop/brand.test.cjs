const {readUsageGuide} = require('./scripts/read-usage-guide.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{_electron}=require('../tests/node_modules/playwright');
test('opaque Fri workspace, controls and readable widget detail',async()=>{
 fs.mkdirSync(path.join(__dirname,'test-results'),{recursive:true});
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:fs.mkdtempSync(path.join(__dirname,'test-results/brand-'))};delete env.ELECTRON_RUN_AS_NODE;
 const app=await _electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env});
 try{const p=await app.firstWindow();await readUsageGuide(p);await p.waitForFunction(()=>window.FRI_PREVIEW);await p.evaluate(()=>FRI_COMMAND('deadline'));await p.locator('[name=title]').fill('A clear, opaque plan');await p.locator('[name=time]').fill('23:00');await p.locator('#appointment-form button[value=done]').click();
 const surfaces=async selectors=>p.evaluate(list=>list.map(s=>{const el=document.querySelector(s);if(!el)throw Error('Missing '+s);const c=getComputedStyle(el);return {selector:s,color:c.backgroundColor,opacity:c.opacity,filter:c.backdropFilter}}),selectors);
 const assertOpaque=rows=>rows.forEach(r=>{assert.match(r.color,/^rgb\(/,r.selector);assert.equal(r.opacity,'1',r.selector)});
 assertOpaque(await surfaces(['.feed-card','.task-toggle','.widget','.new-button','#refresh-sources']));
 // Native hydration can replace the widget between locator resolution and evaluation.
 await p.waitForFunction(()=>{const el=document.querySelector('.widget-caption');return el&&getComputedStyle(el).color==='rgb(85, 110, 115)'});
 assert.equal(await p.evaluate(()=>FRI_PREVIEW.getState().settings.glass),false);
 assertOpaque(await surfaces(['.main-material']));
 assert.equal((await surfaces(['.main-material']))[0].filter,'none');
 assert.equal((await surfaces(['#sidebar']))[0].color,'rgb(199, 229, 230)');
 await p.locator('.sidebar-toggle').click();assert.equal(await p.locator('.sidebar-toggle').getAttribute('aria-expanded'),'false');
 await p.locator('.brand-search').click();await p.locator('#search-input').fill('opaque');await p.keyboard.press('Escape');
 await p.locator('#add-source').click();await p.locator('#source-intake').waitFor();await p.locator('[data-action=close-modal]').click();
 await p.locator('.sidebar-toggle').click();assert.equal(await p.locator('.sidebar-toggle').getAttribute('aria-expanded'),'true');
 await p.evaluate(()=>FRI_COMMAND('widgets'));await p.waitForFunction(()=>getComputedStyle(document.querySelector('#modal')).opacity==='1');assertOpaque(await surfaces(['#modal','.menu-option']));assert.equal((await surfaces(['#modal']))[0].filter,'none');
 await p.evaluate(()=>document.querySelector('#modal').close());
 await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#theme-mode').selectOption('dark');await p.getByRole('button',{name:'Done',exact:true}).click();
 assertOpaque(await surfaces(['.feed-card','.task-toggle','.new-button']));
 assert.equal(await p.locator('.feed-card').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(42, 58, 67)');
 assert.equal(await p.locator('.new-button').evaluate(el=>getComputedStyle(el).color),'rgb(25, 37, 43)');
 assert.equal((await surfaces(['#sidebar']))[0].color,'rgb(44, 55, 61)');
 assert.equal(await p.evaluate(async()=>(await document.fonts.load('600 18px BeVietnamPro','Lịch hẹn · Nguyễn · Ắ Ỗ Ữ Ỵ')).length),1,'bundled Vietnamese font loads under packaged CSP');
 await p.screenshot({path:path.join(__dirname,'test-results/dark-appearance.png')});
 }finally{await app.close()}
});
