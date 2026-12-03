(()=>{
 'use strict';
 window.setupInlineCapture=({openModal,closeModal,escape,commit,toast})=>{
  const Core=window.FriInlineCapture;let text='',proposal=null,draft=null,saving=false;
  const $=id=>document.getElementById(id);
  function intake(value){
   if(typeof value==='string'){text=value.slice(0,1200);draft=null}
   openModal('Day · Nhận lịch từ văn bản',`<div class="inline-intake"><label for="inline-text">Đoạn có lịch hẹn</label><textarea id="inline-text" rows="4" maxlength="1200" placeholder="Hẹn họp nhóm thứ 2 lúc 14h">${escape(text)}</textarea><p class="form-hint">Dán hoặc nhập một đoạn tiếng Việt / English. Day chỉ đọc nội dung trong ô này.</p><div id="inline-preview" aria-live="polite"></div><p class="form-hint">Trên Windows, mở Sửa → Công cụ lập kế hoạch → Day bên ngoài Fri để dùng nhãn ở cửa sổ khác. Trên web, bật tiện ích Day một lần cho website được phép.</p></div><div class="modal-actions"><button class="secondary" data-action="close-modal">Đóng</button></div>`);
   const update=()=>{
    text=$('inline-text').value;proposal=Core.analyze(text);draft=null;
    const result=$('inline-preview');result.replaceChildren();
    if(!proposal){result.textContent=text?'Chưa thấy một lịch hẹn đủ rõ. Thêm nội dung và ngày hoặc giờ.':'';return}
    const button=document.createElement('button');button.className='inline-small-label';button.innerHTML='<span class="inline-day-orb" aria-hidden="true"></span>'+escape(proposal.language==='en'?'Add to Fri':'Thêm vào Fri');button.onclick=()=>review(proposal);
    const snippet=document.createElement('p'),under=document.createElement('span');snippet.className='inline-recognized';under.className='inline-recognized-span';under.textContent=proposal.text.slice(proposal.span.start,proposal.span.end);snippet.append(document.createTextNode(proposal.text.slice(0,proposal.span.start)),under);
    result.append(button,snippet);
   };
   $('inline-text').addEventListener('input',update);update();$('inline-text').focus();
  }
  function review(item){
   proposal=item;draft ||= {title:item.title,date:item.date,time:item.time,duration:item.duration,confirmNew:false,confirmOverlap:false};
   openModal('Day · Tạo lịch mới',`<form id="inline-form" class="inline-form"><p id="inline-summary" class="form-hint" role="status"></p><p class="inline-source">${escape(item.text)}</p>${item.relativeDateUnresolved?'<p class="form-hint">Chọn ngày cụ thể cho “'+escape(item.dateHint)+'”.</p>':''}<label>Tên lịch<input id="inline-title" maxlength="160" required value="${escape(draft.title)}"></label><div class="inline-fields-row"><label>Ngày<input id="inline-date" type="date" required value="${escape(draft.date)}"></label><label>Giờ bắt đầu<input id="inline-time" type="time" required value="${escape(draft.time)}"></label></div><label>Thời lượng (phút)<input id="inline-duration" type="number" min="5" max="1440" step="1" required value="${draft.duration}"></label>${item.interpretationNotes?.length?'<p class="form-hint">'+escape(item.interpretationNotes.join(' '))+'</p>':''}${item.requiresNewConfirmation?'<label class="inline-check"><input id="inline-confirm-new" type="checkbox" '+(draft.confirmNew?'checked':'')+'> Đoạn này nói đổi lịch. Tôi muốn tạo lịch mới.</label>':''}<label class="inline-check" id="inline-overlap-wrap" hidden><input id="inline-confirm-overlap" type="checkbox"> Vẫn thêm lịch trùng giờ</label><p id="inline-error" role="alert" hidden></p><div class="modal-actions"><button type="button" class="secondary" id="inline-back">Quay lại</button><button type="submit" class="primary" id="inline-submit">Thêm vào Fri</button></div></form>`);
   const read=()=>draft={title:$('inline-title').value,date:$('inline-date').value,time:$('inline-time').value,duration:Number($('inline-duration').value),confirmNew:!!$('inline-confirm-new')?.checked,confirmOverlap:!!$('inline-confirm-overlap')?.checked};
   const update=()=>{read();$('inline-summary').textContent=draft.date&&$('inline-date').checkValidity()?new Date(draft.date+'T12:00:00').toLocaleDateString('vi-VN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+(draft.time?' · '+draft.time:''):'';try{Core.validateDraft(draft,item);$('inline-submit').disabled=saving}catch{$('inline-submit').disabled=true}};
   $('inline-form').addEventListener('input',update);$('inline-back').onclick=()=>intake();update();
   $('inline-form').onsubmit=async event=>{
    event.preventDefault();if(saving)return;saving=true;update();$('inline-error').hidden=true;
    try{const result=await commit(read(),item);closeModal();draft=null;toast(result.duplicate?'Lịch này đã có trong Fri.':'Đã thêm vào Fri.');}
    catch(error){if(error.code==='FRI_INLINE_OVERLAP')$('inline-overlap-wrap').hidden=false;$('inline-error').textContent=error.message;$('inline-error').hidden=false;}
    finally{saving=false;if($('inline-submit'))update()}
   };
   ($('inline-date').value?$('inline-time').value?$('inline-title'):$('inline-time'):$('inline-date')).focus();
  }
  window.FRI_INLINE={open:intake,review};
  // The fragment stays on-device and is consumed only as untrusted draft text.
  // Nothing is saved before the user confirms the normal editor.
  if(location.hash.startsWith('#fri-capture=')&&location.hash.length<=8000){
   try{const params=new URLSearchParams(location.hash.slice(1)),incoming=params.get('fri-capture'),stamp=params.get('fri-authored'),age=Date.now()-Date.parse(stamp);history.replaceState(null,'',location.pathname+location.search);if(incoming?.length<=1200){const item=Core.analyzeEdit(incoming,{caret:incoming.length,sourceTimestamp:Number.isFinite(age)&&age>=0&&age<=60000?stamp:''});if(item)review(item);else intake(incoming)}}catch{}
  }
 };
})();
