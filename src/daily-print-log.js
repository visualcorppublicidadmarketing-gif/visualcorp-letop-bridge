const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PRINT_FILE_EXTENSION = /\.(?:tiff?|pdf|prn|prt|jpe?g|png|eps|ai|psd|plt)$/i;

function cleanText(value) {
  return typeof value === 'string' ? value.trim() || null : null;
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function observedFile(telemetry, windowTitle) {
  const explicitFile = cleanText(telemetry.jobFile);
  const activeTitle = cleanText(telemetry.activeJobTitle);
  // The Win32 collector can return the window title as activeJobTitle.
  const candidate = explicitFile || (activeTitle?.toLowerCase() !== windowTitle?.toLowerCase() ? activeTitle : null);
  const basename = candidate && path.win32.basename(candidate);
  return PRINT_FILE_EXTENSION.test(basename || '') ? basename : null;
}

function loadEntries(filePath) {
  try {
    const stored = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (stored?.version !== 1 || !Array.isArray(stored.entries) || stored.entries.some((entry) => (
      !entry?.id || !entry.date || !entry.printerId || !entry.profileId || !entry.observedAt || entry.confirmation !== 'unconfirmed'
    ))) {
      throw new Error('Formato del historial diario de impresión no reconocido.');
    }
    return stored.entries;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function saveEntries(filePath, entries) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  let descriptor;
  try {
    descriptor = fs.openSync(temporaryPath, 'wx', 0o600);
    fs.writeFileSync(descriptor, JSON.stringify({ version: 1, entries }), 'utf8');
    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = undefined;
    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    if (descriptor !== undefined) {
      try { fs.closeSync(descriptor); } catch {}
    }
    try { fs.unlinkSync(temporaryPath); } catch {}
    throw error;
  }
}

function publicEntry({ endedAt, ...entry }) {
  return entry;
}

function createDailyPrintLog(filePath) {
  let entries;
  const latestCaptureByScope = new Map();

  function getEntries() {
    entries ??= loadEntries(filePath);
    return entries;
  }

  function commit(nextEntries) {
    saveEntries(filePath, nextEntries);
    entries = nextEntries;
  }

  function observe({ printerId, printerName, profileId, captureState, telemetry } = {}) {
    const printer = cleanText(printerId);
    const profile = cleanText(profileId);
    if (!printer || !profile || captureState !== 'captured' || !telemetry) return null;

    const capturedAt = new Date(telemetry.capturedAt || NaN);
    const capturedMs = capturedAt.getTime();
    const statusHint = telemetry.statusHint;
    if (!Number.isFinite(capturedMs) || !['printing', 'paused', 'ready'].includes(statusHint)) return null;

    const scope = JSON.stringify([printer, profile]);
    const currentEntries = getEntries();
    const lastIndex = currentEntries.findLastIndex((entry) => entry.printerId === printer && entry.profileId === profile);
    const previous = currentEntries[lastIndex];
    const previousMs = previous ? Date.parse(previous.endedAt || previous.observedAt) : -Infinity;
    if (capturedMs <= Math.max(previousMs, latestCaptureByScope.get(scope) ?? -Infinity)) return null;

    const date = localDateKey(capturedAt);
    const observedAt = capturedAt.toISOString();
    const active = previous?.date === date && !previous.endedAt ? previous : null;

    if (statusHint === 'ready' || (statusHint === 'paused' && !active)) {
      if (active) {
        const nextEntries = currentEntries.slice();
        nextEntries[lastIndex] = { ...active, endedAt: observedAt };
        commit(nextEntries);
      }
      latestCaptureByScope.set(scope, capturedMs);
      return null;
    }

    const windowTitle = cleanText(telemetry.windowTitle);
    const jobFile = observedFile(telemetry, windowTitle);
    const differentFile = active?.jobFile && jobFile && active.jobFile.toLowerCase() !== jobFile.toLowerCase();
    const matched = differentFile ? null : active;
    const progress = telemetry.progressPercent;
    const progressPercent = Number.isFinite(progress) && progress >= 0 && progress <= 100 ? progress : null;
    const next = {
      id: matched?.id || randomUUID(),
      date,
      printerId: printer,
      printerName: cleanText(printerName) || matched?.printerName || null,
      profileId: profile,
      jobFile: jobFile || matched?.jobFile || null,
      windowTitle: windowTitle || matched?.windowTitle || null,
      firstObservedAt: matched?.firstObservedAt || observedAt,
      observedAt,
      progressPercent: progressPercent ?? matched?.progressPercent ?? null,
      statusHint,
      confirmation: 'unconfirmed',
    };

    if (matched && matched.jobFile === next.jobFile && matched.windowTitle === next.windowTitle
      && matched.printerName === next.printerName && matched.progressPercent === next.progressPercent && matched.statusHint === next.statusHint) {
      latestCaptureByScope.set(scope, capturedMs);
      return null;
    }

    const nextEntries = currentEntries.slice();
    if (matched) {
      nextEntries[lastIndex] = next;
    } else {
      nextEntries.push(next);
    }
    commit(nextEntries);
    latestCaptureByScope.set(scope, capturedMs);
    return publicEntry(next);
  }

  function list({ printerId, profileId, date = localDateKey(new Date()) } = {}) {
    const printer = cleanText(printerId);
    const profile = cleanText(profileId);
    if (!printer || !profile) return [];
    return getEntries()
      .filter((entry) => entry.printerId === printer && entry.profileId === profile && entry.date === date)
      .sort((left, right) => right.observedAt.localeCompare(left.observedAt))
      .map(publicEntry);
  }

  return { observe, list };
}

module.exports = { createDailyPrintLog };
