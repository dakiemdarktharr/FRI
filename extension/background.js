'use strict';
const target='https://getfri.vercel.app/app/';
// Chrome refuses executeScript for a file that does not end in .js.
const scripts=['source-intent.js','inline-capture.js','content.js'];
chrome.runtime.onInstalled.addListener(()=>chrome.contextMenus.create({id:'fri-review',title:'Thêm lịch vào Fri…',contexts:['selection']}));
function review(text,sourceTimestamp){if(typeof text!=='string'||text.length>1200||text.trim().length<5)return;const age=Date.now()-Date.parse(sourceTimestamp);const stamp=Number.isFinite(age)&&age>=0&&age<=60000?'&fri-authored='+encodeURIComponent(sourceTimestamp):'';return chrome.windows.create({url:target+'#fri-capture='+encodeURIComponent(text)+stamp,type:'popup',width:480,height:720});}
chrome.action.onClicked.addListener(async tab=>{
 if(!tab.id||!/^https?:\/\//.test(tab.url||''))return;
 const site=new URL(tab.url).origin,origin=site+'/*',id='day-'+encodeURIComponent(site);
 try{
  // Look for the site, not the id: earlier versions gave a-b.example and a.b.example the same id.
  const existing=(await chrome.scripting.getRegisteredContentScripts()).filter(s=>s.matches.includes(origin)).map(s=>s.id);
  if(existing.length){await chrome.scripting.unregisterContentScripts({ids:existing});for(const t of await chrome.tabs.query({url:origin}))void chrome.tabs.sendMessage(t.id,{type:'fri-stop'}).catch(()=>{});await chrome.permissions.remove({origins:[origin]});return}
  if(!await chrome.permissions.request({origins:[origin]}))return;
  await chrome.scripting.registerContentScripts([{id,matches:[origin],js:scripts,runAt:'document_idle',persistAcrossSessions:true}]);
  for(const t of await chrome.tabs.query({url:origin}))await chrome.scripting.executeScript({target:{tabId:t.id},files:scripts});
 }catch{chrome.action.setBadgeText({tabId:tab.id,text:'!'})}
});
chrome.permissions.onRemoved.addListener(async()=>{
 for(const script of await chrome.scripting.getRegisteredContentScripts())if(!await chrome.permissions.contains({origins:script.matches}))await chrome.scripting.unregisterContentScripts({ids:[script.id]});
});
chrome.contextMenus.onClicked.addListener(info=>{if(info.menuItemId==='fri-review')void review(info.selectionText)});
chrome.runtime.onMessage.addListener((message,sender)=>{
 if(sender.id!==chrome.runtime.id||!sender.tab||sender.frameId!==0)return;
 if(message?.type==='fri-review')void review(message.text,message.sourceTimestamp);
 if(message?.type==='fri-status')chrome.action.setBadgeText({tabId:sender.tab.id,text:message.enabled?'ON':''});
});
