// The whole hosted site: home, pricing and calendar, the classic calendar, and the text reader for pictures.
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {buildSite} from './build-site.mjs';
import {buildBrowser} from './build-browser.mjs';
const root=new URL('./',import.meta.url),version=async name=>JSON.parse(await readFile(new URL(name,root),'utf8')).version;
await buildSite();
await buildBrowser();

// Public release provenance: no host paths, user data or environment values.
let revision=process.env.VERCEL_GIT_COMMIT_SHA||process.env.GITHUB_SHA||'';
if(!revision){try{revision=execFileSync('git',['rev-parse','HEAD'],{cwd:new URL('../',root),encoding:'utf8'}).trim()}catch{revision='local'}}
await writeFile(new URL('public/build.json',root),JSON.stringify({revision,windows:await version('../desktop/package.json'),android:await version('../mobile/package.json')}));
