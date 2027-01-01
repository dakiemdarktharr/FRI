const { contextBridge, ipcRenderer } = require('electron');
const argument = name => process.argv.find(a => a.startsWith(`--fri-${name}=`))?.split('=').slice(1).join('=');
// Electron puts its own English prefix before messages meant for the user.
const invoke = (...args) => ipcRenderer.invoke(...args).catch(error => { throw Error(error.message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '')); });
const subscribe = (channel, callback) => {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};
contextBridge.exposeInMainWorld('friDesktop', {
  platform: process.platform,
  version: argument('version'),
  material: argument('material'),
  windowAction: action => invoke('fri:window', action),
  setGlass: enabled => invoke('fri:glass', enabled),
  openExternal: url => invoke('fri:external', url),
  loadState:()=>invoke('fri:load-state'),
  saveState:(base,next,replace=false)=>invoke('fri:save-state',base,next,replace),
  openUsageGuide:()=>invoke('fri:guide-open'),
  finishUsageGuide:action=>invoke('fri:guide-finish',action),
  takeStartAction:()=>invoke('fri:take-start-action'),
  openMeetingAgent:()=>invoke('fri:meeting-open'),
  openInlineAssistant:()=>invoke('fri:inline-open'),
  createInlineEvent:(input,text)=>invoke('fri:inline-create',input,text),
  onMeetingReview:callback=>subscribe('fri:meeting-review',callback),
  createWidget:()=>invoke('fri:widget'),
  service:(action,input)=>invoke('fri:service',action,input),
  onState:callback=>subscribe('fri:state',callback),
  checkUpdates: () => invoke('fri:updates','check'),
  updateAction: action => invoke('fri:updates',action),
  onUpdateState: callback => subscribe('fri:update-state', callback),
  onCommand: callback => subscribe('fri:command', callback),
  onWindowState: callback => subscribe('fri:window-state', callback)
});
