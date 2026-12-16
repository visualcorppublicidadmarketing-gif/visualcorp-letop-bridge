'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);

let cachedSharp = null;
function loadSharpSafe() {
  if (cachedSharp !== null) return cachedSharp;
  try {
    cachedSharp = require('sharp');
  } catch {
    cachedSharp = undefined;
  }
  return cachedSharp;
}

const TYPE_EXTENSIONS = {
  image: new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.tiff', '.tif', '.svg', '.ico']),
  design: new Set(['.cdr', '.ai', '.psd', '.eps', '.pdf', '.psb', '.afdesign', '.afphoto', '.dxf', '.prn', '.prt']),
  document: new Set(['.txt', '.log', '.md', '.csv', '.json', '.xml', '.ini', '.yml', '.yaml', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx']),
  archive: new Set(['.zip', '.rar', '.7z', '.tar', '.gz']),
  video: new Set(['.mp4', '.mov', '.avi', '.mkv', '.webm']),
};

const TEXT_PREVIEW_EXTS = new Set([
  '.txt', '.log', '.md', '.csv', '.json', '.xml', '.ini', '.yml', '.yaml',
  '.ps1', '.bat', '.cmd', '.js', '.mjs', '.ts', '.html', '.css',
]);

function classifyPcEntryCategory(fileName, isDir) {
  if (isDir) return 'folder';
  const ext = path.extname(String(fileName || '')).toLowerCase();
  for (const [cat, set] of Object.entries(TYPE_EXTENSIONS)) {
    if (set.has(ext)) return cat;
  }
  return 'other';
}

function normalizeWinPath(rawPath) {
  const clean = String(rawPath || '').trim();
  if (!clean) return '';
  if (/^[a-zA-Z]:$/.test(clean)) return `${clean.toUpperCase()}\\`;
  return path.resolve(clean);
}

function isProtectedSystemPath(targetPath) {
  const resolved = normalizeWinPath(targetPath);
  if (!resolved) return true;
  const lower = resolved.replace(/[\\/]+$/, '').toLowerCase();
  if (/^[a-z]:$/.test(lower)) return true;

  const blockedExact = new Set([
    'c:\\windows',
    'c:\\program files',
    'c:\\program files (x86)',
    'c:\\programdata',
    'c:\\users',
    'c:\\$recycle.bin',
    'c:\\system volume information',
  ]);
  if (blockedExact.has(lower)) return true;

  if (lower.startsWith('c:\\windows\\') || lower === 'c:\\windows') return true;
  if (/^[a-z]:\\users\\[^\\]+$/i.test(lower)) return true;

  const sensitiveSubstrings = [
    '\\appdata\\roaming\\visualcorp-letop-bridge',
    '\\appdata\\local\\visualcorp-letop-bridge',
    '\\appdata\\roaming\\microsoft\\protect',
    '\\appdata\\roaming\\microsoft\\credentials',
    '\\appdata\\local\\microsoft\\credentials',
    'c:\\programdata\\microsoft\\crypto',
  ];
  if (
    sensitiveSubstrings.some((seg) => lower === seg || lower.includes(`${seg}\\`) || lower.endsWith(seg))
  ) {
    return true;
  }
  if (/(?:^|\\)\.(?:ssh|gnupg|aws)(?:\\|$)/.test(lower)) return true;
  return false;
}

function sanitizePcEntryName(rawName) {
  const clean = String(rawName || '').trim();
  if (!clean || clean === '.' || clean === '..') {
    return { ok: false, message: 'Nombre inválido.' };
  }
  if (/[<>:"/\\|?*\x00-\x1f]/.test(clean)) {
    return { ok: false, message: 'El nombre contiene caracteres no permitidos en Windows.' };
  }
  if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?$/i.test(clean)) {
    return { ok: false, message: 'Nombre reservado de Windows no permitido.' };
  }
  return { ok: true, name: clean };
}

async function listPcDrivesAndQuickPaths({ artQueueDirPath = '' } = {}) {
  const drives = [];
  if (process.platform === 'win32') {
    let loaded = false;
    try {
      const { stdout } = await execFileAsync(
        'fsutil.exe',
        ['fsinfo', 'drives'],
        { timeout: 2000, windowsHide: true }
      );
      const matches = String(stdout || '').match(/\b[A-Z]:(?=\\)/gi) || [];
      for (const match of matches) {
        const letter = match.toUpperCase();
        drives.push({ label: letter, path: `${letter}\\`, kind: 'drive' });
      }
      loaded = drives.length > 0;
    } catch {
      // Fallback below
    }
    if (!loaded) {
      try {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', '[System.IO.DriveInfo]::GetDrives() | ForEach-Object { $_.Name.Substring(0,2) }'],
          { timeout: 3000, windowsHide: true }
        );
        for (const line of String(stdout || '').split(/\r?\n/)) {
          const letter = line.trim().toUpperCase();
          if (/^[A-Z]:$/.test(letter)) {
            drives.push({ label: letter, path: `${letter}\\`, kind: 'drive' });
          }
        }
      } catch {
        drives.push({ label: 'C:', path: 'C:\\', kind: 'drive' });
      }
    }
  } else {
    drives.push({ label: 'Raíz /', path: '/', kind: 'drive' });
  }

  const home = os.homedir();
  const quickCandidates = [
    { label: 'Escritorio', path: path.join(home, 'Desktop') },
    { label: 'Documentos', path: path.join(home, 'Documents') },
    { label: 'Descargas', path: path.join(home, 'Downloads') },
    { label: 'Imágenes', path: path.join(home, 'Pictures') },
    { label: 'Usuario', path: home },
  ];
  if (artQueueDirPath) {
    quickCandidates.unshift({ label: 'New Artes Finales', path: artQueueDirPath });
  }

  const quickPaths = [];
  const seen = new Set();
  for (const item of quickCandidates) {
    const clean = normalizeWinPath(item.path);
    if (!clean || seen.has(clean.toLowerCase())) continue;
    try {
      const st = await fs.promises.stat(clean);
      if (st.isDirectory()) {
        seen.add(clean.toLowerCase());
        quickPaths.push({ label: item.label, path: clean, kind: 'quick' });
      }
    } catch {
      // ignore missing quick folder
    }
  }

  return {
    ok: true,
    hostname: os.hostname(),
    drives,
    quickPaths,
    defaultPath: quickPaths[0]?.path || drives[0]?.path || home,
  };
}

function formatGroupDateBucket(isoDate) {
  if (!isoDate) return 'Sin fecha';
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return 'Sin fecha';
  return new Date(ts).toISOString().slice(0, 10);
}

async function listPcDirectory({
  dirPath,
  search = '',
  typeFilter = 'all',
  sortBy = 'name',
  sortDir = 'asc',
  groupBy = 'none',
  limit = 600,
} = {}) {
  const targetDir = normalizeWinPath(dirPath) || os.homedir();
  let stat;
  try {
    stat = await fs.promises.stat(targetDir);
  } catch (err) {
    return { ok: false, message: `No se pudo abrir la carpeta (${err?.code || err?.message || 'error'}).` };
  }
  if (!stat.isDirectory()) {
    return { ok: false, message: 'La ruta indicada no es una carpeta.' };
  }

  let dirents;
  try {
    dirents = await fs.promises.readdir(targetDir, { withFileTypes: true });
  } catch (err) {
    return { ok: false, message: `Sin permisos o error leyendo la carpeta (${err?.code || err?.message}).` };
  }

  const q = String(search || '').trim().toLowerCase();
  const typeF = String(typeFilter || 'all').trim().toLowerCase();
  const maxEntries = Math.max(20, Math.min(1500, Number(limit) || 600));

  const entries = [];
  for (const d of dirents) {
    if (d.name === '$RECYCLE.BIN' || d.name === 'System Volume Information') continue;
    const isDir = d.isDirectory();
    const category = classifyPcEntryCategory(d.name, isDir);
    if (typeF && typeF !== 'all' && category !== typeF) continue;
    if (q && !d.name.toLowerCase().includes(q)) continue;

    const fullPath = path.join(targetDir, d.name);
    let sizeBytes = 0;
    let modifiedAt = '';
    try {
      const st = await fs.promises.stat(fullPath);
      sizeBytes = isDir ? 0 : Number(st.size || 0);
      modifiedAt = st.mtime ? st.mtime.toISOString() : '';
    } catch {
      // Unreadable protected entry metadata; keep listing
    }

    entries.push({
      name: d.name,
      fullPath,
      isDir,
      ext: isDir ? '' : path.extname(d.name).toLowerCase(),
      category,
      sizeBytes,
      modifiedAt,
      groupKey: groupBy === 'type'
        ? category
        : (groupBy === 'date' ? formatGroupDateBucket(modifiedAt) : 'all'),
    });
  }

  const dirFactor = sortDir === 'desc' ? -1 : 1;
  entries.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    if (sortBy === 'size') return ((a.sizeBytes - b.sizeBytes) * dirFactor) || a.name.localeCompare(b.name, 'es');
    if (sortBy === 'modified') return (String(a.modifiedAt).localeCompare(String(b.modifiedAt)) * dirFactor) || a.name.localeCompare(b.name, 'es');
    if (sortBy === 'type') return (a.category.localeCompare(b.category, 'es') * dirFactor) || a.name.localeCompare(b.name, 'es');
    return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' }) * dirFactor;
  });

  const parentPath = path.dirname(targetDir);
  return {
    ok: true,
    dirPath: targetDir,
    parentPath: parentPath && parentPath !== targetDir ? parentPath : '',
    totalCount: entries.length,
    truncated: entries.length > maxEntries,
    entries: entries.slice(0, maxEntries),
  };
}

async function getPcFilePreview({ filePath, maxWidth = 480 } = {}) {
  const resolved = normalizeWinPath(filePath);
  if (!resolved) return { ok: false, message: 'Ruta de archivo vacía.' };
  if (isProtectedSystemPath(resolved)) {
    return { ok: false, message: 'Ruta protegida del sistema o credenciales.' };
  }
  let st;
  try {
    st = await fs.promises.stat(resolved);
  } catch (err) {
    return { ok: false, message: `Archivo no accesible (${err?.code || err?.message}).` };
  }
  if (!st.isFile()) return { ok: false, message: 'La ruta no corresponde a un archivo.' };

  const ext = path.extname(resolved).toLowerCase();
  if (TEXT_PREVIEW_EXTS.has(ext)) {
    const readSize = Math.min(st.size, 16384);
    const fd = fs.openSync(resolved, 'r');
    try {
      const buf = Buffer.alloc(readSize);
      fs.readSync(fd, buf, 0, readSize, 0);
      return {
        ok: true,
        kind: 'text',
        fileName: path.basename(resolved),
        sizeBytes: st.size,
        truncated: st.size > readSize,
        text: buf.toString('utf8'),
      };
    } finally {
      fs.closeSync(fd);
    }
  }

  if (TYPE_EXTENSIONS.image.has(ext)) {
    const sharp = loadSharpSafe();
    if (sharp && ext !== '.svg' && ext !== '.ico') {
      try {
        const outBuf = await sharp(resolved, { failOn: 'none', limitInputPixels: false })
          .rotate()
          .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 78 })
          .toBuffer();
        return {
          ok: true,
          kind: 'image',
          fileName: path.basename(resolved),
          sizeBytes: st.size,
          dataUrl: `data:image/webp;base64,${outBuf.toString('base64')}`,
        };
      } catch {
        // Fallback below if direct read small enough
      }
    }
    if (st.size <= 350_000 && ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
      const buf = await fs.promises.readFile(resolved);
      const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : (ext === '.gif' ? 'image/gif' : 'image/jpeg'));
      return {
        ok: true,
        kind: 'image',
        fileName: path.basename(resolved),
        sizeBytes: st.size,
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      };
    }
  }

  return {
    ok: true,
    kind: 'metadata',
    fileName: path.basename(resolved),
    sizeBytes: st.size,
    modifiedAt: st.mtime ? st.mtime.toISOString() : '',
    message: `Archivo ${ext || 'binario'} (${st.size} bytes). Usa Descargar para abrirlo localmente.`,
  };
}

function buildUniqueDestPath(destDir, baseName) {
  let candidate = path.join(destDir, baseName);
  if (!fs.existsSync(candidate)) return candidate;
  const ext = path.extname(baseName);
  const stem = path.basename(baseName, ext);
  for (let i = 1; i <= 99; i += 1) {
    candidate = path.join(destDir, `${stem} (${i})${ext}`);
    if (!fs.existsSync(candidate)) return candidate;
  }
  return path.join(destDir, `${stem}-${Date.now()}${ext}`);
}

async function createPcFolder({ parentDir, folderName } = {}) {
  const dir = normalizeWinPath(parentDir);
  const clean = sanitizePcEntryName(folderName);
  if (!clean.ok) return clean;
  if (!dir || !fs.existsSync(dir)) return { ok: false, message: 'Carpeta padre no encontrada.' };
  const target = path.join(dir, clean.name);
  if (fs.existsSync(target)) return { ok: false, message: 'Ya existe un elemento con ese nombre.' };
  await fs.promises.mkdir(target);
  return { ok: true, createdPath: target, name: clean.name };
}

async function renamePcEntry({ targetPath, newName } = {}) {
  const src = normalizeWinPath(targetPath);
  if (isProtectedSystemPath(src)) return { ok: false, message: 'Ruta protegida del sistema Windows.' };
  const clean = sanitizePcEntryName(newName);
  if (!clean.ok) return clean;
  if (!fs.existsSync(src)) return { ok: false, message: 'Elemento no encontrado.' };
  const dest = path.join(path.dirname(src), clean.name);
  if (src.toLowerCase() !== dest.toLowerCase() && fs.existsSync(dest)) {
    return { ok: false, message: 'Ya existe otro elemento con ese nombre.' };
  }
  await fs.promises.rename(src, dest);
  return { ok: true, oldPath: src, newPath: dest, name: clean.name };
}

async function copyPcEntries({ sourcePaths = [], destDir, conflictPolicy = 'rename' } = {}) {
  const targetDir = normalizeWinPath(destDir);
  if (!targetDir || !fs.existsSync(targetDir)) return { ok: false, message: 'Carpeta destino no encontrada.' };
  let copiedCount = 0;
  for (const rawSrc of Array.isArray(sourcePaths) ? sourcePaths : []) {
    const src = normalizeWinPath(rawSrc);
    if (!src || !fs.existsSync(src)) continue;
    const baseName = path.basename(src);
    let dest = path.join(targetDir, baseName);
    if (fs.existsSync(dest)) {
      if (conflictPolicy === 'skip') continue;
      if (conflictPolicy === 'rename') dest = buildUniqueDestPath(targetDir, baseName);
    }
    await fs.promises.cp(src, dest, { recursive: true, force: conflictPolicy === 'overwrite' });
    copiedCount += 1;
  }
  return { ok: true, copiedCount, message: `${copiedCount} elemento(s) copiado(s).` };
}

async function movePcEntries({ sourcePaths = [], destDir, conflictPolicy = 'rename' } = {}) {
  const targetDir = normalizeWinPath(destDir);
  if (!targetDir || !fs.existsSync(targetDir)) return { ok: false, message: 'Carpeta destino no encontrada.' };
  let movedCount = 0;
  for (const rawSrc of Array.isArray(sourcePaths) ? sourcePaths : []) {
    const src = normalizeWinPath(rawSrc);
    if (!src || isProtectedSystemPath(src) || !fs.existsSync(src)) continue;
    const baseName = path.basename(src);
    let dest = path.join(targetDir, baseName);
    if (src.toLowerCase() === dest.toLowerCase()) continue;
    if (fs.existsSync(dest)) {
      if (conflictPolicy === 'skip') continue;
      if (conflictPolicy === 'rename') dest = buildUniqueDestPath(targetDir, baseName);
    }
    try {
      await fs.promises.rename(src, dest);
    } catch {
      await fs.promises.cp(src, dest, { recursive: true, force: true });
      await fs.promises.rm(src, { recursive: true, force: true });
    }
    movedCount += 1;
  }
  return { ok: true, movedCount, message: `${movedCount} elemento(s) movido(s).` };
}

async function deletePcEntries({ targetPaths = [] } = {}) {
  let deletedCount = 0;
  const blocked = [];
  for (const rawTarget of Array.isArray(targetPaths) ? targetPaths : []) {
    const target = normalizeWinPath(rawTarget);
    if (!target || isProtectedSystemPath(target)) {
      blocked.push(rawTarget);
      continue;
    }
    if (!fs.existsSync(target)) continue;
    await fs.promises.rm(target, { recursive: true, force: true });
    deletedCount += 1;
  }
  if (deletedCount === 0 && blocked.length > 0) {
    return { ok: false, deletedCount: 0, message: 'No se pueden eliminar carpetas críticas o raíces del sistema.' };
  }
  return { ok: true, deletedCount, message: `${deletedCount} elemento(s) eliminado(s).` };
}

module.exports = {
  isProtectedSystemPath,
  sanitizePcEntryName,
  classifyPcEntryCategory,
  listPcDrivesAndQuickPaths,
  listPcDirectory,
  getPcFilePreview,
  createPcFolder,
  renamePcEntry,
  copyPcEntries,
  movePcEntries,
  deletePcEntries,
};
