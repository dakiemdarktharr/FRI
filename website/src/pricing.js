import {$,$$,esc} from './util.js';
import {t} from './i18n.js';
import {footerHTML} from './home.js';
export function pricingHTML(){
  return `<section class="deck" id="price-deck" aria-labelledby="h1"><div class="wrap"><h1 id="h1" class="mid" tabindex="-1">${t('priceH')}</h1></div></section>
  <div class="water" id="price-water"><div class="wrap mats"><article class="offer" id="offer-free"><h2>${t('free')}</h2><p class="price">$0</p><a class="btn dark" href="${window.FRI.href('app')}" data-go="app"><span>${t('openFree')}</span></a><ul>${t('freeList').map(x=>`<li>${esc(x)}</li>`).join('')}</ul></article>
  <article class="offer" id="offer-prem"><h2>${t('premium')}</h2><p class="price">₫50,000 <small>${t('perMonth')}</small></p><p class="soon">${t('soon')}</p><ul>${t('premList').map(x=>`<li>${esc(x)}</li>`).join('')}</ul></article></div></div><div class="deck" id="price-note"><p class="wrap">${t('openai')}</p></div>${footerHTML()}`;
}
export function mountPricing({pool,root}){
  function measure(opts){
    const vw=document.documentElement.clientWidth,box=e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top+scrollY,w:r.width,h:r.height}},d=box($('#price-deck')),w=box($('#price-water')),foot=$('#mark-space').getBoundingClientRect(),f=box($('#foot')),mw=Math.min(vw*.86,980),ribs=e=>({to:box($(e)),pillow:$(e+' ul').offsetTop-$(e).offsetTop,tubes:4}),deck=e=>{const b=box(e);return {left:0,right:vw,top:b.y,bottom:b.y+b.h}};
    // Free is blown up and ready to lie on. Premium still has to be inflated.
    pool.prop('free',{...ribs('#offer-free'),color:'sun',tall:34,bob:0});pool.prop('prem',{...ribs('#offer-prem'),color:'mint',tall:5,bob:0,delay:120});
    pool.layout({decks:$$('.deck',root).map(deck),lanes:[{top:w.y+20,bottom:w.y+w.h,left:vw/2-Math.min(vw/2-10,680),right:vw/2+Math.min(vw/2-10,680),n:vw<760?1:2,fri:-1}],docH:document.documentElement.scrollHeight,deep:[f.y-200,f.y+300],mark:{x:(vw-mw)/2,y:foot.top+scrollY,w:mw,h:mw/2}},opts);
  }
  return {measure,destroy(){}};
}
