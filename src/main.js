const electronModule = (() => {
  try {
    const mod = require('electron');
    return mod && typeof mod === 'object' && mod.app ? mod : null;
  } catch {
    return null;
  }
})();
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, dialog, shell } = electronModule || {};
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const { StringDecoder } = require('string_decoder');
const { execFile, spawn } = require('child_process');
const WebSocket = require('ws');
const { createClient } = require('@supabase/supabase-js');
const { autoUpdater } = electronModule ? require('electron-updater') : { autoUpdater: null };

const WebSocketTransport = typeof globalThis.WebSocket !== 'undefined' ? globalThis.WebSocket : WebSocket;

const APP_USER_MODEL_ID = 'com.visualcorp.letopbridge';
const APP_DISPLAY_NAME = 'Visual Corp Impresoras';
const VALID_BUTTON_KEYS = new Set(['play', 'pause_resume', 'cancel']);
const VALID_STEP_TYPES = new Set(['action', 'macro', 'hotkey', 'wait']);
const PRESENCE_INTERVAL_MS = 10000;
const PRESENCE_HEARTBEAT_MS = 25000;
const STATUS_POLL_INTERVAL_MS = 10000;
const WATCHDOG_INTERVAL_MS = 8000;
const UPDATE_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000;
const MAX_PROCESSED_COMMANDS = 250;
const MAX_LOGS = 150;
const MAX_AUDIT_LOG = 100;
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
    id: 'custom',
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

  const inkReadings = [];
  const metersReadings = [];
  let progressPercent = null;

  for (const rawLine of Array.isArray(lines) ? lines : []) {
    const line = String(rawLine || '').trim();
    if (!line) continue;
    if (inkRx && inkRx.test(line)) inkReadings.push(line);
    if (metersRx && metersRx.test(line)) metersReadings.push(line);
    if (progressPercent === null && progressRx) {
      const m = line.match(progressRx);
      if (m) {
        const candidate = (m[1] !== undefined ? m[1] : m[0]).replace(/[^0-9.,]/g, '').replace(',', '.');
        const num = Math.round(Number(candidate));
        if (Number.isFinite(num) && num >= 0 && num <= 100) {
          progressPercent = num;
        }
      }
    }
  }
  return { inkReadings, metersReadings, progressPercent };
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
  printerName: '',
  supabaseUrl: '',
  supabaseKey: '',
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
  auditLog: [],
};

if (electronModule && app) {
  app.setAppUserModelId(APP_USER_MODEL_ID);

  const gotSingleInstanceLock = app.requestSingleInstanceLock();
  if (!gotSingleInstanceLock) {
    app.quit();
  } else {
    bootstrap();
  }
}

module.exports = {
  RIP_PRESETS,
  DEFAULT_WATCHDOG_KEYWORDS,
  DEFAULT_TELEMETRY_RULES,
  sanitizeTelemetryRules,
  validateTelemetryRules,
  parseTelemetryWithRules,
  computePresenceSignature,
  buildExportablePrinterProfile,
  mergeImportedPrinterProfile,
};

function bootstrap() {
  let mainWindow = null;
  let tray = null;
  let trayIcon = null;
  let isQuitting = false;

  let config = structuredCloneSafe(DEFAULT_CONFIG);
  let supabaseClient = null;
  let realtimeChannel = null;
  let presenceTimer = null;
  let statusPollTimer = null;
  let watchdogTimer = null;
  let updateTimer = null;
  let connectionEpoch = 0;
  let lastPresenceHash = '';
  let lastPresenceSentAt = 0;
  let lastActiveHoursTickAt = Date.now();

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

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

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

  function sanitizeMacro(raw) {
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    const id = String(raw.id || '').trim() || `mac-${crypto.randomBytes(4).toString('hex')}`;
    const label = String(raw.label || '').trim().slice(0, 40);
    if (!label) {
      return null;
    }
    const type = raw.type === 'hotkey' ? 'hotkey' : 'click';
    return {
      id,
      label,
      type,
      hotkey: type === 'hotkey' ? String(raw.hotkey || '').trim().slice(0, 40) : '',
      point: type === 'click' ? sanitizePoint(raw.point) : null,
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
        : 350;
    if (type !== 'wait' && !target) {
      return null;
    }
    return { type, target, delayMs };
  }

  function sanitizeSequence(rawSeq) {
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
    return { id, label, steps };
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

    const rawMetrics = src.metrics && typeof src.metrics === 'object' ? src.metrics : {};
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

    const printerId = String(src.printerId || '').trim() || generatePrinterId();
    const printerName = String(src.printerName || '').trim() || os.hostname();

    return {
      printerId,
      printerName,
      supabaseUrl: String(src.supabaseUrl || '').trim().replace(/\/+$/, ''),
      supabaseKey: String(src.supabaseKey || '').trim(),
      pairCode: String(src.pairCode || '').trim(),
      ripPresetId: RIP_PRESETS.some((p) => p.id === src.ripPresetId) ? String(src.ripPresetId) : 'custom',
      targetProfile: {
        processName,
        className,
        windowMatch: windowMatch || (processName ? '' : 'LETOP'),
        exePath,
      },
      letopWindowMatch: windowMatch || (processName ? '' : 'LETOP'),
      letopExePath: exePath,
      clickAnchor: src.clickAnchor === 'relative' ? 'relative' : 'offset',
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
      metrics: {
        todayDate,
        metersToday,
        metersTotal,
        hoursActiveToday,
        lastCleaningAt: rawMetrics.lastCleaningAt ? String(rawMetrics.lastCleaningAt) : null,
        lastPrintAt: rawMetrics.lastPrintAt ? String(rawMetrics.lastPrintAt) : null,
      },
      points: {
        play: sanitizePoint(points.play),
        pause_resume: sanitizePoint(points.pause_resume),
        cancel: sanitizePoint(points.cancel),
      },
      customMacros,
      macroSequences,
      auditLog,
    };
  }

  function loadConfig() {
    const filePath = getConfigPath();
    let shouldPersistMigration = false;
    try {
      if (!fs.existsSync(filePath)) {
        config = normalizeConfig(DEFAULT_CONFIG);
        shouldPersistMigration = true;
      } else {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (!parsed.printerId || !parsed.targetProfile) {
          shouldPersistMigration = true;
        }
        config = normalizeConfig(parsed);
      }
    } catch (error) {
      config = normalizeConfig(DEFAULT_CONFIG);
      appendLog('error', `No se pudo leer config.json: ${error.message}`);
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

  function persistConfig(nextConfig, { silent = false } = {}) {
    config = normalizeConfig(nextConfig);
    const filePath = getConfigPath();
    const dirPath = path.dirname(filePath);
    fs.mkdirSync(dirPath, { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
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

  function buildFullTelemetryPayload() {
    const maint = computeMaintenanceStats();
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
    return {
      appVersion: app.getVersion(),
      machineName: os.hostname(),
      isPackaged: app.isPackaged,
      configPath: getConfigPath(),
      config: structuredCloneSafe(config),
      supabase: {
        state: supabaseState,
        message: supabaseMessage,
      },
      letop: structuredCloneSafe(appStatus),
      appStatus: structuredCloneSafe(appStatus),
      telemetry: buildFullTelemetryPayload(),
      maintenance: computeMaintenanceStats(),
      activeAlert: activeAlert ? structuredCloneSafe(activeAlert) : null,
      lastScreenshot: lastScreenshot ? structuredCloneSafe(lastScreenshot) : null,
      auditLog: Array.isArray(config.auditLog) ? structuredCloneSafe(config.auditLog) : [],
      lastAction: lastAction ? structuredCloneSafe(lastAction) : null,
      updateStatus: structuredCloneSafe(updateStatus),
      ripPresets: RIP_PRESETS,
      defaultTelemetryRules: DEFAULT_TELEMETRY_RULES,
      logs: logs.slice(0, 80),
    };
  }

  function emitState() {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('bridge:state-changed', getSnapshot());
    }
    updateTrayTooltip();
  }

  function emitUpdateStatus(next) {
    updateStatus = {
      ...updateStatus,
      ...next,
    };
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-status', updateStatus);
    }
    emitState();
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
    if (!key) {
      throw new Error('La clave rápida no contiene la llave pública de Supabase (key).');
    }

    const next = {
      ...config,
      pairCode: code,
      supabaseUrl: url,
      supabaseKey: key,
    };

    persistConfig(next);
    appendLog('success', `Emparejamiento cargado con código "${code}".`);
    return config;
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
      appStatus = {
        found: Boolean(result.found),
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
      emitState();
    }
    return appStatus;
  }

  async function collectTelemetry() {
    ensureDailyMetricsReset();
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
        const progressPercent = typeof res.progressPercent === 'number' ? res.progressPercent : null;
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

  function getPublicSequencesSummary() {
    return (config.macroSequences || []).map((seq) => ({
      id: seq.id,
      label: seq.label,
      stepsCount: Array.isArray(seq.steps) ? seq.steps.length : 0,
      steps: seq.steps,
    }));
  }

  async function runWatchdogPoll({ manual = false } = {}) {
    if (!manual && (!config.watchdogEnabled || win32Busy)) {
      return { ok: true, alerts: activeAlert ? [activeAlert] : [] };
    }
    const res = await callWin32(
      {
        mode: 'check_popups',
        keywords: config.watchdogKeywords,
      },
      8000
    );

    if (!res || !res.ok) {
      return { ok: false, alerts: [], message: res?.message || 'Error consultando Watchdog.' };
    }

    const alerts = Array.isArray(res.alerts) ? res.alerts : [];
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

  async function executeSequenceById(sequenceId, { operatorName = 'PC Local', source = 'pc' } = {}) {
    const seq = (config.macroSequences || []).find((s) => s.id === sequenceId);
    if (!seq) {
      return { ok: false, message: `Secuencia "${sequenceId}" no encontrada.` };
    }

    // Acquire strict automation mutex for the ENTIRE multi-step sequence so concurrent
    // remote commands never interleave between steps or steal window focus / cursor.
    return enqueueWin32Action(async () => {
      let completedSteps = 0;
      const totalSteps = seq.steps.length;

      for (const step of seq.steps) {
        if (step.type === 'wait') {
          await sleep(Math.max(50, step.delayMs || 1000));
          completedSteps += 1;
          continue;
        }

        let stepRes = { ok: false, message: 'Paso no soportado.' };
        if (step.type === 'action') {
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
        message: okMsg,
      };
    });
  }

  async function executeMaintenanceCleaning({ runMacro = true, operatorName = 'PC Local', source = 'pc' } = {}) {
    let macroMessage = '';
    if (runMacro && config.maintenanceMacroId) {
      const macro = (config.customMacros || []).find((m) => m.id === config.maintenanceMacroId);
      if (macro) {
        const res = await enqueueWin32Action(async () => {
          if (macro.type === 'hotkey') {
            return callWin32({ mode: 'hotkey', hotkey: macro.hotkey }, 12000);
          }
          if (macro.point) {
            const clickRes = await executePointClickRaw(macro.point);
            if (clickRes?.ok) sessionClicks += 1;
            return clickRes;
          }
          return { ok: false, message: `La macro "${macro.label}" no está calibrada.` };
        });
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

  function getCalibratedSummary() {
    return {
      play: Boolean(config.points?.play),
      pause_resume: Boolean(config.points?.pause_resume),
      cancel: Boolean(config.points?.cancel),
    };
  }

  function getPublicMacrosSummary() {
    return (config.customMacros || []).map((m) => ({
      id: m.id,
      label: m.label,
      type: m.type,
      hotkey: m.hotkey || '',
      ready: m.type === 'hotkey' ? Boolean(m.hotkey) : Boolean(m.point),
    }));
  }

  function computeBridgeStatus(st) {
    if (st.uipiBlocked) return 'uipi_blocked';
    if (!st.found) return 'offline_app';
    if (st.minimized) return 'minimized';
    return 'ready';
  }

  async function publishPresence(epoch, { force = false } = {}) {
    if (epoch !== connectionEpoch || !realtimeChannel) {
      return;
    }
    const status = await refreshAppStatus();
    if (config.telemetryEnabled || config.logFolderPath) {
      await collectTelemetry();
    }
    if (epoch !== connectionEpoch || !realtimeChannel) {
      return;
    }
    const calibrated = getCalibratedSummary();
    const payload = {
      role: 'bridge',
      printerId: config.printerId,
      printerName: config.printerName,
      machineName: os.hostname(),
      appVersion: app.getVersion(),
      ripPresetId: config.ripPresetId || 'custom',
      targetProcessName: config.targetProfile?.processName || status.processName || null,
      targetWindowTitle: status.title || null,
      appRunning: Boolean(status.found),
      appMinimized: Boolean(status.minimized),
      appElevated: Boolean(status.isElevated),
      bridgeElevated: Boolean(status.bridgeElevated),
      uipiBlocked: Boolean(status.uipiBlocked),
      letopRunning: Boolean(status.found),
      letopWindowTitle: status.title || null,
      letopTitle: status.title || null,
      calibrated,
      allCalibrated: Boolean(calibrated.play && calibrated.pause_resume && calibrated.cancel),
      customMacros: getPublicMacrosSummary(),
      macroSequences: getPublicSequencesSummary(),
      activeAlert: activeAlert ? structuredCloneSafe(activeAlert) : null,
      webcamUrl: config.webcamUrl || '',
      status: computeBridgeStatus(status),
      telemetry: buildFullTelemetryPayload(),
      lastAction,
      updatedAt: new Date().toISOString(),
    };

    const signature = computePresenceSignature(payload);
    const elapsedSinceLast = Date.now() - lastPresenceSentAt;
    if (!force && signature === lastPresenceHash && elapsedSinceLast < PRESENCE_HEARTBEAT_MS) {
      return;
    }

    try {
      await realtimeChannel.track(payload);
      lastPresenceHash = signature;
      lastPresenceSentAt = Date.now();
    } catch (error) {
      appendLog('warn', `No se pudo publicar presence: ${error.message}`);
    }
  }

  async function sendAck(epoch, payload) {
    if (epoch !== connectionEpoch || !realtimeChannel) {
      return;
    }
    try {
      await realtimeChannel.send({
        type: 'broadcast',
        event: 'ack',
        payload: {
          ...payload,
          printerId: config.printerId,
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

  async function handleIncomingCommand(envelope, epoch) {
    if (epoch !== connectionEpoch) {
      return;
    }

    const commandStartedAt = Date.now();
    const command =
      envelope && envelope.payload && typeof envelope.payload === 'object' ? envelope.payload : envelope;

    if (!command || typeof command !== 'object') {
      return;
    }

    // Multi-printer targeting filter
    const targetPrinterId = command.targetPrinterId ? String(command.targetPrinterId).trim() : '';
    if (targetPrinterId && targetPrinterId !== 'ALL' && targetPrinterId !== config.printerId) {
      return;
    }

    const commandId = command.id ? String(command.id) : '';
    if (commandId && !recordCommandId(commandId)) {
      return;
    }

    const action = String(command.action || command.command || '').trim().toLowerCase();
    const operatorName = String(
      command.operatorName || command.operator || command.requestedBy || command.source || 'Remoto'
    )
      .trim()
      .slice(0, 40);
    const sourceLabel = String(command.source || command.requestedBy || 'remoto').trim().slice(0, 30);
    appendLog('info', `Comando recibido (${operatorName} · ${sourceLabel}): "${action || 'desconocido'}"`);

    if (action !== 'ping' && action !== 'capture_screenshot' && config.soundOnCommand) {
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
        customMacros: getPublicMacrosSummary(),
        macroSequences: getPublicSequencesSummary(),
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
      const res = await enqueueWin32Action(() => callWin32({ mode: 'screenshot' }, 12000));
      const ok = Boolean(res?.ok && res?.screenshotDataUrl);
      if (ok) {
        lastScreenshot = {
          screenshotDataUrl: res.screenshotDataUrl,
          width: res.width || 0,
          height: res.height || 0,
          bytes: res.bytes || 0,
          source: res.source || 'window',
          capturedAt: res.capturedAt || new Date().toISOString(),
        };
        emitState();
      }
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok,
        screenshotDataUrl: ok ? res.screenshotDataUrl : null,
        width: ok ? res.width : 0,
        height: ok ? res.height : 0,
        capturedAt: ok ? res.capturedAt : new Date().toISOString(),
        message: ok
          ? `Captura lista (${res.width}×${res.height}px).`
          : String(res?.message || 'No se pudo capturar la ventana.'),
      });
      return;
    }

    if (action === 'run_sequence') {
      const sequenceId = String(command.sequenceId || command.targetId || '').trim();
      const seqResult = await executeSequenceById(sequenceId, { operatorName, source: sourceLabel });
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
      const res = await enqueueWin32Action(() => callWin32({ mode: 'inspect_app' }, 15000));
      const ok = Boolean(res?.ok);
      const message = ok
        ? `Inspección completada (${res.controlsCount || 0} controles detectados en "${res.window?.title || ''}").`
        : String(res?.message || 'No se pudo inspeccionar la aplicación.');
      appendLog(ok ? 'info' : 'warn', `Acción "inspect_app": ${message}`);
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok,
        message,
        controlsCount: res?.controlsCount || 0,
        window: res?.window || null,
      });
      return;
    }

    if (action === 'custom_macro') {
      const macroId = String(command.macroId || '').trim();
      const macro = (config.customMacros || []).find((m) => m.id === macroId);
      if (!macro) {
        const msg = `Macro "${macroId}" no encontrada en "${config.printerName}".`;
        appendLog('warn', msg);
        await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
          id: commandId || undefined,
          commandId: commandId || undefined,
          action,
          macroId,
          ok: false,
          message: msg,
        });
        return;
      }

      let result;
      if (macro.type === 'hotkey') {
        if (!macro.hotkey) {
          result = { ok: false, message: `La macro "${macro.label}" no tiene atajo configurado.` };
        } else {
          result = await enqueueWin32Action(() =>
            callWin32({ mode: 'hotkey', hotkey: macro.hotkey }, 12000)
          );
        }
      } else {
        if (!macro.point) {
          result = { ok: false, message: `La macro "${macro.label}" no está calibrada todavía.` };
        } else {
          result = await executePointClick(macro.point);
        }
      }

      const ok = Boolean(result?.ok);
      if (ok && macro.type === 'click') {
        sessionClicks += 1;
      }
      const message = String(result?.message || (ok ? `Macro "${macro.label}" ejecutada.` : 'Error ejecutando macro.'));
      lastAction = { action: `macro:${macro.label}`, ok, message, at: new Date().toISOString() };
      appendLog(ok ? 'success' : 'error', `Macro "${macro.label}": ${message}`);
      recordAudit({
        operatorName,
        source: sourceLabel,
        action: 'custom_macro',
        label: macro.label,
        ok,
        message,
      });
      if (ok) {
        notifyRendererTts(`Macro ${macro.label} ejecutada por ${operatorName}`);
      }
      await refreshAppStatus({ force: true });
      emitState();
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        macroId,
        ok,
        uipiBlocked: Boolean(result?.uipiBlocked),
        message,
      });
      await publishPresence(epoch);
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
    if (presenceTimer) {
      clearTimeout(presenceTimer);
      presenceTimer = null;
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
  }

  async function connectSupabase() {
    await teardownSupabase();
    const epoch = connectionEpoch;

    if (!config.supabaseUrl || !config.supabaseKey || !config.pairCode) {
      supabaseState = 'unconfigured';
      supabaseMessage = 'Falta emparejar con Visual Corp Suite.';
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

    supabaseState = 'connecting';
    supabaseMessage = `Conectando al canal letop-bridge:${config.pairCode}...`;
    emitState();

    try {
      supabaseClient = createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        realtime: {
          transport: WebSocketTransport,
          params: {
            eventsPerSecond: 10,
          },
        },
      });

      const channelName = `letop-bridge:${config.pairCode}`;
      realtimeChannel = supabaseClient.channel(channelName, {
        config: {
          broadcast: { self: false },
          presence: { key: `bridge-${config.printerId}` },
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
            supabaseState = 'connected';
            supabaseMessage = `En línea en canal ${channelName}`;
            appendLog('success', `Conectado a Supabase Realtime (${channelName}) como "${config.printerName}".`);
            emitState();
            await publishPresence(epoch, { force: true });
            schedulePresenceLoop(epoch);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            supabaseState = 'error';
            supabaseMessage = err?.message
              ? `Error Realtime: ${err.message}`
              : `Problema de conexión (${status}). Reintentando...`;
            appendLog('error', supabaseMessage);
            emitState();
          } else if (status === 'CLOSED') {
            supabaseState = 'disconnected';
            supabaseMessage = 'Canal Realtime cerrado.';
            emitState();
          }
        });
    } catch (error) {
      supabaseState = 'error';
      supabaseMessage = `No se pudo iniciar cliente Supabase: ${error.message}`;
      appendLog('error', supabaseMessage);
      emitState();
    }
  }

  function createBrandTrayIcon() {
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

        const t = Math.max(0, Math.min(1, nx * 0.65 + ny * 0.35));
        let r;
        let g;
        let b;
        if (t < 0.55) {
          const k = t / 0.55;
          r = Math.round(6 + (165 - 6) * k);
          g = Math.round(156 + (16 - 156) * k);
          b = Math.round(219 + (145 - 219) * k);
        } else {
          const k = (t - 0.55) / 0.45;
          r = Math.round(165 + (126 - 165) * k);
          g = Math.round(16 + (25 - 16) * k);
          b = Math.round(145 + (119 - 145) * k);
        }

        const cx = x + 0.5 - 16;
        const cy = y + 0.5 - 17;
        const leftArmDist = Math.abs(cy - 7 - -1.9 * cx);
        const rightArmDist = Math.abs(cy - 7 - 1.9 * cx);
        const inVVerticalRange = y >= 8 && y <= 24;
        const isVStroke =
          inVVerticalRange && ((cx <= 1.2 && leftArmDist < 2.9) || (cx >= -1.2 && rightArmDist < 2.9));

        if (isVStroke) {
          r = 255;
          g = 255;
          b = 255;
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
      crc ^= buffer[i];
      for (let bit = 0; bit < 8; bit += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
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
        ? `Conectado (${config.pairCode})`
        : supabaseState === 'connecting'
          ? 'Conectando...'
          : 'Sin conectar';
    const appText = appStatus.uipiBlocked
      ? 'Requiere Admin (UIPI)'
      : appStatus.found
        ? `Programa activo (${appStatus.processName || 'detectado'})`
        : 'Programa cerrado';
    tray.setToolTip(`${APP_DISPLAY_NAME} (${config.printerName}) · ${connText} · ${appText}`);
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
      minWidth: 520,
      minHeight: 620,
      show: false,
      title: APP_DISPLAY_NAME,
      icon: trayIcon || undefined,
      autoHideMenuBar: true,
      backgroundColor: '#0b0e17',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    mainWindow.setMenuBarVisibility(false);

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
      if (!targetUrl.startsWith('file://')) {
        event.preventDefault();
      }
    });

    mainWindow.once('ready-to-show', () => {
      if (!process.argv.includes('--hidden')) {
        mainWindow.show();
      }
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

  function handleDeepLinkFromArgv(argv) {
    if (!Array.isArray(argv)) {
      return;
    }
    const rawLink = argv.find(
      (arg) => typeof arg === 'string' && /^vc-(letop|impresoras):\/\//i.test(arg.trim())
    );
    if (!rawLink) {
      return;
    }
    try {
      parseSetupString(rawLink);
      connectSupabase();
      showMainWindow();
    } catch (error) {
      appendLog('error', `Enlace de emparejamiento inválido: ${error.message}`);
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

  function registerIpcHandlers() {
    ipcMain.handle('bridge:get-state', async () => {
      await refreshAppStatus();
      return getSnapshot();
    });

    ipcMain.handle('bridge:apply-setup', async (_event, raw) => {
      try {
        parseSetupString(raw);
        await connectSupabase();
        return { ok: true, message: 'Clave rápida aplicada correctamente.', state: getSnapshot() };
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
        const prevCode = config.pairCode;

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

        const candidate = normalizeConfig({
          ...config,
          printerName: partial.printerName !== undefined ? partial.printerName : config.printerName,
          supabaseUrl: partial.supabaseUrl !== undefined ? partial.supabaseUrl : config.supabaseUrl,
          supabaseKey: partial.supabaseKey !== undefined ? partial.supabaseKey : config.supabaseKey,
          pairCode: partial.pairCode !== undefined ? partial.pairCode : config.pairCode,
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
        });

        if (candidate.supabaseUrl) {
          const parsedUrl = new URL(candidate.supabaseUrl);
          if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
            throw new Error('La URL de Supabase debe iniciar con https:// o http://.');
          }
        }

        persistConfig(candidate);
        appendLog('info', 'Configuración guardada en userData/config.json.');

        const connectionChanged =
          prevUrl !== candidate.supabaseUrl ||
          prevKey !== candidate.supabaseKey ||
          prevCode !== candidate.pairCode;

        if (connectionChanged) {
          await connectSupabase();
        } else {
          await refreshAppStatus({ force: true });
          if (realtimeChannel && supabaseState === 'connected') {
            await publishPresence(connectionEpoch);
          }
        }

        return { ok: true, message: 'Configuración guardada.', state: getSnapshot() };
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
        return { ok: false, message: 'Ingresa un nombre válido para la macro.' };
      }
      if (clean.type === 'hotkey' && !clean.hotkey) {
        return { ok: false, message: 'Indica el atajo de teclado (ej. Ctrl+P o F5).' };
      }
      const list = Array.isArray(config.customMacros) ? [...config.customMacros] : [];
      const existingIdx = list.findIndex((m) => m.id === clean.id);
      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...clean, point: clean.point || list[existingIdx].point };
      } else {
        list.push(clean);
      }
      persistConfig({ ...config, customMacros: list });
      appendLog('success', `Macro "${clean.label}" guardada.`);
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, macro: clean, state: getSnapshot() };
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
      const macro = (config.customMacros || []).find((m) => m.id === id);
      if (!macro) {
        return { ok: false, message: 'Macro no encontrada.' };
      }

      let result;
      if (macro.type === 'hotkey') {
        if (!macro.hotkey) {
          return { ok: false, message: 'La macro no tiene atajo configurado.' };
        }
        result = await enqueueWin32Action(() =>
          callWin32({ mode: 'hotkey', hotkey: macro.hotkey }, 12000)
        );
      } else {
        if (!macro.point) {
          return { ok: false, message: 'Calibra primero la posición de esta macro.' };
        }
        result = await executePointClick(macro.point);
      }

      const ok = Boolean(result?.ok);
      if (ok && macro.type === 'click') {
        sessionClicks += 1;
      }
      const message = String(result?.message || (ok ? 'Macro probada.' : 'Falló la prueba de macro.'));
      recordAudit({
        operatorName: 'PC Local',
        source: 'pc',
        action: 'custom_macro',
        label: macro.label,
        ok,
        message,
      });
      appendLog(ok ? 'success' : 'error', `Prueba macro "${macro.label}": ${message}`);
      await refreshAppStatus({ force: true });
      emitState();
      return { ok, message, state: getSnapshot() };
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

    ipcMain.handle('bridge:run-diagnostics', async () => {
      const startedAt = Date.now();
      const workerOk = await ensureWin32Worker({ ignoreBackoff: true });
      const samples = [];
      let diagRes = null;

      for (let i = 0; i < 3; i += 1) {
        const t0 = Date.now();
        const res = await enqueueWin32Action(() => callWin32({ mode: 'diagnostics' }, 8000));
        const dt = Date.now() - t0;
        if (res?.ok) {
          samples.push(dt);
          diagRes = res;
        }
      }

      const statusNow = await refreshAppStatus({ force: true });
      const avgLatencyMs = samples.length
        ? Math.round(samples.reduce((acc, v) => acc + v, 0) / samples.length)
        : null;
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
          pairCode: config.pairCode || '',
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
    if (presenceTimer) {
      clearTimeout(presenceTimer);
      presenceTimer = null;
    }
    if (statusPollTimer) {
      clearTimeout(statusPollTimer);
      statusPollTimer = null;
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
    await teardownSupabase();
  });

  app.on('will-quit', () => {
    isQuitting = true;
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

    setupTray();
    registerIpcHandlers();
    createWindow();
    setupAutoUpdater();

    handleDeepLinkFromArgv(process.argv);
    await ensureWin32Worker({ ignoreBackoff: true });
    await refreshAppStatus({ force: true });
    await connectSupabase();

    lastActiveHoursTickAt = Date.now();
    scheduleStatusPollLoop();
    scheduleWatchdogLoop();

    if (app.isPackaged) {
      setTimeout(() => {
        if (!isQuitting) {
          triggerUpdateCheck(false).finally(() => scheduleUpdateCheckLoop());
        }
      }, 3500);
    }
  });
}
