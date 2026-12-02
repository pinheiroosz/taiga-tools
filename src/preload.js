const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('arsenal', {
  state: () => ipcRenderer.invoke('state'),
  selectFolder: (id) => ipcRenderer.invoke('folder:select', id),
  createFolder: () => ipcRenderer.invoke('folder:create'),
  renameFolder: (id, name) => ipcRenderer.invoke('folder:rename', id, name),
  setFolderIcon: (id, icon) => ipcRenderer.invoke('folder:icon', id, icon),
  deleteFolder: (id) => ipcRenderer.invoke('folder:delete', id),
  launch: (id) => ipcRenderer.invoke('apps:launch', id),
  pick: () => ipcRenderer.invoke('apps:pick'),
  detect: () => ipcRenderer.invoke('apps:detect'),
  reorder: (from, to) => ipcRenderer.invoke('apps:reorder', from, to),
  renameApp: (id, name) => ipcRenderer.invoke('apps:rename', id, name),
  moveApp: (id, folderId) => ipcRenderer.invoke('apps:move', id, folderId),
  removeApp: (id) => ipcRenderer.invoke('apps:remove', id),
  removeRecent: (id) => ipcRenderer.invoke('recent:remove', id),
  clearRecent: () => ipcRenderer.invoke('recent:clear'),
  setClickThrough: (v) => ipcRenderer.invoke('win:clickthrough', !!v),
  restoreApp: (snap) => ipcRenderer.invoke('apps:restore', snap),
  resize: (h, w) => ipcRenderer.invoke('win:resize', h, w),
  hide: () => ipcRenderer.invoke('win:hide'),
  expand: (focus) => ipcRenderer.invoke('dock:expand', !!focus),
  collapse: () => ipcRenderer.invoke('dock:collapse'),
  center: () => ipcRenderer.invoke('win:center'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  dropFiles: (files) => ipcRenderer.invoke('apps:drop', Array.from(files).map((f) => webUtils.getPathForFile(f))),
  on: (channel, cb) => {
    if (['shown', 'will-hide', 'dock-state', 'refresh', 'launch', 'rename', 'rename-app'].includes(channel)) ipcRenderer.on(channel, (_e, ...a) => cb(...a));
  },
});
