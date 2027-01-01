const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
process.env.LAB_USERNAME='test';process.env.LAB_PASSWORD_HASH=crypto.createHash('sha256').update('unit-test-only').digest('hex');process.env.SESSION_SECRET='test-only-not-deployed';const portal=require('./api/portal');
async function request(path,options={}){const headers={};let body='';const response={statusCode:200,setHeader:(k,v)=>headers[k]=v,end:v=>body=v||''};await portal({url:path,method:'GET',headers:{host:'fri-source-lab.vercel.app',...options.headers},...options},response);return {status:response.statusCode,headers,body}}
test('authenticated dashboard, delayed redirect, tamper and past fixture',async()=>{const unauth=await request('/dashboard');assert.equal(unauth.status,302);const login=await request('/login?slow=1',{method:'POST',headers:{host:'fri-source-lab.vercel.app',origin:'https://fri-source-lab.vercel.app'},body:{username:'test',password:'unit-test-only'}});assert.match(login.body,/Login successful/);assert.match(login.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Lax/);const cookie=login.headers['Set-Cookie'].split(';')[0];assert(portal.session(cookie));assert(!portal.session(cookie+'x'));const dashboard=await request('/dashboard',{headers:{host:'fri-source-lab.vercel.app',cookie}});assert.equal(dashboard.status,200);for(const route of ['schedules','exams','assignments'])assert(dashboard.body.includes('href="/'+route+'"'));const bad=await request('/login',{method:'POST',headers:{host:'fri-source-lab.vercel.app',origin:'https://hostile.example'},body:{}});assert.equal(bad.status,403);const wrong=await request('/login',{method:'POST',body:{username:'test',password:'wrong'}});assert.equal(wrong.status,401)});
test('unknown and malformed addresses are answered, never thrown',async()=>{
 const exp=String(Date.now()+60000),cookie='fri_lab='+exp+'.'+crypto.createHmac('sha256',process.env.SESSION_SECRET).update(exp).digest('base64url'),headers={host:'fri-source-lab.vercel.app',cookie};
 for(const name of ['/nope','/constructor','/toString','/__proto__'])assert.equal((await request(name,{headers})).status,404,name);
 assert.equal((await request('//',{headers})).status,400);
});

test('review: portal assignments provide the preparation window for all 210 minutes',async()=>{
 const login=await request('/login',{method:'POST',headers:{host:'fri-source-lab.vercel.app',origin:'https://fri-source-lab.vercel.app'},body:{username:'test',password:'unit-test-only'}});
 const {body}=await request('/assignments',{headers:{host:'fri-source-lab.vercel.app',cookie:login.headers['Set-Cookie'].split(';')[0]}});
 const text=[...body.matchAll(/<p>(Assignment [^<]+)<\/p>/g)].map(m=>m[1]).join('\n');
 const I=require('../preview/inbox.cjs'),rows=I.parse(text).rows;
 assert.deepEqual(rows.map(r=>r.leadDays),[3,2]);
 const {tasks}=I.prepare([{id:'portal',rows}],[]);
 assert.equal(tasks.filter(t=>t.kind==='deadline').length,2);
 assert.equal(tasks.filter(t=>t.assignmentKey).reduce((n,t)=>n+t.duration,0),210);
});
