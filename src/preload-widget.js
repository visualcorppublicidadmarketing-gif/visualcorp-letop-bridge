const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('designerWidget', {
  getState: () => ipcRenderer.invoke('widget:get-state'),
  saveConfig: (partial) => ipcRenderer.invoke('widget:save-config', partial),
  setExpanded: (expanded) => ipcRenderer.invoke('widget:set-expanded', Boolean(expanded)),
  hideWidget: () => ipcRenderer.invoke('widget:hide'),
  listJobs: () => ipcRenderer.invoke('widget:list-jobs'),
  completeJob: (payload) => ipcRenderer.invoke('widget:complete-job', payload),
  copyTiffName: (text) => ipcRenderer.invoke('widget:copy-tiff', String(text || '')),
  pasteClipboardImage: (payload) => ipcRenderer.invoke('widget:paste-image', payload),
  openJobSheet: (jobId) => ipcRenderer.invoke('widget:open-sheet', String(jobId || '')),
  listReturnedArts: () => ipcRenderer.invoke('widget:list-returned-arts'),
  markArtFixed: (payload) => ipcRenderer.invoke('widget:mark-art-fixed', payload),
  openArtLocation: (payload) => ipcRenderer.invoke('widget:open-art-location', payload),
  focusArtQueue: () => ipcRenderer.invoke('widget:focus-art-queue'),
  onStateUpdate: (callback) => subscribe('widget:state-updated', callback),
  onReturnedArtsUpdated: (callback) => subscribe('widget:returned-arts-updated', callback),
});
