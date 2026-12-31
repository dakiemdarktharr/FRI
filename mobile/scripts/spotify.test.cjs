/* global __dirname */
'use strict';
// Runs the Spotify screen with small stand-ins for React and the native module.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript');
const file=path.join(__dirname,'../src/app/spotify.tsx');
const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}}).outputText;
function screen(native){
 const slots=[];let at=0,focus;
 const React={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(9)}),Fragment:'Fragment',useCallback:f=>f,
  useState:first=>{const i=at++;if(!(i in slots))slots[i]=first;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]}};
 const parts={react:React,'react-native':{AppState:{currentState:'active',addEventListener:()=>({remove(){}})},Image:'Image',Linking:{},TextInput:'TextInput',View:'View'},'expo-router':{useFocusEffect:f=>{focus=f}},'../components/ui':{Page:'Page',Card:'Card',Label:'Label',Button:'Button'},'../lib/store':{useFri:()=>({colors:{bg:'#ffffff'}})},'../lib/fri':{call:async(_,p)=>native(p)}};
 const module={exports:{}};let poll;
 vm.runInNewContext(code,{module,exports:module.exports,require:name=>parts[name]||name,setInterval:f=>{poll=f;return 1},clearInterval(){},parseInt,Error});
 const render=()=>{at=0;return module.exports.default()};
 const walk=(node,out=[])=>{if(node&&typeof node==='object'){out.push(node);node.children.forEach(child=>walk(child,out))}return out};
 const settle=()=>new Promise(resolve=>setTimeout(resolve,5));
 return {open:async()=>{render();focus();await settle()},poll:async()=>{poll();await settle()},
  text:()=>walk(render()).filter(n=>n.type==='Label').map(n=>n.children.join('')).join('|'),
  press:async title=>{walk(render()).find(n=>n.type==='Button'&&n.props.title===title).props.onPress();await settle()}};
}
test('a connection error goes away once Spotify answers again',async()=>{
 let fail=true;const page=screen(p=>{if(fail)throw Error('Spotify could not connect.');return p.action==='status'?{clientId:'a'.repeat(32),connected:true}:p.action==='devices'?{devices:[]}:{}});
 await page.open();assert.match(page.text(),/could not connect/);
 fail=false;await page.poll();assert.doesNotMatch(page.text(),/could not connect/);assert.match(page.text(),/Ready for your music/);
});
test('an error about a button that was pressed is not wiped by the next refresh',async()=>{
 const page=screen(p=>{if(p.action==='disconnect')throw Error('Could not securely save Spotify.');return p.action==='status'?{clientId:'a'.repeat(32),connected:true}:p.action==='devices'?{devices:[]}:{}});
 await page.open();await page.press('Disconnect');assert.match(page.text(),/securely save/);await page.poll();assert.match(page.text(),/securely save/);
});
