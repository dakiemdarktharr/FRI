import * as T from 'three';
// The brand's notification storm, drawn once per message onto small sheets.
const cache=new Map();
export function cardTexture(kind,{from='',text=''}){
  const key=kind+from+text;if(cache.has(key))return cache.get(key);
  const c=document.createElement('canvas'),x=c.getContext('2d'),W=500,H=kind==='note'?220:256;c.width=W*1.5;c.height=H*1.5;x.scale(1.5,1.5);
  const font=(s,w=600)=>x.font=`${w} ${s}px BeVietnamPro, sans-serif`,box=(a,b,w,h,r,f)=>{x.fillStyle=f;x.beginPath();x.roundRect(a,b,w,h,r);x.fill()};
  const wrap=(s,a,b,max,lh)=>{let line='';for(const word of s.split(' ')){if(x.measureText(line+word).width>max&&line){x.fillText(line.trim(),a,b);b+=lh;line=''}line+=word+' '}x.fillText(line.trim(),a,b)};
  const ink='#103a42';
  if(kind==='chat'){box(0,0,W,H,34,'#12545d');font(24);x.fillStyle='#a9e3e4';x.fillText(from,34,50);box(28,74,W-56,H-106,26,'#e9fbfa');x.fillStyle=ink;font(34);wrap(text,54,128,W-110,42)}
  else if(kind==='mail'){box(0,0,W,H,10,'#ffffff');box(0,0,W,12,[10,10,0,0],'#437d83');font(24);x.fillStyle='#43666c';x.fillText(from,34,64);x.fillStyle=ink;font(35,700);wrap(text,34,122,W-70,44);}
  else if(kind==='xp'){box(0,0,W,H,[14,14,4,4],'#1450d8');font(25,700);x.fillStyle='#fff';x.fillText(from,24,40);box(W-52,13,36,34,6,'#e2512f');x.strokeStyle='#fff';x.lineWidth=4;x.beginPath();x.moveTo(W-42,23);x.lineTo(W-26,38);x.moveTo(W-26,23);x.lineTo(W-42,38);x.stroke();box(6,58,W-12,H-64,2,'#ece9d8');x.fillStyle=ink;font(33);wrap(text,30,116,W-70,42);}
  else if(kind==='voice'){box(0,0,W,H,40,'#ffd24a');x.fillStyle=ink;font(26);x.fillText(from,38,54);x.beginPath();x.arc(72,130,34,0,7);x.fill();x.fillStyle='#ffd24a';x.beginPath();x.moveTo(62,112);x.lineTo(62,148);x.lineTo(92,130);x.fill();x.fillStyle=ink;for(let i=0;i<28;i++){const h=10+Math.abs(Math.sin(i*2.3)*Math.cos(i*.44))*56;box(126+i*12,130-h/2,6,h,3,ink)}font(30);x.fillText(text,38,218)}
  else if(kind==='push'){box(0,0,W,H,36,'#0d2f37');font(24);x.fillStyle='#8fc3c8';x.fillText(from,36,58);x.fillStyle='#fff';font(36,700);wrap(text,36,120,W-72,44)}
  else{box(0,0,W,H,8,'#fffdf4');x.strokeStyle='#bfe3e3';x.lineWidth=2;for(let y=62;y<H;y+=46){x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke()}x.fillStyle=ink;font(36);wrap(text,30,54,W-56,46)}
  const tex=new T.CanvasTexture(c);tex.anisotropy=4;tex.colorSpace=T.NoColorSpace;cache.set(key,tex);return tex;
}
