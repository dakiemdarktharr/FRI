import * as T from 'three';
import * as S from './shaders.js';
const {K}=S;
const TALL=15, DECK_H=58, MARGIN=280;
export const COLORS={coral:['#ff8166','#ff9079'],sun:['#ffd24a','#ffdc6d'],teal:['#0f6670','#17727c'],white:['#ffffff','#eefafa'],mint:['#b9efe6','#cbf5ee']};
const spring=(o,k,target,stiff,damp,dt)=>{const v='v'+k;o[v]=(o[v]||0)+((target-o[k])*stiff-(o[v]||0)*damp)*dt;o[k]+=o[v]*dt;return Math.abs(target-o[k])>.05||Math.abs(o[v])>.6};

export class Pool{
  constructor(canvas){
    this.canvas=canvas;this.items=new Map();this.cards=[];this.drops=[];this.decks=[];this.lanes=[];this.time=20;this.slide=0;this.flow=1;this.flowTarget=1;
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;this.paused=this.reduced;this.gl=false;this.quality=1;this.anchor=0;this.ripIndex=0;this.last=0;this.dirty=true;this.calmAfter=Infinity;this.touched=performance.now();
    if(!/[?&]nogl\b/.test(location.search+location.hash))try{this.init();this.gl=true}catch(e){console.info('Pool drawn without WebGL.',e.message)}
    document.documentElement.classList.toggle('gl',this.gl);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.gl=false;document.documentElement.classList.remove('gl')});
    this.tick=this.tick.bind(this);requestAnimationFrame(this.tick);
    addEventListener('scroll',()=>{this.dirty=true},{passive:true});
    document.addEventListener('visibilitychange',()=>{this.last=0;this.dirty=true});
  }
  init(){
    const r=this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,powerPreference:'high-performance',alpha:false});
    r.outputColorSpace=T.LinearSRGBColorSpace;r.toneMapping=T.NoToneMapping;T.ColorManagement.enabled=false;
    this.scene=new T.Scene();this.camera=new T.Camera();this.camera.matrixAutoUpdate=false;
    this.shared={uT:{value:20},uDpr:{value:1}};
    const mat=(vertexShader,fragmentShader,uniforms={},o={})=>new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{...this.shared,...uniforms},...o});this.mat=mat;
    this.rip=Array.from({length:14},()=>new T.Vector4());this.deckU=Array.from({length:6},()=>new T.Vector4());
    const logo=document.createElement('canvas');logo.width=1024;logo.height=512;this.logo=new T.CanvasTexture(logo);
    this.waterU={uSlide:{value:0},uDeepA:{value:1e6},uDeepB:{value:2e6},uBusy:{value:1},uRip:{value:this.rip},uDeck:{value:this.deckU},uHi:{value:new T.Vector4()},uMark:{value:new T.Vector4()},uLogo:{value:this.logo}};
    const flat=new T.PlaneGeometry(1,1);flat.rotateX(-Math.PI/2);this.flat=flat;
    this.water=this.add(new T.Mesh(flat,mat(S.waterVert,S.waterFrag,this.waterU)));this.water.renderOrder=0;
    const box=new T.BoxGeometry(1,1,1);box.translate(.5,.5,.5);this.box=box;
    // One mat shape for every plan: top surface plus a skirt, sized in the shader.
    const g=new T.BufferGeometry(),pos=[],idx=[],nx=22,nz=120;
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const u=i/nx,e=u<.5?.5*Math.pow(u*2,1.8):1-.5*Math.pow((1-u)*2,1.8);pos.push(e-.5,1,j/nz-.5)}
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;idx.push(a,c,b,b,c,d)}
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);this.matGeo=g;
    this.torus=new T.TorusGeometry(1,.42,18,56);this.torus.rotateX(Math.PI/2);
    const bead=new T.CylinderGeometry(4.6,4.6,6.6,12,1);bead.rotateX(Math.PI/2);this.ropeMax=3600;this.tint=new Float32Array(this.ropeMax*3);bead.setAttribute('tint',new T.InstancedBufferAttribute(this.tint,3));
    this.rope=this.add(new T.InstancedMesh(bead,mat(S.ropeVert,S.ropeFrag),this.ropeMax));this.rope.count=0;
    this.dropMesh=this.add(new T.InstancedMesh(new T.SphereGeometry(1,8,6).setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(160*3).fill(1),3)),mat(S.ropeVert,S.ropeFrag),160));this.dropMesh.count=0;
    this.deckMeshes=Array.from({length:6},()=>{const m=this.add(new T.Mesh(box,mat(S.deckVert,S.deckFrag,{uH:{value:DECK_H},uRing:{value:new T.Vector4()}})));m.visible=false;return m});
    this.m4=new T.Matrix4();this.resize();
  }
  add(m){m.frustumCulled=false;this.scene.add(m);return m}
  setLogo(draw){if(!this.gl)return;const c=this.logo.image,x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);draw(x,c.width,c.height);this.logo.needsUpdate=true}
  resize(){
    this.vw=document.documentElement.clientWidth;this.vh=innerHeight;this.dirty=true;
    if(!this.gl)return;const docH=Math.max(this.docH||0,this.vh);this.h=Math.min(docH,this.vh+MARGIN*2);
    const dpr=Math.min(devicePixelRatio||1,innerWidth<720?1.5:2)*this.quality;this.shared.uDpr.value=dpr;
    const size=this.vw+'x'+this.h+'@'+dpr;if(size===this.size)return;this.size=size;
    this.renderer.setPixelRatio(dpr);this.renderer.setSize(this.vw,this.h,false);this.canvas.style.width=this.vw+'px';this.canvas.style.height=this.h+'px';
  }
  // decks and lanes are measured from the page, in page pixels
  layout({decks,lanes,highlight,mark,deep,docH},{jump=false,from=null}={}){
    this.docH=docH;this.resize();
    decks.forEach((d,i)=>{let c=this.decks[i];if(!c||jump||i>0){c=this.decks[i]=from&&i===0?{...from}:{...d}}c.to=d});this.decks.length=decks.length;
    lanes.forEach((l,i)=>{let c=this.lanes[i];if(!c||jump){c=this.lanes[i]={...l}}c.to=l});this.lanes.length=lanes.length;
    this.hi=highlight;this.mark=mark;this.deep=deep;this.ropesDirty=true;this.dirty=true;
    if(!this.gl)this.plainRopes(lanes);
  }
  plainRopes(lanes){document.getElementById('ropes').innerHTML=lanes.map(l=>Array.from({length:l.n+1},(_,i)=>`<i class="${i===l.fri||i===l.fri+1?'fri':''}" style="left:${l.left+(l.right-l.left)/l.n*i-3}px;top:${l.top}px;height:${l.bottom-l.top}px"></i>`).join('')).join('')}
  poke(){this.touched=performance.now();this.dirty=true}
  ripple(x,z,power=1){if(!this.gl||this.paused)return;this.rip[this.ripIndex=(this.ripIndex+1)%14].set(x,z,this.time,power);this.poke()}
  splash(x,z,power=1){
    if(this.reduced)return;this.ripple(x,z,power);if(!this.gl)return;
    for(let i=0;i<22*power&&this.drops.length<150;i++){const a=Math.random()*6.283,s=60+Math.random()*150*power;this.drops.push({x:x+Math.cos(a)*20,z:z+Math.sin(a)*14,y:4,vx:Math.cos(a)*s,vz:Math.sin(a)*s*.7,vy:210+Math.random()*330*power,r:2+Math.random()*4.2})}
  }
  // A floating plan. x,y,w,h is what you see, in page pixels.
  item(id,to,{el=null,color='coral',kind='schedule',done=false,ghost=false,tubes=2,delay=0,from=null,bob=1}={}){
    let it=this.items.get(id);
    if(!it){it={id,x:to.x,y:to.y,w:to.w,h:to.h,alt:from?0:-34,born:performance.now()+delay,phase:Math.random()*6.28,...(from||{})};this.items.set(id,it);
      if(this.gl){it.mesh=this.add(new T.Mesh(this.matGeo,this.mat(S.matVert,S.matFrag,{uSize:{value:new T.Vector2(1,1)},uTall:{value:TALL},uTubes:{value:2},uPillow:{value:0},uPale:{value:0},uGhost:{value:0},uColor:{value:new T.Color()},uColor2:{value:new T.Color()}})));
        it.shade=this.add(new T.Mesh(this.flat,this.mat(S.shadeVert,S.shadeFrag,{uSize:{value:new T.Vector2(1,1)},uA:{value:0},uSoft:{value:9}},{transparent:true,depthWrite:false})));it.shade.renderOrder=1}
      it.fresh=!from;}
    it.leaving=false;it.to=to;it.color=color;it.kind=kind;it.done=done;it.ghost=ghost;it.tubes=tubes;it.bob=bob;if(el)it.el=el;
    if(this.gl){const u=it.mesh.material.uniforms,c=COLORS[color]||COLORS.coral;u.uColor.value.set(c[0]);u.uColor2.value.set(c[1]);u.uTubes.value=tubes;u.uGhost.value=ghost?1:0;
      if(kind==='deadline'&&!it.ring){it.ring=this.add(new T.Mesh(this.torus,this.mat(S.ringVert,S.ringFrag,{uColor:{value:new T.Color('#ff6a4c')},uPale:{value:0},uSolid:{value:0}})))}
      if(kind!=='deadline'&&it.ring){this.scene.remove(it.ring);it.ring=null}}
    if(this.reduced){Object.assign(it,to,{alt:0,vx:0,vy:0,vw:0,vh:0});it.fresh=false}
    this.poke();return it;
  }
  // Large rings and mats that belong to a page, not to the calendar.
  prop(id,o){const it=this.item(id,o.to,o);it.prop=o;return it}
  dive(id,now=false){const it=this.items.get(id);if(!it)return;if(now||this.reduced||!this.gl){this.drop_(it);return}it.leaving=true;this.poke()}
  drop_(it){if(it.mesh){this.scene.remove(it.mesh,it.shade);it.mesh.material.dispose();it.shade.material.dispose();if(it.ring){this.scene.remove(it.ring);it.ring.material.dispose()}}it.el?.remove?.();this.items.delete(it.id)}
  clear(keep=()=>false){for(const it of [...this.items.values()])if(!keep(it.id)){if(it.el){it.el.remove();it.el=null}this.dive(it.id)}for(const c of this.cards)if(!c.sinking)c.sinking=.001}
  // A message that falls out of the sky, lands on the water and later sinks.
  card(texture,{x,z,w,h,rot=0,delay=0,layer=0,onLand,onSunk}){
    if(!this.gl||this.reduced){const c={skip:true,onSunk,x,z,w,h};this.cards.push(c);queueMicrotask(()=>onLand?.(c));return c}
    const mesh=this.add(new T.Mesh(this.flat,this.mat(S.cardVert,S.cardFrag,{uMap:{value:texture},uSink:{value:0}},{side:T.DoubleSide})));mesh.renderOrder=3;
    const shade=this.add(new T.Mesh(this.flat,this.mat(S.shadeVert,S.shadeFrag,{uSize:{value:new T.Vector2(w,h)},uA:{value:0},uSoft:{value:20}},{transparent:true,depthWrite:false})));shade.renderOrder=1;
    const c={mesh,shade,x,z,w,h,rot,y:1500+delay*.2,vy:0,rx:(Math.random()-.5)*2.4,rz:(Math.random()-.5)*2,start:performance.now()+delay,layer,onLand,onSunk,sinking:0,phase:Math.random()*6};mesh.visible=shade.visible=false;this.cards.push(c);this.poke();return c;
  }
  sink(c,delay=0){if(c.skip){this.cards.splice(this.cards.indexOf(c),1);c.onSunk?.();return}c.sinkAt=performance.now()+delay;this.poke()}
  get still(){return this.paused||this.reduced}
  tick(now){
    requestAnimationFrame(this.tick);if(document.hidden)return;
    const dt=Math.min(.033,this.last?(now-this.last)/1000:.016);const gap=now-this.last;this.last=now;
    this.flowTarget=this.still?0:(now-this.touched>this.calmAfter?0:1);this.flow+=(this.flowTarget-this.flow)*Math.min(1,dt*2.2);if(this.flow<.01&&!this.flowTarget)this.flow=0;
    this.time+=dt*(this.still?0:Math.max(this.flow,this.drops.length||this.cards.length?1:0));
    let moving=this.dirty||this.flow>0;
    for(const l of this.lanes)for(const k of ['top','bottom','left','right'])if(this.reduced)l[k]=l.to[k];else if(spring(l,k,l.to[k],150,24,dt))moving=this.ropesDirty=true;
    for(const d of this.decks)for(const k of ['top','bottom','left','right'])if(this.reduced)d[k]=d.to[k];else if(spring(d,k,d.to[k],130,21,dt))moving=true;
    if(this.stepItems(now,dt))moving=true;if(this.stepCards(now,dt))moving=true;if(this.stepDrops(dt))moving=true;
    if(this.gl&&moving){this.draw();this.dirty=false;this.measure(gap)}
  }
  measure(gap){ // step quality down if the first real frames are slow
    if(this.gauged||!this.watch)return;this.samples=(this.samples||[]);if(gap>4&&gap<400)this.samples.push(gap);if(this.samples.length<26)return;
    const s=this.samples.slice(6).sort((a,b)=>a-b),mid=s[s.length>>1];this.samples=[];if(mid>24&&this.quality>.5){this.quality=Math.max(.5,this.quality-.25);this.size='';this.resize()}else this.gauged=true;
  }
  stepItems(now,dt){
    let moving=false;
    for(const it of [...this.items.values()]){
      if(now<it.born){moving=true;this.place(it,0);continue}
      if(it.fresh){it.fresh=false;it.y=it.to.y;it.x=it.to.x;this.ripple(it.x+it.w/2,it.y+it.h/2,.55)}
      const t=it.to;let m=false;
      if(it.held){it.x=t.x;it.y=t.y;it.w=t.w;it.h=t.h;m=true}else for(const k of ['x','y','w','h'])m=spring(it,k,t[k],190,21,dt)||m;
      const rest=it.leaving?-42:it.held?16:0;m=spring(it,'alt',rest,it.leaving?70:it.held?260:120,it.leaving?14:it.held?22:9.5,dt)||m;
      if(it.leaving&&it.alt<-32){this.drop_(it);moving=true;continue}
      moving=moving||m;this.place(it,Math.min(1,Math.max(0,(it.alt+22)/16)));
    }
    return moving;
  }
  place(it,alpha){
    const bob=this.still?0:Math.sin(this.time*1.3+it.phase)*1.5*it.bob*this.flow,alt=it.alt+bob,rise=K*alt;
    if(it.el){const s=it.el.style;s.transform=`translate(${it.x.toFixed(2)}px,${(it.y-rise).toFixed(2)}px)`;s.width=it.w.toFixed(1)+'px';s.height=it.h.toFixed(1)+'px';s.opacity=alpha.toFixed(2)}
    if(!it.mesh)return;const near=it.y+it.h>this.anchor-80&&it.y<this.anchor+this.h+80&&alpha>=0&&it.alt>-33.9;
    it.mesh.visible=near&&it.w>1&&!it.prop?.ringOnly;it.shade.visible=near&&!it.ghost;if(it.ring)it.ring.visible=near;if(!near)return;
    const w=Math.max(1,it.w),h=Math.max(1,it.h),u=it.mesh.material.uniforms,tall=it.prop?.tall??Math.min(TALL,5+h*.15),pillow=h<60?h:42;if(!it.prop){u.uPillow.value=pillow;u.uTubes.value=Math.max(1,Math.round((h-pillow)/25))}else u.uPillow.value=it.prop.pillow||0;u.uSize.value.set(w,h);u.uTall.value=tall;const pale=u.uPale.value+=((it.done?.82:0)-u.uPale.value)*.2;if(Math.abs((it.done?.82:0)-pale)>.01)this.dirty=true;
    const cz=it.y+h/2+K*tall*(it.prop||h>=60?.85:.62);it.mesh.position.set(it.x+w/2,alt,cz);
    if(it.ring){const R=it.prop?.ring??Math.min(15,h*.34);it.ring.scale.setScalar(R);const rx=it.prop?.ringOnly?it.x+w/2:it.x+R*1.42+7;it.ring.position.set(rx,alt+tall+R*.12+(it.prop?.lift||0),it.y+(it.prop?h:pillow)/2+K*(tall+R*.12));it.ring.rotation.set(it.prop?.tiltX||0,it.phase*.2+(it.prop?this.time*.08:0),it.prop?.tiltZ||0);it.ring.material.uniforms.uPale.value=pale}
    const s=it.shade.material.uniforms,lift=Math.max(0,it.alt);if(it.prop?.ringOnly)s.uSize.value.set(it.prop.ring*2.6,it.prop.ring*2.6);else s.uSize.value.set(w,h);s.uA.value=alpha*(it.prop?.ringOnly?.5:.75);s.uSoft.value=7+lift*.5;it.shade.position.set(it.x+w/2+9+lift*.5,.4,it.y+h/2+17+lift*1.1);
  }
  stepCards(now,dt){
    if(!this.cards.length)return false;
    for(const c of [...this.cards]){
      if(c.skip)continue;if(now<c.start)continue;
      if(!c.landed){c.vy-=2300*dt;c.y+=c.vy*dt;c.rx*=1-dt*1.4;c.rz*=1-dt*1.4;if(c.y<=3+c.layer*8){c.y=3+c.layer*8;c.landed=now;c.rx=c.rz=0;this.splash(c.x,c.z,.8);c.onLand?.(c)}}
      else{const a=(now-c.landed)/1000,w=Math.exp(-a*2.2);c.rx=Math.sin(a*9)*.2*w+(this.still?0:Math.sin(this.time*1.2+c.phase)*.035);c.rz=Math.cos(a*8+c.phase)*.2*w+(this.still?0:Math.cos(this.time+c.phase)*.03);
        if(c.sinkAt&&now>c.sinkAt&&!c.sinking){c.sinking=.001;this.ripple(c.x,c.z,.5)}
        if(c.sinking){c.sinking+=dt*1.9;c.mesh.material.uniforms.uSink.value=c.sinking;if(c.sinking>=1){this.scene.remove(c.mesh,c.shade);c.mesh.material.dispose();c.shade.material.dispose();this.cards.splice(this.cards.indexOf(c),1);c.onSunk?.();continue}}}
      c.mesh.visible=c.shade.visible=true;const s=1-c.sinking*.14;c.mesh.scale.set(c.w*s,1,c.h*s);c.mesh.rotation.set(c.rx,c.rot,c.rz,'YXZ');c.mesh.position.set(c.x,c.y,c.z+K*(2+c.layer*8));
      const far=Math.min(1,c.y/900),u=c.shade.material.uniforms;u.uA.value=(1-far)*.8*(1-c.sinking);u.uSoft.value=8+far*70;c.shade.position.set(c.x+8+c.y*.12,.3,c.z+15+c.y*.16);c.shade.rotation.y=c.rot;
    }
    return true;
  }
  stepDrops(dt){
    if(!this.gl)return false;let n=0;
    for(let i=this.drops.length-1;i>=0;i--){const d=this.drops[i];d.vy-=1150*dt;d.x+=d.vx*dt;d.z+=d.vz*dt;d.y+=d.vy*dt;if(d.y<-2){if(Math.random()<.12)this.ripple(d.x,d.z,.16);this.drops.splice(i,1)}}
    for(const d of this.drops)this.dropMesh.setMatrixAt(n++,this.m4.makeScale(d.r,d.r,d.r).setPosition(d.x,d.y,d.z));
    const had=this.dropMesh.count;this.dropMesh.count=n;this.dropMesh.instanceMatrix.needsUpdate=true;return n>0||had>0;
  }
  buildRopes(){
    this.ropesDirty=false;let n=0;const coral=[1,.42,.3],white=[1,1,1],teal=[.09,.44,.49];
    for(const l of this.lanes){const w=(l.right-l.left)/l.to.n;if(l.to.noRope)continue;
      for(let i=0;i<=l.to.n;i++){const x=l.left+w*i,fri=i===l.to.fri||i===l.to.fri+1;const step=8.4;let j=0;
        for(let z=l.top+4;z<l.bottom&&n<this.ropeMax;z+=step,j++){this.rope.setMatrixAt(n,this.m4.makeTranslation(x,2,z));const c=Math.floor(j/4)%2?white:(fri?coral:teal);this.tint.set(c,n*3);n++}}}
    this.rope.count=n;this.rope.instanceMatrix.needsUpdate=true;this.rope.geometry.attributes.tint.needsUpdate=true;
  }
  draw(){
    const max=Math.max(0,(this.docH||this.vh)-this.h);this.anchor=Math.round(Math.min(max,Math.max(0,scrollY-(this.h-this.vh)/2)));this.canvas.style.transform=`translateY(${this.anchor}px)`;
    const W=this.vw,H=this.h,cz=this.anchor+H/2;
    this.camera.projectionMatrix.set(2/W,0,0,-1, 0,2*K/H,-2/H,2*cz/H, 0,-1/4000,0,0, 0,0,0,1);this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.shared.uT.value=this.time;this.waterU.uSlide.value=this.slide;
    this.water.scale.set(W,1,H);this.water.position.set(W/2,0,cz);
    const d=this.deep;this.waterU.uDeepA.value=d?d[0]:1e6;this.waterU.uDeepB.value=d?d[1]:2e6;
    this.deckU.forEach((u,i)=>{const k=this.decks[i];if(k)u.set(k.left,k.top,k.right,k.bottom+K*DECK_H);else u.set(0,0,0,0)});
    this.deckMeshes.forEach((m,i)=>{const k=this.decks[i];m.visible=!!k;if(!k)return;const rg=i===0&&this.items.get('ring');if(rg?.prop?.deck)m.material.uniforms.uRing.value.set(rg.x+rg.w/2+24,rg.y+rg.h/2+34,rg.prop.ring,0);else m.material.uniforms.uRing.value.z=0;m.scale.set(k.right-k.left,DECK_H,k.bottom-k.top);m.position.set(k.left,0,k.top+K*DECK_H)});
    const h=this.hi;h?this.waterU.uHi.value.set(h.left,h.top,h.right,h.bottom):this.waterU.uHi.value.set(0,0,0,0);
    const k=this.mark;k?this.waterU.uMark.value.set(k.x,k.y,k.w,k.h):this.waterU.uMark.value.set(0,0,0,0);
    if(this.ropesDirty)this.buildRopes();
    this.renderer.render(this.scene,this.camera);
  }
}
