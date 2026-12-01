const electronModule = (() => {
  try {
    const mod = require('electron');
    return mod && typeof mod === 'object' && mod.app ? mod : null;
  } catch {
    return null;
  }
})();
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, dialog, shell, safeStorage } = electronModule || {};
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
const { parseShortPairingCode, normalizeEnrollmentResponse } = require('./pairing');

const WebSocketTransport = typeof globalThis.WebSocket !== 'undefined' ? globalThis.WebSocket : WebSocket;

const APP_USER_MODEL_ID = 'com.visualcorp.letopbridge';
const APP_DISPLAY_NAME = 'Visual Corp Impresoras';
const VALID_BUTTON_KEYS = new Set(['play', 'pause_resume', 'cancel']);
const VALID_STEP_TYPES = new Set(['action', 'macro', 'hotkey', 'wait', 'launch_app']);
const VALID_TRIGGER_TYPES = new Set(['action', 'macro', 'sequence']);
const VALID_REMOTE_ACTIONS = new Set([
  'play', 'pause_resume', 'cancel', 'ping', 'custom_macro', 'rename_printer', 'run_sequence', 'trigger',
  'focus_app', 'inspect_app', 'capture_screenshot', 'run_maintenance', 'dismiss_alert', 'hardware_audit',
]);
const VALID_REMOTE_SOURCES = new Set([
  'web', 'android-button', 'android-volume-1x', 'android-volume-2x', 'android-volume-3x',
]);
const PRESENCE_INTERVAL_MS = 10000;
const PRESENCE_HEARTBEAT_MS = 25000;
const DEVICE_HEARTBEAT_INTERVAL_MS = 60000;
const STATUS_POLL_INTERVAL_MS = 10000;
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
  'https://estebanico.com',
  'https://github.com/visualcorppublicidadmarketing-gif/',
];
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
  targetId: '',
  deviceId: '',
  organizationId: '',
  branchId: '',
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
  programProfiles: [],
  activeProgramProfileId: '',
  printerTargets: [],
  activePrinterTargetId: '',
  triggerBindings: [],
  auditLog: [],
  pcUsageRole: 'impresion_rip',
  pcUsageNotes: '',
  autoSwitchProfile: false,
  lastHardwareFingerprint: '',
  lastHardwareSnapshot: null,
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
  if (source === 'web') {
    if (controllerId && !isUuid(controllerId)) {
      return { ok: false, message: 'El dispositivo de control no es válido.' };
    }
    if (!isUuid(requestedBy)) {
      return { ok: false, message: 'El usuario solicitante web no es válido.' };
    }
    return { ok: true };
  }
  if (!isUuid(controllerId)) {
    return { ok: false, message: 'El dispositivo de control no es válido.' };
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

module.exports = {
  RIP_PRESETS,
  PC_USAGE_ROLES,
  DEFAULT_WATCHDOG_KEYWORDS,
  DEFAULT_TELEMETRY_RULES,
  sanitizeTelemetryRules,
  validateTelemetryRules,
  parseTelemetryWithRules,
  computePresenceSignature,
  buildExportablePrinterProfile,
  mergeImportedPrinterProfile,
  isUuid,
  validateDurableCommandSourceIdentity,
  sanitizeUsageRole,
  isAllowedExternalUrl,
  computeHardwareFingerprint,
  computeHardwareDiff,
  evaluateHardwareAudit,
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
  let statusPollTimer = null;
  let watchdogTimer = null;
  let updateTimer = null;
  let connectionEpoch = 0;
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

  function getEncryptedAuthStorage() {
    const authPath = path.join(app.getPath('userData'), 'supabase-device-session.bin');
    const requireEncryption = () => {
      if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
        throw new Error('Windows no ofrece almacenamiento cifrado para guardar la sesión del puente.');
      }
    };
    return {
      async getItem(key) {
        if (!fs.existsSync(authPath)) return null;
        try {
          requireEncryption();
          const sealed = fs.readFileSync(authPath);
          const envelope = JSON.parse(safeStorage.decryptString(sealed));
          return envelope.key === key && typeof envelope.value === 'string' ? envelope.value : null;
        } catch (error) {
          appendLog('warn', `No se pudo recuperar la sesión cifrada: ${error.message}`);
          return null;
        }
      },
      async setItem(key, value) {
        requireEncryption();
        const dirPath = path.dirname(authPath);
        fs.mkdirSync(dirPath, { recursive: true });
        const sealed = safeStorage.encryptString(JSON.stringify({ key, value: String(value) }));
        const tmpPath = `${authPath}.tmp`;
        fs.writeFileSync(tmpPath, sealed);
        fs.renameSync(tmpPath, authPath);
      },
      async removeItem(key) {
        if (!fs.existsSync(authPath)) return;
        try {
          requireEncryption();
          const envelope = JSON.parse(safeStorage.decryptString(fs.readFileSync(authPath)));
          if (!key || envelope.key === key) fs.unlinkSync(authPath);
        } catch {
          fs.unlinkSync(authPath);
        }
      },
    };
  }

  function clearEncryptedAuthSession() {
    const authPath = path.join(app.getPath('userData'), 'supabase-device-session.bin');
    try {
      if (fs.existsSync(authPath)) fs.unlinkSync(authPath);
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
        : type === 'launch_app'
          ? 0
          : 350;
    if (type !== 'wait' && type !== 'launch_app' && !target) {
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
      organizationId: String(src.organizationId || '').trim(),
      branchId: String(src.branchId || '').trim(),
      printerName,
      supabaseUrl: String(src.supabaseUrl || '').trim().replace(/\/+$/, ''),
      supabaseKey: String(src.supabaseKey || '').trim(),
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
      pcUsageRole: sanitizeUsageRole(src.pcUsageRole),
      pcUsageNotes: String(src.pcUsageNotes || '').trim().slice(0, 500),
      autoSwitchProfile: src.autoSwitchProfile === undefined ? false : Boolean(src.autoSwitchProfile),
      lastHardwareFingerprint: String(src.lastHardwareFingerprint || '').trim().slice(0, 128),
      lastHardwareSnapshot:
        src.lastHardwareSnapshot && typeof src.lastHardwareSnapshot === 'object'
          ? structuredCloneSafe(src.lastHardwareSnapshot)
          : null,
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
        if (!parsed.printerId || !parsed.targetProfile || !parsed.deviceId || !parsed.programProfiles) {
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
      lastHardwareAudit: lastHardwareAudit ? structuredCloneSafe(lastHardwareAudit) : null,
      updateStatus: structuredCloneSafe(updateStatus),
      ripPresets: RIP_PRESETS,
      pcUsageRoles: PC_USAGE_ROLES,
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

  async function sendDeviceHeartbeat(epoch = connectionEpoch) {
    if (epoch !== connectionEpoch || !supabaseClient || !isUuid(config.deviceId)) {
      return false;
    }
    try {
      const { error } = await supabaseClient.rpc('touch_printer_device_heartbeat');
      return !error;
    } catch {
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
          deviceLabel: config.printerName || os.hostname(),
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
    if (!isUuid(organizationId) || !isUuid(branchId) || !isUuid(deviceId) || (printerId && !isUuid(printerId))) {
      throw new Error('El servicio no devolvió organización, sucursal y dispositivo válidos; la impresora puede quedar pendiente de asignación.');
    }
    if (deviceId !== config.deviceId) {
      throw new Error('El ID del dispositivo no coincide con el equipo que solicitó el emparejamiento.');
    }
    if (!accessToken || !refreshToken) {
      throw new Error('El servicio no emitió una sesión propia del dispositivo.');
    }

    await teardownSupabase();
    clearEncryptedAuthSession();
    const sameScope = config.organizationId === organizationId && config.branchId === branchId;
    const existingTargets = sameScope && Array.isArray(config.printerTargets) ? config.printerTargets : [];
    const priorTarget = printerId
      ? existingTargets.find((target) => target.printerId === printerId)
      : null;
    const keepLegacyProfile = !printerId || (sameScope && config.printerId === printerId);
    const localProfiles = priorTarget?.programProfiles?.length
      ? structuredCloneSafe(priorTarget.programProfiles)
      : keepLegacyProfile
        ? structuredCloneSafe(config.programProfiles)
        : retainLocalProgramProfiles([]);
    const localActiveProfileId = localProfiles.some((profile) => profile.id === (priorTarget?.activeProgramProfileId || config.activeProgramProfileId))
      ? (priorTarget?.activeProgramProfileId || config.activeProgramProfileId)
      : localProfiles[0].id;
    const localPrinterId = printerId || (keepLegacyProfile ? config.printerId : '') || generatePrinterId();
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
    // End the previous Realtime/Auth client before replacing the shared session store.
    await teardownSupabase();
    persistConfig({
      ...config,
      supabaseUrl: setup.url,
      supabaseKey: setup.key,
      organizationId,
      branchId,
      printerId: localPrinterId,
      printerName: localPrinterName,
      targetId: '',
      activePrinterTargetId: localPrinterId,
      printerTargets: [enrollmentTarget],
      programProfiles: localProfiles,
      activeProgramProfileId: localActiveProfileId,
      deviceId,
      pairCode: '',
    });

    supabaseClient = createAuthenticatedSupabaseClient();
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (sessionError || !sessionData?.session) {
      clearEncryptedAuthSession();
      supabaseClient = null;
      throw new Error(`No se pudo guardar la sesión cifrada del puente: ${sessionError?.message || 'sesión vacía'}`);
    }
    appendLog('success', `Dispositivo Windows emparejado en sucursal ${branchId}.`);
    await connectSupabase();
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

  function getPublicSequencesSummary(profile = config.programProfiles.find((item) => item.id === config.activeProgramProfileId)) {
    return (profile?.macroSequences || []).map((seq) => ({
      id: seq.id,
      label: seq.label,
      programProfileId: profile.id,
      stepsCount: Array.isArray(seq.steps) ? seq.steps.length : 0,
    }));
  }

  function getPublicTriggerBindingsSummary(profile = config.programProfiles.find((item) => item.id === config.activeProgramProfileId)) {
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
      const sysDrive = (process.env.SystemDrive || 'C:').replace(/\\+$/, '');
      const rootPath = `${sysDrive}\\`;
      const stats = fs.statfsSync(rootPath);
      const totalBytes = Number(stats.blocks || 0) * Number(stats.bsize || 0);
      const freeBytes = Number(stats.bavail ?? stats.bfree ?? 0) * Number(stats.bsize || 0);
      if (totalBytes <= 0) return null;
      const freePercent = (freeBytes / totalBytes) * 100;
      const freeGb = Number((freeBytes / (1024 * 1024 * 1024)).toFixed(1));
      if (freePercent < 10) {
        return {
          id: `disk-low-${sysDrive}`,
          severity: 'critical',
          title: `Espacio crítico en disco ${sysDrive}`,
          message: `El volumen del sistema ${sysDrive} tiene solo ${freePercent.toFixed(1)}% libre (${freeGb} GB). Libera espacio para evitar fallos del RIP.`,
          pid: 0,
          processName: 'Windows',
          matchedKeyword: 'disk_low',
          detectedAt: new Date().toISOString(),
        };
      }
      return null;
    } catch {
      return null;
    }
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

    if (!manual && config.autoSwitchProfile && res.foregroundWindow && !activeRemoteCommandId) {
      try {
        await maybeAutoSwitchProfile(res.foregroundWindow);
      } catch (switchErr) {
        appendLog('warn', `Error en auto-cambio de perfil: ${switchErr.message}`);
      }
    }

    const alerts = Array.isArray(res.alerts) ? res.alerts : [];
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
        } else if (step.type === 'action') {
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

  function getPublicMacrosSummary(profile = config.programProfiles.find((item) => item.id === config.activeProgramProfileId)) {
    return (profile?.customMacros || []).map((m) => ({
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
    if (config.telemetryEnabled || config.logFolderPath) await collectTelemetry();
    if (epoch !== connectionEpoch || !realtimeChannel) return;

    const targetPresences = await Promise.all(targets.map(async (printerTarget) => {
      const profile = printerTarget.programProfiles.find((item) => item.id === printerTarget.activeProgramProfileId) || printerTarget.programProfiles[0];
      let status;
      try {
        status = await readTargetWindowStatus(printerTarget);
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
        telemetry: selected ? buildFullTelemetryPayload() : {},
        lastAction: selected ? lastAction : null,
        updatedAt: new Date().toISOString(),
      };
    }));
    if (epoch !== connectionEpoch || !realtimeChannel) return;
    const cleanTargets = targetPresences.filter(Boolean);
    const selected = cleanTargets.find((target) => target.targetId === config.targetId) || cleanTargets[0] || null;
    const payload = selected
      ? {
          ...selected,
          role: 'bridge',
          branchId: config.branchId,
          organizationId: config.organizationId,
          deviceId: config.deviceId,
          machineName: os.hostname(),
          appVersion: app.getVersion(),
          targets: cleanTargets,
        }
      : {
          role: 'bridge',
          branchId: config.branchId,
          organizationId: config.organizationId,
          deviceId: config.deviceId,
          machineName: os.hostname(),
          appVersion: app.getVersion(),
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
    } catch (error) {
      appendLog('warn', `No se pudo publicar presence del puente: ${error.message}`);
    }
  }

  async function sendAck(epoch, payload, { skipDurableUpdate = false } = {}) {
    if (epoch !== connectionEpoch) return;
    let screenshotDataUrl = typeof payload.screenshotDataUrl === 'string' ? payload.screenshotDataUrl : '';
    if (screenshotDataUrl.length > 900 * 1024) {
      screenshotDataUrl = '';
      payload = { ...payload, ok: false, screenshotAvailable: false, message: 'La captura excede el límite seguro de transferencia.' };
    }
    if (screenshotDataUrl && activeRemoteCommandId && realtimeChannel) {
      try {
        const sent = await realtimeChannel.send({
          type: 'broadcast',
          event: 'screenshot',
          payload: {
            commandId: activeRemoteCommandId,
            screenshotDataUrl,
            width: Number(payload.width || 0),
            height: Number(payload.height || 0),
            capturedAt: String(payload.capturedAt || new Date().toISOString()),
            printerId: activeRemoteCommandTarget?.printerId || config.printerId,
            targetId: activeRemoteCommandTarget?.targetId || config.targetId || null,
            branchId: config.branchId || null,
            deviceId: config.deviceId,
          },
        });
        if ((typeof sent === 'string' && sent !== 'ok') || (sent?.status && sent.status !== 'ok')) {
          throw new Error(`Realtime respondió ${typeof sent === 'string' ? sent : sent.status}.`);
        }
      } catch (error) {
        appendLog('error', `No se pudo enviar la captura efímera: ${error.message}`);
        screenshotDataUrl = '';
        payload = { ...payload, ok: false, screenshotAvailable: false, message: 'No se pudo enviar la captura efímera.' };
      }
    }
    if (!skipDurableUpdate && activeRemoteCommandId && supabaseClient) {
      const stored = {};
      for (const key of [
        'id', 'commandId', 'action', 'macroId', 'sequenceId', 'triggerId', 'ok', 'message',
        'processingMs', 'completedSteps', 'totalSteps', 'appRunning', 'letopRunning', 'uipiBlocked',
        'screenshotAvailable', 'width', 'height', 'capturedAt',
        'overallScore', 'healthGrade', 'needsUpgrade', 'recommendationsCount',
      ]) {
        if (payload[key] !== undefined && payload[key] !== null) stored[key] = payload[key];
      }
      if (typeof stored.message === 'string') stored.message = stored.message.slice(0, 1800);
      const saved = await transitionDurableCommand(activeRemoteCommandId, ['running', 'delivered'], {
        status: payload.ok ? 'succeeded' : 'failed',
        acknowledged_at: new Date().toISOString(),
        ack_payload: stored,
        error_message: payload.ok ? null : String(payload.message || 'La orden falló.').slice(0, 2000),
      }, epoch);
      if (!saved) appendLog('error', `No se pudo guardar el ACK durable para ${activeRemoteCommandId}.`);
    }
    if (!realtimeChannel) return;
    try {
      const acknowledgement = {};
      for (const key of [
        'id', 'commandId', 'action', 'macroId', 'sequenceId', 'triggerId', 'ok', 'message',
        'processingMs', 'completedSteps', 'totalSteps', 'appRunning', 'letopRunning', 'uipiBlocked',
        'screenshotAvailable', 'width', 'height', 'capturedAt',
        'overallScore', 'healthGrade', 'needsUpgrade', 'recommendationsCount',
      ]) {
        if (payload[key] !== undefined && payload[key] !== null) acknowledgement[key] = payload[key];
      }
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
        screenshotAvailable: ok,
        width: ok ? res.width : 0,
        height: ok ? res.height : 0,
        capturedAt: ok ? res.capturedAt : new Date().toISOString(),
        message: ok
          ? `Captura lista (${res.width}×${res.height}px).`
          : String(res?.message || 'No se pudo capturar la ventana.'),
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
      const controlsCount = Number.isFinite(Number(res?.controlsCount))
        ? Math.max(0, Math.min(2000, Math.round(Number(res.controlsCount))))
        : 0;
      const message = ok
        ? `Inspección completada (${controlsCount} controles detectados).`
        : String(res?.message || 'No se pudo inspeccionar la aplicación.');
      appendLog(ok ? 'info' : 'warn', `Acción "inspect_app": ${message}`);
      await sendAck(epoch, {
        processingMs: Math.max(0, Date.now() - commandStartedAt),
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok,
        message,
          controlsCount,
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
        const now = Date.now();
        if (now - lastTargetResolutionAt >= 30000) {
          lastTargetResolutionAt = now;
          await resolveBridgeTargets(epoch);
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
      appendLog('warn', `No se pudieron resolver las impresoras asignadas a este puente: ${error.message}.`);
      const disabledTargets = (Array.isArray(config.printerTargets) ? config.printerTargets : [])
        .map((target) => ({ ...target, assigned: false }));
      config = normalizeConfig({ ...config, printerTargets: disabledTargets });
      persistConfig(config, { silent: true });
      return [];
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
    let next = { ...config, printerTargets };
    if (selectedTarget) next = configForPrinterTarget(next, selectedTarget);
    config = normalizeConfig(next);
    persistConfig(config, { silent: true });
    if (resolved.length) {
      appendLog('success', `Resueltas ${resolved.length} impresoras asignadas a este puente.`);
    } else {
      appendLog('warn', 'Este puente no tiene impresoras activas asignadas en la sucursal.');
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
      savePrinterTarget({ ...printerTarget, programProfiles: localProfiles, activeProgramProfileId });
      appendLog('info', `La impresora ${printerTarget.printerName} no tiene perfiles remotos activos; se conserva su configuración local.`);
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
    savePrinterTarget({ ...printerTarget, programProfiles, activeProgramProfileId });
    appendLog('success', `Sincronizados ${remoteProfiles.length} perfiles y ${triggers.length} triggers para ${printerTarget.printerName}.`);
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

  async function connectSupabase() {
    await teardownSupabase();
    const epoch = connectionEpoch;

    if (!config.supabaseUrl || !config.supabaseKey || !config.organizationId || !config.branchId || !config.deviceId) {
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
      supabaseMessage = `Autenticando el puente de ${config.printerName}...`;
      emitState();
      supabaseClient = createAuthenticatedSupabaseClient();
      const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
      const session = sessionData?.session;
      if (sessionError || !session?.access_token) {
        supabaseClient = null;
        supabaseState = 'unconfigured';
        supabaseMessage = 'La sesión cifrada del dispositivo no está disponible. Empareja este puente de nuevo.';
        appendLog('warn', sessionError?.message || supabaseMessage);
        emitState();
        return;
      }
      if (typeof supabaseClient.realtime.setAuth === 'function') {
        await supabaseClient.realtime.setAuth(session.access_token);
      }
      supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
        if (nextSession?.access_token && supabaseClient?.realtime?.setAuth) {
          supabaseClient.realtime.setAuth(nextSession.access_token).catch((error) => {
            appendLog('warn', `No se pudo renovar la autorización Realtime: ${error.message}`);
          });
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
            supabaseState = 'connected';
            supabaseMessage = `En línea en canal ${channelName}`;
            appendLog('success', `Conectado al canal privado (${channelName}) como "${config.printerName}".`);
            emitState();
            const resolvedTargets = await resolveBridgeTargets(epoch);
            lastTargetResolutionAt = Date.now();
            for (const target of resolvedTargets) {
              const synced = await syncRemoteProfilesAndTriggers(epoch, target);
              if (synced) targetProfilesSyncedAt.set(target.targetId, Date.now());
            }
            await publishPresence(epoch, { force: true });
            schedulePresenceLoop(epoch);
            await sendDeviceHeartbeat(epoch);
            scheduleDeviceHeartbeatLoop(epoch);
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
        ? `Conectado (${config.branchId.slice(0, 8)})`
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
      minWidth: 360,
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

  function registerIpcHandlers() {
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
        const enrolled = isUuid(config.organizationId) && isUuid(config.branchId) && isUuid(config.deviceId);
        const requestedUrl = partial.supabaseUrl === undefined
          ? prevUrl
          : String(partial.supabaseUrl || '').trim().replace(/\/+$/, '');
        const requestedKey = partial.supabaseKey === undefined
          ? prevKey
          : String(partial.supabaseKey || '').trim();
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

        const connectionChanged =
          prevUrl !== candidate.supabaseUrl ||
          prevKey !== candidate.supabaseKey;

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
    if (deviceHeartbeatTimer) {
      clearTimeout(deviceHeartbeatTimer);
      deviceHeartbeatTimer = null;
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

    const enrolledFromDeepLink = await handleDeepLinkFromArgv(process.argv);
    await ensureWin32Worker({ ignoreBackoff: true });
    await refreshAppStatus({ force: true });
    if (!enrolledFromDeepLink) await connectSupabase();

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
