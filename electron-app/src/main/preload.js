const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('toolAPI', {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  openExternalUrl: (url) => ipcRenderer.invoke('app:open-external', url),

  getTracks: () => ipcRenderer.invoke('tracks:list'),
  createTrack: (track) => ipcRenderer.invoke('tracks:create', track),
  updateTrack: (trackId, patch) => ipcRenderer.invoke('tracks:update', { trackId, patch }),
  addTrackVideo: (trackId, videoInput) => ipcRenderer.invoke('tracks:add-video', { trackId, videoInput }),
  deleteTrackVideo: (trackId, videoId) => ipcRenderer.invoke('tracks:delete-video', { trackId, videoId }),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial) => ipcRenderer.invoke('settings:save', partial),
  testProvider: (provider) => ipcRenderer.invoke('providers:test', provider),

  getTools: () => ipcRenderer.invoke('tools:get'),
  addTool: (toolInput) => ipcRenderer.invoke('tools:add', toolInput),
  toggleToolEnabled: (toolId, enabled) => ipcRenderer.invoke('tools:toggle-enabled', { toolId, enabled }),
  scanTools: () => ipcRenderer.invoke('tools:scan'),
  prepareInstall: (toolId) => ipcRenderer.invoke('tools:prepare-install', toolId),
  installTool: (toolId) => ipcRenderer.invoke('tools:install', toolId),
  cancelInstall: () => ipcRenderer.invoke('tools:cancel-install'),
  onInstallLog: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('tools:install-log', listener);
    return () => ipcRenderer.removeListener('tools:install-log', listener);
  },

  getErrors: (trackId) => ipcRenderer.invoke('errors:list', trackId),
  logError: (payload) => ipcRenderer.invoke('errors:log', payload),

  sendChat: (payload) => ipcRenderer.invoke('chat:send', payload)
});
