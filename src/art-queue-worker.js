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
    sharpModule = require('sharp');
  } catch {
    sharpModule = undefined;
  }
  return sharpModule;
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
 * (requires size + mtimeMs unchanged for `stableMs`, default 3500 ms).
 */
class ArtStabilityTracker {
  constructor(stableMs = 3500) {
    this.stableMs = Math.max(500, Number(stableMs) || 3500);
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
      if (now - prev.firstStableAt >= this.stableMs && item.sizeBytes > 0) {
        stableItems.push(item);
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

async function generateWebpThumbnail(sourcePath, outputWebpPath, { maxWidth = 480, quality = 72 } = {}) {
  const ext = path.extname(String(sourcePath || '')).toLowerCase();
  if (!RASTER_THUMB_EXTENSIONS.has(ext)) {
    return { ok: false, skipped: true, reason: `Formato ${ext || 'desconocido'} sin vista previa raster directa.` };
  }

  const sharp = getSharp();
  if (!sharp) {
    return { ok: false, skipped: true, reason: 'Módulo sharp no disponible.' };
  }

  fs.mkdirSync(path.dirname(outputWebpPath), { recursive: true });
  try {
    const info = await sharp(sourcePath, {
      limitInputPixels: false,
      sequentialRead: true,
      failOn: 'none',
    })
      .rotate()
      .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
      .toColorspace('srgb')
      .webp({ quality, effort: 3 })
      .toFile(outputWebpPath);

    return {
      ok: true,
      path: outputWebpPath,
      sizeBytes: Number(info?.size || 0),
      width: Number(info?.width || 0),
      height: Number(info?.height || 0),
    };
  } catch (err) {
    return {
      ok: false,
      skipped: false,
      reason: err?.message || 'Error generando miniatura WebP.',
    };
  }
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
  const tracker = new ArtStabilityTracker(3500);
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
        p_lease_seconds: 60,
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

      const finalStatus = thumbRes.ok || thumbRes.skipped ? 'ready' : 'failed';
      await sb
        .from('fleet_art_queue')
        .update({
          status: finalStatus,
          thumb_path: uploadedPath,
          thumb_size_bytes: thumbBytes,
          last_error: thumbRes.ok || thumbRes.skipped ? '' : String(thumbRes.reason || 'Error').slice(0, 200),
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

  return {
    start,
    stop,
    scanAndProcessOnce,
    getSnapshot,
    refreshPcRoleMappings,
  };
}

module.exports = {
  scanArtQueueRoot,
  ArtStabilityTracker,
  computeArtFileKey,
  purgeOldDailyCache,
  generateWebpThumbnail,
  createArtQueueService,
};
