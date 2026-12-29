const electronModule = (() => {
  try {
    const mod = require('electron');
    return mod && typeof mod === 'object' && mod.app ? mod : null;
  } catch {
    return null;
  }
})();
const { app, BrowserWindow, WebContentsView, clipboard, Tray, Menu, nativeImage, ipcMain, dialog, shell, safeStorage, powerMonitor, globalShortcut, Notification, desktopCapturer, screen } = electronModule || {};
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const http = require('http');
const dgram = require('dgram');
const { StringDecoder } = require('string_decoder');
const { execFile, spawn } = require('child_process');
const { pathToFileURL } = require('node:url');
const WebSocket = require('ws');
const { createClient } = require('@supabase/supabase-js');
const QRCode = require('qrcode');
const { autoUpdater } = electronModule ? require('electron-updater') : { autoUpdater: null };
const { parseShortPairingCode, normalizeEnrollmentResponse } = require('./pairing');
const { createDesignerWidgetController } = require('./designer-widget-window');
const { normalizeWidgetConfig } = require('./designer-widget-model');
const { autoJoinTailscale, joinTailscaleWithPin, normalizeTailnetDnsSuffix, requestTailscalePin } = require('./tailscale-pin');
const { VISUAL_CORP_TEAM, isPrinterStationRole, isLikelyNonPrinterStationName, findTeamMemberByName } = require('./team-directory');
const { MODULE_CATALOG, resolveActiveModules } = require('./module-registry');
const {
  executeRemoteScript,
  isSuperadminEmail,
  canSenderDispatchToTarget,
  validateRemoteScriptDispatch,
} = require('./remote-script-runner');
const SUPERADMIN_DEVICE_IDS = new Set(['6125555e-80f3-4975-a6e4-b6e858f7d6d7']);
const { createDailyPrintLog } = require('./daily-print-log');
const {
  DEFAULT_CONSUMABLES_CATALOG,
  normalizeMaterialItemKey,
} = require('./production-intelligence');
const { parsePrintExpTelemetry } = require('./printexp-parser');
const { createPrintTimeLearner, normalizeJobNameForMatch, formatDurationHuman } = require('./print-time-learner');
const { exportDailyReport, exportArtRegistry } = require('./report-exporter');
const { readRecentRipDiskLogsAsync } = require('./rip-log-reader');
const {
  matchPrnFilesToArts,
  computeMaterialWasteReport,
  extractCriticalRipAlerts,
  buildRipOrderSyncProposals,
} = require('./rip-intelligence');
const {
  ALL_ASSIGNABLE_LETTERS,
  isTailscaleIp,
  detectLocalNetworkSummary,
  sanitizeCorporateEmail,
  sanitizeTailscaleAuthKey,
  validateDriveLetter,
  normalizeUncPath,
  getShortcutFolderDir,
  findExistingMappingForShare,
  validateUncPath,
  extractUncHost,
  resolveShareUncPath,
  resolveBestShareRoute,
  checkTcpPort,
  translateWindowsSmbError,
  runDiskPreflightDiagnostics,
  shareLocalFolderOverSmb,
  sanitizeSmbMounts,
  getLiveSystemMetrics,
  getSystemDriveSpace,
  getTailscaleStatus,
  getTailscaleEnrollmentStatus,
  runTailscaleUp,
  waitForTailscaleOnline,
  listActiveSmbMappings,
  getUsedDriveLettersFromSystem,
  mountSmbDrive,
  mountSmbDriveSmart,
  unmountSmbDrive,
  mountNativeWebDavDrive,
  saveSmbCredentialLocal,
  detectLocalRustDeskInstalled,
  detectLocalParsecPeerId,
  buildRustDeskProvisionScript,
  launchRustDeskDirect,
  launchWindowsRdp,
  resolveParsecLaunchTarget,
} = require('./network-drives');
const {
  listRemotePlaybooks,
} = require('./remote-playbooks');
const {
  APPROVED_PACKAGES,
  listApprovedPackages,
  resolveApprovedPackage,
  buildWingetInstallArgs,
  checkWingetAvailable,
  installApprovedPackage,
  verifyFileSha256,
  installVerifiedCustomApp,
} = require('./approved-packages');
const {
  isPrintDesignFile,
  sanitizeHotFolders,
  HotFolderWatcher,
  extractOrderCodeFromFilename,
  scanStaleRipFiles,
  cleanStaleRipFiles,
  syncBackupFolderIncremental,
  syncBackupFolderIncrementalAsync,
  listRecentShareFiles,
} = require('./hotfolders');
const {
  MATERIAL_CODES,
  getLocalQueueDateKey: getArtQueueDateKey,
  parseArtFilename,
  matchPcRoleMapping,
  resolveOriginTags,
  sanitizeDesignerLabel,
  readTiffHeaderFromBuffer,
  readTiffHeaderMeta,
} = require('./art-nomenclature');
const {
  sanitizeGoogleProfile,
  mapAccessToControlProfile,
} = require('./role-profile-mapper');
const { captureWithDesktopFallback } = require('./remote-screenshot');
const {
  scanArtQueueRoot,
  ArtStabilityTracker,
  computeArtFileKey,
  detectNewPendingArtsForPrinter,
  purgeOldDailyCache,
  generateWebpThumbnail,
  autoDetectArtQueueDir,
  shutdownThumbUtilityWorker,
  createArtQueueService,
} = require('./art-queue-worker');
const {
  resolveExplorerPath,
  sanitizeEntryName,
  listDirectory: listExplorerDirectory,
  getExplorerThumbnail,
  createFolder: createExplorerFolder,
  renameEntry: renameExplorerEntry,
  moveEntries: moveExplorerEntries,
  copyEntries: copyExplorerEntries,
  deleteEntries: deleteExplorerEntries,
  inspectThumbCache,
  cleanThumbCache,
} = require('./art-explorer');
const { createHealthTelemetryTracker } = require('./health-telemetry');
const {
  DEFAULT_GATEWAY_PORT,
  createRemoteFileGateway,
  createRemoteExplorerClient,
  createRemotePcExplorerClient,
} = require('./remote-file-gateway');
const {
  findRcloneExe,
  isWinFspInstalled,
  normalizeDriveLetter,
  createRcloneMountManager,
} = require('./rclone-mount');
const {
  detectUpscalerEngines,
  installRealEsrganEngine,
  inspectStudioSource,
  exportStudioTiff,
  optimizeExistingTiff,
  loadStudioRegistry,
  updateStudioRegistryLink,
} = require('./tiff-studio');
const {
  ENHANCER_PRESETS,
  inspectEnhancerSource,
  previewImageAdjustments,
  enhanceImage,
  cancelActiveEnhancerJob,
} = require('./image-enhancer');
const {
  PC_USAGE_ROLES,
  sanitizeUsageRole,
  normalizeHardwareLabel,
  extractPhysicalHardwareParts,
  computeHardwareFingerprint,
  diffItemMultiset,
  computeHardwareDiff,
  evaluateHardwareAudit,
} = require('./hardware-audit');
const {
  VALID_BUTTON_KEYS,
  VALID_TILE_ICONS,
  VALID_TILE_COLORS,
  VALID_MACRO_TYPES,
  VALID_SYSTEM_ACTIONS,
  VALID_STEP_TYPES,
  STEP_TYPES_WITHOUT_TARGET,
  VALID_TRIGGER_TYPES,
  ROUTINE_TEMPLATES,
  sanitizePoint,
  normalizeSafeFolderPath,
  sanitizeCustomMacro,
  sanitizeSequenceStep,
  sanitizeMacroSequence,
  getPublicMacrosSummary,
  getPublicSequencesSummary,
  buildRoutineTemplate,
  applyRoutineTemplate,
} = require('./macros-routines');
const {
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  LAN_DISCOVERY_PORT,
  EXTERNAL_URL_WHITELIST,
  isAllowedExternalUrl,
  sanitizeDeviceName,
  isRetryableAuthError,
  isAuthFailureError,
  computeReconnectDelayMs,
  sleepSyncMs,
  writeFileAtomicWithBackup,
  isHeartbeatStale,
  getNetworkInterfacesSignature,
  normalizeMacAddress,
  buildWakeOnLanPacket,
  sendWakeOnLan,
  getLanIpv4Addresses,
  resolveSupabaseCredentials,
  buildLanDiscoveryPayload,
  generateQrSvgSync,
} = require('./lan-utils');

const WebSocketTransport = typeof globalThis.WebSocket !== 'undefined' ? globalThis.WebSocket : WebSocket;

const APP_USER_MODEL_ID = 'com.visualcorp.letopbridge';
const APP_DISPLAY_NAME = 'Visual Corp Control';
const SUITE_APP_BASE_URL = 'https://visualcorp-suite.vercel.app';
const QR_POLL_INTERVAL_MS = 2500;
const GOOGLE_AUTH_TIMEOUT_MS = 300000;
const VALID_REMOTE_ACTIONS = new Set([
  'play', 'pause_resume', 'cancel', 'ping', 'custom_macro', 'rename_printer', 'run_sequence', 'trigger',
  'focus_app', 'inspect_app', 'capture_screenshot', 'bridge_diagnostics', 'run_maintenance', 'dismiss_alert', 'hardware_audit',
  'pc_cleanup', 'pc_power', 'wake_lan', 'reconnect_cloud_shares', 'list_w_files',
  'trigger_update', 'one_click_setup', 'configure_bridge',
]);
const VALID_REMOTE_SOURCES = new Set([
  'web', 'android-button', 'android-volume-1x', 'android-volume-2x', 'android-volume-3x',
]);
const REMOTE_SCREENSHOT_MAX_LENGTH = 480000;
const RIP_CONTROL_LABELS = new Set([
  'print', 'start print', 'test print', 'start', 'pause', 'resume', 'continue', 'stop', 'cancel', 'reset',
  'clean', 'cleaning', 'head cleaning', 'nozzle check', 'nozzle test', 'home', 'feed', 'load', 'unload',
  'print settings', 'speed', 'ink', 'imprimir', 'iniciar', 'pausa', 'pausar', 'continuar', 'reanudar',
  'detener', 'cancelar', 'limpieza', 'limpiar', 'prueba de inyectores', 'velocidad', 'tinta',
  'job size', 'print progress', 'print length', 'print time', 'print speed', 'print direct',
  'x margin', 'x pos', 'job history list', 'print job list',
]);
const PRESENCE_INTERVAL_MS = 10000;
const PRESENCE_HEARTBEAT_MS = 25000;
const DEVICE_HEARTBEAT_INTERVAL_MS = 60000;
const STATUS_POLL_INTERVAL_MS = 10000;
const PACKAGE_POLL_INTERVAL_MS = 30000;
const REMOTE_SCRIPT_POLL_INTERVAL_MS = 10000;
const NON_RIP_GENERIC_PROCESSES = new Set([
  'filepilot', 'explorer', 'chrome', 'msedge', 'firefox', 'brave', 'opera', 'code',
  'visual corp control', 'electron', 'cmd', 'powershell', 'pwsh', 'windowsterminal', 'taskmgr',
]);
const FLEET_MESSAGE_POLL_INTERVAL_MS = 20000;
const PRINT_TICKET_POLL_INTERVAL_MS = 15000;
const WATCHDOG_INTERVAL_MS = 8000;
const DISK_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const UPDATE_CHECK_INTERVAL_MS = 20 * 60 * 1000;
const MAX_PROCESSED_COMMANDS = 250;
const MAX_LOGS = 150;
const MAX_AUDIT_LOG = 100;
const MAX_WASTE_LOG = 100;
const MAX_SHIFT_CHECKLISTS = 60;
const WASTE_REASONS = {
  cabezal_tapado: 'Cabezal tapado / Banding',
  error_diseno: 'Error de diseño / Medidas',
  sin_material: 'Se acabó el material',
  atasco_alimentacion: 'Atasco / Arruga de lona',
  fallo_electrico_rip: 'Fallo eléctrico o del RIP',
  prueba_color: 'Prueba de color / Muestra',
  otro: 'Otro motivo',
};
const DEFAULT_WATCHDOG_KEYWORDS = [
  'error',
  'jam',
  'atasco',
  'ink low',
  'falta tinta',
  'communication',
  'head temp',
  'warning',
  'failed',
  'timeout',
];

const DEFAULT_TELEMETRY_RULES = {
  inkRegex: '(\\b(ink|tinta|cyan|magenta|yellow|black|white|cian|amarillo|negro|blanco)\\b|\\b[CMYKW]\\s*[:=]?\\s*\\d{1,3}\\s*%|\\b\\d+([.,]\\d+)?\\s*ml\\b)',
  metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(m²|m2|sqm|metros?|m\\b)|\\b(area|length|longitud|metros)\\b)',
  progressRegex: '(\\d{1,3})\\s*%',
};

const RIP_PRESETS = [
  {
    id: 'letop_galaxy',
    category: 'gran_formato',
    name: 'LETOP / Galaxy',
    description: 'Software estándar para impresoras Galaxy / LETOP gran formato.',
    targetProfile: {
      processName: 'LETOP',
      className: '',
      windowMatch: 'LETOP',
    },
    watchdogKeywords: [
      'error',
      'jam',
      'atasco',
      'ink low',
      'falta tinta',
      'communication',
      'head temp',
      'warning',
      'failed',
      'timeout',
      'offline',
    ],
    telemetryRules: { ...DEFAULT_TELEMETRY_RULES },
  },
  {
    id: 'printexp_hoson',
    category: 'gran_formato',
    name: 'PrintExp / Hoson',
    description: 'Controlador Hosonsoft PrintExp para cabezales DX5/i3200/XP600.',
    targetProfile: {
      processName: 'PrintExp',
      className: '',
      windowMatch: 'PrintExp',
    },
    watchdogKeywords: [
      'error',
      'jam',
      'head',
      'temp',
      'ink',
      'usb',
      'network',
      'disconnect',
      'paper',
      'motor',
      'servo',
      'warning',
      'failed',
    ],
    telemetryRules: {
      inkRegex: '(\\b(ink|cyan|magenta|yellow|black|white|lc|lm)\\b|\\b[CMYKW]\\s*[:=]?\\s*\\d{1,3}\\s*%|\\b\\d+([.,]\\d+)?\\s*ml\\b)',
      metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(m²|m2|sqm|mm|cm|m\\b)|\\b(length|area|width|size)\\b)',
      progressRegex: '(?:progress|progreso|print(?:ing)?)?\\s*[:=]?\\s*(\\d{1,3})\\s*%',
    },
  },
  {
    id: 'maintop',
    category: 'gran_formato',
    name: 'Maintop',
    description: 'RIP Maintop DTP para gigantografía, lona y vinil.',
    targetProfile: {
      processName: 'MainTop',
      className: '',
      windowMatch: 'MainTop',
    },
    watchdogKeywords: ['error', 'failed', 'cannot', 'port', 'rip', 'memory', 'warning', 'timeout', 'offline'],
    telemetryRules: {
      inkRegex: '(\\b(ink|cyan|magenta|yellow|black|cmyk)\\b|\\b[CMYK]\\s*[:=]?\\s*\\d{1,3}\\s*%)',
      metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(m²|m2|mm|cm|m\\b)|\\b(page|size|length|area)\\b)',
      progressRegex: '(\\d{1,3})\\s*%',
    },
  },
  {
    id: 'photoprint_flexi',
    category: 'gran_formato',
    name: 'PhotoPrint / Flexi',
    description: 'SAi Flexi / PhotoPrint Production Manager.',
    targetProfile: {
      processName: 'ProductionManager',
      className: '',
      windowMatch: 'Production Manager',
    },
    watchdogKeywords: ['error', 'hold', 'abort', 'communication', 'port', 'ink', 'media', 'warning', 'failed', 'offline'],
    telemetryRules: {
      inkRegex: '(\\b(ink|cyan|magenta|yellow|black|white)\\b|\\b\\d+([.,]\\d+)?\\s*ml\\b)',
      metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(m²|m2|sqm|sq\\.?\\s*ft|cm|mm|m\\b)|\\b(area|length|copies)\\b)',
      progressRegex: '(?:printing|ripping|sending)?\\s*(\\d{1,3})\\s*%',
    },
  },
  {
    id: 'ultraprint_byhx',
    category: 'gran_formato',
    name: 'UltraPrint / BYHX',
    description: 'Controlador BYHX PrinterManager / UltraPrint.',
    targetProfile: {
      processName: 'PM',
      className: '',
      windowMatch: 'PrinterManager',
    },
    watchdogKeywords: [
      'error',
      'usb',
      'board',
      'head',
      'temp',
      'voltage',
      'ink',
      'sensor',
      'motor',
      'limit',
      'warning',
      'failed',
    ],
    telemetryRules: {
      inkRegex: '(\\b(ink|cyan|magenta|yellow|black|white|temp|volt)\\b|\\b[CMYKW]\\s*[:=]?\\s*\\d{1,3}\\s*%)',
      metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(m²|m2|sqm|mm|m\\b)|\\b(area|length|pass)\\b)',
      progressRegex: '(\\d{1,3})\\s*%',
    },
  },
  {
    id: 'lightburn',
    category: 'corte_laser',
    name: 'LightBurn — Corte / Grabado Láser',
    description: 'Software LightBurn para cortadoras y grabadoras láser.',
    targetProfile: {
      processName: 'LightBurn',
      className: '',
      windowMatch: 'LightBurn',
    },
    watchdogKeywords: ['error', 'alarm', 'busy', 'disconnected', 'homing', 'limit', 'warning', 'failed'],
    telemetryRules: {
      inkRegex: '(\\b(power|speed|layer|pass|laser)\\b)',
      metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(mm|cm|m\\b)|\\b(time|duration|area)\\b)',
      progressRegex: '(\\d{1,3})\\s*%',
    },
  },
  {
    id: 'rdworks',
    category: 'corte_laser',
    name: 'RDWorks / Ruida — Láser CO2',
    description: 'Controlador RDWorksV8 / Ruida para corte y grabado láser CO2.',
    targetProfile: {
      processName: 'RDWorksV8',
      className: '',
      windowMatch: 'RDWorks',
    },
    watchdogKeywords: ['error', 'alarm', 'communication', 'limit', 'water', 'temp', 'warning', 'failed'],
    telemetryRules: {
      inkRegex: '(\\b(power|speed|laser|water|temp)\\b)',
      metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(mm|cm|m\\b)|\\b(time|work|area)\\b)',
      progressRegex: '(\\d{1,3})\\s*%',
    },
  },
  {
    id: 'signmaster_cut',
    category: 'plotter_corte',
    name: 'SignMaster / CutStudio — Plotter de Corte',
    description: 'Software SignMaster / CutStudio para plotters de corte de vinil.',
    targetProfile: {
      processName: 'SignMaster',
      className: '',
      windowMatch: 'SignMaster',
    },
    watchdogKeywords: ['error', 'port', 'usb', 'offline', 'spool', 'communication', 'warning', 'failed'],
    telemetryRules: {
      inkRegex: '(\\b(force|speed|blade|offset|pressure)\\b)',
      metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(mm|cm|m\\b|m2|m²)|\\b(length|width|area|copies)\\b)',
      progressRegex: '(\\d{1,3})\\s*%',
    },
  },
  {
    id: 'acrorip_dtf',
    category: 'dtf_sublimacion',
    name: 'AcroRIP / Digital Factory — DTF y Sublimación',
    description: 'RIP AcroRIP / Digital Factory para impresión DTF y sublimación.',
    targetProfile: {
      processName: 'AcroRIP',
      className: '',
      windowMatch: 'AcroRIP',
    },
    watchdogKeywords: ['error', 'ink', 'white', 'usb', 'port', 'offline', 'paper', 'head', 'warning', 'failed'],
    telemetryRules: {
      inkRegex: '(\\b(ink|cyan|magenta|yellow|black|white|cmyk|w)\\b|\\b[CMYKW]\\s*[:=]?\\s*\\d{1,3}\\s*%)',
      metersRegex: '(\\b\\d+([.,]\\d+)?\\s*(m²|m2|cm|mm|m\\b)|\\b(copies|length|area)\\b)',
      progressRegex: '(\\d{1,3})\\s*%',
    },
  },
  {
    id: 'kiosk_presentation',
    category: 'pantalla_local',
    name: 'Pantalla / Presentación Local',
    description: 'Control de presentaciones o pantallas locales (PowerPoint / Kiosco).',
    targetProfile: {
      processName: '',
      className: '',
      windowMatch: 'PowerPoint',
    },
    watchdogKeywords: ['error', 'failed', 'not responding', 'warning'],
    telemetryRules: { ...DEFAULT_TELEMETRY_RULES },
  },
  {
    id: 'custom',
    category: 'personalizado',
    name: 'Personalizado',
    description: 'Configuración manual libre para cualquier software RIP o de impresión.',
    targetProfile: null,
    watchdogKeywords: null,
    telemetryRules: null,
  },
];

function sanitizeTelemetryRules(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    inkRegex: String(src.inkRegex || '').trim().slice(0, 400),
    metersRegex: String(src.metersRegex || '').trim().slice(0, 400),
    progressRegex: String(src.progressRegex || '').trim().slice(0, 400),
  };
}

function validateTelemetryRules(raw) {
  const rules = sanitizeTelemetryRules(raw);
  const errors = [];
  for (const [key, pattern] of Object.entries(rules)) {
    if (!pattern) continue;
    const jsPattern = pattern.replace(/^\(\?i\)/, '');
    try {
      new RegExp(jsPattern, 'i');
    } catch (err) {
      errors.push(`${key}: ${err.message}`);
    }
  }
  return { ok: errors.length === 0, errors, rules };
}

function parseTelemetryWithRules(lines, rawRules = {}) {
  const { rules } = validateTelemetryRules(rawRules);
  const compile = (pat, fallback) => {
    const src = (pat || fallback || '').replace(/^\(\?i\)/, '');
    if (!src) return null;
    try {
      return new RegExp(src, 'i');
    } catch {
      return fallback ? new RegExp(fallback.replace(/^\(\?i\)/, ''), 'i') : null;
    }
  };
  const inkRx = compile(rules.inkRegex, DEFAULT_TELEMETRY_RULES.inkRegex);
  const metersRx = compile(rules.metersRegex, DEFAULT_TELEMETRY_RULES.metersRegex);
  const progressRx = compile(rules.progressRegex, DEFAULT_TELEMETRY_RULES.progressRegex);

  const cleanLines = (Array.isArray(lines) ? lines : []).map((l) => String(l || '').trim()).filter(Boolean);
  const printExpSettings = parsePrintExpTelemetry(cleanLines.join('\n'), { allowAdjacentValues: false });

  const inkReadings = [];
  const metersReadings = [];
  let progressPercent =
    typeof printExpSettings?.printProgress?.value === 'number' && Number.isFinite(printExpSettings.printProgress.value)
      ? Math.round(printExpSettings.printProgress.value)
      : null;
  let progressReliable = progressPercent !== null;
  let jobFile = null;
  let printSpeed = printExpSettings?.printSpeed?.value || null;
  let printDirection = printExpSettings?.printDirect?.value || null;
  let xMarginMm =
    typeof printExpSettings?.xMargin?.value === 'number' && Number.isFinite(printExpSettings.xMargin.value)
      ? printExpSettings.xMargin.unit === 'cm'
        ? printExpSettings.xMargin.value * 10
        : printExpSettings.xMargin.unit === 'm'
          ? printExpSettings.xMargin.value * 1000
          : printExpSettings.xMargin.value
      : null;

  for (const line of cleanLines) {
    if (inkRx && inkRx.test(line)) inkReadings.push(line);
    if (metersRx && metersRx.test(line)) metersReadings.push(line);
    if (progressPercent === null && progressRx) {
      const m = line.match(progressRx);
      if (m) {
        const candidate = (m[1] !== undefined ? m[1] : m[0]).replace(/[^0-9.,]/g, '').replace(',', '.');
        const num = Math.round(Number(candidate));
        if (Number.isFinite(num) && num >= 0 && num <= 100) {
          progressPercent = num;
          progressReliable = /(progreso|avance|progress|copia|print\s*progress)/i.test(line) || !/[.,]\d/.test(candidate);
        }
      }
    }
    if (jobFile === null) {
      const fileSegment = line.split(/\s+-\s+|\s*\|\s*|:\s+/).pop() || line;
      const fileMatch = fileSegment.match(/(?:^|[\\/])([A-Za-z0-9._()-]+(?:\s+[A-Za-z0-9._()-]+)*\.(?:prt|prn|tiff?|pdf))\b/i);
      if (fileMatch && fileMatch[1]) {
        jobFile = fileMatch[1].trim();
      }
    }
    if (printSpeed === null) {
      const speedMatch = line.match(/\b(?:print\s*speed|speed)\s*[:=]?\s*(low|middle|medium|high)\b/i);
      if (speedMatch && speedMatch[1]) {
        const raw = speedMatch[1].toLowerCase();
        printSpeed = raw === 'low' ? 'Low' : raw === 'high' ? 'High' : 'Middle';
      }
    }
    if (printDirection === null) {
      const dirMatch = line.match(/\b(?:print\s*direct(?:ion)?|direction)\s*[:=]?\s*(left|right|bidirect(?:ional)?)\b/i);
      if (dirMatch && dirMatch[1]) {
        const raw = dirMatch[1].toLowerCase();
        printDirection = raw === 'left' ? 'Left' : raw === 'right' ? 'Right' : 'Bidirect';
      }
    }
    if (xMarginMm === null) {
      const marginMatch = line.match(/\b(?:x\s*margin|margin\s*x)\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)\s*(?:mm)?\b/i);
      if (marginMatch && marginMatch[1]) {
        const val = Number(marginMatch[1].replace(',', '.'));
        if (Number.isFinite(val)) {
          xMarginMm = val;
        }
      }
    }
  }
  return {
    inkReadings,
    metersReadings,
    progressPercent,
    progressReliable,
    printExpSettings,
    jobFile,
    printSpeed,
    printDirection,
    xMarginMm,
  };
}

function computePresenceSignature(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const clone = { ...payload };
  delete clone.updatedAt;
  if (clone.telemetry && typeof clone.telemetry === 'object') {
    clone.telemetry = { ...clone.telemetry };
    delete clone.telemetry.updatedAt;
    delete clone.telemetry.capturedAt;
  }
  if (Array.isArray(clone.targets)) {
    clone.targets = clone.targets.map((target) => {
      if (!target || typeof target !== 'object') return target;
      const t = { ...target };
      delete t.updatedAt;
      if (t.telemetry && typeof t.telemetry === 'object') {
        t.telemetry = { ...t.telemetry };
        delete t.telemetry.updatedAt;
        delete t.telemetry.capturedAt;
      }
      return t;
    });
  }
  return crypto.createHash('sha1').update(JSON.stringify(clone)).digest('hex');
}

function buildExportablePrinterProfile(cfg, appVersion = '2.1.0') {
  const src = cfg && typeof cfg === 'object' ? cfg : {};
  return {
    schema: 'visualcorp-printer-profile/v1',
    exportedAt: new Date().toISOString(),
    appVersion,
    printerName: String(src.printerName || '').trim(),
    ripPresetId: String(src.ripPresetId || 'custom'),
    targetProfile: {
      processName: String(src.targetProfile?.processName || '').trim(),
      className: String(src.targetProfile?.className || '').trim(),
      windowMatch: String(src.targetProfile?.windowMatch || '').trim(),
      exePath: String(src.targetProfile?.exePath || '').trim(),
    },
    clickAnchor: src.clickAnchor === 'relative' ? 'relative' : 'offset',
    calibration: {
      play: src.points?.play || null,
      pause_resume: src.points?.pause_resume || null,
      cancel: src.points?.cancel || null,
    },
    customMacros: Array.isArray(src.customMacros) ? src.customMacros : [],
    macroSequences: Array.isArray(src.macroSequences) ? src.macroSequences : [],
    watchdogEnabled: src.watchdogEnabled === undefined ? true : Boolean(src.watchdogEnabled),
    watchdogKeywords: Array.isArray(src.watchdogKeywords) ? src.watchdogKeywords : [...DEFAULT_WATCHDOG_KEYWORDS],
    telemetryEnabled: src.telemetryEnabled === undefined ? true : Boolean(src.telemetryEnabled),
    telemetryRules: sanitizeTelemetryRules(src.telemetryRules),
    maintenanceIntervalHours: Number(src.maintenanceIntervalHours || 6),
    maintenanceMacroId: String(src.maintenanceMacroId || '').trim(),
  };
}

function mergeImportedPrinterProfile(currentCfg, rawProfile) {
  if (!rawProfile || typeof rawProfile !== 'object') {
    throw new Error('El archivo de perfil no contiene un JSON válido.');
  }
  if (rawProfile.schema && !String(rawProfile.schema).startsWith('visualcorp-printer-profile/')) {
    throw new Error('El archivo no corresponde a un perfil de impresora Visual Corp (.vcprinter.json).');
  }
  const rulesCheck = validateTelemetryRules(rawProfile.telemetryRules);
  if (!rulesCheck.ok) {
    throw new Error(`Reglas regex inválidas en el perfil: ${rulesCheck.errors.join('; ')}`);
  }
  const importedPoints = rawProfile.calibration || rawProfile.points || {};
  const importedTarget =
    rawProfile.targetProfile && typeof rawProfile.targetProfile === 'object'
      ? rawProfile.targetProfile
      : currentCfg.targetProfile;

  // Strictly preserve local credentials, identity ID, metrics, and auditLog
  return {
    ...currentCfg,
    printerName: rawProfile.printerName ? String(rawProfile.printerName).trim() : currentCfg.printerName,
    ripPresetId: rawProfile.ripPresetId ? String(rawProfile.ripPresetId).trim() : currentCfg.ripPresetId || 'custom',
    targetProfile: {
      processName: String(importedTarget?.processName || '').trim(),
      className: String(importedTarget?.className || '').trim(),
      windowMatch: String(importedTarget?.windowMatch || '').trim(),
      exePath: String(importedTarget?.exePath || '').trim(),
    },
    clickAnchor: rawProfile.clickAnchor === 'relative' ? 'relative' : 'offset',
    points: {
      play: importedPoints.play || null,
      pause_resume: importedPoints.pause_resume || null,
      cancel: importedPoints.cancel || null,
    },
    customMacros: Array.isArray(rawProfile.customMacros) ? rawProfile.customMacros : [],
    macroSequences: Array.isArray(rawProfile.macroSequences) ? rawProfile.macroSequences : [],
    watchdogEnabled:
      rawProfile.watchdogEnabled !== undefined ? Boolean(rawProfile.watchdogEnabled) : currentCfg.watchdogEnabled,
    watchdogKeywords:
      rawProfile.watchdogKeywords !== undefined ? rawProfile.watchdogKeywords : currentCfg.watchdogKeywords,
    telemetryEnabled:
      rawProfile.telemetryEnabled !== undefined ? Boolean(rawProfile.telemetryEnabled) : currentCfg.telemetryEnabled,
    telemetryRules: rulesCheck.rules,
    maintenanceIntervalHours:
      rawProfile.maintenanceIntervalHours !== undefined
        ? rawProfile.maintenanceIntervalHours
        : currentCfg.maintenanceIntervalHours,
    maintenanceMacroId:
      rawProfile.maintenanceMacroId !== undefined
        ? String(rawProfile.maintenanceMacroId || '').trim()
        : currentCfg.maintenanceMacroId,
  };
}

function getLocalDateKey(dateInput = new Date()) {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
  const valid = Number.isFinite(dt.getTime()) ? dt : new Date();
  const y = valid.getFullYear();
  const m = String(valid.getMonth() + 1).padStart(2, '0');
  const d = String(valid.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildWeekDaysCatalog(daysCount = 7) {
  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const out = [];
  const base = new Date();
  for (let offset = 0; offset < daysCount; offset += 1) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);
    const key = getLocalDateKey(d);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const suffix = offset === 0 ? ' (Hoy)' : (offset === 1 ? ' (Ayer)' : '');
    out.push({
      dateKey: key,
      shortDay: dayNames[d.getDay()],
      label: `${dayNames[d.getDay()]} ${dd}/${mm}${suffix}`,
    });
  }
  return out;
}

function resolveMonthDescriptor(monthKey = '') {
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const now = new Date();
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || '').trim());
  let year = now.getFullYear();
  let monthIndex = now.getMonth();
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    if (y >= 2020 && y <= 2100 && m >= 0 && m <= 11) {
      year = y;
      monthIndex = m;
    }
  }
  const mm = String(monthIndex + 1).padStart(2, '0');
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  return {
    monthKey: `${year}-${mm}`,
    year,
    monthIndex,
    daysInMonth,
    monthStart: `${year}-${mm}-01`,
    monthEnd: `${year}-${mm}-${String(daysInMonth).padStart(2, '0')}`,
    label: `${monthNames[monthIndex]} ${year}`,
  };
}

function buildMonthsCatalog(monthsCount = 6) {
  const base = new Date();
  const out = [];
  for (let offset = 0; offset < monthsCount; offset += 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    out.push(resolveMonthDescriptor(key));
  }
  return out;
}

function computeQueueItemSqm(row) {
  const direct = Number(row?.total_sqm ?? row?.totalSqm);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const w = Number(row?.width_cm ?? row?.widthCm);
  const h = Number(row?.height_cm ?? row?.heightCm);
  const copies = Math.max(1, Number(row?.copies) || 1);
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
    return (w * h * copies) / 10000;
  }
  return 0;
}

const DEFAULT_CONFIG = {
  printerId: '',
  targetId: '',
  deviceId: '',
  deviceName: '',
  operatorName: '',
  assignedArea: '',
  identityConfirmed: false,
  organizationId: '',
  branchId: '',
  printerName: '',
  supabaseUrl: DEFAULT_SUPABASE_URL,
  supabaseKey: DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  pairCode: '',
  ripPresetId: 'letop_galaxy',
  targetProfile: {
    processName: '',
    className: '',
    windowMatch: 'LETOP',
    exePath: '',
  },
  letopWindowMatch: 'LETOP',
  letopExePath: '',
  clickAnchor: 'offset',
  autoLaunch: true,
  soundOnCommand: true,
  voiceTtsEnabled: false,
  telemetryEnabled: true,
  telemetryRules: {
    inkRegex: '',
    metersRegex: '',
    progressRegex: '',
  },
  logFolderPath: '',
  watchdogEnabled: true,
  watchdogKeywords: [...DEFAULT_WATCHDOG_KEYWORDS],
  webcamUrl: '',
  maintenanceMacroId: '',
  maintenanceIntervalHours: 6,
  metrics: {
    todayDate: getLocalDateKey(),
    metersToday: 0,
    metersTotal: 0,
    hoursActiveToday: 0,
    lastCleaningAt: null,
    lastPrintAt: null,
  },
  points: {
    play: null,
    pause_resume: null,
    cancel: null,
  },
  customMacros: [],
  macroSequences: [],
  programProfiles: [],
  activeProgramProfileId: '',
  printerTargets: [],
  activePrinterTargetId: '',
  triggerBindings: [],
  auditLog: [],
  pcUsageRole: 'general',
  ripModuleEnabled: false,
  pcUsageNotes: '',
  notifyNewPrintArts: null,
  artCacheMaxMb: 80,
  artCacheRetentionDays: 30,
  autoSwitchProfile: false,
  loadedRoll: {
    mediaName: '',
    widthMeters: 0,
    totalMeters: 0,
    remainingMeters: 0,
    lowAlertMeters: 5,
    updatedAt: null,
  },
  wasteLog: [],
  shiftChecklists: [],
  handsFree: {
    enabled: false,
    pauseShortcut: 'CommandOrControl+Alt+P',
    playShortcut: '',
    captureShortcut: 'CommandOrControl+Alt+S',
    focusShortcut: '',
    cooldownMs: 1200,
  },
  lastHardwareFingerprint: '',
  lastHardwareSnapshot: null,
  lanServerEnabled: true,
  lanPort: 47821,
  lanToken: '',
  pendingLanSyncLogs: [],
  smbMounts: [],
  hotFolders: [],
  artQueueDirPath: '',
  artQueueEnabled: true,
  artQueueWorkerEnabled: true,
  artQueueWorkerProfile: 'balanced',
  artQueueDesignerName: '',
  artQueueDefaultAdvisor: '',
  artQueuePcMappings: [],
  allowRemotePcExplorer: true,
  remoteGatewayEnabled: false,
  remoteGatewayPort: DEFAULT_GATEWAY_PORT,
  remoteGatewayToken: '',
  gatewayExtraShares: [],
  artExplorerMode: 'auto',
  tiffStudioOutputDir: '',
  replicateApiToken: '',
  viewMode: 'admin',
  machineHourlyCost: 0,
  corporateEmail: '',
  googleProfile: null,
};

const VALID_VIEW_MODES = ['admin', 'impresor', 'taller', 'inventario', 'disenador', 'marketing'];

function normalizeViewMode(value) {
  const cleaned = String(value || '').trim().toLowerCase();
  return VALID_VIEW_MODES.includes(cleaned) ? cleaned : 'admin';
}

if (electronModule && app) {
  app.setAppUserModelId(APP_USER_MODEL_ID);

  const gotSingleInstanceLock = app.requestSingleInstanceLock();
  if (!gotSingleInstanceLock) {
    app.quit();
  } else {
    bootstrap();
  }
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

function validateDurableCommandSourceIdentity(row) {
  const source = String(row?.source || '').trim();
  if (!VALID_REMOTE_SOURCES.has(source)) {
    return { ok: false, message: 'El origen de la orden no está permitido.' };
  }
  const controllerId = String(row?.controller_device_id || '').trim();
  const requestedBy = String(row?.requested_by || '').trim();
  if (controllerId && !isUuid(controllerId)) {
    return { ok: false, message: 'El dispositivo de control no es válido.' };
  }
  if (source === 'web') {
    if (!isUuid(requestedBy)) {
      return { ok: false, message: 'El usuario solicitante web no es válido.' };
    }
    return { ok: true };
  }
  if (!controllerId && !isUuid(requestedBy)) {
    return { ok: false, message: 'El dispositivo de control o usuario solicitante no es válido.' };
  }
  return { ok: true };
}

function sanitizeLoadedRoll(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const clampNum = (v, min, max, decimals = 2) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return min;
    return Number(Math.max(min, Math.min(max, n)).toFixed(decimals));
  };
  const totalMeters = clampNum(src.totalMeters, 0, 500, 2);
  const remainingRaw = clampNum(src.remainingMeters, 0, 500, 2);
  const remainingMeters = totalMeters > 0 ? Math.min(totalMeters, remainingRaw) : remainingRaw;
  return {
    mediaName: String(src.mediaName || '').trim().slice(0, 80),
    widthMeters: clampNum(src.widthMeters, 0, 5, 2),
    totalMeters,
    remainingMeters,
    lowAlertMeters: clampNum(src.lowAlertMeters === undefined ? 5 : src.lowAlertMeters, 0, 100, 1),
    updatedAt: src.updatedAt ? String(src.updatedAt).slice(0, 40) : null,
  };
}

function sanitizeWasteEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawReason = String(raw.reasonKey || 'otro').trim();
  const reasonKey = Object.prototype.hasOwnProperty.call(WASTE_REASONS, rawReason) ? rawReason : 'otro';
  const lostRaw = Number(raw.lostMeters);
  const lostMeters = Number.isFinite(lostRaw) ? Number(Math.max(0, Math.min(500, lostRaw)).toFixed(2)) : 0;
  const timestamp = raw.timestamp ? String(raw.timestamp).slice(0, 40) : new Date().toISOString();
  const dateKey = String(raw.dateKey || timestamp.slice(0, 10)).slice(0, 10);
  return {
    id: String(raw.id || `wst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    timestamp,
    dateKey,
    printerName: String(raw.printerName || '').trim().slice(0, 80),
    reasonKey,
    reasonLabel: WASTE_REASONS[reasonKey],
    lostMeters,
    notes: String(raw.notes || '').trim().slice(0, 200),
    operatorName: String(raw.operatorName || 'Operador').trim().slice(0, 40) || 'Operador',
    source: String(raw.source || 'pc').trim().slice(0, 30) || 'pc',
  };
}

function computeWasteStats(wasteLog, todayDate = getLocalDateKey()) {
  const entries = Array.isArray(wasteLog) ? wasteLog : [];
  const monthPrefix = String(todayDate || getLocalDateKey()).slice(0, 7);
  let wasteMetersToday = 0;
  let wasteCountToday = 0;
  let wasteMetersMonth = 0;
  let wasteCountMonth = 0;
  const reasonTotals = new Map();

  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const dKey = String(item.dateKey || String(item.timestamp || '').slice(0, 10));
    const meters = Number.isFinite(Number(item.lostMeters)) ? Math.max(0, Number(item.lostMeters)) : 0;
    if (dKey === todayDate) {
      wasteCountToday += 1;
      wasteMetersToday += meters;
    }
    if (dKey.startsWith(monthPrefix)) {
      wasteCountMonth += 1;
      wasteMetersMonth += meters;
      const label = String(item.reasonLabel || WASTE_REASONS[item.reasonKey] || 'Otro motivo');
      reasonTotals.set(label, (reasonTotals.get(label) || 0) + (meters > 0 ? meters : 1));
    }
  }

  let topReasonLabel = '';
  let topScore = -1;
  for (const [label, score] of reasonTotals.entries()) {
    if (score > topScore) {
      topScore = score;
      topReasonLabel = label;
    }
  }

  return {
    wasteMetersToday: Number(wasteMetersToday.toFixed(2)),
    wasteCountToday,
    wasteMetersMonth: Number(wasteMetersMonth.toFixed(2)),
    wasteCountMonth,
    topReasonLabel,
  };
}

function sanitizeShiftChecklistEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const shiftType = raw.shiftType === 'cierre' ? 'cierre' : 'apertura';
  const rawItems = raw.items && typeof raw.items === 'object' ? raw.items : {};
  const items = {
    nozzleCheckOk: Boolean(rawItems.nozzleCheckOk),
    cappingCleanOk: Boolean(rawItems.cappingCleanOk),
    inkLevelOk: Boolean(rawItems.inkLevelOk),
    mediaSecuredOk: Boolean(rawItems.mediaSecuredOk),
  };
  const allPassed = items.nozzleCheckOk && items.cappingCleanOk && items.inkLevelOk && items.mediaSecuredOk;
  const timestamp = raw.timestamp ? String(raw.timestamp).slice(0, 40) : new Date().toISOString();
  const dateKey = String(raw.dateKey || timestamp.slice(0, 10)).slice(0, 10);
  return {
    id: String(raw.id || `shf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    timestamp,
    dateKey,
    shiftType,
    operatorName: String(raw.operatorName || 'Operador').trim().slice(0, 40) || 'Operador',
    items,
    allPassed,
    notes: String(raw.notes || '').trim().slice(0, 240),
  };
}

function computeTodayShiftStatus(shiftChecklists, todayDate = getLocalDateKey()) {
  const entries = (Array.isArray(shiftChecklists) ? shiftChecklists : []).filter(
    (entry) => entry && String(entry.dateKey || String(entry.timestamp || '').slice(0, 10)) === todayDate
  );
  const opening = entries.find((entry) => entry.shiftType === 'apertura') || null;
  const closing = entries.find((entry) => entry.shiftType === 'cierre') || null;
  const latest = entries[0] || null;
  return {
    openingDone: Boolean(opening),
    closingDone: Boolean(closing),
    lastType: latest ? latest.shiftType : null,
    lastAt: latest ? latest.timestamp : null,
    lastOperator: latest ? latest.operatorName : '',
    lastAllPassed: latest ? Boolean(latest.allPassed) : false,
  };
}

function sanitizeHandsFreeConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cleanShortcut = (val) => String(val || '').trim().slice(0, 60);
  const cooldownRaw = Number(src.cooldownMs);
  const cooldownMs = Number.isFinite(cooldownRaw) ? Math.max(300, Math.min(10000, Math.round(cooldownRaw))) : 1200;
  return {
    enabled: Boolean(src.enabled),
    pauseShortcut: cleanShortcut(src.pauseShortcut),
    playShortcut: cleanShortcut(src.playShortcut),
    captureShortcut: cleanShortcut(src.captureShortcut),
    focusShortcut: cleanShortcut(src.focusShortcut),
    cooldownMs,
  };
}

function structuredCloneSafe(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (typeof globalThis.structuredClone === 'function') {
    try {
      return globalThis.structuredClone(obj);
    } catch {
      // Fallback for objects with non-cloneable properties
    }
  }
  return JSON.parse(JSON.stringify(obj));
}

function buildFullBridgeBackup(cfg, appVersion = '') {
  const src = cfg && typeof cfg === 'object' ? cfg : {};
  const targets = (Array.isArray(src.printerTargets) ? src.printerTargets : []).map((target) => ({
    printerName: String(target?.printerName || '').trim(),
    assetCode: String(target?.assetCode || '').trim(),
    activeProgramProfileId: String(target?.activeProgramProfileId || '').trim(),
    programProfiles: Array.isArray(target?.programProfiles) ? structuredCloneSafe(target.programProfiles) : [],
    metrics: target?.metrics && typeof target.metrics === 'object' ? structuredCloneSafe(target.metrics) : null,
  }));
  return {
    schema: 'visualcorp-bridge-backup-v1',
    exportedAt: new Date().toISOString(),
    appVersion: String(appVersion || ''),
    deviceName: sanitizeDeviceName(src.deviceName),
    pcUsageRole: sanitizeUsageRole(src.pcUsageRole),
    pcUsageNotes: String(src.pcUsageNotes || '').trim().slice(0, 500),
    autoLaunch: src.autoLaunch === undefined ? true : Boolean(src.autoLaunch),
    soundOnCommand: src.soundOnCommand === undefined ? true : Boolean(src.soundOnCommand),
    voiceTtsEnabled: src.voiceTtsEnabled === undefined ? false : Boolean(src.voiceTtsEnabled),
    autoSwitchProfile: src.autoSwitchProfile === undefined ? false : Boolean(src.autoSwitchProfile),
    telemetryEnabled: src.telemetryEnabled === undefined ? true : Boolean(src.telemetryEnabled),
    telemetryRules: sanitizeTelemetryRules(src.telemetryRules),
    logFolderPath: String(src.logFolderPath || '').trim(),
    watchdogEnabled: src.watchdogEnabled === undefined ? true : Boolean(src.watchdogEnabled),
    watchdogKeywords: Array.isArray(src.watchdogKeywords) ? [...src.watchdogKeywords] : [],
    webcamUrl: String(src.webcamUrl || '').trim().slice(0, 300),
    maintenanceMacroId: String(src.maintenanceMacroId || '').trim(),
    maintenanceIntervalHours: Number.isFinite(Number(src.maintenanceIntervalHours))
      ? Math.max(1, Math.min(72, Math.round(Number(src.maintenanceIntervalHours))))
      : 6,
    loadedRoll: sanitizeLoadedRoll(src.loadedRoll),
    wasteLog: Array.isArray(src.wasteLog) ? src.wasteLog.map(sanitizeWasteEntry).filter(Boolean).slice(0, MAX_WASTE_LOG) : [],
    shiftChecklists: Array.isArray(src.shiftChecklists)
      ? src.shiftChecklists.map(sanitizeShiftChecklistEntry).filter(Boolean).slice(0, MAX_SHIFT_CHECKLISTS)
      : [],
    handsFree: sanitizeHandsFreeConfig(src.handsFree),
    metrics: src.metrics && typeof src.metrics === 'object' ? structuredCloneSafe(src.metrics) : null,
    printerTargets: targets,
  };
}

function mergeFullBridgeBackup(currentCfg, rawBackup) {
  if (!rawBackup || typeof rawBackup !== 'object' || rawBackup.schema !== 'visualcorp-bridge-backup-v1') {
    throw new Error('Archivo de respaldo inválido (esquema esperado: visualcorp-bridge-backup-v1).');
  }
  const current = currentCfg && typeof currentCfg === 'object' ? currentCfg : {};
  const rulesCheck = validateTelemetryRules(rawBackup.telemetryRules);
  if (!rulesCheck.ok) {
    throw new Error(`El respaldo contiene reglas regex inválidas: ${rulesCheck.errors.join(' · ')}`);
  }

  const backupTargets = Array.isArray(rawBackup.printerTargets) ? rawBackup.printerTargets : [];
  const currentTargets = Array.isArray(current.printerTargets) ? structuredCloneSafe(current.printerTargets) : [];
  let mergedTargets = currentTargets;
  if (backupTargets.length) {
    if (currentTargets.length) {
      mergedTargets = currentTargets.map((target, idx) => {
        const match =
          backupTargets.find(
            (b) =>
              (b.assetCode && target.assetCode && b.assetCode === target.assetCode) ||
              (b.printerName && target.printerName && b.printerName.toLowerCase() === target.printerName.toLowerCase()),
          ) || (idx === 0 ? backupTargets[0] : null);
        if (!match) return target;
        return {
          ...target,
          activeProgramProfileId: match.activeProgramProfileId || target.activeProgramProfileId,
          programProfiles:
            Array.isArray(match.programProfiles) && match.programProfiles.length
              ? structuredCloneSafe(match.programProfiles)
              : target.programProfiles,
          metrics: match.metrics && typeof match.metrics === 'object' ? structuredCloneSafe(match.metrics) : target.metrics,
        };
      });
    } else {
      mergedTargets = backupTargets.map((b, idx) => ({
        targetId: idx === 0 ? String(current.targetId || '') : '',
        printerId: idx === 0 ? String(current.printerId || '') : '',
        printerName: String(b.printerName || current.printerName || '').trim(),
        assetCode: String(b.assetCode || '').trim(),
        assigned: idx === 0 && Boolean(current.targetId),
        activeProgramProfileId: String(b.activeProgramProfileId || ''),
        programProfiles: Array.isArray(b.programProfiles) ? structuredCloneSafe(b.programProfiles) : [],
        metrics: b.metrics && typeof b.metrics === 'object' ? structuredCloneSafe(b.metrics) : null,
      }));
    }
  }

  const primaryBackupTarget = backupTargets[0] || null;
  return {
    ...current,
    deviceName: sanitizeDeviceName(rawBackup.deviceName) || current.deviceName || '',
    pcUsageRole: rawBackup.pcUsageRole ? sanitizeUsageRole(rawBackup.pcUsageRole) : current.pcUsageRole,
    pcUsageNotes:
      rawBackup.pcUsageNotes !== undefined ? String(rawBackup.pcUsageNotes || '').trim().slice(0, 500) : current.pcUsageNotes,
    autoLaunch: rawBackup.autoLaunch !== undefined ? Boolean(rawBackup.autoLaunch) : current.autoLaunch,
    soundOnCommand: rawBackup.soundOnCommand !== undefined ? Boolean(rawBackup.soundOnCommand) : current.soundOnCommand,
    voiceTtsEnabled: rawBackup.voiceTtsEnabled !== undefined ? Boolean(rawBackup.voiceTtsEnabled) : current.voiceTtsEnabled,
    autoSwitchProfile:
      rawBackup.autoSwitchProfile !== undefined ? Boolean(rawBackup.autoSwitchProfile) : current.autoSwitchProfile,
    telemetryEnabled:
      rawBackup.telemetryEnabled !== undefined ? Boolean(rawBackup.telemetryEnabled) : current.telemetryEnabled,
    telemetryRules: rulesCheck.rules,
    logFolderPath:
      rawBackup.logFolderPath !== undefined ? String(rawBackup.logFolderPath || '').trim() : current.logFolderPath,
    watchdogEnabled: rawBackup.watchdogEnabled !== undefined ? Boolean(rawBackup.watchdogEnabled) : current.watchdogEnabled,
    watchdogKeywords: Array.isArray(rawBackup.watchdogKeywords) ? [...rawBackup.watchdogKeywords] : current.watchdogKeywords,
    webcamUrl: rawBackup.webcamUrl !== undefined ? String(rawBackup.webcamUrl || '').trim().slice(0, 300) : current.webcamUrl,
    maintenanceMacroId:
      rawBackup.maintenanceMacroId !== undefined ? String(rawBackup.maintenanceMacroId || '').trim() : current.maintenanceMacroId,
    maintenanceIntervalHours:
      rawBackup.maintenanceIntervalHours !== undefined ? rawBackup.maintenanceIntervalHours : current.maintenanceIntervalHours,
    loadedRoll: rawBackup.loadedRoll ? sanitizeLoadedRoll(rawBackup.loadedRoll) : sanitizeLoadedRoll(current.loadedRoll),
    wasteLog: Array.isArray(rawBackup.wasteLog)
      ? rawBackup.wasteLog.map(sanitizeWasteEntry).filter(Boolean).slice(0, MAX_WASTE_LOG)
      : current.wasteLog,
    shiftChecklists: Array.isArray(rawBackup.shiftChecklists)
      ? rawBackup.shiftChecklists.map(sanitizeShiftChecklistEntry).filter(Boolean).slice(0, MAX_SHIFT_CHECKLISTS)
      : current.shiftChecklists,
    handsFree: rawBackup.handsFree ? sanitizeHandsFreeConfig(rawBackup.handsFree) : sanitizeHandsFreeConfig(current.handsFree),
    metrics: rawBackup.metrics && typeof rawBackup.metrics === 'object' ? structuredCloneSafe(rawBackup.metrics) : current.metrics,
    printerTargets: mergedTargets,
    programProfiles:
      mergedTargets[0]?.programProfiles?.length
        ? structuredCloneSafe(mergedTargets[0].programProfiles)
        : Array.isArray(primaryBackupTarget?.programProfiles) && primaryBackupTarget.programProfiles.length
          ? structuredCloneSafe(primaryBackupTarget.programProfiles)
          : current.programProfiles,
    activeProgramProfileId:
      mergedTargets[0]?.activeProgramProfileId || primaryBackupTarget?.activeProgramProfileId || current.activeProgramProfileId,
  };
}

module.exports = {
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  SUITE_APP_BASE_URL,
  LAN_DISCOVERY_PORT,
  DEFAULT_CONFIG,
  RIP_PRESETS,
  VALID_REMOTE_ACTIONS,
  VALID_TILE_ICONS,
  VALID_TILE_COLORS,
  VALID_MACRO_TYPES,
  VALID_SYSTEM_ACTIONS,
  VALID_STEP_TYPES,
  ROUTINE_TEMPLATES,
  PC_USAGE_ROLES,
  VALID_VIEW_MODES,
  normalizeViewMode,
  WASTE_REASONS,
  DEFAULT_WATCHDOG_KEYWORDS,
  DEFAULT_TELEMETRY_RULES,
  resolveSupabaseCredentials,
  buildLanDiscoveryPayload,
  generateQrSvgSync,
  sanitizePoint,
  normalizeSafeFolderPath,
  sanitizeCustomMacro,
  sanitizeSequenceStep,
  sanitizeMacroSequence,
  getPublicMacrosSummary,
  getPublicSequencesSummary,
  buildRoutineTemplate,
  applyRoutineTemplate,
  sanitizeTelemetryRules,
  validateTelemetryRules,
  parseTelemetryWithRules,
  computePresenceSignature,
  buildExportablePrinterProfile,
  mergeImportedPrinterProfile,
  isUuid,
  validateDurableCommandSourceIdentity,
  sanitizeUsageRole,
  sanitizeDeviceName,
  isRetryableAuthError,
  isAuthFailureError,
  computeReconnectDelayMs,
  isHeartbeatStale,
  getNetworkInterfacesSignature,
  sanitizeLoadedRoll,
  sanitizeWasteEntry,
  computeWasteStats,
  sanitizeShiftChecklistEntry,
  computeTodayShiftStatus,
  sanitizeHandsFreeConfig,
  buildFullBridgeBackup,
  mergeFullBridgeBackup,
  writeFileAtomicWithBackup,
  isAllowedExternalUrl,
  computeHardwareFingerprint,
  computeHardwareDiff,
  evaluateHardwareAudit,
  normalizeMacAddress,
  buildWakeOnLanPacket,
  sendWakeOnLan,
  getLanIpv4Addresses,
  isTailscaleIp,
  detectLocalNetworkSummary,
  validateDriveLetter,
  validateUncPath,
  extractUncHost,
  resolveShareUncPath,
  resolveBestShareRoute,
  checkTcpPort,
  translateWindowsSmbError,
  runDiskPreflightDiagnostics,
  shareLocalFolderOverSmb,
  sanitizeSmbMounts,
  getLiveSystemMetrics,
  APPROVED_PACKAGES,
  listApprovedPackages,
  resolveApprovedPackage,
  buildWingetInstallArgs,
  verifyFileSha256,
  isPrintDesignFile,
  sanitizeHotFolders,
  extractOrderCodeFromFilename,
  scanStaleRipFiles,
  cleanStaleRipFiles,
  syncBackupFolderIncremental,
  MATERIAL_CODES,
  parseArtFilename,
  resolveOriginTags,
  sanitizeDesignerLabel,
  readTiffHeaderFromBuffer,
  scanArtQueueRoot,
  ArtStabilityTracker,
  computeArtFileKey,
  detectNewPendingArtsForPrinter,
  purgeOldDailyCache,
  generateWebpThumbnail,
  MODULE_CATALOG,
  resolveActiveModules,
};

function bootstrap() {
  let mainWindow = null;
  let tray = null;
  let trayIcon = null;
  let designerWidgetController = null;
  let knownPendingArtKeys = new Set();
  let knownPendingInitialized = false;
  let lastNewPrintNotifyAt = 0;
  let isQuitting = false;

  let config = structuredCloneSafe(DEFAULT_CONFIG);
  let supabaseClient = null;
  let realtimeChannel = null;
  let artQueueRealtimeChannel = null;
  let artQueueRealtimeTimer = null;
  let lastPresenceHash = '';
  let lastPresenceSentAt = 0;
  const targetProfilesSyncedAt = new Map();
  let commandQueue = Promise.resolve();
  let activeCommandControllerDeviceId = '';
  let activeRemoteCommandId = '';
  let activeRemoteCommandTarget = null;
  let presenceTimer = null;
  let deviceHeartbeatTimer = null;
  let reconnectTimer = null;
  let statusPollTimer = null;
  let emitStateTimer = null;
  let lastEmitStateAt = 0;
  let isWindowHiddenOrMinimized = false;
  let packagePollTimer = null;
  let isProcessingPackageRequest = false;
  let remoteScriptPollTimer = null;
  let isRunningRemoteScript = false;
  let lastAutoTailscaleAttemptAt = 0;
  let fleetMessagePollTimer = null;
  let isPollingFleetMessages = false;
  let lastSeenFleetMessageAt = '';
  let fleetMessagesSeeded = false;
  let printTicketPollTimer = null;
  let isProcessingPrintTicket = false;
  let isSyncingFleetTelemetry = false;
  let isReconcilingSmb = false;
  let lastSmbReconcileAt = 0;
  let watchdogTimer = null;
  let updateTimer = null;
  let lanServer = null;
  let lanDiscoverySocket = null;
  let qrPollTimer = null;
  let qrConnectState = {
    active: false,
    status: 'idle',
    sessionId: '',
    shortCode: '',
    approveUrl: '',
    qrSvg: '',
    expiresAt: '',
    message: '',
  };
  let activeQrSession = null;
  let activeGoogleLoopbackCleanup = null;
  let cachedLanQrKey = '';
  let cachedLanQrSvg = '';
  let connectionEpoch = 0;
  let reconnectAttempts = 0;
  let pendingDeviceNameSync = false;
  let lastAuthDecryptFailed = false;
  let sessionStartedAt = Date.now();
  let lastSuccessfulHeartbeatAt = 0;
  let lastSuccessfulPresenceAt = 0;
  let consecutiveHeartbeatFailures = 0;
  let reconnectCountToday = 0;
  let reconnectCountDate = getLocalDateKey();
  let lastNetworkSignature = getNetworkInterfacesSignature();
  let wasAppRunningBefore = false;
  let lastHeartbeatWarningAt = 0;
  let handsFreeStatus = { active: false, registered: [], failed: [] };
  let lastHandsFreeTriggerAt = 0;
  let authStorageQueue = Promise.resolve();
  let lastTargetResolutionAt = 0;
  let lastDiskCheckAt = 0;
  let lastActiveHoursTickAt = Date.now();
  let lastHardwareAudit = null;
  let hardwareAuditHistory = [];
  let artQueueService = null;
  let remoteFileGateway = null;
  let rcloneMountManager = null;
  let cachedGatewayShare = { at: 0, target: null };

  function ensureRemoteGatewayTokenValue() {
    if (config.remoteGatewayToken && /^[0-9a-f]{32,64}$/i.test(config.remoteGatewayToken)) {
      return config.remoteGatewayToken;
    }
    const nextToken = crypto.randomBytes(24).toString('hex');
    persistConfig({ ...config, remoteGatewayToken: nextToken });
    return nextToken;
  }

  function compareSemverSimple(aRaw, bRaw) {
    const parse = (v) => String(v || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const a = parse(aRaw);
    const b = parse(bRaw);
    for (let i = 0; i < 3; i += 1) {
      if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0);
    }
    return 0;
  }

  async function deductConsumablesForPrintedArt(artRow) {
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId) || !isUuid(artRow?.id)) {
      return { ok: false, skipped: true };
    }
    const deductions = [];
    const matKey = normalizeMaterialItemKey(artRow.materialCode || 'EC');
    const directSqm = Number(artRow.totalSqm);
    const w = Number(artRow.widthCm);
    const h = Number(artRow.heightCm);
    const copies = Math.max(1, Number(artRow.copies) || 1);
    const sqm = Number.isFinite(directSqm) && directSqm > 0
      ? directSqm
      : (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? (w * h * copies) / 10000 : 0);
    if (sqm > 0) {
      deductions.push({ itemKey: matKey, delta: Number(sqm.toFixed(3)) });
    }
    const ch = artRow?.tiffMeta?.inkEstimate?.channelsMl;
    if (ch && typeof ch === 'object') {
      for (const [key, rawVal] of [['INK_C', ch.c], ['INK_M', ch.m], ['INK_Y', ch.y], ['INK_K', ch.k]]) {
        const val = Number(rawVal);
        if (Number.isFinite(val) && val > 0) {
          deductions.push({ itemKey: key, delta: Number(val.toFixed(2)) });
        }
      }
    }
    if (!deductions.length) return { ok: true, applied: 0 };

    let applied = 0;
    const nowIso = new Date().toISOString();
    for (const entry of deductions) {
      try {
        const { error: ledErr } = await supabaseClient
          .from('fleet_consumables_ledger')
          .insert({
            organization_id: config.organizationId,
            branch_id: config.branchId,
            art_queue_id: artRow.id,
            item_key: entry.itemKey,
            delta_qty: -entry.delta,
          });
        if (ledErr) {
          // 23505 = unique violation (already deducted idempotently)
          if (String(ledErr.code || '') === '23505' || /duplicate/i.test(ledErr.message || '')) {
            continue;
          }
          continue;
        }
        const { data: existingRow } = await supabaseClient
          .from('fleet_consumables_stock')
          .select('id, current_qty')
          .eq('organization_id', config.organizationId)
          .eq('branch_id', config.branchId)
          .eq('item_key', entry.itemKey)
          .maybeSingle();
        if (existingRow?.id) {
          const nextQty = Math.max(0, Number((Number(existingRow.current_qty || 0) - entry.delta).toFixed(3)));
          await supabaseClient
            .from('fleet_consumables_stock')
            .update({ current_qty: nextQty, updated_at: nowIso })
            .eq('id', existingRow.id);
          applied += 1;
        }
      } catch {
        // Non-fatal individual consumable deduction
      }
    }
    return { ok: true, applied };
  }

  function buildShareWebDavUrl(share) {
    const port = Number(share?.gateway_port) || DEFAULT_GATEWAY_PORT;
    const host = String(share?.gateway_host || '').trim();
    const notes = String(share?.notes || '');
    const match = notes.match(/\/webdav-share\/([a-z0-9_]+)/i);
    const davPath = match ? `/webdav-share/${match[1].toLowerCase()}` : '/webdav';
    return `http://${host}:${port}${davPath}`;
  }

  async function ensureRcloneAndWinFspInstalled() {
    if (!findRcloneExe()) {
      appendLog('info', 'Instalando Rclone automáticamente vía WinGet...');
      const instRclone = await installApprovedPackage('rclone');
      if (!instRclone?.ok && !findRcloneExe()) {
        return { ok: false, message: instRclone?.message || 'No se pudo instalar Rclone automáticamente.' };
      }
    }
    if (!isWinFspInstalled()) {
      appendLog('info', 'Instalando WinFsp automáticamente vía WinGet...');
      const instWinFsp = await installApprovedPackage('winfsp');
      if (!instWinFsp?.ok && !isWinFspInstalled()) {
        return { ok: false, message: instWinFsp?.message || 'No se pudo instalar WinFsp automáticamente.' };
      }
    }
    return { ok: true };
  }

  async function mountGatewayAntiSmbDrive({
    webdavUrl,
    token,
    driveLetter = 'W:',
    volumeName = 'VisualCorp (Anti-SMB)',
    allowAutoLetter = true,
  } = {}) {
    const cleanUrl = String(webdavUrl || '').trim();
    const cleanToken = String(token || '').trim();
    const hasRcloneReady = Boolean(rcloneMountManager && findRcloneExe() && isWinFspInstalled());

    // 1. If Rclone+WinFsp are NOT already present, try Windows native WebClient WebDAV immediately (<2s, zero external dependencies).
    if (!hasRcloneReady) {
      const nativeRes = await mountNativeWebDavDrive({
        webdavUrl: cleanUrl,
        token: cleanToken,
        driveLetter,
        user: 'vc',
        persistent: true,
        allowAutoLetter,
      });
      if (nativeRes.ok) {
        return nativeRes;
      }
      appendLog('warn', `WebDAV nativo no pudo montar (${nativeRes.message}); intentando Rclone + WinFsp...`);
      if (rcloneMountManager) {
        const depsCheck = await ensureRcloneAndWinFspInstalled();
        if (depsCheck.ok) {
          return await rcloneMountManager.mountDrive({
            webdavUrl: cleanUrl,
            token: cleanToken,
            driveLetter,
            volumeName,
            allowAutoLetter,
          });
        }
      }
      return nativeRes;
    }

    // 2. If Rclone+WinFsp ARE already installed, prefer Rclone VFS and fall back to Windows native WebClient if it fails.
    const rcloneRes = await rcloneMountManager.mountDrive({
      webdavUrl: cleanUrl,
      token: cleanToken,
      driveLetter,
      volumeName,
      allowAutoLetter,
    });
    if (rcloneRes.ok) {
      return rcloneRes;
    }
    appendLog('warn', `Rclone falló (${rcloneRes.message}); intentando WebDAV nativo de Windows...`);
    const nativeFallback = await mountNativeWebDavDrive({
      webdavUrl: cleanUrl,
      token: cleanToken,
      driveLetter,
      user: 'vc',
      persistent: true,
      allowAutoLetter,
    });
    return nativeFallback.ok ? nativeFallback : rcloneRes;
  }

  function getHardwareAuditHistoryPath() {
    return path.join(app.getPath('userData'), 'hardware-audit-history.json');
  }

  function loadHardwareAuditHistory() {
    try {
      const filePath = getHardwareAuditHistoryPath();
      if (!fs.existsSync(filePath)) return [];
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const list = Array.isArray(parsed) ? parsed.filter((item) => item && item.ok && item.collectedAt) : [];
      hardwareAuditHistory = list.slice(0, 30);
      if (!lastHardwareAudit && hardwareAuditHistory.length) {
        lastHardwareAudit = hardwareAuditHistory[0];
      }
      return hardwareAuditHistory;
    } catch {
      return [];
    }
  }

  function saveHardwareAuditHistory(entry) {
    if (!entry || !entry.ok || !entry.collectedAt) return;
    try {
      const filtered = hardwareAuditHistory.filter((item) => item.collectedAt !== entry.collectedAt);
      const compactEntry = structuredCloneSafe({
        ...entry,
        raw: entry.raw ? { os: entry.raw.os, cpu: entry.raw.cpu, ram: entry.raw.ram, storage: entry.raw.storage } : null,
      });
      hardwareAuditHistory = [compactEntry, ...filtered].slice(0, 30);
      fs.writeFileSync(getHardwareAuditHistoryPath(), JSON.stringify(hardwareAuditHistory, null, 2), 'utf8');
    } catch {
      // Non-fatal: keep in-memory history even if disk write fails
    }
  }

  function isNonRipGenericProcess(processName, configuredProcessName = '') {
    const clean = String(processName || '').trim().toLowerCase().replace(/\.exe$/, '');
    if (!clean) return false;
    const configured = String(configuredProcessName || '').trim().toLowerCase().replace(/\.exe$/, '');
    if (configured && configured === clean) return false;
    return NON_RIP_GENERIC_PROCESSES.has(clean);
  }

  function sanitizeArtPcMappings(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    const seen = new Set();
    for (const row of rawList) {
      if (!row || typeof row !== 'object') continue;
      const hostnamePattern = String(row.hostnamePattern || row.hostname_pattern || '').trim().slice(0, 80);
      if (!hostnamePattern) continue;
      const key = hostnamePattern.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const mode = String(row.assignmentMode || row.assignment_mode || 'paired').trim();
      out.push({
        hostnamePattern,
        designerName: String(row.designerName || row.designer_name || '').trim().slice(0, 60),
        defaultAdvisorName: String(row.defaultAdvisorName || row.default_advisor_name || '').trim().slice(0, 60),
        assignmentMode: mode === 'dynamic_pool' ? 'dynamic_pool' : 'paired',
        active: row.active === undefined ? true : Boolean(row.active),
      });
      if (out.length >= 40) break;
    }
    return out;
  }

  const healthTelemetry = createHealthTelemetryTracker();
  let printTimeLearnerInstance = null;

  function getPrintTimeLearner() {
    if (printTimeLearnerInstance) return printTimeLearnerInstance;
    const modelPath = path.join(app.getPath('userData'), 'print-time-model.json');
    printTimeLearnerInstance = createPrintTimeLearner({
      storagePath: modelPath,
      onSessionCompleted: async (session) => {
        appendLog(
          'info',
          `Sesión de impresión registrada (${session.materialCode} · ${session.speedMode}/${session.directionMode}): ${session.elapsedSeconds}s`
            + (session.effectiveSqmPerHour ? ` (${session.effectiveSqmPerHour} m²/h)` : '')
        );
        if (supabaseClient && isUuid(config.organizationId) && isUuid(config.branchId)) {
          await supabaseClient.from('fleet_print_sessions').insert({
            organization_id: config.organizationId,
            branch_id: config.branchId,
            device_id: isUuid(config.deviceId) ? config.deviceId : null,
            printer_id: session.printerId,
            printer_name: session.printerName,
            job_file: session.jobFile,
            order_code: session.orderCode,
            material_code: session.materialCode,
            speed_mode: session.speedMode,
            direction_mode: session.directionMode,
            width_cm: session.widthCm,
            height_cm: session.heightCm,
            total_sqm: session.totalSqm,
            elapsed_seconds: session.elapsedSeconds,
            estimated_seconds: session.estimatedSeconds,
            effective_sqm_per_hour: session.effectiveSqmPerHour,
            rip_program: session.ripProgram,
            started_at: session.startedAt,
            completed_at: session.completedAt,
          });
        }
      },
    });
    return printTimeLearnerInstance;
  }

  function writeCrashLog(kind, err) {
    healthTelemetry.recordCrash(kind, err);
    try {
      const userDataDir = app.getPath('userData');
      fs.mkdirSync(userDataDir, { recursive: true });
      const logPath = path.join(userDataDir, 'crash.log');
      const detail = err?.stack || err?.message || String(err || 'Error desconocido');
      const line = `[${new Date().toISOString()}] [${kind}] ${detail}\n`;
      try {
        if (fs.existsSync(logPath) && fs.statSync(logPath).size > 2 * 1024 * 1024) {
          fs.writeFileSync(logPath, line, 'utf8');
          return;
        }
      } catch {
        // Ignore rotation check error
      }
      fs.appendFileSync(logPath, line, 'utf8');
    } catch {
      // Never throw from crash logger
    }
  }

  process.on('uncaughtException', (err) => {
    writeCrashLog('uncaughtException', err);
    try {
      appendLog('error', `Excepción recuperada: ${err?.message || String(err)}`);
    } catch {
      // Ignore if log state unavailable
    }
  });

  process.on('unhandledRejection', (reason) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    writeCrashLog('unhandledRejection', err);
    try {
      appendLog('error', `Promesa rechazada: ${err.message}`);
    } catch {
      // Ignore if log state unavailable
    }
  });

  let supabaseState = 'unconfigured';
  let supabaseMessage = 'Falta emparejar con Visual Corp Suite.';
  let appStatus = {
    found: false,
    minimized: false,
    title: null,
    processName: null,
    className: null,
    exePath: null,
    pid: 0,
    isElevated: false,
    bridgeElevated: false,
    uipiBlocked: false,
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    clientWidth: 0,
    clientHeight: 0,
    checkedAt: null,
  };
  let telemetryData = {
    windowTitle: null,
    processName: null,
    activeJobTitle: null,
    detectedStatusText: 'Sin señal',
    progressPercent: null,
    etaMinutes: null,
    statusHint: 'idle',
    inkBreakdown: { C: null, M: null, Y: null, K: null, W: null },
    inkReadings: [],
    metersReadings: [],
    metrics: [],
    logFile: null,
    logLines: [],
    lastLogLine: null,
    capturedAt: null,
  };
  let activeAlert = null;
  const dismissedAlertIds = new Set();
  let lastScreenshot = null;
  let sessionClicks = 0;
  let lastProgressSample = null;
  let lastMetricsPersistAt = Date.now();
  let lastParsedLogLine = '';
  let lastAction = null;
  let updateStatus = {
    state: 'idle',
    version: app.getVersion(),
    percent: 0,
    message: 'Listo para comprobar actualizaciones.',
  };
  let installImmediatelyWhenReady = false;
  let pendingRestartWhenUpToDate = false;
  let updateRetryTimer = null;
  const pendingUserPromptScripts = new Map();

  function buildRemoteScriptPromptPayload(script) {
    return {
      id: script.id,
      title: script.title,
      shell: script.shell,
      scriptBody: script.scriptBody,
      requestedByName: script.requestedByName || 'Administrador',
      requestedByEmail: script.requestedByEmail || '',
      createdAt: script.createdAt,
    };
  }

  function replayPendingUserPromptScripts() {
    if (!pendingUserPromptScripts.size) return;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    for (const script of pendingUserPromptScripts.values()) {
      try {
        mainWindow.webContents.send('bridge:remote-script-prompt', buildRemoteScriptPromptPayload(script));
      } catch {
        // Ignore send errors while window is closing/reloading
      }
    }
  }

  async function expireStaleUserPromptScripts(maxAgeMs = 30 * 60 * 1000) {
    if (!pendingUserPromptScripts.size) return 0;
    const now = Date.now();
    const expiredIds = [];
    for (const [id, script] of pendingUserPromptScripts.entries()) {
      const refMs = Date.parse(script.promptedAt || script.createdAt || '') || now;
      if (maxAgeMs <= 0 || now - refMs >= maxAgeMs) {
        expiredIds.push(id);
      }
    }
    if (!expiredIds.length) return 0;
    for (const id of expiredIds) {
      const script = pendingUserPromptScripts.get(id);
      pendingUserPromptScripts.delete(id);
      if (supabaseClient && script) {
        try {
          await supabaseClient.rpc('complete_fleet_remote_script', {
            p_script_id: script.id,
            p_status: 'expired',
            p_exit_code: 124,
            p_stdout: '',
            p_stderr: maxAgeMs <= 0
              ? 'Solicitud de ejecución cancelada al cerrar Visual Corp Control.'
              : 'Tiempo de espera expirado (30 min) sin respuesta del usuario.',
          });
        } catch {
          // Ignore cleanup RPC error
        }
      }
    }
    return expiredIds.length;
  }

  const processedCommandIds = new Set();
  const logs = [];
  let win32Queue = Promise.resolve();
  let win32Busy = false;

  // Persistent PowerShell Win32 Worker state
  let workerProc = null;
  let workerReady = false;
  let workerStdoutBuf = '';
  let workerStdoutDecoder = new StringDecoder('utf8');
  let workerSeq = 0;
  let workerStartPromise = null;
  let workerConsecutiveFailures = 0;
  let workerNextRetryAt = 0;
  const workerPending = new Map();

  function generatePrinterId() {
    const rawHost = os
      .hostname()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 14);
    const suffix = crypto.randomBytes(3).toString('hex');
    return `prn-${rawHost || 'pc'}-${suffix}`;
  }

  function getConfigPath() {
    return path.join(app.getPath('userData'), 'config.json');
  }

  function getAuthSessionPath() {
    return path.join(app.getPath('userData'), 'supabase-device-session.bin');
  }

  function hasStoredEncryptedSession() {
    const authPath = getAuthSessionPath();
    return fs.existsSync(authPath) || fs.existsSync(`${authPath}.bak`);
  }

  function getEncryptedAuthStorage() {
    const authPath = getAuthSessionPath();
    const backupPath = `${authPath}.bak`;
    const requireEncryption = () => {
      if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
        throw new Error('Windows no ofrece almacenamiento cifrado para guardar la sesión del puente.');
      }
    };
    const readEncryptedKey = (targetPath, expectedKey) => {
      if (!fs.existsSync(targetPath)) return null;
      requireEncryption();
      const sealed = fs.readFileSync(targetPath);
      const envelope = JSON.parse(safeStorage.decryptString(sealed));
      return envelope.key === expectedKey && typeof envelope.value === 'string' ? envelope.value : null;
    };
    const enqueueAuthStorage = (fn) => {
      const next = authStorageQueue.then(fn, fn);
      authStorageQueue = next.catch(() => {});
      return next;
    };
    return {
      async getItem(key) {
        return enqueueAuthStorage(async () => {
          let sawCorruptFile = false;
          try {
            const primary = readEncryptedKey(authPath, key);
            if (primary !== null) {
              lastAuthDecryptFailed = false;
              return primary;
            }
          } catch (error) {
            sawCorruptFile = true;
            appendLog('warn', `No se pudo recuperar la sesión cifrada principal: ${error.message}`);
          }
          try {
            const backup = readEncryptedKey(backupPath, key);
            if (backup !== null) {
              lastAuthDecryptFailed = false;
              appendLog('info', 'Sesión cifrada recuperada desde el respaldo local.');
              return backup;
            }
          } catch (error) {
            sawCorruptFile = true;
            appendLog('warn', `No se pudo recuperar el respaldo de sesión cifrada: ${error.message}`);
          }
          if (sawCorruptFile) {
            lastAuthDecryptFailed = true;
          }
          return null;
        });
      },
      async setItem(key, value) {
        return enqueueAuthStorage(async () => {
          requireEncryption();
          const sealed = safeStorage.encryptString(JSON.stringify({ key, value: String(value) }));
          writeFileAtomicWithBackup(authPath, sealed);
          lastAuthDecryptFailed = false;
        });
      },
      async removeItem(key) {
        return enqueueAuthStorage(async () => {
          for (const targetPath of [authPath, backupPath]) {
            if (!fs.existsSync(targetPath)) continue;
            try {
              requireEncryption();
              const envelope = JSON.parse(safeStorage.decryptString(fs.readFileSync(targetPath)));
              if (!key || envelope.key === key) fs.unlinkSync(targetPath);
            } catch {
              try {
                fs.unlinkSync(targetPath);
              } catch {
                // Ignore unlink errors
              }
            }
          }
        });
      },
    };
  }

  function clearEncryptedAuthSession() {
    const authPath = getAuthSessionPath();
    try {
      if (fs.existsSync(authPath)) fs.unlinkSync(authPath);
      const backupPath = `${authPath}.bak`;
      if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
      const tmpPath = `${authPath}.tmp`;
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (error) {
      throw new Error(`No se pudo retirar la sesión cifrada anterior: ${error.message}`);
    }
  }

  function createAuthenticatedSupabaseClient() {
    return createClient(config.supabaseUrl, config.supabaseKey, {
      auth: {
        storage: getEncryptedAuthStorage(),
        storageKey: 'visualcorp-printer-device-session',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
      realtime: {
        transport: WebSocketTransport,
        params: { eventsPerSecond: 10 },
      },
    });
  }

  const sanitizeMacro = sanitizeCustomMacro;
  const sanitizeSequence = sanitizeMacroSequence;

  function resolveActiveProgramProfile() {
    return (
      (config.programProfiles || []).find((item) => item.id === config.activeProgramProfileId) ||
      (config.programProfiles || [])[0] ||
      null
    );
  }

  function sanitizeTriggerBinding(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || '').trim() || `trg-${crypto.randomBytes(6).toString('hex')}`;
    const label = String(raw.label || '').trim().slice(0, 40);
    const triggerKey = String(raw.triggerKey || '').trim().slice(0, 40);
    const type = String(raw.type || raw.actionType || '').trim().toLowerCase();
    const target = String(raw.target || raw.actionTarget || '').trim().slice(0, 80);
    if (!label || !triggerKey || !VALID_TRIGGER_TYPES.has(type) || !target) return null;
    if (type === 'action' && ![...VALID_BUTTON_KEYS, 'focus_app'].includes(target)) return null;
    return {
      id,
      label,
      triggerKey,
      type,
      target,
      enabled: raw.enabled !== false,
      requiresConfirmation: Boolean(raw.requiresConfirmation ?? raw.requires_confirmation),
    };
  }

  function sanitizeNamedPoints(rawPoints, fallbackPoints = {}) {
    const source = rawPoints && typeof rawPoints === 'object' ? rawPoints : fallbackPoints;
    const clean = {};
    for (const [rawKey, rawPoint] of Object.entries(source || {}).slice(0, 60)) {
      const key = String(rawKey || '').trim().slice(0, 80);
      if (!key || VALID_BUTTON_KEYS.has(key) || !/^[a-z0-9][a-z0-9_-]{0,79}$/i.test(key)) continue;
      const point = sanitizePoint(rawPoint);
      if (point) clean[key] = point;
    }
    return clean;
  }

  function sanitizeProgramProfile(raw, fallback = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const target = src.targetProfile && typeof src.targetProfile === 'object' ? src.targetProfile : {};
    const rawPoints = src.points && typeof src.points === 'object' ? src.points : {};
    const macros = (Array.isArray(src.customMacros) ? src.customMacros : [])
      .map(sanitizeMacro)
      .filter(Boolean);
    const sequences = (Array.isArray(src.macroSequences) ? src.macroSequences : [])
      .map(sanitizeSequence)
      .filter(Boolean);
    const bindings = (Array.isArray(src.triggerBindings) ? src.triggerBindings : [])
      .map(sanitizeTriggerBinding)
      .filter(Boolean);
    const seen = new Set();
    const uniqueBindings = bindings.filter((binding) => {
      const key = binding.triggerKey.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 40);
    const profileId = String(src.id || '').trim() || `prog-${crypto.randomUUID()}`;
    return {
      id: profileId,
      label: String(src.label || fallback.label || 'Programa').trim().slice(0, 50) || 'Programa',
      remoteManaged: Boolean(src.remoteManaged),
      ripPresetId: RIP_PRESETS.some((preset) => preset.id === src.ripPresetId)
        ? src.ripPresetId
        : String(fallback.ripPresetId || 'custom'),
      targetProfile: {
        processName: String(target.processName ?? fallback.targetProfile?.processName ?? '').trim().slice(0, 80),
        className: String(target.className ?? fallback.targetProfile?.className ?? '').trim().slice(0, 120),
        windowMatch: String(target.windowMatch ?? fallback.targetProfile?.windowMatch ?? '').trim().slice(0, 120),
        exePath: String(target.exePath ?? fallback.targetProfile?.exePath ?? '').trim().slice(0, 520),
      },
      clickAnchor: src.clickAnchor === 'relative' ? 'relative' : fallback.clickAnchor === 'relative' ? 'relative' : 'offset',
      points: {
        play: sanitizePoint(rawPoints.play ?? fallback.points?.play),
        pause_resume: sanitizePoint(rawPoints.pause_resume ?? fallback.points?.pause_resume),
        cancel: sanitizePoint(rawPoints.cancel ?? fallback.points?.cancel),
      },
      extraPoints: sanitizeNamedPoints(src.extraPoints, fallback.extraPoints),
      customMacros: macros,
      macroSequences: sequences,
      triggerBindings: uniqueBindings,
    };
  }

  function sanitizeKeywords(raw) {
    let list = [];
    if (typeof raw === 'string') {
      list = raw.split(/[,;\r\n]+/);
    } else if (Array.isArray(raw)) {
      list = raw.map((item) => String(item || ''));
    }
    const cleaned = [];
    const seen = new Set();
    for (const item of list) {
      const val = item.trim().slice(0, 40);
      if (val && !seen.has(val.toLowerCase())) {
        seen.add(val.toLowerCase());
        cleaned.push(val);
      }
    }
    return cleaned.length ? cleaned.slice(0, 30) : [...DEFAULT_WATCHDOG_KEYWORDS];
  }

  function sanitizeAuditEntry(raw) {
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    return {
      id: String(raw.id || `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
      timestamp: raw.timestamp ? String(raw.timestamp) : new Date().toISOString(),
      operatorName: String(raw.operatorName || 'Operador').trim().slice(0, 40) || 'Operador',
      source: String(raw.source || 'pc').trim().slice(0, 30) || 'pc',
      action: String(raw.action || '').trim().slice(0, 40),
      label: String(raw.label || raw.action || '').trim().slice(0, 60),
      ok: Boolean(raw.ok),
      message: String(raw.message || '').trim().slice(0, 200),
    };
  }

  function normalizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const points = src.points && typeof src.points === 'object' ? src.points : {};
    const rawProfile = src.targetProfile && typeof src.targetProfile === 'object' ? src.targetProfile : {};

    const windowMatch = String(
      rawProfile.windowMatch !== undefined ? rawProfile.windowMatch : src.letopWindowMatch || 'LETOP'
    ).trim();
    const exePath = String(
      rawProfile.exePath !== undefined ? rawProfile.exePath : src.letopExePath || ''
    ).trim();
    const processName = String(rawProfile.processName || '').trim();
    const className = String(rawProfile.className || '').trim();

    const rawMacros = Array.isArray(src.customMacros) ? src.customMacros : [];
    const customMacros = [];
    const seenIds = new Set();
    for (const item of rawMacros) {
      const clean = sanitizeMacro(item);
      if (clean && !seenIds.has(clean.id)) {
        seenIds.add(clean.id);
        customMacros.push(clean);
      }
    }

    const rawSequences = Array.isArray(src.macroSequences) ? src.macroSequences : [];
    const macroSequences = [];
    const seenSeqIds = new Set();
    for (const item of rawSequences) {
      const clean = sanitizeSequence(item);
      if (clean && !seenSeqIds.has(clean.id)) {
        seenSeqIds.add(clean.id);
        macroSequences.push(clean);
      }
    }

    const rawAudit = Array.isArray(src.auditLog) ? src.auditLog : [];
    const auditLog = rawAudit.map(sanitizeAuditEntry).filter(Boolean).slice(0, MAX_AUDIT_LOG);
    const wasteLog = (Array.isArray(src.wasteLog) ? src.wasteLog : [])
      .map(sanitizeWasteEntry)
      .filter(Boolean)
      .slice(0, MAX_WASTE_LOG);
    const shiftChecklists = (Array.isArray(src.shiftChecklists) ? src.shiftChecklists : [])
      .map(sanitizeShiftChecklistEntry)
      .filter(Boolean)
      .slice(0, MAX_SHIFT_CHECKLISTS);
    const handsFree = sanitizeHandsFreeConfig(src.handsFree);

    const rawTargets = Array.isArray(src.printerTargets) ? src.printerTargets : [];
    const requestedTargetId = String(src.activePrinterTargetId || src.targetId || '').trim();
    const requestedPrinterId = String(src.printerId || '').trim();
    const activeStoredTarget = rawTargets.find((target) =>
      requestedTargetId && String(target?.targetId || '').trim() === requestedTargetId
    ) || rawTargets.find((target) =>
      requestedPrinterId && String(target?.printerId || '').trim() === requestedPrinterId &&
      (!requestedTargetId || !String(target?.targetId || '').trim())
    ) || null;
    const rawMetrics = activeStoredTarget?.metrics && typeof activeStoredTarget.metrics === 'object'
      ? activeStoredTarget.metrics
      : (src.metrics && typeof src.metrics === 'object' ? src.metrics : {});
    const todayDate = getLocalDateKey();
    const storedDate = String(rawMetrics.todayDate || todayDate);
    const sameDay = storedDate === todayDate;
    const metersToday = sameDay && Number.isFinite(Number(rawMetrics.metersToday))
      ? Math.max(0, Number(Number(rawMetrics.metersToday).toFixed(2)))
      : 0;
    const metersTotal = Number.isFinite(Number(rawMetrics.metersTotal))
      ? Math.max(metersToday, Number(Number(rawMetrics.metersTotal).toFixed(2)))
      : metersToday;
    const hoursActiveToday = sameDay && Number.isFinite(Number(rawMetrics.hoursActiveToday))
      ? Math.max(0, Number(Number(rawMetrics.hoursActiveToday).toFixed(3)))
      : 0;

    const maintIntervalRaw = Number(src.maintenanceIntervalHours);
    const maintenanceIntervalHours = Number.isFinite(maintIntervalRaw)
      ? Math.max(1, Math.min(72, Math.round(maintIntervalRaw)))
      : 6;

    const printerId = String(activeStoredTarget?.printerId || src.printerId || '').trim() || generatePrinterId();
    const printerName = String(activeStoredTarget?.printerName || src.printerName || '').trim() || os.hostname();
    const deviceId = String(src.deviceId || '').trim() || crypto.randomUUID();
    const deviceName = sanitizeDeviceName(src.deviceName);
    const operatorName = String(src.operatorName || '').trim().slice(0, 60);
    const assignedArea = String(src.assignedArea || '').trim().slice(0, 100);
    const identityConfirmed = Boolean(src.identityConfirmed);
    const legacyProfile = {
      id: 'legacy-default',
      label: 'Perfil heredado',
      ripPresetId: RIP_PRESETS.some((p) => p.id === src.ripPresetId) ? src.ripPresetId : 'custom',
      targetProfile: {
        processName,
        className,
        windowMatch: windowMatch || (processName ? '' : 'LETOP'),
        exePath,
      },
      clickAnchor: src.clickAnchor,
      points: {
        play: points.play,
        pause_resume: points.pause_resume,
        cancel: points.cancel,
      },
      extraPoints: src.extraPoints,
      customMacros,
      macroSequences,
      triggerBindings: Array.isArray(src.triggerBindings) ? src.triggerBindings : [],
    };
    const targetProfileSource = activeStoredTarget && Array.isArray(activeStoredTarget.programProfiles)
      ? activeStoredTarget.programProfiles
      : src.programProfiles;
    const rawProfiles = Array.isArray(targetProfileSource) && targetProfileSource.length
      ? targetProfileSource
      : [legacyProfile];
    const programProfiles = [];
    const profileIds = new Set();
    for (const rawProgram of rawProfiles) {
      const clean = sanitizeProgramProfile(rawProgram, legacyProfile);
      if (clean && !profileIds.has(clean.id)) {
        profileIds.add(clean.id);
        programProfiles.push(clean);
      }
    }
    if (!programProfiles.length) programProfiles.push(sanitizeProgramProfile(legacyProfile));
    const requestedProfileId = activeStoredTarget?.activeProgramProfileId || src.activeProgramProfileId;
    const activeProgramProfileId = programProfiles.some((p) => p.id === requestedProfileId)
      ? String(requestedProfileId)
      : programProfiles[0].id;
    const activeProfile = programProfiles.find((p) => p.id === activeProgramProfileId) || programProfiles[0];
    const normalizedTargets = [];
    const seenTargetKeys = new Set();
    const targetInputs = rawTargets.length
      ? rawTargets
      : [{
          targetId: src.targetId || '',
          printerId,
          printerName,
          assigned: Boolean(src.targetId),
          activeProgramProfileId,
          programProfiles,
        }];
    for (const rawTarget of targetInputs) {
      if (!rawTarget || typeof rawTarget !== 'object') continue;
      const targetPrinterId = String(rawTarget.printerId || '').trim();
      const targetControlId = String(rawTarget.targetId || '').trim();
      if (!targetPrinterId) continue;
      const key = targetControlId || targetPrinterId;
      if (seenTargetKeys.has(key)) continue;
      seenTargetKeys.add(key);
      const isActiveTarget = key === (String(activeStoredTarget?.targetId || '').trim() || printerId) ||
        (activeStoredTarget && !activeStoredTarget.targetId && targetPrinterId === printerId) ||
        (!activeStoredTarget && targetPrinterId === printerId);
      const rawTargetProfiles = isActiveTarget
        ? programProfiles
        : Array.isArray(rawTarget.programProfiles) && rawTarget.programProfiles.length
          ? rawTarget.programProfiles.map((profile) => sanitizeProgramProfile(profile)).filter(Boolean)
          : [sanitizeProgramProfile({
              id: 'legacy-default',
              label: 'Perfil local',
              ripPresetId: 'custom',
              targetProfile: { processName: '', className: '', windowMatch: '', exePath: '' },
              points: {}, extraPoints: {}, customMacros: [], macroSequences: [], triggerBindings: [],
            })];
      const targetProfiles = rawTargetProfiles.length ? rawTargetProfiles : [sanitizeProgramProfile({ id: 'legacy-default', label: 'Perfil local' })];
      const targetActiveId = targetProfiles.some((profile) => profile.id === rawTarget.activeProgramProfileId)
        ? String(rawTarget.activeProgramProfileId)
        : (isActiveTarget ? activeProgramProfileId : targetProfiles[0].id);
      normalizedTargets.push({
        targetId: targetControlId,
        printerId: targetPrinterId,
        printerName: String(rawTarget.printerName || (isActiveTarget ? printerName : '')).trim(),
        assetCode: String(rawTarget.assetCode || '').trim().slice(0, 80),
        assigned: rawTarget.assigned !== false && Boolean(targetControlId),
        activeProgramProfileId: targetActiveId,
        programProfiles: targetProfiles,
        metrics: rawTarget.metrics && typeof rawTarget.metrics === 'object'
          ? structuredCloneSafe(rawTarget.metrics)
          : isActiveTarget
            ? structuredCloneSafe({
                todayDate,
                metersToday,
                metersTotal,
                hoursActiveToday,
                lastCleaningAt: rawMetrics.lastCleaningAt ? String(rawMetrics.lastCleaningAt) : null,
                lastPrintAt: rawMetrics.lastPrintAt ? String(rawMetrics.lastPrintAt) : null,
              })
            : null,
      });
    }
    const activePrinterTargetId = String(
      activeStoredTarget?.targetId || src.activePrinterTargetId || src.targetId || printerId
    ).trim();
    if (!normalizedTargets.length) {
      normalizedTargets.push({
        targetId: String(src.targetId || '').trim(),
        printerId,
        printerName,
        assetCode: '',
        assigned: Boolean(src.targetId),
        activeProgramProfileId,
        programProfiles,
        metrics: structuredCloneSafe({
          todayDate,
          metersToday,
          metersTotal,
          hoursActiveToday,
          lastCleaningAt: rawMetrics.lastCleaningAt ? String(rawMetrics.lastCleaningAt) : null,
          lastPrintAt: rawMetrics.lastPrintAt ? String(rawMetrics.lastPrintAt) : null,
        }),
      });
    }

    return {
      printerId,
      targetId: String(activeStoredTarget?.targetId ?? src.targetId ?? '').trim(),
      activePrinterTargetId,
      printerTargets: normalizedTargets,
      deviceId,
      deviceName,
      operatorName,
      assignedArea,
      identityConfirmed,
      organizationId: String(src.organizationId || '').trim(),
      branchId: String(src.branchId || '').trim(),
      printerName,
      supabaseUrl: resolveSupabaseCredentials(src).supabaseUrl,
      supabaseKey: resolveSupabaseCredentials(src).supabaseKey,
      pairCode: '',
      ripPresetId: activeProfile.ripPresetId,
      activeProgramProfileId: activeProfile.id,
      programProfiles,
      targetProfile: { ...activeProfile.targetProfile },
      letopWindowMatch: activeProfile.targetProfile.windowMatch || '',
      letopExePath: activeProfile.targetProfile.exePath || '',
      clickAnchor: activeProfile.clickAnchor,
      autoLaunch: src.autoLaunch === undefined ? true : Boolean(src.autoLaunch),
      soundOnCommand: src.soundOnCommand === undefined ? true : Boolean(src.soundOnCommand),
      voiceTtsEnabled: src.voiceTtsEnabled === undefined ? false : Boolean(src.voiceTtsEnabled),
      telemetryEnabled: src.telemetryEnabled === undefined ? true : Boolean(src.telemetryEnabled),
      telemetryRules: sanitizeTelemetryRules(src.telemetryRules),
      logFolderPath: String(src.logFolderPath || '').trim(),
      watchdogEnabled: src.watchdogEnabled === undefined ? true : Boolean(src.watchdogEnabled),
      watchdogKeywords: sanitizeKeywords(src.watchdogKeywords),
      webcamUrl: String(src.webcamUrl || '').trim().slice(0, 300),
      maintenanceMacroId: String(src.maintenanceMacroId || '').trim(),
      maintenanceIntervalHours,
      extraPoints: activeProfile.extraPoints,
      triggerBindings: activeProfile.triggerBindings,
      metrics: {
        todayDate,
        metersToday,
        metersTotal,
        hoursActiveToday,
        lastCleaningAt: rawMetrics.lastCleaningAt ? String(rawMetrics.lastCleaningAt) : null,
        lastPrintAt: rawMetrics.lastPrintAt ? String(rawMetrics.lastPrintAt) : null,
      },
      points: structuredCloneSafe(activeProfile.points),
      customMacros: structuredCloneSafe(activeProfile.customMacros),
      macroSequences: structuredCloneSafe(activeProfile.macroSequences),
      auditLog,
      wasteLog,
      shiftChecklists,
      handsFree,
      pcUsageRole: sanitizeUsageRole(src.pcUsageRole),
      ripModuleEnabled:
        typeof src.ripModuleEnabled === 'boolean'
          ? Boolean(src.ripModuleEnabled)
          : isPrinterStationRole(sanitizeUsageRole(src.pcUsageRole)),
      pcUsageNotes: String(src.pcUsageNotes || '').trim().slice(0, 500),
      autoSwitchProfile: src.autoSwitchProfile === undefined ? false : Boolean(src.autoSwitchProfile),
      loadedRoll: sanitizeLoadedRoll(src.loadedRoll),
      lastHardwareFingerprint: String(src.lastHardwareFingerprint || '').trim().slice(0, 128),
      lastHardwareSnapshot:
        src.lastHardwareSnapshot && typeof src.lastHardwareSnapshot === 'object'
          ? structuredCloneSafe(src.lastHardwareSnapshot)
          : null,
      lanServerEnabled: src.lanServerEnabled === undefined ? true : Boolean(src.lanServerEnabled),
      lanPort:
        Number.isInteger(Number(src.lanPort)) && Number(src.lanPort) >= 1024 && Number(src.lanPort) <= 65535
          ? Number(src.lanPort)
          : 47821,
      lanToken: /^[0-9a-f]{32}$/i.test(String(src.lanToken || '').trim())
        ? String(src.lanToken).trim().toLowerCase()
        : crypto.randomBytes(16).toString('hex'),
      pendingLanSyncLogs: Array.isArray(src.pendingLanSyncLogs)
        ? src.pendingLanSyncLogs.filter((entry) => entry && typeof entry === 'object').slice(0, 100)
        : [],
      smbMounts: sanitizeSmbMounts(src.smbMounts),
      hotFolders: sanitizeHotFolders(src.hotFolders),
      artQueueDirPath: normalizeSafeFolderPath(src.artQueueDirPath),
      artQueueEnabled: src.artQueueEnabled === undefined ? true : Boolean(src.artQueueEnabled),
      artQueueWorkerEnabled: src.artQueueWorkerEnabled === undefined ? true : Boolean(src.artQueueWorkerEnabled),
      artQueueWorkerProfile: ['eco', 'balanced', 'turbo'].includes(String(src.artQueueWorkerProfile || '').trim().toLowerCase())
        ? String(src.artQueueWorkerProfile).trim().toLowerCase()
        : 'balanced',
      artQueueDesignerName: String(src.artQueueDesignerName || '').trim().slice(0, 60),
      artQueueDefaultAdvisor: String(src.artQueueDefaultAdvisor || '').trim().slice(0, 60),
      artQueuePcMappings: sanitizeArtPcMappings(src.artQueuePcMappings),
      allowRemotePcExplorer: src.allowRemotePcExplorer === undefined ? true : Boolean(src.allowRemotePcExplorer),
      remoteGatewayEnabled: Boolean(src.remoteGatewayEnabled),
      remoteGatewayPort:
        Number.isInteger(Number(src.remoteGatewayPort)) && Number(src.remoteGatewayPort) >= 1024 && Number(src.remoteGatewayPort) <= 65535
          ? Number(src.remoteGatewayPort)
          : DEFAULT_GATEWAY_PORT,
      remoteGatewayToken: /^[0-9a-f]{32,64}$/i.test(String(src.remoteGatewayToken || '').trim())
        ? String(src.remoteGatewayToken).trim().toLowerCase()
        : crypto.randomBytes(24).toString('hex'),
      gatewayExtraShares: Array.isArray(src.gatewayExtraShares)
        ? src.gatewayExtraShares
            .filter((s) => s && typeof s === 'object' && s.slug && s.folderPath)
            .slice(0, 20)
            .map((s) => ({
              slug: String(s.slug).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 48),
              shareName: String(s.shareName || s.slug).trim().slice(0, 64),
              folderPath: normalizeSafeFolderPath(s.folderPath),
              letter: validateDriveLetter(s.letter) || 'W:',
            }))
            .filter((s) => s.slug && s.folderPath)
        : [],
      artExplorerMode: ['auto', 'local', 'remote'].includes(String(src.artExplorerMode || '').toLowerCase())
        ? String(src.artExplorerMode).toLowerCase()
        : 'auto',
      tiffStudioOutputDir: normalizeSafeFolderPath(src.tiffStudioOutputDir),
      replicateApiToken: String(src.replicateApiToken || '').trim().slice(0, 200),
      viewMode: normalizeViewMode(src.viewMode),
      corporateEmail: sanitizeCorporateEmail(src.corporateEmail),
      googleProfile: sanitizeGoogleProfile(src.googleProfile),
    };
  }

  function loadConfig() {
    const filePath = getConfigPath();
    const backupPath = `${filePath}.bak`;
    let shouldPersistMigration = false;
    try {
      if (!fs.existsSync(filePath)) {
        if (fs.existsSync(backupPath)) {
          const backupRaw = fs.readFileSync(backupPath, 'utf8');
          const backupParsed = JSON.parse(backupRaw);
          config = normalizeConfig(backupParsed);
          shouldPersistMigration = true;
          appendLog('info', 'Configuración restaurada desde config.json.bak.');
        } else {
          config = normalizeConfig(DEFAULT_CONFIG);
          shouldPersistMigration = true;
        }
      } else {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (!parsed.printerId || !parsed.targetProfile || !parsed.deviceId || !parsed.programProfiles || !parsed.lanToken) {
          shouldPersistMigration = true;
        }
        config = normalizeConfig(parsed);
      }
    } catch (error) {
      let recoveredFromBackup = false;
      if (fs.existsSync(backupPath)) {
        try {
          const backupRaw = fs.readFileSync(backupPath, 'utf8');
          const backupParsed = JSON.parse(backupRaw);
          config = normalizeConfig(backupParsed);
          shouldPersistMigration = true;
          recoveredFromBackup = true;
          appendLog('warn', `config.json estaba dañado (${error.message}); restaurado desde config.json.bak.`);
        } catch {
          recoveredFromBackup = false;
        }
      }
      if (!recoveredFromBackup) {
        if (fs.existsSync(filePath)) {
          try {
            fs.copyFileSync(filePath, `${filePath}.corrupt.${Date.now()}`);
          } catch {
            // Best-effort quarantine copy
          }
        }
        config = normalizeConfig(DEFAULT_CONFIG);
        appendLog('error', `No se pudo leer config.json: ${error.message}`);
      }
    }
    if (shouldPersistMigration) {
      try {
        persistConfig(config, { silent: true });
      } catch {
        // Ignore initial write error
      }
    }
    return config;
  }

  function getPrinterTargetKey(target) {
    return String(target?.targetId || target?.printerId || '').trim();
  }

  function getPrinterTarget(targetId, source = config) {
    const key = String(targetId || '').trim();
    return (Array.isArray(source?.printerTargets) ? source.printerTargets : []).find((target) =>
      target.targetId === key || getPrinterTargetKey(target) === key
    ) || null;
  }

  function getAssignedPrinterTargets(source = config) {
    return (Array.isArray(source?.printerTargets) ? source.printerTargets : [])
      .filter((target) => target.assigned && isUuid(target.targetId) && isUuid(target.printerId));
  }

  function savePrinterTarget(target) {
    if (!target || !target.printerId) return false;
    const rows = structuredCloneSafe(Array.isArray(config.printerTargets) ? config.printerTargets : []);
    const key = getPrinterTargetKey(target);
    const index = rows.findIndex((item) => getPrinterTargetKey(item) === key || (!item.targetId && item.printerId === target.printerId));
    if (index >= 0) rows[index] = { ...rows[index], ...structuredCloneSafe(target) };
    else rows.push(structuredCloneSafe(target));
    const activeKey = String(config.activePrinterTargetId || config.targetId || config.printerId || '').trim();
    const active = rows.find((item) => getPrinterTargetKey(item) === activeKey) || null;
    let next = { ...config, printerTargets: rows };
    if (active) next = configForPrinterTarget(next, active);
    persistConfig(next, { silent: true });
    return true;
  }

  function configForPrinterTarget(source, target) {
    const next = structuredCloneSafe(source || config);
    const profile = target?.programProfiles?.find((item) => item.id === target.activeProgramProfileId) || target?.programProfiles?.[0];
    if (!target || !profile) return next;
    next.activePrinterTargetId = getPrinterTargetKey(target);
    next.targetId = target.targetId;
    next.printerId = target.printerId;
    next.printerName = target.printerName || next.printerName;
    next.programProfiles = structuredCloneSafe(target.programProfiles);
    next.metrics = target.metrics && typeof target.metrics === 'object'
      ? structuredCloneSafe(target.metrics)
      : {
          todayDate: getLocalDateKey(),
          metersToday: 0,
          metersTotal: 0,
          hoursActiveToday: 0,
          lastCleaningAt: null,
          lastPrintAt: null,
        };
    next.activeProgramProfileId = profile.id;
    next.targetProfile = structuredCloneSafe(profile.targetProfile);
    next.letopWindowMatch = profile.targetProfile.windowMatch || '';
    next.letopExePath = profile.targetProfile.exePath || '';
    next.ripPresetId = profile.ripPresetId;
    next.clickAnchor = profile.clickAnchor;
    next.points = structuredCloneSafe(profile.points);
    next.extraPoints = structuredCloneSafe(profile.extraPoints);
    next.customMacros = structuredCloneSafe(profile.customMacros);
    next.macroSequences = structuredCloneSafe(profile.macroSequences);
    next.triggerBindings = structuredCloneSafe(profile.triggerBindings);
    return next;
  }

  function activatePrinterTarget(targetId, { persist = false, silent = false } = {}) {
    const target = getPrinterTarget(targetId);
    if (!target) return false;
    const next = configForPrinterTarget(config, target);
    if (persist) {
      persistConfig(next, { silent });
    } else {
      config = normalizeConfig(next);
      if (!silent) emitState();
    }
    return true;
  }

  function persistConfig(nextConfig, { silent = false } = {}) {
    const source = structuredCloneSafe(nextConfig || {});
    const activeId = String(source.activeProgramProfileId || config.activeProgramProfileId || '');
    const profiles = Array.isArray(source.programProfiles) ? source.programProfiles : [];
    const currentProfile = profiles.find((p) => p.id === activeId);
    const previousProfile = config.programProfiles?.find((p) => p.id === activeId);
    if (currentProfile && previousProfile) {
      // Legacy settings/macro IPCs update these aliases. Mirror only the fields that
      // changed so profile switching does not copy stale values over another profile.
      for (const key of ['targetProfile', 'points', 'extraPoints', 'customMacros', 'macroSequences', 'triggerBindings', 'clickAnchor', 'ripPresetId']) {
        if (source[key] !== undefined && nextConfig?.[key] !== config[key]) {
          currentProfile[key] = structuredCloneSafe(source[key]);
        }
      }
    }
    const targetRows = Array.isArray(source.printerTargets)
      ? source.printerTargets
      : (Array.isArray(config.printerTargets) ? structuredCloneSafe(config.printerTargets) : []);
    const targetLookup = String(source.activePrinterTargetId || source.targetId || source.printerId || '').trim();
    const targetIndex = targetRows.findIndex((target) =>
      target.targetId === source.targetId || getPrinterTargetKey(target) === targetLookup ||
      (!source.targetId && target.printerId === source.printerId)
    );
    const previousTarget = targetIndex >= 0 ? targetRows[targetIndex] : {};
    const snapshot = {
      ...previousTarget,
      targetId: String(source.targetId || '').trim(),
      printerId: String(source.printerId || '').trim(),
      printerName: String(source.printerName || previousTarget.printerName || '').trim(),
      assigned: previousTarget.assigned === undefined ? Boolean(source.targetId) : Boolean(previousTarget.assigned),
      activeProgramProfileId: activeId,
      programProfiles: structuredCloneSafe(profiles),
      metrics: structuredCloneSafe(source.metrics || previousTarget.metrics || {}),
    };
    if (targetIndex >= 0) targetRows[targetIndex] = snapshot;
    else targetRows.push(snapshot);
    source.printerTargets = targetRows;
    source.activePrinterTargetId = getPrinterTargetKey(snapshot);
    config = normalizeConfig(source);
    const filePath = getConfigPath();
    writeFileAtomicWithBackup(filePath, JSON.stringify(config, null, 2), 'utf8');
    applyAutoLaunch(config.autoLaunch);
    if (!silent) {
      emitState();
    }
    return config;
  }

  function ensureElevatedWatchdogTask(enabled) {
    try {
      if (process.platform !== 'win32' || !app.isPackaged) return;
      if (enabled) {
        const exePath = String(process.execPath || '').replace(/'/g, "''");
        const watchdogPs = `if (-not (Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*Visual Corp Control*' })) { Start-Process -FilePath '${exePath}' -ArgumentList '--hidden' }`;
        const trCmd = `powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -Command "${watchdogPs.replace(/"/g, '\\"')}"`;
        execFile(
          'schtasks.exe',
          ['/Create', '/TN', 'VisualCorpControlWatchdog', '/TR', trCmd, '/SC', 'MINUTE', '/MO', '5', '/RL', 'HIGHEST', '/F'],
          { windowsHide: true, timeout: 8000 },
          () => {}
        );
      } else {
        execFile(
          'schtasks.exe',
          ['/Delete', '/TN', 'VisualCorpControlWatchdog', '/F'],
          { windowsHide: true, timeout: 5000 },
          () => {}
        );
      }
    } catch {
      // Ignore watchdog task registration failure
    }
  }

  let adminPrereqsApplied = false;
  async function ensureAdminWindowsPlatformPrereqs() {
    if (process.platform !== 'win32' || adminPrereqsApplied) return;
    adminPrereqsApplied = true;
    const ps = [
      '$isAdm = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
      'if (-not $isAdm) { exit 0 }',
      "$wcKey = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\WebClient\\Parameters'",
      'if (-not (Test-Path $wcKey)) { New-Item -Path $wcKey -Force | Out-Null }',
      "if ((Get-ItemProperty $wcKey -Name 'BasicAuthLevel' -ErrorAction SilentlyContinue).BasicAuthLevel -ne 2) { Set-ItemProperty -Path $wcKey -Name 'BasicAuthLevel' -Value 2 -Type DWord -Force }",
      "Set-ItemProperty -Path $wcKey -Name 'FileSizeLimitInBytes' -Value 0xffffffff -Type DWord -Force -ErrorAction SilentlyContinue",
      "Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -Name 'EnableLinkedConnections' -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue",
      "$svc = Get-Service -Name 'WebClient' -ErrorAction SilentlyContinue",
      "if ($svc -and ($svc.StartType -ne 'Automatic' -or $svc.Status -ne 'Running')) {",
      "  Set-Service -Name 'WebClient' -StartupType Automatic -ErrorAction SilentlyContinue",
      "  Restart-Service -Name 'WebClient' -Force -ErrorAction SilentlyContinue",
      '}',
    ].join('; ');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-Command', ps],
      { windowsHide: true, timeout: 12000 },
      () => {}
    );
  }

  function applyAutoLaunch(enabled) {
    try {
      if (process.platform !== 'win32') {
        return;
      }
      if (app.isPackaged) {
        const exePath = process.execPath;
        if (enabled) {
          // Use elevated Task Scheduler entry so UAC-elevated app auto-starts cleanly on logon
          execFile(
            'schtasks.exe',
            [
              '/Create',
              '/TN',
              'VisualCorpControlAutoStart',
              '/TR',
              `"${exePath}" --hidden`,
              '/SC',
              'ONLOGON',
              '/RL',
              'HIGHEST',
              '/F',
            ],
            { windowsHide: true, timeout: 8000 },
            (err) => {
              if (err) {
                try {
                  app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] });
                } catch {}
              } else {
                try {
                  app.setLoginItemSettings({ openAtLogin: false });
                } catch {}
              }
            }
          );
          ensureElevatedWatchdogTask(true);
        } else {
          execFile(
            'schtasks.exe',
            ['/Delete', '/TN', 'VisualCorpControlAutoStart', '/F'],
            { windowsHide: true, timeout: 5000 },
            () => {}
          );
          ensureElevatedWatchdogTask(false);
          app.setLoginItemSettings({ openAtLogin: false });
        }
      }
    } catch (error) {
      appendLog('warn', `No se pudo configurar inicio automático: ${error.message}`);
    }
  }

  function appendLog(level, message, meta = null) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      message: String(message || ''),
      meta,
    };
    logs.unshift(entry);
    if (logs.length > MAX_LOGS) {
      logs.length = MAX_LOGS;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('bridge:log-entry', entry);
    }
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function ensureDailyMetricsReset() {
    const today = getLocalDateKey();
    if (!config.metrics) {
      config.metrics = structuredCloneSafe(DEFAULT_CONFIG.metrics);
    }
    if (config.metrics.todayDate !== today) {
      config.metrics.todayDate = today;
      config.metrics.metersToday = 0;
      config.metrics.hoursActiveToday = 0;
      persistConfig(config, { silent: true });
    }
  }

  function computeMaintenanceStats() {
    ensureDailyMetricsReset();
    const m = config.metrics || DEFAULT_CONFIG.metrics;
    const nowMs = Date.now();
    const intervalHrs = Number(config.maintenanceIntervalHours || 6);

    let idleMinutesSincePrint = null;
    if (m.lastPrintAt) {
      const lastPrintMs = Date.parse(m.lastPrintAt);
      if (Number.isFinite(lastPrintMs)) {
        idleMinutesSincePrint = Math.max(0, Math.round((nowMs - lastPrintMs) / 60000));
      }
    }

    let hoursSinceCleaning = null;
    if (m.lastCleaningAt) {
      const lastCleanMs = Date.parse(m.lastCleaningAt);
      if (Number.isFinite(lastCleanMs)) {
        hoursSinceCleaning = Number(((nowMs - lastCleanMs) / 3600000).toFixed(2));
      }
    }

    const needsMaintenance = Boolean(
      (hoursSinceCleaning !== null && hoursSinceCleaning >= intervalHrs) ||
        (hoursSinceCleaning === null && Number(m.hoursActiveToday || 0) >= intervalHrs)
    );

    return {
      todayDate: m.todayDate,
      metersToday: Number(m.metersToday || 0),
      metersTotal: Number(m.metersTotal || 0),
      hoursActiveToday: Number(Number(m.hoursActiveToday || 0).toFixed(2)),
      lastCleaningAt: m.lastCleaningAt || null,
      lastPrintAt: m.lastPrintAt || null,
      idleMinutesSincePrint,
      hoursSinceCleaning,
      maintenanceIntervalHours: intervalHrs,
      needsMaintenance,
    };
  }

  function recordAudit({ operatorName = 'PC Local', source = 'pc', action = '', label = '', ok = true, message = '' }) {
    const entry = sanitizeAuditEntry({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      operatorName,
      source,
      action,
      label: label || action,
      ok,
      message,
    });
    const list = Array.isArray(config.auditLog) ? [entry, ...config.auditLog] : [entry];
    config.auditLog = list.slice(0, MAX_AUDIT_LOG);
    try {
      persistConfig(config, { silent: true });
    } catch {
      // Ignore audit persist error
    }
    return entry;
  }

  function notifyRendererTts(text) {
    if (!config.voiceTtsEnabled || !text) {
      return;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('bridge:tts-announce', {
        text: String(text),
        at: new Date().toISOString(),
      });
    }
  }

  function buildFullTelemetryPayload(maintOverride = null) {
    const maint = maintOverride || computeMaintenanceStats();
    return {
      ...telemetryData,
      metersToday: maint.metersToday,
      metersTotal: maint.metersTotal,
      hoursActiveToday: maint.hoursActiveToday,
      lastCleaningAt: maint.lastCleaningAt,
      idleMinutesSincePrint: maint.idleMinutesSincePrint,
      needsMaintenance: maint.needsMaintenance,
      sessionClicks,
      watcherActive: Boolean(config.watchdogEnabled),
      lastLogLine:
        Array.isArray(telemetryData.logLines) && telemetryData.logLines.length
          ? telemetryData.logLines[telemetryData.logLines.length - 1]
          : null,
      updatedAt: new Date().toISOString(),
    };
  }

  function getSnapshot() {
    const maintenance = computeMaintenanceStats();
    return {
      appVersion: app.getVersion(),
      machineName: os.hostname(),
      effectiveDeviceName: config.deviceName || os.hostname(),
      isPackaged: app.isPackaged,
      configPath: getConfigPath(),
      config: structuredCloneSafe(config),
      supabase: {
        state: supabaseState,
        message: supabaseMessage,
      },
      connectionHealth: {
        sessionStartedAt,
        lastSuccessfulHeartbeatAt,
        lastSuccessfulPresenceAt,
        consecutiveHeartbeatFailures,
        reconnectCountToday: reconnectCountDate === getLocalDateKey() ? reconnectCountToday : 0,
        reconnectAttempts,
        hasStoredSession: hasStoredEncryptedSession(),
        lastAuthDecryptFailed,
      },
      letop: structuredCloneSafe(appStatus),
      appStatus: structuredCloneSafe(appStatus),
      telemetry: buildFullTelemetryPayload(maintenance),
      maintenance,
      activeAlert: activeAlert ? structuredCloneSafe(activeAlert) : null,
      lastScreenshot: lastScreenshot ? structuredCloneSafe(lastScreenshot) : null,
      auditLog: Array.isArray(config.auditLog) ? structuredCloneSafe(config.auditLog) : [],
      lastAction: lastAction ? structuredCloneSafe(lastAction) : null,
      lastHardwareAudit: lastHardwareAudit ? structuredCloneSafe(lastHardwareAudit) : null,
      hardwareAuditHistory: Array.isArray(hardwareAuditHistory) ? structuredCloneSafe(hardwareAuditHistory.slice(0, 30)) : [],
      teamDirectory: VISUAL_CORP_TEAM,
      healthTelemetry: healthTelemetry.getSummary(),
      printTimeLearnerStats: getPrintTimeLearner().getStats(),
      updateStatus: structuredCloneSafe(updateStatus),
      ripPresets: RIP_PRESETS,
      pcUsageRoles: PC_USAGE_ROLES,
      approvedPackages: listApprovedPackages(),
      remotePlaybooks: listRemotePlaybooks(),
      activeModules: resolveActiveModules(config),
      moduleCatalog: MODULE_CATALOG,
      wasteReasons: WASTE_REASONS,
      wasteStats: computeWasteStats(config.wasteLog),
      shiftStatus: computeTodayShiftStatus(config.shiftChecklists),
      handsFreeStatus: structuredCloneSafe(handsFreeStatus),
      qrConnect: structuredCloneSafe(qrConnectState),
      lanInfo: (() => {
        const ips = getLanIpv4Addresses();
        const port = Number(config.lanPort || 47821);
        const token = String(config.lanToken || '');
        const primaryIp = ips[0] || '';
        const qrUri = primaryIp && token ? `vc-lan://${primaryIp}:${port}?token=${encodeURIComponent(token)}` : '';
        if (qrUri && qrUri !== cachedLanQrKey) {
          cachedLanQrKey = qrUri;
          cachedLanQrSvg = generateQrSvgSync(qrUri, 176);
        } else if (!qrUri) {
          cachedLanQrKey = '';
          cachedLanQrSvg = '';
        }
        return {
          enabled: Boolean(config.lanServerEnabled),
          port,
          discoveryPort: LAN_DISCOVERY_PORT,
          token,
          ips,
          listening: Boolean(lanServer && lanServer.listening),
          discoveryListening: Boolean(lanDiscoverySocket),
          qrUri,
          qrSvg: cachedLanQrSvg,
          pendingSyncCount: Array.isArray(config.pendingLanSyncLogs) ? config.pendingLanSyncLogs.length : 0,
        };
      })(),
      defaultTelemetryRules: DEFAULT_TELEMETRY_RULES,
      logs: logs.slice(0, 80),
    };
  }

  function flushEmitStateNow() {
    if (emitStateTimer) {
      clearTimeout(emitStateTimer);
      emitStateTimer = null;
    }
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
      lastEmitStateAt = Date.now();
      mainWindow.webContents.send('bridge:state-changed', getSnapshot());
    }
    updateTrayTooltip();
  }

  function emitState({ immediate = false } = {}) {
    if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible() || mainWindow.isMinimized()) {
      updateTrayTooltip();
      return;
    }
    const elapsed = Date.now() - lastEmitStateAt;
    if (immediate || elapsed >= 250) {
      flushEmitStateNow();
      return;
    }
    if (!emitStateTimer) {
      emitStateTimer = setTimeout(() => {
        emitStateTimer = null;
        flushEmitStateNow();
      }, Math.max(40, 250 - elapsed));
    }
  }

  function emitUpdateStatus(next) {
    updateStatus = {
      ...updateStatus,
      ...next,
    };
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
      mainWindow.webContents.send('update-status', updateStatus);
    }
    if (next?.state !== 'progress') {
      emitState();
    }
  }

  function decodeBase64Url(token) {
    const normalized = String(token || '')
      .trim()
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    if (!normalized) {
      return '';
    }
    const paddingLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(paddingLength);
    return Buffer.from(padded, 'base64').toString('utf8');
  }

  function parseSetupString(raw) {
    const shortCodeSetup = parseShortPairingCode(raw, config);
    if (shortCodeSetup) return shortCodeSetup;

    const cleaned = String(raw || '').trim().replace(/^["']|["']$/g, '');
    if (!cleaned) {
      throw new Error('Pega la clave rápida vc-letop://setup?d=... antes de conectar.');
    }

    let decodedJson = '';
    if (/^vc-(letop|impresoras):\/\//i.test(cleaned)) {
      let parsedUrl;
      try {
        parsedUrl = new URL(cleaned);
      } catch {
        throw new Error('La clave rápida no tiene formato de enlace válido.');
      }

      const routeName = `${parsedUrl.hostname}${parsedUrl.pathname}`.toLowerCase();
      if (!routeName.includes('setup')) {
        throw new Error('El enlace debe corresponder a vc-letop://setup?d=... o vc-impresoras://setup?d=...');
      }

      const encodedPayload = parsedUrl.searchParams.get('d');
      if (!encodedPayload) {
        throw new Error('La clave rápida no incluye el parámetro ?d=...');
      }

      decodedJson = decodeBase64Url(encodedPayload);
    } else if (cleaned.startsWith('{')) {
      decodedJson = cleaned;
    } else {
      decodedJson = decodeBase64Url(cleaned);
    }

    let payload;
    try {
      payload = JSON.parse(decodedJson);
    } catch {
      throw new Error('No se pudo decodificar la clave rápida. Verifica que esté completa.');
    }

    const code = String(payload?.code ?? payload?.pairCode ?? '').trim();
    const url = String(payload?.url ?? payload?.supabaseUrl ?? '').trim().replace(/\/+$/, '');
    const key = String(payload?.key ?? payload?.supabaseKey ?? '').trim();

    if (!code) {
      throw new Error('La clave rápida no contiene el código de emparejamiento (code).');
    }
    if (!url) {
      throw new Error('La clave rápida no contiene la URL de Supabase (url).');
    }

    let parsedSupabaseUrl;
    try {
      parsedSupabaseUrl = new URL(url);
    } catch {
      throw new Error('La URL de Supabase dentro de la clave no es válida.');
    }
    if (!['https:', 'http:'].includes(parsedSupabaseUrl.protocol)) {
      throw new Error('La URL de Supabase debe comenzar con https:// o http://.');
    }
    if (parsedSupabaseUrl.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsedSupabaseUrl.hostname)) {
      throw new Error('El emparejamiento requiere HTTPS fuera de localhost.');
    }
    if (!key) {
      throw new Error('La clave rápida no contiene la llave pública de Supabase (key).');
    }
    return { code, url, key };
  }

  function resolveHardwareAuditScriptPath() {
    const candidates = app.isPackaged
      ? [
          path.join(process.resourcesPath, 'scripts', 'pc-hardware-audit.ps1'),
          path.join(process.resourcesPath, 'pc-hardware-audit.ps1'),
        ]
      : [path.join(__dirname, '..', 'scripts', 'pc-hardware-audit.ps1')];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    throw new Error(`No se encontró pc-hardware-audit.ps1 en: ${candidates.join(', ')}`);
  }

  function runHardwareAudit() {
    return new Promise((resolve) => {
      let scriptPath;
      try {
        scriptPath = resolveHardwareAuditScriptPath();
      } catch (error) {
        appendLog('error', error.message);
        resolve({ ok: false, message: error.message });
        return;
      }

      execFile(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
        {
          windowsHide: true,
          timeout: 25000,
          maxBuffer: 4 * 1024 * 1024,
          encoding: 'utf8',
        },
        (error, stdout, stderr) => {
          if (error) {
            const msg = `No se pudo completar el escaneo de hardware: ${error.message}`;
            appendLog('error', msg);
            resolve({ ok: false, message: msg, stderr: String(stderr || '').trim() });
            return;
          }
          const rawLine = String(stdout || '')
            .replace(/^\uFEFF/, '')
            .trim()
            .split(/\r?\n/)
            .filter(Boolean)
            .pop();
          if (!rawLine) {
            const msg = 'El script de diagnóstico de hardware no devolvió datos.';
            appendLog('error', msg);
            resolve({ ok: false, message: msg });
            return;
          }
          try {
            const parsed = JSON.parse(rawLine);
            const evaluated = evaluateHardwareAudit(parsed);
            const usageRole = sanitizeUsageRole(config.pcUsageRole);
            const usageNotes = String(config.pcUsageNotes || '').trim();
            const hardwareFingerprint = computeHardwareFingerprint(parsed);
            const isFirstScan = !config.lastHardwareFingerprint;
            const hardwareChanged = Boolean(
              config.lastHardwareFingerprint && config.lastHardwareFingerprint !== hardwareFingerprint
            );
            const changeSummary = computeHardwareDiff(config.lastHardwareSnapshot, parsed);
            const diskAlerts = Array.isArray(evaluated.diskAlerts) ? evaluated.diskAlerts : [];
            const summaryWithAlerts =
              diskAlerts.length && !evaluated.summary.includes(diskAlerts[0])
                ? `${evaluated.summary} Alertas disco: ${diskAlerts.join('; ')}.`
                : evaluated.summary;

            const enriched = {
              ...evaluated,
              summary: summaryWithAlerts,
              usageRole,
              usageNotes,
              hardwareFingerprint,
              isFirstScan,
              hardwareChanged,
              changeSummary,
              aiReviewPending: false,
            };
            lastHardwareAudit = enriched;
            saveHardwareAuditHistory(enriched);
            if (diskAlerts.length) {
              appendLog('warn', `Alerta preventiva de disco: ${diskAlerts.join(' · ')}`);
            }
            if (hardwareChanged) {
              appendLog('info', `Cambio de hardware detectado: ${changeSummary.join(' · ') || hardwareFingerprint}`);
            }
            appendLog(
              enriched.needsUpgrade ? 'warn' : 'success',
              `Diagnóstico PC (${PC_USAGE_ROLES[usageRole] || usageRole}): ${enriched.overallScore}/100 (${enriched.healthGrade}) · Motores: ${(enriched.collectorsUsed || []).join(', ') || 'CIM'} · ${enriched.recommendationsCount} recomendaciones.`
            );
            emitState();
            resolve({ ok: true, audit: enriched, message: enriched.summary });
          } catch (parseErr) {
            const msg = `Salida inválida del diagnóstico de hardware: ${parseErr.message}`;
            appendLog('error', msg);
            resolve({ ok: false, message: msg });
          }
        }
      );
    });
  }

  async function uploadHardwareAuditToSupabase(audit = lastHardwareAudit) {
    if (!audit || !audit.ok) {
      return {
        ok: false,
        hardwareChanged: false,
        isFirstScan: false,
        aiReviewPending: false,
        message: 'Primero ejecuta el escaneo de hardware de esta PC.',
      };
    }
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId) || !isUuid(config.deviceId)) {
      return {
        ok: false,
        hardwareChanged: Boolean(audit.hardwareChanged),
        isFirstScan: Boolean(audit.isFirstScan),
        aiReviewPending: false,
        message: 'El puente no está emparejado o conectado a Supabase. Conéctalo antes de subir el diagnóstico.',
      };
    }

    const hostname = String(audit.raw?.os?.hostname || os.hostname() || '').trim();
    const usageRole = sanitizeUsageRole(audit.usageRole || config.pcUsageRole);
    const usageNotes = String(audit.usageNotes ?? config.pcUsageNotes ?? '').trim();
    const hardwareFingerprint = String(audit.hardwareFingerprint || computeHardwareFingerprint(audit.raw)).trim();
    const changeSummary = Array.isArray(audit.changeSummary)
      ? audit.changeSummary
      : computeHardwareDiff(config.lastHardwareSnapshot, audit.raw);
    const prevFingerprint = String(config.lastHardwareFingerprint || '').trim();

    try {
      let rpcData = null;
      let usedFallback = false;

      const { data, error: rpcError } = await supabaseClient.rpc('submit_pc_hardware_diagnostic', {
        p_device_id: config.deviceId,
        p_hostname: hostname,
        p_usage_role: usageRole,
        p_usage_notes: usageNotes,
        p_hardware_fingerprint: hardwareFingerprint,
        p_overall_score: audit.overallScore,
        p_health_grade: audit.healthGrade,
        p_needs_upgrade: Boolean(audit.needsUpgrade),
        p_summary: audit.summary,
        p_component_grades: audit.componentGrades,
        p_recommendations: audit.recommendations,
        p_hardware_snapshot: audit.raw,
        p_change_summary: changeSummary,
      });

      if (rpcError) {
        const rpcErrLower = String(rpcError.message || '').toLowerCase();
        const isMissingRpc =
          rpcError.code === '42883' ||
          rpcError.code === 'PGRST202' ||
          rpcErrLower.includes('does not exist') ||
          rpcErrLower.includes('schema cache') ||
          rpcErrLower.includes('could not find the function');

        if (!isMissingRpc) {
          const msg = `Error subiendo diagnóstico a Supabase: ${rpcError.message}`;
          appendLog('warn', msg);
          return {
            ok: false,
            hardwareChanged: Boolean(prevFingerprint && prevFingerprint !== hardwareFingerprint),
            isFirstScan: !prevFingerprint,
            aiReviewPending: false,
            message: msg,
          };
        }

        usedFallback = true;
        const row = {
          organization_id: config.organizationId,
          branch_id: config.branchId,
          device_id: config.deviceId,
          hostname,
          usage_role: usageRole,
          usage_notes: usageNotes,
          hardware_fingerprint: hardwareFingerprint,
          hardware_change_summary: changeSummary,
          overall_score: audit.overallScore,
          health_grade: audit.healthGrade,
          needs_upgrade: Boolean(audit.needsUpgrade),
          summary: audit.summary,
          component_grades: audit.componentGrades,
          recommendations: audit.recommendations,
          hardware_snapshot: audit.raw,
          collected_at: audit.collectedAt,
        };
        const { error: upsertError } = await supabaseClient
          .from('device_hardware_diagnostics')
          .upsert(row, { onConflict: 'device_id' });
        if (upsertError) {
          const msgLower = String(upsertError.message || '').toLowerCase();
          const isMissingTable =
            upsertError.code === '42P01' ||
            upsertError.code === 'PGRST205' ||
            msgLower.includes('device_hardware_diagnostics') ||
            msgLower.includes('schema cache') ||
            msgLower.includes('does not exist');
          const msg = isMissingTable
            ? 'La tabla device_hardware_diagnostics aún no existe en Supabase (migración SQL pendiente). El informe local sí está listo.'
            : `Error subiendo diagnóstico a Supabase: ${upsertError.message}`;
          appendLog('warn', msg);
          return {
            ok: false,
            pendingMigration: isMissingTable,
            hardwareChanged: Boolean(prevFingerprint && prevFingerprint !== hardwareFingerprint),
            isFirstScan: !prevFingerprint,
            aiReviewPending: false,
            message: msg,
          };
        }
      } else {
        rpcData = data && typeof data === 'object' ? data : null;
      }

      const isFirstScan =
        typeof rpcData?.is_first_scan === 'boolean'
          ? rpcData.is_first_scan
          : typeof rpcData?.isFirstScan === 'boolean'
            ? rpcData.isFirstScan
            : !prevFingerprint;
      const hardwareChanged =
        typeof rpcData?.hardware_changed === 'boolean'
          ? rpcData.hardware_changed
          : typeof rpcData?.hardwareChanged === 'boolean'
            ? rpcData.hardwareChanged
            : Boolean(prevFingerprint && prevFingerprint !== hardwareFingerprint);
      const aiReviewPending =
        typeof rpcData?.ai_review_pending === 'boolean'
          ? rpcData.ai_review_pending
          : typeof rpcData?.aiReviewPending === 'boolean'
            ? rpcData.aiReviewPending
            : Boolean(isFirstScan || hardwareChanged);

      persistConfig(
        {
          ...config,
          lastHardwareFingerprint: hardwareFingerprint,
          lastHardwareSnapshot: audit.raw,
        },
        { silent: true }
      );

      if (lastHardwareAudit && lastHardwareAudit.collectedAt === audit.collectedAt) {
        lastHardwareAudit = {
          ...lastHardwareAudit,
          uploadedAt: new Date().toISOString(),
          usageRole,
          usageNotes,
          hardwareFingerprint,
          changeSummary,
          isFirstScan,
          hardwareChanged,
          aiReviewPending,
        };
        saveHardwareAuditHistory(lastHardwareAudit);
      }
      emitState();

      const okMsg = `Diagnóstico de ${hostname || 'esta PC'} (${audit.overallScore}/100) subido a Visual Corp Suite${usedFallback ? ' (fallback)' : ''}.`;
      appendLog('success', okMsg);
      return {
        ok: true,
        hardwareChanged,
        isFirstScan,
        aiReviewPending,
        message: okMsg,
      };
    } catch (err) {
      const msg = `No se pudo subir el diagnóstico a Supabase: ${err.message}`;
      appendLog('error', msg);
      return {
        ok: false,
        hardwareChanged: Boolean(prevFingerprint && prevFingerprint !== hardwareFingerprint),
        isFirstScan: !prevFingerprint,
        aiReviewPending: false,
        message: msg,
      };
    }
  }

  function resolveSafeCleanupScriptPath() {
    const candidates = app.isPackaged
      ? [
          path.join(process.resourcesPath, 'scripts', 'pc-safe-cleanup.ps1'),
          path.join(process.resourcesPath, 'pc-safe-cleanup.ps1'),
        ]
      : [path.join(__dirname, '..', 'scripts', 'pc-safe-cleanup.ps1')];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    throw new Error(`No se encontró pc-safe-cleanup.ps1 en: ${candidates.join(', ')}`);
  }

  function runSafeCleanup({ includeRecycleBin = false } = {}) {
    return new Promise((resolve) => {
      let scriptPath;
      try {
        scriptPath = resolveSafeCleanupScriptPath();
      } catch (error) {
        appendLog('error', error.message);
        resolve({ ok: false, message: error.message });
        return;
      }

      const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath];
      if (includeRecycleBin) {
        args.push('-IncludeRecycleBin');
      }

      execFile(
        'powershell.exe',
        args,
        {
          windowsHide: true,
          timeout: 60000,
          maxBuffer: 2 * 1024 * 1024,
          encoding: 'utf8',
        },
        (error, stdout, stderr) => {
          if (error) {
            const msg = `No se pudo ejecutar la limpieza segura: ${error.message}`;
            appendLog('error', msg);
            resolve({ ok: false, message: msg, stderr: String(stderr || '').trim() });
            return;
          }
          const rawLine = String(stdout || '')
            .replace(/^\uFEFF/, '')
            .trim()
            .split(/\r?\n/)
            .filter(Boolean)
            .pop();
          if (!rawLine) {
            const msg = 'El script de limpieza segura no devolvió respuesta.';
            appendLog('error', msg);
            resolve({ ok: false, message: msg });
            return;
          }
          try {
            const parsed = JSON.parse(rawLine);
            const freedMb = Number(parsed?.freedMb || 0);
            const filesDeleted = Number(parsed?.filesDeleted || 0);
            const foldersCleaned = Number(parsed?.foldersCleaned || 0);
            const diskFreeBeforeGb = Number(parsed?.diskFreeBeforeGb || 0);
            const diskFreeAfterGb = Number(parsed?.diskFreeAfterGb || 0);
            const warnings = Array.isArray(parsed?.warnings) ? parsed.warnings : [];
            const msg = `Limpieza segura PC: ${freedMb.toFixed(2)} MB liberados (${filesDeleted} archivos, ${foldersCleaned} carpetas). Disco libre: ${diskFreeAfterGb.toFixed(2)} GB.`;
            appendLog('success', msg);
            emitState();
            resolve({
              ok: Boolean(parsed?.ok),
              freedMb,
              filesDeleted,
              foldersCleaned,
              diskFreeBeforeGb,
              diskFreeAfterGb,
              warnings,
              message: msg,
            });
          } catch (parseErr) {
            const msg = `Salida inválida de limpieza segura: ${parseErr.message}`;
            appendLog('error', msg);
            resolve({ ok: false, message: msg });
          }
        }
      );
    });
  }

  function isActivePrintingForPowerGuard() {
    const pct = telemetryData?.progressPercent;
    if (typeof pct === 'number' && pct > 0 && pct < 100) {
      return true;
    }
    const nowMs = Date.now();
    const lastPrintMs = config.metrics?.lastPrintAt ? Date.parse(config.metrics.lastPrintAt) : NaN;
    if (Number.isFinite(lastPrintMs) && nowMs - lastPrintMs < 2 * 60 * 1000) {
      return true;
    }
    const teleCaptureMs = telemetryData?.capturedAt ? Date.parse(telemetryData.capturedAt) : NaN;
    if (
      telemetryData?.statusHint === 'printing' &&
      Number.isFinite(teleCaptureMs) &&
      nowMs - teleCaptureMs < 2 * 60 * 1000
    ) {
      return true;
    }
    return false;
  }

  function executePowerAction({ mode, delaySeconds = 30, force = false, operatorName = 'PC Local', source = 'pc' } = {}) {
    return new Promise((resolve) => {
      const normalizedMode = String(mode || '').trim().toLowerCase();
      if (!['shutdown', 'restart', 'sleep', 'cancel_power'].includes(normalizedMode)) {
        resolve({ ok: false, message: `Modo de energía no soportado: "${normalizedMode || 'vacío'}".` });
        return;
      }

      if ((normalizedMode === 'shutdown' || normalizedMode === 'restart') && !force && isActivePrintingForPowerGuard()) {
        const blockMsg = 'Hay una impresión activa; envía force=true o espera a que termine.';
        appendLog('warn', `Control de energía (${normalizedMode}) bloqueado: ${blockMsg}`);
        recordAudit({
          operatorName,
          source,
          action: 'pc_power',
          label: `Energía (${normalizedMode})`,
          ok: false,
          message: blockMsg,
        });
        emitState();
        resolve({ ok: false, blocked: true, mode: normalizedMode, message: blockMsg });
        return;
      }

      if (process.platform !== 'win32') {
        resolve({ ok: false, mode: normalizedMode, message: 'Control de energía solo disponible en Windows.' });
        return;
      }

      const rawDelay = Number(delaySeconds);
      const delay = Number.isFinite(rawDelay) ? Math.max(0, Math.min(3600, Math.round(rawDelay))) : 30;

      let cmd = 'shutdown.exe';
      let args = [];
      let actionMsg = '';

      if (normalizedMode === 'shutdown') {
        args = ['/s', '/t', String(delay), '/c', 'Visual Corp Control: apagado programado'];
        actionMsg = `Apagado programado en ${delay}s.`;
      } else if (normalizedMode === 'restart') {
        args = ['/r', '/t', String(delay), '/c', 'Visual Corp Control: reinicio programado'];
        actionMsg = `Reinicio programado en ${delay}s.`;
      } else if (normalizedMode === 'cancel_power') {
        args = ['/a'];
        actionMsg = 'Apagado o reinicio programado cancelado.';
      } else if (normalizedMode === 'sleep') {
        cmd = 'rundll32.exe';
        args = ['powrprof.dll,SetSuspendState', '0,1,0'];
        actionMsg = 'Suspensión del equipo iniciada.';
      }

      execFile(cmd, args, { windowsHide: true, timeout: 10000, encoding: 'utf8' }, (error, _stdout, stderr) => {
        if (error) {
          const detail = String(stderr || error.message || '').trim();
          const errMsg = normalizedMode === 'cancel_power'
            ? `No hay apagado programado o no se pudo cancelar (${detail || 'sin tarea activa'}).`
            : `No se pudo ejecutar ${normalizedMode}: ${detail || error.message}`;
          appendLog('warn', errMsg);
          recordAudit({
            operatorName,
            source,
            action: 'pc_power',
            label: `Energía (${normalizedMode})`,
            ok: false,
            message: errMsg,
          });
          emitState();
          resolve({ ok: false, mode: normalizedMode, message: errMsg });
          return;
        }
        appendLog('success', actionMsg);
        recordAudit({
          operatorName,
          source,
          action: 'pc_power',
          label: `Energía (${normalizedMode})`,
          ok: true,
          message: actionMsg,
        });
        emitState();
        resolve({ ok: true, mode: normalizedMode, delaySeconds: delay, message: actionMsg });
      });
    });
  }

  function shrinkJpegDataUrl(dataUrl, maxBytes = 350 * 1024) {
    if (!dataUrl || typeof dataUrl !== 'string') return '';
    const match = dataUrl.match(/^data:image\/[^;]+;base64,(.+)$/i);
    if (!match) return '';
    const rawBuf = Buffer.from(match[1], 'base64');
    if (rawBuf.length <= maxBytes) return dataUrl;
    if (!nativeImage) return '';
    try {
      let img = nativeImage.createFromDataURL(dataUrl);
      if (img.isEmpty()) return '';
      for (const quality of [48, 36, 28]) {
        const jpeg = img.toJPEG(quality);
        if (jpeg.length <= maxBytes) {
          return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
        }
      }
      const size = img.getSize();
      if (size?.width > 520) {
        img = img.resize({ width: 520 });
        const jpeg = img.toJPEG(36);
        if (jpeg.length <= maxBytes) {
          return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
        }
      }
    } catch {
      return '';
    }
    return '';
  }

  async function submitSupportTicket(payload = {}) {
    const src = payload && typeof payload === 'object' ? payload : {};
    const validCategories = new Set(['impresion', 'hardware', 'red', 'software', 'general']);
    const validSeverities = new Set(['alta', 'media', 'baja']);
    const title = String(src.title || '').trim().slice(0, 140);
    const category = validCategories.has(String(src.category || '').trim().toLowerCase())
      ? String(src.category).trim().toLowerCase()
      : 'general';
    const severity = validSeverities.has(String(src.severity || '').trim().toLowerCase())
      ? String(src.severity).trim().toLowerCase()
      : 'media';
    const description = String(src.description || '').trim().slice(0, 2000);
    const includeScreenshot = src.includeScreenshot !== false;
    const reportedByName = String(src.reportedByName || config.deviceName || os.hostname() || 'Operador')
      .trim()
      .slice(0, 80);

    if (!title) {
      return { ok: false, message: 'Escribe un título breve para el reporte.' };
    }
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId) || !isUuid(config.deviceId)) {
      return {
        ok: false,
        message: 'El puente debe estar emparejado y conectado a Visual Corp Suite para enviar el ticket.',
      };
    }

    let screenshotDataUrl = null;
    if (includeScreenshot) {
      try {
        const shot = await enqueueWin32Action(() => callWin32({ mode: 'screenshot', maxWidth: 720, quality: 52 }, 12000));
        if (shot?.ok && shot.screenshotDataUrl) {
          const fitted = shrinkJpegDataUrl(shot.screenshotDataUrl, 350 * 1024);
          if (fitted) screenshotDataUrl = fitted;
        }
      } catch {
        // Screenshot is optional best-effort
      }
    }

    const hardwareSnapshot = lastHardwareAudit?.ok
      ? {
          overallScore: lastHardwareAudit.overallScore,
          healthGrade: lastHardwareAudit.healthGrade,
          summary: lastHardwareAudit.summary,
          collectedAt: lastHardwareAudit.collectedAt,
          os: lastHardwareAudit.raw?.os || null,
          cpu: lastHardwareAudit.raw?.cpu || null,
          ram: lastHardwareAudit.raw?.ram || null,
          storage: lastHardwareAudit.raw?.storage || null,
          network: lastHardwareAudit.raw?.network || null,
        }
      : {
          lightweight: true,
          os: {
            hostname: os.hostname(),
            platform: os.platform(),
            release: os.release(),
            arch: os.arch(),
            uptimeHours: Number((os.uptime() / 3600).toFixed(1)),
          },
          ram: {
            totalGb: Number((os.totalmem() / (1024 ** 3)).toFixed(2)),
            freeGb: Number((os.freemem() / (1024 ** 3)).toFixed(2)),
          },
          lanIps: getLanIpv4Addresses(),
        };

    const diagnosticSnapshot = {
      appVersion: app.getVersion(),
      printerId: config.printerId,
      printerName: config.printerName,
      supabaseState,
      appStatus: structuredCloneSafe(appStatus),
      hardware: hardwareSnapshot,
      logs: logs.slice(0, 25),
      capturedAt: new Date().toISOString(),
    };

    try {
      const row = {
        organization_id: config.organizationId,
        branch_id: config.branchId,
        device_id: config.deviceId,
        hostname: String(config.deviceName || os.hostname() || '').trim(),
        category,
        severity,
        title,
        description,
        status: 'abierto',
        diagnostic_snapshot: diagnosticSnapshot,
        screenshot_data_url: screenshotDataUrl,
        reported_by_name: reportedByName,
      };
      const { data, error } = await supabaseClient
        .from('pc_support_tickets')
        .insert(row)
        .select('id,created_at')
        .maybeSingle();

      if (error) {
        const msgLower = String(error.message || '').toLowerCase();
        const isMissingTable =
          error.code === '42P01' ||
          error.code === 'PGRST205' ||
          msgLower.includes('pc_support_tickets') ||
          msgLower.includes('schema cache') ||
          msgLower.includes('does not exist');
        const errMsg = isMissingTable
          ? 'La tabla pc_support_tickets aún no existe en Supabase (migración SQL pendiente).'
          : `No se pudo enviar el ticket de soporte: ${error.message}`;
        appendLog('warn', errMsg);
        return { ok: false, pendingMigration: isMissingTable, message: errMsg };
      }

      const okMsg = `Ticket enviado a soporte (${category} · ${severity}): "${title}".`;
      appendLog('success', okMsg);
      recordAudit({
        operatorName: reportedByName,
        source: 'pc',
        action: 'support_ticket',
        label: 'Ticket Soporte',
        ok: true,
        message: okMsg,
      });
      emitState();
      return {
        ok: true,
        ticketId: data?.id || null,
        hasScreenshot: Boolean(screenshotDataUrl),
        message: okMsg,
      };
    } catch (err) {
      const errMsg = `Error enviando ticket de soporte: ${err.message}`;
      appendLog('error', errMsg);
      return { ok: false, message: errMsg };
    }
  }

  function verifyLanToken(headerValue) {
    const expected = String(config.lanToken || '').trim();
    const provided = String(headerValue || '').trim();
    if (!expected || !provided) return false;
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function pushPendingLanSyncLog(entry) {
    const list = Array.isArray(config.pendingLanSyncLogs) ? [...config.pendingLanSyncLogs] : [];
    list.unshift(entry);
    config.pendingLanSyncLogs = list.slice(0, 100);
    try {
      persistConfig(config, { silent: true });
    } catch {
      // Ignore persist error
    }
  }

  async function flushPendingLanSyncLogs(epoch = connectionEpoch) {
    if (epoch !== connectionEpoch || supabaseState !== 'connected') return 0;
    const pending = Array.isArray(config.pendingLanSyncLogs) ? config.pendingLanSyncLogs : [];
    if (!pending.length) return 0;
    const count = pending.length;
    for (const item of [...pending].reverse()) {
      const detail = `[LAN Offline Sync ${item.timestamp || ''}] ${item.operatorName || 'Operador LAN'}: ${item.action || ''} -> ${item.message || ''}`;
      appendLog(item.ok === false ? 'warn' : 'info', detail);
    }
    config.pendingLanSyncLogs = [];
    try {
      persistConfig(config, { silent: true });
    } catch {
      // Ignore persist error
    }
    appendLog('success', `Sincronizados ${count} comando(s) ejecutado(s) en modo Red Local (LAN).`);
    emitState();
    return count;
  }

  async function executeLanCommand(body = {}) {
    const action = String(body.action || '').trim().toLowerCase();
    const operatorName = String(body.operatorName || 'Operador LAN').trim().slice(0, 40) || 'Operador LAN';
    const source = 'android-lan';
    const allowedLanActions = new Set(['play', 'pause_resume', 'cancel', 'focus_app', 'ping', 'custom_macro', 'run_sequence']);
    if (!allowedLanActions.has(action)) {
      return { ok: false, statusCode: 400, message: `Acción LAN no soportada: "${action || 'vacía'}".`, executedVia: 'lan' };
    }

    if (config.soundOnCommand && action !== 'ping') {
      try {
        shell.beep();
      } catch {
        // Ignore beep errors
      }
    }

    let ok = false;
    let message = '';
    let label = action;

    if (action === 'ping') {
      const st = await refreshAppStatus({ force: true });
      ok = true;
      label = 'Ping LAN';
      message = st.found
        ? `LAN OK · "${config.printerName}" activa (${st.title}).`
        : `LAN OK · "${config.printerName}" en línea. Programa objetivo no detectado.`;
    } else if (action === 'focus_app') {
      const res = await enqueueWin32Action(() => callWin32({ mode: 'focus' }, 10000));
      ok = Boolean(res?.ok);
      label = 'Enfocar ventana';
      message = String(res?.message || (ok ? 'Ventana enfocada por LAN.' : 'No se pudo enfocar la ventana.'));
    } else if (action === 'run_sequence') {
      const sequenceId = String(body.sequenceId || '').trim();
      const seqResult = await executeSequenceById(sequenceId, { operatorName, source });
      ok = Boolean(seqResult.ok);
      label = seqResult.label || 'Secuencia LAN';
      message = seqResult.message;
      if (ok) notifyRendererTts(`Secuencia ${label} ejecutada por red local`);
      pushPendingLanSyncLog({
        id: `lan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        operatorName,
        source,
        action,
        label,
        ok,
        message,
      });
      emitState();
      return { ok, statusCode: ok ? 200 : 400, message, executedVia: 'lan' };
    } else if (action === 'custom_macro') {
      const macroId = String(body.macroId || '').trim();
      const macroRes = await executeMacroById(macroId, { operatorName, source });
      ok = Boolean(macroRes.ok);
      label = macroRes.label || 'Macro LAN';
      message = macroRes.message;
      pushPendingLanSyncLog({
        id: `lan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        operatorName,
        source,
        action,
        label,
        ok,
        message,
      });
      emitState();
      return {
        ok,
        statusCode: ok ? 200 : 400,
        message,
        executedVia: 'lan',
        ...(macroRes.screenshotDataUrl ? { screenshotDataUrl: macroRes.screenshotDataUrl } : {}),
      };
    } else {
      const point = config.points?.[action];
      label = action === 'play' ? 'Play / Print' : action === 'pause_resume' ? 'Pausa / Continuar' : 'Cancelar';
      if (!point || !Number.isFinite(point.relX) || !Number.isFinite(point.relY)) {
        ok = false;
        message = `Botón "${label}" no calibrado en "${config.printerName}".`;
      } else {
        const res = await executePointClick(point);
        ok = Boolean(res?.ok);
        message = String(res?.message || (ok ? `${label} ejecutado por LAN.` : 'No se pudo ejecutar el clic.'));
        if (ok) {
          sessionClicks += 1;
          if (action === 'play') {
            ensureDailyMetricsReset();
            config.metrics.lastPrintAt = new Date().toISOString();
            persistConfig(config, { silent: true });
          }
          notifyRendererTts(`${label} ejecutado por red local`);
        }
      }
      await refreshAppStatus({ force: true });
    }

    lastAction = { action, ok, message, at: new Date().toISOString() };
    appendLog(ok ? 'success' : 'warn', `[LAN ${operatorName}] ${label}: ${message}`);
    recordAudit({ operatorName, source, action, label, ok, message });
    pushPendingLanSyncLog({
      id: `lan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      operatorName,
      source,
      action,
      label,
      ok,
      message,
    });
    emitState();
    return { ok, statusCode: ok ? 200 : 400, message, executedVia: 'lan' };
  }

  function sendJsonResponse(res, statusCode, data) {
    if (res.writableEnded) return;
    const payload = JSON.stringify(data);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(payload);
  }

  function stopLanDiscoverySocket() {
    if (!lanDiscoverySocket) return;
    const sock = lanDiscoverySocket;
    lanDiscoverySocket = null;
    try {
      sock.close();
    } catch {
      // Ignore close errors
    }
  }

  function startLanDiscoverySocket() {
    if (!config.lanServerEnabled) return;
    if (lanDiscoverySocket) return;
    try {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sock.on('message', (msg, rinfo) => {
        try {
          const text = msg.toString('utf8').trim();
          if (!text || !text.startsWith('VC_DISCOVER')) return;
          const payload = buildLanDiscoveryPayload({
            hostname: os.hostname(),
            printerName: config.printerName,
            ips: getLanIpv4Addresses(),
            lanPort: Number(config.lanPort || 47821),
            version: app.getVersion(),
          });
          const buf = Buffer.from(JSON.stringify(payload), 'utf8');
          sock.send(buf, 0, buf.length, rinfo.port, rinfo.address, () => {});
        } catch {
          // Ignore malformed discovery packet
        }
      });
      sock.on('error', (err) => {
        appendLog('warn', `Auto-descubrimiento UDP (${LAN_DISCOVERY_PORT}) no disponible: ${err.message}`);
        if (lanDiscoverySocket === sock) {
          lanDiscoverySocket = null;
        }
        try {
          sock.close();
        } catch {
          // Ignore close error
        }
      });
      sock.bind(LAN_DISCOVERY_PORT, '0.0.0.0', () => {
        lanDiscoverySocket = sock;
        appendLog('info', `Auto-descubrimiento LAN UDP escuchando en puerto ${LAN_DISCOVERY_PORT}.`);
        emitState();
      });
    } catch (err) {
      appendLog('warn', `No se pudo iniciar socket UDP ${LAN_DISCOVERY_PORT}: ${err.message}`);
    }
  }

  function stopLanServer() {
    stopLanDiscoverySocket();
    if (!lanServer) return Promise.resolve();
    const srv = lanServer;
    lanServer = null;
    return new Promise((resolve) => {
      try {
        srv.close(() => resolve());
      } catch {
        resolve();
      }
    });
  }

  function startLanServer() {
    if (!config.lanServerEnabled) {
      stopLanDiscoverySocket();
      return Promise.resolve({ ok: true, listening: false });
    }
    startLanDiscoverySocket();
    if (lanServer && lanServer.listening) {
      return Promise.resolve({ ok: true, listening: true, port: Number(config.lanPort || 47821) });
    }
    const port = Number(config.lanPort || 47821);
    return new Promise((resolve) => {
      const server = http.createServer((req, res) => {
        const reqUrl = (req.url || '/').split('?')[0];
        if (req.method === 'GET' && reqUrl === '/api/health') {
          sendJsonResponse(res, 200, {
            ok: true,
            appVersion: app.getVersion(),
            hostname: os.hostname(),
            lanIps: getLanIpv4Addresses(),
            lanPort: port,
            printerName: config.printerName,
            printerId: config.printerId,
            branchId: config.branchId,
            targetFound: Boolean(appStatus.found),
            targetTitle: appStatus.title || null,
            targetProcess: appStatus.processName || null,
            calibrated: getCalibratedSummary(),
            macros: getPublicMacrosSummary(resolveActiveProgramProfile()),
            sequences: getPublicSequencesSummary(resolveActiveProgramProfile()),
          });
          return;
        }

        if (req.method === 'POST' && reqUrl === '/api/command') {
          const tokenHeader = req.headers['x-vc-lan-token'];
          if (!verifyLanToken(tokenHeader)) {
            sendJsonResponse(res, 401, { ok: false, message: 'Token LAN inválido o ausente.', executedVia: 'lan' });
            return;
          }

          let rawBody = '';
          let tooLarge = false;
          req.setEncoding('utf8');
          req.on('data', (chunk) => {
            if (tooLarge) return;
            rawBody += chunk;
            if (rawBody.length > 64 * 1024) {
              tooLarge = true;
              sendJsonResponse(res, 413, { ok: false, message: 'Payload demasiado grande.', executedVia: 'lan' });
            }
          });
          req.on('end', () => {
            if (tooLarge) return;
            let parsedBody = {};
            try {
              parsedBody = rawBody.trim() ? JSON.parse(rawBody) : {};
            } catch {
              sendJsonResponse(res, 400, { ok: false, message: 'JSON inválido en comando LAN.', executedVia: 'lan' });
              return;
            }
            const queued = commandQueue.then(() => executeLanCommand(parsedBody));
            commandQueue = queued.catch((err) => {
              appendLog('error', `Error en comando LAN: ${err.message}`);
            });
            queued
              .then((result) => {
                sendJsonResponse(res, result?.statusCode || (result?.ok ? 200 : 400), {
                  ok: Boolean(result?.ok),
                  message: result?.message || '',
                  executedVia: 'lan',
                });
              })
              .catch((err) => {
                sendJsonResponse(res, 500, { ok: false, message: err.message, executedVia: 'lan' });
              });
          });
          return;
        }

        sendJsonResponse(res, 404, { ok: false, message: 'Ruta LAN no encontrada.' });
      });

      server.on('error', (err) => {
        appendLog('warn', `Servidor LAN en puerto ${port} no disponible: ${err.message}`);
        if (lanServer === server) {
          lanServer = null;
        }
        emitState();
        resolve({ ok: false, listening: false, message: err.message });
      });

      server.listen(port, '0.0.0.0', () => {
        lanServer = server;
        appendLog('info', `Respaldo LAN directo escuchando en puerto ${port} (${getLanIpv4Addresses().join(', ') || '0.0.0.0'}).`);
        emitState();
        resolve({ ok: true, listening: true, port });
      });
    });
  }

  async function sendDeviceHeartbeat(epoch = connectionEpoch) {
    if (epoch !== connectionEpoch || !supabaseClient || !isUuid(config.deviceId)) {
      return false;
    }
    try {
      const { data, error } = await supabaseClient.rpc('touch_printer_device_heartbeat');
      if (error) {
        consecutiveHeartbeatFailures += 1;
        const now = Date.now();
        if (now - lastHeartbeatWarningAt >= 60000) {
          lastHeartbeatWarningAt = now;
          appendLog('warn', `Heartbeat del dispositivo falló: ${error.message}`);
        }
        if (isAuthFailureError(error) || consecutiveHeartbeatFailures >= 2) {
          scheduleReconnect(isAuthFailureError(error) ? 'heartbeat-auth-error' : 'heartbeat-watchdog');
        }
        return false;
      }
      if (!data) {
        consecutiveHeartbeatFailures += 1;
        const now = Date.now();
        if (now - lastHeartbeatWarningAt >= 60000) {
          lastHeartbeatWarningAt = now;
          appendLog('warn', 'Heartbeat del dispositivo devolvió null (sesión inactiva o dispositivo revocado).');
        }
        scheduleReconnect('heartbeat-null');
        return false;
      }
      lastSuccessfulHeartbeatAt = Date.now();
      consecutiveHeartbeatFailures = 0;
      void syncFleetDeviceTelemetry(epoch);
      return true;
    } catch (error) {
      consecutiveHeartbeatFailures += 1;
      const now = Date.now();
      if (now - lastHeartbeatWarningAt >= 60000) {
        lastHeartbeatWarningAt = now;
        appendLog('warn', `Error de red en heartbeat: ${error.message}`);
      }
      if (consecutiveHeartbeatFailures >= 2) {
        scheduleReconnect('heartbeat-network-watchdog');
      }
      return false;
    }
  }

  function scheduleDeviceHeartbeatLoop(epoch) {
    if (deviceHeartbeatTimer) {
      clearTimeout(deviceHeartbeatTimer);
      deviceHeartbeatTimer = null;
    }
    if (isQuitting || epoch !== connectionEpoch || !supabaseClient || !realtimeChannel) {
      return;
    }
    deviceHeartbeatTimer = setTimeout(async () => {
      deviceHeartbeatTimer = null;
      if (isQuitting || epoch !== connectionEpoch || !supabaseClient || !realtimeChannel) {
        return;
      }
      await sendDeviceHeartbeat(epoch);
      scheduleDeviceHeartbeatLoop(epoch);
    }, DEVICE_HEARTBEAT_INTERVAL_MS);
  }

  async function applyBridgeEnrollmentSession({
    supabaseUrl,
    supabaseKey,
    organizationId,
    branchId,
    printerId,
    deviceId,
    accessToken,
    refreshToken,
    sourceLabel = 'clave de emparejamiento',
  }) {
    if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
      throw new Error('Windows no ofrece almacenamiento cifrado. No se guardará la sesión del dispositivo.');
    }
    const cleanOrgId = String(organizationId || '').trim();
    const cleanBranchId = String(branchId || '').trim();
    const cleanPrinterId = String(printerId || '').trim();
    const cleanDeviceId = String(deviceId || config.deviceId || '').trim();
    const cleanAccessToken = String(accessToken || '').trim();
    const cleanRefreshToken = String(refreshToken || '').trim();
    const resolvedCreds = resolveSupabaseCredentials({ supabaseUrl, supabaseKey });

    if (!isUuid(cleanOrgId) || !isUuid(cleanBranchId) || !isUuid(cleanDeviceId) || (cleanPrinterId && !isUuid(cleanPrinterId))) {
      throw new Error('El servicio no devolvió organización, sucursal y dispositivo válidos; la impresora puede quedar pendiente de asignación.');
    }
    if (cleanDeviceId !== config.deviceId) {
      throw new Error('El ID del dispositivo no coincide con el equipo que solicitó la conexión.');
    }
    if (!cleanAccessToken || !cleanRefreshToken) {
      throw new Error('El servicio no emitió una sesión propia del dispositivo.');
    }

    await teardownSupabase();
    clearEncryptedAuthSession();
    const sameScope = config.organizationId === cleanOrgId && config.branchId === cleanBranchId;
    const existingTargets = sameScope && Array.isArray(config.printerTargets) ? config.printerTargets : [];
    const priorTarget = cleanPrinterId
      ? existingTargets.find((target) => target.printerId === cleanPrinterId)
      : null;
    const keepLegacyProfile = !cleanPrinterId || (sameScope && config.printerId === cleanPrinterId);
    const localProfiles = priorTarget?.programProfiles?.length
      ? structuredCloneSafe(priorTarget.programProfiles)
      : keepLegacyProfile
        ? structuredCloneSafe(config.programProfiles)
        : retainLocalProgramProfiles([]);
    const localActiveProfileId = localProfiles.some((profile) => profile.id === (priorTarget?.activeProgramProfileId || config.activeProgramProfileId))
      ? (priorTarget?.activeProgramProfileId || config.activeProgramProfileId)
      : localProfiles[0].id;
    const localPrinterId = cleanPrinterId || (keepLegacyProfile ? config.printerId : '') || generatePrinterId();
    const localPrinterName = String(config.printerName || os.hostname()).trim();
    const enrollmentTarget = {
      targetId: '',
      printerId: localPrinterId,
      printerName: localPrinterName,
      assetCode: '',
      assigned: false,
      activeProgramProfileId: localActiveProfileId,
      programProfiles: localProfiles,
      metrics: keepLegacyProfile ? structuredCloneSafe(config.metrics) : null,
    };

    await teardownSupabase();
    persistConfig({
      ...config,
      supabaseUrl: resolvedCreds.supabaseUrl,
      supabaseKey: resolvedCreds.supabaseKey,
      organizationId: cleanOrgId,
      branchId: cleanBranchId,
      printerId: localPrinterId,
      printerName: localPrinterName,
      targetId: '',
      activePrinterTargetId: localPrinterId,
      printerTargets: [enrollmentTarget],
      programProfiles: localProfiles,
      activeProgramProfileId: localActiveProfileId,
      deviceId: cleanDeviceId,
      pairCode: '',
    });

    supabaseClient = createAuthenticatedSupabaseClient();
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.setSession({
      access_token: cleanAccessToken,
      refresh_token: cleanRefreshToken,
    });
    if (sessionError || !sessionData?.session) {
      clearEncryptedAuthSession();
      supabaseClient = null;
      throw new Error(`No se pudo guardar la sesión cifrada del puente: ${sessionError?.message || 'sesión vacía'}`);
    }
    appendLog('success', `Dispositivo Windows conectado vía ${sourceLabel} en sucursal ${cleanBranchId}.`);
    reconnectAttempts = 0;
    consecutiveHeartbeatFailures = 0;
    lastAuthDecryptFailed = false;
    pendingDeviceNameSync = false;
    await connectSupabase();
    emitState();
    return config;
  }

  function extractEnrollmentSessionFromResponse(result) {
    const nestedSession = (result?.session && typeof result.session === 'object' ? result.session : null)
      || (result?.supabaseSession && typeof result.supabaseSession === 'object' ? result.supabaseSession : null)
      || (result?.data?.session && typeof result.data.session === 'object' ? result.data.session : null);
    const sessionSource = nestedSession ? { ...result, ...nestedSession } : result;
    return normalizeEnrollmentResponse(sessionSource);
  }

  function clearQrPollTimer() {
    if (qrPollTimer) {
      clearTimeout(qrPollTimer);
      qrPollTimer = null;
    }
  }

  function cancelQrConnect({ silent = false, status = 'idle', message = '' } = {}) {
    clearQrPollTimer();
    activeQrSession = null;
    qrConnectState = {
      active: false,
      status,
      sessionId: '',
      shortCode: '',
      approveUrl: '',
      qrSvg: '',
      expiresAt: '',
      message,
    };
    if (!silent) emitState();
    return { ok: true, state: getSnapshot() };
  }

  function scheduleQrPoll() {
    clearQrPollTimer();
    if (isQuitting || !activeQrSession) return;
    const currentSession = activeQrSession;
    qrPollTimer = setTimeout(async () => {
      qrPollTimer = null;
      if (isQuitting || !activeQrSession || activeQrSession !== currentSession) return;

      if (currentSession.expiresAt) {
        const expMs = Date.parse(currentSession.expiresAt);
        if (Number.isFinite(expMs) && Date.now() >= expMs) {
          cancelQrConnect({
            status: 'expired',
            message: 'El código QR expiró. Genera uno nuevo para continuar.',
          });
          appendLog('warn', 'Sesión QR expirada antes de aprobarse.');
          return;
        }
      }

      try {
        const response = await fetch(`${currentSession.supabaseUrl}/functions/v1/printer-device-qr-auth`, {
          method: 'POST',
          headers: {
            apikey: currentSession.supabaseKey,
            Authorization: `Bearer ${currentSession.supabaseKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action: 'poll',
            sessionId: currentSession.sessionId,
            pollToken: currentSession.pollToken,
          }),
          signal: AbortSignal.timeout(12000),
        });

        let result = {};
        try {
          result = await response.json();
        } catch {
          result = {};
        }

        if (!activeQrSession || activeQrSession !== currentSession) return;

        if (response.status === 404 || response.status === 410) {
          cancelQrConnect({
            status: 'expired',
            message: String(result?.message || 'La sesión QR expiró o fue cancelada.'),
          });
          return;
        }

        if (!response.ok) {
          scheduleQrPoll();
          return;
        }

        const status = String(result?.status || '').trim().toLowerCase();
        if (status === 'approved') {
          const normalized = extractEnrollmentSessionFromResponse(result);
          clearQrPollTimer();
          activeQrSession = null;
          await applyBridgeEnrollmentSession({
            supabaseUrl: result?.supabaseUrl || result?.supabase_url || currentSession.supabaseUrl,
            supabaseKey: result?.anonKey || result?.anon_key || result?.supabaseKey || result?.supabase_key || currentSession.supabaseKey,
            organizationId: normalized.organizationId,
            branchId: normalized.branchId,
            printerId: normalized.printerId,
            deviceId: normalized.deviceId || config.deviceId,
            accessToken: normalized.accessToken,
            refreshToken: normalized.refreshToken,
            sourceLabel: 'QR de Taller',
          });
          qrConnectState = {
            active: false,
            status: 'approved',
            sessionId: currentSession.sessionId,
            shortCode: qrConnectState.shortCode,
            approveUrl: qrConnectState.approveUrl,
            qrSvg: '',
            expiresAt: currentSession.expiresAt,
            message: 'PC conectada correctamente mediante QR.',
          };
          emitState();
          return;
        }

        if (status === 'expired' || status === 'rejected' || status === 'cancelled') {
          cancelQrConnect({
            status: status === 'expired' ? 'expired' : 'error',
            message: String(result?.message || (status === 'expired' ? 'El código QR expiró.' : 'Solicitud rechazada.')),
          });
          return;
        }
      } catch {
        // Retry silently on transient network hiccups
      }
      scheduleQrPoll();
    }, QR_POLL_INTERVAL_MS);
  }

  async function startQrConnect() {
    if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
      throw new Error('Windows no ofrece almacenamiento cifrado. No se puede iniciar el enlace QR.');
    }
    cancelQrConnect({ silent: true });

    const { supabaseUrl, supabaseKey } = resolveSupabaseCredentials(config);
    let response;
    try {
      response = await fetch(`${supabaseUrl}/functions/v1/printer-device-qr-auth`, {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'start',
          deviceId: config.deviceId,
          hostname: os.hostname(),
        }),
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      throw new Error(`No se pudo iniciar la sesión QR: ${error.message}`);
    }

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('El servicio QR devolvió una respuesta inválida.');
    }
    if (!response.ok) {
      throw new Error(String(result?.message || result?.error || `Error al iniciar QR (HTTP ${response.status}).`));
    }

    const sessionId = String(result?.sessionId || result?.session_id || '').trim();
    const shortCode = String(result?.shortCode || result?.short_code || '').trim();
    const pollToken = String(result?.pollToken || result?.poll_token || '').trim();
    const expiresAt = String(result?.expiresAt || result?.expires_at || '').trim();
    const approveUrl = String(result?.approveUrl || result?.approve_url || '').trim() ||
      `${SUITE_APP_BASE_URL}/operaciones/herramientas/control-impresora?aprobar_pc=${encodeURIComponent(sessionId)}&codigo=${encodeURIComponent(shortCode)}`;

    if (!sessionId || !pollToken) {
      throw new Error('El servicio QR no devolvió identificador de sesión válido.');
    }

    const qrSvg = generateQrSvgSync(approveUrl, 220);
    if (!qrSvg) {
      throw new Error('No se pudo generar el código QR SVG.');
    }

    activeQrSession = {
      sessionId,
      pollToken,
      supabaseUrl,
      supabaseKey,
      expiresAt,
    };
    qrConnectState = {
      active: true,
      status: 'pending',
      sessionId,
      shortCode,
      approveUrl,
      qrSvg,
      expiresAt,
      message: 'Esperando aprobación desde celular o web...',
    };
    emitState();
    scheduleQrPoll();
    appendLog('info', `Sesión QR iniciada (${shortCode || sessionId}).`);
    return {
      ok: true,
      sessionId,
      shortCode,
      approveUrl,
      qrSvg,
      expiresAt,
      state: getSnapshot(),
    };
  }

  function buildGoogleLoopbackHtml({ ok, title, subtitle, email = '', allowRetry = false }) {
    const badgeColor = ok ? '#22c55e' : '#ef4444';
    const safeTitle = escapeLoopbackHtml(title || '');
    const safeSubtitle = escapeLoopbackHtml(subtitle || '');
    const safeEmail = escapeLoopbackHtml(email || '');
    const emailPill = safeEmail
      ? `<div class="email-pill">Cuenta detectada: <strong>${safeEmail}</strong></div>`
      : '';
    const retryActions = allowRetry
      ? `<div class="actions">
          <a class="btn btn-primary" href="/retry-google">Elegir otra cuenta de Google</a>
          <a class="btn btn-ghost" href="/cancel">Cancelar</a>
        </div>`
      : '';
    return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle} · Visual Corp</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: radial-gradient(circle at top right, #082f49, #05080f 65%);
        color: #f8fafc;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        padding: 24px;
      }
      .card {
        max-width: 460px;
        width: 100%;
        padding: 32px 28px;
        border-radius: 20px;
        background: rgba(15, 23, 42, 0.86);
        backdrop-filter: blur(18px);
        border: 1px solid rgba(148, 163, 184, 0.22);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
        text-align: center;
      }
      .dot {
        width: 56px;
        height: 56px;
        margin: 0 auto 18px;
        border-radius: 999px;
        display: grid;
        place-items: center;
        background: ${badgeColor}22;
        border: 1px solid ${badgeColor}66;
        color: ${badgeColor};
        font-size: 26px;
        font-weight: 700;
      }
      .email-pill {
        display: inline-block;
        margin: 0 auto 14px;
        padding: 5px 12px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.14);
        border: 1px solid rgba(148, 163, 184, 0.28);
        color: #cbd5e1;
        font-size: 12.5px;
      }
      .email-pill strong { color: #f8fafc; }
      h1 { margin: 0 0 10px; font-size: 21px; font-weight: 700; }
      p { margin: 0; color: #94a3b8; font-size: 14px; line-height: 1.5; }
      .actions { display: flex; flex-direction: column; gap: 10px; margin-top: 20px; }
      .btn {
        display: block;
        width: 100%;
        text-decoration: none;
        border-radius: 12px;
        padding: 12px 16px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
      }
      .btn-primary { background: linear-gradient(135deg, #0ea5e9, #6366f1); color: #fff; }
      .btn-ghost {
        background: rgba(148, 163, 184, 0.12);
        color: #cbd5e1;
        border: 1px solid rgba(148, 163, 184, 0.28);
      }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="dot">${ok ? '✓' : '!'}</div>
      ${emailPill}
      <h1>${safeTitle}</h1>
      <p>${safeSubtitle}</p>
      ${retryActions}
    </div>
  </body>
</html>`;
  }

  async function disconnectBridgeSession({ reason = 'Vínculo del puente eliminado en esta PC.' } = {}) {
    await teardownSupabase();
    clearEncryptedAuthSession();
    persistConfig({
      ...config,
      organizationId: '',
      branchId: '',
      targetId: '',
      pairCode: '',
      googleProfile: null,
    });
    supabaseState = 'unconfigured';
    supabaseMessage = reason;
    lastAuthDecryptFailed = false;
    reconnectAttempts = 0;
    appendLog('info', reason);
    emitState();
    return getSnapshot();
  }

  function escapeLoopbackHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readLoopbackJsonBody(req, maxBytes = 8192) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          reject(new Error('Solicitud demasiado grande.'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        try {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve(text ? JSON.parse(text) : {});
        } catch {
          reject(new Error('Cuerpo JSON inválido.'));
        }
      });
      req.on('error', (err) => reject(err));
    });
  }

  function buildGoogleBranchPickerHtml({ branches, printers = [], existingDevice, machineName, email = '' }) {
    const safeMachine = escapeLoopbackHtml(machineName || 'Esta PC');
    const safeEmail = escapeLoopbackHtml(email || '');
    const emailMeta = safeEmail
      ? `<div class="account-badge">Sesión Google: <strong>${safeEmail}</strong></div>`
      : '';
    const existingNotice = existingDevice
      ? `<div class="notice">
          <strong>Esta PC ya tiene sesión:</strong> actualmente está registrada en
          <span>${escapeLoopbackHtml(existingDevice.branchName || existingDevice.branchId)}${existingDevice.branchCode ? ` · ${escapeLoopbackHtml(existingDevice.branchCode)}` : ''}</span>.
          Tu cuenta Google puede conectar tantas PCs, impresoras y celulares como quieras; aquí solo actualizas esta PC o eliminas su vínculo.
        </div>`
      : '';
    const printersJson = JSON.stringify(Array.isArray(printers) ? printers : []).replace(/</g, '\\u003c');
    const optionsHtml = (Array.isArray(branches) ? branches : [])
      .map((branch, idx) => {
        const label = branch.code ? `${branch.name} (${branch.code})` : branch.name;
        const val = `${branch.organizationId}|${branch.id}`;
        return `<option value="${escapeLoopbackHtml(val)}"${idx === 0 ? ' selected' : ''}>${escapeLoopbackHtml(label)}</option>`;
      })
      .join('\n');
    const primaryLabel = existingDevice
      ? 'Conectar o migrar a esta sucursal'
      : 'Conectar esta PC a esta sucursal';
    const deleteButtonHtml = existingDevice
      ? `<button id="deleteLinkBtn" type="button" class="btn btn-danger">Eliminar vínculo de esta PC</button>`
      : '';

    return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Elegir sucursal · Visual Corp</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: radial-gradient(circle at top right, #082f49, #05080f 65%);
        color: #f8fafc;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        padding: 24px;
      }
      .card {
        max-width: 490px;
        width: 100%;
        padding: 28px 26px;
        border-radius: 22px;
        background: rgba(15, 23, 42, 0.86);
        backdrop-filter: blur(18px);
        border: 1px solid rgba(148, 163, 184, 0.22);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      }
      .pill {
        display: inline-block;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #38bdf8;
        background: rgba(56, 189, 248, 0.14);
        border: 1px solid rgba(56, 189, 248, 0.3);
        padding: 4px 10px;
        border-radius: 999px;
        margin-bottom: 12px;
      }
      h1 { margin: 0 0 8px; font-size: 21px; font-weight: 700; }
      .sub { margin: 0 0 18px; color: #94a3b8; font-size: 13.5px; line-height: 1.5; }
      .notice {
        margin-bottom: 16px;
        padding: 12px 14px;
        border-radius: 12px;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.35);
        color: #fde68a;
        font-size: 13px;
        line-height: 1.45;
      }
      .notice span { color: #fff; font-weight: 600; }
      label {
        display: block;
        margin-bottom: 6px;
        font-size: 12px;
        font-weight: 600;
        color: #cbd5e1;
      }
      select {
        width: 100%;
        padding: 11px 13px;
        border-radius: 12px;
        background: rgba(2, 6, 23, 0.78);
        color: #f8fafc;
        border: 1px solid rgba(148, 163, 184, 0.28);
        font-size: 14px;
        outline: none;
        margin-bottom: 16px;
      }
      select:focus { border-color: #38bdf8; }
      .actions { display: flex; flex-direction: column; gap: 10px; }
      .btn {
        width: 100%;
        border: 0;
        border-radius: 12px;
        padding: 12px 16px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        transition: opacity 0.15s ease, transform 0.1s ease;
      }
      .btn:disabled { opacity: 0.6; cursor: not-allowed; }
      .btn:active:not(:disabled) { transform: scale(0.99); }
      .btn-primary { background: linear-gradient(135deg, #0ea5e9, #6366f1); color: #fff; }
      .btn-danger {
        background: rgba(239, 68, 68, 0.16);
        color: #fca5a5;
        border: 1px solid rgba(239, 68, 68, 0.4);
      }
      .btn-ghost {
        display: block;
        text-align: center;
        text-decoration: none;
        background: rgba(148, 163, 184, 0.12);
        color: #cbd5e1;
        border: 1px solid rgba(148, 163, 184, 0.28);
      }
      .account-badge {
        margin-bottom: 14px;
        padding: 8px 12px;
        border-radius: 10px;
        background: rgba(56, 189, 248, 0.08);
        border: 1px solid rgba(56, 189, 248, 0.22);
        color: #bae6fd;
        font-size: 12.5px;
      }
      .account-badge strong { color: #f8fafc; }
      .error {
        margin-top: 12px;
        padding: 10px 12px;
        border-radius: 10px;
        background: rgba(239, 68, 68, 0.14);
        border: 1px solid rgba(239, 68, 68, 0.35);
        color: #fecaca;
        font-size: 13px;
        display: none;
      }
      .done-box { text-align: center; padding: 8px 0; }
      .dot {
        width: 56px; height: 56px; margin: 0 auto 16px; border-radius: 999px;
        display: grid; place-items: center; font-size: 26px; font-weight: 700;
        background: rgba(34, 197, 94, 0.15); border: 1px solid rgba(34, 197, 94, 0.45); color: #22c55e;
      }
    </style>
  </head>
  <body>
    <div class="card" id="cardRoot">
      <div class="pill">Visual Corp · Enlace Google</div>
      <h1>Elige la sucursal para ${safeMachine}</h1>
      <p class="sub">Selecciona a qué sucursal pertenece esta computadora antes de activar el puente.</p>
      ${emailMeta}
      ${existingNotice}
      <label for="branchSelect">Sucursal</label>
      <select id="branchSelect">${optionsHtml}</select>
      <label for="printerSelect">Impresora en Visual Corp</label>
      <select id="printerSelect"></select>
      <div class="actions">
        <button id="confirmBtn" type="button" class="btn btn-primary">${primaryLabel}</button>
        ${deleteButtonHtml}
        <a id="switchAccountLink" class="btn btn-ghost" href="/retry-google">Cambiar cuenta de Google</a>
      </div>
      <div id="errorBox" class="error"></div>
    </div>
    <script>
      const ALL_PRINTERS = ${printersJson};
      const DEFAULT_AUTO_PRINTER_LABEL = ${JSON.stringify(`+ Crear o vincular impresora automática ("${String(machineName || 'Esta PC').trim()}")`).replace(/</g, '\\u003c')};
      const cardRoot = document.getElementById('cardRoot');
      const branchSelect = document.getElementById('branchSelect');
      const printerSelect = document.getElementById('printerSelect');
      const confirmBtn = document.getElementById('confirmBtn');
      const deleteLinkBtn = document.getElementById('deleteLinkBtn');
      const errorBox = document.getElementById('errorBox');

      function renderPrinters() {
        if (!printerSelect || !branchSelect) return;
        const parts = String(branchSelect.value || '').split('|');
        const branchId = parts[1] || '';
        const list = ALL_PRINTERS.filter((p) => p.branchId === branchId);
        printerSelect.innerHTML = '';

        const autoOpt = document.createElement('option');
        autoOpt.value = '';
        autoOpt.textContent = DEFAULT_AUTO_PRINTER_LABEL;
        printerSelect.appendChild(autoOpt);

        let selectedValue = '';
        for (const p of list) {
          const opt = document.createElement('option');
          opt.value = p.id;
          const suffix = p.isCurrentDevice
            ? ' · Vinculada a esta PC'
            : (p.assignedDeviceId ? ' · Ya asignada a otra PC' : ' · Disponible');
          opt.textContent = p.name + (p.assetCode ? ' (' + p.assetCode + ')' : '') + suffix;
          if (p.isCurrentDevice && !selectedValue) selectedValue = p.id;
          printerSelect.appendChild(opt);
        }
        printerSelect.value = selectedValue;
      }

      if (branchSelect) {
        branchSelect.addEventListener('change', renderPrinters);
      }
      renderPrinters();

      function setBusy(busy) {
        if (confirmBtn) confirmBtn.disabled = busy;
        if (deleteLinkBtn) deleteLinkBtn.disabled = busy;
        if (branchSelect) branchSelect.disabled = busy;
        if (printerSelect) printerSelect.disabled = busy;
      }

      function showError(msg) {
        errorBox.textContent = msg || 'No se pudo completar la operación.';
        errorBox.style.display = 'block';
      }

      function showSuccess(title, subtitle) {
        cardRoot.innerHTML = '';
        const box = document.createElement('div');
        box.className = 'done-box';
        const dot = document.createElement('div');
        dot.className = 'dot';
        dot.textContent = '✓';
        const h1 = document.createElement('h1');
        h1.textContent = title;
        const p = document.createElement('p');
        p.className = 'sub';
        p.style.marginBottom = '0';
        p.textContent = subtitle;
        box.append(dot, h1, p);
        cardRoot.appendChild(box);
      }

      confirmBtn.addEventListener('click', async () => {
        errorBox.style.display = 'none';
        const raw = String(branchSelect.value || '');
        const parts = raw.split('|');
        const organizationId = parts[0] || '';
        const branchId = parts[1] || '';
        if (!organizationId || !branchId) {
          showError('Elige una sucursal válida.');
          return;
        }
        setBusy(true);
        confirmBtn.textContent = 'Conectando PC...';
        try {
          const resp = await fetch('/confirm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              organizationId,
              branchId,
              printerAssetId: printerSelect ? (printerSelect.value || null) : null,
            }),
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data.ok) {
            throw new Error(data.error || 'No se pudo conectar esta PC.');
          }
          showSuccess(data.title || 'PC conectada a Visual Corp', data.subtitle || 'Ya puedes cerrar esta pestaña.');
        } catch (err) {
          showError(err.message);
          setBusy(false);
          confirmBtn.textContent = '${primaryLabel}';
        }
      });

      if (deleteLinkBtn) {
        let armed = false;
        deleteLinkBtn.addEventListener('click', async () => {
          errorBox.style.display = 'none';
          if (!armed) {
            armed = true;
            deleteLinkBtn.textContent = '¿Seguro? Haz clic otra vez para eliminar vínculo';
            return;
          }
          setBusy(true);
          deleteLinkBtn.textContent = 'Eliminando vínculo...';
          try {
            const resp = await fetch('/delete-link', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({}),
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok || !data.ok) {
              throw new Error(data.error || 'No se pudo eliminar el vínculo.');
            }
            showSuccess(data.title || 'Vínculo eliminado', data.subtitle || 'Ya puedes cerrar esta pestaña.');
          } catch (err) {
            armed = false;
            showError(err.message);
            setBusy(false);
            deleteLinkBtn.textContent = 'Eliminar vínculo de esta PC';
          }
        });
      }
    </script>
  </body>
</html>`;
  }

  async function connectWithGoogle() {
    if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
      throw new Error('Windows no ofrece almacenamiento cifrado. No se puede guardar la sesión del puente.');
    }
    if (typeof activeGoogleLoopbackCleanup === 'function') {
      try {
        activeGoogleLoopbackCleanup('Se inició una nueva conexión con Google.');
      } catch {
        // Ignore cleanup errors
      }
      activeGoogleLoopbackCleanup = null;
    }

    const { supabaseUrl, supabaseKey } = resolveSupabaseCredentials(config);
    let currentCodeVerifier = '';
    let currentCodeChallenge = '';
    const rotatePkce = () => {
      currentCodeVerifier = crypto.randomBytes(32).toString('base64url');
      currentCodeChallenge = crypto.createHash('sha256').update(currentCodeVerifier).digest('base64url');
    };
    rotatePkce();

    const buildGoogleAuthorizeUrl = (redirectTo) => (
      `${supabaseUrl}/auth/v1/authorize?provider=google&prompt=select_account&redirect_to=${encodeURIComponent(redirectTo)}&code_challenge=${encodeURIComponent(currentCodeChallenge)}&code_challenge_method=S256`
    );

    const noCacheHeaders = (contentType) => ({
      'Content-Type': contentType,
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
    });

    return new Promise((resolve) => {
      let settled = false;
      let timeoutHandle = null;
      let pendingGoogleToken = '';
      let pendingGoogleEmail = '';
      let cachedPickerHtml = '';
      let lastHandledAuthCode = '';
      let activeRedirectTo = '';

      const finish = (outcome) => {
        if (settled) return;
        settled = true;
        pendingGoogleToken = '';
        pendingGoogleEmail = '';
        cachedPickerHtml = '';
        lastHandledAuthCode = '';
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
          timeoutHandle = null;
        }
        if (activeGoogleLoopbackCleanup === cancelPending) {
          activeGoogleLoopbackCleanup = null;
        }
        try {
          server.close();
        } catch {
          // Ignore server close error
        }
        resolve(outcome);
      };

      const resetTimeout = () => {
        if (settled) return;
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
          timeoutHandle = null;
        }
        timeoutHandle = setTimeout(() => {
          finish({
            ok: false,
            message: 'Tiempo de espera agotado (5 min) esperando confirmación de Google.',
            state: getSnapshot(),
          });
        }, GOOGLE_AUTH_TIMEOUT_MS);
      };

      const cancelPending = (reason) => {
        finish({ ok: false, message: reason || 'Conexión con Google cancelada.', state: getSnapshot() });
      };

      const server = http.createServer(async (req, res) => {
        let reqUrl;
        try {
          const address = server.address();
          const port = typeof address === 'object' && address ? address.port : 0;
          if (!activeRedirectTo && port) {
            activeRedirectTo = `http://127.0.0.1:${port}/callback`;
          }
          reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
        } catch {
          res.writeHead(400, noCacheHeaders('text/plain; charset=utf-8'));
          res.end('Bad Request');
          return;
        }

        if (reqUrl.pathname === '/favicon.ico') {
          res.writeHead(204, noCacheHeaders('text/plain; charset=utf-8'));
          res.end();
          return;
        }

        if (req.method === 'GET' && reqUrl.pathname === '/retry-google') {
          pendingGoogleToken = '';
          cachedPickerHtml = '';
          lastHandledAuthCode = '';
          rotatePkce();
          resetTimeout();
          const redirectTo = activeRedirectTo || `http://127.0.0.1:${reqUrl.port || 0}/callback`;
          appendLog('info', 'Reabriendo selector de cuenta de Google (prompt=select_account)...');
          res.writeHead(302, {
            Location: buildGoogleAuthorizeUrl(redirectTo),
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            Pragma: 'no-cache',
          });
          res.end();
          return;
        }

        if (req.method === 'GET' && reqUrl.pathname === '/cancel') {
          pendingGoogleToken = '';
          cachedPickerHtml = '';
          lastHandledAuthCode = '';
          res.writeHead(200, noCacheHeaders('text/html; charset=utf-8'));
          res.end(buildGoogleLoopbackHtml({
            ok: false,
            title: 'Conexión cancelada',
            subtitle: 'Puedes cerrar esta pestaña y volver a intentarlo desde la app cuando quieras.',
          }));
          setTimeout(() => {
            finish({ ok: false, message: 'Conexión con Google cancelada.', state: getSnapshot() });
          }, 250);
          return;
        }

        if (req.method === 'POST' && reqUrl.pathname === '/confirm') {
          if (!pendingGoogleToken) {
            res.writeHead(401, noCacheHeaders('application/json; charset=utf-8'));
            res.end(JSON.stringify({ ok: false, error: 'La autorización de Google expiró. Pulsa "Cambiar cuenta de Google" o vuelve a iniciar desde la app.' }));
            return;
          }
          try {
            const payload = await readLoopbackJsonBody(req);
            const selectedOrgId = String(payload?.organizationId || '').trim();
            const selectedBranchId = String(payload?.branchId || '').trim();
            const selectedPrinterId = typeof payload?.printerAssetId === 'string' && isUuid(payload.printerAssetId.trim())
              ? payload.printerAssetId.trim()
              : null;
            if (!isUuid(selectedOrgId) || !isUuid(selectedBranchId)) {
              res.writeHead(400, noCacheHeaders('application/json; charset=utf-8'));
              res.end(JSON.stringify({ ok: false, error: 'Selecciona una sucursal válida.' }));
              return;
            }

            const preferredDeviceLabel = String(config.deviceName || os.hostname()).trim() || os.hostname();
            const rawPrinterName = String(config.printerName || '').trim();
            const preferredPrinterLabel = rawPrinterName && rawPrinterName !== os.hostname()
              ? rawPrinterName
              : preferredDeviceLabel;

            const googleAccessToken = pendingGoogleToken;
            const enrollResp = await fetch(`${supabaseUrl}/functions/v1/printer-device-qr-auth`, {
              method: 'POST',
              headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${googleAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                action: 'direct_google_enroll',
                deviceId: config.deviceId,
                hostname: preferredDeviceLabel,
                printerName: preferredPrinterLabel,
                printerAssetId: selectedPrinterId,
                autoCreatePrinter: true,
                organizationId: selectedOrgId,
                branchId: selectedBranchId,
                replaceExisting: true,
              }),
              signal: AbortSignal.timeout(20000),
            });

            const enrollData = await enrollResp.json().catch(() => ({}));
            if (!enrollResp.ok) {
              throw new Error(String(enrollData?.message || enrollData?.error || `Autorización denegada (HTTP ${enrollResp.status}).`));
            }

            let mappedProfile = null;
            try {
              const accessResp = await fetch(`${supabaseUrl}/rest/v1/rpc/get_my_visualcorp_access`, {
                method: 'POST',
                headers: {
                  apikey: supabaseKey,
                  Authorization: `Bearer ${googleAccessToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({}),
                signal: AbortSignal.timeout(8000),
              });
              if (accessResp.ok) {
                const accessData = await accessResp.json().catch(() => null);
                if (accessData && typeof accessData === 'object') {
                  mappedProfile = mapAccessToControlProfile(accessData, pendingGoogleEmail);
                }
              }
            } catch (accessErr) {
              appendLog('warn', `No se pudo leer el rol desde Google (se mantiene vista actual): ${accessErr?.message || accessErr}`);
            }

            pendingGoogleToken = '';
            pendingGoogleEmail = '';
            cachedPickerHtml = '';
            lastHandledAuthCode = '';
            const normalized = extractEnrollmentSessionFromResponse(enrollData);
            cancelQrConnect({ silent: true });
            await applyBridgeEnrollmentSession({
              supabaseUrl: enrollData?.supabaseUrl || enrollData?.supabase_url || supabaseUrl,
              supabaseKey: enrollData?.anonKey || enrollData?.anon_key || enrollData?.supabaseKey || enrollData?.supabase_key || supabaseKey,
              organizationId: normalized.organizationId,
              branchId: normalized.branchId,
              printerId: normalized.printerId,
              deviceId: normalized.deviceId || config.deviceId,
              accessToken: normalized.accessToken,
              refreshToken: normalized.refreshToken,
              sourceLabel: 'Google (1 clic)',
            });
            if (mappedProfile) {
              persistConfig({
                ...config,
                googleProfile: mappedProfile,
                viewMode: mappedProfile.defaultViewMode,
              });
              if (supabaseClient && isUuid(config.deviceId) && mappedProfile.userEmail) {
                supabaseClient
                  .from('printer_controller_devices')
                  .update({ owner_email: mappedProfile.userEmail })
                  .eq('id', config.deviceId)
                  .then(() => {}, () => {});
              }
              appendLog(
                'info',
                `Perfil asignado automáticamente por Google (${mappedProfile.roleSummary}): vista «${mappedProfile.defaultViewMode}»`
              );
              emitState();
            }

            const branchLabel = String(enrollData?.branchName || '').trim() || normalized.branchId;
            res.writeHead(200, noCacheHeaders('application/json; charset=utf-8'));
            res.end(JSON.stringify({
              ok: true,
              title: 'PC conectada a Visual Corp',
              subtitle: `Sucursal asignada: ${branchLabel}. Ya puedes cerrar esta pestaña.`,
            }));
            showMainWindow();
            setTimeout(() => {
              finish({
                ok: true,
                message: `PC conectada a ${branchLabel} con Google.`,
                state: getSnapshot(),
              });
            }, 250);
          } catch (err) {
            const errMsg = err?.message || 'No se pudo completar la vinculación con Google.';
            appendLog('warn', `Confirmación Google falló: ${errMsg}`);
            res.writeHead(400, noCacheHeaders('application/json; charset=utf-8'));
            res.end(JSON.stringify({ ok: false, error: errMsg }));
          }
          return;
        }

        if (req.method === 'POST' && reqUrl.pathname === '/delete-link') {
          if (!pendingGoogleToken) {
            res.writeHead(401, noCacheHeaders('application/json; charset=utf-8'));
            res.end(JSON.stringify({ ok: false, error: 'La autorización de Google expiró. Pulsa "Cambiar cuenta de Google" o vuelve a iniciar desde la app.' }));
            return;
          }
          try {
            const googleAccessToken = pendingGoogleToken;
            const delResp = await fetch(`${supabaseUrl}/functions/v1/printer-device-qr-auth`, {
              method: 'POST',
              headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${googleAccessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                action: 'delete_device',
                deviceId: config.deviceId,
              }),
              signal: AbortSignal.timeout(20000),
            });

            const delData = await delResp.json().catch(() => ({}));
            if (!delResp.ok && delResp.status !== 404) {
              throw new Error(String(delData?.message || delData?.error || `No se pudo eliminar el vínculo (HTTP ${delResp.status}).`));
            }

            pendingGoogleToken = '';
            cachedPickerHtml = '';
            lastHandledAuthCode = '';
            cancelQrConnect({ silent: true });
            await disconnectBridgeSession({
              reason: 'Vínculo de esta PC eliminado desde Google. Lista para volver a vincular.',
            });

            res.writeHead(200, noCacheHeaders('application/json; charset=utf-8'));
            res.end(JSON.stringify({
              ok: true,
              title: 'Vínculo eliminado',
              subtitle: 'Esta PC quedó desvinculada de Visual Corp. Ya puedes cerrar esta pestaña.',
            }));
            showMainWindow();
            setTimeout(() => {
              finish({
                ok: true,
                message: 'Vínculo de esta PC eliminado en Visual Corp.',
                state: getSnapshot(),
              });
            }, 250);
          } catch (err) {
            const errMsg = err?.message || 'No se pudo eliminar el vínculo de esta PC.';
            appendLog('warn', `Eliminación de vínculo Google falló: ${errMsg}`);
            res.writeHead(400, noCacheHeaders('application/json; charset=utf-8'));
            res.end(JSON.stringify({ ok: false, error: errMsg }));
          }
          return;
        }

        if (reqUrl.pathname !== '/callback') {
          res.writeHead(404, noCacheHeaders('text/plain; charset=utf-8'));
          res.end('Not found');
          return;
        }

        resetTimeout();
        const oauthError = reqUrl.searchParams.get('error_description') || reqUrl.searchParams.get('error') || '';
        const authCode = String(reqUrl.searchParams.get('code') || '').trim();
        if (oauthError || !authCode) {
          pendingGoogleToken = '';
          cachedPickerHtml = '';
          lastHandledAuthCode = '';
          const errMsg = oauthError || 'Google no devolvió un código de autorización válido.';
          res.writeHead(400, noCacheHeaders('text/html; charset=utf-8'));
          res.end(buildGoogleLoopbackHtml({
            ok: false,
            title: 'No se pudo conectar con Google',
            subtitle: errMsg,
            allowRetry: true,
          }));
          return;
        }

        if (authCode === lastHandledAuthCode && pendingGoogleToken && cachedPickerHtml) {
          res.writeHead(200, noCacheHeaders('text/html; charset=utf-8'));
          res.end(cachedPickerHtml);
          return;
        }

        let signedInEmail = '';
        try {
          const tokenResp = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=pkce`, {
            method: 'POST',
            headers: {
              apikey: supabaseKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              auth_code: authCode,
              code_verifier: currentCodeVerifier,
            }),
            signal: AbortSignal.timeout(15000),
          });
          const tokenData = await tokenResp.json().catch(() => ({}));
          signedInEmail = String(tokenData?.user?.email || tokenData?.user?.user_metadata?.email || '').trim();
          const googleAccessToken = String(tokenData?.access_token || '').trim();
          if (!tokenResp.ok || !googleAccessToken) {
            throw new Error(String(tokenData?.error_description || tokenData?.msg || tokenData?.error || 'No se pudo validar el código de Google.'));
          }

          const listResp = await fetch(`${supabaseUrl}/functions/v1/printer-device-qr-auth`, {
            method: 'POST',
            headers: {
              apikey: supabaseKey,
              Authorization: `Bearer ${googleAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              action: 'list_branches',
              deviceId: config.deviceId,
            }),
            signal: AbortSignal.timeout(20000),
          });
          const listData = await listResp.json().catch(() => ({}));
          if (!listResp.ok || !Array.isArray(listData?.branches) || listData.branches.length === 0) {
            throw new Error(String(listData?.message || listData?.error || 'No se pudieron obtener las sucursales disponibles para esta cuenta Google.'));
          }

          pendingGoogleToken = googleAccessToken;
          pendingGoogleEmail = signedInEmail;
          cachedPickerHtml = buildGoogleBranchPickerHtml({
            branches: listData.branches,
            printers: Array.isArray(listData.printers) ? listData.printers : [],
            existingDevice: listData.existingDevice || null,
            machineName: config.deviceName || os.hostname(),
            email: signedInEmail,
          });
          lastHandledAuthCode = authCode;
          res.writeHead(200, noCacheHeaders('text/html; charset=utf-8'));
          res.end(cachedPickerHtml);
        } catch (err) {
          pendingGoogleToken = '';
          cachedPickerHtml = '';
          lastHandledAuthCode = '';
          const errMsg = err?.message || 'Error al autorizar esta PC con Google.';
          appendLog('warn', `Conexión con Google falló${signedInEmail ? ` (${signedInEmail})` : ''}: ${errMsg}`);
          res.writeHead(400, noCacheHeaders('text/html; charset=utf-8'));
          res.end(buildGoogleLoopbackHtml({
            ok: false,
            title: 'No se pudo autorizar esta PC',
            subtitle: errMsg,
            email: signedInEmail,
            allowRetry: true,
          }));
        }
      });
      activeGoogleLoopbackCleanup = cancelPending;

      server.on('error', (err) => {
        finish({ ok: false, message: `No se pudo iniciar servidor local de Google: ${err.message}`, state: getSnapshot() });
      });

      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        const port = typeof address === 'object' && address ? address.port : 0;
        const redirectTo = `http://127.0.0.1:${port}/callback`;
        activeRedirectTo = redirectTo;
        const authUrl = buildGoogleAuthorizeUrl(redirectTo);

        resetTimeout();
        appendLog('info', 'Abriendo navegador para elegir cuenta Google...');
        shell.openExternal(authUrl).catch((err) => {
          finish({
            ok: false,
            message: `No se pudo abrir el navegador: ${err.message}`,
            state: getSnapshot(),
          });
        });
      });
    });
  }

  async function enrollBridge(rawSetup) {
    const setup = parseSetupString(rawSetup);
    if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
      throw new Error('Windows no ofrece almacenamiento cifrado. No se enviará ni guardará el código de emparejamiento.');
    }

    const endpoint = `${setup.url}/functions/v1/printer-device-enroll`;
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: setup.key,
          Authorization: `Bearer ${setup.key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: setup.code,
          deviceType: 'windows_bridge',
          deviceId: config.deviceId,
          deviceLabel: config.deviceName || config.printerName || os.hostname(),
        }),
        signal: AbortSignal.timeout(20000),
      });
    } catch (error) {
      throw new Error(`No se pudo contactar el servicio de emparejamiento: ${error.message}`);
    }

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('El servicio de emparejamiento devolvió una respuesta inválida.');
    }
    if (!response.ok) {
      throw new Error(String(result?.message || result?.error || `Emparejamiento rechazado (HTTP ${response.status}).`));
    }

    const {
      organizationId,
      branchId,
      printerId,
      deviceId,
      accessToken,
      refreshToken,
    } = normalizeEnrollmentResponse(result);
    return applyBridgeEnrollmentSession({
      supabaseUrl: setup.url,
      supabaseKey: setup.key,
      organizationId,
      branchId,
      printerId,
      deviceId,
      accessToken,
      refreshToken,
      sourceLabel: 'clave de emparejamiento',
    });
  }

  function resolveWin32ScriptPath() {
    const candidates = app.isPackaged
      ? [
          path.join(process.resourcesPath, 'scripts', 'win32-letop.ps1'),
          path.join(process.resourcesPath, 'win32-letop.ps1'),
        ]
      : [path.join(__dirname, '..', 'scripts', 'win32-letop.ps1')];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    throw new Error(`No se encontró win32-letop.ps1 en: ${candidates.join(', ')}`);
  }

  function getTargetProfileParams() {
    return {
      processName: config.targetProfile?.processName || '',
      className: config.targetProfile?.className || '',
      windowMatch: config.targetProfile?.windowMatch || config.letopWindowMatch || 'LETOP',
      exePath: config.targetProfile?.exePath || config.letopExePath || '',
      excludePid: process.pid,
    };
  }

  function resolveLaunchSpec(profile, step = {}) {
    const exePath = String(profile?.exePath || '').trim();
    const expectedWindowMatch = String(profile?.windowMatch || '').trim();
    const expectedProcessName = String(
      profile?.processName || path.win32.parse(exePath).name || ''
    ).trim();
    if (!exePath || !path.win32.isAbsolute(exePath) || /[\0\r\n"]/.test(exePath) || /%[^%]+%/.test(exePath)) {
      return { ok: false, message: 'Configura en el perfil una ruta absoluta al ejecutable .exe, sin argumentos.' };
    }
    if (path.win32.extname(exePath).toLowerCase() !== '.exe') {
      return { ok: false, message: 'El inicio de programa solo admite archivos .exe.' };
    }
    try {
      if (!fs.statSync(exePath).isFile()) {
        return { ok: false, message: 'La ruta configurada no es un archivo ejecutable.' };
      }
    } catch {
      return { ok: false, message: 'No existe el ejecutable configurado para este perfil.' };
    }
    if (!expectedWindowMatch) {
      return { ok: false, message: 'Configura el texto esperado de la ventana antes de iniciar el programa.' };
    }
    if (!expectedProcessName) {
      return { ok: false, message: 'No se pudo determinar el proceso esperado para verificar la ventana.' };
    }
    const waitMs = Number.isFinite(Number(step.waitMs))
      ? Math.max(1000, Math.min(60000, Math.round(Number(step.waitMs))))
      : 15000;
    return { ok: true, exePath, expectedProcessName, expectedWindowMatch, waitMs };
  }

  function rejectAllPendingWorker(reason) {
    for (const [id, entry] of workerPending.entries()) {
      clearTimeout(entry.timer);
      entry.resolve({ ok: false, message: reason });
      workerPending.delete(id);
    }
  }

  function stopWin32Worker({ immediate = false } = {}) {
    const proc = workerProc;
    workerProc = null;
    workerReady = false;
    workerStartPromise = null;
    workerStdoutBuf = '';
    workerStdoutDecoder = new StringDecoder('utf8');
    rejectAllPendingWorker('Worker Win32 detenido.');

    if (proc && !proc.killed) {
      try {
        if (proc.stdin && !proc.stdin.destroyed) {
          proc.stdin.write(JSON.stringify({ id: 'shutdown', mode: 'exit' }) + '\n');
          proc.stdin.end();
        }
      } catch {
        // Ignore
      }
      if (immediate) {
        try {
          proc.kill();
        } catch {
          // Ignore
        }
      } else {
        setTimeout(() => {
          try {
            if (!proc.killed) {
              proc.kill();
            }
          } catch {
            // Ignore
          }
        }, 300);
      }
    }
  }

  function ensureWin32Worker({ ignoreBackoff = false } = {}) {
    if (isQuitting) {
      return Promise.resolve(false);
    }
    if (workerProc && !workerProc.killed && workerReady) {
      return Promise.resolve(true);
    }
    if (workerStartPromise) {
      return workerStartPromise;
    }
    if (!ignoreBackoff && workerNextRetryAt > Date.now()) {
      return Promise.resolve(false);
    }

    workerStartPromise = new Promise((resolve) => {
      let scriptPath;
      try {
        scriptPath = resolveWin32ScriptPath();
      } catch (error) {
        appendLog('error', error.message);
        workerStartPromise = null;
        resolve(false);
        return;
      }

      const proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-Mode', 'worker'],
        {
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        }
      );

      workerProc = proc;
      workerReady = false;
      workerStdoutBuf = '';
      workerStdoutDecoder = new StringDecoder('utf8');

      const recordFailure = () => {
        workerConsecutiveFailures = Math.min(workerConsecutiveFailures + 1, 6);
        const backoffMs = Math.min(15000, 1000 * Math.pow(2, workerConsecutiveFailures - 1));
        workerNextRetryAt = Date.now() + backoffMs;
      };

      let settled = false;
      const readyTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          workerStartPromise = null;
          recordFailure();
          try {
            if (!proc.killed) proc.kill();
          } catch {
            // Ignore
          }
          resolve(false);
        }
      }, 15000);

      if (proc.stdin) {
        proc.stdin.on('error', () => {
          // Prevent unhandled EPIPE when worker exits mid-write
        });
      }

      proc.stdout.on('data', (chunk) => {
        workerStdoutBuf += workerStdoutDecoder.write(chunk);
        if (workerStdoutBuf.length > 4 * 1024 * 1024) {
          workerStdoutBuf = workerStdoutBuf.slice(-1024 * 1024);
        }
        const lines = workerStdoutBuf.split(/\r?\n/);
        workerStdoutBuf = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim().replace(/^\uFEFF/, '');
          if (!line) {
            continue;
          }
          let parsed;
          try {
            parsed = JSON.parse(line);
          } catch {
            continue;
          }

          if (parsed.ready === true && !workerReady) {
            workerReady = true;
            workerConsecutiveFailures = 0;
            workerNextRetryAt = 0;
            if (typeof parsed.bridgeElevated === 'boolean') {
              appStatus.bridgeElevated = parsed.bridgeElevated;
            }
            clearTimeout(readyTimeout);
            if (!settled) {
              settled = true;
              workerStartPromise = null;
              resolve(true);
            }
            continue;
          }

          if (parsed.id && workerPending.has(parsed.id)) {
            const pending = workerPending.get(parsed.id);
            workerPending.delete(parsed.id);
            clearTimeout(pending.timer);
            pending.resolve(parsed);
          }
        }
      });

      proc.stderr.setEncoding('utf8');
      proc.stderr.on('data', (errChunk) => {
        const msg = String(errChunk || '').trim();
        if (msg) {
          appendLog('warn', `Win32 worker stderr: ${msg.slice(0, 220)}`);
        }
      });

      proc.on('exit', () => {
        clearTimeout(readyTimeout);
        const wasCurrent = workerProc === proc;
        if (wasCurrent) {
          workerProc = null;
          workerReady = false;
          workerStartPromise = null;
          workerStdoutBuf = '';
        }
        rejectAllPendingWorker('El motor Win32 se reinició inesperadamente.');
        if (!settled) {
          settled = true;
          recordFailure();
          resolve(false);
        } else if (wasCurrent && !isQuitting) {
          recordFailure();
        }
      });

      proc.on('error', (err) => {
        clearTimeout(readyTimeout);
        appendLog('error', `Error iniciando motor Win32: ${err.message}`);
        if (workerProc === proc) {
          workerProc = null;
          workerReady = false;
          workerStartPromise = null;
        }
        if (!settled) {
          settled = true;
          recordFailure();
          resolve(false);
        }
      });
    });

    return workerStartPromise;
  }

  function execWin32DirectFallback(payload) {
    return new Promise((resolve) => {
      let scriptPath;
      try {
        scriptPath = resolveWin32ScriptPath();
      } catch (error) {
        resolve({ ok: false, message: error.message });
        return;
      }

      const args = [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath,
        '-Mode',
        String(payload.mode || 'status'),
        '-WindowMatch',
        String(payload.windowMatch || ''),
        '-ExcludePid',
        String(payload.excludePid || process.pid),
      ];

      if (payload.processName) args.push('-ProcessName', String(payload.processName));
      if (payload.className) args.push('-ClassName', String(payload.className));
      if (payload.exePath) args.push('-ExePath', String(payload.exePath));
      if (payload.relX !== undefined && payload.relX !== null) args.push('-RelX', String(payload.relX));
      if (payload.relY !== undefined && payload.relY !== null) args.push('-RelY', String(payload.relY));
      if (payload.offsetX !== undefined && payload.offsetX !== null) args.push('-OffsetX', String(payload.offsetX));
      if (payload.offsetY !== undefined && payload.offsetY !== null) args.push('-OffsetY', String(payload.offsetY));
      if (payload.anchor) args.push('-Anchor', String(payload.anchor));
      if (payload.hotkey) args.push('-Hotkey', String(payload.hotkey));
      if (payload.waitMs !== undefined && payload.waitMs !== null) args.push('-WaitMs', String(payload.waitMs));
      if (payload.telemetryRules?.inkRegex) args.push('-InkRegex', String(payload.telemetryRules.inkRegex));
      if (payload.telemetryRules?.metersRegex) args.push('-MetersRegex', String(payload.telemetryRules.metersRegex));
      if (payload.telemetryRules?.progressRegex) args.push('-ProgressRegex', String(payload.telemetryRules.progressRegex));

      execFile(
        'powershell.exe',
        args,
        {
          windowsHide: true,
          timeout: 25000,
          maxBuffer: 2 * 1024 * 1024,
          encoding: 'utf8',
        },
        (error, stdout, stderr) => {
          const text = String(stdout || '').trim();
          const lastLine = text
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .pop();

          if (lastLine) {
            try {
              resolve(JSON.parse(lastLine));
              return;
            } catch {
              // Fall through
            }
          }

          const errDetail = String(stderr || error?.message || 'Sin respuesta de PowerShell').trim();
          resolve({
            ok: false,
            found: false,
            message: `Error ejecutando automatización Win32: ${errDetail}`,
          });
        }
      );
    });
  }

  async function callWin32(payload, timeoutMs = 20000) {
    const requestPayload = {
      ...getTargetProfileParams(),
      ...payload,
    };

    const ready = await ensureWin32Worker();
    if (!ready || !workerProc || workerProc.killed) {
      return execWin32DirectFallback(requestPayload);
    }

    return new Promise((resolve) => {
      workerSeq += 1;
      const id = `req-${Date.now()}-${workerSeq}`;
      const timer = setTimeout(() => {
        if (workerPending.has(id)) {
          workerPending.delete(id);
          resolve({ ok: false, message: 'Tiempo de espera agotado en motor Win32.' });
        }
      }, timeoutMs);

      workerPending.set(id, { resolve, timer });

      try {
        workerProc.stdin.write(JSON.stringify({ ...requestPayload, id }) + '\n');
      } catch (error) {
        clearTimeout(timer);
        workerPending.delete(id);
        resolve({ ok: false, message: `Error escribiendo al motor Win32: ${error.message}` });
      }
    });
  }

  function enqueueWin32Action(taskFn) {
    const run = win32Queue.then(async () => {
      win32Busy = true;
      try {
        return await taskFn();
      } finally {
        win32Busy = false;
      }
    });
    win32Queue = run.catch(() => {});
    return run;
  }

  function isRipModuleActive() {
    return Boolean(resolveActiveModules(config).rip_control);
  }

  function hasConfiguredRipTarget() {
    if (!isRipModuleActive()) return false;
    return Boolean(
      String(config.targetProfile?.processName || '').trim() ||
      String(config.targetProfile?.windowTitleMatch || '').trim() ||
      String(config.targetProfile?.exePath || '').trim() ||
      String(config.ripPresetId || '').trim()
    );
  }

  function applyActiveModulesRuntime() {
    const mods = resolveActiveModules(config);
    if (artQueueService) {
      if (mods.art_queue) {
        if (typeof artQueueService.start === 'function') artQueueService.start();
      } else if (typeof artQueueService.stop === 'function') {
        artQueueService.stop();
      }
    }
    if (mods.rip_control) {
      if (!watchdogTimer && !isQuitting) {
        scheduleWatchdogLoop();
      }
      if (mods.lan_server) {
        startLanServer().catch(() => {});
      } else {
        void stopLanServer();
      }
      hotFolderWatcher.configure(config.hotFolders);
      if (hasConfiguredRipTarget()) {
        void ensureWin32Worker({ ignoreBackoff: false });
      }
    } else {
      if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      stopWin32Worker({ immediate: true });
      hotFolderWatcher.configure([]);
      void stopLanServer();
    }
  }

  async function readLatestLogTail(folderPath) {
    if (!folderPath) {
      return { logFile: null, logLines: [] };
    }
    let fh = null;
    try {
      const folderStat = await fs.promises.stat(folderPath).catch(() => null);
      if (!folderStat || !folderStat.isDirectory()) {
        return { logFile: null, logLines: [] };
      }
      const allowedExt = new Set(['.log', '.txt', '.csv']);
      const names = await fs.promises.readdir(folderPath);
      const entries = [];
      for (const name of names) {
        if (!allowedExt.has(path.extname(name).toLowerCase())) continue;
        const full = path.join(folderPath, name);
        try {
          const st = await fs.promises.stat(full);
          if (st.isFile()) entries.push({ name, full, mtimeMs: st.mtimeMs, size: st.size });
        } catch {
          // Skip locked file
        }
      }
      entries.sort((a, b) => b.mtimeMs - a.mtimeMs);

      if (!entries.length) {
        return { logFile: null, logLines: [] };
      }

      const latest = entries[0];
      const maxBytes = 4096;
      const readLen = Math.min(latest.size, maxBytes);
      const startPos = Math.max(0, latest.size - readLen);
      fh = await fs.promises.open(latest.full, 'r');
      const buf = Buffer.alloc(readLen);
      await fh.read(buf, 0, readLen, startPos);

      const lines = buf
        .toString('utf8')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(-8);

      return { logFile: latest.name, logLines: lines };
    } catch {
      return { logFile: null, logLines: [] };
    } finally {
      if (fh) {
        await fh.close().catch(() => {});
      }
    }
  }

  async function refreshAppStatus({ force = false } = {}) {
    if (!force && !hasConfiguredRipTarget() && !workerProc) {
      return appStatus;
    }
    if (win32Busy && !force) {
      return appStatus;
    }
    const result = await callWin32({ mode: 'status' }, 10000);

    if (typeof result?.found === 'boolean') {
      const genericBlocked = isNonRipGenericProcess(result.processName, config.targetProfile?.processName);
      const nowFound = Boolean(result.found) && !genericBlocked;
      const justClosedUnexpectedly = wasAppRunningBefore && !nowFound && !isQuitting;
      wasAppRunningBefore = nowFound;
      appStatus = {
        found: nowFound,
        minimized: nowFound ? Boolean(result.minimized) : false,
        title: nowFound ? (result.title || null) : null,
        processName: nowFound ? (result.processName || null) : null,
        className: nowFound ? (result.className || null) : null,
        exePath: nowFound ? (result.exePath || null) : null,
        pid: nowFound ? Number(result.pid || 0) : 0,
        isElevated: Boolean(result.isElevated),
        bridgeElevated:
          typeof result.bridgeElevated === 'boolean' ? result.bridgeElevated : appStatus.bridgeElevated,
        uipiBlocked: Boolean(result.uipiBlocked),
        left: Number(result.left || 0),
        top: Number(result.top || 0),
        width: Number(result.width || 0),
        height: Number(result.height || 0),
        clientWidth: Number(result.clientWidth || 0),
        clientHeight: Number(result.clientHeight || 0),
        checkedAt: new Date().toISOString(),
      };
      if (justClosedUnexpectedly && !activeRemoteCommandId) {
        const ripAlert = {
          id: `rip-closed-${Date.now()}`,
          severity: 'warn',
          type: 'rip_closed',
          title: 'Programa RIP cerrado inesperadamente',
          message: `El programa objetivo de ${config.deviceName || config.printerName} se cerró o dejó de responder. Puedes relanzarlo en 1 clic.`,
          pid: 0,
          processName: config.targetProfile?.processName || 'RIP',
          matchedKeyword: 'rip_closed',
          detectedAt: new Date().toISOString(),
        };
        if (!activeAlert) {
          activeAlert = ripAlert;
        }
        appendLog('warn', ripAlert.message);
        notifyRendererTts(`Atención en ${config.deviceName || config.printerName}: el programa de impresión se cerró.`);
        if (realtimeChannel && supabaseState === 'connected') {
          realtimeChannel
            .send({
              type: 'broadcast',
              event: 'alert',
              payload: {
                ...ripAlert,
                printerId: config.printerId,
                printerName: config.printerName,
                machineName: os.hostname(),
                timestamp: new Date().toISOString(),
              },
            })
            .catch(() => {});
        }
      } else if (nowFound && activeAlert?.type === 'rip_closed') {
        activeAlert = null;
      }
      emitState();
    }
    return appStatus;
  }

  async function collectTelemetry() {
    ensureDailyMetricsReset();
    const observationTarget = {
      printerId: String(config.activePrinterTargetId || config.targetId || config.printerId || ''),
      printerName: String(config.printerName || ''),
      profileId: String(config.activeProgramProfileId || ''),
    };
    let winTele = {
      windowTitle: appStatus.title || null,
      processName: appStatus.processName || null,
      activeJobTitle: appStatus.title || null,
      detectedStatusText: appStatus.found ? 'Listo' : 'Sin señal',
      progressPercent: null,
      etaMinutes: null,
      statusHint: appStatus.found ? 'ready' : 'offline',
      inkBreakdown: { C: null, M: null, Y: null, K: null, W: null },
      inkReadings: [],
      metersReadings: [],
      metrics: [],
      capturedAt: new Date().toISOString(),
    };

    if (config.telemetryEnabled && (hasConfiguredRipTarget() || workerProc)) {
      const res = await callWin32(
        {
          mode: 'telemetry',
          telemetryRules: sanitizeTelemetryRules(config.telemetryRules),
        },
        10000
      );
      if (res && res.ok) {
        const genericTelemetry = isNonRipGenericProcess(res.processName, config.targetProfile?.processName);
        if (!genericTelemetry && res.found) {
          const isPrintExp = config.ripPresetId === 'printexp_hoson';
          const printExpDetails = isPrintExp ? parsePrintExpTelemetry((res.visibleControlTexts || []).join('\n')) : null;
          if (
            observationTarget.printerId
            && observationTarget.printerId === String(config.activePrinterTargetId || config.targetId || config.printerId || '')
            && observationTarget.profileId === String(config.activeProgramProfileId || '')
          ) {
            try {
              const observedPayload = isPrintExp && printExpDetails
                ? {
                    ...res,
                    progressPercent: typeof printExpDetails.printProgress?.value === 'number'
                      ? printExpDetails.printProgress.value
                      : res.progressPercent,
                    printExpDetails,
                  }
                : res;
              getDailyPrintLog().observe({ ...observationTarget, captureState: 'captured', telemetry: observedPayload });
            } catch (error) {
              appendLog('warn', `No se pudo guardar la observación de impresión: ${error.message}`);
            }
          }
          const rawPct = isPrintExp && typeof printExpDetails?.printProgress?.value === 'number'
            ? printExpDetails.printProgress.value
            : (typeof res.progressPercent === 'number' ? res.progressPercent : null);
          const progressPercent = rawPct !== null && Number.isFinite(rawPct) ? Math.round(rawPct * 10) / 10 : null;
          let etaMinutes = null;
          if (progressPercent !== null && progressPercent > 0 && progressPercent < 100) {
            const nowMs = Date.now();
            if (
              lastProgressSample &&
              progressPercent > lastProgressSample.percent &&
              nowMs - lastProgressSample.atMs >= 3000
            ) {
              const deltaPct = progressPercent - lastProgressSample.percent;
              const deltaMin = (nowMs - lastProgressSample.atMs) / 60000;
              const ratePerMin = deltaPct / deltaMin;
              if (ratePerMin > 0.05) {
                etaMinutes = Math.max(1, Math.round((100 - progressPercent) / ratePerMin));
              }
            }
            if (!lastProgressSample || progressPercent < lastProgressSample.percent) {
              lastProgressSample = { percent: progressPercent, atMs: nowMs };
            }
          } else {
            lastProgressSample = null;
          }

          const rawInk = res.inkBreakdown && typeof res.inkBreakdown === 'object' ? res.inkBreakdown : {};
          const resolvedStatusHint = progressPercent !== null && progressPercent > 0 && progressPercent < 100
            ? 'printing'
            : (res.statusHint || 'idle');
          const resolvedStatusText = resolvedStatusHint === 'printing' && (!res.detectedStatusText || res.detectedStatusText === 'Listo')
            ? `Imprimiendo ${progressPercent}%`
            : (res.detectedStatusText || 'Listo');

          const activeJobName = res.activeJobTitle || res.windowTitle || '';
          const parsedJob = parseArtFilename(activeJobName);
          const jobWcm = printExpDetails?.jobSize?.widthCm || parsedJob?.widthCm || null;
          const jobHcm = printExpDetails?.jobSize?.heightCm || parsedJob?.heightCm || null;
          const printTimeEstimate = getPrintTimeLearner().observeLivePrint({
            printerId: observationTarget.printerId || String(config.printerId || 'local'),
            printerName: String(config.printerName || config.deviceName || 'Impresora Local'),
            jobFile: activeJobName || null,
            orderCode: parsedJob?.orderCode || extractOrderCodeFromFilename(activeJobName) || null,
            materialCode: parsedJob?.materialCode || config.loadedRoll?.materialCode || 'OTRO',
            speedMode: printExpDetails?.printSpeed?.value || null,
            directionMode: printExpDetails?.printDirect?.value || null,
            widthCm: jobWcm,
            heightCm: jobHcm,
            totalSqm: parsedJob?.totalSqm || (jobWcm && jobHcm ? (jobWcm * jobHcm) / 10000 : null),
            progressPercent,
            statusHint: resolvedStatusHint,
            printTimeRaw: printExpDetails?.printTime?.value || null,
            ripProgram: config.targetProfile?.label || res.processName || null,
          });
          if (typeof printTimeEstimate?.etaMinutes === 'number') {
            etaMinutes = printTimeEstimate.etaMinutes;
          }

          winTele = {
            windowTitle: res.windowTitle || null,
            processName: res.processName || null,
            printExpDetails,
            printTimeEstimate,
            activeJobTitle: res.activeJobTitle || res.windowTitle || null,
            detectedStatusText: resolvedStatusText,
            progressPercent,
            etaMinutes,
            statusHint: resolvedStatusHint,
            inkBreakdown: {
              C: typeof rawInk.C === 'number' ? rawInk.C : null,
              M: typeof rawInk.M === 'number' ? rawInk.M : null,
              Y: typeof rawInk.Y === 'number' ? rawInk.Y : null,
              K: typeof rawInk.K === 'number' ? rawInk.K : null,
              W: typeof rawInk.W === 'number' ? rawInk.W : null,
            },
            inkReadings: Array.isArray(res.inkReadings) ? res.inkReadings.slice(0, 10) : [],
            metersReadings: Array.isArray(res.metersReadings) ? res.metersReadings.slice(0, 10) : [],
            metrics: Array.isArray(res.metrics) ? res.metrics.slice(0, 20) : [],
            capturedAt: res.capturedAt || new Date().toISOString(),
          };
        }
      }
    }

    const logInfo = await readLatestLogTail(config.logFolderPath);
    const lastLogLine = logInfo.logLines.length ? logInfo.logLines[logInfo.logLines.length - 1] : null;

    // Auto-extract m² from a newly seen RIP log line if present
    if (lastLogLine && lastLogLine !== lastParsedLogLine) {
      lastParsedLogLine = lastLogLine;
      const mMatch = lastLogLine.match(/(\d+(?:[.,]\d+)?)\s*(?:m²|m2|sqm)\b/i);
      if (mMatch) {
        const parsedM = Number(mMatch[1].replace(',', '.'));
        if (Number.isFinite(parsedM) && parsedM > 0 && parsedM < 500) {
          addMetersPrinted(parsedM, { silent: true });
        }
      }
    }

    telemetryData = {
      ...winTele,
      logFile: logInfo.logFile,
      logLines: logInfo.logLines,
      lastLogLine,
    };
    return buildFullTelemetryPayload();
  }

  function addMetersPrinted(amount, { silent = false } = {}) {
    ensureDailyMetricsReset();
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) {
      return false;
    }
    config.metrics.metersToday = Number((Number(config.metrics.metersToday || 0) + val).toFixed(2));
    config.metrics.metersTotal = Number((Number(config.metrics.metersTotal || 0) + val).toFixed(2));
    config.metrics.lastPrintAt = new Date().toISOString();
    if (config.loadedRoll && (config.loadedRoll.mediaName || Number(config.loadedRoll.remainingMeters) > 0)) {
      const prevRem = Number(config.loadedRoll.remainingMeters || 0);
      const nextRem = Number(Math.max(0, prevRem - val).toFixed(2));
      config.loadedRoll = sanitizeLoadedRoll({
        ...config.loadedRoll,
        remainingMeters: nextRem,
        updatedAt: new Date().toISOString(),
      });
      const lowLimit = Number(config.loadedRoll.lowAlertMeters || 0);
      if (lowLimit > 0 && nextRem <= lowLimit && prevRem > lowLimit) {
        appendLog(
          'warn',
          `Rollo bajo (${config.loadedRoll.mediaName || 'Sustrato'}): quedan ${nextRem} m (umbral ${lowLimit} m).`
        );
        notifyRendererTts(`Atención: queda poco material en el rollo, ${nextRem} metros.`);
      }
    }
    persistConfig(config, { silent });
    return true;
  }

  function tickActiveHours() {
    ensureDailyMetricsReset();
    const nowMs = Date.now();
    const elapsedMs = Math.max(0, Math.min(60000, nowMs - lastActiveHoursTickAt));
    lastActiveHoursTickAt = nowMs;
    if (!appStatus.found || elapsedMs <= 0) {
      return;
    }
    const deltaHrs = elapsedMs / 3600000;
    config.metrics.hoursActiveToday = Number((Number(config.metrics.hoursActiveToday || 0) + deltaHrs).toFixed(4));
    if (nowMs - lastMetricsPersistAt >= 5 * 60 * 1000) {
      lastMetricsPersistAt = nowMs;
      try {
        persistConfig(config, { silent: true });
      } catch {
        // Ignore periodic persist error
      }
    }
  }

  function getPublicTriggerBindingsSummary(profile = resolveActiveProgramProfile()) {
    return (profile?.triggerBindings || []).filter((binding) => binding.enabled).map((binding) => ({
      id: binding.id,
      label: binding.label,
      triggerKey: binding.triggerKey,
      type: binding.type,
      target: binding.target,
      programProfileId: profile.id,
    }));
  }

  function doesWindowMatchProfile(win, profile) {
    if (!win || !profile) return false;
    const tp = profile.targetProfile || {};
    const targetProc = String(tp.processName || '').trim().replace(/\.exe$/i, '').toLowerCase();
    const targetClass = String(tp.className || '').trim().toLowerCase();
    const targetMatch = String(tp.windowMatch || '').trim().toLowerCase();
    if (!targetProc && !targetClass && !targetMatch) return false;

    const winProc = String(win.processName || '').trim().replace(/\.exe$/i, '').toLowerCase();
    const winClass = String(win.className || '').trim().toLowerCase();
    const winTitle = String(win.title || '').trim().toLowerCase();

    if (targetProc && winProc !== targetProc) return false;
    if (targetClass && winClass !== targetClass) return false;
    if (targetMatch && !winTitle.includes(targetMatch)) return false;
    return true;
  }

  async function maybeAutoSwitchProfile(foregroundWindow) {
    if (!config.autoSwitchProfile || !foregroundWindow) return false;
    const profiles = Array.isArray(config.programProfiles) ? config.programProfiles : [];
    if (profiles.length <= 1) return false;

    const currentProfile = profiles.find((p) => p.id === config.activeProgramProfileId) || profiles[0];
    if (doesWindowMatchProfile(foregroundWindow, currentProfile)) {
      return false;
    }

    const matched = profiles.find((p) => p.id !== currentProfile?.id && doesWindowMatchProfile(foregroundWindow, p));
    if (!matched) return false;

    persistConfig({ ...config, activeProgramProfileId: matched.id });
    appendLog(
      'info',
      `Auto-cambio de perfil: "${currentProfile?.label || 'Actual'}" -> "${matched.label}" (ventana activa: ${foregroundWindow.title || foregroundWindow.processName}).`
    );
    if (realtimeChannel && supabaseState === 'connected') {
      await publishPresence(connectionEpoch, { force: true });
    }
    await refreshAppStatus({ force: true });
    return true;
  }

  let cachedDiskSpaceAlert = null;
  let lastDiskSpaceCheckAt = 0;
  let diskSpaceCheckPromise = null;

  async function refreshSystemDiskSpaceAlertAsync() {
    if (process.platform !== 'win32' || typeof fs.promises?.statfs !== 'function') return cachedDiskSpaceAlert;
    if (diskSpaceCheckPromise) return diskSpaceCheckPromise;
    diskSpaceCheckPromise = (async () => {
      try {
        const drives = new Set([(process.env.SystemDrive || 'C:').replace(/\\+$/, '').toUpperCase()]);
        for (const candidatePath of [config.logFolderPath, config.targetProfile?.exePath]) {
          const match = String(candidatePath || '').trim().match(/^([a-zA-Z]:)/);
          if (match) drives.add(match[1].toUpperCase());
        }
        let nextAlert = null;
        for (const drive of drives) {
          const rootPath = `${drive}\\`;
          const stats = await fs.promises.statfs(rootPath).catch(() => null);
          if (!stats) continue;
          const totalBytes = Number(stats.blocks || 0) * Number(stats.bsize || 0);
          const freeBytes = Number(stats.bavail ?? stats.bfree ?? 0) * Number(stats.bsize || 0);
          if (totalBytes <= 0) continue;
          const freePercent = (freeBytes / totalBytes) * 100;
          const freeGb = Number((freeBytes / (1024 * 1024 * 1024)).toFixed(1));
          if (freePercent < 10 || freeGb < 5) {
            nextAlert = {
              id: `disk-low-${drive}`,
              severity: 'critical',
              title: `Espacio crítico en disco ${drive}`,
              message: `El volumen ${drive} tiene solo ${freePercent.toFixed(1)}% libre (${freeGb} GB). Libera espacio para evitar fallos del RIP.`,
              pid: 0,
              processName: 'Windows',
              matchedKeyword: 'disk_low',
              detectedAt: new Date().toISOString(),
            };
            break;
          }
        }
        cachedDiskSpaceAlert = nextAlert;
        lastDiskSpaceCheckAt = Date.now();
        return cachedDiskSpaceAlert;
      } catch {
        return cachedDiskSpaceAlert;
      } finally {
        diskSpaceCheckPromise = null;
      }
    })();
    return diskSpaceCheckPromise;
  }

  function checkSystemDiskSpaceAlert() {
    if (process.platform !== 'win32' || typeof fs.promises?.statfs !== 'function') return null;
    if (Date.now() - lastDiskSpaceCheckAt >= 60000) {
      void refreshSystemDiskSpaceAlertAsync();
    }
    return cachedDiskSpaceAlert;
  }

  async function runWatchdogPoll({ manual = false } = {}) {
    if (!manual && win32Busy) {
      return { ok: true, alerts: activeAlert ? [activeAlert] : [] };
    }
    const shouldCheckPopups = (manual || Boolean(config.watchdogEnabled)) && (manual || hasConfiguredRipTarget() || Boolean(workerProc));
    let res = { ok: true, alerts: [], foregroundWindow: null };
    if (shouldCheckPopups || (config.autoSwitchProfile && (hasConfiguredRipTarget() || Boolean(workerProc)))) {
      res = await callWin32(
        {
          mode: 'check_popups',
          keywords: shouldCheckPopups ? config.watchdogKeywords : [],
        },
        8000
      );
      if (!res || !res.ok) {
        return { ok: false, alerts: [], message: res?.message || 'Error consultando Watchdog.' };
      }
    }

    if (!manual && config.autoSwitchProfile && res.foregroundWindow && !activeRemoteCommandId) {
      try {
        await maybeAutoSwitchProfile(res.foregroundWindow);
      } catch (switchErr) {
        appendLog('warn', `Error en auto-cambio de perfil: ${switchErr.message}`);
      }
    }

    const alerts = shouldCheckPopups && Array.isArray(res.alerts) ? res.alerts : [];
    if (!manual && Date.now() - lastDiskCheckAt >= DISK_CHECK_INTERVAL_MS) {
      lastDiskCheckAt = Date.now();
      const diskAlert = checkSystemDiskSpaceAlert();
      if (diskAlert) {
        alerts.push(diskAlert);
      }
    }

    const activeCandidates = alerts.filter((a) => a && a.id && !dismissedAlertIds.has(a.id));
    activeCandidates.sort((a, b) => (a.severity === 'critical' ? -1 : b.severity === 'critical' ? 1 : 0));

    const nextAlert = activeCandidates[0] || null;

    if (nextAlert && (!activeAlert || activeAlert.id !== nextAlert.id)) {
      activeAlert = nextAlert;
      appendLog(
        nextAlert.severity === 'critical' ? 'error' : 'warn',
        `Watchdog detectó alerta: ${nextAlert.title} — ${nextAlert.message}`
      );
      notifyRendererTts(`Alerta en ${config.printerName}: ${nextAlert.title}`);
      emitState();

      if (realtimeChannel && supabaseState === 'connected') {
        try {
          await realtimeChannel.send({
            type: 'broadcast',
            event: 'alert',
            payload: {
              ...nextAlert,
              printerId: config.printerId,
              printerName: config.printerName,
              machineName: os.hostname(),
              timestamp: new Date().toISOString(),
            },
          });
        } catch (err) {
          appendLog('warn', `No se pudo emitir broadcast de alerta: ${err.message}`);
        }
        await publishPresence(connectionEpoch);
      }
    } else if (!nextAlert && activeAlert) {
      activeAlert = null;
      emitState();
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
    }

    return { ok: true, alerts, activeAlert };
  }

  async function capturePrinterScreenshot(remoteTarget = null) {
    return captureWithDesktopFallback({
      remoteTarget,
      maxLength: REMOTE_SCREENSHOT_MAX_LENGTH,
      desktopCapturer: typeof desktopCapturer !== 'undefined' ? desktopCapturer : null,
      captureWindow: (target) => callWin32({ ...target, mode: 'screenshot_window' }, 12000),
      captureDesktopWin32: () => callWin32({ mode: 'screenshot' }, 12000),
    });
  }

  async function executeSequenceById(sequenceId, { operatorName = 'PC Local', source = 'pc', remoteTarget = null } = {}) {
    const seq = (config.macroSequences || []).find((s) => s.id === sequenceId);
    if (!seq) {
      return { ok: false, message: `Secuencia "${sequenceId}" no encontrada.` };
    }

    // Acquire strict automation mutex for the ENTIRE multi-step sequence so concurrent
    // remote commands never interleave between steps or steal window focus / cursor.
    return enqueueWin32Action(async () => {
      let completedSteps = 0;
      const totalSteps = seq.steps.length;
      let capturedScreenshot = null;

      for (const step of seq.steps) {
        if (step.type === 'wait') {
          await sleep(Math.max(50, step.delayMs || 1000));
          completedSteps += 1;
          continue;
        }

        let stepRes = { ok: false, message: 'Paso no soportado.' };
        if (step.type === 'launch_app') {
          const launchSpec = resolveLaunchSpec(config.targetProfile, step);
          stepRes = launchSpec.ok
            ? await callWin32({
                mode: 'launch_app',
                exePath: launchSpec.exePath,
                expectedProcessName: launchSpec.expectedProcessName,
                expectedWindowMatch: launchSpec.expectedWindowMatch,
                waitMs: launchSpec.waitMs,
              }, launchSpec.waitMs + 10000)
            : launchSpec;
        } else if (step.type === 'focus_app') {
          stepRes = await callWin32({ mode: 'focus' }, 10000);
        } else if (step.type === 'capture_screenshot') {
          const shotRes = await capturePrinterScreenshot(remoteTarget);
          if (shotRes?.ok && shotRes?.screenshotDataUrl) {
            capturedScreenshot = {
              screenshotDataUrl: shotRes.screenshotDataUrl,
              width: shotRes.width || 0,
              height: shotRes.height || 0,
              bytes: shotRes.bytes || 0,
              source: shotRes.source || 'window',
              capturedAt: shotRes.capturedAt || new Date().toISOString(),
            };
            if (!remoteTarget) lastScreenshot = capturedScreenshot;
            stepRes = { ok: true, message: `Captura lista (${shotRes.width}×${shotRes.height}px).` };
          } else {
            stepRes = { ok: false, message: shotRes?.message || 'No se pudo capturar la ventana.' };
          }
        } else if (step.type === 'safe_cleanup') {
          stepRes = await runSafeCleanup({ includeRecycleBin: false });
        } else if (step.type === 'register_cleaning') {
          stepRes = await executeMaintenanceCleaning({
            runMacro: Boolean(config.maintenanceMacroId),
            operatorName,
            source,
            insideQueue: true,
          });
        } else if (step.type === 'action' || step.type === 'main') {
          const act = String(step.target || '').toLowerCase();
          if (act === 'focus_app') {
            stepRes = await callWin32({ mode: 'focus' }, 10000);
          } else if (VALID_BUTTON_KEYS.has(act)) {
            const pt = config.points?.[act];
            if (!pt) {
              stepRes = { ok: false, message: `El botón "${act}" no está calibrado.` };
            } else {
              stepRes = await executePointClickRaw(pt);
              if (stepRes?.ok) {
                sessionClicks += 1;
                if (act === 'play') {
                  config.metrics.lastPrintAt = new Date().toISOString();
                }
              }
            }
          }
        } else if (step.type === 'macro') {
          const macro = (config.customMacros || []).find(
            (m) => m.id === step.target || m.label.toLowerCase() === String(step.target || '').toLowerCase()
          );
          if (!macro) {
            stepRes = { ok: false, message: `Macro "${step.target}" no encontrada.` };
          } else if (macro.type === 'hotkey') {
            stepRes = await callWin32({ mode: 'hotkey', hotkey: macro.hotkey }, 12000);
          } else if (macro.type === 'open_folder') {
            stepRes = await executeOpenFolderMacro(macro);
          } else if (macro.type === 'system_action') {
            if (macro.systemAction === 'safe_cleanup') {
              stepRes = await runSafeCleanup({ includeRecycleBin: false });
            } else if (macro.systemAction === 'hardware_audit') {
              const auditRes = await runHardwareAudit();
              if (!auditRes?.ok || !auditRes.audit) {
                stepRes = { ok: false, message: auditRes?.message || 'Falló la auditoría de hardware.' };
              } else {
                const upRes = await uploadHardwareAuditToSupabase(auditRes.audit);
                stepRes = { ok: true, message: upRes.ok ? `${auditRes.audit.summary} (subido a Suite)` : auditRes.audit.summary };
              }
            } else if (macro.systemAction === 'pause_and_capture') {
              const pt = config.points?.pause_resume;
              if (!pt) {
                stepRes = { ok: false, message: 'El botón "Pausa / Continuar" no está calibrado.' };
              } else {
                const clickRes = await executePointClickRaw(pt);
                if (!clickRes?.ok) {
                  stepRes = clickRes;
                } else {
                  sessionClicks += 1;
                  await sleep(350);
                  const shotRes = await capturePrinterScreenshot(remoteTarget);
                  if (shotRes?.ok && shotRes?.screenshotDataUrl) {
                    capturedScreenshot = {
                      screenshotDataUrl: shotRes.screenshotDataUrl,
                      width: shotRes.width || 0,
                      height: shotRes.height || 0,
                      bytes: shotRes.bytes || 0,
                      source: shotRes.source || 'window',
                      capturedAt: shotRes.capturedAt || new Date().toISOString(),
                    };
                    if (!remoteTarget) lastScreenshot = capturedScreenshot;
                    stepRes = { ok: true, message: `Pausa y captura listas (${shotRes.width}×${shotRes.height}px).` };
                  } else {
                    stepRes = { ok: true, message: 'Pausa ejecutada (captura no disponible).' };
                  }
                }
              }
            } else {
              stepRes = { ok: false, message: 'Acción de sistema no configurada.' };
            }
          } else if (!macro.point) {
            stepRes = { ok: false, message: `Macro "${macro.label}" sin calibrar.` };
          } else {
            stepRes = await executePointClickRaw(macro.point);
            if (stepRes?.ok) sessionClicks += 1;
          }
        } else if (step.type === 'hotkey') {
          stepRes = await callWin32({ mode: 'hotkey', hotkey: step.target }, 12000);
        }

        if (!stepRes?.ok) {
          const failMsg = `Secuencia "${seq.label}" detenida en paso ${completedSteps + 1}/${totalSteps}: ${
            stepRes?.message || 'Error'
          }`;
          lastAction = { action: `sequence:${seq.label}`, ok: false, message: failMsg, at: new Date().toISOString() };
          appendLog('error', failMsg);
          recordAudit({
            operatorName,
            source,
            action: 'run_sequence',
            label: seq.label,
            ok: false,
            message: failMsg,
          });
          emitState();
          return {
            ok: false,
            sequenceId: seq.id,
            label: seq.label,
            completedSteps,
            totalSteps,
            uipiBlocked: Boolean(stepRes?.uipiBlocked),
            message: failMsg,
          };
        }

        completedSteps += 1;
        if (step.delayMs > 0 && completedSteps < totalSteps) {
          await sleep(step.delayMs);
        }
      }

      const okMsg = `Secuencia "${seq.label}" completada (${completedSteps}/${totalSteps} pasos).`;
      lastAction = { action: `sequence:${seq.label}`, ok: true, message: okMsg, at: new Date().toISOString() };
      appendLog('success', okMsg);
      recordAudit({
        operatorName,
        source,
        action: 'run_sequence',
        label: seq.label,
        ok: true,
        message: okMsg,
      });
      await refreshAppStatus({ force: true });
      emitState();
      return {
        ok: true,
        sequenceId: seq.id,
        label: seq.label,
        completedSteps,
        totalSteps,
        ...(capturedScreenshot
          ? {
              screenshotDataUrl: capturedScreenshot.screenshotDataUrl,
              screenshotAvailable: true,
              width: capturedScreenshot.width,
              height: capturedScreenshot.height,
              capturedAt: capturedScreenshot.capturedAt,
            }
          : {}),
        message: okMsg,
      };
    });
  }
  const runSequenceById = executeSequenceById;

  async function executeOpenFolderMacro(macro) {
    const safePath = normalizeSafeFolderPath(macro?.folderPath);
    if (!safePath) {
      return { ok: false, message: `La macro "${macro?.label || ''}" no tiene una carpeta válida configurada.` };
    }
    try {
      const stat = fs.statSync(safePath);
      if (!stat.isDirectory()) {
        return { ok: false, message: `La ruta "${safePath}" no es una carpeta válida.` };
      }
    } catch {
      return { ok: false, message: `La carpeta "${safePath}" no existe o no es accesible.` };
    }
    try {
      const openErr = await shell.openPath(safePath);
      if (openErr) {
        return { ok: false, message: `No se pudo abrir "${safePath}": ${openErr}` };
      }
      return { ok: true, message: `Carpeta abierta: ${safePath}` };
    } catch (err) {
      return { ok: false, message: `Error abriendo carpeta: ${err.message}` };
    }
  }

  async function executeMacroById(macroId, { operatorName = 'PC Local', source = 'pc', remoteTarget = null } = {}) {
    const id = String(macroId || '').trim();
    const macro = (config.customMacros || []).find((m) => m.id === id);
    if (!macro) {
      const msg = `Macro "${id}" no encontrada en "${config.printerName}".`;
      appendLog('warn', msg);
      return { ok: false, found: false, macroId: id, label: '', message: msg };
    }

    let result;
    if (macro.type === 'hotkey') {
      if (!macro.hotkey) {
        result = { ok: false, message: `La macro "${macro.label}" no tiene atajo configurado.` };
      } else {
        result = await enqueueWin32Action(() => callWin32({ mode: 'hotkey', hotkey: macro.hotkey }, 12000));
      }
    } else if (macro.type === 'open_folder') {
      result = await executeOpenFolderMacro(macro);
    } else if (macro.type === 'system_action') {
      if (macro.systemAction === 'safe_cleanup') {
        const cleanRes = await runSafeCleanup({ includeRecycleBin: false });
        result = {
          ok: Boolean(cleanRes?.ok),
          message: String(cleanRes?.message || 'Limpieza finalizada.'),
          freedMb: Number(cleanRes?.freedMb || 0),
          filesDeleted: Number(cleanRes?.filesDeleted || 0),
          foldersCleaned: Number(cleanRes?.foldersCleaned || 0),
        };
      } else if (macro.systemAction === 'pause_and_capture') {
        const pausePoint = config.points?.pause_resume;
        if (!pausePoint || !Number.isFinite(pausePoint.relX) || !Number.isFinite(pausePoint.relY)) {
          result = { ok: false, message: `El botón "Pausa / Continuar" no está calibrado en "${config.printerName}".` };
        } else {
          const clickRes = await executePointClick(pausePoint);
          if (!clickRes?.ok) {
            result = {
              ok: false,
              uipiBlocked: Boolean(clickRes?.uipiBlocked),
              message: String(clickRes?.message || 'No se pudo ejecutar Pausa / Continuar.'),
            };
          } else {
            sessionClicks += 1;
            await sleep(350);
            const shotRes = await enqueueWin32Action(() => capturePrinterScreenshot(remoteTarget));
            if (shotRes?.ok && shotRes?.screenshotDataUrl) {
              const screenshot = {
                screenshotDataUrl: shotRes.screenshotDataUrl,
                width: shotRes.width || 0,
                height: shotRes.height || 0,
                bytes: shotRes.bytes || 0,
                source: shotRes.source || 'window',
                capturedAt: shotRes.capturedAt || new Date().toISOString(),
              };
              if (!remoteTarget) lastScreenshot = screenshot;
              result = {
                ok: true,
                screenshotDataUrl: shotRes.screenshotDataUrl,
                screenshotAvailable: true,
                width: shotRes.width || 0,
                height: shotRes.height || 0,
                capturedAt: screenshot.capturedAt,
                message: `Pausa ejecutada y captura lista (${shotRes.width}×${shotRes.height}px).`,
              };
            } else {
              result = {
                ok: true,
                screenshotDataUrl: '',
                screenshotAvailable: false,
                message: `Pausa ejecutada, pero falló la captura: ${shotRes?.message || 'Error'}`,
              };
            }
          }
        }
      } else if (macro.systemAction === 'hardware_audit') {
        const auditRes = await runHardwareAudit();
        if (!auditRes?.ok || !auditRes.audit) {
          result = { ok: false, message: String(auditRes?.message || 'No se pudo completar el diagnóstico de hardware.') };
        } else {
          const uploadRes = await uploadHardwareAuditToSupabase(auditRes.audit);
          const audit = auditRes.audit;
          result = {
            ok: true,
            message: uploadRes.ok ? `${audit.summary} (subido a Suite)` : `${audit.summary} (${uploadRes.message})`,
            overallScore: audit.overallScore,
            healthGrade: audit.healthGrade,
            needsUpgrade: audit.needsUpgrade,
            recommendationsCount: audit.recommendationsCount,
          };
        }
      } else {
        result = { ok: false, message: `La macro "${macro.label}" no tiene una acción de sistema válida.` };
      }
    } else {
      if (!macro.point) {
        result = { ok: false, message: `La macro "${macro.label}" no está calibrada todavía.` };
      } else {
        result = await executePointClick(macro.point);
        if (result?.ok) {
          sessionClicks += 1;
        }
      }
    }

    const ok = Boolean(result?.ok);
    const message = String(result?.message || (ok ? `Macro "${macro.label}" ejecutada.` : 'Error ejecutando macro.'));
    lastAction = { action: `macro:${macro.label}`, ok, message, at: new Date().toISOString() };
    appendLog(ok ? 'success' : 'error', `Macro "${macro.label}": ${message}`);
    recordAudit({
      operatorName,
      source,
      action: 'custom_macro',
      label: macro.label,
      ok,
      message,
    });
    if (ok) {
      notifyRendererTts(source === 'pc' ? `Macro ${macro.label} ejecutada` : `Macro ${macro.label} ejecutada por ${operatorName}`);
    }
    if (macro.type === 'click' || macro.type === 'hotkey' || macro.systemAction === 'pause_and_capture') {
      await refreshAppStatus({ force: true });
    }
    emitState();
    return {
      ...result,
      ok,
      found: true,
      macroId: macro.id,
      label: macro.label,
      uipiBlocked: Boolean(result?.uipiBlocked),
      message,
    };
  }

  async function executeMaintenanceCleaning({ runMacro = true, operatorName = 'PC Local', source = 'pc', insideQueue = false } = {}) {
    let macroMessage = '';
    if (runMacro && config.maintenanceMacroId) {
      const macro = (config.customMacros || []).find((m) => m.id === config.maintenanceMacroId);
      if (macro) {
        const runMacroStep = async () => {
          if (macro.type === 'hotkey') {
            return callWin32({ mode: 'hotkey', hotkey: macro.hotkey }, 12000);
          }
          if (macro.type === 'open_folder') {
            return executeOpenFolderMacro(macro);
          }
          if (macro.point) {
            const clickRes = await executePointClickRaw(macro.point);
            if (clickRes?.ok) sessionClicks += 1;
            return clickRes;
          }
          return { ok: false, message: `La macro "${macro.label}" no está calibrada.` };
        };
        const res = insideQueue ? await runMacroStep() : await enqueueWin32Action(runMacroStep);
        if (!res?.ok) {
          const errMsg = `No se pudo ejecutar limpieza ("${macro.label}"): ${res?.message || 'Error'}`;
          recordAudit({
            operatorName,
            source,
            action: 'run_maintenance',
            label: 'Limpieza de cabezal',
            ok: false,
            message: errMsg,
          });
          appendLog('error', errMsg);
          emitState();
          return { ok: false, uipiBlocked: Boolean(res?.uipiBlocked), message: errMsg };
        }
        macroMessage = ` Macro "${macro.label}" ejecutada.`;
      }
    }

    ensureDailyMetricsReset();
    config.metrics.lastCleaningAt = new Date().toISOString();
    persistConfig(config, { silent: true });

    const okMsg = `Limpieza de cabezal registrada.${macroMessage}`;
    lastAction = { action: 'run_maintenance', ok: true, message: okMsg, at: new Date().toISOString() };
    appendLog('success', okMsg);
    recordAudit({
      operatorName,
      source,
      action: 'run_maintenance',
      label: 'Limpieza de cabezal',
      ok: true,
      message: okMsg,
    });
    emitState();
    return { ok: true, lastCleaningAt: config.metrics.lastCleaningAt, message: okMsg };
  }

  function getCalibratedSummary(profile = config.programProfiles.find((item) => item.id === config.activeProgramProfileId)) {
    const isActiveProfile = !profile || profile.id === config.activeProgramProfileId;
    const fallbackPoints = isActiveProfile ? (config.points || {}) : {};
    const profilePoints = profile?.points || {};
    return {
      play: Boolean(profilePoints.play || fallbackPoints.play),
      pause_resume: Boolean(profilePoints.pause_resume || fallbackPoints.pause_resume),
      cancel: Boolean(profilePoints.cancel || fallbackPoints.cancel),
    };
  }

  function computeBridgeStatus(st) {
    if (st.uipiBlocked) return 'uipi_blocked';
    if (!st.found) return 'offline_app';
    if (st.minimized) return 'minimized';
    return 'ready';
  }

  async function readTargetWindowStatus(printerTarget) {
    const profile = printerTarget?.programProfiles?.find((item) => item.id === printerTarget.activeProgramProfileId) ||
      printerTarget?.programProfiles?.[0];
    const target = profile?.targetProfile || {};
    const result = await callWin32({
      mode: 'status',
      processName: target.processName || '',
      className: target.className || '',
      windowMatch: target.windowMatch || '',
      exePath: target.exePath || '',
    }, 10000);
    if (typeof result?.found !== 'boolean') {
      return { found: false, minimized: false, title: null, processName: target.processName || null, isElevated: false, bridgeElevated: Boolean(appStatus.bridgeElevated), uipiBlocked: false };
    }
    return {
      found: Boolean(result.found),
      minimized: Boolean(result.minimized),
      title: String(result.title || '').slice(0, 200) || null,
      processName: String(result.processName || target.processName || '').slice(0, 100) || null,
      isElevated: Boolean(result.isElevated),
      bridgeElevated: Boolean(result.bridgeElevated),
      uipiBlocked: Boolean(result.uipiBlocked),
    };
  }

  async function publishPresence(epoch, { force = false } = {}) {
    if (epoch !== connectionEpoch || !realtimeChannel) return;
    const targets = getAssignedPrinterTargets();
    if ((config.telemetryEnabled || config.logFolderPath) && !win32Busy) await collectTelemetry();
    if (epoch !== connectionEpoch || !realtimeChannel) return;
    const selectedTelemetry = buildFullTelemetryPayload();

    const targetPresences = await Promise.all(targets.map(async (printerTarget) => {
      const profile = printerTarget.programProfiles.find((item) => item.id === printerTarget.activeProgramProfileId) || printerTarget.programProfiles[0];
      let status;
      try {
        if (win32Busy && printerTarget.targetId === config.targetId) {
          status = {
            found: Boolean(appStatus.found),
            minimized: Boolean(appStatus.minimized),
            title: appStatus.title || null,
            processName: appStatus.processName || profile.targetProfile?.processName || null,
            isElevated: Boolean(appStatus.isElevated),
            bridgeElevated: Boolean(appStatus.bridgeElevated),
            uipiBlocked: Boolean(appStatus.uipiBlocked),
          };
        } else if (win32Busy) {
          status = { found: false, minimized: false, title: null, processName: profile.targetProfile?.processName || null, isElevated: false, bridgeElevated: Boolean(appStatus.bridgeElevated), uipiBlocked: false };
        } else {
          status = await readTargetWindowStatus(printerTarget);
        }
      } catch (error) {
        appendLog('warn', `No se pudo consultar el programa de ${printerTarget.printerName}: ${error.message}`);
        status = { found: false, minimized: false, title: null, processName: profile.targetProfile?.processName || null, isElevated: false, bridgeElevated: Boolean(appStatus.bridgeElevated), uipiBlocked: false };
      }
      if (epoch !== connectionEpoch) return null;
      const calibrated = getCalibratedSummary(profile);
      const selected = printerTarget.targetId === config.targetId;
      return {
        printerId: printerTarget.printerId,
        targetId: printerTarget.targetId,
        printerName: printerTarget.printerName,
        assetCode: printerTarget.assetCode || null,
        ripPresetId: profile.ripPresetId || 'custom',
        programProfileId: profile.id,
        programProfiles: printerTarget.programProfiles.map((item) => ({
          id: item.id,
          label: item.label,
          ripPresetId: item.ripPresetId,
          targetProcessName: item.targetProfile.processName || null,
        })),
        targetProcessName: profile.targetProfile?.processName || status.processName || null,
        targetWindowTitle: status.title,
        appRunning: Boolean(status.found),
        appMinimized: Boolean(status.minimized),
        appElevated: Boolean(status.isElevated),
        bridgeElevated: Boolean(status.bridgeElevated),
        uipiBlocked: Boolean(status.uipiBlocked),
        letopRunning: Boolean(status.found),
        letopWindowTitle: status.title,
        letopTitle: status.title,
        calibrated,
        allCalibrated: Boolean(calibrated.play && calibrated.pause_resume && calibrated.cancel),
        customMacros: getPublicMacrosSummary(profile),
        macroSequences: getPublicSequencesSummary(profile),
        triggerBindings: getPublicTriggerBindingsSummary(profile),
        activeAlert: selected && activeAlert ? structuredCloneSafe(activeAlert) : null,
        webcamUrl: selected ? (config.webcamUrl || '') : '',
        status: computeBridgeStatus(status),
        telemetry: selected ? selectedTelemetry : {},
        lastAction: selected ? lastAction : null,
        updatedAt: new Date().toISOString(),
      };
    }));
    if (epoch !== connectionEpoch || !realtimeChannel) return;
    const cleanTargets = targetPresences.filter(Boolean);
    const selected = cleanTargets.find((target) => target.targetId === config.targetId) || cleanTargets[0] || null;
    const effectiveDeviceName = config.deviceName || os.hostname();
    const activeRoll = config.loadedRoll?.mediaName ? sanitizeLoadedRoll(config.loadedRoll) : null;
    const wasteStats = computeWasteStats(config.wasteLog);
    const shiftStatus = computeTodayShiftStatus(config.shiftChecklists);
    const payload = selected
      ? {
          ...selected,
          role: 'bridge',
          branchId: config.branchId,
          organizationId: config.organizationId,
          deviceId: config.deviceId,
          deviceName: effectiveDeviceName,
          machineName: os.hostname(),
          appVersion: app.getVersion(),
          loadedRoll: activeRoll,
          wasteStats,
          shiftStatus,
          targets: cleanTargets,
        }
      : {
          role: 'bridge',
          branchId: config.branchId,
          organizationId: config.organizationId,
          deviceId: config.deviceId,
          deviceName: effectiveDeviceName,
          machineName: os.hostname(),
          appVersion: app.getVersion(),
          loadedRoll: activeRoll,
          wasteStats,
          shiftStatus,
          targets: [],
          status: 'unassigned',
          updatedAt: new Date().toISOString(),
        };
    const signature = computePresenceSignature(payload);
    if (!force && signature === lastPresenceHash && Date.now() - lastPresenceSentAt < PRESENCE_HEARTBEAT_MS) return;
    try {
      const sent = await realtimeChannel.track(payload);
      if ((typeof sent === 'string' && sent !== 'ok') || (sent?.status && sent.status !== 'ok')) {
        throw new Error(`Presence respondió ${typeof sent === 'string' ? sent : sent.status}.`);
      }
      lastPresenceHash = signature;
      lastPresenceSentAt = Date.now();
      lastSuccessfulPresenceAt = lastPresenceSentAt;
    } catch (error) {
      appendLog('warn', `No se pudo publicar presence del puente: ${error.message}`);
      if (isHeartbeatStale(lastSuccessfulHeartbeatAt, Date.now(), 180000)) {
        scheduleReconnect('presence-stale');
      }
    }
  }

  async function sendAck(epoch, payload, { skipDurableUpdate = false } = {}) {
    if (epoch !== connectionEpoch) return;
    const stored = {};
    for (const key of [
      'id', 'commandId', 'action', 'macroId', 'sequenceId', 'triggerId', 'ok', 'message',
      'processingMs', 'completedSteps', 'totalSteps', 'appRunning', 'letopRunning', 'uipiBlocked',
      'screenshotAvailable', 'diagnosticsAvailable', 'inspectionAvailable',
      'overallScore', 'healthGrade', 'needsUpgrade', 'recommendationsCount',
      'freedMb', 'filesDeleted', 'foldersCleaned',
    ]) {
      if (payload[key] !== undefined && payload[key] !== null) stored[key] = payload[key];
    }
    if (typeof stored.message === 'string') stored.message = stored.message.slice(0, 1800);
    if (!skipDurableUpdate && activeRemoteCommandId && supabaseClient) {
      const saved = await transitionDurableCommand(activeRemoteCommandId, ['running', 'delivered'], {
        status: payload.ok ? 'succeeded' : 'failed',
        acknowledged_at: new Date().toISOString(),
        ack_payload: stored,
        error_message: payload.ok ? null : String(payload.message || 'La orden falló.').slice(0, 2000),
      }, epoch);
      if (!saved) appendLog('error', `No se pudo guardar el ACK durable para ${activeRemoteCommandId}.`);
    }
    if (epoch !== connectionEpoch || !realtimeChannel) return;
    try {
      const acknowledgement = { ...stored };
      if (typeof acknowledgement.message === 'string') acknowledgement.message = acknowledgement.message.slice(0, 500);
      await realtimeChannel.send({
        type: 'broadcast',
        event: 'ack',
        payload: {
          ...acknowledgement,
          controllerDeviceId: activeCommandControllerDeviceId || null,
          printerId: activeRemoteCommandTarget?.printerId || config.printerId,
          targetId: activeRemoteCommandTarget?.targetId || config.targetId || null,
          branchId: config.branchId || null,
          deviceId: config.deviceId,
          printerName: config.printerName,
          machineName: os.hostname(),
          appVersion: app.getVersion(),
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      appendLog('error', `Error enviando confirmación ack: ${error.message}`);
    }
  }

  async function publishCommandEvidence(epoch, rpc, payload) {
    if (epoch !== connectionEpoch || !supabaseClient || !isUuid(activeRemoteCommandId)) return false;
    try {
      const { data, error } = await supabaseClient.rpc(rpc, { p_command_id: activeRemoteCommandId, ...payload });
      if (error || data !== true) {
        appendLog('warn', `Respuesta rechazada para ${activeRemoteCommandId} (${error?.code || 'sin confirmación'}).`);
      }
      return epoch === connectionEpoch && !error && data === true;
    } catch {
      appendLog('warn', `No se pudo publicar la respuesta privada para ${activeRemoteCommandId}.`);
      return false;
    }
  }

  function publishCommandScreenshot(epoch, shot) {
    return publishCommandEvidence(epoch, 'publish_printer_screenshot', {
      p_data_url: shot.screenshotDataUrl,
      p_width: shot.width,
      p_height: shot.height,
      p_captured_at: shot.capturedAt,
    });
  }

  async function measureWin32Diagnostics(options) {
    const workerOk = await ensureWin32Worker(options);
    const samples = [];
    let diagRes = null;
    for (let i = 0; i < 3; i += 1) {
      const startedAt = Date.now();
      const result = await enqueueWin32Action(() => callWin32({ mode: 'diagnostics' }, 8000));
      if (result?.ok) {
        samples.push(Math.max(0, Date.now() - startedAt));
        diagRes = result;
      }
    }
    const avgLatencyMs = samples.length
      ? Math.round(samples.reduce((sum, sample) => sum + sample, 0) / samples.length)
      : null;
    return { workerOk, samples, diagRes, avgLatencyMs };
  }

  async function collectRemoteBridgeDiagnostics(remoteTarget) {
    const startedAt = Date.now();
    const calibrated = getCalibratedSummary();
    const telemetryRulesValid = validateTelemetryRules(config.telemetryRules).ok;
    const { workerOk, samples, diagRes, avgLatencyMs } = await measureWin32Diagnostics();
    const status = await enqueueWin32Action(() => callWin32({ ...remoteTarget, mode: 'status_rip' }, 8000));
    return {
      version: 1,
      measuredAt: new Date().toISOString(),
      durationMs: Math.max(0, Date.now() - startedAt),
      workerActive: Boolean(workerOk && workerReady),
      workerSamplesMs: samples,
      workerAvgLatencyMs: avgLatencyMs,
      bridgeElevated: Boolean(diagRes?.bridgeElevated ?? status?.bridgeElevated),
      targetElevated: Boolean(status?.isElevated),
      uipiBlocked: Boolean(status?.uipiBlocked),
      dpiAware: Boolean(diagRes?.dpiAware),
      multiMonitorNegativeOrigin: Boolean(diagRes?.multiMonitorNegativeOrigin),
      targetFound: Boolean(status?.found),
      playCalibrated: calibrated.play,
      pauseResumeCalibrated: calibrated.pause_resume,
      cancelCalibrated: calibrated.cancel,
      telemetryRulesValid,
      supabaseState,
      bridgeVersion: app.getVersion(),
      realtimeSubscribed: realtimeChannel?.state === 'joined',
    };
  }

  function buildRemoteInspection(result) {
    const capturedAt = Date.parse(result.capturedAt);
    const coordinate = (value) => Math.min(32768, Math.max(-32768, Math.round(Number(value) || 0)));
    const dimension = (value) => Math.max(0, coordinate(value));
    const controls = (Array.isArray(result.controls) ? result.controls : []).slice(0, 120).map((control) => {
      const label = String(control.text || '').replace(/&/g, '').trim().replace(/:$/, '').trim().toLowerCase();
      const className = String(control.className || '').trim();
      return {
        className: /^[A-Za-z0-9_.+# -]{0,80}$/.test(className) ? className : '',
        controlId: Math.min(2147483647, Math.max(-2147483648, Math.round(Number(control.controlId) || 0))),
        relX: coordinate(control.relX),
        relY: coordinate(control.relY),
        width: dimension(control.width),
        height: dimension(control.height),
        visible: control.visible === true,
        label: RIP_CONTROL_LABELS.has(label) ? label : '',
      };
    });
    return {
      version: 1,
      capturedAt: Number.isFinite(capturedAt) ? new Date(capturedAt).toISOString() : new Date().toISOString(),
      width: dimension(result.window?.clientWidth),
      height: dimension(result.window?.clientHeight),
      controls,
    };
  }

  function recordCommandId(id) {
    if (!id) {
      return true;
    }
    if (processedCommandIds.has(id)) {
      return false;
    }
    processedCommandIds.add(id);
    if (processedCommandIds.size > MAX_PROCESSED_COMMANDS) {
      const oldest = processedCommandIds.values().next().value;
      if (oldest !== undefined) {
        processedCommandIds.delete(oldest);
      }
    }
    return true;
  }

  function executePointClickRaw(point) {
    const anchorToUse = config.clickAnchor || point.anchor || 'offset';
    return callWin32(
      {
        mode: 'click',
        relX: point.relX,
        relY: point.relY,
        offsetX: point.offsetX !== null && point.offsetX !== undefined ? point.offsetX : -1,
        offsetY: point.offsetY !== null && point.offsetY !== undefined ? point.offsetY : -1,
        anchor: anchorToUse,
        waitMs: 9000,
        restoreCursor: true,
      },
      22000
    );
  }

  async function executePointClick(point) {
    return enqueueWin32Action(() => executePointClickRaw(point));
  }

  function handleIncomingCommand(envelope, epoch) {
    const queued = commandQueue.then(() => processDurableCommandNotification(envelope, epoch));
    commandQueue = queued.catch((error) => {
      appendLog('error', `Error procesando comando remoto: ${error.message}`);
    });
    return commandQueue;
  }

  async function handleIncomingCommandSerial(envelope, epoch) {
    if (epoch !== connectionEpoch) {
      return;
    }

    const commandStartedAt = Date.now();
    let command =
      envelope && envelope.payload && typeof envelope.payload === 'object' ? envelope.payload : envelope;

    if (!command || typeof command !== 'object') {
      return;
    }

    // Every command must name this printer, branch, and bridge. A branch room may
    // contain several bridges; empty or broadcast targets are deliberately ignored.
    const targetPrinterId = command.targetPrinterId ? String(command.targetPrinterId).trim() : '';
    const commandTargetId = String(command.targetId || '').trim();
    const targetBranchId = String(command.branchId || '').trim();
    const targetDeviceId = String(command.deviceId || command.targetDeviceId || '').trim();
    if (!targetPrinterId || targetPrinterId === 'ALL' || targetPrinterId !== config.printerId) {
      if (targetPrinterId === 'ALL') appendLog('warn', 'Comando broadcast ALL rechazado por seguridad.');
      return;
    }
    if (!commandTargetId || commandTargetId !== config.targetId || !targetBranchId || targetBranchId !== config.branchId || !targetDeviceId || targetDeviceId !== config.deviceId) {
      return;
    }

    const commandId = command.id ? String(command.id) : '';
    if (commandId && !recordCommandId(commandId)) {
      return;
    }

    const requestedProfileId = String(command.programProfileId || '').trim();
    if (requestedProfileId) {
      const requestedProfile = config.programProfiles.find((profile) => profile.id === requestedProfileId);
      if (!requestedProfile) {
        await sendAck(epoch, {
          id: command.id || undefined,
          commandId: command.id || undefined,
          action: 'select_program_profile',
          ok: false,
          message: 'El perfil de programa solicitado no existe en este puente.',
        });
        return;
      }
      if (requestedProfile.id !== config.activeProgramProfileId) {
        persistConfig({ ...config, activeProgramProfileId: requestedProfile.id });
        await refreshAppStatus({ force: true });
      }
    }

    let action = String(command.action || command.command || '').trim().toLowerCase();
    if (action === 'trigger') {
      const requestedTrigger = String(command.triggerId || '').trim();
      const binding = (config.triggerBindings || []).find((item) => item.enabled && item.id === requestedTrigger);
      if (!binding) {
        await sendAck(epoch, {
          id: command.id || undefined,
          commandId: command.id || undefined,
          action: 'trigger',
          triggerId: requestedTrigger,
          ok: false,
          message: 'El trigger no existe o está desactivado en el perfil de programa activo.',
        });
        return;
      }
      if (binding.requiresConfirmation && command.confirmed !== true) {
        await sendAck(epoch, {
          id: command.id || undefined,
          commandId: command.id || undefined,
          action: 'trigger',
          triggerId: requestedTrigger,
          ok: false,
          message: 'Este trigger requiere confirmación explícita desde el dispositivo de control.',
        });
        return;
      }
      command = { ...command };
      if (binding.type === 'action') {
        action = binding.target;
      } else if (binding.type === 'macro') {
        action = 'custom_macro';
        command.macroId = binding.target;
      } else if (binding.type === 'sequence') {
        action = 'run_sequence';
        command.sequenceId = binding.target;
      }
      appendLog('info', `Trigger "${binding.label}" (${binding.triggerKey}) resuelto a ${binding.type}:${binding.target}.`);
    }
    const operatorName = String(
      command.operatorName || command.operator || command.requestedBy || command.source || 'Remoto'
    )
      .trim()
      .slice(0, 40);
    const sourceLabel = String(command.source || command.requestedBy || 'remoto').trim().slice(0, 30);
    const remoteTarget = getTargetProfileParams();
    if (!remoteTarget.processName) {
      const preset = RIP_PRESETS.find((item) => item.id === config.ripPresetId);
      remoteTarget.processName = path.win32.parse(remoteTarget.exePath).name || preset?.targetProfile?.processName || '';
    }
    const privateEvidence = command.source === 'web';
    appendLog('info', `Comando recibido (${operatorName} · ${sourceLabel}): "${action || 'desconocido'}"`);

    if (!['ping', 'capture_screenshot', 'bridge_diagnostics', 'inspect_app'].includes(action) && config.soundOnCommand) {
      try {
        shell.beep();
      } catch {
        // Ignore beep errors
      }
    }

    if (action === 'ping') {
      const currentStatus = await refreshAppStatus({ force: true });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action: 'ping',
        ok: true,
        appRunning: Boolean(currentStatus.found),
        letopRunning: Boolean(currentStatus.found),
        letopTitle: currentStatus.title || null,
        uipiBlocked: Boolean(currentStatus.uipiBlocked),
        calibrated: getCalibratedSummary(),
        customMacros: getPublicMacrosSummary(resolveActiveProgramProfile()),
        macroSequences: getPublicSequencesSummary(resolveActiveProgramProfile()),
        activeAlert: activeAlert ? structuredCloneSafe(activeAlert) : null,
        webcamUrl: config.webcamUrl || '',
        telemetry: buildFullTelemetryPayload(),
        message: currentStatus.found
          ? `Impresora "${config.printerName}" activa (${currentStatus.title}).`
          : `Impresora "${config.printerName}" en línea. Programa objetivo no detectado.`,
      });
      return;
    }

    if (action === 'capture_screenshot') {
      const res = await enqueueWin32Action(() => capturePrinterScreenshot(remoteTarget));
      const ok = Boolean(res?.ok && await publishCommandScreenshot(epoch, res));
      const message = ok
        ? 'Captura de la ventana RIP disponible.'
        : (res?.ok ? 'No se pudo publicar la captura privada.' : String(res?.message || 'No se pudo capturar la ventana RIP.'));
      recordAudit({ operatorName, source: sourceLabel, action, label: 'Captura de la ventana RIP', ok, message });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok,
        screenshotAvailable: ok,
        message,
      });
      return;
    }

    if (action === 'bridge_diagnostics') {
      const diagnostics = await collectRemoteBridgeDiagnostics(remoteTarget);
      const ok = await publishCommandEvidence(epoch, 'publish_printer_diagnostics', { p_diagnostics: diagnostics });
      const message = ok ? 'Diagnóstico de controles disponible.' : 'No se pudo publicar el diagnóstico privado.';
      recordAudit({ operatorName, source: sourceLabel, action, label: 'Diagnóstico de controles', ok, message });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId,
        commandId,
        action,
        ok,
        diagnosticsAvailable: ok,
        message,
      });
      return;
    }

    if (action === 'hardware_audit') {
      const auditRes = await runHardwareAudit();
      if (!auditRes?.ok || !auditRes.audit) {
        const errMsg = String(auditRes?.message || 'No se pudo completar el diagnóstico de hardware.');
        recordAudit({
          operatorName,
          source: sourceLabel,
          action: 'hardware_audit',
          label: 'Diagnóstico de Hardware PC',
          ok: false,
          message: errMsg,
        });
        await sendAck(epoch, {
          processingMs: Math.max(0, Date.now() - commandStartedAt),
          id: commandId || undefined,
          commandId: commandId || undefined,
          action,
          ok: false,
          message: errMsg,
        });
        return;
      }

      const audit = auditRes.audit;
      const uploadRes = await uploadHardwareAuditToSupabase(audit);
      const finalMsg = uploadRes.ok
        ? `${audit.summary} (subido a Suite)`
        : `${audit.summary} (${uploadRes.message})`;

      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'hardware_audit',
        label: 'Diagnóstico de Hardware PC',
        ok: true,
        message: finalMsg,
      });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: true,
        message: finalMsg,
        overallScore: audit.overallScore,
        healthGrade: audit.healthGrade,
        needsUpgrade: audit.needsUpgrade,
        recommendationsCount: audit.recommendationsCount,
        usageRole: audit.usageRole,
        hardwareChanged: Boolean(uploadRes.ok ? uploadRes.hardwareChanged : audit.hardwareChanged),
        aiReviewPending: Boolean(uploadRes.ok ? uploadRes.aiReviewPending : false),
      });
      return;
    }

    if (action === 'reconnect_cloud_shares') {
      const mountRes = await autoMountCloudShares({ includeManual: true });
      await syncFleetDeviceTelemetry(epoch).catch(() => {});
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'reconnect_cloud_shares',
        label: 'Reconectar discos de red (W: / nube)',
        ok: Boolean(mountRes?.ok),
        message: mountRes?.message || 'Reconexión de discos ejecutada.',
      });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: Boolean(mountRes?.ok),
        message: mountRes?.message || 'Reconexión de discos ejecutada.',
        mounted: Number(mountRes?.mounted || 0),
        skipped: Number(mountRes?.skipped || 0),
        failed: Number(mountRes?.failed || 0),
      });
      return;
    }

    if (action === 'list_w_files') {
      const requestedDir = typeof command.dirPath === 'string' && command.dirPath.trim() ? command.dirPath.trim() : 'W:\\';
      const scanRes = listRecentShareFiles(requestedDir, Number(command.limit || 30));
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'list_w_files',
        label: 'Explorar archivos recientes en W:',
        ok: Boolean(scanRes?.ok),
        message: scanRes?.message || 'Listado completado.',
      });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: Boolean(scanRes?.ok),
        message: scanRes?.message || 'Listado completado.',
        dirPath: scanRes?.dirPath || requestedDir,
        files: Array.isArray(scanRes?.files) ? scanRes.files : [],
      });
      return;
    }

    if (action === 'trigger_update') {
      const updRes = await triggerUpdateCheck(true);
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'trigger_update',
        label: 'Buscar e instalar actualización',
        ok: Boolean(updRes?.ok),
        message: updRes?.message || 'Búsqueda de actualización iniciada.',
      });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: Boolean(updRes?.ok),
        message: updRes?.message || 'Actualización comprobada; si hay nueva versión se instalará en segundo plano.',
      });
      return;
    }

    if (action === 'one_click_setup') {
      const setupRes = await runOneClickSetupForStation({
        forceMigrate: Boolean(command.forceMigrate),
        includeRustDesk: command.includeRustDesk !== false,
      });
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'one_click_setup',
        label: 'Configurar PC en 1 Clic (Tailscale/SMB/RustDesk)',
        ok: Boolean(setupRes?.ok),
        message: setupRes?.message || 'Configuración 1-Clic ejecutada.',
      });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: Boolean(setupRes?.ok),
        message: setupRes?.message || 'Configuración 1-Clic ejecutada.',
        steps: Array.isArray(setupRes?.steps) ? setupRes.steps : [],
      });
      return;
    }

    if (action === 'configure_bridge') {
      const nextPatch = {};
      if (typeof command.artQueueDirPath === 'string' && command.artQueueDirPath.trim()) {
        const safeDir = normalizeSafeFolderPath(command.artQueueDirPath);
        if (safeDir) nextPatch.artQueueDirPath = safeDir;
      }
      if (typeof command.artQueueWorkerEnabled === 'boolean') {
        nextPatch.artQueueWorkerEnabled = command.artQueueWorkerEnabled;
      }
      if (typeof command.deviceName === 'string' && command.deviceName.trim()) {
        nextPatch.deviceName = command.deviceName.trim().slice(0, 64);
      }
      if (typeof command.viewMode === 'string' && command.viewMode.trim()) {
        nextPatch.viewMode = command.viewMode.trim().slice(0, 32);
      }
      if (Object.keys(nextPatch).length) {
        persistConfig({ ...config, ...nextPatch });
        emitState();
        if (nextPatch.artQueueDirPath && artQueueService && typeof artQueueService.scanNow === 'function') {
          try {
            await artQueueService.scanNow({ reason: 'remote-configure' });
          } catch {}
        }
      }
      const cfgMsg = Object.keys(nextPatch).length
        ? `Configuración remota aplicada (${Object.keys(nextPatch).join(', ')}).`
        : 'Sin cambios de configuración válidos.';
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'configure_bridge',
        label: 'Configurar Visual Corp Control remotamente',
        ok: Object.keys(nextPatch).length > 0,
        message: cfgMsg,
      });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: Object.keys(nextPatch).length > 0,
        message: cfgMsg,
      });
      return;
    }

    if (action === 'pc_cleanup') {
      const includeRecycleBin = Boolean(command.includeRecycleBin);
      const cleanRes = await runSafeCleanup({ includeRecycleBin });
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'pc_cleanup',
        label: 'Limpieza Segura PC',
        ok: Boolean(cleanRes?.ok),
        message: cleanRes?.message || 'Limpieza finalizada.',
      });
      emitState();
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: Boolean(cleanRes?.ok),
        message: String(cleanRes?.message || 'No se pudo completar la limpieza.'),
        freedMb: Number(cleanRes?.freedMb || 0),
        filesDeleted: Number(cleanRes?.filesDeleted || 0),
        foldersCleaned: Number(cleanRes?.foldersCleaned || 0),
      });
      return;
    }

    if (action === 'pc_power') {
      const powerRes = await executePowerAction({
        mode: command.mode,
        delaySeconds: command.delaySeconds ?? 30,
        force: Boolean(command.force),
        operatorName,
        source: sourceLabel,
      });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: Boolean(powerRes?.ok),
        message: String(powerRes?.message || 'Acción de energía finalizada.'),
      });
      return;
    }

    if (action === 'wake_lan') {
      const mac = String(command.mac || command.macAddress || '').trim();
      const broadcastIp = String(command.broadcastIp || '255.255.255.255').trim() || '255.255.255.255';
      const port = command.port ?? 9;
      let wolRes;
      try {
        wolRes = await sendWakeOnLan(mac, broadcastIp, port);
        appendLog('success', wolRes.message);
      } catch (wolErr) {
        wolRes = { ok: false, message: `Error Wake-on-LAN: ${wolErr.message}` };
        appendLog('warn', wolRes.message);
      }
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'wake_lan',
        label: 'Wake-on-LAN',
        ok: Boolean(wolRes.ok),
        message: wolRes.message,
      });
      emitState();
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: Boolean(wolRes.ok),
        message: wolRes.message,
      });
      return;
    }

    if (action === 'run_sequence') {
      const sequenceId = String(command.sequenceId || command.targetId || '').trim();
      const seqResult = await executeSequenceById(sequenceId, { operatorName, source: sourceLabel, remoteTarget });
      const screenshotAvailable = Boolean(seqResult.screenshotDataUrl && privateEvidence && await publishCommandScreenshot(epoch, seqResult));
      if (seqResult.ok) {
        notifyRendererTts(`Secuencia ${seqResult.label} ejecutada por ${operatorName}`);
      }
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        sequenceId,
        ok: seqResult.ok,
        label: seqResult.label || '',
        completedSteps: seqResult.completedSteps || 0,
        totalSteps: seqResult.totalSteps || 0,
        uipiBlocked: Boolean(seqResult.uipiBlocked),
        screenshotAvailable,
        message: seqResult.message,
      });
      await publishPresence(epoch);
      return;
    }

    if (action === 'run_maintenance') {
      const runMacro = command.runMacro === undefined ? true : Boolean(command.runMacro);
      const maintRes = await executeMaintenanceCleaning({ runMacro, operatorName, source: sourceLabel });
      if (maintRes.ok) {
        notifyRendererTts(`Limpieza de cabezal registrada por ${operatorName}`);
      }
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: maintRes.ok,
        lastCleaningAt: maintRes.lastCleaningAt || null,
        uipiBlocked: Boolean(maintRes.uipiBlocked),
        message: maintRes.message,
      });
      await publishPresence(epoch);
      return;
    }

    if (action === 'dismiss_alert') {
      if (activeAlert?.id) {
        dismissedAlertIds.add(activeAlert.id);
      }
      const prevTitle = activeAlert?.title || 'alerta';
      activeAlert = null;
      const msg = `Alerta "${prevTitle}" descartada.`;
      appendLog('info', msg);
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'dismiss_alert',
        label: 'Descartar alerta',
        ok: true,
        message: msg,
      });
      emitState();
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: true,
        message: msg,
      });
      await publishPresence(epoch);
      return;
    }

    if (action === 'rename_printer') {
      const nextName = String(command.printerName || command.name || '').trim().slice(0, 50);
      if (!nextName) {
        await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
          id: commandId || undefined,
          commandId: commandId || undefined,
          action,
          ok: false,
          message: 'El nuevo nombre de impresora no puede estar vacío.',
        });
        return;
      }
      persistConfig({ ...config, printerName: nextName });
      appendLog('success', `Nombre de impresora actualizado remotamente a "${nextName}".`);
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: true,
        message: `Impresora renombrada a "${nextName}".`,
      });
      await publishPresence(epoch);
      return;
    }

    if (action === 'focus_app') {
      const res = await enqueueWin32Action(() => callWin32({ mode: 'focus' }, 10000));
      const ok = Boolean(res?.ok);
      const message = String(res?.message || (ok ? 'Ventana enfocada.' : 'No se pudo enfocar la ventana.'));
      lastAction = { action, ok, message, at: new Date().toISOString() };
      appendLog(ok ? 'success' : 'warn', `Acción "focus_app": ${message}`);
      emitState();
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok,
        message,
      });
      await publishPresence(epoch);
      return;
    }

    if (action === 'inspect_app') {
      const res = await enqueueWin32Action(() => callWin32({ ...remoteTarget, mode: 'inspect_rip' }, 15000));
      const inspection = res?.ok ? buildRemoteInspection(res) : null;
      const ok = Boolean(inspection && await publishCommandEvidence(epoch, 'publish_printer_inspection', { p_inspection: inspection }));
      const message = ok
        ? 'Inspección de la ventana RIP disponible.'
        : (inspection ? 'No se pudo publicar la inspección privada.' : 'No se pudo inspeccionar la ventana del RIP configurado.');
      appendLog(ok ? 'info' : 'warn', `Acción "inspect_app": ${message}`);
      recordAudit({ operatorName, source: sourceLabel, action, label: 'Inspección de la ventana RIP', ok, message });
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok,
        message,
        inspectionAvailable: ok,
      });
      return;
    }

    if (action === 'custom_macro') {
      const macroId = String(command.macroId || '').trim();
      const macroRes = await executeMacroById(macroId, { operatorName, source: sourceLabel, remoteTarget });
      const screenshotAvailable = Boolean(macroRes.screenshotDataUrl && privateEvidence && await publishCommandScreenshot(epoch, macroRes));
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        macroId,
        ok: Boolean(macroRes.ok),
        uipiBlocked: Boolean(macroRes.uipiBlocked),
        screenshotAvailable,
        ...(macroRes.freedMb !== undefined
          ? {
              freedMb: macroRes.freedMb,
              filesDeleted: macroRes.filesDeleted || 0,
              foldersCleaned: macroRes.foldersCleaned || 0,
            }
          : {}),
        ...(macroRes.overallScore !== undefined
          ? {
              overallScore: macroRes.overallScore,
              healthGrade: macroRes.healthGrade,
              needsUpgrade: macroRes.needsUpgrade,
              recommendationsCount: macroRes.recommendationsCount,
            }
          : {}),
        message: macroRes.message,
      });
      if (macroRes.found) {
        await publishPresence(epoch);
      }
      return;
    }

    if (!VALID_BUTTON_KEYS.has(action)) {
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: false,
        message: `Comando no reconocido: "${action}".`,
      });
      return;
    }

    const point = config.points?.[action];
    if (!point || !Number.isFinite(point.relX) || !Number.isFinite(point.relY)) {
      const msg = `Botón no calibrado en "${config.printerName}". Abre ${APP_DISPLAY_NAME} y calibra este botón.`;
      lastAction = { action, ok: false, message: msg, at: new Date().toISOString() };
      appendLog('warn', `Comando "${action}" rechazado: ${msg}`);
      emitState();
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: false,
        message: msg,
      });
      await publishPresence(epoch);
      return;
    }

    const result = await executePointClick(point);
    const ok = Boolean(result?.ok);
    const message = String(result?.message || (ok ? 'Clic ejecutado.' : 'No se pudo ejecutar el clic.'));
    lastAction = { action, ok, message, at: new Date().toISOString() };

    if (ok) {
      sessionClicks += 1;
      if (action === 'play') {
        ensureDailyMetricsReset();
        config.metrics.lastPrintAt = new Date().toISOString();
        persistConfig(config, { silent: true });
      }
      const spokenAction =
        action === 'play' ? 'Iniciar impresión' : action === 'pause_resume' ? 'Pausa o continuar' : 'Cancelar impresión';
      notifyRendererTts(`${spokenAction}, solicitado por ${operatorName}`);
    }

    if (result?.uipiBlocked) {
      appStatus.uipiBlocked = true;
      appStatus.isElevated = true;
    }

    if (ok && result?.title) {
      appStatus = {
        ...appStatus,
        found: true,
        minimized: false,
        title: result.title,
        checkedAt: new Date().toISOString(),
      };
    } else {
      await refreshAppStatus({ force: true });
    }

    const actionDisplay =
      action === 'play' ? 'Play / Print' : action === 'pause_resume' ? 'Pausa / Continuar' : 'Cancelar';
    recordAudit({
      operatorName,
      source: sourceLabel,
      action,
      label: actionDisplay,
      ok,
      message,
    });
    appendLog(ok ? 'success' : 'error', `Acción "${action}": ${message}`);
    emitState();

    await sendAck(epoch, {
      processingMs: Math.max(0, Date.now() - commandStartedAt),
      id: commandId || undefined,
      commandId: commandId || undefined,
      action,
      ok,
      uipiBlocked: Boolean(result?.uipiBlocked),
      message,
      title: result?.title || null,
      targetX: result?.targetX ?? null,
      targetY: result?.targetY ?? null,
    });
    await publishPresence(epoch);
  }

  async function sweepQueuedDurableCommands(epoch = connectionEpoch) {
    if (epoch !== connectionEpoch || !supabaseClient || !hasPairingConfig()) {
      return 0;
    }
    try {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabaseClient
        .from('printer_remote_commands')
        .select('id')
        .eq('organization_id', config.organizationId)
        .eq('branch_id', config.branchId)
        .eq('device_id', config.deviceId)
        .eq('status', 'queued')
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: true })
        .limit(5);
      if (error || epoch !== connectionEpoch || !Array.isArray(data) || !data.length) {
        return 0;
      }
      let recovered = 0;
      for (const row of data) {
        const id = String(row?.id || '').trim();
        if (!isUuid(id) || processedCommandIds.has(id)) continue;
        recovered += 1;
        handleIncomingCommand({ payload: { commandId: id } }, epoch);
      }
      if (recovered > 0) {
        appendLog('info', `Recuperadas ${recovered} orden(es) en cola tras reconexión.`);
      }
      return recovered;
    } catch {
      return 0;
    }
  }

  function schedulePresenceLoop(epoch) {
    if (presenceTimer) {
      clearTimeout(presenceTimer);
      presenceTimer = null;
    }
    if (isQuitting || epoch !== connectionEpoch || !realtimeChannel) {
      return;
    }
    presenceTimer = setTimeout(async () => {
      presenceTimer = null;
      if (isQuitting || epoch !== connectionEpoch || !realtimeChannel) {
        return;
      }
      try {
        const now = Date.now();
        if (lastSuccessfulHeartbeatAt > 0 && isHeartbeatStale(lastSuccessfulHeartbeatAt, now, 180000)) {
          appendLog('warn', 'Watchdog de conexión: más de 3 minutos sin heartbeat exitoso; forzando reconexión.');
          scheduleReconnect('stale-heartbeat-loop');
          return;
        }
        if (now - lastTargetResolutionAt >= 30000) {
          lastTargetResolutionAt = now;
          await resolveBridgeTargets(epoch);
          await sweepQueuedDurableCommands(epoch);
        }
        for (const target of getAssignedPrinterTargets()) {
          const lastSynced = targetProfilesSyncedAt.get(target.targetId) || 0;
          if (now - lastSynced >= 120000) {
            const synced = await syncRemoteProfilesAndTriggers(epoch, target);
            if (synced) targetProfilesSyncedAt.set(target.targetId, Date.now());
          }
        }
        await publishPresence(epoch);
      } finally {
        schedulePresenceLoop(epoch);
      }
    }, PRESENCE_INTERVAL_MS);
  }

  async function teardownSupabase() {
    connectionEpoch += 1;
    lastPresenceHash = '';
    lastPresenceSentAt = 0;
    lastTargetResolutionAt = 0;
    targetProfilesSyncedAt.clear();
    if (presenceTimer) {
      clearTimeout(presenceTimer);
      presenceTimer = null;
    }
    if (deviceHeartbeatTimer) {
      clearTimeout(deviceHeartbeatTimer);
      deviceHeartbeatTimer = null;
    }
    if (packagePollTimer) {
      clearTimeout(packagePollTimer);
      packagePollTimer = null;
    }
    if (remoteScriptPollTimer) {
      clearTimeout(remoteScriptPollTimer);
      remoteScriptPollTimer = null;
    }
    if (fleetMessagePollTimer) {
      clearTimeout(fleetMessagePollTimer);
      fleetMessagePollTimer = null;
    }
    if (printTicketPollTimer) {
      clearTimeout(printTicketPollTimer);
      printTicketPollTimer = null;
    }
    fleetMessagesSeeded = false;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    const channelToClose = realtimeChannel;
    const artChannelToClose = artQueueRealtimeChannel;
    const clientToClose = supabaseClient;
    realtimeChannel = null;
    artQueueRealtimeChannel = null;
    if (artQueueRealtimeTimer) {
      clearTimeout(artQueueRealtimeTimer);
      artQueueRealtimeTimer = null;
    }
    supabaseClient = null;

    if (artChannelToClose && clientToClose) {
      try {
        await clientToClose.removeChannel(artChannelToClose);
      } catch {
        // Ignore cleanup errors
      }
    }

    if (channelToClose && clientToClose) {
      try {
        await channelToClose.untrack();
      } catch {
        // Ignore cleanup errors
      }
      try {
        await clientToClose.removeChannel(channelToClose);
      } catch {
        // Ignore cleanup errors
      }
    }

    if (clientToClose?.auth) {
      try {
        if (typeof clientToClose.auth.dispose === 'function') {
          await clientToClose.auth.dispose();
        } else if (typeof clientToClose.auth.stopAutoRefresh === 'function') {
          await clientToClose.auth.stopAutoRefresh();
        }
      } catch {
        // Auth cleanup is best effort; the next connection still uses one fresh client.
      }
    }
  }

  async function resolveBridgeTargets(epoch) {
    if (epoch !== connectionEpoch || !supabaseClient) return [];
    const { data, error } = await supabaseClient
      .from('printer_control_targets')
      .select('id,organization_id,branch_id,printer_asset_id,bridge_device_id,active')
      .eq('organization_id', config.organizationId)
      .eq('branch_id', config.branchId)
      .eq('bridge_device_id', config.deviceId)
      .eq('active', true);
    if (epoch !== connectionEpoch) return [];
    if (error) {
      appendLog('warn', `No se pudieron resolver las impresoras asignadas (${error.message}); conservando asignación local previa.`);
      if (isAuthFailureError(error)) {
        scheduleReconnect('targets-auth-error');
      }
      return getAssignedPrinterTargets();
    }

    const rows = (Array.isArray(data) ? data : []).filter((row) =>
      isUuid(row?.id) && isUuid(row?.printer_asset_id) &&
      row.organization_id === config.organizationId && row.branch_id === config.branchId &&
      row.bridge_device_id === config.deviceId && row.active === true
    );
    const assetIds = [...new Set(rows.map((row) => row.printer_asset_id))];
    let assetRows = [];
    if (assetIds.length) {
      const assets = await supabaseClient
        .from('equipment_assets')
        .select('id,name,asset_code')
        .in('id', assetIds);
      if (epoch !== connectionEpoch) return [];
      if (assets.error) {
        appendLog('warn', `No se pudieron leer los nombres de las impresoras asignadas: ${assets.error.message}.`);
      } else {
        assetRows = Array.isArray(assets.data) ? assets.data : [];
      }
    }
    const assetsById = new Map(assetRows.map((asset) => [asset.id, asset]));
    const existing = Array.isArray(config.printerTargets) ? config.printerTargets : [];
    const resolved = rows.map((row) => {
      const prior = existing.find((target) => target.targetId === row.id) ||
        existing.find((target) => !target.targetId && target.printerId === row.printer_asset_id) || null;
      const asset = assetsById.get(row.printer_asset_id) || {};
      const profileList = prior?.programProfiles?.length
        ? prior.programProfiles
        : row.printer_asset_id === config.printerId
          ? config.programProfiles
          : retainLocalProgramProfiles([]);
      const activeProgramProfileId = profileList.some((profile) => profile.id === prior?.activeProgramProfileId)
        ? prior.activeProgramProfileId
        : profileList[0]?.id;
      const displayName = String(asset.name || asset.asset_code || prior?.printerName || '').trim() ||
        (row.printer_asset_id === config.printerId ? config.printerName : `Impresora ${row.printer_asset_id.slice(0, 8)}`);
      return {
        ...(prior || {}),
        targetId: row.id,
        printerId: row.printer_asset_id,
        printerName: displayName,
        assetCode: String(asset.asset_code || prior?.assetCode || '').trim(),
        assigned: true,
        activeProgramProfileId,
        programProfiles: profileList,
        metrics: prior?.metrics && typeof prior.metrics === 'object'
          ? prior.metrics
          : row.printer_asset_id === config.printerId
            ? structuredCloneSafe(config.metrics)
            : null,
      };
    });
    const resolvedKeys = new Set(resolved.map(getPrinterTargetKey));
    const resolvedPrinterIds = new Set(resolved.map((target) => target.printerId));
    const retained = existing
      .filter((target) => !resolvedKeys.has(getPrinterTargetKey(target)) && !(
        !target.targetId && resolvedPrinterIds.has(target.printerId)
      ))
      .map((target) => ({ ...target, assigned: false }));
    const printerTargets = [...resolved, ...retained];
    const currentTarget = printerTargets.find((target) =>
      target.targetId === config.targetId || getPrinterTargetKey(target) === config.activePrinterTargetId
    );
    const firstAssigned = resolved[0] || null;
    const selectedTarget = currentTarget?.assigned ? currentTarget : (firstAssigned || currentTarget || printerTargets[0] || null);
    const prevSig = JSON.stringify({
      targetId: config.targetId,
      activePrinterTargetId: config.activePrinterTargetId,
      printerName: config.printerName,
      assetCode: config.assetCode || '',
      printerTargets: config.printerTargets,
    });
    let next = { ...config, printerTargets };
    if (selectedTarget) next = configForPrinterTarget(next, selectedTarget);
    config = normalizeConfig(next);
    const nextSig = JSON.stringify({
      targetId: config.targetId,
      activePrinterTargetId: config.activePrinterTargetId,
      printerName: config.printerName,
      assetCode: config.assetCode || '',
      printerTargets: config.printerTargets,
    });
    if (nextSig !== prevSig) {
      persistConfig(config, { silent: true });
      if (resolved.length) {
        appendLog('success', `Resueltas ${resolved.length} impresoras asignadas a este puente.`);
      } else {
        appendLog('warn', 'Este puente no tiene impresoras activas asignadas en la sucursal.');
      }
    }
    return resolved;
  }

  function mapRemoteTriggerRows(rows, profileId, targetId) {
    const typeMap = {
      play: ['action', 'play'],
      pause_resume: ['action', 'pause_resume'],
      cancel: ['action', 'cancel'],
      macro: ['macro', ''],
      sequence: ['sequence', ''],
    };
    const bindings = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      if (
        !isUuid(row?.id) || row.organization_id !== config.organizationId || row.branch_id !== config.branchId ||
        row.target_id !== targetId || String(row.program_profile_id || '') !== profileId
      ) continue;
      const mapped = typeMap[String(row.action_type || '').toLowerCase()];
      if (!mapped) continue;
      const payload = row.action_payload && typeof row.action_payload === 'object' && !Array.isArray(row.action_payload)
        ? row.action_payload
        : {};
      const target = mapped[1] || String(payload.target || '').trim();
      const clean = sanitizeTriggerBinding({
        id: row.id,
        label: payload.label || row.trigger_key,
        triggerKey: row.trigger_key,
        type: mapped[0],
        target,
        enabled: row.enabled === true,
        requiresConfirmation: row.requires_confirmation,
      });
      if (clean) bindings.push(clean);
    }
    return bindings;
  }

  function retainLocalProgramProfiles(profiles = config.programProfiles) {
    const local = (Array.isArray(profiles) ? profiles : []).filter((profile) => !profile.remoteManaged);
    if (local.length) return local;
    return [sanitizeProgramProfile({
      id: 'legacy-default',
      label: 'Perfil local',
      ripPresetId: 'custom',
      targetProfile: { processName: '', className: '', windowMatch: '', exePath: '' },
      points: {},
      extraPoints: {},
      customMacros: [],
      macroSequences: [],
      triggerBindings: [],
    })];
  }

  async function syncRemoteProfilesAndTriggers(epoch, printerTarget = getPrinterTarget(config.activePrinterTargetId)) {
    if (epoch !== connectionEpoch || !supabaseClient || !printerTarget || !isUuid(printerTarget.targetId)) return false;
    const targetId = printerTarget.targetId;
    const profileColumns = [
      'id', 'organization_id', 'branch_id', 'target_id', 'profile_key', 'display_name',
      'program_key', 'target_process_name', 'target_window_title', 'target_executable_path', 'settings', 'active',
    ].join(',');
    const triggerColumns = [
      'id', 'organization_id', 'branch_id', 'target_id', 'program_profile_id', 'trigger_key',
      'action_type', 'action_payload', 'enabled', 'requires_confirmation',
    ].join(',');
    const [profileResult, triggerResult] = await Promise.all([
      supabaseClient
        .from('printer_program_profiles')
        .select(profileColumns)
        .eq('organization_id', config.organizationId)
        .eq('branch_id', config.branchId)
        .eq('target_id', targetId)
        .eq('active', true)
        .order('created_at', { ascending: true }),
      supabaseClient
        .from('printer_trigger_bindings')
        .select(triggerColumns)
        .eq('organization_id', config.organizationId)
        .eq('branch_id', config.branchId)
        .eq('target_id', targetId),
    ]);
    if (epoch !== connectionEpoch) return false;
    if (profileResult.error || triggerResult.error) {
      appendLog('warn', `No se pudieron sincronizar perfiles y triggers: ${profileResult.error?.message || triggerResult.error?.message || 'error de lectura'}.`);
      return false;
    }

    const existingProfiles = Array.isArray(printerTarget.programProfiles) ? printerTarget.programProfiles : [];
    const remoteRows = (Array.isArray(profileResult.data) ? profileResult.data : []).filter((row) =>
      isUuid(row?.id) && row.organization_id === config.organizationId && row.branch_id === config.branchId &&
      row.target_id === targetId && row.active === true
    );
    if (!remoteRows.length) {
      const localProfiles = retainLocalProgramProfiles(existingProfiles);
      const activeProgramProfileId = localProfiles.some((profile) => profile.id === printerTarget.activeProgramProfileId)
        ? printerTarget.activeProgramProfileId
        : localProfiles[0].id;
      const changed =
        printerTarget.activeProgramProfileId !== activeProgramProfileId ||
        JSON.stringify(existingProfiles) !== JSON.stringify(localProfiles);
      if (changed) {
        savePrinterTarget({ ...printerTarget, programProfiles: localProfiles, activeProgramProfileId });
        appendLog('info', `La impresora ${printerTarget.printerName} no tiene perfiles remotos activos; se conserva su configuración local.`);
      }
      return true;
    }

    const triggers = (Array.isArray(triggerResult.data) ? triggerResult.data : []).filter((row) =>
      isUuid(row?.id) && row.organization_id === config.organizationId && row.branch_id === config.branchId &&
      row.target_id === targetId
    );
    const remoteProfiles = remoteRows.map((row) => {
      const id = String(row.id || '').trim();
      const existing = existingProfiles.find((profile) => profile.id === id);
      const settings = row.settings && typeof row.settings === 'object' && !Array.isArray(row.settings)
        ? row.settings
        : {};
      const own = (key) => Object.prototype.hasOwnProperty.call(settings, key);
      const settingsTarget = settings.targetProfile && typeof settings.targetProfile === 'object'
        ? settings.targetProfile
        : {};
      const rowValue = (rowKey, settingsKey, existingValue = '') => {
        if (row[rowKey] !== null && row[rowKey] !== undefined) return row[rowKey];
        if (settingsTarget[settingsKey] !== null && settingsTarget[settingsKey] !== undefined) return settingsTarget[settingsKey];
        return existingValue;
      };
      const rawPoints = own('points') && settings.points && typeof settings.points === 'object'
        ? { ...(existing?.points || {}), ...settings.points }
        : (existing?.points || {});
      const extraPointSettings = own('extraPoints') && settings.extraPoints && typeof settings.extraPoints === 'object'
        ? { ...(existing?.extraPoints || {}), ...settings.extraPoints }
        : Object.fromEntries(Object.entries(rawPoints).filter(([key]) => !VALID_BUTTON_KEYS.has(key)));
      const presetKey = String(settings.ripPresetId || row.program_key || existing?.ripPresetId || 'custom');
      const rawProfile = {
        id,
        label: row.display_name || row.profile_key || existing?.label || 'Programa',
        remoteManaged: true,
        ripPresetId: presetKey,
        targetProfile: {
          processName: rowValue('target_process_name', 'processName', existing?.targetProfile?.processName),
          windowMatch: rowValue('target_window_title', 'windowMatch', existing?.targetProfile?.windowMatch),
          exePath: rowValue('target_executable_path', 'exePath', existing?.targetProfile?.exePath),
          className: settingsTarget.className ?? existing?.targetProfile?.className ?? '',
        },
        clickAnchor: own('clickAnchor') ? settings.clickAnchor : existing?.clickAnchor,
        points: rawPoints,
        extraPoints: extraPointSettings,
        customMacros: own('customMacros') && Array.isArray(settings.customMacros)
          ? settings.customMacros
          : (existing?.customMacros || []),
        macroSequences: own('macroSequences') && Array.isArray(settings.macroSequences)
          ? settings.macroSequences
          : (existing?.macroSequences || []),
        triggerBindings: mapRemoteTriggerRows(triggers, id, targetId),
      };
      return sanitizeProgramProfile(rawProfile);
    }).filter((profile) => isUuid(profile.id));

    const remoteIds = new Set(remoteProfiles.map((profile) => profile.id));
    const localProfiles = existingProfiles.filter((profile) => !profile.remoteManaged && !remoteIds.has(profile.id));
    const programProfiles = [...remoteProfiles, ...localProfiles];
    const activeProgramProfileId = programProfiles.some((profile) => profile.id === printerTarget.activeProgramProfileId)
      ? printerTarget.activeProgramProfileId
      : (remoteProfiles[0]?.id || programProfiles[0]?.id || '');
    const changed =
      printerTarget.activeProgramProfileId !== activeProgramProfileId ||
      JSON.stringify(existingProfiles) !== JSON.stringify(programProfiles);
    if (changed) {
      savePrinterTarget({ ...printerTarget, programProfiles, activeProgramProfileId });
      appendLog('success', `Sincronizados ${remoteProfiles.length} perfiles y ${triggers.length} triggers para ${printerTarget.printerName}.`);
    }
    return true;
  }

  async function loadDurableCommand(commandId, epoch) {
    if (
      epoch !== connectionEpoch || !supabaseClient || !isUuid(commandId) ||
      !isUuid(config.organizationId) || !isUuid(config.branchId) || !isUuid(config.deviceId)
    ) return null;
    const columns = [
      'id', 'organization_id', 'branch_id', 'target_id', 'printer_asset_id', 'device_id',
      'controller_device_id', 'requested_by', 'program_profile_id', 'trigger_id', 'source', 'action_key',
      'payload', 'status', 'expires_at',
    ].join(',');
    const { data, error } = await supabaseClient
      .from('printer_remote_commands')
      .select(columns)
      .eq('id', commandId)
      .eq('organization_id', config.organizationId)
      .eq('branch_id', config.branchId)
      .eq('device_id', config.deviceId)
      .maybeSingle();
    if (epoch !== connectionEpoch) return null;
    if (error) {
      appendLog('warn', `No se pudo leer la orden durable ${commandId}: ${error.message}`);
      return null;
    }
    return data || null;
  }

  async function isPrinterTargetCurrentlyAssigned(targetId, printerId, epoch) {
    if (
      epoch !== connectionEpoch || !supabaseClient || !isUuid(targetId) || !isUuid(printerId) ||
      !isUuid(config.organizationId) || !isUuid(config.branchId) || !isUuid(config.deviceId)
    ) return false;
    const { data, error } = await supabaseClient
      .from('printer_control_targets')
      .select('id,organization_id,branch_id,printer_asset_id,bridge_device_id,active')
      .eq('id', targetId)
      .eq('organization_id', config.organizationId)
      .eq('branch_id', config.branchId)
      .eq('printer_asset_id', printerId)
      .eq('bridge_device_id', config.deviceId)
      .eq('active', true)
      .maybeSingle();
    if (epoch !== connectionEpoch) return false;
    if (error) {
      appendLog('warn', `No se pudo verificar la asignación actual del target ${targetId}: ${error.message}`);
      return false;
    }
    return Boolean(
      data?.id === targetId && data.organization_id === config.organizationId &&
      data.branch_id === config.branchId && data.printer_asset_id === printerId &&
      data.bridge_device_id === config.deviceId && data.active === true
    );
  }

  async function transitionDurableCommand(commandId, fromStatuses, patch, epoch, printerTarget = activeRemoteCommandTarget) {
    const target = printerTarget || getPrinterTarget(config.activePrinterTargetId);
    if (
      epoch !== connectionEpoch || !supabaseClient || !isUuid(commandId) ||
      !isUuid(config.organizationId) || !isUuid(config.branchId) || !isUuid(config.deviceId) ||
      !isUuid(target?.targetId) || !isUuid(target?.printerId)
    ) return false;
    const { data, error } = await supabaseClient
      .from('printer_remote_commands')
      .update(patch)
      .eq('id', commandId)
      .eq('organization_id', config.organizationId)
      .eq('branch_id', config.branchId)
      .eq('target_id', target.targetId)
      .eq('printer_asset_id', target.printerId)
      .eq('device_id', config.deviceId)
      .in('status', Array.isArray(fromStatuses) ? fromStatuses : [fromStatuses])
      .select('id,status')
      .maybeSingle();
    if (error) {
      appendLog('error', `No se pudo actualizar la orden durable ${commandId}: ${error.message}`);
      return false;
    }
    return Boolean(data?.id);
  }

  function sanitizeDurableCommandPayload(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const clean = {};
    if (typeof raw.operatorName === 'string') clean.operatorName = raw.operatorName.trim().slice(0, 40);
    if (typeof raw.printerName === 'string') clean.printerName = raw.printerName.trim().slice(0, 50);
    if (typeof raw.macroId === 'string') clean.macroId = raw.macroId.trim().slice(0, 100);
    if (typeof raw.sequenceId === 'string') clean.sequenceId = raw.sequenceId.trim().slice(0, 100);
    if (typeof raw.runMacro === 'boolean') clean.runMacro = raw.runMacro;
    if (typeof raw.confirmed === 'boolean') clean.confirmed = raw.confirmed;
    return clean;
  }

  async function processDurableCommandNotification(notification, epoch) {
    const body = notification && notification.payload && typeof notification.payload === 'object'
      ? notification.payload
      : notification;
    const commandId = String(body?.id || body?.commandId || notification?.id || notification?.commandId || '').trim();
    if (!isUuid(commandId)) {
      appendLog('warn', 'Aviso Realtime rechazado: no contiene un ID durable válido.');
      return;
    }

    const row = await loadDurableCommand(commandId, epoch);
    if (!row) return;
    if (row.status !== 'queued') {
      appendLog('info', `Orden durable ${commandId} omitida; su estado actual es ${row.status}.`);
      return;
    }

    if (!await isPrinterTargetCurrentlyAssigned(row.target_id, row.printer_asset_id, epoch)) {
      appendLog('warn', `Orden durable ${commandId} ignorada: la asignación actual del target ya no está disponible.`);
      return;
    }
    let printerTarget = getAssignedPrinterTargets().find((target) =>
      target.targetId === row.target_id && target.printerId === row.printer_asset_id
    );
    if (!printerTarget) {
      await resolveBridgeTargets(epoch);
      printerTarget = getAssignedPrinterTargets().find((target) =>
        target.targetId === row.target_id && target.printerId === row.printer_asset_id
      );
    }
    const identityValid =
      row.organization_id === config.organizationId && row.branch_id === config.branchId &&
      row.device_id === config.deviceId && Boolean(printerTarget);
    if (!identityValid) {
      appendLog('warn', `Orden durable ${commandId} ignorada: target, impresora, sucursal o puente no asignado a este equipo.`);
      return;
    }
    if (!await syncRemoteProfilesAndTriggers(epoch, printerTarget)) {
      appendLog('warn', `Orden durable ${commandId} ignorada: no fue posible validar los perfiles y triggers actuales del target.`);
      return;
    }
    targetProfilesSyncedAt.set(printerTarget.targetId, Date.now());
    printerTarget = getAssignedPrinterTargets().find((target) =>
      target.targetId === row.target_id && target.printerId === row.printer_asset_id
    );
    if (!printerTarget) return;

    const previousTargetKey = String(config.activePrinterTargetId || config.targetId || config.printerId || '').trim();
    if (!activatePrinterTarget(printerTarget.targetId, { persist: true, silent: true })) return;
    activeRemoteCommandTarget = printerTarget;
    activeRemoteCommandId = commandId;
    activeCommandControllerDeviceId = String(row.controller_device_id || '').trim();

    const now = new Date().toISOString();
    const expiresAt = Date.parse(row.expires_at);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      const ackPayload = { id: commandId, action: row.action_key, ok: false, message: 'La orden venció antes de ejecutarse.' };
      await transitionDurableCommand(commandId, 'queued', {
        status: 'expired', acknowledged_at: now, ack_payload: ackPayload, error_message: ackPayload.message,
      }, epoch, printerTarget);
      await sendAck(epoch, ackPayload, { skipDurableUpdate: true });
      activeRemoteCommandId = '';
      activeCommandControllerDeviceId = '';
      activeRemoteCommandTarget = null;
      if (previousTargetKey !== getPrinterTargetKey(printerTarget)) {
        activatePrinterTarget(previousTargetKey, { persist: true });
      }
      return;
    }

    const claimed = await transitionDurableCommand(commandId, 'queued', { status: 'delivered', delivered_at: now }, epoch, printerTarget);
    if (!claimed) {
      activeRemoteCommandId = '';
      activeCommandControllerDeviceId = '';
      activeRemoteCommandTarget = null;
      if (previousTargetKey !== getPrinterTargetKey(printerTarget)) activatePrinterTarget(previousTargetKey, { persist: true });
      return;
    }

    try {
      const actionKey = String(row.action_key || '').trim().toLowerCase();
      const payload = sanitizeDurableCommandPayload(row.payload);
      const profileId = String(row.program_profile_id || '').trim();
      const triggerId = String(row.trigger_id || '').trim();
      let invalidMessage = '';
      const sourceIdentityCheck = validateDurableCommandSourceIdentity(row);
      if (!sourceIdentityCheck.ok) invalidMessage = sourceIdentityCheck.message;
      else if (!VALID_REMOTE_ACTIONS.has(actionKey)) invalidMessage = 'La acción de la orden no está permitida.';
      else if (['capture_screenshot', 'bridge_diagnostics', 'inspect_app'].includes(actionKey) && row.source !== 'web') {
        invalidMessage = 'Esta evidencia privada se solicita desde el panel web.';
      }
      else if (!payload) invalidMessage = 'El payload durable de la orden no es un objeto válido.';
      else if (profileId && (!isUuid(profileId) || !config.programProfiles.some((profile) => profile.id === profileId))) {
        invalidMessage = 'El perfil de programa indicado no existe en este puente.';
      } else if (actionKey === 'trigger' && (!isUuid(profileId) || !isUuid(triggerId))) {
        invalidMessage = 'La orden de trigger no identifica perfil y binding.';
      } else if (actionKey !== 'trigger' && triggerId) {
        invalidMessage = 'La orden contiene un trigger inesperado.';
      } else if (actionKey === 'custom_macro' && !payload.macroId) {
        invalidMessage = 'La orden de macro no identifica una macro local.';
      } else if (actionKey === 'run_sequence' && !payload.sequenceId) {
        invalidMessage = 'La orden de secuencia no identifica una secuencia local.';
      }

      if (invalidMessage) {
        await sendAck(epoch, { id: commandId, commandId, action: actionKey, ok: false, message: invalidMessage });
        return;
      }

      if (profileId && profileId !== config.activeProgramProfileId) {
        const profile = config.programProfiles.find((item) => item.id === profileId);
        persistConfig({ ...config, activeProgramProfileId: profile.id });
        await refreshAppStatus({ force: true });
      }

      if (!await isPrinterTargetCurrentlyAssigned(row.target_id, row.printer_asset_id, epoch)) {
        const ackPayload = { id: commandId, commandId, action: actionKey, ok: false, message: 'La asignación de esta impresora cambió antes de ejecutar la orden.' };
        await transitionDurableCommand(commandId, 'delivered', {
          status: 'failed', acknowledged_at: new Date().toISOString(), ack_payload: ackPayload,
          error_message: ackPayload.message,
        }, epoch, printerTarget);
        await sendAck(epoch, ackPayload, { skipDurableUpdate: true });
        return;
      }

      const started = await transitionDurableCommand(commandId, 'delivered', { status: 'running', started_at: new Date().toISOString() }, epoch);
      if (!started) return;

      const trustedCommand = {
        id: commandId,
        targetPrinterId: row.printer_asset_id,
        targetId: row.target_id,
        branchId: row.branch_id,
        deviceId: row.device_id,
        controllerDeviceId: row.controller_device_id || '',
        requestedBy: row.requested_by || '',
        programProfileId: profileId,
        triggerId,
        action: actionKey,
        source: row.source,
        ...payload,
      };
      await handleIncomingCommandSerial(trustedCommand, epoch);
      await sendDeviceHeartbeat(epoch);
    } catch (error) {
      appendLog('error', `Error ejecutando la orden durable ${commandId}: ${error.message}`);
      await sendAck(epoch, {
        id: commandId,
        commandId,
        action: String(row.action_key || ''),
        ok: false,
        message: `La ejecución terminó con error: ${String(error.message || 'error desconocido').slice(0, 300)}`,
      });
    } finally {
      activeRemoteCommandId = '';
      activeCommandControllerDeviceId = '';
      activeRemoteCommandTarget = null;
      if (previousTargetKey && previousTargetKey !== getPrinterTargetKey(printerTarget)) {
        activatePrinterTarget(previousTargetKey, { persist: true });
      } else {
        emitState();
      }
    }
  }

  function hasPairingConfig() {
    return Boolean(
      config.supabaseUrl &&
      config.supabaseKey &&
      isUuid(config.organizationId) &&
      isUuid(config.branchId) &&
      isUuid(config.deviceId)
    );
  }

  function scheduleReconnect(reason = 'retry') {
    if (isQuitting || !hasPairingConfig()) {
      return;
    }
    if (reconnectTimer) {
      return;
    }
    const todayKey = getLocalDateKey();
    if (reconnectCountDate !== todayKey) {
      reconnectCountDate = todayKey;
      reconnectCountToday = 0;
    }
    reconnectCountToday += 1;
    const delay = computeReconnectDelayMs(reconnectAttempts);
    reconnectAttempts += 1;
    appendLog('info', `Reconexión automática programada en ${Math.round(delay / 1000)}s (${reason}).`);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!isQuitting && hasPairingConfig()) {
        connectSupabase().catch((error) => {
          appendLog('error', `Error en reconexión automática: ${error.message}`);
          scheduleReconnect('reconnect-exception');
        });
      }
    }, delay);
  }

  async function syncDeviceDisplayNameToSupabase(nextName, epoch = connectionEpoch) {
    const cleanName = sanitizeDeviceName(nextName) || os.hostname();
    if (epoch !== connectionEpoch || !supabaseClient || !isUuid(config.deviceId)) {
      return { ok: false, skipped: true, message: 'Puente sin conexión activa a Supabase.' };
    }
    try {
      const assignedPerson = String(config.operatorName || '').trim().slice(0, 80) || null;
      const member = assignedPerson ? findTeamMemberByName(assignedPerson) : null;
      const assignedArea = String(config.assignedArea || member?.area || '').trim().slice(0, 100) || null;
      const stationRole = sanitizeUsageRole(config.pcUsageRole);
      const { error } = await supabaseClient.rpc('rename_self_printer_device', {
        p_display_name: cleanName,
        p_assigned_person: assignedPerson,
        p_assigned_area: assignedArea,
        p_station_role: stationRole,
      });
      if (error) {
        const { error: fallbackErr } = await supabaseClient.rpc('update_printer_device_display_name', {
          p_display_name: cleanName,
        });
        if (fallbackErr) {
          appendLog('warn', `No se pudo sincronizar la identidad de la PC en la Suite: ${error.message}`);
          return { ok: false, message: error.message };
        }
      }
      appendLog('info', `Identidad de PC sincronizada en la Suite: "${cleanName}"${assignedPerson ? ` · ${assignedPerson}` : ''}.`);
      return { ok: true };
    } catch (error) {
      appendLog('warn', `No se pudo sincronizar la identidad de la PC en la Suite: ${error.message}`);
      return { ok: false, message: error.message };
    }
  }

  async function connectSupabase() {
    await teardownSupabase();
    const epoch = connectionEpoch;

    if (!hasPairingConfig()) {
      supabaseState = 'unconfigured';
      supabaseMessage = 'Este equipo debe emparejarse con un código de un solo uso.';
      emitState();
      return;
    }

    let validatedUrl;
    try {
      validatedUrl = new URL(config.supabaseUrl);
      if (!['https:', 'http:'].includes(validatedUrl.protocol)) {
        throw new Error('Protocolo inválido');
      }
    } catch {
      supabaseState = 'error';
      supabaseMessage = 'URL de Supabase inválida.';
      appendLog('error', 'URL de Supabase inválida en la configuración.');
      emitState();
      return;
    }

    try {
      supabaseState = 'connecting';
      supabaseMessage = `Autenticando el puente de ${config.deviceName || config.printerName}...`;
      emitState();
      supabaseClient = createAuthenticatedSupabaseClient();
      const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
      const session = sessionData?.session;
      if (sessionError || !session?.access_token) {
        supabaseClient = null;
        if (lastAuthDecryptFailed) {
          supabaseState = 'unconfigured';
          supabaseMessage = 'La sesión cifrada no pudo descifrarse en este usuario de Windows. Vuelve a emparejar este equipo.';
          appendLog('error', supabaseMessage);
          emitState();
          return;
        }
        if (hasStoredEncryptedSession() && (!sessionError || isRetryableAuthError(sessionError))) {
          supabaseState = 'error';
          supabaseMessage = 'Sin conexión para validar la sesión del dispositivo. Reintentando automáticamente...';
          appendLog('warn', `${sessionError?.message || 'Sesión temporalmente no validada.'} Se reintentará la conexión.`);
          emitState();
          scheduleReconnect('session-retry');
          return;
        }
        supabaseState = 'unconfigured';
        supabaseMessage = 'La sesión cifrada del dispositivo no está disponible. Empareja este puente de nuevo.';
        appendLog('warn', sessionError?.message || supabaseMessage);
        emitState();
        return;
      }
      if (typeof supabaseClient.realtime.setAuth === 'function') {
        await supabaseClient.realtime.setAuth(session.access_token);
      }
      supabaseClient.auth.onAuthStateChange((event, nextSession) => {
        if (epoch !== connectionEpoch) {
          return;
        }
        if (nextSession?.access_token && supabaseClient?.realtime?.setAuth) {
          supabaseClient.realtime.setAuth(nextSession.access_token).catch((error) => {
            appendLog('warn', `No se pudo renovar la autorización Realtime: ${error.message}`);
          });
        }
        if (event === 'SIGNED_OUT' && !isQuitting) {
          if (!hasStoredEncryptedSession()) {
            supabaseState = 'unconfigured';
            supabaseMessage = 'La sesión del dispositivo expiró o fue revocada. Empareja este puente de nuevo.';
            appendLog('warn', supabaseMessage);
            emitState();
          } else {
            appendLog('warn', 'Sesión de Supabase cerrada temporalmente; programando reconexión.');
            scheduleReconnect('signed-out-retry');
          }
        }
      });

      const channelName = `printer-control:${config.organizationId}:${config.branchId}`;
      supabaseMessage = `Conectando al canal privado de la sucursal ${config.branchId}...`;
      emitState();
      realtimeChannel = supabaseClient.channel(channelName, {
        config: {
          private: true,
          broadcast: { self: false },
          presence: { key: config.deviceId },
        },
      });

      realtimeChannel
        .on('broadcast', { event: 'command' }, (envelope) => {
          handleIncomingCommand(envelope, epoch);
        })
        .on('presence', { event: 'sync' }, () => {
          if (epoch !== connectionEpoch) return;
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('bridge:fleet-presence-updated', extractLivePresencePrinters());
          }
        })
        .subscribe(async (status, err) => {
          if (epoch !== connectionEpoch) {
            return;
          }

          if (status === 'SUBSCRIBED') {
            reconnectAttempts = 0;
            consecutiveHeartbeatFailures = 0;
            if (reconnectTimer) {
              clearTimeout(reconnectTimer);
              reconnectTimer = null;
            }
            supabaseState = 'connected';
            supabaseMessage = `En línea en canal ${channelName}`;
            appendLog('success', `Conectado al canal privado (${channelName}) como "${config.deviceName || config.printerName}".`);
            emitState();
            const resolvedTargets = await resolveBridgeTargets(epoch);
            lastTargetResolutionAt = Date.now();
            for (const target of resolvedTargets) {
              const synced = await syncRemoteProfilesAndTriggers(epoch, target);
              if (synced) targetProfilesSyncedAt.set(target.targetId, Date.now());
            }
            await sweepQueuedDurableCommands(epoch);
            try {
              if (!artQueueRealtimeChannel && supabaseClient && isUuid(config.organizationId)) {
                artQueueRealtimeChannel = supabaseClient
                  .channel(`art-queue-sync:${config.organizationId}`)
                  .on(
                    'postgres_changes',
                    {
                      event: '*',
                      schema: 'public',
                      table: 'fleet_art_queue',
                      filter: `organization_id=eq.${config.organizationId}`,
                    },
                    () => {
                      if (epoch !== connectionEpoch || isQuitting) return;
                      if (artQueueRealtimeTimer) clearTimeout(artQueueRealtimeTimer);
                      artQueueRealtimeTimer = setTimeout(() => {
                        artQueueRealtimeTimer = null;
                        if (artQueueService && typeof artQueueService.refreshRemoteOnly === 'function') {
                          void artQueueService.refreshRemoteOnly();
                        }
                      }, 1200);
                    }
                  )
                  .subscribe();
              }
            } catch {
              // Non-fatal: periodic polling still runs cleanly
            }
            await flushPendingLanSyncLogs(epoch);
            await publishPresence(epoch, { force: true });
            schedulePresenceLoop(epoch);
            if (pendingDeviceNameSync && config.deviceName) {
              const syncRes = await syncDeviceDisplayNameToSupabase(config.deviceName, epoch);
              if (syncRes.ok) pendingDeviceNameSync = false;
            }
            await sendDeviceHeartbeat(epoch);
            scheduleDeviceHeartbeatLoop(epoch);
            void pollFleetPackageRequests(epoch);
            schedulePackagePollLoop(epoch);
            void pollFleetRemoteScripts(epoch);
            scheduleRemoteScriptPollLoop(epoch);
            void autoMountCloudShares();
            void autoEnrollTailscaleInBackground(epoch);
            void pollFleetMessages(epoch);
            scheduleFleetMessagePollLoop(epoch);
            void pollFleetPrintTickets(epoch);
            schedulePrintTicketPollLoop(epoch);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            supabaseState = 'error';
            supabaseMessage = err?.message
              ? `Error Realtime: ${err.message}`
              : `Problema de conexión (${status}). Reintentando...`;
            appendLog('error', supabaseMessage);
            emitState();
            scheduleReconnect(status);
          } else if (status === 'CLOSED') {
            supabaseState = 'disconnected';
            supabaseMessage = 'Canal Realtime cerrado. Reintentando conexión...';
            appendLog('warn', supabaseMessage);
            emitState();
            scheduleReconnect('CLOSED');
          }
        });
    } catch (error) {
      supabaseState = 'error';
      supabaseMessage = `No se pudo iniciar cliente Supabase: ${error.message}`;
      appendLog('error', supabaseMessage);
      emitState();
      scheduleReconnect('connect-exception');
    }
  }

  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let bit = 0; bit < 8; bit += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function getWindowIconPath() {
    try {
      const icoPath = path.join(__dirname, '..', 'build', 'icon.ico');
      if (process.platform === 'win32' && fs.existsSync(icoPath)) return icoPath;
      const pngPath = path.join(__dirname, '..', 'build', 'icon.png');
      if (fs.existsSync(pngPath)) return pngPath;
    } catch {
      // ignore
    }
    return null;
  }

  function createBrandTrayIcon() {
    try {
      const iconPngPath = path.join(__dirname, '..', 'build', 'icon.png');
      if (fs.existsSync(iconPngPath) && nativeImage) {
        const loaded = nativeImage.createFromPath(iconPngPath);
        if (loaded && !loaded.isEmpty()) {
          return loaded;
        }
      }
    } catch {
      // Fall back to procedural badge icon
    }
    // Authentic Visual Corp rounded obsidian badge with tricolor V mark (#009ee2 -> #e5007e -> #ffec00)
    const size = 32;
    const raw = Buffer.alloc((size * 4 + 1) * size);

    for (let y = 0; y < size; y += 1) {
      const rowOffset = y * (size * 4 + 1);
      raw[rowOffset] = 0;

      for (let x = 0; x < size; x += 1) {
        const px = rowOffset + 1 + x * 4;
        const nx = (x + 0.5) / size;
        const ny = (y + 0.5) / size;

        const cornerRadius = 7;
        const dx = Math.max(cornerRadius - x - 0.5, 0, x + 0.5 - (size - cornerRadius));
        const dy = Math.max(cornerRadius - y - 0.5, 0, y + 0.5 - (size - cornerRadius));
        const dist = Math.hypot(dx, dy);

        if (dist > cornerRadius + 0.4) {
          raw[px] = 0;
          raw[px + 1] = 0;
          raw[px + 2] = 0;
          raw[px + 3] = 0;
          continue;
        }

        const edgeAlpha = Math.max(0, Math.min(1, cornerRadius + 0.4 - dist));

        let r = 11;
        let g = 13;
        let b = 20;
        if (dist > cornerRadius - 1.1) {
          r = 42;
          g = 48;
          b = 64;
        }

        const cx = x + 0.5 - 15.5;
        const cy = y + 0.5 - 17;
        const leftArmDist = Math.abs(cy - 7 - -1.85 * cx);
        const rightArmDist = Math.abs(cy - 7 - 1.85 * cx);
        const inVVerticalRange = y >= 7 && y <= 24.5;
        const inVStroke =
          inVVerticalRange && ((cx <= 1.1 && leftArmDist < 2.8) || (cx >= -1.1 && rightArmDist < 2.8));
        const inTopTail = y >= 7 && y <= 10.5 && x >= 19.5 && x <= 26.5;

        if (inVStroke || inTopTail) {
          const t = Math.max(0, Math.min(1, nx * 0.72 + (1 - ny) * 0.28));
          if (t < 0.52) {
            const k = t / 0.52;
            r = Math.round(0 + (229 - 0) * k);
            g = Math.round(158 + (0 - 158) * k);
            b = Math.round(226 + (126 - 226) * k);
          } else {
            const k = (t - 0.52) / 0.48;
            r = Math.round(229 + (255 - 229) * k);
            g = Math.round(0 + (236 - 0) * k);
            b = Math.round(126 + (0 - 126) * k);
          }
        }

        raw[px] = r;
        raw[px + 1] = g;
        raw[px + 2] = b;
        raw[px + 3] = Math.round(edgeAlpha * 255);
      }
    }

    const compressed = zlib.deflateSync(raw);
    const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const ihdrData = Buffer.alloc(13);
    ihdrData.writeUInt32BE(size, 0);
    ihdrData.writeUInt32BE(size, 4);
    ihdrData[8] = 8;
    ihdrData[9] = 6;
    ihdrData[10] = 0;
    ihdrData[11] = 0;
    ihdrData[12] = 0;

    const pngBuffer = Buffer.concat([
      pngSignature,
      makePngChunk('IHDR', ihdrData),
      makePngChunk('IDAT', compressed),
      makePngChunk('IEND', Buffer.alloc(0)),
    ]);

    return nativeImage.createFromDataURL(`data:image/png;base64,${pngBuffer.toString('base64')}`);
  }

  function makePngChunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  function crc32(buffer) {
    let crc = 0xffffffff;
    for (let i = 0; i < buffer.length; i += 1) {
      crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function showMainWindow() {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createWindow();
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
  }

  let lastTrayMenuSignature = '';

  function navigateTrayToView(viewId) {
    showMainWindow();
    const target = String(viewId || '').trim();
    if (!target) return;
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('bridge:navigate-view', target);
      }
    }, 60);
  }

  function rebuildTrayMenu({ force = false } = {}) {
    if (!tray || tray.isDestroyed()) return;
    const connText =
      supabaseState === 'connected'
        ? 'En línea'
        : supabaseState === 'connecting'
          ? 'Conectando...'
          : supabaseState === 'error' || supabaseState === 'disconnected'
            ? 'Reconectando...'
            : 'Sin emparejar';
    const privText = appStatus.uipiBlocked ? 'Requiere Admin' : 'Admin Nativo';
    const devLabel = String(config.deviceName || config.printerName || os.hostname()).slice(0, 32);
    const sig = `${app.getVersion()}|${devLabel}|${connText}|${privText}`;
    if (!force && sig === lastTrayMenuSignature) return;
    lastTrayMenuSignature = sig;

    const contextMenu = Menu.buildFromTemplate([
      {
        label: `Visual Corp Control v${app.getVersion()} · ${devLabel}`,
        enabled: false,
      },
      {
        label: `${connText} · ${privText}`,
        enabled: false,
      },
      { type: 'separator' },
      {
        label: 'Abrir panel',
        click: () => showMainWindow(),
      },
      {
        label: 'Ir a Cola de Artes',
        click: () => navigateTrayToView('art-queue'),
      },
      {
        label: 'Widget de Diseño (Mostrar / Ocultar)',
        click: () => {
          if (designerWidgetController) void designerWidgetController.toggle();
        },
      },
      {
        label: 'Ir a Torre de Control',
        click: () => navigateTrayToView('fleet-tower'),
      },
      {
        label: 'Ir a Red y Discos',
        click: () => navigateTrayToView('network'),
      },
      { type: 'separator' },
      {
        label: 'Montar todos los discos (Auto)',
        click: () => {
          void autoMountCloudShares({ includeManual: true }).catch(() => {});
        },
      },
      {
        label: 'Reconectar ahora',
        click: () => {
          reconnectAttempts = 0;
          if (hasPairingConfig()) {
            connectSupabase().catch((err) => {
              appendLog('warn', `Reconexión manual desde bandeja falló: ${err.message}`);
            });
          } else {
            showMainWindow();
          }
        },
      },
      {
        label: 'Reiniciar y actualizar',
        click: () => {
          void forceRestartAndUpdate({ allowPlainRestart: true });
        },
      },
      { type: 'separator' },
      {
        label: 'Salir',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setContextMenu(contextMenu);
  }

  function updateTrayTooltip() {
    if (!tray || tray.isDestroyed()) {
      return;
    }
    const connText =
      supabaseState === 'connected'
        ? `En línea (${config.branchId.slice(0, 8)})`
        : supabaseState === 'connecting'
          ? 'Conectando...'
          : supabaseState === 'error' || supabaseState === 'disconnected'
            ? 'Reconectando...'
            : 'Sin emparejar';
    const appText = appStatus.uipiBlocked
      ? 'Requiere Admin (UIPI)'
      : appStatus.found
        ? `Programa activo (${appStatus.processName || 'detectado'})`
        : 'Programa cerrado';
    tray.setToolTip(`${APP_DISPLAY_NAME} (${config.deviceName || config.printerName}) · ${connText} · ${appText}`);
    rebuildTrayMenu();
  }

  function setupTray() {
    trayIcon = createBrandTrayIcon();
    tray = new Tray(trayIcon);
    rebuildTrayMenu({ force: true });
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
    updateTrayTooltip();
  }

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 1220,
      height: 840,
      minWidth: 360,
      minHeight: 620,
      show: false,
      title: APP_DISPLAY_NAME,
      icon: getWindowIconPath() || trayIcon || undefined,
      autoHideMenuBar: true,
      backgroundColor: '#07080d',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: true,
      },
    });

    mainWindow.setMenuBarVisibility(false);

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
      try {
        const parsed = new URL(targetUrl);
        if (parsed.protocol !== 'file:') {
          event.preventDefault();
        }
      } catch {
        event.preventDefault();
      }
    });

    mainWindow.webContents.on('render-process-gone', (_e, details) => {
      const reason = details?.reason || 'unknown';
      const exitCode = details?.exitCode ?? '';
      const errMsg = `Renderer cerrado inesperadamente (reason=${reason}, exitCode=${exitCode}).`;
      healthTelemetry.recordRenderGone(reason);
      writeCrashLog('render-process-gone', new Error(errMsg));
      appendLog('error', errMsg);
      if (!isQuitting && mainWindow && !mainWindow.isDestroyed()) {
        setTimeout(() => {
          if (!isQuitting && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.reload();
          }
        }, 450);
      }
    });

    mainWindow.webContents.on('unresponsive', () => {
      healthTelemetry.recordUnresponsive();
      appendLog('warn', 'La ventana de interfaz tardó en responder; liberando carga en segundo plano.');
    });

    mainWindow.once('ready-to-show', () => {
      if (!process.argv.includes('--hidden')) {
        mainWindow.show();
      } else {
        isWindowHiddenOrMinimized = true;
        if (artQueueService?.setBackgroundMode) artQueueService.setBackgroundMode(true);
      }
    });

    mainWindow.on('show', () => {
      isWindowHiddenOrMinimized = false;
      if (artQueueService?.setBackgroundMode) artQueueService.setBackgroundMode(false);
      emitState({ immediate: true });
      replayPendingUserPromptScripts();
    });

    mainWindow.on('restore', () => {
      isWindowHiddenOrMinimized = false;
      if (artQueueService?.setBackgroundMode) artQueueService.setBackgroundMode(false);
      emitState({ immediate: true });
      replayPendingUserPromptScripts();
    });

    mainWindow.webContents.on('did-finish-load', () => {
      replayPendingUserPromptScripts();
    });

    mainWindow.on('hide', () => {
      isWindowHiddenOrMinimized = true;
      if (artQueueService?.setBackgroundMode) artQueueService.setBackgroundMode(true);
    });

    mainWindow.on('minimize', () => {
      isWindowHiddenOrMinimized = true;
      if (artQueueService?.setBackgroundMode) artQueueService.setBackgroundMode(true);
    });

    mainWindow.on('close', (event) => {
      if (!isQuitting) {
        event.preventDefault();
        mainWindow.hide();
      }
    });

    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  }

  function setupAutoUpdater() {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    let silentUpdateInstallTimer = null;

    function clearUpdateTimers() {
      if (silentUpdateInstallTimer) {
        clearTimeout(silentUpdateInstallTimer);
        silentUpdateInstallTimer = null;
      }
      if (updateRetryTimer) {
        clearTimeout(updateRetryTimer);
        updateRetryTimer = null;
      }
    }

    function performImmediateUpdateInstall() {
      clearUpdateTimers();
      installImmediatelyWhenReady = false;
      pendingRestartWhenUpToDate = false;
      isQuitting = true;
      stopWin32Worker();
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
    }

    autoUpdater.on('checking-for-update', () => {
      emitUpdateStatus({
        state: 'checking',
        message: 'Buscando actualizaciones en GitHub Releases...',
      });
    });

    autoUpdater.on('update-available', (info) => {
      const nextVersion = info?.version || 'nueva';
      appendLog('info', `Nueva versión disponible: v${nextVersion}. Descargando...`);
      emitUpdateStatus({
        state: 'available',
        version: nextVersion,
        percent: 0,
        message: installImmediatelyWhenReady
          ? `Nueva versión v${nextVersion} encontrada. Descargando para reiniciar e instalar...`
          : `Nueva versión v${nextVersion} encontrada. Descargando...`,
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      const currentVer = info?.version || app.getVersion();
      if (pendingRestartWhenUpToDate) {
        installImmediatelyWhenReady = false;
        pendingRestartWhenUpToDate = false;
        emitUpdateStatus({
          state: 'not-available',
          version: currentVer,
          percent: 0,
          message: `Ya tienes la versión más reciente (v${app.getVersion()}). Reiniciando aplicación...`,
        });
        setTimeout(() => {
          if (isQuitting) return;
          isQuitting = true;
          stopWin32Worker();
          app.relaunch();
          app.exit(0);
        }, 1200);
        return;
      }
      installImmediatelyWhenReady = false;
      emitUpdateStatus({
        state: 'not-available',
        version: currentVer,
        percent: 0,
        message: `Tienes la versión más reciente (v${app.getVersion()}).`,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      const percent = Math.max(0, Math.min(100, Math.round(progress?.percent || 0)));
      emitUpdateStatus({
        state: 'progress',
        percent,
        message: installImmediatelyWhenReady
          ? `Descargando actualización para reiniciar: ${percent}%`
          : `Descargando actualización: ${percent}%`,
      });
    });

    function scheduleSilentAutoInstall(nextVersion) {
      if (silentUpdateInstallTimer) {
        clearTimeout(silentUpdateInstallTimer);
        silentUpdateInstallTimer = null;
      }
      if (isQuitting || !app.isPackaged || updateStatus.state !== 'downloaded') return;
      const printingNow = Boolean(appStatus.found && telemetryData.statusHint === 'printing');
      if (printingNow) {
        emitUpdateStatus({
          state: 'downloaded',
          version: nextVersion,
          percent: 100,
          message: `Actualización v${nextVersion} descargada. Se instalará automáticamente al terminar la impresión.`,
        });
        silentUpdateInstallTimer = setTimeout(() => {
          silentUpdateInstallTimer = null;
          scheduleSilentAutoInstall(nextVersion);
        }, 30000);
        return;
      }
      emitUpdateStatus({
        state: 'downloaded',
        version: nextVersion,
        percent: 100,
        message: `Actualización v${nextVersion} descargada. Instalando automáticamente en 15s...`,
      });
      silentUpdateInstallTimer = setTimeout(() => {
        silentUpdateInstallTimer = null;
        if (isQuitting || !app.isPackaged || updateStatus.state !== 'downloaded') return;
        if (appStatus.found && telemetryData.statusHint === 'printing') {
          scheduleSilentAutoInstall(nextVersion);
          return;
        }
        isQuitting = true;
        stopWin32Worker();
        setImmediate(() => {
          autoUpdater.quitAndInstall(true, true);
        });
      }, 15000);
    }

    autoUpdater.on('update-downloaded', (info) => {
      const nextVersion = info?.version || 'nueva';
      if (installImmediatelyWhenReady) {
        appendLog('success', `Actualización v${nextVersion} descargada. Reiniciando e instalando ahora...`);
        performImmediateUpdateInstall();
        return;
      }
      appendLog('success', `Actualización v${nextVersion} descargada. Preparando instalación silenciosa...`);
      scheduleSilentAutoInstall(nextVersion);
    });

    autoUpdater.on('error', (error) => {
      const msg = error?.message || 'No se pudieron comprobar actualizaciones.';
      installImmediatelyWhenReady = false;
      pendingRestartWhenUpToDate = false;
      appendLog('warn', `Auto-updater: ${msg}`);
      emitUpdateStatus({
        state: 'error',
        message: `Error de actualización: ${msg}`,
      });
      if (app.isPackaged && !isQuitting && !updateRetryTimer) {
        updateRetryTimer = setTimeout(() => {
          updateRetryTimer = null;
          if (!isQuitting && app.isPackaged) {
            void triggerUpdateCheck(false);
          }
        }, 300000);
      }
    });
  }

  async function triggerUpdateCheck(manual = false) {
    if (!app.isPackaged) {
      const msg = 'Auto-actualización activa únicamente en el instalador empaquetado (.exe).';
      if (manual) {
        appendLog('info', msg);
      }
      emitUpdateStatus({
        state: 'not-available',
        version: app.getVersion(),
        percent: 0,
        message: msg,
      });
      return { ok: true, message: msg };
    }

    if (manual && updateRetryTimer) {
      clearTimeout(updateRetryTimer);
      updateRetryTimer = null;
    }

    try {
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch (error) {
      const msg = error?.message || 'Error al buscar actualizaciones.';
      emitUpdateStatus({
        state: 'error',
        message: msg,
      });
      return { ok: false, message: msg };
    }
  }

  async function forceRestartAndUpdate({ allowPlainRestart = true } = {}) {
    if (!app.isPackaged) {
      return {
        ok: false,
        message: 'Reiniciar y actualizar está disponible únicamente en la aplicación instalada (.exe).',
      };
    }

    if (updateStatus.state === 'downloaded') {
      isQuitting = true;
      stopWin32Worker();
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
      return { ok: true, message: 'Reiniciando e instalando actualización descargada...' };
    }

    installImmediatelyWhenReady = true;
    pendingRestartWhenUpToDate = Boolean(allowPlainRestart);
    if (updateRetryTimer) {
      clearTimeout(updateRetryTimer);
      updateRetryTimer = null;
    }
    try {
      await autoUpdater.checkForUpdates();
      return {
        ok: true,
        message: 'Buscando actualización en GitHub Releases para reiniciar e instalar...',
      };
    } catch (error) {
      installImmediatelyWhenReady = false;
      pendingRestartWhenUpToDate = false;
      return {
        ok: false,
        message: error?.message || 'No se pudo buscar actualización.',
      };
    }
  }

  async function handleDeepLinkFromArgv(argv) {
    if (!Array.isArray(argv)) {
      return;
    }
    const rawLink = argv.find(
      (arg) => typeof arg === 'string' && /^vc-(letop|impresoras):\/\//i.test(arg.trim())
    );
    if (!rawLink) {
      return false;
    }
    try {
      await enrollBridge(rawLink);
      showMainWindow();
      return true;
    } catch (error) {
      appendLog('error', `Enlace de emparejamiento inválido: ${error.message}`);
      return false;
    }
  }

  function restartAsAdmin() {
    return new Promise((resolve) => {
      const exe = process.execPath;
      const argsList = app.isPackaged ? [] : [app.getAppPath()];
      const escapedExe = exe.replace(/'/g, "''");
      const psCommand = argsList.length
        ? `Start-Process -FilePath '${escapedExe}' -ArgumentList '${argsList
            .map((a) => a.replace(/'/g, "''"))
            .join("','")}' -Verb RunAs`
        : `Start-Process -FilePath '${escapedExe}' -Verb RunAs`;

      execFile(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCommand],
        { windowsHide: true },
        (error) => {
          if (error) {
            const msg = 'Se canceló o falló el reinicio como Administrador.';
            appendLog('warn', `${msg} (${error.message})`);
            resolve({ ok: false, message: msg });
            return;
          }
          isQuitting = true;
          stopWin32Worker();
          setTimeout(() => {
            app.quit();
          }, 250);
          resolve({ ok: true, message: 'Reiniciando como Administrador...' });
        }
      );
    });
  }

  async function executeHandsFreeAction(actionKey, accelerator) {
    if (isQuitting) return;
    const cooldownMs = config.handsFree?.cooldownMs || 1200;
    const now = Date.now();
    if (now - lastHandsFreeTriggerAt < cooldownMs) return;
    lastHandsFreeTriggerAt = now;

    try {
      if (actionKey === 'pause_resume' || actionKey === 'play') {
        const point = config.points?.[actionKey];
        if (!point) {
          appendLog('warn', `Atajo manos libres (${accelerator}): "${actionKey}" no está calibrado.`);
          return;
        }
        const res = await executePointClick(point);
        const ok = Boolean(res?.ok);
        if (ok) sessionClicks += 1;
        const label = actionKey === 'play' ? 'Play (Manos libres)' : 'Pausa / Continuar (Manos libres)';
        lastAction = { action: `handsfree:${actionKey}`, ok, message: res?.message || label, at: new Date().toISOString() };
        recordAudit({
          operatorName: 'Pedal / Atajo',
          source: 'hands-free',
          action: actionKey,
          label,
          ok,
          message: `${accelerator} · ${res?.message || 'Ejecutado'}`,
        });
        if (config.soundOnCommand) playCommandBeep();
        notifyRendererTts(actionKey === 'play' ? 'Play activado' : 'Pausa o continuar');
        await refreshAppStatus({ force: true });
        emitState();
        if (realtimeChannel && supabaseState === 'connected') {
          await publishPresence(connectionEpoch);
        }
        return;
      }

      if (actionKey === 'capture_screenshot') {
        const res = await enqueueWin32Action(() => callWin32({ mode: 'screenshot' }, 12000));
        if (res?.ok && res?.screenshotDataUrl) {
          lastScreenshot = {
            screenshotDataUrl: res.screenshotDataUrl,
            width: res.width || 0,
            height: res.height || 0,
            bytes: res.bytes || 0,
            source: res.source || 'window',
            capturedAt: res.capturedAt || new Date().toISOString(),
          };
          appendLog('info', `Vista previa capturada por atajo (${accelerator}).`);
          emitState();
        }
        return;
      }

      if (actionKey === 'focus_app') {
        await enqueueWin32Action(() => callWin32({ mode: 'focus' }, 10000));
        appendLog('info', `Ventana RIP enfocada por atajo (${accelerator}).`);
        await refreshAppStatus({ force: true });
      }
    } catch (error) {
      appendLog('warn', `Error ejecutando atajo manos libres (${accelerator}): ${error.message}`);
    }
  }

  function applyHandsFreeShortcuts() {
    if (!globalShortcut) {
      handsFreeStatus = { active: false, registered: [], failed: [] };
      return handsFreeStatus;
    }
    try {
      globalShortcut.unregisterAll();
    } catch {
      // Ignore unregister errors
    }
    const hf = sanitizeHandsFreeConfig(config.handsFree);
    if (!hf.enabled) {
      handsFreeStatus = { active: false, registered: [], failed: [] };
      return handsFreeStatus;
    }

    const mappings = [
      ['pause_resume', hf.pauseShortcut],
      ['play', hf.playShortcut],
      ['capture_screenshot', hf.captureShortcut],
      ['focus_app', hf.focusShortcut],
    ];
    const registered = [];
    const failed = [];
    const usedAccelerators = new Set();

    for (const [actionKey, accel] of mappings) {
      if (!accel) continue;
      const normKey = accel.toLowerCase();
      if (usedAccelerators.has(normKey)) {
        failed.push({ action: actionKey, accelerator: accel, reason: 'Atajo duplicado' });
        continue;
      }
      usedAccelerators.add(normKey);
      try {
        const ok = globalShortcut.register(accel, () => {
          void executeHandsFreeAction(actionKey, accel);
        });
        if (ok) {
          registered.push({ action: actionKey, accelerator: accel });
        } else {
          failed.push({ action: actionKey, accelerator: accel, reason: 'Reservado por Windows u otra app' });
        }
      } catch (error) {
        failed.push({ action: actionKey, accelerator: accel, reason: error.message });
      }
    }

    handsFreeStatus = { active: registered.length > 0, registered, failed };
    if (registered.length) {
      appendLog('info', `Manos libres activo (${registered.map((r) => r.accelerator).join(', ')}).`);
    }
    if (failed.length) {
      appendLog('warn', `Atajos no registrados: ${failed.map((f) => `${f.accelerator} (${f.reason})`).join(' · ')}`);
    }
    return handsFreeStatus;
  }

  let dailyPrintLog;
  let remoteOfficeConnecting = false;
  function getDailyPrintLog() {
    if (!dailyPrintLog) dailyPrintLog = createDailyPrintLog(path.join(app.getPath('userData'), 'daily-print-log.json'));
    return dailyPrintLog;
  }

  function buildRemoteTailscaleContext() {
    const client = supabaseClient;
    const epoch = connectionEpoch;
    const { deviceId, organizationId, branchId, supabaseUrl, supabaseKey } = config;
    const isCurrent = () => Boolean(!isQuitting && client && client === supabaseClient && epoch === connectionEpoch
      && deviceId === config.deviceId && branchId === config.branchId && organizationId === config.organizationId
      && supabaseUrl === config.supabaseUrl && supabaseKey === config.supabaseKey);
    const denied = { ok: false, step: 'access_denied', message: 'Empareja esta PC con Visual Corp Suite para conectar Tailscale.' };
    return { client, deviceId, supabaseUrl, isCurrent, denied };
  }

  async function runTailscalePinFlow(runner) {
    const { client, deviceId, supabaseUrl, isCurrent, denied } = buildRemoteTailscaleContext();
    if (!hasPairingConfig() || supabaseUrl !== DEFAULT_SUPABASE_URL || !isCurrent()) return denied;

    const { data, error } = await client.auth.getSession();
    const token = data?.session?.access_token;
    if (error || !token || !isCurrent()) return denied;
    const result = await runner({
      request: (body) => isCurrent() ? requestTailscalePin({
        projectUrl: DEFAULT_SUPABASE_URL, apikey: DEFAULT_SUPABASE_PUBLISHABLE_KEY, token,
        body: { ...body, deviceId },
      }) : denied,
      getStatus: getTailscaleEnrollmentStatus,
      install: () => installApprovedPackage('tailscale'),
      start: runTailscaleUp,
      waitForStatus: async (expected) => {
        const deadline = Date.now() + 15_000;
        let status;
        do {
          status = await getTailscaleEnrollmentStatus();
          const actual = normalizeTailnetDnsSuffix(status?.tailnetDnsSuffix);
          if (!isCurrent() || (actual && actual !== expected)
            || ['Running', 'NeedsMachineAuth'].includes(status?.backendState)) break;
          await new Promise((resolve) => setTimeout(resolve, 1500));
        } while (Date.now() < deadline);
        return status;
      },
      isCurrent,
    });
    if (!result.ok) return result;
    if (!isCurrent()) return denied;
    return finishRemoteOfficeConnection(result.status, {
      isCurrent,
      verifiedTailnet: result.tailnetDnsSuffix,
    });
  }

  function connectRemoteOfficeWithPin(pin) {
    return runTailscalePinFlow((deps) => joinTailscaleWithPin(pin, deps));
  }

  function connectRemoteOfficeAuto({ forceMigrate = false } = {}) {
    return runTailscalePinFlow((deps) => autoJoinTailscale(deps, { forceMigrate }));
  }

  async function autoEnrollTailscaleInBackground(epoch = connectionEpoch) {
    if (isQuitting || epoch !== connectionEpoch || remoteOfficeConnecting) return;
    const now = Date.now();
    if (now - lastAutoTailscaleAttemptAt < 10 * 60 * 1000) return;
    lastAutoTailscaleAttemptAt = now;
    try {
      const currentStatus = await getTailscaleEnrollmentStatus().catch(() => null);
      if (currentStatus?.installed && currentStatus?.backendState === 'Running' && currentStatus?.tailnetDnsSuffix) {
        return;
      }
      remoteOfficeConnecting = true;
      appendLog('info', 'Verificando conexión automática de oficina remota (Tailscale)...');
      const res = await connectRemoteOfficeAuto();
      if (res?.ok) {
        appendLog('success', res.message || 'Tailscale conectado automáticamente.');
      } else if (res?.step && res.step !== 'unavailable' && res.step !== 'auto_enroll_disabled') {
        appendLog('info', `Auto-Tailscale en espera (${res.step}): ${res.message || ''}`);
      }
    } catch {
      // Non-fatal background check
    } finally {
      remoteOfficeConnecting = false;
    }
  }

  async function finishRemoteOfficeConnection(status, options = {}) {
    if (!options.verifiedTailnet) await reconcileAutoMountShares('connect-remote-office');
    const mountResult = await autoMountCloudShares({ includeManual: true, ...options }).catch(() => ({
      ok: false,
      mounted: 0,
      message: 'No se pudo completar el montaje de los discos de red.',
    }));
    await syncFleetDeviceTelemetry(connectionEpoch).catch(() => {});

    const message = `Tailscale conectado${status.ip ? ` (${status.ip})` : ''}. ${mountResult.message || ''}`.trim();
    appendLog(mountResult.ok ? 'info' : 'warn', message);
    emitState();
    return {
      ok: true,
      step: 'ready',
      mountResult,
      message,
      state: getSnapshot(),
    };
  }

  function extractLivePresencePrinters() {
    if (!realtimeChannel || typeof realtimeChannel.presenceState !== 'function') return [];
    const stateMap = realtimeChannel.presenceState() || {};
    const byTargetId = new Map();
    for (const [presenceKey, entries] of Object.entries(stateMap)) {
      const list = Array.isArray(entries) ? entries : [];
      for (const rawEntry of list) {
        if (!rawEntry || typeof rawEntry !== 'object') continue;
        if (rawEntry.role && rawEntry.role !== 'bridge') continue;
        const deviceId = String(rawEntry.deviceId || presenceKey || '').trim();
        const machineName = String(rawEntry.machineName || rawEntry.deviceName || '').trim();
        const bridgeVersion = String(rawEntry.appVersion || '').trim();
        const targetList = Array.isArray(rawEntry.targets) && rawEntry.targets.length
          ? rawEntry.targets
          : (rawEntry.targetId ? [rawEntry] : []);
        for (const t of targetList) {
          if (!t || !t.targetId) continue;
          const tele = t.telemetry && typeof t.telemetry === 'object' ? t.telemetry : {};
          byTargetId.set(String(t.targetId), {
            targetId: String(t.targetId),
            printerId: String(t.printerId || ''),
            deviceId,
            printerName: String(t.printerName || rawEntry.printerName || 'Impresora'),
            machineName,
            bridgeVersion,
            targetProcessName: String(t.targetProcessName || t.processName || ''),
            appRunning: Boolean(t.appRunning ?? t.letopRunning),
            uipiBlocked: Boolean(t.uipiBlocked),
            status: String(t.status || rawEntry.status || 'ready'),
            activeJobTitle: String(tele.activeJobTitle || t.letopWindowTitle || t.letopTitle || ''),
            progressPercent: typeof tele.progressPercent === 'number' ? tele.progressPercent : null,
            detectedStatusText: String(tele.detectedStatusText || ''),
            printTimeEstimate: tele.printTimeEstimate && typeof tele.printTimeEstimate === 'object' ? tele.printTimeEstimate : null,
            activeAlert: t.activeAlert || null,
            updatedAt: String(t.updatedAt || rawEntry.updatedAt || new Date().toISOString()),
            livePresence: true,
          });
        }
      }
    }
    return Array.from(byTargetId.values());
  }

  let cachedRipIntel = { at: 0, ripDiskLogs: { scannedDirs: [], sourcesFound: [], entries: [], prnFiles: [] }, alerts: [] };
  let ripIntelPromise = null;
  const reportedRipAlertSignatures = new Map();

  async function getCachedRipIntelligenceAsync({ force = false, notifyNew = false } = {}) {
    const now = Date.now();
    if (!force && now - cachedRipIntel.at < 60_000) {
      return cachedRipIntel;
    }
    if (ripIntelPromise && !force) {
      return ripIntelPromise;
    }
    ripIntelPromise = (async () => {
      try {
        const watchFolders = (Array.isArray(config.hotFolders)
          ? config.hotFolders.map((h) => (typeof h === 'string' ? h : (h?.path || h?.dirPath || h?.folderPath || '')))
          : []
        ).filter(Boolean);
        const ripDiskLogs = await readRecentRipDiskLogsAsync({
          exePath: config.targetProfile?.exePath || config.letopExePath || '',
          watchFolders,
          maxEntries: 35,
        });
        const alerts = extractCriticalRipAlerts(ripDiskLogs);
        cachedRipIntel = { at: Date.now(), ripDiskLogs, alerts };

        if (notifyNew && alerts.length > 0) {
          const checkNow = Date.now();
          for (const al of alerts) {
            const prevAt = reportedRipAlertSignatures.get(al.signature) || 0;
            if (checkNow - prevAt < 10 * 60_000) continue;
            reportedRipAlertSignatures.set(al.signature, checkNow);
            appendLog('warn', `[Alerta RIP ${al.category}] ${al.source}: ${al.message}`);
            if (al.severity === 'critical' && Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
              try {
                new Notification({
                  title: `Alerta RIP: ${al.category}`,
                  body: `${al.source}: ${al.message.slice(0, 140)}`,
                  silent: false,
                }).show();
              } catch {
                // Non-fatal toast failure
              }
            }
          }
        }
        return cachedRipIntel;
      } finally {
        ripIntelPromise = null;
      }
    })();
    return ripIntelPromise;
  }

  let fleetPrintSessionsCache = { at: 0, rows: [], byJobMatch: new Map() };
  let fleetPrintSessionsPromise = null;

  async function refreshFleetPrintSessionsCacheAsync({ force = false } = {}) {
    const now = Date.now();
    if (!force && now - fleetPrintSessionsCache.at < 5 * 60_000) {
      return fleetPrintSessionsCache;
    }
    if (fleetPrintSessionsPromise && !force) {
      return fleetPrintSessionsPromise;
    }
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
      return fleetPrintSessionsCache;
    }
    fleetPrintSessionsPromise = (async () => {
      try {
        const { data, error } = await supabaseClient
          .from('fleet_print_sessions')
          .select('id, printer_id, printer_name, job_file, order_code, material_code, speed_mode, direction_mode, total_sqm, elapsed_seconds, estimated_seconds, effective_sqm_per_hour, started_at, completed_at')
          .eq('organization_id', config.organizationId)
          .eq('branch_id', config.branchId)
          .order('completed_at', { ascending: false })
          .limit(80);
        if (!error && Array.isArray(data)) {
          getPrintTimeLearner().hydrateFromFleetSessions(data);
          const byJobMatch = new Map();
          for (const row of data) {
            const norm = normalizeJobNameForMatch(row?.job_file || '');
            if (norm && !byJobMatch.has(norm)) {
              byJobMatch.set(norm, row);
            }
          }
          fleetPrintSessionsCache = { at: Date.now(), rows: data, byJobMatch };
        } else {
          fleetPrintSessionsCache.at = Date.now();
        }
      } catch {
        fleetPrintSessionsCache.at = Date.now();
      } finally {
        fleetPrintSessionsPromise = null;
      }
      return fleetPrintSessionsCache;
    })();
    return fleetPrintSessionsPromise;
  }

  function findMatchingLivePrinter(item, activePrinters) {
    if (!item || !Array.isArray(activePrinters) || !activePrinters.length) return null;
    const itemFileNorm = normalizeJobNameForMatch(item.fileName || '');
    const itemTitleNorm = normalizeJobNameForMatch(item.jobTitle || '');
    if (!itemFileNorm && !itemTitleNorm) return null;
    for (const lp of activePrinters) {
      if (lp.norm === itemFileNorm || (itemTitleNorm && lp.norm === itemTitleNorm)) {
        return lp;
      }
    }
    for (const lp of activePrinters) {
      if (lp.norm.length >= 6 && itemFileNorm.length >= 6 && (itemFileNorm.includes(lp.norm) || lp.norm.includes(itemFileNorm))) {
        return lp;
      }
    }
    return null;
  }

  function enrichSnapshotWithPrnMatches(snap) {
    if (!snap || !Array.isArray(snap.items) || !snap.items.length) return snap;
    try {
      if (Date.now() - cachedRipIntel.at >= 60_000) {
        void getCachedRipIntelligenceAsync().catch(() => {});
      }
      if (Date.now() - fleetPrintSessionsCache.at >= 5 * 60_000) {
        void refreshFleetPrintSessionsCacheAsync().catch(() => {});
      }
      const prnFiles = Array.isArray(cachedRipIntel?.ripDiskLogs?.prnFiles) ? cachedRipIntel.ripDiskLogs.prnFiles : [];
      const matched = prnFiles.length ? matchPrnFilesToArts(snap.items, prnFiles) : { matchedCount: 0, byFileKey: {}, byFileName: {} };

      const learner = getPrintTimeLearner();
      const livePrintersRaw = extractLivePresencePrinters();
      const activePrinters = livePrintersRaw
        .map((lp) => ({
          ...lp,
          norm: normalizeJobNameForMatch(lp.activeJobTitle || ''),
        }))
        .filter((lp) => {
          const pct = typeof lp.progressPercent === 'number' ? lp.progressPercent : null;
          const isActivePrinting = lp.status === 'printing' || (pct !== null && pct > 0 && pct < 100);
          return Boolean(lp.norm) && isActivePrinting;
        });

      let activePrintingCount = 0;
      const items = snap.items.map((item) => {
        const prnHit = (item.fileKey && matched.byFileKey[item.fileKey])
          || (item.fileName && matched.byFileName[item.fileName.toLowerCase()]);
        const next = prnHit ? { ...item, ...prnHit } : { ...item };

        if (next.status !== 'printed') {
          const liveHit = findMatchingLivePrinter(next, activePrinters);
          const forecast = Number(next.totalSqm) > 0
            ? learner.estimateArtDuration({
                materialCode: next.materialCode || 'OTRO',
                totalSqm: Number(next.totalSqm),
                printerId: liveHit?.printerId || '*',
                speedMode: liveHit?.printTimeEstimate?.speedMode || 'normal',
                directionMode: liveHit?.printTimeEstimate?.directionMode || 'bidirect',
              })
            : null;
          if (forecast) next.printTimeForecast = forecast;

          if (liveHit) {
            activePrintingCount += 1;
            const pte = liveHit.printTimeEstimate || {};
            const pct = typeof liveHit.progressPercent === 'number' ? Number(liveHit.progressPercent.toFixed(1)) : 0;
            let etaSeconds = typeof pte.etaSeconds === 'number' ? pte.etaSeconds : null;
            if (etaSeconds === null && forecast?.estimatedSeconds && pct < 100) {
              etaSeconds = Math.max(1, Math.round(forecast.estimatedSeconds * ((100 - pct) / 100)));
            }
            next.livePrint = {
              printerId: liveHit.printerId || '',
              printerName: liveHit.printerName || 'Impresora',
              machineName: liveHit.machineName || '',
              activeJobTitle: liveHit.activeJobTitle || '',
              progressPercent: pct,
              etaSeconds,
              etaText: etaSeconds !== null ? formatDurationHuman(etaSeconds) : (pte.etaText || '--'),
              elapsedSeconds: typeof pte.elapsedSeconds === 'number' ? pte.elapsedSeconds : null,
              elapsedText: pte.elapsedText || (typeof pte.elapsedSeconds === 'number' ? formatDurationHuman(pte.elapsedSeconds) : ''),
              speedMode: pte.speedMode || '',
              directionMode: pte.directionMode || '',
            };
          }
        } else if (fleetPrintSessionsCache.byJobMatch.size) {
          const norm = normalizeJobNameForMatch(next.fileName || next.jobTitle || '');
          const sess = norm ? fleetPrintSessionsCache.byJobMatch.get(norm) : null;
          if (sess && Number(sess.elapsed_seconds) > 0) {
            next.actualPrintDuration = {
              elapsedSeconds: Number(sess.elapsed_seconds),
              elapsedText: formatDurationHuman(Number(sess.elapsed_seconds)),
              printerName: sess.printer_name || '',
              effectiveSqmPerHour: sess.effective_sqm_per_hour ? Number(sess.effective_sqm_per_hour) : null,
            };
          }
        }
        return next;
      });

      return {
        ...snap,
        ripPrnMatchedCount: matched.matchedCount || 0,
        activePrintingCount,
        items,
      };
    } catch {
      return snap;
    }
  }

  async function resolveRemotePcClient(targetDeviceId, { requireExplorerAllowed = true } = {}) {
    const cleanId = String(targetDeviceId || '').trim();
    if (!isUuid(cleanId)) {
      return { ok: false, message: 'Selecciona una PC destino válida.' };
    }
    if (cleanId === config.deviceId) {
      if (requireExplorerAllowed && config.allowRemotePcExplorer === false) {
        return { ok: false, message: 'El Explorador Remoto de Archivos está desactivado en Ajustes de esta PC.' };
      }
      const port = Number(config.remoteGatewayPort) || DEFAULT_GATEWAY_PORT;
      const token = String(config.remoteGatewayToken || '').trim();
      if (!token) return { ok: false, message: 'Gateway local sin token configurado.' };
      if (remoteFileGateway) {
        await remoteFileGateway.start(port);
      }
      return {
        ok: true,
        host: '127.0.0.1',
        port,
        pcName: config.deviceName || os.hostname() || 'Esta PC',
        client: createRemotePcExplorerClient({ baseUrl: `http://127.0.0.1:${port}`, token }),
      };
    }

    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
      return { ok: false, message: 'Sin conexión a sucursal en Supabase.' };
    }

    const { data: userData } = await supabaseClient.auth.getUser().catch(() => ({ data: null }));
    const isLocalSuperadminDevice = SUPERADMIN_DEVICE_IDS.has(String(config.deviceId || '').trim());
    const senderEmail = String(
      config.googleProfile?.userEmail
      || (isLocalSuperadminDevice ? 'estebanico10@gmail.com' : '')
      || userData?.user?.email
      || ''
    ).trim();

    const [{ data: targetDev }, { data: tel }] = await Promise.all([
      supabaseClient
        .from('printer_controller_devices')
        .select('id, display_name, owner_email')
        .eq('id', cleanId)
        .maybeSingle(),
      supabaseClient
        .from('fleet_device_telemetry')
        .select('device_id, hostname, lan_ip, tailscale_ip, tailscale_online, gateway_port, gateway_token, pc_explorer_allowed, updated_at')
        .eq('device_id', cleanId)
        .maybeSingle(),
    ]);

    const perm = canSenderDispatchToTarget({
      senderEmail,
      targetOwnerEmail: targetDev?.owner_email || '',
      targetDeviceId: cleanId,
      superadminDeviceIds: SUPERADMIN_DEVICE_IDS,
    });
    if (!perm.allowed) {
      return { ok: false, message: perm.message };
    }
    if (!tel) {
      return { ok: false, message: 'La PC seleccionada aún no reporta telemetría en línea.' };
    }
    if (requireExplorerAllowed && tel.pc_explorer_allowed === false) {
      return {
        ok: false,
        message: `${targetDev?.display_name || tel.hostname || 'Esa PC'} desactivó el permiso de Explorador Remoto en Ajustes.`,
      };
    }

    const port = Number(tel.gateway_port) || DEFAULT_GATEWAY_PORT;
    const token = String(tel.gateway_token || '').trim();
    if (!token) {
      return {
        ok: false,
        message: `${targetDev?.display_name || tel.hostname || 'Esa PC'} aún usa una versión anterior sin Explorador Remoto o no publicó token.`,
      };
    }

    const candidates = [tel.lan_ip, tel.tailscale_ip]
      .map((h) => String(h || '').trim())
      .filter(Boolean);
    if (!candidates.length) {
      return { ok: false, message: 'La PC destino no reporta IP LAN ni Tailscale.' };
    }

    let chosenHost = '';
    const probes = await Promise.all(
      candidates.map(async (h) => ({ host: h, probe: await checkTcpPort(h, port, 900) }))
    );
    const reachable = probes
      .filter((p) => p.probe?.reachable || p.probe?.open)
      .sort((a, b) => Number(a.probe?.latencyMs || 999) - Number(b.probe?.latencyMs || 999));
    chosenHost = reachable[0]?.host || candidates[0];

    return {
      ok: true,
      host: chosenHost,
      port,
      pcName: targetDev?.display_name || tel.hostname || 'PC Remota',
      client: createRemotePcExplorerClient({ baseUrl: `http://${chosenHost}:${port}`, token }),
    };
  }

  function registerIpcHandlers() {
    ipcMain.handle('bridge:get-daily-print-log', async (_event, options = {}) => {
      const todayKey = getLocalDateKey();
      const weekDays = buildWeekDaysCatalog(7);
      const availableMonths = buildMonthsCatalog(6);
      const reqMode = options?.mode === 'month' ? 'month' : (options?.mode === 'week' ? 'week' : 'day');
      const selectedDateKey = /^\d{4}-\d{2}-\d{2}$/.test(String(options?.dateKey || '').trim())
        ? String(options.dateKey).trim()
        : todayKey;
      const monthDesc = resolveMonthDescriptor(options?.monthKey);
      const selectedMonthKey = monthDesc.monthKey;
      const onlyPrinted = Boolean(options?.onlyPrinted);

      let entries = [];
      if (reqMode === 'day' && selectedDateKey === todayKey) {
        try {
          const printerId = String(config.activePrinterTargetId || config.targetId || config.printerId || '');
          entries = printerId
            ? getDailyPrintLog().list({ printerId, profileId: String(config.activeProgramProfileId || '') })
            : [];
        } catch {
          entries = [];
        }
      }

      const rangeStart = reqMode === 'month'
        ? monthDesc.monthStart
        : (weekDays[weekDays.length - 1]?.dateKey || todayKey);
      const rangeEnd = reqMode === 'month' ? monthDesc.monthEnd : '';

      let rawRangeRows = [];
      if (supabaseClient && isUuid(config.organizationId) && isUuid(config.branchId)) {
        try {
          let query = supabaseClient
            .from('fleet_art_queue')
            .select('id,file_name,file_key,job_title,material_code,material_label,width_cm,height_cm,copies,total_sqm,advisor_name,designer_name,tags,finish_tags,order_code,is_urgent,status,queue_date,printed_at,printed_folder,detected_at,thumb_path,tiff_meta')
            .eq('organization_id', config.organizationId)
            .eq('branch_id', config.branchId)
            .neq('status', 'archived');
          if (rangeEnd) {
            const endParts = rangeEnd.split('-').map(Number);
            const nextAfterEnd = new Date(Date.UTC(endParts[0], endParts[1] - 1, endParts[2] + 1, 6, 0, 0));
            const printedUpperIso = nextAfterEnd.toISOString();
            query = query.or(
              `and(queue_date.gte.${rangeStart},queue_date.lte.${rangeEnd}),and(printed_at.gte.${rangeStart}T00:00:00Z,printed_at.lte.${printedUpperIso})`
            );
          } else {
            query = query.or(`queue_date.gte.${rangeStart},printed_at.gte.${rangeStart}T00:00:00Z`);
          }
          const { data } = await query
            .order('detected_at', { ascending: true })
            .limit(reqMode === 'month' ? 3000 : 500);
          if (Array.isArray(data)) rawRangeRows = data;
        } catch {
          rawRangeRows = [];
        }
      }

      const snapByKey = new Map();
      const snapByName = new Map();
      try {
        if (artQueueService && typeof artQueueService.getSnapshot === 'function') {
          const snap = await artQueueService.getSnapshot();
          const snapItems = Array.isArray(snap?.items) ? snap.items : [];
          for (const it of snapItems) {
            if (it?.fileKey) snapByKey.set(it.fileKey, it);
            const nm = String(it?.fileName || '').trim().toLowerCase();
            if (nm && !snapByName.has(nm)) snapByName.set(nm, it);
          }
          if (!rawRangeRows.length && snapItems.length) {
            rawRangeRows = snapItems
              .filter((it) => {
                const dk = it.printedAt ? getLocalDateKey(new Date(it.printedAt)) : (it.queueDate || todayKey);
                if (dk < rangeStart) return false;
                if (rangeEnd && dk > rangeEnd) return false;
                return true;
              })
              .map((it) => ({
                id: it.id || it.fileKey,
                file_name: it.fileName,
                file_key: it.fileKey,
                job_title: it.jobTitle,
                material_code: it.materialCode,
                material_label: it.materialLabel,
                width_cm: it.widthCm,
                height_cm: it.heightCm,
                copies: it.copies,
                total_sqm: it.totalSqm,
                advisor_name: it.advisorName,
                designer_name: it.designerName,
                tags: it.tags,
                finish_tags: it.finishTags,
                order_code: it.orderCode,
                is_urgent: it.isUrgent,
                status: it.status,
                queue_date: it.queueDate || todayKey,
                printed_at: it.printedAt,
                printed_folder: it.printedFolder,
                detected_at: it.detectedAt,
                thumb_path: it.thumbPath || it.localThumbPath || '',
                tiff_meta: it.tiffMeta || {},
              }));
          }
        }
      } catch {
        // Non-fatal snapshot enrichment
      }

      const artCacheRoot = path.join(app.getPath('userData'), 'art-cache');
      const normalizedRows = rawRangeRows.map((q) => {
        const hit = (q?.file_key && snapByKey.get(q.file_key))
          || snapByName.get(String(q?.file_name || '').trim().toLowerCase());
        const sqm = computeQueueItemSqm(q);
        const inkEst = q?.tiff_meta?.inkEstimate || hit?.tiffMeta?.inkEstimate || null;
        const inkMl = Number(inkEst?.totalMl || 0);
        const chMl = inkEst?.channelsMl || null;
        const chPct = inkEst?.channels || null;
        const cleanDesigner = sanitizeDesignerLabel(q?.designer_name || hit?.designerName || '');
        const qDate = q?.queue_date || todayKey;
        let thumbPath = hit?.localThumbPath || hit?.thumbPath || q?.thumb_path || '';
        if (q?.file_key) {
          const cachedWebp = path.join(artCacheRoot, qDate, `${q.file_key}.webp`);
          if (fs.existsSync(cachedWebp)) thumbPath = cachedWebp;
        }
        const effectiveDateKey = q?.status === 'printed' && q?.printed_at
          ? getLocalDateKey(new Date(q.printed_at))
          : (q?.queue_date || (q?.detected_at ? getLocalDateKey(new Date(q.detected_at)) : todayKey));

        const tagSet = new Set();
        if (q?.advisor_name) tagSet.add(`Asesor: ${q.advisor_name}`);
        if (cleanDesigner) tagSet.add(`Diseño: ${cleanDesigner}`);
        for (const t of (Array.isArray(q?.finish_tags) ? q.finish_tags : [])) {
          if (t) tagSet.add(String(t));
        }
        for (const t of (Array.isArray(q?.tags) ? q.tags : [])) {
          const s = String(t || '').trim();
          if (!s) continue;
          if (/^Diseñ[oa]:\s*(?:[A-Z]:)?S-1-\d+/i.test(s)) continue;
          tagSet.add(s);
        }
        if (q?.order_code) tagSet.add(`#${q.order_code}`);
        if (q?.printed_folder) tagSet.add(String(q.printed_folder));

        return {
          ...q,
          designer_name: cleanDesigner,
          totalSqm: sqm,
          inkMl: Number.isFinite(inkMl) && inkMl > 0 ? Number(inkMl.toFixed(1)) : 0,
          inkChannelsMl: chMl,
          inkChannelsPct: chPct,
          effectiveDateKey,
          allTags: Array.from(tagSet),
          thumbPath,
          thumbUrl: hit?.thumbUrl || '',
          thumbDataUrl: hit?.thumbDataUrl || '',
          isUrgent: Boolean(q?.is_urgent || hit?.isUrgent),
        };
      });

      const summarizeGroup = (rows) => {
        let totalCopies = 0;
        let totalSqm = 0;
        let totalInkMl = 0;
        let inkC = 0;
        let inkM = 0;
        let inkY = 0;
        let inkK = 0;
        let printedCount = 0;
        let pendingCount = 0;
        const byMat = new Map();
        const byAdv = new Map();
        const byDes = new Map();
        for (const r of rows) {
          const c = Math.max(1, Number(r.copies) || 1);
          const s = Number(r.totalSqm) || 0;
          const ink = Number(r.inkMl) || 0;
          totalCopies += c;
          totalSqm += s;
          totalInkMl += ink;
          if (r.inkChannelsMl && typeof r.inkChannelsMl === 'object') {
            inkC += Number(r.inkChannelsMl.c || 0);
            inkM += Number(r.inkChannelsMl.m || 0);
            inkY += Number(r.inkChannelsMl.y || 0);
            inkK += Number(r.inkChannelsMl.k || 0);
          } else if (ink > 0 && r.inkChannelsPct && typeof r.inkChannelsPct === 'object') {
            const sumPct = Math.max(1, Number(r.inkChannelsPct.c || 0) + Number(r.inkChannelsPct.m || 0) + Number(r.inkChannelsPct.y || 0) + Number(r.inkChannelsPct.k || 0));
            inkC += (ink * Number(r.inkChannelsPct.c || 0)) / sumPct;
            inkM += (ink * Number(r.inkChannelsPct.m || 0)) / sumPct;
            inkY += (ink * Number(r.inkChannelsPct.y || 0)) / sumPct;
            inkK += (ink * Number(r.inkChannelsPct.k || 0)) / sumPct;
          } else if (ink > 0) {
            inkC += ink * 0.25;
            inkM += ink * 0.25;
            inkY += ink * 0.25;
            inkK += ink * 0.25;
          }

          if (r.status === 'printed') printedCount += 1;
          else pendingCount += 1;

          const mat = String(r.material_code || 'OTRO').trim().toUpperCase() || 'OTRO';
          const prevM = byMat.get(mat) || { code: mat, count: 0, copies: 0, sqm: 0, inkMl: 0 };
          prevM.count += 1;
          prevM.copies += c;
          prevM.sqm += s;
          prevM.inkMl += ink;
          byMat.set(mat, prevM);

          const adv = String(r.advisor_name || 'Sin asesor').trim() || 'Sin asesor';
          const prevA = byAdv.get(adv) || { name: adv, count: 0, sqm: 0 };
          prevA.count += 1;
          prevA.sqm += s;
          byAdv.set(adv, prevA);

          const des = sanitizeDesignerLabel(r.designer_name) || 'Sin diseñador';
          const prevD = byDes.get(des) || { name: des, count: 0, sqm: 0 };
          prevD.count += 1;
          prevD.sqm += s;
          byDes.set(des, prevD);
        }
        const safeSqm = totalSqm > 0 ? totalSqm : 1;
        return {
          totalJobs: rows.length,
          printedCount,
          pendingCount,
          totalCopies,
          totalSqm: Number(totalSqm.toFixed(2)),
          totalInkMl: Number(totalInkMl.toFixed(1)),
          totalInkLiters: Number((totalInkMl / 1000).toFixed(2)),
          cmykMl: {
            c: Number(inkC.toFixed(1)),
            m: Number(inkM.toFixed(1)),
            y: Number(inkY.toFixed(1)),
            k: Number(inkK.toFixed(1)),
          },
          materials: Array.from(byMat.values())
            .map((m) => ({
              ...m,
              sqm: Number(m.sqm.toFixed(2)),
              inkMl: Number(m.inkMl.toFixed(1)),
              pct: Number(((m.sqm / safeSqm) * 100).toFixed(1)),
            }))
            .sort((a, b) => b.sqm - a.sqm || b.count - a.count),
          advisors: Array.from(byAdv.values()).map((a) => ({ ...a, sqm: Number(a.sqm.toFixed(2)) })).sort((a, b) => b.sqm - a.sqm).slice(0, 10),
          designers: Array.from(byDes.values()).map((d) => ({ ...d, sqm: Number(d.sqm.toFixed(2)) })).sort((a, b) => b.sqm - a.sqm).slice(0, 10),
        };
      };

      const dayRows = reqMode === 'month'
        ? []
        : normalizedRows
          .filter((r) => r.effectiveDateKey === selectedDateKey)
          .filter((r) => (!onlyPrinted || r.status === 'printed'))
          .sort((a, b) => {
            const ta = Date.parse(String(a.printed_at || a.detected_at || '')) || 0;
            const tb = Date.parse(String(b.printed_at || b.detected_at || '')) || 0;
            return ta - tb || String(a.file_name || '').localeCompare(String(b.file_name || ''), 'es');
          });

      const weekRowsForSummary = reqMode === 'month'
        ? []
        : (onlyPrinted ? normalizedRows.filter((r) => r.status === 'printed') : normalizedRows);
      const byDay = [...weekDays].reverse().map((wd) => {
        const subset = weekRowsForSummary.filter((r) => r.effectiveDateKey === wd.dateKey);
        const sum = summarizeGroup(subset);
        return {
          dateKey: wd.dateKey,
          label: wd.label,
          shortDay: wd.shortDay,
          totalJobs: sum.totalJobs,
          printedCount: sum.printedCount,
          pendingCount: sum.pendingCount,
          totalCopies: sum.totalCopies,
          totalSqm: sum.totalSqm,
          totalInkMl: sum.totalInkMl,
        };
      });
      const weeklySummary = {
        ...summarizeGroup(weekRowsForSummary),
        days: byDay,
        rangeLabel: `${byDay[0]?.label || weekDays[weekDays.length - 1]?.dateKey || todayKey} → ${byDay[byDay.length - 1]?.label || todayKey}`,
      };
      const dailySummary = summarizeGroup(dayRows);

      let monthlySummary = null;
      if (reqMode === 'month') {
        const monthRowsFiltered = normalizedRows
          .filter((r) => {
            const dk = r.effectiveDateKey || '';
            return dk >= monthDesc.monthStart && dk <= monthDesc.monthEnd;
          })
          .filter((r) => (!onlyPrinted || r.status === 'printed'));

        let totalPrintSeconds = 0;
        let sessionSqmSum = 0;
        let sessionCount = 0;
        if (supabaseClient && isUuid(config.organizationId) && isUuid(config.branchId)) {
          try {
            const { data: sessRows } = await supabaseClient
              .from('fleet_print_sessions')
              .select('elapsed_seconds,total_sqm,effective_sqm_per_hour,started_at')
              .eq('organization_id', config.organizationId)
              .eq('branch_id', config.branchId)
              .gte('started_at', `${monthDesc.monthStart}T00:00:00`)
              .lte('started_at', `${monthDesc.monthEnd}T23:59:59.999`)
              .limit(1500);
            for (const s of (Array.isArray(sessRows) ? sessRows : [])) {
              const sec = Number(s?.elapsed_seconds || 0);
              const sqmS = Number(s?.total_sqm || 0);
              if (sec > 0) {
                totalPrintSeconds += sec;
                sessionSqmSum += sqmS;
                sessionCount += 1;
              }
            }
          } catch {
            // Optional print session metrics
          }
        }

        const monthDays = [];
        const weekBuckets = new Map();
        for (let dayNum = 1; dayNum <= monthDesc.daysInMonth; dayNum += 1) {
          const dd = String(dayNum).padStart(2, '0');
          const dKey = `${monthDesc.monthKey}-${dd}`;
          const subset = monthRowsFiltered.filter((r) => r.effectiveDateKey === dKey);
          const sum = summarizeGroup(subset);
          monthDays.push({
            dayNum,
            dateKey: dKey,
            totalJobs: sum.totalJobs,
            printedCount: sum.printedCount,
            totalCopies: sum.totalCopies,
            totalSqm: sum.totalSqm,
            totalInkMl: sum.totalInkMl,
          });
          const wIdx = Math.ceil(dayNum / 7);
          const wStart = (wIdx - 1) * 7 + 1;
          const wEnd = Math.min(monthDesc.daysInMonth, wIdx * 7);
          const prevW = weekBuckets.get(wIdx) || {
            weekNum: wIdx,
            label: `Semana ${wIdx} (${String(wStart).padStart(2, '0')}–${String(wEnd).padStart(2, '0')})`,
            totalJobs: 0,
            printedCount: 0,
            totalCopies: 0,
            totalSqm: 0,
            totalInkMl: 0,
          };
          prevW.totalJobs += sum.totalJobs;
          prevW.printedCount += sum.printedCount;
          prevW.totalCopies += sum.totalCopies;
          prevW.totalSqm += sum.totalSqm;
          prevW.totalInkMl += sum.totalInkMl;
          weekBuckets.set(wIdx, prevW);
        }

        const baseSum = summarizeGroup(monthRowsFiltered);
        const activeDays = monthDays.filter((d) => d.totalJobs > 0 || d.totalSqm > 0).length;
        const dailyAvgSqm = activeDays > 0 ? Number((baseSum.totalSqm / activeDays).toFixed(2)) : 0;
        const totalPrintMinutes = Math.round(totalPrintSeconds / 60);
        const avgSpeedSqmPerHour = totalPrintSeconds >= 60 && sessionSqmSum > 0
          ? Number((sessionSqmSum / (totalPrintSeconds / 3600)).toFixed(2))
          : 0;

        monthlySummary = {
          ...baseSum,
          monthKey: monthDesc.monthKey,
          monthLabel: monthDesc.label,
          rangeLabel: `${monthDesc.monthStart} → ${monthDesc.monthEnd}`,
          daysInMonth: monthDesc.daysInMonth,
          activeDays,
          dailyAvgSqm,
          totalPrintMinutes,
          sessionCount,
          avgSpeedSqmPerHour,
          weeks: Array.from(weekBuckets.values()).map((w) => ({
            ...w,
            totalSqm: Number(w.totalSqm.toFixed(2)),
            totalInkMl: Number(w.totalInkMl.toFixed(1)),
          })),
          days: monthDays,
        };
      }

      let ripDiskLogs = { scannedDirs: [], sourcesFound: [], entries: [], prnFiles: [] };
      try {
        ripDiskLogs = (await getCachedRipIntelligenceAsync({ force: reqMode === 'day' && selectedDateKey === todayKey })).ripDiskLogs;
      } catch {
        // Keep empty disk logs when unreadable
      }
      const ripMatches = matchPrnFilesToArts(dayRows, ripDiskLogs.prnFiles);
      const queueEntries = dayRows.map((q) => {
        const hit = ripMatches.byFileName?.[String(q?.file_name || '').trim().toLowerCase()];
        return hit ? { ...q, ...hit } : q;
      });

      let posOrders = [];
      if (supabaseClient && isUuid(config.organizationId)) {
        try {
          const { data: posData } = await supabaseClient.rpc('get_pos_recent_orders_for_bridge', {
            p_organization_id: config.organizationId,
            p_branch_id: isUuid(config.branchId) ? config.branchId : null,
            p_limit: 80,
          });
          if (Array.isArray(posData?.orders)) {
            posOrders = posData.orders.filter((o) => {
              const rawDt = String(o?.created_at || o?.order_date || '');
              if (!rawDt) return true;
              const d = rawDt.slice(0, 10);
              if (reqMode === 'month') return d >= monthDesc.monthStart && d <= monthDesc.monthEnd;
              if (reqMode === 'week') return d >= rangeStart;
              return d === selectedDateKey;
            });
          }
        } catch {
          // Optional POS comparison
        }
      }
      let wasteReport = null;
      let ripAlerts = [];
      try {
        const wasteInput = reqMode === 'month'
          ? (onlyPrinted ? normalizedRows.filter((r) => r.status === 'printed') : normalizedRows)
          : (reqMode === 'week' ? weekRowsForSummary : queueEntries);
        wasteReport = computeMaterialWasteReport(wasteInput, posOrders);
        ripAlerts = extractCriticalRipAlerts(ripDiskLogs);
      } catch {
        wasteReport = null;
        ripAlerts = [];
      }

      return {
        ok: true,
        mode: reqMode,
        todayKey,
        selectedDateKey,
        selectedMonthKey,
        onlyPrinted,
        weekDays,
        availableMonths,
        entries,
        queueEntries,
        dailySummary,
        weeklySummary,
        monthlySummary,
        ripDiskLogs,
        wasteReport,
        ripAlerts,
      };
    });

    ipcMain.handle('bridge:export-daily-report', async (_event, payload = {}) => {
      try {
        return await exportDailyReport(
          {
            ...payload,
            branchLabel: payload?.branchLabel || config.branchName || 'Visual Corp · Milagro',
            deviceLabel: payload?.deviceLabel || config.deviceName || os.hostname() || 'Estación local',
          },
          {
            BrowserWindow,
            dialog,
            shell,
            parentWindow: mainWindow && !mainWindow.isDestroyed() ? mainWindow : null,
          }
        );
      } catch (error) {
        return { ok: false, message: error?.message || 'No se pudo exportar el reporte.' };
      }
    });

    ipcMain.handle('bridge:export-art-registry', async (_event, payload = {}) => {
      try {
        const vaultSummaries = payload?.vaultSummaries
          || (artQueueService && typeof artQueueService.getVaultSummaries === 'function'
            ? artQueueService.getVaultSummaries()
            : {});
        return await exportArtRegistry(
          {
            ...payload,
            vaultSummaries,
            branchLabel: payload?.branchLabel || config.branchName || 'Visual Corp · Milagro',
            deviceLabel: payload?.deviceLabel || config.deviceName || os.hostname() || 'Estación local',
          },
          {
            dialog,
            shell,
            parentWindow: mainWindow && !mainWindow.isDestroyed() ? mainWindow : null,
          }
        );
      } catch (error) {
        return { ok: false, message: error?.message || 'No se pudo exportar el registro de artes.' };
      }
    });
    ipcMain.handle('bridge:get-state', async () => {
      await refreshAppStatus();
      return getSnapshot();
    });

    ipcMain.handle('bridge:select-printer-target', async (_event, rawTargetId) => {
      if (activeRemoteCommandId) {
        return { ok: false, message: 'Espera a que termine el comando remoto antes de cambiar de impresora.', state: getSnapshot() };
      }
      const targetKey = String(rawTargetId || '').trim();
      const target = getPrinterTarget(targetKey);
      if (!target || !activatePrinterTarget(targetKey, { persist: true })) {
        return { ok: false, message: 'La impresora seleccionada ya no está disponible en este puente.', state: getSnapshot() };
      }
      await refreshAppStatus({ force: true });
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch, { force: true });
      }
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:create-program-profile', async (_event, rawLabel) => {
      const label = String(rawLabel || '').trim().slice(0, 50);
      if (!label) return { ok: false, message: 'Escribe un nombre para el perfil del programa.' };
      const profile = sanitizeProgramProfile({
        id: `prog-${crypto.randomUUID()}`,
        label,
        ripPresetId: 'custom',
        targetProfile: { processName: '', className: '', windowMatch: '', exePath: '' },
        clickAnchor: 'offset',
        points: {},
        customMacros: [],
        macroSequences: [],
        triggerBindings: [],
      });
      const profiles = [...config.programProfiles, profile];
      persistConfig({ ...config, programProfiles: profiles, activeProgramProfileId: profile.id });
      appendLog('info', `Perfil de programa creado: "${label}". Calibra sus botones antes de usarlo.`);
      if (realtimeChannel && supabaseState === 'connected') await publishPresence(connectionEpoch, { force: true });
      return { ok: true, profile, state: getSnapshot() };
    });

    ipcMain.handle('bridge:select-program-profile', async (_event, rawId) => {
      const id = String(rawId || '').trim();
      const profile = config.programProfiles.find((item) => item.id === id);
      if (!profile) return { ok: false, message: 'El perfil de programa ya no existe.', state: getSnapshot() };
      persistConfig({ ...config, activeProgramProfileId: id });
      appendLog('info', `Perfil activo: "${profile.label}".`);
      if (realtimeChannel && supabaseState === 'connected') await publishPresence(connectionEpoch, { force: true });
      await refreshAppStatus({ force: true });
      return { ok: true, profile, state: getSnapshot() };
    });

    ipcMain.handle('bridge:delete-program-profile', async (_event, rawId) => {
      const id = String(rawId || '').trim();
      if (config.programProfiles.length <= 1) {
        return { ok: false, message: 'Debe conservar al menos un perfil de programa.', state: getSnapshot() };
      }
      const profile = config.programProfiles.find((item) => item.id === id);
      if (!profile) return { ok: false, message: 'El perfil de programa ya no existe.', state: getSnapshot() };
      if (profile.remoteManaged) {
        return { ok: false, message: 'Este perfil se administra desde la consola web de la sucursal.', state: getSnapshot() };
      }
      const profiles = config.programProfiles.filter((item) => item.id !== id);
      const nextActive = id === config.activeProgramProfileId ? profiles[0] : profiles.find((item) => item.id === config.activeProgramProfileId);
      const next = {
        ...config,
        programProfiles: profiles,
        activeProgramProfileId: nextActive.id,
        targetProfile: { ...nextActive.targetProfile },
        ripPresetId: nextActive.ripPresetId,
        clickAnchor: nextActive.clickAnchor,
        points: structuredCloneSafe(nextActive.points),
        customMacros: structuredCloneSafe(nextActive.customMacros),
        macroSequences: structuredCloneSafe(nextActive.macroSequences),
      };
      persistConfig(next);
      appendLog('warn', `Perfil de programa eliminado: "${profile.label}".`);
      if (realtimeChannel && supabaseState === 'connected') await publishPresence(connectionEpoch, { force: true });
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:save-trigger-binding', async (_event, rawBinding) => {
      const binding = sanitizeTriggerBinding(rawBinding);
      if (!binding) return { ok: false, message: 'Revisa el nombre, la clave del trigger y el objetivo.', state: getSnapshot() };
      if (binding.type === 'macro' && !config.customMacros.some((macro) => macro.id === binding.target)) {
        return { ok: false, message: 'La macro elegida no pertenece a este perfil.', state: getSnapshot() };
      }
      if (binding.type === 'sequence' && !config.macroSequences.some((sequence) => sequence.id === binding.target)) {
        return { ok: false, message: 'La secuencia elegida no pertenece a este perfil.', state: getSnapshot() };
      }
      const list = [...(config.triggerBindings || [])];
      const duplicate = list.find((item) => item.triggerKey.toLowerCase() === binding.triggerKey.toLowerCase() && item.id !== binding.id);
      if (duplicate) return { ok: false, message: `La clave "${binding.triggerKey}" ya está asignada a "${duplicate.label}".`, state: getSnapshot() };
      const index = list.findIndex((item) => item.id === binding.id);
      if (index >= 0) list[index] = binding;
      else list.push(binding);
      persistConfig({ ...config, triggerBindings: list });
      if (realtimeChannel && supabaseState === 'connected') await publishPresence(connectionEpoch, { force: true });
      return { ok: true, binding, state: getSnapshot() };
    });

    ipcMain.handle('bridge:delete-trigger-binding', async (_event, rawId) => {
      const id = String(rawId || '').trim();
      const list = (config.triggerBindings || []).filter((item) => item.id !== id);
      persistConfig({ ...config, triggerBindings: list });
      if (realtimeChannel && supabaseState === 'connected') await publishPresence(connectionEpoch, { force: true });
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:apply-setup', async (_event, raw) => {
      try {
        await enrollBridge(raw);
        const state = getSnapshot();
        const isOnline = state.supabase.state === 'connected';
        return {
          ok: true,
          message: isOnline
            ? 'Puente emparejado y en línea con su sucursal.'
            : `Dispositivo emparejado; conexión aún no confirmada. ${state.supabase.message}`,
          state,
        };
      } catch (error) {
        appendLog('warn', error.message);
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:save-config', async (_event, partial) => {
      try {
        if (!partial || typeof partial !== 'object') {
          throw new Error('Datos de configuración inválidos.');
        }

        const prevUrl = config.supabaseUrl;
        const prevKey = config.supabaseKey;
        const prevDeviceName = config.deviceName;
        const prevPrinterName = config.printerName;
        const enrolled = isUuid(config.organizationId) && isUuid(config.branchId) && isUuid(config.deviceId);
        const requestedUrl = partial.supabaseUrl === undefined
          ? prevUrl
          : (String(partial.supabaseUrl || '').trim().replace(/\/+$/, '') || DEFAULT_SUPABASE_URL);
        const requestedKey = partial.supabaseKey === undefined
          ? prevKey
          : (String(partial.supabaseKey || '').trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY);
        if (enrolled && (requestedUrl !== prevUrl || requestedKey !== prevKey)) {
          throw new Error('La conexión de un puente emparejado no se cambia manualmente. Usa una nueva clave de emparejamiento de un solo uso.');
        }

        const mergedProfile = {
          ...config.targetProfile,
          ...(partial.targetProfile && typeof partial.targetProfile === 'object' ? partial.targetProfile : {}),
        };
        if (partial.letopWindowMatch !== undefined && partial.targetProfile?.windowMatch === undefined) {
          mergedProfile.windowMatch = partial.letopWindowMatch;
        }
        if (partial.letopExePath !== undefined && partial.targetProfile?.exePath === undefined) {
          mergedProfile.exePath = partial.letopExePath;
        }

        if (partial.telemetryRules !== undefined) {
          const check = validateTelemetryRules(partial.telemetryRules);
          if (!check.ok) {
            throw new Error(`Reglas regex de telemetría inválidas: ${check.errors.join(' · ')}`);
          }
        }

        const rawCandidate = {
          ...config,
          deviceName: partial.deviceName !== undefined ? sanitizeDeviceName(partial.deviceName) : config.deviceName,
          printerName: partial.printerName !== undefined ? partial.printerName : config.printerName,
          supabaseUrl: partial.supabaseUrl !== undefined ? partial.supabaseUrl : config.supabaseUrl,
          supabaseKey: partial.supabaseKey !== undefined ? partial.supabaseKey : config.supabaseKey,
          ripPresetId: partial.ripPresetId !== undefined ? partial.ripPresetId : config.ripPresetId,
          targetProfile: mergedProfile,
          letopWindowMatch: mergedProfile.windowMatch,
          letopExePath: mergedProfile.exePath,
          clickAnchor: partial.clickAnchor !== undefined ? partial.clickAnchor : config.clickAnchor,
          autoLaunch: partial.autoLaunch !== undefined ? partial.autoLaunch : config.autoLaunch,
          soundOnCommand:
            partial.soundOnCommand !== undefined ? partial.soundOnCommand : config.soundOnCommand,
          voiceTtsEnabled:
            partial.voiceTtsEnabled !== undefined ? partial.voiceTtsEnabled : config.voiceTtsEnabled,
          telemetryEnabled:
            partial.telemetryEnabled !== undefined ? partial.telemetryEnabled : config.telemetryEnabled,
          telemetryRules:
            partial.telemetryRules !== undefined ? partial.telemetryRules : config.telemetryRules,
          logFolderPath: partial.logFolderPath !== undefined ? partial.logFolderPath : config.logFolderPath,
          watchdogEnabled:
            partial.watchdogEnabled !== undefined ? partial.watchdogEnabled : config.watchdogEnabled,
          watchdogKeywords:
            partial.watchdogKeywords !== undefined ? partial.watchdogKeywords : config.watchdogKeywords,
          webcamUrl: partial.webcamUrl !== undefined ? partial.webcamUrl : config.webcamUrl,
          maintenanceMacroId:
            partial.maintenanceMacroId !== undefined ? partial.maintenanceMacroId : config.maintenanceMacroId,
          maintenanceIntervalHours:
            partial.maintenanceIntervalHours !== undefined
              ? partial.maintenanceIntervalHours
              : config.maintenanceIntervalHours,
          pcUsageRole:
            partial.pcUsageRole !== undefined ? sanitizeUsageRole(partial.pcUsageRole) : config.pcUsageRole,
          ripModuleEnabled:
            partial.ripModuleEnabled !== undefined
              ? Boolean(partial.ripModuleEnabled)
              : (partial.pcUsageRole !== undefined
                ? isPrinterStationRole(sanitizeUsageRole(partial.pcUsageRole))
                : config.ripModuleEnabled),
          pcUsageNotes:
            partial.pcUsageNotes !== undefined ? String(partial.pcUsageNotes || '').trim().slice(0, 500) : config.pcUsageNotes,
          autoSwitchProfile:
            partial.autoSwitchProfile !== undefined ? Boolean(partial.autoSwitchProfile) : config.autoSwitchProfile,
          notifyNewPrintArts:
            partial.notifyNewPrintArts === null
              ? null
              : partial.notifyNewPrintArts !== undefined
                ? Boolean(partial.notifyNewPrintArts)
                : config.notifyNewPrintArts,
          artCacheMaxMb:
            partial.artCacheMaxMb !== undefined
              ? Math.max(20, Math.min(500, Math.round(Number(partial.artCacheMaxMb) || 80)))
              : config.artCacheMaxMb,
          artCacheRetentionDays:
            partial.artCacheRetentionDays !== undefined
              ? Math.max(7, Math.min(180, Math.round(Number(partial.artCacheRetentionDays) || 30)))
              : config.artCacheRetentionDays,
          artQueueEnabled:
            partial.artQueueEnabled !== undefined ? Boolean(partial.artQueueEnabled) : config.artQueueEnabled,
          artQueueWorkerEnabled:
            partial.artQueueWorkerEnabled !== undefined ? Boolean(partial.artQueueWorkerEnabled) : config.artQueueWorkerEnabled,
          artQueueWorkerProfile:
            partial.artQueueWorkerProfile !== undefined ? partial.artQueueWorkerProfile : config.artQueueWorkerProfile,
          allowRemotePcExplorer:
            partial.allowRemotePcExplorer !== undefined ? Boolean(partial.allowRemotePcExplorer) : config.allowRemotePcExplorer,
          lanServerEnabled:
            partial.lanServerEnabled !== undefined ? Boolean(partial.lanServerEnabled) : config.lanServerEnabled,
        };

        const cleanedUrl = String(rawCandidate.supabaseUrl || '').trim().replace(/\/+$/, '');
        if (cleanedUrl) {
          const parsedUrl = new URL(cleanedUrl);
          if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
            throw new Error('La URL de Supabase debe iniciar con https:// o http://.');
          }
        }

        const candidate = persistConfig(rawCandidate);
        applyActiveModulesRuntime();
        if (remoteFileGateway) {
          if (candidate.allowRemotePcExplorer !== false || candidate.remoteGatewayEnabled) {
            void remoteFileGateway.start(Number(candidate.remoteGatewayPort) || DEFAULT_GATEWAY_PORT);
          } else if (!candidate.remoteGatewayEnabled) {
            void remoteFileGateway.stop();
          }
        }
        appendLog('info', 'Configuración guardada en userData/config.json.');

        let deviceNameSyncWarning = '';
        const shouldSyncDeviceName =
          (partial.deviceName !== undefined && candidate.deviceName !== prevDeviceName) ||
          (!getAssignedPrinterTargets().length && !candidate.deviceName && partial.printerName !== undefined && candidate.printerName !== prevPrinterName);

        if (shouldSyncDeviceName) {
          const targetRemoteName = candidate.deviceName || (!getAssignedPrinterTargets().length ? candidate.printerName : '') || os.hostname();
          const syncRes = await syncDeviceDisplayNameToSupabase(targetRemoteName, connectionEpoch);
          if (syncRes.ok) {
            pendingDeviceNameSync = false;
          } else {
            if (candidate.deviceName) pendingDeviceNameSync = true;
            if (!syncRes.skipped && syncRes.message) {
              deviceNameSyncWarning = syncRes.message;
            }
          }
        }

        const connectionChanged =
          prevUrl !== candidate.supabaseUrl ||
          prevKey !== candidate.supabaseKey;

        if (connectionChanged) {
          await connectSupabase();
        } else {
          await refreshAppStatus({ force: true });
          if (realtimeChannel && supabaseState === 'connected') {
            await publishPresence(connectionEpoch, { force: shouldSyncDeviceName });
          }
        }

        return {
          ok: true,
          message: deviceNameSyncWarning
            ? `Guardado localmente, pero no se pudo sincronizar con la Suite: ${deviceNameSyncWarning}`
            : 'Configuración guardada.',
          deviceNameSyncWarning: deviceNameSyncWarning || undefined,
          state: getSnapshot(),
        };
      } catch (error) {
        appendLog('error', `Error al guardar configuración: ${error.message}`);
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:list-windows', async () => {
      const res = await enqueueWin32Action(() => callWin32({ mode: 'list_windows' }, 12000));
      if (!res?.ok) {
        return { ok: false, windows: [], message: res?.message || 'No se pudieron listar las ventanas.' };
      }
      return {
        ok: true,
        bridgeElevated: Boolean(res.bridgeElevated),
        windows: Array.isArray(res.windows) ? res.windows : [],
      };
    });

    ipcMain.handle('bridge:select-target-window', async (_event, winInfo) => {
      if (!winInfo || typeof winInfo !== 'object') {
        return { ok: false, message: 'Ventana seleccionada inválida.' };
      }
      const nextProfile = {
        processName: String(winInfo.processName || '').trim(),
        className: String(winInfo.className || '').trim(),
        windowMatch: String(winInfo.title || '').trim().slice(0, 60),
        exePath: String(winInfo.exePath || config.targetProfile?.exePath || '').trim(),
      };
      persistConfig({
        ...config,
        targetProfile: nextProfile,
        letopWindowMatch: nextProfile.windowMatch,
        letopExePath: nextProfile.exePath,
      });
      appendLog(
        'success',
        `Programa objetivo seleccionado: "${nextProfile.windowMatch || nextProfile.processName}" (${
          nextProfile.processName || 'sin proceso'
        }).`
      );
      await refreshAppStatus({ force: true });
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, message: 'Programa objetivo vinculado correctamente.', state: getSnapshot() };
    });

    ipcMain.handle('bridge:focus-app', async () => {
      const res = await enqueueWin32Action(() => callWin32({ mode: 'focus' }, 10000));
      return { ok: Boolean(res?.ok), message: res?.message || '' };
    });

    ipcMain.handle('bridge:pick-exe', async () => {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Seleccionar ejecutable del programa de impresión',
        filters: [
          { name: 'Programas de Windows (.exe)', extensions: ['exe'] },
          { name: 'Todos los archivos', extensions: ['*'] },
        ],
        properties: ['openFile'],
      });
      if (result.canceled || !result.filePaths.length) {
        return { canceled: true, filePath: '' };
      }
      return { canceled: false, filePath: result.filePaths[0] };
    });

    ipcMain.handle('bridge:pick-log-folder', async () => {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Seleccionar carpeta de logs del software RIP / impresión',
        properties: ['openDirectory'],
      });
      if (result.canceled || !result.filePaths.length) {
        return { canceled: true, folderPath: '' };
      }
      const folderPath = result.filePaths[0];
      persistConfig({ ...config, logFolderPath: folderPath });
      await collectTelemetry();
      emitState();
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { canceled: false, folderPath, state: getSnapshot() };
    });

    ipcMain.handle('bridge:refresh-status', async () => {
      const status = await refreshAppStatus({ force: true });
      return { ok: true, letop: status, appStatus: status, state: getSnapshot() };
    });

    ipcMain.handle('bridge:refresh-telemetry', async () => {
      const tele = await collectTelemetry();
      emitState();
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, telemetry: tele, state: getSnapshot() };
    });

    ipcMain.handle('bridge:restart-as-admin', async () => {
      return restartAsAdmin();
    });

    ipcMain.handle('bridge:export-rea-diagnostics', async () => {
      const inspectRes = await enqueueWin32Action(() => callWin32({ mode: 'inspect_app' }, 15000));
      const listRes = await enqueueWin32Action(() => callWin32({ mode: 'list_windows' }, 12000));
      const teleRes = await collectTelemetry();

      const diagnosticPayload = {
        exportedAt: new Date().toISOString(),
        appName: APP_DISPLAY_NAME,
        appVersion: app.getVersion(),
        machineName: os.hostname(),
        printerId: config.printerId,
        printerName: config.printerName,
        bridgeElevated: Boolean(appStatus.bridgeElevated),
        targetProfile: config.targetProfile,
        clickAnchor: config.clickAnchor,
        calibratedPoints: config.points,
        customMacros: config.customMacros,
        appStatus,
        inspectApp: inspectRes,
        telemetry: teleRes,
        visibleWindowsCount: Array.isArray(listRes?.windows) ? listRes.windows.length : 0,
        visibleWindows: Array.isArray(listRes?.windows) ? listRes.windows : [],
      };

      const defaultFileName = `visualcorp-rea-diagnostico-${config.printerId}.json`;
      const saveResult = await dialog.showSaveDialog(mainWindow, {
        title: 'Exportar diagnóstico REA (JSON)',
        defaultPath: path.join(app.getPath('documents'), defaultFileName),
        filters: [{ name: 'JSON', extensions: ['json'] }],
      });

      if (saveResult.canceled || !saveResult.filePath) {
        return { ok: false, canceled: true, message: 'Exportación cancelada.' };
      }

      fs.writeFileSync(saveResult.filePath, JSON.stringify(diagnosticPayload, null, 2), 'utf8');
      appendLog('success', `Diagnóstico REA exportado en ${saveResult.filePath}`);
      return {
        ok: true,
        filePath: saveResult.filePath,
        message: `Diagnóstico REA guardado en ${path.basename(saveResult.filePath)}.`,
      };
    });

    ipcMain.handle('bridge:capture-point', async (_event, buttonKey) => {
      const normalizedKey = String(buttonKey || '').trim();
      if (!VALID_BUTTON_KEYS.has(normalizedKey)) {
        return { ok: false, message: 'Botón no válido para calibración.' };
      }

      const captureResult = await enqueueWin32Action(() => callWin32({ mode: 'capture' }, 15000));

      if (!captureResult?.ok) {
        const msg = captureResult?.message || 'No se pudo capturar el botón en el programa objetivo.';
        appendLog('warn', `Calibración "${normalizedKey}" fallida: ${msg}`);
        return { ok: false, message: msg, state: getSnapshot() };
      }

      if (
        captureResult.insideWindow === false ||
        captureResult.relX < 0 ||
        captureResult.relX > 1 ||
        captureResult.relY < 0 ||
        captureResult.relY > 1
      ) {
        const extra = captureResult.underRootTitle
          ? ` (cursor sobre "${captureResult.underRootTitle}")`
          : '';
        const msg = `El cursor quedó fuera del área cliente de "${captureResult.title}"${extra}. Intenta de nuevo sobre el botón.`;
        appendLog('warn', `Calibración "${normalizedKey}": ${msg}`);
        return { ok: false, message: msg, state: getSnapshot() };
      }

      const nextPoints = {
        ...config.points,
        [normalizedKey]: sanitizePoint({
          relX: captureResult.relX,
          relY: captureResult.relY,
          offsetX: captureResult.offsetX,
          offsetY: captureResult.offsetY,
          clientWidth: captureResult.clientWidth,
          clientHeight: captureResult.clientHeight,
          anchor: config.clickAnchor || 'offset',
          title: captureResult.title,
          childClassName: captureResult.childClassName,
          childText: captureResult.childText,
          capturedAt: new Date().toISOString(),
        }),
      };

      // Also enrich targetProfile automatically if processName/className were empty
      const enrichedProfile = {
        ...config.targetProfile,
        processName: config.targetProfile.processName || captureResult.processName || '',
        className: config.targetProfile.className || captureResult.className || '',
        exePath: config.targetProfile.exePath || captureResult.exePath || '',
      };

      persistConfig({ ...config, targetProfile: enrichedProfile, points: nextPoints });
      appStatus = {
        ...appStatus,
        found: true,
        minimized: false,
        title: captureResult.title || appStatus.title,
        processName: captureResult.processName || appStatus.processName,
        isElevated: Boolean(captureResult.isElevated),
        bridgeElevated: Boolean(captureResult.bridgeElevated),
        uipiBlocked: Boolean(captureResult.uipiBlocked),
        clientWidth: captureResult.clientWidth || appStatus.clientWidth,
        clientHeight: captureResult.clientHeight || appStatus.clientHeight,
        checkedAt: new Date().toISOString(),
      };

      appendLog(
        'success',
        `Botón "${normalizedKey}" calibrado (${captureResult.offsetX},${captureResult.offsetY} px · ${Math.round(
          captureResult.relX * 100
        )}%, ${Math.round(captureResult.relY * 100)}%) en "${captureResult.title}".`
      );
      emitState();
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }

      return { ok: true, point: nextPoints[normalizedKey], state: getSnapshot() };
    });

    ipcMain.handle('bridge:test-point', async (_event, buttonKey) => {
      const normalizedKey = String(buttonKey || '').trim();
      if (!VALID_BUTTON_KEYS.has(normalizedKey)) {
        return { ok: false, message: 'Botón no válido.' };
      }

      const point = config.points?.[normalizedKey];
      if (!point) {
        return { ok: false, message: 'Este botón todavía no está calibrado.' };
      }

      const result = await executePointClick(point);
      const ok = Boolean(result?.ok);
      if (ok) {
        sessionClicks += 1;
        if (normalizedKey === 'play') {
          ensureDailyMetricsReset();
          config.metrics.lastPrintAt = new Date().toISOString();
          persistConfig(config, { silent: true });
        }
      }
      const message = String(result?.message || (ok ? 'Prueba ejecutada.' : 'Falló la prueba de clic.'));
      lastAction = { action: `test:${normalizedKey}`, ok, message, at: new Date().toISOString() };
      const labelMap = { play: 'Play / Print', pause_resume: 'Pausa / Continuar', cancel: 'Cancelar' };
      recordAudit({
        operatorName: 'PC Local',
        source: 'pc',
        action: normalizedKey,
        label: labelMap[normalizedKey] || normalizedKey,
        ok,
        message,
      });
      appendLog(ok ? 'success' : 'error', `Prueba "${normalizedKey}": ${message}`);
      await refreshAppStatus({ force: true });
      emitState();
      return { ok, message, uipiBlocked: Boolean(result?.uipiBlocked), state: getSnapshot() };
    });

    ipcMain.handle('bridge:clear-point', async (_event, buttonKey) => {
      const normalizedKey = String(buttonKey || '').trim();
      if (!VALID_BUTTON_KEYS.has(normalizedKey)) {
        return { ok: false, message: 'Botón no válido.' };
      }
      persistConfig({
        ...config,
        points: {
          ...config.points,
          [normalizedKey]: null,
        },
      });
      appendLog('info', `Calibración borrada para "${normalizedKey}".`);
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:save-macro', async (_event, rawMacro) => {
      const clean = sanitizeMacro(rawMacro);
      if (!clean) {
        return { ok: false, message: 'Ingresa un nombre válido para el botón o macro.' };
      }
      if (clean.type === 'hotkey' && !clean.hotkey) {
        return { ok: false, message: 'Indica el atajo de teclado (ej. Ctrl+P o F5).' };
      }
      if (clean.type === 'open_folder' && !clean.folderPath) {
        return { ok: false, message: 'Selecciona una carpeta válida (sin rutas relativas "..").' };
      }
      if (clean.type === 'system_action' && !clean.systemAction) {
        return { ok: false, message: 'Selecciona una acción de sistema válida.' };
      }
      const list = Array.isArray(config.customMacros) ? [...config.customMacros] : [];
      const existingIdx = list.findIndex((m) => m.id === clean.id);
      if (existingIdx >= 0) {
        list[existingIdx] = {
          ...list[existingIdx],
          ...clean,
          point: clean.type === 'click' ? (clean.point || list[existingIdx].point) : null,
        };
      } else {
        list.push(clean);
      }
      persistConfig({ ...config, customMacros: list });
      appendLog('success', `Botón "${clean.label}" guardado.`);
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, macro: existingIdx >= 0 ? list[existingIdx] : clean, state: getSnapshot() };
    });

    ipcMain.handle('bridge:delete-macro', async (_event, macroId) => {
      const id = String(macroId || '').trim();
      const next = (config.customMacros || []).filter((m) => m.id !== id);
      persistConfig({ ...config, customMacros: next });
      appendLog('info', 'Macro eliminada.');
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:capture-macro-point', async (_event, macroId) => {
      const id = String(macroId || '').trim();
      const list = Array.isArray(config.customMacros) ? [...config.customMacros] : [];
      const idx = list.findIndex((m) => m.id === id);
      if (idx < 0) {
        return { ok: false, message: 'Macro no encontrada.' };
      }

      const captureResult = await enqueueWin32Action(() => callWin32({ mode: 'capture' }, 15000));
      if (!captureResult?.ok) {
        const msg = captureResult?.message || 'No se pudo capturar la posición de la macro.';
        appendLog('warn', `Calibración de macro "${list[idx].label}" fallida: ${msg}`);
        return { ok: false, message: msg, state: getSnapshot() };
      }

      if (captureResult.insideWindow === false) {
        const msg = `El cursor quedó fuera de "${captureResult.title}". Intenta de nuevo sobre el botón.`;
        appendLog('warn', msg);
        return { ok: false, message: msg, state: getSnapshot() };
      }

      list[idx] = {
        ...list[idx],
        type: 'click',
        point: sanitizePoint({
          relX: captureResult.relX,
          relY: captureResult.relY,
          offsetX: captureResult.offsetX,
          offsetY: captureResult.offsetY,
          clientWidth: captureResult.clientWidth,
          clientHeight: captureResult.clientHeight,
          anchor: config.clickAnchor || 'offset',
          title: captureResult.title,
          childClassName: captureResult.childClassName,
          childText: captureResult.childText,
          capturedAt: new Date().toISOString(),
        }),
      };

      persistConfig({ ...config, customMacros: list });
      appendLog('success', `Macro "${list[idx].label}" calibrada en (${captureResult.offsetX},${captureResult.offsetY} px).`);
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, macro: list[idx], state: getSnapshot() };
    });

    ipcMain.handle('bridge:test-macro', async (_event, macroId) => {
      const id = String(macroId || '').trim();
      const res = await executeMacroById(id, { operatorName: 'PC Local', source: 'pc' });
      return { ...res, state: getSnapshot() };
    });

    ipcMain.handle('bridge:pick-folder', async () => {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Seleccionar carpeta para botón rápido',
        properties: ['openDirectory'],
      });
      if (result.canceled || !result.filePaths.length) {
        return { canceled: true, folderPath: '' };
      }
      const normalized = normalizeSafeFolderPath(result.filePaths[0]);
      if (!normalized) {
        return { canceled: false, folderPath: '', ok: false, message: 'Ruta de carpeta inválida.' };
      }
      return { canceled: false, ok: true, folderPath: normalized };
    });

    ipcMain.handle('bridge:toggle-tts', async () => {
      const nextEnabled = !Boolean(config.voiceTtsEnabled);
      persistConfig({ ...config, voiceTtsEnabled: nextEnabled });
      appendLog('info', `Confirmación por voz (TTS) ${nextEnabled ? 'activada' : 'desactivada'}.`);
      emitState();
      return {
        ok: true,
        ttsEnabled: nextEnabled,
        voiceTtsEnabled: nextEnabled,
        message: nextEnabled ? 'Voz (TTS) activada.' : 'Voz (TTS) desactivada.',
        state: getSnapshot(),
      };
    });

    ipcMain.handle('bridge:add-routine-template', async (_event, templateKey) => {
      const applied = applyRoutineTemplate(config.macroSequences || [], templateKey, config.customMacros || []);
      if (!applied.ok) {
        return {
          ok: false,
          duplicate: Boolean(applied.duplicate),
          message: applied.message,
          state: getSnapshot(),
        };
      }
      persistConfig({ ...config, macroSequences: applied.sequences });
      appendLog('success', applied.message);
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return {
        ok: true,
        duplicate: false,
        sequence: applied.sequence,
        message: applied.message,
        state: getSnapshot(),
      };
    });

    ipcMain.handle('bridge:capture-screenshot', async () => {
      const res = await enqueueWin32Action(() => callWin32({ mode: 'screenshot' }, 12000));
      if (res?.ok && res?.screenshotDataUrl) {
        lastScreenshot = {
          screenshotDataUrl: res.screenshotDataUrl,
          width: res.width || 0,
          height: res.height || 0,
          bytes: res.bytes || 0,
          source: res.source || 'window',
          capturedAt: res.capturedAt || new Date().toISOString(),
        };
        emitState();
        return { ok: true, screenshot: lastScreenshot, state: getSnapshot() };
      }

      // Respaldo universal (desktopCapturer): permite capturar vista previa incluso en PCs sin RIP abierto
      if (desktopCapturer?.getSources) {
        try {
          const sources = await desktopCapturer.getSources({
            types: ['screen'],
            thumbnailSize: { width: 960, height: 540 },
          });
          const primary = Array.isArray(sources) && sources[0] ? sources[0] : null;
          if (primary?.thumbnail && !primary.thumbnail.isEmpty()) {
            const jpegBuf = primary.thumbnail.toJPEG(78);
            const sz = primary.thumbnail.getSize();
            lastScreenshot = {
              screenshotDataUrl: `data:image/jpeg;base64,${jpegBuf.toString('base64')}`,
              width: sz?.width || 960,
              height: sz?.height || 540,
              bytes: jpegBuf.length,
              source: 'desktop_fallback',
              capturedAt: new Date().toISOString(),
            };
            emitState();
            return { ok: true, screenshot: lastScreenshot, state: getSnapshot() };
          }
        } catch {
          // Si desktopCapturer falla, devolvemos el mensaje original
        }
      }

      return { ok: false, message: res?.message || 'No se pudo capturar la ventana.', state: getSnapshot() };
    });

    ipcMain.handle('bridge:save-sequence', async (_event, rawSeq) => {
      const clean = sanitizeSequence(rawSeq);
      if (!clean) {
        return { ok: false, message: 'Ingresa un nombre y al menos un paso válido para la secuencia.' };
      }
      const list = Array.isArray(config.macroSequences) ? [...config.macroSequences] : [];
      const idx = list.findIndex((s) => s.id === clean.id);
      if (idx >= 0) {
        list[idx] = clean;
      } else {
        list.push(clean);
      }
      persistConfig({ ...config, macroSequences: list });
      appendLog('success', `Secuencia "${clean.label}" guardada (${clean.steps.length} pasos).`);
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, sequence: clean, state: getSnapshot() };
    });

    ipcMain.handle('bridge:delete-sequence', async (_event, sequenceId) => {
      const id = String(sequenceId || '').trim();
      const next = (config.macroSequences || []).filter((s) => s.id !== id);
      persistConfig({ ...config, macroSequences: next });
      appendLog('info', 'Secuencia multi-paso eliminada.');
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:run-sequence', async (_event, sequenceId) => {
      const id = String(sequenceId || '').trim();
      const res = await executeSequenceById(id, { operatorName: 'PC Local', source: 'pc' });
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ...res, state: getSnapshot() };
    });

    ipcMain.handle('bridge:check-popups', async () => {
      const res = await runWatchdogPoll({ manual: true });
      return { ...res, state: getSnapshot() };
    });

    ipcMain.handle('bridge:dismiss-alert', async () => {
      if (activeAlert?.id) {
        dismissedAlertIds.add(activeAlert.id);
      }
      activeAlert = null;
      emitState();
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, message: 'Alerta descartada.', state: getSnapshot() };
    });

    ipcMain.handle('bridge:register-cleaning', async (_event, options = {}) => {
      const runMacro = Boolean(options?.runMacro);
      const res = await executeMaintenanceCleaning({
        runMacro,
        operatorName: 'PC Local',
        source: 'pc',
      });
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ...res, state: getSnapshot() };
    });

    ipcMain.handle('bridge:log-meters', async (_event, amount) => {
      const ok = addMetersPrinted(amount, { silent: false });
      if (!ok) {
        return { ok: false, message: 'Ingresa una cantidad de m² válida mayor a 0.' };
      }
      const val = Number(amount);
      recordAudit({
        operatorName: 'PC Local',
        source: 'pc',
        action: 'log_meters',
        label: `Registro +${val} m²`,
        ok: true,
        message: `Total hoy: ${config.metrics.metersToday} m²`,
      });
      appendLog('info', `Registrados +${val} m² impresos (hoy: ${config.metrics.metersToday} m²).`);
      emitState();
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, message: `+${val} m² registrados.`, state: getSnapshot() };
    });

    ipcMain.handle('bridge:clear-audit-log', () => {
      config.auditLog = [];
      persistConfig(config);
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:log-waste', async (_event, payload) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        const entry = sanitizeWasteEntry({
          ...src,
          printerName: src.printerName || config.printerName,
          timestamp: new Date().toISOString(),
          dateKey: getLocalDateKey(),
        });
        const nextWaste = [entry, ...(Array.isArray(config.wasteLog) ? config.wasteLog : [])].slice(0, MAX_WASTE_LOG);
        let nextRoll = sanitizeLoadedRoll(config.loadedRoll);
        if (entry.lostMeters > 0 && (nextRoll.mediaName || nextRoll.remainingMeters > 0)) {
          nextRoll = sanitizeLoadedRoll({
            ...nextRoll,
            remainingMeters: Math.max(0, Number((nextRoll.remainingMeters - entry.lostMeters).toFixed(2))),
            updatedAt: new Date().toISOString(),
          });
        }
        persistConfig({ ...config, wasteLog: nextWaste, loadedRoll: nextRoll });
        recordAudit({
          operatorName: entry.operatorName,
          source: entry.source,
          action: 'log_waste',
          label: `Merma: ${entry.reasonLabel}`,
          ok: true,
          message: `${entry.lostMeters} m²${entry.notes ? ` · ${entry.notes}` : ''}`,
        });
        appendLog('warn', `Merma registrada (${entry.reasonLabel}): ${entry.lostMeters} m².`);
        if (realtimeChannel && supabaseState === 'connected') {
          await publishPresence(connectionEpoch, { force: true });
        }
        return { ok: true, entry, message: `Merma registrada (${entry.lostMeters} m²).`, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:clear-waste-log', async () => {
      persistConfig({ ...config, wasteLog: [] });
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch, { force: true });
      }
      return { ok: true, message: 'Historial de mermas limpiado.', state: getSnapshot() };
    });

    ipcMain.handle('bridge:save-shift-checklist', async (_event, payload) => {
      try {
        const entry = sanitizeShiftChecklistEntry({
          ...(payload && typeof payload === 'object' ? payload : {}),
          timestamp: new Date().toISOString(),
          dateKey: getLocalDateKey(),
        });
        const nextList = [entry, ...(Array.isArray(config.shiftChecklists) ? config.shiftChecklists : [])].slice(0, MAX_SHIFT_CHECKLISTS);
        persistConfig({ ...config, shiftChecklists: nextList });
        const shiftWord = entry.shiftType === 'cierre' ? 'Cierre' : 'Apertura';
        recordAudit({
          operatorName: entry.operatorName,
          source: 'pc',
          action: 'shift_checklist',
          label: `Checklist ${shiftWord}`,
          ok: entry.allPassed,
          message: entry.allPassed ? '4/4 puntos OK' : 'Con puntos pendientes',
        });
        appendLog(entry.allPassed ? 'success' : 'warn', `Checklist de ${shiftWord} firmado por ${entry.operatorName} (${entry.allPassed ? '4/4 OK' : 'con observaciones'}).`);
        notifyRendererTts(`Checklist de ${shiftWord} firmado por ${entry.operatorName}.`);
        if (realtimeChannel && supabaseState === 'connected') {
          await publishPresence(connectionEpoch, { force: true });
        }
        return { ok: true, entry, message: `Checklist de ${shiftWord} guardado.`, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:save-hands-free', async (_event, payload) => {
      try {
        const cleanHf = sanitizeHandsFreeConfig(payload);
        persistConfig({ ...config, handsFree: cleanHf }, { silent: true });
        const status = applyHandsFreeShortcuts();
        emitState();
        const msg = !cleanHf.enabled
          ? 'Atajos manos libres desactivados.'
          : status.failed.length
            ? `Guardado con advertencias: ${status.failed.map((f) => `${f.accelerator} (${f.reason})`).join(', ')}`
            : `Manos libres activo (${status.registered.length} atajo(s)).`;
        return { ok: status.failed.length === 0, message: msg, handsFreeStatus: status, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:check-updates', async () => {
      return triggerUpdateCheck(true);
    });

    ipcMain.handle('bridge:install-update', () => {
      if (!app.isPackaged || updateStatus.state !== 'downloaded') {
        return { ok: false, message: 'No hay actualización descargada lista para instalar.' };
      }
      isQuitting = true;
      stopWin32Worker();
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
      return { ok: true };
    });

    ipcMain.handle('bridge:force-restart-and-update', async (_event, payload = {}) => {
      return forceRestartAndUpdate({
        allowPlainRestart: payload?.allowPlainRestart !== false,
      });
    });

    ipcMain.handle('bridge:clear-logs', () => {
      logs.length = 0;
      emitState();
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:apply-rip-preset', async (_event, presetId) => {
      const id = String(presetId || '').trim();
      const preset = RIP_PRESETS.find((p) => p.id === id);
      if (!preset) {
        return { ok: false, message: `Preset RIP "${id}" no encontrado.`, state: getSnapshot() };
      }

      if (preset.id === 'custom') {
        persistConfig({ ...config, ripPresetId: 'custom' });
        appendLog('info', 'Perfil RIP cambiado a modo Personalizado.');
        return { ok: true, message: 'Modo Personalizado activado.', state: getSnapshot() };
      }

      const nextProfile = {
        ...config.targetProfile,
        processName: preset.targetProfile.processName || '',
        className: preset.targetProfile.className || '',
        windowMatch: preset.targetProfile.windowMatch || '',
      };

      persistConfig({
        ...config,
        ripPresetId: preset.id,
        targetProfile: nextProfile,
        letopWindowMatch: nextProfile.windowMatch,
        watchdogKeywords: preset.watchdogKeywords ? [...preset.watchdogKeywords] : config.watchdogKeywords,
        telemetryRules: preset.telemetryRules ? { ...preset.telemetryRules } : config.telemetryRules,
      });
      appendLog('success', `Preset RIP "${preset.name}" aplicado (proceso, Watchdog y regex de telemetría).`);
      await refreshAppStatus({ force: true });
      if (config.telemetryEnabled) {
        await collectTelemetry();
      }
      emitState();
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch, { force: true });
      }
      return { ok: true, preset, message: `Preset "${preset.name}" aplicado.`, state: getSnapshot() };
    });

    ipcMain.handle('bridge:export-printer-profile', async () => {
      try {
        const exportPayload = buildExportablePrinterProfile(config, app.getVersion());
        const safeSlug = String(config.printerName || config.printerId || 'impresora')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 32);
        const defaultFileName = `${safeSlug || 'impresora'}.vcprinter.json`;
        const saveResult = await dialog.showSaveDialog(mainWindow, {
          title: 'Exportar perfil de impresora (.vcprinter.json)',
          defaultPath: path.join(app.getPath('documents'), defaultFileName),
          filters: [
            { name: 'Perfil Impresora Visual Corp (.vcprinter.json)', extensions: ['vcprinter.json', 'json'] },
          ],
        });
        if (saveResult.canceled || !saveResult.filePath) {
          return { ok: false, canceled: true, message: 'Exportación cancelada.' };
        }
        fs.writeFileSync(saveResult.filePath, JSON.stringify(exportPayload, null, 2), 'utf8');
        appendLog('success', `Perfil de impresora exportado (sin credenciales) en ${saveResult.filePath}`);
        return {
          ok: true,
          filePath: saveResult.filePath,
          message: `Perfil exportado en ${path.basename(saveResult.filePath)} (sin credenciales Supabase).`,
        };
      } catch (error) {
        appendLog('error', `Error exportando perfil: ${error.message}`);
        return { ok: false, message: `No se pudo exportar el perfil: ${error.message}` };
      }
    });

    ipcMain.handle('bridge:import-printer-profile', async () => {
      try {
        const openResult = await dialog.showOpenDialog(mainWindow, {
          title: 'Importar perfil de impresora (.vcprinter.json)',
          filters: [
            { name: 'Perfil Impresora Visual Corp (*.vcprinter.json; *.json)', extensions: ['json'] },
          ],
          properties: ['openFile'],
        });
        if (openResult.canceled || !openResult.filePaths.length) {
          return { ok: false, canceled: true, message: 'Importación cancelada.' };
        }
        const rawText = fs.readFileSync(openResult.filePaths[0], 'utf8');
        const parsed = JSON.parse(rawText);
        const merged = mergeImportedPrinterProfile(config, parsed);
        persistConfig(merged);
        appendLog(
          'success',
          `Perfil importado desde ${path.basename(openResult.filePaths[0])} (credenciales locales conservadas).`
        );
        await refreshAppStatus({ force: true });
        if (config.telemetryEnabled) {
          await collectTelemetry();
        }
        emitState();
        if (realtimeChannel && supabaseState === 'connected') {
          await publishPresence(connectionEpoch, { force: true });
        }
        return {
          ok: true,
          message: `Perfil "${config.printerName}" importado correctamente.`,
          state: getSnapshot(),
        };
      } catch (error) {
        appendLog('error', `Error importando perfil: ${error.message}`);
        return { ok: false, message: `No se pudo importar el perfil: ${error.message}`, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:force-reconnect', async () => {
      try {
        reconnectAttempts = 0;
        consecutiveHeartbeatFailures = 0;
        if (!hasPairingConfig()) {
          return { ok: false, message: 'Este equipo aún no tiene configuración de emparejamiento.', state: getSnapshot() };
        }
        appendLog('info', 'Reconexión manual solicitada por el operador.');
        await connectSupabase();
        return {
          ok: supabaseState === 'connected' || supabaseState === 'connecting',
          message: supabaseMessage || 'Reconexión iniciada.',
          state: getSnapshot(),
        };
      } catch (error) {
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:network-online', async () => {
      if (isQuitting || !hasPairingConfig()) {
        return { ok: false, state: getSnapshot() };
      }
      if (supabaseState !== 'connected' || !realtimeChannel || realtimeChannel.state !== 'joined') {
        reconnectAttempts = 0;
        appendLog('info', 'Red Windows disponible de nuevo; reconectando puente...');
        await connectSupabase().catch((error) => {
          appendLog('warn', `No se pudo reconectar al volver la red: ${error.message}`);
          scheduleReconnect('renderer-online');
        });
      } else {
        await sendDeviceHeartbeat(connectionEpoch);
      }
      void reconcileAutoMountShares('network-online');
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:launch-rip', async () => {
      try {
        const exePath = String(config.targetProfile?.exePath || config.letopExePath || '').trim();
        if (!exePath) {
          return { ok: false, message: 'Configura primero la ruta del ejecutable (.exe) en Ajustes.', state: getSnapshot() };
        }
        if (!fs.existsSync(exePath)) {
          return { ok: false, message: `No se encontró el ejecutable en: ${exePath}`, state: getSnapshot() };
        }
        const child = spawn(exePath, [], { detached: true, stdio: 'ignore' });
        child.unref();
        appendLog('success', `Programa RIP lanzado: ${path.basename(exePath)}`);
        setTimeout(() => {
          if (!isQuitting) refreshAppStatus({ force: true }).catch(() => {});
        }, 2500);
        return { ok: true, message: `Iniciando ${path.basename(exePath)}...`, state: getSnapshot() };
      } catch (error) {
        appendLog('error', `No se pudo iniciar el programa RIP: ${error.message}`);
        return { ok: false, message: `No se pudo iniciar el programa: ${error.message}`, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:save-loaded-roll', async (_event, payload) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        const current = sanitizeLoadedRoll(config.loadedRoll);
        let nextRoll;
        if (src.deltaMeters !== undefined) {
          const delta = Number(src.deltaMeters);
          if (!Number.isFinite(delta)) {
            return { ok: false, message: 'Cantidad de metros inválida.', state: getSnapshot() };
          }
          const nextRem = Number(Math.max(0, Number(current.remainingMeters || 0) + delta).toFixed(2));
          nextRoll = sanitizeLoadedRoll({
            ...current,
            remainingMeters: nextRem,
            updatedAt: new Date().toISOString(),
          });
        } else {
          nextRoll = sanitizeLoadedRoll({
            ...current,
            mediaName: src.mediaName !== undefined ? src.mediaName : current.mediaName,
            widthMeters: src.widthMeters !== undefined ? src.widthMeters : current.widthMeters,
            totalMeters: src.totalMeters !== undefined ? src.totalMeters : current.totalMeters,
            remainingMeters: src.remainingMeters !== undefined ? src.remainingMeters : current.remainingMeters,
            lowAlertMeters: src.lowAlertMeters !== undefined ? src.lowAlertMeters : current.lowAlertMeters,
            updatedAt: new Date().toISOString(),
          });
        }
        persistConfig({ ...config, loadedRoll: nextRoll });
        appendLog(
          'info',
          `Rollo actualizado: ${nextRoll.mediaName || 'Sin nombre'} (${nextRoll.remainingMeters} / ${nextRoll.totalMeters} m).`
        );
        if (realtimeChannel && supabaseState === 'connected') {
          await publishPresence(connectionEpoch, { force: true });
        }
        return { ok: true, message: 'Rollo guardado.', state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:export-full-backup', async () => {
      try {
        const backupPayload = buildFullBridgeBackup(config, app.getVersion());
        const safeSlug = String(config.deviceName || config.printerName || os.hostname() || 'puente')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 32);
        const defaultFileName = `VisualCorp-Bridge-Backup-${safeSlug || 'equipo'}.vcbridge-backup.json`;
        const saveResult = await dialog.showSaveDialog(mainWindow, {
          title: 'Exportar respaldo completo del puente (.vcbridge-backup.json)',
          defaultPath: path.join(app.getPath('documents'), defaultFileName),
          filters: [
            { name: 'Respaldo Puente Visual Corp (.vcbridge-backup.json)', extensions: ['vcbridge-backup.json', 'json'] },
          ],
        });
        if (saveResult.canceled || !saveResult.filePath) {
          return { ok: false, canceled: true, message: 'Exportación cancelada.' };
        }
        fs.writeFileSync(saveResult.filePath, JSON.stringify(backupPayload, null, 2), 'utf8');
        appendLog('success', `Respaldo completo exportado (sin llaves secretas) en ${saveResult.filePath}`);
        return {
          ok: true,
          filePath: saveResult.filePath,
          message: `Respaldo completo guardado en ${path.basename(saveResult.filePath)}.`,
        };
      } catch (error) {
        appendLog('error', `Error exportando respaldo completo: ${error.message}`);
        return { ok: false, message: `No se pudo exportar el respaldo: ${error.message}` };
      }
    });

    ipcMain.handle('bridge:import-full-backup', async () => {
      try {
        const openResult = await dialog.showOpenDialog(mainWindow, {
          title: 'Restaurar respaldo completo del puente (.vcbridge-backup.json)',
          filters: [
            { name: 'Respaldo Puente Visual Corp (*.vcbridge-backup.json; *.json)', extensions: ['json'] },
          ],
          properties: ['openFile'],
        });
        if (openResult.canceled || !openResult.filePaths.length) {
          return { ok: false, canceled: true, message: 'Restauración cancelada.' };
        }
        const rawText = fs.readFileSync(openResult.filePaths[0], 'utf8');
        const parsed = JSON.parse(rawText);
        const prevDeviceName = config.deviceName;
        const merged = mergeFullBridgeBackup(config, parsed);
        const savedCfg = persistConfig(merged);
        appendLog(
          'success',
          `Respaldo completo restaurado desde ${path.basename(openResult.filePaths[0])} (sesión de este equipo conservada).`
        );
        if (savedCfg.deviceName && savedCfg.deviceName !== prevDeviceName) {
          const syncRes = await syncDeviceDisplayNameToSupabase(savedCfg.deviceName, connectionEpoch);
          if (!syncRes.ok) pendingDeviceNameSync = true;
        }
        await refreshAppStatus({ force: true });
        if (config.telemetryEnabled) {
          await collectTelemetry();
        }
        emitState();
        if (realtimeChannel && supabaseState === 'connected') {
          await publishPresence(connectionEpoch, { force: true });
        }
        return {
          ok: true,
          message: 'Respaldo completo restaurado correctamente.',
          state: getSnapshot(),
        };
      } catch (error) {
        appendLog('error', `Error restaurando respaldo completo: ${error.message}`);
        return { ok: false, message: `No se pudo restaurar el respaldo: ${error.message}`, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:run-diagnostics', async () => {
      const startedAt = Date.now();
      const { workerOk, samples, diagRes, avgLatencyMs } = await measureWin32Diagnostics({ ignoreBackoff: true });
      const statusNow = await refreshAppStatus({ force: true });
      const minLatencyMs = samples.length ? Math.min(...samples) : null;
      const maxLatencyMs = samples.length ? Math.max(...samples) : null;
      const calibrated = getCalibratedSummary();
      const calibratedCount = Object.values(calibrated).filter(Boolean).length;
      const rulesCheck = validateTelemetryRules(config.telemetryRules);

      const report = {
        ok: Boolean(workerOk && diagRes?.ok),
        measuredAt: new Date().toISOString(),
        totalDurationMs: Date.now() - startedAt,
        worker: {
          active: Boolean(workerOk && workerReady),
          pid: diagRes?.pid || (workerProc ? workerProc.pid : 0),
          samplesMs: samples,
          avgLatencyMs,
          minLatencyMs,
          maxLatencyMs,
        },
        permissions: {
          bridgeElevated: Boolean(diagRes?.bridgeElevated ?? statusNow.bridgeElevated),
          targetElevated: Boolean(statusNow.isElevated),
          uipiBlocked: Boolean(statusNow.uipiBlocked),
        },
        display: {
          dpiAware: Boolean(diagRes?.dpiAware),
          virtualScreen: diagRes?.virtualScreen || null,
          primaryScreen: diagRes?.primaryScreen || null,
          multiMonitorNegativeOrigin: Boolean(diagRes?.multiMonitorNegativeOrigin),
        },
        target: {
          found: Boolean(statusNow.found),
          title: statusNow.title || null,
          processName: statusNow.processName || null,
          calibratedCount,
          allCalibrated: calibratedCount === 3,
        },
        supabase: {
          state: supabaseState,
          organizationId: config.organizationId || '',
          branchId: config.branchId || '',
          printerId: config.printerId || '',
          deviceId: config.deviceId || '',
        },
        telemetryRulesValid: rulesCheck.ok,
      };

      appendLog(
        report.ok ? 'success' : 'warn',
        `Auto-diagnóstico: worker ${report.worker.active ? `OK (${avgLatencyMs}ms avg)` : 'inactivo'}, DPI=${
          report.display.dpiAware ? 'V2' : 'no'
        }, Admin=${report.permissions.bridgeElevated ? 'Sí' : 'No'}, Supabase=${supabaseState}.`
      );
      return { ok: report.ok, report, state: getSnapshot() };
    });

    ipcMain.handle('bridge:run-hardware-audit', async () => {
      const res = await runHardwareAudit();
      if (res?.ok && res.audit && supabaseClient && isUuid(config.deviceId)) {
        try {
          await uploadHardwareAuditToSupabase(res.audit);
        } catch {
          // Non-fatal: local audit still available
        }
      }
      return { ...res, state: getSnapshot() };
    });

    ipcMain.handle('bridge:select-hardware-audit', async (_event, collectedAt) => {
      const key = String(collectedAt || '').trim();
      const found = hardwareAuditHistory.find((item) => item.collectedAt === key);
      if (!found) {
        return { ok: false, message: 'No se encontró ese escaneo en el historial.' };
      }
      lastHardwareAudit = found;
      emitState();
      return { ok: true, audit: found, state: getSnapshot() };
    });

    ipcMain.handle('bridge:save-pc-identity', async (_event, payload = {}) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        const operatorName = String(src.operatorName || '').trim().slice(0, 60);
        const member = operatorName ? findTeamMemberByName(operatorName) : null;
        const pcFriendlyName = sanitizeDeviceName(src.deviceName ?? src.pcFriendlyName);
        const usageRole = src.pcUsageRole
          ? sanitizeUsageRole(src.pcUsageRole)
          : (member?.usageRole ? sanitizeUsageRole(member.usageRole) : config.pcUsageRole);
        const assignedArea = String(src.assignedArea || member?.area || config.assignedArea || '').trim().slice(0, 100);
        const combinedDisplayName = operatorName && pcFriendlyName && !pcFriendlyName.includes(operatorName)
          ? `${pcFriendlyName} (${operatorName})`.slice(0, 80)
          : (pcFriendlyName || operatorName || config.deviceName || os.hostname());

        const savedCfg = persistConfig({
          ...config,
          deviceName: combinedDisplayName,
          operatorName,
          assignedArea,
          pcUsageRole: usageRole,
          ripModuleEnabled:
            typeof src.ripModuleEnabled === 'boolean'
              ? Boolean(src.ripModuleEnabled)
              : isPrinterStationRole(usageRole),
          identityConfirmed: true,
        });
        applyActiveModulesRuntime();
        pendingDeviceNameSync = true;
        if (supabaseClient && isUuid(config.deviceId)) {
          const syncRes = await syncDeviceDisplayNameToSupabase(savedCfg.deviceName, connectionEpoch);
          if (syncRes.ok) pendingDeviceNameSync = false;
        }
        if (realtimeChannel && supabaseState === 'connected') {
          await publishPresence(connectionEpoch, { force: true });
        }
        emitState();
        return { ok: true, message: `Equipo identificado como "${savedCfg.deviceName}".`, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:share-local-folder', async (_event, payload = {}) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        let folderPath = String(src.folderPath || '').trim();
        if (!folderPath && mainWindow) {
          const picked = await dialog.showOpenDialog(mainWindow, {
            title: 'Selecciona la carpeta de esta PC para compartir con Visual Corp',
            properties: ['openDirectory'],
          });
          if (picked.canceled || !picked.filePaths.length) {
            return { ok: false, canceled: true, message: 'Selección cancelada.' };
          }
          folderPath = picked.filePaths[0];
        }
        const shareName = String(src.shareName || path.basename(folderPath || '') || '').trim();
        const defaultLetter = validateDriveLetter(src.defaultLetter || src.letter) || 'W:';

        const shareRes = await shareLocalFolderOverSmb({ folderPath, shareName });
        if (!shareRes.ok) {
          const cleanFolderPath = normalizeSafeFolderPath(folderPath) || (/^[A-Za-z]:\\?$/.test(folderPath) ? `${folderPath[0].toUpperCase()}:\\` : '');
          const folderAccessible = Boolean(cleanFolderPath && fs.existsSync(cleanFolderPath));
          if (!folderAccessible) {
            return shareRes;
          }

          // Fallback: Re-compartir vía Gateway Anti-SMB (HTTP/WebDAV) cuando SMB rechaza unidades de red o falla
          const rawLabel = shareName || `Disco_${cleanFolderPath[0].toUpperCase()}`;
          const slug = rawLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'share';
          const token = ensureRemoteGatewayTokenValue();
          const port = Number(config.remoteGatewayPort) || DEFAULT_GATEWAY_PORT;
          const nextExtras = [
            ...(Array.isArray(config.gatewayExtraShares) ? config.gatewayExtraShares.filter((s) => s.slug !== slug) : []),
            { slug, shareName: rawLabel, folderPath: cleanFolderPath, letter: defaultLetter },
          ];
          persistConfig({
            ...config,
            remoteGatewayEnabled: true,
            remoteGatewayPort: port,
            remoteGatewayToken: token,
            gatewayExtraShares: nextExtras,
          });
          if (remoteFileGateway) {
            const startRes = await remoteFileGateway.start(port);
            if (!startRes.ok) {
              return { ok: false, message: `${shareRes.message} Tampoco pudo iniciar el Gateway alternativo: ${startRes.message}` };
            }
          }
          if (process.platform === 'win32') {
            execFile('netsh.exe', ['advfirewall', 'firewall', 'delete', 'rule', 'name=VisualCorp-FileGateway'], { windowsHide: true }, () => {
              execFile('netsh.exe', ['advfirewall', 'firewall', 'add', 'rule', 'name=VisualCorp-FileGateway', 'dir=in', 'action=allow', 'protocol=TCP', `localport=${port}`], { windowsHide: true }, () => {});
            });
          }

          const ts = await getTailscaleStatus({ forceRefresh: false }).catch(() => null);
          const netSummary = detectLocalNetworkSummary();
          const lanHost = Array.isArray(netSummary?.lanIps) && netSummary.lanIps.length ? netSummary.lanIps[0].address : os.hostname();
          const tailHost = ts?.ip || ts?.tailscaleIp || netSummary?.tailscaleIp || null;
          const gwHost = String(tailHost || lanHost || '').trim();
          const webdavPath = `/webdav-share/${slug}`;

          let cloudRegistered = false;
          if (supabaseClient && isUuid(config.deviceId)) {
            try {
              const { data: rpcRes, error: rpcErr } = await supabaseClient.rpc('register_self_network_share', {
                p_name: String(src.displayLabel || rawLabel).trim(),
                p_share_name: rawLabel,
                p_default_letter: defaultLetter,
                p_lan_host: lanHost,
                p_tailscale_host: tailHost,
                p_notes: `Re-compartido vía Gateway Anti-SMB desde ${config.deviceName || os.hostname()} (${cleanFolderPath}) [Gateway Anti-SMB: ${webdavPath}]`,
              });
              const registeredShareId = rpcRes?.shareId || rpcRes?.share_id || null;
              if (!rpcErr && rpcRes?.ok && registeredShareId) {
                cloudRegistered = true;
                await supabaseClient.rpc('publish_self_gateway_state', {
                  p_share_id: registeredShareId,
                  p_share_name: rawLabel,
                  p_gateway_enabled: true,
                  p_gateway_host: gwHost,
                  p_gateway_port: port,
                  p_gateway_token: token,
                });
              }
            } catch {
              // Ignore cloud registration errors
            }
          }
          cachedGatewayShare = { at: 0, target: null };
          emitState();
          appendLog('info', `Re-compartición Anti-SMB activa para "${rawLabel}" en ${gwHost}:${port}${webdavPath}`);
          return {
            ok: true,
            mode: 'gateway_reshare',
            shareName: rawLabel,
            slug,
            webdavPath,
            cloudRegistered,
            message: `SMB no permitió re-compartir "${cleanFolderPath}", pero se publicó automáticamente por Gateway Anti-SMB (${gwHost}:${port}${webdavPath}). Las demás PCs pueden montarlo con «Montar W: (Anti-SMB / Rclone)» o «Remontar».`,
          };
        }

        let cloudRegistered = false;
        let cloudMsg = '';
        if (supabaseClient && isUuid(config.deviceId)) {
          try {
            const { data: rpcRes, error: rpcErr } = await supabaseClient.rpc('register_self_network_share', {
              p_name: String(src.displayLabel || shareRes.shareName).trim(),
              p_share_name: shareRes.shareName,
              p_default_letter: defaultLetter,
              p_lan_host: shareRes.lanHost,
              p_tailscale_host: shareRes.tailscaleHost,
              p_notes: `Compartido desde ${config.deviceName || os.hostname()} (${folderPath})`,
            });
            if (!rpcErr && rpcRes?.ok) {
              cloudRegistered = true;
            } else {
              cloudMsg = rpcErr?.message || rpcRes?.error || 'No registrado en Supabase.';
            }
          } catch (err) {
            cloudMsg = err?.message || 'Error registrando en Supabase.';
          }
        }
        appendLog('info', `Carpeta compartida SMB "${shareRes.shareName}" (${cloudRegistered ? 'publicada en Suite' : 'solo local'}).`);
        return {
          ok: true,
          ...shareRes,
          cloudRegistered,
          message: cloudRegistered
            ? `Carpeta "${shareRes.shareName}" compartida y publicada para toda la empresa (LAN: ${shareRes.lanHost}${shareRes.tailscaleHost ? `, Tailscale: ${shareRes.tailscaleHost}` : ''}).`
            : `${shareRes.message}${cloudMsg ? ` (Pendiente publicar en Suite: ${cloudMsg})` : ''}`,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:poll-admin-command-result', async (_event, rawCommandId) => {
      try {
        const commandId = String(rawCommandId || '').trim();
        if (!isUuid(commandId) || !supabaseClient) {
          return { ok: false, done: false, message: 'Comando inválido o sin conexión.' };
        }
        const { data: cmdRow, error: cmdErr } = await supabaseClient
          .from('printer_remote_commands')
          .select('id,action_key,status,ack_payload,error_message,acknowledged_at')
          .eq('id', commandId)
          .maybeSingle();
        if (cmdErr || !cmdRow) {
          return { ok: false, done: false, message: cmdErr?.message || 'Comando no encontrado.' };
        }
        const terminal = ['succeeded', 'failed', 'expired', 'canceled'].includes(cmdRow.status);
        if (!terminal) {
          return { ok: true, done: false, status: cmdRow.status };
        }

        let screenshot = null;
        let diagnostics = null;
        if (cmdRow.status === 'succeeded' && cmdRow.action_key === 'capture_screenshot') {
          const { data: shotData, error: shotErr } = await supabaseClient.rpc('take_printer_screenshot', {
            p_command_id: commandId,
          });
          if (shotErr) {
            return {
              ok: false,
              done: true,
              status: 'failed',
              actionKey: cmdRow.action_key,
              message: `Error leyendo captura privada: ${shotErr.message}`,
            };
          }
          if (shotData && typeof shotData === 'object') screenshot = shotData;
        } else if (cmdRow.status === 'succeeded' && cmdRow.action_key === 'bridge_diagnostics') {
          const { data: diagData } = await supabaseClient.rpc('take_printer_diagnostics', {
            p_command_id: commandId,
          });
          if (diagData && typeof diagData === 'object') diagnostics = diagData;
        }

        return {
          ok: cmdRow.status === 'succeeded',
          done: true,
          status: cmdRow.status,
          actionKey: cmdRow.action_key,
          message: cmdRow.ack_payload?.message || cmdRow.error_message || '',
          screenshot,
          diagnostics,
        };
      } catch (error) {
        return { ok: false, done: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:upload-hardware-audit', async () => {
      let audit = lastHardwareAudit;
      if (!audit || !audit.ok) {
        const scanRes = await runHardwareAudit();
        if (!scanRes?.ok || !scanRes.audit) {
          return { ...scanRes, state: getSnapshot() };
        }
        audit = scanRes.audit;
      }
      const uploadRes = await uploadHardwareAuditToSupabase(audit);
      return { ...uploadRes, audit, state: getSnapshot() };
    });

    ipcMain.handle('bridge:save-hardware-usage', async (_event, payload) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        const pcUsageRole = sanitizeUsageRole(src.pcUsageRole ?? src.usageRole ?? config.pcUsageRole);
        const pcUsageNotes = String(src.pcUsageNotes ?? src.usageNotes ?? config.pcUsageNotes ?? '').trim().slice(0, 500);
        persistConfig({
          ...config,
          pcUsageRole,
          pcUsageNotes,
        });
        if (lastHardwareAudit && lastHardwareAudit.ok) {
          lastHardwareAudit = {
            ...lastHardwareAudit,
            usageRole: pcUsageRole,
            usageNotes: pcUsageNotes,
          };
          emitState();
        }
        appendLog('info', `Uso de PC guardado: ${PC_USAGE_ROLES[pcUsageRole] || pcUsageRole}${pcUsageNotes ? ` (${pcUsageNotes})` : ''}.`);
        return { ok: true, usageRole: pcUsageRole, usageNotes: pcUsageNotes, state: getSnapshot() };
      } catch (err) {
        return { ok: false, message: err.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:open-external', async (_event, rawUrl) => {
      const urlText = String(rawUrl || '').trim();
      if (!isAllowedExternalUrl(urlText)) {
        appendLog('warn', `Bloqueado intento de abrir URL externa no autorizada: ${urlText}`);
        return { ok: false, message: 'URL externa no permitida.' };
      }
      try {
        await shell.openExternal(urlText);
        return { ok: true };
      } catch (err) {
        return { ok: false, message: err.message };
      }
    });

    ipcMain.handle('bridge:test-e2e-connection', async () => {
      const startedAt = Date.now();
      const checks = {
        session: { ok: false, durationMs: 0, detail: '' },
        realtime: { ok: false, durationMs: 0, detail: '' },
        heartbeat: { ok: false, durationMs: 0, detail: '' },
        win32: { ok: false, durationMs: 0, detail: '' },
        target: { ok: false, durationMs: 0, detail: '' },
      };

      // 1. Supabase Session
      const tSess = Date.now();
      try {
        if (!supabaseClient) {
          checks.session = { ok: false, durationMs: Date.now() - tSess, detail: 'Cliente Supabase no inicializado (falta emparejar).' };
        } else {
          const { data, error } = await supabaseClient.auth.getSession();
          const hasToken = Boolean(data?.session?.access_token);
          checks.session = {
            ok: !error && hasToken,
            durationMs: Date.now() - tSess,
            detail: error ? error.message : hasToken ? 'Sesión cifrada válida' : 'Sin token activo',
          };
        }
      } catch (err) {
        checks.session = { ok: false, durationMs: Date.now() - tSess, detail: err.message };
      }

      // 2. Realtime Channel
      const tRt = Date.now();
      const rtState = realtimeChannel?.state || supabaseState;
      checks.realtime = {
        ok: supabaseState === 'connected' && Boolean(realtimeChannel),
        durationMs: Date.now() - tRt,
        detail: `Estado=${supabaseState}${realtimeChannel?.topic ? ` (${realtimeChannel.topic})` : ''} [${rtState}]`,
      };

      // 3. Heartbeat RPC
      const tHb = Date.now();
      try {
        if (!supabaseClient) {
          checks.heartbeat = { ok: false, durationMs: Date.now() - tHb, detail: 'Sin sesión Supabase' };
        } else {
          const { error } = await supabaseClient.rpc('touch_printer_device_heartbeat');
          if (!error) {
            checks.heartbeat = { ok: true, durationMs: Date.now() - tHb, detail: 'RPC touch_printer_device_heartbeat OK' };
          } else {
            const missing = /touch_printer_device_heartbeat|schema cache|does not exist/i.test(String(error.message || ''));
            checks.heartbeat = {
              ok: false,
              durationMs: Date.now() - tHb,
              detail: missing ? 'RPC pendiente de migración SQL en Supabase' : error.message,
            };
          }
        }
      } catch (err) {
        checks.heartbeat = { ok: false, durationMs: Date.now() - tHb, detail: err.message };
      }

      // 4. Win32 Worker
      const tW32 = Date.now();
      try {
        const wOk = await ensureWin32Worker({ ignoreBackoff: true });
        const diag = wOk ? await enqueueWin32Action(() => callWin32({ mode: 'diagnostics' }, 8000)) : null;
        checks.win32 = {
          ok: Boolean(wOk && diag?.ok),
          durationMs: Date.now() - tW32,
          detail: diag?.ok ? `Worker PID ${diag.pid} · DPI V2=${diag.dpiAware ? 'Sí' : 'No'}` : 'Worker Win32 no respondió',
        };
      } catch (err) {
        checks.win32 = { ok: false, durationMs: Date.now() - tW32, detail: err.message };
      }

      // 5. Target Window
      const tTgt = Date.now();
      try {
        const st = await refreshAppStatus({ force: true });
        checks.target = {
          ok: Boolean(st?.found),
          durationMs: Date.now() - tTgt,
          detail: st?.found
            ? `${st.title || st.processName}${st.minimized ? ' (Minimizada)' : ''}${st.uipiBlocked ? ' · UIPI BLOQUEADO' : ''}`
            : 'Ventana objetivo no detectada actualmente',
        };
      } catch (err) {
        checks.target = { ok: false, durationMs: Date.now() - tTgt, detail: err.message };
      }

      const totalMs = Date.now() - startedAt;
      const coreOk = checks.session.ok && checks.realtime.ok && checks.win32.ok;
      const msg = coreOk
        ? `Conexión E2E OK en ${totalMs} ms${checks.target.ok ? ' · Ventana detectada' : ' · Ventana objetivo cerrada'}.`
        : `Prueba E2E con observaciones (${totalMs} ms).`;

      appendLog(coreOk ? 'success' : 'warn', msg);
      return {
        ok: coreOk,
        totalDurationMs: totalMs,
        measuredAt: new Date().toISOString(),
        checks,
        message: msg,
        state: getSnapshot(),
      };
    });

    ipcMain.handle('bridge:run-safe-cleanup', async (_event, options = {}) => {
      const includeRecycleBin = Boolean(options?.includeRecycleBin);
      const res = await runSafeCleanup({ includeRecycleBin });
      return { ...res, state: getSnapshot() };
    });

    ipcMain.handle('bridge:cancel-scheduled-power', async () => {
      const res = await executePowerAction({
        mode: 'cancel_power',
        operatorName: 'PC Local',
        source: 'pc',
      });
      return { ...res, state: getSnapshot() };
    });

    ipcMain.handle('bridge:send-wake-lan', async (_event, payload) => {
      const isObj = payload && typeof payload === 'object';
      const mac = isObj ? payload.mac || payload.macAddress || '' : String(payload || '');
      const broadcastIp = isObj && payload.broadcastIp ? payload.broadcastIp : '255.255.255.255';
      const port = isObj && payload.port ? payload.port : 9;
      try {
        const res = await sendWakeOnLan(mac, broadcastIp, port);
        appendLog('success', res.message);
        recordAudit({
          operatorName: 'PC Local',
          source: 'pc',
          action: 'wake_lan',
          label: 'Wake-on-LAN',
          ok: true,
          message: res.message,
        });
        emitState();
        return { ...res, state: getSnapshot() };
      } catch (err) {
        const msg = `Error Wake-on-LAN: ${err.message}`;
        appendLog('warn', msg);
        return { ok: false, message: msg, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:submit-support-ticket', async (_event, payload) => {
      const res = await submitSupportTicket(payload);
      return { ...res, state: getSnapshot() };
    });

    ipcMain.handle('bridge:regenerate-lan-token', async () => {
      const nextToken = crypto.randomBytes(16).toString('hex');
      persistConfig({ ...config, lanToken: nextToken });
      appendLog('info', 'Token LAN directo regenerado.');
      return { ok: true, lanToken: nextToken, message: 'Token LAN regenerado.', state: getSnapshot() };
    });

    ipcMain.handle('bridge:toggle-lan-server', async (_event, payload) => {
      const requested =
        typeof payload === 'boolean'
          ? payload
          : payload && typeof payload === 'object' && typeof payload.enabled === 'boolean'
            ? payload.enabled
            : !config.lanServerEnabled;
      persistConfig({ ...config, lanServerEnabled: Boolean(requested) });
      if (config.lanServerEnabled) {
        const startRes = await startLanServer();
        return {
          ok: Boolean(startRes.ok),
          enabled: Boolean(config.lanServerEnabled),
          port: Number(config.lanPort || 47821),
          message: startRes.ok
            ? `Servidor LAN activo en puerto ${config.lanPort}.`
            : `No se pudo iniciar servidor LAN: ${startRes.message || 'error'}`,
          state: getSnapshot(),
        };
      }
      await stopLanServer();
      appendLog('info', 'Respaldo LAN directo deshabilitado.');
      emitState();
      return {
        ok: true,
        enabled: false,
        port: Number(config.lanPort || 47821),
        message: 'Respaldo LAN directo deshabilitado.',
        state: getSnapshot(),
      };
    });

    ipcMain.handle('bridge:start-qr-connect', async () => {
      try {
        return await startQrConnect();
      } catch (error) {
        appendLog('warn', error.message);
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:cancel-qr-connect', async () => {
      return cancelQrConnect({ status: 'idle', message: '' });
    });

    ipcMain.handle('bridge:connect-with-google', async () => {
      try {
        return await connectWithGoogle();
      } catch (error) {
        appendLog('warn', error.message);
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:unlink-local-device', async () => {
      try {
        const snapshot = await disconnectBridgeSession({
          reason: 'PC desvinculada localmente desde Ajustes.',
        });
        return {
          ok: true,
          message: 'Sesión local de esta PC desvinculada.',
          state: snapshot,
        };
      } catch (error) {
        appendLog('warn', error.message);
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:connect-remote-office', async (event, payload = {}) => {
      const trustedUrl = pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
      if (event.sender !== mainWindow?.webContents || event.senderFrame !== event.sender.mainFrame
        || event.senderFrame?.url.split('#')[0] !== trustedUrl) {
        return { ok: false, step: 'access_denied', message: 'Abre Red, Discos y Paquetes desde el Bridge.' };
      }
      if (remoteOfficeConnecting) {
        return { ok: false, step: 'busy', message: 'Ya se está conectando la oficina remota.' };
      }
      remoteOfficeConnecting = true;
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        if (Object.hasOwn(src, 'pin')) return await connectRemoteOfficeWithPin(src.pin);
        if (typeof src.corporateEmail === 'string') {
          const cleanEmail = sanitizeCorporateEmail(src.corporateEmail);
          config = { ...config, corporateEmail: cleanEmail };
          persistConfig(config);
          emitState();
        }
        const rawAuthKey = typeof src.authKey === 'string' ? src.authKey.trim() : '';
        const cleanAuthKey = rawAuthKey ? sanitizeTailscaleAuthKey(rawAuthKey) : '';
        if (rawAuthKey && !cleanAuthKey) {
          return {
            ok: false,
            step: 'authkey',
            message: 'Auth Key inválida. Debe iniciar con tskey-auth-... y no contener espacios.',
            state: getSnapshot(),
          };
        }

        let tsStatus = await getTailscaleStatus({ forceRefresh: true });
        if (!tsStatus?.installed) {
          appendLog('info', 'Asistente 1-Clic: instalando Tailscale automáticamente vía WinGet...');
          const installRes = await installApprovedPackage('tailscale');
          if (!installRes?.ok) {
            return {
              ok: false,
              step: 'install',
              message: installRes?.message || 'No se pudo instalar Tailscale automáticamente.',
              state: getSnapshot(),
            };
          }
          tsStatus = await getTailscaleStatus({ forceRefresh: true });
        }

        if (!tsStatus?.online) {
          if (cleanAuthKey) {
            appendLog('info', 'Asistente 1-Clic: autenticando Tailscale con Auth Key (sin abrir navegador)...');
            const upRes = await runTailscaleUp({ authKey: cleanAuthKey });
            if (!upRes?.ok) {
              return {
                ok: false,
                step: 'authkey',
                message: upRes?.message || 'No se pudo conectar Tailscale con la Auth Key.',
                state: getSnapshot(),
              };
            }
          } else {
            appendLog('info', 'Asistente 1-Clic: abriendo inicio de sesión de Tailscale (Google / Visual Corp)...');
            void runTailscaleUp({});
            if (isAllowedExternalUrl('https://login.tailscale.com')) {
              await shell.openExternal('https://login.tailscale.com');
            }
          }
          tsStatus = await waitForTailscaleOnline({ timeoutMs: 65_000, pollIntervalMs: 2500 });
        }

        if (!tsStatus?.online) {
          return {
            ok: false,
            step: 'login_pending',
            tailscale: tsStatus,
            message:
              'Tailscale quedó instalado pero sigue esperando inicio de sesión. Completa el acceso con Google y vuelve a pulsar Conectar.',
            state: getSnapshot(),
          };
        }

        return await finishRemoteOfficeConnection(tsStatus);
      } catch {
        const message = 'No se pudo completar la conexión de oficina remota. Revisa Tailscale e inténtalo de nuevo.';
        appendLog('warn', message);
        return { ok: false, step: 'error', message, state: getSnapshot() };
      } finally {
        remoteOfficeConnecting = false;
      }
    });

    ipcMain.handle('bridge:set-view-mode', async (_event, rawMode) => {
      const requestedMode = normalizeViewMode(rawMode);
      const allowedModes = Array.isArray(config.googleProfile?.allowedViewModes) && config.googleProfile.allowedViewModes.length
        ? config.googleProfile.allowedViewModes
        : null;
      let nextMode = requestedMode;
      let restricted = false;
      if (allowedModes && !allowedModes.includes(requestedMode)) {
        nextMode = normalizeViewMode(config.googleProfile?.defaultViewMode || allowedModes[0]);
        restricted = true;
      }
      config = { ...config, viewMode: nextMode };
      persistConfig(config);
      appendLog(
        'info',
        restricted
          ? `Vista «${requestedMode}» restringida por rol de Google; se mantiene «${nextMode}».`
          : `Modo de vista cambiado a: ${nextMode}`
      );
      emitState();
      return { ok: true, viewMode: nextMode, restricted, state: getSnapshot() };
    });

    ipcMain.handle('bridge:open-shortcut-folder', async () => {
      try {
        const dir = getShortcutFolderDir();
        fs.mkdirSync(dir, { recursive: true });
        const errMsg = await shell.openPath(dir);
        if (errMsg) return { ok: false, message: errMsg };
        return { ok: true, message: `Abriendo carpeta de accesos: ${dir}`, dir };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:get-network-overview', async () => {
      try {
        const [
          network,
          tailscale,
          activeMappings,
          usedLettersSet,
          winget,
          systemDrive,
          cloudSharesRaw,
          fleetMessages,
          discoveredPeers,
        ] = await Promise.all([
          Promise.resolve(detectLocalNetworkSummary()),
          getTailscaleStatus(),
          listActiveSmbMappings(),
          getUsedDriveLettersFromSystem(),
          checkWingetAvailable(),
          getSystemDriveSpace(),
          fetchCloudNetworkShares(),
          fetchFleetMessages(),
          fetchFleetPeersTelemetry(),
        ]);
        const metrics = getLiveSystemMetrics();
        const configuredMounts = sanitizeSmbMounts(config.smbMounts);
        const mappingByLetter = new Map(activeMappings.map((m) => [m.letter, m]));
        const freeDriveLetters = ALL_ASSIGNABLE_LETTERS.filter((l) => !usedLettersSet.has(l));

        const mounts = configuredMounts.map((mount) => {
          const byUnc = findExistingMappingForShare({
            targetUncs: [mount.uncPath],
            activeMappings,
          });
          const active = byUnc || (mount.letter !== 'UNC' ? mappingByLetter.get(mount.letter) : null);
          const shortcutFile = path.join(
            getShortcutFolderDir(),
            `${mount.label ? String(mount.label).replace(/[\\/:*?"<>|\r\n]+/g, '_') : 'Disco'}.lnk`,
          );
          const hasShortcut = mount.letter === 'UNC' && fs.existsSync(shortcutFile);
          return {
            ...mount,
            mounted: Boolean(active) || hasShortcut,
            activeLetter: byUnc?.letter || (active ? active.letter : null),
            activeRemotePath: active ? active.uncPath : null,
            activeStatus: active ? active.status : hasShortcut ? 'Acceso directo' : null,
          };
        });
        const cloudShares = (Array.isArray(cloudSharesRaw) ? cloudSharesRaw : []).map((share) => {
          const resolved = resolveShareUncPath(share, false);
          const targetUncs = resolved ? [resolved.lanUnc, resolved.tailscaleUnc, resolved.primaryUnc].filter(Boolean) : [];
          if (share?.gateway_enabled && share?.gateway_host) {
            targetUncs.push(buildShareWebDavUrl(share));
          }
          const byUnc = findExistingMappingForShare({ targetUncs, activeMappings });
          const active = byUnc || (resolved ? mappingByLetter.get(resolved.letter) : null);
          const isWebDavActive = Boolean(active && /@\d+\\.*webdav/i.test(String(active.uncPath || '')));
          return {
            ...share,
            resolvedLetter: resolved ? resolved.letter : share.default_letter,
            activeLetter: byUnc?.letter || (active ? active.letter : null),
            lanUnc: resolved ? resolved.lanUnc : null,
            tailscaleUnc: resolved ? resolved.tailscaleUnc : null,
            mounted: Boolean(active),
            activeRemotePath: active ? active.uncPath : null,
            activeStatus: active ? (isWebDavActive ? 'OK (WebDAV)' : active.status) : null,
          };
        });
        return {
          ok: true,
          network,
          tailscale,
          metrics,
          systemDrive,
          mounts,
          cloudShares,
          fleetMessages,
          discoveredPeers,
          freeDriveLetters,
          usedDriveLettersCount: usedLettersSet.size,
          shortcutFolderDir: getShortcutFolderDir(),
          hotFolders: sanitizeHotFolders(config.hotFolders),
          remotePackagePolling: Boolean(supabaseClient && isUuid(config.deviceId)),
          activeMappings,
          winget,
          packages: listApprovedPackages(),
        };
      } catch (error) {
        appendLog('warn', `Error consultando Red y Paquetes: ${error.message}`);
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:save-hotfolders', async (_event, foldersList = []) => {
      try {
        const safe = sanitizeHotFolders(foldersList);
        config = { ...config, hotFolders: safe };
        persistConfig(config);
        hotFolderWatcher.configure(safe);
        appendLog('info', `Hot Folders actualizados: ${safe.filter((f) => f.enabled).length} carpetas vigiladas.`);
        emitState();
        return { ok: true, hotFolders: safe, message: 'Hot Folders actualizados.' };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:launch-workspace-preset', async (_event, presetKey = 'diseno') => {
      try {
        const key = String(presetKey || '').trim().toLowerCase();
        const presetUrls = {
          diseno: [
            'https://visualcorp-suite.vercel.app/operaciones/trabajos',
            'https://visualcorp-suite.vercel.app/operaciones/herramientas/control-impresora',
          ],
          impresion: [
            'https://visualcorp-suite.vercel.app/operaciones/taller-tv',
            'https://visualcorp-suite.vercel.app/operaciones/herramientas/control-impresora',
          ],
          ventas: [
            'https://visualcorp-suite.vercel.app/cotizador',
            'https://visualcorp-suite.vercel.app/operaciones/pos',
          ],
        };
        const urls = presetUrls[key];
        if (!urls) return { ok: false, message: 'Modo de puesto desconocido.' };

        const mountRes = await autoMountCloudShares({ includeManual: false }).catch(() => ({ mounted: 0 }));
        for (const u of urls) {
          if (isAllowedExternalUrl(u)) {
            await shell.openExternal(u);
          }
        }
        const labelMap = { diseno: 'Modo Diseño', impresion: 'Modo Impresión', ventas: 'Modo Ventas' };
        appendLog('info', `Lanzador 1-clic ejecutado: ${labelMap[key]}.`);
        return {
          ok: true,
          message: `${labelMap[key]} iniciado (${mountRes.mounted || 0} discos montados, ${urls.length} vistas abiertas).`,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:quick-it-help', async (_event, rawNote = '') => {
      try {
        const [network, tailscale, systemDrive] = await Promise.all([
          Promise.resolve(detectLocalNetworkSummary()),
          getTailscaleStatus(),
          getSystemDriveSpace(),
        ]);
        const metrics = getLiveSystemMetrics();
        const firstLan = Array.isArray(network?.lanIps) && network.lanIps[0] ? network.lanIps[0].address : 'N/A';
        const recentLogs = (Array.isArray(telemetryData?.logLines) ? telemetryData.logLines : []).slice(0, 8).join('\n');
        const note = String(rawNote || '').trim();
        const description = [
          note ? `Detalle del operador: ${note}` : 'Solicitud rápida de asistencia TI desde Bridge Desktop.',
          `PC: ${config.deviceName || os.hostname()} · Bridge v${app ? app.getVersion() : '2.11.0'}`,
          `LAN: ${firstLan} · Tailscale: ${tailscale?.ip || 'No detectado'}`,
          `CPU: ${metrics.cpuPercent}% · RAM: ${metrics.ramPercent}% (${metrics.ramUsedMb}/${metrics.ramTotalMb} MB)`,
          systemDrive ? `Disco C:: ${systemDrive.freeGb} GB libres de ${systemDrive.totalGb} GB (${systemDrive.freePercent}%)` : '',
          recentLogs ? `Últimos eventos:\n${recentLogs}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const res = await submitSupportTicket({
          category: 'general',
          severity: systemDrive && systemDrive.freePercent < 15 ? 'alta' : 'media',
          title: `Ayuda TI rápida · ${config.deviceName || os.hostname()}`,
          description,
          includeScreenshot: false,
        });
        return { ...res, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:scan-stale-rips', async (_event, payload = {}) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        return scanStaleRipFiles(src.dirPath, src.maxAgeDays || 15);
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:clean-stale-rips', async (_event, payload = {}) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        const res = cleanStaleRipFiles(src.dirPath, src.maxAgeDays || 15);
        appendLog(res.ok ? 'info' : 'warn', res.message);
        recordAudit({
          action: 'clean_stale_rips',
          source: 'local-ui',
          ok: Boolean(res.ok),
          message: res.message,
        });
        emitState();
        return { ...res, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:backup-design-folder', async (_event, payload = {}) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        const res = await syncBackupFolderIncrementalAsync(src.sourceDir, src.destDir);
        appendLog(res.ok ? 'info' : 'warn', res.message);
        recordAudit({
          action: 'backup_design_folder',
          source: 'local-ui',
          ok: Boolean(res.ok),
          message: res.message,
        });
        emitState();
        return { ...res, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:mount-cloud-share', async (_event, payload = {}) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        const share = src.share && typeof src.share === 'object' ? src.share : src;
        return await mountResolvedCloudShare(share, src);
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:mount-all-cloud-shares', async () => {
      try {
        const res = await autoMountCloudShares({ includeManual: true });
        return res;
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:update-cloud-share', async (_event, payload = {}) => {
      try {
        if (!supabaseClient) {
          return { ok: false, message: 'Sin conexión a Supabase.' };
        }
        const src = payload && typeof payload === 'object' ? payload : {};
        const shareId = String(src.shareId || src.id || '').trim();
        if (!isUuid(shareId)) {
          return { ok: false, message: 'ID de recurso compartido inválido.' };
        }
        const rawName = String(src.name || '').trim().slice(0, 64);
        const rawLetter = String(src.defaultLetter || src.letter || '').trim().toUpperCase();
        const rawNotes = src.notes != null ? String(src.notes).trim().slice(0, 280) : null;

        const { data, error } = await supabaseClient.rpc('update_self_network_share', {
          p_share_id: shareId,
          p_name: rawName || null,
          p_default_letter: rawLetter || null,
          p_notes: rawNotes,
        });
        if (error) {
          return { ok: false, message: error.message };
        }
        if (data && data.ok === false) {
          return { ok: false, message: data.error || 'No se pudo actualizar el disco compartido.' };
        }
        cachedGatewayShare = { at: 0, target: null };
        appendLog('info', `Disco compartido actualizado: ${data?.name || rawName || shareId} (${data?.defaultLetter || rawLetter || '-'})`);
        emitState();
        return {
          ok: true,
          ...(data || {}),
          message: `Disco actualizado: ${data?.name || rawName} (${data?.defaultLetter || rawLetter}).`,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:send-fleet-message', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.deviceId) || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Conecta primero esta PC a Visual Corp Suite para enviar mensajes.' };
        }
        const src = payload && typeof payload === 'object' ? payload : {};
        const cleanBody = String(src.body || '').trim().slice(0, 500);
        if (!cleanBody) {
          return { ok: false, message: 'Escribe un mensaje antes de enviar.' };
        }
        const priority = src.priority === 'urgent' ? 'urgent' : 'normal';
        const targetDeviceId = isUuid(src.targetDeviceId) ? src.targetDeviceId : null;
        const senderName = String(config.deviceName || os.hostname() || 'PC Taller').trim().slice(0, 80);

        const { data, error } = await supabaseClient
          .from('fleet_messages')
          .insert({
            organization_id: config.organizationId,
            branch_id: config.branchId,
            sender_type: 'device',
            sender_name: senderName,
            sender_device_id: config.deviceId,
            target_device_id: targetDeviceId,
            priority,
            body: cleanBody,
          })
          .select('*')
          .maybeSingle();
        if (error) {
          return { ok: false, message: error.message };
        }
        if (data?.created_at && data.created_at > lastSeenFleetMessageAt) {
          lastSeenFleetMessageAt = data.created_at;
        }
        appendLog('info', `Mensaje enviado al taller (${priority}): ${cleanBody.slice(0, 80)}`);
        return { ok: true, message: 'Mensaje enviado al taller.', item: data };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:save-smb-mount', async (_event, payload = {}) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
        const requestedLetter = validateDriveLetter(src.letter, { allowUnc: true }) || 'Z:';
        const uncPath = validateUncPath(src.uncPath);
        if (!uncPath) {
          return { ok: false, message: 'Ruta UNC inválida. Usa \\\\servidor-o-ip\\carpeta.' };
        }
        const label = String(src.label || '').trim().slice(0, 80) || (requestedLetter === 'UNC' ? 'Acceso directo SMB' : `Unidad ${requestedLetter}`);
        const username = String(src.username || '').trim().replace(/[\r\n]/g, '').slice(0, 96);
        const autoMount = src.autoMount === undefined ? true : Boolean(src.autoMount);
        const readOnlyHint = src.readOnlyHint === undefined ? true : Boolean(src.readOnlyHint);

        let mountRes = { ok: true, letter: requestedLetter, message: `Disco ${requestedLetter} guardado.` };
        if (src.mountNow !== false) {
          mountRes = await mountSmbDriveSmart({
            letter: requestedLetter,
            uncPath,
            label,
            username,
            password: typeof src.password === 'string' ? src.password : '',
            persistent: autoMount,
            allowAutoLetter: true,
            allowShortcutFallback: true,
          });
        }

        const effectiveLetter = validateDriveLetter(mountRes.letter, { allowUnc: true }) || requestedLetter;
        const normUnc = normalizeUncPath(uncPath);
        const existing = sanitizeSmbMounts(config.smbMounts).filter(
          (item) => normalizeUncPath(item.uncPath) !== normUnc && (effectiveLetter === 'UNC' || item.letter !== effectiveLetter),
        );
        const suffix =
          effectiveLetter === 'UNC'
            ? normUnc.replace(/[^a-z0-9]+/g, '-').slice(-24)
            : effectiveLetter[0].toLowerCase();
        const nextMount = {
          id: `smb-${suffix}`,
          label: label || (effectiveLetter === 'UNC' ? 'Acceso directo SMB' : `Unidad ${effectiveLetter}`),
          letter: effectiveLetter,
          uncPath,
          username,
          autoMount,
          readOnlyHint,
        };
        const updatedMounts = sanitizeSmbMounts([...existing, nextMount]);
        config = { ...config, smbMounts: updatedMounts };
        persistConfig(config);

        appendLog(mountRes.ok ? 'info' : 'warn', `Disco SMB ${effectiveLetter} (${uncPath}): ${mountRes.message}`);
        emitState();
        return { ...mountRes, ok: mountRes.ok, message: mountRes.message, state: getSnapshot() };
      } catch (error) {
        appendLog('warn', error.message);
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:delete-smb-mount', async (_event, target) => {
      try {
        const raw = String(target || '').trim();
        const letter = validateDriveLetter(raw);
        const normUnc = normalizeUncPath(raw);
        const nextMounts = sanitizeSmbMounts(config.smbMounts).filter((item) => {
          if (letter && item.letter === letter) return false;
          if (normUnc && normalizeUncPath(item.uncPath) === normUnc) return false;
          if (raw && item.id === raw) return false;
          return true;
        });
        config = { ...config, smbMounts: nextMounts };
        persistConfig(config);
        appendLog('info', `Configuración de disco SMB (${raw}) eliminada.`);
        emitState();
        return { ok: true, message: `Disco eliminado de la lista.`, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:mount-smb-drive', async (_event, target) => {
      try {
        const raw = String(target || '').trim();
        const letter = validateDriveLetter(raw);
        const normUnc = normalizeUncPath(raw);
        const entry = sanitizeSmbMounts(config.smbMounts).find(
          (item) => (letter && item.letter === letter) || (normUnc && normalizeUncPath(item.uncPath) === normUnc) || item.id === raw,
        );
        if (!entry) return { ok: false, message: `No existe configuración guardada para ${raw}.` };
        const res = await mountSmbDriveSmart({
          letter: entry.letter,
          uncPath: entry.uncPath,
          label: entry.label,
          username: entry.username,
          persistent: entry.autoMount,
          allowAutoLetter: true,
          allowShortcutFallback: true,
        });
        appendLog(res.ok ? 'info' : 'warn', `Montar ${entry.letter}: ${res.message}`);
        return res;
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:unmount-smb-drive', async (_event, rawLetter) => {
      try {
        const res = await unmountSmbDrive(rawLetter);
        appendLog(res.ok ? 'info' : 'warn', `Desmontar ${rawLetter}: ${res.message}`);
        return res;
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:open-drive-folder', async (_event, target) => {
      const raw = String(target || '').trim();
      const letter = validateDriveLetter(raw);
      if (letter) {
        const targetPath = `${letter}\\`;
        if (!fs.existsSync(targetPath)) {
          return { ok: false, message: `La unidad ${letter} no está montada o accesible todavía.` };
        }
        const errMsg = await shell.openPath(targetPath);
        if (errMsg) return { ok: false, message: errMsg };
        return { ok: true, message: `Abriendo ${targetPath}` };
      }
      const validUnc = validateUncPath(raw);
      if (validUnc) {
        const errMsg = await shell.openPath(validUnc);
        if (errMsg) return { ok: false, message: errMsg };
        return { ok: true, message: `Abriendo ${validUnc}` };
      }
      return { ok: false, message: 'Letra o ruta UNC inválida.' };
    });

    ipcMain.handle('bridge:install-approved-package', async (_event, packageId) => {
      try {
        const pkg = resolveApprovedPackage(packageId);
        if (!pkg) {
          return { ok: false, message: 'Paquete no autorizado en el catálogo.' };
        }
        appendLog('info', `Iniciando instalación aprobada vía WinGet: ${pkg.name} (${pkg.wingetId})...`);
        const res = await installApprovedPackage(pkg.id);
        recordAudit({
          action: 'install_package',
          source: 'local-ui',
          ok: Boolean(res.ok),
          message: `${pkg.name}: ${res.message}`,
        });
        appendLog(res.ok ? 'info' : 'warn', res.message);
        emitState();
        return { ...res, state: getSnapshot() };
      } catch (error) {
        appendLog('warn', error.message);
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:auto-connect-tailscale', async (event) => {
      const trustedUrl = pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
      if (event.sender !== mainWindow?.webContents || event.senderFrame !== event.sender.mainFrame
        || event.senderFrame?.url.split('#')[0] !== trustedUrl) {
        return { ok: false, step: 'access_denied', message: 'Abre Red, Discos y Paquetes desde el Bridge.' };
      }
      if (remoteOfficeConnecting) {
        return { ok: false, step: 'busy', message: 'Ya se está conectando Tailscale en segundo plano.' };
      }
      remoteOfficeConnecting = true;
      try {
        return await connectRemoteOfficeAuto();
      } finally {
        remoteOfficeConnecting = false;
      }
    });

    ipcMain.handle('bridge:detect-rip-windows', async () => {
      const res = await enqueueWin32Action(() => callWin32({ mode: 'list_windows' }, 12000));
      if (!res?.ok) {
        return { ok: false, candidates: [], message: res?.message || 'No se pudieron inspeccionar ventanas.' };
      }
      const ripHints = [
        { pattern: /printexp/i, presetId: 'printexp_hoson', label: 'PrintExp / Hoson' },
        { pattern: /letop/i, presetId: 'letop_galaxy', label: 'LETOP / Galaxy' },
        { pattern: /maintop/i, presetId: 'maintop', label: 'Maintop' },
        { pattern: /photoprint|production\s*manager|flexi/i, presetId: 'photoprint_flexi', label: 'PhotoPrint / Flexi' },
        { pattern: /ultraprint/i, presetId: 'ultraprint', label: 'UltraPrint' },
        { pattern: /riin/i, presetId: 'riin_byhx', label: 'Riin / BYHX' },
        { pattern: /versaworks/i, presetId: 'versaworks', label: 'Roland VersaWorks' },
        { pattern: /onyx|wasatch|caldera|cadlink|signlab|coreldraw/i, presetId: 'custom', label: 'Software de diseño / RIP' },
      ];
      const windows = Array.isArray(res.windows) ? res.windows : [];
      const candidates = [];
      for (const w of windows) {
        const proc = String(w?.processName || '');
        const title = String(w?.title || '');
        if (!proc && !title) continue;
        if (isNonRipGenericProcess(proc, '__strict__')) continue;
        const haystack = `${proc} ${title}`;
        const hit = ripHints.find((h) => h.pattern.test(haystack));
        candidates.push({
          ...w,
          suggestedPresetId: hit?.presetId || 'custom',
          suggestedLabel: hit?.label || 'Programa detectado',
          isLikelyRip: Boolean(hit),
        });
      }
      candidates.sort((a, b) => Number(b.isLikelyRip) - Number(a.isLikelyRip));
      return { ok: true, candidates: candidates.slice(0, 15) };
    });

    ipcMain.handle('bridge:generate-qr-svg', async (_event, text) => {
      try {
        const clean = String(text || '').trim().slice(0, 500);
        if (!clean) return { ok: false, message: 'Texto vacío para QR.' };
        const svg = generateQrSvgSync(clean, 144);
        return { ok: Boolean(svg), svg };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:get-art-queue', async (_event, options = {}) => {
      try {
        if (!artQueueService) return { ok: true, items: [], activeWorkers: [], pcRoleMappings: [] };
        const snap = await artQueueService.getSnapshot();
        if (options?.includePreviousDays) {
          void artQueueService.scanAndProcessOnce({ includePreviousDays: true }).catch(() => {});
        }
        return enrichSnapshotWithPrnMatches(snap);
      } catch (error) {
        return { ok: false, message: error.message, items: [] };
      }
    });

    ipcMain.handle('bridge:scan-art-queue-now', async (_event, options = {}) => {
      try {
        if (!artQueueService) return { ok: false, message: 'Servicio de Cola de Artes no iniciado.', items: [] };
        const snap = await artQueueService.scanAndProcessOnce({
          includePreviousDays: Boolean(options?.includePreviousDays),
        });
        return enrichSnapshotWithPrnMatches(snap);
      } catch (error) {
        return { ok: false, message: error.message, items: [] };
      }
    });

    ipcMain.handle('bridge:art-queue-retry', async (_event, jobId) => {
      try {
        if (!artQueueService) return { ok: false, message: 'Servicio de Cola de Artes no iniciado.' };
        return await artQueueService.retryJob(jobId);
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-notifications-read', async (_event, ids) => {
      try {
        if (!artQueueService) return { ok: false };
        return await artQueueService.markNotificationsRead(ids);
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:update-art-review', async (_event, payload = {}) => {
      try {
        if (!artQueueService || typeof artQueueService.updateArtReview !== 'function') {
          return { ok: false, message: 'Cola de Artes no inicializada.' };
        }
        return await artQueueService.updateArtReview({
          ...payload,
          author: payload?.author || config.operatorName || config.deviceName || os.hostname(),
        });
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:update-art-queue-schedule', async (_event, payload = {}) => {
      try {
        const id = String(payload?.id || '').trim();
        if (!isUuid(id)) {
          return { ok: false, message: 'Este arte aún no está sincronizado en la nube.' };
        }
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Sin conexión a sucursal en Supabase.' };
        }
        const patch = { updated_at: new Date().toISOString() };
        if (payload.kanbanColumn !== undefined) {
          const col = String(payload.kanbanColumn || '').trim();
          if (col && !['urgent', 'pending', 'printing', 'printed'].includes(col)) {
            return { ok: false, message: 'Columna Kanban inválida.' };
          }
          patch.kanban_column = col || null;
        }
        if (payload.scheduledStartAt !== undefined) {
          if (payload.scheduledStartAt === null || payload.scheduledStartAt === '') {
            patch.scheduled_start_at = null;
          } else {
            const parsed = Date.parse(String(payload.scheduledStartAt));
            if (!Number.isFinite(parsed)) {
              return { ok: false, message: 'Fecha u hora programada inválida.' };
            }
            patch.scheduled_start_at = new Date(parsed).toISOString();
          }
        }
        const { error } = await supabaseClient
          .from('fleet_art_queue')
          .update(patch)
          .eq('id', id)
          .eq('organization_id', config.organizationId)
          .eq('branch_id', config.branchId);
        if (error) {
          return { ok: false, message: error.message };
        }
        if (artQueueService && typeof artQueueService.refreshRemoteOnly === 'function') {
          void artQueueService.refreshRemoteOnly().catch(() => {});
        }
        return {
          ok: true,
          id,
          kanbanColumn: patch.kanban_column ?? undefined,
          scheduledStartAt: patch.scheduled_start_at ?? undefined,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:get-consumables-stock', async () => {
      try {
        const defaultsMap = new Map(DEFAULT_CONSUMABLES_CATALOG.map((c) => [c.itemKey, { ...c, isPersisted: false }]));
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return {
            ok: true,
            items: Array.from(defaultsMap.values()),
            machineHourlyCost: Number(config.machineHourlyCost || 0),
          };
        }
        const { data, error } = await supabaseClient
          .from('fleet_consumables_stock')
          .select('*')
          .eq('organization_id', config.organizationId)
          .eq('branch_id', config.branchId);
        if (error) {
          return {
            ok: false,
            message: error.message,
            items: Array.from(defaultsMap.values()),
            machineHourlyCost: Number(config.machineHourlyCost || 0),
          };
        }
        for (const row of (Array.isArray(data) ? data : [])) {
          const base = defaultsMap.get(row.item_key) || {};
          defaultsMap.set(row.item_key, {
            id: row.id,
            kind: row.kind || base.kind || 'roll',
            itemKey: row.item_key,
            label: row.label || base.label || row.item_key,
            unit: row.unit || base.unit || 'm²',
            currentQty: Number(row.current_qty ?? base.currentQty ?? 0),
            minThreshold: Number(row.min_threshold ?? base.minThreshold ?? 0),
            rollWidthCm: row.roll_width_cm !== null && row.roll_width_cm !== undefined ? Number(row.roll_width_cm) : (base.rollWidthCm ?? null),
            unitCost: Number(row.unit_cost ?? base.unitCost ?? 0),
            updatedAt: row.updated_at || null,
            isPersisted: true,
          });
        }
        return {
          ok: true,
          items: Array.from(defaultsMap.values()),
          machineHourlyCost: Number(config.machineHourlyCost || 0),
        };
      } catch (error) {
        return {
          ok: false,
          message: error.message,
          items: DEFAULT_CONSUMABLES_CATALOG.map((c) => ({ ...c, isPersisted: false })),
          machineHourlyCost: Number(config.machineHourlyCost || 0),
        };
      }
    });

    ipcMain.handle('bridge:upsert-consumable-stock', async (_event, payload = {}) => {
      try {
        if (payload.machineHourlyCost !== undefined) {
          const nextRate = Math.max(0, Number(payload.machineHourlyCost) || 0);
          persistConfig({ ...config, machineHourlyCost: Number(nextRate.toFixed(2)) });
          if (!payload.itemKey) {
            return { ok: true, machineHourlyCost: config.machineHourlyCost };
          }
        }
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Sin conexión a sucursal en Supabase.' };
        }
        const rawKey = String(payload.itemKey || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_').slice(0, 32);
        if (!rawKey) {
          return { ok: false, message: 'Clave de consumible inválida.' };
        }
        const def = DEFAULT_CONSUMABLES_CATALOG.find((c) => c.itemKey === rawKey) || {};
        const kind = payload.kind === 'ink' || def.kind === 'ink' ? 'ink' : 'roll';
        const row = {
          organization_id: config.organizationId,
          branch_id: config.branchId,
          kind,
          item_key: rawKey,
          label: String(payload.label || def.label || rawKey).trim().slice(0, 80),
          unit: String(payload.unit || def.unit || (kind === 'ink' ? 'ml' : 'm²')).trim().slice(0, 12),
          current_qty: Math.max(0, Number(payload.currentQty ?? 0) || 0),
          min_threshold: Math.max(0, Number(payload.minThreshold ?? def.minThreshold ?? 0) || 0),
          roll_width_cm: kind === 'roll'
            ? (Number(payload.rollWidthCm || def.rollWidthCm || 160) || 160)
            : null,
          unit_cost: Math.max(0, Number(payload.unitCost ?? 0) || 0),
          updated_at: new Date().toISOString(),
        };
        const { data, error } = await supabaseClient
          .from('fleet_consumables_stock')
          .upsert(row, { onConflict: 'organization_id,branch_id,item_key' })
          .select('*')
          .maybeSingle();
        if (error) {
          return { ok: false, message: error.message };
        }
        return {
          ok: true,
          machineHourlyCost: Number(config.machineHourlyCost || 0),
          item: data
            ? {
                id: data.id,
                kind: data.kind,
                itemKey: data.item_key,
                label: data.label,
                unit: data.unit,
                currentQty: Number(data.current_qty || 0),
                minThreshold: Number(data.min_threshold || 0),
                rollWidthCm: data.roll_width_cm !== null ? Number(data.roll_width_cm) : null,
                unitCost: Number(data.unit_cost || 0),
                updatedAt: data.updated_at,
                isPersisted: true,
              }
            : null,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:trigger-fleet-mass-update', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Sin conexión a sucursal en Supabase.' };
        }
        const { data: userData } = await supabaseClient.auth.getUser();
        const userId = userData?.user?.id || '';
        if (!isUuid(userId)) {
          return { ok: false, message: 'Inicia sesión con Google (Admin) en Ajustes para actualizar la flota.' };
        }
        const latestVersion = String(payload?.targetVersion || app.getVersion() || '').replace(/^v/i, '').trim();
        const [devsRes, telRes, targetsRes] = await Promise.all([
          supabaseClient
            .from('printer_controller_devices')
            .select('id,display_name,owner_email,device_type,status,revoked_at')
            .eq('organization_id', config.organizationId)
            .eq('branch_id', config.branchId)
            .eq('device_type', 'windows_bridge')
            .eq('status', 'active')
            .is('revoked_at', null),
          supabaseClient
            .from('fleet_device_telemetry')
            .select('device_id,bridge_version,updated_at')
            .eq('organization_id', config.organizationId)
            .eq('branch_id', config.branchId),
          supabaseClient
            .from('printer_control_targets')
            .select('id,printer_asset_id,bridge_device_id,active')
            .eq('organization_id', config.organizationId)
            .eq('branch_id', config.branchId)
            .eq('active', true),
        ]);

        const telByDev = new Map((telRes.data || []).map((t) => [t.device_id, t]));
        const targetByDev = new Map();
        for (const t of (targetsRes.data || [])) {
          if (t.bridge_device_id && !targetByDev.has(t.bridge_device_id)) {
            targetByDev.set(t.bridge_device_id, t);
          }
        }
        const isLocalSuperadminDevice = SUPERADMIN_DEVICE_IDS.has(String(config.deviceId || '').trim());
        const senderEmail = String(
          config.googleProfile?.userEmail
          || (isLocalSuperadminDevice ? 'estebanico10@gmail.com' : '')
          || userData?.user?.email
          || ''
        ).trim();

        const nowMs = Date.now();
        let dispatchedCount = 0;
        let skippedUpToDate = 0;
        let skippedOffline = 0;
        const details = [];

        const silentUpdatePs = [
          "$ProgressPreference = 'SilentlyContinue'",
          "$rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge/releases/latest' -TimeoutSec 20",
          "$exe = $rel.assets | Where-Object { $_.name -match '^Visual\\.Corp\\.Control\\.Setup\\..*\\.exe$|^Visual Corp Control Setup .*\\.exe$' } | Select-Object -First 1",
          "if (-not $exe) { throw 'No se encontro instalador en latest release' }",
          "$out = Join-Path $env:TEMP ('vc-update-' + [guid]::NewGuid().ToString('N') + '.exe')",
          "Invoke-WebRequest -Uri $exe.browser_download_url -OutFile $out -TimeoutSec 180",
          "Start-Process -FilePath $out -ArgumentList '/S' -WindowStyle Hidden",
        ].join('; ');

        for (const dev of (devsRes.data || [])) {
          if (!dev?.id || dev.id === config.deviceId) continue;
          const tel = telByDev.get(dev.id);
          const updatedMs = tel?.updated_at ? Date.parse(tel.updated_at) : 0;
          if (!updatedMs || nowMs - updatedMs > 3 * 60_000) {
            skippedOffline += 1;
            continue;
          }
          const devVer = String(tel?.bridge_version || '0.0.0').replace(/^v/i, '').trim();
          if (compareSemverSimple(devVer, latestVersion) >= 0) {
            skippedUpToDate += 1;
            continue;
          }

          const printerTarget = targetByDev.get(dev.id);
          if (printerTarget) {
            const { error: cmdErr } = await supabaseClient.from('printer_remote_commands').insert({
              id: crypto.randomUUID(),
              organization_id: config.organizationId,
              branch_id: config.branchId,
              target_id: printerTarget.id,
              printer_asset_id: printerTarget.printer_asset_id,
              device_id: dev.id,
              controller_device_id: null,
              requested_by: userId,
              source: 'web',
              action_key: 'trigger_update',
              payload: { requestedFrom: 'fleet-mass-update', targetVersion: latestVersion },
              status: 'queued',
              expires_at: new Date(Date.now() + 90000).toISOString(),
            });
            if (!cmdErr) {
              dispatchedCount += 1;
              details.push(`${dev.display_name || dev.id.slice(0, 8)} (v${devVer} → trigger_update)`);
              continue;
            }
          }

          const perm = canSenderDispatchToTarget({
            senderEmail,
            targetOwnerEmail: dev.owner_email || '',
            targetDeviceId: dev.id,
            superadminDeviceIds: SUPERADMIN_DEVICE_IDS,
          });
          if (!perm.allowed) continue;

          const { error: scriptErr } = await supabaseClient.from('fleet_remote_scripts').insert({
            organization_id: config.organizationId,
            branch_id: config.branchId,
            target_device_id: dev.id,
            title: `Auto-actualización Visual Corp Control v${latestVersion}`,
            shell: 'powershell',
            script_body: silentUpdatePs,
            run_as_admin: false,
            timeout_seconds: 120,
            execution_mode: 'immediate',
            scheduled_for: null,
            status: 'pending',
            requested_by: userId,
            requested_by_name: config.operatorName || senderEmail || 'Admin Control',
            requested_by_email: senderEmail || null,
          });
          if (!scriptErr) {
            dispatchedCount += 1;
            details.push(`${dev.display_name || dev.id.slice(0, 8)} (v${devVer} → PowerShell Setup)`);
          }
        }

        appendLog('info', `Actualización masiva de flota: ${dispatchedCount} enviadas, ${skippedUpToDate} al día, ${skippedOffline} desconectadas.`);
        return {
          ok: true,
          targetVersion: latestVersion,
          dispatchedCount,
          skippedUpToDate,
          skippedOffline,
          details,
          message: dispatchedCount > 0
            ? `Actualización enviada a ${dispatchedCount} PC(s) desactualizadas (${skippedUpToDate} ya al día, ${skippedOffline} desconectadas).`
            : `Todas las PCs en línea (${skippedUpToDate}) ya están en v${latestVersion} o superiores (${skippedOffline} desconectadas).`,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-queue-autodetect', async () => {
      try {
        const mappings = await listActiveSmbMappings({ forceRefresh: true }).catch(() => []);
        const detected = autoDetectArtQueueDir(mappings, config.smbMounts);
        if (!detected.found) {
          return {
            ok: false,
            found: false,
            message: 'No se encontró la carpeta New Artes Finales en las unidades montadas. Monta primero el disco de Diseño.',
          };
        }
        persistConfig({
          ...config,
          artQueueDirPath: detected.dirPath,
        });
        appendLog('info', `Cola de Artes: carpeta autodetectada en ${detected.dirPath}`);
        const snapshot = artQueueService ? await artQueueService.scanAndProcessOnce() : null;
        return {
          ok: true,
          found: true,
          dirPath: detected.dirPath,
          message: `Carpeta detectada: ${detected.dirPath}`,
          state: getSnapshot(),
          artQueue: snapshot,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:disk-preflight', async () => {
      try {
        const [shares, mappings, tailscaleStatus] = await Promise.all([
          fetchCloudNetworkShares().catch(() => []),
          listActiveSmbMappings({ forceRefresh: true }).catch(() => []),
          getTailscaleStatus({ forceRefresh: true }).catch(() => null),
        ]);
        const report = await runDiskPreflightDiagnostics({
          shares,
          activeMappings: mappings,
          tailscaleStatus,
        });
        return { ok: true, report };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:save-art-queue-config', async (_event, payload = {}) => {
      try {
        const nextDir = payload.artQueueDirPath !== undefined
          ? normalizeSafeFolderPath(payload.artQueueDirPath)
          : config.artQueueDirPath;
        const nextMappings = payload.artQueuePcMappings !== undefined
          ? sanitizeArtPcMappings(payload.artQueuePcMappings)
          : config.artQueuePcMappings;

        persistConfig({
          ...config,
          artQueueDirPath: nextDir,
          artQueueEnabled: payload.artQueueEnabled !== undefined ? Boolean(payload.artQueueEnabled) : config.artQueueEnabled,
          artQueueWorkerEnabled: payload.artQueueWorkerEnabled !== undefined ? Boolean(payload.artQueueWorkerEnabled) : config.artQueueWorkerEnabled,
          artQueueWorkerProfile: payload.artQueueWorkerProfile !== undefined ? payload.artQueueWorkerProfile : config.artQueueWorkerProfile,
          artQueueDesignerName: payload.artQueueDesignerName !== undefined
            ? String(payload.artQueueDesignerName || '').trim().slice(0, 60)
            : config.artQueueDesignerName,
          artQueueDefaultAdvisor: payload.artQueueDefaultAdvisor !== undefined
            ? String(payload.artQueueDefaultAdvisor || '').trim().slice(0, 60)
            : config.artQueueDefaultAdvisor,
          artQueuePcMappings: nextMappings,
        });

        // Sync PC mappings to Supabase when authorized (manage role)
        if (supabaseClient && isUuid(config.organizationId) && isUuid(config.branchId) && Array.isArray(payload.artQueuePcMappings)) {
          for (const m of nextMappings) {
            try {
              await supabaseClient
                .from('fleet_pc_roles_map')
                .upsert(
                  {
                    organization_id: config.organizationId,
                    branch_id: config.branchId,
                    hostname_pattern: m.hostnamePattern,
                    designer_name: m.designerName,
                    default_advisor_name: m.defaultAdvisorName,
                    assignment_mode: m.assignmentMode,
                    active: m.active,
                    updated_at: new Date().toISOString(),
                  },
                  { onConflict: 'organization_id,branch_id,lower(hostname_pattern)' }
                );
            } catch {
              // Ignore remote PC mapping sync errors
            }
          }
        }

        const snapshot = artQueueService ? await artQueueService.scanAndProcessOnce() : null;
        return { ok: true, state: getSnapshot(), artQueue: snapshot };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:open-art-file', async (_event, payload = {}) => {
      try {
        const baseDir = normalizeSafeFolderPath(config.artQueueDirPath);
        if (!baseDir || !fs.existsSync(baseDir)) {
          return { ok: false, message: 'Configura primero la carpeta New Artes Finales.' };
        }
        const rawFileName = String(payload?.fileName || '').trim();
        if (!rawFileName || rawFileName.includes('..') || rawFileName.includes('/') || rawFileName.includes('\\')) {
          return { ok: false, message: 'Nombre de archivo no válido.' };
        }
        const resolvedBase = path.resolve(baseDir);
        const candidates = [path.resolve(resolvedBase, rawFileName)];
        const rawFolder = String(payload?.printedFolder || '').trim().replace(/^[/\\]+|[/\\]+$/g, '');
        if (rawFolder && !rawFolder.includes('..')) {
          candidates.push(path.resolve(resolvedBase, rawFolder, rawFileName));
        }
        const resolvedFile = candidates.find(
          (candidate) => candidate.startsWith(resolvedBase + path.sep) && fs.existsSync(candidate)
        );
        if (!resolvedFile) {
          return { ok: false, message: 'El archivo ya no se encuentra en New Artes Finales ni en esa subcarpeta.' };
        }
        shell.showItemInFolder(resolvedFile);
        return { ok: true, message: `Mostrando ${rawFileName}` };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:rename-art-file', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      try {
        if (!artQueueService || typeof artQueueService.renameArtFile !== 'function') {
          return { ok: false, message: 'Servicio de Cola de Artes no disponible.' };
        }
        const res = await artQueueService.renameArtFile(payload || {});
        recordAudit({
          operatorName,
          source: 'art_queue',
          action: 'art_rename',
          label: `${String(payload?.fileName || '')} -> ${String(res?.newFileName || payload?.newFileName || '')}`,
          ok: Boolean(res?.ok),
          message: res?.ok
            ? `Renombrado a ${res.newFileName}`
            : String(res?.message || 'Error al renombrar archivo.'),
        });
        emitState();
        return res;
      } catch (error) {
        recordAudit({
          operatorName,
          source: 'art_queue',
          action: 'art_rename',
          label: String(payload?.fileName || 'art_rename'),
          ok: false,
          message: error.message,
        });
        return { ok: false, message: error.message };
      }
    });

    const activeExplorerOps = new Map();
    const getArtCacheRootDir = () => path.join(app.getPath('userData'), 'art-cache');
    const getArtExplorerBaseDir = () => normalizeSafeFolderPath(config.artQueueDirPath);
    const refreshArtQueueIfRootTouched = (res) => {
      if (res?.touchedRoot && artQueueService && typeof artQueueService.scanAndProcessOnce === 'function') {
        void artQueueService.scanAndProcessOnce({ forceEmit: true }).catch(() => {});
      }
    };

    const ensureRemoteGatewayToken = () => {
      if (config.remoteGatewayToken && /^[0-9a-f]{32,64}$/i.test(config.remoteGatewayToken)) {
        return config.remoteGatewayToken;
      }
      const nextToken = crypto.randomBytes(24).toString('hex');
      persistConfig({ ...config, remoteGatewayToken: nextToken });
      return nextToken;
    };

    const resolveRemoteGatewayTarget = async ({ forceRefresh = false } = {}) => {
      if (!forceRefresh && cachedGatewayShare.target && Date.now() - cachedGatewayShare.at < 30_000) {
        return cachedGatewayShare.target;
      }
      let target = null;
      if (supabaseClient && isUuid(config.organizationId) && isUuid(config.branchId)) {
        const shares = await fetchCloudNetworkShares();
        const gwShares = shares.filter((s) => s && s.gateway_enabled && s.gateway_host && s.gateway_token);
        const hit = gwShares.find((s) => !/\/webdav-share\//i.test(String(s.notes || ''))) || gwShares[0];
        if (hit) {
          const port = Number(hit.gateway_port) || DEFAULT_GATEWAY_PORT;
          const hostStr = String(hit.gateway_host).trim();
          const baseUrl = `http://${hostStr}:${port}`;
          target = {
            shareId: hit.id,
            shareName: hit.name || hit.share_name || 'NEW ARTES FINALES',
            defaultLetter: hit.default_letter || 'W:',
            host: hostStr,
            port,
            token: String(hit.gateway_token).trim(),
            baseUrl,
            webdavUrl: buildShareWebDavUrl(hit),
          };
        }
      }
      if (!target && config.remoteGatewayEnabled && config.remoteGatewayToken && getArtExplorerBaseDir()) {
        const port = Number(config.remoteGatewayPort) || DEFAULT_GATEWAY_PORT;
        const baseUrl = `http://127.0.0.1:${port}`;
        target = {
          shareId: null,
          shareName: 'NEW ARTES FINALES (Local)',
          defaultLetter: 'W:',
          host: '127.0.0.1',
          port,
          token: config.remoteGatewayToken,
          baseUrl,
          webdavUrl: `${baseUrl}/webdav`,
        };
      }
      cachedGatewayShare = { at: Date.now(), target };
      return target;
    };

    const resolveExplorerBackend = async (preferredMode = '') => {
      const modePref = ['auto', 'local', 'remote'].includes(String(preferredMode || '').toLowerCase())
        ? String(preferredMode).toLowerCase()
        : (config.artExplorerMode || 'auto');
      const baseDir = getArtExplorerBaseDir();
      const localAvailable = Boolean(baseDir && (await fs.promises.access(baseDir).then(() => true, () => false)));

      if (modePref === 'local') {
        return { mode: 'local', baseDir, localAvailable };
      }
      if (modePref === 'remote' || !localAvailable) {
        const target = await resolveRemoteGatewayTarget();
        if (target) {
          return {
            mode: 'remote',
            target,
            client: createRemoteExplorerClient({ baseUrl: target.baseUrl, token: target.token }),
            localAvailable,
          };
        }
      }
      return { mode: 'local', baseDir, localAvailable };
    };

    ipcMain.handle('bridge:delete-art-file', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      try {
        if (!artQueueService || typeof artQueueService.deleteArtFile !== 'function') {
          return { ok: false, message: 'Servicio de Cola de Artes no disponible.' };
        }
        const res = await artQueueService.deleteArtFile({
          ...(payload || {}),
          trashFn: (targetPath) => shell.trashItem(targetPath),
        });
        recordAudit({
          operatorName,
          source: 'art_queue',
          action: 'art_delete',
          label: String(payload?.fileName || ''),
          ok: Boolean(res?.ok),
          message: res?.ok
            ? `Eliminado (${res.deletionMode === 'trash' ? 'Papelera' : res.deletionMode === 'permanent' ? 'Disco/Red' : 'Limpieza'})`
            : String(res?.message || 'Error al eliminar archivo.'),
        });
        emitState();
        return res;
      } catch (error) {
        recordAudit({
          operatorName,
          source: 'art_queue',
          action: 'art_delete',
          label: String(payload?.fileName || 'art_delete'),
          ok: false,
          message: error.message,
        });
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-list', async (_event, payload = {}) => {
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        if (backend.mode === 'remote') {
          const res = await backend.client.listDirectory({
            relPath: payload?.relPath || '',
            search: payload?.search || '',
            sortBy: payload?.sortBy || 'name',
            sortDir: payload?.sortDir || 'asc',
          });
          return { ...res, mode: 'remote', gatewayHost: backend.target.host };
        }
        if (!backend.baseDir || !backend.localAvailable) {
          return {
            ok: false,
            mode: 'local',
            message: 'No se encontró la carpeta local New Artes Finales ni un Gateway Anti-SMB activo. Activa el Gateway en la PC principal o monta el disco.',
          };
        }
        const res = await listExplorerDirectory({
          baseDir: backend.baseDir,
          relPath: payload?.relPath || '',
          search: payload?.search || '',
          sortBy: payload?.sortBy || 'name',
          sortDir: payload?.sortDir || 'asc',
        });
        return { ...res, mode: 'local' };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-thumb', async (_event, payload = {}) => {
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        if (backend.mode === 'remote') {
          return await backend.client.getThumbnail({
            relPath: payload?.relPath || '',
            maxWidth: Number(payload?.maxWidth) || 360,
          });
        }
        if (!backend.baseDir) {
          return { ok: false, message: 'Configura primero la carpeta New Artes Finales.' };
        }
        return await getExplorerThumbnail({
          baseDir: backend.baseDir,
          relPath: payload?.relPath || '',
          cacheRootDir: getArtCacheRootDir(),
          maxWidth: Number(payload?.maxWidth) || 360,
        });
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-mkdir', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        const res = backend.mode === 'remote'
          ? await backend.client.createFolder({
              parentRelPath: payload?.parentRelPath || '',
              folderName: payload?.folderName || '',
            })
          : await createExplorerFolder({
              baseDir: backend.baseDir,
              parentRelPath: payload?.parentRelPath || '',
              folderName: payload?.folderName || '',
            });
        recordAudit({
          operatorName,
          source: `art_explorer_${backend.mode}`,
          action: 'explorer_mkdir',
          label: String(res?.relPath || payload?.folderName || ''),
          ok: Boolean(res?.ok),
          message: res?.ok ? `Carpeta creada: ${res.name}` : String(res?.message || 'Error al crear carpeta.'),
        });
        emitState();
        return { ...res, mode: backend.mode };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-rename', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        const res = backend.mode === 'remote'
          ? await backend.client.renameEntry({
              relPath: payload?.relPath || '',
              newName: payload?.newName || '',
            })
          : await renameExplorerEntry({
              baseDir: backend.baseDir,
              relPath: payload?.relPath || '',
              newName: payload?.newName || '',
            });
        recordAudit({
          operatorName,
          source: `art_explorer_${backend.mode}`,
          action: 'explorer_rename',
          label: `${String(payload?.relPath || '')} -> ${String(res?.newName || payload?.newName || '')}`,
          ok: Boolean(res?.ok),
          message: res?.ok ? `Renombrado a ${res.newName}` : String(res?.message || 'Error al renombrar.'),
        });
        if (backend.mode === 'local') refreshArtQueueIfRootTouched(res);
        emitState();
        return { ...res, mode: backend.mode };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-move', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        const res = backend.mode === 'remote'
          ? await backend.client.moveEntries({
              sourceRelPaths: Array.isArray(payload?.sourceRelPaths) ? payload.sourceRelPaths : [],
              destDirRelPath: payload?.destDirRelPath || '',
              conflictPolicy: payload?.conflictPolicy || 'rename',
            })
          : await moveExplorerEntries({
              baseDir: backend.baseDir,
              sourceRelPaths: Array.isArray(payload?.sourceRelPaths) ? payload.sourceRelPaths : [],
              destDirRelPath: payload?.destDirRelPath || '',
              conflictPolicy: payload?.conflictPolicy || 'rename',
            });
        recordAudit({
          operatorName,
          source: `art_explorer_${backend.mode}`,
          action: 'explorer_move',
          label: `${(res?.moved || []).length} movidos -> ${String(payload?.destDirRelPath || 'raíz')}`,
          ok: Boolean(res?.ok),
          message: res?.ok
            ? `Movidos ${(res.moved || []).length} elementos${(res.failed || []).length ? ` (${res.failed.length} con error)` : ''}`
            : String(res?.message || 'Error al mover.'),
        });
        if (backend.mode === 'local') refreshArtQueueIfRootTouched(res);
        emitState();
        return { ...res, mode: backend.mode };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-copy', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      const opId = String(payload?.opId || `copy-${Date.now()}`);
      const controller = new AbortController();
      activeExplorerOps.set(opId, controller);
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        const res = backend.mode === 'remote'
          ? await backend.client.copyEntries({
              sourceRelPaths: Array.isArray(payload?.sourceRelPaths) ? payload.sourceRelPaths : [],
              destDirRelPath: payload?.destDirRelPath || '',
              conflictPolicy: payload?.conflictPolicy || 'rename',
            })
          : await copyExplorerEntries({
              baseDir: backend.baseDir,
              sourceRelPaths: Array.isArray(payload?.sourceRelPaths) ? payload.sourceRelPaths : [],
              destDirRelPath: payload?.destDirRelPath || '',
              conflictPolicy: payload?.conflictPolicy || 'rename',
              signal: controller.signal,
              onProgress: (progress) => {
                if (mainWindow && !mainWindow.isDestroyed()) {
                  mainWindow.webContents.send('bridge:art-explorer-progress', { opId, ...progress });
                }
              },
            });
        recordAudit({
          operatorName,
          source: `art_explorer_${backend.mode}`,
          action: 'explorer_copy',
          label: `${(res?.copied || []).length} copiados -> ${String(payload?.destDirRelPath || 'raíz')}`,
          ok: Boolean(res?.ok),
          message: res?.cancelled
            ? 'Copia cancelada por usuario'
            : (res?.ok
              ? `Copiados ${(res.copied || []).length} elementos`
              : String(res?.message || 'Error al copiar.')),
        });
        if (backend.mode === 'local') refreshArtQueueIfRootTouched(res);
        emitState();
        return { ...res, opId, mode: backend.mode };
      } catch (error) {
        return { ok: false, opId, message: error.message };
      } finally {
        activeExplorerOps.delete(opId);
      }
    });

    ipcMain.handle('bridge:art-explorer-cancel', async (_event, opId) => {
      const key = String(opId || '').trim();
      const ctrl = activeExplorerOps.get(key);
      if (!ctrl) {
        return { ok: false, message: 'No hay operación activa para cancelar.' };
      }
      ctrl.abort();
      return { ok: true };
    });

    ipcMain.handle('bridge:art-explorer-delete', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        const res = backend.mode === 'remote'
          ? await backend.client.deleteEntries({
              relPaths: Array.isArray(payload?.relPaths) ? payload.relPaths : [],
            })
          : await deleteExplorerEntries({
              baseDir: backend.baseDir,
              relPaths: Array.isArray(payload?.relPaths) ? payload.relPaths : [],
              trashFn: (targetPath) => shell.trashItem(targetPath),
              cacheRootDir: getArtCacheRootDir(),
            });
        recordAudit({
          operatorName,
          source: `art_explorer_${backend.mode}`,
          action: 'explorer_delete',
          label: `${(res?.deleted || []).length} eliminados`,
          ok: Boolean(res?.ok),
          message: res?.ok
            ? `Eliminados ${(res.deleted || []).length} elementos`
            : String(res?.message || 'Error al eliminar.'),
        });
        if (backend.mode === 'local') refreshArtQueueIfRootTouched(res);
        emitState();
        return { ...res, mode: backend.mode };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-open', async (_event, payload = {}) => {
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        if (backend.mode === 'remote') {
          const relPath = String(payload?.relPath || '').trim();
          const fileName = path.basename(relPath || 'archivo');
          const destPath = path.join(app.getPath('downloads'), 'VisualCorp_Artes', fileName);
          const dl = await backend.client.downloadToFile(relPath, destPath);
          if (!dl.ok) return dl;
          if (payload?.mode === 'open') {
            const errStr = await shell.openPath(destPath);
            return errStr ? { ok: false, message: errStr } : { ok: true, path: destPath };
          }
          shell.showItemInFolder(destPath);
          return { ok: true, path: destPath, message: `Descargado en ${destPath}` };
        }
        const resolved = resolveExplorerPath(backend.baseDir, payload?.relPath || '');
        if (!resolved.ok) return resolved;
        if (!fs.existsSync(resolved.targetPath)) {
          return { ok: false, message: 'El archivo o carpeta ya no existe.' };
        }
        if (payload?.mode === 'open') {
          const errStr = await shell.openPath(resolved.targetPath);
          return errStr ? { ok: false, message: errStr } : { ok: true };
        }
        shell.showItemInFolder(resolved.targetPath);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-download', async (_event, payload = {}) => {
      try {
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        const relPath = String(payload?.relPath || '').trim();
        const fileName = path.basename(relPath || 'archivo');
        const destPath = path.join(app.getPath('downloads'), 'VisualCorp_Artes', fileName);
        if (backend.mode === 'remote') {
          const dl = await backend.client.downloadToFile(relPath, destPath);
          if (!dl.ok) return dl;
          shell.showItemInFolder(destPath);
          return { ok: true, path: destPath, message: `Descargado en ${destPath}` };
        }
        const resolved = resolveExplorerPath(backend.baseDir, relPath);
        if (!resolved.ok) return resolved;
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        await fs.promises.copyFile(resolved.targetPath, destPath);
        shell.showItemInFolder(destPath);
        return { ok: true, path: destPath, message: `Copiado a ${destPath}` };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-explorer-upload', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      try {
        const pick = await dialog.showOpenDialog(mainWindow || undefined, {
          title: 'Subir archivos a New Artes Finales',
          properties: ['openFile', 'multiSelections'],
        });
        if (pick.canceled || !Array.isArray(pick.filePaths) || !pick.filePaths.length) {
          return { ok: false, cancelled: true, message: 'Selección cancelada.' };
        }
        const destDirRelPath = String(payload?.destDirRelPath || '').trim();
        const backend = await resolveExplorerBackend(payload?.sourceMode || '');
        const uploaded = [];
        const failed = [];

        for (const srcPath of pick.filePaths) {
          const fileName = path.basename(srcPath);
          const cleanName = sanitizeEntryName(fileName, { isDir: false });
          if (!cleanName.ok) {
            failed.push({ fileName, message: cleanName.message });
            continue;
          }
          if (backend.mode === 'remote') {
            const up = await backend.client.uploadFromFile(srcPath, destDirRelPath, cleanName.name);
            if (up?.ok) uploaded.push(cleanName.name);
            else failed.push({ fileName, message: up?.message || 'Error subiendo.' });
          } else {
            const relOut = destDirRelPath ? `${destDirRelPath}/${cleanName.name}` : cleanName.name;
            const targetRes = resolveExplorerPath(backend.baseDir, relOut);
            if (!targetRes.ok) {
              failed.push({ fileName, message: targetRes.message });
              continue;
            }
            try {
              await fs.promises.copyFile(srcPath, targetRes.targetPath);
              uploaded.push(cleanName.name);
            } catch (err) {
              failed.push({ fileName, message: err.message });
            }
          }
        }
        recordAudit({
          operatorName,
          source: `art_explorer_${backend.mode}`,
          action: 'explorer_upload',
          label: `${uploaded.length} subidos -> ${destDirRelPath || 'raíz'}`,
          ok: uploaded.length > 0,
          message: `Subidos ${uploaded.length} archivo(s)${failed.length ? ` (${failed.length} error)` : ''}`,
        });
        if (backend.mode === 'local' && !destDirRelPath && uploaded.length) {
          refreshArtQueueIfRootTouched({ touchedRoot: true });
        }
        emitState();
        return {
          ok: uploaded.length > 0,
          uploaded,
          failed,
          mode: backend.mode,
          message: uploaded.length
            ? `Subidos ${uploaded.length} archivo(s).`
            : (failed[0]?.message || 'No se pudo subir ningún archivo.'),
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:disconnect-remote-session', async () => {
      try {
        if (remoteFileGateway?.disconnectRemoteSession) {
          remoteFileGateway.disconnectRemoteSession();
        }
        persistConfig({ ...config, allowRemotePcExplorer: false });
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('bridge:remote-session-changed', null);
        }
        appendLog('warn', 'Sesión de Explorador Remoto desconectada manualmente por el usuario local.');
        emitState({ immediate: true });
        return { ok: true, state: getSnapshot() };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:gateway-status', async () => {
      try {
        const localStatus = remoteFileGateway ? remoteFileGateway.getStatus() : { running: false, port: DEFAULT_GATEWAY_PORT };
        const remoteTarget = await resolveRemoteGatewayTarget({ forceRefresh: true });
        const rcloneStatus = rcloneMountManager
          ? rcloneMountManager.getStatus()
          : { rcloneInstalled: Boolean(findRcloneExe()), winfspInstalled: isWinFspInstalled(), mounts: [] };
        return {
          ok: true,
          localGateway: {
            ...localStatus,
            enabled: Boolean(config.remoteGatewayEnabled),
            hasBaseDir: Boolean(getArtExplorerBaseDir() && fs.existsSync(getArtExplorerBaseDir())),
            baseDir: getArtExplorerBaseDir(),
          },
          remoteTarget: remoteTarget
            ? { host: remoteTarget.host, port: remoteTarget.port, shareName: remoteTarget.shareName, defaultLetter: remoteTarget.defaultLetter }
            : null,
          rclone: rcloneStatus,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:gateway-toggle', async (_event, payload = {}) => {
      try {
        const enable = payload?.enable !== undefined ? Boolean(payload.enable) : !config.remoteGatewayEnabled;
        const baseDir = getArtExplorerBaseDir();
        if (enable && (!baseDir || !fs.existsSync(baseDir))) {
          return { ok: false, message: 'Configura primero la carpeta local New Artes Finales en esta PC antes de activar el Gateway.' };
        }
        const token = ensureRemoteGatewayToken();
        const port = Number(config.remoteGatewayPort) || DEFAULT_GATEWAY_PORT;

        if (enable) {
          if (remoteFileGateway) {
            const startRes = await remoteFileGateway.start(port);
            if (!startRes.ok) {
              return { ok: false, message: startRes.message || 'No se pudo iniciar el Gateway.' };
            }
          }
          if (process.platform === 'win32') {
            execFile('netsh.exe', ['advfirewall', 'firewall', 'delete', 'rule', 'name=VisualCorp-FileGateway'], { windowsHide: true }, () => {
              execFile('netsh.exe', ['advfirewall', 'firewall', 'add', 'rule', 'name=VisualCorp-FileGateway', 'dir=in', 'action=allow', 'protocol=TCP', `localport=${port}`], { windowsHide: true }, () => {});
            });
          }
        } else if (remoteFileGateway) {
          await remoteFileGateway.stop();
        }

        persistConfig({ ...config, remoteGatewayEnabled: enable, remoteGatewayPort: port, remoteGatewayToken: token });

        let advertisedHost = '';
        if (enable) {
          const ts = await getTailscaleStatus({ forceRefresh: false }).catch(() => null);
          const lan = detectLocalNetworkSummary();
          advertisedHost = String(ts?.ip || ts?.tailscaleIp || lan?.ipv4?.[0] || '').trim();
        }

        if (supabaseClient && isUuid(config.organizationId) && isUuid(config.branchId)) {
          const shares = await fetchCloudNetworkShares();
          const existing = shares.find((s) => /artes/i.test(String(s.name || s.share_name || ''))) || shares[0];
          await supabaseClient.rpc('publish_self_gateway_state', {
            p_share_id: existing?.id || null,
            p_share_name: existing?.share_name || 'NEW ARTES FINALES',
            p_gateway_enabled: enable,
            p_gateway_host: enable ? (advertisedHost || existing?.gateway_host || existing?.tailscale_host || existing?.lan_host) : null,
            p_gateway_port: port,
            p_gateway_token: token,
          });
        }
        cachedGatewayShare = { at: 0, target: null };
        emitState();
        return {
          ok: true,
          enabled: enable,
          host: advertisedHost,
          port,
          message: enable
            ? `Gateway Anti-SMB activado en ${advertisedHost || 'esta PC'}:${port} y publicado para el taller.`
            : 'Gateway Anti-SMB desactivado.',
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:mount-rclone-drive', async (_event, payload = {}) => {
      try {
        const target = await resolveRemoteGatewayTarget({ forceRefresh: true });
        if (!target) {
          return { ok: false, message: 'No hay ningún Gateway Anti-SMB activo en la sucursal. Actívalo primero en la PC principal.' };
        }
        const letter = String(payload?.driveLetter || target.defaultLetter || 'W:').trim();
        const res = await mountGatewayAntiSmbDrive({
          webdavUrl: target.webdavUrl,
          token: target.token,
          driveLetter: letter,
          volumeName: `${target.shareName} (Anti-SMB)`,
          allowAutoLetter: true,
        });
        if (res.ok && !getArtExplorerBaseDir()) {
          const mountedRoot = `${res.letter}\\`;
          if (fs.existsSync(mountedRoot)) {
            persistConfig({ ...config, artQueueDirPath: mountedRoot });
          }
        }
        emitState();
        return res;
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:unmount-rclone-drive', async (_event, letter = 'W:') => {
      try {
        const reqLetter = normalizeDriveLetter(letter || 'W:');
        const statusBefore = rcloneMountManager?.getStatus?.() || { mounts: [] };
        const activeList = Array.isArray(statusBefore.mounts) ? statusBefore.mounts : [];
        const hasRequested = activeList.some((m) => m.driveLetter === reqLetter);
        let res;
        if (!hasRequested && activeList.length > 0 && rcloneMountManager) {
          await rcloneMountManager.unmountAll();
          res = {
            ok: true,
            letter: reqLetter,
            message: `Desmontada(s) unidad(es) virtual(es): ${activeList.map((m) => m.driveLetter).join(', ')}.`,
          };
        } else if (hasRequested && rcloneMountManager) {
          res = await rcloneMountManager.unmountDrive(reqLetter);
        } else {
          res = await unmountSmbDrive(reqLetter);
        }
        emitState();
        return res;
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-cache-inspect', async () => {
      try {
        const activeKeys = artQueueService?.getActiveFileKeys ? artQueueService.getActiveFileKeys() : new Set();
        const stats = await inspectThumbCache({
          cacheRootDir: getArtCacheRootDir(),
          activeFileKeys: activeKeys,
          maxAgeDays: 3,
        });
        const summaries = artQueueService?.getVaultSummaries ? artQueueService.getVaultSummaries() : {};
        return {
          ...stats,
          maxBudgetMb: Math.max(20, Math.min(500, Math.round(Number(config.artCacheMaxMb) || 80))),
          retentionDays: Math.max(7, Math.min(180, Math.round(Number(config.artCacheRetentionDays) || 30))),
          summaryDaysCount: Object.keys(summaries || {}).length,
          snapshotItemCount: activeKeys.size,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:art-cache-clean', async (_event, payload = {}) => {
      const operatorName = String(config.assignedPerson || config.deviceName || os.hostname() || 'PC Local');
      try {
        const activeKeys = artQueueService?.getActiveFileKeys ? artQueueService.getActiveFileKeys() : new Set();
        const mode = payload?.mode || 'orphaned';
        const res = await cleanThumbCache({
          cacheRootDir: getArtCacheRootDir(),
          mode,
          maxAgeDays: Number(payload?.maxAgeDays) || 3,
          activeFileKeys: activeKeys,
        });
        if (artQueueService?.clearMemoryThumbCache) {
          artQueueService.clearMemoryThumbCache();
        }
        recordAudit({
          operatorName,
          source: 'art_queue',
          action: 'art_cache_clean',
          label: `Caché (${mode})`,
          ok: Boolean(res?.ok),
          message: `Limpiados ${res?.removedFiles || 0} archivos (${Math.round((res?.freedBytes || 0) / 1024)} KB)`,
        });
        emitState();
        return res;
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:get-admin-fleet-overview', async () => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Empareja esta PC con una sucursal para ver la Torre de Control.', nodes: [], printers: [], warnings: [] };
        }

        const [devicesRes, targetsRes, telemetryRes] = await Promise.all([
          supabaseClient
            .from('printer_controller_devices')
            .select('id,device_type,display_name,assigned_person,assigned_area,station_role,status,last_seen_at')
            .eq('organization_id', config.organizationId)
            .eq('branch_id', config.branchId)
            .eq('status', 'active'),
          supabaseClient
            .from('printer_control_targets')
            .select('id,printer_asset_id,bridge_device_id,active')
            .eq('organization_id', config.organizationId)
            .eq('branch_id', config.branchId)
            .eq('active', true),
          supabaseClient
            .from('fleet_device_telemetry')
            .select('*')
            .eq('organization_id', config.organizationId)
            .eq('branch_id', config.branchId)
            .order('updated_at', { ascending: false }),
        ]);

        const targets = Array.isArray(targetsRes.data) ? targetsRes.data : [];
        const assetIds = [...new Set(targets.map((t) => t.printer_asset_id).filter(isUuid))];
        let assetsMap = new Map();
        if (assetIds.length) {
          const { data: assets } = await supabaseClient
            .from('equipment_assets')
            .select('id,name,asset_code')
            .in('id', assetIds);
          assetsMap = new Map((assets || []).map((a) => [a.id, a]));
        }

        const devices = Array.isArray(devicesRes.data) ? devicesRes.data : [];
        const devicesById = new Map(devices.map((d) => [d.id, d]));
        const telemetryByDevice = new Map((telemetryRes.data || []).map((t) => [t.device_id, t]));
        const livePrinters = extractLivePresencePrinters();
        const liveByTarget = new Map(livePrinters.map((p) => [p.targetId, p]));

        const targetsByDevice = new Map();
        const printers = [];
        const warnings = [];
        const now = Date.now();

        for (const t of targets) {
          const asset = assetsMap.get(t.printer_asset_id) || {};
          const linkedDev = t.bridge_device_id ? devicesById.get(t.bridge_device_id) : null;
          const devRole = String(linkedDev?.station_role || '').trim();
          const tel = t.bridge_device_id ? (telemetryByDevice.get(t.bridge_device_id) || {}) : {};
          const live = liveByTarget.get(t.id) || null;
          const appRunning = Boolean(live?.appRunning);
          const candidateLabel = linkedDev?.display_name || asset.name || tel.hostname || live?.machineName || '';
          const isRealPrinterDevice = devRole
            ? isPrinterStationRole(devRole)
            : !isLikelyNonPrinterStationName(candidateLabel);
          if (!isRealPrinterDevice && !appRunning) {
            continue;
          }
          const mounted = Array.isArray(tel.mounted_drives) ? tel.mounted_drives : [];
          const wDriveConnected = mounted.some((d) => String(d?.letter || '').toUpperCase().startsWith('W'));
          const updatedAt = live?.updatedAt || tel.updated_at || null;
          const ts = updatedAt ? Date.parse(updatedAt) : 0;
          const online = Boolean(live) || Boolean(ts && now - ts < 3 * 60_000);
          const printerName = live?.printerName || asset.name || asset.asset_code || `Impresora ${String(t.printer_asset_id).slice(0, 6)}`;
          const machineName = live?.machineName || tel.hostname || '';
          const targetProcessName = live?.targetProcessName || '';
          const uipiBlocked = Boolean(live?.uipiBlocked);
          const activeAlert = live?.activeAlert || null;

          const pItem = {
            targetId: t.id,
            printerAssetId: t.printer_asset_id,
            deviceId: t.bridge_device_id || live?.deviceId || '',
            printerName,
            machineName,
            bridgeVersion: live?.bridgeVersion || tel.bridge_version || '',
            targetProcessName,
            appRunning,
            uipiBlocked,
            wDriveConnected,
            online,
            status: live?.status || (online ? 'ready' : 'offline'),
            activeJobTitle: live?.activeJobTitle || '',
            progressPercent: live?.progressPercent ?? null,
            detectedStatusText: live?.detectedStatusText || '',
            activeAlert,
            updatedAt,
            cpuPercent: tel.cpu_percent ?? null,
            ramPercent: tel.ram_percent ?? null,
            diskFreeGb: tel.disk_free_gb ?? null,
          };
          printers.push(pItem);

          if (t.bridge_device_id) {
            const list = targetsByDevice.get(t.bridge_device_id) || [];
            list.push({
              targetId: t.id,
              printerAssetId: t.printer_asset_id,
              printerName,
            });
            targetsByDevice.set(t.bridge_device_id, list);
          }

          if (online && !appRunning) {
            warnings.push({
              targetId: t.id,
              printerName,
              severity: 'warn',
              title: `${targetProcessName || 'Programa RIP'} está cerrado en ${machineName || 'esta PC'}.`,
              action: 'Abre el programa RIP en esa PC o pulsa «Enfocar» cuando vuelva a abrir.',
            });
          }
          if (uipiBlocked) {
            warnings.push({
              targetId: t.id,
              printerName,
              severity: 'danger',
              title: `El RIP corre como Administrador en ${machineName || 'esta PC'} y bloquea el control.`,
              action: 'Reinicia Visual Corp Control como Administrador en esa PC.',
            });
          }
          if (activeAlert && (activeAlert.title || activeAlert.message)) {
            warnings.push({
              targetId: t.id,
              printerName,
              severity: 'danger',
              title: activeAlert.title || 'Alerta crítica Watchdog',
              action: activeAlert.message || 'Revisa la máquina en taller.',
            });
          }
        }

        const bridgeDevices = devices.filter((d) => d.device_type === 'windows_bridge');
        const nodes = bridgeDevices.map((dev) => {
          const tel = telemetryByDevice.get(dev.id) || {};
          const updatedAt = tel.updated_at || dev.last_seen_at || null;
          const ts = updatedAt ? Date.parse(updatedAt) : 0;
          const online = Boolean(ts && now - ts < 3 * 60_000);
          const pcName = dev.display_name || tel.hostname || 'PC Taller';
          const ripAlertSummary = Array.isArray(tel.rip_alert_summary) ? tel.rip_alert_summary : [];
          if (online && ripAlertSummary.length > 0) {
            const topAlert = ripAlertSummary[0];
            warnings.push({
              targetId: '',
              printerName: pcName,
              severity: topAlert.severity === 'critical' ? 'danger' : 'warn',
              title: `[Log RIP · ${topAlert.category || 'Error'}] ${pcName}`,
              action: String(topAlert.message || 'Revisa PrintExp / BYHX Log/.').slice(0, 180),
            });
          }
          return {
            deviceId: dev.id,
            displayName: pcName,
            assignedPerson: dev.assigned_person || '',
            assignedArea: dev.assigned_area || '',
            stationRole: dev.station_role || '',
            hostname: tel.hostname || dev.display_name || '',
            lanIp: tel.lan_ip || '',
            tailscaleIp: tel.tailscale_ip || '',
            tailscaleOnline: Boolean(tel.tailscale_online),
            cpuPercent: tel.cpu_percent ?? null,
            ramPercent: tel.ram_percent ?? null,
            diskFreeGb: tel.disk_free_gb ?? null,
            diskFreePercent: tel.disk_free_percent ?? null,
            mountedDrives: Array.isArray(tel.mounted_drives) ? tel.mounted_drives : [],
            bridgeVersion: tel.bridge_version || '',
            rustdeskInstalled: Boolean(tel.rustdesk_installed),
            parsecPeerId: String(tel.parsec_peer_id || ''),
            pcExplorerAllowed: tel.pc_explorer_allowed !== false,
            hasRemoteExplorer: Boolean(tel.gateway_token && tel.pc_explorer_allowed !== false),
            ripAlertSummary,
            updatedAt,
            online,
            printers: targetsByDevice.get(dev.id) || [],
          };
        });

        printers.sort((a, b) => (
          String(a.printerName || '').localeCompare(String(b.printerName || ''), 'es', { sensitivity: 'base' })
          || String(a.targetId || '').localeCompare(String(b.targetId || ''))
        ));
        nodes.sort((a, b) => (
          String(a.displayName || '').localeCompare(String(b.displayName || ''), 'es', { sensitivity: 'base' })
          || String(a.deviceId || '').localeCompare(String(b.deviceId || ''))
        ));

        const liveLocations = [];
        for (const dev of devices) {
          const tel = telemetryByDevice.get(dev.id);
          const loc = tel?.health_summary?.live_location;
          if (!loc || typeof loc !== 'object') continue;
          const lat = Number(loc.lat);
          const lng = Number(loc.lng);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          const locTs = loc.updated_at ? Date.parse(loc.updated_at) : (tel.updated_at ? Date.parse(tel.updated_at) : 0);
          const active = Boolean(loc.active);
          if (!active && (!locTs || now - locTs > 12 * 60 * 60_000)) continue;
          liveLocations.push({
            deviceId: dev.id,
            displayName: loc.operator_name || dev.assigned_person || dev.display_name || tel.hostname || 'Equipo móvil',
            deviceLabel: dev.display_name || tel.hostname || '',
            routeLabel: String(loc.route_label || '').trim(),
            active,
            lat,
            lng,
            accuracyM: Number.isFinite(Number(loc.accuracy_m)) ? Number(loc.accuracy_m) : null,
            speedKmh: Number.isFinite(Number(loc.speed_kmh)) ? Number(loc.speed_kmh) : null,
            batteryPct: Number.isFinite(Number(loc.battery_pct)) ? Number(loc.battery_pct) : null,
            lastCheckinNote: String(loc.last_checkin_note || '').trim(),
            lastCheckinAt: loc.last_checkin_at || null,
            updatedAt: loc.updated_at || tel.updated_at || null,
          });
        }
        liveLocations.sort((a, b) => (
          Number(b.active) - Number(a.active)
          || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
        ));

        return { ok: true, nodes, printers, warnings, liveLocations, totalNodes: nodes.length };
      } catch (error) {
        return { ok: false, message: error.message, nodes: [], printers: [], warnings: [] };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-drives', async (_event, payload = {}) => {
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        return await resolved.client.listDrives();
      } catch (err) {
        return { ok: false, message: err?.message || 'Error consultando unidades remotas.' };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-list', async (_event, payload = {}) => {
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        return await resolved.client.listDirectory({
          dirPath: payload?.dirPath || '',
          search: payload?.search || '',
          typeFilter: payload?.typeFilter || 'all',
          sortBy: payload?.sortBy || 'name',
          sortDir: payload?.sortDir || 'asc',
          groupBy: payload?.groupBy || 'none',
        });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error listando carpeta remota.' };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-preview', async (_event, payload = {}) => {
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        return await resolved.client.getPreview({
          filePath: payload?.filePath || '',
          maxWidth: Number(payload?.maxWidth) || 480,
        });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error cargando vista previa remota.' };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-mkdir', async (_event, payload = {}) => {
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        return await resolved.client.createFolder({
          parentDir: payload?.parentDir || '',
          folderName: payload?.folderName || '',
        });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error creando carpeta remota.' };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-rename', async (_event, payload = {}) => {
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        return await resolved.client.renameEntry({
          targetPath: payload?.targetPath || '',
          newName: payload?.newName || '',
        });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error renombrando elemento remoto.' };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-copy', async (_event, payload = {}) => {
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        return await resolved.client.copyEntries({
          sourcePaths: payload?.sourcePaths || [],
          destDir: payload?.destDir || '',
          conflictPolicy: payload?.conflictPolicy || 'rename',
        });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error copiando elementos remotos.' };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-move', async (_event, payload = {}) => {
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        return await resolved.client.moveEntries({
          sourcePaths: payload?.sourcePaths || [],
          destDir: payload?.destDir || '',
          conflictPolicy: payload?.conflictPolicy || 'rename',
        });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error moviendo elementos remotos.' };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-delete', async (_event, payload = {}) => {
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        return await resolved.client.deleteEntries({
          targetPaths: payload?.targetPaths || [],
        });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error eliminando elementos remotos.' };
      }
    });

    const activePcTransfers = new Map();
    function emitPcTransferProgress(progressPayload) {
      try {
        if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
          mainWindow.webContents.send('bridge:pc-transfer-progress', progressPayload);
        }
      } catch {
        // Ignore progress emission failure on closing window
      }
    }

    ipcMain.handle('bridge:remote-pc-fs-cancel-transfer', async (_event, payload = {}) => {
      const transferId = String(payload?.transferId || '').trim();
      const ctrl = transferId ? activePcTransfers.get(transferId) : null;
      if (ctrl) {
        try { ctrl.abort(); } catch {}
        activePcTransfers.delete(transferId);
        return { ok: true, canceled: true };
      }
      return { ok: false, message: 'Transferencia no activa.' };
    });

    ipcMain.handle('bridge:remote-pc-fs-download', async (_event, payload = {}) => {
      const transferId = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const ctrl = new AbortController();
      try {
        const resolved = await resolveRemotePcClient(payload?.targetDeviceId);
        if (!resolved.ok) return resolved;
        const remoteFilePath = String(payload?.filePath || '').trim();
        if (!remoteFilePath) return { ok: false, message: 'Selecciona un archivo para descargar.' };
        const fileName = path.basename(remoteFilePath);
        const dlg = await dialog.showSaveDialog(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, {
          title: 'Guardar archivo de PC remota',
          defaultPath: fileName,
        });
        if (dlg.canceled || !dlg.filePath) return { ok: false, canceled: true, message: 'Descarga cancelada.' };
        activePcTransfers.set(transferId, ctrl);
        emitPcTransferProgress({
          transferId,
          direction: 'download',
          fileName,
          pcName: resolved.pcName || 'PC Remota',
          percent: 0,
          transferredBytes: 0,
          totalBytes: 0,
          speedMBps: 0,
          etaSeconds: 0,
          done: false,
        });
        const dl = await resolved.client.downloadToFile(remoteFilePath, dlg.filePath, {
          signal: ctrl.signal,
          onProgress: (p) => {
            emitPcTransferProgress({
              transferId,
              direction: 'download',
              fileName,
              pcName: resolved.pcName || 'PC Remota',
              ...p,
              done: false,
            });
          },
        });
        emitPcTransferProgress({
          transferId,
          direction: 'download',
          fileName,
          pcName: resolved.pcName || 'PC Remota',
          percent: dl?.ok ? 100 : 0,
          done: true,
          error: dl?.ok ? '' : (dl?.message || ''),
        });
        if (dl?.ok && shell) void shell.showItemInFolder(dlg.filePath);
        return dl;
      } catch (err) {
        return { ok: false, message: err?.message || 'Error descargando archivo remoto.' };
      } finally {
        activePcTransfers.delete(transferId);
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-open', async (_event, payload = {}) => {
      const transferId = `open-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const ctrl = new AbortController();
      try {
        const cleanTarget = String(payload?.targetDeviceId || '').trim();
        const remoteFilePath = String(payload?.filePath || '').trim();
        if (!remoteFilePath) return { ok: false, message: 'Selecciona un archivo para abrir.' };
        if (cleanTarget === config.deviceId) {
          if (!fs.existsSync(remoteFilePath)) {
            return { ok: false, message: 'El archivo ya no existe.' };
          }
          const errStr = shell ? await shell.openPath(remoteFilePath) : '';
          return errStr ? { ok: false, message: errStr } : { ok: true, path: remoteFilePath };
        }
        const resolved = await resolveRemotePcClient(cleanTarget);
        if (!resolved.ok) return resolved;
        const safeName = path.basename(remoteFilePath).replace(/[<>:"/\\|?*]/g, '_') || 'archivo';
        const tempDir = path.join(os.tmpdir(), 'vc-remote-preview');
        await fs.promises.mkdir(tempDir, { recursive: true });
        const destLocal = path.join(tempDir, `${Date.now()}-${safeName}`);
        activePcTransfers.set(transferId, ctrl);
        emitPcTransferProgress({
          transferId,
          direction: 'download',
          fileName: safeName,
          pcName: resolved.pcName || 'PC Remota',
          percent: 0,
          transferredBytes: 0,
          totalBytes: 0,
          speedMBps: 0,
          etaSeconds: 0,
          done: false,
        });
        const dl = await resolved.client.downloadToFile(remoteFilePath, destLocal, {
          signal: ctrl.signal,
          onProgress: (p) => {
            emitPcTransferProgress({
              transferId,
              direction: 'download',
              fileName: safeName,
              pcName: resolved.pcName || 'PC Remota',
              ...p,
              done: false,
            });
          },
        });
        emitPcTransferProgress({
          transferId,
          direction: 'download',
          fileName: safeName,
          pcName: resolved.pcName || 'PC Remota',
          percent: dl?.ok ? 100 : 0,
          done: true,
          error: dl?.ok ? '' : (dl?.message || ''),
        });
        if (!dl?.ok) return dl;
        const errStr = shell ? await shell.openPath(destLocal) : '';
        return errStr
          ? { ok: false, message: errStr }
          : { ok: true, path: destLocal, message: `Abriendo ${safeName}...` };
      } catch (err) {
        return { ok: false, message: err?.message || 'Error abriendo archivo remoto.' };
      } finally {
        activePcTransfers.delete(transferId);
      }
    });

    async function sendLocalFilesToRemotePc({ targetDeviceId, filePaths = [], destDir = '__INBOX__' } = {}) {
      const resolved = await resolveRemotePcClient(targetDeviceId);
      if (!resolved.ok) return resolved;
      const cleanPaths = (Array.isArray(filePaths) ? filePaths : [])
        .map((p) => String(p || '').trim())
        .filter((p) => p && fs.existsSync(p) && fs.statSync(p).isFile());
      if (!cleanPaths.length) {
        return { ok: false, message: 'No hay archivos locales válidos para enviar.' };
      }

      const transferId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const ctrl = new AbortController();
      activePcTransfers.set(transferId, ctrl);
      let uploadedCount = 0;
      let resolvedDestDir = destDir;
      let lastError = '';
      try {
        for (let idx = 0; idx < cleanPaths.length; idx += 1) {
          if (ctrl.signal.aborted) break;
          const fp = cleanPaths[idx];
          const baseName = path.basename(fp);
          emitPcTransferProgress({
            transferId,
            direction: 'upload',
            fileName: `${baseName} (${idx + 1}/${cleanPaths.length})`,
            pcName: resolved.pcName || 'PC Remota',
            percent: 0,
            transferredBytes: 0,
            totalBytes: 0,
            speedMBps: 0,
            etaSeconds: 0,
            done: false,
          });
          const up = await resolved.client.uploadFromFile(fp, destDir || '__INBOX__', baseName, {
            signal: ctrl.signal,
            onProgress: (p) => {
              emitPcTransferProgress({
                transferId,
                direction: 'upload',
                fileName: `${baseName} (${idx + 1}/${cleanPaths.length})`,
                pcName: resolved.pcName || 'PC Remota',
                ...p,
                done: false,
              });
            },
          });
          if (up?.ok) {
            uploadedCount += 1;
            if (up.destDir) resolvedDestDir = up.destDir;
          } else {
            lastError = up?.message || 'Error de transferencia';
            if (up?.canceled) break;
          }
        }
        const ok = uploadedCount > 0;
        emitPcTransferProgress({
          transferId,
          direction: 'upload',
          fileName: cleanPaths.length === 1 ? path.basename(cleanPaths[0]) : `${uploadedCount}/${cleanPaths.length} archivos`,
          pcName: resolved.pcName || 'PC Remota',
          percent: ok ? 100 : 0,
          done: true,
          error: ok ? '' : lastError,
        });
        const prettyDest = resolvedDestDir === '__INBOX__' ? 'Descargas\\Visual Corp Recibidos' : resolvedDestDir;
        return {
          ok,
          canceled: ctrl.signal.aborted,
          uploadedCount,
          totalCount: cleanPaths.length,
          pcName: resolved.pcName || 'PC Remota',
          destDir: resolvedDestDir,
          message: ctrl.signal.aborted
            ? 'Transferencia cancelada.'
            : (ok
              ? `⚡ ${uploadedCount} archivo(s) enviado(s) a ${resolved.pcName || 'PC'} (${prettyDest}).`
              : (lastError || 'No se pudo enviar ningún archivo.')),
        };
      } finally {
        activePcTransfers.delete(transferId);
      }
    }

    ipcMain.handle('bridge:remote-pc-fs-upload', async (_event, payload = {}) => {
      try {
        const destDir = String(payload?.destDir || '').trim() || '__INBOX__';
        const dlg = await dialog.showOpenDialog(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, {
          title: 'Elegir archivo(s) para enviar a PC remota',
          properties: ['openFile', 'multiSelections'],
        });
        if (dlg.canceled || !Array.isArray(dlg.filePaths) || !dlg.filePaths.length) {
          return { ok: false, canceled: true, message: 'Subida cancelada.' };
        }
        return await sendLocalFilesToRemotePc({
          targetDeviceId: payload?.targetDeviceId,
          filePaths: dlg.filePaths,
          destDir,
        });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error subiendo archivo remoto.' };
      }
    });

    ipcMain.handle('bridge:remote-pc-fs-send-files', async (_event, payload = {}) => {
      const stagedTempFiles = [];
      try {
        const targetDeviceId = String(payload?.targetDeviceId || '').trim();
        const destDir = String(payload?.destDir || '').trim() || '__INBOX__';
        const directFilePaths = Array.isArray(payload?.filePaths) ? payload.filePaths.filter(Boolean) : [];
        const relPaths = Array.isArray(payload?.relPaths) ? payload.relPaths.filter(Boolean) : [];

        if (directFilePaths.length) {
          return await sendLocalFilesToRemotePc({ targetDeviceId, filePaths: directFilePaths, destDir });
        }

        if (relPaths.length) {
          const backend = await resolveExplorerBackend(payload?.artSourceMode || '');
          const localToSend = [];
          if (backend.mode === 'remote') {
            const stageDir = path.join(os.tmpdir(), `vc-blip-stage-${Date.now()}`);
            await fs.promises.mkdir(stageDir, { recursive: true });
            for (const rel of relPaths) {
              const fileName = path.basename(rel);
              const localStage = path.join(stageDir, fileName);
              const dl = await backend.client.downloadToFile(rel, localStage);
              if (dl?.ok) {
                stagedTempFiles.push(localStage);
                localToSend.push(localStage);
              }
            }
          } else {
            for (const rel of relPaths) {
              const resolved = resolveExplorerPath(backend.baseDir, rel);
              if (resolved.ok && fs.existsSync(resolved.targetPath) && fs.statSync(resolved.targetPath).isFile()) {
                localToSend.push(resolved.targetPath);
              }
            }
          }
          if (!localToSend.length) {
            return { ok: false, message: 'Elige al menos un archivo (no carpetas) para enviar rápido.' };
          }
          return await sendLocalFilesToRemotePc({ targetDeviceId, filePaths: localToSend, destDir });
        }

        return { ok: false, message: 'No se especificaron archivos para enviar.' };
      } catch (err) {
        return { ok: false, message: err?.message || 'Error enviando archivos.' };
      } finally {
        for (const tmp of stagedTempFiles) {
          await fs.promises.unlink(tmp).catch(() => {});
        }
      }
    });

    ipcMain.handle('bridge:capture-remote-pc-screen', async (_event, payload = {}) => {
      try {
        const deviceId = String(payload?.deviceId || '').trim();
        const targetId = String(payload?.targetId || '').trim();
        const printerAssetId = String(payload?.printerAssetId || '').trim();
        const mode = payload?.mode === 'window' ? 'window' : 'desktop';
        const maxWidth = Math.max(480, Math.min(1920, Number(payload?.maxWidth) || 1280));
        const quality = Math.max(40, Math.min(90, Number(payload?.quality) || 72));

        let gatewayError = '';
        if (isUuid(deviceId)) {
          const resolved = await resolveRemotePcClient(deviceId, { requireExplorerAllowed: false });
          if (resolved.ok && typeof resolved.client?.captureScreenshot === 'function') {
            const direct = await resolved.client.captureScreenshot({ mode, maxWidth, quality });
            if (direct?.ok && direct?.dataUrl) {
              return {
                ok: true,
                transport: 'gateway',
                pcName: resolved.pcName || 'PC Remota',
                screenshot: {
                  dataUrl: direct.dataUrl,
                  width: Number(direct.width) || 0,
                  height: Number(direct.height) || 0,
                  capturedAt: direct.capturedAt || new Date().toISOString(),
                  source: direct.source || mode,
                },
                message: `Captura directa LAN/Tailscale (${resolved.host}) recibida.`,
              };
            }
            gatewayError = String(direct?.message || '');
          } else {
            gatewayError = String(resolved?.message || '');
          }
        }

        if (supabaseClient && isUuid(config.organizationId) && isUuid(config.branchId) && isUuid(targetId) && isUuid(printerAssetId) && isUuid(deviceId)) {
          const { data: userData } = await supabaseClient.auth.getUser().catch(() => ({ data: null }));
          const userId = userData?.user?.id || '';
          if (!isUuid(userId)) {
            return {
              ok: false,
              message: gatewayError || 'Inicia sesión con Google (Admin) en Ajustes para ver pantallas remotas.',
            };
          }
          const commandId = crypto.randomUUID();
          const { error } = await supabaseClient.from('printer_remote_commands').insert({
            id: commandId,
            organization_id: config.organizationId,
            branch_id: config.branchId,
            target_id: targetId,
            printer_asset_id: printerAssetId,
            device_id: deviceId,
            controller_device_id: null,
            requested_by: userId,
            source: 'web',
            action_key: 'capture_screenshot',
            payload: { requestedFrom: 'visual-corp-control-screen-view', mode },
            status: 'queued',
            expires_at: new Date(Date.now() + 60000).toISOString(),
          });
          if (error) {
            return {
              ok: false,
              message: /policy|permission|rls/i.test(error.message || '')
                ? 'Tu sesión actual no tiene permisos Admin para capturar pantallas remotas. Inicia sesión con Google Admin en Ajustes.'
                : (gatewayError ? `${gatewayError} · ${error.message}` : error.message),
            };
          }
          return {
            ok: true,
            transport: 'supabase_command',
            commandId,
            message: 'Captura solicitada vía nube Supabase...',
          };
        }

        return {
          ok: false,
          message: gatewayError || 'No se pudo conectar con esta PC para capturar su pantalla (actualiza a v2.39.0 o verifica que esté en línea).',
        };
      } catch (error) {
        return { ok: false, message: error?.message || 'Error solicitando captura de pantalla remota.' };
      }
    });

    ipcMain.handle('bridge:send-admin-fleet-command', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Sin conexión a sucursal en Supabase.' };
        }
        const allowed = new Set([
          'play', 'pause_resume', 'cancel', 'focus_app', 'ping',
          'capture_screenshot', 'hardware_audit', 'bridge_diagnostics',
          'reconnect_cloud_shares', 'trigger_update', 'one_click_setup', 'configure_bridge',
        ]);
        const actionKey = String(payload?.actionKey || '').trim();
        const targetId = String(payload?.targetId || '').trim();
        const printerAssetId = String(payload?.printerAssetId || '').trim();
        const deviceId = String(payload?.deviceId || '').trim();
        if (!allowed.has(actionKey) || !isUuid(targetId) || !isUuid(printerAssetId) || !isUuid(deviceId)) {
          return { ok: false, message: 'Parámetros de comando de flota inválidos.' };
        }

        const { data: userData } = await supabaseClient.auth.getUser();
        const userId = userData?.user?.id || '';
        if (!isUuid(userId)) {
          return { ok: false, message: 'Inicia sesión con Google (Admin) en Ajustes para enviar órdenes remotas.' };
        }

        const rawParams = payload?.params && typeof payload.params === 'object' ? payload.params : {};
        const safeParams = {};
        if (typeof rawParams.artQueueDirPath === 'string') safeParams.artQueueDirPath = rawParams.artQueueDirPath.slice(0, 260);
        if (typeof rawParams.artQueueWorkerEnabled === 'boolean') safeParams.artQueueWorkerEnabled = rawParams.artQueueWorkerEnabled;
        if (typeof rawParams.deviceName === 'string') safeParams.deviceName = rawParams.deviceName.slice(0, 64);
        if (typeof rawParams.viewMode === 'string') safeParams.viewMode = rawParams.viewMode.slice(0, 32);
        if (typeof rawParams.includeRustDesk === 'boolean') safeParams.includeRustDesk = rawParams.includeRustDesk;
        if (typeof rawParams.forceMigrate === 'boolean') safeParams.forceMigrate = rawParams.forceMigrate;

        const commandId = crypto.randomUUID();
        const { error } = await supabaseClient.from('printer_remote_commands').insert({
          id: commandId,
          organization_id: config.organizationId,
          branch_id: config.branchId,
          target_id: targetId,
          printer_asset_id: printerAssetId,
          device_id: deviceId,
          controller_device_id: null,
          requested_by: userId,
          source: 'web',
          action_key: actionKey,
          payload: { requestedFrom: 'visual-corp-control-admin-tower', ...safeParams },
          status: 'queued',
          expires_at: new Date(Date.now() + 60000).toISOString(),
        });
        if (error) {
          return {
            ok: false,
            message: /policy|permission|rls/i.test(error.message || '')
              ? 'Tu sesión actual no tiene permisos Admin para controlar otras PCs. Inicia sesión con Google Admin en Ajustes.'
              : error.message,
          };
        }
        appendLog('info', `Torre Admin: orden "${actionKey}" enviada a ${deviceId.slice(0, 8)}.`);
        return { ok: true, commandId, message: `Orden "${actionKey}" enviada a la cola de ejecución.` };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    const SUITE_EMBED_ORIGIN = 'https://visualcorp-suite.vercel.app';
    let suiteEmbedView = null;
    let suiteEmbedAttached = false;
    let lastSuiteRoute = '';
    let suiteEmbedDisposeTimer = null;

    const disposeSuiteEmbedView = () => {
      if (suiteEmbedDisposeTimer) {
        clearTimeout(suiteEmbedDisposeTimer);
        suiteEmbedDisposeTimer = null;
      }
      try {
        if (suiteEmbedView && suiteEmbedAttached && mainWindow && !mainWindow.isDestroyed() && mainWindow.contentView) {
          mainWindow.contentView.removeChildView(suiteEmbedView);
        }
      } catch {}
      suiteEmbedAttached = false;
      try {
        if (suiteEmbedView && !suiteEmbedView.webContents?.isDestroyed()) {
          suiteEmbedView.webContents.close();
        }
      } catch {}
      suiteEmbedView = null;
      lastSuiteRoute = '';
    };

    const isAllowedSuiteEmbedUrl = (targetUrl) => {
      try {
        const u = new URL(targetUrl);
        if (u.protocol !== 'https:') return false;
        const h = u.hostname.toLowerCase();
        return (
          h === 'visualcorp-suite.vercel.app' ||
          h === 'accounts.google.com' ||
          h.endsWith('.supabase.co') ||
          h.endsWith('.googleusercontent.com') ||
          h.endsWith('.gstatic.com') ||
          h.endsWith('.googleapis.com')
        );
      } catch {
        return false;
      }
    };

    const ensureSuiteEmbedView = () => {
      if (suiteEmbedView || !WebContentsView || !mainWindow || mainWindow.isDestroyed()) return suiteEmbedView;
      suiteEmbedView = new WebContentsView({
        webPreferences: {
          partition: 'persist:vc-suite-web',
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      suiteEmbedView.webContents.setWindowOpenHandler(({ url }) => {
        if (isAllowedSuiteEmbedUrl(url)) {
          void suiteEmbedView.webContents.loadURL(url);
        } else if (url.startsWith('https://')) {
          void shell.openExternal(url);
        }
        return { action: 'deny' };
      });
      suiteEmbedView.webContents.on('will-navigate', (event, targetUrl) => {
        if (!isAllowedSuiteEmbedUrl(targetUrl)) {
          event.preventDefault();
          if (targetUrl.startsWith('https://')) void shell.openExternal(targetUrl);
        }
      });
      mainWindow.once('closed', () => {
        try {
          if (suiteEmbedView && !suiteEmbedView.webContents?.isDestroyed()) {
            suiteEmbedView.webContents.close();
          }
        } catch {}
        suiteEmbedView = null;
        suiteEmbedAttached = false;
      });
      return suiteEmbedView;
    };

    ipcMain.handle('bridge:suite-view-show', async (_event, payload = {}) => {
      try {
        if (suiteEmbedDisposeTimer) {
          clearTimeout(suiteEmbedDisposeTimer);
          suiteEmbedDisposeTimer = null;
        }
        if (!WebContentsView || !mainWindow || mainWindow.isDestroyed() || !mainWindow.contentView) {
          return { ok: false, message: 'Vista integrada no disponible en esta versión.' };
        }
        const rawRoute = String(payload?.route || '/operaciones/pos').trim();
        const cleanRoute = rawRoute.startsWith('/') ? rawRoute : `/${rawRoute}`;
        const view = ensureSuiteEmbedView();
        if (!view) return { ok: false, message: 'No se pudo inicializar vista web.' };
        if (!suiteEmbedAttached) {
          mainWindow.contentView.addChildView(view);
          suiteEmbedAttached = true;
        }
        const b = payload?.bounds || {};
        const x = Math.max(0, Math.round(Number(b.x || 0)));
        const y = Math.max(0, Math.round(Number(b.y || 0)));
        const width = Math.max(120, Math.round(Number(b.width || 600)));
        const height = Math.max(120, Math.round(Number(b.height || 400)));
        view.setBounds({ x, y, width, height });
        const targetUrl = `${SUITE_EMBED_ORIGIN}${cleanRoute}`;
        if (lastSuiteRoute !== cleanRoute) {
          lastSuiteRoute = cleanRoute;
          await view.webContents.loadURL(targetUrl);
        }
        return { ok: true, url: targetUrl };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:suite-view-hide', async () => {
      try {
        if (suiteEmbedView && suiteEmbedAttached && mainWindow && !mainWindow.isDestroyed() && mainWindow.contentView) {
          mainWindow.contentView.removeChildView(suiteEmbedView);
          suiteEmbedAttached = false;
        }
        if (suiteEmbedView && !suiteEmbedDisposeTimer) {
          suiteEmbedDisposeTimer = setTimeout(() => {
            suiteEmbedDisposeTimer = null;
            if (!suiteEmbedAttached) {
              disposeSuiteEmbedView();
            }
          }, 90000);
        }
        return { ok: true };
      } catch {
        return { ok: false };
      }
    });

    ipcMain.handle('bridge:suite-view-reload', async () => {
      try {
        if (suiteEmbedView && !suiteEmbedView.webContents.isDestroyed()) {
          suiteEmbedView.webContents.reloadIgnoringCache();
        }
        return { ok: true };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:copy-text', async (_event, text) => {
      try {
        const clean = String(text || '');
        if (!clipboard || !clean) return { ok: false };
        clipboard.writeText(clean);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:admin-get-pos-orders', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId)) {
          return { ok: false, message: 'Empareja primero con Visual Corp Suite.', orders: [] };
        }
        const { data, error } = await supabaseClient.rpc('get_pos_recent_orders_for_bridge', {
          p_organization_id: config.organizationId,
          p_branch_id: isUuid(config.branchId) ? config.branchId : null,
          p_limit: Math.min(50, Math.max(5, Number(payload?.limit || 20))),
        });
        if (error) return { ok: false, message: error.message, orders: [] };
        return { ok: true, orders: Array.isArray(data?.orders) ? data.orders : [] };
      } catch (error) {
        return { ok: false, message: error.message, orders: [] };
      }
    });

    ipcMain.handle('bridge:work-orders-list', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Empareja esta PC con Visual Corp Suite para ver órdenes.', jobs: [] };
        }
        const areaCode = String(payload?.areaCode || '').trim().toUpperCase() || null;
        const limit = Math.min(120, Math.max(10, Number(payload?.limit || 60)));
        const { data, error } = await supabaseClient.rpc('get_bridge_work_orders', {
          p_organization_id: config.organizationId,
          p_branch_id: config.branchId,
          p_area_code: areaCode,
          p_limit: limit,
        });
        if (error) {
          return { ok: false, message: error.message || 'No se pudieron cargar órdenes.', jobs: [] };
        }
        return { ok: true, jobs: Array.isArray(data?.jobs) ? data.jobs : [] };
      } catch (error) {
        return { ok: false, message: error?.message || 'Error consultando órdenes.', jobs: [] };
      }
    });

    ipcMain.handle('bridge:work-orders-update-step', async (_event, payload = {}) => {
      try {
        if (!supabaseClient) {
          return { ok: false, message: 'No hay conexión con Supabase.' };
        }
        const stepId = String(payload?.stepId || '').trim();
        const status = String(payload?.status || '').trim().toLowerCase();
        const note = String(payload?.note || '').trim() || null;
        if (!isUuid(stepId) || !['waiting', 'ready', 'in_progress', 'completed', 'blocked'].includes(status)) {
          return { ok: false, message: 'Parámetros inválidos de sub-orden.' };
        }
        const { data, error } = await supabaseClient.rpc('update_bridge_work_order_step', {
          p_step_id: stepId,
          p_status: status,
          p_note: note,
        });
        if (error) {
          return { ok: false, message: error.message || 'No se pudo actualizar la sub-orden.' };
        }
        return data || { ok: true };
      } catch (error) {
        return { ok: false, message: error?.message || 'Error actualizando sub-orden.' };
      }
    });

    ipcMain.handle('bridge:get-rip-order-sync-proposals', async () => {
      try {
        const intel = await getCachedRipIntelligenceAsync({ force: false }).catch(() => ({ ripDiskLogs: { prnFiles: [] }, alerts: [] }));
        const prnFiles = Array.isArray(intel?.ripDiskLogs?.prnFiles) ? intel.ripDiskLogs.prnFiles : [];
        const rawArtSnap = artQueueService ? await artQueueService.getSnapshot().catch(() => ({ items: [] })) : { items: [] };
        const artItems = Array.isArray(rawArtSnap?.items) ? rawArtSnap.items : [];
        const matched = matchPrnFilesToArts(artItems, prnFiles);

        let posOrders = [];
        let workJobs = [];
        if (supabaseClient && isUuid(config.organizationId)) {
          const safeRpc = async (fn, params) => {
            try {
              return await supabaseClient.rpc(fn, params);
            } catch {
              return { data: null };
            }
          };
          const [posRes, woRes] = await Promise.all([
            safeRpc('get_pos_recent_orders_for_bridge', {
              p_organization_id: config.organizationId,
              p_branch_id: isUuid(config.branchId) ? config.branchId : null,
              p_limit: 40,
            }),
            isUuid(config.branchId)
              ? safeRpc('get_bridge_work_orders', {
                  p_organization_id: config.organizationId,
                  p_branch_id: config.branchId,
                  p_area_code: 'IMPRESION',
                  p_limit: 60,
                })
              : Promise.resolve({ data: null }),
          ]);
          posOrders = Array.isArray(posRes?.data?.orders) ? posRes.data.orders : [];
          workJobs = Array.isArray(woRes?.data?.jobs) ? woRes.data.jobs : [];
        }

        const workByCode = new Map();
        for (const j of workJobs) {
          const code = String(j?.sale_code || j?.order_code || '').trim().toUpperCase();
          if (code && !workByCode.has(code)) workByCode.set(code, j);
        }

        const proposals = buildRipOrderSyncProposals({
          prnMatches: matched,
          artItems,
          posOrders: posOrders.map((o) => ({
            ...o,
            order_code: o.order_code || o.sale_code,
          })),
        }).map((p) => {
          const wo = p.orderCode ? workByCode.get(String(p.orderCode).toUpperCase()) : null;
          return {
            ...p,
            stepId: wo?.step_id || null,
            stepStatus: wo?.step_status || null,
            customerName: wo?.customer_name || p.orderCode || '',
          };
        });

        const wasteReport = computeMaterialWasteReport(artItems, posOrders);
        return {
          ok: true,
          proposals,
          wasteReport,
          alerts: Array.isArray(intel?.alerts) ? intel.alerts : [],
          learnerStats: getPrintTimeLearner().getStats(),
        };
      } catch (error) {
        return {
          ok: false,
          message: error?.message || 'No se pudo cruzar RIP con órdenes.',
          proposals: [],
          learnerStats: getPrintTimeLearner().getStats(),
        };
      }
    });

    ipcMain.handle('bridge:apply-rip-order-sync', async (_event, payload = {}) => {
      try {
        const stepId = String(payload?.stepId || '').trim();
        const orderCode = String(payload?.orderCode || '').trim();
        const prnFileName = String(payload?.prnFileName || '').trim();
        const estimatedM2 = Number(payload?.estimatedM2 || 0);
        if (supabaseClient && isUuid(stepId)) {
          const note = `Confirmado desde RIP (${prnFileName || 'PRN'} · ${estimatedM2.toFixed(2)} m²)`;
          const { data, error } = await supabaseClient.rpc('update_bridge_work_order_step', {
            p_step_id: stepId,
            p_status: 'completed',
            p_note: note,
          });
          if (error) {
            return { ok: false, message: error.message || 'No se pudo actualizar la orden en Suite.' };
          }
          recordAudit({
            action: 'rip_order_sync',
            source: 'rip-intelligence',
            ok: true,
            message: `${orderCode || stepId} marcado como impreso (${prnFileName})`,
          });
          emitState();
          return { ok: true, result: data || { ok: true }, message: `Orden ${orderCode || ''} actualizada a Impreso.` };
        }
        return {
          ok: false,
          message: 'Esta orden no tiene una sub-orden de Impresión abierta en Suite todavía.',
        };
      } catch (error) {
        return { ok: false, message: error?.message || 'Error sincronizando orden.' };
      }
    });

    ipcMain.handle('bridge:print-pos-ticket-silent', async (_event, order = {}) => {
      try {
        const saleCode = String(order?.sale_code || order?.order_code || '').trim();
        if (!saleCode) return { ok: false, message: 'Código de venta requerido.' };
        const customer = String(order?.customer_name || 'Consumidor Final').trim();
        const total = Number(order?.total || 0).toFixed(2);
        const paid = Number(order?.paid_amount || 0).toFixed(2);
        const bal = Number(order?.balance_due || 0).toFixed(2);
        const lines = String(order?.lines_summary || '').trim();
        const subtitle = [
          `Cliente: ${customer}`,
          `Total: $${total} · Abonado: $${paid} · Saldo: $${bal}`,
          lines ? `Detalle: ${lines.slice(0, 140)}` : '',
          order?.advisor_name ? `Asesor: ${order.advisor_name}` : '',
        ].filter(Boolean).join(' | ');
        return await printTicketSilently({
          order_code: saleCode,
          title: order?.urgent_backorder ? `URGENTE · ${customer}` : customer,
          subtitle,
          qr_url: `https://visualcorp-suite.vercel.app/seguimiento?orden=${encodeURIComponent(saleCode)}`,
          copies: Math.min(4, Math.max(1, Number(order?.copies || 1))),
        });
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:admin-get-executive-summary', async () => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId)) {
          return { ok: false, message: 'Sin conexión a Supabase.' };
        }
        const { data, error } = await supabaseClient.rpc('get_admin_executive_summary_for_bridge', {
          p_organization_id: config.organizationId,
          p_branch_id: isUuid(config.branchId) ? config.branchId : null,
        });
        if (error) return { ok: false, message: error.message };
        return data || { ok: true };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:admin-dispatch-remote-script', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Sin conexión a sucursal en Supabase.' };
        }
        const targetDeviceId = String(payload?.targetDeviceId || '').trim();
        const title = String(payload?.title || 'Comando remoto Admin').trim().slice(0, 120);
        const validation = validateRemoteScriptDispatch({
          shell: payload?.shell || 'powershell',
          executionMode: payload?.executionMode || 'immediate',
          scheduledFor: payload?.scheduledFor || null,
          scriptBody: payload?.scriptBody || '',
        });
        if (!validation.ok) {
          return { ok: false, message: validation.message };
        }

        const { data: userData } = await supabaseClient.auth.getUser();
        const userId = userData?.user?.id || '';
        if (!isUuid(userId)) {
          return { ok: false, message: 'Inicia sesión con Google (Admin) en Ajustes para enviar scripts.' };
        }
        const isLocalSuperadminDevice = SUPERADMIN_DEVICE_IDS.has(String(config.deviceId || '').trim());
        const senderEmail = String(
          config.googleProfile?.userEmail
          || (isLocalSuperadminDevice ? 'estebanico10@gmail.com' : '')
          || userData?.user?.email
          || ''
        ).trim();

        let candidateDevices = [];
        if (targetDeviceId === 'ALL') {
          const { data: devs } = await supabaseClient
            .from('printer_controller_devices')
            .select('id, owner_email')
            .eq('organization_id', config.organizationId)
            .eq('branch_id', config.branchId)
            .eq('device_type', 'windows_bridge')
            .eq('status', 'active')
            .is('revoked_at', null);
          candidateDevices = Array.isArray(devs) ? devs : [];
        } else if (isUuid(targetDeviceId)) {
          const { data: dev } = await supabaseClient
            .from('printer_controller_devices')
            .select('id, owner_email')
            .eq('id', targetDeviceId)
            .maybeSingle();
          candidateDevices = dev ? [dev] : [{ id: targetDeviceId, owner_email: '' }];
        }

        const allowedTargets = [];
        for (const dev of candidateDevices) {
          if (!isUuid(dev?.id)) continue;
          const perm = canSenderDispatchToTarget({
            senderEmail,
            targetOwnerEmail: dev.owner_email || '',
            targetDeviceId: dev.id,
            superadminDeviceIds: SUPERADMIN_DEVICE_IDS,
          });
          if (!perm.allowed) {
            if (targetDeviceId === 'ALL') continue;
            return { ok: false, message: perm.message };
          }
          allowedTargets.push(dev.id);
        }

        if (!allowedTargets.length) {
          return { ok: false, message: 'Selecciona al menos una PC destino válida.' };
        }
        const rows = allowedTargets.map((devId) => ({
          organization_id: config.organizationId,
          branch_id: config.branchId,
          target_device_id: devId,
          title,
          shell: validation.shell,
          script_body: validation.scriptBody,
          run_as_admin: validation.runAsAdmin,
          timeout_seconds: 120,
          execution_mode: validation.executionMode,
          scheduled_for: validation.scheduledFor,
          status: 'pending',
          requested_by: userId,
          requested_by_name: config.operatorName || senderEmail || 'Admin Control',
          requested_by_email: senderEmail || null,
        }));
        const { error } = await supabaseClient.from('fleet_remote_scripts').insert(rows);
        if (error) {
          return {
            ok: false,
            message: /policy|permission|rls|superadministrador/i.test(error.message || '')
              ? (error.message.includes('Equipo protegido')
                ? error.message
                : 'Tu sesión actual no tiene permisos Admin para ejecutar scripts remotos.')
              : error.message,
          };
        }
        const modeLabel = validation.executionMode === 'scheduled'
          ? 'programado'
          : (validation.executionMode === 'user_prompt' ? 'a elección del usuario' : 'inmediato');
        appendLog('info', `Consola Admin: "${title}" (${validation.shell}, ${modeLabel}) enviado a ${allowedTargets.length} PC(s).`);
        return {
          ok: true,
          count: allowedTargets.length,
          message: `Script "${title}" (${modeLabel}) enviado a ${allowedTargets.length} PC(s).`,
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:respond-remote-script-prompt', async (_event, payload = {}) => {
      const scriptId = String(payload?.scriptId || '').trim();
      const accept = Boolean(payload?.accept);
      const script = pendingUserPromptScripts.get(scriptId);
      if (!script) {
        return { ok: false, message: 'La solicitud ya expiró o fue respondida.' };
      }
      pendingUserPromptScripts.delete(scriptId);

      try {
        if (!accept) {
          if (supabaseClient) {
            await supabaseClient.rpc('complete_fleet_remote_script', {
              p_script_id: script.id,
              p_status: 'declined',
              p_exit_code: 0,
              p_stdout: '',
              p_stderr: 'Ejecución rechazada por el usuario en la PC destino.',
            });
          }
          recordAudit({
            action: 'remote_script_declined',
            source: `supabase-${script.shell}`,
            ok: true,
            message: `Rechazado por usuario: ${script.title}`,
          });
          appendLog('info', `Script remoto "${script.title}" rechazado por el usuario.`);
          emitState();
          return { ok: true, declined: true, message: 'Script rechazado.' };
        }

        appendLog('info', `Script remoto (${script.shell}): usuario aceptó ejecutar "${script.title}"...`);
        const execRes = await executeRemoteScript({
          shell: script.shell,
          scriptBody: script.scriptBody,
          runAsAdmin: Boolean(script.runAsAdmin),
          timeoutSeconds: Number(script.timeoutSeconds || 120),
          isAlreadyElevated: Boolean(appStatus.bridgeElevated),
        });
        if (supabaseClient) {
          await supabaseClient.rpc('complete_fleet_remote_script', {
            p_script_id: script.id,
            p_status: execRes.status,
            p_exit_code: execRes.exitCode,
            p_stdout: execRes.stdout || '',
            p_stderr: execRes.stderr || '',
          });
        }
        recordAudit({
          action: 'remote_script',
          source: `supabase-${script.shell}`,
          ok: execRes.status === 'completed',
          message: `${script.title} (aceptado por usuario · exit ${execRes.exitCode})`,
        });
        appendLog(
          execRes.status === 'completed' ? 'success' : 'warn',
          `Script "${script.title}" finalizado (${execRes.status}, código ${execRes.exitCode}).`
        );
        emitState();
        return { ok: execRes.status === 'completed', ...execRes };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:admin-list-remote-scripts', async () => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, scripts: [] };
        }
        const { data, error } = await supabaseClient
          .from('fleet_remote_scripts')
          .select('id,target_device_id,title,shell,script_body,execution_mode,scheduled_for,status,exit_code,stdout_log,stderr_log,requested_by_name,requested_by_email,created_at,finished_at')
          .eq('organization_id', config.organizationId)
          .eq('branch_id', config.branchId)
          .order('created_at', { ascending: false })
          .limit(25);
        if (error) return { ok: false, message: error.message, scripts: [] };
        return { ok: true, scripts: Array.isArray(data) ? data : [] };
      } catch (error) {
        return { ok: false, message: error.message, scripts: [] };
      }
    });

    ipcMain.handle('bridge:admin-list-package-requests', async () => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, packages: [] };
        }
        const { data, error } = await supabaseClient
          .from('fleet_package_requests')
          .select('id,target_device_id,package_id,custom_app_id,status,result_message,requested_by,created_at,started_at,completed_at')
          .eq('organization_id', config.organizationId)
          .eq('branch_id', config.branchId)
          .order('created_at', { ascending: false })
          .limit(15);
        if (error) return { ok: false, message: error.message, packages: [] };
        return { ok: true, packages: Array.isArray(data) ? data : [] };
      } catch (error) {
        return { ok: false, message: error.message, packages: [] };
      }
    });

    ipcMain.handle('bridge:admin-dispatch-package', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Sin conexión a sucursal en Supabase.' };
        }
        const targetDeviceId = String(payload?.targetDeviceId || '').trim();
        const packageId = String(payload?.packageId || '').trim();
        const resolvedPkg = resolveApprovedPackage(packageId);
        if (!resolvedPkg) return { ok: false, message: 'Paquete no permitido en catálogo.' };
        if (!isUuid(targetDeviceId)) return { ok: false, message: 'Selecciona una PC destino.' };
        const { data: userData } = await supabaseClient.auth.getUser();
        const userId = userData?.user?.id || '';
        if (!isUuid(userId)) {
          return { ok: false, message: 'Inicia sesión con Google (Admin) en Ajustes para enviar instaladores.' };
        }
        const isLocalSuperadminDevice = SUPERADMIN_DEVICE_IDS.has(String(config.deviceId || '').trim());
        const senderEmail = String(
          config.googleProfile?.userEmail
          || (isLocalSuperadminDevice ? 'estebanico10@gmail.com' : '')
          || userData?.user?.email
          || ''
        ).trim();
        const { data: targetDev } = await supabaseClient
          .from('printer_controller_devices')
          .select('id, owner_email')
          .eq('id', targetDeviceId)
          .maybeSingle();
        const perm = canSenderDispatchToTarget({
          senderEmail,
          targetOwnerEmail: targetDev?.owner_email || '',
          targetDeviceId,
          superadminDeviceIds: SUPERADMIN_DEVICE_IDS,
        });
        if (!perm.allowed) {
          return { ok: false, message: perm.message };
        }
        const { error } = await supabaseClient.from('fleet_package_requests').insert({
          organization_id: config.organizationId,
          branch_id: config.branchId,
          target_device_id: targetDeviceId,
          package_id: resolvedPkg.id,
          status: 'queued',
          requested_by: userId,
        });
        if (error) return { ok: false, message: error.message };
        appendLog('info', `Torre Admin: instalación de ${resolvedPkg.name} enviada a ${targetDeviceId.slice(0, 8)}.`);
        return { ok: true, message: `Instalación de ${resolvedPkg.name} enviada a la PC destino.` };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:admin-update-device-assignment', async (_event, payload = {}) => {
      try {
        if (!supabaseClient) return { ok: false, message: 'Sin conexión a Supabase.' };
        const { data, error } = await supabaseClient.rpc('update_printer_device_assignment', {
          p_device_id: String(payload?.deviceId || '').trim(),
          p_display_name: payload?.displayName ?? null,
          p_assigned_person: payload?.assignedPerson ?? null,
          p_assigned_area: payload?.assignedArea ?? null,
          p_station_role: payload?.stationRole ?? null,
        });
        if (error) return { ok: false, message: error.message };
        if (data && data.ok === false) {
          return { ok: false, message: data.error || 'No se pudo actualizar la asignación.' };
        }
        return { ok: true, ...(data || {}) };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:admin-get-zero-touch-status', async () => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId)) {
          return { ok: false, message: 'Sin conexión a organización en Supabase.' };
        }
        const { data, error } = await supabaseClient.rpc('get_fleet_zero_touch_status', {
          p_organization_id: config.organizationId,
        });
        if (error) return { ok: false, message: error.message };
        return data || { ok: false };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:admin-save-zero-touch-secrets', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId)) {
          return { ok: false, message: 'Sin conexión a organización en Supabase.' };
        }
        const { data, error } = await supabaseClient.rpc('admin_save_fleet_zero_touch_secrets', {
          p_organization_id: config.organizationId,
          p_smb_username: payload?.smbUsername ?? null,
          p_smb_password: payload?.smbPassword || null,
          p_rustdesk_password: payload?.rustdeskPassword || null,
        });
        if (error) return { ok: false, message: error.message };
        return { ok: true, message: 'Credenciales 1-Clic guardadas de forma cifrada en Supabase Vault.', ...(data || {}) };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:launch-remote-desktop', async (_event, payload = {}) => {
      try {
        const mode = String(payload?.mode || 'rustdesk').trim().toLowerCase();
        const ip = String(payload?.tailscaleIp || payload?.lanIp || '').trim();
        if (mode === 'rdp') {
          return launchWindowsRdp({ ip });
        }
        if (mode === 'parsec') {
          const target = resolveParsecLaunchTarget({ peerId: payload?.parsecPeerId });
          if (!target.ok) return target;
          if (target.url && /^parsec:\/\/peer_id=[A-Za-z0-9_-]{4,64}$/i.test(target.url)) {
            await shell.openExternal(target.url);
            return { ok: true, message: `Abriendo Parsec (${target.peerId})...` };
          }
          return { ok: false, message: 'No se pudo construir enlace Parsec.' };
        }
        const bundle = await fetchZeroTouchBundle();
        return await launchRustDeskDirect({ ip, password: bundle?.rustdeskPassword || '' });
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:admin-provision-rustdesk', async (_event, payload = {}) => {
      try {
        if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
          return { ok: false, message: 'Sin conexión a sucursal en Supabase.' };
        }
        const targetDeviceId = String(payload?.targetDeviceId || '').trim();
        if (targetDeviceId !== 'ALL' && !isUuid(targetDeviceId)) {
          return { ok: false, message: 'Selecciona una PC válida.' };
        }
        const { data: userData } = await supabaseClient.auth.getUser();
        const userId = userData?.user?.id || '';
        if (!isUuid(userId)) {
          return { ok: false, message: 'Inicia sesión con Google (Admin) en Ajustes.' };
        }
        const bundle = await fetchZeroTouchBundle();
        const scriptBody = buildRustDeskProvisionScript({ password: bundle?.rustdeskPassword || '' });
        const requesterName = String(
          config.operatorName || userData?.user?.user_metadata?.full_name || userData?.user?.email || 'Admin'
        ).slice(0, 80);
        const { data, error } = await supabaseClient
          .from('fleet_remote_scripts')
          .insert({
            organization_id: config.organizationId,
            branch_id: config.branchId,
            target_device_id: targetDeviceId,
            title: 'Instalar y configurar RustDesk Direct IP (Tailscale)',
            shell: 'powershell',
            script_body: scriptBody,
            run_as_admin: true,
            timeout_seconds: 120,
            status: 'pending',
            requested_by: userId,
            requested_by_name: requesterName,
          })
          .select('id,status,created_at')
          .single();
        if (error) return { ok: false, message: error.message };
        return {
          ok: true,
          script: data,
          message: 'Aprovisionamiento de RustDesk enviado (se instala y configura solo por Tailscale).',
        };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });

    ipcMain.handle('bridge:run-one-click-setup', async (_event, payload = {}) => {
      return runOneClickSetupForStation({
        forceMigrate: Boolean(payload?.forceMigrate),
        includeRustDesk: Boolean(payload?.includeRustDesk),
      });
    });

    // ================= ESTUDIO TIFF & PREPRENSA IA =================
    const sendStudioProgress = (info = {}) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('bridge:tiff-studio-progress', info);
      }
    };

    ipcMain.handle('bridge:tiff-studio-pick-files', async (_event, payload = {}) => {
      const mode = payload?.mode === 'tiff_only' ? 'tiff_only' : 'all';
      const filters =
        mode === 'tiff_only'
          ? [{ name: 'Archivos TIFF', extensions: ['tif', 'tiff'] }]
          : [
              {
                name: 'Artes, Imágenes y PDF',
                extensions: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'svg', 'pdf', 'tif', 'tiff'],
              },
            ];
      const dlg = await dialog.showOpenDialog(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, {
        title: mode === 'tiff_only' ? 'Seleccionar TIFF para optimizar' : 'Seleccionar archivos para Estudio TIFF & IA',
        properties: mode === 'tiff_only' ? ['openFile'] : ['openFile', 'multiSelections'],
        filters,
      });
      if (dlg.canceled || !Array.isArray(dlg.filePaths)) return { canceled: true, filePaths: [] };
      return { canceled: false, filePaths: dlg.filePaths.slice(0, 25) };
    });

    ipcMain.handle('bridge:tiff-studio-inspect', async (_event, payload = {}) => {
      try {
        return await inspectStudioSource({ filePath: String(payload?.filePath || '') });
      } catch (err) {
        return { ok: false, message: err?.message || 'Error inspeccionando el archivo.' };
      }
    });

    ipcMain.handle('bridge:tiff-studio-read-pdf', async (_event, payload = {}) => {
      try {
        const target = path.resolve(String(payload?.filePath || ''));
        if (!target || path.extname(target).toLowerCase() !== '.pdf' || !fs.existsSync(target)) {
          return { ok: false, message: 'Archivo PDF no encontrado.' };
        }
        const stat = await fs.promises.stat(target);
        if (stat.size > 150 * 1024 * 1024) {
          return { ok: false, message: 'El PDF supera 150 MB.' };
        }
        const buf = await fs.promises.readFile(target);
        return { ok: true, base64: buf.toString('base64'), fileName: path.basename(target), sizeBytes: stat.size };
      } catch (err) {
        return { ok: false, message: err?.message || 'Error leyendo PDF.' };
      }
    });

    ipcMain.handle('bridge:tiff-studio-engines', async () => {
      try {
        const info = await detectUpscalerEngines(app.getPath('userData'), {
          replicateApiToken: config.replicateApiToken,
        });
        return {
          ok: true,
          ...info,
          defaultOutputDir: normalizeSafeFolderPath(config.tiffStudioOutputDir) || normalizeSafeFolderPath(config.artQueueDirPath) || '',
          artQueueDirPath: normalizeSafeFolderPath(config.artQueueDirPath) || '',
        };
      } catch (err) {
        return { ok: false, message: err?.message || 'Error detectando motores IA.', engines: [] };
      }
    });

    ipcMain.handle('bridge:tiff-studio-install-realesrgan', async () => {
      try {
        const res = await installRealEsrganEngine(app.getPath('userData'), sendStudioProgress);
        appendLog('info', '[Estudio TIFF] Motor Real-ESRGAN NCNN Vulkan instalado localmente.');
        return res;
      } catch (err) {
        appendLog('warn', `[Estudio TIFF] Error instalando Real-ESRGAN: ${err?.message || err}`);
        return { ok: false, message: err?.message || 'No se pudo instalar Real-ESRGAN.' };
      }
    });

    ipcMain.handle('bridge:tiff-studio-save-settings', async (_event, payload = {}) => {
      try {
        const nextPatch = {};
        if (typeof payload?.tiffStudioOutputDir === 'string') {
          nextPatch.tiffStudioOutputDir = normalizeSafeFolderPath(payload.tiffStudioOutputDir);
        }
        if (typeof payload?.replicateApiToken === 'string') {
          nextPatch.replicateApiToken = payload.replicateApiToken.trim().slice(0, 200);
        }
        persistConfig({ ...config, ...nextPatch });
        return {
          ok: true,
          replicateConfigured: Boolean(config.replicateApiToken),
          defaultOutputDir: normalizeSafeFolderPath(config.tiffStudioOutputDir) || normalizeSafeFolderPath(config.artQueueDirPath) || '',
        };
      } catch (err) {
        return { ok: false, message: err?.message || 'No se pudo guardar la configuración.' };
      }
    });

    ipcMain.handle('bridge:tiff-studio-export', async (_event, payload = {}) => {
      try {
        const fallbackDir = normalizeSafeFolderPath(config.tiffStudioOutputDir) || normalizeSafeFolderPath(config.artQueueDirPath) || '';
        const res = await exportStudioTiff(
          {
            ...payload,
            outputDir: String(payload?.outputDir || '').trim() || fallbackDir,
            userDataDir: app.getPath('userData'),
            replicateApiToken: config.replicateApiToken || '',
          },
          sendStudioProgress,
        );
        appendLog(
          'info',
          `[Estudio TIFF] Exportado ${res.artId} (${res.files?.length || 1} archivo(s), IA: ${res.upscaledWith})${res.orderCode ? ` · Orden ${res.orderCode}` : ''}.`,
        );

        const queueDir = normalizeSafeFolderPath(config.artQueueDirPath);
        const firstPath = String(res.files?.[0]?.filePath || '');
        if (queueDir && firstPath && path.resolve(firstPath).toLowerCase().startsWith(path.resolve(queueDir).toLowerCase())) {
          if (artQueueService && typeof artQueueService.scanNow === 'function') {
            setTimeout(() => void artQueueService.scanNow({ reason: 'tiff_studio_export' }), 900);
          }
        }

        if (supabaseClient && isUuid(config.organizationId) && res.orderCode) {
          const cleanName = String(res.files?.[0]?.fileName || '');
          if (cleanName) {
            try {
              await supabaseClient
                .from('fleet_art_queue')
                .update({
                  order_code: res.orderCode,
                  tiff_meta: {
                    ...(res.files?.[0]?.tiffMeta || {}),
                    artId: res.artId,
                    productionJobId: res.productionJobId || null,
                    upscaledWith: res.upscaledWith,
                    inkEstimate: res.inkEstimate || undefined,
                  },
                  updated_at: new Date().toISOString(),
                })
                .eq('organization_id', config.organizationId)
                .eq('file_name', cleanName);
            } catch {
              // Ignore telemetry/order tag update errors
            }
          }
        }

        return res;
      } catch (err) {
        appendLog('warn', `[Estudio TIFF] Falló exportación: ${err?.message || err}`);
        return { ok: false, message: err?.message || 'Error exportando TIFF.' };
      }
    });

    ipcMain.handle('bridge:tiff-studio-optimize-tiff', async (_event, payload = {}) => {
      try {
        const res = await optimizeExistingTiff(payload);
        appendLog('info', `[Estudio TIFF] Optimizado TIFF (${res.savedPct}% ahorro): ${res.outputFileName}`);
        return res;
      } catch (err) {
        return { ok: false, message: err?.message || 'Error optimizando TIFF.' };
      }
    });

    ipcMain.handle('bridge:tiff-studio-list-registry', async (_event, payload = {}) => {
      try {
        const search = String(payload?.search || '').trim().toLowerCase();
        const items = await loadStudioRegistry(app.getPath('userData'));
        const filtered = search
          ? items.filter((it) =>
              `${it.artId || ''} ${it.fileName || ''} ${it.orderCode || ''} ${it.customerName || ''} ${it.advisorName || ''}`
                .toLowerCase()
                .includes(search),
            )
          : items;
        const enriched = await Promise.all(
          filtered.slice(0, 80).map(async (it) => {
            let thumbDataUrl = '';
            if (it.thumbPath && fs.existsSync(it.thumbPath)) {
              try {
                const buf = await fs.promises.readFile(it.thumbPath);
                thumbDataUrl = `data:image/webp;base64,${buf.toString('base64')}`;
              } catch {
                thumbDataUrl = '';
              }
            }
            return { ...it, thumbDataUrl };
          }),
        );
        return { ok: true, items: enriched };
      } catch (err) {
        return { ok: false, items: [], message: err?.message || 'Error listando registro Studio.' };
      }
    });

    ipcMain.handle('bridge:tiff-studio-link-order', async (_event, payload = {}) => {
      try {
        const artId = String(payload?.artId || '').trim().toUpperCase();
        const orderCode = String(payload?.orderCode || '').trim().toUpperCase();
        const productionJobId = payload?.productionJobId || null;
        const customerName = String(payload?.customerName || '').trim();
        const updated = await updateStudioRegistryLink(app.getPath('userData'), {
          artId,
          orderCode,
          productionJobId,
          customerName,
          notes: payload?.notes,
        });
        if (!updated) {
          return { ok: false, message: `No se encontró el arte ${artId} en el registro local.` };
        }
        if (supabaseClient && isUuid(config.organizationId) && orderCode && updated.fileName) {
          try {
            await supabaseClient
              .from('fleet_art_queue')
              .update({
                order_code: orderCode,
                customer_name: customerName || null,
                updated_at: new Date().toISOString(),
              })
              .eq('organization_id', config.organizationId)
              .or(`file_name.eq.${updated.fileName},job_title.ilike.%${artId}%`);
          } catch {
            // Ignore Supabase update failures
          }
        }
        appendLog('info', `[Estudio TIFF] Arte ${artId} vinculado a orden ${orderCode || 'sin código'}.`);
        return { ok: true, entry: updated };
      } catch (err) {
        return { ok: false, message: err?.message || 'No se pudo vincular el arte con la orden.' };
      }
    });

    ipcMain.handle('bridge:tiff-studio-open-path', async (_event, payload = {}) => {
      try {
        const target = path.resolve(String(payload?.filePath || ''));
        if (!target || !fs.existsSync(target)) {
          return { ok: false, message: 'El archivo no existe en disco.' };
        }
        shell.showItemInFolder(target);
        return { ok: true };
      } catch (err) {
        return { ok: false, message: err?.message || 'No se pudo abrir la ubicación.' };
      }
    });

    // ================= MEJORADOR DE IMÁGENES IA =================
    const sendEnhancerProgress = (info = {}) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('bridge:enhancer-progress', info);
      }
    };

    ipcMain.handle('bridge:enhancer-pick-files', async () => {
      const dlg = await dialog.showOpenDialog(mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined, {
        title: 'Seleccionar imágenes para Mejorador IA',
        properties: ['openFile', 'multiSelections'],
        filters: [
          {
            name: 'Imágenes (JPG, PNG, WebP, SVG, TIFF)',
            extensions: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'svg', 'tif', 'tiff'],
          },
        ],
      });
      if (dlg.canceled || !Array.isArray(dlg.filePaths)) return { canceled: true, filePaths: [] };
      return { canceled: false, filePaths: dlg.filePaths.slice(0, 50) };
    });

    ipcMain.handle('bridge:enhancer-inspect', async (_event, payload = {}) => {
      try {
        const res = await inspectEnhancerSource({ filePath: String(payload?.filePath || '') });
        return { ...res, presets: ENHANCER_PRESETS };
      } catch (err) {
        return { ok: false, message: err?.message || 'Error leyendo la imagen.' };
      }
    });

    ipcMain.handle('bridge:enhancer-preview', async (_event, payload = {}) => {
      try {
        return await previewImageAdjustments(payload || {});
      } catch (err) {
        return { ok: false, message: err?.message || 'Error generando vista previa.' };
      }
    });

    ipcMain.handle('bridge:enhancer-run', async (_event, payload = {}) => {
      try {
        const res = await enhanceImage(
          {
            ...payload,
            userDataDir: app.getPath('userData'),
            replicateApiToken: config.replicateApiToken || '',
          },
          sendEnhancerProgress,
        );
        appendLog(
          'info',
          `[Mejorador IA] ${res.beforeWidth}x${res.beforeHeight} -> ${res.afterWidth}x${res.afterHeight} (${res.engineUsed}${res.tileUsed ? ` tile=${res.tileUsed}` : ''}, ${Math.round((res.elapsedMs || 0) / 1000)}s): ${res.outputFileName}`,
        );
        return res;
      } catch (err) {
        appendLog('warn', `[Mejorador IA] Falló proceso: ${err?.message || err}`);
        return { ok: false, message: err?.message || 'No se pudo mejorar la imagen.' };
      }
    });

    ipcMain.handle('bridge:enhancer-cancel', async () => {
      return cancelActiveEnhancerJob();
    });
  }

  async function runOneClickSetupForStation({ forceMigrate = false, includeRustDesk = false } = {}) {
    const steps = [];
    try {
      const tsRes = await connectRemoteOfficeAuto({ forceMigrate: Boolean(forceMigrate) });
      steps.push({ step: 'tailscale', ok: Boolean(tsRes?.ok), message: tsRes?.message || 'Tailscale verificado.' });

      const bundle = await fetchZeroTouchBundle();
      if (bundle?.ok && bundle.smbUsername && bundle.smbPassword) {
        steps.push({ step: 'vault', ok: true, message: `Credenciales SMB (${bundle.smbUsername}) aplicadas desde Vault.` });
      } else {
        steps.push({ step: 'vault', ok: false, message: 'Sin contraseña SMB en Vault (se usarán sesiones Windows locales).' });
      }

      if (includeRustDesk) {
        const rdScript = buildRustDeskProvisionScript({ password: bundle?.rustdeskPassword || '' });
        const rdRes = await executeRemoteScript({
          shell: 'powershell',
          scriptBody: rdScript,
          timeoutSeconds: 120,
        }).catch((e) => ({ ok: false, exitCode: -1, stderr: e?.message || 'Error' }));
        steps.push({
          step: 'rustdesk',
          ok: Boolean(rdRes?.ok),
          message: rdRes?.ok ? 'RustDesk listo en modo Direct IP (Tailscale).' : (rdRes?.stderr || 'RustDesk no pudo instalarse ahora.'),
        });
      }

      if (config.artQueueDirPath && artQueueService && typeof artQueueService.scanNow === 'function') {
        try {
          await artQueueService.scanNow({ reason: 'one-click-setup' });
        } catch {}
      }
      await syncFleetDeviceTelemetry(connectionEpoch).catch(() => {});

      return {
        ok: Boolean(tsRes?.ok),
        steps,
        message: tsRes?.message || 'Configuración 1-Clic completada.',
        state: getSnapshot(),
      };
    } catch (error) {
      return { ok: false, steps, message: error.message, state: getSnapshot() };
    }
  }

  async function fetchFleetPeersTelemetry() {
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
      return [];
    }
    try {
      const { data, error } = await supabaseClient
        .from('fleet_device_telemetry')
        .select('device_id,hostname,lan_ip,tailscale_ip,tailscale_online,updated_at')
        .eq('organization_id', config.organizationId)
        .eq('branch_id', config.branchId)
        .order('updated_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      const now = Date.now();
      return data.map((row) => {
        const ts = row.updated_at ? Date.parse(row.updated_at) : 0;
        const fresh = Boolean(ts && now - ts < 3 * 60_000);
        return {
          device_id: row.device_id,
          device_name: row.hostname || 'Estación',
          hostname: row.hostname || '',
          lan_ips: row.lan_ip ? [row.lan_ip] : [],
          tailscale_ip: row.tailscale_ip || null,
          online: fresh,
        };
      });
    } catch {
      return [];
    }
  }

  async function fetchCloudNetworkShares() {
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
      return [];
    }
    try {
      const { data, error } = await supabaseClient
        .from('fleet_network_shares')
        .select('id,host_device_id,name,share_name,default_letter,lan_host,tailscale_host,access_mode,auto_mount,active,notes,gateway_enabled,gateway_host,gateway_port,gateway_token,gateway_updated_at')
        .eq('organization_id', config.organizationId)
        .eq('branch_id', config.branchId)
        .eq('active', true)
        .order('default_letter', { ascending: true });
      if (error || !Array.isArray(data)) return [];
      return data;
    } catch {
      return [];
    }
  }

  async function mountResolvedCloudShare(share, options = {}) {
    const initialResolved = resolveShareUncPath(share, Boolean(options.preferTailscale), options);
    if (!initialResolved) {
      return { ok: false, message: 'Recurso compartido inválido o sin rutas LAN/Tailscale válidas.' };
    }

    const lanHost = extractUncHost(initialResolved.lanUnc);
    const tailHost = extractUncHost(initialResolved.tailscaleUnc);
    let preferTailscaleNow = Boolean(options.preferTailscale);
    if (lanHost && tailHost) {
      const [lanReachable, tailReachable] = await Promise.all([
        checkTcpPort(lanHost, 445, 900).then((r) => Boolean(r?.reachable || r?.open)).catch(() => false),
        checkTcpPort(tailHost, 445, 2000).then((r) => Boolean(r?.reachable || r?.open)).catch(() => false),
      ]);
      if (!lanReachable && !tailReachable && Date.now() - lastAutoTailscaleAttemptAt > 45000) {
        lastAutoTailscaleAttemptAt = Date.now();
        try {
          const tsNow = await getTailscaleStatus({ forceRefresh: true }).catch(() => null);
          if (!tsNow?.online && supabaseClient && isUuid(config.organizationId)) {
            await performZeroTouchOneClickSetup({ includeRustDesk: false, forceMigrate: false }).catch(() => {});
          }
        } catch {}
      }
      if (!lanReachable) {
        preferTailscaleNow = true;
      }
    }

    const resolved = resolveShareUncPath(share, preferTailscaleNow, options) || initialResolved;
    const isGatewayOnlyShare = /\[Gateway Anti-SMB:\s*\/webdav-share\//i.test(String(share?.notes || ''));
    if (isGatewayOnlyShare && share?.gateway_enabled && share?.gateway_host && share?.gateway_token) {
      const webdavUrl = buildShareWebDavUrl(share);
      const gwRes = await mountGatewayAntiSmbDrive({
        webdavUrl,
        token: String(share.gateway_token).trim(),
        driveLetter: resolved.letter,
        volumeName: `${resolved.label} (Anti-SMB)`,
        allowAutoLetter: true,
      });
      appendLog(gwRes.ok ? 'info' : 'warn', `Disco Anti-SMB ${gwRes.letter || resolved.letter} (${resolved.label}): ${gwRes.message}`);
      return gwRes;
    }

    const username = String(options.username || '').trim().replace(/[\r\n]/g, '').slice(0, 96);
    const password = typeof options.password === 'string' ? options.password : '';
    const persistent = options.persistent === undefined ? resolved.autoMount : Boolean(options.persistent);

    const alternateUncs = [resolved.tailscaleUnc, resolved.lanUnc].filter(Boolean);
    if (!preferTailscaleNow && resolved.lanUnc) {
      alternateUncs.reverse();
    }
    let res = await mountSmbDriveSmart({
      letter: resolved.letter,
      uncPath: resolved.primaryUnc,
      alternateUncs,
      label: resolved.label,
      username,
      password,
      persistent,
      allowAutoLetter: true,
      allowShortcutFallback: true,
    });

    if (!res.ok && resolved.fallbackUnc) {
      appendLog(
        'info',
        `Montaje primario ${resolved.primaryUnc} falló; intentando ruta alterna ${resolved.fallbackUnc}...`,
      );
      res = await mountSmbDriveSmart({
        letter: resolved.letter,
        uncPath: resolved.fallbackUnc,
        alternateUncs,
        label: resolved.label,
        username,
        password,
        persistent,
        allowAutoLetter: true,
        allowShortcutFallback: true,
      });
    }

    if (!res.ok && share?.gateway_enabled && share?.gateway_host && share?.gateway_token) {
      appendLog('info', `SMB falló para ${resolved.letter}; activando respaldo Anti-SMB (WebClient/Rclone)...`);
      const webdavUrl = buildShareWebDavUrl(share);
      const gwRes = await mountGatewayAntiSmbDrive({
        webdavUrl,
        token: String(share.gateway_token).trim(),
        driveLetter: resolved.letter,
        volumeName: `${resolved.label} (Anti-SMB)`,
        allowAutoLetter: true,
      });
      if (gwRes.ok) {
        res = gwRes;
      }
    }

    appendLog(res.ok ? 'info' : 'warn', `Disco nube ${res.letter || resolved.letter} (${resolved.label}): ${res.message}`);
    return res;
  }

  async function fetchZeroTouchBundle() {
    if (!supabaseClient || !isUuid(config.organizationId)) return null;
    try {
      const { data, error } = await supabaseClient.rpc('get_fleet_provisioning_bundle_for_bridge', {
        p_organization_id: config.organizationId,
        p_branch_id: isUuid(config.branchId) ? config.branchId : null,
      });
      if (error || !data?.ok) return null;
      return data;
    } catch {
      return null;
    }
  }

  async function autoMountCloudShares({ includeManual = false, verifiedTailnet = null, isCurrent = () => true } = {}) {
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
      return { ok: false, mounted: 0, message: 'Sin conexión activa a Visual Corp Suite.' };
    }
    const [shares, activeMappings, tailscale, network, bundle] = await Promise.all([
      fetchCloudNetworkShares(),
      listActiveSmbMappings(),
      getTailscaleStatus(),
      Promise.resolve(detectLocalNetworkSummary()),
      fetchZeroTouchBundle(),
    ]);
    const candidates = shares.filter((share) => includeManual || share.auto_mount);
    const hasLan = Array.isArray(network?.lanIps) && network.lanIps.length > 0;
    const preferTailscale = Boolean(verifiedTailnet) || (!hasLan && Boolean(tailscale?.online));

    const vaultUser = String(bundle?.smbUsername || '').trim();
    const vaultPass = typeof bundle?.smbPassword === 'string' ? bundle.smbPassword : '';
    if (vaultUser && vaultPass) {
      const uniqueHosts = [...new Set(candidates.flatMap((s) => [s.lan_host, s.tailscale_host]).filter(Boolean))];
      for (const host of uniqueHosts) {
        try {
          await saveSmbCredentialLocal(host, vaultUser, vaultPass);
        } catch {
          // Non-fatal credential cache error
        }
      }
    }

    if (verifiedTailnet) {
      const verifiedStatus = await getTailscaleEnrollmentStatus();
      if (!isCurrent() || verifiedStatus.backendState !== 'Running'
        || normalizeTailnetDnsSuffix(verifiedStatus.tailnetDnsSuffix) !== verifiedTailnet) {
        return { ok: false, mounted: 0, message: 'El montaje se detuvo porque cambió la red o la sesión de la sucursal.' };
      }
    }

    let mounted = 0;
    let skipped = 0;
    let failed = 0;
    let lastError = '';
    for (const share of candidates) {
      if (isQuitting || !isCurrent()) {
        return { ok: false, mounted, skipped, failed, message: 'El montaje se detuvo porque cambió la sesión de la sucursal.' };
      }
      let effectivePreferTailscale = preferTailscale;
      let resolved = resolveShareUncPath(share, effectivePreferTailscale, { verifiedTailnet });
      if (!verifiedTailnet) {
        const bestRoute = await resolveBestShareRoute(share, { verifiedTailnet });
        if (bestRoute?.resolved) {
          resolved = bestRoute.resolved;
          effectivePreferTailscale = Boolean(bestRoute.preferTailscale);
        }
      }
      if (!resolved) {
        if (verifiedTailnet) {
          failed += 1;
          lastError = 'No hay ruta Tailscale válida para el disco.';
        }
        continue;
      }
      const shareTargets = [resolved.primaryUnc, resolved.fallbackUnc, resolved.lanUnc, resolved.tailscaleUnc].filter(Boolean);
      if (share?.gateway_enabled && share?.gateway_host) {
        shareTargets.push(buildShareWebDavUrl(share));
      }
      const already = findExistingMappingForShare({
        targetUncs: shareTargets,
        activeMappings,
      });
      if (already && already.healthy) {
        // Preserve active WebDAV / Anti-SMB mounts instead of probing SMB port 445
        if (/@\d+\\.*webdav/i.test(String(already.uncPath || ''))) {
          skipped += 1;
          continue;
        }
        // Roaming check: if active mount is on old LAN/TS host while primaryUnc switched, migrate only if needed
        if (
          normalizeUncPath(already.uncPath) === normalizeUncPath(resolved.primaryUnc) ||
          verifiedTailnet
        ) {
          skipped += 1;
          continue;
        }
        // Check if currently mapped UNC is still actually accessible; if not, unmount & mount live route
        const curHost = extractUncHost(already.uncPath);
        const curProbe = curHost ? await checkTcpPort(curHost, 445, 500) : { reachable: false };
        if (curProbe.reachable) {
          skipped += 1;
          continue;
        }
        if (already.letter && already.letter !== 'UNC') {
          await unmountSmbDrive(already.letter).catch(() => {});
        }
      }
      const res = await mountResolvedCloudShare(share, {
        preferTailscale: effectivePreferTailscale,
        verifiedTailnet,
        username: vaultUser,
        password: vaultPass,
      });
      if (res.ok) {
        if (res.alreadyMounted) skipped += 1;
        else mounted += 1;
      } else {
        failed += 1;
        if (res.message) lastError = res.message;
      }
    }

    if ((!config.artQueueDirPath || !fs.existsSync(config.artQueueDirPath)) && mounted + skipped > 0) {
      const freshMappings = await listActiveSmbMappings({ forceRefresh: true }).catch(() => activeMappings);
      const autoDetected = autoDetectArtQueueDir(freshMappings, config.smbMounts);
      if (autoDetected.found) {
        persistConfig({ ...config, artQueueDirPath: autoDetected.dirPath });
        appendLog('info', `Cola de Artes autodetectada tras montar discos: ${autoDetected.dirPath}`);
        emitState();
      }
    }

    const summary = failed > 0 && mounted === 0 && lastError
      ? `Discos nube: ${mounted} montados, ${skipped} ya conectados, ${failed} con error (${lastError}).`
      : `Discos nube: ${mounted} montados, ${skipped} ya conectados, ${failed} con error.`;
    if (candidates.length > 0) appendLog(failed > 0 && mounted === 0 ? 'warn' : 'info', summary);
    return { ok: failed === 0 || mounted > 0, mounted, skipped, failed, message: summary };
  }

  async function syncFleetDeviceTelemetry(epoch = connectionEpoch) {
    if (
      isQuitting ||
      isSyncingFleetTelemetry ||
      epoch !== connectionEpoch ||
      !supabaseClient ||
      !isUuid(config.deviceId) ||
      !isUuid(config.organizationId) ||
      !isUuid(config.branchId)
    ) {
      return false;
    }
    isSyncingFleetTelemetry = true;
    try {
      const [network, tailscale, activeMappings, systemDrive] = await Promise.all([
        Promise.resolve(detectLocalNetworkSummary()),
        getTailscaleStatus(),
        listActiveSmbMappings(),
        getSystemDriveSpace(),
      ]);
      let ripAlertSummary = [];
      try {
        ripAlertSummary = (await getCachedRipIntelligenceAsync({ notifyNew: true })).alerts.slice(0, 6);
      } catch {
        ripAlertSummary = [];
      }
      let dailyPrintedSqm = 0;
      try {
        const snap = artQueueService ? await artQueueService.getSnapshot() : null;
        if (snap && Array.isArray(snap.items)) {
          const todayKey = snap.todayKey || getArtQueueDateKey();
          const printedToday = snap.items.filter((i) => (i.status === 'printed' || i.sentToRip) && (!i.queueDate || i.queueDate === todayKey));
          dailyPrintedSqm = computeMaterialWasteReport(printedToday, []).totalPrintedSqm;
        }
      } catch {
        dailyPrintedSqm = 0;
      }
      const metrics = getLiveSystemMetrics();
      const firstLan = Array.isArray(network?.lanIps) && network.lanIps[0] ? network.lanIps[0].address : null;
      const clampPct = (val) => Math.min(100, Math.max(0, Math.round(Number(val || 0))));
      const payload = {
        device_id: config.deviceId,
        organization_id: config.organizationId,
        branch_id: config.branchId,
        hostname: String(network?.hostname || os.hostname() || '').slice(0, 120),
        lan_ip: firstLan ? String(firstLan).slice(0, 64) : null,
        tailscale_ip: tailscale?.ip || network?.tailscaleIp || null,
        tailscale_online: Boolean(tailscale?.online),
        tailnet_name: tailscale?.tailnetName || null,
        cpu_percent: clampPct(metrics?.cpuPercent),
        ram_percent: clampPct(metrics?.ramPercent),
        ram_used_mb: Math.max(0, Math.round(Number(metrics?.ramUsedMb || 0))),
        ram_total_mb: Math.max(0, Math.round(Number(metrics?.ramTotalMb || 0))),
        disk_free_gb: systemDrive ? systemDrive.freeGb : null,
        disk_total_gb: systemDrive ? systemDrive.totalGb : null,
        disk_free_percent: systemDrive ? systemDrive.freePercent : null,
        uptime_seconds: Math.max(0, Math.round(Number(metrics?.uptimeSeconds || 0))),
        bridge_version: app ? app.getVersion() : '2.11.0',
        rustdesk_installed: detectLocalRustDeskInstalled(),
        parsec_peer_id: detectLocalParsecPeerId(),
        gateway_port: Number(config.remoteGatewayPort) || DEFAULT_GATEWAY_PORT,
        gateway_token: String(config.remoteGatewayToken || '').trim() || null,
        pc_explorer_allowed: config.allowRemotePcExplorer !== false,
        rip_alert_summary: ripAlertSummary,
        rip_alerts_count: ripAlertSummary.length,
        health_summary: healthTelemetry.getSummary(),
        daily_printed_sqm: Number((dailyPrintedSqm || 0).toFixed(2)),
        active_print_eta_seconds: Number.isFinite(Number(telemetryData?.printTimeEstimate?.etaSeconds))
          ? Math.max(0, Math.round(Number(telemetryData.printTimeEstimate.etaSeconds)))
          : null,
        active_print_elapsed_seconds: Number.isFinite(Number(telemetryData?.printTimeEstimate?.elapsedSeconds))
          ? Math.max(0, Math.round(Number(telemetryData.printTimeEstimate.elapsedSeconds)))
          : null,
        active_print_speed_mode: telemetryData?.printTimeEstimate?.speedMode || null,
        active_print_direction: telemetryData?.printTimeEstimate?.directionMode || null,
        mounted_drives: activeMappings.slice(0, 24).map((m) => ({
          letter: m.letter,
          uncPath: m.uncPath,
          status: m.status,
        })),
      };
      const { error } = await supabaseClient
        .from('fleet_device_telemetry')
        .upsert(payload, { onConflict: 'device_id' });
      if (!error && payload.lan_ip && payload.tailscale_ip) {
        try {
          await supabaseClient.rpc('auto_sync_share_tailscale_host', {
            p_organization_id: config.organizationId,
            p_lan_ip: payload.lan_ip,
            p_tailscale_ip: payload.tailscale_ip,
          });
        } catch {
          // Non-fatal share host auto-sync
        }
      }
      return !error;
    } catch {
      return false;
    } finally {
      isSyncingFleetTelemetry = false;
    }
  }

  async function reconcileAutoMountShares(reason = 'auto') {
    if (isQuitting || isReconcilingSmb) return;
    const now = Date.now();
    if (now - lastSmbReconcileAt < 120_000) return;
    isReconcilingSmb = true;
    lastSmbReconcileAt = now;
    try {
      const autoMounts = sanitizeSmbMounts(config.smbMounts).filter((item) => item.autoMount);
      for (const item of autoMounts) {
        if (isQuitting) break;
        await mountSmbDriveSmart({
          letter: item.letter,
          uncPath: item.uncPath,
          label: item.label,
          username: item.username,
          persistent: true,
          allowAutoLetter: true,
          allowShortcutFallback: true,
        }).catch(() => {});
      }
      if (supabaseClient && isUuid(config.organizationId) && isUuid(config.branchId)) {
        await autoMountCloudShares({ includeManual: false }).catch(() => {});
      }
      appendLog('info', `Verificación automática de discos (${reason}) completada.`);
    } finally {
      isReconcilingSmb = false;
    }
  }

  async function fetchFleetMessages() {
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
      return [];
    }
    try {
      const { data, error } = await supabaseClient
        .from('fleet_messages')
        .select('id,organization_id,branch_id,sender_type,sender_name,sender_device_id,target_device_id,priority,body,created_at')
        .eq('organization_id', config.organizationId)
        .eq('branch_id', config.branchId)
        .order('created_at', { ascending: false })
        .limit(25);
      if (error || !Array.isArray(data)) return [];
      return data;
    } catch {
      return [];
    }
  }

  async function pollFleetMessages(epoch = connectionEpoch) {
    if (
      isQuitting ||
      isPollingFleetMessages ||
      epoch !== connectionEpoch ||
      !supabaseClient ||
      !isUuid(config.deviceId) ||
      !isUuid(config.organizationId) ||
      !isUuid(config.branchId)
    ) {
      return;
    }
    isPollingFleetMessages = true;
    try {
      const rows = await fetchFleetMessages();
      if (!fleetMessagesSeeded) {
        fleetMessagesSeeded = true;
        lastSeenFleetMessageAt = rows[0]?.created_at || '';
        return;
      }
      if (!rows.length) return;

      const freshRows = rows
        .filter((r) => r.created_at && (!lastSeenFleetMessageAt || r.created_at > lastSeenFleetMessageAt))
        .reverse();

      if (!freshRows.length) return;
      lastSeenFleetMessageAt = rows[0].created_at;

      for (const msg of freshRows) {
        if (msg.sender_device_id && msg.sender_device_id === config.deviceId) {
          continue;
        }
        const urgentPrefix = msg.priority === 'urgent' ? '[URGENTE] ' : '';
        appendLog('info', `${urgentPrefix}Mensaje de ${msg.sender_name}: ${msg.body}`);
        if (Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
          try {
            new Notification({
              title: `${urgentPrefix}Visual Corp · ${msg.sender_name}`,
              body: String(msg.body || '').slice(0, 200),
            }).show();
          } catch {
            // Ignore notification errors in headless/tray contexts
          }
        }
        if (msg.priority === 'urgent') {
          notifyRendererTts(`Aviso urgente de ${msg.sender_name}: ${msg.body}`);
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('bridge:fleet-message', msg);
        }
      }
    } catch {
      // Ignore silent polling error
    } finally {
      isPollingFleetMessages = false;
    }
  }

  function scheduleFleetMessagePollLoop(epoch = connectionEpoch) {
    if (fleetMessagePollTimer) {
      clearTimeout(fleetMessagePollTimer);
      fleetMessagePollTimer = null;
    }
    if (isQuitting || epoch !== connectionEpoch) return;
    fleetMessagePollTimer = setTimeout(async () => {
      fleetMessagePollTimer = null;
      if (isQuitting || epoch !== connectionEpoch) return;
      await pollFleetMessages(epoch);
      scheduleFleetMessagePollLoop(epoch);
    }, FLEET_MESSAGE_POLL_INTERVAL_MS);
  }

  const hotFolderWatcher = new HotFolderWatcher((evt) => {
    void handleHotFolderDetection(evt);
  });

  async function handleHotFolderDetection(evt) {
    if (!evt || isQuitting) return;
    appendLog('info', `Hot Folder "${evt.folderLabel}": nuevo archivo ${evt.fileName}`);
    if (Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
      try {
        new Notification({
          title: `Nuevo diseño en ${evt.folderLabel}`,
          body: evt.fileName,
        }).show();
      } catch {
        // Ignore notification errors
      }
    }
    notifyRendererTts(`Nuevo archivo en ${evt.folderLabel}: ${evt.fileName}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('bridge:hotfolder-event', evt);
    }
    if (supabaseClient && isUuid(config.deviceId) && isUuid(config.organizationId) && isUuid(config.branchId)) {
      try {
        const orderCode = extractOrderCodeFromFilename(evt.fileName);
        await supabaseClient.from('fleet_hotfolder_events').insert({
          organization_id: config.organizationId,
          branch_id: config.branchId,
          device_id: config.deviceId,
          folder_label: String(evt.folderLabel || 'Hot Folder').slice(0, 80),
          file_name: String(evt.fileName || 'archivo').slice(0, 200),
          file_ext: String(evt.fileExt || '').slice(0, 20),
          file_size_bytes: Math.max(0, Number(evt.fileSizeBytes || 0)),
          detected_order_code: orderCode,
          status: 'detected',
        });
      } catch {
        // Ignore transient supabase insert error
      }
    }
  }

  function escapeHtmlForPrint(raw) {
    return String(raw || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function printTicketSilently(ticket) {
    if (!BrowserWindow) {
      return { ok: false, message: 'BrowserWindow no disponible.' };
    }
    const targetUrl = String(ticket.qr_url || 'https://visualcorp-suite.vercel.app/seguimiento').trim();
    const qrSvg = await QRCode.toString(targetUrl, {
      type: 'svg',
      margin: 1,
      width: 140,
      color: { dark: '#000000', light: '#ffffff' },
    });
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      body { font-family: Arial, sans-serif; margin: 10px; color: #000; width: 72mm; }
      .box { border: 1px dashed #222; padding: 10px; text-align: center; }
      .brand { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 4px; }
      .code { font-size: 16px; font-weight: 800; margin: 4px 0; }
      .title { font-size: 13px; font-weight: 700; margin: 4px 0; }
      .sub { font-size: 11px; color: #333; margin: 4px 0 8px; }
      .qr { display: inline-block; margin: 4px auto; }
      .qr svg { width: 120px; height: 120px; }
      .foot { font-size: 9px; color: #555; margin-top: 6px; }
    </style></head><body><div class="box">
      <div class="brand">VISUAL CORP</div>
      ${ticket.order_code ? `<div class="code">${escapeHtmlForPrint(ticket.order_code)}</div>` : ''}
      <div class="title">${escapeHtmlForPrint(ticket.title)}</div>
      ${ticket.subtitle ? `<div class="sub">${escapeHtmlForPrint(ticket.subtitle)}</div>` : ''}
      <div class="qr">${qrSvg}</div>
      <div class="foot">${escapeHtmlForPrint(new Date().toLocaleString('es-EC'))}</div>
    </div></body></html>`;

    const printWin = new BrowserWindow({
      show: false,
      width: 360,
      height: 520,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    try {
      const timeoutMs = 25_000;
      const printJobPromise = (async () => {
        await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
        const copies = Math.min(10, Math.max(1, Number(ticket.copies || 1)));
        const options = {
          silent: true,
          printBackground: true,
          copies,
        };
        if (ticket.printer_name && String(ticket.printer_name).trim()) {
          options.deviceName = String(ticket.printer_name).trim();
        }
        return new Promise((resolve) => {
          printWin.webContents.print(options, (success, failureReason) => {
            resolve({
              ok: Boolean(success),
              message: success
                ? `Impreso (${copies} ${copies === 1 ? 'copia' : 'copias'})`
                : String(failureReason || 'No se pudo imprimir en el equipo.'),
            });
          });
        });
      })();

      const timeoutPromise = new Promise((resolve) => {
        setTimeout(() => {
          resolve({ ok: false, message: 'Tiempo agotado imprimiendo ticket en Windows (25s).' });
        }, timeoutMs);
      });

      return await Promise.race([printJobPromise, timeoutPromise]);
    } finally {
      if (!printWin.isDestroyed()) {
        printWin.destroy();
      }
    }
  }

  async function pollFleetPrintTickets(epoch = connectionEpoch) {
    if (
      isQuitting ||
      isProcessingPrintTicket ||
      epoch !== connectionEpoch ||
      !supabaseClient ||
      !isUuid(config.deviceId) ||
      !isUuid(config.organizationId) ||
      !isUuid(config.branchId)
    ) {
      return;
    }

    isProcessingPrintTicket = true;
    try {
      const { data: queuedTicket, error: qErr } = await supabaseClient
        .from('fleet_print_tickets')
        .select('*')
        .eq('target_device_id', config.deviceId)
        .eq('status', 'queued')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (qErr || !queuedTicket || epoch !== connectionEpoch || !supabaseClient) {
        return;
      }

      const { data: claimed, error: cErr } = await supabaseClient
        .from('fleet_print_tickets')
        .update({ status: 'printing' })
        .eq('id', queuedTicket.id)
        .eq('status', 'queued')
        .select('*')
        .maybeSingle();

      if (cErr || !claimed) return;

      const res = await printTicketSilently(claimed).catch((err) => ({
        ok: false,
        message: err?.message || 'Error imprimiendo etiqueta.',
      }));
      const msg = String(res.message || '').slice(0, 300);

      if (supabaseClient) {
        await supabaseClient
          .from('fleet_print_tickets')
          .update({
            status: res.ok ? 'printed' : 'failed',
            result_message: msg,
            completed_at: new Date().toISOString(),
          })
          .eq('id', claimed.id);
      }

      appendLog(res.ok ? 'info' : 'warn', `Etiqueta/Ticket "${claimed.title}": ${msg}`);
    } catch (error) {
      appendLog('warn', `Error en cola de impresión QR/POS: ${error.message}`);
    } finally {
      isProcessingPrintTicket = false;
    }
  }

  function schedulePrintTicketPollLoop(epoch = connectionEpoch) {
    if (printTicketPollTimer) {
      clearTimeout(printTicketPollTimer);
      printTicketPollTimer = null;
    }
    if (isQuitting || epoch !== connectionEpoch) return;
    printTicketPollTimer = setTimeout(async () => {
      printTicketPollTimer = null;
      if (isQuitting || epoch !== connectionEpoch) return;
      await pollFleetPrintTickets(epoch);
      schedulePrintTicketPollLoop(epoch);
    }, PRINT_TICKET_POLL_INTERVAL_MS);
  }

  async function pollFleetPackageRequests(epoch = connectionEpoch) {
    if (
      isQuitting ||
      isProcessingPackageRequest ||
      epoch !== connectionEpoch ||
      !supabaseClient ||
      !isUuid(config.deviceId) ||
      !isUuid(config.organizationId) ||
      !isUuid(config.branchId)
    ) {
      return;
    }

    isProcessingPackageRequest = true;
    try {
      const { data: queuedReq, error: queryErr } = await supabaseClient
        .from('fleet_package_requests')
        .select('id, package_id, custom_app_id')
        .eq('target_device_id', config.deviceId)
        .eq('status', 'queued')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (queryErr || !queuedReq || epoch !== connectionEpoch || !supabaseClient) {
        return;
      }

      const { data: claimed, error: claimErr } = await supabaseClient
        .from('fleet_package_requests')
        .update({
          status: 'running',
          started_at: new Date().toISOString(),
        })
        .eq('id', queuedReq.id)
        .eq('status', 'queued')
        .select('id, package_id, custom_app_id')
        .maybeSingle();

      if (claimErr || !claimed) {
        return;
      }

      if (claimed.package_id === 'custom_app' && claimed.custom_app_id) {
        const { data: customApp, error: appErr } = await supabaseClient
          .from('fleet_custom_apps')
          .select('id, name, version, download_url, sha256, silent_args, active')
          .eq('id', claimed.custom_app_id)
          .maybeSingle();

        if (appErr || !customApp || !customApp.active) {
          const rejectMsg = 'App propia no encontrada o desactivada en el catálogo.';
          await supabaseClient
            .from('fleet_package_requests')
            .update({ status: 'failed', result_message: rejectMsg, completed_at: new Date().toISOString() })
            .eq('id', claimed.id);
          appendLog('warn', rejectMsg);
          return;
        }

        appendLog('info', `Cola remota Supabase: descargando y verificando SHA-256 de ${customApp.name} v${customApp.version}...`);
        const res = await installVerifiedCustomApp({
          name: `${customApp.name} v${customApp.version}`,
          downloadUrl: customApp.download_url,
          sha256: customApp.sha256,
          silentArgs: customApp.silent_args,
        });
        const resultMsg = String(res.message || '').slice(0, 400);
        if (supabaseClient) {
          await supabaseClient
            .from('fleet_package_requests')
            .update({ status: res.ok ? 'succeeded' : 'failed', result_message: resultMsg, completed_at: new Date().toISOString() })
            .eq('id', claimed.id);
        }
        recordAudit({ action: 'install_package', source: 'supabase-custom-sha256', ok: Boolean(res.ok), message: `${customApp.name}: ${resultMsg}` });
        appendLog(res.ok ? 'success' : 'warn', resultMsg);
        emitState();
        return;
      }

      const pkg = resolveApprovedPackage(claimed.package_id);
      if (!pkg) {
        const rejectMsg = 'Paquete rechazado: fuera del catálogo aprobado del Bridge.';
        await supabaseClient
          .from('fleet_package_requests')
          .update({
            status: 'failed',
            result_message: rejectMsg,
            completed_at: new Date().toISOString(),
          })
          .eq('id', claimed.id);
        recordAudit({
          action: 'install_package',
          source: 'supabase-queue',
          ok: false,
          message: `${claimed.package_id}: ${rejectMsg}`,
        });
        appendLog('warn', rejectMsg);
        emitState();
        return;
      }

      appendLog('info', `Cola remota Supabase: instalando paquete aprobado ${pkg.name} (${pkg.wingetId})...`);
      const res = await installApprovedPackage(pkg.id);
      const resultMsg = String(res.message || '').slice(0, 400);

      if (supabaseClient) {
        await supabaseClient
          .from('fleet_package_requests')
          .update({
            status: res.ok ? 'succeeded' : 'failed',
            result_message: resultMsg,
            completed_at: new Date().toISOString(),
          })
          .eq('id', claimed.id);
      }

      recordAudit({
        action: 'install_package',
        source: 'supabase-queue',
        ok: Boolean(res.ok),
        message: `${pkg.name}: ${resultMsg}`,
      });
      appendLog(res.ok ? 'success' : 'warn', `Paquete remoto ${pkg.name}: ${resultMsg}`);
      emitState();
    } catch (error) {
      appendLog('warn', `Error en cola de paquetes Supabase: ${error.message}`);
    } finally {
      isProcessingPackageRequest = false;
    }
  }

  function schedulePackagePollLoop(epoch = connectionEpoch) {
    if (packagePollTimer) {
      clearTimeout(packagePollTimer);
      packagePollTimer = null;
    }
    if (isQuitting || epoch !== connectionEpoch) return;
    packagePollTimer = setTimeout(async () => {
      packagePollTimer = null;
      if (isQuitting || epoch !== connectionEpoch) return;
      await pollFleetPackageRequests(epoch);
      schedulePackagePollLoop(epoch);
    }, PACKAGE_POLL_INTERVAL_MS);
  }

  async function pollFleetRemoteScripts(epoch = connectionEpoch) {
    if (
      isQuitting
      || isRunningRemoteScript
      || epoch !== connectionEpoch
      || !supabaseClient
      || !isUuid(config.deviceId)
    ) {
      return;
    }

    isRunningRemoteScript = true;
    try {
      const { data: claimRes, error: claimErr } = await supabaseClient.rpc('claim_next_fleet_remote_script');
      if (claimErr || !claimRes?.ok || !claimRes?.script || epoch !== connectionEpoch) {
        return;
      }
      const script = claimRes.script;
      const localIsSuperadmin = isSuperadminEmail(config.googleProfile?.userEmail)
        || SUPERADMIN_DEVICE_IDS.has(String(config.deviceId || '').trim());
      if (localIsSuperadmin && !isSuperadminEmail(script.requestedByEmail)) {
        if (supabaseClient) {
          await supabaseClient.rpc('complete_fleet_remote_script', {
            p_script_id: script.id,
            p_status: 'cancelled',
            p_exit_code: 403,
            p_stdout: '',
            p_stderr: 'Bloqueado por protección Superadmin (estebanico10@gmail.com).',
          });
        }
        appendLog('warn', `Script remoto "${script.title}" bloqueado por protección Superadmin.`);
        return;
      }

      if (script.executionMode === 'user_prompt') {
        pendingUserPromptScripts.set(script.id, { ...script, promptedAt: new Date().toISOString() });
        const promptPayload = buildRemoteScriptPromptPayload(script);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('bridge:remote-script-prompt', promptPayload);
        }
        if (Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
          try {
            const notif = new Notification({
              title: 'Visual Corp · Script pendiente de tu aprobación',
              body: `${promptPayload.requestedByName} envió "${promptPayload.title}"`,
            });
            notif.on('click', () => {
              if (mainWindow && !mainWindow.isDestroyed()) {
                if (mainWindow.isMinimized()) mainWindow.restore();
                mainWindow.show();
                mainWindow.focus();
                replayPendingUserPromptScripts();
              }
            });
            notif.show();
          } catch {
            // Ignore notification errors
          }
        }
        appendLog('info', `Script remoto "${script.title}" esperando confirmación del usuario en esta PC.`);
        return;
      }

      appendLog(
        'info',
        `Script remoto (${script.shell}${script.runAsAdmin ? ' · Admin' : ''}): ejecutando "${script.title}"...`
      );
      const execRes = await executeRemoteScript({
        shell: script.shell,
        scriptBody: script.scriptBody,
        runAsAdmin: Boolean(script.runAsAdmin),
        timeoutSeconds: Number(script.timeoutSeconds || 120),
        isAlreadyElevated: Boolean(appStatus.bridgeElevated),
      });

      if (supabaseClient) {
        await supabaseClient.rpc('complete_fleet_remote_script', {
          p_script_id: script.id,
          p_status: execRes.status,
          p_exit_code: execRes.exitCode,
          p_stdout: execRes.stdout || '',
          p_stderr: execRes.stderr || '',
        });
      }
      recordAudit({
        action: 'remote_script',
        source: `supabase-${script.shell}`,
        ok: execRes.status === 'completed',
        message: `${script.title} (exit ${execRes.exitCode})`,
      });
      appendLog(
        execRes.status === 'completed' ? 'success' : 'warn',
        `Script "${script.title}" finalizado (${execRes.status}, código ${execRes.exitCode}).`
      );
      emitState();
    } catch (error) {
      appendLog('warn', `Error ejecutando script remoto Supabase: ${error.message}`);
    } finally {
      isRunningRemoteScript = false;
    }
  }

  function scheduleRemoteScriptPollLoop(epoch = connectionEpoch) {
    if (remoteScriptPollTimer) {
      clearTimeout(remoteScriptPollTimer);
      remoteScriptPollTimer = null;
    }
    if (isQuitting || epoch !== connectionEpoch) return;
    remoteScriptPollTimer = setTimeout(async () => {
      remoteScriptPollTimer = null;
      if (isQuitting || epoch !== connectionEpoch) return;
      await expireStaleUserPromptScripts();
      await pollFleetRemoteScripts(epoch);
      scheduleRemoteScriptPollLoop(epoch);
    }, REMOTE_SCRIPT_POLL_INTERVAL_MS);
  }

  function scheduleStatusPollLoop() {
    if (statusPollTimer) {
      clearTimeout(statusPollTimer);
      statusPollTimer = null;
    }
    if (isQuitting) return;
    statusPollTimer = setTimeout(async () => {
      statusPollTimer = null;
      if (isQuitting) return;
      try {
        const nextNetSig = getNetworkInterfacesSignature();
        if (nextNetSig !== lastNetworkSignature) {
          lastNetworkSignature = nextNetSig;
          if (!isQuitting && hasPairingConfig() && nextNetSig) {
            appendLog('info', 'Cambio de red detectado en Windows; verificando conexión en 2s.');
            setTimeout(async () => {
              if (isQuitting || !hasPairingConfig()) return;
              if (supabaseState !== 'connected' || !realtimeChannel || realtimeChannel.state !== 'joined') {
                reconnectAttempts = 0;
                await connectSupabase().catch(() => scheduleReconnect('network-change'));
                return;
              }
              const ok = await sendDeviceHeartbeat(connectionEpoch);
              if (!ok) {
                reconnectAttempts = 0;
                await connectSupabase().catch(() => scheduleReconnect('network-change-heartbeat'));
              }
            }, 2000);
          }
        }
        if (isRipModuleActive()) {
          await refreshAppStatus();
          tickActiveHours();
        }
      } finally {
        scheduleStatusPollLoop();
      }
    }, isWindowHiddenOrMinimized ? Math.max(STATUS_POLL_INTERVAL_MS, 30000) : STATUS_POLL_INTERVAL_MS);
  }

  function scheduleWatchdogLoop() {
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
    if (isQuitting || !isRipModuleActive()) return;
    watchdogTimer = setTimeout(async () => {
      watchdogTimer = null;
      if (isQuitting) return;
      try {
        await runWatchdogPoll();
      } finally {
        scheduleWatchdogLoop();
      }
    }, isWindowHiddenOrMinimized ? Math.max(WATCHDOG_INTERVAL_MS, 30000) : WATCHDOG_INTERVAL_MS);
  }

  function scheduleUpdateCheckLoop() {
    if (updateTimer) {
      clearTimeout(updateTimer);
      updateTimer = null;
    }
    if (isQuitting || !app.isPackaged) return;
    updateTimer = setTimeout(async () => {
      updateTimer = null;
      if (isQuitting) return;
      try {
        await triggerUpdateCheck(false);
      } finally {
        scheduleUpdateCheckLoop();
      }
    }, UPDATE_CHECK_INTERVAL_MS);
  }

  app.on('second-instance', (_event, argv) => {
    showMainWindow();
    handleDeepLinkFromArgv(argv);
  });

  app.on('before-quit', async () => {
    isQuitting = true;
    clearQrPollTimer();
    activeQrSession = null;
    if (typeof activeGoogleLoopbackCleanup === 'function') {
      try {
        activeGoogleLoopbackCleanup('Aplicación cerrándose.');
      } catch {
        // Ignore cleanup errors
      }
      activeGoogleLoopbackCleanup = null;
    }
    if (presenceTimer) {
      clearTimeout(presenceTimer);
      presenceTimer = null;
    }
    if (deviceHeartbeatTimer) {
      clearTimeout(deviceHeartbeatTimer);
      deviceHeartbeatTimer = null;
    }
    if (packagePollTimer) {
      clearTimeout(packagePollTimer);
      packagePollTimer = null;
    }
    if (remoteScriptPollTimer) {
      clearTimeout(remoteScriptPollTimer);
      remoteScriptPollTimer = null;
    }
    if (fleetMessagePollTimer) {
      clearTimeout(fleetMessagePollTimer);
      fleetMessagePollTimer = null;
    }
    if (printTicketPollTimer) {
      clearTimeout(printTicketPollTimer);
      printTicketPollTimer = null;
    }
    fleetMessagesSeeded = false;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (statusPollTimer) {
      clearTimeout(statusPollTimer);
      statusPollTimer = null;
    }
    if (fleetMessagePollTimer) {
      clearTimeout(fleetMessagePollTimer);
      fleetMessagePollTimer = null;
    }
    if (printTicketPollTimer) {
      clearTimeout(printTicketPollTimer);
      printTicketPollTimer = null;
    }
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
    if (emitStateTimer) {
      clearTimeout(emitStateTimer);
      emitStateTimer = null;
    }
    if (updateTimer) {
      clearTimeout(updateTimer);
      updateTimer = null;
    }
    try {
      persistConfig(config, { silent: true });
    } catch {
      // Ignore final metrics persist
    }
    stopWin32Worker({ immediate: true });
    shutdownThumbUtilityWorker();
    hotFolderWatcher.stop();
    await Promise.race([expireStaleUserPromptScripts(0), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
    if (remoteFileGateway) await remoteFileGateway.stop().catch(() => {});
    if (designerWidgetController) designerWidgetController.destroy();
    if (rcloneMountManager) await rcloneMountManager.unmountAll().catch(() => {});
    await stopLanServer();
    await teardownSupabase();
  });

  app.on('will-quit', () => {
    isQuitting = true;
    try {
      if (globalShortcut) globalShortcut.unregisterAll();
    } catch {
      // Ignore shortcut cleanup errors
    }
    stopWin32Worker({ immediate: true });
    shutdownThumbUtilityWorker();
    if (artQueueService) artQueueService.stop();
  });

  process.on('exit', () => {
    stopWin32Worker({ immediate: true });
    shutdownThumbUtilityWorker();
    if (artQueueService) artQueueService.stop();
  });

  app.on('window-all-closed', () => {
    if (isQuitting) {
      stopWin32Worker({ immediate: true });
      if (artQueueService) artQueueService.stop();
    }
    // Otherwise kept running in system tray on Windows until user clicks "Salir".
  });

  app.whenReady().then(async () => {
    loadConfig();
    loadHardwareAuditHistory();
    applyAutoLaunch(config.autoLaunch);
    applyHandsFreeShortcuts();
    if (isRipModuleActive()) {
      hotFolderWatcher.configure(config.hotFolders);
    }
    artQueueService = createArtQueueService({
      getConfig: () => config,
      getSupabaseClient: () => supabaseClient,
      getDeviceIds: () => ({
        organizationId: config.organizationId,
        branchId: config.branchId,
        deviceId: config.deviceId,
      }),
      getSystemMetrics: () => getLiveSystemMetrics(),
      isPrinterBusy: () => Boolean(appStatus.found && telemetryData.statusHint === 'printing'),
      cacheRootDir: path.join(app.getPath('userData'), 'art-cache'),
      appendLog,
      onQueueUpdated: (snap) => {
        const enriched = typeof enrichSnapshotWithPrnMatches === 'function' ? enrichSnapshotWithPrnMatches(snap) : snap;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('bridge:art-queue-updated', enriched);
        }
        try {
          designerWidgetController?.notifyReturnedArtsChanged?.();
        } catch {
          // Non-fatal widget notification
        }
        const detection = detectNewPendingArtsForPrinter({
          previousKeys: knownPendingArtKeys,
          items: enriched?.items || [],
          initialized: knownPendingInitialized,
        });
        knownPendingArtKeys = detection.nextKeys;
        knownPendingInitialized = detection.initialized;
        const shouldNotifyPrinter = config.notifyNewPrintArts === true
          || (config.notifyNewPrintArts === null && isPrinterStationRole(sanitizeUsageRole(config.pcUsageRole)));
        if (shouldNotifyPrinter && detection.newItems.length > 0 && Date.now() - lastNewPrintNotifyAt >= 12000) {
          lastNewPrintNotifyAt = Date.now();
          const summaryList = detection.newItems.slice(0, 5).map((it) => ({
            fileKey: it.fileKey || '',
            jobTitle: it.jobTitle || it.fileName || 'Nuevo arte',
            materialCode: it.materialCode || '',
            totalSqm: it.totalSqm || null,
          }));
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('bridge:new-print-arts-alert', {
              count: detection.newItems.length,
              items: summaryList,
            });
          }
          if (Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
            try {
              const first = summaryList[0];
              const title = detection.newItems.length === 1
                ? '🖨 Nuevo arte por imprimir'
                : `🖨 ${detection.newItems.length} nuevos artes por imprimir`;
              const body = detection.newItems.length === 1
                ? [first.jobTitle, first.materialCode, first.totalSqm ? `${first.totalSqm} m²` : ''].filter(Boolean).join(' · ')
                : summaryList.slice(0, 3).map((x) => x.jobTitle).join(', ');
              const toast = new Notification({ title, body, silent: false });
              toast.on('click', () => {
                if (mainWindow && !mainWindow.isDestroyed()) {
                  if (mainWindow.isMinimized()) mainWindow.restore();
                  mainWindow.show();
                  mainWindow.focus();
                  mainWindow.webContents.send('bridge:focus-art-queue', { fileKey: first.fileKey });
                }
              });
              toast.show();
            } catch {
              // Ignore native Windows notification errors
            }
          }
        }
      },
      onArtNotifications: (notifications = []) => {
        if (!Array.isArray(notifications) || !notifications.length) return;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('bridge:art-notifications', notifications);
        }
        const myUserId = String(config.googleUserId || '').trim();
        const myName = String(config.operatorName || '').trim().toLowerCase();
        const relevant = notifications.filter((n) => {
          if (myUserId && n.recipient_user_id === myUserId) return true;
          if (n.notification_type === 'art_urgent' || n.notification_type === 'art_overdue') return true;
          const adv = String(n.advisor_name || '').trim().toLowerCase();
          return Boolean(myName && adv && (myName.includes(adv) || adv.includes(myName)));
        });
        const top = relevant[0];
        if (top && Notification && typeof Notification.isSupported === 'function' && Notification.isSupported()) {
          try {
            new Notification({
              title: String(top.title || 'Visual Corp · Cola de Artes'),
              body: String(top.message || ''),
              silent: false,
            }).show();
          } catch {
            // Ignore Windows toast notification errors
          }
        }
      },
      onArtMarkedPrinted: (artRow) => deductConsumablesForPrintedArt(artRow),
    });
    setupTray();
    void ensureAdminWindowsPlatformPrereqs();
    remoteFileGateway = createRemoteFileGateway({
      getBaseDir: () => normalizeSafeFolderPath(config.artQueueDirPath),
      getExtraShares: () => (Array.isArray(config.gatewayExtraShares) ? config.gatewayExtraShares : []),
      getCacheRootDir: () => path.join(app.getPath('userData'), 'art-cache'),
      getToken: () => config.remoteGatewayToken,
      isPcExplorerAllowed: () => config.allowRemotePcExplorer !== false,
      captureScreen: async ({ mode = 'desktop', maxWidth = 1280, quality = 72 } = {}) => {
        const cleanMode = mode === 'window' ? 'window' : 'desktop';
        let shot = null;
        if (cleanMode === 'window') {
          const target = getTargetProfileParams();
          if (!target.processName) {
            const preset = RIP_PRESETS.find((item) => item.id === config.ripPresetId);
            target.processName = path.win32.parse(target.exePath).name || preset?.targetProfile?.processName || '';
          }
          shot = await enqueueWin32Action(() => capturePrinterScreenshot(target));
        } else {
          shot = await captureWithDesktopFallback({
            remoteTarget: null,
            maxLength: REMOTE_SCREENSHOT_MAX_LENGTH,
            desktopCapturer: typeof desktopCapturer !== 'undefined' ? desktopCapturer : null,
            captureDesktopWin32: () => enqueueWin32Action(() => callWin32({ mode: 'screenshot', maxWidth, quality }, 12000)),
          });
        }
        if (!shot?.ok || !shot?.screenshotDataUrl) {
          return { ok: false, message: shot?.message || 'No se pudo capturar la pantalla local.' };
        }
        return {
          ok: true,
          dataUrl: shot.screenshotDataUrl,
          width: shot.width,
          height: shot.height,
          capturedAt: shot.capturedAt || new Date().toISOString(),
          source: shot.source || cleanMode,
        };
      },
      onPcExplorerAudit: (op, target) => appendLog('info', `[Explorador Remoto PC] ${op}: ${String(target || '').slice(0, 140)}`),
      onRemoteSessionChange: (session) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('bridge:remote-session-changed', session || null);
        }
      },
      port: Number(config.remoteGatewayPort) || DEFAULT_GATEWAY_PORT,
      appendLog,
    });
    rcloneMountManager = createRcloneMountManager({
      cacheRootDir: path.join(app.getPath('userData'), 'art-cache'),
      appendLog,
    });
    if (config.remoteGatewayToken) {
      void remoteFileGateway.start(Number(config.remoteGatewayPort) || DEFAULT_GATEWAY_PORT);
    }
    registerIpcHandlers();
    designerWidgetController = createDesignerWidgetController({
      getConfig: () => config,
      saveWidgetConfig: async (partial) => {
        const merged = normalizeWidgetConfig({ ...(config.designerWidget || {}), ...(partial || {}) });
        config.designerWidget = merged;
        persistConfig(config, { silent: true });
        return merged;
      },
      getSupabaseClient: () => supabaseClient,
      getOrganizationId: () => config.organizationId,
      isAdminUser: () => isSuperadminEmail(config.googleEmail) || ['owner', 'admin', 'manager'].includes(String(config.userRole || '').toLowerCase()),
      getArtQueueSnapshot: async () => (artQueueService?.getSnapshot ? artQueueService.getSnapshot() : { items: [] }),
      updateArtReview: async (payload) => (artQueueService?.updateArtReview ? artQueueService.updateArtReview(payload) : { ok: false, message: 'Cola de Artes no disponible.' }),
      openArtFile: async (payload) => {
        const base = String(config.artQueueDirPath || '').trim();
        const fileName = String(payload?.fileName || '').trim();
        const sub = String(payload?.printedFolder || '').trim();
        if (!base || !fileName) return { ok: false, message: 'Archivo no disponible en esta PC.' };
        const fullPath = sub ? path.join(base, sub, fileName) : path.join(base, fileName);
        shell.showItemInFolder(fullPath);
        return { ok: true, fullPath };
      },
      focusMainArtQueue: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          mainWindow.webContents.send('bridge:focus-art-queue', {});
        }
        return { ok: true };
      },
      openExternal: (url) => {
        try {
          void shell.openExternal(url);
        } catch {
          // Ignore shell errors
        }
      },
      clipboard,
      screen,
      BrowserWindow,
      appendLog,
    });
    ipcMain.handle('bridge:toggle-designer-widget', async () => (
      designerWidgetController ? designerWidgetController.toggle() : { enabled: false }
    ));
    ipcMain.handle('widget:get-state', async () => (
      designerWidgetController ? designerWidgetController.getState() : { config: normalizeWidgetConfig({}), expanded: false }
    ));
    ipcMain.handle('widget:save-config', async (_event, partial) => (
      designerWidgetController ? designerWidgetController.updateConfig(partial) : normalizeWidgetConfig({})
    ));
    ipcMain.handle('widget:set-expanded', async (_event, expanded) => (
      designerWidgetController ? designerWidgetController.setExpanded(expanded) : { expanded: false }
    ));
    ipcMain.handle('widget:hide', async () => {
      if (designerWidgetController) {
        await designerWidgetController.updateConfig({ enabled: false });
      }
      return { ok: true };
    });
    ipcMain.handle('widget:list-jobs', async () => (
      designerWidgetController ? designerWidgetController.listJobs() : { ok: false, error: 'Widget no disponible.', jobs: [] }
    ));
    ipcMain.handle('widget:complete-job', async (_event, payload) => (
      designerWidgetController ? designerWidgetController.completeJob(payload || {}) : { ok: false, error: 'Widget no disponible.' }
    ));
    ipcMain.handle('widget:copy-tiff', async (_event, text) => (
      designerWidgetController ? designerWidgetController.copyTiffName(text) : { ok: false, error: 'Widget no disponible.' }
    ));
    ipcMain.handle('widget:paste-image', async (_event, payload) => (
      designerWidgetController ? designerWidgetController.pasteClipboardImage(payload || {}) : { ok: false, error: 'Widget no disponible.' }
    ));
    ipcMain.handle('widget:open-sheet', async (_event, jobId) => (
      designerWidgetController ? designerWidgetController.openJobSheet(jobId) : { ok: false }
    ));
    ipcMain.handle('widget:list-returned-arts', async () => (
      designerWidgetController ? designerWidgetController.listReturnedArts() : { ok: false, items: [] }
    ));
    ipcMain.handle('widget:mark-art-fixed', async (_event, payload) => (
      designerWidgetController ? designerWidgetController.markArtFixed(payload || {}) : { ok: false }
    ));
    ipcMain.handle('widget:open-art-location', async (_event, payload) => (
      designerWidgetController ? designerWidgetController.openArtLocation(payload || {}) : { ok: false }
    ));
    ipcMain.handle('widget:focus-art-queue', async () => (
      designerWidgetController ? designerWidgetController.focusArtQueue() : { ok: false }
    ));
    designerWidgetController.init();
    createWindow();
    setupAutoUpdater();

    const enrolledFromDeepLink = await handleDeepLinkFromArgv(process.argv);
    if (hasConfiguredRipTarget()) {
      await ensureWin32Worker({ ignoreBackoff: true });
      await refreshAppStatus({ force: true });
    }
    if (!enrolledFromDeepLink) await connectSupabase();

    lastActiveHoursTickAt = Date.now();
    scheduleStatusPollLoop();
    applyActiveModulesRuntime();

    if (powerMonitor && typeof powerMonitor.on === 'function') {
      const handleWakeEvent = (eventName) => {
        if (isQuitting || !hasPairingConfig()) return;
        appendLog('info', `Evento de energía (${eventName}); verificando sesión y conexión en 2.5s.`);
        setTimeout(async () => {
          if (isQuitting || !hasPairingConfig()) return;
          if (supabaseState !== 'connected' || !realtimeChannel || realtimeChannel.state !== 'joined') {
            reconnectAttempts = 0;
            await connectSupabase().catch((error) => {
              appendLog('warn', `No se pudo reconectar tras ${eventName}: ${error.message}`);
              scheduleReconnect(eventName);
            });
            return;
          }
          const heartbeatOk = await sendDeviceHeartbeat(connectionEpoch);
          if (!heartbeatOk) {
            reconnectAttempts = 0;
            await connectSupabase().catch((error) => {
              appendLog('warn', `No se pudo restablecer la sesión tras ${eventName}: ${error.message}`);
              scheduleReconnect(`${eventName}-heartbeat`);
            });
          } else {
            await publishPresence(connectionEpoch, { force: true });
          }
          void reconcileAutoMountShares(eventName);
        }, 2500);
      };
      powerMonitor.on('resume', () => handleWakeEvent('resume'));
      powerMonitor.on('unlock-screen', () => handleWakeEvent('unlock-screen'));
    }

    if (app.isPackaged) {
      setTimeout(() => {
        if (!isQuitting) {
          triggerUpdateCheck(false).finally(() => scheduleUpdateCheckLoop());
        }
      }, 3500);
    }

    setTimeout(async () => {
      if (isQuitting) return;
      const autoMounts = sanitizeSmbMounts(config.smbMounts).filter((item) => item.autoMount);
      for (const item of autoMounts) {
        if (isQuitting) break;
        const res = await mountSmbDriveSmart({
          letter: item.letter,
          uncPath: item.uncPath,
          label: item.label,
          username: item.username,
          persistent: true,
          allowAutoLetter: true,
          allowShortcutFallback: true,
        }).catch((err) => ({ ok: false, message: err?.message || 'error' }));
        appendLog(res.ok ? 'info' : 'warn', `Auto-montaje ${item.letter}: ${res.message}`);
      }
    }, 4500);
  });
}
