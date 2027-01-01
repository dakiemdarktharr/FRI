(async()=>{
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={down:'m6 9 6 6 6-6',plus:'M12 5v14M5 12h14',close:'m6 6 12 12M18 6 6 18',left:'m14 5-7 7 7 7',right:'m10 5 7 7-7 7',check:'m5 12 4.5 4.5L19 7',calendar:'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2ZM7 2v4M17 2v4M3 10h18M7 14h2M13 14h2M7 17h2',grid:'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z',layers:'m12 3 9 5-9 5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-2 4 6 6',settings:'M9.5 3h5l.7 2.5 2 .9 2.4-.6 2.5 4.3-1.8 1.9v2l1.8 1.9-2.5 4.3-2.4-.6-2 .9-.7 2.5h-5l-.7-2.5-2-.9-2.4.6L1.9 16l1.8-1.9v-2L1.9 10l2.5-4.3 2.4.6 2-.9ZM15.5 12.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',more:'M5 12h.01M12 12h.01M19 12h.01',link:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',external:'M14 3h7v7M21 3l-9 9M10 5H5v14h14v-5',music:'M9 18V5l11-2v13M9 8l11-2M9 18c0 2-6 4-6 1s6-4 6-1Zm11-2c0 2-6 4-6 1s6-4 6-1Z',sliders:'M4 7h16M4 17h16M8 4v6M16 14v6',mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8',menu:'M4 6h16M4 12h16M4 18h16',arrow:'M12 19V5m-6 6 6-6 6 6',sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16M15 5v16',heart:'M12 20S2 14 2 7a5 5 0 0 1 10-1A5 5 0 0 1 22 7c0 7-10 13-10 13Z',play:'m8 5 11 7-11 7Z',pause:'M8 5v14M16 5v14',edit:'m4 16 12-12 4 4L8 20H4Zm10-10 4 4',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',folder:'M3 6h7l2 3h9v11H3ZM3 6V4h7l2 2h7v3',volume:'M4 9h4l5-4v14l-5-4H4ZM17 8a7 7 0 0 1 0 8M20 5a12 12 0 0 1 0 14',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',leaf:'M5 18C-1 8 11 1 20 3c2 10-6 20-15 15Zm0 0 9-9',upload:'M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6'};
Object.assign(paths,window.FriSymbols||{});
const icon=(n)=>({left:'Trước',right:'Sau',down:'Thêm',arrow:'Lên',external:'Mở',upload:'Thêm'}[n]?'<span class="nav-word" aria-hidden="true">'+{left:'Trước',right:'Sau',down:'Thêm',arrow:'Lên',external:'Mở',upload:'Thêm'}[n]+'</span>':`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]||paths.calendar}" ${n==='more'?'stroke-width="4"':''}/></svg>`);
function icons(root=document){$$('[data-icon]',root).forEach(e=>e.innerHTML=icon(e.dataset.icon));}
const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dateOf=s=>new Date(s+'T12:00:00');
let today=dateKey(new Date());
const shiftDate=(s,n)=>{const d=dateOf(s);d.setDate(d.getDate()+n);return dateKey(d)};
const fmt=(s,opts)=>dateOf(s).toLocaleDateString('vi-VN',opts);
const shortDate=s=>fmt(s,{month:'short',day:'numeric'});
const timeParts=t=>{let [h,m]=(t||'09:00').split(':').map(Number);return {main:`${h%12||12}:${String(m).padStart(2,'0')}`,period:h>=12?'PM':'AM'}};
const timeLabel=t=>{const p=timeParts(t);return `${p.main} ${p.period}`};
const minutes=t=>t.split(':').reduce((a,n,i)=>a+(+n)*(i?1:60),0);
const duration=n=>n===0?'Mốc hạn':n>=60?`${Math.floor(n/60)}h${n%60?' '+n%60+'m':''}`:`${n}m`;
const importedTask=t=>!!t&&(t.imported||t.sourceId||Object.prototype.hasOwnProperty.call(t,'sourceKey'));
const uid=()=>crypto.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const demo=[
 ['Morning pages','08:00',20,'Personal','A quiet corner','A cup of something warm, a blank page, and twenty minutes just for you. No agenda. Just a little space.',true],
 ['Make something meaningful','09:00',120,'Work','The studio','Two uninterrupted hours to explore the next chapter of FRI. Sketch the essential screens, then choose one idea to take further.',false],
 ['Coffee with Jamie','11:30',45,'Personal','The little coffee shop','Catch up with Jamie. Bring the book you promised, and leave a little room for a longer conversation.',false],
 ['Design catch-up','13:00',60,'Work','Studio · Table 04','Walk through the latest direction with the team. Focus on the day view, the companion, and how everything feels together.',false],
 ['A walk, without a screen','14:30',30,'Personal','Riverside path','Take the longer way around. A little fresh air before the afternoon begins again.',true],
 ['A little room to read','16:00',90,'Personal','Home','Pick up where you left off. Notifications off, feet up. There is no need to finish the whole chapter.',false],
 ['Reset for tomorrow','18:00',25,'Personal','Home','Clear your desk, choose tomorrow’s first small task, and let today be enough.',false]
];
const seed=()=>({version:1,tasks:demo.map((a,i)=>({id:`sample-${i}`,title:a[0],time:a[1],duration:a[2],category:a[3],location:a[4],notes:a[5],done:a[6],date:today})),tabs:[today,shiftDate(today,1)],active:today,settings:{sidebar:'gradient',image:'',desktop:'sample',motion:true,glass:false,workspaceAppearance:1,large:false,layout:'feed',accent:'#087f8c',palette:'aqua',theme:'light',sounds:true},widgets:['upnext'],collections:['Work','Personal'],finished:[],drafts:[]});
let healthStorage;try{healthStorage=sessionStorage}catch{}const health=window.FriHealth.create(healthStorage);health.record('app-open');window.addEventListener('error',()=>health.record('unexpected-error'));window.addEventListener('unhandledrejection',()=>health.record('unexpected-error'));
let persistence=window.friDesktop||(window.FRI_WEB_APP?window.FriBrowserStore.create():null);
let dayController=null;
let recoveryGeneration=0,writeEpoch=0;
// An older or restored calendar may lack fields, name a removed palette, or predate
// the opaque appearance, which is adopted once; later glass choices stay as they are.
const complete=raw=>{const next={...seed(),...raw,settings:{...seed().settings,workspaceAppearance:0,...raw.settings}},s=next.settings;if(!window.FriPalettes.palettes.some(p=>p.id===s.palette))s.palette='aqua';if(s.workspaceAppearance!==1){s.glass=false;s.workspaceAppearance=1}return next};
// Takes over a calendar that was read or written elsewhere. Each window keeps the day it is looking at.
const adopt=stored=>{const active=state.active;baseline=JSON.parse(JSON.stringify(stored));state=complete(stored);state.active=active;if(!state.tabs.includes(active))state.tabs.push(active)};
let storageBlocked=false,state,baseline=null,pendingSaves=0,saveQueue=Promise.resolve(),sourceQueue=Promise.resolve(),writeRunning=false;const pendingWrites=[];
for(;;)try{const secure=persistence?await persistence.loadState():null;const raw=secure?.state||(persistence?null:JSON.parse(localStorage.getItem('fri-liquid-preview-v1')));state=raw?complete(window.FriState.validate(raw)):seed();if(!raw&&persistence){state.tasks=[];state.tabs=[today];state.finished=[];await persistence.saveState(null,state)}if(window.friDesktop)localStorage.removeItem('fri-liquid-preview-v1');baseline=JSON.parse(JSON.stringify(raw||state));break}
catch(e){if(!storageBlocked&&(e.code==='FRI_STORAGE_BLOCKED'||e.name==='SecurityError')){storageBlocked=true;persistence=window.FriBrowserStore.temporary();continue}health.record('load-failed');document.body.replaceChildren();const message=document.createElement('p');message.textContent='Không mở được dữ liệu an toàn. FRI đã giữ nguyên kho đã lưu. Hãy đóng rồi mở lại; nếu vẫn lỗi, giữ bản sao thư mục dữ liệu và dùng hướng dẫn khôi phục. Đừng xóa dữ liệu trình duyệt.';message.style.cssText='color:white;padding:60px;font:20px system-ui';document.body.append(message);return}
// A new session always opens today; tabs and saved appointments remain available.
state.active=today;if(!state.tabs.includes(today))state.tabs.unshift(today);
let feedDays=14;
const focus=window.FriFocus;
let editorBaseline='',modalGeneration=0;
const draftForm=()=>$('#appointment-form,#edit-import,#source-intake');
const draftValue=form=>JSON.stringify([...new FormData(form)].map(([k,v])=>[k,typeof v==='string'?v:(v.name?[v.name,v.size,v.lastModified]:null)]));
let view='day',collection=null,showCompleted=true,monthCursor=state.active,yearCursor=dateOf(state.active).getFullYear(),stackOpen=false,modalReturn=null,hoverTimer,toastTimer,undo=null,calendarPicker=false;
const modal=$('#modal'),content=$('#modal-content');
if(storageBlocked){const note=document.createElement('section');note.id='storage-notice';note.className='discard-guard';note.setAttribute('role','alert');note.innerHTML='<p>Trình duyệt này chặn việc lưu. Kế hoạch sẽ mất khi bạn đóng trang; lịch đã lưu trước đó, nếu có, vẫn được giữ nguyên. Hãy cho phép trang lưu dữ liệu rồi tải lại, hoặc xuất sao lưu trước khi đóng.</p><div><button type="button" class="secondary" data-command="export">Xuất sao lưu…</button></div>';$('.workspace-inner').prepend(note)}
function save(){
 writeEpoch++;
 queueMicrotask(()=>dayController?.changed());
 if(persistence){const next=JSON.parse(JSON.stringify(state)),base=baseline;baseline=next;pendingWrites.push({base,next});pendingSaves=pendingWrites.length;
 if(!writeRunning){writeRunning=true;saveQueue=(async()=>{try{while(pendingWrites.length){const write=pendingWrites[0],result=await persistence.saveState(write.base,write.next);pendingWrites.shift();pendingSaves=pendingWrites.length;if(!pendingSaves){adopt({...state,...result.state});render()}}}catch(error){void saveFailure(error)}finally{writeRunning=false}})()}return true}
 try{localStorage.setItem(window.FRI_WEB_APP?'fri-web-calendar-v1':'fri-liquid-preview-v1',JSON.stringify(state));return true}catch{toast('Kho lưu đã đầy. Thay đổi vẫn được giữ trong cửa sổ này.');return false}
}
// Storage, backup and import code is shared with the English calendar and the
// Apple app, so its messages are English. This view is Vietnamese.
const texts=[
 [/(\d{4})-(\d\d)-(\d\d) (\d\d:\d\d) overlaps /g,'$3/$2/$1 $4 trùng giờ với '],
 [/Not enough free time before the deadline: (\d+) minutes remain\. Increase lead days, widen work hours or reduce the estimate\./g,'Không đủ giờ trống trước hạn: còn thiếu $1 phút. Tăng số ngày chuẩn bị, mở rộng giờ làm việc hoặc giảm thời lượng.'],
 ['Choose a valid work window and session length.','Chọn khung giờ làm việc và thời lượng mỗi phiên hợp lệ.'],
 ['End date must be on or after the start.','Ngày kết thúc phải từ ngày bắt đầu trở đi.'],
 ['Import one academic year at a time.','Mỗi lần chỉ nhập một năm học.'],
 ['Only the first 500 plans were read.','Chỉ đọc 500 lịch đầu tiên.'],
 ['Choose a JSON array of appointments or an object with an events array.','Chọn tệp JSON là danh sách lịch hoặc có mục events.'],
 ['This CSV has an unclosed quoted field.','Tệp CSV có dấu ngoặc kép chưa đóng.'],
 ['CSV needs a title column. Use date, time, duration and kind for scheduling.','Tệp CSV cần cột title. Dùng thêm các cột date, time, duration và kind để xếp lịch.'],
 ['Choose a FRI free-time file','Chọn tệp giờ trống do FRI xuất.'],
 ['Invalid free-time interval','Tệp giờ trống có khoảng thời gian không hợp lệ.'],
 ['Backup exceeds 16 MB','Tệp sao lưu vượt 16 MB.'],
 ['Backup is not valid JSON','Tệp này không phải bản sao lưu FRI hợp lệ.'],
 ['Unsupported FRI backup version','Tệp này không phải bản sao lưu FRI, hoặc thuộc phiên bản chưa được hỗ trợ.'],
 ['Backup has no valid integrity record','Bản sao lưu thiếu mã kiểm tra toàn vẹn hợp lệ.'],
 ['Backup integrity check failed. The file was changed or damaged.','Bản sao lưu không qua được kiểm tra toàn vẹn. Tệp đã bị sửa hoặc hỏng.'],
 ['Secure backup verification is unavailable. Open FRI over HTTPS or localhost.','Không thể kiểm tra bản sao lưu an toàn. Mở FRI qua HTTPS hoặc localhost.'],
 ['Calendar changed in another window. Review the latest version before saving this change.','Lịch đã thay đổi ở cửa sổ khác. Xem bản mới nhất trước khi lưu thay đổi này.'],
 ['Calendar exceeds 8 MB','Lịch vượt 8 MB. Xuất bản sao lưu rồi xóa bớt dữ liệu cũ.'],
 ['Calendar is too complex','Lịch có quá nhiều dữ liệu để lưu.'],
 ['Appointment crosses midnight','Lịch phải kết thúc trước nửa đêm.'],
 [/Invalid (?:calendar|circular calendar|appointment|deadline|all-day appointment|flexible time limit|active date|categories|widgets)(?: (?:number|value|field|dates|collection|kind|details|completion))?(?![\w ])/g,'Dữ liệu lịch không hợp lệ.'],
 ['Browser storage is full. Export a backup before closing FRI.','Bộ nhớ trình duyệt đã đầy. Xuất bản sao lưu trước khi đóng FRI.'],
 ['Calendar could not be saved. Your previous saved version is intact.','Chưa lưu được lịch. Bản đã lưu trước đó vẫn nguyên vẹn.'],
 ['Calendar storage is closed','Kho lưu lịch đã đóng. Tải lại trang để tiếp tục.'],
 ['This browser cannot open reliable calendar storage. Export your data and use a supported browser.','Trình duyệt này không mở được kho lưu lịch tin cậy. Xuất dữ liệu và dùng trình duyệt được hỗ trợ.'],
 ['Another tab is blocking the calendar upgrade. Close older FRI tabs and retry.','Một thẻ khác đang chặn việc mở lịch. Đóng các thẻ FRI cũ rồi thử lại.'],
 ['Calendar storage could not be opened. Existing data has not been replaced.','Không mở được kho lưu lịch. Dữ liệu hiện có không bị thay thế.'],
 ['Saved calendar could not be validated. It has not been replaced.','Lịch đã lưu không hợp lệ và chưa bị thay thế.'],
 ['Legacy calendar storage could not be read safely. No saved data was changed.','Không đọc được kho lưu cũ một cách an toàn. Dữ liệu đã lưu không thay đổi.'],
 ['The migrated calendar database is missing. Restore a verified backup; the diagnostic copy has not replaced your calendar.','Không tìm thấy kho lưu lịch. Hãy khôi phục một bản sao lưu; bản chẩn đoán chưa thay thế lịch của bạn.'],
 ['Your previous browser calendar is invalid. It has not been replaced. Export the original data for recovery.','Lịch cũ trong trình duyệt không hợp lệ và chưa bị thay thế. Xuất dữ liệu gốc để khôi phục.'],
 ['Calendar has not been opened safely. Existing data has not been overwritten.','Lịch chưa được mở an toàn. Dữ liệu hiện có không bị ghi đè.'],
 ['Choose a valid calendar timezone','Chọn múi giờ hợp lệ.'],
 ['Choose a reminder between 0 and 10080 minutes','Chọn thời gian nhắc từ 0 đến 10080 phút.']
];
window.FriText=message=>texts.reduce((text,[from,to])=>typeof from==='string'?text.replaceAll(from,to):text.replace(from,to),String(message??''));
function toast(message,undoFn){message=window.FriText(message);window.FriSound?.play('notification',{message});clearTimeout(toastTimer);undo=undoFn||null;$('#toast').innerHTML=escape(message)+(undo?' <button data-action="undo">Hoàn tác</button>':'');$('#toast').hidden=false;if(!undo)toastTimer=setTimeout(()=>$('#toast').hidden=true,7000)}
const currentTasks=()=>state.tasks.filter(t=>t.date===state.active).sort((a,b)=>a.time.localeCompare(b.time));
function openDay(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;state.active=date;if(!state.tabs.includes(date))state.tabs.push(date);view='day';monthCursor=date;collection=null;save();render();$('#workspace-scroll').scrollTop=0;$('#app').classList.remove('sidebar-open')}
function openModal(title,body,subtitle=''){
 clearTimeout(hoverTimer);$('#hover-preview').hidden=true;
 const prior=focus.remember(),sameTitle=$('#modal-title')?.textContent===title;
 if(!modal.open)modalReturn=prior;
 const generation=++modalGeneration;
 content.innerHTML=`<div class="modal-body"><header class="modal-heading"><div><h2 id="modal-title" tabindex="-1">${escape(title)}</h2></div><button type="button" class="icon-button" data-action="close-modal" aria-label="Đóng">${icon('close')}</button></header>${body}</div>`;
 icons(content);window.FriTimePicker.decorate(content);if(!modal.open)modal.showModal();
 const form=draftForm();editorBaseline=form?draftValue(form):'';
 requestAnimationFrame(()=>{if(!modal.open||generation!==modalGeneration||$('#time-picker')?.open)return;
  if(content.contains(document.activeElement)&&!document.activeElement.matches('[data-action="close-modal"],#modal-title'))return;
  if(sameTitle&&prior.inModal&&prior.selector&&$(prior.selector,content)){focus.restore(prior);return}
  ($$('[autofocus]',content).find(focus.visible)||$('.day-cell[tabindex="0"]',content)||$('#modal-title')).focus();
 });
}
function closeModal(){modalGeneration++;modal.close();focus.restore(modalReturn)}
function requestClose(){
 const form=draftForm();
 if(form&&draftValue(form)!==editorBaseline){
  if(!$('#discard-guard')){const box=document.createElement('section');box.id='discard-guard';box.className='discard-guard';box.setAttribute('role','alert');box.innerHTML='<p>Bỏ các thay đổi này?</p><div><button type="button" class="primary" id="keep-editing">Tiếp tục sửa</button><button type="button" class="secondary" id="discard-edit">Bỏ thay đổi</button></div>';form.before(box);$('#keep-editing').onclick=()=>{box.remove();$$('input:not(.time-value),textarea,select',form).find(focus.visible)?.focus()};$('#discard-edit').onclick=closeModal}
  $('#keep-editing').focus();return;
 }
 if(!reviewEdit&&reviewDrafts.length&&$('#review-form,[data-action="review-save"]',content)){
  if(!staleReview())saveReview(true);
  return;
 }
 closeModal();
}
modal.addEventListener('cancel',e=>{e.preventDefault();requestClose()});
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)requestClose()}});
modal.addEventListener('close',()=>{if(modal.open)return;calendarPicker=false;window.speechSynthesis?.cancel();focus.restore(modalReturn)});
function renderTabs(){$('#tabs').innerHTML=state.tabs.map(d=>`<div class="day-tab ${d===state.active?'active':''}"><button class="tab-select" aria-pressed="${d===state.active}" tabindex="${d===state.active?0:-1}" data-action="tab" data-date="${d}">${icon('calendar')}<span>${d===today?'Hôm nay':fmt(d,{weekday:'short'})} · ${shortDate(d)}</span></button><button class="tab-close" tabindex="${d===state.active?0:-1}" data-action="close-tab" data-date="${d}" aria-label="Đóng ngày ${escape(shortDate(d))}">${icon('close')}</button></div>`).join('')}
function render(){
 window.FriSound?.setEnabled(state.settings.sounds);
 const soundToggle=document.getElementById('sound-setting');if(soundToggle)soundToggle.checked=state.settings.sounds!==false;
 const mark=focus.remember();
 renderTabs();icons();const tasks=currentTasks(),done=tasks.filter(t=>t.done).length,total=tasks.length,complete=total>0&&done===total,finished=state.finished.includes(state.active);
 $('#today-small').textContent=shortDate(today);$('#side-count').textContent=tasks.length;
 $('#weekday').textContent=fmt(state.active,{weekday:'long'});$('#full-date').textContent=fmt(state.active,{month:'long',day:'numeric',year:'numeric'});
 $('#progress-number').textContent=finished?'Đã xong':total?`${done}/${total}`:'Trống';
 $('#ring-fill').style.strokeDashoffset=326.73*(1-(total?done/total:0));$('#day-complete').classList.toggle('ready',complete);$('#day-complete').setAttribute('aria-disabled',String(!complete));$('#day-complete').setAttribute('aria-label',finished?'Ngày đã hoàn thành':complete?'Hoàn thành ngày':`Đã xong ${done}/${total} kế hoạch. Hoàn thành tất cả để khép lại ngày này.`);
 $$('.nav-group [data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
 $('#filter-button').innerHTML=icon('sliders')+`<span>${showCompleted?'Tất cả kế hoạch':'Chưa xong'}</span>`;
 $('#calendar-view').value=view;
 $('#app').dataset.view=view; if(view==='day')renderMosaic();else if(view==='week')renderWeek();else if(view==='month')renderMonth();else renderYear();renderWidgets();window.FRI_INBOX?.paint();focus.preserve(mark);focus.syncSidebar();
}
function taskMarkup(t,i,height){const tp=timeParts(t.time);return `<article class="task ${i%3===1?'marsala':''} ${t.done?'completed':''} ${t.duration>=90?'large':''}" data-task="${t.id}" style="height:${height}px"><span class="task-orbit"></span><button class="task-open" data-action="detail" data-id="${t.id}" data-hover-task="${t.id}" aria-label="${escape(t.title)}, ${timeLabel(t.time)}, ${duration(t.duration)}"><span class="task-top"><span class="task-tag">${escape(t.kind==='deadline'?'Mốc hạn':t.category)}</span><span class="task-duration">${duration(t.duration)}</span></span><span class="task-time">${tp.main}<small>${tp.period}</small></span><span class="task-title">${escape(t.title)}</span><span class="task-place">${escape(t.location||'')}</span></button><div class="task-bottom"><button class="task-toggle" data-action="toggle-task" data-id="${t.id}" aria-pressed="${t.done}" aria-label="${t.done?'Mở lại':'Complete'} ${escape(t.title)}">${t.done?icon('check'):''}</button></div></article>`}
function feedContext(){return {tasks:state.tasks,start:state.active,today,escape,icon,fmt,shift:shiftDate,timeLabel,duration,collection,showCompleted,days:feedDays}}
function renderMosaic(){
 const mark=focus.remember();
 if(!state.tasks.length){$('#calendar-content').innerHTML='<section class="first-plan-card">__FIRST_PLAN_ART__<h2>Bắt đầu với một kế hoạch.</h2><p>Đưa vào một tin nhắn hoặc ảnh lịch. Day đọc nguồn và hỏi phần còn thiếu.</p><div class="first-plan-actions"><button class="primary" data-action="first-create">Tự tạo kế hoạch</button><button class="secondary" data-action="first-sample">Thử dữ liệu mẫu</button></div><button class="text-action" data-action="first-import">Đọc ảnh, tệp hoặc văn bản</button></section>';return;}
 $('#calendar-content').innerHTML=window.FriFeed.render(feedContext());focus.preserve(mark);
}
function samplePlan(){
 editor();const f=$('#appointment-form');f.elements.title.value='Coffee';f.elements.date.value=shiftDate(today,1);f.elements.time.value='19:00';
 window.FriTimePicker.sync(f);editorBaseline=draftValue(f);
 f.insertAdjacentHTML('afterbegin','<p class="sample-label">DỮ LIỆU MẪU · CHƯA LƯU</p>');
}

function renderWeek(){$('#calendar-content').innerHTML=window.FriFeed.week(feedContext())}
$('#calendar-view').addEventListener('change',e=>{view=e.target.value;render()});
document.addEventListener('click',e=>{if(e.target.closest('#feed-more')){feedDays+=14;renderMosaic()}if(e.target.closest('#week-prev,#week-next')){state.active=shiftDate(state.active,e.target.closest('#week-prev')?-7:7);save();render()}});
function monthCells(d,mini=false){const dt=dateOf(d),y=dt.getFullYear(),m=dt.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1-first.getDay());return Array.from({length:42},(_,i)=>{const day=new Date(start);day.setDate(start.getDate()+i);const key=dateKey(day),anchor=state.active.slice(0,7)===d.slice(0,7)?state.active:dateKey(first),items=state.tasks.filter(t=>t.date===key);if(mini)return `<span class="${key===today&&day.getMonth()===m?'today':''}" >${day.getMonth()===m?day.getDate():''}</span>`;return `<button tabindex="${key===anchor?0:-1}" ${key===today?'aria-current="date"':''} class="day-cell ${day.getMonth()!==m?'outside':''} ${key===today?'today':''}" data-action="pick-date" data-date="${key}" data-hover-date="${key}" aria-label="${escape(fmt(key,{month:'long',day:'numeric',year:'numeric'}))}, ${items.length} kế hoạch" style="animation-delay:${Math.min(i*10,250)}ms"><span class="date-number">${day.getDate()}</span><span class="date-dots">${items.slice(0,3).map(()=>'<i></i>').join('')}</span></button>`}).join('')}
function monthHTML(d,picker=false){return `<div class="calendar-toolbar"><h3 aria-live="polite">${fmt(d,{month:'long',year:'numeric'})}</h3><div><button class="icon-button" data-action="month-prev" data-picker="${picker}" aria-label="Tháng trước">${icon('left')}</button><button class="icon-button" data-action="month-next" data-picker="${picker}" aria-label="Tháng sau">${icon('right')}</button></div></div><div class="weekdays">${['CN','T2','T3','T4','T5','T6','T7'].map(d=>`<span>${d}</span>`).join('')}</div><div class="month-grid" role="group" aria-label="Các ngày trong tháng. Dùng phím mũi tên để di chuyển.">${monthCells(d)}</div>`}
function renderMonth(){const mark=focus.remember();$('#calendar-content').innerHTML=monthHTML(monthCursor);focus.preserve(mark)}
function renderYear(){const mark=focus.remember();$('#calendar-content').innerHTML=`<div class="calendar-toolbar"><h3>${yearCursor}</h3><div><button class="icon-button" data-action="year-prev" aria-label="Năm trước">${icon('left')}</button><button class="icon-button" data-action="year-next" aria-label="Năm sau">${icon('right')}</button></div></div><div class="year-grid">${Array.from({length:12},(_,i)=>{const d=dateKey(new Date(yearCursor,i,1));return `<button class="month-tile" data-action="pick-month" data-date="${d}" style="animation-delay:${i*22}ms"><strong>${fmt(d,{month:'long'})}</strong><span class="mini-month">${monthCells(d,true)}</span></button>`}).join('')}</div>`;focus.preserve(mark)}
const knownWidgets=['upnext','weather','maps','spotify','health'];
function renderWidgets(){const mark=focus.remember();const tasks=currentTasks(),pending=tasks.filter(t=>!t.done),now=new Date(),nowMinutes=now.getHours()*60+now.getMinutes();const next=state.active===today?(pending.find(t=>!t.allDay&&minutes(t.time)+t.duration>nowMinutes)||pending[0]):pending.find(t=>!t.allDay)||pending[0];const after=next?pending.filter(t=>t.id!==next.id):[],progress=tasks.length?100*tasks.filter(t=>t.done).length/tasks.length:0;$('#widgets').innerHTML=state.widgets.filter(w=>knownWidgets.includes(w)).map(w=>{if(w==='upnext'&&!state.tasks.length)return '';if(w==='upnext')return `<section class="widget up-next"><header class="widget-header"><h3>Sắp đến</h3>${icon('clock')}</header><div class="widget-progress"><span style="width:${progress}%"></span></div>${next?`<button class="next-open" data-action="detail" data-id="${next.id}"><span class="widget-time">${timeParts(next.time).main} <small>${timeParts(next.time).period}</small></span><h3 class="widget-title">${escape(next.title)}</h3><p class="widget-caption">${escape(next.location||'')}<br>${next.kind==='deadline'?'Hạn lúc '+timeLabel(next.time):duration(next.duration)}</p></button>`:`<h3 class="widget-title">${tasks.length?'Đã hoàn thành':'Còn chỗ cho kế hoạch mới'}</h3>${tasks.length?'':'<button class="secondary" data-action="first-create">Tự tạo kế hoạch</button>'}`}<div class="next-footer"><span>${pending.length?pending.length+' mục còn lại':''}</span><button class="stack-trigger" data-action="stack" aria-expanded="${stackOpen}">${stackOpen?'Thu gọn':'Sắp tới'}</button></div>${stackOpen?`<div class="upcoming-stack">${after.length?after.map((t,i)=>`<button class="stack-item" data-action="detail" data-id="${t.id}" style="animation-delay:${i*60}ms"><strong>${escape(t.title)}</strong><small>${timeLabel(t.time)} · ${duration(t.duration)}</small></button>`).join(''):'<p class="widget-caption">Đó là toàn bộ lịch của ngày này.</p>'}</div>`:''}</section>`;
 if(window.FRI_SERVICE_CARD)return window.FRI_SERVICE_CARD(w);
 const config={weather:['sun','WEATHER','24°','A little sunshine','Da Nang · Sample forecast'],maps:['map','ON THE WAY','12 min','The little coffee shop','Walking · Sample route'],spotify:['music','FOCUS MUSIC','Slow Sunday','A softer soundtrack','Spotify connection coming later'],health:['heart','YOUR PACE','4,280','A few more steps','Sample activity · Goal 6,000']}[w];return `<section class="widget sample-widget"><header class="widget-header"><h3>${config[1]}</h3><button class="tiny-button" data-action="remove-widget" data-widget="${w}" aria-label="Remove ${w} widget">${icon('close')}</button></header><span class="widget-time">${config[2]}</span><h3 class="widget-title">${config[3]}</h3><p class="widget-caption">${config[4]}</p>${w==='spotify'?`<button class="widget-play" data-action="music-demo" aria-label="Preview music controls">${icon('play')}</button>`:icon(config[0])}</section>`}).join('');focus.preserve(mark)}
function detail(id){const t=state.tasks.find(t=>t.id===id);if(!t)return;openModal(t.title,`<div class="detail-time">${timeLabel(t.time)}</div><p class="form-hint">${fmt(t.date,{weekday:'long',month:'long',day:'numeric'})} · ${duration(t.duration)}</p><div class="detail-meta"><span class="pill">${escape(t.kind==='deadline'?'Mốc hạn':t.category)}</span><span class="pill">${escape(t.location||'Chưa có địa điểm')}</span><span class="pill">${t.done?'Đã hoàn thành':'Đã lên lịch'}</span></div>${t.notes?`<p class="detail-note">${escape(t.notes)}</p>`:''}<div class="modal-actions"><button class="danger" data-action="delete-one" data-id="${id}">Xóa</button><button class="secondary" data-action="edit" data-id="${id}">Sửa</button><button class="primary" data-action="detail-toggle" data-id="${id}">${t.done?'Mở lại':'Đánh dấu hoàn thành'}</button></div>`);const source=$(`[data-task="${id}"]`);if(source&&state.settings.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const a=source.getBoundingClientRect(),b=modal.getBoundingClientRect();modal.animate([{transform:`translate(${a.x+a.width/2-b.x-b.width/2}px,${a.y+a.height/2-b.y-b.height/2}px) scale(.8)`,opacity:.1},{transform:'none',opacity:1}],{duration:360,easing:'cubic-bezier(.2,.8,.2,1)'})}}
function toggleTask(id){const t=state.tasks.find(t=>t.id===id);if(!t)return;t.done=!t.done;if(t.done)window.FriSound?.play('success');if(!t.done)state.finished=state.finished.filter(d=>d!==t.date);save();render();}
function moreMenu(){openModal('Tùy chọn',`<div class="menu-options"><button class="menu-option" data-action="layout" data-layout="mosaic">${icon('grid')}<span><strong>Lưới theo thời lượng ${state.settings.layout==='mosaic'?'✓':''}</strong></span></button><button class="menu-option" data-action="layout" data-layout="list">${icon('menu')}<span><strong>Danh sách gọn ${state.settings.layout==='list'?'✓':''}</strong></span></button><button class="menu-option" data-action="manage">${icon('edit')}<span><strong>Sửa hoặc xóa lịch</strong></span></button><button class="menu-option" data-action="widgets">${icon('layers')}<span><strong>Sắp xếp tiện ích</strong></span></button></div>`)}
function manage(){const tasks=currentTasks();openModal('Lịch của bạn',`<form id="manage-form">${tasks.length?tasks.map(t=>`<label class="selection-row"><input type="checkbox" name="selected" value="${t.id}"><span>${escape(t.title)}<small>${timeLabel(t.time)} · ${duration(t.duration)}</small></span><button type="button" data-action="edit" data-id="${t.id}">Sửa</button></label>`).join(''):'<p class="form-hint">Chưa có kế hoạch trong ngày này.</p>'}<div class="modal-actions"><button type="button" class="secondary" data-action="close-modal">Hủy</button><button class="danger" ${tasks.length?'':'disabled'}>Xóa các mục đã chọn</button></div></form>`)}
function deleteTasks(ids){const deleted=state.tasks.filter(t=>ids.includes(t.id));if(!deleted.length)return;const finished=state.finished.filter(d=>deleted.some(t=>t.date===d));state.tasks=state.tasks.filter(t=>!ids.includes(t.id));state.finished=state.finished.filter(d=>!deleted.some(t=>t.date===d));save();closeModal();render();toast(`Đã xóa ${deleted.length} kế hoạch.`,()=>{state.tasks.push(...deleted.filter(d=>!state.tasks.some(t=>t.id===d.id)));state.finished=[...new Set([...state.finished,...finished.filter(d=>state.tasks.every(t=>t.date!==d||t.done))])];save();render();toast('Đã khôi phục kế hoạch.')})}
// A plan whose missing details were not answered stays here until it is resumed.
const unfinished=()=>state.drafts.filter(d=>{try{window.FriState.validate({version:1,settings:{},tasks:[{...d,time:d.time||'00:00'}]});return true}catch{return false}});
function editor(id=null,kind='schedule'){const waiting=id?0:unfinished().length;const t=id?state.tasks.find(t=>t.id===id):null;kind=t?.kind||kind;const isDeadline=kind==='deadline';openModal(t?'Sửa lịch hẹn':isDeadline?'Tạo mốc hạn':'Tạo lịch hẹn',`${waiting?`<button type="button" class="resume-drafts" data-action="draft-review">Còn ${waiting} kế hoạch chưa xong · Tiếp tục</button>`:''}<form id="appointment-form" data-id="${id||''}" data-kind="${kind}"><label class="form-field"><span>Tên kế hoạch</span><input name="title" maxlength="160" placeholder="Đặt tên kế hoạch" value="${escape(t?.title||'')}" required autofocus></label><div class="form-row"><label class="form-field"><span>Ngày</span><input type="date" name="date" value="${t?.date||state.active}" required></label><label class="form-field"><span>${isDeadline?'Giờ đến hạn':'Giờ bắt đầu'}</span><input type="time" name="time" value="${t?.time||''}"></label></div><div class="form-row"><label class="form-field" ${isDeadline?'hidden':''}><span>Thời lượng cần dành</span><select name="duration"><option value="">Hỏi sau</option>${[...new Set([15,20,25,30,45,60,90,120,180,240,...(t?.duration?[t.duration]:[])])].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${t?.duration===n?'selected':''}>${duration(n)}</option>`).join('')}</select></label><label class="form-field"><span>Nhóm</span><select name="category">${[...new Set([...state.collections,...(t?[t.category]:[])])].map(c=>`<option value="${escape(c)}" ${t?.category===c?'selected':''}>${escape(c||'Chưa chọn nhóm')}</option>`).join('')}</select></label></div><details class="plan-extras"><summary>Địa điểm và ghi chú</summary><label class="form-field"><span>Ở đâu? <small>Không bắt buộc</small></span><input name="location" maxlength="200" placeholder="Địa điểm hoặc liên kết cuộc họp" value="${escape(t?.location||'')}"></label><label class="form-field"><span>Ghi chú <small>Không bắt buộc</small></span><textarea name="notes" maxlength="2000" placeholder="Thông tin bạn muốn ghi nhớ">${escape(t?.notes||'')}</textarea></label><label class="flexible-option" ${isDeadline?'hidden':''}><input type="checkbox" name="flexible" ${t?.flexible?'checked':''} ${importedTask(t)?'disabled':''}><span>Có thể dời giờ<small>${importedTask(t)?'Lịch nhập từ nguồn giữ nguyên giờ.':'Day gợi ý giờ mới; bạn quyết định áp dụng.'}</small></span></label></details><div id="form-error" role="alert"></div><div class="modal-actions"><button class="primary" type="submit" name="intent" value="done">Xác nhận</button></div></form>`,t?'Giữ các dữ kiện cần thiết.':isDeadline?'Ngày và giờ đến hạn.':'Lịch hẹn có giờ bắt đầu và thời lượng.');$('#appointment-form')._baseTask=JSON.stringify(t);}
let reviewQueue=[],reviewDrafts=[],reviewIndex=0,reviewEdit=null,reviewExpected=null,reviewCalendar='',reviewClash=null;
function beginReview(items,edit=null){
 reviewDrafts=edit?[]:state.drafts.filter(d=>items.some(t=>t.id===d.id));
 reviewQueue=window.FriState.clone(items);reviewIndex=0;reviewEdit=edit;reviewExpected=edit?JSON.stringify(state.tasks.find(t=>t.id===edit)):null;reviewNext()}
function durationChoices(time){
 const left=1440-minutes(time),choices=[15,30,60,90,120].filter(n=>n<=left);
 if(!choices.length)choices.push(left);
 return choices.map(n=>'<option value="'+n+'">'+(n<60?n+' phút':n===90?'1 giờ 30 phút':n/60+' giờ')+'</option>').join('');
}
function staleReview(){
 if(reviewEdit)return false;
 if(!reviewQueue.some(t=>state.tasks.some(p=>p.id===t.id))&&
    reviewDrafts.every(d=>window.FriState.same(d,state.drafts.find(p=>p.id===d.id))))return false;
 openModal('Bản nháp đã thay đổi','<p class="detail-note">Kế hoạch đã được lưu hoặc sửa ở cửa sổ khác. Giữ lịch mới nhất. Nội dung bạn vừa nhập:</p>'+
  reviewQueue.map(t=>'<p>'+escape([t.title,t.date,t.time,t.duration&&duration(t.duration)].filter(Boolean).join(' · '))+'</p>').join('')+
  '<button class="primary" data-action="close-modal">Đóng</button>');
 return true;
}
function reviewNext(){if(staleReview())return;const missing=reviewQueue.find(t=>!t.time||(t.kind!=='deadline'&&!t.duration));if(missing){const needsTime=!missing.time;openModal(needsTime?(missing.kind==='deadline'?'Hạn chót lúc mấy giờ?':'Bắt đầu lúc mấy giờ?'):'Cần dành bao lâu?',`<form id="review-form" data-id="${escape(missing.id)}" data-field="${needsTime?'time':'duration'}"><div class="day-chat-head">${$('#day-asset').innerHTML}<p class="detail-note"><strong>${escape(missing.title)}</strong></p></div><label class="form-field"><span>${needsTime?(missing.kind==='deadline'?'Chọn giờ đến hạn':'Chọn giờ bắt đầu'):'Thời lượng cần dành'}</span>${needsTime?'<input type="time" name="answer" required autofocus>':'<select name="answer" autofocus>'+durationChoices(missing.time)+'</select>'}</label><div class="modal-actions"><button class="primary" type="submit">Xác nhận</button></div></form>`,'Day hỏi từng dữ kiện cần thiết để lưu lịch đúng.');return}
 reviewCalendar=JSON.stringify(state.tasks);const collisions=[];reviewQueue.forEach((t,i)=>{const peers=[...state.tasks.filter(p=>p.id!==reviewEdit),...reviewQueue.slice(0,i)];const other=t.kind==='deadline'?null:peers.find(p=>p.kind!=='deadline'&&p.date===t.date&&minutes(p.time)<minutes(t.time)+t.duration&&minutes(t.time)<minutes(p.time)+p.duration);if(other)collisions.push([t,other])});
 reviewClash=collisions[0]?.[0];if(collisions.length){openModal('Các lịch đang trùng giờ',`<div class="day-chat-head">${$('#day-asset').innerHTML}<p class="detail-note">Hai lịch này trùng giờ. Bạn có muốn giữ cả hai?</p></div>${collisions.map(([a,b])=>`<div class="chat-bubble"><strong>${escape(a.title)}</strong> · ${timeLabel(a.time)}<br>trùng giờ với ${escape(b.title)} · ${timeLabel(b.time)}</div>`).join('')}<div class="modal-actions"><button class="secondary" data-action="review-adjust">Sửa lịch đầu tiên</button><button class="primary" data-action="review-save">Giữ cả hai</button></div>`);return}commitReview()}
function commitReview(){if(staleReview())return;if(reviewEdit&&JSON.stringify(state.tasks.find(t=>t.id===reviewEdit))!==reviewExpected){openModal('Lịch đã thay đổi','<p class="detail-note">Lịch này vừa được sửa hoặc xóa ở cửa sổ khác. Bản đang sửa chưa ghi đè lên lịch mới.</p><p>'+reviewQueue.map(t=>escape(t.title+' · '+t.date+' '+t.time)).join('<br>')+'</p><button class="primary" id="review-latest-edit">Mở lịch mới để đối chiếu</button>');$('#review-latest-edit').onclick=()=>state.tasks.some(t=>t.id===reviewEdit)?editor(reviewEdit):closeModal();return}if(JSON.stringify(state.tasks)!==reviewCalendar){reviewNext();return}for(const t of reviewQueue)if(t.allDay&&(t.time!=='00:00'||t.duration!==1440))delete t.allDay;
 saveReview(false);
}
function saveReview(keepDraft){
 const prepare=next=>{
  if(keepDraft)next.drafts=next.drafts.map(d=>reviewQueue.find(t=>t.id===d.id)||d);
  else applyReview(next);
 };
 const done=()=>{
  if(!keepDraft){finishReview();return}
  closeModal();toast('Đã giữ bản nháp. Mở “Tạo mới” để tiếp tục.');
 };
 if(!persistence||!reviewDrafts.length||!$('#review-form,[data-action="review-save"]',content)){
  prepare(state);save();done();return;
 }
 // The other window may have committed before its notification reached us.
 // Verify the snapshot in the same transaction that saves or finishes a draft.
 const items=reviewQueue,generation=modalGeneration;
 const active=()=>items===reviewQueue&&generation===modalGeneration&&modal.open;
 const operation=sourceQueue.then(async()=>{
  await settleSaves();
  if(!active()||staleReview())return;
  if(!keepDraft&&JSON.stringify(state.tasks)!==reviewCalendar){reviewNext();return}
  const next=window.FriState.clone(state),expected=baseline;
  prepare(next);
  let result;
  try{result=await persistence.saveState(expected,next,true)}
  catch(error){
   const latest=(await persistence.loadState()).state;
   if(!latest||pendingSaves||window.FriState.same(latest,expected))throw error;
   adopt(latest);render();
   if(active()&&!staleReview()){
    if(keepDraft)saveReview(true);else reviewNext();
   }
   return;
  }
  adopt(result.state);render();if(active())done();
 });
 sourceQueue=operation.catch(error=>toast(window.FriText(error.message)));
}
function applyReview(next){
 if(reviewEdit)next.tasks=next.tasks.filter(t=>t.id!==reviewEdit);
 next.tasks.push(...reviewQueue);
 next.finished=next.finished.filter(d=>!reviewQueue.some(t=>t.date===d));
 if(!reviewEdit)next.drafts=next.drafts.filter(d=>!reviewQueue.some(t=>t.id===d.id));
}
function finishReview(){
 const date=reviewQueue[0]?.date||state.active,count=reviewQueue.length;
 closeModal();openDay(date);toast(`Đã lưu ${count===1?'':count+' '}kế hoạch vào lịch.`);reviewQueue=[];reviewDrafts=[];reviewEdit=null;
}
function settings(){openModal('Cài đặt',`<label class="setting-row"><span><strong>Giao diện</strong></span><select id="theme-mode"><option value="light" ${state.settings.theme!=='dark'?'selected':''}>Sáng</option><option value="dark" ${state.settings.theme==='dark'?'selected':''}>Tối</option></select></label><p class="setting-section">GIAO DIỆN</p><label class="setting-row"><span><strong>Nền thanh bên</strong></span><select id="sidebar-mode"><option value="gradient" ${state.settings.sidebar==='gradient'?'selected':''}>Màu chuyển động</option><option value="solid" ${state.settings.sidebar==='solid'?'selected':''}>Màu đơn</option><option value="image" ${state.settings.sidebar==='image'?'selected':''}>Ảnh của tôi</option></select></label><div class="setting-row"><span><strong>Ảnh thanh bên · tối đa 4 MB</strong></span><label class="upload-label"><span>Chọn</span><input id="sidebar-upload" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Chọn ảnh thanh bên"></label></div><label class="setting-row"><span><strong>${window.friDesktop?'Nền desktop':'Nền xem trước'}</strong></span><select id="desktop-mode" ${window.friDesktop?'disabled':''}><option value="sample" ${state.settings.desktop==='sample'?'selected':''}>Hình khối đơn sắc</option><option value="beige" ${state.settings.desktop==='beige'?'selected':''}>Trắng</option></select></label><p class="setting-section">BẢNG MÀU</p><div class="palette-grid" role="group" aria-label="Bảng màu">${window.FriPalettes.palettes.map(p=>`<button class="palette-choice" data-palette="${p.id}" aria-pressed="${state.settings.palette===p.id}"><span class="palette-swatches" aria-hidden="true">${p.swatches.map(c=>`<i style="--swatch:${c}"></i>`).join('')}</span><span>${p.name}</span></button>`).join('')}</div><p class="setting-section">DỮ LIỆU VÀ NHẮC VIỆC</p><p class="form-hint">Web lưu trong trình duyệt, không tự đồng bộ. Nhắc khi đóng FRI: xuất ICS sang lịch hệ thống, bật nhắc việc và kiểm tra trên thiết bị nhận. Mỗi lần xuất là bản chụp; cần nhập lại sau khi đổi lịch.</p><div class="modal-actions"><button class="secondary" id="export-calendar">Xuất ICS · nhắc trước 10 phút</button><button class="secondary" id="export-backup">Sao lưu</button><button class="secondary" id="import-backup">Khôi phục</button><button class="secondary" id="source-history">Lịch sử nguồn</button><button class="secondary" id="export-health">Xuất chẩn đoán không chứa lịch</button></div><label class="setting-row"><span><strong>${window.friDesktop?'Nhắc trước 5 phút · ứng dụng phải đang chạy':'Nhắc nền trên web: dùng tệp ICS với lịch hệ thống'}</strong></span><input id="reminders-setting" type="checkbox" ${window.friDesktop?'':'disabled'} ${state.settings.reminders?'checked':''}></label><p class="setting-section">TÙY CHỌN</p><label class="setting-row"><span><strong>Âm thanh thao tác</strong></span><input id="sound-setting" type="checkbox" ${state.settings.sounds!==false?'checked':''}></label><label class="setting-row"><span><strong>Phím tắt một ký tự</strong></span><input id="keyboard-setting" type="checkbox" ${state.settings.singleKeys!==false?'checked':''}></label><label class="setting-row"><span><strong>Nền trong suốt</strong></span><input id="glass-setting" type="checkbox" ${state.settings.glass?'checked':''}></label><label class="setting-row"><span><strong>Chuyển động nhẹ</strong></span><input id="motion-setting" type="checkbox" ${state.settings.motion?'checked':''}></label><label class="setting-row"><span><strong>Chữ lớn</strong></span><input id="text-setting" type="checkbox" ${state.settings.large?'checked':''}></label><div class="modal-actions"><button class="secondary" data-action="reset-look">Khôi phục giao diện</button><button class="primary" data-action="close-modal">Xong</button></div>`)}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
document.addEventListener('click',e=>{const exportCommand={'export-calendar':'export-ics','export-backup':'export','import-backup':'import','source-history':'activity','export-health':'health'}[e.target.id];if(exportCommand){window.FRI_COMMAND(exportCommand);return}const b=e.target.closest('.palette-choice[data-palette]');if(!b)return;state.settings.palette=b.dataset.palette;applySettings();save();render();document.querySelectorAll('[data-palette].palette-choice').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.palette===state.settings.palette)))});
window.syncGradient=()=>window.renderSidebarGradient?.(state.settings.sidebar==='gradient'&&!document.hidden,!state.settings.motion||reduced.matches,state.settings.palette,state.settings.theme);
function applySettings(restart=true){const s=state.settings;window.FriSound?.setEnabled(s.sounds);document.documentElement.dataset.theme=s.theme==='dark'?'dark':'light';document.documentElement.dataset.sidebar=s.sidebar;window.FriPalettes.apply(s.palette,s.theme);state.settings.accent=window.FriPalettes.get(s.palette)[s.theme==='dark'?'dark':'light'].accent;window.friDesktop?.setGlass(s.glass).catch(()=>{});document.documentElement.classList.toggle('solid-glass',!s.glass);document.documentElement.classList.toggle('no-motion',!s.motion);document.documentElement.classList.toggle('large-type',s.large);$('.desktop svg').style.visibility=s.desktop==='sample'?'visible':'hidden';$('#shader').style.backgroundImage=s.sidebar==='image'&&window.FriBackup.image(s.image)?`url(${s.image})`:'';$('#shader').style.backgroundSize='cover';$('#shader').style.backgroundPosition='center';if(restart)window.syncGradient();requestAnimationFrame(updateLens)}
function widgetGallery(){openModal('Tiện ích',`<div class="menu-options">${[['upnext','clock','Sắp đến','Your next plan, always within reach.'],['weather','sun','Thời tiết','A little context before you step outside.'],['maps','map','Bản đồ','A place for your next destination.'],['spotify','music','Spotify','A soundtrack for a little focus.'],['health','heart','Vận động','Make room for a little movement.']].map(([id,i,title,sub])=>`<button class="menu-option" data-action="widget-toggle" data-widget="${id}">${icon(i)}<span><strong>${title} ${state.widgets.includes(id)?'✓':''}</strong></span></button>`).join('')}</div><button class="primary" data-native="desktop-widget">Tạo tiện ích FRI trên màn hình máy tính</button>`)}
function dayChat(){window.FRI_TOOLS?.intake()}
function datePicker(){calendarPicker=true;monthCursor=state.active;openModal('Mở ngày khác',monthHTML(monthCursor,true),'Mỗi ngày mở trong một thẻ riêng.')}
function search(){openModal('Tìm trong lịch',`<label class="form-field"><span>Tìm lịch</span><input id="search-input" placeholder="Tên, địa điểm hoặc ghi chú…" autofocus></label><div id="search-results"></div>`);searchResults('')}
function searchResults(query){const plain=s=>s.normalize('NFC').toLowerCase(),results=state.tasks.filter(t=>plain(`${t.title} ${t.location} ${t.notes}`).includes(plain(query)));$('#search-results').innerHTML=results.length?results.slice(0,30).map(t=>`<button class="menu-option" style="width:100%;margin-bottom:8px" data-action="search-result" data-id="${t.id}">${icon('calendar')}<span><strong>${escape(t.title)}</strong><small>${shortDate(t.date)} · ${timeLabel(t.time)}</small></span></button>`).join(''):'<p class="form-hint">Chưa tìm thấy lịch. Thử từ khác.</p>'}
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,data=new FormData(f);if(f.id==='appointment-form'){const title=String(data.get('title')).trim();if(!title)return;const old=state.tasks.find(t=>t.id===f.dataset.id);if(f.dataset.id&&JSON.stringify(old)!==f._baseTask){$('#form-error').textContent='Lịch này đã thay đổi ở cửa sổ khác. Giữ lại nội dung đang sửa, rồi mở lại lịch mới trước khi áp dụng.';return}const task={...old,id:old?.id||uid(),flexible:!importedTask(old)&&f.dataset.kind!=='deadline'&&data.get('flexible')==='on',title,date:data.get('date'),time:data.get('time'),kind:f.dataset.kind||'schedule',duration:f.dataset.kind==='deadline'?0:Number(data.get('duration')),category:data.get('category')||'',location:String(data.get('location')).trim(),notes:String(data.get('notes')).trim(),done:old?.done||false};if(task.time&&minutes(task.time)+task.duration>1440){$('#form-error').innerHTML='<p class="form-error">Lịch phải kết thúc trong ngày đã chọn. Chọn giờ sớm hơn hoặc chia thành các ngày.</p>';return}if(old){beginReview([task],old.id);return}state.drafts.push(task);save();beginReview([task]);}
 if(f.id==='review-form'){const t=reviewQueue.find(t=>t.id===f.dataset.id);if(f.dataset.field==='time')t.time=data.get('answer');else t.duration=Number(data.get('answer'));if(t.time&&t.duration&&minutes(t.time)+t.duration>1440){t.duration=0;toast('Chọn thời lượng kết thúc trước nửa đêm.')}reviewNext()}
 if(f.id==='manage-form'){const ids=data.getAll('selected');if(!ids.length)toast('Chọn ít nhất một kế hoạch.');else deleteTasks(ids)}
 if(f.id==='collection-form'){const name=String(data.get('name')).trim();if(name&&!state.collections.includes(name)){state.collections.push(name);save();render()}closeModal()}
});
document.addEventListener('input',e=>{if(e.target.id==='search-input')searchResults(e.target.value);if(e.target.id==='accent-color'){state.settings.accent=e.target.value;applySettings(false);save()}});
document.addEventListener('change',e=>{const el=e.target,map={'sound-setting':'sounds','keyboard-setting':'singleKeys','sidebar-mode':'sidebar','desktop-mode':'desktop','glass-setting':'glass','motion-setting':'motion','text-setting':'large','reminders-setting':'reminders'};if(map[el.id]){state.settings[map[el.id]]=el.type==='checkbox'?el.checked:el.value;if(el.id==='sound-setting'){window.FriSound?.setEnabled(el.checked);if(el.checked)window.FriSound?.play('click')}if(el.id==='sidebar-mode'&&el.value==='image'&&!state.settings.image)toast('Chọn ảnh thanh bên ở dưới.');applySettings();save();render()}
 if(el.id==='sidebar-upload'){const file=el.files[0];if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>4*1024*1024){toast('Chọn ảnh PNG, JPEG hoặc WebP dưới 4 MB.');return}const reader=new FileReader();reader.onload=async()=>{state.settings.image=reader.result;state.settings.sidebar='image';applySettings();const saved=save();settings();if(!saved)return;await saveQueue;if(!pendingSaves)toast('Đã đổi ảnh thanh bên.')};reader.readAsDataURL(file)}
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;
 if(a==='first-create')editor();
 if(a==='first-sample')samplePlan();
 if(a==='first-import')window.FRI_TOOLS?.intake();
 if(a==='empty-create'){state.active=b.dataset.date||today;editor();}
 if(a==='prev'||a==='next')openDay(shiftDate(state.active,a==='prev'?-1:1));
 else if(a==='today')openDay(today);
 else if(a==='tab')openDay(b.dataset.date);
 else if(a==='close-tab'){const date=b.dataset.date,index=state.tabs.indexOf(date);state.tabs=state.tabs.filter(d=>d!==date);if(!state.tabs.length)state.tabs=[today];if(state.active===date)state.active=state.tabs[Math.min(index,state.tabs.length-1)];save();render()}
 else if(a==='new-tab')datePicker();
 else if(a==='view'){view=b.dataset.view;collection=null;monthCursor=state.active;yearCursor=dateOf(state.active).getFullYear();render();$('#app').classList.remove('sidebar-open')}
 else if(a==='pick-date'){if(modal.open&&calendarPicker){calendarPicker=false;closeModal()}openDay(b.dataset.date)}
 else if(a==='pick-month'){monthCursor=b.dataset.date;view='month';render()}
 else if(a==='month-next'||a==='month-prev'){const dt=dateOf(monthCursor);dt.setDate(1);dt.setMonth(dt.getMonth()+(a==='month-next'?1:-1));monthCursor=dateKey(dt);if(b.dataset.picker==='true')openModal('Mở ngày khác',monthHTML(monthCursor,true),'Mỗi ngày mở trong một thẻ riêng.');else renderMonth()}
 else if(a==='year-prev'||a==='year-next'){yearCursor+=a==='year-prev'?-1:1;renderYear()}
 else if(a==='add'){if(state.drafts.length)openModal('Kế hoạch chưa xong',`<p class="detail-note">Bạn có ${state.drafts.length} kế hoạch trong bản nháp.</p><div class="modal-actions"><button class="secondary" data-action="draft-more">Thêm kế hoạch</button><button class="primary" data-action="draft-review">Xem và hoàn tất</button></div>`);else editor()}
 else if(a==='draft-more')editor();else if(a==='draft-review'){const form=draftForm();if(form&&draftValue(form)!==editorBaseline)requestClose();else beginReview(unfinished())}
 else if(a==='detail')detail(id);else if(a==='toggle-task')toggleTask(id);else if(a==='detail-toggle'){toggleTask(id);detail(id)}else if(a==='edit')editor(id);
 else if(a==='delete-one')deleteTasks([id]);else if(a==='more')moreMenu();else if(a==='manage')manage();
 else if(a==='layout'){state.settings.layout=b.dataset.layout;save();closeModal();view='day';render()}
 else if(a==='finish'){const tasks=currentTasks();if(tasks.length&&tasks.every(t=>t.done)){state.finished=[...new Set([...state.finished,state.active])];save();render();toast('Bạn đã hoàn thành ngày này. Nghỉ ngơi một chút nhé.')}else toast('Hãy hoàn thành từng kế hoạch trước. Tiến độ được lưu tự động.')}
 else if(a==='settings')settings();else if(a==='close-modal'){calendarPicker=false;requestClose()}
 else if(a==='reset-look'){state.settings={...state.settings,...seed().settings,sounds:state.settings.sounds,image:state.settings.image};applySettings();save();render();settings()}
 else if(a==='stack'){stackOpen=!stackOpen;renderWidgets()}
 else if(a==='widgets')widgetGallery();else if(a==='widget-toggle'){const w=b.dataset.widget;state.widgets=state.widgets.includes(w)?state.widgets.filter(x=>x!==w):[...state.widgets,w];save();renderWidgets();if(w==='spotify'&&state.widgets.includes(w))window.FRI_SPOTIFY_PANEL?.();else widgetGallery()}
 else if(a==='remove-widget'){state.widgets=state.widgets.filter(w=>w!==b.dataset.widget);save();renderWidgets()}
 else if(a==='music-demo'){b.innerHTML=icon(b.dataset.playing?'play':'pause');b.dataset.playing=b.dataset.playing?'':'true';b.setAttribute('aria-label',b.dataset.playing?'Pause music preview':'Preview music controls');toast('Playback controls preview. Connect Spotify in the app to play music.')}
 else if(a==='day')dayChat();
 else if(a==='review-cancel'){if(!reviewEdit)state.drafts=reviewQueue;save();closeModal();toast('Đã giữ bản nháp để tiếp tục sau.')}
 else if(a==='review-save')commitReview();else if(a==='review-adjust'){reviewClash.time='';reviewNext()}
 else if(a==='filter'){showCompleted=!showCompleted;render()}
 else if(a==='clear-filter'){collection=null;showCompleted=true;render()}
 else if(a==='collection-filter'){collection=collection===b.dataset.collection?null:b.dataset.collection;view='day';render();$('#app').classList.remove('sidebar-open')}
 else if(a==='collection')openModal('Nhóm mới',`<form id="collection-form"><label class="form-field"><span>Tên nhóm</span><input name="name" maxlength="35" required autofocus placeholder="Ví dụ: Câu lạc bộ"></label><div class="modal-actions"><button class="primary">Tạo nhóm</button></div></form>`);
 else if(a==='profile')openModal('Hồ sơ',`<div class="day-chat-head"><span class="avatar" style="width:64px;height:64px;font-size:24px">A</span><div><h3>Lịch của tôi</h3><p class="form-hint">Hồ sơ trên thiết bị này</p></div></div><p class="detail-note">Kế hoạch được lưu trên thiết bị này. Đăng nhập và đồng bộ sẽ có ở phiên bản sau.</p><div class="modal-actions"><button class="primary" data-action="close-modal">Đóng</button></div>`);
 else if(a==='search')search();else if(a==='search-result'){const t=state.tasks.find(t=>t.id===id);closeModal();openDay(t.date);detail(id)}
 else if(a==='link'){if(window.friDesktop)window.friDesktop.openExternal(b.dataset.link);else window.open(b.dataset.link,'_blank','noopener,noreferrer')}
 else if(a==='sidebar'){if(innerWidth<=820)$('#app').classList.toggle('sidebar-open');else $('#app').classList.toggle('sidebar-collapsed');const side=focus.syncSidebar();if(side.mobile&&side.open)$('.brand-search').focus();else if(!side.open)$('.titlebar-toggle').focus();setTimeout(()=>{render();updateLens()},200)}
 else if(a==='undo'&&undo){const fn=undo;undo=null;fn()}
});
function hoverPosition(x,y){const el=$('#hover-preview'),r=el.getBoundingClientRect();el.style.left=Math.min(window.innerWidth-r.width-12,Math.max(12,x+18))+'px';el.style.top=Math.min(window.innerHeight-r.height-12,Math.max(12,y+16))+'px'}
document.addEventListener('pointerover',e=>{const b=e.target.closest('[data-hover-task],[data-hover-date]');if(!b||e.pointerType==='touch'||modal.open||b.contains(e.relatedTarget))return;clearTimeout(hoverTimer);const x=e.clientX,y=e.clientY;hoverTimer=setTimeout(()=>{if(b.dataset.hoverTask){const t=state.tasks.find(t=>t.id===b.dataset.hoverTask);if(!t)return;$('#hover-preview').innerHTML=`<strong>${escape(t.title)}</strong><p>${escape(t.notes||'Chưa có ghi chú.')}</p><small>${timeLabel(t.time)} · ${duration(t.duration)} · Nhấn để sửa hoặc hoàn thành</small>`}else{const d=b.dataset.hoverDate,items=state.tasks.filter(t=>t.date===d);$('#hover-preview').innerHTML=`<strong>${fmt(d,{weekday:'long',month:'short',day:'numeric'})}</strong><p>${items.length?items.map(t=>`${timeLabel(t.time)} · ${escape(t.title)}`).join('<br>'):'Chưa có kế hoạch.'}</p>`}$('#hover-preview').hidden=false;hoverPosition(x,y)},b.dataset.hoverDate?500:300)});
document.addEventListener('pointermove',e=>{if(!$('#hover-preview').hidden)hoverPosition(e.clientX,e.clientY)});
document.addEventListener('pointerout',e=>{const b=e.target.closest('[data-hover-task],[data-hover-date]');if(b&&!b.contains(e.relatedTarget)){clearTimeout(hoverTimer);$('#hover-preview').hidden=true}});
$('#workspace-scroll').addEventListener('scroll',()=>{clearTimeout(hoverTimer);$('#hover-preview').hidden=true},{passive:true});
// A signed-distance field bends only the edge of the main glass pane.
// Text lives above the filtered plane and is never distorted.
function updateLens(){if(!state.settings.glass){document.documentElement.classList.remove('optics');return}if(!/Chrome|Chromium|Edg/.test(navigator.userAgent))return;const r=$('#main').getBoundingClientRect(),scale=Math.min(1,800/r.width),w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale)),c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),im=ctx.createImageData(w,h),radius=28*scale,edge=24*scale;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const qx=Math.abs(x-w/2)-(w/2-radius),qy=Math.abs(y-h/2)-(h/2-radius),dist=Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-radius;let nx=0,ny=0;if(dist<=0&&dist>-edge){if(qx>0&&qy>0){const n=Math.hypot(qx,qy)||1;nx=qx/n*Math.sign(x-w/2);ny=qy/n*Math.sign(y-h/2)}else if(qx>qy)nx=Math.sign(x-w/2);else ny=Math.sign(y-h/2);const strength=Math.pow(1+dist/edge,2);nx*=strength;ny*=strength}const i=(y*w+x)*4;im.data[i]=128+nx*105;im.data[i+1]=128+ny*105;im.data[i+2]=128;im.data[i+3]=255}ctx.putImageData(im,0,0);$('#lens-map').setAttribute('href',c.toDataURL());$('#lens-map').setAttribute('width','100%');$('#lens-map').setAttribute('height','100%');$('#lens-map').setAttribute('preserveAspectRatio','none');document.documentElement.classList.add('optics')}
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(view==='day')renderMosaic();updateLens()},150)});document.addEventListener('visibilitychange',()=>window.syncGradient());reduced.addEventListener('change',()=>window.syncGradient());
applySettings(false);render();updateLens();
setInterval(()=>{const next=dateKey(new Date());if(next!==today){const following=state.active===today;today=next;if(following)openDay(today);else render()}},30000);
document.addEventListener('change',e=>{if(e.target.id==='theme-mode'){state.settings.theme=e.target.value;applySettings();save();render()}});
document.addEventListener('visibilitychange',()=>document.body.classList.toggle('is-background',document.hidden));
window.friDesktop?.onMeetingReview?.(suggestion=>{
 const intent=window.FriSourceIntent.classify(suggestion.sourceEvidence||suggestion.title,suggestion.operation);
 if(intent.operation!=='create'){toast('Tin nhắn cần đối chiếu ý định. Mở Nguồn để xem yêu cầu sửa/hủy hoặc bổ sung dữ kiện.');return}
 const show=()=>{
   if(modal.open){modal.addEventListener('close',()=>queueMicrotask(show),{once:true});return;}
   editor(null,'schedule');
   const form=document.querySelector('#appointment-form');
   form.elements.title.value=suggestion.title;
   form.elements.date.value=suggestion.date||'';
   form.elements.time.value=suggestion.time||'';
   form.elements.location.value=suggestion.location||'';
   form.dataset.meeting='1';window.FriTimePicker.sync(form);editorBaseline=draftValue(form);
   if(suggestion.timeHint||suggestion.relativeTime){const note=document.createElement('p');note.className='form-hint';note.textContent=suggestion.timeHint?'Xác nhận sáng hay chiều: '+suggestion.timeHint:'Tin nhắn chưa có ngày giờ cụ thể. Hãy chọn ngày và giờ.';form.prepend(note);}
 };
 show();
});
window.FRI_PREVIEW={getState:()=>JSON.parse(JSON.stringify(state)),openDay,render,settled:flush,flush};
persistence?.onState(payload=>{if(payload.error){toast(payload.error);return}if(!pendingSaves&&payload.state){adopt(payload.state);render();dayController?.changed()}});
dayController=window.setupDay?.({getState:()=>state,save,persistence,settled:async()=>{await saveQueue;if(pendingSaves)throw Error('Hãy đợi lịch lưu xong rồi thử lại.')},replaceState:next=>{adopt(next);render()},openModal,toast,escape,detail});
window.addEventListener('storage',e=>{if(!persistence&&e.key==='fri-liquid-preview-v1'&&e.newValue){try{const next=JSON.parse(e.newValue);if(next.version===1&&Array.isArray(next.tasks)&&next.settings){adopt(window.FriState.validate(next));render();dayController?.changed(true)}}catch{}}});
window.setupIntake?.({getState:()=>state,save,sourceAction,health,settled:async()=>{await saveQueue;if(pendingSaves)throw Error('Nguồn đang chờ lưu dữ liệu. Giữ FRI mở và thử lưu lại.');},render,openModal,closeModal,toast,escape,review:beginReview,uid});
window.setupNativeFeatures?.({getState:()=>state,save,render,openModal,closeModal,toast,escape,icon});
window.FRI_COMMAND=async(command)=>{
 if(command==='inline-capture'){window.FRI_INLINE?.open();return}
 if(command==='sample'){samplePlan();return}
 if(command==='insights'){dayController?.open();return}
 if(command==='refresh'){window.FRI_INBOX?.refresh();return}
 if(['intake','together','focus'].includes(command)){window.FRI_TOOLS?.[command]();return}
 if(command==='widgets'){widgetGallery();return}
 if(command==='desktop-widget'){window.FRI_CREATE_WIDGET?.();return}
 if(command==='deadline'||command==='schedule'){editor(null,command);return}
 if(command==='spotify'){window.FRI_SPOTIFY_PANEL?.();return}if(command==='search'){search();return}if(command==='settings'){settings();return}if(command==='manage'){manage();return}
 if(['day','week','month','year'].includes(command)){view=command;collection=null;monthCursor=state.active;yearCursor=dateOf(state.active).getFullYear();render();return}
 if(command==='export'){try{if(!pendingSaves)await flush();downloadFile('FRI-backup-'+(pendingSaves?'unsaved-':'')+today+'.json',JSON.stringify(await window.FriBackup.create(state)),'application/json');toast(pendingSaves?'Đã xuất bản đang sửa; có thay đổi chưa lưu vào kho.':'Đã xuất sao lưu có kiểm tra toàn vẹn.')}catch(error){toast(error.message)}return}
 if(command==='export-ics'){try{await flush();const result=await window.FriCalendarExport.exportCalendar(state,{timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,reminderMinutes:10});downloadFile('FRI-calendar-'+today+'.ics',result.text,'text/calendar');toast('Đã xuất '+result.count+' lịch. Nhập vào lịch hệ thống và kiểm tra quyền nhắc việc.')}catch(error){toast(error.message)}return}
 if(command==='health'){downloadFile('FRI-health-'+today+'.json',JSON.stringify(health.report({platform:window.friDesktop?'desktop':window.FRI_WEB_APP?'web':'preview',online:navigator.onLine,indexedDB:(()=>{try{return !!window.indexedDB}catch{return false}})(),wasm:!!window.WebAssembly,worker:!!window.Worker}),null,2),'application/json');return}
 if(command==='activity'){window.FRI_INBOX?.history();return}
 if(command==='import'){$('#backup-file').click();return}
 if(command==='about'){openModal('FRI',`<p class="detail-note">${window.friDesktop?'Desktop '+window.friDesktop.version:window.FRI_WEB_APP?'Lịch web · lưu trong trình duyệt này':'Bản xem trước HTML'} · Bảng màu Fri</p><p class="form-hint">Lịch được lưu trên thiết bị. Web không mã hóa bằng khóa hệ điều hành và không đồng bộ tài khoản. OCR và kiểm tra lịch chạy cục bộ. Các dịch vụ bên ngoài chỉ kết nối khi bạn chọn.</p><div class="modal-actions"><button class="primary" data-action="close-modal">Xong</button></div>`);return}
 if(command==='shortcuts'){openModal('Phím tắt',focus.shortcutHelp());return}
 if(command==='today'){openDay(today);return}
 if(command==='sidebar'){$('[data-action=sidebar]').click();return}
 if(command==='undo'&&undo){const fn=undo;undo=null;fn();return}
};
function downloadFile(name,text,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
async function saveFailure(error){
 health.record('save-failed');
 const recovery=++recoveryGeneration,message=window.FriText(error?.message||'Không lưu được dữ liệu.');let latest;
 try{latest=(await persistence.loadState()).state}catch{}
 if(recovery!==recoveryGeneration)return;
 openModal('Thay đổi chưa được lưu','<p class="detail-note">'+escape(message)+'</p><p class="form-hint">Bản đang sửa vẫn ở cửa sổ này. Xuất bản đó trước khi đóng để giữ lại các thay đổi. Nếu lịch ở cửa sổ khác mới hơn, mở bản đã lưu rồi xem và áp dụng lại phần cần sửa.</p><div class="modal-actions"><button class="primary" id="save-recovery-export">Xuất bản đang sửa</button>'+ (latest?'<button class="secondary" id="save-recovery-latest">Mở bản đã lưu</button>':'')+'<button class="secondary" id="save-recovery-retry">Thử lưu lại</button></div><p id="save-recovery-error" role="alert"></p>');
 $('#save-recovery-export').onclick=async()=>{try{downloadFile('FRI-unsaved-'+today+'.json',JSON.stringify(await window.FriBackup.create(JSON.parse(JSON.stringify(state)))),'application/json');toast('Đã xuất các thay đổi chưa lưu.')}catch(e){$('#save-recovery-error').textContent=window.FriText(e.message)}};
 if(latest)$('#save-recovery-latest').onclick=async()=>{try{const epoch=writeEpoch,expected=JSON.parse(JSON.stringify(state)),result=await persistence.saveState(latest,latest);if(recovery!==recoveryGeneration||epoch!==writeEpoch||!window.FriState.same(state,expected)){if($('#save-recovery-error'))$('#save-recovery-error').textContent='Có thay đổi mới trong lúc mở bản đã lưu. Nội dung đang sửa vẫn được giữ; hãy xuất lại trước khi tiếp tục.';return}pendingWrites.length=0;pendingSaves=0;adopt(result.state);applySettings();closeModal();render();toast('Đang dùng bản đã lưu. Các thay đổi chưa lưu nằm trong bản xuất nếu bạn đã tải xuống.')}catch(e){$('#save-recovery-error').textContent=window.FriText(e.message)}};
 $('#save-recovery-retry').onclick=()=>{closeModal();save()};
}
async function settleSaves(){
 await saveQueue;if(pendingSaves)throw Error('Có thay đổi chưa lưu. Giữ ứng dụng mở và thử lưu lại.');
 // A refused command (an overlap, an outdated preview) told its caller and left the
 // stored calendar as it was, so the next command only has to wait for its end.
 // Failed editor saves are still pending and are refused above.
 await Promise.resolve(persistence?.settled?.()).catch(()=>{});
}
async function flush(){await sourceQueue;await settleSaves()}
function sourceAction(input){const operation=sourceQueue.then(async()=>{await settleSaves();let result;if(window.friDesktop)result=await window.friDesktop.service('source-action',input);else if(persistence)result=await persistence.transaction(current=>window.FriSourceActions.mutate(current,input));else{const next=window.FriSourceActions.mutate(state,input);localStorage.setItem('fri-liquid-preview-v1',JSON.stringify(next));result={state:next}}adopt(result.state);render();return state});sourceQueue=operation.catch(()=>{});return operation}
const storedPreview=()=>JSON.parse(localStorage.getItem('fri-liquid-preview-v1'));
function replaceCalendar(expected,next){
 if(persistence)return persistence.saveState(expected,next,true);
 if(!window.FriState.same(storedPreview(),expected))throw Error('Lịch đã thay đổi ở cửa sổ khác.');
 localStorage.setItem('fri-liquid-preview-v1',JSON.stringify(next));return {state:next};
}
function restoreUndo(expected,previous,stored){
 const operation=sourceQueue.then(async()=>{
  await settleSaves();
  if(!window.FriState.same(state,expected))throw Error('Lịch đã thay đổi sau khi khôi phục. Giữ lại bản mới, không thể hoàn tác bản cũ.');
  const result=await replaceCalendar(stored,previous);
  state.active=previous.active;adopt(result.state);applySettings();render();return state;
 });sourceQueue=operation.catch(()=>{});return operation;
}
function confirmRestore(parsed,changed=false){
 const s=parsed.state,expected=window.FriState.clone(state),stored=persistence?baseline:storedPreview();
 openModal('Khôi phục sao lưu','<p class="detail-note">'+(changed?'Lịch đã thay đổi ở cửa sổ khác. Xem lại trước khi khôi phục. ':'')+'Thay '+expected.tasks.length+' lịch hiện tại bằng '+s.tasks.length+' lịch cùng nguồn, lịch sử và cài đặt?</p><p class="form-hint">'+escape(parsed.warnings.join(' '))+' Bạn có thể hoàn tác và nên xuất bản hiện tại trước khi tiếp tục.</p><div class="modal-actions"><button class="secondary" data-action="close-modal">Hủy</button><button class="primary" id="restore-backup">Khôi phục</button></div>');
 const button=$('#restore-backup');
 button.onclick=()=>{
  button.disabled=true;
  const operation=sourceQueue.then(async()=>{
   await settleSaves();
   if(!button.isConnected||!modal.open)return;
   if(!window.FriState.same(state,expected))return confirmRestore(parsed,true);
   let result;
   try{result=await replaceCalendar(stored,complete(s))}
   catch(error){
    // A peer can commit before its notification reaches this window.
    const latest=persistence?(await persistence.loadState()).state:storedPreview();
    if(!latest||window.FriState.same(latest,stored)||pendingSaves)throw error;
    adopt(window.FriState.validate(latest));render();return confirmRestore(parsed,true);
   }
   state.active=result.state.active;adopt(result.state);applySettings();closeModal();render();
   const restored=window.FriState.clone(state),saved=baseline;
   toast('Đã khôi phục đầy đủ dữ liệu.',async()=>{try{await restoreUndo(restored,expected,saved);toast('Đã hoàn tác khôi phục.')}catch(error){toast(error.message)}});
  });
  sourceQueue=operation.catch(error=>{button.disabled=false;toast(error.message)});
 };
}
$('#backup-file').addEventListener('change',async e=>{
 const file=e.target.files[0];if(!file)return;
 try{if(file.size>16*1024*1024)throw Error('Tệp sao lưu vượt 16 MB.');const parsed=await window.FriBackup.parse(await file.text());
 await flush();confirmRestore(parsed);
 }catch(error){toast(error.message||'Sao lưu không hợp lệ. Dữ liệu hiện có được giữ nguyên.')}finally{e.target.value=''}
});
window.setupKeyboard({singleKeys:()=>state.settings.singleKeys!==false,command:command=>window.FRI_COMMAND(command),calendarFocus:(date,picker)=>{
 const key=dateKey(date),root=picker?content:$('#calendar-content');
 if(key.slice(0,7)!==monthCursor.slice(0,7)){monthCursor=key;if(picker)openModal('Mở ngày khác',monthHTML(monthCursor,true));else renderMonth()}
 const cell=$(`[data-action="pick-date"][data-date="${key}"]`,root);if(cell){if(picker)modalGeneration++;$$('.day-cell',root).forEach(b=>b.tabIndex=b===cell?0:-1);cell.focus()}
}});
const firstAction=await window.friDesktop?.takeStartAction?.();if(firstAction)window.FRI_COMMAND(firstAction);
window.setupInlineCapture?.({openModal,closeModal,escape,toast,commit:(input,proposal)=>{
 const operation=sourceQueue.then(async()=>{
  await settleSaves();let output,result;
  if(window.friDesktop){output=await window.friDesktop.createInlineEvent(input,proposal.text);if(output.error){const e=Error(output.error);e.code=output.code;throw e}result={state:output.state}}
  else if(persistence)result=await persistence.transaction(current=>{output=window.FriInlineCapture.addToState(current,input,proposal,uid());return output.state});
  else{output=window.FriInlineCapture.addToState(state,input,proposal,uid());localStorage.setItem('fri-liquid-preview-v1',JSON.stringify(output.state));result={state:output.state}}
  adopt(result.state);render();return output;
 });sourceQueue=operation.catch(()=>{});return operation;
}});
})();
