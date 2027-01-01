const crypto=require('node:crypto');
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sign=s=>crypto.createHmac('sha256',process.env.SESSION_SECRET||'unconfigured').update(s).digest('base64url');
const equal=(a,b)=>{const x=Buffer.from(a||''),y=Buffer.from(b||'');return x.length===y.length&&crypto.timingSafeEqual(x,y)};
function session(cookie){const token=/(?:^|;\s*)fri_lab=([^;]+)/.exec(cookie||'')?.[1]||'',parts=token.split('.');return parts.length===2&&equal(sign(parts[0]),parts[1])&&Number(parts[0])>Date.now()}
function dates(now=new Date()){return Array.from({length:12},(_,i)=>{const d=new Date(now);d.setUTCDate(d.getUTCDate()+i+1);return d.toISOString().slice(0,10)})}
function records(now){const d=dates(now);return {
 schedules:[['Robotics Studio',d[1],'08:00','10:00'],['Design Workshop',d[2],'09:30','11:00'],['Applied Mathematics',d[3],'14:00','15:30']],
 exams:[['Robotics Exam',d[5],'08:00','09:30'],['Mathematics Exam',d[6],'13:00','15:00']],
 assignments:[['Research report',d[8],'17:00',120,3],['Prototype review',d[10],'18:00',90,2]]};}
const css=`*{box-sizing:border-box}body{margin:0;background:#e6fdfd;color:#1c3d43;font:16px/1.55 system-ui,sans-serif}header{max-width:1040px;margin:32px auto;padding:0 24px;display:flex;align-items:center;justify-content:space-between}a{color:inherit}main{max-width:1040px;margin:56px auto;padding:0 24px}h1{font-size:clamp(32px,5vw,56px);line-height:1.12;letter-spacing:-.04em}h2{font-size:22px}p{color:#556e73}.panel{background:#fff;border:1px solid #bddfe3;border-radius:24px;padding:32px}.login{max-width:440px;margin:80px auto}label{display:block;margin:18px 0 6px}input{width:100%;font:inherit;padding:12px;border:1px solid #6f9195;border-radius:12px}button,.tile{border:0;background:#437d83;color:#fff;border-radius:14px;padding:14px 20px;font:600 16px system-ui;cursor:pointer}button{width:100%;margin-top:24px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:18px}.tile{display:block;text-decoration:none;min-height:150px;padding:26px;background:#fff;color:#1c3d43;border:1px solid #bddfe3;box-shadow:0 4px 14px #1c3d4308}.tile:hover{border-color:#437d83;background:#ebf7f8}.tile span{display:block;margin-top:16px;font-weight:400}table{border-collapse:collapse;width:100%;text-align:left}td,th{padding:16px 12px;border-bottom:1px solid #daf1f2}th{color:#556e73;font-size:13px}article{padding:22px 0;border-bottom:1px solid #daf1f2}small{color:#556e73}.scroll{overflow:auto}:focus-visible{outline:3px solid #437d83;outline-offset:4px}@media(max-width:600px){main{margin:28px auto}.panel{padding:20px}}`;
function page(title,body){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+' · Fri Source Lab</title><style>'+css+'</style></head><body><header><b>fri. Source Lab</b><small>Synthetic calendar · No real student data</small></header><main>'+body+'</main></body></html>'}
module.exports=async(req,res)=>{
 res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
 if(!process.env.LAB_PASSWORD_HASH||!process.env.SESSION_SECRET){res.statusCode=503;res.end(page('Setup required','<h1>Test portal is not configured.</h1>'));return}
 let url;try{url=new URL(req.url,'https://'+req.headers.host)}catch{res.statusCode=400;res.end(page('Bad address','<h1>This address cannot be opened.</h1>'));return}
 const path='/'+String(req.query?.path??url.searchParams.get('path')??url.pathname).replace(/^\//,'');
 const slow=url.searchParams.get('slow')==='1';
 if(path==='/login'){
  let error='';if(req.method==='POST'){
   if(req.headers.origin&&!['https://fri-source-lab.vercel.app','https://'+(req.headers['x-forwarded-host']||req.headers.host)].includes(req.headers.origin)){res.statusCode=403;res.end('Invalid origin');return}
   let body=req.body;if(!body){body='';for await(const chunk of req){body+=chunk;if(body.length>4096){res.statusCode=413;res.end();return}}}if(typeof body==='string')body=Object.fromEntries(new URLSearchParams(body));
   const hash=crypto.createHash('sha256').update(String(body.password||'')).digest('hex');
   if(equal(hash,process.env.LAB_PASSWORD_HASH)&&equal(String(body.username||''),process.env.LAB_USERNAME)){
    const exp=String(Date.now()+86400000);res.setHeader('Set-Cookie','fri_lab='+exp+'.'+sign(exp)+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=86400');
    if(slow){res.end(page('Login successful','<h1>Login successful</h1><p>Redirecting to your dashboard…</p><p>This test deliberately delays the handoff.</p><a href="/dashboard">Continue to dashboard</a>'));return}
    res.statusCode=303;res.setHeader('Location','/dashboard');res.end();return;
   }error='<p role="alert">Check your test username and password.</p>';res.statusCode=401;
  }
  res.end(page('Sign in','<section class="panel login"><h1>Welcome back.</h1>'+error+'<form method="post" action="/login'+(slow?'?slow=1':'')+'"><label for="username">Username</label><input id="username" name="username" autocomplete="username" required><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required><button>Sign in</button></form></section>'));return;
 }
 if(!session(req.headers.cookie)){res.statusCode=302;res.setHeader('Location','/login'+(slow?'?slow=1':''));res.end();return}
 const data=records();if(['/', '/dashboard'].includes(path)){res.end(page('Your dashboard','<h1>Everything ahead.<br>One place to begin.</h1><p>Open your study, exam or assignment schedule.</p><div class="cards"><a class="tile" href="/schedules">Class timetable<span>Three upcoming classes</span></a><a class="tile" href="/exams">Exam timetable<span>Two upcoming exams</span></a><a class="tile" href="/assignments">Assignments<span>Work and real deadlines</span></a></div>'));return}
 const key=path.slice(1);if(!Object.hasOwn(data,key)){res.statusCode=404;res.end(page('Not found','<h1>Page not found</h1><a href="/dashboard">Dashboard</a>'));return}
 let body='<a href="/dashboard">Dashboard</a><h1>'+({schedules:'Class timetable',exams:'Exam timetable',assignments:'Assignments'}[key])+'</h1><section class="panel">';
 if(key==='assignments')body+=data[key].map(([title,date,time,effort,days])=>'<article><h2>'+title+'</h2><p>Assignment '+title+' '+date+' '+time+' '+effort+' min lead '+days+' days</p></article>').join('');
 else body+='<div class="scroll"><table><thead><tr><th>Plan</th><th>Date</th><th>Starts</th><th>Ends</th></tr></thead><tbody>'+data[key].concat([['Past orientation','2020-01-01','08:00','09:00']]).map(row=>'<tr>'+row.map(v=>'<td>'+escape(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 res.end(page(key,body+'</section>'));
};
module.exports.records=records;module.exports.session=session;
