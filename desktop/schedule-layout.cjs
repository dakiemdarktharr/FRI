'use strict';
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const timePattern=/^(?:[01]?\d|2[0-3]):[0-5]\d$/;
function layoutText(blocks){
 const words=[];for(const b of blocks||[])for(const p of b.paragraphs||[])for(const l of p.lines||[])for(const w of l.words||[]){const text=w.text.trim();if(text){const matches=[...text.matchAll(/\d{4}-\d{2}-\d{2}|(?:[01]?\d|2[0-3]):[0-5]\d/g)];if(matches.length){for(const m of matches)words.push({text:m[0],...w.bbox,x0:w.bbox.x0+(w.bbox.x1-w.bbox.x0)*m.index/text.length,x1:w.bbox.x0+(w.bbox.x1-w.bbox.x0)*(m.index+m[0].length)/text.length,h:w.bbox.y1-w.bbox.y0})}else words.push({text,...w.bbox,h:w.bbox.y1-w.bbox.y0})}}
 const anchors=words.filter(w=>datePattern.test(w.text)),records=[];
 const sameRow=(a,b)=>Math.abs((a.y0+a.y1-b.y0-b.y1)/2)<Math.max(a.h,b.h)*.55;
 for(const a of anchors){
  const peers=anchors.filter(b=>b!==a&&sameRow(a,b)),nextX=Math.min(...peers.filter(b=>b.x0>a.x0).map(b=>b.x0),Infinity),leftX=Math.max(...peers.filter(b=>b.x0<a.x0).map(b=>b.x1),-Infinity);
  let title=words.filter(w=>sameRow(a,w)&&w.x1<a.x0&&w.x0>leftX&&/[A-Za-zÀ-ỹ]/.test(w.text)).sort((x,y)=>x.x0-y.x0).map(w=>w.text).join(' ');
  const inlineTitle=!!title;
  if(!title){const above=words.filter(w=>w.y1<a.y0&&a.y0-w.y1<Math.max(130,a.h*6)&&w.x0>=a.x0-30&&w.x0<Math.min(nextX-30,a.x0+370)&&/[A-Za-zÀ-ỹ]/.test(w.text)&&!timePattern.test(w.text));const nearest=above.sort((x,y)=>y.y1-x.y1)[0];if(nearest)title=above.filter(w=>sameRow(nearest,w)).sort((x,y)=>x.x0-y.x0).map(w=>w.text).join(' ')}
  let times=words.filter(w=>timePattern.test(w.text)&&sameRow(a,w)&&w.x0>a.x1&&w.x0<nextX).sort((x,y)=>x.x0-y.x0);
  if(times.length<2&&!inlineTitle){const below=words.filter(w=>timePattern.test(w.text)&&w.y0>a.y1&&w.y0-a.y1<Math.max(90,a.h*5)&&w.x0>=a.x0-30&&w.x0<Math.min(nextX-20,a.x0+370));const nearest=below.sort((x,y)=>x.y0-y.y0)[0];if(nearest)times=below.filter(w=>sameRow(nearest,w)).sort((x,y)=>x.x0-y.x0)}
  const tail=words.filter(w=>sameRow(a,w)&&w.x0>a.x1&&w.x0<nextX).sort((x,y)=>x.x0-y.x0).map(w=>w.text).join(' '),duration=times.length===1?tail.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|min|phút|hours?|giờ)\b/i)?.[0]:'';
  if(title&&times.length>=1)records.push(title+' '+a.text+' '+times.slice(0,2).map(w=>w.text.padStart(5,'0')).join(' ')+(duration?' '+duration:''));
 }
 return {text:records.join('\n'),dates:anchors.length,records:records.length};
}
// Layout is useful evidence for columns, but it is a lossy view: it omits words
// such as "or", "cancel" and footnotes. Never use it as semantic source text.
function recognitionResult(data){
 const layout=layoutText(data?.blocks),fallback=[],words=[];
 for(const block of data?.blocks||[])for(const paragraph of block.paragraphs||[])for(const line of paragraph.lines||[]){
  const lineIndex=fallback.length;fallback.push((line.words||[]).map(word=>word.text||'').join(' '));
  for(const word of line.words||[]){const confidence=Number.isFinite(word.confidence)&&word.confidence>=0&&word.confidence<=100?word.confidence:null;
   words.push({text:String(word.text||''),confidence,line:lineIndex,bbox:word.bbox&&['x0','x1','y0','y1'].every(key=>Number.isFinite(word.bbox[key]))?{...word.bbox}:null});
  }
 }
 const text=typeof data?.text==='string'?data.text:fallback.join('\n');
 return {text,rawText:text,words,layoutText:layout.text,layout,language:'vie+eng',confidence:data?.confidence,warnings:layout.dates>layout.records?['Một số hàng chưa đọc được. Giữ nguyên văn bản gốc để kiểm tra; không suy từ bố cục.']:[]};
}
if(typeof module==='object')module.exports={layoutText,recognitionResult};else globalThis.FriScheduleLayout={layoutText,recognitionResult};
