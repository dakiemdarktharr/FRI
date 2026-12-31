/* global __dirname */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript');
const read=file=>fs.readFileSync(path.join(__dirname,'../src',file),'utf8');
test('a button that shows only a sign has a spoken name',()=>{
 const code=ts.transpileModule(read('components/ui.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}}).outputText;
 const module={exports:{}},any=new Proxy({},{get:()=>new Proxy({},{get:()=>'#000'})}),React={createElement:(type,props,...children)=>({type,props:props||{},children})};
 vm.runInNewContext(code,{module,exports:module.exports,require:name=>name==='react'?React:name==='react-native'?{Pressable:'Pressable',Text:'Text',View:'View',ScrollView:'ScrollView',StyleSheet:{create:x=>x}}:{useFri:()=>({colors:any}),default:'x'}});
 assert.equal(module.exports.Button({title:'›',label:'Next month',onPress(){}}).props.accessibilityLabel,'Next month');
 const unnamed=[];
 for(const file of fs.readdirSync(path.join(__dirname,'../src/app'),{recursive:true}).filter(name=>/\.tsx$/.test(name)))for(const [button,title] of read('app/'+file).matchAll(/<Button title="([^"]*)"[^>]*/g))if(!/[a-z]/i.test(title)&&!/ label="[^"]+"/.test(button))unnamed.push(title);
 assert.deepEqual(unnamed,[]);
});
