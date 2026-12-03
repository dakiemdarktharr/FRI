(()=>{
 'use strict';
 if(window.__friInlineExtension)return;
 const Core=window.FriInlineCapture,host=document.createElement('fri-day-label'),shadow=host.attachShadow({mode:'closed'});
 host.style.cssText='all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none';
 const style=document.createElement('style');style.textContent=`:host{color-scheme:light dark}.label{position:fixed;display:flex;align-items:center;gap:0;background:light-dark(#fff,#1e292e);color:light-dark(#1c3d43,#e5f6f4);border:1px solid light-dark(#b6c9ca,#60767a);border-radius:9px;box-shadow:0 2px 8px #193e4220;pointer-events:auto;font:13px/1.5 system-ui,sans-serif}.label button{border:0;background:transparent;color:inherit;font:inherit;padding:8px 10px;min-height:36px;cursor:pointer;border-radius:8px;display:flex;align-items:center;gap:7px}.label button:focus-visible{outline:3px solid #4386af;outline-offset:2px}.orb{width:18px;height:18px;border-radius:50%;background:linear-gradient(165deg,#173c43 0 42%,#9ac9c9 43% 63%,#e4f5f2 64%)}.line{position:fixed;height:2px;background:light-dark(#357e85,#9cdddc);border-radius:2px;pointer-events:none}@media(pointer:coarse){.label button{min-height:44px}}@media(forced-colors:active){.label{border-color:ButtonText}.line{background:LinkText}}`;
 const layer=document.createElement('div');shadow.append(style,layer);document.documentElement.append(host);
 let timer,item,lastKey='',rectKey='',target=null;const dismissed=new Set();
 const forbidden=el=>!!el?.closest('input[type=password],input[type=email],input[type=tel],[autocomplete*=password],[autocomplete=one-time-code],[data-fri-private],[aria-label*=password i],[aria-label*="mật khẩu" i]');
 function clear(){layer.replaceChildren();item=null;rectKey=''}
 function show(text,rects){
  const proposal=Core.analyze(text);if(!proposal||dismissed.has(Core.key(proposal))||!rects.length){clear();return}
  const a=rects[0];if(a.x<0||a.y<0||a.bottom>innerHeight||a.right>innerWidth){clear();return}
  const geometry=JSON.stringify(rects.map(r=>[r.x,r.y,r.width,r.height]));if(item&&lastKey===Core.key(proposal)&&rectKey===geometry)return;
  clear();item=proposal;lastKey=Core.key(proposal);rectKey=geometry;
  const label=document.createElement('div');label.className='label';label.setAttribute('role','group');label.setAttribute('aria-label','Day');
  const add=document.createElement('button'),orb=document.createElement('span');orb.className='orb';orb.setAttribute('aria-hidden','true');add.append(orb,document.createTextNode(proposal.language==='en'?'Add to Fri':'Thêm vào Fri'));
  add.onclick=()=>{chrome.runtime.sendMessage({type:'fri-review',text:proposal.text});dismissed.add(lastKey);clear()};
  const close=document.createElement('button');close.textContent='×';close.setAttribute('aria-label','Bỏ qua gợi ý');close.onclick=()=>{dismissed.add(lastKey);clear()};label.append(add,close);
  layer.append(label);const b=Core.placement(a,{width:label.offsetWidth,height:label.offsetHeight},{x:0,y:0,width:innerWidth,height:innerHeight});label.style.left=b.x+'px';label.style.top=b.y+'px';
  for(const r of rects){const line=document.createElement('div');line.className='line';line.style.cssText=`left:${r.left}px;top:${r.bottom-1}px;width:${r.width}px`;layer.append(line)}
 }
 function inspect(){
  if(document.hidden||!document.hasFocus()||forbidden(document.activeElement)||/password|mật khẩu|sign.?in|đăng nhập|payment|thanh toán/i.test(document.title)){clear();return}
  // Scan visible text without selecting or typing. One bounded pass per update.
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),candidates=[];let node,count=0;
  while((node=walker.nextNode())&&count++<2500){
   const el=node.parentElement;if(!el||el.closest('script,style,noscript,input,textarea,select,[hidden],[aria-hidden=true],fri-day-label')||forbidden(el))continue;
   const text=node.textContent,trim=text.trim();if(trim.length<5||trim.length>1200)continue;
   const box=el.getBoundingClientRect();if(box.bottom<0||box.top>innerHeight||box.right<0||box.left>innerWidth||!box.width||!box.height)continue;
   const css=getComputedStyle(el);if(css.visibility!=='visible'||Number(css.opacity)===0)continue;
   const p=Core.analyze(trim);if(!p||dismissed.has(Core.key(p)))continue;
   const offset=text.indexOf(trim),range=document.createRange();range.setStart(node,offset+p.span.start);range.setEnd(node,offset+p.span.end);
   const rects=[...range.getClientRects()];if(rects.length)candidates.push({p,rects});
  }
  const chosen=candidates[0];
  if(chosen){show(chosen.p.text,chosen.rects);return}
  clear();
 }
 const schedule=event=>{if(event?.target?.isContentEditable)target=event.target;clearTimeout(timer);timer=setTimeout(inspect,550)};
 const hide=()=>{clear();schedule()};
 const key=event=>{if(event.key==='Escape'){if(item)dismissed.add(lastKey);clear()}};
 const observer=new MutationObserver(schedule);observer.observe(document.body,{subtree:true,childList:true,characterData:true});
 document.addEventListener('input',schedule,true);document.addEventListener('focusin',schedule,true);document.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);window.addEventListener('blur',hide);window.addEventListener('focus',schedule);document.addEventListener('visibilitychange',hide);document.addEventListener('keydown',key);
 const stopMessage=message=>{if(message?.type==='fri-stop')window.__friInlineExtension?.()};chrome.runtime.onMessage.addListener(stopMessage);
 window.__friInlineExtension=()=>{clearTimeout(timer);observer.disconnect();host.remove();document.removeEventListener('input',schedule,true);document.removeEventListener('focusin',schedule,true);document.removeEventListener('scroll',hide,true);window.removeEventListener('resize',hide);window.removeEventListener('blur',hide);window.removeEventListener('focus',schedule);document.removeEventListener('visibilitychange',hide);document.removeEventListener('keydown',key);chrome.runtime.onMessage.removeListener(stopMessage);delete window.__friInlineExtension;chrome.runtime.sendMessage({type:'fri-status',enabled:false})};
 chrome.runtime.sendMessage({type:'fri-status',enabled:true});inspect();
})();
