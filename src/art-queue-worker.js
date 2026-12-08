const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { execFile } = require('node:child_process');
const {
  getLocalQueueDateKey,
  parseArtFilename,
  resolveOriginTags,
  readTiffHeaderMeta,
} = require('./art-nomenclature');
const { isPrintDesignFile } = require('./hotfolders');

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
 * Scans the initial chunk (up to 512 KB) to extract embedded JPEG preview in <50ms
 * without decoding 400MB+ CMYK rasters across SMB.
 */
function extractEmbeddedPreviewFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 64) return null;
  let offset = 0;
  while (offset >= 0 && offset + 12 < buf.length) {
    const idx = buf.indexOf('8BIM', offset);
    if (idx < 0 || idx + 12 > buf.length) break;
    const resId = buf.readUInt16BE(idx + 4);
    const nameLen = buf.readUInt8(idx + 6);
    // Pascal string length byte + name bytes, padded to even length
    const namePadded = 1 + nameLen + ((1 + nameLen) % 2);
    const sizeOff = idx + 6 + namePadded;
    if (sizeOff + 4 > buf.length) break;
    const dataSize = buf.readUInt32BE(sizeOff);
    const dataStart = sizeOff + 4;
    if (resId === 0x040c && dataSize > 28 && dataStart + dataSize <= buf.length) {
      // Photoshop 5+ Thumbnail Resource Header is 28 bytes followed by raw JPEG bytes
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
      (err, stdout, stderr) => {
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

/**
 * Scans ONLY top-level files in `dirPath` (ignores subdirectories where printed jobs are archived).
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
 * Ensures large files copied over SMB are completely written before processing
 * (uses 6000ms for >=100 MB files and 3500ms for smaller ones, plus lock readability check).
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
 * Deletes local cache subdirectories for past dates so only current day's thumbnails remain on disk.
 */
function purgeOldDailyCache(cacheRootDir, keepDateKey = getLocalQueueDateKey()) {
  const result = { removedDirs: [], errors: [] };
  if (!cacheRootDir) return result;
  try {
    if (!fs.existsSync(cacheRootDir)) return result;
    const entries = fs.readdirSync(cacheRootDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name === keepDateKey) continue;
      const target = path.join(cacheRootDir, entry.name);
      try {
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
  { maxWidth = 480, quality = 72, enableShellFallback = true } = {}
) {
  const ext = path.extname(String(sourcePath || '')).toLowerCase();
  if (!RASTER_THUMB_EXTENSIONS.has(ext)) {
    return { ok: false, skipped: true, reason: `Formato ${ext || 'desconocido'} sin vista previa raster directa.` };
  }

  const sharp = getSharp();
  if (!sharp) {
    return { ok: false, skipped: true, reason: 'Módulo sharp no disponible.' };
  }

  fs.mkdirSync(path.dirname(outputWebpPath), { recursive: true });
  const errors = [];

  // Motor 1: Embedded Photoshop 8BIM JPEG preview (<50ms, skips decoding 400MB+ TIFF over SMB)
  if (ext === '.tif' || ext === '.tiff') {
    const embeddedBuf = extractEmbeddedPreviewBuffer(sourcePath);
    if (embeddedBuf) {
      try {
        const info = await sharp(embeddedBuf, { failOn: 'none' })
          .rotate()
          .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
          .toColorspace('srgb')
          .webp({ quality, effort: 3 })
          .toFile(outputWebpPath);
        return {
          ok: true,
          engine: 'embedded-8bim',
          path: outputWebpPath,
          sizeBytes: Number(info?.size || 0),
          width: Number(info?.width || 0),
          height: Number(info?.height || 0),
        };
      } catch (err1) {
        errors.push(`8BIM: ${err1?.message || 'error'}`);
      }
    }
  }

  // Motor 2A: sharp direct decode WITHOUT sequentialRead (prevents SMB/TIFF tiled seek failures)
  try {
    const info = await sharp(sourcePath, {
      page: 0,
      limitInputPixels: false,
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
      path: outputWebpPath,
      sizeBytes: Number(info?.size || 0),
      width: Number(info?.width || 0),
      height: Number(info?.height || 0),
    };
  } catch (err2a) {
    errors.push(`sharp: ${err2a?.message || 'error'}`);
  }

  // Motor 2B: sharp pass without EXIF rotate & stripping extra channels (5+ channel CMYK/spot)
  try {
    const info = await sharp(sourcePath, {
      page: 0,
      limitInputPixels: false,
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
      path: outputWebpPath,
      sizeBytes: Number(info?.size || 0),
      width: Number(info?.width || 0),
      height: Number(info?.height || 0),
    };
  } catch (err2b) {
    errors.push(`flat: ${err2b?.message || 'error'}`);
  }

  // Motor 3: Windows native IShellItemImageFactory fallback (same thumbnail engine as Explorer)
  if (enableShellFallback && process.platform === 'win32') {
    const tempPng = `${outputWebpPath}.shell.png`;
    try {
      const shellRes = await extractWindowsShellThumbnail(sourcePath, tempPng, maxWidth);
      if (shellRes.ok && fs.existsSync(tempPng)) {
        const info = await sharp(tempPng, { failOn: 'none' })
          .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
          .toColorspace('srgb')
          .webp({ quality, effort: 3 })
          .toFile(outputWebpPath);
        return {
          ok: true,
          engine: 'windows-shell',
          path: outputWebpPath,
          sizeBytes: Number(info?.size || 0),
          width: Number(info?.width || 0),
          height: Number(info?.height || 0),
        };
      }
      if (shellRes.reason) errors.push(`shell: ${shellRes.reason}`);
    } catch (err3) {
      errors.push(`shell: ${err3?.message || 'error'}`);
    } finally {
      try {
        if (fs.existsSync(tempPng)) fs.unlinkSync(tempPng);
      } catch {
        // Ignore cleanup failure
      }
    }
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

  for (const preferredLetter of ['W:', 'Z:', 'Y:', 'X:', 'V:', 'U:']) {
    pushCandidate(`${preferredLetter}\\New Artes Finales`);
  }
  for (const m of Array.isArray(activeMappings) ? activeMappings : []) {
    if (m?.letter && /^[A-Z]:$/i.test(String(m.letter).trim())) {
      pushCandidate(`${String(m.letter).trim().toUpperCase()}\\New Artes Finales`);
    }
    if (m?.uncPath) {
      pushCandidate(`${String(m.uncPath).replace(/\\+$/, '')}\\New Artes Finales`);
    }
  }
  for (const m of Array.isArray(smbMounts) ? smbMounts : []) {
    if (m?.letter && /^[A-Z]:$/i.test(String(m.letter).trim())) {
      pushCandidate(`${String(m.letter).trim().toUpperCase()}\\New Artes Finales`);
    }
    if (m?.uncPath) {
      pushCandidate(`${String(m.uncPath).replace(/\\+$/, '')}\\New Artes Finales`);
    }
  }

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        return { found: true, dirPath: candidate };
      }
    } catch {
      // Skip inaccessible candidate
    }
  }
  return { found: false, dirPath: '' };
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
}) {
  const tracker = new ArtStabilityTracker(3500, 6000);
  const localItemsByKey = new Map();
  const signedUrlCache = new Map();
  let lastPurgedDate = '';
  let pollTimer = null;
  let workerBusy = false;
  let scanBusy = false;
  let pcRoleMappings = [];
  let activeWorkersInfo = [];
  let lastSyncError = '';

  function ensureTodayCacheDir() {
    const todayKey = getLocalQueueDateKey();
    if (lastPurgedDate !== todayKey) {
      purgeOldDailyCache(cacheRootDir, todayKey);
      for (const [k, item] of localItemsByKey.entries()) {
        if (item.queueDate !== todayKey) localItemsByKey.delete(k);
      }
      signedUrlCache.clear();
      lastPurgedDate = todayKey;
    }
    const dir = path.join(cacheRootDir, todayKey);
    fs.mkdirSync(dir, { recursive: true });
    return { todayKey, dir };
  }

  async function refreshPcRoleMappings() {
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
      }
    } catch {
      // Keep cached mappings
    }
    return pcRoleMappings;
  }

  async function purgeRemoteIfNeeded(todayKey) {
    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return;
    try {
      const { data, error } = await sb.rpc('purge_expired_art_queue', {
        p_organization_id: organizationId,
        p_branch_id: branchId,
        p_keep_date: todayKey,
      });
      if (!error && Array.isArray(data?.deleted_thumb_paths) && data.deleted_thumb_paths.length) {
        await sb.storage.from('art-queue-thumbs').remove(data.deleted_thumb_paths);
        appendLog('info', `Cola de Artes: depurados ${data.deleted_count} registros y miniaturas de días anteriores.`);
      }
    } catch {
      // Non-fatal cleanup
    }
  }

  async function buildLocalSnapshot(dirPath, { includePreviousDays = false } = {}) {
    const cfg = getConfig?.() || {};
    const { todayKey } = ensureTodayCacheDir();
    const dirReadable = Boolean(dirPath && fs.existsSync(dirPath));
    const rawFiles = dirReadable ? scanArtQueueRoot(dirPath) : [];
    const rawKeys = new Set(
      rawFiles.map((f) => computeArtFileKey(f.fileName, f.sizeBytes, f.mtimeMs))
    );
    const stableFiles = tracker.observe(rawFiles);
    const shareKey = path.basename(String(dirPath || 'default')).toLowerCase() || 'default';
    const hostname = cfg.deviceName || os.hostname();
    const combinedMappings = [
      ...(Array.isArray(cfg.artQueuePcMappings) ? cfg.artQueuePcMappings : []),
      ...(Array.isArray(pcRoleMappings) ? pcRoleMappings : []),
    ];

    const presentKeys = new Set();
    for (const file of stableFiles) {
      const fileDateKey = getLocalQueueDateKey(new Date(file.mtimeMs || Date.now()));
      if (!includePreviousDays && fileDateKey !== todayKey) {
        continue;
      }
      const fileKey = computeArtFileKey(file.fileName, file.sizeBytes, file.mtimeMs);
      presentKeys.add(fileKey);

      if (!localItemsByKey.has(fileKey)) {
        const parsed = parseArtFilename(file.fileName);
        const owner = await readWindowsFileOwner(file.fullPath);
        const tiffMeta = readTiffHeaderMeta(file.fullPath) || {};
        const origin = resolveOriginTags({
          parsed,
          sourceHostname: hostname,
          sourceOwner: owner,
          pcRoleMappings: combinedMappings,
          fallbackDesigner: cfg.artQueueDesignerName || '',
          fallbackAdvisor: cfg.artQueueDefaultAdvisor || '',
        });

        localItemsByKey.set(fileKey, {
          fileKey,
          queueDate: fileDateKey,
          shareKey,
          fileName: file.fileName,
          fullPath: file.fullPath,
          ext: file.ext,
          sizeBytes: file.sizeBytes,
          mtimeAt: new Date(file.mtimeMs || Date.now()).toISOString(),
          detectedAt: new Date(file.birthtimeMs || file.mtimeMs || Date.now()).toISOString(),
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
          tiffMeta,
          status: 'pending',
          localThumbPath: '',
          thumbPath: '',
          thumbDataUrl: '',
          thumbUrl: '',
          workerHostname: '',
        });
      }
    }

    // Remove entries that were printed/moved into subfolders or deleted
    for (const [k, existing] of localItemsByKey.entries()) {
      if (existing.queueDate === todayKey && !presentKeys.has(k)) {
        localItemsByKey.delete(k);
      }
    }

    return {
      items: Array.from(localItemsByKey.values()),
      rawKeys,
      shareKey,
      dirReadable,
      todayKey,
    };
  }

  async function syncDiscoveredToSupabase({ items = [], rawKeys = new Set(), shareKey = 'default', dirReadable = false, todayKey = getLocalQueueDateKey() } = {}) {
    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return;

    if (items.length) {
      const rows = items.map((item) => ({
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
        tiff_meta: item.tiffMeta || {},
        updated_at: new Date().toISOString(),
      }));

      const { error } = await sb
        .from('fleet_art_queue')
        .upsert(rows, {
          onConflict: 'organization_id,branch_id,queue_date,file_key',
          ignoreDuplicates: true,
        });
      if (error) {
        lastSyncError = error.message || 'No se pudo sincronizar cola de artes.';
      } else {
        lastSyncError = '';
      }
    }

    if (dirReadable) {
      try {
        const { data: existingRemote } = await sb
          .from('fleet_art_queue')
          .select('id, file_key')
          .eq('organization_id', organizationId)
          .eq('branch_id', branchId)
          .eq('queue_date', todayKey)
          .eq('share_key', shareKey)
          .neq('status', 'archived');
        const missingIds = (existingRemote || [])
          .filter((r) => !rawKeys.has(r.file_key))
          .map((r) => r.id);
        if (missingIds.length) {
          await sb
            .from('fleet_art_queue')
            .update({ status: 'archived', updated_at: new Date().toISOString() })
            .in('id', missingIds);
        }
      } catch {
        // Non-fatal archive sync
      }
    }
  }

  async function processLocalFallbackThumbnails(items = []) {
    const { dir } = ensureTodayCacheDir();
    for (const item of items) {
      if (item.status === 'ready' || item.localThumbPath) continue;
      const outPath = path.join(dir, `${item.fileKey}.webp`);
      if (fs.existsSync(outPath)) {
        item.localThumbPath = outPath;
        item.status = 'ready';
        continue;
      }
      const res = await generateWebpThumbnail(item.fullPath, outPath);
      if (res.ok) {
        item.localThumbPath = outPath;
        item.status = 'ready';
        item.workerHostname = item.sourceHostname;
      } else if (res.skipped) {
        item.status = 'ready';
      } else {
        item.status = 'failed';
      }
    }
  }

  async function claimAndProcessDistributedJob() {
    if (workerBusy) return;
    const cfg = getConfig?.() || {};
    if (cfg.artQueueWorkerEnabled === false) return;
    if (!cfg.artQueueDirPath || !fs.existsSync(cfg.artQueueDirPath)) return;

    const sb = getSupabaseClient?.();
    const { organizationId, branchId, deviceId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return;

    const metrics = getSystemMetrics?.() || {};
    const cpuPct = Number(metrics.cpuPercent || 0);
    if (cpuPct >= 65) return;
    if (isPrinterBusy?.() && cpuPct >= 40) return;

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
        p_max_concurrent_per_share: 2,
        p_lease_seconds: 180,
      });
      if (claimErr || !Array.isArray(claimedRows) || !claimedRows.length) return;

      const job = claimedRows[0];
      const sourcePath = path.join(cfg.artQueueDirPath, job.file_name);
      if (!fs.existsSync(sourcePath)) {
        await sb
          .from('fleet_art_queue')
          .update({
            status: 'archived',
            last_error: 'Archivo movido o archivado antes de procesar.',
            updated_at: new Date().toISOString(),
          })
          .eq('id', job.id);
        return;
      }

      const { todayKey, dir } = ensureTodayCacheDir();
      const outWebp = path.join(dir, `${job.file_key}.webp`);
      const thumbRes = await generateWebpThumbnail(sourcePath, outWebp);

      let uploadedPath = null;
      let thumbBytes = null;
      if (thumbRes.ok && fs.existsSync(outWebp)) {
        const storagePath = `${organizationId}/${branchId}/${todayKey}/${job.file_key}.webp`;
        const webpBuffer = fs.readFileSync(outWebp);
        const { error: upErr } = await sb.storage
          .from('art-queue-thumbs')
          .upload(storagePath, webpBuffer, {
            contentType: 'image/webp',
            upsert: true,
          });
        if (!upErr) {
          uploadedPath = storagePath;
          thumbBytes = webpBuffer.length;
        }
      }

      const attemptsSoFar = Number(job.attempts || 1);
      const shouldRetryLater = !thumbRes.ok && !thumbRes.skipped && attemptsSoFar < 3;
      const finalStatus = thumbRes.ok || thumbRes.skipped
        ? 'ready'
        : (shouldRetryLater ? 'pending' : 'failed');

      await sb
        .from('fleet_art_queue')
        .update({
          status: finalStatus,
          thumb_path: uploadedPath,
          thumb_size_bytes: thumbBytes,
          lease_expires_at: shouldRetryLater ? null : job.lease_expires_at,
          last_error: thumbRes.ok || thumbRes.skipped ? '' : String(thumbRes.reason || 'Error').slice(0, 220),
          processed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);
    } catch (err) {
      appendLog('warn', `Worker Cola de Artes: ${err?.message || err}`);
    } finally {
      workerBusy = false;
    }
  }

  async function fetchRemoteQueueItems() {
    const sb = getSupabaseClient?.();
    const { organizationId, branchId } = getDeviceIds?.() || {};
    if (!sb || !organizationId || !branchId) return null;

    const todayKey = getLocalQueueDateKey();
    const { data, error } = await sb
      .from('fleet_art_queue')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('branch_id', branchId)
      .eq('queue_date', todayKey)
      .neq('status', 'archived')
      .order('detected_at', { ascending: false })
      .limit(200);

    if (error || !Array.isArray(data)) return null;

    const workersMap = new Map();
    const out = [];
    for (const row of data) {
      if (row.worker_hostname) {
        const prev = workersMap.get(row.worker_hostname) || { hostname: row.worker_hostname, processedCount: 0, busy: false };
        if (row.status === 'ready') prev.processedCount += 1;
        if (row.status === 'processing') prev.busy = true;
        workersMap.set(row.worker_hostname, prev);
      }

      let thumbUrl = '';
      if (row.thumb_path) {
        const cached = signedUrlCache.get(row.thumb_path);
        if (cached && cached.expiresAt > Date.now() + 30000) {
          thumbUrl = cached.url;
        } else {
          try {
            const { data: signed } = await sb.storage
              .from('art-queue-thumbs')
              .createSignedUrl(row.thumb_path, 900);
            if (signed?.signedUrl) {
              thumbUrl = signed.signedUrl;
              signedUrlCache.set(row.thumb_path, { url: thumbUrl, expiresAt: Date.now() + 900000 });
            }
          } catch {
            // Fall back to local cache if present
          }
        }
      }

      const localMatch = localItemsByKey.get(row.file_key);
      let thumbDataUrl = '';
      if (!thumbUrl && localMatch?.localThumbPath && fs.existsSync(localMatch.localThumbPath)) {
        try {
          thumbDataUrl = `data:image/webp;base64,${fs.readFileSync(localMatch.localThumbPath).toString('base64')}`;
        } catch {
          thumbDataUrl = '';
        }
      }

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
        tiffMeta: row.tiff_meta || {},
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
    const remoteItems = await fetchRemoteQueueItems();
    const items =
      remoteItems !== null
        ? remoteItems
        : Array.from(localItemsByKey.values()).map((item) => {
            let thumbDataUrl = item.thumbDataUrl || '';
            if (!thumbDataUrl && item.localThumbPath && fs.existsSync(item.localThumbPath)) {
              try {
                thumbDataUrl = `data:image/webp;base64,${fs.readFileSync(item.localThumbPath).toString('base64')}`;
              } catch {
                thumbDataUrl = '';
              }
            }
            return { ...item, thumbDataUrl };
          });

    return {
      ok: true,
      todayKey,
      dirPath: cfg.artQueueDirPath || '',
      enabled: cfg.artQueueEnabled !== false,
      workerEnabled: cfg.artQueueWorkerEnabled !== false,
      designerName: cfg.artQueueDesignerName || '',
      defaultAdvisor: cfg.artQueueDefaultAdvisor || '',
      pcRoleMappings,
      activeWorkers: activeWorkersInfo,
      lastSyncError,
      items,
    };
  }

  async function scanAndProcessOnce({ includePreviousDays = false } = {}) {
    if (scanBusy) return getSnapshot();
    scanBusy = true;
    try {
      const cfg = getConfig?.() || {};
      const { todayKey } = ensureTodayCacheDir();
      await refreshPcRoleMappings();
      await purgeRemoteIfNeeded(todayKey);

      if (cfg.artQueueEnabled !== false && cfg.artQueueDirPath) {
        const snapshotResult = await buildLocalSnapshot(cfg.artQueueDirPath, { includePreviousDays });
        const sb = getSupabaseClient?.();
        const { organizationId, branchId } = getDeviceIds?.() || {};
        if (sb && organizationId && branchId) {
          await syncDiscoveredToSupabase(snapshotResult);
          await claimAndProcessDistributedJob();
        } else {
          await processLocalFallbackThumbnails(snapshotResult.items);
        }
      }
      const snap = await getSnapshot();
      onQueueUpdated(snap);
      return snap;
    } finally {
      scanBusy = false;
    }
  }

  function start() {
    stop();
    ensureTodayCacheDir();
    pollTimer = setInterval(() => {
      void scanAndProcessOnce();
    }, 8000);
  }

  function stop() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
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
    return scanAndProcessOnce();
  }

  return {
    start,
    stop,
    scanAndProcessOnce,
    retryJob,
    getSnapshot,
    refreshPcRoleMappings,
  };
}

module.exports = {
  scanArtQueueRoot,
  ArtStabilityTracker,
  computeArtFileKey,
  purgeOldDailyCache,
  extractEmbeddedPreviewFromBuffer,
  extractEmbeddedPreviewBuffer,
  generateWebpThumbnail,
  autoDetectArtQueueDir,
  createArtQueueService,
};
