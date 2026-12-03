'use strict';
const api=window.friInline,$=id=>document.getElementById(id);let current,capture,starting=false;
const error=message=>{if($('error')){$('error').textContent=message;$('error').hidden=!message}};
const call=async(action,value)=>{try{return await api.call(action,value)}catch(e){error(e.message.replace(/^Error invoking remote method[^:]+:\s*Error:\s*/,''));throw e}};
if($('add')){$('add').onclick=()=>call('review').catch(()=>{});$('dismiss').onclick=()=>call('dismiss').catch(()=>{});}
if($('save')){
 $('cancel').onclick=()=>call('cancel').catch(()=>{});
 $('save').onclick=async()=>{error('');$('save').disabled=true;try{const result=await call('save',{title:$('event-title').value,date:$('date').value,time:$('time').value,duration:Number($('duration').value),confirmNew:$('confirm-new').checked,confirmOverlap:$('confirm-overlap').checked});if(result?.overlap){$('overlap-confirmation').hidden=false;error(result.message);return}if(result){$('success').hidden=false;$('success').textContent=result.duplicate?'Lịch này đã có trong Fri.':'Đã thêm vào Fri.';setTimeout(()=>call('cancel').catch(()=>{}),1000)}}catch{}finally{$('save').disabled=false}};
 document.addEventListener('keydown',event=>{if(event.key==='Escape')call('cancel').catch(()=>{});if(event.key==='Enter'&&!event.shiftKey&&event.target.tagName!=='SELECT'){event.preventDefault();$('save').click()}});
}
if($('windows')){
 const refresh=async()=>{const windows=await call('windows');$('windows').replaceChildren(new Option('Chọn một cửa sổ…',''),...windows.map(w=>new Option(w.name,w.id)));$('enable').disabled=true};
 $('windows').onchange=()=>{$('enable').disabled=!$('windows').value};
 $('refresh').onclick=()=>refresh().catch(()=>{});$('enable').onclick=()=>call('enable',{id:$('windows').value,ocr:$('ocr').checked}).catch(()=>{});$('pause').onclick=()=>call('pause').catch(()=>{});$('forget').onclick=()=>call('forget').catch(()=>{});
 $('ocr').onchange=()=>call('ocr',$('ocr').checked).catch(()=>{});$('login').onchange=()=>call('login',$('login').checked).catch(()=>{});refresh().catch(()=>{});call('state').then(render).catch(()=>{});
}
function render(data){
 current=data;
 if($('label'))$('label').textContent=data?.proposal?.language==='en'?'Add to Fri':'Thêm vào Fri';
 if($('save')&&data.proposal){const p=data.proposal;$('event-title').value=p.title;$('date').value=p.date||'';$('time').value=p.time||'';if(![...$('duration').options].some(o=>+o.value===p.duration))$('duration').add(new Option(p.duration+' phút',p.duration));$('duration').value=p.duration;$('source').textContent=p.text;$('new-confirmation').hidden=!p.requiresNewConfirmation;$('clarification').hidden=!(p.relativeDateUnresolved||p.ambiguous);$('clarification').textContent=p.relativeDateUnresolved?'Chọn ngày cụ thể cho “'+p.dateHint+'”.':p.ambiguous?'Kiểm tra lại thông tin trước khi thêm.':'';($('date').value?$('time').value?$('event-title'):$('time'):$('date')).focus();}
 if($('status')){$('status').textContent=data.enabled?(data.paused?'Đã tạm dừng':'Đang bật cho '+data.label):'Đang tắt';$('pause').hidden=$('forget').hidden=!data.enabled;$('pause').textContent=data.paused?'Tiếp tục':'Tạm dừng';$('ocr').checked=!!data.ocr;$('login').checked=!!data.login;void syncCapture();}
}
function releaseCapture(){const old=capture;capture=null;if(!old)return;clearTimeout(old.timer);old.stream?.getTracks().forEach(t=>t.stop());old.video.srcObject=null;old.canvas.width=0;old.canvas.height=0;}
async function syncCapture(){
 if(!current?.enabled||!current.ocr||current.paused||current.locked){releaseCapture();return}
 if(capture?.sourceId===current.sourceId||starting)return;
 releaseCapture();starting=true;
 try{
  const sourceId=await call('capture-request'),stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:2},audio:false});
  if(!current.enabled||!current.ocr||current.paused||current.locked||sourceId!==current.sourceId){stream.getTracks().forEach(t=>t.stop());return}
  const track=stream.getVideoTracks()[0];if(!track||track.getSettings().displaySurface==='monitor'){stream.getTracks().forEach(t=>t.stop());throw Error('Chỉ chia sẻ cửa sổ đã chọn.')}
  const video=document.createElement('video');video.muted=true;video.srcObject=stream;
  const s=capture={sourceId,stream,video,canvas:document.createElement('canvas')};
  track.addEventListener('ended',()=>{if(capture===s){releaseCapture();error('Chia sẻ cửa sổ đã dừng. Bật lại để tiếp tục OCR.')}},{once:true});
  await video.play();void captureFrame(s);
 }catch(e){error(e.message)}finally{starting=false}
}
async function captureFrame(s){
 if(capture!==s)return;
 try{
  const grant=await api.call('capture-active');if(capture!==s)return;
  s.stream.getVideoTracks().forEach(t=>t.enabled=!!grant);
  if(grant?.sourceId===s.sourceId&&s.video.videoWidth){
   const scale=Math.min(1,1600/Math.max(s.video.videoWidth,s.video.videoHeight));
   s.canvas.width=Math.round(s.video.videoWidth*scale);s.canvas.height=Math.round(s.video.videoHeight*scale);
   const ctx=s.canvas.getContext('2d');ctx.drawImage(s.video,0,0,s.canvas.width,s.canvas.height);
   const blob=await new Promise(resolve=>s.canvas.toBlob(resolve,'image/png'));ctx.clearRect(0,0,s.canvas.width,s.canvas.height);
   if(capture===s&&blob)await api.call('frame',{...grant,bytes:new Uint8Array(await blob.arrayBuffer())});
  }
 }catch{releaseCapture();error('OCR đã dừng. Bật lại quyền cho cửa sổ này.');return}
 if(capture===s)s.timer=setTimeout(()=>captureFrame(s),700);
}
api.onData(render);
