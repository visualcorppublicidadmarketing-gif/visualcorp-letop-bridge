const fs = require('node:fs');
const path = require('node:path');

const MATERIAL_CODES = {
  vn: 'Vinil adhesivo',
  ec: 'Lona económica',
  lc: 'Lona de campaña',
  bl: 'Backlight caja de luz',
  tl: 'Traslúcida',
  micro: 'Microperforado',
  dtf: 'DTF Textil',
  canvas: 'Canvas',
  lona: 'Lona',
};

function getLocalQueueDateKey(date = new Date()) {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Guayaquil',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(date);
  } catch {
    const d = new Date(date.getTime() - 5 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
}

function normalizeToken(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ');
}

function titleCaseName(value) {
  const cleaned = normalizeToken(value).toLowerCase();
  if (!cleaned) return '';
  return cleaned.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
}

/**
 * Parses filenames following Visual Corp's strict convention:
 *   <material> <nombre> <ancho>x<alto> <asesor> (<N>V)
 * Examples:
 *   "vn foto recuerdo 40x50 jessy (3V).tif"
 *   "ec se alquila 100x100 vicky (10V).tif"
 *   "bl farmacia menu 60x90 pedro (2V).pdf"
 */
function parseArtFilename(fileName) {
  const rawName = String(fileName || '').trim();
  const ext = path.extname(rawName).toLowerCase();
  const stem = normalizeToken(path.basename(rawName, ext));

  let copies = 1;
  let working = stem;
  const copiesMatch = working.match(/\(\s*(\d{1,4})\s*[vV]\s*\)\s*$/);
  if (copiesMatch) {
    copies = Math.max(1, Math.min(9999, Number(copiesMatch[1]) || 1));
    working = working.slice(0, copiesMatch.index).trim();
  }

  let materialCode = '';
  let materialLabel = '';
  const firstSpaceIdx = working.indexOf(' ');
  if (firstSpaceIdx > 0) {
    const candidate = working.slice(0, firstSpaceIdx).toLowerCase();
    if (Object.prototype.hasOwnProperty.call(MATERIAL_CODES, candidate)) {
      materialCode = candidate;
      materialLabel = MATERIAL_CODES[candidate];
      working = working.slice(firstSpaceIdx + 1).trim();
    }
  }

  let widthCm = null;
  let heightCm = null;
  let advisorName = '';
  let jobTitle = working;

  const dimRegex = /(?:^|\s)(\d+(?:[.,]\d+)?)\s*[xX×]\s*(\d+(?:[.,]\d+)?)(?:\s+(.*))?$/;
  const dimMatch = working.match(dimRegex);
  if (dimMatch) {
    const w = Number(String(dimMatch[1]).replace(',', '.'));
    const h = Number(String(dimMatch[2]).replace(',', '.'));
    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
      widthCm = Number(w.toFixed(2));
      heightCm = Number(h.toFixed(2));
    }
    const beforeDim = working.slice(0, dimMatch.index).trim();
    const afterDim = normalizeToken(dimMatch[3] || '');
    if (beforeDim) {
      jobTitle = beforeDim;
    }
    if (afterDim) {
      const advisorToken = afterDim.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ0-9 _-]/g, '').trim();
      if (advisorToken) {
        advisorName = titleCaseName(advisorToken.split(' ')[0]);
      }
    }
  }

  const totalSqm =
    widthCm !== null && heightCm !== null
      ? Number((((widthCm / 100) * (heightCm / 100)) * copies).toFixed(4))
      : null;

  return {
    fileName: rawName,
    ext,
    stem,
    materialCode,
    materialLabel,
    jobTitle: jobTitle || stem,
    widthCm,
    heightCm,
    copies,
    totalSqm,
    advisorName,
    strictMatched: Boolean(materialCode && widthCm !== null && heightCm !== null),
  };
}

function matchPcRoleMapping(mappings = [], candidates = []) {
  const list = Array.isArray(mappings) ? mappings : [];
  const cleanCandidates = candidates
    .map((c) => String(c || '').trim().toLowerCase())
    .filter(Boolean);
  if (!cleanCandidates.length || !list.length) return null;

  for (const cand of cleanCandidates) {
    const exact = list.find(
      (m) => m && m.active !== false && String(m.hostname_pattern || m.hostnamePattern || '').trim().toLowerCase() === cand
    );
    if (exact) return exact;
  }
  for (const cand of cleanCandidates) {
    const partial = list.find((m) => {
      if (!m || m.active === false) return false;
      const pat = String(m.hostname_pattern || m.hostnamePattern || '').trim().toLowerCase();
      return pat.length >= 3 && (cand.includes(pat) || pat.includes(cand));
    });
    if (partial) return partial;
  }
  return null;
}

/**
 * Resolves automatic designer, advisor and searchable tags from filename + origin PC/owner.
 * Supports future `assignment_mode === 'dynamic_pool'` by keeping designer and advisor decoupled.
 */
function resolveOriginTags({
  parsed,
  sourceHostname = '',
  sourceOwner = '',
  pcRoleMappings = [],
  fallbackDesigner = '',
  fallbackAdvisor = '',
} = {}) {
  const p = parsed || {};
  const ownerShort = String(sourceOwner || '').includes('\\')
    ? String(sourceOwner).split('\\').pop().trim()
    : String(sourceOwner || '').trim();

  const matched = matchPcRoleMapping(pcRoleMappings, [sourceHostname, ownerShort, sourceOwner]);
  const assignmentMode = String(matched?.assignment_mode || matched?.assignmentMode || 'paired').trim();

  const designerName = titleCaseName(
    matched?.designer_name || matched?.designerName || fallbackDesigner || ownerShort || ''
  );

  let advisorName = titleCaseName(p.advisorName || '');
  if (!advisorName && assignmentMode !== 'dynamic_pool') {
    advisorName = titleCaseName(
      matched?.default_advisor_name || matched?.defaultAdvisorName || fallbackAdvisor || ''
    );
  }

  const tags = [];
  const pushTag = (tag) => {
    const clean = String(tag || '').trim();
    if (clean && !tags.includes(clean)) tags.push(clean);
  };

  if (p.materialCode) pushTag(p.materialCode.toUpperCase());
  if (p.materialLabel) pushTag(p.materialLabel);
  if (p.widthCm && p.heightCm) pushTag(`${p.widthCm}x${p.heightCm} cm`);
  if (p.copies > 1) pushTag(`${p.copies}V`);
  if (advisorName) pushTag(`Asesor: ${advisorName}`);
  if (designerName) pushTag(`Diseño: ${designerName}`);
  if (sourceHostname) pushTag(`PC: ${sourceHostname}`);
  if (assignmentMode === 'dynamic_pool') pushTag('Pool dinámico');

  return {
    designerName,
    advisorName,
    assignmentMode,
    tags,
  };
}

/**
 * Fast binary TIFF header reader (first 64 KB only) so multi-GB CMYK TIFFs
 * yield pixel dimensions, DPI and color space without loading into RAM.
 */
function readTiffHeaderFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;
  const byteOrder = buf.toString('ascii', 0, 2);
  let le = false;
  if (byteOrder === 'II') le = true;
  else if (byteOrder === 'MM') le = false;
  else return null;

  const readU16 = (off) => (off + 2 <= buf.length ? (le ? buf.readUInt16LE(off) : buf.readUInt16BE(off)) : 0);
  const readU32 = (off) => (off + 4 <= buf.length ? (le ? buf.readUInt32LE(off) : buf.readUInt32BE(off)) : 0);

  const magic = readU16(2);
  if (magic !== 42) return null;

  const ifdOffset = readU32(4);
  if (!ifdOffset || ifdOffset + 2 > buf.length) return null;

  const entryCount = readU16(ifdOffset);
  const meta = {
    format: 'tiff',
    endian: le ? 'LE' : 'BE',
    widthPx: null,
    heightPx: null,
    dpiX: null,
    dpiY: null,
    resolutionUnit: 2,
    colorSpace: null,
    bitsPerSample: null,
  };

  const readRational = (valOffset) => {
    if (valOffset <= 0 || valOffset + 8 > buf.length) return null;
    const num = readU32(valOffset);
    const den = readU32(valOffset + 4);
    if (!den) return null;
    return Number((num / den).toFixed(2));
  };

  for (let i = 0; i < entryCount; i += 1) {
    const entryOff = ifdOffset + 2 + i * 12;
    if (entryOff + 12 > buf.length) break;
    const tag = readU16(entryOff);
    const type = readU16(entryOff + 2);
    const count = readU32(entryOff + 4);
    const rawVal = type === 3 && count === 1 ? readU16(entryOff + 8) : readU32(entryOff + 8);

    if (tag === 256) meta.widthPx = rawVal;
    else if (tag === 257) meta.heightPx = rawVal;
    else if (tag === 258 && count === 1) meta.bitsPerSample = rawVal;
    else if (tag === 262) {
      if (rawVal === 2) meta.colorSpace = 'RGB';
      else if (rawVal === 5) meta.colorSpace = 'CMYK';
      else if (rawVal === 0 || rawVal === 1) meta.colorSpace = 'GRAY';
    } else if (tag === 282 && type === 5) {
      meta.dpiX = readRational(readU32(entryOff + 8));
    } else if (tag === 283 && type === 5) {
      meta.dpiY = readRational(readU32(entryOff + 8));
    } else if (tag === 296) {
      meta.resolutionUnit = rawVal;
    }
  }

  if (meta.dpiX && meta.resolutionUnit === 3) {
    meta.dpiX = Number((meta.dpiX * 2.54).toFixed(2));
  }
  if (meta.dpiY && meta.resolutionUnit === 3) {
    meta.dpiY = Number((meta.dpiY * 2.54).toFixed(2));
  }

  if (meta.widthPx && meta.dpiX && meta.dpiX > 0) {
    meta.realWidthCm = Number(((meta.widthPx / meta.dpiX) * 2.54).toFixed(2));
  }
  if (meta.heightPx && meta.dpiY && meta.dpiY > 0) {
    meta.realHeightCm = Number(((meta.heightPx / meta.dpiY) * 2.54).toFixed(2));
  }

  return meta;
}

function readTiffHeaderMeta(filePath) {
  try {
    const ext = path.extname(String(filePath || '')).toLowerCase();
    if (ext !== '.tif' && ext !== '.tiff') return null;
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(65536);
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
      return readTiffHeaderFromBuffer(buf.subarray(0, bytesRead));
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

module.exports = {
  MATERIAL_CODES,
  getLocalQueueDateKey,
  parseArtFilename,
  matchPcRoleMapping,
  resolveOriginTags,
  readTiffHeaderFromBuffer,
  readTiffHeaderMeta,
};
