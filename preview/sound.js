/* Shared by the calendar and desktop widgets. Lazy, local and disposable. */
(() => {
  if(window.FriSound)return;
  let enabled=true,unlocked=false,context=null,idle=null,hoverTimer=null,hoverTarget=null;
  let lastClick=-Infinity,lastHover=-Infinity,lastNotice=-Infinity,lastKey=-Infinity,lastMessage='';
  const active=new Set(),buffers=new Map();
  function stop(){clearTimeout(hoverTimer);hoverTarget=null;for(const s of active){try{s.stop()}catch{}}active.clear()}
  function release(){stop();clearTimeout(idle);const previous=context;context=null;buffers.clear();if(previous)void previous.close().catch(()=>{})}
  function unlock(event){if(!event.isTrusted)return;unlocked=true;if(event.type==='keydown')lastKey=performance.now()}
  function play(name,{message=''}={}){
    if(!enabled||!unlocked||document.hidden||!window.FriSoundPalette?.cues[name])return false;
    const now=performance.now();
    if(name==='hover'&&(now-lastHover<250||now-lastClick<300))return false;
    if(name==='click'&&now-lastClick<70)return false;
    if(name==='notification'&&(now-lastNotice<1600||(message&&message===lastMessage&&now-lastNotice<8000)))return false;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;
      if(!context||context.state==='closed'){context=new Audio({latencyHint:'interactive'});buffers.clear()}
      const current=context;
      if(current.state!=='running')void current.resume().catch(()=>{});
      if(!buffers.has(name)){const pcm=window.FriSoundPalette.samples(name,current.sampleRate),b=current.createBuffer(1,pcm.length,current.sampleRate);b.copyToChannel(pcm,0);buffers.set(name,b)}
      if(name!=='hover')stop();
      if(active.size>=2)return false;
      const source=current.createBufferSource();source.buffer=buffers.get(name);source.connect(current.destination);active.add(source);
      source.onended=()=>{active.delete(source);source.disconnect()};source.start();
      if(name==='click')lastClick=now;if(name==='hover')lastHover=now;if(name==='notification'){lastNotice=now;lastMessage=message}
      clearTimeout(idle);idle=setTimeout(release,15000);
      window.dispatchEvent(new CustomEvent('fri:sound',{detail:{cue:name}}));return true;
    }catch{return false}
  }
  const control=target=>target instanceof Element?target.closest('button,a[href],summary,[role="button"],[role="menuitem"],[role="option"],input[type="checkbox"],input[type="radio"]'):null;
  const usable=el=>el&&!el.matches(':disabled,[aria-disabled="true"],[data-sound="off"]')&&!el.closest('[inert],[aria-hidden="true"]');
  document.addEventListener('pointerdown',unlock,true);
  document.addEventListener('keydown',unlock,true);
  document.addEventListener('pointerover',event=>{
    if(window.FRI_SOUND_MANUAL)return;
    const el=control(event.target);if(!event.isTrusted||event.pointerType!=='mouse'||!usable(el)||el.contains(event.relatedTarget)||el===hoverTarget)return;
    clearTimeout(hoverTimer);hoverTarget=el;hoverTimer=setTimeout(()=>{if(usable(el)&&el.isConnected&&el.matches(':hover'))play('hover')},110);
  },true);
  document.addEventListener('pointerout',event=>{if(hoverTarget?.contains(event.target)&&!hoverTarget.contains(event.relatedTarget)){clearTimeout(hoverTimer);hoverTarget=null}},true);
  document.addEventListener('click',event=>{
    if(window.FRI_SOUND_MANUAL)return;
    const el=control(event.target);if(!usable(el)||el.id==='sound-setting')return;
    if(event.isTrusted||performance.now()-lastKey<100)play('click');
  },true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()});
  window.addEventListener('pagehide',release);
  window.FriSound=Object.freeze({play,setEnabled(value){enabled=value!==false;if(!enabled)release()},get enabled(){return enabled}});
})();
