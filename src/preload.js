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
  getDailyPrintLog: () => ipcRenderer.invoke('bridge:get-daily-print-log'),
  applySetupString: (raw) => ipcRenderer.invoke('bridge:apply-setup', raw),
  saveConfig: (partial) => ipcRenderer.invoke('bridge:save-config', partial),
  selectPrinterTarget: (targetId) => ipcRenderer.invoke('bridge:select-printer-target', targetId),
  createProgramProfile: (label) => ipcRenderer.invoke('bridge:create-program-profile', label),
  selectProgramProfile: (profileId) => ipcRenderer.invoke('bridge:select-program-profile', profileId),
  deleteProgramProfile: (profileId) => ipcRenderer.invoke('bridge:delete-program-profile', profileId),
  listOpenWindows: () => ipcRenderer.invoke('bridge:list-windows'),
  selectTargetWindow: (winInfo) => ipcRenderer.invoke('bridge:select-target-window', winInfo),
  focusTargetApp: () => ipcRenderer.invoke('bridge:focus-app'),
  pickLetopExe: () => ipcRenderer.invoke('bridge:pick-exe'),
  pickLogFolder: () => ipcRenderer.invoke('bridge:pick-log-folder'),
  refreshLetopStatus: () => ipcRenderer.invoke('bridge:refresh-status'),
  refreshTelemetry: () => ipcRenderer.invoke('bridge:refresh-telemetry'),
  restartAsAdmin: () => ipcRenderer.invoke('bridge:restart-as-admin'),
  exportReaDiagnostics: () => ipcRenderer.invoke('bridge:export-rea-diagnostics'),
  captureButtonPoint: (buttonKey) => ipcRenderer.invoke('bridge:capture-point', buttonKey),
  testButtonPoint: (buttonKey) => ipcRenderer.invoke('bridge:test-point', buttonKey),
  clearButtonPoint: (buttonKey) => ipcRenderer.invoke('bridge:clear-point', buttonKey),
  saveCustomMacro: (macro) => ipcRenderer.invoke('bridge:save-macro', macro),
  deleteCustomMacro: (macroId) => ipcRenderer.invoke('bridge:delete-macro', macroId),
  captureMacroPoint: (macroId) => ipcRenderer.invoke('bridge:capture-macro-point', macroId),
  testCustomMacro: (macroId) => ipcRenderer.invoke('bridge:test-macro', macroId),

  // v2.1.0 capabilities
  captureScreenshot: () => ipcRenderer.invoke('bridge:capture-screenshot'),
  saveSequence: (sequence) => ipcRenderer.invoke('bridge:save-sequence', sequence),
  deleteSequence: (sequenceId) => ipcRenderer.invoke('bridge:delete-sequence', sequenceId),
  runSequence: (sequenceId) => ipcRenderer.invoke('bridge:run-sequence', sequenceId),
  checkPopupsNow: () => ipcRenderer.invoke('bridge:check-popups'),
  dismissAlert: () => ipcRenderer.invoke('bridge:dismiss-alert'),
  registerCleaning: (options) => ipcRenderer.invoke('bridge:register-cleaning', options),
  logMeters: (amount) => ipcRenderer.invoke('bridge:log-meters', amount),
  logWaste: (payload) => ipcRenderer.invoke('bridge:log-waste', payload),
  clearWasteLog: () => ipcRenderer.invoke('bridge:clear-waste-log'),
  saveShiftChecklist: (payload) => ipcRenderer.invoke('bridge:save-shift-checklist', payload),
  saveHandsFree: (payload) => ipcRenderer.invoke('bridge:save-hands-free', payload),
  clearAuditLog: () => ipcRenderer.invoke('bridge:clear-audit-log'),

  // Flexibility & diagnostics
  applyRipPreset: (presetId) => ipcRenderer.invoke('bridge:apply-rip-preset', presetId),
  exportPrinterProfile: () => ipcRenderer.invoke('bridge:export-printer-profile'),
  importPrinterProfile: () => ipcRenderer.invoke('bridge:import-printer-profile'),
  exportFullBackup: () => ipcRenderer.invoke('bridge:export-full-backup'),
  importFullBackup: () => ipcRenderer.invoke('bridge:import-full-backup'),
  forceReconnect: () => ipcRenderer.invoke('bridge:force-reconnect'),
  notifyNetworkOnline: () => ipcRenderer.invoke('bridge:network-online'),
  launchRipApp: () => ipcRenderer.invoke('bridge:launch-rip'),
  saveLoadedRoll: (payload) => ipcRenderer.invoke('bridge:save-loaded-roll', payload),
  runDiagnostics: () => ipcRenderer.invoke('bridge:run-diagnostics'),
  runHardwareAudit: () => ipcRenderer.invoke('bridge:run-hardware-audit'),
  uploadHardwareAudit: () => ipcRenderer.invoke('bridge:upload-hardware-audit'),
  saveHardwareUsage: (payload) => ipcRenderer.invoke('bridge:save-hardware-usage', payload),
  openExternal: (url) => ipcRenderer.invoke('bridge:open-external', url),
  testE2eConnection: () => ipcRenderer.invoke('bridge:test-e2e-connection'),

  // v2.4.0 capabilities
  runSafeCleanup: (options) => ipcRenderer.invoke('bridge:run-safe-cleanup', options),
  cancelScheduledPower: () => ipcRenderer.invoke('bridge:cancel-scheduled-power'),
  sendWakeOnLan: (payload) => ipcRenderer.invoke('bridge:send-wake-lan', payload),
  submitSupportTicket: (payload) => ipcRenderer.invoke('bridge:submit-support-ticket', payload),
  regenerateLanToken: () => ipcRenderer.invoke('bridge:regenerate-lan-token'),
  toggleLanServer: (payload) => ipcRenderer.invoke('bridge:toggle-lan-server', payload),

  // v2.5.0 frictionless connection
  startQrConnect: () => ipcRenderer.invoke('bridge:start-qr-connect'),
  cancelQrConnect: () => ipcRenderer.invoke('bridge:cancel-qr-connect'),
  connectWithGoogle: () => ipcRenderer.invoke('bridge:connect-with-google'),
  unlinkLocalDevice: () => ipcRenderer.invoke('bridge:unlink-local-device'),

  // v2.6.0 Deck & Routines
  pickFolder: () => ipcRenderer.invoke('bridge:pick-folder'),
  toggleTts: () => ipcRenderer.invoke('bridge:toggle-tts'),
  addRoutineTemplate: (templateKey) => ipcRenderer.invoke('bridge:add-routine-template', templateKey),

  // v2.8.0 Network, Tailscale, SMB Drives, Metrics & Approved Packages
  getNetworkOverview: () => ipcRenderer.invoke('bridge:get-network-overview'),
  connectRemoteOffice: (payload) => ipcRenderer.invoke('bridge:connect-remote-office', payload),
  setViewMode: (mode) => ipcRenderer.invoke('bridge:set-view-mode', mode),
  openShortcutFolder: () => ipcRenderer.invoke('bridge:open-shortcut-folder'),
  saveSmbMount: (payload) => ipcRenderer.invoke('bridge:save-smb-mount', payload),
  deleteSmbMount: (target) => ipcRenderer.invoke('bridge:delete-smb-mount', target),
  mountSmbDrive: (target) => ipcRenderer.invoke('bridge:mount-smb-drive', target),
  mountCloudShare: (payload) => ipcRenderer.invoke('bridge:mount-cloud-share', payload),
  mountAllCloudShares: () => ipcRenderer.invoke('bridge:mount-all-cloud-shares'),
  sendFleetMessage: (payload) => ipcRenderer.invoke('bridge:send-fleet-message', payload),
  saveHotFolders: (foldersList) => ipcRenderer.invoke('bridge:save-hotfolders', foldersList),
  launchWorkspacePreset: (presetKey) => ipcRenderer.invoke('bridge:launch-workspace-preset', presetKey),
  quickItHelp: (note) => ipcRenderer.invoke('bridge:quick-it-help', note),
  scanStaleRips: (payload) => ipcRenderer.invoke('bridge:scan-stale-rips', payload),
  cleanStaleRips: (payload) => ipcRenderer.invoke('bridge:clean-stale-rips', payload),
  backupDesignFolder: (payload) => ipcRenderer.invoke('bridge:backup-design-folder', payload),
  unmountSmbDrive: (letter) => ipcRenderer.invoke('bridge:unmount-smb-drive', letter),
  openDriveFolder: (target) => ipcRenderer.invoke('bridge:open-drive-folder', target),
  installApprovedPackage: (packageId) => ipcRenderer.invoke('bridge:install-approved-package', packageId),

  generateQrSvg: (text) => ipcRenderer.invoke('bridge:generate-qr-svg', text),
  checkForUpdates: () => ipcRenderer.invoke('bridge:check-updates'),
  installUpdate: () => ipcRenderer.invoke('bridge:install-update'),
  clearLogs: () => ipcRenderer.invoke('bridge:clear-logs'),
  onStateChange: (callback) => subscribe('bridge:state-changed', callback),
  onLog: (callback) => subscribe('bridge:log-entry', callback),
  onUpdateStatus: (callback) => subscribe('update-status', callback),
  onTtsAnnounce: (callback) => subscribe('bridge:tts-announce', callback),
  onFleetMessage: (callback) => subscribe('bridge:fleet-message', callback),
  onHotFolderEvent: (callback) => subscribe('bridge:hotfolder-event', callback),
});

contextBridge.exposeInMainWorld('vcBridge', {
  openExternal: (url) => ipcRenderer.invoke('bridge:open-external', url),
  saveHardwareUsage: (payload) => ipcRenderer.invoke('bridge:save-hardware-usage', payload),
  runSafeCleanup: (options) => ipcRenderer.invoke('bridge:run-safe-cleanup', options),
  submitSupportTicket: (payload) => ipcRenderer.invoke('bridge:submit-support-ticket', payload),
  startQrConnect: () => ipcRenderer.invoke('bridge:start-qr-connect'),
  cancelQrConnect: () => ipcRenderer.invoke('bridge:cancel-qr-connect'),
  connectWithGoogle: () => ipcRenderer.invoke('bridge:connect-with-google'),
  unlinkLocalDevice: () => ipcRenderer.invoke('bridge:unlink-local-device'),
  pickFolder: () => ipcRenderer.invoke('bridge:pick-folder'),
  toggleTts: () => ipcRenderer.invoke('bridge:toggle-tts'),
  addRoutineTemplate: (templateKey) => ipcRenderer.invoke('bridge:add-routine-template', templateKey),
  getNetworkOverview: () => ipcRenderer.invoke('bridge:get-network-overview'),
  connectRemoteOffice: (payload) => ipcRenderer.invoke('bridge:connect-remote-office', payload),
  setViewMode: (mode) => ipcRenderer.invoke('bridge:set-view-mode', mode),
  openShortcutFolder: () => ipcRenderer.invoke('bridge:open-shortcut-folder'),
  saveSmbMount: (payload) => ipcRenderer.invoke('bridge:save-smb-mount', payload),
  deleteSmbMount: (target) => ipcRenderer.invoke('bridge:delete-smb-mount', target),
  mountSmbDrive: (target) => ipcRenderer.invoke('bridge:mount-smb-drive', target),
  mountCloudShare: (payload) => ipcRenderer.invoke('bridge:mount-cloud-share', payload),
  mountAllCloudShares: () => ipcRenderer.invoke('bridge:mount-all-cloud-shares'),
  sendFleetMessage: (payload) => ipcRenderer.invoke('bridge:send-fleet-message', payload),
  saveHotFolders: (foldersList) => ipcRenderer.invoke('bridge:save-hotfolders', foldersList),
  launchWorkspacePreset: (presetKey) => ipcRenderer.invoke('bridge:launch-workspace-preset', presetKey),
  quickItHelp: (note) => ipcRenderer.invoke('bridge:quick-it-help', note),
  scanStaleRips: (payload) => ipcRenderer.invoke('bridge:scan-stale-rips', payload),
  cleanStaleRips: (payload) => ipcRenderer.invoke('bridge:clean-stale-rips', payload),
  backupDesignFolder: (payload) => ipcRenderer.invoke('bridge:backup-design-folder', payload),
  unmountSmbDrive: (letter) => ipcRenderer.invoke('bridge:unmount-smb-drive', letter),
  openDriveFolder: (target) => ipcRenderer.invoke('bridge:open-drive-folder', target),
  installApprovedPackage: (packageId) => ipcRenderer.invoke('bridge:install-approved-package', packageId),
  generateQrSvg: (text) => ipcRenderer.invoke('bridge:generate-qr-svg', text),
});
