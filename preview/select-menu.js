// Styled choice menus retain a real select for form values and assistive technology.
(()=>{
 let select=null,popup=null,active=0,word='',wordTimer;
 function close(restore=false){if(!popup)return;popup.remove();popup=null;select?.setAttribute('aria-expanded','false');select?.removeAttribute('aria-activedescendant');select?.removeAttribute('aria-controls');word='';if(restore)select?.focus();select=null}
 function highlight(){const options=[...popup.querySelectorAll('[role=option]')];options.forEach((b,i)=>{b.classList.toggle('highlighted',i===active);if(i===active){select.setAttribute('aria-activedescendant',b.id);b.scrollIntoView({block:'nearest'})}})}
 function choose(index){const el=select;if(!el||el.options[index].disabled)return;el.selectedIndex=index;close(true);el.dispatchEvent(new Event('change',{bubbles:true}))}
 function open(el){if(el.disabled)return;if(select===el&&popup){close(true);return}close();select=el;active=Math.max(0,el.selectedIndex);popup=document.createElement('div');popup.className='choice-menu';popup.id='fri-choice-menu';popup.setAttribute('role','listbox');popup.setAttribute('popover','manual');popup.setAttribute('aria-label',el.getAttribute('aria-label')||el.labels?.[0]?.querySelector('span')?.textContent||'Choose an option');
  [...el.options].forEach((o,i)=>{const b=document.createElement('button');b.type='button';b.tabIndex=-1;b.id='fri-choice-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected',String(o.selected));b.disabled=o.disabled;b.innerHTML='<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>';b.firstChild.textContent=o.text;b.onpointerdown=e=>e.preventDefault();b.onclick=()=>choose(i);b.onpointermove=()=>{if(!o.disabled){active=i;highlight()}};popup.append(b)});
  (el.closest('dialog')||document.body).append(popup);popup.showPopover();const r=el.getBoundingClientRect(),width=Math.max(190,Math.min(r.width,innerWidth-24)),height=Math.min(popup.scrollHeight,300,innerHeight-24);popup.style.cssText=`width:${width}px;max-height:${height}px;left:${Math.max(12,Math.min(r.left,innerWidth-width-12))}px;top:${r.bottom+height+8<innerHeight?r.bottom+6:Math.max(12,r.top-height-6)}px`;el.setAttribute('aria-expanded','true');el.setAttribute('aria-controls',popup.id);el.focus();highlight();
 }
 document.addEventListener('pointerdown',e=>{if(e.target instanceof HTMLSelectElement&&!e.target.multiple){e.preventDefault();open(e.target)}else if(popup&&!popup.contains(e.target))close()});
 document.addEventListener('mousedown',e=>{if(e.target instanceof HTMLSelectElement&&!e.target.multiple)e.preventDefault()});
 document.addEventListener('change',e=>{if(e.target===select)close()});
 document.addEventListener('keydown',e=>{const el=e.target;if(!(el instanceof HTMLSelectElement)||el.multiple)return;
  if(e.key==='Tab'){close();return}if(e.key==='Escape'&&popup){e.preventDefault();e.stopPropagation();close(true);return}
  if(['ArrowDown','ArrowUp','Home','End','Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();if(!popup){open(el);return}if(e.key==='Enter'||e.key===' '){choose(active);return}const enabled=[...el.options].map((o,i)=>o.disabled?-1:i).filter(i=>i>=0);if(!enabled.length)return;const direction=e.key==='ArrowUp'?-1:1,position=enabled.indexOf(active);active=e.key==='Home'?enabled[0]:e.key==='End'?enabled.at(-1):enabled[Math.max(0,Math.min(enabled.length-1,position+direction))];highlight()}
  else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(!popup)open(el);clearTimeout(wordTimer);word+=e.key.toLowerCase();const i=[...el.options].findIndex(o=>!o.disabled&&o.text.toLowerCase().startsWith(word));if(i>=0){active=i;highlight()}wordTimer=setTimeout(()=>word='',700)}
 },true);
 document.addEventListener('close',()=>close(),true);window.addEventListener('resize',()=>close());document.addEventListener('scroll',e=>{if(popup&&!popup.contains(e.target))close()},true);
})();
