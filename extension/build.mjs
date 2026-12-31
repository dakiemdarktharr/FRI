import {mkdir,copyFile} from 'node:fs/promises';
const root=new URL('./',import.meta.url),out=new URL('dist/',root);
await mkdir(out,{recursive:true});
for(const name of ['manifest.json','background.js','content.js'])await copyFile(new URL(name,root),new URL(name,out));
for(const name of ['source-intent','inline-capture'])await copyFile(new URL('../preview/'+name+'.cjs',root),new URL(name+'.js',out));
console.log('Built extension/dist. Load this folder as an unpacked extension.');
