const electronModule = (() => {
  try {
    const mod = require('electron');
    return mod && typeof mod === 'object' && mod.app ? mod : null;
  } catch {
    return null;
  }
})();
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, dialog, shell, safeStorage, powerMonitor, globalShortcut, Notification } = electronModule || {};
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const http = require('http');
const dgram = require('dgram');
const { StringDecoder } = require('string_decoder');
const { execFile, spawn } = require('child_process');
const WebSocket = require('ws');
const { createClient } = require('@supabase/supabase-js');
const QRCode = require('qrcode');
const { autoUpdater } = electronModule ? require('electron-updater') : { autoUpdater: null };
const { parseShortPairingCode, normalizeEnrollmentResponse } = require('./pairing');
const { createDailyPrintLog } = require('./daily-print-log');
const { parsePrintExpTelemetry } = require('./printexp-parser');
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
  sanitizeSmbMounts,
  getLiveSystemMetrics,
  getSystemDriveSpace,
  getTailscaleStatus,
  runTailscaleUp,
  waitForTailscaleOnline,
  listActiveSmbMappings,
  getUsedDriveLettersFromSystem,
  mountSmbDrive,
  mountSmbDriveSmart,
  unmountSmbDrive,
} = require('./network-drives');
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
  listRecentShareFiles,
} = require('./hotfolders');

const WebSocketTransport = typeof globalThis.WebSocket !== 'undefined' ? globalThis.WebSocket : WebSocket;

const APP_USER_MODEL_ID = 'com.visualcorp.letopbridge';
const APP_DISPLAY_NAME = 'Visual Corp Impresoras';
const DEFAULT_SUPABASE_URL = 'https://iomdmclkimfmvlzcrkyz.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_3NXz4lgwzTae9dC2S5NMLA_EOFQedMc';
const SUITE_APP_BASE_URL = 'https://visualcorp-suite.vercel.app';
const LAN_DISCOVERY_PORT = 47822;
const QR_POLL_INTERVAL_MS = 2500;
const GOOGLE_AUTH_TIMEOUT_MS = 300000;
const VALID_BUTTON_KEYS = new Set(['play', 'pause_resume', 'cancel']);
const VALID_TILE_ICONS = new Set([
  'sparkles', 'droplets', 'play', 'pause', 'folder', 'wrench', 'zap',
  'camera', 'sun', 'moon', 'printer', 'scissors', 'check', 'shield',
]);
const VALID_TILE_COLORS = new Set(['cyan', 'violet', 'emerald', 'amber', 'rose', 'blue']);
const VALID_MACRO_TYPES = new Set(['click', 'hotkey', 'open_folder', 'system_action']);
const VALID_SYSTEM_ACTIONS = new Set(['safe_cleanup', 'pause_and_capture', 'hardware_audit']);
const VALID_STEP_TYPES = new Set([
  'action', 'main', 'macro', 'hotkey', 'wait', 'launch_app',
  'capture_screenshot', 'safe_cleanup', 'register_cleaning', 'focus_app',
]);
const STEP_TYPES_WITHOUT_TARGET = new Set([
  'wait', 'launch_app', 'capture_screenshot', 'safe_cleanup', 'register_cleaning', 'focus_app',
]);
const VALID_TRIGGER_TYPES = new Set(['action', 'macro', 'sequence']);
const VALID_REMOTE_ACTIONS = new Set([
  'play', 'pause_resume', 'cancel', 'ping', 'custom_macro', 'rename_printer', 'run_sequence', 'trigger',
  'focus_app', 'inspect_app', 'capture_screenshot', 'bridge_diagnostics', 'run_maintenance', 'dismiss_alert', 'hardware_audit',
  'pc_cleanup', 'pc_power', 'wake_lan', 'reconnect_cloud_shares', 'list_w_files',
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
const FLEET_MESSAGE_POLL_INTERVAL_MS = 20000;
const PRINT_TICKET_POLL_INTERVAL_MS = 15000;
const WATCHDOG_INTERVAL_MS = 8000;
const DISK_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const UPDATE_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000;
const PC_USAGE_ROLES = {
  diseno_grafico: 'Diseño Gráfico y Vectorial',
  diseno_3d_video: 'Diseño 3D / Video / Render',
  impresion_rip: 'Impresión Gran Formato / RIP',
  corte_cnc_laser: 'Corte Láser / CNC / Plotter',
  ventas_atencion: 'Ventas / Atención al Cliente',
  administracion: 'Administración / Contabilidad',
  taller_produccion: 'Producción / Taller',
  general: 'Oficina / Uso General',
};
const EXTERNAL_URL_WHITELIST = [
  'https://vdo.ninja',
  'https://estebanico.com',
  'https://visualcorp-suite.vercel.app',
  'https://login.tailscale.com',
  'https://github.com/visualcorppublicidadmarketing-gif/',
];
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

function getLocalDateKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const DEFAULT_CONFIG = {
  printerId: '',
  targetId: '',
  deviceId: '',
  deviceName: '',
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
  pcUsageRole: 'impresion_rip',
  pcUsageNotes: '',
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
  viewMode: 'admin',
  corporateEmail: '',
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

function sanitizeUsageRole(role) {
  const key = String(role || '').trim();
  return Object.prototype.hasOwnProperty.call(PC_USAGE_ROLES, key) ? key : 'impresion_rip';
}

function isAllowedExternalUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return false;
    return EXTERNAL_URL_WHITELIST.some((allowed) => {
      if (allowed.endsWith('/')) {
        return parsed.href.startsWith(allowed);
      }
      return parsed.origin === allowed;
    });
  } catch {
    return false;
  }
}

function normalizeHardwareLabel(val) {
  return String(val || '').trim().replace(/\s+/g, ' ');
}

function extractPhysicalHardwareParts(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cpu = src.cpu && typeof src.cpu === 'object' ? src.cpu : {};
  const ram = src.ram && typeof src.ram === 'object' ? src.ram : {};
  const mb = src.motherboard && typeof src.motherboard === 'object' ? src.motherboard : {};
  const storage = src.storage && typeof src.storage === 'object' ? src.storage : {};
  const network = src.network && typeof src.network === 'object' ? src.network : {};

  const gpus = (Array.isArray(src.gpus) ? src.gpus : [])
    .map((g) => ({
      name: normalizeHardwareLabel(g?.name || ''),
      vramGb: Math.round(Number(g?.vramGb || 0) * 10) / 10,
    }))
    .filter((g) => g.name.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name) || a.vramGb - b.vramGb);

  const physicalDisks = (Array.isArray(storage.physicalDisks) ? storage.physicalDisks : [])
    .map((d) => ({
      friendlyName: normalizeHardwareLabel(d?.friendlyName || ''),
      mediaType: normalizeHardwareLabel(d?.mediaType || ''),
      sizeGb: Math.round(Number(d?.sizeGb || 0) * 10) / 10,
    }))
    .filter((d) => d.friendlyName.length > 0 || d.sizeGb > 0)
    .sort((a, b) => a.friendlyName.localeCompare(b.friendlyName) || a.mediaType.localeCompare(b.mediaType) || a.sizeGb - b.sizeGb);

  const networkAdapters = (Array.isArray(network.adapters) ? network.adapters : [])
    .map((a) => ({
      name: normalizeHardwareLabel(a?.name || ''),
      linkSpeedMbps: Math.round(Number(a?.linkSpeedMbps || 0)),
    }))
    .filter((a) => a.name.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name) || a.linkSpeedMbps - b.linkSpeedMbps);

  return {
    cpu: {
      name: normalizeHardwareLabel(cpu.name || ''),
      cores: Math.round(Number(cpu.cores || 0)),
      threads: Math.round(Number(cpu.logicalProcessors || cpu.threads || 0)),
    },
    ram: {
      totalGb: Math.round(Number(ram.totalGb || 0) * 2) / 2,
      memoryType: normalizeHardwareLabel(ram.memoryType || ''),
      slotsUsed: Math.round(Number(ram.slotsUsed || 0)),
    },
    gpus,
    motherboard: {
      manufacturer: normalizeHardwareLabel(mb.manufacturer || ''),
      product: normalizeHardwareLabel(mb.product || ''),
    },
    physicalDisks,
    networkAdapters,
  };
}

function computeHardwareFingerprint(raw) {
  const parts = extractPhysicalHardwareParts(raw);
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

function diffItemMultiset(prevItems, nextItems, keyFn) {
  const prevCounts = new Map();
  const prevSample = new Map();
  for (const item of prevItems) {
    const k = keyFn(item);
    prevCounts.set(k, (prevCounts.get(k) || 0) + 1);
    if (!prevSample.has(k)) prevSample.set(k, item);
  }
  const nextCounts = new Map();
  const nextSample = new Map();
  for (const item of nextItems) {
    const k = keyFn(item);
    nextCounts.set(k, (nextCounts.get(k) || 0) + 1);
    if (!nextSample.has(k)) nextSample.set(k, item);
  }

  const added = [];
  const removed = [];
  for (const [k, count] of nextCounts.entries()) {
    const delta = count - (prevCounts.get(k) || 0);
    for (let i = 0; i < delta; i += 1) added.push(nextSample.get(k));
  }
  for (const [k, count] of prevCounts.entries()) {
    const delta = count - (nextCounts.get(k) || 0);
    for (let i = 0; i < delta; i += 1) removed.push(prevSample.get(k));
  }
  return { added, removed };
}

function computeHardwareDiff(prevRaw, nextRaw) {
  if (!prevRaw || typeof prevRaw !== 'object') {
    return ['Primer registro inicial de hardware'];
  }
  const prev = extractPhysicalHardwareParts(prevRaw);
  const next = extractPhysicalHardwareParts(nextRaw);
  const changes = [];

  if (prev.cpu.name !== next.cpu.name || prev.cpu.cores !== next.cpu.cores || prev.cpu.threads !== next.cpu.threads) {
    changes.push(
      `CPU: ${prev.cpu.name || 'Desconocido'} (${prev.cpu.cores}C/${prev.cpu.threads}H) -> ${next.cpu.name || 'Desconocido'} (${next.cpu.cores}C/${next.cpu.threads}H)`
    );
  }

  if (prev.ram.totalGb !== next.ram.totalGb) {
    changes.push(`RAM: ${prev.ram.totalGb} GB -> ${next.ram.totalGb} GB`);
  } else if (prev.ram.memoryType !== next.ram.memoryType || prev.ram.slotsUsed !== next.ram.slotsUsed) {
    changes.push(
      `RAM: ${prev.ram.totalGb} GB ${prev.ram.memoryType || 'Desconocido'} (${prev.ram.slotsUsed} slots) -> ${next.ram.totalGb} GB ${next.ram.memoryType || 'Desconocido'} (${next.ram.slotsUsed} slots)`
    );
  }

  const prevMb = `${prev.motherboard.manufacturer} ${prev.motherboard.product}`.trim();
  const nextMb = `${next.motherboard.manufacturer} ${next.motherboard.product}`.trim();
  if (prevMb !== nextMb) {
    changes.push(`Placa madre: ${prevMb || 'Desconocida'} -> ${nextMb || 'Desconocida'}`);
  }

  const gpuDiff = diffItemMultiset(prev.gpus, next.gpus, (g) => `${g.name}|${g.vramGb}`);
  for (const g of gpuDiff.removed) {
    changes.push(`GPU retirada: ${g.name}${g.vramGb ? ` (${g.vramGb} GB)` : ''}`);
  }
  for (const g of gpuDiff.added) {
    changes.push(`Nueva GPU: ${g.name}${g.vramGb ? ` (${g.vramGb} GB)` : ''}`);
  }

  const diskDiff = diffItemMultiset(
    prev.physicalDisks,
    next.physicalDisks,
    (d) => `${d.friendlyName}|${d.mediaType}|${d.sizeGb}`
  );
  for (const d of diskDiff.removed) {
    const label = [d.friendlyName || 'Disco', d.mediaType, d.sizeGb ? `${d.sizeGb} GB` : ''].filter(Boolean).join(' ');
    changes.push(`Disco retirado: ${label}`);
  }
  for (const d of diskDiff.added) {
    const label = [d.friendlyName || 'Disco', d.mediaType, d.sizeGb ? `${d.sizeGb} GB` : ''].filter(Boolean).join(' ');
    changes.push(`Nuevo disco: ${label}`);
  }

  const prevNetMap = new Map();
  for (const a of prev.networkAdapters) {
    if (!prevNetMap.has(a.name)) prevNetMap.set(a.name, a);
  }
  const nextNetMap = new Map();
  for (const a of next.networkAdapters) {
    if (!nextNetMap.has(a.name)) nextNetMap.set(a.name, a);
  }
  for (const [name, pNet] of prevNetMap.entries()) {
    const nNet = nextNetMap.get(name);
    if (!nNet) {
      changes.push(`Adaptador de red retirado: ${name}`);
    } else if (pNet.linkSpeedMbps !== nNet.linkSpeedMbps) {
      changes.push(`Red ${name}: ${pNet.linkSpeedMbps} Mbps -> ${nNet.linkSpeedMbps} Mbps`);
    }
  }
  for (const [name, nNet] of nextNetMap.entries()) {
    if (!prevNetMap.has(name)) {
      changes.push(`Nuevo adaptador de red: ${name}${nNet.linkSpeedMbps ? ` (${nNet.linkSpeedMbps} Mbps)` : ''}`);
    }
  }

  return changes;
}

function evaluateHardwareAudit(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cpu = src.cpu && typeof src.cpu === 'object' ? src.cpu : {};
  const ram = src.ram && typeof src.ram === 'object' ? src.ram : {};
  const gpus = Array.isArray(src.gpus) ? src.gpus : [];
  const mb = src.motherboard && typeof src.motherboard === 'object' ? src.motherboard : {};
  const storage = src.storage && typeof src.storage === 'object' ? src.storage : {};
  const physicalDisks = Array.isArray(storage.physicalDisks) ? storage.physicalDisks : [];
  const volumes = Array.isArray(storage.volumes) ? storage.volumes : [];
  const network = src.network && typeof src.network === 'object' ? src.network : {};
  const adapters = Array.isArray(network.adapters) ? network.adapters : [];
  const osInfo = src.os && typeof src.os === 'object' ? src.os : {};
  const collectedAt = src.collectedAt ? String(src.collectedAt) : new Date().toISOString();

  const recommendations = [];
  const pushRec = (component, severity, title, reason, suggestedPurchase) => {
    recommendations.push({ component, severity, title, reason, suggestedPurchase });
  };

  // 1. CPU (20%)
  const cpuCores = Number(cpu.cores || 0);
  const cpuLogical = Number(cpu.logicalProcessors || 0);
  const cpuClock = Number(cpu.maxClockMhz || 0);
  const cpuName = String(cpu.name || 'Desconocido').trim();
  const isVeryOldCpu = /(Core\(TM\)\s*2|Pentium|Celeron|Sempron|Athlon\s*(?:II|X2|64|XP)|FX-[468]\d{3}|i[357]-[23]\d{3})/i.test(cpuName);
  const isOlderPlatformCpu = /(i[357]-[4567]\d{3}|A[468]-\d|A10-\d)/i.test(cpuName);
  let cpuGrade = 'optimo';
  let cpuScore = 96;
  if (cpuCores <= 0) {
    cpuGrade = 'atencion';
    cpuScore = 50;
  } else if (cpuCores < 4 && (isVeryOldCpu || cpuCores <= 2)) {
    cpuGrade = 'critico';
    cpuScore = 25;
    pushRec(
      'cpu',
      'alta',
      `Procesador limitado (${cpuCores} núcleos)`,
      `${cpuName || 'CPU actual'} tiene pocos núcleos o arquitectura muy antigua para RIP e impresión continua.`,
      'Actualizar plataforma a procesador de al menos 4-6 núcleos modernos (ej. Intel Core i5 12va+ o AMD Ryzen 5 5500+).'
    );
  } else if (isVeryOldCpu) {
    cpuGrade = 'critico';
    cpuScore = 30;
    pushRec(
      'cpu',
      'alta',
      'Plataforma de procesador obsoleta',
      `${cpuName} pertenece a una generación antigua con menor eficiencia para tareas de RIP y diseño.`,
      'Renovar kit placa madre + CPU moderno (Core i5 / Ryzen 5) + RAM DDR4/DDR5.'
    );
  } else if (cpuCores < 4 || isOlderPlatformCpu) {
    cpuGrade = 'atencion';
    cpuScore = 58;
    pushRec(
      'cpu',
      'media',
      cpuCores < 4 ? `CPU de ${cpuCores} núcleos` : 'Procesador de generación anterior',
      `${cpuName} puede presentar cuellos de botella al procesar archivos pesados en paralelo.`,
      'Considerar actualización a CPU de 6+ núcleos en próxima renovación del puesto.'
    );
  } else if (cpuCores < 6) {
    cpuGrade = 'aceptable';
    cpuScore = 80;
  }

  // 2. RAM (25%)
  const ramGb = Number(ram.totalGb || 0);
  const memType = String(ram.memoryType || 'Desconocido').trim();
  const ramSpeed = Number(ram.speedMhz || 0);
  const slotsUsed = Number(ram.slotsUsed || 0);
  const slotsTotal = Number(ram.slotsTotal || 0);
  const isOldDdr = /^(DDR|DDR2|DDR3|LPDDR2|LPDDR3)\b/i.test(memType);
  let ramGrade = 'optimo';
  let ramScore = 100;
  if (ramGb > 0 && ramGb < 7.5) {
    ramGrade = 'critico';
    ramScore = 25;
    pushRec(
      'ram',
      'alta',
      `Memoria RAM insuficiente (${ramGb} GB)`,
      'Menos de 8 GB obliga a usar archivo de paginación en disco y provoca lentitud o cierres del RIP.',
      isOldDdr
        ? `Kit de actualización a 16 GB DDR4/DDR5 (la plataforma actual usa ${memType}).`
        : `Ampliar memoria RAM a mínimo 16 GB ${memType !== 'Desconocido' ? memType : 'DDR4'}.`
    );
  } else if (isOldDdr) {
    ramGrade = 'atencion';
    ramScore = 48;
    pushRec(
      'ram',
      'alta',
      `Memoria ${memType} obsoleta (${ramGb} GB)`,
      `La tecnología ${memType} tiene bajo ancho de banda y limita la vida útil de la placa y procesador.`,
      'Planificar renovación de placa madre, CPU y 16 GB+ de memoria DDR4/DDR5.'
    );
  } else if (ramGb > 0 && ramGb < 15.5) {
    ramGrade = 'atencion';
    ramScore = 62;
    pushRec(
      'ram',
      'media',
      `RAM justa para diseño y RIP (${ramGb} GB)`,
      '8 GB son suficientes solo para tareas básicas; con Corel/Illustrator + RIP abiertos puede saturarse.',
      `Agregar módulo compatible (${memType !== 'Desconocido' ? memType : 'DDR4'}${ramSpeed ? ` ${ramSpeed} MHz` : ''}) para llegar a 16 GB o 32 GB.`
    );
  } else if (ramGb < 31) {
    ramGrade = 'aceptable';
    ramScore = 85;
  }

  // 3. Storage (25%)
  const unhealthyDisk = physicalDisks.find((d) => {
    const h = String(d?.healthStatus || '').trim();
    return h && !/^(healthy|ok)$/i.test(h);
  });
  const sysDisk = physicalDisks.find((d) => d?.isSystemDisk === true);
  const hasAnySsd = physicalDisks.some((d) => /SSD|NVMe/i.test(`${d?.mediaType || ''} ${d?.busType || ''} ${d?.friendlyName || ''}`));
  const systemOnHdd = sysDisk
    ? /HDD/i.test(String(sysDisk.mediaType || ''))
    : (physicalDisks.length > 0 && !hasAnySsd);
  const sysVol = volumes.find((v) => v?.isSystemDrive) || volumes[0] || null;
  const lowSysVol = sysVol && Number.isFinite(Number(sysVol.freePercent)) && Number(sysVol.freePercent) < 15;
  const critSysVol = sysVol && Number.isFinite(Number(sysVol.freePercent)) && Number(sysVol.freePercent) < 10;
  const lowOtherVols = volumes.filter(
    (v) => !v?.isSystemDrive && Number.isFinite(Number(v?.freePercent)) && Number(v.freePercent) < 15
  );

  let storageGrade = 'optimo';
  let storageScore = 96;
  if (unhealthyDisk) {
    storageGrade = 'critico';
    storageScore = 15;
    pushRec(
      'storage',
      'alta',
      `Fallo o alerta SMART en disco (${unhealthyDisk.friendlyName || 'Disco'})`,
      `Estado reportado: ${unhealthyDisk.healthStatus}. Riesgo alto de pérdida de trabajos y configuración.`,
      'Respaldar de inmediato y comprar SSD NVMe/SATA de reemplazo (500 GB o 1 TB).'
    );
  }
  if (systemOnHdd) {
    storageGrade = 'critico';
    storageScore = Math.min(storageScore, 30);
    pushRec(
      'storage',
      'alta',
      'Sistema operativo en disco mecánico (HDD)',
      'Windows y el software RIP tardan mucho más en iniciar, hacer spooling y responder bajo carga.',
      'Comprar SSD NVMe M.2 o SATA de 500 GB / 1 TB para migrar el sistema operativo y programas.'
    );
  }
  if (critSysVol) {
    storageGrade = 'critico';
    storageScore = Math.min(storageScore, 35);
    pushRec(
      'storage',
      'alta',
      `Disco de sistema casi lleno (${sysVol.driveLetter} ${sysVol.freePercent}% libre)`,
      `Solo quedan ${sysVol.freeGb} GB libres en ${sysVol.driveLetter}; el RIP necesita espacio temporal para archivos grandes.`,
      'Liberar archivos antiguos o instalar SSD de mayor capacidad (1 TB).'
    );
  } else if (lowSysVol) {
    if (storageGrade !== 'critico') storageGrade = 'atencion';
    storageScore = Math.min(storageScore, 60);
    pushRec(
      'storage',
      'media',
      `Poco espacio libre en disco del sistema (${sysVol.driveLetter} ${sysVol.freePercent}%)`,
      `Quedan ${sysVol.freeGb} GB libres; por debajo del 15% el rendimiento del SSD y del spooler cae.`,
      'Depurar descargas/temporales o ampliar almacenamiento con SSD de 1 TB.'
    );
  } else if (lowOtherVols.length) {
    if (storageGrade === 'optimo') storageGrade = 'aceptable';
    storageScore = Math.min(storageScore, 78);
    const vNames = lowOtherVols.map((v) => `${v.driveLetter} (${v.freePercent}%)`).join(', ');
    pushRec(
      'storage',
      'media',
      `Poco espacio libre en volumen de datos (${vNames})`,
      'Los archivos de artes e impresión requieren espacio de respaldo continuo.',
      'Archivar diseños antiguos o sumar disco adicional de 1-2 TB.'
    );
  } else if (!hasAnySsd && physicalDisks.length === 0) {
    storageGrade = 'atencion';
    storageScore = 60;
  } else if (!physicalDisks.some((d) => /NVMe/i.test(`${d?.busType || ''} ${d?.friendlyName || ''}`))) {
    if (storageGrade === 'optimo') storageScore = 88;
  }

  // 4. GPU (15%)
  const physicalGpus = gpus.filter((g) => !/(Parsec|Virtual|Remote|Microsoft Basic)/i.test(String(g?.name || '')));
  const effectiveGpus = physicalGpus.length ? physicalGpus : gpus;
  const dedicatedGpu = effectiveGpus.find((g) => Boolean(g?.dedicated));
  const primaryGpu = dedicatedGpu || effectiveGpus[0] || null;
  const threeYearsMs = 3 * 365.25 * 24 * 3600 * 1000;
  const staleDriver = Boolean(
    primaryGpu?.driverDate && Number.isFinite(Date.parse(primaryGpu.driverDate)) &&
    Date.now() - Date.parse(primaryGpu.driverDate) > threeYearsMs
  );

  let gpuGrade = 'optimo';
  let gpuScore = 95;
  if (!dedicatedGpu) {
    gpuGrade = 'atencion';
    gpuScore = 58;
    pushRec(
      'gpu',
      'media',
      'Sin tarjeta gráfica dedicada',
      `${primaryGpu?.name || 'Gráficos integrados'} comparte RAM del sistema y limita previsualizaciones pesadas.`,
      'Tarjeta de video dedicada de gama entrada/media (ej. NVIDIA GTX 1650 / RTX 3050) si el equipo también diseña.'
    );
  } else if (staleDriver) {
    gpuGrade = 'aceptable';
    gpuScore = 76;
    pushRec(
      'gpu',
      'baja',
      `Controlador de GPU antiguo (${primaryGpu.driverDate})`,
      `El driver de ${primaryGpu.name} tiene más de 3 años.`,
      'Actualizar controlador oficial de GPU (sin costo de hardware).'
    );
  }

  // 5. Network (10%)
  const upAdapters = adapters.filter((a) => /^up$/i.test(String(a?.status || '').trim()));
  const sortedAdapters = [...(upAdapters.length ? upAdapters : adapters)].sort(
    (a, b) => Number(b?.linkSpeedMbps || 0) - Number(a?.linkSpeedMbps || 0)
  );
  const primaryNet = sortedAdapters[0] || null;
  const internetOk = network.internetReachable !== false;
  const speedMbps = Number(primaryNet?.linkSpeedMbps || 0);
  const isWifi = Boolean(primaryNet && /(wi-?fi|wireless|802\.11)/i.test(`${primaryNet.mediaType || ''} ${primaryNet.description || ''} ${primaryNet.name || ''}`));

  let networkGrade = 'optimo';
  let networkScore = 98;
  if (!internetOk) {
    networkGrade = 'critico';
    networkScore = 25;
    pushRec(
      'network',
      'alta',
      'Sin conectividad DNS / Internet detectada',
      'El puente requiere salida estable hacia Supabase para recibir órdenes web y móviles.',
      'Revisar cableado, gateway o DNS del equipo antes de operar en producción.'
    );
  } else if (speedMbps > 0 && speedMbps <= 100) {
    networkGrade = 'atencion';
    networkScore = 58;
    pushRec(
      'network',
      'media',
      `Enlace de red limitado a ${speedMbps} Mbps`,
      `El adaptador "${primaryNet?.name || 'Red'}" negocia a ${speedMbps} Mbps; transfiere artes pesados hasta 10× más lento que Gigabit.`,
      'Cambiar a cable Cat6 certificado y verificar puerto/switch Gigabit (1000 Mbps).'
    );
  } else if (isWifi) {
    networkGrade = 'aceptable';
    networkScore = 78;
    pushRec(
      'network',
      'baja',
      'Conexión inalámbrica (Wi-Fi)',
      'Wi-Fi es más susceptible a microcortes en taller cerca de motores e impresoras.',
      'Cable de red Cat6 directo a switch para máxima estabilidad.'
    );
  }

  // 6. Motherboard / BIOS (5%)
  let mbGrade = 'aceptable';
  let mbScore = 85;
  if (isOldDdr) {
    mbGrade = 'atencion';
    mbScore = 50;
  } else if (/DDR5/i.test(memType)) {
    mbGrade = 'optimo';
    mbScore = 98;
  }

  const rawWeighted =
    cpuScore * 0.20 +
    ramScore * 0.25 +
    storageScore * 0.25 +
    gpuScore * 0.15 +
    networkScore * 0.10 +
    mbScore * 0.05;
  const overallScore = Math.max(0, Math.min(100, Math.round(rawWeighted)));

  const componentGrades = {
    cpu: {
      grade: cpuGrade,
      score: cpuScore,
      label: 'Procesador',
      detail: `${cpuName} (${cpuCores}C/${cpuLogical}H · ${cpuClock} MHz)`,
    },
    ram: {
      grade: ramGrade,
      score: ramScore,
      label: 'Memoria RAM',
      detail: `${ramGb} GB ${memType}${ramSpeed ? ` @ ${ramSpeed} MHz` : ''} (${slotsUsed}/${slotsTotal} slots)`,
    },
    storage: {
      grade: storageGrade,
      score: storageScore,
      label: 'Almacenamiento',
      detail: physicalDisks.length
        ? physicalDisks.map((d) => `${d.friendlyName || 'Disco'} (${d.mediaType} ${d.sizeGb} GB)`).join(' · ')
        : `${volumes.length} volumen(es) detectados`,
    },
    gpu: {
      grade: gpuGrade,
      score: gpuScore,
      label: 'Gráficos (GPU)',
      detail: primaryGpu ? `${primaryGpu.name}${primaryGpu.vramGb ? ` (${primaryGpu.vramGb} GB)` : ''}` : 'No detectada',
    },
    network: {
      grade: networkGrade,
      score: networkScore,
      label: 'Red e Internet',
      detail: primaryNet
        ? `${primaryNet.name}: ${speedMbps || '?'} Mbps · DNS ${network.dnsLatencyMs ?? '--'} ms`
        : `DNS ${network.dnsLatencyMs ?? '--'} ms`,
    },
    motherboard: {
      grade: mbGrade,
      score: mbScore,
      label: 'Placa Base / BIOS',
      detail: `${mb.manufacturer || ''} ${mb.product || ''}`.trim() + (mb.biosVersion ? ` (BIOS ${mb.biosVersion})` : ''),
    },
  };

  const criticalCount = Object.values(componentGrades).filter((c) => c.grade === 'critico').length;
  let healthGrade = 'bueno';
  if (criticalCount >= 2 || overallScore < 45) {
    healthGrade = 'obsoleto';
  } else if (criticalCount >= 1 || overallScore < 65) {
    healthGrade = 'requiere_mejora';
  } else if (overallScore >= 80) {
    healthGrade = 'optimo';
  } else {
    healthGrade = 'bueno';
  }

  const severityOrder = { alta: 0, media: 1, baja: 2 };
  recommendations.sort((a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9));

  const diskAlerts = [];
  for (const d of physicalDisks) {
    const h = String(d?.healthStatus || '').trim();
    if (h && !/^(healthy|ok)$/i.test(h)) {
      diskAlerts.push(`SMART no saludable en ${d.friendlyName || 'disco'}: ${h}`);
    }
  }
  for (const v of volumes) {
    if (Number.isFinite(Number(v?.freePercent)) && Number(v.freePercent) < 10) {
      diskAlerts.push(`Volumen ${v.driveLetter || 'Sistema'} crítico (${v.freePercent}% libre · ${v.freeGb} GB)`);
    }
  }
  const collectorsUsed = Array.isArray(src.collectorsUsed)
    ? src.collectorsUsed.map((c) => String(c || '').trim()).filter(Boolean)
    : [];

  const needsUpgrade =
    healthGrade === 'requiere_mejora' ||
    healthGrade === 'obsoleto' ||
    recommendations.some((r) => r.severity === 'alta');

  const gradeLabels = {
    optimo: 'Óptimo',
    bueno: 'Bueno',
    requiere_mejora: 'Requiere mejora',
    obsoleto: 'Obsoleto',
  };
  const topRec = recommendations[0]?.title ? ` Prioridad: ${recommendations[0].title}.` : ' Sin cuellos de botella críticos.';
  const summary = `${osInfo.hostname || 'PC'}: estado ${gradeLabels[healthGrade]} (${overallScore}/100).${topRec}`;

  return {
    ok: true,
    collectedAt,
    collectorsUsed,
    overallScore,
    healthGrade,
    needsUpgrade,
    summary,
    componentGrades,
    recommendations,
    recommendationsCount: recommendations.length,
    diskAlerts,
    raw: src,
  };
}

function sanitizeDeviceName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 120);
}

function isRetryableAuthError(error) {
  if (!error) return false;
  const name = String(error?.name || '');
  const status = Number(error?.status);
  const message = String(error?.message || error || '');
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    /invalid_grant|refresh_token_not_found|refresh_token_already_used|invalid refresh token|user_not_found|banned/i.test(message)
  ) {
    return false;
  }
  return (
    name === 'AuthRetryableFetchError' ||
    status === 0 ||
    /fetch failed|network|timed out|timeout|econnrefused|econnreset|enotfound|eai_again|socket hang up|offline|failed to fetch/i.test(message)
  );
}

function isAuthFailureError(error) {
  if (!error) return false;
  const status = Number(error?.status);
  const code = String(error?.code || '');
  const message = String(error?.message || error || '');
  return (
    status === 401 ||
    status === 403 ||
    code === 'PGRST301' ||
    /jwt|unauthorized|invalid claim|token.*expired|permission denied|not authenticated/i.test(message)
  );
}

function computeReconnectDelayMs(attempt) {
  const safeAttempt = Math.max(0, Number(attempt) || 0);
  return Math.min(60000, Math.round(3000 * Math.pow(2, safeAttempt)));
}

function sleepSyncMs(ms) {
  const duration = Math.max(1, Number(ms) || 1);
  try {
    const sab = new SharedArrayBuffer(4);
    const view = new Int32Array(sab);
    Atomics.wait(view, 0, 0, duration);
  } catch {
    const deadline = Date.now() + duration;
    while (Date.now() < deadline) {
      // Fallback wait when SharedArrayBuffer is unavailable
    }
  }
}

function writeFileAtomicWithBackup(filePath, data, encoding = null) {
  const dirPath = path.dirname(filePath);
  fs.mkdirSync(dirPath, { recursive: true });
  const uniqueSuffix = `${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  const tmpPath = `${filePath}.${uniqueSuffix}`;
  const backupPath = `${filePath}.bak`;

  try {
    if (encoding) {
      fs.writeFileSync(tmpPath, data, encoding);
    } else {
      fs.writeFileSync(tmpPath, data);
    }
    if (fs.existsSync(filePath)) {
      try {
        fs.copyFileSync(filePath, backupPath);
      } catch {
        // Backup copy is best-effort
      }
    }

    const delays = [25, 50, 100, 150];
    let lastError = null;
    for (let attempt = 0; attempt <= delays.length; attempt += 1) {
      try {
        fs.renameSync(tmpPath, filePath);
        return;
      } catch (error) {
        lastError = error;
        const code = String(error?.code || '');
        if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < delays.length) {
          sleepSyncMs(delays[attempt]);
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore temp cleanup failure
    }
    throw error;
  }
}

function isHeartbeatStale(lastOkAt, now = Date.now(), maxAgeMs = 180000) {
  const ts = Number(lastOkAt || 0);
  if (!Number.isFinite(ts) || ts <= 0) return false;
  return now - ts >= maxAgeMs;
}

function getNetworkInterfacesSignature(interfacesObj = os.networkInterfaces()) {
  const entries = [];
  const src = interfacesObj && typeof interfacesObj === 'object' ? interfacesObj : {};
  for (const [ifaceName, addrs] of Object.entries(src)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (!addr || addr.internal) continue;
      if (addr.family === 'IPv4' || addr.family === 4) {
        entries.push(`${ifaceName}:${String(addr.address || '')}`);
      }
    }
  }
  entries.sort();
  return entries.join('|');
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

function normalizeMacAddress(mac) {
  const raw = String(mac || '').trim();
  if (!raw) {
    throw new Error('Dirección MAC vacía.');
  }
  const cleaned = raw.replace(/[:-]/g, '');
  if (!/^[0-9a-fA-F]{12}$/.test(cleaned)) {
    throw new Error(`Dirección MAC inválida: "${raw}"`);
  }
  if (/[:-]/.test(raw) && !/^([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}$/.test(raw)) {
    throw new Error(`Formato de dirección MAC inválido: "${raw}"`);
  }
  return cleaned.toUpperCase().match(/.{2}/g).join(':');
}

function buildWakeOnLanPacket(mac) {
  const normalized = normalizeMacAddress(mac);
  const macBytes = Buffer.from(normalized.replace(/:/g, ''), 'hex');
  const packet = Buffer.alloc(102);
  packet.fill(0xff, 0, 6);
  for (let i = 0; i < 16; i += 1) {
    macBytes.copy(packet, 6 + i * 6);
  }
  return packet;
}

function sendWakeOnLan(mac, broadcastIp = '255.255.255.255', port = 9) {
  return new Promise((resolve, reject) => {
    let normalizedMac;
    let packet;
    try {
      normalizedMac = normalizeMacAddress(mac);
      packet = buildWakeOnLanPacket(normalizedMac);
    } catch (err) {
      reject(err);
      return;
    }
    const targetIp = String(broadcastIp || '255.255.255.255').trim() || '255.255.255.255';
    const rawPort = Number(port);
    const targetPort = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 9;
    const socket = dgram.createSocket('udp4');
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      try {
        socket.close();
      } catch {
        // Ignore socket close error
      }
      if (err) {
        reject(err);
      } else {
        resolve({
          ok: true,
          mac: normalizedMac,
          broadcastIp: targetIp,
          port: targetPort,
          bytes: packet.length,
          message: `Paquete Wake-on-LAN enviado a ${normalizedMac} (${targetIp}:${targetPort}).`,
        });
      }
    };
    socket.on('error', finish);
    socket.bind(() => {
      try {
        socket.setBroadcast(true);
        socket.send(packet, 0, packet.length, targetPort, targetIp, (err) => finish(err));
      } catch (err) {
        finish(err);
      }
    });
  });
}

function getLanIpv4Addresses() {
  try {
    const ifaces = os.networkInterfaces();
    const ips = [];
    for (const entries of Object.values(ifaces || {})) {
      for (const item of entries || []) {
        if (!item || item.internal) continue;
        if (item.family !== 'IPv4' && item.family !== 4) continue;
        const addr = String(item.address || '').trim();
        if (!addr || addr.startsWith('169.254.') || addr.startsWith('127.')) continue;
        if (!ips.includes(addr)) ips.push(addr);
      }
    }
    return ips;
  } catch {
    return [];
  }
}

function resolveSupabaseCredentials(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const supabaseUrl = String(src.supabaseUrl || '').trim().replace(/\/+$/, '') || DEFAULT_SUPABASE_URL;
  const supabaseKey = String(src.supabaseKey || '').trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  return { supabaseUrl, supabaseKey };
}

function buildLanDiscoveryPayload({ hostname = os.hostname(), printerName = '', ips = [], lanPort = 47821, version = '' } = {}) {
  const cleanIps = Array.isArray(ips) ? ips.map((ip) => String(ip || '').trim()).filter(Boolean) : [];
  return {
    type: 'VC_BRIDGE',
    hostname: String(hostname || os.hostname()).trim(),
    printerName: String(printerName || '').trim(),
    ip: cleanIps[0] || '',
    ips: cleanIps,
    lanPort: Number(lanPort || 47821),
    version: String(version || '').trim(),
  };
}

function generateQrSvgSync(text, width = 220) {
  const value = String(text || '').trim();
  if (!value) return '';
  let svg = '';
  try {
    QRCode.toString(
      value,
      {
        type: 'svg',
        margin: 2,
        width,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      },
      (err, out) => {
        if (!err && typeof out === 'string') {
          svg = out.trim();
        }
      }
    );
  } catch {
    return '';
  }
  return svg;
}

function sanitizePoint(rawPoint) {
  if (!rawPoint || typeof rawPoint !== 'object') {
    return null;
  }
  const relX = Number(rawPoint.relX);
  const relY = Number(rawPoint.relY);
  if (!Number.isFinite(relX) || !Number.isFinite(relY)) {
    return null;
  }
  const clientWidth = Number.isFinite(Number(rawPoint.clientWidth))
    ? Number(rawPoint.clientWidth)
    : Number.isFinite(Number(rawPoint.width))
      ? Number(rawPoint.width)
      : null;
  const clientHeight = Number.isFinite(Number(rawPoint.clientHeight))
    ? Number(rawPoint.clientHeight)
    : Number.isFinite(Number(rawPoint.height))
      ? Number(rawPoint.height)
      : null;

  return {
    relX: Number(relX.toFixed(6)),
    relY: Number(relY.toFixed(6)),
    offsetX: Number.isFinite(Number(rawPoint.offsetX)) ? Math.round(Number(rawPoint.offsetX)) : null,
    offsetY: Number.isFinite(Number(rawPoint.offsetY)) ? Math.round(Number(rawPoint.offsetY)) : null,
    clientWidth,
    clientHeight,
    width: clientWidth,
    height: clientHeight,
    anchor: rawPoint.anchor === 'relative' ? 'relative' : 'offset',
    title: rawPoint.title ? String(rawPoint.title) : null,
    childClassName: rawPoint.childClassName ? String(rawPoint.childClassName) : null,
    childText: rawPoint.childText ? String(rawPoint.childText) : null,
    capturedAt: rawPoint.capturedAt ? String(rawPoint.capturedAt) : null,
  };
}

function normalizeSafeFolderPath(rawPath) {
  const cleaned = String(rawPath || '').trim().slice(0, 260);
  if (!cleaned) return '';
  if (/(^|[\\/])\.\.([\\/]|$)/.test(cleaned)) {
    return '';
  }
  const normalized = path.normalize(cleaned);
  if (/(^|[\\/])\.\.([\\/]|$)/.test(normalized)) {
    return '';
  }
  return normalized;
}

function sanitizeCustomMacro(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const id = String(raw.id || '').trim() || `mac-${crypto.randomBytes(4).toString('hex')}`;
  const label = String(raw.label || '').trim().slice(0, 40);
  if (!label) {
    return null;
  }
  const rawType = String(raw.type || '').trim().toLowerCase();
  const type = VALID_MACRO_TYPES.has(rawType) ? rawType : 'click';
  const rawIcon = String(raw.icon || '').trim().toLowerCase();
  const icon = VALID_TILE_ICONS.has(rawIcon) ? rawIcon : 'zap';
  const rawColor = String(raw.color || '').trim().toLowerCase();
  const color = VALID_TILE_COLORS.has(rawColor) ? rawColor : 'cyan';
  const pinned = raw.pinned === undefined ? true : Boolean(raw.pinned);
  const rawSystemAction = String(raw.systemAction || '').trim().toLowerCase();
  const systemAction = type === 'system_action' && VALID_SYSTEM_ACTIONS.has(rawSystemAction) ? rawSystemAction : '';

  return {
    id,
    label,
    type,
    icon,
    color,
    pinned,
    hotkey: type === 'hotkey' ? String(raw.hotkey || '').trim().slice(0, 40) : '',
    point: type === 'click' ? sanitizePoint(raw.point) : null,
    folderPath: type === 'open_folder' ? normalizeSafeFolderPath(raw.folderPath) : '',
    systemAction,
  };
}

function sanitizeSequenceStep(rawStep) {
  if (!rawStep || typeof rawStep !== 'object') {
    return null;
  }
  const type = String(rawStep.type || '').trim().toLowerCase();
  if (!VALID_STEP_TYPES.has(type)) {
    return null;
  }
  const target = String(rawStep.target || '').trim().slice(0, 80);
  const delayMsRaw = Number(rawStep.delayMs);
  const delayMs = Number.isFinite(delayMsRaw)
    ? Math.max(0, Math.min(60000, Math.round(delayMsRaw)))
    : type === 'wait'
      ? 1000
      : type === 'launch_app'
        ? 0
        : 350;
  if (!STEP_TYPES_WITHOUT_TARGET.has(type) && !target) {
    return null;
  }
  const waitMsRaw = Number(rawStep.waitMs);
  const waitMs = Number.isFinite(waitMsRaw)
    ? Math.max(1000, Math.min(60000, Math.round(waitMsRaw)))
    : 15000;
  return {
    type,
    target,
    delayMs,
    waitMs,
  };
}

function sanitizeMacroSequence(rawSeq) {
  if (!rawSeq || typeof rawSeq !== 'object') {
    return null;
  }
  const id = String(rawSeq.id || '').trim() || `seq-${crypto.randomBytes(4).toString('hex')}`;
  const label = String(rawSeq.label || '').trim().slice(0, 50);
  if (!label) {
    return null;
  }
  const rawSteps = Array.isArray(rawSeq.steps) ? rawSeq.steps : [];
  const steps = rawSteps.map(sanitizeSequenceStep).filter(Boolean).slice(0, 20);
  if (!steps.length) {
    return null;
  }
  const rawIcon = String(rawSeq.icon || '').trim().toLowerCase();
  const icon = VALID_TILE_ICONS.has(rawIcon) ? rawIcon : 'sparkles';
  const rawColor = String(rawSeq.color || '').trim().toLowerCase();
  const color = VALID_TILE_COLORS.has(rawColor) ? rawColor : 'violet';
  const pinned = rawSeq.pinned === undefined ? true : Boolean(rawSeq.pinned);
  return { id, label, icon, color, pinned, steps };
}

function getPublicMacrosSummary(profile) {
  return (profile?.customMacros || []).map((m) => {
    const type = VALID_MACRO_TYPES.has(m?.type) ? m.type : 'click';
    const ready =
      type === 'hotkey'
        ? Boolean(m?.hotkey)
        : type === 'open_folder'
          ? Boolean(m?.folderPath)
          : type === 'system_action'
            ? VALID_SYSTEM_ACTIONS.has(m?.systemAction)
            : Boolean(m?.point);
    return {
      id: m.id,
      label: m.label,
      type,
      icon: VALID_TILE_ICONS.has(m?.icon) ? m.icon : 'zap',
      color: VALID_TILE_COLORS.has(m?.color) ? m.color : 'cyan',
      pinned: m?.pinned === undefined ? true : Boolean(m.pinned),
      hotkey: m.hotkey || '',
      systemAction: m.systemAction || '',
      ready,
    };
  });
}

function getPublicSequencesSummary(profile) {
  return (profile?.macroSequences || []).map((seq) => ({
    id: seq.id,
    label: seq.label,
    icon: VALID_TILE_ICONS.has(seq?.icon) ? seq.icon : 'sparkles',
    color: VALID_TILE_COLORS.has(seq?.color) ? seq.color : 'violet',
    pinned: seq?.pinned === undefined ? true : Boolean(seq.pinned),
    programProfileId: profile?.id || '',
    stepsCount: Array.isArray(seq.steps) ? seq.steps.length : 0,
  }));
}

const ROUTINE_TEMPLATES = {
  inicio_turno: {
    label: 'Inicio de Turno',
    icon: 'sun',
    color: 'amber',
    pinned: true,
    steps: [
      { type: 'focus_app', target: '', delayMs: 400 },
      { type: 'register_cleaning', target: '', delayMs: 400 },
      { type: 'capture_screenshot', target: '', delayMs: 0 },
    ],
  },
  pausar_y_revisar: {
    label: 'Pausar y Revisar',
    icon: 'camera',
    color: 'cyan',
    pinned: true,
    steps: [
      { type: 'action', target: 'pause_resume', delayMs: 350 },
      { type: 'capture_screenshot', target: '', delayMs: 0 },
    ],
  },
  fin_turno_seguro: {
    label: 'Fin de Turno Seguro',
    icon: 'moon',
    color: 'violet',
    pinned: true,
    steps: [
      { type: 'register_cleaning', target: '', delayMs: 400 },
      { type: 'safe_cleanup', target: '', delayMs: 400 },
      { type: 'capture_screenshot', target: '', delayMs: 0 },
    ],
  },
};

function buildRoutineTemplate(templateKey) {
  const key = String(templateKey || '').trim().toLowerCase();
  const tpl = ROUTINE_TEMPLATES[key];
  if (!tpl) return null;
  return sanitizeMacroSequence({
    ...tpl,
    steps: tpl.steps.map((s) => ({ ...s })),
  });
}

function applyRoutineTemplate(existingSequences = [], templateKey, existingMacros = []) {
  const created = buildRoutineTemplate(templateKey);
  if (!created) {
    return { ok: false, duplicate: false, sequence: null, sequences: existingSequences, message: `Plantilla de rutina desconocida: "${templateKey}".` };
  }
  const normalizedLabel = created.label.trim().toLowerCase();
  const duplicateSeq = (Array.isArray(existingSequences) ? existingSequences : []).find(
    (s) => String(s?.label || '').trim().toLowerCase() === normalizedLabel
  );
  const duplicateMacro = (Array.isArray(existingMacros) ? existingMacros : []).find(
    (m) => String(m?.label || '').trim().toLowerCase() === normalizedLabel
  );
  if (duplicateSeq || duplicateMacro) {
    return {
      ok: false,
      duplicate: true,
      sequence: duplicateSeq || null,
      sequences: existingSequences,
      message: `Ya existe una rutina o botón llamado "${created.label}".`,
    };
  }
  const nextSequences = [...(Array.isArray(existingSequences) ? existingSequences : []), created];
  return {
    ok: true,
    duplicate: false,
    sequence: created,
    sequences: nextSequences,
    message: `Rutina "${created.label}" agregada.`,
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
};

function bootstrap() {
  let mainWindow = null;
  let tray = null;
  let trayIcon = null;
  let isQuitting = false;

  let config = structuredCloneSafe(DEFAULT_CONFIG);
  let supabaseClient = null;
  let realtimeChannel = null;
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
  let packagePollTimer = null;
  let isProcessingPackageRequest = false;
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

  function writeCrashLog(kind, err) {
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
      viewMode: normalizeViewMode(src.viewMode),
      corporateEmail: sanitizeCorporateEmail(src.corporateEmail),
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

  function applyAutoLaunch(enabled) {
    try {
      if (process.platform !== 'win32') {
        return;
      }
      if (app.isPackaged) {
        app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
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
      updateStatus: structuredCloneSafe(updateStatus),
      ripPresets: RIP_PRESETS,
      pcUsageRoles: PC_USAGE_ROLES,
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

  function emitState() {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
      mainWindow.webContents.send('bridge:state-changed', getSnapshot());
    }
    updateTrayTooltip();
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
        args = ['/s', '/t', String(delay), '/c', 'Visual Corp Impresoras: apagado programado'];
        actionMsg = `Apagado programado en ${delay}s.`;
      } else if (normalizedMode === 'restart') {
        args = ['/r', '/t', String(delay), '/c', 'Visual Corp Impresoras: reinicio programado'];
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
      let cachedPickerHtml = '';
      let lastHandledAuthCode = '';
      let activeRedirectTo = '';

      const finish = (outcome) => {
        if (settled) return;
        settled = true;
        pendingGoogleToken = '';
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

            pendingGoogleToken = '';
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

  function readLatestLogTail(folderPath) {
    if (!folderPath) {
      return { logFile: null, logLines: [] };
    }
    try {
      if (!fs.existsSync(folderPath) || !fs.statSync(folderPath).isDirectory()) {
        return { logFile: null, logLines: [] };
      }
      const allowedExt = new Set(['.log', '.txt', '.csv']);
      const entries = fs
        .readdirSync(folderPath)
        .filter((name) => allowedExt.has(path.extname(name).toLowerCase()))
        .map((name) => {
          const full = path.join(folderPath, name);
          try {
            const st = fs.statSync(full);
            return st.isFile() ? { name, full, mtimeMs: st.mtimeMs, size: st.size } : null;
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a, b) => b.mtimeMs - a.mtimeMs);

      if (!entries.length) {
        return { logFile: null, logLines: [] };
      }

      const latest = entries[0];
      const maxBytes = 4096;
      const readLen = Math.min(latest.size, maxBytes);
      const startPos = Math.max(0, latest.size - readLen);
      const fd = fs.openSync(latest.full, 'r');
      const buf = Buffer.alloc(readLen);
      try {
        fs.readSync(fd, buf, 0, readLen, startPos);
      } finally {
        fs.closeSync(fd);
      }

      const lines = buf
        .toString('utf8')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(-8);

      return { logFile: latest.name, logLines: lines };
    } catch {
      return { logFile: null, logLines: [] };
    }
  }

  async function refreshAppStatus({ force = false } = {}) {
    if (win32Busy && !force) {
      return appStatus;
    }
    const result = await callWin32({ mode: 'status' }, 10000);

    if (typeof result?.found === 'boolean') {
      const nowFound = Boolean(result.found);
      const justClosedUnexpectedly = wasAppRunningBefore && !nowFound && !isQuitting;
      wasAppRunningBefore = nowFound;
      appStatus = {
        found: nowFound,
        minimized: Boolean(result.minimized),
        title: result.title || null,
        processName: result.processName || null,
        className: result.className || null,
        exePath: result.exePath || null,
        pid: Number(result.pid || 0),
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

    if (config.telemetryEnabled) {
      const res = await callWin32(
        {
          mode: 'telemetry',
          telemetryRules: sanitizeTelemetryRules(config.telemetryRules),
        },
        10000
      );
      if (res && res.ok) {
        const isPrintExp = config.ripPresetId === 'printexp_hoson';
        const printExpDetails = isPrintExp && res.found ? parsePrintExpTelemetry((res.visibleControlTexts || []).join('\n')) : null;
        if (!isPrintExp && res.found && observationTarget.printerId && observationTarget.printerId === String(config.activePrinterTargetId || config.targetId || config.printerId || '') && observationTarget.profileId === String(config.activeProgramProfileId || '')) {
          try {
            getDailyPrintLog().observe({ ...observationTarget, captureState: 'captured', telemetry: res });
          } catch (error) {
            appendLog('warn', `No se pudo guardar la observación de impresión: ${error.message}`);
          }
        }
        const progressPercent = !isPrintExp && typeof res.progressPercent === 'number' ? res.progressPercent : null;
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
        winTele = {
          windowTitle: res.windowTitle || null,
          processName: res.processName || null,
          printExpDetails,
          activeJobTitle: res.activeJobTitle || res.windowTitle || null,
          detectedStatusText: res.detectedStatusText || (res.found ? 'Listo' : 'Sin señal'),
          progressPercent,
          etaMinutes,
          statusHint: res.statusHint || 'idle',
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

    const logInfo = readLatestLogTail(config.logFolderPath);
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

  function checkSystemDiskSpaceAlert() {
    if (process.platform !== 'win32' || typeof fs.statfsSync !== 'function') return null;
    try {
      const drives = new Set([(process.env.SystemDrive || 'C:').replace(/\\+$/, '').toUpperCase()]);
      for (const candidatePath of [config.logFolderPath, config.targetProfile?.exePath]) {
        const match = String(candidatePath || '').trim().match(/^([a-zA-Z]:)/);
        if (match) drives.add(match[1].toUpperCase());
      }
      for (const drive of drives) {
        const rootPath = `${drive}\\`;
        let stats;
        try {
          stats = fs.statfsSync(rootPath);
        } catch {
          continue;
        }
        const totalBytes = Number(stats.blocks || 0) * Number(stats.bsize || 0);
        const freeBytes = Number(stats.bavail ?? stats.bfree ?? 0) * Number(stats.bsize || 0);
        if (totalBytes <= 0) continue;
        const freePercent = (freeBytes / totalBytes) * 100;
        const freeGb = Number((freeBytes / (1024 * 1024 * 1024)).toFixed(1));
        if (freePercent < 10 || freeGb < 5) {
          return {
            id: `disk-low-${drive}`,
            severity: 'critical',
            title: `Espacio crítico en disco ${drive}`,
            message: `El volumen ${drive} tiene solo ${freePercent.toFixed(1)}% libre (${freeGb} GB). Libera espacio para evitar fallos del RIP.`,
            pid: 0,
            processName: 'Windows',
            matchedKeyword: 'disk_low',
            detectedAt: new Date().toISOString(),
          };
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  async function runWatchdogPoll({ manual = false } = {}) {
    if (!manual && win32Busy) {
      return { ok: true, alerts: activeAlert ? [activeAlert] : [] };
    }
    const shouldCheckPopups = manual || Boolean(config.watchdogEnabled);
    let res = { ok: true, alerts: [], foregroundWindow: null };
    if (shouldCheckPopups || config.autoSwitchProfile) {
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
    if (!remoteTarget) return callWin32({ mode: 'screenshot' }, 12000);
    if (!remoteTarget.processName) {
      return { ok: false, message: 'Configura el proceso del RIP en el perfil para solicitar una captura.' };
    }
    const shot = await callWin32({ ...remoteTarget, mode: 'screenshot_window' }, 12000);
    if (!shot?.ok) {
      const message = shot?.code === 'rip_unavailable'
        ? 'La ventana del RIP configurado no está abierta o está minimizada.'
        : 'Windows no pudo obtener una captura aislada de la ventana RIP.';
      return { ok: false, message };
    }
    if (shot.source !== 'window' || !shot.screenshotDataUrl?.startsWith('data:image/jpeg;base64,')) {
      return { ok: false, message: 'Windows no pudo obtener una captura aislada de la ventana RIP.' };
    }
    if (shot.screenshotDataUrl.length > REMOTE_SCREENSHOT_MAX_LENGTH) {
      return { ok: false, message: 'La captura excede el límite de transferencia.' };
    }
    return shot;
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
    const clientToClose = supabaseClient;
    realtimeChannel = null;
    supabaseClient = null;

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
      const { error } = await supabaseClient.rpc('update_printer_device_display_name', {
        p_display_name: cleanName,
      });
      if (error) {
        appendLog('warn', `No se pudo sincronizar el nombre personalizado de la PC en la Suite: ${error.message}`);
        return { ok: false, message: error.message };
      }
      appendLog('info', `Nombre personalizado de la PC sincronizado en la Suite: "${cleanName}".`);
      return { ok: true };
    } catch (error) {
      appendLog('warn', `No se pudo sincronizar el nombre personalizado de la PC en la Suite: ${error.message}`);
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
            void autoMountCloudShares();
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

  function createBrandTrayIcon() {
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
  }

  function setupTray() {
    trayIcon = createBrandTrayIcon();
    tray = new Tray(trayIcon);

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Abrir panel',
        click: () => showMainWindow(),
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
        label: 'Buscar actualizaciones',
        click: () => {
          showMainWindow();
          triggerUpdateCheck(true);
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
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
    updateTrayTooltip();
  }

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 1040,
      height: 820,
      minWidth: 360,
      minHeight: 620,
      show: false,
      title: APP_DISPLAY_NAME,
      icon: trayIcon || undefined,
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

    mainWindow.once('ready-to-show', () => {
      if (!process.argv.includes('--hidden')) {
        mainWindow.show();
      }
    });

    mainWindow.on('show', () => {
      emitState();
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
        message: `Nueva versión v${nextVersion} encontrada. Descargando...`,
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      emitUpdateStatus({
        state: 'not-available',
        version: info?.version || app.getVersion(),
        percent: 0,
        message: `Tienes la versión más reciente (v${app.getVersion()}).`,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      const percent = Math.max(0, Math.min(100, Math.round(progress?.percent || 0)));
      emitUpdateStatus({
        state: 'progress',
        percent,
        message: `Descargando actualización: ${percent}%`,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      const nextVersion = info?.version || 'nueva';
      appendLog('success', `Actualización v${nextVersion} lista para instalar.`);
      emitUpdateStatus({
        state: 'downloaded',
        version: nextVersion,
        percent: 100,
        message: `Actualización v${nextVersion} descargada. Lista para reiniciar e instalar.`,
      });
    });

    autoUpdater.on('error', (error) => {
      const msg = error?.message || 'No se pudieron comprobar actualizaciones.';
      appendLog('warn', `Auto-updater: ${msg}`);
      emitUpdateStatus({
        state: 'error',
        message: `Error de actualización: ${msg}`,
      });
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
  function getDailyPrintLog() {
    if (!dailyPrintLog) dailyPrintLog = createDailyPrintLog(path.join(app.getPath('userData'), 'daily-print-log.json'));
    return dailyPrintLog;
  }

  function registerIpcHandlers() {
    ipcMain.handle('bridge:get-daily-print-log', async () => {
      try {
        const printerId = String(config.activePrinterTargetId || config.targetId || config.printerId || '');
        if (!printerId) return { entries: [] };
        return { entries: getDailyPrintLog().list({ printerId, profileId: String(config.activeProgramProfileId || '') }) };
      } catch (error) {
        return { entries: [], error: 'No se pudo leer el historial local.' };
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
          pcUsageNotes:
            partial.pcUsageNotes !== undefined ? String(partial.pcUsageNotes || '').trim().slice(0, 500) : config.pcUsageNotes,
          autoSwitchProfile:
            partial.autoSwitchProfile !== undefined ? Boolean(partial.autoSwitchProfile) : config.autoSwitchProfile,
        };

        const cleanedUrl = String(rawCandidate.supabaseUrl || '').trim().replace(/\/+$/, '');
        if (cleanedUrl) {
          const parsedUrl = new URL(cleanedUrl);
          if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
            throw new Error('La URL de Supabase debe iniciar con https:// o http://.');
          }
        }

        const candidate = persistConfig(rawCandidate);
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
      return { ...res, state: getSnapshot() };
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

    ipcMain.handle('bridge:connect-remote-office', async (_event, payload = {}) => {
      try {
        const src = payload && typeof payload === 'object' ? payload : {};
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

        await reconcileAutoMountShares('connect-remote-office');
        const cloudMountRes = await autoMountCloudShares({ includeManual: true }).catch(() => ({
          ok: false,
          mounted: 0,
          message: 'Tailscale conectado; sin sucursal emparejada para discos nube.',
        }));
        await syncFleetDeviceTelemetry(connectionEpoch).catch(() => {});

        const finalMsg = `Oficina remota conectada (Tailscale ${tsStatus.ip || 'Online'}). ${cloudMountRes?.message || ''}`.trim();
        appendLog('info', finalMsg);
        emitState();
        return {
          ok: true,
          step: 'ready',
          tailscale: tsStatus,
          mountResult: cloudMountRes,
          message: finalMsg,
          state: getSnapshot(),
        };
      } catch (error) {
        appendLog('warn', `Asistente 1-Clic falló: ${error.message}`);
        return { ok: false, step: 'error', message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:set-view-mode', async (_event, rawMode) => {
      const nextMode = normalizeViewMode(rawMode);
      config = { ...config, viewMode: nextMode };
      persistConfig(config);
      appendLog('info', `Modo de vista cambiado a: ${nextMode}`);
      emitState();
      return { ok: true, viewMode: nextMode, state: getSnapshot() };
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
          const byUnc = findExistingMappingForShare({ targetUncs, activeMappings });
          const active = byUnc || (resolved ? mappingByLetter.get(resolved.letter) : null);
          return {
            ...share,
            resolvedLetter: resolved ? resolved.letter : share.default_letter,
            activeLetter: byUnc?.letter || (active ? active.letter : null),
            lanUnc: resolved ? resolved.lanUnc : null,
            tailscaleUnc: resolved ? resolved.tailscaleUnc : null,
            mounted: Boolean(active),
            activeRemotePath: active ? active.uncPath : null,
            activeStatus: active ? active.status : null,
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
        recordAuditEntry({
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
        const res = syncBackupFolderIncremental(src.sourceDir, src.destDir);
        appendLog(res.ok ? 'info' : 'warn', res.message);
        recordAuditEntry({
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
        recordAuditEntry({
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

    ipcMain.handle('bridge:generate-qr-svg', async (_event, text) => {
      try {
        const clean = String(text || '').trim().slice(0, 500);
        if (!clean) return { ok: false, message: 'Texto vacío para QR.' };
        const svg = generateQrSvgSync(clean);
        return { ok: Boolean(svg), svg };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    });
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
        .select('id,host_device_id,name,share_name,default_letter,lan_host,tailscale_host,access_mode,auto_mount,active,notes')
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
    const resolved = resolveShareUncPath(share, Boolean(options.preferTailscale));
    if (!resolved) {
      return { ok: false, message: 'Recurso compartido inválido o sin rutas LAN/Tailscale válidas.' };
    }

    const username = String(options.username || '').trim().replace(/[\r\n]/g, '').slice(0, 96);
    const password = typeof options.password === 'string' ? options.password : '';
    const persistent = options.persistent === undefined ? resolved.autoMount : Boolean(options.persistent);

    const alternateUncs = [resolved.lanUnc, resolved.tailscaleUnc].filter(Boolean);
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

    appendLog(res.ok ? 'info' : 'warn', `Disco nube ${res.letter || resolved.letter} (${resolved.label}): ${res.message}`);
    return res;
  }

  async function autoMountCloudShares({ includeManual = false } = {}) {
    if (!supabaseClient || !isUuid(config.organizationId) || !isUuid(config.branchId)) {
      return { ok: false, mounted: 0, message: 'Sin conexión activa a Visual Corp Suite.' };
    }
    const [shares, activeMappings, tailscale, network] = await Promise.all([
      fetchCloudNetworkShares(),
      listActiveSmbMappings(),
      getTailscaleStatus(),
      Promise.resolve(detectLocalNetworkSummary()),
    ]);
    const candidates = shares.filter((share) => includeManual || share.auto_mount);
    const hasLan = Array.isArray(network?.lanIps) && network.lanIps.length > 0;
    const preferTailscale = !hasLan && Boolean(tailscale?.online);

    let mounted = 0;
    let skipped = 0;
    let failed = 0;
    for (const share of candidates) {
      if (isQuitting) break;
      const resolved = resolveShareUncPath(share, preferTailscale);
      if (!resolved) continue;
      const already = findExistingMappingForShare({
        targetUncs: [resolved.lanUnc, resolved.tailscaleUnc, resolved.primaryUnc].filter(Boolean),
        activeMappings,
      });
      if (already && already.healthy) {
        skipped += 1;
        continue;
      }
      const res = await mountResolvedCloudShare(share, { preferTailscale });
      if (res.ok) {
        if (res.alreadyMounted) skipped += 1;
        else mounted += 1;
      } else {
        failed += 1;
      }
    }

    const summary = `Discos nube: ${mounted} montados, ${skipped} ya conectados, ${failed} con error.`;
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
        mounted_drives: activeMappings.slice(0, 24).map((m) => ({
          letter: m.letter,
          uncPath: m.uncPath,
          status: m.status,
        })),
      };
      const { error } = await supabaseClient
        .from('fleet_device_telemetry')
        .upsert(payload, { onConflict: 'device_id' });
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
        recordAuditEntry({ action: 'install_package', source: 'supabase-custom-sha256', ok: Boolean(res.ok), message: `${customApp.name}: ${resultMsg}` });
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
        recordAuditEntry({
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

      recordAuditEntry({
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
        await refreshAppStatus();
        tickActiveHours();
      } finally {
        scheduleStatusPollLoop();
      }
    }, STATUS_POLL_INTERVAL_MS);
  }

  function scheduleWatchdogLoop() {
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
    if (isQuitting) return;
    watchdogTimer = setTimeout(async () => {
      watchdogTimer = null;
      if (isQuitting) return;
      try {
        await runWatchdogPoll();
      } finally {
        scheduleWatchdogLoop();
      }
    }, WATCHDOG_INTERVAL_MS);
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
    hotFolderWatcher.stop();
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
  });

  process.on('exit', () => {
    stopWin32Worker({ immediate: true });
  });

  app.on('window-all-closed', () => {
    if (isQuitting) {
      stopWin32Worker({ immediate: true });
    }
    // Otherwise kept running in system tray on Windows until user clicks "Salir".
  });

  app.whenReady().then(async () => {
    loadConfig();
    applyAutoLaunch(config.autoLaunch);
    applyHandsFreeShortcuts();
    hotFolderWatcher.configure(config.hotFolders);

    setupTray();
    registerIpcHandlers();
    createWindow();
    setupAutoUpdater();
    if (config.lanServerEnabled) {
      startLanServer().catch(() => {});
    }

    const enrolledFromDeepLink = await handleDeepLinkFromArgv(process.argv);
    await ensureWin32Worker({ ignoreBackoff: true });
    await refreshAppStatus({ force: true });
    if (!enrolledFromDeepLink) await connectSupabase();

    lastActiveHoursTickAt = Date.now();
    scheduleStatusPollLoop();
    scheduleWatchdogLoop();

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
