const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const {
  computeArtFileKey,
  findLocalThumbFile,
  generateWebpThumbnail,
} = require('./art-queue-worker');

const WINDOWS_FORBIDDEN_CHARS = /[<>:"/\\|?*\x00-\x1f]/;
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const IGNORED_SYSTEM_FILES = new Set(['thumbs.db', 'desktop.ini', '.ds_store']);
const PREVIEWABLE_EXTENSIONS = new Set([
  '.tif',
  '.tiff',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.pdf',
  '.psd',
]);
const THUMB_FILE_EXTENSIONS = new Set(['.webp', '.jpg', '.jpeg', '.png']);
const MAX_COPY_DEPTH = 16;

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

function translateFsError(err, fallback = 'Error de archivo en disco o red.') {
  const code = String(err?.code || '').toUpperCase();
  if (code === 'EBUSY') {
    return 'El archivo está en uso por otra PC o programa RIP.';
  }
  if (code === 'EPERM' || code === 'EACCES') {
    return 'Permiso denegado o archivo bloqueado en la carpeta compartida.';
  }
  if (code === 'ENOENT') {
    return 'El archivo o carpeta ya no existe.';
  }
  if (code === 'EEXIST') {
    return 'Ya existe un archivo o carpeta con ese nombre.';
  }
  if (code === 'ENOSPC') {
    return 'No hay espacio suficiente en el disco de destino.';
  }
  if (code === 'EXDEV') {
    return 'No se pudo mover directamente entre volúmenes distintos.';
  }
  if (code === 'ENOTEMPTY') {
    return 'La carpeta no está vacía.';
  }
  return String(err?.message || fallback);
}

/**
 * Sanitizes a file or folder name for Windows/SMB safety.
 * When `isDir` is false and `currentExt` is given, preserves the original extension if omitted.
 */
function sanitizeEntryName(name, { isDir = false, currentExt = '' } = {}) {
  let raw = String(name || '').trim();
  if (!raw) {
    return { ok: false, message: isDir ? 'Escribe un nombre para la carpeta.' : 'Escribe un nombre nuevo.' };
  }
  if (raw.includes('..') || raw.includes('/') || raw.includes('\\')) {
    return { ok: false, message: 'El nombre no puede incluir rutas ni "..".' };
  }
  if (WINDOWS_FORBIDDEN_CHARS.test(raw)) {
    return { ok: false, message: 'El nombre contiene caracteres no permitidos en Windows (< > : " / \\ | ? *).' };
  }
  raw = raw.replace(/[. ]+$/, '').trim();
  if (!raw) {
    return { ok: false, message: 'Escribe un nombre válido.' };
  }

  if (isDir) {
    if (raw.length > 220) {
      return { ok: false, message: 'El nombre de carpeta es demasiado largo (máximo 220 caracteres).' };
    }
    if (WINDOWS_RESERVED_NAMES.test(raw)) {
      return { ok: false, message: `"${raw}" es un nombre reservado del sistema Windows.` };
    }
    return { ok: true, name: raw, stem: raw, ext: '' };
  }

  const ext = String(currentExt || '');
  let finalName = raw;
  if (ext) {
    const extLower = ext.toLowerCase();
    if (!finalName.toLowerCase().endsWith(extLower)) {
      finalName = `${finalName}${ext}`;
    }
  }
  const stem = (ext ? finalName.slice(0, finalName.length - ext.length) : finalName)
    .replace(/[. ]+$/, '')
    .trim();
  if (!stem) {
    return { ok: false, message: 'El nombre base no puede quedar vacío.' };
  }
  if (finalName.length > 220) {
    return { ok: false, message: 'El nombre es demasiado largo (máximo 220 caracteres).' };
  }
  if (WINDOWS_RESERVED_NAMES.test(stem)) {
    return { ok: false, message: `"${stem}" es un nombre reservado del sistema Windows.` };
  }
  return { ok: true, name: `${stem}${ext}`, stem, ext };
}

function normalizeRelPath(relPath = '') {
  const raw = String(relPath || '').trim().replace(/\\/g, '/');
  return raw.replace(/^\/+|\/+$/g, '');
}

/**
 * Strictly resolves a relative path inside `baseDir` (`New Artes Finales`),
 * blocking directory traversal, drive prefixes, and UNC escapes.
 */
function resolveExplorerPath(baseDir, relPath = '') {
  const cleanBase = String(baseDir || '').trim();
  if (!cleanBase) {
    return { ok: false, message: 'No hay carpeta de Artes Finales configurada.' };
  }
  const rawInput = String(relPath || '').trim();
  if (
    path.isAbsolute(rawInput) ||
    rawInput.startsWith('\\\\') ||
    rawInput.startsWith('//') ||
    /^[a-zA-Z]:/.test(rawInput)
  ) {
    return { ok: false, message: 'Ruta absoluta fuera de la carpeta autorizada.' };
  }
  const normRel = normalizeRelPath(rawInput);
  if (normRel) {
    const parts = normRel.split('/');
    for (const seg of parts) {
      if (!seg || seg === '.' || seg === '..' || WINDOWS_FORBIDDEN_CHARS.test(seg)) {
        return { ok: false, message: 'Ruta no válida o con salto de directorio.' };
      }
    }
  }

  const resolvedBase = path.resolve(cleanBase);
  if (!normRel) {
    return {
      ok: true,
      resolvedBase,
      targetPath: resolvedBase,
      relPath: '',
      isRoot: true,
    };
  }

  const targetPath = path.resolve(resolvedBase, ...normRel.split('/'));
  const rel = path.relative(resolvedBase, targetPath);
  if (!rel || rel === '.' || rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, message: 'Ruta fuera de la carpeta New Artes Finales.' };
  }
  if (!targetPath.startsWith(resolvedBase + path.sep) && targetPath !== resolvedBase) {
    return { ok: false, message: 'Ruta fuera de la carpeta New Artes Finales.' };
  }

  return {
    ok: true,
    resolvedBase,
    targetPath,
    relPath: normRel,
    isRoot: false,
  };
}

function buildBreadcrumbs(relPath = '') {
  const crumbs = [{ label: 'New Artes Finales', relPath: '' }];
  const norm = normalizeRelPath(relPath);
  if (!norm) return crumbs;
  const parts = norm.split('/');
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    crumbs.push({ label: part, relPath: acc });
  }
  return crumbs;
}

function isRootEntryRel(relPath = '') {
  const norm = normalizeRelPath(relPath);
  return Boolean(norm) && !norm.includes('/');
}

function isDescendantOrSame(candidateRel = '', parentRel = '') {
  const cand = normalizeRelPath(candidateRel);
  const parent = normalizeRelPath(parentRel);
  if (!parent) return true;
  return cand === parent || cand.startsWith(`${parent}/`);
}

/**
 * Lazy single-level directory listing for `New Artes Finales` and any nested subfolder.
 */
async function listDirectory({
  baseDir,
  relPath = '',
  search = '',
  sortBy = 'name',
  sortDir = 'asc',
  timeoutMs = 12000,
} = {}) {
  const resolved = resolveExplorerPath(baseDir, relPath);
  if (!resolved.ok) return resolved;

  const targetDir = resolved.targetPath;
  try {
    const statDir = await withSmbTimeout(fs.promises.stat(targetDir), timeoutMs, null);
    if (!statDir || !statDir.isDirectory()) {
      return { ok: false, message: 'La carpeta solicitada no existe o no es accesible.' };
    }
  } catch (err) {
    return { ok: false, message: translateFsError(err, 'No se pudo acceder a la carpeta.') };
  }

  let dirEntries;
  try {
    dirEntries = await withSmbTimeout(
      fs.promises.readdir(targetDir, { withFileTypes: true }),
      timeoutMs,
      null
    );
    if (!Array.isArray(dirEntries)) {
      return { ok: false, message: 'Tiempo agotado leyendo la carpeta por red.' };
    }
  } catch (err) {
    return { ok: false, message: translateFsError(err, 'No se pudo leer el contenido de la carpeta.') };
  }

  const q = String(search || '').trim().toLowerCase();
  const entries = [];
  let processed = 0;

  for (const d of dirEntries) {
    const name = String(d.name || '');
    if (!name || name.startsWith('.') || IGNORED_SYSTEM_FILES.has(name.toLowerCase())) {
      continue;
    }
    if (q && !name.toLowerCase().includes(q)) {
      continue;
    }

    const fullPath = path.join(targetDir, name);
    let stat = null;
    try {
      stat = await fs.promises.stat(fullPath);
    } catch {
      // Skip locked/vanished entries without failing the listing
      continue;
    }

    const isDir = stat.isDirectory();
    if (!isDir && !stat.isFile()) continue;

    const ext = isDir ? '' : path.extname(name).toLowerCase();
    const itemRel = resolved.relPath ? `${resolved.relPath}/${name}` : name;

    entries.push({
      name,
      relPath: itemRel,
      isDir,
      ext,
      sizeBytes: isDir ? 0 : Number(stat.size || 0),
      mtimeMs: Number(stat.mtimeMs || 0),
      isPreviewable: !isDir && PREVIEWABLE_EXTENSIONS.has(ext),
    });

    processed += 1;
    if (processed % 12 === 0) {
      await yieldEventLoop();
    }
  }

  const dirFactor = String(sortDir || 'asc').toLowerCase() === 'desc' ? -1 : 1;
  const sortKey = String(sortBy || 'name').toLowerCase();

  entries.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    let cmp = 0;
    if (sortKey === 'mtime') {
      cmp = a.mtimeMs - b.mtimeMs;
    } else if (sortKey === 'size') {
      cmp = a.sizeBytes - b.sizeBytes;
    } else if (sortKey === 'ext') {
      cmp = a.ext.localeCompare(b.ext, 'es');
    } else {
      cmp = a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
    }
    if (cmp === 0) {
      cmp = a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
    }
    return cmp * dirFactor;
  });

  return {
    ok: true,
    relPath: resolved.relPath,
    parentRelPath: resolved.relPath.includes('/')
      ? resolved.relPath.slice(0, resolved.relPath.lastIndexOf('/'))
      : '',
    breadcrumbs: buildBreadcrumbs(resolved.relPath),
    entries,
    totalCount: entries.length,
  };
}

// Bounded concurrency semaphore (max 2 simultaneous thumbnail generations)
const THUMB_MAX_CONCURRENCY = 2;
let activeThumbJobs = 0;
const thumbWaitQueue = [];

function acquireThumbSlot() {
  if (activeThumbJobs < THUMB_MAX_CONCURRENCY) {
    activeThumbJobs += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    thumbWaitQueue.push(resolve);
  });
}

function releaseThumbSlot() {
  const next = thumbWaitQueue.shift();
  if (next) {
    next();
  } else {
    activeThumbJobs = Math.max(0, activeThumbJobs - 1);
  }
}

/**
 * Generates or reads a cached WebP thumbnail on demand (bounded concurrency = 2).
 */
async function getExplorerThumbnail({
  baseDir,
  relPath,
  cacheRootDir,
  maxWidth = 360,
} = {}) {
  const resolved = resolveExplorerPath(baseDir, relPath);
  if (!resolved.ok) return resolved;
  if (resolved.isRoot) {
    return { ok: false, message: 'No se puede generar miniatura de la carpeta raíz.' };
  }

  let stat;
  try {
    stat = await fs.promises.stat(resolved.targetPath);
  } catch (err) {
    return { ok: false, message: translateFsError(err) };
  }
  if (!stat.isFile()) {
    return { ok: false, message: 'Solo los archivos tienen vista previa.' };
  }

  const fileName = path.basename(resolved.targetPath);
  const ext = path.extname(fileName).toLowerCase();
  if (!PREVIEWABLE_EXTENSIONS.has(ext)) {
    return { ok: false, message: 'Tipo de archivo sin miniatura visual.' };
  }

  const fileKey = computeArtFileKey(fileName, stat.size, stat.mtimeMs);
  if (cacheRootDir) {
    const existingDaily = findLocalThumbFile(cacheRootDir, fileKey);
    const explorerThumbPath = path.join(cacheRootDir, 'explorer', `${fileKey}.webp`);
    const cachedHit = existingDaily?.path || (fs.existsSync(explorerThumbPath) ? explorerThumbPath : '');
    if (cachedHit) {
      try {
        const buf = await fs.promises.readFile(cachedHit);
        const mime = cachedHit.endsWith('.png')
          ? 'image/png'
          : (cachedHit.endsWith('.jpg') || cachedHit.endsWith('.jpeg') ? 'image/jpeg' : 'image/webp');
        return {
          ok: true,
          fileKey,
          fromCache: true,
          dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
        };
      } catch {
        // Fall through to regenerate
      }
    }
  }

  await acquireThumbSlot();
  try {
    const outDir = cacheRootDir ? path.join(cacheRootDir, 'explorer') : path.join(require('node:os').tmpdir(), 'vc-explorer-thumbs');
    const outPath = path.join(outDir, `${fileKey}.webp`);
    const gen = await withSmbTimeout(
      generateWebpThumbnail(resolved.targetPath, outPath, {
        maxWidth,
        quality: 72,
        enableShellFallback: true,
      }),
      15000,
      { ok: false, reason: 'Tiempo agotado generando miniatura.' }
    );
    if (!gen || !gen.ok || !gen.path || !fs.existsSync(gen.path)) {
      return { ok: false, message: gen?.reason || 'No se pudo generar miniatura.' };
    }
    const buf = await fs.promises.readFile(gen.path);
    const mime = gen.contentType || 'image/webp';
    return {
      ok: true,
      fileKey,
      fromCache: false,
      dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
    };
  } catch (err) {
    return { ok: false, message: translateFsError(err, 'No se pudo leer la miniatura.') };
  } finally {
    releaseThumbSlot();
  }
}

async function createFolder({ baseDir, parentRelPath = '', folderName } = {}) {
  const parentRes = resolveExplorerPath(baseDir, parentRelPath);
  if (!parentRes.ok) return parentRes;

  const clean = sanitizeEntryName(folderName, { isDir: true });
  if (!clean.ok) return clean;

  const newRel = parentRes.relPath ? `${parentRes.relPath}/${clean.name}` : clean.name;
  const targetRes = resolveExplorerPath(baseDir, newRel);
  if (!targetRes.ok) return targetRes;

  try {
    await fs.promises.access(targetRes.targetPath);
    return { ok: false, message: `Ya existe "${clean.name}" en esta carpeta.` };
  } catch {
    // Does not exist, safe to create
  }

  try {
    await fs.promises.mkdir(targetRes.targetPath, { recursive: false });
    return {
      ok: true,
      relPath: targetRes.relPath,
      name: clean.name,
      touchedRoot: isRootEntryRel(targetRes.relPath),
    };
  } catch (err) {
    return { ok: false, message: translateFsError(err, 'No se pudo crear la carpeta.') };
  }
}

async function renameEntry({ baseDir, relPath, newName } = {}) {
  const resolved = resolveExplorerPath(baseDir, relPath);
  if (!resolved.ok) return resolved;
  if (resolved.isRoot) {
    return { ok: false, message: 'No se puede renombrar la carpeta raíz.' };
  }

  let stat;
  try {
    stat = await fs.promises.stat(resolved.targetPath);
  } catch (err) {
    return { ok: false, message: translateFsError(err) };
  }

  const isDir = stat.isDirectory();
  const oldName = path.basename(resolved.targetPath);
  const currentExt = isDir ? '' : path.extname(oldName);
  const clean = sanitizeEntryName(newName, { isDir, currentExt });
  if (!clean.ok) return clean;

  if (clean.name === oldName) {
    return { ok: false, message: 'El nombre nuevo es igual al actual.' };
  }

  const parentRel = resolved.relPath.includes('/')
    ? resolved.relPath.slice(0, resolved.relPath.lastIndexOf('/'))
    : '';
  const nextRel = parentRel ? `${parentRel}/${clean.name}` : clean.name;
  const nextResolved = resolveExplorerPath(baseDir, nextRel);
  if (!nextResolved.ok) return nextResolved;

  if (clean.name.toLowerCase() !== oldName.toLowerCase()) {
    try {
      await fs.promises.access(nextResolved.targetPath);
      return { ok: false, message: `Ya existe "${clean.name}" en esta carpeta.` };
    } catch {
      // No collision
    }
  }

  try {
    await fs.promises.rename(resolved.targetPath, nextResolved.targetPath);
    return {
      ok: true,
      oldRelPath: resolved.relPath,
      newRelPath: nextResolved.relPath,
      newName: clean.name,
      isDir,
      touchedRoot: isRootEntryRel(resolved.relPath) || isRootEntryRel(nextResolved.relPath),
    };
  } catch (err) {
    return { ok: false, message: translateFsError(err, 'No se pudo renombrar.') };
  }
}

async function resolveConflictName(destDirPath, baseName, isDir, policy = 'rename') {
  const candidatePath = path.join(destDirPath, baseName);
  let exists = false;
  try {
    await fs.promises.access(candidatePath);
    exists = true;
  } catch {
    exists = false;
  }
  if (!exists) {
    return { skip: false, fileName: baseName, destPath: candidatePath };
  }
  if (policy === 'skip') {
    return { skip: true, fileName: baseName, destPath: candidatePath };
  }

  const ext = isDir ? '' : path.extname(baseName);
  const stem = ext ? baseName.slice(0, baseName.length - ext.length) : baseName;
  for (let idx = 2; idx <= 999; idx += 1) {
    const altName = `${stem} (${idx})${ext}`;
    const altPath = path.join(destDirPath, altName);
    try {
      await fs.promises.access(altPath);
    } catch {
      return { skip: false, fileName: altName, destPath: altPath };
    }
  }
  throw new Error('Demasiados conflictos de nombre en la carpeta de destino.');
}

async function copyFileStreaming(srcPath, destPath, { signal, onBytes } = {}) {
  const readStream = fs.createReadStream(srcPath, { highWaterMark: 256 * 1024 });
  const writeStream = fs.createWriteStream(destPath);
  if (typeof onBytes === 'function') {
    readStream.on('data', (chunk) => {
      onBytes(chunk.length);
    });
  }
  try {
    if (signal) {
      await pipeline(readStream, writeStream, { signal });
    } else {
      await pipeline(readStream, writeStream);
    }
  } catch (err) {
    await fs.promises.unlink(destPath).catch(() => {});
    throw err;
  }
}

async function copyRecursive(srcPath, destPath, { depth = 0, signal, onFileStart, onBytes } = {}) {
  if (signal?.aborted) {
    const abortErr = new Error('Operación cancelada por el usuario.');
    abortErr.name = 'AbortError';
    throw abortErr;
  }
  if (depth > MAX_COPY_DEPTH) {
    throw new Error('Límite de profundidad de subcarpetas alcanzado.');
  }
  const stat = await fs.promises.stat(srcPath);
  if (stat.isDirectory()) {
    await fs.promises.mkdir(destPath, { recursive: true });
    const children = await fs.promises.readdir(srcPath, { withFileTypes: true });
    let count = 0;
    for (const child of children) {
      if (signal?.aborted) {
        const abortErr = new Error('Operación cancelada por el usuario.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      await copyRecursive(path.join(srcPath, child.name), path.join(destPath, child.name), {
        depth: depth + 1,
        signal,
        onFileStart,
        onBytes,
      });
      count += 1;
      if (count % 8 === 0) await yieldEventLoop();
    }
    return;
  }
  if (stat.isFile()) {
    if (typeof onFileStart === 'function') onFileStart(path.basename(srcPath));
    await copyFileStreaming(srcPath, destPath, { signal, onBytes });
  }
}

async function measureTotalBytes(pathsList, depth = 0) {
  if (depth > MAX_COPY_DEPTH) return 0;
  let total = 0;
  for (const p of pathsList) {
    try {
      const st = await fs.promises.stat(p);
      if (st.isFile()) {
        total += Number(st.size || 0);
      } else if (st.isDirectory()) {
        const children = await fs.promises.readdir(p);
        total += await measureTotalBytes(children.map((c) => path.join(p, c)), depth + 1);
      }
    } catch {
      // Ignore vanished entries during pre-sizing
    }
  }
  return total;
}

/**
 * Moves files or folders within `New Artes Finales` using O(1) `rename`.
 */
async function moveEntries({
  baseDir,
  sourceRelPaths = [],
  destDirRelPath = '',
  conflictPolicy = 'rename',
} = {}) {
  const destRes = resolveExplorerPath(baseDir, destDirRelPath);
  if (!destRes.ok) return destRes;

  try {
    const destStat = await fs.promises.stat(destRes.targetPath);
    if (!destStat.isDirectory()) {
      return { ok: false, message: 'El destino no es una carpeta.' };
    }
  } catch (err) {
    return { ok: false, message: translateFsError(err, 'La carpeta de destino no existe.') };
  }

  const uniqueSources = [...new Set((Array.isArray(sourceRelPaths) ? sourceRelPaths : []).map(normalizeRelPath).filter(Boolean))];
  if (!uniqueSources.length) {
    return { ok: false, message: 'No seleccionaste ningún elemento para mover.' };
  }

  const moved = [];
  const failed = [];
  let touchedRoot = destRes.isRoot;

  for (const srcRel of uniqueSources) {
    const srcRes = resolveExplorerPath(baseDir, srcRel);
    if (!srcRes.ok) {
      failed.push({ relPath: srcRel, message: srcRes.message });
      continue;
    }
    if (srcRes.isRoot) {
      failed.push({ relPath: srcRel, message: 'No se puede mover la carpeta raíz.' });
      continue;
    }
    if (isRootEntryRel(srcRes.relPath)) touchedRoot = true;

    let stat;
    try {
      stat = await fs.promises.stat(srcRes.targetPath);
    } catch (err) {
      failed.push({ relPath: srcRel, message: translateFsError(err) });
      continue;
    }

    const isDir = stat.isDirectory();
    if (isDir && isDescendantOrSame(destRes.relPath, srcRes.relPath)) {
      failed.push({ relPath: srcRel, message: 'No se puede mover una carpeta dentro de sí misma.' });
      continue;
    }

    const srcParentDir = path.dirname(srcRes.targetPath);
    if (path.resolve(srcParentDir) === path.resolve(destRes.targetPath)) {
      // Already in destination folder
      continue;
    }

    const name = path.basename(srcRes.targetPath);
    let targetInfo;
    try {
      targetInfo = await resolveConflictName(destRes.targetPath, name, isDir, conflictPolicy);
    } catch (err) {
      failed.push({ relPath: srcRel, message: err.message });
      continue;
    }
    if (targetInfo.skip) {
      failed.push({ relPath: srcRel, message: `Omitido porque "${name}" ya existe en el destino.` });
      continue;
    }

    try {
      await fs.promises.rename(srcRes.targetPath, targetInfo.destPath);
      const nextRel = destRes.relPath ? `${destRes.relPath}/${targetInfo.fileName}` : targetInfo.fileName;
      moved.push({
        fromRelPath: srcRes.relPath,
        toRelPath: nextRel,
        fileName: targetInfo.fileName,
        isDir,
      });
    } catch (err) {
      if (err?.code === 'EXDEV') {
        try {
          await copyRecursive(srcRes.targetPath, targetInfo.destPath);
          await fs.promises.rm(srcRes.targetPath, { recursive: true, force: true });
          const nextRel = destRes.relPath ? `${destRes.relPath}/${targetInfo.fileName}` : targetInfo.fileName;
          moved.push({
            fromRelPath: srcRes.relPath,
            toRelPath: nextRel,
            fileName: targetInfo.fileName,
            isDir,
          });
        } catch (fallbackErr) {
          failed.push({ relPath: srcRel, message: translateFsError(fallbackErr) });
        }
      } else {
        failed.push({ relPath: srcRel, message: translateFsError(err) });
      }
    }
    await yieldEventLoop();
  }

  return {
    ok: moved.length > 0 || failed.length === 0,
    moved,
    failed,
    touchedRoot: touchedRoot && moved.length > 0,
    message: failed.length && !moved.length ? failed[0].message : undefined,
  };
}

/**
 * Copies files or folders within `New Artes Finales` using streaming + backpressure + cancellation.
 */
async function copyEntries({
  baseDir,
  sourceRelPaths = [],
  destDirRelPath = '',
  conflictPolicy = 'rename',
  onProgress = null,
  signal = null,
} = {}) {
  const destRes = resolveExplorerPath(baseDir, destDirRelPath);
  if (!destRes.ok) return destRes;

  try {
    const destStat = await fs.promises.stat(destRes.targetPath);
    if (!destStat.isDirectory()) {
      return { ok: false, message: 'El destino no es una carpeta.' };
    }
  } catch (err) {
    return { ok: false, message: translateFsError(err, 'La carpeta de destino no existe.') };
  }

  const uniqueSources = [...new Set((Array.isArray(sourceRelPaths) ? sourceRelPaths : []).map(normalizeRelPath).filter(Boolean))];
  if (!uniqueSources.length) {
    return { ok: false, message: 'No seleccionaste ningún elemento para copiar.' };
  }

  const resolvedSources = [];
  const failed = [];
  for (const srcRel of uniqueSources) {
    const srcRes = resolveExplorerPath(baseDir, srcRel);
    if (!srcRes.ok) {
      failed.push({ relPath: srcRel, message: srcRes.message });
      continue;
    }
    if (srcRes.isRoot) {
      failed.push({ relPath: srcRel, message: 'No se puede copiar la carpeta raíz.' });
      continue;
    }
    try {
      const st = await fs.promises.stat(srcRes.targetPath);
      const isDir = st.isDirectory();
      if (isDir && isDescendantOrSame(destRes.relPath, srcRes.relPath)) {
        failed.push({ relPath: srcRel, message: 'No se puede copiar una carpeta dentro de sí misma.' });
        continue;
      }
      resolvedSources.push({ srcRes, isDir });
    } catch (err) {
      failed.push({ relPath: srcRel, message: translateFsError(err) });
    }
  }

  const totalBytes = await measureTotalBytes(resolvedSources.map((s) => s.srcRes.targetPath));
  let bytesCopied = 0;
  let lastEmitAt = 0;
  let currentFileName = '';

  const emitProgress = (index, total, force = false) => {
    if (typeof onProgress !== 'function') return;
    const now = Date.now();
    if (!force && now - lastEmitAt < 150) return;
    lastEmitAt = now;
    const percent = totalBytes > 0
      ? Math.min(100, Math.round((bytesCopied / totalBytes) * 100))
      : Math.round((index / Math.max(1, total)) * 100);
    onProgress({
      currentFile: currentFileName,
      index,
      total,
      bytesCopied,
      totalBytes,
      percent,
    });
  };

  const copied = [];
  let cancelled = false;

  for (let i = 0; i < resolvedSources.length; i += 1) {
    if (signal?.aborted) {
      cancelled = true;
      break;
    }
    const { srcRes, isDir } = resolvedSources[i];
    const baseName = path.basename(srcRes.targetPath);
    currentFileName = baseName;
    emitProgress(i + 1, resolvedSources.length, true);

    let targetInfo;
    try {
      // Force rename policy when copying into the same directory so "Copy (2)" works like Windows Explorer
      const sameDir = path.resolve(path.dirname(srcRes.targetPath)) === path.resolve(destRes.targetPath);
      targetInfo = await resolveConflictName(
        destRes.targetPath,
        baseName,
        isDir,
        sameDir ? 'rename' : conflictPolicy
      );
    } catch (err) {
      failed.push({ relPath: srcRes.relPath, message: err.message });
      continue;
    }
    if (targetInfo.skip) {
      failed.push({ relPath: srcRes.relPath, message: `Omitido porque "${baseName}" ya existe.` });
      continue;
    }

    try {
      await copyRecursive(srcRes.targetPath, targetInfo.destPath, {
        signal,
        onFileStart: (name) => {
          currentFileName = name;
          emitProgress(i + 1, resolvedSources.length, false);
        },
        onBytes: (delta) => {
          bytesCopied += delta;
          emitProgress(i + 1, resolvedSources.length, false);
        },
      });
      const nextRel = destRes.relPath ? `${destRes.relPath}/${targetInfo.fileName}` : targetInfo.fileName;
      copied.push({
        fromRelPath: srcRes.relPath,
        toRelPath: nextRel,
        fileName: targetInfo.fileName,
        isDir,
      });
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        cancelled = true;
        if (isDir) {
          await fs.promises.rm(targetInfo.destPath, { recursive: true, force: true }).catch(() => {});
        }
        break;
      }
      failed.push({ relPath: srcRes.relPath, message: translateFsError(err) });
    }
  }

  emitProgress(resolvedSources.length, resolvedSources.length, true);

  return {
    ok: !cancelled && (copied.length > 0 || failed.length === 0),
    copied,
    failed,
    cancelled,
    touchedRoot: destRes.isRoot && copied.length > 0,
    message: cancelled
      ? 'Copia cancelada.'
      : (failed.length && !copied.length ? failed[0].message : undefined),
  };
}

/**
 * Deletes files or folders inside `New Artes Finales`, trying OS trash first and falling back for SMB.
 */
async function deleteEntries({
  baseDir,
  relPaths = [],
  trashFn = null,
  cacheRootDir = '',
} = {}) {
  const uniqueRels = [...new Set((Array.isArray(relPaths) ? relPaths : []).map(normalizeRelPath).filter(Boolean))];
  if (!uniqueRels.length) {
    return { ok: false, message: 'No seleccionaste ningún elemento para eliminar.' };
  }

  const deleted = [];
  const failed = [];
  let touchedRoot = false;

  for (const rel of uniqueRels) {
    const resolved = resolveExplorerPath(baseDir, rel);
    if (!resolved.ok) {
      failed.push({ relPath: rel, message: resolved.message });
      continue;
    }
    if (resolved.isRoot) {
      failed.push({ relPath: rel, message: 'No se puede eliminar la carpeta raíz.' });
      continue;
    }
    if (isRootEntryRel(resolved.relPath)) touchedRoot = true;

    let stat;
    try {
      stat = await fs.promises.stat(resolved.targetPath);
    } catch (err) {
      failed.push({ relPath: rel, message: translateFsError(err) });
      continue;
    }

    const isDir = stat.isDirectory();
    const fileName = path.basename(resolved.targetPath);
    const fileKey = !isDir ? computeArtFileKey(fileName, stat.size, stat.mtimeMs) : '';

    let deletionMode = '';
    if (typeof trashFn === 'function') {
      try {
        await trashFn(resolved.targetPath);
        if (!fs.existsSync(resolved.targetPath)) {
          deletionMode = 'trash';
        }
      } catch {
        // Fallback below for network/SMB shares
      }
    }

    if (!deletionMode) {
      try {
        if (isDir) {
          await fs.promises.rm(resolved.targetPath, { recursive: true, force: true });
        } else {
          await fs.promises.unlink(resolved.targetPath);
        }
        deletionMode = 'permanent';
      } catch (err) {
        failed.push({ relPath: rel, message: translateFsError(err) });
        continue;
      }
    }

    if (!isDir && cacheRootDir && fileKey) {
      const hit = findLocalThumbFile(cacheRootDir, fileKey);
      if (hit?.path) {
        await fs.promises.unlink(hit.path).catch(() => {});
      }
      const expPath = path.join(cacheRootDir, 'explorer', `${fileKey}.webp`);
      if (fs.existsSync(expPath)) {
        await fs.promises.unlink(expPath).catch(() => {});
      }
    }

    deleted.push({
      relPath: resolved.relPath,
      name: fileName,
      isDir,
      deletionMode,
    });
    await yieldEventLoop();
  }

  return {
    ok: deleted.length > 0 || failed.length === 0,
    deleted,
    failed,
    touchedRoot: touchedRoot && deleted.length > 0,
    message: failed.length && !deleted.length ? failed[0].message : undefined,
  };
}

async function walkThumbFiles(cacheRootDir) {
  const results = [];
  if (!cacheRootDir || !fs.existsSync(cacheRootDir)) return results;

  let topEntries;
  try {
    topEntries = await fs.promises.readdir(cacheRootDir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const dirEntry of topEntries) {
    if (!dirEntry.isDirectory()) continue;
    const subDirName = dirEntry.name;
    const subDirPath = path.join(cacheRootDir, subDirName);
    let files;
    try {
      files = await fs.promises.readdir(subDirPath, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const f of files) {
      if (!f.isFile()) continue;
      const ext = path.extname(f.name).toLowerCase();
      if (!THUMB_FILE_EXTENSIONS.has(ext)) continue;
      const fullPath = path.join(subDirPath, f.name);
      try {
        const st = await fs.promises.stat(fullPath);
        if (!st.isFile()) continue;
        results.push({
          subDirName,
          subDirPath,
          fileName: f.name,
          fullPath,
          stem: path.basename(f.name, ext),
          sizeBytes: Number(st.size || 0),
          mtimeMs: Number(st.mtimeMs || 0),
        });
      } catch {
        // Ignore vanished file
      }
    }
  }
  return results;
}

/**
 * Summarizes cached thumbnails: total, orphaned (no longer in folder/queue), old, and active.
 */
async function inspectThumbCache({
  cacheRootDir,
  activeFileKeys = new Set(),
  maxAgeDays = 3,
  nowMs = Date.now(),
} = {}) {
  const activeSet = activeFileKeys instanceof Set ? activeFileKeys : new Set(activeFileKeys || []);
  const maxAgeMs = Math.max(1, Number(maxAgeDays) || 3) * 86400000;
  const files = await walkThumbFiles(cacheRootDir);

  let totalFiles = 0;
  let totalBytes = 0;
  let orphanedFiles = 0;
  let orphanedBytes = 0;
  let oldFiles = 0;
  let oldBytes = 0;
  let activeFiles = 0;
  let activeBytes = 0;

  for (const f of files) {
    totalFiles += 1;
    totalBytes += f.sizeBytes;
    const isActive = activeSet.has(f.stem);
    const isOld = nowMs - f.mtimeMs > maxAgeMs;
    const isExplorer = f.subDirName === 'explorer';
    const isOrphan = isExplorer ? (!isActive && isOld) : !isActive;

    if (isActive) {
      activeFiles += 1;
      activeBytes += f.sizeBytes;
    }
    if (isOld) {
      oldFiles += 1;
      oldBytes += f.sizeBytes;
    }
    if (isOrphan) {
      orphanedFiles += 1;
      orphanedBytes += f.sizeBytes;
    }
  }

  return {
    ok: true,
    totalFiles,
    totalBytes,
    orphanedFiles,
    orphanedBytes,
    oldFiles,
    oldBytes,
    activeFiles,
    activeBytes,
  };
}

/**
 * Cleans local thumbnail cache without touching `art-queue-snapshot.json`.
 * Modes: 'orphaned' | 'old' | 'all'
 */
async function cleanThumbCache({
  cacheRootDir,
  mode = 'orphaned',
  maxAgeDays = 3,
  activeFileKeys = new Set(),
  nowMs = Date.now(),
} = {}) {
  const cleanMode = mode === 'all' || mode === 'old' ? mode : 'orphaned';
  const activeSet = activeFileKeys instanceof Set ? activeFileKeys : new Set(activeFileKeys || []);
  const maxAgeMs = Math.max(1, Number(maxAgeDays) || 3) * 86400000;
  const files = await walkThumbFiles(cacheRootDir);

  let removedFiles = 0;
  let freedBytes = 0;
  const touchedDirs = new Set();

  for (const f of files) {
    const isActive = activeSet.has(f.stem);
    const isOld = nowMs - f.mtimeMs > maxAgeMs;
    const isExplorer = f.subDirName === 'explorer';

    let shouldDelete = false;
    if (cleanMode === 'all') {
      shouldDelete = true;
    } else if (cleanMode === 'old') {
      shouldDelete = !isActive && isOld;
    } else {
      // 'orphaned': remove thumbnails whose file is no longer active/in folder, plus stale explorer thumbs
      shouldDelete = isExplorer ? (!isActive && isOld) : !isActive;
    }

    if (!shouldDelete) continue;

    try {
      await fs.promises.unlink(f.fullPath);
      removedFiles += 1;
      freedBytes += f.sizeBytes;
      touchedDirs.add(f.subDirPath);
    } catch {
      // Ignore locked cache file
    }
  }

  let removedDirs = 0;
  for (const dirPath of touchedDirs) {
    try {
      const rest = await fs.promises.readdir(dirPath);
      if (rest.length === 0) {
        await fs.promises.rmdir(dirPath);
        removedDirs += 1;
      }
    } catch {
      // Ignore non-empty dir
    }
  }

  const after = await inspectThumbCache({
    cacheRootDir,
    activeFileKeys: activeSet,
    maxAgeDays,
    nowMs,
  });

  return {
    ok: true,
    mode: cleanMode,
    removedFiles,
    removedDirs,
    freedBytes,
    remainingFiles: after.totalFiles,
    remainingBytes: after.totalBytes,
  };
}

module.exports = {
  sanitizeEntryName,
  resolveExplorerPath,
  normalizeRelPath,
  translateFsError,
  listDirectory,
  getExplorerThumbnail,
  createFolder,
  renameEntry,
  moveEntries,
  copyEntries,
  deleteEntries,
  inspectThumbCache,
  cleanThumbCache,
};
