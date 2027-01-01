const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('orionBrowser', {
  importBookmarks: () => ipcRenderer.invoke('bookmarks'),
  openExternal: (url) => ipcRenderer.send('external', url),
  onShortcut: (run) => {
    const handler = (_e, key) => run(key);
    ipcRenderer.on('shortcut', handler);
    return () => ipcRenderer.removeListener('shortcut', handler);
  },
  onOpenTab: (open) => {
    const handler = (_e, url) => open(url);
    ipcRenderer.on('open-tab', handler);
    return () => ipcRenderer.removeListener('open-tab', handler);
  },
});
