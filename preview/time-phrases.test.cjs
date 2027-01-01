'use strict';
// Everyday Vietnamese and English phrases. Reading one wrong puts a plan at the wrong time.
const {test}=require('node:test'),assert=require('node:assert/strict');
const Capture=require('./inline-capture.cjs'),Inbox=require('./inbox.cjs');
const now=new Date(2026,11,2,9); // Wednesday, 2 December 2026
const typed=(text,at=now)=>{const p=Capture.analyze(text,{typed:true,now:at});return p?[p.date,p.time,p.duration,p.title].join(' | '):null};
const cases={
 'words that only look like a part of the day':[
  ['Ngày mai 10h tôi họp nhóm','2026-12-03 | 10:00 | 30 | tôi họp nhóm'],
  ['Mai 10h chiếu phim lớp','2026-12-03 | 10:00 | 30 | chiếu phim lớp'],
  ['Họp ngày mai từ 8:00 tới 10:00','2026-12-03 | 08:00 | 120 | Họp'],
  ['8h tối mai họp nhóm','2026-12-03 | 20:00 | 30 | họp nhóm'],
  ['8h toi mai hop nhom','2026-12-03 | 20:00 | 30 | hop nhom']],
 'half hours and minutes to the hour':[
  ['họp 3h rưỡi chiều mai','2026-12-03 | 15:30 | 30 | họp'],
  ['Họp 9 rưỡi sáng mai','2026-12-03 | 09:30 | 30 | Họp'],
  ['họp 9h kém 15 sáng mai','2026-12-03 | 08:45 | 30 | họp'],
  ['họp 9 giờ kém 15 phút sáng mai','2026-12-03 | 08:45 | 30 | họp'],
  ['họp 3 giờ 15 phút chiều mai','2026-12-03 | 15:15 | 30 | họp']],
 'noon, night and midnight':[
  ['Ăn trưa ngày mai lúc 1h trưa','2026-12-03 | 13:00 | 30 | Ăn trưa'],
  ['Ăn với Lan 11h trưa mai','2026-12-03 | 11:00 | 30 | Ăn với Lan'],
  ['Ngày mai 11h đêm gọi mẹ','2026-12-03 | 23:00 | 30 | gọi mẹ'],
  ['Mai 12h đêm gọi mẹ','2026-12-04 | 00:00 | 30 | gọi mẹ'],
  ['nộp bài 23:59 tối nay','2026-12-02 | 23:59 | 30 | nộp bài']],
 'the part of the day before the day or the hour':[
  ['Chiều thứ 6 3h họp nhóm','2026-12-04 | 15:00 | 30 | họp nhóm'],
  ['Họp nhóm chiều thứ sáu lúc 3h','2026-12-04 | 15:00 | 30 | Họp nhóm'],
  ['tối thứ hai 8h học','2026-12-07 | 20:00 | 30 | học'],
  ['họp thứ 6 này 9h','2026-12-04 | 09:00 | 30 | họp']],
 'one part of the day for a whole range':[
  ['Họp ngày mai từ 7h đến 9h tối','2026-12-03 | 19:00 | 120 | Họp'],
  ['Học 3h-5h chiều mai','2026-12-03 | 15:00 | 120 | Học'],
  ['họp 9h đến 2h chiều mai','2026-12-03 | 09:00 | 300 | họp'],
  ['Meeting tomorrow from 2 to 4 pm','2026-12-03 | 14:00 | 120 | Meeting'],
  ['Họp nhóm 16:00 mai trong 1 giờ rưỡi','2026-12-03 | 16:00 | 90 | Họp nhóm'],
  ['Họp nhóm mai lúc 4 giờ chiều kéo dài 2 giờ','2026-12-03 | 16:00 | 120 | Họp nhóm'],
  ['Meeting tomorrow 11 am - 1 pm','2026-12-03 | 11:00 | 120 | Meeting']],
 'names':[
  ['gặp chị Mai thứ sáu lúc 9h','2026-12-04 | 09:00 | 30 | gặp chị Mai'],
  ['Gọi Huy họp nhóm ngày mai 10h','2026-12-03 | 10:00 | 30 | Gọi Huy họp nhóm'],
  ['Họp lần thứ hai ngày mai 10h','2026-12-03 | 10:00 | 30 | Họp lần thứ hai'],
  ['Chuẩn bị tài liệu cho cuộc họp ngày mai 10h','2026-12-03 | 10:00 | 30 | Chuẩn bị tài liệu cho cuộc họp']],
 'years':[
  ['Họp ngày 05/01/27 lúc 10h','2027-01-05 | 10:00 | 30 | Họp'],
  ['Họp ngày 20/11 lúc 10h','2026-11-20 | 10:00 | 30 | Họp'],
  ['Họp ngày 05/01 lúc 10h','2027-01-05 | 10:00 | 30 | Họp']]
};
for(const [name,list]of Object.entries(cases))test('typed: '+name,()=>{for(const [text,want]of list)assert.equal(typed(text),want,text)});
test('typed: cancelling and refusing still never offers a plan',()=>{
 for(const text of ['hủy lịch họp ngày mai 10h','huỷ họp mai 10h','huy lich hop ngay mai 10h','Huy lich hop mai 10h','đừng đặt lịch họp ngày mai 10h','dừng lịch học ngày mai 10h','không họp ngày mai 10h','không có lịch họp ngày mai 10h','chưa có lịch hẹn mai 9h'])assert.equal(typed(text),null,text);
});
test('typed: an hour without a part of the day is asked for',()=>{assert.equal(typed('họp 3 giờ mai'),'2026-12-03 |  | 30 | họp')});
const read=text=>Inbox.parse(text,'',{sourceTimestamp:'2026-12-02T09:00'}).rows.map(r=>[r.operation,r.date,r.time,r.duration,r.title].join(' | ')).join(' || ');
test('sources: the same phrases in messages',()=>{
 for(const [text,want]of [
  ['Họp 2030-01-04 8:00 tới 10:00','create | 2030-01-04 | 08:00 | 120 | Họp'],
  ['Họp 2030-01-04 từ 12:00 sang 14:00','create | 2030-01-04 | 12:00 | 120 | Họp'],
  ['Họp 2030-01-04 7h đến 9h tối','create | 2030-01-04 | 19:00 | 120 | Họp'],
  ['Meeting 2030-01-04 2:00 - 4:00 pm','create | 2030-01-04 | 14:00 | 120 | Meeting'],
  ['Chiều mai 3h họp nhóm 60 phút','create | 2026-12-03 | 15:00 | 60 | họp nhóm'],
  ['Tối mai 8h họp nhóm 60 phút','create | 2026-12-03 | 20:00 | 60 | họp nhóm'],
  ['Họp nhóm thứ 2 tuần sau lúc 9:00 60 phút','create | 2026-12-07 | 09:00 | 60 | Họp nhóm'],
  ['Họp nhóm thứ sáu tuần sau lúc 9:00 60 phút','create | 2026-12-11 | 09:00 | 60 | Họp nhóm'],
  ['Hẹn cô Mai 2030-01-04 15:30 60 phút','create | 2030-01-04 | 15:30 | 60 | Hẹn cô Mai'],
  ['Huy mời đi ăn 2030-01-04 19:00 60 min','create | 2030-01-04 | 19:00 | 60 | Huy mời đi ăn'],
  ['Hãy họp nhóm 2030-01-04 8:00 đến 9:00','create | 2030-01-04 | 08:00 | 60 | Hãy họp nhóm'],
  ['Họp 2030-01-04 10h trong 1 giờ 30 phút','create | 2030-01-04 | 10:00 | 90 | Họp'],
  ['Họp 2030-01-04 14:00 60 phút nhắc trước 10 phút','create | 2030-01-04 | 14:00 | 60 | Họp nhắc trước']
 ])assert.equal(read(text),want,text);
 for(const text of ['Hủy họp nhóm 2030-01-04 10:00','Huỷ lịch họp 2030-01-04 10:00','huy lich hop 2030-01-04 10:00','Họp nhóm 2030-01-04 10:00 (hủy)'])assert.match(read(text),/^cancel /,text);
 assert.equal(Inbox.parse('Họp 2030-01-04 14:00 nhắc trước 10 phút','',{}).rows[0].duration,0,'a reminder is not a length');
});
test('pasted: “tối nay” after the hour is not left in the title',()=>{
 const {extractAll}=require('./source-intent.cjs');
 for(const [text,title]of [['Gọi mẹ 8h tối nay','Gọi mẹ'],['Học 8 giờ tối nay ở thư viện','Học ở thư viện'],['Họp nhóm 9h sáng nay','Họp nhóm'],['Gặp cô Nay 8h tối','Gặp cô Nay']])assert.equal(extractAll(text,{sourceTimestamp:'2026-12-02T08:00'})[0].title,title,text);
});
test('typed: a place named with “trong” keeps its word',()=>{
 const {analyze}=require('./inline-capture.cjs');for(const [text,title]of [['Gặp ở bên trong 9h mai','Gặp ở bên trong'],['Chờ ở trong 9h mai','Chờ ở trong'],['Họp nhóm 9h mai trong 2 giờ','Họp nhóm']])assert.equal(analyze(text,{typed:true,sourceTimestamp:'2026-12-02T08:00'}).title,title,text);
});

test('a date between the hours preserves the afternoon or evening',()=>{
 for(const [text,time] of [['Học 7h tối mai đến 9h','19:00'],['Học 2h chiều mai - 4h','14:00'],['Học 2h chiều thứ sáu đến 4h','14:00'],['Học 2h chiều 04/12 đến 4h','14:00']]){
  const p=Inbox.parse(text,'',{sourceTimestamp:'2026-12-02T09:00'}).rows[0];assert.deepEqual([p.time,p.duration],[time,120],text);
 }
});

test('pasted: bare first hour in a range is not part of the title',()=>{
 assert.equal(Inbox.parse('Họp 9-11h sáng mai','',{sourceTimestamp:'2026-12-02T09:00'}).rows[0].title,'Họp');
});
