import { build } from 'esbuild';
import { readFile, writeFile, mkdir, lstat, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {typography} from '../brand/typography.mjs';
const typeCss=await typography();
const contrastCss=await readFile(new URL('./contrast.css',import.meta.url),'utf8');
const designCss=await readFile(new URL('./design.css',import.meta.url),'utf8');
const paletteScript=await readFile(new URL('../brand/palettes.cjs',import.meta.url),'utf8');
const spotifyLogo=(await readFile(new URL('../brand/spotify/spotify-logo.svg',import.meta.url),'utf8')).replace(/<\?xml[^>]*>/g,'').replace(/<svg /,'<svg class="spotify-brand" aria-label="Spotify" role="img" ').replace(/\r?\n/g,'').replaceAll("'",'&#39;');
const spotifyScript=await readFile(new URL('../integrations/spotify.cjs',import.meta.url),'utf8')+'\n'+(await readFile(new URL('./spotify.js',import.meta.url),'utf8')).replace('__SPOTIFY_LOGO__',spotifyLogo);
const navigationCss=await readFile(new URL('./navigation.css',import.meta.url),'utf8'),selectMenu=await readFile(new URL('./select-menu.js',import.meta.url),'utf8');
const polishCss=await readFile(new URL('./polish.css',import.meta.url),'utf8');
const here = path.dirname(fileURLToPath(import.meta.url));
await mkdir(path.join(here,'.build'),{recursive:true});
const bundle = await build({entryPoints:[path.join(here,'gradient.jsx')],bundle:true,minify:true,write:false,format:'iife',target:'es2022',define:{'process.env.NODE_ENV':'"production"'},legalComments:'inline'});
const calendarBundle=await build({entryPoints:[path.join(here,'calendar-source.js')],bundle:true,minify:true,write:false,format:'iife',target:'es2022',legalComments:'inline'});
const importPlan=await readFile(path.join(here,'import-plan.cjs'),'utf8');
const sourceIntent=await readFile(path.join(here,'source-intent.cjs'),'utf8');
const inlineCapture=await readFile(path.join(here,'inline-capture.cjs'),'utf8')+'\n'+await readFile(path.join(here,'inline-web.js'),'utf8');
const inlineCss=await readFile(path.join(here,'inline-web.css'),'utf8');
// SwiftPM copies resource symlinks verbatim, leaving broken relative links in
// the app bundle. Keep real, byte-identical resources for direct Xcode builds.
for(const file of ['backup.cjs','inbox.cjs','import-plan.cjs','source-intent.cjs','source-actions.cjs','source-lifecycle.cjs','inline-capture.cjs']){
 const target=path.join(here,'../apple/Packages/FRICore/Sources/FRICore/Resources',file);
 if((await lstat(target).catch(()=>null))?.isSymbolicLink())await unlink(target);
 await writeFile(target,await readFile(path.join(here,file)));
}
const reliable=[];for(const file of ['../desktop/calendar-state.cjs','backup.cjs','calendar-export.cjs','browser-store.cjs','source-lifecycle.cjs','source-actions.cjs','health.cjs'])reliable.push(await readFile(path.join(here,file),'utf8'));
const reliableScript=reliable.join('\n');
const inbox=await readFile(path.join(here,'inbox.cjs'),'utf8'),feed=await readFile(path.join(here,'feed.js'),'utf8');
const smartIntake=await readFile(path.join(here,'../apple/Packages/FRICore/Sources/FRICore/Resources/native-source.cjs'),'utf8')+'\n'+await readFile(path.join(here,'smart-intake.js'),'utf8');
const index=await readFile(path.join(here,'../index.html'),'utf8');
const domain=[...index.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].find(m=>/const FriDomain\s*=/.test(m[1]))[1]+'\nwindow.FriDomain=FriDomain;';
const planning=await readFile(path.join(here,'planning.cjs'),'utf8'),intake=await readFile(path.join(here,'intake.js'),'utf8');
const sound=await readFile(new URL('../brand/sounds.cjs',import.meta.url),'utf8')+'\n'+await readFile(new URL('./sound.js',import.meta.url),'utf8');
const native=await readFile(path.join(here,'native.js'),'utf8');
const dayCore=await readFile(path.join(here,'../desktop/day-core.cjs'),'utf8'),day=await readFile(path.join(here,'day.js'),'utf8');
const keyboard=await readFile(path.join(here,'keyboard.js'),'utf8'),timePicker=await readFile(path.join(here,'time-picker.js'),'utf8'),keyboardCss=await readFile(path.join(here,'keyboard.css'),'utf8');
const chrome=await readFile(path.join(here,'chrome.js'),'utf8');
const symbols='window.FriSymbols='+await readFile(path.join(here,'../brand/symbols.json'),'utf8')+';'+await readFile(path.join(here,'../apple/Packages/FRICore/Sources/FRICore/Resources/meeting-agent.js'),'utf8');
const naiveCss=await readFile(path.join(here,'../brand/naive.css'),'utf8'),mark=(await readFile(path.join(here,'../brand/fri-mark.svg'),'utf8')).replace('<svg ','<svg class="fri-mark" aria-hidden="true" '),art=(await readFile(path.join(here,'../brand/first-plan.svg'),'utf8')).replace('<svg ','<svg class="first-plan-art" aria-hidden="true" ');
let html = await readFile(path.join(here,'shell.html'),'utf8');
const css=(await readFile(path.join(here,'style.css'),'utf8'))+'\n'+(await readFile(path.join(here,'brand.css'),'utf8'))+'\n'+(await readFile(path.join(here,'day.css'),'utf8'))+'\n'+(await readFile(path.join(here,'updates.css'),'utf8')),app=await readFile(path.join(here,'app.js'),'utf8');
html=html.replace('/*__CSS__*/',()=>css+'\n'+typeCss+'\n'+naiveCss+'\n'+contrastCss+'\n'+keyboardCss+'\n'+designCss+'\n'+polishCss+'\n'+navigationCss+'\n'+inlineCss).replaceAll('__FRI_MARK__',mark).replaceAll('__FIRST_PLAN_ART__',art)
  .replace('/*__APP__*/',()=>sound+'\n'+selectMenu+'\n'+paletteScript+'\n'+spotifyScript+'\n'+keyboard+'\n'+timePicker+'\n'+symbols+'\n'+domain+'\n'+planning+'\n'+sourceIntent+'\n'+inlineCapture+'\n'+importPlan+'\n'+inbox+'\n'+reliableScript+'\n'+feed+'\n'+calendarBundle.outputFiles[0].text+'\n'+smartIntake+'\n'+intake+'\n'+native+'\n'+dayCore+'\n'+day+'\n'+app.replaceAll('__FIRST_PLAN_ART__',art.replace(/\r?\n/g,'').replaceAll("'","\\'")))
  .replace('/*__CHROME__*/',()=>chrome)
  .replace('/*__GRADIENT__*/',()=>bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  .replaceAll('__DAY_IMAGE__','data:image/png;base64,'+(await readFile(path.join(here,'assets/day.png'))).toString('base64'));
const notices=await readFile(path.join(here,'THIRD-PARTY-NOTICES.txt'),'utf8');
html=html.replace('</body>',()=>`<!-- ${notices.replaceAll('--','—')} -->\n</body>`);
await writeFile(path.join(here,'../FRI-liquid-glass.html'),html);
console.log(`Built standalone FRI-liquid-glass.html (${(Buffer.byteLength(html)/1024/1024).toFixed(2)} MB)`);
