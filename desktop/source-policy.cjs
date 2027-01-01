'use strict';
// Navigate only observed read-only calendar views; never guess URLs or submit forms.
function isCalendarView(input) {
 try {
  const u=new URL(input),p=u.pathname;
  if([...u.searchParams.keys()].some(k=>!['id','view','time','course','courseid','lang','week','month','year','semester','term','page'].includes(k.toLowerCase())))return false;
  return /^\/(calendar\/view|course\/view|mod\/assign\/view)\.php$/i.test(p)||/^\/(?:home\/)?(?:schedules?|timetable|class-schedule|exam-schedule|exams?|assignments?|calendar)(?:\/[\w-]+)?\/?$/i.test(p);
 }catch{return false}
}
function relatedLinks(page){
 const origin=new URL(page.url).origin;
 return (page.links||[]).filter(link=>{try{const u=new URL(link.url);if(u.origin!==origin||u.username||u.password||!isCalendarView(u.href))return false;
  const dates=link.title.match(/\d{2}\/\d{2}\/\d{4}/g);if(u.pathname==='/course/view.php'&&dates?.length>=2){const[d,m,y]=dates.at(-1).split('/');if(new Date(+y,+m-1,+d,23,59)<new Date())return false}return true;
 }catch{return false}}).sort((a,b)=>Number(/assign|calendar|schedule|exam/i.test(b.url))-Number(/assign|calendar|schedule|exam/i.test(a.url)));
}
function readPage(){
 const visible=e=>!!(e.offsetWidth||e.offsetHeight||e.getClientRects().length);
 const password=[...document.querySelectorAll('input[type=password]')].some(visible);
 const success=/đăng nhập thành công|signed in successfully|login successful/i.test(document.body.innerText);
 const auth=/\/(login|signin|auth)(\/|\.|$)/i.test(location.pathname);
 if(password||auth&&!success)return {state:'sign-in',text:'',url:location.href};
 if(success&&/đang chuyển|redirect|chuyển sang/i.test(document.body.innerText))return {state:'redirecting',text:'',url:location.href};
 const clone=(document.querySelector('[role=main],#region-main,main')||document.body).cloneNode(true);
 clone.querySelectorAll('script,style,noscript,input,textarea,select,[hidden],[aria-hidden=true],.d-none,nav,header,footer').forEach(e=>e.remove());
 // Detached innerText loses row boundaries. Preserve cells/blocks for local parsing.
 clone.querySelectorAll('tr').forEach(row=>{
  if(row.cells.length)row.textContent='\n'+Array.from(row.cells,c=>c.textContent.replace(/\s+/g,' ').trim()).join('\t');
 });
 clone.querySelectorAll('tr,p,li,h1,h2,h3,h4,article,section,div,br').forEach(e=>e.append('\n'));
 const text=(clone.textContent||'').replace(/ +/g,' ').replace(/\n\s*\n/g,'\n').trim().slice(0,60000);
 const container=document.createElement('div'),pre=document.createElement('pre');pre.textContent=text;container.append(pre);
 let size=0;for(const el of document.querySelectorAll('script[type="application/ld+json"]')){size+=el.textContent.length;if(size>60000)break;const s=document.createElement('script');s.type='application/ld+json';s.textContent=el.textContent;container.append(s)}
 const links=[...document.querySelectorAll('a[href]')].filter(visible).map(a=>({title:(a.innerText||a.getAttribute('aria-label')||'').trim().slice(0,120),url:a.href})).filter(a=>a.title&&/^https:/.test(a.url)).filter(a=>{try{const u=new URL(a.url);return u.origin===location.origin&&!/logout|delete|enrol|unenrol|submit/i.test(u.pathname)}catch{return false}}).filter((a,i,all)=>all.findIndex(b=>b.url===a.url)===i).slice(0,120);
 return {state:'ready',text,html:'<html><body>'+container.innerHTML+'</body></html>',url:location.href,title:document.title,links};
}
module.exports={relatedLinks,isCalendarView,READ_PAGE:'('+readPage.toString()+')()'};
