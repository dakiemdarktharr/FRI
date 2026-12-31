'use strict';
const path=require('node:path');
let pending=Promise.resolve(),workerPromise,idle;
const real=p=>p.replace(/([/\\])app\.asar([/\\])/,'$1app.asar.unpacked$2');
async function worker(directory){
 if(!workerPromise)workerPromise=(async()=>{
  const fs=require('node:fs/promises'),{createWorker,OEM,PSM}=require('tesseract.js');
  const langPath=path.join(directory||require('node:os').tmpdir(),'fri-ocr-models-v1');await fs.mkdir(langPath,{recursive:true});
  for(const code of ['eng','vie']){const source=real(path.join(path.dirname(require.resolve('@tesseract.js-data/'+code+'/package.json')),'4.0.0_best_int',code+'.traineddata.gz'));const target=path.join(langPath,code+'.traineddata.gz'),size=file=>fs.stat(file).then(s=>s.size,()=>-1);
   // An interrupted copy left a broken model that no later run replaced.
   if(await size(target)!==await size(source)){const pending=target+'.'+process.pid+'.pending';try{await fs.copyFile(source,pending);await fs.rename(pending,target)}finally{await fs.unlink(pending).catch(()=>{})}}}
  const w=await createWorker(['vie','eng'],OEM.LSTM_ONLY,{langPath,workerPath:real(require.resolve('tesseract.js/src/worker-script/node/index.js')),cacheMethod:'none',errorHandler:()=>{}});await w.setParameters({tessedit_pageseg_mode:PSM.AUTO});return w;
 })().catch(e=>{workerPromise=null;throw e});return workerPromise;
}
const {layoutText,recognitionResult}=require('./schedule-layout.cjs');
async function recognize(bytes,directory){
 const task=pending.catch(()=>{}).then(async()=>{clearTimeout(idle);const w=await worker(directory);let timer;try{const data=await Promise.race([w.recognize(bytes,{},{blocks:true,text:true}),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Image recognition timed out. Try a smaller image.')),30000))]);return recognitionResult(data.data);}catch(e){workerPromise=null;await w.terminate().catch(()=>{});throw e}finally{clearTimeout(timer);idle=setTimeout(()=>{workerPromise=null;void w.terminate()},15000);idle.unref()}});
 pending=task;return task;
}
module.exports={recognize,layoutText};
