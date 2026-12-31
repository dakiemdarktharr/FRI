'use strict';
const https=require('node:https'),dns=require('node:dns/promises'),net=require('node:net');
function publicAddress(ip){
 if(net.isIP(ip)===4){const [a,b,c]=ip.split('.').map(Number);return !(a===0||a===10||a===127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19)||a===192&&b===0||a===198&&b===51&&c===100||a===203&&b===0&&c===113||a>=224)}
 return net.isIP(ip)===6&&/^[23][0-9a-f]{3}:/i.test(ip)&&!/^2001:(0{1,4}:|0?db8:)/i.test(ip)&&!/^2002:/i.test(ip);
}
const canceled=()=>Object.assign(Error('Đã dừng đọc nguồn.'),{code:'FRI_SOURCE_CANCELLED'});
function abortable(work,signal){
 if(!signal)return work;if(signal.aborted)return Promise.reject(canceled());
 return new Promise((resolve,reject)=>{const abort=()=>reject(canceled());signal.addEventListener('abort',abort,{once:true});work.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort))});
}
async function validateSourceUrl(input,{signal}={}){
 if(signal?.aborted)throw canceled();
 if(typeof input!=='string'||input.length>2048)throw Error('Dùng liên kết lịch công khai bắt đầu bằng https://.');const url=new URL(input);if(url.protocol!=='https:'||url.username||url.password||url.port&&url.port!=='443'||url.hostname==='localhost')throw Error('Dùng liên kết lịch công khai bắt đầu bằng https://.');
 let dnsTimer;const addresses=await abortable(Promise.race([dns.lookup(url.hostname,{all:true}),new Promise((_,reject)=>{dnsTimer=setTimeout(()=>reject(Error('Tìm địa chỉ của nguồn quá lâu. Hãy thử lại.')),5000)})]),signal).finally(()=>clearTimeout(dnsTimer));if(signal?.aborted)throw canceled();if(!addresses.length||addresses.some(a=>!publicAddress(a.address)))throw Error('Không hỗ trợ địa chỉ trong mạng riêng hoặc mạng nội bộ.');
 return {url,addresses};
}
async function readPublicDetails(input,depth=0,{signal}={}){
 const {url,addresses}=await validateSourceUrl(input,{signal});
 return new Promise((resolve,reject)=>{let settled=false,timer,request;const abort=()=>{request?.destroy();end(canceled())},end=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);error?reject(error):resolve(value)};
  if(signal?.aborted){end(canceled());return}signal?.addEventListener('abort',abort,{once:true});
  request=https.get(url,{agent:false,lookup:(_host,options,cb)=>options.all?cb(null,addresses):cb(null,addresses[0].address,addresses[0].family),headers:{accept:'text/calendar, application/ld+json, text/html;q=0.8, text/plain;q=0.7','user-agent':'FRI/0.3 calendar import'}},response=>{
   if(signal?.aborted){response.resume();end(canceled());return}
   if([301,302,303,307,308].includes(response.statusCode)&&response.headers.location){response.resume();if(depth>=5){end(Error('Liên kết này chuyển hướng quá nhiều lần.'));return}let next;try{next=new URL(response.headers.location,url).href}catch{end(Error('Invalid source redirect'));return}readPublicDetails(next,depth+1,{signal}).then(v=>end(null,v),e=>end(e));return}
   if([401,403].includes(response.statusCode)){response.resume();end(null,{state:'sign-in',url:url.href,text:'',status:response.statusCode});return}
   if(response.statusCode<200||response.statusCode>=300){response.resume();end(Error('Nguồn này không mở được (HTTP '+response.statusCode+').'));return}
   let length=0,chunks=[];response.on('data',chunk=>{length+=chunk.length;if(length>2*1024*1024){request.destroy();end(Error('Trang này quá lớn. Mở một phần lịch nhỏ hơn.'))}else chunks.push(chunk)});response.on('end',()=>{const text=Buffer.concat(chunks).toString('utf8'),login=/<input\b[^>]*type\s*=\s*["']?password/i.test(text)||/\/(login|signin|auth)(\/|\.|\?|$)/i.test(url.pathname);end(null,{state:login?'sign-in':'ready',url:url.href,text:login?'':text,contentType:response.headers['content-type']||''})});response.on('error',()=>end(Error('Không tải được nguồn.')))
  });timer=setTimeout(()=>{request.destroy();end(Error('Tải nguồn quá lâu. Hãy thử lại.'))},10000);request.on('error',()=>end(signal?.aborted?canceled():Error('Không tải được nguồn.')));
 });
}
async function readPublicSource(input,options){const result=await readPublicDetails(input,0,options);if(result.state!=='ready')throw Error('Đăng nhập để đọc nguồn này.');return result.text}
module.exports={publicAddress,readPublicSource,readPublicDetails,validateSourceUrl};
