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
  }

  configure(foldersList = []) {
    this.stop();
    this.folders = sanitizeHotFolders(foldersList).filter((f) => f.enabled);
    this.knownByFolder.clear();
    if (!this.folders.length) return;

    // Seed existing files without emitting notifications for old files
    for (const folder of this.folders) {
      this.knownByFolder.set(folder.dirPath, this.#scanDirNames(folder.dirPath));
    }

    this.timer = setInterval(() => {
      this.pollOnce();
    }, 5000);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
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

module.exports = {
  PRINT_DESIGN_EXTENSIONS,
  isPrintDesignFile,
  sanitizeHotFolders,
  HotFolderWatcher,
};
