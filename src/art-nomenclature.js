const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MATERIAL_CODES = {
  vn: 'Vinil adhesivo',
  vn_trans: 'Vinil transparente',
  vn_lam: 'Vinil laminado',
  vn_mate: 'Vinil mate',
  vn_arenado: 'Vinil arenado',
  vn_ref: 'Vinil reflectivo',
  vn_3d: 'Vinil impreso 3D',
  ec: 'Lona económica',
  ec_lam: 'Lona económica laminada',
  lc: 'Lona de campaña',
  lona: 'Lona',
  bl: 'Backlight caja de luz',
  tl: 'Lona traslúcida',
  micro: 'Microperforado',
  tela: 'Tela / Sintética',
  canvas: 'Lienzo / Canvas',
  papel: 'Papel fotográfico',
  dtf: 'DTF Textil',
};

// Ordered from longest/most specific phrase to shortest code
const MATERIAL_PREFIX_RULES = [
  { re: /^(?:vn|vin|vinil)\s*trans(?:parente)?\b/i, code: 'vn_trans' },
  { re: /^vntrans(?:parente)?\b/i, code: 'vn_trans' },
  { re: /^vinil\s+transparente\b/i, code: 'vn_trans' },
  { re: /^(?:vn|vin|vinil)\s*(?:lam(?:inado|inada)?|ldo)\b/i, code: 'vn_lam' },
  { re: /^vn(?:laminado|lam|ldo)\b/i, code: 'vn_lam' },
  { re: /^(?:vn|vin|vinil)\s*mate\b/i, code: 'vn_mate' },
  { re: /^op\s*mate\b/i, code: 'vn_mate' },
  { re: /^(?:vn\s+|vinil\s+)?arenado\b/i, code: 'vn_arenado' },
  { re: /^(?:vn\s+|vinil\s+)?reflectivo\b/i, code: 'vn_ref' },
  { re: /^vinil\s+impreso\s+3d\b/i, code: 'vn_3d' },
  { re: /^vn\s*3d\b/i, code: 'vn_3d' },
  { re: /^ec\s*(?:lam(?:inada|inado)?|ldo)\b/i, code: 'ec_lam' },
  { re: /^tela\s*(?:sintetica|sintética|solvente)?\b/i, code: 'tela' },
  { re: /^telasintetica\b/i, code: 'tela' },
  { re: /^back\s*film\b/i, code: 'bl' },
  { re: /^back\s*light\b/i, code: 'bl' },
  { re: /^lona\s*trasl[uú]cida\b/i, code: 'tl' },
  { re: /^lona\s*campa[nñ]a\b/i, code: 'lc' },
  { re: /^lona\s*(?:premium|standard|estandar|estándar)?\b/i, code: 'lona' },
  { re: /^lienzo\s*canva?s?\b/i, code: 'canvas' },
  { re: /^canva?s\b/i, code: 'canvas' },
  { re: /^(?:papel\s*fotogr[aá]fico|paper\s*blue)\b/i, code: 'papel' },
  { re: /^micro(?:perforad[oa]|s)?\b/i, code: 'micro' },
  { re: /^tras(?:l[uú]cida|l)?\b/i, code: 'tl' },
  { re: /^tl\b/i, code: 'tl' },
  { re: /^bl\b/i, code: 'bl' },
  { re: /^lc\b/i, code: 'lc' },
  { re: /^dtf\b/i, code: 'dtf' },
  { re: /^ecc?\b/i, code: 'ec' },
  { re: /^(?:vinil|vin|vn)\b/i, code: 'vn' },
  { re: /^(?:op|mate)\b/i, code: 'vn_mate' },
];

const KNOWN_ADVISOR_ALIASES = new Map([
  ['vic', 'Vicky'],
  ['vick', 'Vicky'],
  ['vicky', 'Vicky'],
  ['vicc', 'Vicky'],
  ['viccc', 'Vicky'],
  ['vicccc', 'Vicky'],
  ['viccccc', 'Vicky'],
  ['vicccccc', 'Vicky'],
  ['victoria', 'Vicky'],
  ['karla', 'Karla'],
  ['karala', 'Karla'],
  ['karl', 'Karla'],
  ['jessy', 'Jessy'],
  ['jessica', 'Jessica'],
  ['jesica', 'Jessica'],
  ['esteban', 'Esteban'],
  ['arianna', 'Arianna'],
  ['ariana', 'Arianna'],
  ['camila', 'Camila'],
  ['cami', 'Camila'],
  ['billy', 'Billy'],
  ['jonathan', 'Jonathan'],
  ['jona', 'Jonathan'],
  ['diana', 'Diana'],
  ['gonza', 'Gonza'],
  ['gonzalo', 'Gonza'],
  ['jefferson', 'Jefferson'],
  ['geovanny', 'Geovanny'],
  ['omar', 'Omar'],
  ['sandro', 'Sandro'],
  ['david', 'David'],
  ['pedro', 'Pedro'],
]);

const STUCK_PREFIX_CANDIDATES = [
  { prefix: 'vntransparente', code: 'vn_trans' },
  { prefix: 'vntrans', code: 'vn_trans' },
  { prefix: 'vnlaminado', code: 'vn_lam' },
  { prefix: 'vnlam', code: 'vn_lam' },
  { prefix: 'vnldo', code: 'vn_lam' },
  { prefix: 'tras', code: 'tl' },
  { prefix: 'micro', code: 'micro' },
  { prefix: 'ec', code: 'ec' },
  { prefix: 'vn', code: 'vn' },
  { prefix: 'bl', code: 'bl' },
  { prefix: 'lc', code: 'lc' },
  { prefix: 'tl', code: 'tl' },
];

const FINISH_TAG_RULES = [
  { re: /\bpvc\s*3\s*mm?\b/i, label: 'PVC 3mm' },
  { re: /\bcintra\s*(?:3\s*mm?|3m)?\b/i, label: 'Cintra 3mm' },
  { re: /\broll\s*-?\s*up\b/i, label: 'Roll Up' },
  { re: /\bfilo\s*a\s*filo\b/i, label: 'Filo a filo' },
  { re: /\b(?:laminad[oa]|lam|ldo)\b/i, label: 'Laminado' },
  { re: /\bojales\b/i, label: 'Ojales' },
  { re: /\bbolsillo\b/i, label: 'Bolsillo' },
  { re: /\btroquel(?:ado)?\b/i, label: 'Troquel' },
  { re: /\bespejo\b/i, label: 'Modo espejo' },
  { re: /\bcancela(?:o|do)\b/i, label: 'Cancelado' },
];

const NON_ADVISOR_TOKENS = new Set([
  'real', 'nuev', 'nuevo', 'nueva', 'final', 'hoy', 'urgente', 'urgnte', 'urgent', 'urg',
  'ahora', 'express', 'prioridad', 'ok', 'listo', 'impre', 'impresion', 'impresión',
  'pvc', '3mm', '3m', 'cintra', 'roll', 'up', 'filo', 'lam', 'ldo', 'laminado',
  'laminada', 'ojales', 'bolsillo', 'troquel', 'espejo', 'cancelao', 'cancelado',
  'am', 'pm', 'amm', 'pmm', 'hora', 'veces', 'v', 'giga', 'tif', 'tiff', 'jpg', 'png',
]);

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

function stripAccents(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function titleCaseName(value) {
  const cleaned = normalizeToken(value).toLowerCase();
  if (!cleaned) return '';
  return cleaned.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
}

function normalizeAdvisorAlias(token) {
  const clean = stripAccents(token).replace(/[^a-z0-9]/g, '');
  if (!clean) return '';
  if (KNOWN_ADVISOR_ALIASES.has(clean)) {
    return KNOWN_ADVISOR_ALIASES.get(clean);
  }
  if (/^vic{2,}$/.test(clean)) return 'Vicky';
  return '';
}

function detectMaterialPrefix(input) {
  const working = normalizeToken(input);
  for (const rule of MATERIAL_PREFIX_RULES) {
    const m = working.match(rule.re);
    if (m) {
      return {
        materialCode: rule.code,
        materialLabel: MATERIAL_CODES[rule.code] || rule.code.toUpperCase(),
        rest: normalizeToken(working.slice(m[0].length)),
      };
    }
  }

  // Stuck prefix followed directly by advisor alias (e.g. "ECKARLA", "ECKARALA", "ECDAVID", "VNKARLA")
  const firstWordMatch = working.match(/^([^\s]+)(?:\s+(.*))?$/);
  if (firstWordMatch) {
    const firstWord = stripAccents(firstWordMatch[1]).replace(/[^a-z]/g, '');
    const trailing = normalizeToken(firstWordMatch[2] || '');
    for (const { prefix, code } of STUCK_PREFIX_CANDIDATES) {
      if (firstWord.length > prefix.length + 1 && firstWord.startsWith(prefix)) {
        const tailToken = firstWord.slice(prefix.length);
        const mappedAdvisor = normalizeAdvisorAlias(tailToken);
        if (mappedAdvisor) {
          return {
            materialCode: code,
            materialLabel: MATERIAL_CODES[code] || code.toUpperCase(),
            rest: normalizeToken(`${mappedAdvisor} ${trailing}`),
          };
        }
      }
    }
  }

  // Fallback: detect compound material keywords anywhere inside early tokens
  const lower = stripAccents(working);
  if (/\b(?:vn\s*trans(?:parente)?|vntrans(?:parente)?|vinil\s+transparente)\b/.test(lower)) {
    return { materialCode: 'vn_trans', materialLabel: MATERIAL_CODES.vn_trans, rest: working };
  }
  if (/\b(?:vn\s*lam(?:inado)?|vnlaminado|vn\s*ldo|vnldo|vinil\s+laminado)\b/.test(lower)) {
    return { materialCode: 'vn_lam', materialLabel: MATERIAL_CODES.vn_lam, rest: working };
  }

  return { materialCode: '', materialLabel: '', rest: working };
}

function extractCopies(working) {
  let copies = 1;
  let foundCopies = false;
  let cleaned = working;
  // Matches "(3V)", "(164v)", "( 2 veces )", "(4 VECES)", "(2 V)" anywhere in stem
  const re = /\(\s*(\d{1,4})\s*(?:veces|v)\s*\)/gi;
  const matches = [...working.matchAll(re)];
  if (matches.length) {
    foundCopies = true;
    const nums = matches.map((m) => Math.max(1, Math.min(9999, Number(m[1]) || 1)));
    copies = nums[nums.length - 1];
    cleaned = normalizeToken(working.replace(re, ' '));
  } else {
    // Also accept unparenthesized copies such as "2V", "3 veces"
    const bareRe = /(?:^|\s)(\d{1,4})\s*(?:veces|v)(?=\s|$)/gi;
    const bareMatches = [...working.matchAll(bareRe)];
    if (bareMatches.length) {
      foundCopies = true;
      const nums = bareMatches.map((m) => Math.max(1, Math.min(9999, Number(m[1]) || 1)));
      copies = nums[nums.length - 1];
      cleaned = normalizeToken(working.replace(bareRe, ' '));
    }
  }
  return { copies, foundCopies, cleaned };
}

function extractDeliveryTime(working) {
  let deliveryTimeText = '';
  let cleaned = working;

  const patterns = [
    /\(\s*(?:hora\s*)?(\d{1,2})\s*(?:[:.\s]|y)\s*(\d{2})\s*(am+|pm+)\s*\)/i,
    /\(\s*(?:hora\s*)?(\d{1,2})\s*(am+|pm+)\s*\)/i,
    /\bhora\s+(\d{1,2})(?:[:.](\d{2}))?\s*(am+|pm+)?\b/i,
    /\b(\d{1,2})\s*y\s*(\d{2})\b/i,
    /\b(\d{1,2})\s*(am+|pm+)\b/i,
  ];

  for (const pat of patterns) {
    const m = cleaned.match(pat);
    if (m) {
      const hour = m[1];
      let min = '';
      let mer = '';
      if (m[3]) {
        min = m[2] || '00';
        mer = m[3];
      } else if (m[2] && /^\d{2}$/.test(m[2])) {
        min = m[2];
      } else if (m[2]) {
        mer = m[2];
      }
      const merNorm = mer ? ` ${mer[0].toUpperCase()}M` : '';
      deliveryTimeText = min ? `${hour}:${min}${merNorm}` : `${hour}${merNorm}`;
      cleaned = normalizeToken(cleaned.replace(pat, ' '));
      break;
    }
  }

  // Fallback empty parenthesis left behind e.g. "(6Y30)"
  if (!deliveryTimeText) {
    const m2 = cleaned.match(/\(\s*(\d{1,2})\s*[:.]\s*(\d{2})\s*\)/);
    if (m2) {
      deliveryTimeText = `${m2[1]}:${m2[2]}`;
      cleaned = normalizeToken(cleaned.replace(m2[0], ' '));
    }
  }

  return { deliveryTimeText, cleaned };
}

const CROCKFORD_B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function generateArtId() {
  const bytes = crypto.randomBytes(5);
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += CROCKFORD_B32[bytes[i] % CROCKFORD_B32.length];
  }
  return `ART-${code}`;
}

function extractArtId(fileName) {
  const clean = String(fileName || '').trim();
  if (!clean) return '';
  const m = clean.match(/(?:^|[^A-Za-z0-9])(ART[-_\s]?[A-Z0-9]{5,8})(?=[^A-Za-z0-9]|$)/i);
  if (!m) return '';
  return m[1].toUpperCase().replace(/[\s_]+/g, '-').slice(0, 20);
}

function sanitizeWinFilenamePart(value) {
  return String(value || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildStandardArtFilename({
  materialCode = '',
  title = '',
  widthCm = null,
  heightCm = null,
  advisorName = '',
  copies = 1,
  deliveryTimeText = '',
  finishTags = [],
  isUrgent = false,
  orderCode = '',
  artId = '',
  panelSuffix = '',
  ext = '.tif',
} = {}) {
  const parts = [];
  const mat = sanitizeWinFilenamePart(String(materialCode || '').toUpperCase().replace(/_/g, ' '));
  if (mat) parts.push(mat);

  if (isUrgent) parts.push('URGENTE');

  const cleanTitle = sanitizeWinFilenamePart(title) || 'ARTE FINAL';
  parts.push(cleanTitle.toUpperCase());

  const wNum = Number(widthCm);
  const hNum = Number(heightCm);
  if (Number.isFinite(wNum) && wNum > 0 && Number.isFinite(hNum) && hNum > 0) {
    const fmtDim = (n) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(1))));
    parts.push(`${fmtDim(wNum)}x${fmtDim(hNum)}`);
  }

  const adv = sanitizeWinFilenamePart(advisorName);
  if (adv) parts.push(adv.toUpperCase());

  const cp = Math.max(1, Math.min(9999, Math.round(Number(copies) || 1)));
  if (cp > 1) parts.push(`(${cp}V)`);

  const del = sanitizeWinFilenamePart(deliveryTimeText);
  if (del) parts.push(`(${del.toUpperCase()})`);

  if (Array.isArray(finishTags)) {
    for (const ft of finishTags) {
      const cleanFt = sanitizeWinFilenamePart(ft);
      if (cleanFt) parts.push(cleanFt.toUpperCase());
    }
  }

  const ps = sanitizeWinFilenamePart(panelSuffix);
  if (ps) parts.push(ps.toUpperCase());

  const ord = sanitizeWinFilenamePart(orderCode).toUpperCase();
  if (ord) parts.push(`[${ord}]`);

  const aid = sanitizeWinFilenamePart(artId).toUpperCase();
  if (aid) parts.push(`[${aid}]`);

  const safeBase = parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 175) || 'ARTE-FINAL';
  const cleanExt = ext.startsWith('.') ? ext.toLowerCase() : `.${String(ext || 'tif').toLowerCase()}`;
  return `${safeBase}${cleanExt}`;
}

function extractPosOrderCode(fileName) {
  const clean = String(fileName || '').trim();
  if (!clean) return '';
  const vcFull = clean.match(/(?:^|[^A-Za-z0-9])(VC[-_\s]?\d{6}[-_\s]?[A-Za-z0-9]{4,8})(?=[^A-Za-z0-9]|$)/i);
  if (vcFull) {
    return vcFull[1].toUpperCase().replace(/[\s_]+/g, '-').slice(0, 48);
  }
  const vcShort = clean.match(/(?:^|[^A-Za-z0-9])(VC[-_\s]?[A-Za-z0-9]{4,8})(?=[^A-Za-z0-9]|$)/i);
  if (vcShort) {
    return vcShort[1].toUpperCase().replace(/[\s_]+/g, '-').slice(0, 48);
  }
  const generic = clean.match(/(?:^|[^A-Za-z0-9])((?:ORD|VTA|VIS|GIGA|PED|COT|OT)[-_\s]?\d{2,6}(?:[-_][A-Za-z0-9]{1,8})?)(?=[^A-Za-z0-9]|$)/i);
  if (generic) {
    return generic[1].toUpperCase().replace(/[\s_]+/g, '-').slice(0, 48);
  }
  return '';
}

function evaluateArtPreflight(parsed = {}, tiffMeta = {}, sizeBytes = 0) {
  const warnings = [];
  if (tiffMeta?.colorSpace === 'RGB') {
    warnings.push('RGB detectado (recomendado CMYK)');
  }
  const dpi = Number(tiffMeta?.dpiX || 0);
  if (dpi > 0 && dpi < 72) {
    warnings.push(`Baja resolución (${dpi} DPI < 72)`);
  }
  const hasMeasure =
    (Number(parsed?.widthCm) > 0 && Number(parsed?.heightCm) > 0) ||
    (Number(tiffMeta?.realWidthCm) > 0 && Number(tiffMeta?.realHeightCm) > 0);
  if (!hasMeasure) {
    warnings.push('Sin medida en nombre ni TIFF');
  }
  if (Number(sizeBytes || 0) > 350 * 1024 * 1024) {
    warnings.push('Archivo pesado (> 350 MB)');
  }
  return warnings;
}

/**
 * Intelligent parser for Visual Corp's real filename variations in NEW ARTES FINALES
 * plus strict convention: <material> <nombre> <ancho>x<alto> <asesor> (<N>V)
 */
function parseArtFilename(fileName) {
  const rawName = String(fileName || '').trim();
  const ext = path.extname(rawName).toLowerCase();
  const stem = normalizeToken(path.basename(rawName, ext));

  // 0. POS Order / Sale Code & Traceable Art ID ([ART-7K4M2])
  const orderCode = extractPosOrderCode(stem);
  const artId = extractArtId(stem);

  // 1. Copies anywhere
  const copiesInfo = extractCopies(stem);
  let working = copiesInfo.cleaned;
  if (orderCode) {
    const esc = orderCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[-_\\s]?');
    working = normalizeToken(working.replace(new RegExp(`(?:\\[\\s*)?\\b${esc}\\b(?:\\s*\\])?`, 'gi'), ' '));
  }
  if (artId) {
    const escArt = artId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '[-_\\s]?');
    working = normalizeToken(working.replace(new RegExp(`(?:\\[\\s*)?\\b${escArt}\\b(?:\\s*\\])?`, 'gi'), ' '));
  }

  // 2. Urgency, Finishes & Operational Flags detection
  const isUrgent = /\b(?:urgente|urgnte|urgent|urg|express|prioridad|hoy)\b/i.test(stem);
  const isReprint = /\b(?:reimp(?:resion|rimir)?|correccion|corr|repo(?:sicion)?|reprint)\b/i.test(stem);
  const isMirror = /\b(?:espejo|mirror|invertid[oa]|reflejo|flipped)\b/i.test(stem);
  const isDoubleInk = /\b(?:doble\s*tinta|2x\s*tinta|double\s*ink|backlight|alta\s*densidad|doble\s*pasada|2\s*capas)\b/i.test(stem);
  const passMatch = stem.match(/\b(4|6|8|12)\s*(?:p|pass|pasadas?)\b/i);
  const passCount = passMatch ? Number(passMatch[1]) : null;
  const panelMatch = stem.match(/\b(\d{1,2})\s*(?:panos|paños|paneles|panels)\b|\bdividido\s*(?:en\s*)?(\d{1,2})\b/i);
  const panelCount = panelMatch ? Number(panelMatch[1] || panelMatch[2]) : null;
  let deliveryMode = '';
  if (/\b(?:instalar|instalacion|brandeo|rotulacion|montaje)\b/i.test(stem)) deliveryMode = 'instalacion';
  else if (/\b(?:envio|domicilio|motorizado|encomienda|servientrega|delivery)\b/i.test(stem)) deliveryMode = 'envio';
  else if (/\b(?:retiro|retira|local|tienda|mostrador)\b/i.test(stem)) deliveryMode = 'retiro';

  const finishTags = [];
  for (const rule of FINISH_TAG_RULES) {
    if (rule.re.test(stem) && !finishTags.includes(rule.label)) {
      finishTags.push(rule.label);
    }
  }

  // 3. Delivery time extraction (for clean title & display badge)
  const timeInfo = extractDeliveryTime(working);
  const deliveryTimeText = timeInfo.deliveryTimeText;
  working = timeInfo.cleaned;

  // 4. Material detection (compound first, stuck prefixes, single codes)
  const matInfo = detectMaterialPrefix(working);
  const materialCode = matInfo.materialCode;
  const materialLabel = matInfo.materialLabel;
  working = matInfo.rest || working;

  // 5. Dimensions WxH (accepts decimals with comma/dot, spaces around x, and optional units: mm, cm, m, mt, mts)
  let widthCm = null;
  let heightCm = null;
  let dimensionUnit = 'cm';
  let advisorName = '';
  let jobTitle = working;

  const dimRegex = /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:(mm|cm|mts?|m)\s*)?[xX×]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|mts?|m)?(?:\s+(.*))?$/i;
  const dimMatch = working.match(dimRegex);
  if (dimMatch) {
    const rawW = Number(String(dimMatch[1]).replace(',', '.'));
    const rawH = Number(String(dimMatch[3]).replace(',', '.'));
    const unitToken = String(dimMatch[4] || dimMatch[2] || 'cm').toLowerCase();
    let unitScale = 1;
    if (unitToken === 'm' || unitToken === 'mt' || unitToken === 'mts') {
      unitScale = 100;
      dimensionUnit = 'm';
    } else if (unitToken === 'mm') {
      unitScale = 0.1;
      dimensionUnit = 'mm';
    } else {
      unitScale = 1;
      dimensionUnit = 'cm';
    }
    const w = rawW * unitScale;
    const h = rawH * unitScale;
    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
      widthCm = Number(w.toFixed(2));
      heightCm = Number(h.toFixed(2));
    }
    const beforeDim = normalizeToken(working.slice(0, dimMatch.index));
    const afterDim = normalizeToken(dimMatch[5] || '');

    // Check advisor after dimensions first
    if (afterDim) {
      const afterTokens = afterDim.split(' ').filter(Boolean);
      for (const tok of afterTokens) {
        const alias = normalizeAdvisorAlias(tok);
        if (alias) {
          advisorName = alias;
          break;
        }
      }
      if (!advisorName) {
        for (const tok of afterTokens) {
          const stripped = stripAccents(tok).replace(/[^a-z0-9]/g, '');
          if (
            stripped &&
            stripped.length >= 2 &&
            !/^\d+$/.test(stripped) &&
            !NON_ADVISOR_TOKENS.has(stripped)
          ) {
            advisorName = titleCaseName(tok.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ0-9_-]/g, ''));
            break;
          }
        }
      }
    }

    // Also inspect tokens before dimensions for known team advisors (e.g. "KARLA comercial perez")
    if (beforeDim) {
      const beforeTokens = beforeDim.split(' ');
      const keptTokens = [];
      let extractedLeadingAdvisor = '';
      for (let i = 0; i < beforeTokens.length; i += 1) {
        const alias = normalizeAdvisorAlias(beforeTokens[i]);
        if (!advisorName && !extractedLeadingAdvisor && alias && beforeTokens.length >= 2) {
          extractedLeadingAdvisor = alias;
          continue;
        }
        keptTokens.push(beforeTokens[i]);
      }
      if (!advisorName && extractedLeadingAdvisor) {
        advisorName = extractedLeadingAdvisor;
      }
      jobTitle = normalizeToken(keptTokens.join(' ')) || beforeDim;
    }
  } else {
    // Non-strict filename without explicit dimensions: detect known advisor anywhere, preserve full title if no copies stripped
    for (const tok of working.split(' ')) {
      const alias = normalizeAdvisorAlias(tok);
      if (alias) {
        advisorName = alias;
        break;
      }
    }
    if (!materialCode && !copiesInfo.foundCopies && !deliveryTimeText) {
      jobTitle = stem;
    }
  }

  const totalSqm =
    widthCm !== null && heightCm !== null
      ? Number((((widthCm / 100) * (heightCm / 100)) * copiesInfo.copies).toFixed(4))
      : null;

  let parseConfidence = 0;
  if (materialCode) parseConfidence += 30;
  if (widthCm !== null && heightCm !== null) parseConfidence += 35;
  if (advisorName) parseConfidence += 20;
  if (copiesInfo.foundCopies) parseConfidence += 5;
  if (orderCode || artId) parseConfidence += 10;
  parseConfidence = Math.min(100, parseConfidence);

  const suggestedParts = [
    orderCode ? `[${orderCode}]` : null,
    materialCode || 'MAT',
    (jobTitle || stem).toUpperCase().replace(/\s+/g, ' ').trim(),
    widthCm !== null && heightCm !== null ? `${widthCm}x${heightCm}` : null,
    advisorName || null,
    copiesInfo.copies > 1 ? `(${copiesInfo.copies}V)` : null,
    deliveryTimeText ? deliveryTimeText : null,
    isUrgent ? 'URGENTE' : null,
  ].filter(Boolean);
  const suggestedStandardName = `${suggestedParts.join(' ')}${ext || '.tif'}`;

  return {
    fileName: rawName,
    ext,
    stem,
    orderCode,
    artId,
    materialCode,
    materialLabel,
    jobTitle: jobTitle || stem,
    widthCm,
    heightCm,
    dimensionUnit,
    copies: copiesInfo.copies,
    totalSqm,
    advisorName,
    isUrgent,
    isReprint,
    isMirror,
    isDoubleInk,
    passCount,
    panelCount,
    deliveryMode,
    deliveryTimeText,
    finishTags,
    parseConfidence,
    suggestedStandardName,
    strictMatched: Boolean(materialCode && widthCm !== null && heightCm !== null),
  };
}

function computeArtAging(detectedAt, status = 'pending', isUrgent = false, nowMs = Date.now()) {
  if (status === 'printed' || status === 'archived') {
    return { waitingMinutes: 0, waitingLabel: '', agingLevel: 'normal' };
  }
  const ts = Date.parse(String(detectedAt || ''));
  if (!Number.isFinite(ts)) {
    return {
      waitingMinutes: 0,
      waitingLabel: '',
      agingLevel: isUrgent ? 'urgent' : 'normal',
    };
  }
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60000));
  let waitingLabel = `${diffMin}m`;
  if (diffMin >= 1440) {
    const days = Math.floor(diffMin / 1440);
    const hrs = Math.floor((diffMin % 1440) / 60);
    waitingLabel = hrs > 0 ? `${days}d ${hrs}h` : `${days}d`;
  } else if (diffMin >= 60) {
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    waitingLabel = mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }

  let agingLevel = 'normal';
  if (isUrgent) agingLevel = 'urgent';
  else if (diffMin >= 1440) agingLevel = 'overdue';
  else if (diffMin >= 240) agingLevel = 'critical';
  else if (diffMin >= 120) agingLevel = 'attention';

  return { waitingMinutes: diffMin, waitingLabel, agingLevel };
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

const WINDOWS_SID_RE = /^(?:[A-Z]:)?S-1-\d+(?:-\d+)+$/i;

function sanitizeDesignerLabel(raw) {
  const s = String(raw || '').trim();
  if (!s || WINDOWS_SID_RE.test(s)) return '';
  return s;
}

function resolveOriginTags({
  parsed,
  sourceHostname = '',
  sourceOwner = '',
  pcRoleMappings = [],
  fallbackDesigner = '',
  fallbackAdvisor = '',
} = {}) {
  const p = parsed || {};
  const ownerShortRaw = String(sourceOwner || '').includes('\\')
    ? String(sourceOwner).split('\\').pop().trim()
    : String(sourceOwner || '').trim();
  const ownerShort = sanitizeDesignerLabel(ownerShortRaw);

  const matched = matchPcRoleMapping(pcRoleMappings, [sourceHostname, ownerShort, sourceOwner]);
  const assignmentMode = String(matched?.assignment_mode || matched?.assignmentMode || 'paired').trim();

  const designerName = titleCaseName(
    sanitizeDesignerLabel(matched?.designer_name || matched?.designerName)
    || sanitizeDesignerLabel(fallbackDesigner)
    || ownerShort
    || ''
  );

  let advisorName = normalizeAdvisorAlias(p.advisorName) || titleCaseName(p.advisorName || '');
  if (!advisorName && assignmentMode !== 'dynamic_pool') {
    const defAdv = matched?.default_advisor_name || matched?.defaultAdvisorName || fallbackAdvisor || '';
    advisorName = normalizeAdvisorAlias(defAdv) || titleCaseName(defAdv);
  }

  const tags = [];
  const pushTag = (tag) => {
    const clean = String(tag || '').trim();
    if (clean && !tags.includes(clean)) tags.push(clean);
  };

  if (p.orderCode) pushTag(p.orderCode);
  if (p.artId) pushTag(p.artId);
  if (p.isUrgent) pushTag('URGENTE');
  if (p.isReprint) pushTag('Reimpresión');
  if (p.isMirror) pushTag('Espejo');
  if (p.isDoubleInk) pushTag('Doble tinta');
  if (p.passCount) pushTag(`${p.passCount} pasadas`);
  if (p.panelCount && p.panelCount > 1) pushTag(`${p.panelCount} paños`);
  if (p.deliveryMode === 'instalacion') pushTag('Instalación');
  else if (p.deliveryMode === 'envio') pushTag('Envío');
  else if (p.deliveryMode === 'retiro') pushTag('Retiro local');
  if (p.materialCode) pushTag(p.materialCode.toUpperCase());
  if (p.materialLabel) pushTag(p.materialLabel);
  if (p.widthCm && p.heightCm) pushTag(`${p.widthCm}x${p.heightCm} cm`);
  if (p.copies > 1) pushTag(`${p.copies}V`);
  if (p.deliveryTimeText) pushTag(`Entrega ${p.deliveryTimeText}`);
  for (const ft of Array.isArray(p.finishTags) ? p.finishTags : []) {
    pushTag(ft);
  }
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

async function readTiffHeaderMetaAsync(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (ext !== '.tif' && ext !== '.tiff') return null;
  let fh = null;
  try {
    fh = await fs.promises.open(filePath, 'r');
    const buf = Buffer.alloc(65536);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    return readTiffHeaderFromBuffer(buf.subarray(0, bytesRead));
  } catch {
    return null;
  } finally {
    if (fh) {
      await fh.close().catch(() => {});
    }
  }
}

module.exports = {
  MATERIAL_CODES,
  getLocalQueueDateKey,
  normalizeAdvisorAlias,
  extractPosOrderCode,
  extractArtId,
  generateArtId,
  buildStandardArtFilename,
  evaluateArtPreflight,
  parseArtFilename,
  computeArtAging,
  matchPcRoleMapping,
  sanitizeDesignerLabel,
  resolveOriginTags,
  readTiffHeaderFromBuffer,
  readTiffHeaderMeta,
  readTiffHeaderMetaAsync,
};
