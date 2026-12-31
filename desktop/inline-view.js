'use strict';
const api=window.friInline,$=id=>document.getElementById(id);let current;
const error=message=>{if($('error')){$('error').textContent=message;$('error').hidden=!message}};
const call=async(action,value)=>{try{return await api.call(action,value)}catch(e){error(e.message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/,''));throw e}};
function updateSave(){if(!$('save'))return;const date=$('date'),time=$('time'),duration=+$('duration').value;const mins=Number(time.value.slice(0,2))*60+Number(time.value.slice(3));$('save').disabled=!$('event-title').value.trim()||!date.value||!date.checkValidity()||!time.value||!time.checkValidity()||duration<5||mins+duration>1440||(current?.proposal?.requiresNewConfirmation&&!$('confirm-new').checked)||(!$('overlap-confirmation').hidden&&!$('confirm-overlap').checked);if($('preview-summary'))$('preview-summary').textContent=date.value&&date.checkValidity()?new Date(date.value+'T12:00:00').toLocaleDateString('vi-VN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+(time.value?' · '+time.value:''):'';}
if($('add')){$('add').onclick=()=>call('review').catch(()=>{});$('dismiss').onclick=()=>call('dismiss').catch(()=>{});}
if($('save')){
 $('cancel').onclick=()=>call('cancel').catch(()=>{});
 $('save').onclick=async()=>{error('');$('save').disabled=true;try{const result=await call('save',{title:$('event-title').value,date:$('date').value,time:$('time').value,duration:Number($('duration').value),confirmNew:$('confirm-new').checked,confirmOverlap:$('confirm-overlap').checked});if(result?.overlap){$('overlap-confirmation').hidden=false;error(result.message);return}if(result){$('success').hidden=false;$('success').textContent=result.duplicate?'Lịch này đã có trong Fri.':'Đã thêm vào Fri.';setTimeout(()=>call('cancel').catch(()=>{}),1000)}}catch{}finally{updateSave()}};
 document.addEventListener('input',updateSave);document.addEventListener('change',updateSave);
 document.addEventListener('keydown',event=>{if(event.key==='Escape')call('cancel').catch(()=>{});if(event.key==='Enter'&&!event.shiftKey&&!['SELECT','BUTTON','SUMMARY'].includes(event.target.tagName)){event.preventDefault();$('save').click()}});
}
if($('enable')){
 $('enable').onclick=()=>call('enable',{consent:true,ocr:$('ocr').checked,login:$('login').checked}).catch(()=>{});
 $('pause').onclick=()=>call('pause').catch(()=>{});$('forget').onclick=()=>call('forget').catch(()=>{});
 $('ocr').onchange=()=>call('ocr',$('ocr').checked).catch(()=>{});$('login').onchange=()=>call('login',$('login').checked).catch(()=>{});
 $('mode').onchange=()=>call('mode',$('mode').value).then(render).catch(()=>{});
 $('exclusions').onchange=()=>call('exclude',$('exclusions').value.split(',').map(s=>s.trim()).filter(Boolean)).catch(()=>{});
 call('state').then(render).catch(()=>{});
}
function render(data){
 current=data;
 if(data?.proposal)document.body.classList.add('day-enter');
 if($('label'))$('label').textContent=data?.proposal?.language==='en'?'Add to Fri':'Thêm vào Fri';
 if($('save')&&data.proposal){const p=data.proposal;$('event-title').value=p.title;$('date').value=p.date||'';$('time').value=p.time||'';if(![...$('duration').options].some(o=>+o.value===p.duration))$('duration').add(new Option(p.duration+' phút',p.duration));$('duration').value=p.duration;$('source').textContent=p.text;$('new-confirmation').hidden=!p.requiresNewConfirmation;const notes=[...(p.interpretationNotes||[])];if(p.relativeDateUnresolved)notes.unshift('Chọn ngày cụ thể cho “'+p.dateHint+'”.');if(p.ambiguous)notes.unshift('Kiểm tra lại thông tin trước khi thêm.');$('date').title=notes.join(' ');$('date').setAttribute('aria-description',notes.join(' '));($('date').value?$('time').value?$('event-title'):$('time'):$('date')).focus();}
 updateSave();
 if($('status')){
  $('status').textContent=data.enabled?(data.paused?'Đã tạm dừng':data.locked?'Đã dừng khi máy khóa':'Đang tự nhận diện'):'Đang tắt';
  $('enable').hidden=data.enabled;$('pause').hidden=$('forget').hidden=!data.enabled;$('pause').textContent=data.paused?'Tiếp tục':'Tạm dừng';
  $('ocr').checked=!!data.ocr;$('login').checked=!!data.login;
  $('mode').value=data.mode||'typing';$('ocr-option').hidden=data.mode!=='visible';
  if($('capability')){const messages={waiting:'Day đợi bạn gõ trong ô soạn thảo.',ready:'Ô soạn thảo đang dùng có hỗ trợ nhận diện.',excluded:'Đã bỏ qua cửa sổ này theo thiết lập riêng tư.',unsupported:'Ô đang dùng chưa cung cấp văn bản và con trỏ cần thiết. Day chưa nhận diện được tại đây.','too-large':'Ô soạn thảo quá dài để nhận diện lời hẹn đang gõ.','no-geometry':'Đã thấy lời hẹn nhưng chưa có vị trí chữ đáng tin để highlight.'};$('capability').textContent=data.enabled&&!data.paused&&!data.locked&&data.mode==='typing'?(messages[data.capability]||messages.waiting):'';}
  if(document.activeElement!==$('exclusions'))$('exclusions').value=(data.excluded||[]).join(', ');
  error(data.error||'');
 }
}
api.onData(render);
