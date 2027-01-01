const {test}=require('node:test'),assert=require('node:assert/strict');
const I=require('./inbox.cjs'),F=require('./import-plan.cjs'),Intent=require('./source-intent.cjs');
const {recognitionResult}=require('../desktop/schedule-layout.cjs');
const now=Date.parse('2031-02-01T08:00:00+07:00');
const parse=text=>I.parse(text,'notice.png',{sourceTimestamp:'2031-02-01T08:00:00+07:00'}).rows;
const plan=text=>I.prepare([{id:'new-image',rows:parse(text)}],[],{now});
function blocks(lines){return [{paragraphs:[{lines:lines.map((text,index)=>({words:text.split(' ').map((word,i)=>({text:word,bbox:{x0:i*100,x1:i*100+word.length*8,y0:index*30,y1:index*30+18}}))}))}]}]}

test('raw OCR alternatives and footer survive layout extraction without invented duration commitment',()=>{
 const text='Buổi tư vấn 2031-02-04 08:30 hoặc 15:00, chưa rõ giờ nào';
 const result=recognitionResult({text,blocks:blocks([text]),confidence:88});
 assert.equal(result.text,text);assert.equal(result.rawText,text);assert.notEqual(result.layoutText,text);
 assert.equal(parse(result.text)[0].operation,'unknown');assert.equal(plan(result.text).tasks.length,0);
});
test('old quote and explicit no-new-event footer are kept in the same logical notice',()=>{
 const text='Tin nhắn cũ được trích lại: “Buổi tư vấn 2031-02-04 08:30 40 min”\nĐây không phải lịch mới.';
 const result=recognitionResult({text,blocks:blocks(text.split('\n'))});assert.equal(result.text,text);
 const rows=parse(result.text);assert.equal(rows.length,1);assert.equal(rows[0].operation,'ignore');assert.ok(rows[0].evidence.includes('không phải lịch mới'));assert.equal(plan(result.text).tasks.length,0);
});
for(const text of ['Buổi tư vấn 2031-02-04 08:30 hay 15:00 40 min','Consultation 2031-02-04 08:30 or 15:00 for 40 min','Buổi tư vấn 2031-02-04 08:30 40 min\nChưa xác nhận lịch.','Tin nhắn cũ: Buổi tư vấn 2031-02-04 08:30 40 min'])test('semantic uncertainty cannot become auto-create: '+text,()=>{assert.equal(parse(text)[0].operation,'unknown');assert.equal(plan(text).tasks.length,0)});

test('multiline title/date/time form one sourced record, with no invented values',()=>{
 const text='Họp đội tình nguyện\n\nngày 04/02/2031\n\nlúc 19:00 trong 40 phút';
 const rows=parse(text);assert.equal(rows.length,1);assert.equal(rows[0].title,'Họp đội tình nguyện');assert.equal(rows[0].date,'2031-02-04');assert.equal(rows[0].time,'19:00');assert.equal(rows[0].duration,40);assert.ok(rows[0].evidence.includes('\n'));assert.equal(plan(text).tasks.length,1);
});
test('separate event heading prevents borrowing time from the next event',()=>{
 const text='Họp ban tổ chức\nngày 04/02/2031\nBuổi luyện tập\nngày 05/02/2031\nlúc 19:00 trong 40 phút';
 const rows=parse(text);assert.equal(rows.length,2);assert.equal(rows[0].time,'');assert.equal(rows[1].time,'19:00');assert.deepEqual(plan(text).tasks.map(t=>t.title),['Buổi luyện tập']);
});
test('a time without a date reaches date clarification instead of being dropped',()=>{const row=parse('Buổi tư vấn lúc 10h trong 40 phút')[0];assert.equal(row.date,'');assert.equal(row.time,'10:00');assert.equal(F.missing(row)[0],'date');assert.equal(plan(row.evidence).tasks.length,0)});
test('weekly class range creates the explicit occurrences, not one first-day appointment',()=>{
 const text='Lớp Viết báo thứ Hai từ 03/02/2031 đến 24/02/2031, 09:00, 90 phút';
 const row=parse(text)[0];assert.deepEqual(row.weekdays,[1]);assert.equal(row.date,'');assert.equal(row.repeatFrom,'2031-02-03');assert.equal(row.repeatUntil,'2031-02-24');assert.equal(row.title,'Lớp Viết báo');assert.equal(plan(text).tasks.length,4);
});
test('a weekday class without term dates asks for both bounds and does not use the source week',()=>{
 const row=parse('Lớp tiếng Đức thứ Sáu lúc 09:00 trong 90 phút')[0];assert.deepEqual(row.weekdays,[5]);assert.equal(row.date,'');assert.equal(row.repeatFrom,'');assert.equal(row.repeatUntil,'');assert.equal(F.missing(row)[0],'repeatFrom');assert.equal(plan(row.evidence).tasks.length,0);
});
test('teaching periods do not invent start time, term or period duration',()=>{const row=parse('Môn Tài chính học thứ Hai, tiết 1-3')[0];assert.equal(row.title,'Môn Tài chính');assert.equal(row.date,'');assert.equal(row.time,'');assert.equal(row.periods,3);assert.equal(row.periodMinutes,0);assert.equal(row.duration,0);assert.deepEqual(row.weekdays,[1]);assert.equal(plan(row.evidence).tasks.length,0)});
test('explicit all-day does not invent an arbitrary hour; conflicting hour needs review',()=>{const row=parse('Ngày hội đọc sách 04/02/2031 cả ngày')[0];assert.equal(row.title,'Ngày hội đọc sách');assert.equal(row.allDay,true);assert.equal(row.time,'00:00');assert.equal(row.duration,1440);assert.equal(plan(row.evidence).tasks.length,1);assert.equal(plan('Ngày hội đọc sách 04/02/2031 cả ngày lúc 09:00').tasks.length,0)});
test('task planning is distinguished from the deadline marker without inventing effort',()=>{const row=parse('Lập kế hoạch làm bài khảo sát, hạn 08/02/2031 lúc 17h')[0];assert.equal(row.kind,'task');assert.equal(row.dueDate,'2031-02-08');assert.equal(row.dueTime,'17:00');assert.equal(row.effortMinutes,0);assert.equal(F.missing(row)[0],'effortMinutes')});
test('blank and ordinary non-calendar prose create no questions or events',()=>{for(const text of ['', 'Thư viện có sách tham khảo về quản lý thời gian.\nBạn có thể xem danh mục ở quầy hướng dẫn.']){assert.equal(parse(text).length,0);assert.equal(plan(text).tasks.length,0)}});
test('valid independent events and cancellation remain distinct, including incidental hủy in titles',()=>{const text='Học về phân hủy sinh học 2031-02-04 08:30 40 min\nHủy Buổi tư vấn 2031-02-05 09:00 30 min';const rows=parse(text);assert.deepEqual(rows.map(r=>r.operation),['create','cancel']);assert.equal(plan(text).tasks.length,1)});
test('multiple unlabelled dates in one notice are not silently reduced to the first date',()=>{const row=parse('Tư vấn 04/02/2031 05/02/2031 09:00 40 phút')[0];assert.equal(row.operation,'unknown');assert.equal(plan(row.evidence).tasks.length,0)});
test('OCR text missing from the provider falls back to every original word, never only date anchors',()=>{const raw=['Buổi tư vấn 2031-02-04 09:00 40 min','Chưa chốt giờ'];const result=recognitionResult({blocks:blocks(raw)});assert.equal(result.text,raw.join('\n'));assert.equal(plan(result.text).tasks.length,0)});

test('unambiguous glued ISO date and clock are extracted without replacing raw OCR evidence',()=>{
 const text='Buổi đọc sách 2031-02-0409:30 35 min\nBuổi cắm trại 2031-02-05 14:00 50 min',rows=parse(text);
 assert.equal(rows.length,2);assert.equal(rows[0].date,'2031-02-04');assert.equal(rows[0].time,'09:30');assert.equal(rows[0].title,'Buổi đọc sách');assert.equal(rows[0].evidence,text.split('\n')[0]);assert.equal(plan(text).tasks.length,2);
});
function ocr(text,confidenceFor={}){
 const data=blocks(text.split('\n'));for(const block of data)for(const paragraph of block.paragraphs)for(const line of paragraph.lines)for(const word of line.words)word.confidence=confidenceFor[word.text]??96;
 return recognitionResult({text,blocks:data,confidence:94});
}
function readOcr(result){return I.parse(result.text,'synthetic-boundary.png',{sourceTimestamp:'2031-02-01T08:00:00+07:00',ocr:result}).rows}
test('per-word confidence preserves raw values and asks about the affected name before creating',()=>{
 const text='Buổi đọc sách 2031-02-04 09:30 35 min',recognized=ocr(text,{'sách':60}),row=readOcr(recognized)[0];
 assert.equal(recognized.text,text);assert.equal(recognized.words.find(w=>w.text==='sách').confidence,60);assert.equal(row.evidence,text);assert.equal(row.title,'Buổi đọc sách');assert.deepEqual(Object.keys(row.ocrReview),['title']);assert.equal(F.missing(row)[0],'title');
 assert.equal(I.prepare([{id:'ocr',rows:[row]}],[],{now}).tasks.length,0);
 const next=F.confirmField(row,'title','Buổi đọc sách thiếu nhi');assert.equal(next.evidence,text);assert.equal(F.missing(next),null);assert.equal(I.prepare([{id:'ocr',rows:[next]}],[],{now,userDecisions:true}).tasks[0].title,'Buổi đọc sách thiếu nhi');
});
test('known low confidence in dates and clocks requires those concrete fields, not a generic proceed action',()=>{
 const text='Buổi đọc sách 2031-02-04 09:30 35 min',raw=readOcr(ocr(text,{'2031-02-04':72,'09:30':54}))[0],row=F.confirmField(raw,'title',raw.title);
 assert.equal(F.missing(row)[0],'date');assert.equal(F.missing(F.confirmField(row,'date',row.date))[0],'time');assert.equal(F.missing(F.confirmField(F.confirmField(row,'date',row.date),'time',row.time)),null);
 const decision={...row,operationDecision:{operation:'create',evidenceHash:F.hash(row.evidence)}};assert.equal(F.missing(F.normalize(decision,{userDecision:true}))[0],'date');
});
test('confidence evidence is scoped to the actual occurrence of repeated words',()=>{
 const text='Buổi đọc sách 2031-02-04 09:30 35 min\nBuổi đọc sách 2031-02-05 10:30 35 min',recognized=ocr(text);recognized.words.find(w=>w.text==='sách').confidence=50;const rows=readOcr(recognized);
 assert.equal(rows.length,2);assert.equal(F.missing(rows[0])[0],'title');assert.equal(rows[0].ocrReview.title.confidence,50);assert.equal(rows[1].ocrReview.title.confidence,96);assert.equal(I.prepare([{id:'ocr',rows}],[],{now}).tasks.length,0);
 rows[1]=F.confirmField(rows[1],'title',rows[1].title);assert.equal(I.prepare([{id:'ocr',rows}],[],{now,userDecisions:true}).tasks.length,1);
});
test('field confirmation expires on changed source, value or OCR evidence and cannot be imported from JSON',()=>{
 const row=readOcr(ocr('Buổi đọc sách 2031-02-04 09:30 35 min',{'sách':60}))[0],confirmed=F.confirmField(row,'title',row.title);
 assert.equal(F.missing(F.normalize(confirmed,{userDecision:true})),null);
 assert.equal(F.missing(F.normalize({...confirmed,evidence:confirmed.evidence+'!'}, {userDecision:true}))[0],'title');
 assert.equal(F.missing(F.normalize({...confirmed,title:'Tên khác'}, {userDecision:true}))[0],'title');
 assert.equal(F.missing(F.normalize({...confirmed,ocrReview:{title:{...confirmed.ocrReview.title,confidence:20}}}, {userDecision:true}))[0],'title');
 assert.equal(F.missing(I.parse(JSON.stringify([confirmed]),'import.json').rows[0])[0],'title');
});
test('low-confidence weekly weekday requires a concrete weekday array',()=>{
 const raw=readOcr(ocr('Lớp đọc sách thứ Hai từ 03/02/2031 đến 24/02/2031 09:30 35 phút',{'Hai':50}))[0],row=F.confirmField(raw,'title',raw.title);assert.equal(F.missing(row)[0],'weekdays');assert.throws(()=>F.confirmField(row,'weekdays','Monday'),/hợp lệ/);assert.equal(F.missing(F.confirmField(row,'weekdays',[1])),null);
});
test('low-confidence OCR cancellation waits for field review before lifecycle proposal',()=>{
 const L=require('./source-lifecycle.cjs'),text='Hủy Buổi đọc sách 2031-02-04 09:30',row=readOcr(ocr(text,{'sách':50}))[0],tasks=[{id:'saved',title:'Buổi đọc sách',date:'2031-02-04',time:'09:30',duration:35,kind:'schedule'}];
 assert.equal(L.preview([row],tasks,{now}).proposals.length,0);assert.equal(L.preview([row],tasks,{now}).held.length,1);assert.equal(L.preview([F.confirmField(row,'title',row.title)],tasks,{now}).proposals.length,1);
});
test('high-confidence image names still require title review while typed sources remain automatic',()=>{
 const text='Buổi đọc sách 2031-02-04 09:30 35 min',row=readOcr(ocr(text))[0];assert.deepEqual(Object.keys(row.ocrReview),['title']);assert.equal(row.ocrReview.title.confidence,96);assert.equal(I.prepare([{id:'ocr',rows:[row]}],[],{now}).tasks.length,0);assert.equal(row.title,'Buổi đọc sách');
 const approved=F.confirmField(row,'title',row.title);assert.equal(I.prepare([{id:'ocr',rows:[approved]}],[],{now,userDecisions:true}).tasks.length,1);assert.equal(approved.date,'2031-02-04');assert.equal(approved.time,'09:30');assert.equal(approved.duration,35);assert.equal(approved.evidence,text);
 assert.equal(F.missing(parse(text)[0]),null);assert.equal(plan(text).tasks.length,1);
});
test('document qualifiers hold every independent event and retain field evidence for later confirmation',()=>{
 const events='Buổi đọc sách 2031-02-04 09:30 35 min\nBuổi cắm trại 2031-02-05 14:00 50 min';
 for(const text of ['Chưa chốt lịch:\n'+events,events+'\nĐây không phải lịch mới.']){const rows=readOcr(ocr(text,{'sách':60}));assert.equal(rows.length,2);assert.ok(rows.every(row=>row.operation!== 'create'));assert.ok(rows.every(row=>/Chưa chốt|không phải lịch mới/.test(row.evidence)));assert.equal(I.prepare([{id:'ocr',rows}],[],{now}).tasks.length,0);assert.ok(rows[0].ocrReview.title);}
 const rows=parse('Dự kiến:\n'+events);assert.deepEqual(rows.map(row=>row.title),['Buổi đọc sách','Buổi cắm trại']);assert.equal(rows[1].operation,'unknown');
});
test('Vision and provider image fallback without scores still require title review without invented confidence',()=>{
 const source='Buổi đọc sách 2031-02-04 09:30 35 min',raw=Intent.extractAll(source);
 for(const marker of [{text:source}, {}, {text:'OCR failed; provider excerpt differs'}]){
  const row=Intent.withOcrEvidence(raw,marker).map(r=>F.normalize(r))[0];assert.equal(F.missing(row)[0],'title');assert.equal(row.ocrReview.title.confidence,null);assert.deepEqual(row.ocrReview.title.words,[]);assert.equal(row.evidence,source);
  assert.equal(I.prepare([{id:'vision',rows:[row]}],[],{now}).tasks.length,0);assert.equal(I.prepare([{id:'vision',rows:[F.confirmField(row,'title',row.title)]}],[],{now,userDecisions:true}).tasks.length,1);
 }
});
test('corrected image title follows a same-name cancellation or time update target',()=>{
 const L=require('./source-lifecycle.cjs'),tasks=[{id:'saved',title:'Họp hội sách',date:'2031-02-04',time:'09:30',duration:35,kind:'schedule'}];
 for(const source of ['Hủy Họp hội sdch 2031-02-04 09:30','Đổi Họp hội sdch 2031-02-04 từ 09:30 sang 14:00 35 min']){
  const row=readOcr(ocr(source))[0],confirmed=F.confirmField(row,'title','Họp hội sách');assert.equal(confirmed.targetTitle,'Họp hội sách');assert.equal(confirmed.evidence,source);assert.equal(L.preview([confirmed],tasks,{now}).proposals[0].before[0].id,'saved');
  const edited=F.normalize({...row,title:'Họp hội sách'},{userDecision:true}),editConfirmed=F.confirmField(edited,'title',edited.title);assert.equal(editConfirmed.targetTitle,'Họp hội sách');assert.equal(L.preview([editConfirmed],tasks,{now}).proposals.length,1);
 }
});
test('corrected explicit rename keeps the original target and provider image edits retain title origin',()=>{
 const L=require('./source-lifecycle.cjs'),row=readOcr(ocr('Đổi tên Họp hội sách thành Họp ban sdch 2031-02-04 09:30 35 min'))[0],confirmed=F.confirmField(row,'title','Họp ban sách'),tasks=[{id:'saved',title:'Họp hội sách',date:'2031-02-04',time:'09:30',duration:35,kind:'schedule'}];
 assert.equal(confirmed.targetTitle,'Họp hội sách');const proposal=L.preview([confirmed],tasks,{now}).proposals[0];assert.equal(proposal.before[0].id,'saved');assert.equal(proposal.after[0].title,'Họp ban sách');
 const provider=Intent.withOcrEvidence([{operation:'cancel',title:'Họp hội sdch',targetTitle:'Họp hội sdch',targetDate:'2031-02-04',targetTime:'09:30',evidence:'Hủy Họp hội sdch'}],{})[0],edited=F.normalize({...provider,title:'Họp hội sách'},{userDecision:true}),corrected=F.confirmField(edited,'title',edited.title);
 assert.equal(corrected.targetTitle,'Họp hội sách');assert.equal(L.preview([corrected],tasks,{now}).proposals.length,1);
});

test('a start/end table preserves its duration and still needs the OCR title confirmed',()=>{
 const text='Activity Date Start End\nRobotics 2031-02-11 08:00 09:00';
 const [row]=readOcr(ocr(text));
 assert.deepEqual([row.operation,row.time,row.duration],['create','08:00',60]);
 assert.equal(F.missing(row)[0],'title');
 assert.equal(readOcr(ocr(text.replace('08:00 09:00','08:00 and call 09:00')))[0].operation,'unknown');
 assert.equal(I.parse('Robotics 2031-02-11 08:00 09:00').rows[0].operation,'unknown');
});
