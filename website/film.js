(() => {
  'use strict';
  const film=document.querySelector('#brand-film'),sound=document.querySelector('#film-sound');
  const motion=document.querySelector('#motion-access'),home=document.querySelector('#home-page');
  let visible=false,loading=false,starting=false,blocked=false;
  const allowed=()=>visible&&!document.hidden&&!home.hidden&&!document.querySelector('#site').inert&&motion.getAttribute('aria-pressed')!=='true';
  function load(){
    if(loading)return;
    loading=true;film.src=innerWidth<=700?film.dataset.srcMobile:film.dataset.src;film.load();
  }
  function updateSound(){
    const enabled=!film.muted;
    sound.setAttribute('aria-pressed',String(enabled));
    sound.setAttribute('aria-label',enabled?'Mute film sound':'Turn on film sound');
    sound.querySelector('span').textContent=enabled?'Sound on':'Sound off';
  }
  function sync(){
    if(!allowed()){film.pause();return}
    if(starting||blocked||!film.paused)return;
    load();starting=true;
    film.play().then(()=>{if(!allowed())film.pause()}).catch(error=>{
      if(error.name!=='AbortError'){
        blocked=true;
        document.querySelector('#film-status').textContent='Playback is paused by your browser. Use the sound button to start the film.';
      }
    }).finally(()=>{starting=false;if(allowed()&&film.paused&&!blocked)requestAnimationFrame(sync)});
  }
  new IntersectionObserver(entries=>{for(const entry of entries){visible=entry.isIntersecting&&entry.intersectionRatio>=.35;if(!visible)blocked=false}sync()},{threshold:[0,.35]}).observe(film);
  const preload=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){load();preload.disconnect()}},{rootMargin:'400px'});preload.observe(film);
  sound.addEventListener('click',()=>{
    blocked=false;document.querySelector('#film-status').textContent='';
    film.muted=!film.muted;
    if(!film.muted&&document.querySelector('#demo-sound').getAttribute('aria-pressed')==='true')document.querySelector('#demo-sound').click();
    updateSound();sync();
  });
  film.addEventListener('volumechange',updateSound);
  film.addEventListener('error',()=>{document.querySelector('#film-status').textContent='The film could not load. Please refresh to try again.'});
  document.addEventListener('visibilitychange',sync);
  new MutationObserver(sync).observe(motion,{attributes:true,attributeFilter:['aria-pressed']});
  new MutationObserver(sync).observe(home,{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(sync).observe(document.querySelector('#site'),{attributes:true,attributeFilter:['inert']});
  updateSound();
})();
