'use strict';
const path=require('node:path');
let pending=Promise.resolve(),workerPromise,idle;
const real=p=>p.replace(/([/\\])app\.asar([/\\])/,'$1app.asar.unpacked$2');
async function worker(directory){
 if(!workerPromise)workerPromise=(async()=>{
  const fs=require('node:fs/promises'),{createWorker,OEM,PSM}=require('tesseract.js');
  const langPath=path.join(directory||require('node:os').tmpdir(),'fri-ocr-models-v1');await fs.mkdir(langPath,{recursive:true});
  for(const code of ['eng','vie']){const source=real(path.join(path.dirname(require.resolve('@tesseract.js-data/'+code+'/package.json')),'4.0.0_best_int',code+'.traineddata.gz'));const target=path.join(langPath,code+'.traineddata.gz');try{await fs.copyFile(source,target,require('node:fs').constants.COPYFILE_EXCL)}catch(e){if(e.code!=='EEXIST')throw e}}
  const w=await createWorker(['eng','vie'],OEM.LSTM_ONLY,{langPath,workerPath:real(require.resolve('tesseract.js/src/worker-script/node/index.js')),cacheMethod:'none',errorHandler:()=>{}});await w.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});return w;
 })().catch(e=>{workerPromise=null;throw e});return workerPromise;
}
const {layoutText}=require('./schedule-layout.cjs');
async function recognize(bytes,directory){
 const task=pending.catch(()=>{}).then(async()=>{clearTimeout(idle);const w=await worker(directory);let timer;try{const data=await Promise.race([w.recognize(bytes,{},{blocks:true,text:true}),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Image recognition timed out. Try a smaller image.')),30000))]);const layout=layoutText(data.data.blocks);return {text:layout.records?layout.text:data.data.text,language:'eng+vie',warnings:layout.dates>layout.records?['Some dated rows need a clearer image or manual details.']:[],layout};}catch(e){workerPromise=null;await w.terminate().catch(()=>{});throw e}finally{clearTimeout(timer);idle=setTimeout(()=>{workerPromise=null;void w.terminate()},15000);idle.unref()}});
 pending=task;return task;
}
module.exports={recognize,layoutText};
