'use strict';
const {shell,BrowserWindow,Notification,session}=require('electron');
async function json(url){const response=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error',credentials:'omit'});if(!response.ok)throw Error('Dịch vụ đang không hoạt động. Hãy thử lại sau.');const text=await response.text();if(text.length>1024*1024)throw Error('Dịch vụ trả về quá nhiều dữ liệu.');return JSON.parse(text)}
const short=(s,max=100)=>{if(typeof s!=='string'||!s.trim()||s.length>max)throw Error('Nhập một giá trị hợp lệ.');return s.trim()};
function createServices({store,changed}){
 const sourceActions=require('./source-actions.cjs').createSourceActions({store,changed});
 const maps=require('./maps.cjs').createMap();
 const spotify=require('./spotify.cjs').createSpotify({directory:require('electron').app.getPath('userData'),safeStorage:require('electron').safeStorage,openExternal:shell.openExternal,changed});
 const electron=require('electron'), ai=require('./ai-import.cjs').createAI({directory:electron.app.getPath('userData'),crypto:electron.safeStorage});
 const sources=require('./source-browser.cjs').createSourceBrowser({directory:electron.app.getPath('userData')});
 const app=require('electron').app,path=require('node:path');
 const day=require('./day-service.cjs').createDayService({store,changed,configFile:app.isPackaged?path.join(app.getPath('userData'),'day.env'):path.join(__dirname,'.env.day')});
 let weatherGeneration=0,refreshing=false,lastRefreshAttempt=0;const lastCall=new Map();
 async function setting(key,value){const base=store.read().state,next=structuredClone(base);next.settings[key]=value;await store.commit(base,next);changed()}
 const reminderModule=require('./reminder-ledger.cjs');
 const reminders=reminderModule.createReminderService({store,ledger:reminderModule.createReminderLedger({directory:app.getPath('userData'),crypto:electron.safeStorage}),supported:()=>Notification.isSupported(),notify:(task,settings)=>new Notification({title:'FRI · Sắp đến giờ',silent:settings.sounds===false,body:settings.reminderDetails?task.title+' · '+task.time:'Bạn có một lịch hẹn sắp bắt đầu. Mở FRI để xem.'}).show(),blocked:()=>new Notification({title:'FRI · Chưa gửi được lời nhắc',body:'Có lịch sắp đến giờ nhưng FRI không ghi được sổ lời nhắc. Mở FRI để xem lịch, hoặc xuất lịch sang ứng dụng khác để được nhắc.'}).show()});reminders.start();
 const weatherTimer=setInterval(async()=>{const w=store.read().state?.settings?.weather;if(!w||refreshing||Date.now()-w.fetchedAt<1800000||Date.now()-lastRefreshAttempt<300000)return;refreshing=true;lastRefreshAttempt=Date.now();try{await api.call('weather-forecast',{name:w.city,latitude:w.latitude,longitude:w.longitude})}catch{}finally{refreshing=false}},60000);weatherTimer.unref();
 const api={stop(){reminders.stop();clearInterval(weatherTimer);maps.close();spotify.stop();sources.close()},async call(action,input){
  if(action==='ai-status')return ai.status();
  if(action==='source-action')return sourceActions.call(input);
  if(action==='ai-extract')return ai.extract(input);
  if(action==='ai-config'){const fs=require('node:fs/promises');try{await fs.access(ai.configPath)}catch{await fs.writeFile(ai.configPath,JSON.stringify({provider:'openai',apiKey:'',model:require('./ai-import.cjs').DEFAULT_MODEL,enabled:true},null,2))}await shell.openPath(ai.configPath);return true}
  if(action==='source-read')return sources.read(input);
  if(action==='source-related')return sources.related(input);
  if(action==='source-cancel'){ai.cancel();sources.close();return true}
  if(action==='source-open')return sources.open(input);
  if(action==='source-sessions')return sources.list();
  if(action==='source-forget')return sources.forget(input);
  if(['day-status','day-analyze','day-apply'].includes(action))return day.call(action,input);
  if(action.startsWith('weather-')&&action!=='weather-disconnect'){const now=Date.now();if(now-(lastCall.get(action)||0)<750)throw Error('Đợi một chút rồi thử lại.');lastCall.set(action,now)}
  if(action==='read-source')return require('./public-source.cjs').readPublicSource(input);
  if(action==='ocr')return require('./ocr.cjs').recognize(input,require('electron').app.getPath('userData'));
  if(action==='document-text')return require('./document-text.cjs').readDocument(input);
  if(action==='weather-search'){const name=short(input);const data=await json('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(name)+'&count=5&language=en&format=json');return (data.results||[]).map(p=>({id:p.id,name:p.name,country:p.country,latitude:p.latitude,longitude:p.longitude,timezone:p.timezone}))}
  if(action==='weather-forecast'){if(!input||!Number.isFinite(input.latitude)||!Number.isFinite(input.longitude)||Math.abs(input.latitude)>90||Math.abs(input.longitude)>180)throw Error('Chọn một thành phố.');const generation=++weatherGeneration,city=short(input.name),data=await json('https://api.open-meteo.com/v1/forecast?latitude='+input.latitude+'&longitude='+input.longitude+'&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1');if(!Number.isFinite(data.current?.temperature_2m))throw Error('Chưa có dự báo cho nơi này.');const value={city,latitude:input.latitude,longitude:input.longitude,temperature:data.current.temperature_2m,code:data.current.weather_code,time:data.current.time,timezone:data.timezone,high:data.daily.temperature_2m_max[0],low:data.daily.temperature_2m_min[0],fetchedAt:Date.now()};if(generation!==weatherGeneration)return null;await setting('weather',value);return value}
  if(action==='weather-disconnect'){weatherGeneration++;await setting('weather',null);return true}
  if(action==='maps-search'){const name=short(input);const data=await json('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(name)+'&count=5&language=en&format=json');return (data.results||[]).map(p=>({name:p.name,country:p.country,latitude:p.latitude,longitude:p.longitude}))}
  if(action==='maps-disconnect'){await maps.disconnect();await setting('mapsLocation',null);await setting('mapsRegion',null);return true}
  if(action.startsWith('spotify-'))return spotify.call(action,input);
  if(action==='maps'){let location=input;if(typeof input==='string'){const saved=store.read().state.settings.mapsLocation;if(saved&&saved.name===input)location=saved;else location=(await api.call('maps-search',input))[0]}
   if(!location||!Number.isFinite(location.latitude)||!Number.isFinite(location.longitude)||Math.abs(location.latitude)>90||Math.abs(location.longitude)>180)throw Error('Chọn một thành phố trong kết quả.');location={name:short(location.name),latitude:location.latitude,longitude:location.longitude};maps.open(location);await setting('mapsLocation',location);await setting('mapsRegion',location.name);return true}

  throw Error('Unknown service');
 }};return api;
}
module.exports={createServices,json};
