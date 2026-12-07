const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  saveFile: (buffer, defaultName) => ipcRenderer.invoke('save-file', { buffer, defaultName }),
  /* used to stamp the build number in the corner of the window */
  appVersion: () => ipcRenderer.invoke('app-version'),
  saveBufferDirect: (buffer, filePath) => ipcRenderer.invoke('save-buffer-direct', { buffer, filePath }),
  onMenu: (handler) => {
    ipcRenderer.on('menu:undo', () => handler('undo'));
    ipcRenderer.on('menu:redo', () => handler('redo'));
  }
});
