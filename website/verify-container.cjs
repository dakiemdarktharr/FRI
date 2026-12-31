// The container has to send the same headers as the hosted site.
// node website/verify-container.cjs          compares nginx-headers.conf with vercel.json
// node website/verify-container.cjs <url>    also asks the running container
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const rules=require('./vercel.json').headers.map(r=>[RegExp('^'+r.source+'$'),r.headers]);
const wanted=url=>{const out={};for(const [match,headers] of rules)if(match.test(url))for(const h of headers)out[h.key.toLowerCase()]=h.value;return out};
const names=[...new Set(rules.flatMap(([,headers])=>headers.map(h=>h.key.toLowerCase())))];
const conf=fs.readFileSync(path.join(__dirname,'nginx-headers.conf'),'utf8').replace(/^\s*#.*$/gm,'');
const maps={};for(const [,name,body] of conf.matchAll(/^map \$uri \$(\w+) \{([^}]*)\}/gm))maps[name]=[...body.matchAll(/^\s*(\S+) "([^"]*)";/gm)].map(m=>[m[1],m[2]]);
const configured=url=>{const out={};for(const [,name,quoted,variable] of conf.matchAll(/^add_header (\S+) (?:"([^"]*)"|\$(\w+))(?: always)?;/gm)){
  const map=maps[variable],value=map?(map.find(([key])=>key.startsWith('~')&&RegExp(key.slice(1)).test(url))||map.find(([key])=>key==='default'))[1]:quoted;if(value)out[name.toLowerCase()]=value}return out};
const built=fs.existsSync(path.join(__dirname,'public/assets'))?fs.readdirSync(path.join(__dirname,'public/assets')).map(n=>'/assets/'+n):[];
const paths=['/','/app/','/pricing/','/build.json','/ocr/worker.min.js','/app/classic','/app/classic/','/app/classical','/assets/site.0123456789.js','/assets/site.0123456789.css','/assets/unbounded-800.woff2',...built];
for(const url of paths)assert.deepEqual(configured(url),wanted(url),url);
assert.match(conf,/^absolute_redirect off;/m);
console.log(`PASS nginx-headers.conf equals vercel.json for ${paths.length} addresses`);
(async()=>{
  if(!process.argv[2])return;
  const get=url=>fetch(new URL(url,process.argv[2]),{redirect:'manual'});
  const check=(res,url)=>assert.deepEqual(Object.fromEntries(names.map(n=>[n,res.headers.get(n)])),Object.fromEntries(names.map(n=>[n,wanted(url)[n]??null])),url);
  const page=await (await get('/app/')).text(),hashed=page.match(/\/assets\/site\.[0-9a-f]+\.(?:js|css)/g);assert.ok(hashed?.length>=2,'the page names its script and style');
  for(const url of ['/','/app/','/pricing/','/app/classic/','/build.json','/ocr/worker.min.js','/assets/unbounded-800.woff2',...new Set(hashed)]){const res=await get(url);assert.equal(res.status,200,url);check(res,url)}
  for(const url of ['/app','/app/classic','/pricing']){const res=await get(url);assert.equal(res.status,301,url);assert.equal(res.headers.get('location'),url+'/');check(res,url)}
  const missing=await get('/assets/site.missing.js');assert.equal(missing.status,404);assert.equal(missing.headers.get('cache-control'),null);assert.equal(missing.headers.get('content-security-policy'),wanted('/')['content-security-policy']);
  console.log('PASS the container sends them and redirects on its own address');
})().catch(e=>{console.error(e);process.exit(1)});
