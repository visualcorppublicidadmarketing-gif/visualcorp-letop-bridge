const fs = require('fs');
const path = require('path');
const { classifyRipLogSeverity } = require('./locale-parser');

const STANDARD_RIP_ROOTS = [
  'C:\\PrintExp',
  'C:\\Hosonsoft',
  'C:\\BYHX',
  'C:\\PrintManager',
  'C:\\Maintop',
  'D:\\PrintExp',
  'D:\\BYHX',
];

const LOG_SUBDIRS = ['Log', 'Logs', 'History', 'Data'];

function parseRipLogLine(rawLine, sourceLabel = 'RIP') {
  const line = String(rawLine || '').trim();
  if (!line || line.length < 4 || /^[-=*_]{4,}$/.test(line)) {
    return null;
  }

  let timestampText = '';
  const tsMatch = line.match(/(\d{4}[-/]\d{2}[-/]\d{2}[T\s]\d{2}:\d{2}:\d{2}|\d{2}[-/]\d{2}[-/]\d{4}\s+\d{2}:\d{2}:\d{2}|\b\d{2}:\d{2}:\d{2}\b)/);
  if (tsMatch) {
    timestampText = tsMatch[1].trim();
  }

  let fileName = '';
  const quotedFileMatch = line.match(/["']([^"'\r\n]{2,140}\.(?:prn|prt|tif|tiff|jpg|jpeg|png|pdf|eps))["']/i);
  const pathFileMatch = line.match(/(?:[A-Za-z]:\\|\\\\)[^<>:"/|?*\r\n]{2,180}\.(?:prn|prt|tif|tiff|jpg|jpeg|png|pdf|eps)/i);
  const tokenFileMatch = line.match(/\b([^\s"'=,:;<>|?*\\/]{1,120}\.(?:prn|prt|tif|tiff|jpg|jpeg|png|pdf|eps))\b/i);
  const matchedFile = quotedFileMatch?.[1] || pathFileMatch?.[0] || tokenFileMatch?.[1] || '';
  if (matchedFile) {
    fileName = path.basename(matchedFile.trim());
  }

  let dimensionsText = '';
  const dimMatch = line.match(/(\d+(?:\.\d+)?\s*[xX×*]\s*\d+(?:\.\d+)?\s*(?:cm|mm|m|px)?)/);
  if (dimMatch) {
    dimensionsText = dimMatch[1].replace(/\s+/g, '');
  }

  let areaText = '';
  const areaMatch = line.match(/(?:area|sqm|m2|m²)\s*[:=]?\s*(\d+(?:\.\d+)?)/i)
    || line.match(/(\d+(?:\.\d+)?)\s*(?:sqm|m2|m²)\b/i);
  if (areaMatch) {
    areaText = `${areaMatch[1]} m²`;
  }

  const level = classifyRipLogSeverity(line);

  const looksRelevant = Boolean(
    timestampText
    || fileName
    || dimensionsText
    || areaText
    || level !== 'info'
    || /\b(print|printed|printing|job|start|finish|complete|completed|rip|maintop|printexp|byhx|pass|speed)\b/i.test(line)
  );
  if (!looksRelevant) return null;

  return {
    source: sourceLabel,
    timestampText: timestampText || '—',
    fileName: fileName || '',
    dimensionsText,
    areaText,
    level,
    raw: line.slice(0, 320),
  };
}

function safeIsDir(dirPath) {
  try {
    return Boolean(dirPath) && fs.existsSync(dirPath) && fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

function discoverRipLogPaths(options = {}) {
  const exePath = String(options.exePath || '').trim();
  const watchFolders = Array.isArray(options.watchFolders) ? options.watchFolders : [];
  const candidateRoots = [];

  if (exePath) {
    const exeDir = path.dirname(exePath);
    if (exeDir && exeDir !== '.') candidateRoots.push(exeDir);
  }
  for (const root of STANDARD_RIP_ROOTS) {
    candidateRoots.push(root);
  }

  const logDirSet = new Set();
  const prnDirSet = new Set();

  for (const root of candidateRoots) {
    if (safeIsDir(root)) {
      prnDirSet.add(root);
      logDirSet.add(root);
    }
    for (const sub of LOG_SUBDIRS) {
      const candidate = path.join(root, sub);
      if (safeIsDir(candidate)) {
        logDirSet.add(candidate);
      }
    }
  }

  for (const wf of watchFolders) {
    const clean = String(wf || '').trim();
    if (safeIsDir(clean)) {
      prnDirSet.add(clean);
    }
  }

  return {
    logDirs: Array.from(logDirSet),
    prnDirs: Array.from(prnDirSet),
  };
}

function inferSourceLabel(filePath) {
  const lower = String(filePath || '').toLowerCase();
  if (lower.includes('printexp') || lower.includes('hoson')) return 'Hosonsoft PrintExp';
  if (lower.includes('byhx') || lower.includes('printmanager')) return 'BYHX / PrintManager';
  if (lower.includes('maintop')) return 'Maintop RIP';
  if (lower.includes('letop')) return 'Letop';
  return path.basename(path.dirname(filePath)) || 'RIP Disco';
}

function readTailText(filePath, maxBytes = 65536) {
  const stat = fs.statSync(filePath);
  const size = stat.size;
  if (size <= 0) return '';
  const readSize = Math.min(size, maxBytes);
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(readSize);
    fs.readSync(fd, buf, 0, readSize, size - readSize);
    return buf.toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}

function readRecentRipDiskLogs(options = {}) {
  const maxEntries = Math.max(5, Math.min(100, Number(options.maxEntries) || 30));
  const nowMs = Date.now();
  const logMaxAgeMs = 7 * 24 * 60 * 60 * 1000;
  const prnMaxAgeMs = 48 * 60 * 60 * 1000;

  const { logDirs, prnDirs } = discoverRipLogPaths(options);
  const candidateLogFiles = [];
  const prnFiles = [];
  const seenPrn = new Set();

  for (const dir of logDirs) {
    try {
      const dirents = fs.readdirSync(dir, { withFileTypes: true }).slice(0, 200);
      for (const d of dirents) {
        if (!d.isFile()) continue;
        const ext = path.extname(d.name).toLowerCase();
        if (!['.log', '.txt', '.csv'].includes(ext)) continue;
        const fullPath = path.join(dir, d.name);
        try {
          const st = fs.statSync(fullPath);
          if (st.size <= 0 || nowMs - st.mtimeMs > logMaxAgeMs) continue;
          candidateLogFiles.push({ fullPath, mtimeMs: st.mtimeMs, source: inferSourceLabel(fullPath) });
        } catch {
          // ignore unreadable entry
        }
      }
    } catch {
      // ignore inaccessible directory
    }
  }

  for (const dir of prnDirs) {
    try {
      const dirents = fs.readdirSync(dir, { withFileTypes: true }).slice(0, 200);
      for (const d of dirents) {
        if (!d.isFile()) continue;
        if (path.extname(d.name).toLowerCase() !== '.prn') continue;
        const fullPath = path.join(dir, d.name);
        if (seenPrn.has(fullPath.toLowerCase())) continue;
        seenPrn.add(fullPath.toLowerCase());
        try {
          const st = fs.statSync(fullPath);
          if (nowMs - st.mtimeMs > prnMaxAgeMs) continue;
          prnFiles.push({
            name: d.name,
            fullPath,
            sizeBytes: st.size,
            modifiedAt: new Date(st.mtimeMs).toISOString(),
            mtimeMs: st.mtimeMs,
          });
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  }

  candidateLogFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
  prnFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);

  const entries = [];
  const sourcesSet = new Set();
  for (const lf of candidateLogFiles.slice(0, 4)) {
    sourcesSet.add(lf.source);
    try {
      const text = readTailText(lf.fullPath);
      const lines = text.split(/\r?\n/).reverse();
      for (const line of lines) {
        const parsed = parseRipLogLine(line, lf.source);
        if (!parsed) continue;
        parsed.logFile = path.basename(lf.fullPath);
        entries.push(parsed);
        if (entries.length >= maxEntries) break;
      }
    } catch {
      // ignore unreadable log
    }
    if (entries.length >= maxEntries) break;
  }

  return {
    scannedDirs: logDirs,
    sourcesFound: Array.from(sourcesSet),
    entries: entries.slice(0, maxEntries),
    prnFiles: prnFiles.slice(0, 20).map(({ mtimeMs, ...rest }) => rest),
  };
}

function isLikelyNetworkPath(rawPath) {
  const s = String(rawPath || '').trim();
  if (!s) return false;
  return s.startsWith('\\\\');
}

async function readTailTextAsync(filePath, maxBytes = 65536) {
  const st = await fs.promises.stat(filePath);
  const size = st.size;
  if (size <= 0) return '';
  const readSize = Math.min(size, maxBytes);
  const fh = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(readSize);
    await fh.read(buf, 0, readSize, size - readSize);
    return buf.toString('utf8');
  } finally {
    await fh.close();
  }
}

async function readRecentRipDiskLogsAsync(options = {}) {
  const maxEntries = Math.max(5, Math.min(100, Number(options.maxEntries) || 30));
  const nowMs = Date.now();
  const logMaxAgeMs = 7 * 24 * 60 * 60 * 1000;
  const prnMaxAgeMs = 48 * 60 * 60 * 1000;

  const { logDirs, prnDirs } = discoverRipLogPaths({
    exePath: isLikelyNetworkPath(options.exePath) ? '' : options.exePath,
    watchFolders: (Array.isArray(options.watchFolders) ? options.watchFolders : []).filter((p) => !isLikelyNetworkPath(p)),
  });

  const candidateLogFiles = [];
  const prnFiles = [];
  const seenPrn = new Set();

  for (const dir of logDirs) {
    if (isLikelyNetworkPath(dir)) continue;
    try {
      const dirents = (await fs.promises.readdir(dir, { withFileTypes: true })).slice(0, 200);
      for (const d of dirents) {
        if (!d.isFile()) continue;
        const ext = path.extname(d.name).toLowerCase();
        if (!['.log', '.txt', '.csv'].includes(ext)) continue;
        const fullPath = path.join(dir, d.name);
        try {
          const st = await fs.promises.stat(fullPath);
          if (st.size <= 0 || nowMs - st.mtimeMs > logMaxAgeMs) continue;
          candidateLogFiles.push({ fullPath, mtimeMs: st.mtimeMs, source: inferSourceLabel(fullPath) });
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  }

  for (const dir of prnDirs) {
    if (isLikelyNetworkPath(dir)) continue;
    try {
      const dirents = (await fs.promises.readdir(dir, { withFileTypes: true })).slice(0, 200);
      for (const d of dirents) {
        if (!d.isFile()) continue;
        if (path.extname(d.name).toLowerCase() !== '.prn') continue;
        const fullPath = path.join(dir, d.name);
        if (seenPrn.has(fullPath.toLowerCase())) continue;
        seenPrn.add(fullPath.toLowerCase());
        try {
          const st = await fs.promises.stat(fullPath);
          if (nowMs - st.mtimeMs > prnMaxAgeMs) continue;
          prnFiles.push({
            name: d.name,
            fullPath,
            sizeBytes: st.size,
            modifiedAt: new Date(st.mtimeMs).toISOString(),
            mtimeMs: st.mtimeMs,
          });
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  }

  candidateLogFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
  prnFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);

  const entries = [];
  const sourcesSet = new Set();
  for (const lf of candidateLogFiles.slice(0, 4)) {
    sourcesSet.add(lf.source);
    try {
      const text = await readTailTextAsync(lf.fullPath);
      const lines = text.split(/\r?\n/).reverse();
      for (const line of lines) {
        const parsed = parseRipLogLine(line, lf.source);
        if (!parsed) continue;
        parsed.logFile = path.basename(lf.fullPath);
        entries.push(parsed);
        if (entries.length >= maxEntries) break;
      }
    } catch {
      // ignore
    }
    if (entries.length >= maxEntries) break;
  }

  return {
    scannedDirs: logDirs,
    sourcesFound: Array.from(sourcesSet),
    entries: entries.slice(0, maxEntries),
    prnFiles: prnFiles.slice(0, 20).map(({ mtimeMs, ...rest }) => rest),
  };
}

module.exports = {
  STANDARD_RIP_ROOTS,
  parseRipLogLine,
  discoverRipLogPaths,
  readRecentRipDiskLogs,
  readRecentRipDiskLogsAsync,
};
