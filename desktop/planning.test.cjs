const {test}=require('node:test'),assert=require('node:assert/strict'),P=require('../preview/planning.cjs');
test('availability export contains intervals only, never private calendar fields',()=>{const file=P.availability([{title:'Secret title',notes:'Secret notes',location:'Secret address',date:'2026-11-23',time:'10:00',duration:60}],'2026-11-23',1);const text=JSON.stringify(file);assert.ok(!text.includes('Secret'));assert.equal(file.windows.length,2);assert.equal(new Date(file.windows[0].end).getHours(),10);assert.equal(new Date(file.windows[1].start).getHours(),11)});
test('common availability compares instants across time zones and rejects invalid ranges',()=>{const a={format:'fri-free-time',version:1,windows:[{start:'2026-11-23T09:00:00+07:00',end:'2026-11-23T10:00:00+07:00'}]},b={format:'fri-free-time',version:1,windows:[{start:'2026-11-23T02:30:00Z',end:'2026-11-23T03:30:00Z'}]};assert.equal(P.common(a,b)[0].end-P.common(a,b)[0].start,1800000);assert.throws(()=>P.common(a,{format:'wrong'}))});
test('planner merges overlap, clips windows and ignores deadline point',()=>{assert.deepEqual(P.free([{date:'2026-11-23',time:'08:00',duration:120},{date:'2026-11-23',time:'09:30',duration:90},{date:'2026-11-23',time:'12:00',duration:0}],'2026-11-23'),[[660,1080]])});
test('shared free time starts now, not earlier today',()=>{
 const now=+new Date('2026-11-23T14:05:00'),file=P.availability([],'2026-11-23',2,now);
 assert.deepEqual(file.windows.map(w=>[+new Date(w.start),+new Date(w.end)]),[[now,+new Date('2026-11-23T18:00:00')],[+new Date('2026-11-24T09:00:00'),+new Date('2026-11-24T18:00:00')]]);
 assert.equal(P.availability([],'2026-11-23',1,+new Date('2026-11-23T19:00:00')).windows.length,0);
});
