'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const asar=require('@electron/asar');
const archive=path.resolve(process.argv[2]||path.join(__dirname,'../dist/win-unpacked/resources/app.asar'));
const files=asar.listPackage(archive).map(p=>p.replaceAll('\\','/'));
for(const name of ['calendar-state.cjs','store.cjs','reminder-ledger.cjs','meeting-frames.cjs','source-actions.cjs','source-browser.cjs','public-source.cjs','ui/source-intent.cjs','ui/source-actions.cjs','ui/source-lifecycle.cjs','ui/import-plan.cjs','ui/inbox.cjs']){
 assert.ok(files.includes('/'+name),'Missing reliability module '+name);
 assert.deepEqual(asar.extractFile(archive,name),fs.readFileSync(path.join(__dirname,name)),'Packaged reliability module differs from tested source: '+name);
}
for(const name of ['main.cjs','spotify.cjs','ui/spotify-core.cjs','ui/palettes.js','preload.cjs','day-core.cjs','day-provider.cjs','day-service.cjs','updates.cjs','ai-import.cjs','document-text.cjs','public-source.cjs','source-browser.cjs','ui/index.html','usage-guide.html','usage-guide.js'])assert.ok(files.includes('/'+name),'Missing packaged module '+name);
for(const name of ['meeting-agent.cjs','meeting-agent.html','meeting-view.js','meeting-preload.cjs','meeting-ocr.cjs','meeting-activity.cjs','meeting-prompt.cjs','meeting-prompt.html','meeting-prompt-view.js','meeting-prompt-preload.cjs','ui/meeting-agent.js','ui/fri-mark.svg','ui/first-plan.svg'])assert.ok(files.includes('/'+name),'Missing meeting module '+name);
for(const name of ['inline-assistant.cjs','inline-reader.cjs','inline-reader.ps1','inline-ocr.cjs','inline-preload.cjs','inline-view.js','inline-settings.html','inline-editor.html','inline-chip.html','inline.css','ui/inline-capture.cjs']){
 assert.ok(files.includes('/'+name),'Missing Day capture module '+name);
 assert.deepEqual(asar.extractFile(archive,name),fs.readFileSync(path.join(__dirname,name)),'Day module differs from tested source: '+name);
}
assert.ok(fs.existsSync(archive+'.unpacked/inline-reader.ps1'),'Day Windows reader must be unpacked');
assert.ok(fs.existsSync(archive+'.unpacked/node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),'Offline English model missing');
const bundledRules=asar.extractFile(archive,'ui/meeting-agent.js');
for(const weight of ['Regular','SemiBold','Bold'])assert.deepEqual(asar.extractFile(archive,`ui/BeVietnamPro-${weight}.woff2`),fs.readFileSync(path.join(__dirname,`../brand/fonts/be-vietnam-pro/BeVietnamPro-${weight}.woff2`)),'Font differs from canonical asset');
assert.ok(files.includes('/ui/typography-embedded.css'),'Widget typography missing');
assert.ok(!files.includes('/ui/InterVariable.woff2'),'Obsolete font should not enlarge new packages');
assert.deepEqual(bundledRules,fs.readFileSync(path.join(__dirname,'../apple/Packages/FRICore/Sources/FRICore/Resources/meeting-agent.js')),'Meeting rules differ from shared source');
assert.ok(fs.existsSync(archive+'.unpacked/node_modules/@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz'),'Offline Vietnamese model missing');
assert.deepEqual(files.filter(p=>/(^|\/)(\.env[^/]*|day\.env)$/.test(p)),[],'Credentials must not be packaged');
assert.deepEqual(files.filter(p=>!p.includes('/node_modules/')&&p.endsWith('.test.cjs')),[],'Project tests must not be packaged');
assert.deepEqual(files.filter(p=>/(^|\/)(ai-config\.json|source-sessions\.json|[^/]+\.encrypted)$/.test(p)),[],'Import credentials must not be packaged');
const pkg=JSON.parse(asar.extractFile(archive,'package.json').toString());
const html=asar.extractFile(archive,'ui/index.html').toString();assert.ok(html.includes('Luna Max + Fri'),'Day UI missing');
assert.ok(html.includes('setupSmartIntake'),'Smart import UI missing');
console.log(JSON.stringify({archive,version:pkg.version,files:files.length,dayModules:true,credentialFiles:false,size:fs.statSync(archive).size}));
