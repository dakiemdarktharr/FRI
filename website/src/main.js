import {$,$$,esc,MARK,session} from './util.js';
import {t,state,setLang} from './i18n.js';
import {Pool} from './pool.js';
import {homeHTML,mountHome} from './home.js';
import {pricingHTML,mountPricing} from './pricing.js';
import {appHTML,mountApp} from './calendar.js';

const FILE=__STANDALONE__;
const paths={home:'/',pricing:'/pricing/',app:'/app/'};
const FRI=window.FRI={file:FILE,href:(r,s='')=>FILE?'#/'+r+(s?'/'+s:''):paths[r]+(s?'#'+s:'')};
const pages={home:[homeHTML,mountHome,'titleHome'],pricing:[pricingHTML,mountPricing,'titlePricing'],app:[appHTML,mountApp,'titleApp']};
const read=()=>{
  if(FILE){const [,r='home',s='']=location.hash.split('/');return {route:pages[r]?r:'home',section:s}}
  const r=location.pathname.startsWith('/pricing')?'pricing':location.pathname.startsWith('/app')?'app':'home';return {route:r,section:r==='home'?location.hash.slice(1).replace(/^downloads$/,'download').replace(/[^a-z-]/g,''):''};
};
const root=$('#main'),nav=$('#nav'),pool=new Pool($('#pool'));let page=null,route='',busy=0;
const sections=['messages','deadlines','windows','download'];
document.documentElement.lang=state.lang;document.documentElement.classList.add('js');
if('scrollRestoration' in history)history.scrollRestoration='manual';

function drawNav(){
  const home=route==='home'||route==='';
  nav.innerHTML=`<a class="brand" href="${FRI.href('home')}" data-go="home" aria-label="${t('home')}">${MARK}<span>fri.</span></a>
  <nav class="links" id="links" aria-label="${t('menu')}">${sections.map(s=>`<a href="${FRI.href('home',s)}" data-go="home" data-section="${s}">${t(s)}</a>`).join('')}<a href="${FRI.href('pricing')}" data-go="pricing"${route==='pricing'?' aria-current="page"':''}>${t('pricing')}</a></nav>
  <div class="nav-end"><button class="btn bare" id="still" aria-pressed="${pool.paused}" title="${pool.paused?t('play'):t('pause')}" aria-label="${pool.paused?t('play'):t('pause')}"><svg viewBox="0 0 20 20" aria-hidden="true">${pool.paused?'<path d="M6 3.5v13l11-6.5z"/>':'<path d="M4.5 3.5h4v13h-4zM11.5 3.5h4v13h-4z"/>'}</svg></button><button class="btn bare" id="lang" lang="${state.lang==='vi'?'en':'vi'}"><span>${t('language')}</span></button>${route==='app'?'':`<a class="btn dark" href="${FRI.href('app')}" data-go="app"><span>${t('openCalendar')}</span></a>`}<button class="btn bare burger" id="burger" aria-expanded="false" aria-controls="links"><span>${t('menu')}</span></button></div>`;
  nav.classList.toggle('in-app',route==='app');nav.classList.remove('open');
  $('#still').onclick=()=>{pool.paused=!pool.paused;pool.touched=performance.now();drawNav();mark();$('#still').focus({preventScroll:true})};
  $('#lang').onclick=()=>{setLang(state.lang==='vi'?'en':'vi');const y=scrollY;show(route,{keepScroll:y,instant:true})};
  $('#burger').onclick=()=>{const o=nav.classList.toggle('open');$('#burger').setAttribute('aria-expanded',o)};
}
function mark(){ // show where the visitor is on the long page
  if(route!=='home')return;let on='';for(const s of sections){const e=document.getElementById(s);if(e&&e.getBoundingClientRect().top<innerHeight*.45)on=s}
  $$('#links a[data-section]').forEach(a=>a.dataset.section===on?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));
}
const toSection=(s,smooth)=>{const e=document.getElementById(s);if(e)scrollTo({top:Math.max(0,e.getBoundingClientRect().top+scrollY-64),behavior:smooth&&!pool.reduced?'smooth':'auto'})};
async function show(next,{section='',data=null,keepScroll=null,instant=false,focus=false}={}){
  target=next;const id=++busy,first=!route,deck=pool.decks[0],oldY=scrollY;
  if(!first&&!instant&&!pool.reduced){root.classList.add('leave');pool.clear(k=>k==='ring'&&next==='home');await new Promise(r=>setTimeout(r,190));if(id!==busy)return}
  page?.destroy();if(!first)pool.clear(k=>false);for(const it of [...pool.items.values()])if(instant)pool.dive(it.id,true);
  for(const c of [...pool.cards])if(instant&&c.mesh){pool.scene.remove(c.mesh,c.shade);pool.cards.splice(pool.cards.indexOf(c),1)}
  const from=deck&&!instant?{top:deck.top-oldY,bottom:Math.max(70,deck.bottom-oldY),left:0,right:deck.right}:null;
  route=next;document.body.dataset.route=next;const [html,mount,title]=pages[next];document.title=t(title);$('.skip').textContent=t('skip');drawNav();
  root.innerHTML=html()+'<div id="floats"></div>';root.classList.remove('leave');if(!first&&!instant){root.classList.add('enter');setTimeout(()=>root.classList.remove('enter'),700)}
  const to=keepScroll??0;scrollTo(0,to);if(!instant)pool.slide+=oldY-scrollY;
  page=mount({pool,root,go,data,t,toast});page.measure({jump:true,from});if(section)toSection(section,false);mark();
  if(focus){const h=$('h1',root);h?.focus({preventScroll:true})}
}
let target=''; // the page on its way in counts as the one that is open
export function go(next,data=null,section=''){
  const same=next===target;if(!same){history.replaceState({y:scrollY},'');history.pushState({y:0},'',FRI.href(next,section));show(next,{section,data,focus:true})}
  else{if(section){history.replaceState({y:scrollY},'',FRI.href(next,section));toSection(section,true)}else scrollTo({top:0,behavior:pool.reduced?'auto':'smooth'})}
}
document.addEventListener('click',e=>{const a=e.target.closest('a[data-go]');if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;e.preventDefault();nav.classList.remove('open');go(a.dataset.go,null,a.dataset.section||'')});
addEventListener('popstate',e=>{const {route:r,section}=read();if(r===target){section?toSection(section,true):scrollTo(0,e.state?.y||0);return}show(r,{section:e.state?.y?'':section,keepScroll:e.state?.y||0})});
addEventListener('scroll',()=>{mark();clearTimeout(scrollT);scrollT=setTimeout(()=>history.replaceState({y:scrollY},''),200)},{passive:true});let scrollT=0;
let toastTimer;export function toast(text,action){const e=$('#toast');clearTimeout(toastTimer);e.innerHTML=`<span>${esc(text)}</span>${action?`<button class="btn"><span>${esc(action.label)}</span></button>`:''}`;e.hidden=false;if(action)$('button',e).onclick=()=>{e.hidden=true;action.run()};toastTimer=setTimeout(()=>{e.hidden=true},action?7000:4200)}
// The water answers the pointer.
let last=[0,0],lastAt=0;addEventListener('pointermove',e=>{const now=performance.now(),x=e.clientX,y=e.clientY+scrollY,d=Math.hypot(x-last[0],y-last[1]);pool.poke();if(d>34&&now-lastAt>70){last=[x,y];lastAt=now;pool.ripple(x,y,Math.min(.34,.08+d/900))}},{passive:true});
addEventListener('pointerdown',e=>{if(e.target.closest('.water')||e.target===document.body)pool.splash(e.clientX,e.clientY+scrollY,.45)},{passive:true});
let rt,width=innerWidth;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{const f=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight),w=innerWidth!==width;width=innerWidth;pool.size='';pool.resize();if(w&&!page?.fluid)show(route,{instant:true,keepScroll:0}).then(()=>scrollTo(0,f*(document.documentElement.scrollHeight-innerHeight)));else page?.measure({jump:true})},140)});

// Anything that changes the page's height moves the pool with it.
// Measuring can change the height again, so it waits for the next frame instead of running inside the observer.
let tall=0,due=0;const heightWatch=new ResizeObserver(()=>{due||=requestAnimationFrame(()=>{due=0;const h=root.offsetHeight;if(Math.abs(h-tall)>1&&page&&!root.classList.contains('leave'))page.measure({jump:true});tall=root.offsetHeight})});

async function boot(){
  const loader=$('#loader'),start=performance.now(),seen=session.get('fri-seen'),wait=seen||pool.reduced?0:2000;
  const open=()=>{if(!loader.isConnected||loader.classList.contains('gone'))return;loader.classList.add('gone');$('#site').inert=false;session.set('fri-seen','1');setTimeout(()=>loader.remove(),700);pool.watch=true};
  $('#site').inert=true;setTimeout(open,4000);
  try{await Promise.race([Promise.all(['800 40px Unbounded','400 16px BeVietnamPro','600 16px BeVietnamPro','700 16px BeVietnamPro'].map(f=>document.fonts.load(f,'aẾ'))),new Promise(r=>setTimeout(r,1500))])}catch{}
  pool.setLogo((x,w,h)=>{x.fillStyle='#fff';x.font='800 400px Unbounded';x.textAlign='center';x.fillText('fri.',w/2,h*.79,w-30)});
  const r=read();try{await show(r.route,{section:r.section})}catch(e){console.error(e);open();throw e}
  heightWatch.observe(root); // only now: the fonts can arrive during a resize notice, and the first page must not be drawn inside one
  await new Promise(r=>setTimeout(r,Math.max(0,wait-(performance.now()-start))));open();
}
boot();
