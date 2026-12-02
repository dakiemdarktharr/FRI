'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),{execFile}=require('node:child_process');
const desktop=path.resolve(__dirname,'..'),tar=require('tar');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
test('node-gyp downloads and verifies synthetic headers through tar8; bad checksum is rejected',async()=>{
 require('./prepare-build-dependencies.cjs')();
 const base=path.join(desktop,'test-results');fs.mkdirSync(base,{recursive:true});const out=fs.mkdtempSync(path.join(base,'build-dependency-'));
 const version='24.18.0',folder='node-v'+version,headers=path.join(out,'input',folder,'include/node');fs.mkdirSync(headers,{recursive:true});
 fs.writeFileSync(path.join(headers,'node.h'),'// Synthetic header: checks extraction, not C++ compilation.\n');
 fs.writeFileSync(path.join(headers,'common.gypi'),'{}\n');fs.writeFileSync(path.join(headers,'ignored.txt'),'Must be filtered out.');
 const archive=path.join(out,folder+'-headers.tar.gz');await tar.create({cwd:path.join(out,'input'),file:archive,gzip:true},[folder]);
 const bytes=fs.readFileSync(archive),lib=Buffer.from('Synthetic node.lib; no linking claim'),requests=[];let bad=false;
 const server=http.createServer((req,res)=>{requests.push(req.url);if(req.url.endsWith('-headers.tar.gz'))res.end(bytes);else if(req.url.endsWith('/node.lib'))res.end(lib);else if(req.url.endsWith('/SHASUMS256.txt'))res.end((bad?'0'.repeat(64):hash(bytes))+'  '+folder+'-headers.tar.gz\n'+hash(lib)+'  win-x64/node.lib\n');else res.writeHead(404).end();});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const run=devdir=>new Promise(resolve=>execFile(process.execPath,[require.resolve('node-gyp/bin/node-gyp.js'),'install','--target='+version,'--arch=x64','--dist-url=http://127.0.0.1:'+server.address().port,'--devdir='+devdir],{cwd:desktop,timeout:30000,maxBuffer:300000},(error,stdout,stderr)=>resolve({error,log:stdout+stderr})));
 try{
  const result=await run(path.join(out,'valid'));fs.writeFileSync(path.join(out,'valid.log'),result.log);assert.equal(result.error,null,result.log);
  assert.equal(fs.readFileSync(path.join(out,'valid',version,'include/node/node.h'),'utf8'),fs.readFileSync(path.join(headers,'node.h'),'utf8'));
  assert(!fs.existsSync(path.join(out,'valid',version,'include/node/ignored.txt')));
  bad=true;const rejected=await run(path.join(out,'bad'));fs.writeFileSync(path.join(out,'bad.log'),rejected.log);assert(rejected.error,'Bad checksum must fail');assert.match(rejected.log,/not match remote/);assert(!fs.existsSync(path.join(out,'bad',version,'include/node/node.h')));
  assert(requests.every(url=>url.startsWith('/v'+version+'/')));
 }finally{await new Promise(resolve=>server.close(resolve));}
});
