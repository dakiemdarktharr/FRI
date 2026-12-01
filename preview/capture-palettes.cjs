// Reproducible screenshots of the real preview, without opening a desktop window.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('../tests/node_modules/playwright');
const {palettes} = require('../brand/palettes.cjs');
const out = path.resolve(__dirname, '../test-results/palette-opaque-review');
const views = ['feed', 'week', 'month', 'form', 'mobile'];
const modes = ['light', 'dark'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function main() {
 fs.mkdirSync(out, {recursive:true});
 const browser = await chromium.launch();
 const page = await browser.newPage({viewport:{width:1440,height:1000}, reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror', e=>errors.push(e.message));
 try {
  await page.clock.setFixedTime(new Date('2026-12-01T09:15:00+07:00'));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../FRI-liquid-glass.html')).href);
  await page.waitForFunction(()=>window.FRI_COMMAND);
  for (const p of palettes) for (const mode of modes) {
   await page.setViewportSize({width:1440,height:1000});
   await page.evaluate(()=>FRI_COMMAND('settings'));
   await page.locator('#theme-mode').selectOption(mode);
   await page.locator('.palette-choice[data-palette="'+p.id+'"]').click();
   await page.getByRole('button',{name:'Done',exact:true}).click();
   await page.evaluate(()=>FRI_COMMAND('day'));
   await page.evaluate(()=>document.fonts.ready);
   await page.mouse.move(0,0);
   await page.waitForTimeout(300);
   for (const view of views) {
    if(view==='week')await page.evaluate(()=>FRI_COMMAND('week'));
    if(view==='month')await page.evaluate(()=>FRI_COMMAND('month'));
    if(view==='form'){
     await page.evaluate(()=>FRI_COMMAND('day'));
     await page.evaluate(()=>FRI_COMMAND('schedule'));
     await page.locator('[name=title]').fill('Design review · Lịch hẹn');
    }
    if(view==='mobile'){
     await page.evaluate(()=>document.querySelector('#modal').close());
     await page.evaluate(()=>FRI_COMMAND('day'));
     await page.setViewportSize({width:390,height:844});
    }
    await page.locator('.workspace-scroll').evaluate(el=>{el.scrollTop=0;return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    await page.screenshot({path:path.join(out,`${p.id}-${mode}-${view}.png`)});
   }
   console.log(p.name+' '+mode+' captured');
  }
  fs.writeFileSync(path.join(out,'capture.json'),JSON.stringify({synthetic:true,platform:'Shared Windows/browser UI; mobile viewport, not native iOS',date:'2026-12-01',workspace:'Opaque palette background; no desktop bleed-through',motion:'Reduced motion; same shader phase for comparisons',palettes:palettes.map(p=>p.id),views,modes,errors},null,2));
  const tiles=palettes.map((p,i)=>`<article data-palette="${p.id}"><header><label><input type="checkbox" value="${p.name}"><strong>${String(i+1).padStart(2,'0')} ${p.name}</strong></label><div class="swatches">${p.swatches.map(c=>`<i style="background:${c}" title="${c}"></i>`).join('')}</div></header><div class="pair">${modes.map(mode=>`<button class="shot" data-mode="${mode}" data-id="${p.id}" aria-label="Open ${p.name} ${mode}"><span>${mode==='light'?'Light':'Dark'}</span><img src="${p.id}-${mode}-feed.png" alt="${p.name} ${mode} Fri interface" loading="lazy"></button>`).join('')}</div></article>`).join('');
  const html=`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fri · Opaque palette review</title><style>
  *{box-sizing:border-box}body{margin:0;background:#f1f3f5;color:#18242d;font:15px system-ui,sans-serif}main{max-width:1640px;margin:auto;padding:30px}h1{font-size:36px;margin:0 0 8px}p{line-height:1.6;color:#4b5b67;margin:8px 0 20px}nav{display:flex;align-items:center;gap:12px;flex-wrap:wrap;position:sticky;top:0;background:#f1f3f5f5;padding:14px 0;z-index:2}button,select{font:inherit;border:1px solid #c3cdd4;border-radius:12px;padding:10px 14px;cursor:pointer;background:white;color:inherit;min-height:44px}button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid #437d83;outline-offset:3px}#grid{display:grid;gap:24px}article{background:white;border:1px solid #d9e1e6;border-radius:20px;overflow:hidden}article header{padding:16px 20px;display:flex;gap:20px;align-items:center;justify-content:space-between}label{display:flex;align-items:center;gap:12px;font-size:20px}input{width:20px;height:20px;accent-color:#437d83}.swatches{display:flex;border-radius:6px;overflow:hidden;border:1px solid #d6dce0}.swatches i{height:24px;width:40px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:#d9e1e6}.shot{position:relative;border:0;padding:0;border-radius:0;background:#fff;display:grid;justify-items:center;overflow:hidden}.shot span{position:absolute;top:12px;left:12px;background:#fff;color:#18242d;border:1px solid #c3cdd4;border-radius:8px;padding:5px 10px;z-index:1;font-size:12px}.shot img{display:block;width:100%;height:auto}body[data-view=mobile] .shot img{width:390px;max-width:100%}body[data-mode=light] .shot[data-mode=dark],body[data-mode=dark] .shot[data-mode=light]{display:none}body:not([data-mode=both]) .pair{grid-template-columns:1fr}#selection{margin-left:auto;color:#4b5b67;font-size:13px}dialog{border:1px solid #c3cdd4;border-radius:18px;padding:14px;width:min(1480px,98vw);max-height:96vh;background:#f1f3f5}dialog::backdrop{background:#0b1720bb;backdrop-filter:blur(6px)}dialog img{display:block;max-width:100%;max-height:80vh;object-fit:contain;margin:auto}dialog .bar{display:flex;align-items:center;justify-content:space-between;padding:0 0 10px}#full-title{font-weight:650}#message{font-size:13px}footer{padding:30px 0;color:#54616d;font-size:13px}@media(max-width:750px){main{padding:16px}.pair{grid-template-columns:1fr}h1{font-size:28px}#selection{margin-left:0;width:100%}.swatches i{width:24px}label{font-size:17px}article header{padding:12px}}
  </style><body data-mode="both" data-view="feed"><main><h1>Fri. Opaque main space.</h1><p>13 palette · Light + Dark · 130 ảnh. Nền đặc theo palette, thẻ và nút opaque. Nhấn ảnh để xem lớn. Đánh dấu những palette bạn muốn sửa rồi sao chép danh sách gửi lại cho tôi.</p><nav><select id="view" aria-label="Màn hình"><option value="feed">Lịch theo ngày</option><option value="week">Lịch tuần</option><option value="month">Lịch tháng</option><option value="form">Tạo hẹn</option><option value="mobile">Mobile web</option></select><select id="mode" aria-label="Chế độ màu"><option value="both">Light + Dark</option><option value="light">Light</option><option value="dark">Dark</option></select><button id="copy">Sao chép lựa chọn</button><span id="selection">Chưa chọn palette cần sửa</span></nav><div id="grid">${tiles}</div><footer>Ảnh chụp từ giao diện đang chạy, dùng dữ liệu mẫu. Mobile là bản web responsive, chưa phải ảnh native iOS. Chuyển động tạm dừng tại cùng một pha để so màu.</footer></main><dialog id="viewer"><div class="bar"><span id="full-title"></span><button id="close">Đóng</button></div><img id="full" alt=""></dialog><script>
  const view=document.querySelector('#view'),mode=document.querySelector('#mode'),viewer=document.querySelector('#viewer');
  view.onchange=()=>{document.body.dataset.view=view.value;document.querySelectorAll('.shot').forEach(b=>b.querySelector('img').src=b.dataset.id+'-'+b.dataset.mode+'-'+view.value+'.png')};mode.onchange=()=>document.body.dataset.mode=mode.value;
  document.querySelectorAll('.shot').forEach(b=>b.onclick=()=>{const title=b.getAttribute('aria-label').replace('Open ','')+' · '+view.selectedOptions[0].text;document.querySelector('#full-title').textContent=title;document.querySelector('#full').src=b.querySelector('img').src;document.querySelector('#full').alt=title;viewer.showModal()});document.querySelector('#close').onclick=()=>viewer.close();viewer.onclick=e=>{if(e.target===viewer)viewer.close()};
  const chosen=()=>[...document.querySelectorAll('input:checked')].map(c=>c.value);document.querySelectorAll('input').forEach(c=>c.onchange=()=>document.querySelector('#selection').textContent=chosen().length?'Cần sửa: '+chosen().join(', '):'Chưa chọn palette cần sửa');document.querySelector('#copy').onclick=async()=>{const text='Các palette cần sửa: '+chosen().join(', ');try{await navigator.clipboard.writeText(text);document.querySelector('#selection').textContent='Đã sao chép: '+chosen().join(', ')}catch{prompt('Sao chép danh sách này:',text)}};
  </script></body></html>`;
  fs.writeFileSync(path.join(out,'index.html'),html);
  for(const mode of modes){
   const sheet=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1});
   await sheet.goto(pathToFileURL(path.join(out,'index.html')).href);
   await sheet.evaluate(m=>{document.querySelector('#mode').value=m;document.querySelector('#mode').onchange()},mode);
   await sheet.addStyleTag({content:'main{padding:28px;max-width:none}h1{font-size:32px}nav,main>p,footer,input{display:none!important}#grid{grid-template-columns:repeat(3,1fr);gap:16px;margin-top:24px}article{border-radius:12px}article header{padding:10px 12px;gap:6px}label{font-size:17px}.swatches i{width:20px;height:16px}.shot span{display:none}.shot img{width:100%}'});
   await sheet.locator('img').evaluateAll(imgs=>imgs.forEach(i=>i.loading='eager'));
   await sheet.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
   await sheet.evaluate(()=>document.fonts.ready);
   await sheet.waitForTimeout(250);
   await sheet.screenshot({path:path.join(out,`overview-${mode}.png`),fullPage:true});
   await sheet.close();
  }
  console.log('Gallery: '+path.join(out,'index.html'));
  if(errors.length)throw Error(errors.join('\n'));
 } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
