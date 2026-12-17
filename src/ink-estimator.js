'use strict';

/**
 * Eco-solvent wide-format CMYK ink consumption estimator (ml, ml/m2 & channel breakdown)
 * designed for O(1) low-resource execution using tiny 48x48 / 32x32 thumbnail samples.
 *
 * Physical baseline at 100% single-channel-equivalent coverage:
 *   Total Ink (ml) = Area (m2) * (Sum(C,M,Y,K) / 100) * BaseRate(ml/m2) * calibrationFactor
 */
const MATERIAL_INK_ML_PER_SQM = Object.freeze({
  EC: 9.0,
  LC: 10.5,
  LT: 12.5,
  BL: 14.5,
  VN: 11.5,
  VM: 10.5,
  TL: 11.0,
  DTF: 15.0,
  SUB: 9.5,
  OTRO: 10.5,
});

function resolveInkMaterialCode(raw) {
  const s = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '');
  if (!s) return 'OTRO';
  for (const key of ['VN', 'VM', 'EC', 'LC', 'LT', 'BL', 'TL', 'DTF', 'SUB']) {
    if (s.startsWith(key)) return key;
  }
  return 'OTRO';
}

function getBaseInkRateMlPerSqm(materialCode = 'OTRO') {
  return MATERIAL_INK_ML_PER_SQM[resolveInkMaterialCode(materialCode)] || MATERIAL_INK_ML_PER_SQM.OTRO;
}

/**
 * Converts 8-bit sRGB pixel values into CMYK with Gray Component Replacement (GCR)
 * matching typical eco-solvent wide-format RIP behavior (replaces shared CMY gray with K).
 */
function rgbToCmykGcr(r, g, b, gcr = 0.72) {
  const nr = Math.max(0, Math.min(255, Number(r) || 0)) / 255;
  const ng = Math.max(0, Math.min(255, Number(g) || 0)) / 255;
  const nb = Math.max(0, Math.min(255, Number(b) || 0)) / 255;

  const kRaw = 1 - Math.max(nr, ng, nb);
  if (kRaw >= 0.999) {
    return { c: 0, m: 0, y: 0, k: 1 };
  }
  const c0 = 1 - nr;
  const m0 = 1 - ng;
  const y0 = 1 - nb;
  const minCmy = Math.min(c0, m0, y0);
  const k = Math.max(0, Math.min(1, minCmy * gcr));
  const sub = k;
  return {
    c: Math.max(0, Math.min(1, c0 - sub)),
    m: Math.max(0, Math.min(1, m0 - sub)),
    y: Math.max(0, Math.min(1, y0 - sub)),
    k,
  };
}

function pickDominantColorLabel({ cPct, mPct, yPct, kPct }) {
  const channels = [
    { name: 'Cyan', pct: cPct },
    { name: 'Magenta', pct: mPct },
    { name: 'Amarillo', pct: yPct },
    { name: 'Negro', pct: kPct },
  ].sort((a, b) => b.pct - a.pct);
  const top = channels[0];
  const second = channels[1];
  if (!top || top.pct < 4) return 'Blanco / Muy claro';
  if (top.pct - (second?.pct || 0) < 6) return 'Balanceado';
  return top.name;
}

/**
 * Estimates CMYK coverage % and eco-solvent ml from a raw RGB or RGBA pixel buffer.
 */
function estimateCmykInkFromRgbBuffer(
  rgbBuf,
  pixelCount = 0,
  { totalSqm = 0, materialCode = 'OTRO', calibrationFactor = 1.0, channels = 3, gcr = 0.72 } = {}
) {
  if (!rgbBuf || !rgbBuf.length) return null;
  const step = Math.max(3, Number(channels) || 3);
  const count = pixelCount > 0 ? Math.min(pixelCount, Math.floor(rgbBuf.length / step)) : Math.floor(rgbBuf.length / step);
  if (count <= 0) return null;

  let sumC = 0;
  let sumM = 0;
  let sumY = 0;
  let sumK = 0;

  for (let i = 0; i < count; i += 1) {
    const off = i * step;
    const { c, m, y, k } = rgbToCmykGcr(rgbBuf[off], rgbBuf[off + 1], rgbBuf[off + 2], gcr);
    sumC += c;
    sumM += m;
    sumY += y;
    sumK += k;
  }

  const cPct = Number(((sumC / count) * 100).toFixed(1));
  const mPct = Number(((sumM / count) * 100).toFixed(1));
  const yPct = Number(((sumY / count) * 100).toFixed(1));
  const kPct = Number(((sumK / count) * 100).toFixed(1));
  const totalCoveragePct = Number((cPct + mPct + yPct + kPct).toFixed(1));

  const cleanMat = resolveInkMaterialCode(materialCode);
  const baseRateMlPerSqm = getBaseInkRateMlPerSqm(cleanMat);
  const factor = Math.max(0.2, Math.min(4.0, Number(calibrationFactor) || 1.0));
  const mlPerSqm = Number(((totalCoveragePct / 100) * baseRateMlPerSqm * factor).toFixed(2));
  const sqm = Math.max(0, Number(totalSqm) || 0);
  const totalMl = Number((mlPerSqm * sqm).toFixed(1));

  const covDenom = totalCoveragePct > 0 ? totalCoveragePct : 1;
  const share = (pct) => (totalCoveragePct > 0 ? (pct / covDenom) * totalMl : 0);

  return {
    materialCode: cleanMat,
    baseRateMlPerSqm,
    cPct,
    mPct,
    yPct,
    kPct,
    totalCoveragePct,
    mlPerSqm,
    totalSqm: Number(sqm.toFixed(4)),
    totalMl,
    cMl: Number(share(cPct).toFixed(1)),
    mMl: Number(share(mPct).toFixed(1)),
    yMl: Number(share(yPct).toFixed(1)),
    kMl: Number(share(kPct).toFixed(1)),
    dominantColor: pickDominantColorLabel({ cPct, mPct, yPct, kPct }),
    source: 'webp_gcr',
  };
}

/**
 * Computes CMYK ink estimate from an image/WebP file using a tiny 48x48 downscale (<2 ms).
 */
async function estimateCmykInkFromImageFile(
  imagePath,
  { totalSqm = 0, materialCode = 'OTRO', calibrationFactor = 1.0, sharpInstance = null } = {}
) {
  const cleanPath = String(imagePath || '').trim();
  if (!cleanPath) return null;
  let sharpFn = sharpInstance;
  if (!sharpFn) {
    try {
      sharpFn = require('sharp');
    } catch {
      sharpFn = null;
    }
  }
  if (!sharpFn) return null;
  try {
    const { data, info } = await sharpFn(cleanPath)
      .resize(48, 48, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const channels = Number(info?.channels || 3);
    const pixels = Number(info?.width || 48) * Number(info?.height || 48);
    return estimateCmykInkFromRgbBuffer(data, pixels, {
      totalSqm,
      materialCode,
      calibrationFactor,
      channels,
    });
  } catch {
    return null;
  }
}

module.exports = {
  MATERIAL_INK_ML_PER_SQM,
  resolveInkMaterialCode,
  getBaseInkRateMlPerSqm,
  rgbToCmykGcr,
  estimateCmykInkFromRgbBuffer,
  estimateCmykInkFromImageFile,
};
