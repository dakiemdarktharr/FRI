'use strict';
// The Apple/Android recognizer proposes possible invitations. This native
// boundary preserves their source and independently gates calendar intent.
const base=require('./ui/meeting-agent.js'),Intent=require('./ui/source-intent.cjs');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const key=row=>row.side+'|'+row.text;
const shape=value=>value&&Object.fromEntries(Object.entries(value).filter(([name])=>name!=='origin'));
class MeetingFrames{
 constructor(){this.detector=new base.MeetingFrames();this.previous=null;this.lastBoundary=null}
 reset(){this.previous=null;this.detector.reset();this.lastBoundary=null}
 handleDraft(){this.detector.handleDraft()}
 annotate(result,evidence,row,now,dateEvidence=evidence){
  const intent=Intent.classify(evidence),sourceTimestamp=typeof row?.sourceTimestamp==='string'&&Number.isFinite(Date.parse(row.sourceTimestamp))?row.sourceTimestamp:'';
  this.lastBoundary={...intent,sourceEvidence:evidence,sourceTimestamp,observedAt:new Date(now).toISOString()};
  if(intent.operation!=='create')return null;
  const parsed=Intent.extract(dateEvidence,{sourceTimestamp}),date=parsed?.date||null;
  // OCR observation time is not the message's authored timestamp. Relative
  // days and DD/MM without a year stay blank until the user supplies a date.
  return {...result,date,...this.lastBoundary,fieldEvidence:parsed?.fieldEvidence||{},clarification:parsed?.clarification||''};
 }
 draft(text,now=Date.now()){
  const before=this.detector.lastDraft,proposal=this.detector.draft(text,now),result=proposal?this.annotate(proposal,text,null,now):null;if(!result)this.detector.lastDraft=before;return result;
 }
 observe(rows,now=Date.now(),includeSentInvites=false){
  const lines=rows.filter(row=>row&&typeof row.text==='string'&&row.text.length<=480&&['own','other','unknown'].includes(row.side)&&row.text.trim()).slice(-24),previous=this.previous;
  this.previous=lines.map(key);const recent=new Map(this.detector.recent),result=this.detector.observe(rows,now,includeSentInvites);if(!result||!previous)return null;
  const reject=()=>{this.detector.recent=recent;return null};
  let overlap=0,end=0;
  for(let count=Math.min(previous.length,lines.length);count>0&&!overlap;count--)for(let start=0;start+count<=lines.length;start++){if(previous.slice(-count).every((value,index)=>value===key(lines[start+index]))){overlap=count;end=start+count;break}}
  if(!overlap&&previous.length)return reject();
  for(let index=lines.length-1;index>=end;index--){
   const row=lines[index],before=lines[index-1],paired=before&&before.side!=='unknown'&&before.side!==row.side;
   const recognized=base.recognize(row.text,paired?before.text:'',now),invitation=includeSentInvites&&row.side==='own'?base.proposeDraft(row.text,now):null;
   if(!equal(shape(recognized),shape(result))&&!equal(shape(invitation),shape(result)))continue;
   // Only later messages can supersede this proposal. An earlier question
   // followed by an explicit acceptance is a legitimate conversation.
   for(const later of lines.slice(index+1)){const intent=Intent.classify(later.text);if(intent.operation!=='create'){this.lastBoundary={...intent,sourceEvidence:later.text,sourceTimestamp:later.sourceTimestamp||'',observedAt:new Date(now).toISOString()};return reject()}}
   const own=base.details(row.text,now,true),needsContext=!(own.title&&own.date&&(own.time||own.timeHint));
   const evidence=needsContext&&paired?before.text+'\n'+row.text:row.text;
   const dateSource=own.date?row:paired?before:row;
   const annotated=this.annotate(result,evidence,dateSource,now,dateSource.text);return annotated||reject();
  }
  return reject();
 }
}
module.exports={MeetingFrames};
