'use strict';
const target='https://getfri.vercel.app/app/';
chrome.runtime.onInstalled.addListener(()=>chrome.contextMenus.create({id:'fri-review',title:'Thêm lịch vào Fri…',contexts:['selection']}));
function review(text){if(typeof text!=='string'||text.length>1200||text.trim().length<5)return;return chrome.windows.create({url:target+'#fri-capture='+encodeURIComponent(text),type:'popup',width:480,height:720});}
chrome.action.onClicked.addListener(async tab=>{
 if(!tab.id||!/^https?:\/\//.test(tab.url||''))return;
 await chrome.scripting.executeScript({target:{tabId:tab.id},files:['source-intent.cjs','inline-capture.cjs','content.js']}).catch(()=>chrome.action.setBadgeText({tabId:tab.id,text:'!'}));
});
chrome.contextMenus.onClicked.addListener(info=>{if(info.menuItemId==='fri-review')void review(info.selectionText)});
chrome.runtime.onMessage.addListener((message,sender)=>{
 if(sender.id!==chrome.runtime.id||!sender.tab||sender.frameId!==0)return;
 if(message?.type==='fri-review')void review(message.text);
 if(message?.type==='fri-status')chrome.action.setBadgeText({tabId:sender.tab.id,text:message.enabled?'ON':''});
});
