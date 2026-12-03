(()=>{
 'use strict';
 if(window.__friInlineExtension)return;
 const Core=window.FriInlineCapture,host=document.createElement('fri-day-label'),shadow=host.attachShadow({mode:'closed'});
 host.style.cssText='all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none';
 const style=document.createElement('style');style.textContent=`:host{color-scheme:light dark}.label{position:fixed;display:flex;align-items:center;background:light-dark(#fff,#1e292e);color:light-dark(#1c3d43,#e5f6f4);border:1px solid light-dark(#b6c9ca,#60767a);border-radius:9px;box-shadow:0 2px 8px #193e4220;pointer-events:auto;font:13px/1.5 system-ui,sans-serif}.label button{border:0;background:transparent;color:inherit;font:inherit;padding:8px 10px;min-height:36px;cursor:pointer;border-radius:8px;display:flex;align-items:center;gap:7px}.label button:focus-visible{outline:3px solid #4386af;outline-offset:2px}.orb{width:18px;height:18px;border-radius:50%;background:linear-gradient(165deg,#173c43 0 42%,#9ac9c9 43% 63%,#e4f5f2 64%)}.highlight{position:fixed;background:light-dark(#468e9426,#9cdddc26);border-radius:3px;pointer-events:none}.line{position:fixed;height:2px;background:light-dark(#357e85,#9cdddc);border-radius:2px;pointer-events:none}.label{animation:day-in 140ms ease-out both}.label button:hover{background:light-dark(#f3f6f6,#26363d)}@keyframes day-in{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.label{animation:none}}@media(pointer:coarse){.label button{min-height:44px}}@media(forced-colors:active){.label{border-color:ButtonText}.line{background:LinkText}.highlight{background:transparent}}`;
 const layer=document.createElement('div');shadow.append(style,layer);document.documentElement.append(host);
 let timer,item,record,shownGeometry='',composing=false;const dismissed=new Set();
 const forbidden=el=>!!el?.closest('input[type=password],input[type=email],input[type=tel],[autocomplete*=password],[autocomplete=one-time-code],[autocomplete^=cc-],[data-fri-private],[aria-label*=password i],[aria-label*="mật khẩu" i],[aria-label*=otp i],[aria-label*="verification code" i]');
 function clear(){layer.replaceChildren();item=null;shownGeometry=''}
 function editor(el){
  if(!(el instanceof Element)||forbidden(el))return null;
  if(el.matches('textarea,input:not([type]),input[type=text],input[type=search]'))return el.readOnly||el.disabled?null:el;
  if(!el.isContentEditable)return null;
  while(el.parentElement?.isContentEditable)el=el.parentElement;
  return el;
 }
 // Keep offsets in the original UTF-16 string, including rich-editor line breaks.
 function snapshot(el){
  if(el.matches('input,textarea'))return {text:el.value,caret:el.selectionStart===el.selectionEnd?el.selectionEnd:-1};
  let text='',visited=0,overflow=false;const units=[],points=new Map();
  function visit(node){
   if(text.length>12000||overflow)return;
   if(++visited>10000){overflow=true;return}
   if(node.nodeType===Node.TEXT_NODE){const part=node.data.slice(0,12001-text.length);units.push({node,start:text.length,end:text.length+part.length});text+=part;return}
   if(!(node instanceof Element)||node.matches('[contenteditable=false],[hidden],[aria-hidden=true],script,style'))return;
   if(node.tagName==='BR'){text+='\n';return}
   const block=node!==el&&/^(DIV|P|LI|BLOCKQUOTE|H[1-6])$/.test(node.tagName);
   if(block&&text&&!text.endsWith('\n'))text+='\n';
   const offsets=[text.length];for(const child of node.childNodes){visit(child);offsets.push(text.length);if(text.length>12000||overflow)break}points.set(node,offsets);
   if(block&&!text.endsWith('\n'))text+='\n';
  }
  visit(el);const sel=getSelection();let caret=-1;
  if(sel?.isCollapsed&&el.contains(sel.focusNode)){
   const unit=units.find(u=>u.node===sel.focusNode);caret=unit?unit.start+sel.focusOffset:points.get(sel.focusNode)?.[sel.focusOffset]??-1;
  }
  return {text:overflow?' '.repeat(12001):text,caret,units};
 }
 function baseline(el){const snap=snapshot(el);record=snap.text.length>12000?null:{el,text:snap.text,caret:snap.caret,fresh:Array(snap.text.length).fill(false),change:null,at:0};}
 function schedule(){clearTimeout(timer);timer=setTimeout(inspect,300)}
 function before(event){const el=editor(event.target);if(el&&record?.el!==el)baseline(el)}
 function input(event){
  const el=editor(event.target);clear();if(!el){record=null;return}
  if(!event.isTrusted){baseline(el);return}
  // A dismissal belongs to one draft, never to these words for the session.
  dismissed.clear();
  if(record?.el!==el){baseline(el);return}
  const snap=snapshot(el),change=Core.difference(record.text,snap.text);
  if(snap.text.length>12000){record=null;return}
  const authored=/^(insertText|insertCompositionText|insertLineBreak|insertParagraph)$/.test(event.inputType||'');
  record.fresh.splice(change.start,change.endBefore-change.start,...Array(change.end-change.start).fill(authored));
  Object.assign(record,{text:snap.text,caret:snap.caret,change,at:Date.now()});
  if(!event.isComposing)composing=false;
  if(!event.isComposing&&!composing)schedule();
 }
 function bounds(el,rects){
  let clip={left:0,top:0,right:innerWidth,bottom:innerHeight};
  for(let parent=el;parent;parent=parent.parentElement){
   const css=getComputedStyle(parent),box=parent.getBoundingClientRect();
   if(css.visibility!=='visible'||Number(css.opacity)===0||css.writingMode!=='horizontal-tb')return [];
   if(css.transform!=='none'){const matrix=new DOMMatrix(css.transform);if(matrix.b||matrix.c||el.matches('input,textarea')&&(matrix.a!==1||matrix.d!==1))return []}
   if(el.matches('input,textarea')&&css.zoom&&Number(css.zoom)!==1)return [];
   if(parent===el||/(hidden|clip|auto|scroll)/.test(css.overflowX+css.overflowY))clip={left:Math.max(clip.left,box.left),top:Math.max(clip.top,box.top),right:Math.min(clip.right,box.right),bottom:Math.min(clip.bottom,box.bottom)};
  }
  const valid=rects.filter((r,i)=>r.width>0&&r.height>0&&!rects.slice(0,i).some(p=>Math.abs(p.x-r.x)<.5&&Math.abs(p.y-r.y)<.5&&Math.abs(p.width-r.width)<.5&&Math.abs(p.height-r.height)<.5));
  if(!valid.length||valid.some(r=>r.left<clip.left-1||r.top<clip.top-1||r.right>clip.right+1||r.bottom>clip.bottom+1))return [];
  return valid.every(r=>{const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return hit===el||el.contains(hit)})?valid:[];
 }
 function rectangles(el,snap,span){
  if(snap.units){
   const first=snap.units.find(u=>u.end>span.start),last=snap.units.findLast(u=>u.start<span.end);
   if(!first||!last)return [];
   const range=document.createRange();range.setStart(first.node,Math.max(0,span.start-first.start));range.setEnd(last.node,Math.min(last.node.length,span.end-last.start));
   return bounds(el,[...range.getClientRects()]);
  }
  // Native inputs expose no DOM Range; mirror actual typography and scroll in
  // the isolated shadow tree for measurement only. Never modify the user's text.
  const css=getComputedStyle(el),box=el.getBoundingClientRect(),mirror=document.createElement('div');
  for(const prop of ['boxSizing','width','height','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','borderStyle','paddingTop','paddingRight','paddingBottom','paddingLeft','fontFamily','fontSize','fontWeight','fontStyle','fontStretch','fontVariant','lineHeight','letterSpacing','wordSpacing','textAlign','textIndent','textTransform','direction','tabSize'])mirror.style[prop]=css[prop];
  mirror.style.position='fixed';mirror.style.left=box.left+'px';mirror.style.top=box.top+'px';mirror.style.visibility='hidden';mirror.style.overflow='hidden';mirror.style.whiteSpace=el.tagName==='INPUT'?'pre':'pre-wrap';mirror.style.overflowWrap='break-word';mirror.style.pointerEvents='none';
  const text=document.createTextNode(snap.text);mirror.append(text);shadow.append(mirror);mirror.scrollTop=el.scrollTop;mirror.scrollLeft=el.scrollLeft;
  const range=document.createRange();range.setStart(text,span.start);range.setEnd(text,span.end);let rects=[...range.getClientRects()];
  if(el.tagName==='INPUT'&&rects.length)rects=rects.map(r=>new DOMRect(r.x,box.top+(box.height-r.height)/2,r.width,r.height));
  mirror.remove();return bounds(el,rects);
 }
 function show(proposal,rects){
  const key=Core.key(proposal);if(dismissed.has(key)){clear();return}
  const geometry=JSON.stringify([innerWidth,innerHeight,...rects.map(r=>[r.x,r.y,r.width,r.height])]);
  if(item&&Core.key(item)===key&&shownGeometry===geometry)return;
  clear();item=proposal;shownGeometry=geometry;const label=document.createElement('div');label.className='label';label.setAttribute('role','group');label.setAttribute('aria-label','Day');
  const add=document.createElement('button'),orb=document.createElement('span');orb.className='orb';orb.setAttribute('aria-hidden','true');add.append(orb,document.createTextNode(proposal.language==='en'?'Add to Fri':'Thêm vào Fri'));
  const dismiss=()=>{dismissed.add(key);if(dismissed.size>128)dismissed.delete(dismissed.values().next().value);clear()};
  label.onmousedown=event=>event.preventDefault();
  add.onclick=()=>{chrome.runtime.sendMessage({type:'fri-review',text:proposal.text,sourceTimestamp:proposal.sourceTimestamp});dismiss()};
  const close=document.createElement('button');close.textContent='×';close.setAttribute('aria-label','Bỏ qua gợi ý');close.onclick=dismiss;label.append(add,close);layer.append(label);
  const place=Core.placement(rects[0],{width:label.offsetWidth,height:label.offsetHeight},{x:0,y:0,width:innerWidth,height:innerHeight});label.style.left=place.x+'px';label.style.top=place.y+'px';
  for(const r of rects){const highlight=document.createElement('div');highlight.className='highlight';highlight.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;layer.append(highlight);const line=document.createElement('div');line.className='line';line.style.cssText=`left:${r.left}px;top:${r.bottom-1}px;width:${r.width}px`;layer.append(line)}
 }
 function inspect(){
  if(!record||composing||document.hidden||!document.hasFocus()||(!item&&Date.now()-record.at>30000)||/password|mật khẩu|sign.?in|đăng nhập|payment|thanh toán/i.test(document.title)){clear();return}
  if(document.activeElement===host)return;
  const el=editor(document.activeElement);if(el!==record.el||!el?.isConnected){clear();return}
  const snap=snapshot(el);if(snap.text!==record.text){baseline(el);clear();return}
  let proposal=item&&snap.caret===record.caret?item:Core.analyzeEdit(snap.text,{caret:snap.caret,change:record.change});
  if(!proposal){clear();return}
  const span=proposal.sourceSpan;
  if(record.fresh.slice(span.start,span.end).every(Boolean))proposal=Core.analyzeEdit(snap.text,{caret:snap.caret,change:record.change,sourceTimestamp:new Date(record.at).toISOString()});
  const rects=rectangles(el,snap,span);if(!rects.length){clear();return}show(proposal,rects);
 }
 function focus(event){if(event.target===host)return;clear();const el=editor(event.target);if(el)baseline(el);else record=null}
 function compositionStart(event){if(!event.isTrusted)return;composing=true;clearTimeout(timer);clear()}
 function compositionEnd(event){if(!event.isTrusted)return;composing=false;schedule()}
 function move(){clear();schedule()}
 function blur(){clearTimeout(timer);record=null;composing=false;clear()}
 function key(event){if(event.key==='Escape'){if(item)dismissed.add(Core.key(item));clear()}}
 const events=[['beforeinput',before],['input',input],['focusin',focus],['compositionstart',compositionStart],['compositionend',compositionEnd],['scroll',move],['selectionchange',move],['keydown',key],['visibilitychange',blur]];
 for(const [name,fn]of events)document.addEventListener(name,fn,true);
 window.addEventListener('resize',move);window.addEventListener('blur',blur);
 const stopMessage=message=>{if(message?.type==='fri-stop')window.__friInlineExtension?.()};chrome.runtime.onMessage.addListener(stopMessage);
 // Layout shifts (for example an image loading above a chat editor) may not emit
 // scroll/resize/input. Recheck while visible; an unchanged draft stays actionable.
 const follow=setInterval(()=>{if(item)inspect()},400);
 window.__friInlineExtension=()=>{clearTimeout(timer);clearInterval(follow);host.remove();record=null;for(const [name,fn]of events)document.removeEventListener(name,fn,true);window.removeEventListener('resize',move);window.removeEventListener('blur',blur);chrome.runtime.onMessage.removeListener(stopMessage);delete window.__friInlineExtension;chrome.runtime.sendMessage({type:'fri-status',enabled:false})};
 const active=editor(document.activeElement);if(active)baseline(active);
 chrome.runtime.sendMessage({type:'fri-status',enabled:true});
})();
