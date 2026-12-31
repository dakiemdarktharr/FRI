(()=>{
  const $=s=>document.querySelector(s), root=document.documentElement, bridge=window.friDesktop;
  const platform=bridge?.platform||(/Mac/i.test(navigator.platform)?'darwin':'win32');
  root.dataset.platform=platform;
  if(bridge){root.classList.add('native-app');root.dataset.material=bridge.material;}
  if (bridge?.openUsageGuide) {
    const book = document.createElement('button');
    book.id = 'fri-usage-guide';
    book.className = 'titlebar-toggle';
    book.title = 'Thử kế hoạch mẫu';
    book.setAttribute('aria-label', book.title);
    book.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14"/></svg>';
    book.addEventListener('click', () => bridge.openUsageGuide());
    $('#refresh-sources').before(book);
  }
  const popover=$('#app-menu-popover');
  let trigger=null;
  const menus={
    new:[['Mốc hạn một lần','deadline','Ngày và giờ đến hạn'],['Lịch hẹn','schedule','Lịch hẹn có thời lượng']],
    file:[['Tạo kế hoạch','menu:new'],['Thêm nguồn','intake'],['Kiểm tra nguồn','refresh'],['Tiện ích','widgets'],['Sao lưu lịch','menu:backup']],
    backup:[['Xuất sao lưu…','export'],['Khôi phục sao lưu…','import']],
    tools:[['Day · Nhận lịch từ văn bản','inline-capture'],['Tìm thời gian làm việc','focus'],['Gợi ý cho lịch','insights'],['Tìm giờ chung · trên thiết bị','together']],
    edit:[['Hoàn tác lần xóa','undo'],['Tìm lịch','search','Ctrl/⌘ F'],['Sửa hoặc xóa lịch','manage'],['Công cụ lập kế hoạch','menu:tools'],['Cài đặt','settings','Ctrl/⌘ ,']],
    view:[['Lịch sắp tới','day'],['Tuần','week'],['Tháng','month'],['Năm','year'],null,['Ẩn/hiện thanh bên','sidebar','Ctrl/⌘ B'],['Bật/tắt toàn màn hình','fullscreen']],
    help:[['Phím tắt','shortcuts'],['Kiểm tra cập nhật…','updates'],['Về FRI','about']]
  };
  if(bridge?.openMeetingAgent && platform!=='darwin') menus.tools.unshift(['Trợ lý lịch…','meeting-agent']);
  if(bridge?.openInlineAssistant && platform==='win32') menus.tools.unshift(['Day bên ngoài Fri…','inline-assistant']);
  const updateButton=$('#fri-update'), updateAnnouncement=$('#fri-update-status');
  let updateState=null, updateBusy=false, lastUpdatePhase='';
  function updateToast(message){$('#toast').textContent=message;$('#toast').hidden=false;}
  function renderUpdate(next){
    if(!next||typeof next.phase!=='string')return;updateState=next;
    const labels={checking:'Đang kiểm tra…',available:'Cập nhật v'+next.latestVersion,manual:'Tải v'+next.latestVersion,downloading:'Đang tải '+Math.floor(next.percent||0)+'%',ready:'Khởi động lại để cập nhật',installing:'Đang chuẩn bị khởi động lại…',error:'Thử cập nhật lại'};
    updateButton.hidden=!bridge||!labels[next.phase];updateButton.dataset.phase=next.phase;
    updateButton.disabled=updateBusy||['checking','downloading','installing'].includes(next.phase);
    updateButton.querySelector('.fri-update-label').textContent=labels[next.phase]||'Kiểm tra cập nhật';
    updateButton.title=next.message||labels[next.phase]||'';
    updateButton.setAttribute('aria-label',(labels[next.phase]||'Kiểm tra cập nhật')+(next.message?'. '+next.message:''));
    if(next.phase!==lastUpdatePhase){updateAnnouncement.textContent=next.phase==='downloading'?'Đang tải bản cập nhật Fri':next.message||labels[next.phase]||'';lastUpdatePhase=next.phase;}
  }
  async function updateAction(action){
    if(!bridge?.updateAction||updateBusy)return;updateBusy=true;if(updateState)renderUpdate(updateState);
    try{
      if(action==='install'){
        if(typeof window.FRI_PREVIEW?.flush!=='function')throw Error('Not ready');
        await window.FRI_PREVIEW.flush();
      }
      const next=await bridge.updateAction(action);renderUpdate(next);
      if(['current','unavailable','error'].includes(next.phase)||(next.phase==='ready'&&action==='install'))updateToast(next.message);
    }catch{updateToast(action==='install'?'Thay đổi mới nhất chưa được lưu. Giữ Fri mở rồi thử lại.':'Chưa kiểm tra được bản cập nhật. Hãy thử lại sau.');}
    finally{updateBusy=false;if(updateState)renderUpdate(updateState);}
  }
  if(bridge?.updateAction){
    const unsubscribe=bridge.onUpdateState(renderUpdate);
    bridge.updateAction('status').then(renderUpdate).catch(()=>{});
    updateButton.addEventListener('click',()=>{const actions={available:'download',manual:'open-releases',ready:'install',error:'check'};const action=actions[updateState?.phase];if(action)void updateAction(action)});
    window.addEventListener('beforeunload',()=>unsubscribe?.(),{once:true});
  }
  function closeMenu(focus=false){popover.hidden=true;trigger?.setAttribute('aria-expanded','false');if(focus)trigger?.focus();trigger=null;}
  async function command(action){
    // Native accelerators must not replace an editor or a pending import question.
    if(document.querySelector('dialog[open]'))return;
    if(['close','fullscreen'].includes(action)){
      if(bridge){await bridge.windowAction(action);return;}
      if(action==='fullscreen'){if(document.fullscreenElement)await document.exitFullscreen();else await $('#app').requestFullscreen?.();}
      else $('#toast').textContent='Nút cửa sổ chỉ hoạt động trong ứng dụng desktop.', $('#toast').hidden=false;
      return;
    }
    if(action==='meeting-agent' && bridge?.openMeetingAgent){await bridge.openMeetingAgent();return;}
    if(action==='inline-assistant' && bridge?.openInlineAssistant){await bridge.openInlineAssistant();return;}
    if(action==='updates'){
      if(bridge)await updateAction('check');
      else {$('#toast').textContent='Cài ứng dụng FRI desktop để kiểm tra cập nhật.';$('#toast').hidden=false;}
      return;
    }
    window.FRI_COMMAND?.(action);
  }
  function showMenu(button,kind){
    const wasOpen=!kind&&trigger===button&&!popover.hidden;closeMenu();if(wasOpen)return;
    trigger=button;button.setAttribute('aria-expanded','true');
    const icons={'menu:new':'plus',intake:'folder',refresh:'check',widgets:'grid','menu:backup':'folder',export:'folder',import:'folder',deadline:'clock',schedule:'calendar',search:'search',settings:'settings','menu:tools':'settings',focus:'clock',insights:'grid',together:'calendar',day:'grid',week:'calendar',month:'calendar',year:'calendar',sidebar:'grid',fullscreen:'grid',undo:'check',manage:'calendar',shortcuts:'settings',updates:'check',about:'grid','meeting-agent':'calendar'};
    popover.innerHTML=menus[kind||button.dataset.menu].map(item=>item?`<button role="menuitem" data-command="${item[1]}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${window.FriSymbols[icons[item[1]]||'grid']}"/></svg><span>${item[0]}</span>${item[2]?`<small>${item[2]}</small>`:''}</button>`:'<hr role="separator">').join('');
    popover.hidden=false;
    const r=button.getBoundingClientRect();popover.style.left=Math.max(8,Math.min(r.left,innerWidth-popover.offsetWidth-8))+'px';popover.style.top=Math.min(r.bottom+6,innerHeight-popover.offsetHeight-8)+'px';
    popover.querySelector('button')?.focus();
  }
  document.addEventListener('click',async e=>{
    const menu=e.target.closest('[data-menu]');if(menu){showMenu(menu);return;}
    const item=e.target.closest('[data-command]');if(item){const action=item.dataset.command;if(action.startsWith('menu:')){showMenu(trigger,action.slice(5));return}closeMenu(true);await command(action);return;}
    if(!popover.contains(e.target))closeMenu();
    const control=e.target.closest('[data-window]');if(control){if(bridge)await bridge.windowAction(control.dataset.window);else{ $('#toast').textContent='Nút cửa sổ chỉ hoạt động trong ứng dụng desktop.';$('#toast').hidden=false;}}
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||e.keyCode===229||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'&&!popover.hidden){e.preventDefault();closeMenu(true);return;}
    if(!popover.hidden&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      e.preventDefault();const items=[...popover.querySelectorAll('button')],i=items.indexOf(document.activeElement);items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();return;
    }
    if(e.key==='Tab'&&!popover.hidden){closeMenu(true);return;}
    const bar=[...document.querySelectorAll('.app-menus [data-menu]')],button=e.target.closest('[data-menu]');
    if(button&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();showMenu(button);if(e.key==='ArrowUp')popover.querySelector('button:last-child')?.focus();return;}
    if(['ArrowLeft','ArrowRight'].includes(e.key)&&(bar.includes(button)||bar.includes(trigger))){e.preventDefault();const wasOpen=!popover.hidden,current=trigger||button,next=bar[(bar.indexOf(current)+(e.key==='ArrowRight'?1:bar.length-1))%bar.length];closeMenu();next.focus();if(wasOpen)showMenu(next);return;}
    if(!popover.hidden&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.length===1&&e.key!==' '){
      const items=[...popover.querySelectorAll('button')],index=items.indexOf(document.activeElement),ordered=[...items.slice(index+1),...items.slice(0,index+1)];
      const next=ordered.find(b=>b.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase()));if(next){e.preventDefault();next.focus()}
    }
  });
  document.querySelector('.app-titlebar').addEventListener('dblclick',e=>{if(!e.target.closest('button')&&bridge)bridge.windowAction('maximize');});
  window.addEventListener('resize',()=>closeMenu());
  bridge?.onCommand(command);
  bridge?.onWindowState(s=>{
    const b=$('[data-window=maximize]');b.setAttribute('aria-label',s.maximized?'Khôi phục kích thước cửa sổ':'Phóng to cửa sổ');
    root.classList.toggle('window-maximized',s.maximized);root.classList.toggle('window-unfocused',!s.focused);
  });
})();
