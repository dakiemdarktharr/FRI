'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('friInline',{
 call:(action,value)=>ipcRenderer.invoke('fri:inline',action,value),
 onData:callback=>{ipcRenderer.on('fri:inline-data',(_event,value)=>callback(value))}
});
