'use strict';
const {spawn}=require('node:child_process'),path=require('node:path'),readline=require('node:readline');
function createReader(){
 let child,pending,stopped=false;
 const stop=()=>{stopped=true;pending?.reject(Error('Reader stopped'));pending=null;child?.kill();child=null};
 function start(){
  if(child)return;
  const script=path.join(__dirname,'inline-reader.ps1').replace(/([/\\])app\.asar([/\\])/,'$1app.asar.unpacked$2');
  child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-STA','-ExecutionPolicy','Bypass','-File',script],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  // ExecutionPolicy is scoped to this signed-in user's child process. No host
  // policy or elevated privilege is changed; the script is bundled app code.
  const instance=child,lines=readline.createInterface({input:instance.stdout});
  lines.on('line',line=>{if(instance!==child||!pending)return;try{const value=JSON.parse(line);pending.resolve(value);pending=null}catch{}});
  const failed=error=>{if(instance!==child)return;pending?.reject(error);pending=null;child=null};
  instance.stderr.on('data',()=>{});instance.on('error',failed);
  // Writing to a reader that just died is reported by the write callback below.
  instance.stdin.on('error',()=>{});
  instance.on('exit',()=>failed(Error('Reader unavailable')));
 }
 return {stop,query(hwnd=0,needle='',options={}){
  if(stopped||pending)return Promise.reject(Error('Reader busy or stopped'));
  start();return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{if(!pending)return;pending=null;child?.kill();child=null;reject(Error('Reader timed out'))},6000);
   pending={resolve:value=>{clearTimeout(timer);resolve(value)},reject:error=>{clearTimeout(timer);reject(error)}};
   child.stdin.write(JSON.stringify({...options,hwnd:String(hwnd),needle})+'\n','utf8',error=>{if(error){pending?.reject(error);pending=null}});
  });
 }};
}
module.exports={createReader};
