const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { estimateCmykInkFromImageFile } = require('./ink-estimator');

const WORKER_PERFORMANCE_PROFILES = Object.freeze({
  eco: {
    id: 'eco',
    label: 'Ahorro (PC ocupada)',
    maxCpuPercent: 55,
    maxRamPercent: 82,
    sharpConcurrency: 1,
    maxConcurrentPerShare: 1,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanceado (Recomendado)',
    maxCpuPercent: 75,
    maxRamPercent: 88,
    sharpConcurrency: 2,
    maxConcurrentPerShare: 2,
  },
  turbo: {
    id: 'turbo',
    label: 'Turbo (PC libre / potente)',
    maxCpuPercent: 88,
    maxRamPercent: 92,
    sharpConcurrency: 4,
    maxConcurrentPerShare: 4,
  },
});

function resolveWorkerProfile(rawProfile) {
  const key = String(rawProfile || '').trim().toLowerCase();
  return WORKER_PERFORMANCE_PROFILES[key] || WORKER_PERFORMANCE_PROFILES.balanced;
}
const {
  getLocalQueueDateKey,
  evaluateArtPreflight,
  parseArtFilename,
  computeArtAging,
  resolveOriginTags,
  readTiffHeaderMeta,
  readTiffHeaderMetaAsync,
} = require('./art-nomenclature');
const { isPrintDesignFile } = require('./hotfolders');

function yieldEventLoop() {
  return new Promise((resolve) => setImmediate(resolve));
}

function withSmbTimeout(promise, ms = 12000, fallbackValue = null) {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallbackValue), ms);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

let sharpModule = null;
function getSharp() {
  if (sharpModule !== null) return sharpModule;
  try {
    const loaded = require('sharp');
    if (loaded && typeof loaded.concurrency === 'function') {
      loaded.concurrency(1);
    }
    if (loaded && typeof loaded.cache === 'function') {
      loaded.cache(false);
    }
    sharpModule = loaded;
  } catch {
    sharpModule = undefined;
  }
  return sharpModule;
}

function getElectronUtilityProcess() {
  if (!process.versions?.electron) return null;
  try {
    const { utilityProcess } = require('electron');
    if (utilityProcess && typeof utilityProcess.fork === 'function') {
      return utilityProcess;
    }
  } catch {
    // Not running inside Electron main process
  }
  return null;
}

let thumbUtilProc = null;
let thumbUtilSeq = 0;
const thumbUtilPending = new Map();

function shutdownThumbUtilityWorker() {
  for (const [reqId, pending] of thumbUtilPending.entries()) {
    clearTimeout(pending.timer);
    thumbUtilPending.delete(reqId);
    pending.resolve(null);
  }
  if (thumbUtilProc) {
    try {
      thumbUtilProc.kill();
    } catch {
      // Ignore kill failure
    }
    thumbUtilProc = null;
  }
}

function ensureThumbUtilityWorker() {
  if (thumbUtilProc) return thumbUtilProc;
  const utilityProcess = getElectronUtilityProcess();
  if (!utilityProcess) return null;
  const workerPath = path.join(__dirname, 'thumb-utility-worker.js');
  if (!fs.existsSync(workerPath)) return null;
  try {
    const child = utilityProcess.fork(workerPath, [], {
      serviceName: 'Visual Corp Thumb Worker',
    });
    child.on('message', (data) => {
      if (!data || data.id === undefined) return;
      const pending = thumbUtilPending.get(data.id);
      if (!pending) return;
      thumbUtilPending.delete(data.id);
      clearTimeout(pending.timer);
      pending.resolve(data);
    });
    child.on('exit', () => {
      if (thumbUtilProc === child) thumbUtilProc = null;
      for (const [reqId, pending] of thumbUtilPending.entries()) {
        clearTimeout(pending.timer);
        thumbUtilPending.delete(reqId);
        pending.resolve(null);
      }
    });
    thumbUtilProc = child;
    return thumbUtilProc;
  } catch {
    thumbUtilProc = null;
    return null;
  }
}

async function tryGenerateSharpViaUtilityProcess({
  sourcePath,
  outputWebpPath,
  maxWidth = 480,
  quality = 78,
  flat = false,
  concurrency = 1,
} = {}) {
  const proc = ensureThumbUtilityWorker();
  if (!proc) return null;
  const reqId = ++thumbUtilSeq;
  return await new Promise((resolve) => {
    const timer = setTimeout(() => {
      thumbUtilPending.delete(reqId);
      resolve(null);
    }, 25000);
    thumbUtilPending.set(reqId, { resolve, timer });
    try {
      proc.postMessage({
        id: reqId,
        sourcePath,
        outputWebpPath,
        maxWidth,
        quality,
        flat,
        concurrency,
      });
    } catch {
      clearTimeout(timer);
      thumbUtilPending.delete(reqId);
      resolve(null);
    }
  });
}

function getElectronNativeImage() {
  try {
    const { nativeImage } = require('electron');
    if (nativeImage && typeof nativeImage.createFromPath === 'function') {
      return nativeImage;
    }
  } catch {
    // Not running inside Electron main process
  }
  return null;
}

async function pathExistsAsync(targetPath) {
  if (!targetPath) return false;
  try {
    await fs.promises.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function isFileReadableNow(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    fs.closeSync(fd);
    return true;
  } catch {
    return false;
  }
}

/**
 * Fast Photoshop 8BIM Thumbnail Extractor (Resource ID 0x040C = 1036).
 * Scans the initial chunk (up to 512 KB) to extract embedded JPEG preview in <50ms.
 */
function extractEmbeddedPreviewFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 64) return null;
  let offset = 0;
  while (offset >= 0 && offset + 12 < buf.length) {
    const idx = buf.indexOf('8BIM', offset);
    if (idx < 0 || idx + 12 > buf.length) break;
    const resId = buf.readUInt16BE(idx + 4);
    const nameLen = buf.readUInt8(idx + 6);
    const namePadded = 1 + nameLen + ((1 + nameLen) % 2);
    const sizeOff = idx + 6 + namePadded;
    if (sizeOff + 4 > buf.length) break;
    const dataSize = buf.readUInt32BE(sizeOff);
    const dataStart = sizeOff + 4;
    if (resId === 0x040c && dataSize > 28 && dataStart + dataSize <= buf.length) {
      const payload = buf.subarray(dataStart, dataStart + dataSize);
      const soiOffset = payload.indexOf(Buffer.from([0xff, 0xd8, 0xff]), 28);
      const jpegStart = soiOffset >= 28 ? soiOffset : (payload[28] === 0xff && payload[29] === 0xd8 ? 28 : -1);
      if (jpegStart >= 0) {
        const candidate = payload.subarray(jpegStart);
        const eoiIdx = candidate.lastIndexOf(Buffer.from([0xff, 0xd9]));
        if (eoiIdx > 16) {
          return Buffer.from(candidate.subarray(0, eoiIdx + 2));
        }
        return Buffer.from(candidate);
      }
    }
    offset = idx + 4;
  }
  return null;
}

async function extractEmbeddedPreviewBufferAsync(sourcePath) {
  let fh = null;
  try {
    fh = await fs.promises.open(sourcePath, 'r');
    const maxRead = 512 * 1024;
    const buf = Buffer.alloc(maxRead);
    const { bytesRead } = await fh.read(buf, 0, maxRead, 0);
    if (!bytesRead) return null;
    return extractEmbeddedPreviewFromBuffer(buf.subarray(0, bytesRead));
  } catch {
    return null;
  } finally {
    if (fh) {
      await fh.close().catch(() => {});
    }
  }
}

function extractEmbeddedPreviewBuffer(sourcePath) {
  try {
    const fd = fs.openSync(sourcePath, 'r');
    try {
      const maxRead = 512 * 1024;
      const buf = Buffer.alloc(maxRead);
      const bytesRead = fs.readSync(fd, buf, 0, maxRead, 0);
      if (!bytesRead) return null;
      return extractEmbeddedPreviewFromBuffer(buf.subarray(0, bytesRead));
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

function extractWindowsShellThumbnail(sourcePath, outputPngPath, sizePx = 480) {
  if (process.platform !== 'win32' || !sourcePath || !outputPngPath) {
    return Promise.resolve({ ok: false, reason: 'No disponible fuera de Windows.' });
  }
  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$code = @'
using System;
using System.Runtime.InteropServices;
public static class VcShellThumb {
  [ComImport]
  [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  [Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b")]
  public interface IShellItemImageFactory {
    [PreserveSig]
    int GetImage([In, MarshalAs(UnmanagedType.Struct)] SIZE size, [In] int flags, [Out] out IntPtr phbm);
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct SIZE { public int cx; public int cy; }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  public static extern void SHCreateItemFromParsingName([MarshalAs(UnmanagedType.LPWStr)] string pszPath, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv);
  [DllImport("gdi32.dll")]
  public static extern bool DeleteObject(IntPtr hObject);
}
'@
Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue | Out-Null
$guid = [Guid]'bcc18b79-ba16-442f-80c4-8a59c30c463b'
$factory = $null
[VcShellThumb]::SHCreateItemFromParsingName($env:VC_THUMB_SRC, [IntPtr]::Zero, $guid, [ref]$factory)
$sz = New-Object VcShellThumb+SIZE
$sz.cx = [int]$env:VC_THUMB_SIZE
$sz.cy = [int]$env:VC_THUMB_SIZE
$hbm = [IntPtr]::Zero
$hr = $factory.GetImage($sz, 0x0, [ref]$hbm)
if ($hr -ne 0 -or $hbm -eq [IntPtr]::Zero) { throw ("ShellImageFactory HRESULT " + $hr) }
try {
  $bmp = [System.Drawing.Image]::FromHbitmap($hbm)
  try { $bmp.Save($env:VC_THUMB_OUT, [System.Drawing.Imaging.ImageFormat]::Png) } finally { $bmp.Dispose() }
} finally {
  [VcShellThumb]::DeleteObject($hbm) | Out-Null
}
Write-Output 'SHELL_THUMB_OK'
`;
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      {
        windowsHide: true,
        timeout: 25000,
        env: {
          ...process.env,
          VC_THUMB_SRC: sourcePath,
          VC_THUMB_OUT: outputPngPath,
          VC_THUMB_SIZE: String(sizePx),
        },
      },
      (err, _stdout, stderr) => {
        if (err || !fs.existsSync(outputPngPath)) {
          resolve({
            ok: false,
            reason: String(stderr || err?.message || 'Shell thumbnail failed').trim().slice(0, 180),
          });
          return;
        }
        resolve({ ok: true, path: outputPngPath });
      }
    );
  });
}

const RASTER_THUMB_EXTENSIONS = new Set(['.tif', '.tiff', '.png', '.jpg', '.jpeg', '.webp', '.bmp']);

async function scanArtQueueRootAsync(dirPath) {
  const cleanDir = String(dirPath || '').trim();
  if (!cleanDir) return [];
  try {
    const entries = await fs.promises.readdir(cleanDir, { withFileTypes: true });
    const items = [];
    let processed = 0;
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!isPrintDesignFile(entry.name)) continue;
      const fullPath = path.join(cleanDir, entry.name);
      try {
        const stat = await fs.promises.stat(fullPath);
        if (!stat.isFile()) continue;
        items.push({
          fileName: entry.name,
          fullPath,
          ext: path.extname(entry.name).toLowerCase(),
          sizeBytes: Number(stat.size || 0),
          mtimeMs: Number(stat.mtimeMs || 0),
          birthtimeMs: Number(stat.birthtimeMs || stat.ctimeMs || stat.mtimeMs || 0),
        });
      } catch {
        // File might be mid-delete or locked
      }
      processed += 1;
      if (processed % 8 === 0) await yieldEventLoop();
    }
    return items;
  } catch {
    return [];
  }
}

async function scanPrintedSubfoldersAsync(dirPath, { maxAgeDays = 7, maxItems = 160, nowMs = Date.now() } = {}) {
  const cleanDir = String(dirPath || '').trim();
  if (!cleanDir) return [];
  const cutoffMs = nowMs - Math.max(1, Number(maxAgeDays) || 7) * 86400000;
  const collected = [];

  const collectFilesInDir = async (folderPath, relLabel) => {
    let entries;
    try {
      entries = await fs.promises.readdir(folderPath, { withFileTypes: true });
    } catch {
      return [];
    }
    const subdirs = [];
    let processed = 0;
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(folderPath, entry.name);
      if (entry.isDirectory()) {
        const subUpper = entry.name.toUpperCase();
        if (!subUpper.includes('MUESTRA') && subUpper !== 'ARCHIVOS VARIOS') {
          subdirs.push({ name: entry.name, fullPath, relLabel: relLabel ? path.join(relLabel, entry.name) : entry.name });
        }
        continue;
      }
      if (!entry.isFile() || !isPrintDesignFile(entry.name)) continue;
      try {
        const stat = await fs.promises.stat(fullPath);
        if (!stat.isFile() || stat.size <= 0) continue;
        const mtimeMs = Number(stat.mtimeMs || 0);
        if (mtimeMs < cutoffMs) continue;
        collected.push({
          fileName: entry.name,
          fullPath,
          printedFolder: relLabel,
          ext: path.extname(entry.name).toLowerCase(),
          sizeBytes: Number(stat.size || 0),
          mtimeMs,
          birthtimeMs: Number(stat.birthtimeMs || stat.ctimeMs || mtimeMs || 0),
        });
      } catch {
        // Skip locked files
      }
      processed += 1;
      if (processed % 8 === 0) await yieldEventLoop();
    }
    return subdirs;
  };

  try {
    const topEntries = await fs.promises.readdir(cleanDir, { withFileTypes: true });
    for (const entry of topEntries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      const upper = entry.name.toUpperCase();
      if (upper.includes('MUESTRA') || upper === 'ARCHIVOS VARIOS') continue;
      const subPath = path.join(cleanDir, entry.name);
      try {
        const stat = await fs.promises.stat(subPath);
        if (stat.mtimeMs < cutoffMs - 2 * 86400000) continue;
      } catch {
        continue;
      }
      const nested = await collectFilesInDir(subPath, entry.name);
      for (const n of nested) {
        await collectFilesInDir(n.fullPath, n.relLabel);
      }
      await yieldEventLoop();
    }
  } catch {
    return [];
  }

  collected.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return collected.slice(0, maxItems);
}

/**
 * Scans ONLY top-level files in `dirPath` (pending arts awaiting print).
 */
function scanArtQueueRoot(dirPath) {
  const cleanDir = String(dirPath || '').trim();
  if (!cleanDir) return [];
  try {
    if (!fs.existsSync(cleanDir)) return [];
    const entries = fs.readdirSync(cleanDir, { withFileTypes: true });
    const items = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!isPrintDesignFile(entry.name)) continue;
      const fullPath = path.join(cleanDir, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) continue;
        items.push({
          fileName: entry.name,
          fullPath,
          ext: path.extname(entry.name).toLowerCase(),
          sizeBytes: Number(stat.size || 0),
          mtimeMs: Number(stat.mtimeMs || 0),
          birthtimeMs: Number(stat.birthtimeMs || stat.ctimeMs || stat.mtimeMs || 0),
        });
      } catch {
        // File might be mid-delete or locked
      }
    }
    return items;
  } catch {
    return [];
  }
}

/**
 * Scans recent subfolders (depth 1 and 2, e.g. `09 MIERCOLES`, `DICIEMBRE\08 MARTES`)
 * modified within the last `maxAgeDays` (default 7) to populate Weekly Printed History.
 */
function scanPrintedSubfolders(dirPath, { maxAgeDays = 7, maxItems = 160, nowMs = Date.now() } = {}) {
  const cleanDir = String(dirPath || '').trim();
  if (!cleanDir) return [];
  const cutoffMs = nowMs - Math.max(1, Number(maxAgeDays) || 7) * 86400000;
  const collected = [];

  const collectFilesInDir = (folderPath, relLabel) => {
    let entries;
    try {
      entries = fs.readdirSync(folderPath, { withFileTypes: true });
    } catch {
      return [];
    }
    const subdirs = [];
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(folderPath, entry.name);
      if (entry.isDirectory()) {
        const subUpper = entry.name.toUpperCase();
        if (!subUpper.includes('MUESTRA') && subUpper !== 'ARCHIVOS VARIOS') {
          subdirs.push({ name: entry.name, fullPath, relLabel: relLabel ? path.join(relLabel, entry.name) : entry.name });
        }
        continue;
      }
      if (!entry.isFile() || !isPrintDesignFile(entry.name)) continue;
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile() || stat.size <= 0) continue;
        const mtimeMs = Number(stat.mtimeMs || 0);
        if (mtimeMs < cutoffMs) continue;
        collected.push({
          fileName: entry.name,
          fullPath,
          printedFolder: relLabel,
          ext: path.extname(entry.name).toLowerCase(),
          sizeBytes: Number(stat.size || 0),
          mtimeMs,
          birthtimeMs: Number(stat.birthtimeMs || stat.ctimeMs || mtimeMs || 0),
        });
      } catch {
        // Skip locked files
      }
    }
    return subdirs;
  };

  try {
    if (!fs.existsSync(cleanDir)) return [];
    const topEntries = fs.readdirSync(cleanDir, { withFileTypes: true });
    for (const entry of topEntries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      const upper = entry.name.toUpperCase();
      if (upper.includes('MUESTRA') || upper === 'ARCHIVOS VARIOS') continue;
      const subPath = path.join(cleanDir, entry.name);
      try {
        const stat = fs.statSync(subPath);
        if (stat.mtimeMs < cutoffMs - 2 * 86400000) continue;
      } catch {
        continue;
      }
      const nested = collectFilesInDir(subPath, entry.name);
      for (const n of nested) {
        collectFilesInDir(n.fullPath, n.relLabel);
      }
    }
  } catch {
    return [];
  }

  collected.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return collected.slice(0, maxItems);
}

/**
 * Ensures large files copied over SMB are completely written before processing.
 */
class ArtStabilityTracker {
  constructor(stableMs = 3500, largeStableMs = 6000) {
    this.stableMs = Math.max(500, Number(stableMs) || 3500);
    this.largeStableMs = Math.max(this.stableMs, Number(largeStableMs) || 6000);
    this.seen = new Map();
  }

  observe(items = [], now = Date.now()) {
    const activeNames = new Set();
    const stableItems = [];

    for (const item of items) {
      const key = item.fileName;
      activeNames.add(key);
      const sig = `${item.sizeBytes}|${Math.round(item.mtimeMs)}`;
      const prev = this.seen.get(key);
      if (!prev || prev.sig !== sig) {
        this.seen.set(key, { sig, firstStableAt: now });
        continue;
      }
      const requiredMs = Number(item.sizeBytes || 0) >= 100 * 1024 * 1024 ? this.largeStableMs : this.stableMs;
      if (now - prev.firstStableAt >= requiredMs && item.sizeBytes > 0) {
        if (!item.fullPath || isFileReadableNow(item.fullPath)) {
          stableItems.push(item);
        }
      }
    }

    for (const key of this.seen.keys()) {
      if (!activeNames.has(key)) {
        this.seen.delete(key);
      }
    }

    return stableItems;
  }

  clear() {
    this.seen.clear();
  }
}

function computeArtFileKey(fileName, sizeBytes, mtimeMs) {
  return crypto
    .createHash('sha1')
    .update(`${String(fileName || '').toLowerCase()}|${Number(sizeBytes || 0)}|${Math.round(Number(mtimeMs || 0))}`)
    .digest('hex')
    .slice(0, 20);
}

/**
 * Removes cached thumbnail folders older than `retentionDays` (default 7),
 * while migrating any thumbnail whose `fileKey` is still pending (`keepFileKeys`)
 * into `keepDateKey` so unprinted arts NEVER lose their local thumbnail.
 */
function purgeOldDailyCache(
  cacheRootDir,
  keepDateKey = getLocalQueueDateKey(),
  { retentionDays = 1, keepFileKeys = new Set() } = {}
) {
  const result = { removedDirs: [], preservedThumbs: 0, errors: [] };
  if (!cacheRootDir) return result;
  const keepSet = keepFileKeys instanceof Set ? keepFileKeys : new Set(keepFileKeys || []);
  const retentionMs = Math.max(1, Number(retentionDays) || 7) * 86400000;
  const keepDateMs = Date.parse(`${keepDateKey}T12:00:00Z`) || Date.now();
  try {
    if (!fs.existsSync(cacheRootDir)) return result;
    const entries = fs.readdirSync(cacheRootDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name === keepDateKey) continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(entry.name)) {
        const dirDateMs = Date.parse(`${entry.name}T12:00:00Z`);
        if (Number.isFinite(dirDateMs) && keepDateMs - dirDateMs < retentionMs) {
          continue;
        }
      }
      const target = path.join(cacheRootDir, entry.name);
      try {
        if (keepSet.size > 0) {
          const destDir = path.join(cacheRootDir, keepDateKey);
          fs.mkdirSync(destDir, { recursive: true });
          const files = fs.readdirSync(target, { withFileTypes: true });
          for (const f of files) {
            if (!f.isFile()) continue;
            const stem = path.basename(f.name, path.extname(f.name));
            if (keepSet.has(stem)) {
              const destFile = path.join(destDir, f.name);
              if (!fs.existsSync(destFile)) {
                fs.copyFileSync(path.join(target, f.name), destFile);
                result.preservedThumbs += 1;
              }
            }
          }
        }
        fs.rmSync(target, { recursive: true, force: true });
        result.removedDirs.push(entry.name);
      } catch (err) {
        result.errors.push(`${entry.name}: ${err.message}`);
      }
    }
  } catch (err) {
    result.errors.push(err.message);
  }
  return result;
}

function findLocalThumbFile(cacheRootDir, fileKey, preferredDateKey = getLocalQueueDateKey()) {
  if (!cacheRootDir || !fileKey) return null;
  const exts = [
    ['.webp', 'image/webp'],
    ['.jpg', 'image/jpeg'],
    ['.png', 'image/png'],
  ];
  const checkDir = (dirPath) => {
    for (const [ext, mime] of exts) {
      const candidate = path.join(dirPath, `${fileKey}${ext}`);
      if (fs.existsSync(candidate)) {
        return { path: candidate, contentType: mime };
      }
    }
    return null;
  };
  const preferredDir = path.join(cacheRootDir, preferredDateKey);
  const hit = checkDir(preferredDir);
  if (hit) return hit;

  try {
    if (!fs.existsSync(cacheRootDir)) return null;
    const dirs = fs.readdirSync(cacheRootDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== preferredDateKey)
      .map((d) => d.name)
      .sort()
      .reverse();
    for (const d of dirs.slice(0, 10)) {
      const olderHit = checkDir(path.join(cacheRootDir, d));
      if (olderHit) return olderHit;
    }
  } catch {
    // Ignore read error
  }
  return null;
}

function readWindowsFileOwner(filePath) {
  if (process.platform !== 'win32' || !filePath) return Promise.resolve('');
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `try { (Get-Acl -LiteralPath '${String(filePath).replace(/'/g, "''")}').Owner } catch { '' }`,
      ],
      { windowsHide: true, timeout: 4000, encoding: 'utf8' },
      (err, stdout) => {
        if (err) {
          resolve('');
          return;
        }
        resolve(String(stdout || '').trim());
      }
    );
  });
}

async function generateWebpThumbnail(
  sourcePath,
  outputWebpPath,
  { maxWidth = 380, quality = 64, enableShellFallback = true } = {}
) {
  const ext = path.extname(String(sourcePath || '')).toLowerCase();
  const isRaster = RASTER_THUMB_EXTENSIONS.has(ext);
  const sharp = getSharp();

  fs.mkdirSync(path.dirname(outputWebpPath), { recursive: true });
  const errors = [];
  let small8BimCandidate = null;

  // Motor 1: Embedded Photoshop 8BIM JPEG preview (<50ms)
  if (ext === '.tif' || ext === '.tiff' || ext === '.psd') {
    const embeddedBuf = await extractEmbeddedPreviewBufferAsync(sourcePath);
    if (embeddedBuf && embeddedBuf.length > 0) {
      if (sharp) {
        try {
          const meta = await sharp(embeddedBuf, { failOn: 'none' }).metadata();
          const maxDim = Math.max(Number(meta?.width || 0), Number(meta?.height || 0));
          if (maxDim >= 120) {
            const info = await sharp(embeddedBuf, { failOn: 'none' })
              .rotate()
              .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
              .toColorspace('srgb')
              .webp({ quality, effort: 3 })
              .toFile(outputWebpPath);
            return {
              ok: true,
              engine: 'embedded-8bim',
              contentType: 'image/webp',
              path: outputWebpPath,
              sizeBytes: Number(info?.size || 0),
              width: Number(info?.width || 0),
              height: Number(info?.height || 0),
            };
          }
          small8BimCandidate = embeddedBuf;
        } catch (err1) {
          errors.push(`8BIM: ${err1?.message || 'error'}`);
        }
      } else {
        small8BimCandidate = embeddedBuf;
      }
    }
  }

  // Motor 2A & 2B: sharp via Electron utilityProcess (non-blocking) with in-process fallback
  if (isRaster && getElectronUtilityProcess()) {
    for (const flat of [false, true]) {
      const utilRes = await tryGenerateSharpViaUtilityProcess({
        sourcePath,
        outputWebpPath,
        maxWidth,
        quality,
        flat,
      });
      if (utilRes && utilRes.ok && utilRes.path) {
        return utilRes;
      }
      if (utilRes && utilRes.error && utilRes.error !== 'sharp_unavailable') {
        errors.push(`utility-${flat ? 'flat' : 'sharp'}: ${utilRes.error}`);
      }
    }
  }

  // Motor 2A & 2B: sharp direct decode (when sharp native addon is available)
  if (sharp && isRaster) {
    try {
      const info = await sharp(sourcePath, {
        page: 0,
        limitInputPixels: false,
        unlimited: true,
        sequentialRead: false,
        failOn: 'none',
      })
        .rotate()
        .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
        .toColorspace('srgb')
        .webp({ quality, effort: 3 })
        .toFile(outputWebpPath);

      return {
        ok: true,
        engine: 'sharp-random',
        contentType: 'image/webp',
        path: outputWebpPath,
        sizeBytes: Number(info?.size || 0),
        width: Number(info?.width || 0),
        height: Number(info?.height || 0),
      };
    } catch (err2a) {
      errors.push(`sharp: ${err2a?.message || 'error'}`);
    }

    try {
      const info = await sharp(sourcePath, {
        page: 0,
        limitInputPixels: false,
        unlimited: true,
        sequentialRead: false,
        failOn: 'none',
      })
        .removeAlpha()
        .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
        .toColorspace('srgb')
        .webp({ quality, effort: 2 })
        .toFile(outputWebpPath);

      return {
        ok: true,
        engine: 'sharp-flat',
        contentType: 'image/webp',
        path: outputWebpPath,
        sizeBytes: Number(info?.size || 0),
        width: Number(info?.width || 0),
        height: Number(info?.height || 0),
      };
    } catch (err2b) {
      errors.push(`flat: ${err2b?.message || 'error'}`);
    }
  }

  // Motor 3: Windows native IShellItemImageFactory fallback (also rescues PDF/PSD/AI/CDR if previewer installed)
  if (enableShellFallback && process.platform === 'win32') {
    const tempPng = outputWebpPath.replace(/\.webp$/i, '.png');
    try {
      const shellRes = await extractWindowsShellThumbnail(sourcePath, tempPng, maxWidth);
      if (shellRes.ok && fs.existsSync(tempPng)) {
        if (sharp) {
          const info = await sharp(tempPng, { failOn: 'none' })
            .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
            .toColorspace('srgb')
            .webp({ quality, effort: 3 })
            .toFile(outputWebpPath);
          try { fs.unlinkSync(tempPng); } catch {}
          return {
            ok: true,
            engine: 'windows-shell',
            contentType: 'image/webp',
            path: outputWebpPath,
            sizeBytes: Number(info?.size || 0),
            width: Number(info?.width || 0),
            height: Number(info?.height || 0),
          };
        }
        const stat = fs.statSync(tempPng);
        return {
          ok: true,
          engine: 'windows-shell-png',
          contentType: 'image/png',
          path: tempPng,
          sizeBytes: Number(stat.size || 0),
          width: maxWidth,
          height: maxWidth,
        };
      }
      if (shellRes.reason) errors.push(`shell: ${shellRes.reason}`);
    } catch (err3) {
      errors.push(`shell: ${err3?.message || 'error'}`);
    }
  }

  // Motor 4: Electron nativeImage fallback (guaranteed built-in on Windows without sharp)
  const nativeImg = getElectronNativeImage();
  if (nativeImg && (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.bmp')) {
    try {
      let img = nativeImg.createFromPath(sourcePath);
      if (img && !img.isEmpty()) {
        const size = img.getSize();
        if (size.width > maxWidth || size.height > maxWidth) {
          img = img.resize(size.width >= size.height ? { width: maxWidth } : { height: maxWidth });
        }
        const jpgBuf = img.toJPEG(80);
        const outJpg = outputWebpPath.replace(/\.webp$/i, '.jpg');
        fs.writeFileSync(outJpg, jpgBuf);
        return {
          ok: true,
          engine: 'electron-native-jpg',
          contentType: 'image/jpeg',
          path: outJpg,
          sizeBytes: jpgBuf.length,
          width: img.getSize().width,
          height: img.getSize().height,
        };
      }
    } catch (err4) {
      errors.push(`nativeImage: ${err4?.message || 'error'}`);
    }
  }

  // Motor 5: Rescue small embedded 8BIM JPEG if all full-res decoders failed or sharp is absent
  if (small8BimCandidate && small8BimCandidate.length > 0) {
    if (sharp) {
      try {
        const info = await sharp(small8BimCandidate, { failOn: 'none' })
          .rotate()
          .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
          .toColorspace('srgb')
          .webp({ quality, effort: 3 })
          .toFile(outputWebpPath);
        return {
          ok: true,
          engine: 'embedded-8bim-rescue',
          contentType: 'image/webp',
          path: outputWebpPath,
          sizeBytes: Number(info?.size || 0),
          width: Number(info?.width || 0),
          height: Number(info?.height || 0),
        };
      } catch {
        // Fall through to raw JPEG save
      }
    }
    const outJpg = outputWebpPath.replace(/\.webp$/i, '.jpg');
    fs.writeFileSync(outJpg, small8BimCandidate);
    return {
      ok: true,
      engine: 'raw-8bim-jpg',
      contentType: 'image/jpeg',
      path: outJpg,
      sizeBytes: small8BimCandidate.length,
      width: 0,
      height: 0,
    };
  }

  if (!isRaster) {
    return { ok: false, skipped: true, reason: `Formato ${ext || 'desconocido'} sin vista previa directa.` };
  }

  return {
    ok: false,
    skipped: false,
    reason: errors.join(' | ').slice(0, 220) || 'Error generando miniatura WebP.',
  };
}

function autoDetectArtQueueDir(activeMappings = [], smbMounts = []) {
  const candidates = [];
  const seen = new Set();
  const pushCandidate = (dir) => {
    const clean = String(dir || '').trim();
    if (!clean) return;
    const norm = clean.toLowerCase();
    if (seen.has(norm)) return;
    seen.add(norm);
    candidates.push(clean);
  };

  // Prioritize known healthy active mappings and explicit mounts FIRST so stale WinFsp/FUSE letters (e.g. U:/V:) never stall fs.existsSync
  for (const m of Array.isArray(activeMappings) ? activeMappings : []) {
    if (m?.letter && /^[A-Z]:$/i.test(String(m.letter).trim())) {
      const ltr = String(m.letter).trim().toUpperCase();
      pushCandidate(`${ltr}\\New Artes Finales`);
      pushCandidate(`${ltr}\\`);
    }
    if (m?.uncPath) {
      const unc = String(m.uncPath).replace(/\\+$/, '');
      pushCandidate(`${unc}\\New Artes Finales`);
      pushCandidate(unc);
    }
  }
  for (const m of Array.isArray(smbMounts) ? smbMounts : []) {
    if (m?.letter && /^[A-Z]:$/i.test(String(m.letter).trim())) {
      const ltr = String(m.letter).trim().toUpperCase();
      pushCandidate(`${ltr}\\New Artes Finales`);
      pushCandidate(`${ltr}\\`);
    }
    if (m?.uncPath) {
      const unc = String(m.uncPath).replace(/\\+$/, '');
      pushCandidate(`${unc}\\New Artes Finales`);
      pushCandidate(unc);
    }
  }
  if (!Array.isArray(activeMappings) || activeMappings.length === 0) {
    for (const preferredLetter of ['W:', 'Z:', 'Y:', 'X:']) {
      pushCandidate(`${preferredLetter}\\New Artes Finales`);
      pushCandidate(`${preferredLetter}\\`);
    }
  }

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        if (/new artes finales/i.test(candidate)) {
          return { found: true, dirPath: candidate };
        }
        const letterPrefix = candidate.slice(0, 2).toUpperCase();
        const mappedMatch = [...(Array.isArray(activeMappings) ? activeMappings : []), ...(Array.isArray(smbMounts) ? smbMounts : [])]
          .some((m) => String(m?.letter || '').toUpperCase() === letterPrefix && /new artes finales/i.test(String(m?.uncPath || m?.shareName || m?.name || '')));
        if (mappedMatch) {
          return { found: true, dirPath: candidate };
        }
      }
    } catch {
      // Skip inaccessible candidate
    }
  }
  return { found: false, dirPath: '' };
}

const WINDOWS_RESERVED_FILENAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const WINDOWS_FORBIDDEN_FILE_CHARS = /[<>:"/\\|?*\x00-\x1f]/;

/**
 * Validates and normalizes a user-requested filename for an art file,
 * preserving the original extension if omitted and blocking unsafe characters.
 */
function sanitizeArtRenameTarget(currentFileName, requestedName) {
  const currentClean = String(currentFileName || '').trim();
  const currentExt = path.extname(currentClean);
  let nextRaw = String(requestedName || '').trim();
  if (!nextRaw) {
    return { ok: false, message: 'Escribe un nombre nuevo para el archivo.' };
  }
  if (nextRaw.includes('..') || nextRaw.includes('/') || nextRaw.includes('\\')) {
    return { ok: false, message: 'El nombre no puede incluir rutas ni "..".' };
  }
  if (WINDOWS_FORBIDDEN_FILE_CHARS.test(nextRaw)) {
    return { ok: false, message: 'El nombre contiene caracteres no permitidos en Windows (< > : " / \\ | ? *).' };
  }
  nextRaw = nextRaw.replace(/[. ]+$/, '').trim();
  if (!nextRaw) {
    return { ok: false, message: 'Escribe un nombre válido.' };
  }

  let finalName = nextRaw;
  if (currentExt) {
    const extLower = currentExt.toLowerCase();
    if (!finalName.toLowerCase().endsWith(extLower)) {
      finalName = `${finalName}${currentExt}`;
    }
  }
  const stem = (currentExt ? finalName.slice(0, finalName.length - currentExt.length) : finalName)
    .replace(/[. ]+$/, '')
    .trim();
  if (!stem) {
    return { ok: false, message: 'El nombre base no puede quedar vacío.' };
  }
  if (finalName.length > 220) {
    return { ok: false, message: 'El nombre es demasiado largo (máximo 220 caracteres).' };
  }
  if (WINDOWS_RESERVED_FILENAMES.test(stem)) {
    return { ok: false, message: `"${stem}" es un nombre reservado del sistema Windows.` };
  }
  return { ok: true, fileName: `${stem}${currentExt}`, stem, ext: currentExt };
}

/**
 * Safely resolves an art file inside `dirPath` (root or `printedFolder`),
 * preventing directory traversal outside the configured queue directory.
 */
function resolveArtFilePath(dirPath, fileName, printedFolder = '') {
  const baseStr = String(dirPath || '').trim();
  if (!baseStr) {
    return { ok: false, message: 'No hay carpeta de Artes Finales configurada.' };
  }
  const cleanFile = String(fileName || '').trim();
  if (!cleanFile || cleanFile.includes('..') || cleanFile.includes('/') || cleanFile.includes('\\') || path.basename(cleanFile) !== cleanFile) {
    return { ok: false, message: 'Nombre de archivo no válido.' };
  }
  const cleanFolder = String(printedFolder || '').trim().replace(/^[/\\]+|[/\\]+$/g, '');
  if (cleanFolder && (cleanFolder.includes('..') || path.isAbsolute(cleanFolder))) {
    return { ok: false, message: 'Subcarpeta no válida.' };
  }
  const resolvedBase = path.resolve(baseStr);
  const targetPath = cleanFolder
    ? path.resolve(resolvedBase, cleanFolder, cleanFile)
    : path.resolve(resolvedBase, cleanFile);
  const rel = path.relative(resolvedBase, targetPath);
  if (!rel || rel === '.' || rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, message: 'Ruta fuera de la carpeta de Artes Finales.' };
  }
  return {
    ok: true,
    resolvedBase,
    targetPath,
    targetDir: path.dirname(targetPath),
    fileName: cleanFile,
    printedFolder: cleanFolder,
  };
}

function createArtQueueService({
  getConfig,
  getSupabaseClient,
  getDeviceIds,
  getSystemMetrics,
  isPrinterBusy,
  cacheRootDir,
  appendLog = () => {},
  onQueueUpdated = () => {},
  onArtNotifications = () => {},
  onArtMarkedPrinted = () => {},
}) {
  const FOREGROUND_POLL_MS = 30000;
  const BACKGROUND_POLL_MS = 60000;
  const ROLE_MAPPINGS_TTL_MS = 300000;
  const tracker = new ArtStabilityTracker(3500, 6000);
  const localItemsByKey = new Map();
  const signedUrlCache = new Map();
  const localThumbDataCache = new Map();
  const seenNotifIds = new Set();
  const linkedOrderKeys = new Set();
  const missingRootScanCount = new Map();
  const localMissingRootCount = new Map();
  let lastPurgedDate = '';
  let lastRemotePurgeDate = '';
  let lastRoleMappingsRefreshAt = 0;
  let lastSubfolderScanAt = 0;
  let lastEmittedQueueSig = '';
  let cachedPrintedSubfolderItems = [];
  let pollTimer = null;
  let isBackgroundMode = false;
  let workerBusy = false;
  let scanBusy = false;
  let pcRoleMappings = [];
  let activeWorkersInfo = [];
  let recentNotifications = [];
  let lastSyncError = '';
  let lastSnapshotSaveAt = 0;
  let lastSyncedAt = '';
  let lastDirReadable = false;
  let remoteRefreshBusy = false;
  let persistedDailySummaries = {};
  const downloadingThumbKeys = new Set();
  const persistedSnapshotPath = cacheRootDir ? path.join(cacheRootDir, 'art-queue-snapshot.json') : '';
  const persistedSummariesPath = cacheRootDir ? path.join(cacheRootDir, 'art-summaries.json') : '';

  function hydratePersistedSnapshot() {
    if (!persistedSnapshotPath) return;
    try {
      if (persistedSummariesPath && fs.existsSync(persistedSummariesPath)) {
        const sumRaw = fs.readFileSync(persistedSummariesPath, 'utf8');
        const sumParsed = JSON.parse(sumRaw);
        if (sumParsed && typeof sumParsed.summaries === 'object' && sumParsed.summaries !== null) {
          persistedDailySummaries = { ...sumParsed.summaries };
        }
      }
    } catch {
      // Non-fatal summaries hydrate failure
    }
    try {
      if (!fs.existsSync(persistedSnapshotPath)) return;
      const raw = fs.readFileSync(persistedSnapshotPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed?.savedAt && typeof parsed.savedAt === 'string') {
        lastSyncedAt = parsed.savedAt;
      }
      const rows = Array.isArray(parsed?.items) ? parsed.items : [];
      const cutoff60dMs = Date.now() - 60 * 86400000;
      for (const item of rows) {
        if (!item || !item.fileKey) continue;
        if (item.status === 'printed') {
          const pMs = Date.parse(item.printedAt || item.mtimeAt || item.detectedAt || '');
          if (Number.isFinite(pMs) && pMs < cutoff60dMs) continue;
        }
        const hit = item.localThumbPath && fs.existsSync(item.localThumbPath)
          ? { path: item.localThumbPath }
          : findLocalThumbFile(cacheRootDir, item.fileKey, item.queueDate || getLocalQueueDateKey());
        localItemsByKey.set(item.fileKey, {
          ...item,
          thumbDataUrl: '',
          localThumbPath: hit?.path || '',
        });
      }
    } catch {
      // Non-fatal snapshot hydrate failure
    }
  }

  function persistSnapshotToDisk(items = [], { force = false } = {}) {
    if (!persistedSnapshotPath || (!force && (!Array.isArray(items) || !items.length))) return;
    const now = Date.now();
    if (!force && now - lastSnapshotSaveAt < 15000) return;
    lastSnapshotSaveAt = now;
    try {
      fs.mkdirSync(path.dirname(persistedSnapshotPath), { recursive: true });
      // Merge incoming items into existing vault so transient empty lists never erase history
      const mergedMap = new Map();
      for (const [k, existing] of localItemsByKey.entries()) {
        if (k && existing) mergedMap.set(k, existing);
      }
      for (const it of Array.isArray(items) ? items : []) {
        if (!it || !it.fileKey) continue;
        const prev = mergedMap.get(it.fileKey) || {};
        mergedMap.set(it.fileKey, { ...prev, ...it });
      }
      const mergedList = Array.from(mergedMap.values()).sort((a, b) => {
        const aPending = a.status !== 'printed' && a.status !== 'archived' ? 0 : 1;
        const bPending = b.status !== 'printed' && b.status !== 'archived' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        const aMs = Date.parse(a.printedAt || a.detectedAt || a.mtimeAt || '') || 0;
        const bMs = Date.parse(b.printedAt || b.detectedAt || b.mtimeAt || '') || 0;
        return bMs - aMs;
      });
      const slimItems = mergedList.slice(0, 600).map((it) => {
        const copy = { ...it };
        delete copy.thumbDataUrl;
        delete copy.thumbUrl;
        return copy;
      });
      const savedAt = new Date().toISOString();
      lastSyncedAt = savedAt;
      const tmpPath = `${persistedSnapshotPath}.tmp`;
      fs.writeFileSync(
        tmpPath,
        JSON.stringify({ version: 2, savedAt, items: slimItems }),
        'utf8'
      );
      fs.renameSync(tmpPath, persistedSnapshotPath);

      persistedDailySummaries = buildDailySummaries(mergedList, persistedDailySummaries);
      if (persistedSummariesPath) {
        const sumTmp = `${persistedSummariesPath}.tmp`;
        fs.writeFileSync(
          sumTmp,
          JSON.stringify({ version: 1, savedAt, summaries: persistedDailySummaries }),
          'utf8'
        );
        fs.renameSync(sumTmp, persistedSummariesPath);
      }
    } catch {
      // Non-fatal snapshot write failure
    }
  }

  async function cacheRemoteThumbsLocally(items = []) {
    if (!cacheRootDir || typeof fetch !== 'function') return;
    const candidates = (Array.isArray(items) ? items : [])
      .filter((it) => it && it.fileKey && it.thumbUrl && !it.localThumbPath && !downloadingThumbKeys.has(it.fileKey))
      .sort((a, b) => {
        const aPending = a.status !== 'printed' && a.status !== 'archived' ? 0 : 1;
        const bPending = b.status !== 'printed' && b.status !== 'archived' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        const aMs = Date.parse(a.printedAt || a.detectedAt || a.mtimeAt || '') || 0;
        const bMs = Date.parse(b.printedAt || b.detectedAt || b.mtimeAt || '') || 0;
        return bMs - aMs;
      });
    let count = 0;
    for (const item of candidates) {
      if (count >= 24) break;
      const dateKey = item.queueDate || getLocalQueueDateKey();
      const targetDir = path.join(cacheRootDir, dateKey);
      const ext = path.extname(String(item.thumbPath || '')).toLowerCase() || '.webp';
      const outPath = path.join(targetDir, `${item.fileKey}${ext}`);
      if (fs.existsSync(outPath)) {
        const existingLocal = localItemsByKey.get(item.fileKey);
        if (existingLocal && !existingLocal.localThumbPath) {
          existingLocal.localThumbPath = outPath;
        }
        continue;
      }
      count += 1;
      downloadingThumbKeys.add(item.fileKey);
      try {
        const resp = await fetch(item.thumbUrl);
        if (!resp.ok) continue;
        const arrBuf = await resp.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        if (buf.length < 32) continue;
        await fs.promises.mkdir(targetDir, { recursive: true });
        await fs.promises.writeFile(outPath, buf);
        const existingLocal = localItemsByKey.get(item.fileKey);
        if (existingLocal) {
          existingLocal.localThumbPath = outPath;
        }
      } catch {
        // Non-fatal background cache fetch
      } finally {
        downloadingThumbKeys.delete(item.fileKey);
      }
    }
  }

  hydratePersistedSnapshot();

  async function readLocalThumbDataUrl(thumbPath, contentType = 'image/webp') {
    if (!thumbPath) return '';
    const cached = localThumbDataCache.get(thumbPath);
    if (cached) return cached;
    try {
      const buf = await fs.promises.readFile(thumbPath);
      const dataUrl = `data:${contentType};base64,${buf.toString('base64')}`;
      if (localThumbDataCache.size >= 220) {
        const oldestKey = localThumbDataCache.keys().next().value;
        if (oldestKey) localThumbDataCache.delete(oldestKey);
      }
      localThumbDataCache.set(thumbPath, dataUrl);
      return dataUrl;
    } catch {
      return '';
    }
  }

  function computeQueueSignature(snap) {
    if (!snap) return '';
    const items = Array.isArray(snap.items) ? snap.items : [];
    const notifs = Array.isArray(snap.notifications) ? snap.notifications : [];
    const itemsSig = items
      .slice(0, 180)
      .map((i) => `${i.id || i.fileKey}:${i.status}:${i.kanbanColumn || ''}:${i.scheduledStartAt || ''}:${i.thumbPath || ''}:${i.printedFolder || ''}:${i.updatedAt || i.detectedAt || ''}`)
      .join('|');
    const notifSig = notifs
      .slice(0, 20)
      .map((n) => `${n.id}:${n.read_at ? '1' : '0'}`)
      .join(',');
    return `${snap.dirPath || ''}|${snap.lastSyncError || ''}|${items.length}|${notifSig}|${itemsSig}`;
  }

  function ensureTodayCacheDir() {
    const todayKey = getLocalQueueDateKey();
    if (lastPurgedDate !== todayKey) {
      const cfg = getConfig?.() || {};
      const retentionDays = Math.max(7, Math.min(180, Math.round(Number(cfg.artCacheRetentionDays) || 30)));
      const maxMb = Math.max(20, Math.min(500, Math.round(Number(cfg.artCacheMaxMb) || 80)));
      const pendingKeys = new Set(
        Array.from(localItemsByKey.values())
          .filter((item) => item.status !== 'printed' && item.status !== 'archived')
          .map((item) => item.fileKey)
      );
      purgeOldDailyCache(cacheRootDir, todayKey, { retentionDays, keepFileKeys: pendingKeys });
      enforceThumbCacheBudget(cacheRootDir, { maxBytes: maxMb * 1024 * 1024, keepFileKeys: pendingKeys });
      signedUrlCache.clear();
      lastPurgedDate = todayKey;
    }
    const dir = path.join(cacheRootDir, todayKey);
    fs.mkdirSync(dir, { recursive: true });
    return { todayKey, dir };
  }

  async function refreshPcRoleMappings({ force = false } = {}) {
    const now = Date.now();
    if (!force && pcRoleMappings.length && now - lastRoleMappingsRefreshAt < ROLE_MAPPINGS_TTL_MS) {
      return pcRoleMappings;
    }
    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return pcRoleMappings;
    try {
      const { data, error } = await sb
        .from('fleet_pc_roles_map')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('branch_id', branchId)
        .eq('active', true);
      if (!error && Array.isArray(data)) {
        pcRoleMappings = data;
        lastRoleMappingsRefreshAt = now;
      }
    } catch {
      // Keep cached mappings
    }
    return pcRoleMappings;
  }

  async function purgeRemoteIfNeeded(todayKey, { force = false } = {}) {
    if (!force && lastRemotePurgeDate === todayKey) return;
    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return;
    try {
      const { data, error } = await sb.rpc('purge_expired_art_queue', {
        p_organization_id: organizationId,
        p_branch_id: branchId,
        p_keep_date: todayKey,
        p_retention_days: 60,
      });
      if (!error) {
        lastRemotePurgeDate = todayKey;
      }
      if (!error && Array.isArray(data?.deleted_thumb_paths) && data.deleted_thumb_paths.length) {
        await sb.storage.from('art-queue-thumbs').remove(data.deleted_thumb_paths);
        appendLog('info', `Cola de Artes: depurados ${data.deleted_count} impresos antiguos (>60 días) y sus miniaturas.`);
      }
    } catch {
      // Non-fatal cleanup
    }
  }

  async function createItemRecordAsync(file, opts) {
    const parsed = parseArtFilename(file.fileName);
    const tiffMeta = (await withSmbTimeout(readTiffHeaderMetaAsync(file.fullPath), 4000, null)) || {};
    const origin = resolveOriginTags({
      parsed,
      sourceHostname: opts.hostname,
      sourceOwner: opts.owner,
      pcRoleMappings: opts.combinedMappings,
      fallbackDesigner: opts.fallbackDesigner,
      fallbackAdvisor: opts.fallbackAdvisor,
    });
    const fileDateKey = getLocalQueueDateKey(new Date(file.mtimeMs || Date.now()));
    const fileKey = computeArtFileKey(file.fileName, file.sizeBytes, file.mtimeMs);
    const detectedAtIso = new Date(file.birthtimeMs || file.mtimeMs || Date.now()).toISOString();
    const preflightWarnings = evaluateArtPreflight(parsed, tiffMeta, file.sizeBytes);

    return {
      fileKey,
      queueDate: fileDateKey,
      shareKey: opts.shareKey,
      fileName: file.fileName,
      fullPath: file.fullPath,
      ext: file.ext,
      sizeBytes: file.sizeBytes,
      mtimeAt: new Date(file.mtimeMs || Date.now()).toISOString(),
      detectedAt: detectedAtIso,
      orderCode: parsed.orderCode || '',
      saleId: null,
      customerName: '',
      customerPhone: '',
      paymentStatus: '',
      saleTotal: null,
      salePaid: null,
      saleBalance: null,
      preflightWarnings,
      materialCode: parsed.materialCode,
      materialLabel: parsed.materialLabel,
      jobTitle: parsed.jobTitle,
      widthCm: parsed.widthCm ?? tiffMeta.realWidthCm ?? null,
      heightCm: parsed.heightCm ?? tiffMeta.realHeightCm ?? null,
      copies: parsed.copies,
      totalSqm: parsed.totalSqm,
      advisorName: origin.advisorName,
      designerName: origin.designerName,
      sourceHostname: opts.hostname,
      sourceOwner: opts.owner,
      tags: origin.tags,
      isUrgent: Boolean(parsed.isUrgent),
      deliveryTimeText: parsed.deliveryTimeText || '',
      finishTags: Array.isArray(parsed.finishTags) ? parsed.finishTags : [],
      printedAt: opts.printedAt || null,
      printedFolder: opts.printedFolder || '',
      tiffMeta,
      status: opts.status || 'pending',
      localThumbPath: '',
      thumbPath: '',
      thumbDataUrl: '',
      thumbUrl: '',
      workerHostname: '',
    };
  }

  function createItemRecord(file, {
    shareKey,
    hostname,
    owner,
    combinedMappings,
    fallbackDesigner,
    fallbackAdvisor,
    status = 'pending',
    printedAt = null,
    printedFolder = '',
  }) {
    const parsed = parseArtFilename(file.fileName);
    const tiffMeta = readTiffHeaderMeta(file.fullPath) || {};
    const origin = resolveOriginTags({
      parsed,
      sourceHostname: hostname,
      sourceOwner: owner,
      pcRoleMappings: combinedMappings,
      fallbackDesigner,
      fallbackAdvisor,
    });
    const fileDateKey = getLocalQueueDateKey(new Date(file.mtimeMs || Date.now()));
    const fileKey = computeArtFileKey(file.fileName, file.sizeBytes, file.mtimeMs);
    const detectedAtIso = new Date(file.birthtimeMs || file.mtimeMs || Date.now()).toISOString();
    const preflightWarnings = evaluateArtPreflight(parsed, tiffMeta, file.sizeBytes);

    return {
      fileKey,
      queueDate: fileDateKey,
      shareKey,
      fileName: file.fileName,
      fullPath: file.fullPath,
      ext: file.ext,
      sizeBytes: file.sizeBytes,
      mtimeAt: new Date(file.mtimeMs || Date.now()).toISOString(),
      detectedAt: detectedAtIso,
      orderCode: parsed.orderCode || '',
      saleId: null,
      customerName: '',
      customerPhone: '',
      paymentStatus: '',
      saleTotal: null,
      salePaid: null,
      saleBalance: null,
      preflightWarnings,
      materialCode: parsed.materialCode,
      materialLabel: parsed.materialLabel,
      jobTitle: parsed.jobTitle,
      widthCm: parsed.widthCm ?? tiffMeta.realWidthCm ?? null,
      heightCm: parsed.heightCm ?? tiffMeta.realHeightCm ?? null,
      copies: parsed.copies,
      totalSqm: parsed.totalSqm,
      advisorName: origin.advisorName,
      designerName: origin.designerName,
      sourceHostname: hostname,
      sourceOwner: owner,
      tags: origin.tags,
      isUrgent: Boolean(parsed.isUrgent),
      deliveryTimeText: parsed.deliveryTimeText || '',
      finishTags: Array.isArray(parsed.finishTags) ? parsed.finishTags : [],
      printedAt,
      printedFolder,
      tiffMeta,
      status,
      localThumbPath: '',
      thumbPath: '',
      thumbDataUrl: '',
      thumbUrl: '',
      workerHostname: '',
    };
  }

  async function buildLocalSnapshot(dirPath, { forceSubfolderScan = false } = {}) {
    const cfg = getConfig?.() || {};
    const { todayKey } = ensureTodayCacheDir();
    let dirReadable = false;
    if (dirPath) {
      try {
        const st = await withSmbTimeout(fs.promises.stat(dirPath), 4000, null);
        dirReadable = Boolean(st && st.isDirectory());
      } catch {
        dirReadable = false;
      }
    }
    const scannedRaw = dirReadable
      ? await withSmbTimeout(scanArtQueueRootAsync(dirPath), 12000, null)
      : null;
    if (dirReadable && scannedRaw === null) {
      dirReadable = false;
    }
    const rawFiles = Array.isArray(scannedRaw) ? scannedRaw : [];
    const rawKeys = new Set(
      rawFiles.map((f) => computeArtFileKey(f.fileName, f.sizeBytes, f.mtimeMs))
    );
    const rawNamesLower = new Set(
      rawFiles.map((f) => String(f.fileName || '').trim().toLowerCase()).filter(Boolean)
    );
    const stableFiles = tracker.observe(rawFiles);
    const shareKey = path.basename(String(dirPath || 'default')).toLowerCase() || 'default';
    const hostname = cfg.deviceName || os.hostname();
    const combinedMappings = [
      ...(Array.isArray(cfg.artQueuePcMappings) ? cfg.artQueuePcMappings : []),
      ...(Array.isArray(pcRoleMappings) ? pcRoleMappings : []),
    ];

    const nowMs = Date.now();
    if (dirReadable && (forceSubfolderScan || nowMs - lastSubfolderScanAt >= 120000)) {
      cachedPrintedSubfolderItems =
        (await withSmbTimeout(
          scanPrintedSubfoldersAsync(dirPath, { maxAgeDays: 14, maxItems: 250, nowMs }),
          12000,
          cachedPrintedSubfolderItems
        )) || [];
      lastSubfolderScanAt = nowMs;
    }

    const presentPendingKeys = new Set();
    for (const file of stableFiles) {
      const fileKey = computeArtFileKey(file.fileName, file.sizeBytes, file.mtimeMs);
      presentPendingKeys.add(fileKey);
      localMissingRootCount.delete(fileKey);

      const existingLocal = localItemsByKey.get(fileKey);
      if (existingLocal && existingLocal.status === 'printed' && existingLocal.printedFolder === 'Impreso / Movido de raíz') {
        existingLocal.status = 'pending';
        existingLocal.printedAt = null;
        existingLocal.printedFolder = '';
        existingLocal.fullPath = file.fullPath;
      } else if (!existingLocal) {
        const owner = await readWindowsFileOwner(file.fullPath);
        const rec = await createItemRecordAsync(file, {
          shareKey,
          hostname,
          owner,
          combinedMappings,
          fallbackDesigner: cfg.artQueueDesignerName || '',
          fallbackAdvisor: cfg.artQueueDefaultAdvisor || '',
          status: 'pending',
        });
        const cachedThumb = findLocalThumbFile(cacheRootDir, fileKey, todayKey);
        if (cachedThumb) {
          rec.localThumbPath = cachedThumb.path;
        }
        localItemsByKey.set(fileKey, rec);
      }
    }

    // Track recently printed files from weekly subfolders
    const printedRecords = [];
    for (const pf of cachedPrintedSubfolderItems) {
      const fileKey = computeArtFileKey(pf.fileName, pf.sizeBytes, pf.mtimeMs);
      if (presentPendingKeys.has(fileKey)) continue;
      const existing = localItemsByKey.get(fileKey);
      const printedAtIso = new Date(pf.mtimeMs || nowMs).toISOString();
      if (existing) {
        existing.status = 'printed';
        existing.printedAt = existing.printedAt || printedAtIso;
        existing.printedFolder = pf.printedFolder || existing.printedFolder;
        existing.fullPath = pf.fullPath;
        printedRecords.push(existing);
      } else {
        const rec = await createItemRecordAsync(pf, {
          shareKey,
          hostname,
          owner: '',
          combinedMappings,
          fallbackDesigner: cfg.artQueueDesignerName || '',
          fallbackAdvisor: cfg.artQueueDefaultAdvisor || '',
          status: 'printed',
          printedAt: printedAtIso,
          printedFolder: pf.printedFolder || '',
        });
        const cachedThumb = findLocalThumbFile(cacheRootDir, fileKey, todayKey);
        if (cachedThumb) {
          rec.localThumbPath = cachedThumb.path;
        }
        localItemsByKey.set(fileKey, rec);
        printedRecords.push(rec);
      }
    }

    // Any local item truly absent from root across >=3 readable scans (or moved into printed subfolder) -> mark as printed locally
    // Drop Guard: if we had pending items and root suddenly returns 0 files with no subfolder matches, ignore transient SMB drop.
    let previousPendingCount = 0;
    let matchedSubfolderCount = 0;
    for (const [, existing] of localItemsByKey.entries()) {
      if (existing.status === 'printed' || existing.status === 'archived') continue;
      previousPendingCount += 1;
      const inSub = cachedPrintedSubfolderItems.some(
        (pf) => pf.fileName.toLowerCase() === String(existing.fileName || '').toLowerCase()
      );
      if (inSub) matchedSubfolderCount += 1;
    }
    const suspiciousEmptyScan = isSuspiciousEmptyRootScan({
      previousPendingCount,
      rawFilesCount: rawFiles.length,
      matchedSubfolderCount,
    });
    lastDirReadable = dirReadable && !suspiciousEmptyScan;

    if (dirReadable && !suspiciousEmptyScan) {
      for (const [, existing] of localItemsByKey.entries()) {
        if (existing.status === 'printed' || existing.status === 'archived') continue;
        const stillInRaw = rawKeys.has(existing.fileKey) || rawNamesLower.has(String(existing.fileName || '').trim().toLowerCase());
        if (presentPendingKeys.has(existing.fileKey) || stillInRaw) {
          localMissingRootCount.delete(existing.fileKey);
          continue;
        }
        const matchSub = cachedPrintedSubfolderItems.find(
          (pf) => pf.fileName.toLowerCase() === String(existing.fileName || '').toLowerCase()
        );
        if (matchSub) {
          localMissingRootCount.delete(existing.fileKey);
          existing.status = 'printed';
          existing.printedAt = existing.printedAt || new Date(matchSub.mtimeMs).toISOString();
          existing.printedFolder = matchSub.printedFolder || existing.printedFolder || 'Movido de raíz';
          continue;
        }
        const misses = (localMissingRootCount.get(existing.fileKey) || 0) + 1;
        localMissingRootCount.set(existing.fileKey, misses);
        if (misses >= 3) {
          localMissingRootCount.delete(existing.fileKey);
          existing.status = 'printed';
          existing.printedAt = existing.printedAt || new Date().toISOString();
          existing.printedFolder = existing.printedFolder || 'Impreso / Movido de raíz';
        }
      }
    } else if (suspiciousEmptyScan) {
      appendLog('warn', `Cola de Artes: lectura vacía momentánea protegida (${previousPendingCount} pendientes conservados).`);
    }

    return {
      items: Array.from(localItemsByKey.values()).filter((i) => i.status !== 'printed' && i.status !== 'archived'),
      printedItems: printedRecords,
      printedSubfolderItems: cachedPrintedSubfolderItems,
      rawKeys,
      rawNamesLower,
      shareKey,
      dirReadable,
      suspiciousEmptyScan,
      todayKey,
    };
  }

  async function safeNotifyEvent(sb, artId, eventType) {
    if (!sb || !artId) return;
    try {
      await sb.rpc('notify_art_queue_event', {
        p_art_queue_id: artId,
        p_event_type: eventType,
      });
    } catch {
      // Non-fatal notification dispatch
    }
  }

  async function syncDiscoveredToSupabase({
    items = [],
    printedItems = [],
    printedSubfolderItems = [],
    rawKeys = new Set(),
    rawNamesLower = new Set(),
    shareKey = 'default',
    dirReadable = false,
    suspiciousEmptyScan = false,
  } = {}) {
    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return;

    const toRow = (item, initialStatus = 'pending') => ({
      organization_id: organizationId,
      branch_id: branchId,
      queue_date: item.queueDate,
      share_key: item.shareKey,
      file_key: item.fileKey,
      file_name: item.fileName,
      file_ext: item.ext,
      file_size_bytes: item.sizeBytes,
      file_mtime_at: item.mtimeAt,
      detected_at: item.detectedAt,
      material_code: item.materialCode || '',
      material_label: item.materialLabel || '',
      job_title: item.jobTitle || item.fileName,
      width_cm: item.widthCm,
      height_cm: item.heightCm,
      copies: item.copies || 1,
      total_sqm: item.totalSqm,
      advisor_name: item.advisorName || '',
      designer_name: item.designerName || '',
      source_hostname: item.sourceHostname || '',
      source_owner: item.sourceOwner || '',
      tags: item.tags || [],
      order_code: item.orderCode || '',
      preflight_warnings: item.preflightWarnings || [],
      is_urgent: Boolean(item.isUrgent),
      delivery_time_text: item.deliveryTimeText || '',
      finish_tags: item.finishTags || [],
      printed_at: item.printedAt || null,
      printed_folder: item.printedFolder || '',
      status: initialStatus,
      tiff_meta: item.tiffMeta || {},
      updated_at: new Date().toISOString(),
    });

    if (items.length) {
      const { error } = await sb
        .from('fleet_art_queue')
        .upsert(items.map((i) => toRow(i, 'pending')), {
          onConflict: 'organization_id,branch_id,queue_date,file_key',
          ignoreDuplicates: true,
        });
      if (error) {
        lastSyncError = error.message || 'No se pudo sincronizar cola de artes.';
      } else {
        lastSyncError = '';
      }

      // Enlazar códigos de compra POS y órdenes de trabajo multi-área (Diseño -> Impresión)
      const codesToLink = items.filter((i) => i.orderCode);
      if (codesToLink.length) {
        try {
          const { data: unlinkedRows } = await sb
            .from('fleet_art_queue')
            .select('id, order_code, file_name')
            .eq('organization_id', organizationId)
            .eq('branch_id', branchId)
            .neq('order_code', '')
            .is('sale_id', null)
            .limit(20);
          for (const ur of unlinkedRows || []) {
            try {
              await sb.rpc('sync_art_queue_pos_link', { p_art_queue_id: ur.id });
            } catch {
              // Ignore link errors per row
            }
          }
          for (const item of codesToLink) {
            const linkKey = `${String(item.orderCode).toUpperCase()}|${String(item.fileName || '')}`;
            if (linkedOrderKeys.has(linkKey)) continue;
            linkedOrderKeys.add(linkKey);
            if (linkedOrderKeys.size > 400) {
              const firstKey = linkedOrderKeys.values().next().value;
              if (firstKey) linkedOrderKeys.delete(firstKey);
            }
            try {
              await sb.rpc('link_art_queue_to_production_job', {
                p_organization_id: organizationId,
                p_branch_id: branchId,
                p_order_code: item.orderCode,
                p_file_name: item.fileName,
                p_art_queue_id: item.id || null,
              });
            } catch {
              // Non-fatal until migration is active
            }
          }
        } catch {
          // Non-fatal POS link sweep
        }
      }
    }

    if (printedItems.length) {
      try {
        const chunkSize = 100;
        for (let i = 0; i < printedItems.length; i += chunkSize) {
          const chunk = printedItems.slice(i, i + chunkSize).map((it) => toRow(it, 'printed'));
          const { error: printedUpsertErr } = await sb
            .from('fleet_art_queue')
            .upsert(chunk, {
              onConflict: 'organization_id,branch_id,queue_date,file_key',
              ignoreDuplicates: true,
            });
          if (printedUpsertErr) {
            appendLog('warn', `Historial impresos Cola de Artes: ${printedUpsertErr.message}`);
          }
        }
      } catch (err) {
        appendLog('warn', `Historial impresos Cola de Artes: ${err?.message || err}`);
      }
    }

    // Auto-curación: si un archivo sigue físicamente en raíz pero estaba marcado "Impreso / Movido de raíz", devolverlo a pending
    if (dirReadable && (rawKeys.size || rawNamesLower.size)) {
      try {
        const cutoffIso = new Date(Date.now() - 7 * 86400000).toISOString();
        const { data: falsePrintedRows } = await sb
          .from('fleet_art_queue')
          .select('id, file_key, file_name')
          .eq('organization_id', organizationId)
          .eq('branch_id', branchId)
          .eq('share_key', shareKey)
          .eq('status', 'printed')
          .eq('printed_folder', 'Impreso / Movido de raíz')
          .gte('updated_at', cutoffIso)
          .limit(120);

        const toRestoreIds = (falsePrintedRows || [])
          .filter((r) => rawKeys.has(r.file_key) || rawNamesLower.has(String(r.file_name || '').trim().toLowerCase()))
          .map((r) => r.id);

        if (toRestoreIds.length) {
          const restoreIso = new Date().toISOString();
          await sb
            .from('fleet_art_queue')
            .update({
              status: 'pending',
              printed_at: null,
              printed_folder: '',
              updated_at: restoreIso,
            })
            .in('id', toRestoreIds);
          appendLog('info', `Cola de Artes: restaurados ${toRestoreIds.length} artes aún presentes en raíz.`);
        }
      } catch {
        // Non-fatal auto-healing
      }
    }

    // Detect unprinted items that left the root -> mark printed only after 3 consecutive missing scans (or subfolder match) + notify
    if (dirReadable && !suspiciousEmptyScan) {
      try {
        const { data: existingPending } = await sb
          .from('fleet_art_queue')
          .select('id, file_key, file_name, is_urgent, detected_at, urgency_notified_at, printed_notified_at')
          .eq('organization_id', organizationId)
          .eq('branch_id', branchId)
          .eq('share_key', shareKey)
          .in('status', ['pending', 'processing', 'ready', 'failed']);

        const nowIso = new Date().toISOString();
        const nowMs = Date.now();
        for (const row of existingPending || []) {
          const decision = evaluatePendingRootPresence({
            row,
            rawKeys,
            rawNamesLower,
            printedSubfolderItems,
            missingRootScanCount,
            threshold: 3,
            nowIso,
          });
          if (decision.action === 'mark_printed') {
            await sb
              .from('fleet_art_queue')
              .update({
                status: 'printed',
                printed_at: decision.printedAt,
                printed_folder: decision.printedFolder,
                updated_at: nowIso,
              })
              .eq('id', row.id);

            try {
              await onArtMarkedPrinted({
                id: row.id,
                fileKey: row.file_key,
                fileName: row.file_name,
                materialCode: row.material_code,
                totalSqm: row.total_sqm !== null ? Number(row.total_sqm) : null,
                widthCm: row.width_cm !== null ? Number(row.width_cm) : null,
                heightCm: row.height_cm !== null ? Number(row.height_cm) : null,
                copies: Number(row.copies || 1),
                tiffMeta: row.tiff_meta || {},
              });
            } catch {
              // Non-fatal stock ledger deduction
            }

            if (!row.printed_notified_at) {
              await safeNotifyEvent(sb, row.id, 'art_printed');
            }
          } else if (decision.stillPresent && !row.urgency_notified_at) {
            if (row.is_urgent) {
              await safeNotifyEvent(sb, row.id, 'art_urgent');
            } else {
              const detectedMs = Date.parse(String(row.detected_at || ''));
              if (Number.isFinite(detectedMs) && nowMs - detectedMs >= 4 * 3600 * 1000) {
                await safeNotifyEvent(sb, row.id, 'art_overdue');
              }
            }
          }
        }
      } catch {
        // Non-fatal archive/notification sync
      }
    }
  }

  async function processLocalFallbackThumbnails(items = []) {
    const { dir } = ensureTodayCacheDir();
    for (const item of items) {
      if (item.status === 'ready' && item.localThumbPath && fs.existsSync(item.localThumbPath)) continue;
      const existing = findLocalThumbFile(cacheRootDir, item.fileKey, item.queueDate);
      if (existing) {
        item.localThumbPath = existing.path;
        item.status = 'ready';
        if (!item.tiffMeta?.inkEstimate) {
          const inkEst = await estimateCmykInkFromImageFile(existing.path, {
            totalSqm: item.totalSqm,
            materialCode: item.materialCode,
            sharpInstance: getSharp(),
          }).catch(() => null);
          if (inkEst) {
            item.tiffMeta = { ...(item.tiffMeta || {}), inkEstimate: inkEst };
          }
        }
        continue;
      }
      const outPath = path.join(dir, `${item.fileKey}.webp`);
      const res = await generateWebpThumbnail(item.fullPath, outPath);
      if (res.ok) {
        item.localThumbPath = res.path;
        item.status = 'ready';
        item.workerHostname = item.sourceHostname;
        const inkEst = await estimateCmykInkFromImageFile(res.path, {
          totalSqm: item.totalSqm,
          materialCode: item.materialCode,
          sharpInstance: getSharp(),
        }).catch(() => null);
        if (inkEst) {
          item.tiffMeta = { ...(item.tiffMeta || {}), inkEstimate: inkEst };
        }
      } else if (res.skipped) {
        item.status = 'ready';
      } else {
        item.status = 'failed';
        item.lastError = res.reason || 'Error leyendo archivo';
      }
    }
  }

  async function uploadThumbWithFallback(sb, storagePath, filePath, contentType) {
    const fileBuffer = await fs.promises.readFile(filePath);
    const { error: upErr } = await sb.storage
      .from('art-queue-thumbs')
      .upload(storagePath, fileBuffer, { contentType, upsert: true });

    if (!upErr) return { ok: true, sizeBytes: fileBuffer.length };

    // Retry once by removing first then inserting (avoids potential UPDATE RLS conflict during upsert)
    try {
      await sb.storage.from('art-queue-thumbs').remove([storagePath]);
    } catch {
      // Ignore pre-remove errors
    }
    const { error: retryErr } = await sb.storage
      .from('art-queue-thumbs')
      .upload(storagePath, fileBuffer, { contentType, upsert: false });

    if (!retryErr) return { ok: true, sizeBytes: fileBuffer.length };
    return { ok: false, error: retryErr.message || upErr.message || 'Storage upload failed' };
  }

  async function claimAndProcessDistributedJob() {
    if (workerBusy) return false;
    const cfg = getConfig?.() || {};
    if (cfg.artQueueWorkerEnabled === false) return false;
    if (!cfg.artQueueDirPath || !(await pathExistsAsync(cfg.artQueueDirPath))) return false;

    const sb = getSupabaseClient?.();
    const { organizationId, branchId, deviceId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return false;

    const metrics = getSystemMetrics?.() || {};
    const profile = resolveWorkerProfile(cfg.artQueueWorkerProfile);
    const sharp = getSharp();
    if (sharp && typeof sharp.concurrency === 'function') {
      try {
        sharp.concurrency(profile.sharpConcurrency);
      } catch {
        // non-fatal
      }
    }
    const cpuPct = Number(metrics.cpuPercent || 0);
    const ramPct = Number(metrics.ramPercent || 0);
    if (cpuPct >= profile.maxCpuPercent) return false;
    if (ramPct >= profile.maxRamPercent) return false;
    if (isPrinterBusy?.() && cpuPct >= Math.min(45, profile.maxCpuPercent - 10)) return false;

    workerBusy = true;
    try {
      const shareKey = path.basename(String(cfg.artQueueDirPath)).toLowerCase() || 'default';
      const hostname = cfg.deviceName || os.hostname();
      const { data: claimedRows, error: claimErr } = await sb.rpc('claim_next_art_queue_job', {
        p_organization_id: organizationId,
        p_branch_id: branchId,
        p_device_id: deviceId || null,
        p_hostname: hostname,
        p_share_key: shareKey,
        p_max_concurrent_per_share: profile.maxConcurrentPerShare,
        p_lease_seconds: 180,
      });
      if (claimErr || !Array.isArray(claimedRows) || !claimedRows.length) return false;

      const job = claimedRows[0];
      if (job.thumb_path) {
        await sb
          .from('fleet_art_queue')
          .update({
            status: job.printed_at ? 'printed' : 'ready',
            last_error: '',
            processed_at: job.processed_at || new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', job.id);
        return true;
      }
      let sourcePath = path.join(cfg.artQueueDirPath, job.file_name);
      if (!(await pathExistsAsync(sourcePath)) && job.printed_folder) {
        const subCandidate = path.join(cfg.artQueueDirPath, job.printed_folder, job.file_name);
        if (await pathExistsAsync(subCandidate)) sourcePath = subCandidate;
      }
      if (!(await pathExistsAsync(sourcePath))) {
        await sb
          .from('fleet_art_queue')
          .update({
            status: job.printed_at ? 'printed' : 'archived',
            last_error: 'Archivo movido o archivado antes de procesar.',
            updated_at: new Date().toISOString(),
          })
          .eq('id', job.id);
        return true;
      }

      const { todayKey, dir } = ensureTodayCacheDir();
      const targetQueueDate = job.queue_date || todayKey;
      const outWebp = path.join(dir, `${job.file_key}.webp`);
      const thumbRes = await generateWebpThumbnail(sourcePath, outWebp);

      let uploadedPath = null;
      let thumbBytes = null;
      let uploadErrorMsg = '';
      let computedInkEstimate = null;
      if (thumbRes.ok && thumbRes.path && (await pathExistsAsync(thumbRes.path))) {
        computedInkEstimate = await estimateCmykInkFromImageFile(thumbRes.path, {
          totalSqm: job.total_sqm,
          materialCode: job.material_code,
          sharpInstance: sharp,
        }).catch(() => null);
        const localMatch = localItemsByKey.get(job.file_key);
        if (localMatch) {
          localMatch.localThumbPath = thumbRes.path;
          if (computedInkEstimate) {
            localMatch.tiffMeta = { ...(localMatch.tiffMeta || {}), inkEstimate: computedInkEstimate };
          }
        }
        const uploadExt = path.extname(thumbRes.path).toLowerCase() || '.webp';
        const contentType = thumbRes.contentType || (uploadExt === '.png' ? 'image/png' : uploadExt === '.jpg' ? 'image/jpeg' : 'image/webp');
        const storagePath = `${organizationId}/${branchId}/${targetQueueDate}/${job.file_key}${uploadExt}`;
        const upRes = await uploadThumbWithFallback(sb, storagePath, thumbRes.path, contentType);
        if (upRes.ok) {
          uploadedPath = storagePath;
          thumbBytes = upRes.sizeBytes;
        } else {
          uploadErrorMsg = upRes.error;
          appendLog('warn', `Subida miniatura ${job.file_name}: ${uploadErrorMsg}`);
        }
      }

      const attemptsSoFar = Number(job.attempts || 1);
      const extLower = path.extname(job.file_name || '').toLowerCase();
      const isRaster = RASTER_THUMB_EXTENSIONS.has(extLower);
      const thumbReady = Boolean(uploadedPath) || (!isRaster && thumbRes.skipped);
      const shouldRetryLater = !thumbReady && attemptsSoFar < 4;

      let finalStatus;
      if (job.printed_at) {
        finalStatus = 'printed';
      } else if (thumbReady) {
        finalStatus = 'ready';
      } else {
        finalStatus = shouldRetryLater ? 'pending' : 'failed';
      }

      const errorText = thumbReady
        ? ''
        : String(uploadErrorMsg || thumbRes.reason || 'Error generando miniatura').slice(0, 220);

      const nextTiffMeta = computedInkEstimate
        ? { ...(job.tiff_meta && typeof job.tiff_meta === 'object' ? job.tiff_meta : {}), inkEstimate: computedInkEstimate }
        : undefined;

      await sb
        .from('fleet_art_queue')
        .update({
          status: finalStatus,
          thumb_path: uploadedPath || job.thumb_path || null,
          thumb_size_bytes: thumbBytes,
          ...(nextTiffMeta ? { tiff_meta: nextTiffMeta } : {}),
          lease_expires_at: shouldRetryLater ? null : job.lease_expires_at,
          last_error: errorText,
          processed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
      return true;
    } catch (err) {
      appendLog('warn', `Worker Cola de Artes: ${err?.message || err}`);
      return false;
    } finally {
      workerBusy = false;
    }
  }

  async function refreshNotifications() {
    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return recentNotifications;
    try {
      const { data, error } = await sb
        .from('fleet_art_notifications')
        .select('id, art_queue_id, recipient_user_id, notification_type, advisor_name, title, message, metadata, created_at, read_at')
        .eq('organization_id', organizationId)
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false })
        .limit(40);
      if (!error && Array.isArray(data)) {
        const fresh = data.filter((n) => !n.read_at && !seenNotifIds.has(n.id));
        for (const n of data) seenNotifIds.add(n.id);
        recentNotifications = data;
        if (fresh.length) {
          onArtNotifications(fresh);
        }
      }
    } catch {
      // Non-fatal notifications query
    }
    return recentNotifications;
  }

  async function fetchRemoteQueueItems() {
    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return null;

    const cutoff60dIso = new Date(Date.now() - 60 * 86400000).toISOString();
    const { data, error } = await sb
      .from('fleet_art_queue')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('branch_id', branchId)
      .or(`status.in.(pending,processing,ready,failed),and(status.eq.printed,printed_at.gte.${cutoff60dIso})`)
      .order('is_urgent', { ascending: false })
      .order('detected_at', { ascending: false })
      .limit(600);

    if (error || !Array.isArray(data)) return null;

    const todayKey = getLocalQueueDateKey();
    const workersMap = new Map();

    // Batch-sign missing thumbnail URLs instead of 300 sequential network roundtrips
    const uncachedPaths = [];
    const seenUncached = new Set();
    const nowMs = Date.now();
    for (const row of data) {
      if (!row?.thumb_path) continue;
      const cached = signedUrlCache.get(row.thumb_path);
      if (cached && cached.expiresAt > nowMs + 30000) continue;
      if (seenUncached.has(row.thumb_path)) continue;
      seenUncached.add(row.thumb_path);
      uncachedPaths.push(row.thumb_path);
    }

    if (uncachedPaths.length > 0 && typeof sb.storage?.from === 'function') {
      const storageBucket = sb.storage.from('art-queue-thumbs');
      const chunkPromises = [];
      for (let i = 0; i < uncachedPaths.length; i += 100) {
        const chunk = uncachedPaths.slice(i, i + 100);
        chunkPromises.push(
          Promise.resolve(
            typeof storageBucket.createSignedUrls === 'function'
              ? storageBucket.createSignedUrls(chunk, 3600)
              : { data: null }
          )
            .then(({ data: signedList }) => {
              if (!Array.isArray(signedList)) return;
              for (const entry of signedList) {
                if (entry?.path && entry?.signedUrl) {
                  signedUrlCache.set(entry.path, {
                    url: entry.signedUrl,
                    expiresAt: Date.now() + 3600000,
                  });
                }
              }
            })
            .catch(() => {})
        );
      }
      await Promise.all(chunkPromises);
    }

    const out = [];
    for (const row of data) {
      if (row.worker_hostname) {
        const prev = workersMap.get(row.worker_hostname) || { hostname: row.worker_hostname, processedCount: 0, busy: false };
        if (row.status === 'ready' || row.status === 'printed') prev.processedCount += 1;
        if (row.status === 'processing') prev.busy = true;
        workersMap.set(row.worker_hostname, prev);
      }

      const thumbUrl = row.thumb_path ? (signedUrlCache.get(row.thumb_path)?.url || '') : '';
      const localMatch = localItemsByKey.get(row.file_key);
      // Local-First thumbnails: read local WebP immediately so expired signed URLs never flicker
      let thumbDataUrl = '';
      let localThumbHit = null;
      if (localMatch?.localThumbPath && fs.existsSync(localMatch.localThumbPath)) {
        localThumbHit = { path: localMatch.localThumbPath, contentType: 'image/webp' };
      } else {
        localThumbHit = findLocalThumbFile(cacheRootDir, row.file_key, row.queue_date || todayKey);
      }
      if (localThumbHit?.path) {
        thumbDataUrl = await readLocalThumbDataUrl(localThumbHit.path, localThumbHit.contentType);
      }

      const aging = computeArtAging(row.detected_at, row.status, Boolean(row.is_urgent));

      out.push({
        id: row.id,
        fileKey: row.file_key,
        queueDate: row.queue_date,
        shareKey: row.share_key,
        fileName: row.file_name,
        fullPath: localMatch?.fullPath || '',
        ext: row.file_ext,
        sizeBytes: Number(row.file_size_bytes || 0),
        mtimeAt: row.file_mtime_at,
        detectedAt: row.detected_at,
        printedAt: row.printed_at || null,
        printedFolder: row.printed_folder || '',
        materialCode: row.material_code,
        materialLabel: row.material_label,
        jobTitle: row.job_title,
        widthCm: row.width_cm !== null ? Number(row.width_cm) : null,
        heightCm: row.height_cm !== null ? Number(row.height_cm) : null,
        copies: Number(row.copies || 1),
        totalSqm: row.total_sqm !== null ? Number(row.total_sqm) : null,
        advisorName: row.advisor_name,
        designerName: row.designer_name,
        sourceHostname: row.source_hostname,
        sourceOwner: row.source_owner,
        tags: Array.isArray(row.tags) ? row.tags : [],
        orderCode: row.order_code || '',
        saleId: row.sale_id || null,
        customerName: row.customer_name || '',
        customerPhone: row.customer_phone || '',
        paymentStatus: row.payment_status || '',
        saleTotal: row.sale_total !== null && row.sale_total !== undefined ? Number(row.sale_total) : null,
        salePaid: row.sale_paid !== null && row.sale_paid !== undefined ? Number(row.sale_paid) : null,
        saleBalance: row.sale_balance !== null && row.sale_balance !== undefined ? Number(row.sale_balance) : null,
        preflightWarnings: Array.isArray(row.preflight_warnings) ? row.preflight_warnings : [],
        isUrgent: Boolean(row.is_urgent),
        deliveryTimeText: row.delivery_time_text || '',
        finishTags: Array.isArray(row.finish_tags) ? row.finish_tags : [],
        waitingMinutes: aging.waitingMinutes,
        waitingLabel: aging.waitingLabel,
        agingLevel: aging.agingLevel,
        tiffMeta: row.tiff_meta || {},
        kanbanColumn: row.kanban_column || '',
        scheduledStartAt: row.scheduled_start_at || null,
        status: row.status,
        lastError: row.last_error || '',
        thumbPath: row.thumb_path || '',
        thumbUrl,
        thumbDataUrl,
        workerHostname: row.worker_hostname || '',
      });
    }

    activeWorkersInfo = Array.from(workersMap.values());
    return out;
  }

  async function getSnapshot() {
    const cfg = getConfig?.() || {};
    const { todayKey } = ensureTodayCacheDir();
    const [remoteItems, notifications] = await Promise.all([
      fetchRemoteQueueItems(),
      refreshNotifications(),
    ]);
    const cutoff60dMs = Date.now() - 60 * 86400000;
    const items =
      remoteItems !== null
        ? remoteItems
        : await Promise.all(
            Array.from(localItemsByKey.values())
              .filter((item) => {
                if (item.status !== 'printed') return item.status !== 'archived';
                const pMs = Date.parse(item.printedAt || item.mtimeAt || item.detectedAt || '');
                return !Number.isFinite(pMs) || pMs >= cutoff60dMs;
              })
              .map(async (item) => {
                let thumbDataUrl = item.thumbDataUrl || '';
                if (!thumbDataUrl) {
                  const hit = item.localThumbPath && fs.existsSync(item.localThumbPath)
                    ? { path: item.localThumbPath, contentType: 'image/webp' }
                    : findLocalThumbFile(cacheRootDir, item.fileKey, item.queueDate || todayKey);
                  if (hit?.path) {
                    thumbDataUrl = await readLocalThumbDataUrl(hit.path, hit.contentType);
                  }
                }
                const aging = computeArtAging(item.detectedAt, item.status, Boolean(item.isUrgent));
                return {
                  ...item,
                  waitingMinutes: aging.waitingMinutes,
                  waitingLabel: aging.waitingLabel,
                  agingLevel: aging.agingLevel,
                  thumbDataUrl,
                };
              })
          );

    const profile = resolveWorkerProfile(cfg.artQueueWorkerProfile);
    const metrics = getSystemMetrics?.() || {};
    const cpuPct = Number(metrics.cpuPercent || 0);
    const ramPct = Number(metrics.ramPercent || 0);
    let workerThrottleReason = '';
    if (cfg.artQueueWorkerEnabled === false) {
      workerThrottleReason = 'Pausado manualmente en esta PC';
    } else if (cpuPct >= profile.maxCpuPercent) {
      workerThrottleReason = `En pausa automática por CPU alta (${Math.round(cpuPct)}% >= ${profile.maxCpuPercent}%)`;
    } else if (ramPct >= profile.maxRamPercent) {
      workerThrottleReason = `En pausa automática por RAM alta (${Math.round(ramPct)}% >= ${profile.maxRamPercent}%)`;
    } else if (isPrinterBusy?.() && cpuPct >= Math.min(45, profile.maxCpuPercent - 10)) {
      workerThrottleReason = 'Protegiendo impresión activa en RIP';
    }

    const sourceMode = lastDirReadable
      ? 'live'
      : remoteItems !== null
        ? 'cloud-cache'
        : 'offline-vault';

    return {
      ok: true,
      todayKey,
      dirPath: cfg.artQueueDirPath || '',
      enabled: cfg.artQueueEnabled !== false,
      workerEnabled: cfg.artQueueWorkerEnabled !== false,
      workerProfile: profile.id,
      workerProfileLabel: profile.label,
      localCpuPercent: Math.round(cpuPct),
      localRamPercent: Math.round(ramPct),
      workerThrottleReason,
      designerName: cfg.artQueueDesignerName || '',
      defaultAdvisor: cfg.artQueueDefaultAdvisor || '',
      pcRoleMappings,
      activeWorkers: activeWorkersInfo,
      notifications: notifications || [],
      lastSyncError,
      sourceMode,
      lastSyncedAt,
      vaultSummaries: persistedDailySummaries,
      items,
    };
  }

  async function scanAndProcessOnce({ includePreviousDays = false, forceEmit = false } = {}) {
    if (scanBusy) return getSnapshot();
    scanBusy = true;
    try {
      const cfg = getConfig?.() || {};
      const { todayKey } = ensureTodayCacheDir();
      await refreshPcRoleMappings();
      await purgeRemoteIfNeeded(todayKey);

      if (cfg.artQueueEnabled !== false && cfg.artQueueDirPath) {
        const snapshotResult = await buildLocalSnapshot(cfg.artQueueDirPath, {
          forceSubfolderScan: Boolean(includePreviousDays),
        });
        const sb = getSupabaseClient?.();
        const { organizationId, branchId } = getDeviceIds?.() || {};
        if (sb && organizationId && branchId) {
          try {
            await syncDiscoveredToSupabase(snapshotResult);
          } catch (syncErr) {
            lastSyncError = syncErr?.message || 'Error sincronizando cola de artes.';
            appendLog('warn', `Sync Cola de Artes: ${lastSyncError}`);
          }
          for (let pass = 0; pass < 2; pass += 1) {
            const worked = await claimAndProcessDistributedJob();
            if (!worked) break;
          }
        } else {
          await processLocalFallbackThumbnails([
            ...snapshotResult.items,
            ...snapshotResult.printedItems.slice(0, 30),
          ]);
        }
      }
      const snap = await getSnapshot();
      persistSnapshotToDisk(snap.items);
      void cacheRemoteThumbsLocally(snap.items);
      const sig = computeQueueSignature(snap);
      if (forceEmit || sig !== lastEmittedQueueSig) {
        lastEmittedQueueSig = sig;
        onQueueUpdated(snap);
      }
      return snap;
    } finally {
      scanBusy = false;
    }
  }

  async function refreshRemoteOnly({ forceEmit = false } = {}) {
    if (remoteRefreshBusy) return null;
    remoteRefreshBusy = true;
    try {
      const snap = await getSnapshot();
      persistSnapshotToDisk(snap.items);
      void cacheRemoteThumbsLocally(snap.items);
      const sig = computeQueueSignature(snap);
      if (forceEmit || sig !== lastEmittedQueueSig) {
        lastEmittedQueueSig = sig;
        onQueueUpdated(snap);
      }
      return snap;
    } catch {
      return null;
    } finally {
      remoteRefreshBusy = false;
    }
  }

  function schedulePollTimer() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    const intervalMs = isBackgroundMode ? BACKGROUND_POLL_MS : FOREGROUND_POLL_MS;
    pollTimer = setInterval(() => {
      void scanAndProcessOnce();
    }, intervalMs);
  }

  function start() {
    stop();
    ensureTodayCacheDir();
    schedulePollTimer();
  }

  function stop() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function setBackgroundMode(flag) {
    const nextBg = Boolean(flag);
    if (nextBg === isBackgroundMode) return;
    isBackgroundMode = nextBg;
    if (pollTimer) {
      schedulePollTimer();
    }
  }

  async function retryJob(jobId) {
    const cleanId = String(jobId || '').trim();
    if (!cleanId) return { ok: false, message: 'ID de trabajo inválido.' };
    const sb = getSupabaseClient?.();
    if (sb) {
      const { error } = await sb
        .from('fleet_art_queue')
        .update({
          status: 'pending',
          attempts: 0,
          last_error: '',
          lease_expires_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', cleanId);
      if (error) {
        return { ok: false, message: error.message || 'No se pudo reencolar el archivo.' };
      }
    }
    for (const item of localItemsByKey.values()) {
      if (item.id === cleanId || item.fileKey === cleanId) {
        item.status = 'pending';
        item.localThumbPath = '';
      }
    }
    return scanAndProcessOnce({ includePreviousDays: true });
  }

  async function markNotificationsRead(ids = []) {
    const sb = getSupabaseClient?.();
    if (!sb) return { ok: false };
    const cleanIds = (Array.isArray(ids) ? ids : []).map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
    if (!cleanIds.length) return { ok: true, count: 0 };
    const nowIso = new Date().toISOString();
    const { error } = await sb
      .from('fleet_art_notifications')
      .update({ read_at: nowIso })
      .in('id', cleanIds);
    if (!error) {
      recentNotifications = recentNotifications.map((n) =>
        cleanIds.includes(n.id) ? { ...n, read_at: nowIso } : n
      );
    }
    return { ok: !error };
  }

  function findLocalItemEntry({ id = '', fileKey = '', fileName = '', printedFolder = '' } = {}) {
    const cleanKey = String(fileKey || '').trim();
    const cleanId = String(id || '').trim();
    const lowerName = String(fileName || '').trim().toLowerCase();
    const cleanFolder = String(printedFolder || '').trim();
    if (cleanKey && localItemsByKey.has(cleanKey)) {
      return { key: cleanKey, item: localItemsByKey.get(cleanKey) };
    }
    for (const [k, it] of localItemsByKey.entries()) {
      if (cleanId && String(it.id || '') === cleanId) {
        return { key: k, item: it };
      }
      if (
        lowerName &&
        String(it.fileName || '').toLowerCase() === lowerName &&
        String(it.printedFolder || '') === cleanFolder
      ) {
        return { key: k, item: it };
      }
    }
    return null;
  }

  async function renameArtFile({
    id = '',
    fileKey = '',
    fileName = '',
    printedFolder = '',
    newFileName = '',
  } = {}) {
    const cfg = getConfig?.() || {};
    const dirPath = String(cfg.artQueueDirPath || '').trim();
    const resolved = resolveArtFilePath(dirPath, fileName, printedFolder);
    if (!resolved.ok) return resolved;

    if (!fs.existsSync(resolved.targetPath)) {
      return { ok: false, message: `El archivo "${resolved.fileName}" ya no se encuentra en esa carpeta.` };
    }

    const sanitized = sanitizeArtRenameTarget(resolved.fileName, newFileName);
    if (!sanitized.ok) return sanitized;

    if (sanitized.fileName === resolved.fileName) {
      return { ok: false, message: 'El nombre nuevo es igual al actual.' };
    }

    const destResolved = resolveArtFilePath(dirPath, sanitized.fileName, resolved.printedFolder);
    if (!destResolved.ok) return destResolved;

    const isCaseOnlyRename = sanitized.fileName.toLowerCase() === resolved.fileName.toLowerCase();
    if (!isCaseOnlyRename && fs.existsSync(destResolved.targetPath)) {
      return { ok: false, message: `Ya existe un archivo llamado "${sanitized.fileName}" en esa carpeta.` };
    }

    try {
      await fs.promises.rename(resolved.targetPath, destResolved.targetPath);
    } catch (err) {
      return { ok: false, message: err?.message || 'No se pudo renombrar el archivo en disco.' };
    }

    let stat;
    try {
      stat = await fs.promises.stat(destResolved.targetPath);
    } catch (err) {
      return { ok: false, message: err?.message || 'El archivo fue renombrado, pero no se pudo leer su estado.' };
    }

    const { todayKey } = ensureTodayCacheDir();
    const hitEntry = findLocalItemEntry({ id, fileKey, fileName: resolved.fileName, printedFolder: resolved.printedFolder });
    const oldItem = hitEntry?.item || null;
    const oldKey = hitEntry?.key || String(fileKey || '').trim() || oldItem?.fileKey || '';
    const newFileKey = computeArtFileKey(sanitized.fileName, stat.size, stat.mtimeMs);

    const parsed = parseArtFilename(sanitized.fileName);
    const hostname = oldItem?.sourceHostname || cfg.deviceName || os.hostname();
    const owner = oldItem?.sourceOwner || '';
    const combinedMappings = [
      ...(Array.isArray(cfg.artQueuePcMappings) ? cfg.artQueuePcMappings : []),
      ...(Array.isArray(pcRoleMappings) ? pcRoleMappings : []),
    ];
    const origin = resolveOriginTags({
      parsed,
      sourceHostname: hostname,
      sourceOwner: owner,
      pcRoleMappings: combinedMappings,
      fallbackDesigner: cfg.artQueueDesignerName || oldItem?.designerName || '',
      fallbackAdvisor: cfg.artQueueDefaultAdvisor || oldItem?.advisorName || '',
    });

    const tiffMeta = oldItem?.tiffMeta || {};
    const preflightWarnings = evaluateArtPreflight(parsed, tiffMeta, stat.size);

    // Continuity: copy/rename cached WebP thumbnail under the new fileKey
    let nextLocalThumbPath = '';
    const thumbQueueDate = oldItem?.queueDate || getLocalQueueDateKey(new Date(stat.mtimeMs || Date.now()));
    const oldThumbHit =
      oldItem?.localThumbPath && fs.existsSync(oldItem.localThumbPath)
        ? { path: oldItem.localThumbPath }
        : oldKey
          ? findLocalThumbFile(cacheRootDir, oldKey, thumbQueueDate)
          : null;
    if (oldThumbHit?.path && cacheRootDir) {
      try {
        const thumbExt = path.extname(oldThumbHit.path) || '.webp';
        const targetThumbDir = path.join(cacheRootDir, thumbQueueDate || todayKey);
        await fs.promises.mkdir(targetThumbDir, { recursive: true });
        const destThumbPath = path.join(targetThumbDir, `${newFileKey}${thumbExt}`);
        if (oldThumbHit.path !== destThumbPath) {
          await fs.promises.copyFile(oldThumbHit.path, destThumbPath);
          localThumbDataCache.delete(oldThumbHit.path);
          try {
            await fs.promises.unlink(oldThumbHit.path);
          } catch {
            // Ignore cleanup failure of old thumb file
          }
        }
        nextLocalThumbPath = destThumbPath;
      } catch {
        nextLocalThumbPath = oldThumbHit.path;
      }
    }

    const updatedItem = {
      ...(oldItem || {
        queueDate: thumbQueueDate,
        shareKey: path.basename(String(dirPath || 'default')).toLowerCase() || 'default',
        detectedAt: new Date(stat.birthtimeMs || stat.mtimeMs || Date.now()).toISOString(),
        status: resolved.printedFolder ? 'printed' : 'pending',
        printedAt: resolved.printedFolder ? new Date(stat.mtimeMs || Date.now()).toISOString() : null,
        printedFolder: resolved.printedFolder || '',
        saleId: null,
        customerName: '',
        customerPhone: '',
        paymentStatus: '',
        saleTotal: null,
        salePaid: null,
        saleBalance: null,
        thumbPath: '',
        thumbUrl: '',
        workerHostname: '',
      }),
      fileKey: newFileKey,
      fileName: sanitized.fileName,
      fullPath: destResolved.targetPath,
      ext: sanitized.ext.toLowerCase(),
      sizeBytes: stat.size,
      mtimeAt: new Date(stat.mtimeMs || Date.now()).toISOString(),
      orderCode: parsed.orderCode || '',
      preflightWarnings,
      materialCode: parsed.materialCode,
      materialLabel: parsed.materialLabel,
      jobTitle: parsed.jobTitle,
      widthCm: parsed.widthCm ?? tiffMeta.realWidthCm ?? oldItem?.widthCm ?? null,
      heightCm: parsed.heightCm ?? tiffMeta.realHeightCm ?? oldItem?.heightCm ?? null,
      copies: parsed.copies,
      totalSqm: parsed.totalSqm,
      advisorName: origin.advisorName,
      designerName: origin.designerName,
      sourceHostname: hostname,
      sourceOwner: owner,
      tags: origin.tags,
      isUrgent: Boolean(parsed.isUrgent),
      deliveryTimeText: parsed.deliveryTimeText || '',
      finishTags: Array.isArray(parsed.finishTags) ? parsed.finishTags : [],
      localThumbPath: nextLocalThumbPath,
      thumbDataUrl: '',
      updatedAt: new Date().toISOString(),
    };

    // Update tracker immediately so the renamed file does not briefly vanish into "printed" on next poll
    tracker.seen.delete(resolved.fileName);
    tracker.seen.set(sanitized.fileName, {
      sig: `${stat.size}|${Math.round(stat.mtimeMs)}`,
      firstStableAt: Date.now() - 10000,
    });

    if (oldKey && oldKey !== newFileKey) {
      localItemsByKey.delete(oldKey);
    }
    localItemsByKey.set(newFileKey, updatedItem);

    if (resolved.printedFolder && Array.isArray(cachedPrintedSubfolderItems)) {
      for (const pf of cachedPrintedSubfolderItems) {
        if (
          String(pf.fileName || '').toLowerCase() === resolved.fileName.toLowerCase() &&
          String(pf.printedFolder || '') === resolved.printedFolder
        ) {
          pf.fileName = sanitized.fileName;
          pf.fullPath = destResolved.targetPath;
        }
      }
    }

    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (sb && organizationId && branchId) {
      try {
        const cleanId = String(id || oldItem?.id || '').trim();
        const updatePayload = {
          file_key: newFileKey,
          file_name: sanitized.fileName,
          file_ext: updatedItem.ext,
          file_size_bytes: stat.size,
          file_mtime_at: updatedItem.mtimeAt,
          job_title: updatedItem.jobTitle || sanitized.fileName,
          material_code: updatedItem.materialCode || '',
          material_label: updatedItem.materialLabel || '',
          width_cm: updatedItem.widthCm,
          height_cm: updatedItem.heightCm,
          copies: updatedItem.copies || 1,
          total_sqm: updatedItem.totalSqm,
          advisor_name: updatedItem.advisorName || '',
          designer_name: updatedItem.designerName || '',
          tags: updatedItem.tags || [],
          order_code: updatedItem.orderCode || '',
          preflight_warnings: updatedItem.preflightWarnings || [],
          is_urgent: Boolean(updatedItem.isUrgent),
          delivery_time_text: updatedItem.deliveryTimeText || '',
          finish_tags: updatedItem.finishTags || [],
          updated_at: updatedItem.updatedAt,
        };
        let query = sb
          .from('fleet_art_queue')
          .update(updatePayload)
          .eq('organization_id', organizationId)
          .eq('branch_id', branchId);
        if (cleanId) {
          query = query.eq('id', cleanId);
        } else if (oldKey) {
          query = query.eq('file_key', oldKey);
        } else {
          query = query.eq('file_name', resolved.fileName);
        }
        const { error: updateErr } = await query;
        if (updateErr) {
          appendLog('warn', `Renombrar Cola de Artes (Supabase): ${updateErr.message}`);
        } else if (cleanId && updatedItem.orderCode) {
          try {
            await sb.rpc('sync_art_queue_pos_link', { p_art_queue_id: cleanId });
          } catch {
            // Non-fatal POS re-link
          }
        }
      } catch (err) {
        appendLog('warn', `Renombrar Cola de Artes (Supabase): ${err?.message || err}`);
      }
    }

    const snap = await getSnapshot();
    persistSnapshotToDisk(snap.items, { force: true });
    lastEmittedQueueSig = computeQueueSignature(snap);
    onQueueUpdated(snap);
    appendLog('info', `Cola de Artes: renombrado "${resolved.fileName}" -> "${sanitized.fileName}".`);
    return {
      ok: true,
      oldFileName: resolved.fileName,
      newFileName: sanitized.fileName,
      fileKey: newFileKey,
      snapshot: snap,
    };
  }

  async function deleteArtFile({
    id = '',
    fileKey = '',
    fileName = '',
    printedFolder = '',
    trashFn = null,
  } = {}) {
    const cfg = getConfig?.() || {};
    const dirPath = String(cfg.artQueueDirPath || '').trim();
    const resolved = resolveArtFilePath(dirPath, fileName, printedFolder);
    if (!resolved.ok) return resolved;

    const hitEntry = findLocalItemEntry({ id, fileKey, fileName: resolved.fileName, printedFolder: resolved.printedFolder });
    const oldItem = hitEntry?.item || null;
    const oldKey = hitEntry?.key || String(fileKey || '').trim() || oldItem?.fileKey || '';

    let deletionMode = 'cleanup';
    if (fs.existsSync(resolved.targetPath)) {
      if (typeof trashFn === 'function') {
        try {
          await trashFn(resolved.targetPath);
          deletionMode = 'trash';
        } catch {
          await fs.promises.unlink(resolved.targetPath);
          deletionMode = 'permanent';
        }
      } else {
        await fs.promises.unlink(resolved.targetPath);
        deletionMode = 'permanent';
      }
    }

    tracker.seen.delete(resolved.fileName);

    // Clean cached WebP thumbnail locally
    const cachedHit =
      oldItem?.localThumbPath && fs.existsSync(oldItem.localThumbPath)
        ? { path: oldItem.localThumbPath }
        : oldKey && cacheRootDir
          ? findLocalThumbFile(cacheRootDir, oldKey, oldItem?.queueDate || getLocalQueueDateKey())
          : null;
    if (cachedHit?.path) {
      localThumbDataCache.delete(cachedHit.path);
      try {
        await fs.promises.unlink(cachedHit.path);
      } catch {
        // Ignore ENOENT / unlink failure
      }
    }

    if (oldKey) {
      localItemsByKey.delete(oldKey);
    }
    for (const [k, it] of localItemsByKey.entries()) {
      if (
        String(it.fileName || '').toLowerCase() === resolved.fileName.toLowerCase() &&
        String(it.printedFolder || '') === resolved.printedFolder
      ) {
        localItemsByKey.delete(k);
      }
    }
    if (Array.isArray(cachedPrintedSubfolderItems)) {
      cachedPrintedSubfolderItems = cachedPrintedSubfolderItems.filter(
        (pf) =>
          !(
            String(pf.fileName || '').toLowerCase() === resolved.fileName.toLowerCase() &&
            String(pf.printedFolder || '') === resolved.printedFolder
          )
      );
    }

    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (sb && organizationId && branchId) {
      try {
        const cleanId = String(id || oldItem?.id || '').trim();
        let thumbPathToRemove = String(oldItem?.thumbPath || '').trim();

        let selectQuery = sb
          .from('fleet_art_queue')
          .select('id, thumb_path')
          .eq('organization_id', organizationId)
          .eq('branch_id', branchId);
        if (cleanId) {
          selectQuery = selectQuery.eq('id', cleanId);
        } else if (oldKey) {
          selectQuery = selectQuery.eq('file_key', oldKey);
        } else {
          selectQuery = selectQuery.eq('file_name', resolved.fileName);
        }
        const { data: matchedRows } = await selectQuery.limit(5);
        const idsToDelete = (matchedRows || []).map((r) => r.id).filter(Boolean);
        if (!thumbPathToRemove && Array.isArray(matchedRows) && matchedRows[0]?.thumb_path) {
          thumbPathToRemove = matchedRows[0].thumb_path;
        }

        if (idsToDelete.length) {
          const { error: delErr } = await sb
            .from('fleet_art_queue')
            .delete()
            .in('id', idsToDelete);
          if (delErr) {
            appendLog('warn', `Eliminar Cola de Artes (Supabase): ${delErr.message}`);
          }
        } else if (cleanId || oldKey) {
          let fallbackDel = sb
            .from('fleet_art_queue')
            .delete()
            .eq('organization_id', organizationId)
            .eq('branch_id', branchId);
          fallbackDel = cleanId ? fallbackDel.eq('id', cleanId) : fallbackDel.eq('file_key', oldKey);
          await fallbackDel;
        }

        if (thumbPathToRemove) {
          signedUrlCache.delete(thumbPathToRemove);
          try {
            await sb.storage.from('art-queue-thumbs').remove([thumbPathToRemove]);
          } catch {
            // Non-fatal storage cleanup
          }
        }
      } catch (err) {
        appendLog('warn', `Eliminar Cola de Artes (Supabase): ${err?.message || err}`);
      }
    }

    const snap = await getSnapshot();
    persistSnapshotToDisk(snap.items, { force: true });
    lastEmittedQueueSig = computeQueueSignature(snap);
    onQueueUpdated(snap);
    appendLog('info', `Cola de Artes: eliminado "${resolved.fileName}" (${deletionMode}).`);
    return {
      ok: true,
      deletedFileName: resolved.fileName,
      deletionMode,
      snapshot: snap,
    };
  }

  function getActiveFileKeys() {
    const keys = new Set();
    for (const item of localItemsByKey.values()) {
      if (item && item.fileKey) keys.add(item.fileKey);
    }
    return keys;
  }

  function clearMemoryThumbCache() {
    localThumbDataCache.clear();
    for (const item of localItemsByKey.values()) {
      if (item && item.localThumbPath && !fs.existsSync(item.localThumbPath)) {
        item.localThumbPath = '';
      }
    }
  }

  function getVaultSummaries() {
    return { ...persistedDailySummaries };
  }

  async function updateArtReview({
    id = '',
    fileKey = '',
    action = 'status',
    status = '',
    reason = '',
    noteText = '',
    noteId = '',
    author = '',
  } = {}) {
    const cleanKey = String(fileKey || '').trim();
    const cleanId = String(id || '').trim();
    const cleanAuthor = String(author || '').trim().slice(0, 60) || os.hostname();
    const entry = findLocalItemEntry({ id: cleanId, fileKey: cleanKey });
    if (!entry) {
      return { ok: false, message: 'No se encontró el arte en la cola local.' };
    }
    const item = entry.item;
    const prevMeta = item.tiffMeta && typeof item.tiffMeta === 'object' ? { ...item.tiffMeta } : {};
    const prevReview = prevMeta.review && typeof prevMeta.review === 'object' ? prevMeta.review : {};
    const nextNotes = Array.isArray(prevReview.notes)
      ? prevReview.notes.filter((n) => n && typeof n.text === 'string' && n.text.trim())
      : [];
    const nowIso = new Date().toISOString();
    const nextReview = {
      status: prevReview.status === 'approved' || prevReview.status === 'rejected' ? prevReview.status : 'none',
      reason: typeof prevReview.reason === 'string' ? prevReview.reason : '',
      updatedBy: typeof prevReview.updatedBy === 'string' ? prevReview.updatedBy : '',
      updatedAt: typeof prevReview.updatedAt === 'string' ? prevReview.updatedAt : '',
      notes: nextNotes,
    };

    if (action === 'status') {
      const nextStatus = ['approved', 'rejected', 'none'].includes(status) ? status : 'none';
      nextReview.status = nextStatus;
      nextReview.reason = nextStatus === 'rejected' ? String(reason || '').trim().slice(0, 220) : '';
      nextReview.updatedBy = cleanAuthor;
      nextReview.updatedAt = nowIso;
    } else if (action === 'add_note') {
      const cleanNote = String(noteText || '').trim().slice(0, 320);
      if (!cleanNote) return { ok: false, message: 'Escribe una nota antes de guardar.' };
      nextReview.notes = [
        ...nextNotes,
        {
          id: `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          text: cleanNote,
          author: cleanAuthor,
          at: nowIso,
        },
      ].slice(-30);
    } else if (action === 'delete_note') {
      const cleanNoteId = String(noteId || '').trim();
      nextReview.notes = nextNotes.filter((n) => String(n.id || '') !== cleanNoteId);
    } else {
      return { ok: false, message: 'Acción de revisión inválida.' };
    }

    prevMeta.review = nextReview;
    item.tiffMeta = prevMeta;
    localItemsByKey.set(entry.key, item);
    persistSnapshotToDisk(Array.from(localItemsByKey.values()), { force: true });

    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (sb && organizationId && branchId) {
      try {
        const isRowUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(item.id || cleanId));
        if (isRowUuid) {
          await sb
            .from('fleet_art_queue')
            .update({ tiff_meta: prevMeta, updated_at: nowIso })
            .eq('id', item.id || cleanId);
        } else if (item.fileKey) {
          await sb
            .from('fleet_art_queue')
            .update({ tiff_meta: prevMeta, updated_at: nowIso })
            .eq('organization_id', organizationId)
            .eq('branch_id', branchId)
            .eq('file_key', item.fileKey);
        }
      } catch (err) {
        appendLog('warn', `Revisión Cola de Artes (sync nube): ${err?.message || err}`);
      }
    }

    const snap = await getSnapshot();
    lastEmittedQueueSig = computeQueueSignature(snap);
    onQueueUpdated(snap);
    return { ok: true, review: nextReview, item };
  }

  return {
    start,
    stop,
    setBackgroundMode,
    scanAndProcessOnce,
    refreshRemoteOnly,
    retryJob,
    renameArtFile,
    deleteArtFile,
    updateArtReview,
    markNotificationsRead,
    getSnapshot,
    getVaultSummaries,
    refreshPcRoleMappings,
    getActiveFileKeys,
    clearMemoryThumbCache,
  };
}

function evaluatePendingRootPresence({
  row,
  rawKeys = new Set(),
  rawNamesLower = new Set(),
  printedSubfolderItems = [],
  missingRootScanCount = new Map(),
  threshold = 2,
  nowIso = new Date().toISOString(),
} = {}) {
  const rowId = String(row?.id || row?.file_key || '');
  const cleanNameLower = String(row?.file_name || '').trim().toLowerCase();
  const stillPresent = rawKeys.has(row?.file_key) || (cleanNameLower && rawNamesLower.has(cleanNameLower));
  if (stillPresent) {
    if (rowId) missingRootScanCount.delete(rowId);
    return { action: 'keep', stillPresent: true, misses: 0 };
  }

  const subMatch = printedSubfolderItems.find(
    (pf) =>
      computeArtFileKey(pf.fileName, pf.sizeBytes, pf.mtimeMs) === row?.file_key ||
      String(pf.fileName || '').trim().toLowerCase() === cleanNameLower
  );
  if (subMatch) {
    if (rowId) missingRootScanCount.delete(rowId);
    return {
      action: 'mark_printed',
      stillPresent: false,
      misses: threshold,
      printedAt: subMatch.mtimeMs ? new Date(subMatch.mtimeMs).toISOString() : nowIso,
      printedFolder: subMatch.printedFolder || 'Impreso / Movido de raíz',
    };
  }

  const misses = (rowId ? missingRootScanCount.get(rowId) || 0 : 0) + 1;
  if (misses >= Math.max(1, Number(threshold) || 2)) {
    if (rowId) missingRootScanCount.delete(rowId);
    return {
      action: 'mark_printed',
      stillPresent: false,
      misses,
      printedAt: nowIso,
      printedFolder: 'Impreso / Movido de raíz',
    };
  }
  if (rowId) missingRootScanCount.set(rowId, misses);
  return { action: 'keep', stillPresent: false, misses };
}

function isSuspiciousEmptyRootScan({
  previousPendingCount = 0,
  rawFilesCount = 0,
  matchedSubfolderCount = 0,
} = {}) {
  return Number(previousPendingCount) >= 2 && Number(rawFilesCount) === 0 && Number(matchedSubfolderCount) === 0;
}

function buildDailySummaries(items = [], existingSummaries = {}) {
  const out = {};
  if (existingSummaries && typeof existingSummaries === 'object') {
    for (const [dateKey, entry] of Object.entries(existingSummaries)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && entry && typeof entry === 'object') {
        out[dateKey] = {
          ...entry,
          byMaterial: entry.byMaterial && typeof entry.byMaterial === 'object' ? { ...entry.byMaterial } : {},
        };
      }
    }
  }
  const byDate = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.status === 'archived') continue;
    const rawDate = String(item.queueDate || (item.printedAt || item.detectedAt || '').slice(0, 10) || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) continue;
    const bucket = byDate.get(rawDate) || {
      total: 0,
      pending: 0,
      printed: 0,
      copies: 0,
      totalSqm: 0,
      byMaterial: {},
      updatedAt: new Date().toISOString(),
    };
    bucket.total += 1;
    if (item.status === 'printed') bucket.printed += 1;
    else bucket.pending += 1;
    const copies = Math.max(1, Number(item.copies) || 1);
    const sqm = Number(item.totalSqm || 0) > 0
      ? Number(item.totalSqm)
      : (Number(item.widthCm || 0) > 0 && Number(item.heightCm || 0) > 0
          ? (Number(item.widthCm) * Number(item.heightCm) * copies) / 10000
          : 0);
    bucket.copies += copies;
    bucket.totalSqm = Math.round((bucket.totalSqm + sqm) * 100) / 100;
    const mat = String(item.materialCode || 'OTRO').trim().toUpperCase().slice(0, 12) || 'OTRO';
    bucket.byMaterial[mat] = Math.round(((bucket.byMaterial[mat] || 0) + sqm) * 100) / 100;
    byDate.set(rawDate, bucket);
  }
  for (const [dateKey, bucket] of byDate.entries()) {
    out[dateKey] = bucket;
  }
  return out;
}

function enforceThumbCacheBudget(
  cacheRootDir,
  { maxBytes = 80 * 1024 * 1024, keepFileKeys = new Set() } = {}
) {
  const result = { totalBytesBefore: 0, totalBytesAfter: 0, removedFiles: 0, freedBytes: 0 };
  if (!cacheRootDir || !fs.existsSync(cacheRootDir)) return result;
  const keepSet = keepFileKeys instanceof Set ? keepFileKeys : new Set(keepFileKeys || []);
  const budget = Math.max(0, Number(maxBytes) || 0);
  const files = [];
  const exts = new Set(['.webp', '.jpg', '.jpeg', '.png']);
  try {
    const entries = fs.readdirSync(cacheRootDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^\d{4}-\d{2}-\d{2}$/.test(entry.name)) continue;
      const dirPath = path.join(cacheRootDir, entry.name);
      const subEntries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const f of subEntries) {
        if (!f.isFile()) continue;
        const ext = path.extname(f.name).toLowerCase();
        if (!exts.has(ext)) continue;
        const fullPath = path.join(dirPath, f.name);
        try {
          const st = fs.statSync(fullPath);
          const stem = path.basename(f.name, ext);
          files.push({ fullPath, stem, size: st.size, mtimeMs: st.mtimeMs });
          result.totalBytesBefore += st.size;
        } catch {
          // Ignore unreadable file
        }
      }
    }
    result.totalBytesAfter = result.totalBytesBefore;
    if (result.totalBytesBefore <= budget) return result;
    // Evict oldest non-protected thumbnails first (LRU by mtimeMs)
    files.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const f of files) {
      if (result.totalBytesAfter <= budget) break;
      if (keepSet.has(f.stem)) continue;
      try {
        fs.unlinkSync(f.fullPath);
        result.removedFiles += 1;
        result.freedBytes += f.size;
        result.totalBytesAfter -= f.size;
      } catch {
        // Ignore delete failure
      }
    }
  } catch {
    // Non-fatal LRU sweep failure
  }
  return result;
}

function detectNewPendingArtsForPrinter({
  previousKeys = new Set(),
  items = [],
  initialized = false,
} = {}) {
  const prev = previousKeys instanceof Set ? previousKeys : new Set(previousKeys || []);
  const nextKeys = new Set();
  const newItems = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.status === 'printed' || item.status === 'archived') continue;
    const key = String(item.fileKey || item.id || '').trim();
    if (!key) continue;
    nextKeys.add(key);
    if (initialized && !prev.has(key)) {
      newItems.push(item);
    }
  }
  return { nextKeys, newItems, initialized: true };
}

module.exports = {
  scanArtQueueRoot,
  scanArtQueueRootAsync,
  scanPrintedSubfolders,
  scanPrintedSubfoldersAsync,
  ArtStabilityTracker,
  computeArtFileKey,
  evaluatePendingRootPresence,
  isSuspiciousEmptyRootScan,
  detectNewPendingArtsForPrinter,
  buildDailySummaries,
  enforceThumbCacheBudget,
  purgeOldDailyCache,
  findLocalThumbFile,
  extractEmbeddedPreviewFromBuffer,
  extractEmbeddedPreviewBuffer,
  generateWebpThumbnail,
  autoDetectArtQueueDir,
  sanitizeArtRenameTarget,
  resolveArtFilePath,
  WORKER_PERFORMANCE_PROFILES,
  resolveWorkerProfile,
  shutdownThumbUtilityWorker,
  createArtQueueService,
};
