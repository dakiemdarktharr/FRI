'use strict';
const fs=require('node:fs'),path=require('node:path');
const Core=require('./ui/inline-capture.cjs');
const real=p=>p.replace(/([/\\])app\.asar([/\\])/,'$1app.asar.unpacked$2');
async function createInlineOCR(cacheRoot){
 const {createWorker,OEM,PSM}=require('tesseract.js');
 // Both packaged languages live in one local model directory. No CDN fetch.
 const langPath=path.join(cacheRoot,'inline-ocr-models');fs.mkdirSync(langPath,{recursive:true});
 for(const lang of ['vie','eng']){
  const source=real(path.join(path.dirname(require.resolve('@tesseract.js-data/'+lang+'/package.json')),'4.0.0_best_int',lang+'.traineddata.gz'));
  const target=path.join(langPath,lang+'.traineddata.gz');
  if(!fs.existsSync(target)||fs.statSync(target).size!==fs.statSync(source).size)fs.copyFileSync(source,target);
 }
 const worker=await createWorker('vie+eng',OEM.LSTM_ONLY,{langPath,workerPath:real(require.resolve('tesseract.js/src/worker-script/node/index.js')),cacheMethod:'none',errorHandler:()=>{}});
 await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
 return {stop:()=>worker.terminate(),async detect(bytes){
  const {data}=await worker.recognize(bytes,{},{blocks:true,text:false});
  const output=[];
  for(const block of data.blocks||[])for(const paragraph of block.paragraphs||[])for(const line of paragraph.lines||[]){
   if(line.confidence<55)continue;const item=Core.analyze(line.text);if(!item)continue;
   let offset=0;const used=[];const lineText=line.text.normalize('NFC').trim();
   for(const word of line.words||[]){const i=lineText.indexOf(word.text.normalize('NFC'),offset);if(i>=0){if(i+word.text.length>item.span.start&&i<item.span.end)used.push(word);offset=i+word.text.length}}
   const bounds=used.length?{x0:Math.min(...used.map(w=>w.bbox.x0)),x1:Math.max(...used.map(w=>w.bbox.x1)),y0:Math.min(...used.map(w=>w.bbox.y0)),y1:Math.max(...used.map(w=>w.bbox.y1))}:line.bbox;
   output.push({item,bounds});
  }
  return output;
 }};
}
module.exports={createInlineOCR};
