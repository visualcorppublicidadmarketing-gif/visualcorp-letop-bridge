const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') {
    return () => {};
  }
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('letopBridge', {
  getState: () => ipcRenderer.invoke('bridge:get-state'),
  applySetupString: (raw) => ipcRenderer.invoke('bridge:apply-setup', raw),
  saveConfig: (partial) => ipcRenderer.invoke('bridge:save-config', partial),
  pickLetopExe: () => ipcRenderer.invoke('bridge:pick-exe'),
  refreshLetopStatus: () => ipcRenderer.invoke('bridge:refresh-status'),
  captureButtonPoint: (buttonKey) => ipcRenderer.invoke('bridge:capture-point', buttonKey),
  testButtonPoint: (buttonKey) => ipcRenderer.invoke('bridge:test-point', buttonKey),
  clearButtonPoint: (buttonKey) => ipcRenderer.invoke('bridge:clear-point', buttonKey),
  checkForUpdates: () => ipcRenderer.invoke('bridge:check-updates'),
  installUpdate: () => ipcRenderer.invoke('bridge:install-update'),
  clearLogs: () => ipcRenderer.invoke('bridge:clear-logs'),
  onStateChange: (callback) => subscribe('bridge:state-changed', callback),
  onLog: (callback) => subscribe('bridge:log-entry', callback),
  onUpdateStatus: (callback) => subscribe('update-status', callback),
});
