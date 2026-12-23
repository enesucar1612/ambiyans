const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('amb', {
  on: (ch, cb) => ipcRenderer.on(ch, (e, d) => cb(d)),
  cmd: (c, a) => ipcRenderer.send('cmd', c, a),
  staticWall: dataURL => ipcRenderer.invoke('staticWall', dataURL),
  restoreWall: () => ipcRenderer.invoke('restoreWall'),
  report: () => ipcRenderer.invoke('report'),
  hiArt: () => ipcRenderer.invoke('hiArt'),
  records: () => ipcRenderer.invoke('records:list'),
  addRecord: url => ipcRenderer.invoke('records:add', url),
  removeRecord: id => ipcRenderer.invoke('records:remove', id),
  playRecord: id => ipcRenderer.invoke('records:play', id),
  updateRecord: (id, patch) => ipcRenderer.invoke('records:update', id, patch),
  pickView: () => ipcRenderer.invoke('room:pickView'),
});
