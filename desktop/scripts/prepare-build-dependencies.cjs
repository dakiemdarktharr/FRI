'use strict';
// node-gyp 12 uses tar7's Writable API. tar8 takes the pipeline's async input.
// Keep the security-fixed tar without changing checksum validation or filters.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function prepare(){
 const modules=path.resolve(__dirname,'../node_modules'),actual=fs.realpathSync(modules);
 if(fs.lstatSync(modules).isSymbolicLink()||actual.toLowerCase()!==modules.toLowerCase())throw Error('Build preparation needs isolated desktop/node_modules, not a link into another checkout.');
 const file=path.join(modules,'node-gyp/lib/install.js'),resolved=fs.realpathSync(file),relative=path.relative(actual,resolved);
 if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('node-gyp source is outside isolated dependencies.');
 if(require(path.join(modules,'node-gyp/package.json')).version!=='12.4.0'||require(path.join(modules,'tar/package.json')).version!=='8.0.5')throw Error('Review the node-gyp/tar compatibility patch before changing these pinned versions.');
 const before='tar.extract({\n                strip: 1,\n                cwd: tarExtractDir',after='async input => tar.extract({\n                input,\n                strip: 1,\n                cwd: tarExtractDir';
 const text=fs.readFileSync(file,'utf8').replace(/\r\n?/g,'\n'),original=text.replace(after,before);
 const hash=crypto.createHash('sha256').update(original).digest('hex');
 if(hash!=='f0a0017fec48692a8eb8922b6eaff8d12f4a4eb1af4e42f23efa3e8797dff2c3'||original.split(before).length!==2)throw Error('Unexpected node-gyp source; refusing an unreviewed build patch.');
 const patched=original.replace(before,after);if(text!==patched)fs.writeFileSync(file,patched);
 return {nodeGyp:'12.4.0',tar:'8.0.5',upstreamSha256:hash,patchedSha256:crypto.createHash('sha256').update(patched).digest('hex')};
}
module.exports=prepare;
if(require.main===module)console.log(JSON.stringify(prepare()));
