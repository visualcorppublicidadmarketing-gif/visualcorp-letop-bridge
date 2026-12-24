const VALID_POSITIONS = new Set(['top-right', 'right-center', 'top-left', 'left-center']);

const DEFAULT_WIDGET_CONFIG = {
  enabled: false,
  position: 'top-right',
  autoHide: true,
  pinned: false,
  scopeMode: 'auto',
  activeDesigner: 'Jonathan',
  topSafeOffset: 48,
  groups: [
    { advisor: 'Vicky', designer: 'Jonathan' },
  ],
};

function stripDiacritics(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeToken(value) {
  return String(value || '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstWord(value) {
  return normalizeToken(value).split(' ')[0] || '';
}

function normalizeGroups(groups) {
  if (!Array.isArray(groups)) return DEFAULT_WIDGET_CONFIG.groups.map((g) => ({ ...g }));
  const cleaned = [];
  const seen = new Set();
  for (const row of groups) {
    const advisor = normalizeToken(row?.advisor || '');
    const designer = normalizeToken(row?.designer || '');
    if (!advisor || !designer) continue;
    const key = `${advisor.toLowerCase()}->${designer.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push({ advisor, designer });
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_WIDGET_CONFIG.groups.map((g) => ({ ...g }));
}

function normalizeWidgetConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const position = VALID_POSITIONS.has(src.position) ? src.position : DEFAULT_WIDGET_CONFIG.position;
  const rawOffset = Number(src.topSafeOffset);
  const topSafeOffset = Number.isFinite(rawOffset)
    ? Math.max(36, Math.min(240, Math.round(rawOffset)))
    : DEFAULT_WIDGET_CONFIG.topSafeOffset;
  const activeDesigner = normalizeToken(src.activeDesigner || '') || DEFAULT_WIDGET_CONFIG.activeDesigner;
  const scopeMode = src.scopeMode === 'all' || src.scopeMode === 'group' ? src.scopeMode : 'auto';
  return {
    enabled: Boolean(src.enabled),
    position,
    autoHide: src.autoHide !== false,
    pinned: Boolean(src.pinned),
    scopeMode,
    activeDesigner,
    topSafeOffset,
    groups: normalizeGroups(src.groups),
  };
}

function computeWidgetBounds({
  workArea,
  position = 'top-right',
  expanded = false,
  width = 328,
  height = 490,
  peekWidth = 10,
  topSafeOffset = 48,
}) {
  const wa = workArea || { x: 0, y: 0, width: 1366, height: 768 };
  const safePos = VALID_POSITIONS.has(position) ? position : 'top-right';
  const safeOffset = Math.max(36, Math.min(240, Math.round(Number(topSafeOffset) || 48)));
  const isLeft = safePos === 'top-left' || safePos === 'left-center';
  const isCenter = safePos === 'right-center' || safePos === 'left-center';

  const targetWidth = expanded ? Math.min(width, Math.max(240, wa.width - 16)) : peekWidth;
  const maxHeight = Math.max(260, wa.height - safeOffset - 16);
  const targetHeight = Math.min(height, maxHeight);

  const x = isLeft
    ? wa.x
    : wa.x + wa.width - targetWidth;
  const y = isCenter
    ? wa.y + Math.max(safeOffset, Math.round((wa.height - targetHeight) / 2))
    : wa.y + safeOffset;

  return {
    x,
    y,
    width: targetWidth,
    height: targetHeight,
  };
}

function resolveDesignerForAdvisor(advisorName, groups) {
  const target = stripDiacritics(String(advisorName || '').trim().toLowerCase());
  if (!target) return '';
  const list = Array.isArray(groups) ? groups : DEFAULT_WIDGET_CONFIG.groups;
  for (const row of list) {
    const adv = stripDiacritics(String(row?.advisor || '').trim().toLowerCase());
    const des = normalizeToken(row?.designer || '');
    if (!adv || !des) continue;
    if (target.includes(adv) || adv.includes(target)) {
      return des;
    }
  }
  return '';
}

function filterJobsForDesigner(jobs, { activeDesigner = 'Todos', groups = [] } = {}) {
  const list = Array.isArray(jobs) ? jobs : [];
  const targetRaw = normalizeToken(activeDesigner);
  if (!targetRaw || /^todos$/i.test(targetRaw) || /^all$/i.test(targetRaw)) {
    return list;
  }
  const target = stripDiacritics(targetRaw.toLowerCase());
  return list.filter((job) => {
    const assigned = stripDiacritics(String(job?.assignedDesigner || '').toLowerCase());
    if (assigned && (assigned.includes(target) || target.includes(assigned))) {
      return true;
    }
    const mapped = stripDiacritics(resolveDesignerForAdvisor(job?.advisorName || '', groups).toLowerCase());
    return Boolean(mapped && (mapped.includes(target) || target.includes(mapped)));
  });
}

function inferMaterialAlias(text) {
  const normalized = stripDiacritics(String(text || '').toLowerCase());
  if (!normalized) return '';
  if (normalized.includes('vinil transparente')) return 'vinil_tr';
  if (normalized.includes('vinil reflectivo') || normalized.includes('reflectivo')) return 'reflectivo';
  if (normalized.includes('vinil mate')) return 'vinil_mate';
  if (normalized.includes('vinil')) return 'vinil';
  if (normalized.includes('microperforado') || /\bmicro\b/.test(normalized)) return 'micro';
  if (normalized.includes('op mate') || normalized.includes('lona mate')) return 'op';
  if (normalized.includes('lona ec') || normalized.includes('lona 13') || normalized.includes('lona premium') || /\blona\b/.test(normalized)) return 'ec';
  if (normalized.includes('traslucida')) return 'traslucida';
  if (normalized.includes('tela sintetica') || /\btela\b/.test(normalized)) return 'tela';
  if (normalized.includes('arenado')) return 'arenado';
  if (normalized.includes('backlight')) return 'backlight';
  if (normalized.includes('dtf')) return 'dtf';
  if (normalized.includes('sublim')) return 'subli';
  if (normalized.includes('laser')) return 'laser';
  return '';
}

function extractDimensionsFromText(text) {
  const match = String(text || '').match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*cm/i);
  if (!match) return null;
  return {
    widthCm: match[1].replace(',', '.').replace(/\.0+$/, ''),
    heightCm: match[2].replace(',', '.').replace(/\.0+$/, ''),
  };
}

function extractQuantityFromText(text) {
  const match = String(text || '').match(/(\d+)\s*(?:pieza|piezas|unid|unidades|pza|pzas)\b/i);
  if (!match) return null;
  const qty = Number(match[1]);
  return Number.isFinite(qty) && qty > 0 ? Math.round(qty) : null;
}

function buildWidgetTiffFilename(job) {
  const src = job && typeof job === 'object' ? job : {};
  const rawTitle = normalizeToken(src.title || '');
  const rawBatch = normalizeToken(src.batchName || '');
  const rawCustomer = normalizeToken(src.customer || '');
  const material = normalizeToken(src.materialCode || '').toLowerCase() || inferMaterialAlias(rawTitle);

  const dims = (src.widthCm && src.heightCm)
    ? {
        widthCm: String(src.widthCm).replace(',', '.').replace(/\.0+$/, ''),
        heightCm: String(src.heightCm).replace(',', '.').replace(/\.0+$/, ''),
      }
    : extractDimensionsFromText(rawTitle);

  const qty = (src.quantity !== undefined && src.quantity !== null && src.quantity !== '')
    ? Math.max(1, Math.round(Number(src.quantity) || 1))
    : extractQuantityFromText(rawTitle);

  const customerFirst = rawCustomer && !/^cliente por consultar$/i.test(rawCustomer) && !/^venta de mostrador$/i.test(rawCustomer)
    ? firstWord(rawCustomer)
    : '';
  const baseName = rawBatch || (rawTitle.split('·')[0] || '').trim();
  const labelParts = [];
  if (customerFirst && !stripDiacritics(baseName.toLowerCase()).includes(stripDiacritics(customerFirst.toLowerCase()))) {
    labelParts.push(customerFirst);
  }
  if (baseName) labelParts.push(baseName);
  const label = normalizeToken(labelParts.join(' ')).toLowerCase();

  const advisorFirst = firstWord(src.advisorName || '').toLowerCase();
  const code = normalizeToken(src.orderCode || src.code || '').toUpperCase();

  const parts = [];
  if (material) parts.push(material);
  if (label) parts.push(label);
  if (dims) parts.push(`${dims.widthCm}x${dims.heightCm}`);
  if (advisorFirst) parts.push(advisorFirst);
  if (qty && qty > 0) parts.push(`(${qty}v)`);
  if (code) parts.push(`(${code})`);
  return normalizeToken(parts.join(' '));
}

function extractOrderCodeFromFilename(filename) {
  const match = String(filename || '').match(/\(?\b(VC-\d{6}-[A-Z0-9]{4,8})\b\)?/i);
  return match ? match[1].toUpperCase() : null;
}

module.exports = {
  DEFAULT_WIDGET_CONFIG,
  normalizeWidgetConfig,
  computeWidgetBounds,
  resolveDesignerForAdvisor,
  filterJobsForDesigner,
  inferMaterialAlias,
  buildWidgetTiffFilename,
  extractOrderCodeFromFilename,
};
