import {$,$$,esc,iso,date,shift,monday,mins,hhmm,clamp} from './util.js';
import {t,state,dayShort,when,clock} from './i18n.js';
import {Capture,Import} from './engine.js';
import {cardTexture} from './messages.js';

const FROM=8,TO=20,RELEASES='https://github.com/dakiemdarktharr/FRI/releases/download/';
export const downloads={
  win:RELEASES+'v0.13.2-day-preview/FRI-0.13.2-win-x64.exe',
  mac:RELEASES+'v0.13.1-day-preview/FRI-0.13.1-mac-universal-local.zip',
  and:RELEASES+'v0.9.1/FRI-0.5.0-android-arm64.apk'};
const small=()=>innerWidth<760,hourH=()=>small()?44:48;
// A week on a wide screen, four days around the busy one on a phone.
const daysFor=(focus,n)=>{if(n===7){const m=monday(focus);return Array.from({length:7},(_,i)=>shift(m,i))}const start=n===5?monday(focus):shift(focus,-1);return Array.from({length:n},(_,i)=>shift(start,i))};
const isFri=d=>date(d).getDay()===5;

export function homeHTML(){
  const water=(id,h=(TO-FROM)*hourH()+40)=>`<div class="water" id="${id}" style="height:${h}px"></div>`;
  return `<section class="deck hero" id="home" aria-labelledby="h1"><div class="wrap"><h1 id="h1" tabindex="-1">${esc(t('h1'))}</h1>
    <form class="composer" id="drop-form" autocomplete="off"><label class="sr" for="drop-text">${t('typePlan')}</label><input id="drop-text" maxlength="300" value="${esc(t('example'))}"><button class="btn loud" type="submit"><span>${t('drop')}</span></button></form>
    <div class="answer" id="answer" aria-live="polite"></div></div><div class="days" id="hero-days" aria-hidden="true"></div></section>
  ${water('hero-water')}
  <section class="deck" id="messages" aria-labelledby="h-storm"><div class="wrap split"><h2 id="h-storm">${t('storm')}</h2><button class="btn loud" id="make-room"><span>${t('makeRoom')}</span></button><p class="sr" id="storm-status" aria-live="polite"></p></div><div class="days" id="storm-days" aria-hidden="true"></div></section>
  ${water('storm-water')}
  <section class="deck" id="deadlines" aria-labelledby="h-due"><div class="wrap"><h2 id="h-due">${t('due')}</h2>
    <div class="planner"><div class="field range"><label for="effort">${t('hoursWork')}</label><input id="effort" type="range" min="1" max="12" value="5"><b id="effort-n"></b></div>
    <fieldset class="seg"><legend>${t('startBefore')}</legend>${[1,2,3,4].map(n=>`<label><input type="radio" name="lead" value="${n}" ${n===3?'checked':''}><span>${n===1?t('dayBefore'):t('daysBefore',{n})}</span></label>`).join('')}</fieldset><p class="verdict" id="verdict" aria-live="polite"></p></div></div><div class="days" id="due-days" aria-hidden="true"></div></section>
  ${water('due-water')}
  <section class="deck" id="windows" aria-labelledby="h-spot"><div class="wrap"><h2 id="h-spot">${t('spot')}</h2></div><div class="days" id="spot-days" aria-hidden="true"></div></section>
  <div class="water" id="spot-water" style="height:${small()?760:620}px"><div class="wrap"><div class="chat"><div class="chat-bar">${t('chatWith')}</div><div class="chat-body"><p class="them">${t('chatThem')}</p><div class="chat-write"><div class="mirror" id="mirror" aria-hidden="true"></div><textarea id="chat-text" aria-label="${t('chatLabel')}" rows="3" maxlength="300" spellcheck="false">${esc(t('chatText'))}</textarea></div><div class="chip-row"><button class="btn loud chip" id="chip"><span>${t('addToFri')}</span></button><span id="chip-note" aria-live="polite"></span></div></div></div></div></div>
  <section class="deck" id="download" aria-labelledby="h-get"><div class="wrap split top"><h2 id="h-get">${t('getFri')}</h2><ul class="gets" id="gets"></ul></div></section>
  ${footerHTML()}`;
}
export const footerHTML=()=>`<footer><div class="water foot" id="foot"><div class="mark-space" id="mark-space" role="img" aria-label="fri."></div></div><div class="deck shore"><div class="wrap foot-row"><p>${t('brandLine')}</p><nav aria-label="${t('footerNav')}"><a href="${window.FRI.href('app')}" data-go="app">${t('openCalendar')}</a><a href="${window.FRI.href('pricing')}" data-go="pricing">${t('pricing')}</a><a href="https://github.com/dakiemdarktharr/FRI" target="_blank" rel="noopener">${t('source')}</a></nav></div></div></footer>`;

const label=(title,time)=>`<b>${esc(title)}</b><i>${esc(time)}</i>`;

let words=''; // what was typed stays when the page is drawn in the other language
export function mountHome({pool,root,go,announce}){
  const off=new AbortController(),sig={signal:off.signal},items=$('#floats');
  let week=null,mine=null,sorted=false,rained=false,rainAt=0,cards=[];
  const n=()=>small()?4:7;
  const today=iso(new Date());
  const parse=text=>Capture.analyze(text,{typed:true});
  const example=parse(t('example'));let focus=example?.date||today;
  const friday=(()=>{let d=today;while(!isFri(d))d=shift(d,1);return d})();
  // ---- shared geometry: a lane region under a deck
  const wrapBox=()=>{const side=small()?14:Math.max(76,(document.documentElement.clientWidth-1288)/2);return {left:side,right:document.documentElement.clientWidth-(small()?14:side)}};
  const region=(id,days,box=wrapBox())=>{const el=$(id),r=el.getBoundingClientRect(),top=r.top+scrollY,w=(box.right-box.left)/days.length;return {id,top,bottom:r.bottom+scrollY,...box,days,n:days.length,fri:days.findIndex(isFri),w}};
  const spotBox=()=>{const b=wrapBox();return small()?b:{left:b.left+(b.right-b.left)*3/7,right:b.right}};
  let regions={};
  const slot=(r,day,time,dur)=>{const i=r.days.indexOf(day);if(i<0)return null;const pad=small()?4:7,h=Math.max(small()?40:44,dur/60*hourH()-4),hour=clamp(mins(time)/60,FROM,TO)-FROM;
    // On a phone the chat window fills the top of its pool, so that week is drawn shorter below it.
    const under=r.id==='#spot-water'&&small(),y=under?r.bottom-r.top-320+hour*22:52+hour*hourH();
    return {x:r.left+i*r.w+pad,y:r.top+y,w:r.w-pad*2,h}};
  function put(id,r,p,o={}){
    const to=slot(r,p.date,p.time,p.duration||45);if(!to){pool.dive(id);return}
    let it=pool.items.get(id),el=it?.el;if(!el){el=document.createElement('div');items.append(el)}
    el.className='plan c-'+(p.color||'white')+(p.kind==='deadline'?' due':'')+(o.mine?' mine':'');el.innerHTML=label(p.title,clock(p.time));
    if(p.kind==='deadline')to.h=Math.max(48,to.h);
    pool.item(id,to,{el,color:p.color||'white',kind:p.kind,...o});
  }
  function dayRow(id,r){const el=$(id);if(!el)return;el.style.left=r.left+'px';el.style.width=(r.right-r.left)+'px';el.innerHTML=r.days.map(d=>`<span class="${isFri(d)?'fri':''}">${dayShort(date(d))} <b>${date(d).getDate()}</b></span>`).join('')}
  function hours(id,r){const host=$(id);$$('.hours',host).forEach(e=>e.remove());if(small())return;const el=document.createElement('div');el.className='hours';el.setAttribute('aria-hidden','true');for(let h=FROM;h<TO;h+=2)el.insertAdjacentHTML('beforeend',`<span style="top:${52+(h-FROM)*hourH()}px;left:${r.left-66}px">${clock(hhmm(h*60))}</span>`);host.append(el)}
  // ---- 1. drop a plan
  const base=()=>{const m=monday(focus),d=i=>shift(m,i);return [
    {id:'b1',title:t('lecture'),date:d(0),time:'09:00',duration:120},{id:'b2',title:t('lab'),date:d(0),time:'14:00',duration:90,color:'teal'},{id:'b3',title:t('team'),date:d(1),time:'10:00',duration:90,color:'coral'},
    {id:'b4',title:t('lecture'),date:d(2),time:'09:00',duration:120},{id:'b5',title:t('gym'),date:d(2),time:'15:00',duration:60,color:'sun'},{id:'b6',title:t('draft'),date:d(3),time:'12:30',duration:120,color:'coral'},
    {id:'b7',title:t('report'),date:d(4),time:'17:00',kind:'deadline'},{id:'b9',title:t('seminar'),date:d(4),time:'10:00',duration:90,color:'teal'},{id:'b8',title:t('brunch'),date:d(5),time:'11:00',duration:90,color:'sun'}]};
  function hero(){
    const days=daysFor(focus,n()),r=regions.hero=region('#hero-water',days);dayRow('#hero-days',r);hours('#hero-water',r);const key=days.join();
    const list=base();if(week&&week!==key)for(const p of list)pool.dive('hero-'+p.id);
    const clash=p=>mine&&p.date===mine.date&&mins(p.time)<mins(mine.time)+60&&mins(mine.time)<mins(p.time)+(p.duration||45);
    list.forEach((p,i)=>{if(clash(p))pool.dive('hero-'+p.id);else put('hero-'+p.id,r,p,{delay:week===key?0:120+i*45})});week=key;
    if(mine)put('mine',r,mine,{mine:true});
  }
  if(words)$('#drop-text').value=words;
  const input=$('#drop-text'),answer=$('#answer'),form=$('#drop-form');
  input.addEventListener('input',()=>{words=input.value},sig);
  input.addEventListener('focus',()=>{if(input.value===t('example'))input.select()},sig);
  form.addEventListener('submit',e=>{e.preventDefault();const text=input.value.trim();let p=parse(text);
    if(!p&&text.length>2){const guess=parse(text+' '+(state.lang==='vi'?'hôm nay 09:00':'today at 9:00'));if(guess)p={...guess,date:'',time:''}}
    if(!p){answer.innerHTML=`<p class="err">${t('needPlan')}</p>`;input.focus();return}ask({title:p.title[0].toUpperCase()+p.title.slice(1),date:p.date,time:p.time,duration:p.duration,color:'coral',text,moves:p.requiresNewConfirmation,uncertain:p.ambiguous})},sig);
  function ask(p){
    if(!p.date){const days=daysFor(today,7).map((_,i)=>shift(today,i));choices(t('pickDay'),days.map(d=>[d,dayShort(date(d))+' '+date(d).getDate()]),d=>ask({...p,date:d}));return}
    if(!p.time){choices(t('pickTime'),['09:00','12:00','15:00','18:00'].map(v=>[v,clock(v)]),v=>ask({...p,time:v}));return}
    answer.innerHTML='';throwIn(p)}
  function choices(q,list,pick){answer.innerHTML=`<fieldset><legend>${q}</legend>${list.map(([v,l])=>`<button type="button" class="btn quiet" data-v="${v}"><span>${l}</span></button>`).join('')}</fieldset>`;$$('button',answer).forEach(b=>b.onclick=()=>pick(b.dataset.v));$('button',answer).focus({preventScroll:true})}
  function throwIn(p){
    pool.dive('mine',true);mine=null;focus=p.date;form.classList.add('sent');hero();
    const r=regions.hero,to=slot(r,p.date,p.time,60),btn=$('.btn',form);btn.disabled=true;
    const cx=to.x+to.w/2,cz=to.y+to.h/2;
    pool.card(cardTexture('note',{text:p.text}),{x:cx,z:cz,w:Math.max(150,to.w*1.1),h:84,rot:(Math.random()-.5)*.5,delay:80,onLand(c){pool.sink(c,260);setTimeout(()=>{if(off.signal.aborted)return;mine=p;hero();pool.splash(cx,cz,.7);
      answer.innerHTML=`<p>${esc(t('landed',{title:p.title,when:when(p.date,p.time)}))}</p><button type="button" class="btn dark" id="keep"><span>${t('keep')}</span></button><button type="button" class="btn quiet" id="another"><span>${t('another')}</span></button>`;
      $('#keep').onclick=()=>{words='';go('app',{plan:{title:p.title,date:p.date,time:p.time,duration:p.duration,moves:p.moves,uncertain:p.uncertain,text:p.text}})};$('#another').onclick=()=>{words='';answer.innerHTML='';form.classList.remove('sent');input.value='';input.focus()};btn.disabled=false;form.classList.remove('sent')},pool.reduced||!pool.gl?0:620)}});
    if(innerHeight<760||small())$('#hero-water').scrollIntoView({block:'end',behavior:pool.reduced?'auto':'smooth'});
  }
  // ---- 2. the storm of messages, then a tidy week
  const stormPlans=()=>{const m=monday(friday),d=i=>shift(m,i),v=state.lang==='vi';return [
    {k:'chat',from:'Linh',text:v?'Cà phê thứ sáu 3 giờ nhé?':'coffee friday 3?',p:{title:v?'Cà phê với Linh':'Coffee with Linh',date:d(4),time:'15:00',duration:60,color:'sun'}},
    {k:'mail',from:v?'Phòng đào tạo':'Course office',text:v?'Báo cáo nộp thứ sáu, 17:00':'Report due Friday, 17:00',p:{title:t('report'),date:d(4),time:'17:30',kind:'deadline'}},
    {k:'mail',from:v?'Thời khóa biểu':'Timetable',text:v?'Học thiết kế, thứ hai 9:00–11:00':'Design lecture, Mon 9:00–11:00',p:{title:t('lecture'),date:d(0),time:'09:00',duration:120}},
    {k:'voice',from:v?'Bố':'Dad',text:v?'Ăn trưa chủ nhật':'Lunch on Sunday',p:{title:v?'Ăn trưa với bố':'Lunch with Dad',date:d(6),time:'12:00',duration:90,color:'sun'}},
    {k:'chat',from:'Minh',text:v?'Gym thứ năm 6 giờ tối, đi không':'gym thursday 6 pm, you in',p:{title:t('gym'),date:d(3),time:'18:00',duration:60,color:'coral'}},
    {k:'xp',from:v?'Nhắc hẹn':'Reminder',text:v?'Khám răng, thứ tư 10:30':'Dentist, Wednesday 10:30',p:{title:v?'Khám răng':'Dentist',date:d(2),time:'10:30',duration:60,color:'teal'}},
    {k:'mail',from:v?'Nhóm dự án':'Project group',text:v?'Họp dời sang thứ ba 14:00':'Meeting moved to Tue 14:00',p:{title:t('team'),date:d(1),time:'14:00',duration:120,color:'coral'}},
    {k:'chat',from:'Hà',text:v?'Xem phim thứ bảy 4 giờ chiều!':'movie saturday 4 pm!',p:{title:v?'Xem phim':'Movie',date:d(5),time:'16:00',duration:120,color:'teal'}},
    {k:'push',from:v?'Cửa hàng':'Shop',text:v?'Giảm 40%, chỉ hôm nay':'40% off, today only'},{k:'xp',from:v?'Hộp thư':'Inbox',text:v?'Nhắc lại chuyện hôm trước':'Just bumping this up'}]};
  const button=$('#make-room');
  function stormLayout(){const r=regions.storm=region('#storm-water',daysFor(small()?shift(friday,0):friday,n()));dayRow('#storm-days',r);hours('#storm-water',r)}
  function rain(){
    if(rained)return;rained=true;rainAt=performance.now();const r=regions.storm,W=r.right-r.left,H=r.bottom-r.top,list=stormPlans(),cols=small()?2:4;
    if(pool.reduced||!pool.gl){tidy();return}
    list.concat(small()?[]:list.slice(0,4)).forEach((m,i)=>{const w=small()?168:250,h=small()?92:128,c=i%cols,row=Math.floor(i/cols),rows=small()?5:3.4;
      const x=r.left+W*(c+.5)/cols+Math.sin(i*7.3)*W*.05,z=r.top+90+(H-170)*(row+.4)/rows+Math.cos(i*5.1)*26;
      const card=pool.card(cardTexture(m.k,m),{x,z,w,h,rot:Math.sin(i*3.7)*.42,delay:i*95,layer:i});card.m=i<list.length?m:null;cards.push(card)});
  }
  function tidy(){
    if(sorted)return;sorted=true;const r=regions.storm,list=stormPlans();button.firstElementChild.textContent=t('again');button.classList.replace('loud','quiet');
    const wait=pool.reduced||!pool.gl?0:Math.max(0,rainAt+1900-performance.now());
    const batch=cards;cards=[];batch.forEach((c,i)=>pool.sink(c,wait+i*45));
    list.filter(m=>m.p).forEach((m,i)=>setTimeout(()=>{if(!off.signal.aborted&&sorted)put('storm-'+i,regions.storm,m.p)},wait?wait+430+i*75:0));$('#storm-status').textContent=t('sorted');
  }
  button.addEventListener('click',()=>{if(!rained)rain();if(!sorted){tidy();return}
    stormPlans().filter(m=>m.p).forEach((_,i)=>pool.dive('storm-'+i));button.firstElementChild.textContent=t('makeRoom');button.classList.replace('quiet','loud');sorted=false;rained=false;stay=true;rain()},sig);
  let stay=false;
  // ---- 3. work fitted around classes by the real planner
  const effort=$('#effort');
  function plan(){
    const dueDays=daysFor(shift(friday,small()?-2:0),small()?4:5),r=regions.due=region('#due-water',dueDays);dayRow('#due-days',r);hours('#due-water',r);
    const m=monday(friday),d=i=>shift(m,i),fixed=[{id:'f1',title:t('statistics'),date:d(0),time:'09:00',duration:120},{id:'f2',title:t('lecture'),date:d(1),time:'10:00',duration:120},{id:'f3',title:t('lab'),date:d(1),time:'14:00',duration:120},{id:'f4',title:t('seminar'),date:d(2),time:'13:00',duration:180},{id:'f5',title:t('statistics'),date:d(3),time:'09:00',duration:180},{id:'f6',title:t('team'),date:d(3),time:'15:00',duration:90},{id:'f7',title:t('lecture'),date:d(4),time:'09:00',duration:120}];
    const hoursWanted=+effort.value,lead=+$('input[name=lead]:checked').value,at=+date(m)-4*36e5;
    const run=h=>Import.plan([{title:'Essay',kind:'task',operation:'create',dueDate:friday,dueTime:'17:00',effortMinutes:h*60,leadDays:lead}],fixed,{now:at,workStart:540,workEnd:1080,sessionMinutes:120});
    let h=hoursWanted,res=run(h);while(res.issues.length&&h>1)res=run(--h);
    fixed.forEach(p=>put('due-'+p.id,r,p));put('due-end',r,{title:t('essay'),date:friday,time:'17:00',kind:'deadline'});
    const blocks=res.tasks.filter(b=>b.kind!=='deadline');for(let i=0;i<14;i++){const b=blocks[i];if(b)put('due-w'+i,r,{title:t('workN',{n:i+1}),date:b.date,time:b.time,duration:b.duration,color:'coral'});else pool.dive('due-w'+i)}
    $('#effort-n').textContent=t('hoursShort',{n:hoursWanted});effort.style.setProperty('--p',(hoursWanted-1)/11);const v=$('#verdict');v.textContent=h<hoursWanted?t('tight',{a:h,h:hoursWanted}):t('fits',{h});v.classList.toggle('err',h<hoursWanted);
  }
  effort.addEventListener('input',plan,sig);$$('input[name=lead]').forEach(e=>e.addEventListener('change',plan,sig));
  // ---- 4. spotting a plan inside a message
  const chat=$('#chat-text'),chip=$('#chip'),mirror=$('#mirror'),note=$('#chip-note');let seen=null,chatAdded='';
  function spot(){
    const text=chat.value;seen=Capture.analyzeEdit(text,{caret:text.length,change:{start:0,end:text.length},typed:true})||Capture.analyze(text,{typed:true});
    mirror.innerHTML=seen?.sourceSpan?esc(text.slice(0,seen.sourceSpan.start))+'<mark>'+esc(text.slice(seen.sourceSpan.start,seen.sourceSpan.end))+'</mark>'+esc(text.slice(seen.sourceSpan.end)):seen?'<mark>'+esc(text)+'</mark>':esc(text);
    const ready=!!(seen&&seen.date&&seen.time);chip.hidden=!ready||chatAdded===text;note.textContent=chatAdded===text&&text?t('added'):ready?'':t('noPlan');
  }
  function spotLayout(){const target=pool.spotPlan?.date||seen?.date||friday,days=daysFor(small()?target:shift(target,-1),4);regions.spot=region('#spot-water',days,spotBox());dayRow('#spot-days',regions.spot);if(pool.spotPlan)put('spot',regions.spot,pool.spotPlan,{mine:true})}
  chat.addEventListener('input',()=>{spot()},sig);
  chip.addEventListener('click',()=>{const p={title:seen.title[0].toUpperCase()+seen.title.slice(1),date:seen.date,time:seen.time,duration:Math.max(60,seen.duration),color:'coral'};chatAdded=chat.value;pool.dive('spot',true);pool.spotPlan=p;spotLayout();layout();const it=pool.items.get('spot');if(it)pool.splash(it.to.x+it.to.w/2,it.to.y+it.to.h/2,.8);spot()},sig);
  // ---- 5. downloads, this computer first
  const os=/Android/i.test(navigator.userAgent)?'and':/iPhone|iPad|iPod/i.test(navigator.platform)||/Mac/i.test(navigator.platform)&&navigator.maxTouchPoints>1?'web':/Mac/i.test(navigator.platform)?'mac':/Linux/i.test(navigator.platform)?'web':'win';
  $('#gets').innerHTML=['win','mac','and','web'].sort((a,b)=>(b===os)-(a===os)).map((k,i)=>`<li><strong>${t(k+'Name')}</strong><span>${t(k+'Meta')}</span><a class="btn ${i?'quiet':'loud'}" ${k==='web'?`href="${window.FRI.href('app')}" data-go="app"`:`href="${downloads[k]}"`}><span>${k==='web'?t('openCalendar'):t('download')}</span><span class="sr"> ${t(k+'Name')}</span></a></li>`).join('');

  function layout(opts){
    const vw=document.documentElement.clientWidth,decks=$$('.deck',root).map(e=>{const r=e.getBoundingClientRect();return {left:0,right:vw,top:r.top+scrollY,bottom:r.bottom+scrollY}});
    const foot=$('#mark-space').getBoundingClientRect(),footTop=$('#foot').getBoundingClientRect().top+scrollY,docH=document.documentElement.scrollHeight,mw=Math.min(vw*.86,980);
    const lanes=Object.values(regions).map(r=>({top:r.top+20,bottom:r.bottom,left:r.left,right:r.right,n:r.n,fri:r.fri}));
    const h=regions.hero,i=h.fri;
    pool.layout({decks,lanes,docH,deep:[footTop-900,footTop+260],mark:{x:(vw-mw)/2,y:foot.top+scrollY,w:mw,h:mw/2},highlight:null},opts);
    const ring=84;if(vw<1100||innerHeight<600)pool.dive('ring',true);else pool.prop('ring',{to:{x:vw-Math.max(110,(vw-1288)/2+150),y:decks[0].bottom-112,w:2,h:2},ringOnly:true,deck:true,ring,kind:'deadline',lift:130,tiltX:.34,tiltZ:-.2,tall:15,from:{alt:30}});
  }
  function measure(opts){hero();stormLayout();if(sorted)stormPlans().filter(m=>m.p).forEach((m,i)=>put('storm-'+i,regions.storm,m.p));plan();spot();spotLayout();layout(opts)}
  const seenStorm=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting&&e.intersectionRatio>.28)rain()},{threshold:[.28,.5]});seenStorm.observe($('#storm-water'));
  addEventListener('scroll',()=>{if(rained&&!sorted&&!stay&&performance.now()-rainAt>1500){const r=$('#storm-water').getBoundingClientRect();if(r.top<innerHeight*.12)tidy()}
    if(!rained&&$('#storm-water').getBoundingClientRect().bottom<0){rained=true;tidy()}},{passive:true,signal:off.signal});
  return {measure,destroy(){off.abort();seenStorm.disconnect();cards=[];pool.spotPlan=null}};
}
