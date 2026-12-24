// Builds home, pricing and the calendar: a multi-page build for hosting and one HTML file.
import {build} from 'esbuild';
import {readFile,writeFile,mkdir,copyFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url)),at=(...p)=>path.join(here,...p);
const fonts=[['Unbounded',800,'src/fonts/unbounded-800.woff2'],...[['Regular',400],['SemiBold',600],['Bold',700]].map(([n,w])=>['BeVietnamPro',w,'../brand/fonts/be-vietnam-pro/BeVietnamPro-'+n+'.woff2'])];
const bundle=standalone=>build({entryPoints:[at('src/main.js')],bundle:true,minify:true,write:false,format:'iife',target:'es2022',legalComments:'none',define:{__STANDALONE__:String(standalone)},alias:{'node:crypto':at('src/shim/crypto.js')},logLevel:'warning'}).then(r=>r.outputFiles[0].text);
export async function buildSite(){
  const [shell,css,web,file]=await Promise.all([readFile(at('src/index.html'),'utf8'),readFile(at('src/style.css'),'utf8'),bundle(false),bundle(true)]);
  const min=(await build({stdin:{contents:css,loader:'css'},minify:true,write:false})).outputFiles[0].text;
  const face=(f,src)=>`@font-face{font-family:${f[0]};font-weight:${f[1]};font-display:swap;src:url(${src}) format("woff2")}`;
  await rm(at('public'),{recursive:true,force:true}); // build output only
  await mkdir(at('public/assets'),{recursive:true});await mkdir(at('public/pricing'),{recursive:true});await mkdir(at('public/app'),{recursive:true});
  for(const f of fonts)await copyFile(at(f[2]),at('public/assets',path.basename(f[2])));
  const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,10),styles=fonts.map(f=>face(f,'/assets/'+path.basename(f[2]))).join('')+min;
  const js='site.'+hash(web)+'.js',sheet='site.'+hash(styles)+'.css';await writeFile(at('public/assets',js),web);await writeFile(at('public/assets',sheet),styles);
  const page=shell.replace('<!--STYLE-->',`<link rel="stylesheet" href="/assets/${sheet}">`).replace('<!--SCRIPT-->',`<script src="/assets/${js}" defer></script>`);
  await writeFile(at('public/index.html'),page);
  await writeFile(at('public/pricing/index.html'),page.replace(/<title>.*?<\/title>/,'<title>Pricing · Fri.</title>').replace('fri.vercel.app/"','fri.vercel.app/pricing/"'));
  await writeFile(at('public/app/index.html'),page.replace(/<title>.*?<\/title>/,'<title>Your calendar · Fri.</title>').replace('fri.vercel.app/"','fri.vercel.app/app/"'));
  await copyFile(at('src/fonts/OFL-Unbounded.txt'),at('public/assets/UNBOUNDED-LICENSE.txt'));await copyFile(at('node_modules/three/LICENSE'),at('public/assets/THREE-LICENSE.txt'));
  const inline=[];for(const f of fonts)inline.push(face(f,'data:font/woff2;base64,'+(await readFile(at(f[2]))).toString('base64')));
  const policy='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; font-src data:; img-src data: blob:; base-uri \'none\'; form-action \'none\'">';
  const one=shell.replace('<meta charset="utf-8">',()=>'<meta charset="utf-8">'+policy).replace('<!--STYLE-->',()=>`<style>${inline.join('')}${min}</style>`).replace('<!--SCRIPT-->',()=>`<script>${file.replace(/<\/script/gi,'<\\/script')}</script>`);
  await writeFile(at('../FRI-website.html'),one);
  console.log(`Built the site (${(web.length/1024).toFixed(0)} KiB script) and FRI-website.html (${(one.length/1024/1024).toFixed(2)} MiB).`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))await buildSite();
