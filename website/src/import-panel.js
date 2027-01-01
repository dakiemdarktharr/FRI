import {$,$$,esc,date,mins} from './util.js';
import {t,dayShort,dayLong} from './i18n.js';
import {Import,Inbox,Capture,parseICS,Lifecycle} from './engine.js';

const LIMIT=8*1024*1024;
export function download(text,name,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000)}
const tidy=s=>s.replace(/(\s+(on|at|by|from|due|every|lúc|vào|hạn))+\s*$/i,'').trim();
// The user ticks each row, so a ticked row counts as a decision to add it.
const decided=r=>({...r,operationDecision:{operation:'create',evidenceHash:Import.hash(r.evidence||'')}});

// Pictures are read on this device with the bundled recogniser. Hosted build only.
let worker=null,onRead=()=>{};
async function readPicture(file,progress){
  onRead=progress; // the reader is kept, the page showing its progress is not
  if(!window.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='/ocr/tesseract.min.js';s.onload=ok;s.onerror=()=>no(Error('The picture reader could not be loaded.'));document.head.append(s)});
  worker||=await window.Tesseract.createWorker(['vie','eng'],1,{workerPath:'/ocr/worker.min.js',corePath:'/ocr/',langPath:'/ocr/',cacheMethod:'write',workerBlobURL:false,errorHandler:()=>{},logger:p=>p.status==='recognizing text'&&onRead(p.progress)});
  return (await worker.recognize(file)).data.text;
}

export function mountImport({panel,text:before='',typing=()=>{},existing,history=()=>[],add,close,lengthName}){
  let rows=[],exclusions=[],changes=0,cut=false,range='',picture=false,dead=false,own=false,words=before;
  const shell=body=>{panel.innerHTML=`<header><h2 tabindex="-1">${t('importH')}</h2><button type="button" class="btn quiet round" id="shut" aria-label="${t('close')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></header>${body}`;$('#shut',panel).onclick=close};
  function first(text='',error=''){
    const local=window.FRI.file;
    shell(`<form id="paste"><label class="f"><span>${t('importText')}</span><textarea name="text" rows="9" maxlength="60000">${esc(text)}</textarea></label><div class="panel-foot">${error?`<p class="err" role="alert">${esc(error)}</p>`:''}<button class="btn loud"><span>${t('read')}</span></button></div></form>
    <label class="drop"><input type="file" id="pick" accept=".ics,.csv,.json,.txt${local?'':',image/png,image/jpeg,image/webp'}"><b>${t('file')}</b><span>${t(local?'fileKindsLocal':'fileKinds')}</span></label>`);
    $('#paste',panel).text.oninput=e=>typing(words=e.target.value);$('#paste',panel).onsubmit=e=>{e.preventDefault();const v=e.target.text.value.trim();if(!v){e.target.text.focus();return}picture=false;own=true;understand(v,'')};
    $('#pick',panel).onchange=e=>e.target.files[0]&&take(e.target.files[0]);
    const drop=$('.drop',panel);drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');if(e.dataTransfer.files[0])take(e.dataTransfer.files[0])};
    $('textarea',panel).focus({preventScroll:true});
  }
  async function take(file){
    if(file.size>LIMIT){first(words,t('tooBig'));return}
    try{
      own=false;picture=file.type.startsWith('image/');
      if(picture){if(window.FRI.file)throw Error('');shell(`<p class="reading" role="status">${t('reading')}</p><progress max="1" value="0"></progress>`);const text=await readPicture(file,v=>{const p=$('progress',panel);if(p)p.value=v});if(!dead)understand(text,'')}
      else{const text=await file.text();if(!dead)understand(text,file.name)}
    }catch(e){if(!dead)first(words,t('readFail',{why:/^[\x20-\x7e]+$/.test(e.message)&&document.documentElement.lang==='en'?e.message:''}).trim())}
  }
  // This view can only add. Compare complete occurrences before considering
  // individual rows: an overnight event can gain an entirely new part.
  let sourceRows=[];
  function changesIn(have){
    if(!sourceRows.length)return ()=>false;
    const events=new Map(),series=new Map(),changed=new Set(),savedParts=new Map();
    for(const r of sourceRows){
      if(!events.has(r.eventIdentity))events.set(r.eventIdentity,[]);
      events.get(r.eventIdentity).push(r);
      if(r.sourceSeriesComplete)series.set(r.seriesIdentity,r);
    }
    for(const p of have){
      const parts=events.get(p.eventIdentity);if(!parts)continue;
      if(!savedParts.has(p.eventIdentity))savedParts.set(p.eventIdentity,new Set());
      savedParts.get(p.eventIdentity).add(p.sourcePart||0);
      const r=parts.find(r=>(r.sourcePart||0)===(p.sourcePart||0));
      if(!r||r.operation!=='create'||(r.kind==='deadline'
        ? r.dueDate!==p.date||r.dueTime!==p.time
        : r.date!==p.date||r.time!==p.time||r.duration!==p.duration))changed.add(p.eventIdentity);
    }
    for(const [id,parts] of savedParts)if(events.get(id).some(r=>!parts.has(r.sourcePart||0)))changed.add(id);
    // Moving a whole series changes its recurrence IDs. A saved occurrence
    // omitted inside this snapshot makes its replacements a change, not new plans.
    const displaced=new Map();
    for(const [id,r] of series){
      const missing=Lifecycle.candidateTasks(r,have).filter(p=>!events.has(p.eventIdentity));
      if(missing.length)displaced.set(id,missing);
    }
    return raw=>raw.seriesIdentity?.startsWith('ics:')&&(
      changed.has(raw.eventIdentity)||
      raw.sourceSeriesComplete&&displaced.get(raw.seriesIdentity)?.some(p=>!p.sourceRangeUntil||
        Date.parse(raw.sourceOccurrenceStart)<=Date.parse(p.sourceRangeUntil))||
      have.some(p=>p.sourceScope==='calendar:unscoped'&&p.sourceUid===raw.sourceUid&&p.sourceScope!==raw.sourceScope||
        p.seriesIdentity===raw.seriesIdentity&&p.eventIdentity!==raw.eventIdentity&&(
          ['single','@range'].includes(raw.recurrenceId)||p.recurrenceId==='single'||
          raw.sourceOccurrenceStart&&raw.sourceOccurrenceStart===p.sourceOccurrenceStart)));
  }
  function understand(text,name){
    const box=name||picture&&words.trim()?words:text; // a file never takes the place of what was typed
    let found,written=false; // titles from a table or a calendar are already exact
    try{if(/\.ics$/i.test(name)||/^\s*BEGIN:VCALENDAR/i.test(text)){found=parseICS(text,name?{sourceScope:'file:'+name}:undefined).events;written=true}else{const r=Inbox.parse(text,name);found=r.rows;written=r.method!=='Text';cut=r.warnings.length>0}}
    catch(e){first(box,t('readFail',{why:/^[\x20-\x7e]+$/.test(e.message)&&document.documentElement.lang==='en'?e.message:''}).trim());return}
    // People paste one plan to a line. Read lines the document parser could not place.
    if(!found.length&&!name){const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);cut=lines.length>500;found=lines.slice(0,500).map(line=>{const p=Capture.analyze(line,{typed:own});return p&&{title:p.title,kind:'schedule',date:p.date,time:p.time,duration:p.duration,operation:'create',evidence:line}}).filter(Boolean)}
    changes=0;rows=[];const have=existing();range=found.find(r=>r.sourceRangeUntil)?.sourceRangeUntil||'';
    // When an imported series excludes an occurrence, keep its revision
    // with the selected series so an older detached file cannot revive it.
    exclusions=found.filter(r=>r.operation==='cancel'&&r.sourceSeriesComplete&&r.seriesIdentity?.startsWith('ics:'));
    sourceRows=found.filter(r=>r.seriesIdentity?.startsWith('ics:'));
    const related=changesIn(have);
    const touches=raw=>!raw.eventIdentity||have.some(p=>p.eventIdentity===raw.eventIdentity)||related(raw);
    for(const raw of found){
      if(['update','cancel','ignore'].includes(raw.operation)){changes+=raw.operation!=='ignore'&&touches(raw);continue}
      if(related(raw)){changes++;continue}
      if(rows.length===500){
        cut=true;
        if(raw.eventIdentity)rows=rows.filter(x=>x.r.eventIdentity!==raw.eventIdentity);
        break;
      }
      const r=Import.normalize(raw);r.sourceKey=raw.sourceKey||r.sourceKey;r.kind||='schedule';if(!written)r.title=tidy(r.weekdays.length?r.title.replace(/\s+(every|each)\s+.*$/i,'').replace(/\s+(mỗi|hàng|thứ)\s+.*$/i,''):r.title);
      if(r.kind==='schedule'&&!r.weekdays.length&&(!r.date||!r.time)&&r.evidence){const g=Capture.analyze(r.evidence,{typed:own});if(g){r.date||=g.date;r.time||=g.time;if(!written&&g.title)r.title=tidy(g.title)}}
      if(!written&&r.title)r.title=r.title[0].toUpperCase()+r.title.slice(1);
      if(r.kind==='schedule'&&!r.duration&&!r.periods)r.duration=60;if(r.kind==='task'){r.effortMinutes||=120;r.leadDays||=3}
      const x={r,on:raw.operation!=='unknown'};if(look(x).moved)changes++;else rows.push(x);
    }
    rows.length?review():first(box,changes?t('changes',{n:changes}):t('nothingFound'));
  }
  const cancelled=r=>r.seriesIdentity?.startsWith('ics:')&&Lifecycle.cancelledInHistory(r,history());
  const look=({r})=>{try{if(cancelled(r))return {state:'dupe',moved:true};const res=Import.plan([decided(r)],existing(),{userDecisions:true}),s=res.skipped[0];if(res.issues.length)return {state:res.issues[0].field==='effortMinutes'?'full':'missing',field:res.issues[0].field};if(!res.tasks.length&&s)return {state:s.reason==='Already past'?'past':'dupe'};
    // The same event with another day or time. Adding it would clash with the saved one.
    if(r.eventIdentity&&existing().some(p=>res.tasks.some(q=>q.id===p.id)))return {state:'dupe',moved:true};const c=res.conflicts[0];return {state:'ok',clash:c?.other.title}}catch{return {state:'missing',field:'date'}}};
  function row(x,i){
    const {r}=x,s=x.seen=look(x),dead=s.state==='past'||s.state==='dupe',due=r.kind!=='schedule',bad=f=>s.state==='missing'&&s.field===f?' aria-invalid="true"':'';
    const note=s.state==='past'?t('past'):s.state==='dupe'?t('alreadyIn'):s.state==='missing'?t('missing'):s.state==='full'?t('notEnough'):s.clash?t('overlap',{title:s.clash}):'';
    const f=(name,type,value,extra='')=>`<input type="${type}"${type==='date'?' max="9999-12-31"':''} name="${name}" value="${esc(value||'')}" aria-label="${t({date:'dayF',dueDate:'dayF',time:'start',dueTime:'dueAt',repeatFrom:'fromD',repeatUntil:'untilD',title:'title'}[name])}"${bad(name)}${extra}>`;
    return `<li data-i="${i}" class="${dead?'dead':''}"><label class="tick"><input type="checkbox" ${x.on&&!dead?'checked':''} ${dead?'disabled':''} aria-label="${esc(r.title)}"></label><div>${f('title','text',r.title,' maxlength="160"')}
    <div class="f-row">${due?f('dueDate','date',r.dueDate)+f('dueTime','time',r.dueTime):(r.weekdays.length?'':f('date','date',r.date))+f('time','time',r.time)+`<select name="duration" aria-label="${t('length')}"${bad('duration')}>${[...new Set([15,30,45,60,90,120,180,240,r.duration].filter(Boolean))].sort((a,b)=>a-b).map(n=>`<option value="${n}"${n===r.duration?' selected':''}>${lengthName(n)}</option>`).join('')}</select>`}</div>
    ${r.weekdays.length?`<p>${t('every',{days:r.weekdays.map(d=>dayShort(new Date(2023,0,1+d))).join(', ')})}</p><div class="f-row">${f('repeatFrom','date',r.repeatFrom)}${f('repeatUntil','date',r.repeatUntil)}</div>`:''}
    ${r.kind==='task'?`<p>${t('findTime')}: ${lengthName(r.effortMinutes)}</p>`:r.kind==='deadline'?`<p>${t('deadline')}</p>`:''}${note?`<p class="${['missing','full'].includes(s.state)?'err':'note'}">${esc(note)}</p>`:''}</div></li>`;
  }
  const ready=()=>rows.filter(x=>x.on&&x.seen.state==='ok');
  function review(){
    shell(`<p class="found" aria-live="polite">${rows.length===1?t('foundOne'):t('found',{n:rows.length})}</p>${picture?`<p>${t('checkOcr')}</p>`:''}${changes?`<p class="note">${t('changes',{n:changes})}</p>`:''}${range?`<p class="note">${t('until',{day:dayLong(new Date(range))})}</p>`:''}${cut?`<p class="note">${t('firstOnly')}</p>`:''}<ul class="rows">${rows.map(row).join('')}</ul><div class="panel-foot"><button type="button" class="btn loud" id="add-all"><span></span></button><button type="button" class="btn quiet" id="again"><span>${t('back')}</span></button></div>`);
    count();$('.rows',panel).onchange=e=>{const li=e.target.closest('li'),i=+li.dataset.i,x=rows[i];if(e.target.type==='checkbox')x.on=e.target.checked;else{const n=e.target.name;x.r[n]=n==='duration'?+e.target.value:e.target.value.trim();if(x.r.allDay&&(x.r.time!=='00:00'||x.r.duration!==1440))x.r.allDay=false;const focus=n;li.outerHTML=row(x,i);const next=$(`li[data-i="${i}"] [name=${focus}]`,panel);next?.focus({preventScroll:true})}count()};
    $('#again',panel).onclick=()=>first(words);$('#add-all',panel).onclick=async e=>{const res=count();if(!res)return;e.currentTarget.disabled=true;const missing=exclusions.filter(r=>res.tasks.some(p=>p.seriesIdentity===r.seriesIdentity)&&!existing().some(p=>p.eventIdentity===r.eventIdentity));
      if(!await add(res.tasks,own,missing)&&!dead)count()};
    $('h2',panel).focus({preventScroll:true});
  }
  function count(){
    // Assignments compete for the same hours. Preview and save the selection
    // together, so a row that no longer fits cannot disappear on submit.
    const moved=changesIn(existing());
    const list=ready().filter(x=>!cancelled(x.r)&&!moved(x.r)),b=$('#add-all',panel),res=Import.plan(list.map(x=>decided(x.r)),existing(),{userDecisions:true});
    for(const note of $$('.batch-note',panel))note.remove();
    const noted=new Set();
    const note=(title,message,blocked)=>{
      if(noted.has(title))return;
      noted.add(title);
      const i=rows.findIndex(x=>x.on&&x.seen.state==='ok'&&x.r.title===title),host=$('li[data-i="'+i+'"] > div',panel);
      if(!host)return;
      const p=document.createElement('p');p.className='batch-note '+(blocked?'err':'note');p.textContent=message;host.append(p);
    };
    for(const issue of res.issues)note(issue.row.title,t(issue.field==='effortMinutes'?'notEnough':'missing'),true);
    const incoming=new Set(res.tasks);
    for(const {task,other} of res.conflicts)if(incoming.has(other))note(task.title,t('overlap',{title:other.title}),false);
    for(const x of ready()){
      const i=list.indexOf(x);
      if(i>=0&&!res.rowResults[i].duplicate)continue;
      const p=document.createElement('p');p.className='batch-note note';
      p.textContent=i<0?t('changes',{n:1}):t('skipDuplicate');
      $('li[data-i="'+rows.indexOf(x)+'"] > div',panel).append(p);
    }
    const n=res.issues.length?0:res.rowResults.filter(r=>r.added).length;b.disabled=!n||!res.tasks.length;b.firstElementChild.textContent=n===1?t('addOne'):t('addN',{n});
    return b.disabled?null:res;
  }
  first(words);
  return {destroy(){dead=true}};
}
