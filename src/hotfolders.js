const fs = require('node:fs');
const path = require('node:path');

const PRINT_DESIGN_EXTENSIONS = new Set([
  '.prt',
  '.tif',
  '.tiff',
  '.pdf',
  '.eps',
  '.ai',
  '.cdr',
  '.png',
  '.jpg',
  '.jpeg',
  '.ps',
]);

function isPrintDesignFile(filename) {
  const clean = String(filename || '').trim();
  if (!clean || clean.startsWith('.') || clean.startsWith('~$')) return false;
  const ext = path.extname(clean).toLowerCase();
  return PRINT_DESIGN_EXTENSIONS.has(ext);
}

function sanitizeHotFolders(list) {
  if (!Array.isArray(list)) return [];
  const seenPaths = new Set();
  const safe = [];

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const dirPath = String(raw.dirPath || '').trim().replace(/[;|&`$"'<>\r\n]/g, '').slice(0, 260);
    if (!dirPath) continue;
    const normKey = dirPath.toLowerCase();
    if (seenPaths.has(normKey)) continue;
    seenPaths.add(normKey);

    const id = String(raw.id || `hf-${safe.length + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    const label = String(raw.label || path.basename(dirPath) || `Hot Folder ${safe.length + 1}`)
      .trim()
      .slice(0, 80);

    safe.push({
      id: id || `hf-${safe.length + 1}`,
      label,
      dirPath,
      enabled: raw.enabled === undefined ? true : Boolean(raw.enabled),
    });

    if (safe.length >= 6) break;
  }

  return safe;
}

class HotFolderWatcher {
  constructor(onNewFile) {
    this.onNewFile = typeof onNewFile === 'function' ? onNewFile : () => {};
    this.timer = null;
    this.knownByFolder = new Map();
    this.folders = [];
    this._polling = false;
    this._configEpoch = 0;
  }

  configure(foldersList = []) {
    this.stop();
    this._configEpoch += 1;
    const epoch = this._configEpoch;
    this.folders = sanitizeHotFolders(foldersList).filter((f) => f.enabled);
    this.knownByFolder.clear();
    if (!this.folders.length) return;

    // Seed existing files asynchronously without blocking the Electron main thread on SMB shares
    void this.#seedInitialAsync(epoch);

    this.timer = setInterval(() => {
      void this.pollOnceAsync();
    }, 5000);
  }

  async #seedInitialAsync(epoch) {
    for (const folder of this.folders) {
      if (epoch !== this._configEpoch) return;
      const names = await this.#scanDirNamesAsync(folder.dirPath);
      if (epoch !== this._configEpoch) return;
      this.knownByFolder.set(folder.dirPath, names);
    }
  }

  stop() {
    this._configEpoch += 1;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async #scanDirNamesAsync(dirPath) {
    const set = new Set();
    try {
      const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && isPrintDesignFile(entry.name)) {
          set.add(entry.name);
        }
      }
    } catch {
      // Ignore unreadable network share temporarily offline
    }
    return set;
  }

  #scanDirNames(dirPath) {
    const set = new Set();
    try {
      if (!fs.existsSync(dirPath)) return set;
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && isPrintDesignFile(entry.name)) {
          set.add(entry.name);
        }
      }
    } catch {
      // Ignore unreadable network share temporarily offline
    }
    return set;
  }

  async pollOnceAsync() {
    if (this._polling) return;
    this._polling = true;
    const epoch = this._configEpoch;
    try {
      for (const folder of this.folders) {
        if (epoch !== this._configEpoch) return;
        const prev = this.knownByFolder.get(folder.dirPath) || new Set();
        const current = await this.#scanDirNamesAsync(folder.dirPath);
        if (epoch !== this._configEpoch) return;
        this.knownByFolder.set(folder.dirPath, current);

        for (const fileName of current) {
          if (prev.has(fileName)) continue;
          const fullPath = path.join(folder.dirPath, fileName);
          let sizeBytes = 0;
          try {
            const stat = await fs.promises.stat(fullPath);
            sizeBytes = Number(stat.size || 0);
          } catch {
            sizeBytes = 0;
          }
          try {
            this.onNewFile({
              folderId: folder.id,
              folderLabel: folder.label,
              dirPath: folder.dirPath,
              fileName,
              fileExt: path.extname(fileName).toLowerCase(),
              fileSizeBytes: sizeBytes,
            });
          } catch {
            // Ignore callback error
          }
        }
      }
    } finally {
      this._polling = false;
    }
  }

  pollOnce() {
    for (const folder of this.folders) {
      const prev = this.knownByFolder.get(folder.dirPath) || new Set();
      const current = this.#scanDirNames(folder.dirPath);
      this.knownByFolder.set(folder.dirPath, current);

      for (const fileName of current) {
        if (prev.has(fileName)) continue;
        const fullPath = path.join(folder.dirPath, fileName);
        let sizeBytes = 0;
        try {
          const stat = fs.statSync(fullPath);
          sizeBytes = Number(stat.size || 0);
        } catch {
          sizeBytes = 0;
        }
        try {
          this.onNewFile({
            folderId: folder.id,
            folderLabel: folder.label,
            dirPath: folder.dirPath,
            fileName,
            fileExt: path.extname(fileName).toLowerCase(),
            fileSizeBytes: sizeBytes,
          });
        } catch {
          // Ignore callback error
        }
      }
    }
  }
}

const STALE_RIP_EXTENSIONS = new Set(['.prt', '.tif', '.tiff']);

function extractOrderCodeFromFilename(filename) {
  const clean = String(filename || '').trim();
  if (!clean) return null;
  const vcFull = clean.match(/(?:^|[^A-Za-z0-9])(VC[-_\s]?\d{6}[-_\s]?[A-Za-z0-9]{4,8})(?=[^A-Za-z0-9]|$)/i);
  if (vcFull) {
    return vcFull[1].toUpperCase().replace(/[\s_]+/g, '-').slice(0, 48);
  }
  const vcShort = clean.match(/(?:^|[^A-Za-z0-9])(VC[-_\s]?[A-Za-z0-9]{4,8})(?=[^A-Za-z0-9]|$)/i);
  if (vcShort) {
    return vcShort[1].toUpperCase().replace(/[\s_]+/g, '-').slice(0, 48);
  }
  const match = clean.match(/(?:^|[^A-Za-z0-9])((?:ORD|VTA|VIS|GIGA|PED|COT|OT)[-_\s]?\d{2,6}(?:[-_]\d{1,6})?)(?=[^A-Za-z0-9]|$)/i);
  if (!match) return null;
  return match[1].toUpperCase().replace(/[\s_]+/g, '-').slice(0, 48);
}

function isSafeMaintenanceDir(dirPath) {
  const raw = String(dirPath || '').trim();
  if (!raw || raw.length > 260) return false;
  const resolved = path.resolve(raw).replace(/[\\/]+$/, '').toLowerCase();
  if (!resolved || /^[a-z]:$/.test(resolved)) return false;
  if (
    resolved.includes(':\\windows') ||
    resolved.includes(':\\program files') ||
    resolved.includes(':\\programdata') ||
    resolved.includes(':\\system volume information')
  ) {
    return false;
  }
  return true;
}

function scanStaleRipFiles(dirPath, maxAgeDays = 15) {
  if (!isSafeMaintenanceDir(dirPath) || !fs.existsSync(dirPath)) {
    return { ok: false, dirPath, count: 0, totalBytes: 0, totalMb: 0, files: [], message: 'Carpeta inválida o inaccesible.' };
  }
  const days = Math.max(1, Math.min(365, Number(maxAgeDays) || 15));
  const cutoffMs = Date.now() - days * 86400_000;
  const files = [];
  let totalBytes = 0;

  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!STALE_RIP_EXTENSIONS.has(ext)) continue;
      const fullPath = path.join(dirPath, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.mtimeMs <= cutoffMs) {
          files.push({
            name: entry.name,
            fullPath,
            sizeBytes: Number(stat.size || 0),
            ageDays: Math.floor((Date.now() - stat.mtimeMs) / 86400_000),
          });
          totalBytes += Number(stat.size || 0);
        }
      } catch {
        // Ignore unreadable file
      }
      if (files.length >= 400) break;
    }
  } catch (err) {
    return { ok: false, dirPath, count: 0, totalBytes: 0, totalMb: 0, files: [], message: err.message };
  }

  return {
    ok: true,
    dirPath,
    count: files.length,
    totalBytes,
    totalMb: Math.round((totalBytes / (1024 * 1024)) * 10) / 10,
    files,
  };
}

function cleanStaleRipFiles(dirPath, maxAgeDays = 15) {
  const scan = scanStaleRipFiles(dirPath, maxAgeDays);
  if (!scan.ok) {
    return { ok: false, deletedCount: 0, freedMb: 0, message: scan.message };
  }
  if (!scan.files.length) {
    return { ok: true, deletedCount: 0, freedMb: 0, message: `Sin archivos .prt/.tif con más de ${maxAgeDays} días.` };
  }
  let deletedCount = 0;
  let freedBytes = 0;
  for (const file of scan.files) {
    try {
      fs.unlinkSync(file.fullPath);
      deletedCount += 1;
      freedBytes += file.sizeBytes;
    } catch {
      // Ignore locked file in use by RIP
    }
  }
  const freedMb = Math.round((freedBytes / (1024 * 1024)) * 10) / 10;
  return {
    ok: true,
    deletedCount,
    freedMb,
    message: `Eliminados ${deletedCount} archivos RIP antiguos (${freedMb} MB recuperados).`,
  };
}

function syncBackupFolderIncremental(sourceDir, destDir) {
  if (!isSafeMaintenanceDir(sourceDir) || !isSafeMaintenanceDir(destDir)) {
    return { ok: false, copiedCount: 0, skippedCount: 0, copiedMb: 0, message: 'Ruta de origen o destino no permitida.' };
  }
  const srcResolved = path.resolve(sourceDir);
  const dstResolved = path.resolve(destDir);
  if (srcResolved.toLowerCase() === dstResolved.toLowerCase()) {
    return { ok: false, copiedCount: 0, skippedCount: 0, copiedMb: 0, message: 'Origen y destino no pueden ser iguales.' };
  }
  if (!fs.existsSync(srcResolved)) {
    return { ok: false, copiedCount: 0, skippedCount: 0, copiedMb: 0, message: 'La carpeta de origen no existe.' };
  }
  fs.mkdirSync(dstResolved, { recursive: true });

  let copiedCount = 0;
  let skippedCount = 0;
  let copiedBytes = 0;
  const entries = fs.readdirSync(srcResolved, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.') || entry.name.startsWith('~$')) continue;
    const srcFile = path.join(srcResolved, entry.name);
    const dstFile = path.join(dstResolved, entry.name);
    try {
      const srcStat = fs.statSync(srcFile);
      let needsCopy = true;
      if (fs.existsSync(dstFile)) {
        const dstStat = fs.statSync(dstFile);
        if (dstStat.size === srcStat.size && Math.abs(dstStat.mtimeMs - srcStat.mtimeMs) < 2000) {
          needsCopy = false;
        }
      }
      if (needsCopy) {
        fs.copyFileSync(srcFile, dstFile);
        copiedCount += 1;
        copiedBytes += Number(srcStat.size || 0);
      } else {
        skippedCount += 1;
      }
    } catch {
      // Skip locked or unreadable file
    }
    if (copiedCount + skippedCount >= 500) break;
  }

  const copiedMb = Math.round((copiedBytes / (1024 * 1024)) * 10) / 10;
  return {
    ok: true,
    copiedCount,
    skippedCount,
    copiedMb,
    message: `Respaldo incremental completado: ${copiedCount} copiados (${copiedMb} MB), ${skippedCount} sin cambios.`,
  };
}

async function syncBackupFolderIncrementalAsync(sourceDir, destDir) {
  if (!isSafeMaintenanceDir(sourceDir) || !isSafeMaintenanceDir(destDir)) {
    return { ok: false, copiedCount: 0, skippedCount: 0, copiedMb: 0, message: 'Ruta de origen o destino no permitida.' };
  }
  const srcResolved = path.resolve(sourceDir);
  const dstResolved = path.resolve(destDir);
  if (srcResolved.toLowerCase() === dstResolved.toLowerCase()) {
    return { ok: false, copiedCount: 0, skippedCount: 0, copiedMb: 0, message: 'Origen y destino no pueden ser iguales.' };
  }
  const srcExists = await fs.promises.access(srcResolved).then(() => true, () => false);
  if (!srcExists) {
    return { ok: false, copiedCount: 0, skippedCount: 0, copiedMb: 0, message: 'La carpeta de origen no existe.' };
  }
  await fs.promises.mkdir(dstResolved, { recursive: true });

  let copiedCount = 0;
  let skippedCount = 0;
  let copiedBytes = 0;
  const entries = await fs.promises.readdir(srcResolved, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.') || entry.name.startsWith('~$')) continue;
    const srcFile = path.join(srcResolved, entry.name);
    const dstFile = path.join(dstResolved, entry.name);
    try {
      const srcStat = await fs.promises.stat(srcFile);
      let needsCopy = true;
      const dstStat = await fs.promises.stat(dstFile).catch(() => null);
      if (dstStat && dstStat.size === srcStat.size && Math.abs(dstStat.mtimeMs - srcStat.mtimeMs) < 2000) {
        needsCopy = false;
      }
      if (needsCopy) {
        await fs.promises.copyFile(srcFile, dstFile);
        copiedCount += 1;
        copiedBytes += Number(srcStat.size || 0);
      } else {
        skippedCount += 1;
      }
    } catch {
      // Skip locked or unreadable file
    }
    if (copiedCount + skippedCount >= 500) break;
  }

  const copiedMb = Math.round((copiedBytes / (1024 * 1024)) * 10) / 10;
  return {
    ok: true,
    copiedCount,
    skippedCount,
    copiedMb,
    message: `Respaldo incremental completado: ${copiedCount} copiados (${copiedMb} MB), ${skippedCount} sin cambios.`,
  };
}

function extractMeasureFromFilename(filename) {
  const match = String(filename || '').match(
    /(?:^|[^0-9])(\d{1,4}(?:[.,]\d{1,2})?)\s*[xX×]\s*(\d{1,4}(?:[.,]\d{1,2})?)\s*(cm|mm|m)?(?:[^A-Za-z0-9]|$)/,
  );
  if (!match) return null;
  const unit = match[3] ? ` ${match[3].toLowerCase()}` : '';
  return `${match[1]} × ${match[2]}${unit}`;
}

function isSafeReadOnlyBrowseDir(dirPath) {
  const raw = String(dirPath || '').trim();
  if (!raw || raw.length > 260) return false;
  const resolved = path.resolve(raw).replace(/[\\/]+$/, '').toLowerCase();
  if (!resolved) return false;
  if (
    resolved.includes(':\\windows') ||
    resolved.includes(':\\program files') ||
    resolved.includes(':\\programdata') ||
    resolved.includes(':\\system volume information')
  ) {
    return false;
  }
  return true;
}

function listRecentShareFiles(dirPath = 'W:\\', limit = 30) {
  if (!isSafeReadOnlyBrowseDir(dirPath) || !fs.existsSync(dirPath)) {
    return { ok: false, dirPath, files: [], message: `Carpeta ${dirPath} no accesible o desconectada.` };
  }
  const maxItems = Math.max(1, Math.min(60, Number(limit) || 30));
  const collected = [];
  let scanned = 0;

  const walk = (currentDir, relPrefix, depth) => {
    if (depth > 1 || scanned >= 500) return;
    let entries = [];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (scanned >= 500) break;
      scanned += 1;
      if (entry.name.startsWith('~$') || entry.name.startsWith('.')) continue;
      const full = path.join(currentDir, entry.name);
      const rel = relPrefix ? `${relPrefix}\\${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (depth < 1) walk(full, rel, depth + 1);
        continue;
      }
      if (!entry.isFile() || !isPrintDesignFile(entry.name)) continue;
      try {
        const stat = fs.statSync(full);
        collected.push({
          name: entry.name,
          relPath: rel,
          sizeBytes: Number(stat.size || 0),
          modifiedAt: new Date(stat.mtimeMs).toISOString(),
          mtimeMs: stat.mtimeMs,
          detectedOrderCode: extractOrderCodeFromFilename(entry.name),
          filenameMeasure: extractMeasureFromFilename(entry.name),
        });
      } catch {
        // Ignore unreadable file
      }
    }
  };

  walk(dirPath, '', 0);
  collected.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const files = collected.slice(0, maxItems).map(({ mtimeMs: _m, ...rest }) => rest);
  return {
    ok: true,
    dirPath,
    count: files.length,
    files,
    message: `${files.length} archivo(s) recientes listados desde ${dirPath}.`,
  };
}

module.exports = {
  PRINT_DESIGN_EXTENSIONS,
  isPrintDesignFile,
  sanitizeHotFolders,
  HotFolderWatcher,
  extractOrderCodeFromFilename,
  extractMeasureFromFilename,
  isSafeMaintenanceDir,
  isSafeReadOnlyBrowseDir,
  scanStaleRipFiles,
  cleanStaleRipFiles,
  syncBackupFolderIncremental,
  syncBackupFolderIncrementalAsync,
  listRecentShareFiles,
};
