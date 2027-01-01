import {$,$$,esc,iso,date,shift,monday,mins,hhmm,clamp,local,session} from './util.js';
import {t,state as ui,dayShort,dayLong,monthName,range,clock,when} from './i18n.js';
import {State,Import,Capture,Store,Backup,Exporter,Lifecycle} from './engine.js';
import {mountImport,download} from './import-panel.js';

const small=()=>innerWidth<760,today=()=>iso(new Date()),end=p=>mins(p.time)+(p.duration||0);
const uid=()=>'web-'+(crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
const key=p=>p.date+p.time+p.title;
const isDue=p=>p.kind==='deadline',span=p=>isDue(p)?40:Math.max(20,p.duration);
export const colourOf=p=>isDue(p)?'white':({Personal:'coral',Work:'teal',Class:'white'})[p.category]||['sun','mint'][[...p.category].reduce((a,c)=>a+c.charCodeAt(0),0)%2];
const catName=c=>['Personal','Work','Class'].includes(c)?t('cat_'+c):c;
const reason=e=>{const m=String(e?.message||'');return ui.lang==='en'&&/^[\x20-\x7e’“”]+$/.test(m)?m:''};
const empty=()=>({version:1,tasks:[],tabs:[today()],active:today(),settings:{sidebar:'gradient',image:'',desktop:'sample',motion:true,glass:false,workspaceAppearance:1,large:false,layout:'feed',accent:'#087f8c',palette:'aqua',theme:'light',sounds:true},widgets:['upnext'],collections:['Work','Personal'],finished:[],drafts:[]});

// A week to look at before there is a real one. It is never written to storage.
function sample(){
  const m=monday(today()),d=i=>shift(m,i),mk=(i,title,day,time,duration,category,x={})=>({id:'example-'+i,title,date:d(day),time,duration,kind:duration?'schedule':'deadline',category,location:'',notes:'',done:false,...x});
  return {...empty(),tasks:[mk(1,t('lecture'),0,'09:00',120,'Class'),mk(2,t('lab'),0,'14:00',90,'Class'),mk(3,t('team'),1,'10:00',90,'Work'),mk(4,t('gym'),1,'18:00',60,'Personal'),mk(5,t('lecture'),2,'09:00',120,'Class'),mk(6,t('draft'),2,'13:30',120,'Work'),
    mk(7,t('statistics'),3,'09:00',90,'Class'),mk(8,t('team'),3,'14:00',120,'Work'),mk(9,t('report'),4,'17:00',0,'Work'),mk(10,t('seminar'),4,'10:00',120,'Class'),mk(11,t('brunch'),5,'11:00',90,'Personal'),mk(12,t('gym'),6,'17:00',60,'Personal')]};
}
// The calendar outlives the page: going home and back does not reload it.
let store=null,cal=null,saved=null,mode='',loading=null,trouble=null,onChange=()=>{};
// What is being typed stays with this tab until it is saved or dropped: the plan in the editor,
// plans on their way into the calendar, the sentence in the box below and the text to import. It
// comes back after another page, the classic view or a reload.
const sound=p=>!!p&&typeof p.id==='string'&&typeof p.title==='string'&&/^\d{4}-\d\d-\d\d$/.test(p.date)&&iso(date(p.date))===p.date&&/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)&&Number.isFinite(p.duration)&&['undefined','string'].includes(typeof p.category),line=v=>typeof v==='string'?v:'';
const whole=p=>({...p,category:p.category||'Personal'});
let typed=(()=>{let v;try{v=JSON.parse(session.get('fri-typed'))}catch{}const {plan,next}=v||{};
  return {plan:sound(plan?.draft)&&(!plan.base||sound(plan.base))&&sound(plan.start)?{...plan,draft:whole(plan.draft)}:null,next:(Array.isArray(next)?next:[]).filter(n=>sound(n?.plan)).map(n=>({plan:whole(n.plan),moves:!!n.moves,uncertain:!!n.uncertain,text:line(n.text)})),dock:line(v?.dock),paste:line(v?.paste)}})();
let kept=true,loose=false,reread=true,say=()=>{}; // loose: plans that exist only on this page
const flying=new Set(); // plans being saved right now
function keep(change){
  typed={...typed,...change};const any=typed.plan||typed.next.length||typed.dock.trim()||typed.paste.trim(),could=kept;
  if(!any)session.drop('fri-typed');kept=!any||session.set('fri-typed',JSON.stringify(typed));guard();
  if(could&&!kept&&!$('#edit'))say(riskText()); // the editor shows it next to its buttons
}
const waits=n=>keep({next:[...typed.next.filter(x=>x.plan.id!==n.plan.id),n]}),arrived=id=>{if(typed.next.some(x=>x.plan.id===id))keep({next:typed.next.filter(x=>x.plan.id!==id)})};
// Where nothing can be kept, the browser asks before the page goes away.
const atRisk=()=>!kept||loose,riskText=()=>t(kept?'memoryLeave':'cannotKeep');
function hold(e){e.preventDefault();e.returnValue='';say(riskText())}
const guard=()=>(atRisk()?addEventListener:removeEventListener)('beforeunload',hold);
const alone=()=>{loose=mode==='memory'&&cal.tasks.length>0;guard()};
function load(){
  return loading||=(async()=>{
    try{store=Store.create();const r=await store.loadState();saved=r.state;cal=r.state||sample();mode=r.state?'saved':'sample';
      listen()}
    catch(e){cal=empty();mode='memory';trouble=e}
  })();
}
const listen=()=>store.onState(r=>{if(r?.state&&!State.same(r.state,saved)){saved=r.state;cal=r.state;mode='saved';onChange()}});
// This browser had a calendar and its database is gone. Only a backup the person picks may start a new one.
const missing=()=>mode==='memory'&&trouble?.code==='FRI_DATABASE_MISSING';
async function recover(next){
  const use=r=>{saved=cal=r.state;mode='saved';trouble=null;loose=false;guard();listen()};
  try{use(await store.startFrom(next));return ''}
  catch(e){if(e?.code==='FRI_STALE_STATE')try{const r=await store.loadState();if(r.state){use(r);return t('conflictStale')}}catch{}return t('saveFail',{why:reason(e)}).trim()}
}
// The sample week ends only when a real calendar is saved or found, never by a save that failed.
async function persist(next,base=saved,first=false,replace=false){ // answers with an error text, or nothing
  if(mode==='memory'||mode==='sample'&&!first){cal=next;alone();return ''}
  try{const r=await store.saveState(base,next,replace);saved=cal=r.state;mode='saved';return ''}
  catch(e){try{const r=await store.refresh();if(r.state){saved=cal=r.state;mode='saved'}}catch{}return e?.code==='FRI_STALE_STATE'?t('conflictStale'):t('saveFail',{why:reason(e)}).trim()}
}
// Undo reverses the change that was asked for, on top of whatever is saved by now.
// Restoring the old list instead would drop what another tab saved in between.
function inverse(asked,before){
  const kind=mode;let used=false;
  return async()=>{
    if(used)return '';used=true;
    if(mode!==kind)return t('conflictStale');
    if(kind==='saved')return persist(before,asked);
    try{cal=State.merge(cal,asked,before);alone();return ''}catch{return t('conflictStale')}
  };
}

export const appHTML=()=>`<section class="deck app-deck" id="app-deck"><h1 class="sr" id="h1" tabindex="-1">${t('titleApp')}</h1>
  <div class="bar"><div class="turn"><button class="btn quiet round" id="prev" aria-label="${t('prev')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6"/></svg></button><button class="btn quiet round" id="next" aria-label="${t('next')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7.5 4 6 6-6 6"/></svg></button><button class="btn quiet" id="today"><span>${t('today')}</span></button></div>
  <h2 class="period" id="period" aria-live="polite"></h2>
  <fieldset class="seg" id="views"><legend class="sr">${t('view')}</legend>${['week','month','list'].map(v=>`<label><input type="radio" name="view" value="${v}"><span class="v-${v}"></span></label>`).join('')}</fieldset>
  <label class="find"><span class="sr">${t('search')}</span><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5"/><path d="m12.5 12.5 4 4"/></svg><input id="find" type="search" maxlength="80" placeholder="${t('search')}"></label>
  <button class="btn quiet" id="bring"><span>${t('importT')}</span></button><button class="btn quiet" id="more" popovertarget="more-menu"><span>${t('more')}</span></button>
  <div class="menu" id="more-menu" popover><button class="phone" data-for="today">${t('today')}</button><button class="phone" data-for="bring">${t('importT')}</button><button id="m-backup">${t('backup')}</button><button id="m-restore">${t('restore')}</button><button id="m-ics">${t('exportIcs')}</button>${window.FRI.file?'':`<a id="to-classic" href="/app/classic/">${t('classic')}</a>`}<input type="file" id="restore-file" accept=".json,application/json" hidden></div></div>
  <div class="sample" id="sample" hidden><b>${t('sampleBar')}</b><button class="btn quiet" id="fresh"><span>${t('startMine')}</span></button></div>
  <div class="sample" id="unsaved" role="alert" hidden><b></b><button class="btn quiet" id="find-backup" hidden><span>${t('restore')}</span></button></div>
  <div class="days app-days" id="app-days"></div><div class="wrap agenda" id="agenda" hidden></div></section>
  <div class="water" id="app-water"></div>
  <form class="composer dock" id="dock" autocomplete="off"><label class="sr" for="dock-text">${t('typePlan')}</label><input id="dock-text" maxlength="300" placeholder="${esc(t('addPlaceholder'))}"><button class="btn loud" type="submit"><span>${t('add')}</span></button></form>
  <aside class="panel" id="panel" hidden></aside>`;

export function mountApp({pool,root,go,data,toast}){
  const off=new AbortController(),sig={signal:off.signal},floats=$('#floats'),water=$('#app-water'),panel=$('#panel'),dock=$('#dock'),period=$('#period'),agenda=$('#agenda');
  let view=local.get('fri-view')||'week',cursor=today(),draft=null,base=null,seen=null,start=null,baseKey='',query='',grid=null,shown='',ghost=null,drag=null,importer=null,opener=null,jumpTo=null,busy=false,quiet=false,stranded=false;
  if(!['week','month','list'].includes(view))view='week';
  pool.calmAfter=6000;say=toast;
  const tasks=()=>{const list=cal?cal.tasks.filter(p=>p.cancelled!==true&&p.status!=='cancelled'):[];if(!draft)return list;return [...list.filter(p=>p.id!==draft.id),draft]};
  const days=()=>small()?[cursor]:Array.from({length:7},(_,i)=>shift(monday(cursor),i));
  const vw=()=>document.documentElement.clientWidth,panelOpen=()=>!panel.hidden;

  // ---- saving, always with a way back
  async function commit(next,say,{undo=true,clear=false,reviewed=false}={}){
    const before=cal,first=mode==='sample'&&clear;
    if(first)next={...empty(),tasks:next.tasks.filter(p=>!p.id.startsWith('example-')),...(next.sourceHistory?.length?{sourceHistory:next.sourceHistory}:{})};
    // A day marked as finished is open again once it has something new to do.
    const was=new Map(before.tasks.map(p=>[p.id,p])),again=new Set(next.tasks.filter(p=>{const q=was.get(p.id);return !p.done&&(!q||q.done||q.date!==p.date)}).map(p=>p.date));
    if(next.finished?.some(d=>again.has(d)))next={...next,finished:next.finished.filter(d=>!again.has(d))};
    const back=undo&&say&&!first?inverse(next,before):null,bad=await persist(next,first?null:saved,first,reviewed);
    // Another tab started the calendar first. What was added here is new, so it goes on top.
    if(bad&&first&&!reviewed&&mode==='saved'){const have=new Set(cal.tasks.map(p=>p.id)),more=next.tasks.filter(p=>!have.has(p.id));
      if(more.length)return commit({...cal,tasks:[...cal.tasks,...more]},say,{undo});redraw();return true}
    redraw();
    if(bad){toast(bad);return false}
    if(say&&!off.signal.aborted)toast(first?t('sampleGone'):say,back&&undoAction(back));
    return true;
  }
  // A save or an Undo can outlive this page. The page that is open by then draws the result.
  const redraw=p=>{if(off.signal.aborted)onChange(p);else refresh(p)};
  const undoAction=back=>({label:t('undo'),run:async()=>{const clean=!!draft&&!!base&&!dirty(),bad=await back();if(clean&&draft&&!off.signal.aborted&&!existing())closePanel();else redraw();if(bad)toast(bad)}});
  const withTask=p=>({...cal,tasks:cal.tasks.some(q=>q.id===p.id)?cal.tasks.map(q=>q.id===p.id?p:q):[...cal.tasks,p]});
  const update=(p,say)=>commit(withTask(p),say);
  const clash=p=>isDue(p)||p.allDay?null:cal.tasks.find(q=>q.id!==p.id&&!isDue(q)&&!q.allDay&&q.date===p.date&&mins(q.time)<end(p)&&mins(p.time)<end(q));
  const splashAt=id=>setTimeout(()=>{const it=pool.items.get('p-'+id);if(it)pool.splash(it.to.x+it.to.w/2,it.to.y+it.to.h/2,.8)},pool.reduced?0:90);
  async function addMany(list,say,missing=[]){
    const next={...cal,tasks:[...cal.tasks,...list]};
    if(missing.length)next.sourceHistory=Lifecycle.remember(cal.sourceHistory||[],missing,Date.now());
    const ok=await commit(next,say,{clear:true,reviewed:list.some(p=>p.eventIdentity)});if(ok&&list.length)splashAt(list[0].id);return ok}
  const blank=(x={})=>({id:uid(),title:'',date:cursor,time:'09:00',duration:60,kind:'schedule',category:'Personal',location:'',notes:'',done:false,...x});

  // ---- drawing the week, one day or a month on the water
  function hoursFor(list){let a=7,b=22;for(const p of list)if(!p.allDay){a=Math.min(a,Math.floor(mins(p.time)/60));b=Math.max(b,Math.ceil((mins(p.time)+span(p))/60))}return [Math.max(0,a),Math.min(24,b)]}
  function columns(list){ // plans at the same time share the lane
    const out=new Map();let group=[],until=-1;const close=()=>{const n=Math.max(1,...group.map(g=>g.c+1));for(const g of group)out.set(g.p.id,[g.c,n]);group=[]};
    for(const p of [...list].sort((a,b)=>mins(a.time)-mins(b.time)||b.duration-a.duration)){const s=mins(p.time);if(s>=until){close();until=-1}const used=group.filter(g=>g.e>s).map(g=>g.c);let c=0;while(used.includes(c))c++;group.push({p,c,e:s+span(p)});until=Math.max(until,s+span(p))}
    close();return out;
  }
  function label(p,slim,w){return slim?`<b>${esc(p.title||t('newPlan'))}</b>${w<112?'':`<i>${p.allDay?t('allDay'):clock(p.time)}</i>`}`:`<b>${esc(p.title||t('newPlan'))}</b><i>${clock(p.time)}${!isDue(p)&&p.duration&&w>136?` – ${clock(hhmm(Math.min(1439,end(p))))}`:''}</i>${p.location?`<i>${esc(p.location)}</i>`:''}`}
  function mat(p,to,{slim=false,delay=0,live=true}={}){
    const id='p-'+p.id;let el=pool.items.get(id)?.el;
    if(!el){el=document.createElement('button');el.type='button';el.dataset.id=p.id;floats.append(el)}
    const cls='plan live c-'+colourOf(p)+(isDue(p)?' due':'')+(slim?' slim':'')+(p.done?' did':'')+(draft?.id===p.id?' editing':'');if(el.className!==cls)el.className=cls;
    const html=label(p,slim,to.w)+(live&&!isDue(p)?'<span class="grip"></span>':'');if(el.dataset.html!==html){el.innerHTML=html;el.dataset.html=html}
    el.setAttribute('aria-label',`${p.title||t('newPlan')}, ${p.allDay?dayLong(date(p.date))+', '+t('allDay'):when(p.date,p.time)}${isDue(p)?', '+t('deadline'):''}${p.done?', '+t('done'):''}`);
    pool.item(id,to,{el,color:colourOf(p),kind:p.kind,done:p.done,delay,bob:.7});
  }
  function render(opts){
    if(!cal){measureOnly(opts);return}
    const list=tasks(),look=query?'list':view,signature=look+(look==='week'?days()[0]:look==='month'?cursor.slice(0,7):'')+ui.lang,fresh=signature!==shown;shown=signature;
    document.body.dataset.view=look;$$('input[name=view]').forEach(e=>e.checked=e.value===view);$('.v-week').textContent=small()?t('day'):t('week');$('.v-month').textContent=t('month');$('.v-list').textContent=t('list');
    $('#sample').hidden=mode!=='sample';warn();agenda.hidden=look!=='list';$('#app-days').hidden=look==='list';
    period.textContent=look==='list'?(query?`“${query}”`:t('list')):look==='month'||small()?monthName(date(cursor)):range(date(days()[0]),date(days()[6]));
    $('#prev').disabled=$('#next').disabled=look==='list';
    water.replaceChildren();const keep=new Set();
    if(look==='list')drawList(list);else if(look==='month')drawMonth(list,fresh,keep);else drawWeek(list,fresh,keep);
    for(const id of [...pool.items.keys()])if((id.startsWith('p-')||id==='ghost')&&!keep.has(id))pool.dive(id);
    // keep tabbing in calendar order
    const order=list.filter(p=>keep.has('p-'+p.id)).sort((a,b)=>key(a).localeCompare(key(b))).map(p=>pool.items.get('p-'+p.id)?.el).filter(Boolean);let at=floats.firstElementChild;
    for(const el of order){while(at&&!order.includes(at))at=at.nextElementSibling;if(at!==el){if(el!==document.activeElement)floats.insertBefore(el,at)}else at=at.nextElementSibling}
    measureOnly(opts);
  }
  // Stays for as long as nothing is being saved.
  function warn(){const bar=$('#unsaved'),b=$('b',bar),code=trouble?.code,text=mode!=='memory'?'':missing()?t('memoryLost'):!trouble||code==='FRI_STORAGE_BLOCKED'?t('memory'):[t('memoryClosed'),reason(trouble)].filter(Boolean).join(' ');
    bar.hidden=!text;$('#find-backup').hidden=!missing();if(b.textContent!==text)b.textContent=text}
  const deckBottom=()=>{const r=$('#app-deck').getBoundingClientRect();return r.bottom+scrollY};
  function lanesBox(){const s=small();return {left:s?58:84,right:vw()-(s?14:32)-(panelOpen()&&!s?432:0)}}
  function drawWeek(list,fresh,keep){
    const ds=days(),box=lanesBox(),w=(box.right-box.left)/ds.length,shownDays=small()?Array.from({length:7},(_,i)=>shift(monday(cursor),i)):ds,head=$('#app-days'),now=today();
    const allDay=d=>list.filter(p=>p.date===d&&p.allDay);
    head.className='days app-days'+(small()?' strip':'');head.style.marginLeft=(small()?12:box.left)+'px';head.style.width=(small()?vw()-24:box.right-box.left)+'px';
    head.innerHTML=shownDays.map(d=>{const inner=`<span class="dayname">${dayShort(date(d))} <b>${date(d).getDate()}</b></span>`,cls=(date(d).getDay()===5?'fri ':'')+(d===now?'now ':'')+(small()&&d===cursor?'on':'');
      return small()?`<button type="button" class="${cls}" data-day="${d}" aria-pressed="${d===cursor}" aria-label="${dayLong(date(d))}">${inner}</button>`:`<div class="${cls}">${inner}${allDay(d).map(p=>`<button type="button" class="whole" data-open="${esc(p.id)}">${esc(p.title)}</button>`).join('')}</div>`}).join('')+(small()?allDay(cursor).map(p=>`<button type="button" class="whole" data-open="${esc(p.id)}">${esc(p.title)}</button>`).join(''):'');
    const visible=list.filter(p=>ds.includes(p.date)&&!p.allDay),[from,to]=hoursFor(visible),top=deckBottom(),room=innerHeight-top-44-(small()?96:98),hh=Math.max(small()?48:36,Math.min(64,room/(to-from))),height=Math.max(innerHeight-top,(to-from)*hh+44+(small()?110:98));
    water.style.height=height+'px';grid={...box,w,ds,from,to,hh,top:top+44,bottom:top+height};
    for(let h=from;h<=to;h+=hh<44&&!small()?2:1)water.insertAdjacentHTML('beforeend',`<span class="hr" style="top:${44+(h-from)*hh}px;width:${box.left-12}px">${clock(hhmm(Math.min(1439,h*60)).replace('23:59','00:00'))}</span>`);
    const n=new Date();if(ds.includes(now)&&n.getHours()>=from&&n.getHours()<to){const i=ds.indexOf(now);water.insertAdjacentHTML('beforeend',`<i class="nowline" title="${t('now')}" style="top:${44+(n.getHours()+n.getMinutes()/60-from)*hh}px;left:${box.left+i*w}px;width:${w}px"></i>`)}
    ds.forEach((d,i)=>{const mine=visible.filter(p=>p.date===d),cols=columns(mine);mine.forEach((p,j)=>{const [c,m]=cols.get(p.id);keep.add('p-'+p.id);if(drag?.p.id===p.id&&drag.moving)return;const r=place(p,i,c,m);mat(p,r,{slim:r.h<38,delay:fresh?i*38+j*30:0})})});
    if(ghost&&!draft){keep.add('ghost');const i=ds.indexOf(ghost.date);if(i>=0){let el=pool.items.get('ghost')?.el;if(!el){el=document.createElement('div');floats.append(el)}el.className='plan ghost';el.innerHTML=`<b>+ ${clock(ghost.time)}</b>`;pool.item('ghost',place(ghost,i,0,1),{el,color:'white',ghost:true,bob:0,from:pool.items.has('ghost')?null:{alt:0}})}}
  }
  function place(p,i,c=0,m=1){const g=grid,pad=small()?4:6,cw=(g.w-pad*2+4)/m;return {x:g.left+i*g.w+pad+c*cw,y:g.top+(mins(p.time)/60-g.from)*g.hh+1,w:cw-4,h:Math.max(24,(isDue(p)?0:p.duration)/60*g.hh-3,isDue(p)?44:0)}}
  function drawMonth(list,fresh,keep){
    const first=cursor.slice(0,8)+'01',start=monday(first),last=shift(iso(new Date(+cursor.slice(0,4),+cursor.slice(5,7),1)),-1),rows=Math.ceil((Math.round((date(last)-date(start))/864e5)+1)/7),box=small()?{left:8,right:vw()-8}:{...lanesBox(),left:32},w=(box.right-box.left)/7;
    const head=$('#app-days');head.className='days app-days';head.style.marginLeft=box.left+'px';head.style.width=(box.right-box.left)+'px';head.innerHTML=Array.from({length:7},(_,i)=>{const d=shift(start,i);return `<div class="${i===4?'fri':''}"><span class="dayname">${dayShort(date(d))}</span></div>`}).join('');
    const top=deckBottom(),dockRoom=96,ch=Math.max(small()?78:104,(innerHeight-top-34-dockRoom)/rows),height=34+rows*ch+dockRoom,max=small()?2:Math.max(1,Math.floor((ch-44)/27));water.style.height=height+'px';grid=null;ghost=null;
    monthLanes={...box,top:top+20,bottom:top+height,n:7,fri:4};
    for(let r=1;r<rows;r++)water.insertAdjacentHTML('beforeend',`<i class="weekline" style="top:${30+r*ch}px;left:${box.left}px;width:${box.right-box.left}px"></i>`);
    for(let i=0;i<rows*7;i++){const d=shift(start,i),c=i%7,r=Math.floor(i/7),mine=list.filter(p=>p.date===d).sort((a,b)=>key(a).localeCompare(key(b))),x=box.left+c*w,y=34+r*ch,out=d.slice(0,7)!==cursor.slice(0,7);
      const show=small()?[]:mine.length>max?mine.slice(0,Math.max(0,max-1)):mine;
      water.insertAdjacentHTML('beforeend',`<button type="button" class="cell${out?' out':''}${d===today()?' now':''}" data-day="${d}" style="left:${x+4}px;top:${y}px;width:${w-8}px;height:${ch-6}px" aria-label="${esc(dayLong(date(d)))}, ${mine.length}"><span class="num">${date(d).getDate()}</span>${small()?`<span class="dots">${mine.slice(0,4).map(p=>`<i class="c-${colourOf(p)}"></i>`).join('')}</span>`:mine.length>show.length?`<span class="rest">${t('moreN',{n:mine.length-show.length})}</span>`:''}</button>`);
      show.forEach((p,j)=>{keep.add('p-'+p.id);mat(p,{x:x+9,y:top+y+36+j*27,w:w-20,h:24},{slim:true,live:false,delay:fresh?r*50+c*18:0})})}
  }
  let monthLanes=null;
  let listed='';
  function drawList(list){
    const q=query.normalize('NFC').toLocaleLowerCase(),from=today(),hits=list.filter(p=>q?[p.title,p.location,p.notes].join(' ').normalize('NFC').toLocaleLowerCase().includes(q):p.date>=from).sort((a,b)=>key(a).localeCompare(key(b))).slice(0,400);
    let day='',html='';for(const p of hits){if(p.date!==day){html+=(day?'</ul>':'')+`<h3 class="${date(p.date).getDay()===5?'fri':''}">${esc(dayLong(date(p.date)))}</h3><ul>`;day=p.date}
      html+=`<li class="${p.done?'did':''}"><button type="button" class="line" data-open="${esc(p.id)}"><i class="pip c-${colourOf(p)}${isDue(p)?' due':''}"></i><time>${p.allDay?t('allDay'):clock(p.time)}</time><b>${esc(p.title)}</b><span>${esc(p.location)}</span></button><button type="button" class="btn quiet" data-done="${esc(p.id)}"><span>${p.done?t('notDone'):t('done')}</span></button></li>`}
    html=html?html+'</ul>':`<p class="none">${q?esc(t('noResults',{q:query})):t('emptyList')}</p>`;if(html!==listed)agenda.innerHTML=listed=html; // the same list again would only take the focus away
    grid=null;ghost=null;water.style.height=Math.max(150,innerHeight-deckBottom())+'px';
  }
  function measureOnly(opts){
    const W=vw(),b=deckBottom(),look=query?'list':view,docH=document.documentElement.scrollHeight;let lanes=[],hi=null;
    if(cal&&look==='week'&&grid){lanes=[{left:grid.left,right:grid.right,top:b+20,bottom:grid.bottom,n:grid.ds.length,fri:grid.ds.findIndex(d=>date(d).getDay()===5)}];const i=grid.ds.indexOf(today());if(i>=0&&!small())hi={left:grid.left+i*grid.w,right:grid.left+(i+1)*grid.w,top:b,bottom:grid.bottom}}
    else if(cal&&look==='month'&&monthLanes)lanes=[monthLanes];
    root.style.setProperty('--deck',(look==='list'?$('.bar').getBoundingClientRect().bottom+scrollY:Math.min(b,250))+'px');pool.layout({decks:[{left:0,right:W,top:0,bottom:b}],lanes,docH,deep:null,mark:null,highlight:hi},opts);
  }

  // ---- the editor. What you change moves on the water straight away.
  const dirty=()=>!!draft&&JSON.stringify(draft)!==baseKey;
  const remember=()=>{const f=$('#edit');keep({plan:f&&dirty()?{draft:{...draft},base,start,form:{date:f.date.value,time:f.time.value,duration:+f.duration.value,last:lastLen}}:null})};
  function askLeave(then){
    if(!dirty()){then();return}
    const foot=$('.panel-foot',panel);if(!foot){then();return}
    foot.innerHTML=`<p class="err">${t('discardQ')}</p><button type="button" class="btn quiet" id="keep-on"><span>${t('keepEditing')}</span></button><button type="button" class="btn dark" id="drop-it"><span>${t('discard')}</span></button>`;
    $('#keep-on').onclick=()=>{footer();$('[name=title]',panel).focus()};$('#drop-it').onclick=then;$('#keep-on').focus();
  }
  function closePanel(){const back=opener;draft=null;base=start=null;stranded=false;keep({plan:null,...(importer?{paste:''}:{})});importer?.destroy();importer=null;panel.hidden=true;panel.innerHTML='';document.body.classList.remove('has-panel');render();const el=back&&pool.items.get('p-'+back)?.el;(el||$('#dock-text')).focus({preventScroll:true});setTimeout(nextUp,0)}
  const live=()=>cal.tasks.find(p=>p.id===draft?.id),existing=()=>!!live();
  function open(p,{hint='',handed=false,then=()=>{}}={}){
    askLeave(()=>{then();importer?.destroy();importer=null;ghost=null;draft={...p};seen=base=existing()?p:null;baseKey=hint||handed?'':JSON.stringify(draft);opener=p.id;stranded=false;
      if(p.date&&!days().includes(p.date)&&view!=='month')cursor=p.date;
      const cats=[...new Set(['Personal','Work','Class',...(cal.collections||[]),p.category].filter(Boolean))],lens=[...new Set([15,30,45,60,90,120,180,240,p.duration].filter(Boolean))].sort((a,b)=>a-b);
      panel.innerHTML=`<form id="edit" novalidate><header><h2>${t(existing()?'editPlan':'newPlan')}</h2><button type="button" class="btn quiet round" id="shut" aria-label="${t('close')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></header>
      <label class="f"><span>${t('title')}</span><input name="title" maxlength="160" value="${esc(p.title)}"></label>
      <fieldset class="seg two"><legend class="sr">${t('kind')}</legend>${['schedule','deadline'].map(k=>`<label><input type="radio" name="kind" value="${k}" ${(p.kind||'schedule')===k?'checked':''}><span>${t(k==='schedule'?'appointment':'deadline')}</span></label>`).join('')}</fieldset>
      <div class="f-row"><label class="f"><span>${t('dayF')}</span><input type="date" name="date" max="9999-12-31" value="${p.date||''}"></label><label class="f"><span id="time-l"></span><input type="time" name="time" value="${p.time||''}"></label></div>
      <label class="f" id="len"><span>${t('length')}</span><select name="duration">${lens.map(n=>`<option value="${n}" ${n===p.duration?'selected':''}>${lengthName(n)}</option>`).join('')}</select></label>
      <fieldset class="work" id="work"><legend>${t('findTime')}</legend><label class="f"><span>${t('hoursNeeded')}</span><input type="number" id="w-h" min="1" max="60" value="4"></label><label class="f"><span>${t('daysAhead')}</span><input type="number" id="w-d" min="1" max="60" value="4"></label><button type="button" class="btn quiet" id="w-go"><span>${t('plan')}</span></button></fieldset>
      <fieldset class="swatches"><legend>${t('colour')}</legend>${cats.map(c=>`<label><input type="radio" name="category" value="${esc(c)}" ${c===p.category?'checked':''}><span><i class="c-${colourOf({category:c})}"></i>${esc(catName(c))}</span></label>`).join('')}</fieldset>
      <label class="f"><span>${t('place')}</span><input name="location" maxlength="200" value="${esc(p.location||'')}"></label><label class="f"><span>${t('notes')}</span><textarea name="notes" rows="2" maxlength="2000">${esc(p.notes||'')}</textarea></label>
      <div class="panel-foot"></div></form>`;
      panel.hidden=false;document.body.classList.add('has-panel');start=fromForm({...p});footer(hint);kindShown();render();
      const f=$('#edit');f.oninput=()=>{read();footer()};f.onsubmit=e=>{e.preventDefault();save()};$('#shut').onclick=()=>askLeave(closePanel);$('#w-go').onclick=()=>fit();
      const first=!p.title?'title':!p.date?'date':!p.time?'time':'';if(first&&matchMedia('(pointer:fine)').matches)$(`[name=${first}]`,panel).focus({preventScroll:true});else{const h=$('h2',panel);h.tabIndex=-1;h.focus({preventScroll:true})}
      showDraft();
    });
  }
  function resume({draft:was,base:old,start:first,form}){
    // A copied tab carries the same new plan. Each tab saves its own.
    if(reread&&!old&&!cal.tasks.some(p=>p.id===was.id))was={...was,id:uid()};
    // The sample week is made again for every page, in its language.
    const now=mode==='sample'&&old&&cal.tasks.find(p=>p.id===old.id);
    if(now){was={...was};first={...first};for(const k of GROUPS.flat()){const v=val(now,k)??'';if(!differ(k,was,first))was[k]=v;first[k]=v}old=now}
    open(was);seen=base=old;start=first;baseKey='';stranded=mode==='memory'&&!!old&&!live();
    // The fields as they were left, also where they do not make a plan yet.
    if(form&&!now){const f=$('#edit');if(form.duration>0)pick(form.duration);if(form.last>0)lastLen=form.last;f.date.value=line(form.date);f.time.value=line(form.time)}
    remember();if(landed())closePanel();else refresh();
  }
  // The page went away while this was being saved, and the calendar has it by now.
  const landed=()=>{const now=live(),r=now&&settle();return !!r?.plan&&GROUPS.flat().every(k=>!differ(k,r.plan,now))};
  const lengthName=n=>n<60?`${n} ${t('minutes')}`:t('hoursShort',{n:String(Math.round(n/6)/10).replace('.',ui.lang==='vi'?',':'.')});
  const kindShown=()=>{const due=isDue(draft);$('#len').hidden=due;$('#work').hidden=!due;$('#time-l').textContent=t(due?'dueAt':'start')};
  function showDraft(){const it=pool.items.get('p-'+draft?.id);if(!it||small())return;const y=it.to.y-scrollY;if(y<$('#nav').offsetHeight+20||y+it.to.h>innerHeight-20)scrollTo({top:Math.max(0,it.to.y-innerHeight/2),behavior:pool.reduced?'auto':'smooth'})}
  function fromForm(draft){
    const f=new FormData($('#edit')),kind=f.get('kind');
    Object.assign(draft,{title:f.get('title'),kind,date:f.get('date')||draft.date,time:f.get('time')||draft.time||'09:00',duration:kind==='deadline'?0:+f.get('duration')||lastLen,category:f.get('category')||draft.category||'Personal',location:f.get('location'),notes:f.get('notes')});
    if(draft.allDay&&(draft.time!=='00:00'||draft.duration!==1440))draft.allDay=false;
    if(kind!=='deadline')draft.duration=Math.min(draft.duration,1440-mins(draft.time));return draft;
  }
  function read(){
    if(!isDue(draft)&&draft.duration)lastLen=draft.duration;fromForm(draft);kindShown();
    if(!days().includes(draft.date)&&view!=='month')cursor=draft.date;render();
  }
  let lastLen=60;
  function sync(){const f=$('#edit');if(!f)return;f.date.value=draft.date;f.time.value=draft.time;if(draft.duration)pick(draft.duration)}
  function pick(n){const s=$('#edit').duration;if(![...s.options].some(o=>+o.value===n))s.add(new Option(lengthName(n),n));s.value=n}
  function footer(error='',anyway=null){const foot=$('.panel-foot',panel);if(!foot)return;remember();const old=existing(),had=foot.contains(document.activeElement);
    foot.innerHTML=`${error?`<p class="err" role="alert">${esc(error)}</p>`:''}${kept?'':`<p class="err" id="cannot-keep">${t('cannotKeep')}</p>`}<button type="${anyway?'button':'submit'}" class="btn loud" id="save"><span>${t(anyway?'saveAnyway':'save')}</span></button>${old?`<button type="button" class="btn quiet" id="did"><span>${t(draft.done?'notDone':'done')}</span></button><button type="button" class="btn bare" id="del"><span>${t('del')}</span></button>`:''}`;
    if(anyway)$('#save').onclick=anyway;if(anyway||had)$('#save').focus();
    if(old){
      $('#did').onclick=()=>{if(!existing()){gone();return}const was=!!draft.done;askLeave(()=>{const now=live();draft=null;closePanel();if(now)update({...now,done:!was},was?t('notDone'):t('done'))})};
      $('#del').onclick=()=>{if(!existing()){gone();return}const now=live(),news=GROUPS.filter(g=>g.some(k=>differ(k,now,seen)));if(!news.length){remove();return}compare(t('changedElsewhere'),news,now,[['del-anyway','deleteAnyway',()=>State.same(live(),now)?remove():footer(t('conflictStale'))],['keep-on','keepEditing',()=>footer()]])};
    }
  }
  function remove(){const p=live();draft=null;opener=null;closePanel();commit({...cal,tasks:cal.tasks.filter(q=>q.id!==p.id)},t('deleted',{title:p.title}))}

  // ---- the plan changed in another tab while it was open here.
  // Only the fields changed in this editor are saved, on top of the plan as it is
  // now. When the plan takes place counts as one field, so two moves never mix.
  const GROUPS=[['title'],['kind','date','time','duration','allDay'],['category'],['location'],['notes']];
  const val=(p,k)=>k==='kind'?p.kind||'schedule':k==='allDay'?!!p.allDay:p[k],differ=(k,a,b)=>!State.same(val(a,k),val(b,k));
  function settle(over){ // over is the other version the person has seen and chose to replace
    fromForm(draft);const mine={...draft,title:draft.title.trim(),location:(draft.location||'').trim(),notes:(draft.notes||'').trim(),category:draft.category||'Personal'};
    if(!base)return {plan:mine};
    const now=live();if(!now)return {gone:true};
    const plan={...now},both=[];
    for(const group of GROUPS){
      const changed=group.filter(k=>differ(k,draft,start));if(!changed.length)continue;
      const want=Object.fromEntries(group.map(k=>[k,val(changed.includes(k)?mine:base,k)])),theirs=group.some(k=>differ(k,now,base));
      if(theirs&&group.some(k=>differ(k,want,now))&&!(over&&group.every(k=>!differ(k,now,over)))){both.push(group);continue}
      for(const k of group)if(differ(k,want,now))plan[k]=want[k];
    }
    return both.length?{both,now}:{plan};
  }
  function told(r){if(r.gone)gone();else if(r.both)bothChanged(r.both,r.now);return !r.plan}
  function compare(text,groups,now,actions){const foot=$('.panel-foot',panel);if(!foot)return;const had=foot.contains(document.activeElement);
    const say=g=>g[0]==='kind'?[t(isDue(now)?'dueAt':'start'),when(now.date,now.time)+(isDue(now)?'':', '+lengthName(now.duration))]:g[0]==='category'?[t('colour'),catName(now.category)]:[t(g[0]==='location'?'place':g[0]),`“${now[g[0]]}”`];
    foot.innerHTML=`<div class="err" role="alert" tabindex="-1"><p>${esc(text)}</p>${groups.map(g=>say(g)).map(([a,b])=>`<p class="theirs">${esc(a)}: ${esc(b)}</p>`).join('')}</div>${actions.map(([id,label],i)=>`<button type="button" class="btn ${i?'quiet':'loud'}" id="${id}"><span>${t(label)}</span></button>`).join('')}`;
    for(const [id,,run] of actions)$('#'+id).onclick=run;if(had)$('.err',foot).focus()}
  // The same content as a plan of its own.
  function anew(){draft=blank(Object.fromEntries(['title','date','time','duration','kind','category','location','notes','done','allDay'].filter(k=>draft[k]!==undefined).map(k=>[k,draft[k]])));base=null;baseKey='';opener=draft.id}
  function gone(){
    // A calendar that could not be opened says nothing about its plans. The text waits until it can.
    if(mode==='memory'&&stranded){compare(t(kept?'notOpen':'cannotKeep'),[],null,[]);return}
    compare(t('goneElsewhere'),[],null,[['copy','saveCopy',()=>{if(busy)return;anew();save()}]])}
  function bothChanged(groups,now){compare(t('bothChanged'),groups,now,[['mine','keepMine',()=>save({over:now})],['theirs','useTheirs',()=>{
    follow(now,groups);for(const k of groups.flat())seen={...seen,[k]:now[k]};read();footer()}]])}
  function follow(now,groups){for(const k of groups.flat()){draft[k]=val(now,k)??'';base={...base,[k]:now[k]}}fill(groups);const fresh=fromForm({...now});for(const k of groups.flat())start[k]=val(fresh,k)}
  function fill(groups=GROUPS){const f=$('#edit'),keys=groups.flat();for(const k of ['title','location','notes'])if(keys.includes(k)&&f.elements[k].value!==(draft[k]||''))f.elements[k].value=draft[k]||'';for(const k of ['kind','category'])if(keys.includes(k))for(const e of f.querySelectorAll(`[name=${k}]`))e.checked=e.value===val(draft,k);if(keys.includes('date'))sync();kindShown()}
  function refresh(done){ // the calendar changed: another tab, an Undo or a save that has ended
    if(draft&&$('#edit')&&(!base&&!busy||done?.id===draft.id)&&landed()){closePanel();return}
    // The user may already have returned to the editor that initiated this write.
    if(draft&&done?.id===draft.id&&$('#edit')){seen=base=done;start={...done};baseKey=JSON.stringify(done)}
    if(draft&&base&&$('#edit')){const now=live(),told=$('#copy',panel),asking=$('#drop-it',panel);
      // The sample week is over. What was typed into one of its plans goes on as a plan of its own.
      if(!now&&base.id.startsWith('example-')){if(!dirty()){closePanel();return}anew();$('h2',panel).textContent=t('newPlan');if(!asking)footer();render();return}
      if(!now){render();if(!told&&!asking)gone();return}
      if(JSON.stringify(draft)===baseKey){draft={...now};seen=base=now;baseKey=JSON.stringify(draft);fill();start=fromForm({...now});if(!asking)footer()}
      else{ // the fields not touched here show the plan as it is now
        const theirs=GROUPS.filter(g=>g.some(k=>differ(k,now,base))&&!g.some(k=>differ(k,draft,start)));if(theirs.length)follow(now,theirs);
        if(GROUPS.flat().every(k=>!differ(k,now,base)))base=now;draft.done=now.done;const did=$('#did span',panel);if(did)did.textContent=t(now.done?'notDone':'done');
        if(told)footer();else remember()}}
    render();
  }
  function check(){const f=$('#edit'),bad=!draft.title.trim()?['title','errTitle']:!f.date.value?['date','errDate']:!f.time.value?['time','errDate']:!isDue(draft)&&mins(f.time.value)+ +f.duration.value>1440?['duration','errEnd']:null;if(!bad)return true;footer(t(bad[1]));f.elements[bad[0]].focus();return false}
  // A completed write belongs to the editor and values that started it. A later
  // edit stays open, based on the version just saved, even for a new plan.
  function afterWrite(p){
    const form=$('#edit'),submitted=JSON.stringify(draft);
    return ()=>{
      if(off.signal.aborted){left(p,submitted);return false}
      if(form!==$('#edit')||draft?.id!==p.id)return false;
      if(submitted===JSON.stringify(draft))return true;
      seen=base=p;start={...p};baseKey=JSON.stringify(p);
      $('h2',panel).textContent=t('editPlan');footer();return false;
    };
  }
  async function save({anyway=false,over=null}={}){
    if(busy||!check())return;const r=settle(over);remember();if(told(r))return;const p=r.plan,known=!!base,hit=mode==='sample'&&!known?null:clash(p); // a first own plan replaces the sample week
    if(hit&&!anyway){footer(t('overlap',{title:hit.title}),()=>save({anyway:true,over}));return}
    const finish=afterWrite(p);busy=true;const ok=await(known?commit(withTask(p),t('saved')):commit(withTask(p),t('landed',{title:p.title,when:when(p.date,p.time)}),{clear:true}));busy=false;
    if(!ok){if(!off.signal.aborted&&known&&draft?.id===p.id)told(settle(over));return}
    if(finish()){draft=null;closePanel()}if(!known&&!off.signal.aborted)splashAt(p.id);
  }
  // Saved after this page was left, maybe with the same editor open again on the next one.
  const left=(p,submitted)=>{
    const pending=typed.plan;
    if(pending?.draft.id===p.id&&!$('#edit')){
      keep({plan:JSON.stringify(pending.draft)===submitted?null:{...pending,base:p,start:{...p}}});
    }
    onChange(p);
  };
  async function fit(){
    if(busy||!check())return;const r=settle();if(told(r))return;if(!isDue(r.plan)){bothChanged([GROUPS[1]],live());return}const p=r.plan,known=!!base,hours=clamp(+$('#w-h').value||1,1,60),lead=clamp(+$('#w-d').value||1,1,60),others=(mode==='sample'&&!known?[]:cal.tasks).filter(q=>q.id!==p.id);
    // The editor's explicit Find time action determines the operation, not the deadline title.
    const res=Import.plan([{title:p.title,kind:'task',operation:'create',evidence:p.title,operationDecision:{operation:'create',evidenceHash:Import.hash(p.title)},dueDate:p.date,dueTime:p.time,effortMinutes:hours*60,leadDays:lead,sourceKey:'web-work-'+p.id+'-'+Date.now()}],others,{workStart:480,workEnd:1260,sessionMinutes:120,userDecisions:true});
    const blocks=res.tasks.filter(b=>b.kind!=='deadline');if(res.issues.length||!blocks.length){footer(t('notEnough'));return}
    const made=blocks.map((b,i)=>({id:(mode==='sample'&&known?'example-':'')+uid(),title:`${p.title.slice(0,150)} · ${i+1}`,date:b.date,time:b.time,duration:b.duration,kind:'schedule',category:p.category,location:'',notes:'',done:false,assignmentKey:'web-'+p.id,dueDate:p.date,dueTime:p.time}));
    const next=withTask(p),finish=afterWrite(p);busy=true;const ok=await commit({...next,tasks:[...next.tasks,...made]},t('planned',{n:made.length}),{clear:!known});busy=false;if(!ok)return;
    if(finish()){draft=null;cursor=made[0].date;closePanel()}if(!off.signal.aborted)made.forEach((b,i)=>setTimeout(()=>splashAt(b.id),i*110));
  }

  // ---- typing a plan
  dock.addEventListener('submit',e=>{e.preventDefault();const input=$('#dock-text'),text=input.value.trim();if(!text){input.focus();return}
    let p=Capture.analyze(text,{typed:true}),d='',tm='';if(p){d=p.date;tm=p.time}else{const g=Capture.analyze(text+(ui.lang==='vi'?' hôm nay 09:00':' today at 9:00'),{typed:true});p=g?{...g}:{title:text,duration:60}}
    const title=(p.title||text).trim();input.value='';keep({dock:''});input.blur();
    bring({plan:blank({title:(title[0].toUpperCase()+title.slice(1)).slice(0,160),date:d,time:tm,duration:p.duration||60}),moves:!!p.requiresNewConfirmation,uncertain:!!p.ambiguous,text})},sig);
  $('#dock-text').value=typed.dock;$('#dock-text').addEventListener('input',e=>keep({dock:e.target.value}),sig);
  // Every typed sentence ends up here, from this page and from the home page. What cannot be
  // saved as it is opens in the editor with the reason, so nothing typed gets lost.
  async function bring({plan,moves=false,uncertain=false,text=''}){
    const timed=!!(plan.date&&plan.time),late=timed&&end(plan)>1440,hit=timed&&!late&&mode!=='sample'?clash(plan):null;
    const hint=[uncertain&&t('confirmIntent'),moves&&t('movesPlan'),!timed?t('errDate'):late?t('errEnd'):hit&&t('overlap',{title:hit.title})].filter(Boolean).join(' ');
    plan={...plan,date:plan.date||cursor,time:plan.time||'09:00'};cursor=plan.date;query='';$('#find').value='';if(view==='list')view='week';render();
    // With an unfinished plan in the editor the sentence waits until the person has decided: in its
    // box, or behind the sentence that is already there until the editor is closed.
    const edit=hint=>{const box=$('#dock-text');if(quiet){quiet=false;if(mode==='sample')cal=sample()}
      if(dirty()&&text&&(!box.value||box.value===text)){box.value=text;arrived(plan.id);keep({dock:text})}else if(dirty())waits({plan,moves,uncertain,text});else arrived(plan.id);
      open(plan,{hint,then(){arrived(plan.id);if(text&&box.value===text){box.value='';keep({dock:''})}}})};
    if(hint){edit(hint);return}
    waits({plan,moves,uncertain,text});flying.add(plan.id);const ok=await commit(withTask(plan),t('landed',{title:plan.title,when:when(plan.date,plan.time)}),{clear:true});flying.delete(plan.id);
    if(ok)arrived(plan.id);if(off.signal.aborted){onChange();return}
    if(ok){splashAt(plan.id);showAt(plan.id);nextUp()}else edit(t('saveFail',{why:''}).trim());
  }
  // The next sentence that still has to get into the calendar, once nothing else is open.
  function nextUp(){
    if(off.signal.aborted||!cal||panelOpen()||drag)return false;
    const n=typed.next.find(x=>!flying.has(x.plan.id));if(!n)return false;
    if(cal.tasks.some(p=>p.id===n.plan.id)){arrived(n.plan.id);return nextUp()}
    bring(n);return true;
  }
  function showAt(id){const it=pool.items.get('p-'+id);if(!it)return;const y=it.to.y-scrollY;if(y<deckBottom()-scrollY||y+it.to.h>innerHeight-100)scrollTo({top:Math.max(0,it.to.y-innerHeight/2),behavior:pool.reduced?'auto':'smooth'})}

  // ---- the pointer on the water
  const slotAt=(x,y,step=30)=>{const g=grid;if(!g||x<g.left||x>=g.right||y<g.top)return null;const m=Math.floor(((y-g.top)/g.hh*60+g.from*60)/step)*step;if(m<g.from*60||m>g.to*60-30)return null;return {date:g.ds[clamp(Math.floor((x-g.left)/g.w),0,g.ds.length-1)],time:hhmm(m)}};
  const mouse=e=>e.pointerType!=='touch';let press=null,skip=false;
  water.addEventListener('pointermove',e=>{if(!mouse(e)||drag||draft||view!=='week'||query)return;
    if(press){const s=slotAt(press.x,press.y),m=clamp(Math.ceil(((e.clientY+scrollY-grid.top)/grid.hh*60+grid.from*60)/15)*15,mins(s.time)+30,1440);ghost={...s,duration:m-mins(s.time),kind:'schedule'};renderGhost();return}
    const s=slotAt(e.clientX,e.clientY+scrollY);const k=s&&s.date+s.time;if(k===(ghost&&ghost.date+ghost.time))return;ghost=s&&{...s,duration:60,kind:'schedule'};renderGhost()},sig);
  water.addEventListener('pointerleave',()=>{if(!press&&ghost){ghost=null;renderGhost()}},sig);
  function renderGhost(){if(!ghost){pool.dive('ghost',true);return}render()}
  water.addEventListener('pointerdown',e=>{if(e.button||!grid||query||e.target.closest('.cell'))return;const x=e.clientX,y=e.clientY+scrollY;if(!slotAt(x,y))return;press={x,y,touch:!mouse(e)};if(mouse(e))water.setPointerCapture(e.pointerId)},sig);
  water.addEventListener('pointerup',e=>{if(!press)return;const s=slotAt(press.x,press.y),far=Math.hypot(e.clientX-press.x,e.clientY+scrollY-press.y),len=ghost?.duration||60,touch=press.touch;press=null;if(touch&&far>10)return;if(draft&&!existing()&&JSON.stringify(draft)===baseKey){draft=null}
    ghost=null;pool.dive('ghost',true);if(draft){Object.assign(draft,s);sync();footer();render();return}open(blank({...s,duration:Math.min(len,1440-mins(s.time))}))},sig);
  water.addEventListener('pointercancel',()=>{press=null;ghost=null;pool.dive('ghost',true)},sig);
  water.addEventListener('click',e=>{const c=e.target.closest('.cell');if(!c)return;cursor=c.dataset.day;view='week';render();scrollTo({top:0})},sig);

  floats.addEventListener('pointerdown',e=>{const el=e.target.closest('.plan.live');if(!el||e.button||!mouse(e)||!grid)return;const p=tasks().find(q=>q.id===el.dataset.id);if(!p)return;const it=pool.items.get('p-'+p.id);
    drag={p,el,it,x:e.clientX,y:e.clientY+scrollY,to:{...it.to},grip:!!e.target.closest('.grip'),moving:false,next:p};el.setPointerCapture(e.pointerId)},sig);
  floats.addEventListener('pointermove',e=>{if(!drag)return;const g=grid,dx=e.clientX-drag.x,dy=e.clientY+scrollY-drag.y;if(!drag.moving&&Math.hypot(dx,dy)<5)return;drag.moving=true;drag.el.classList.add('dragging');const p=drag.p,to=drag.to;
    if(drag.grip){const rest=1440-mins(p.time),d=clamp(Math.round((p.duration+dy/g.hh*60)/15)*15,Math.min(15,rest),rest);drag.next={...p,duration:d};drag.it.to={...to,h:Math.max(20,to.h+dy)};drag.it.held=true}
    else{const x=to.x+dx,y=to.y+dy,i=clamp(Math.floor((x+to.w/2-g.left)/g.w),0,g.ds.length-1),m=clamp(Math.round(((y-g.top)/g.hh*60+g.from*60)/15)*15,g.from*60,Math.min(g.to*60-15,1440-Math.max(15,p.duration)));drag.next={...p,date:g.ds[i],time:hhmm(m)};drag.it.to={x,y,w:to.w,h:to.h};drag.it.held=true}
    const s=$('i',drag.el);if(s)s.textContent=clock(drag.next.time)+(isDue(p)?'':' – '+clock(hhmm(Math.min(1439,end(drag.next)))));pool.poke()},sig);
  function endDrag(ok){if(!drag)return;const {p,next,it,el,moving,grip,late}=drag;drag=null;it.held=false;el.classList.remove('dragging');el.dataset.html='';if(late)refresh();if(!moving)return;skip=true;setTimeout(()=>{skip=false},0);
    if(!ok||next.date===p.date&&next.time===p.time&&next.duration===p.duration){render();return}
    if(draft?.id===p.id){Object.assign(draft,{date:next.date,time:next.time,duration:next.duration});sync();footer();render();return}
    const now=cal.tasks.find(q=>q.id===p.id);if(!now||GROUPS[1].some(k=>differ(k,now,p))){render();toast(t('conflictStale'));return}
    it.to={...it.to};update({...now,date:next.date,time:next.time,duration:next.duration,...(now.allDay?{allDay:false}:{})},grip?t('saved'):t('moved',{when:when(next.date,next.time)}));splashAt(p.id)}
  floats.addEventListener('pointerup',()=>endDrag(true),sig);floats.addEventListener('pointercancel',()=>endDrag(false),sig);
  const openId=id=>{const p=cal.tasks.find(q=>q.id===id);if(p&&draft?.id!==id)open(p)};
  floats.addEventListener('click',e=>{const el=e.target.closest('.plan.live');if(el&&!skip)openId(el.dataset.id)},sig);
  root.addEventListener('click',e=>{const o=e.target.closest('[data-open]'),d=e.target.closest('.strip [data-day]'),f=e.target.closest('[data-done]');if(o)openId(o.dataset.open);if(d){cursor=d.dataset.day;render();$(`.strip [data-day="${cursor}"]`)?.focus({preventScroll:true})}if(f){const p=cal.tasks.find(q=>q.id===f.dataset.done);if(p)update({...p,done:!p.done},p.done?t('notDone'):t('done')).then(()=>{if(document.activeElement===document.body)$(`[data-done="${CSS.escape(p.id)}"]`,agenda)?.focus({preventScroll:true})})}},sig);
  addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(drag){endDrag(false);return}if(panelOpen()&&!$('#more-menu').matches(':popover-open'))draft?askLeave(closePanel):closePanel()},sig);

  // ---- the bar
  const turn=n=>{askLeave(()=>{if(draft)closePanel();cursor=view==='month'?iso(new Date(+cursor.slice(0,4),+cursor.slice(5,7)-1+n,1,12)):shift(cursor,7*n);pool.slide+=n*60;render()})};
  $('#prev').onclick=()=>turn(-1);$('#next').onclick=()=>turn(1);$('#today').onclick=()=>{cursor=today();query='';$('#find').value='';if(view==='list')view='week';render()};
  $$('input[name=view]').forEach(e=>e.onchange=()=>{view=e.value;query='';$('#find').value='';local.set('fri-view',view);render();scrollTo({top:0})});
  $('#find').addEventListener('input',e=>{query=e.target.value.trim();render()},sig);
  $('#fresh').onclick=async()=>{const bad=await persist(empty(),null,true);if(bad){if(mode==='sample'){mode='memory';cal=empty()}toast(bad)}redraw();if(!off.signal.aborted&&!panelOpen())$('#dock-text').focus()};
  $('#more-menu').addEventListener('toggle',e=>{if(e.newState!=='open')return;const r=$('#more').getBoundingClientRect(),m=$('#more-menu');m.style.top=r.bottom+8+'px';m.style.left=clamp(r.right-m.offsetWidth,8,innerWidth-m.offsetWidth-8)+'px'},sig);
  const shutMenu=()=>$('#more-menu').hidePopover?.();
  // Phones do not ask before a page goes away, so the way to the classic view asks here.
  $('#to-classic')?.addEventListener('click',e=>{if(!atRisk()||e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();shutMenu();const to=e.currentTarget.href;
    toast(riskText(),{label:t('leaveAnyway'),run(){kept=true;loose=false;guard();location.assign(to)}})},sig);
  $$('#more-menu .phone').forEach(b=>b.onclick=()=>{shutMenu();$('#'+b.dataset.for).click()});
  $('#m-backup').onclick=async()=>{shutMenu();try{download(JSON.stringify(await Backup.create(cal)),'fri-backup-'+today()+'.json','application/json');loose=false;guard()}catch(e){toast(t('fileFail',{why:reason(e)}).trim())}};
  $('#m-ics').onclick=async()=>{shutMenu();try{const r=await Exporter.exportCalendar(cal);download(r.text,'fri-'+today()+'.ics','text/calendar');toast(t('exported',{n:r.count}))}catch(e){toast(e?.code==='FRI_AMBIGUOUS_TIME'&&e.planDate&&e.planTime?t('clockChange',{title:e.planTitle||'',when:when(e.planDate,e.planTime)}):t('fileFail',{why:reason(e)}).trim())}};
  $('#m-restore').onclick=$('#find-backup').onclick=()=>$('#restore-file').click();
  $('#restore-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';shutMenu();if(!f)return;try{if(f.size>2*State.MAX_BYTES)throw Error(t('backupBig'));const r=await Backup.parse(await f.text());askLeave(()=>confirmRestore(r))}catch(x){toast(t('readFail',{why:reason(x)}))}};
  function confirmRestore({state:next,legacy,warnings=[]}){draft=null;keep({plan:null});importer?.destroy();importer=null;
    // The reader explains itself in Vietnamese only. An older backup always carries one warning, about its missing check.
    const shown=cal,shownMode=mode;
    const care=[legacy&&t('backupOld'),warnings.length>(legacy?1:0)&&t('backupPart')].filter(Boolean).join(' ');
    panel.hidden=false;document.body.classList.add('has-panel');panel.innerHTML=`<header><h2 tabindex="-1">${t('restoreH')}</h2></header><p>${t('restoreP',{n:next.tasks.length,m:mode==='sample'?0:cal.tasks.length})}</p>${care?`<p class="err">${care}</p>`:''}<div class="panel-foot"><button class="btn loud" id="r-go"><span>${t('restoreGo')}</span></button><button class="btn quiet" id="r-no"><span>${t('cancel')}</span></button></div>`;render();$('#r-no').focus();
    $('#r-no').onclick=closePanel;$('#r-go').onclick=async()=>{if(busy)return;
      if(mode!==shownMode||!State.same(shown,cal)){confirmRestore({state:next,legacy,warnings});toast(t('conflictStale'));return}
      busy=true;const lost=missing(),old=mode==='sample'?null:cal,back=old&&!lost&&inverse(next,old),bad=await(lost?recover(next):persist(next,saved,!old,true));busy=false;
      if(off.signal.aborted)onChange();
      else if(bad&&(mode!==shownMode||!State.same(shown,cal)))confirmRestore({state:next,legacy,warnings});
      else closePanel();
      toast(bad||[t('restored'),care].filter(Boolean).join(' '),!bad&&back?undoAction(back):null)}}
  const startImport=()=>askLeave(()=>{draft=null;keep({plan:null});ghost=null;panel.hidden=false;document.body.classList.add('has-panel');importer?.destroy();
    importer=mountImport({panel,text:typed.paste,typing:paste=>keep({paste}),existing:()=>mode==='sample'?[]:cal.tasks,history:()=>cal.sourceHistory||[],close:closePanel,lengthName,async add(list,own,missing){const first=[...list].sort((a,b)=>key(a).localeCompare(key(b)))[0];cursor=first.date;if(view==='list')view='week';if(!await addMany(list,t(list.length===1?'saved':'importDone',{n:list.length}),missing))return false;if(own)keep({paste:''});if(!off.signal.aborted){if(!own){importer.destroy();importer=null}closePanel();list.slice(0,10).forEach((p,i)=>setTimeout(()=>splashAt(p.id),i*90))}return true}});render()});
  $('#bring').onclick=startImport;

  // ---- arriving
  onChange=p=>{if(off.signal.aborted||!cal)return;if(drag)drag.late=true;else{refresh(p);nextUp()}};
  const clockTick=setInterval(()=>{if(!drag&&!press&&!document.hidden&&grid)render()},60000);
  let sent=null;if(data?.plan){const {moves,uncertain,text='',...plan}=data.plan;sent={plan:blank({...plan,duration:plan.duration||60}),moves:!!moves,uncertain:!!uncertain,text};waits(sent)}
  load().then(()=>{if(off.signal.aborted)return;if(mode==='sample'){quiet=!typed.plan&&typed.next.length>0;cal=quiet?empty():sample()}render({jump:true});
    if(typed.plan)resume(typed.plan);reread=false;
    if(sent)bring(sent);else if(nextUp());
    else if(captured){const c=captured;captured=null;const p=Capture.analyze(c.text,{typed:!!c.stamp,sourceTimestamp:c.stamp});open(blank({title:(p?.title||c.text).slice(0,160),date:p?.date||cursor,time:p?.time||'09:00',duration:p?.duration||60}),{hint:[p?.requiresNewConfirmation&&t('movesPlan'),!(p?.date&&p.time)&&t('errDate')].filter(Boolean).join(' '),handed:true})}
    else if(typed.paste.trim()&&!draft)startImport()});
  // Nothing here is built for one width, so a resize only needs a new measure.
  return {fluid:true,measure:render,destroy(){off.abort();clearInterval(clockTick);importer?.destroy();onChange=()=>{};pool.calmAfter=Infinity;delete document.body.dataset.view;document.body.classList.remove('has-panel')}};
}
// A plan handed over by the browser extension arrives in the address. It is read
// once, removed from the address and only ever opened as an unsaved draft.
let captured=null;
if(!window.FRI?.file&&location.pathname.startsWith('/app')&&location.hash.startsWith('#fri-capture=')&&location.hash.length<=8000){
  try{const q=new URLSearchParams(location.hash.slice(1)),text=q.get('fri-capture')||'',stamp=q.get('fri-authored')||'',age=Date.now()-Date.parse(stamp);if(text&&text.length<=1200)captured={text:text.trim(),stamp:age>=0&&age<=60000?stamp:''}}catch{}
  history.replaceState(null,'',location.pathname+location.search);
}
