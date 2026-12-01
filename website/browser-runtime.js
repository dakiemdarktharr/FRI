// Browser OCR executes on this device. Models are same-origin static assets.
window.FRI_WEB_APP=true;
(()=>{
 let active=null,scriptPromise=null;
 const load=()=>window.Tesseract?Promise.resolve():scriptPromise||(scriptPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/ocr/tesseract.min.js';script.onload=resolve;script.onerror=()=>{script.remove();scriptPromise=null;reject(Error('Không tải được bộ đọc ảnh. Kiểm tra kết nối rồi thử lại.'))};document.head.append(script);
 }));
 window.friBrowser={async service(action,input){
  if(action==='ai-status')return {ready:false,localOCR:true};
  if(action==='ocr-cancel'){active?.cancel();return {cancelled:true}}
  if(action!=='ocr')throw Error('Trên web, dùng ảnh, ICS, CSV, JSON hoặc văn bản. Với PDF/Word, xuất trang thành ảnh hoặc sao chép văn bản; đọc link cần ứng dụng desktop.');
  if(active)throw Error('Đang đọc một ảnh. Hãy hủy hoặc chờ kết quả trước khi thử lại.');
  if(typeof input!=='string'||!/^data:image\/(png|jpeg|webp);base64,/.test(input)||input.length>12*1024*1024)throw Error('Chọn PNG, JPEG hoặc WebP dưới 8 MB.');
  const run={cancelled:false,worker:null};active=run;let timer,canvas,rejectCancel;
  const cancelled=new Promise((_,reject)=>{rejectCancel=reject});
  run.cancel=()=>{run.cancelled=true;run.worker?.terminate().catch(()=>{});rejectCancel(Error('Đã hủy đọc ảnh. Không áp dụng kết quả đến muộn.'))};
  const check=()=>{if(run.cancelled)throw Error('Đã hủy đọc ảnh.')};
  try{
   const reading=(async()=>{
    await load();check();const blob=await(await fetch(input)).blob(),bitmap=await createImageBitmap(blob);check();
    if(bitmap.width*bitmap.height>40000000){bitmap.close();throw Error('Chọn ảnh dưới 40 megapixel.');}
    canvas=document.createElement('canvas');const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const worker=await window.Tesseract.createWorker(['vie','eng'],1,{workerPath:'/ocr/worker.min.js',corePath:'/ocr/',langPath:'/ocr/',cacheMethod:'write',workerBlobURL:false,errorHandler:()=>{},logger:p=>{if(!run.cancelled)window.dispatchEvent(new CustomEvent('fri-ocr-progress',{detail:{status:p.status,progress:p.progress}}))}});
    run.worker=worker;if(run.cancelled){await worker.terminate();check()}
    await worker.setParameters({tessedit_pageseg_mode:window.Tesseract.PSM.AUTO});check();
    const {data}=await worker.recognize(canvas,{},{blocks:true,text:true});check();
    return window.FriScheduleLayout.recognitionResult(data);
   })();
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{run.cancelled=true;run.worker?.terminate().catch(()=>{});reject(Error('Đọc ảnh quá 60 giây. Hãy thử lại với ảnh rõ và nhỏ hơn.'))},60000)});
   return await Promise.race([reading,cancelled,timeout]);
  }finally{clearTimeout(timer);run.cancelled=true;if(active===run)active=null;if(canvas){canvas.width=0;canvas.height=0}await run.worker?.terminate().catch(()=>{})}
 }};
})();
