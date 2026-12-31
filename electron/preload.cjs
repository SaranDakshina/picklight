const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', { save: files => ipcRenderer.invoke('save', files), onOpen: fn => { ipcRenderer.on('open', (_, f) => fn(f)); ipcRenderer.send('ready'); }, onMenu: fn => ipcRenderer.on('menu', (_, m) => fn(m)) });
