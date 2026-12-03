'use strict';
// Records the real Windows helper + OCR + editor against a labelled canvas
// fixture owned by this test. It is not a Google Docs/Sheets recording.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {_electron}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'output/day-demo');fs.mkdirSync(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const profile=fs.mkdtempSync(path.join(out,'profile-'));fs.writeFileSync(path.join(profile,'usage-guide-read'),'test');
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:profile};delete env.ELECTRON_RUN_AS_NODE;
 const ea=await _electron.launch({executablePath:path.join(root,'dist/win-unpacked/FRI.exe'),env});let recording;
 const window=async(name)=>{for(let i=0;i<120;i++){const p=ea.windows().find(p=>p.url().endsWith(name));if(p)return p;await sleep(250)}throw Error('Missing '+name)};
 try{
  const main=await ea.firstWindow();await main.waitForFunction(()=>window.FRI_PREVIEW);
  await main.getByRole('button',{name:'Sửa',exact:true}).click();await main.getByRole('menuitem',{name:'Công cụ lập kế hoạch',exact:true}).click();await main.getByRole('menuitem',{name:'Day bên ngoài Fri…',exact:true}).click();const settings=await window('inline-settings.html');
  await settings.locator('#enable').click();
  await ea.evaluate(async({BrowserWindow})=>{
   const source=new BrowserWindow({x:60,y:30,width:1100,height:960,title:'Day test · Cửa sổ thử nghiệm',resizable:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});source.removeMenu();
   await source.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<meta charset="utf-8"><title>Day test · Cửa sổ thử nghiệm</title><body style="margin:0;background:#f5f7f7;overflow:hidden"><canvas id="example" width="1100" height="960"></canvas><script>const c=document.querySelector("canvas").getContext("2d");c.fillStyle="#f5f7f7";c.fillRect(0,0,1100,960);c.fillStyle="#41585d";c.font="20px Arial";c.fillText("Day · Nhận diện tự động trên cửa sổ đang dùng",50,80);c.font="15px Arial";c.fillText("Cửa sổ thử nghiệm canvas — OCR thật, lưu vào Fri thật",50,115);</script>'));
   for(const w of BrowserWindow.getAllWindows())if(w!==source)w.hide();source.show();source.focus();
  });
  const file=path.join(out,'FRI-Day-automatic-in-action.mp4');
  recording=spawn('C:/msys64/mingw64/bin/ffmpeg.exe',['-y','-f','gdigrab','-framerate','30','-offset_x','60','-offset_y','30','-video_size','1100x960','-i','desktop','-an','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',file],{windowsHide:true,stdio:['pipe','ignore','pipe']});
  const recorderDone=new Promise((resolve,reject)=>{recording.on('error',reject);recording.on('close',code=>code===0?resolve():reject(Error('Recorder '+code)))});recording.stderr.resume();
  await sleep(2000);
  const source=ea.windows().find(p=>p.url().startsWith('data:'));
  await source.evaluate(()=>{const c=document.querySelector('canvas').getContext('2d');c.fillStyle='#172f35';c.font='30px Arial';c.fillText('Hẹn họp nhóm ngày 09/12/2026 lúc 15h30',50,250)});
  const chip=await window('inline-chip.html');await chip.locator('#label').waitFor();await sleep(4500);await chip.locator('#add').click();
  const editor=await window('inline-editor.html');await editor.locator('#date').waitFor();
  if(await editor.locator('#date').inputValue()!=='2026-12-09'||await editor.locator('#time').inputValue()!=='15:30')throw Error('Unexpected recognition; do not publish this take');
  await sleep(6000);await editor.locator('#save').click();await editor.locator('#success').waitFor({state:'visible'});await main.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1);await sleep(3000);
  recording.stdin.write('q');await recorderDone;recording=null;
  const task=await main.evaluate(()=>FRI_PREVIEW.getState().tasks[0]);
  fs.writeFileSync(path.join(out,'recording-receipt.json'),JSON.stringify({recordedAt:new Date().toISOString(),file,scope:'Actual Windows application, local OCR and calendar save. Labelled controlled canvas fixture; not Docs/Sheets. No voice/audio.',task:{title:task.title,date:task.date,time:task.time}},null,2));
  console.log(file);
 }finally{if(recording)recording.stdin.write('q');try{await ea.evaluate(({app})=>app.exit(0))}catch{}await ea.close().catch(()=>{})}
})().catch(e=>{console.error(e);process.exitCode=1});
