// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // DB
  getAll: (collection) => ipcRenderer.invoke('db:getAll', collection),
  insert: (collection, item) => ipcRenderer.invoke('db:insert', collection, item),
  update: (collection, id, updates) => ipcRenderer.invoke('db:update', collection, id, updates),
  remove: (collection, id) => ipcRenderer.invoke('db:remove', collection, id),
  reset: () => ipcRenderer.invoke('db:reset'),
  // Files & Print
  exportJSON: () => ipcRenderer.invoke('file:export'),
  printCurrent: () => ipcRenderer.invoke('print:current'),
});
