'use strict';
// Separate process: this must never count as a FRI BrowserWindow.
const {app,BrowserWindow}=require('electron');
app.setPath('userData',process.env.FRI_EXTERNAL_PROFILE);
let window;
app.whenReady().then(async()=>{
 window=new BrowserWindow({x:50,y:30,width:1200,height:900,show:false,title:'External composer regression',alwaysOnTop:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
 window.removeMenu();
 await window.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(`<!doctype html><meta charset="utf-8"><title>External composer regression</title>
 <style>body{padding:42px;font:20px Arial;background:#fff;color:#173c43}h1{font-size:28px}#compose{font:20px/30px Arial;border:1px solid #bbb;padding:14px;min-height:90px;white-space:pre-wrap}p{color:#637579}</style>
 <h1>Separate application · replaceable chat composer</h1>
 <p>Synthetic local fixture. No message is sent. FRI has no open windows.</p>
 <section id="conversation" role="group" aria-label="Conversation"><div id="editor-host" role="group" aria-label="Composer"><div id="compose" role="textbox" contenteditable="true" aria-label="Message"></div></div></section>
 <script>
 let replacements=0;
 function replaceEditor(text){const old=document.querySelector('#compose'),next=old.cloneNode(false);next.textContent=text;old.replaceWith(next);next.focus();const range=document.createRange();range.selectNodeContents(next);range.collapse(false);getSelection().removeAllRanges();getSelection().addRange(range);replacements++;}
 document.addEventListener('input',event=>{if(event.target.id==='compose')replaceEditor(event.target.textContent)});
 window.fixture={replaceEditor,get replacements(){return replacements},switchConversation(text){const old=document.querySelector('#editor-host'),next=old.cloneNode(true);old.replaceWith(next);replaceEditor(text)}};
 </script>`));
 window.setAlwaysOnTop(true,'pop-up-menu');window.show();window.moveTop();window.focus();
});
app.on('window-all-closed',()=>app.quit());
