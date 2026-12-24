// The pool is drawn in a cabinet projection: one world unit is one CSS pixel of
// the page, x and z lie flat on the page, and height (y) shifts things up by K.
export const K = 0.56;

const noise = /* glsl */`
vec2 hash2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
float hash1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453);}
`;
// Brand signature: light and shade are printed as halftone dots, not gradients.
const halftone = /* glsl */`
float dots(vec2 p,float cell,float amount){
  vec2 q=mat2(.7071,-.7071,.7071,.7071)*p/cell;
  float r=length(fract(q)-.5),radius=sqrt(clamp(amount,0.,1.))*.72,aa=.9/(cell*uDpr);
  return smoothstep(radius+aa,radius-aa,r)*step(.004,amount);
}
`;
export const waterVert = /* glsl */`
varying vec2 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const waterFrag = /* glsl */`
precision highp float;
uniform float uT,uDpr,uSlide,uDeepA,uDeepB,uBusy;
uniform vec4 uRip[14];uniform vec4 uDeck[6];uniform vec4 uHi;uniform vec4 uMark;uniform sampler2D uLogo;
varying vec2 vP;
${noise}${halftone}
float net(vec2 x,float t){
  vec2 n=floor(x),f=fract(x),mg,mr;float md=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),o=hash2(n+g);o=.5+.42*sin(t+6.2831*o);vec2 r=g+o-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
  md=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=mg+vec2(float(i),float(j)),o=hash2(n+g);o=.5+.42*sin(t+6.2831*o);vec2 r=g+o-f;if(dot(mr-r,mr-r)>.0001)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
  return md;
}
void main(){
  vec2 p=vP,q=vec2(vP.x,vP.y+uSlide);
  vec2 g=vec2(sin(q.y*.019+uT*.8)+.6*sin(q.y*.012-q.x*.015+uT*.6),cos(q.x*.017-uT*.7)+.6*cos(q.x*.01+q.y*.014+uT*.5));
  float foam=0.;
  for(int i=0;i<14;i++){vec4 r=uRip[i];if(r.w<=0.)continue;float a=uT-r.z;if(a<0.||a>2.6)continue;
    vec2 d=p-r.xy;float l=length(d)+.001,front=a*170.,e=exp(-a*1.7)*r.w,k=(l-front)/26.;float w=exp(-k*k);
    g+=d/l*sin((l-front)*.16)*w*e*5.;foam+=w*e*smoothstep(1.4,.0,a)*.9;foam+=smoothstep(46.*r.w,0.,l)*smoothstep(.5,.0,a)*r.w;}
  vec2 f=q+g*6.;
  float deep=smoothstep(uDeepA,uDeepB,p.y);
  vec3 base=mix(vec3(.486,.835,.851),vec3(.055,.318,.357),deep);
  // tiled floor
  vec2 t=abs(fract(f/34.)-.5)*34.;float line=smoothstep(1.4,.5,min(17.-t.x,17.-t.y));
  base=mix(base,mix(vec3(.40,.765,.792),vec3(.04,.26,.30),deep),line*.75);
  vec2 cell=floor(f/34.);base*=.985+.03*hash1(cell);
  // the brand mark, laid in small tiles on the floor
  vec2 m=(f-uSlide*vec2(0.,1.)-uMark.xy)/uMark.zw;
  if(uMark.z>1.&&m.x>0.&&m.x<1.&&m.y>0.&&m.y<1.){float q=min(9.,uMark.z/92.);vec2 s=(floor(m*uMark.zw/q)+.5)*q/uMark.zw;float on=step(.5,texture2D(uLogo,vec2(s.x,1.-s.y)).a);vec2 u=abs(fract(m*uMark.zw/q)-.5);float grout=step(max(u.x,u.y),.42);vec3 tile=mix(vec3(.90,.98,.97),vec3(.72,.93,.93),hash1(floor(m*uMark.zw/q)));base=mix(base,tile,on*grout);}
  // the highlighted lane
  vec2 hi=step(uHi.xy,p)*step(p,uHi.zw);base=mix(base,vec3(.68,.93,.93),hi.x*hi.y*.55*(1.-deep));
  // shade in deep troughs, light in the caustic net, both as dots
  float trough=.5+.5*sin(f.x*.011+f.y*.017+uT*.3)*sin(f.y*.009-f.x*.013-uT*.2);
  base=mix(base,mix(vec3(.30,.675,.71),vec3(.03,.22,.26),deep),dots(p+2.7,5.4,trough*trough*.34));
  vec2 warp=vec2(sin(f.y*.03+uT*.5),cos(f.x*.027-uT*.4))*9.;
  float n=net((f+warp)*vec2(1.,1.25)/118.,uT*.55);
  float light=smoothstep(.15,.0,n);light*=light;light*=mix(.95,.55,deep)*uBusy;
  float sh=0.;
  for(int i=0;i<6;i++){vec4 d=uDeck[i];if(d.w<=d.y)continue;vec2 o=p-vec2(0.,34.);float in1=step(d.y,o.y)*step(o.y,d.w)*step(d.x,p.x)*step(p.x,d.z);sh=max(sh,in1);}
  vec3 col=mix(base,mix(vec3(.93,1.,.99),vec3(.45,.83,.85),deep),dots(p,5.4,light*(1.-sh*.7)));
  col=mix(col,vec3(1.),dots(p,5.4,clamp(foam,0.,1.)));
  col=mix(col,col*vec3(.55,.74,.78),sh*.62);
  gl_FragColor=vec4(col,1.);
}`;

export const deckVert = /* glsl */`
varying vec3 vW;varying vec3 vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normal;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const deckFrag = /* glsl */`
precision highp float;uniform float uDpr,uH;uniform vec4 uRing;varying vec3 vW;varying vec3 vN;
${noise}${halftone}
void main(){
  vec3 col=vec3(.965,.99,.985);
  if(vN.y>.5){vec2 p=vec2(vW.x,vW.z-vW.y*${K});vec2 t=abs(fract(p/68.)-.5)*68.;float line=smoothstep(1.3,.4,min(34.-t.x,34.-t.y));col=mix(col,vec3(.87,.94,.94),line);
    if(uRing.z>0.){float d=abs(length((p-uRing.xy)*vec2(1.,1.12))-uRing.z)-uRing.z*.42;float a=(1.-smoothstep(-10.,16.,d))*.62;col=mix(col,vec3(.60,.76,.78),dots(p,5.5,a));}}
  else{float h=uH-vW.y;vec2 c=vec2(vW.x,h)/vec2(11.,11.);float k=hash1(floor(c));vec2 u=abs(fract(c)-.5);
    vec3 a=k<.3?vec3(.055,.36,.40):k<.62?vec3(.16,.55,.60):k<.9?vec3(.42,.78,.80):vec3(1.,.47,.36);
    col=h<11.?vec3(.86,.94,.94):mix(vec3(.80,.92,.92),a,step(max(u.x,u.y),.43));col*=.93;}
  gl_FragColor=vec4(col,1.);
}`;

// Inflatable mat. w and h are the seen size; every tube is about half an hour.
export const matVert = /* glsl */`
uniform vec2 uSize;uniform float uTall,uTubes,uPillow;varying vec2 vL;varying vec3 vW;
float phase(float y){float z=y+uSize.y*.5;return uPillow<1.?z/uSize.y*uTubes:z<uPillow?z/uPillow:1.+(z-uPillow)/max(1.,uSize.y-uPillow)*uTubes;}
float tube(float y){float p=phase(y);return pow(abs(sin(p*3.14159)),uPillow>1.&&p<1.?.22:.5);}
float prof(vec2 l){vec2 a=abs(l);float r=min(13.,min(uSize.x,uSize.y)*.32);vec2 q=max(a-(uSize*.5-r),0.)/r;float e=sqrt(max(0.,1.-min(1.,dot(q,q))));float s=tube(l.y);return e*(.55+.45*s);}
void main(){vec2 l=position.xz*uSize;float s=tube(l.y);l.x*=1.-(1.-s)*5./uSize.x;vL=l;float y=prof(l)*uTall;vec4 w=modelMatrix*vec4(l.x,position.y>0.?y:-6.,l.y,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const lit = /* glsl */`
vec3 ink(vec3 base,vec3 N,vec2 sp){
  vec3 L=normalize(vec3(-.42,.78,-.46)),V=normalize(vec3(0.,1.,${K})),H=normalize(L+V);
  float d=dot(N,L),shade=smoothstep(.62,.05,d);
  vec3 dark=base*vec3(.62,.70,.76);
  vec3 c=mix(base,dark,dots(sp,3.6,shade*.95));
  float s=pow(max(dot(N,H),0.),46.);
  return mix(c,vec3(1.),smoothstep(.32,.62,s)*.85);
}`;
export const matFrag = /* glsl */`
precision highp float;uniform vec2 uSize;uniform float uTall,uTubes,uPillow,uDpr,uPale,uGhost;uniform vec3 uColor,uColor2;varying vec2 vL;varying vec3 vW;
${halftone}${lit}
float phase(float y){float z=y+uSize.y*.5;return uPillow<1.?z/uSize.y*uTubes:z<uPillow?z/uPillow:1.+(z-uPillow)/max(1.,uSize.y-uPillow)*uTubes;}
float tube(float y){float p=phase(y);return pow(abs(sin(p*3.14159)),uPillow>1.&&p<1.?.22:.5);}
float prof(vec2 l){vec2 a=abs(l);float r=min(13.,min(uSize.x,uSize.y)*.32);vec2 q=max(a-(uSize*.5-r),0.)/r;float e=sqrt(max(0.,1.-min(1.,dot(q,q))));float s=tube(l.y);return e*(.55+.45*s);}
void main(){
  float e=.7;float hx=(prof(vL+vec2(e,0.))-prof(vL-vec2(e,0.)))/(2.*e)*uTall,hz=(prof(vL+vec2(0.,e))-prof(vL-vec2(0.,e)))/(2.*e)*uTall;
  vec3 N=normalize(vec3(-hx,1.,-hz));
  float tube=mod(floor(phase(vL.y)),2.);
  vec3 base=mix(uColor,uColor2,tube);base=mix(base,vec3(.90,.965,.965),uPale);
  if(vW.y<-1.)discard;
  if(uGhost>.5&&dots(vW.xz,5.4,.45)<.5)discard;
  gl_FragColor=vec4(ink(base,N,vec2(vW.x,vW.z-vW.y*${K})),1.);
}`;
export const ringVert = /* glsl */`
varying vec3 vN;varying vec3 vO;varying vec3 vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vO=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const ringFrag = /* glsl */`
precision highp float;uniform float uDpr,uPale,uSolid;uniform vec3 uColor;varying vec3 vN;varying vec3 vO;varying vec3 vW;
${halftone}${lit}
void main(){float a=atan(vO.z,vO.x)/6.28318*8.;float on=step(.5,fract(a*.5));vec3 b=mix(mix(vec3(1.),uColor,on),uColor,uSolid);b=mix(b,vec3(.88,.96,.96),uPale);gl_FragColor=vec4(ink(b,normalize(vN),vec2(vW.x,vW.z-vW.y*${K})),1.);}`;
export const ropeVert = /* glsl */`
attribute vec3 tint;uniform float uT;varying vec3 vN;varying vec3 vC;varying vec3 vW;
void main(){vN=normal;vC=tint;vec4 w=instanceMatrix*vec4(position,1.);w.y+=sin(w.z*.02+uT*1.1+w.x*.01)*1.6;w.x+=sin(w.z*.013+uT*.7)*1.3;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const ropeFrag = /* glsl */`
precision highp float;uniform float uDpr;varying vec3 vN;varying vec3 vC;varying vec3 vW;
${halftone}${lit}
void main(){gl_FragColor=vec4(ink(vC,normalize(vN),vec2(vW.x,vW.z-vW.y*${K})),1.);}`;
export const shadeVert = /* glsl */`
uniform vec2 uSize;varying vec2 vL;varying vec2 vP;void main(){vL=position.xz*(uSize+60.);vec4 w=modelMatrix*vec4(vL.x,0.,vL.y,1.);vP=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const shadeFrag = /* glsl */`
precision highp float;uniform vec2 uSize;uniform float uT,uDpr,uA,uSoft;varying vec2 vL;varying vec2 vP;
${halftone}
void main(){vec2 l=vL+vec2(sin(vP.y*.05+uT*1.2),cos(vP.x*.05-uT))*3.;vec2 q=abs(l)-(uSize*.5-10.);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-10.;
  float a=smoothstep(uSoft,-uSoft,d)*uA;gl_FragColor=vec4(.04,.27,.32,max(dots(vP,5.4,a)*.42,a*.22));}`;
export const cardVert = /* glsl */`
varying vec2 vUv;varying vec3 vN;varying vec3 vW;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*vec3(0.,1.,0.));vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;gl_Position.z-=.0002;}`;
export const cardFrag = /* glsl */`
precision highp float;uniform sampler2D uMap;uniform float uSink,uT,uDpr;varying vec2 vUv;varying vec3 vN;varying vec3 vW;
${halftone}
void main(){vec2 u=vUv+vec2(sin(vUv.y*22.+uT*4.),cos(vUv.x*18.-uT*3.))*.018*uSink;vec4 c=texture2D(uMap,u);if(c.a<.4)discard;
  vec3 col=gl_FrontFacing?c.rgb:vec3(.80,.90,.90);col*=.86+.14*abs(vN.y);
  col=mix(col,vec3(.30,.70,.74),smoothstep(0.,.8,uSink));float a=1.-smoothstep(.35,1.,uSink);if(dots(vec2(vW.x,vW.z-vW.y*${K}),5.4,a)<.5)discard;gl_FragColor=vec4(col,1.);}`;
