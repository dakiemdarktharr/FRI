const {test}=require('node:test'),assert=require('node:assert/strict'),{layoutText}=require('./schedule-layout.cjs');
function blocks(rows){return [{paragraphs:[{lines:rows.map(([y,...tokens])=>({words:tokens.map(([text,x])=>({text,bbox:{x0:x,x1:x+text.length*10,y0:y,y1:y+18}}))}))}]}]}
test('table columns stay on their own row; absent end time is never borrowed',()=>{const v=layoutText(blocks([[20,['Design',0],['2030-02-11',200],['09:00',400]],[60,['Robotics',0],['2030-02-12',200],['10:00',400],['11:00',520]]]));assert.equal(v.text,'Design 2030-02-11 09:00\nRobotics 2030-02-12 10:00 11:00')});
test('side by side cards retain distinct title/date/time groups',()=>{const v=layoutText(blocks([[10,['Design',20],['Robotics',520]],[50,['2030-02-11',20],['2030-02-12',520]],[80,['09:00',20],['10:00',100],['13:00',520],['14:00',600]]]));assert.equal(v.text,'Design 2030-02-11 09:00 10:00\nRobotics 2030-02-12 13:00 14:00')});
test('incomplete date anchors are reported, not invented',()=>assert.equal(layoutText(blocks([[20,['2030-02-11',200]]])).records,0));

test('explicit duration survives a table with one start time',()=>{const v=layoutText(blocks([[20,['Design',0],['2030-02-11',200],['09:00',400],['45',500],['min',540]]]));assert.equal(v.text,'Design 2030-02-11 09:00 45 min')});
