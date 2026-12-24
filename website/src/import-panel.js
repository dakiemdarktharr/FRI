import {$,$$,esc,date,mins} from './util.js';
import {t,dayShort,clock,when} from './i18n.js';
import {Import,Inbox,Capture,parseICS} from './engine.js';

const LIMIT=8*1024*1024;
export function download(text,name,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000)}
const tidy=s=>s.replace(/(\s+(on|at|by|from|due|every|lúc|vào|hạn))+\s*$/i,'').trim();
// The user ticks each row, so a ticked row counts as a decision to add it.
const decided=r=>({...r,operationDecision:{operation:'create',evidenceHash:Import.hash(r.evidence||'')}});

// Pictures are read on this device with the bundled recogniser. Hosted build only.
let worker=null;
async function readPicture(file,progress){
  if(!window.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='/ocr/tesseract.min.js';s.onload=ok;s.onerror=()=>no(Error('The picture reader could not be loaded.'));document.head.append(s)});
  worker||=await window.Tesseract.createWorker(['vie','eng'],1,{workerPath:'/ocr/worker.min.js',corePath:'/ocr/',langPath:'/ocr/',cacheMethod:'write',workerBlobURL:false,errorHandler:()=>{},logger:p=>p.status==='recognizing text'&&progress(p.progress)});
  return (await worker.recognize(file)).data.text;
}

export function mountImport({panel,existing,add,close,lengthName}){
  let rows=[],changes=0,picture=false,dead=false;
  const shell=body=>{panel.innerHTML=`<header><h2 tabindex="-1">${t('importH')}</h2><button type="button" class="btn quiet round" id="shut" aria-label="${t('close')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></header>${body}`;$('#shut',panel).onclick=close};
  function first(text='',error=''){
    const local=window.FRI.file;
    shell(`<form id="paste"><label class="f"><span>${t('importText')}</span><textarea name="text" rows="9" maxlength="60000">${esc(text)}</textarea></label><div class="panel-foot">${error?`<p class="err" role="alert">${esc(error)}</p>`:''}<button class="btn loud"><span>${t('read')}</span></button></div></form>
    <label class="drop"><input type="file" id="pick" accept=".ics,.csv,.json,.txt${local?'':',image/png,image/jpeg,image/webp'}"><b>${t('file')}</b><span>${t(local?'fileKindsLocal':'fileKinds')}</span></label>`);
    $('#paste',panel).onsubmit=e=>{e.preventDefault();const v=e.target.text.value.trim();if(!v){e.target.text.focus();return}picture=false;understand(v,'')};
    $('#pick',panel).onchange=e=>e.target.files[0]&&take(e.target.files[0]);
    const drop=$('.drop',panel);drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');if(e.dataTransfer.files[0])take(e.dataTransfer.files[0])};
    $('textarea',panel).focus({preventScroll:true});
  }
  async function take(file){
    if(file.size>LIMIT){first('',t('tooBig'));return}
    try{
      picture=file.type.startsWith('image/');
      if(picture){if(window.FRI.file)throw Error('');shell(`<p class="reading" role="status">${t('reading')}</p><progress max="1" value="0"></progress>`);const text=await readPicture(file,v=>{const p=$('progress',panel);if(p)p.value=v});if(!dead)understand(text,'')}
      else{const text=await file.text();if(!dead)understand(text,file.name)}
    }catch(e){if(!dead)first('',t('readFail',{why:/^[\x20-\x7e]+$/.test(e.message)&&document.documentElement.lang==='en'?e.message:''}).trim())}
  }
  function understand(text,name){
    let found;
    try{found=/\.ics$/i.test(name)||/^\s*BEGIN:VCALENDAR/i.test(text)?parseICS(text).events:Inbox.parse(text,name).rows}
    catch(e){first(name?'':text,t('readFail',{why:/^[\x20-\x7e]+$/.test(e.message)&&document.documentElement.lang==='en'?e.message:''}).trim());return}
    // People paste one plan to a line. Read lines the document parser could not place.
    if(!found.length&&!name)found=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,60).map(line=>{const p=Capture.analyze(line,{typed:true});return p&&{title:p.title,kind:'schedule',date:p.date,time:p.time,duration:p.duration,operation:'create',evidence:line}}).filter(Boolean);
    changes=0;rows=[];
    for(const raw of found.slice(0,500)){
      if(['update','cancel','ignore'].includes(raw.operation)){changes+=raw.operation!=='ignore';continue}
      const r=Import.normalize(raw);r.sourceKey=raw.sourceKey||r.sourceKey;r.kind||='schedule';r.title=tidy(r.weekdays.length?r.title.replace(/\s+(every|each)\s+.*$/i,'').replace(/\s+(mỗi|hàng|thứ)\s+.*$/i,''):r.title);
      if(r.kind==='schedule'&&!r.weekdays.length&&(!r.date||!r.time)&&r.evidence){const g=Capture.analyze(r.evidence,{typed:true});if(g){r.date||=g.date;r.time||=g.time;if(g.title)r.title=tidy(g.title)}}
      if(r.title)r.title=r.title[0].toUpperCase()+r.title.slice(1);
      if(r.kind==='schedule'&&!r.duration&&!r.periods)r.duration=60;if(r.kind==='task'){r.effortMinutes||=120;r.leadDays||=3}
      rows.push({r,on:raw.operation!=='unknown'});
    }
    rows.length?review():first(name?'':text,changes?t('changes',{n:changes}):t('nothingFound'));
  }
  const look=({r})=>{try{const res=Import.plan([decided(r)],existing(),{userDecisions:true}),s=res.skipped[0];if(res.issues.length)return {state:res.issues[0].field==='effortMinutes'?'full':'missing',field:res.issues[0].field};if(!res.tasks.length&&s)return {state:s.reason==='Already past'?'past':'dupe'};const c=res.conflicts[0];return {state:'ok',clash:c?.other.title}}catch{return {state:'missing',field:'date'}}};
  function row(x,i){
    const {r}=x,s=x.seen=look(x),dead=s.state==='past'||s.state==='dupe',due=r.kind!=='schedule',bad=f=>s.state==='missing'&&s.field===f?' aria-invalid="true"':'';
    const note=s.state==='past'?t('past'):s.state==='dupe'?t('alreadyIn'):s.state==='missing'?t('missing'):s.state==='full'?t('notEnough'):s.clash?t('overlap',{title:s.clash}):'';
    const f=(name,type,value,extra='')=>`<input type="${type}" name="${name}" value="${esc(value||'')}" aria-label="${t({date:'dayF',dueDate:'dayF',time:'start',dueTime:'dueAt',repeatFrom:'fromD',repeatUntil:'untilD',title:'title'}[name])}"${bad(name)}${extra}>`;
    return `<li data-i="${i}" class="${dead?'dead':''}"><label class="tick"><input type="checkbox" ${x.on&&!dead?'checked':''} ${dead?'disabled':''} aria-label="${esc(r.title)}"></label><div>${f('title','text',r.title,' maxlength="160"')}
    <div class="f-row">${due?f('dueDate','date',r.dueDate)+f('dueTime','time',r.dueTime):(r.weekdays.length?'':f('date','date',r.date))+f('time','time',r.time)+`<select name="duration" aria-label="${t('length')}"${bad('duration')}>${[...new Set([15,30,45,60,90,120,180,240,r.duration].filter(Boolean))].sort((a,b)=>a-b).map(n=>`<option value="${n}"${n===r.duration?' selected':''}>${lengthName(n)}</option>`).join('')}</select>`}</div>
    ${r.weekdays.length?`<p>${t('every',{days:r.weekdays.map(d=>dayShort(new Date(2023,0,1+d))).join(', ')})}</p><div class="f-row">${f('repeatFrom','date',r.repeatFrom)}${f('repeatUntil','date',r.repeatUntil)}</div>`:''}
    ${r.kind==='task'?`<p>${t('findTime')}: ${lengthName(r.effortMinutes)}</p>`:r.kind==='deadline'?`<p>${t('deadline')}</p>`:''}${note?`<p class="${['missing','full'].includes(s.state)?'err':'note'}">${esc(note)}</p>`:''}</div></li>`;
  }
  const ready=()=>rows.filter(x=>x.on&&x.seen.state==='ok');
  function review(){
    shell(`<p class="found" aria-live="polite">${rows.length===1?t('foundOne'):t('found',{n:rows.length})}</p>${picture?`<p>${t('checkOcr')}</p>`:''}${changes?`<p class="note">${t('changes',{n:changes})}</p>`:''}<ul class="rows">${rows.map(row).join('')}</ul><div class="panel-foot"><button type="button" class="btn loud" id="add-all"><span></span></button><button type="button" class="btn quiet" id="again"><span>${t('back')}</span></button></div>`);
    count();$('.rows',panel).onchange=e=>{const li=e.target.closest('li'),i=+li.dataset.i,x=rows[i];if(e.target.type==='checkbox')x.on=e.target.checked;else{const n=e.target.name;x.r[n]=n==='duration'?+e.target.value:e.target.value.trim();const focus=n;li.outerHTML=row(x,i);const next=$(`li[data-i="${i}"] [name=${focus}]`,panel);next?.focus({preventScroll:true})}count()};
    $('#again',panel).onclick=()=>first();$('#add-all',panel).onclick=()=>{const list=ready();if(!list.length)return;const res=Import.plan(list.map(x=>decided(x.r)),existing(),{userDecisions:true});if(res.tasks.length)add(res.tasks)};
    $('h2',panel).focus({preventScroll:true});
  }
  function count(){const n=ready().length,b=$('#add-all',panel);b.disabled=!n;b.firstElementChild.textContent=n===1?t('addOne'):t('addN',{n})}
  first();
  return {destroy(){dead=true}};
}
