'use strict';

const path = require('node:path');
const { stripAccents, classifyRipLogSeverity } = require('./locale-parser');

function normalizeStem(rawName) {
  const base = path.basename(String(rawName || '').trim(), path.extname(String(rawName || '').trim()));
  return stripAccents(base)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenizeStem(rawName) {
  const norm = normalizeStem(rawName);
  if (!norm) return [];
  const stopWords = new Set(['final', 'arte', 'art', 'print', 'rip', 'copia', 'copy', 'ok', 'listo', 'para', 'imprimir']);
  return norm
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));
}

function matchPrnFilesToArts(artItems = [], prnFiles = []) {
  const arts = Array.isArray(artItems) ? artItems : [];
  const prns = Array.isArray(prnFiles) ? prnFiles : [];
  const byFileKey = {};
  const byFileName = {};
  let matchedCount = 0;

  if (!arts.length || !prns.length) {
    return { matchedCount: 0, byFileKey, byFileName };
  }

  const parsedPrns = prns.map((p) => ({
    raw: p,
    stem: normalizeStem(p?.name || p?.fullPath || ''),
    tokens: new Set(tokenizeStem(p?.name || p?.fullPath || '')),
  })).filter((p) => p.stem);

  for (const art of arts) {
    const fileName = String(art?.fileName || art?.file_name || '').trim();
    const jobTitle = String(art?.jobTitle || art?.job_title || '').trim();
    const artStem = normalizeStem(fileName || jobTitle);
    const titleStem = normalizeStem(jobTitle);
    if (!artStem && !titleStem) continue;

    const artTokens = Array.from(new Set([
      ...tokenizeStem(fileName),
      ...tokenizeStem(jobTitle),
    ]));

    let bestMatch = null;
    let bestScore = 0;

    for (const prn of parsedPrns) {
      let score = 0;
      if (prn.stem === artStem || (titleStem && prn.stem === titleStem)) {
        score = 1.0;
      } else if (
        (artStem.length >= 6 && (prn.stem.includes(artStem) || artStem.includes(prn.stem)))
        || (titleStem.length >= 6 && (prn.stem.includes(titleStem) || titleStem.includes(prn.stem)))
      ) {
        score = 0.85;
      } else if (artTokens.length > 0 && prn.tokens.size > 0) {
        let overlap = 0;
        let longestShared = 0;
        for (const t of artTokens) {
          if (prn.tokens.has(t)) {
            overlap += 1;
            if (t.length > longestShared) longestShared = t.length;
          }
        }
        const union = new Set([...artTokens, ...prn.tokens]).size || 1;
        const ratio = overlap / Math.min(artTokens.length, prn.tokens.size);
        const jaccard = overlap / union;
        if ((overlap >= 2 && ratio >= 0.65) || (overlap >= 1 && longestShared >= 6 && jaccard >= 0.5)) {
          score = Math.min(0.82, 0.55 + ratio * 0.25);
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestMatch = prn.raw;
      }
    }

    if (bestMatch && bestScore >= 0.65) {
      const payload = {
        sentToRip: true,
        ripPrnName: String(bestMatch.name || ''),
        ripPrnPath: String(bestMatch.fullPath || ''),
        ripPrnModifiedAt: String(bestMatch.modifiedAt || ''),
        ripMatchScore: Number(bestScore.toFixed(2)),
      };
      if (art?.fileKey) byFileKey[art.fileKey] = payload;
      if (fileName) byFileName[fileName.toLowerCase()] = payload;
      matchedCount += 1;
    }
  }

  return { matchedCount, byFileKey, byFileName };
}

function estimateArtSqm(item) {
  const direct = Number(item?.totalSqm);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const w = Number(item?.widthCm ?? item?.width_cm);
  const h = Number(item?.heightCm ?? item?.height_cm);
  const copies = Math.max(1, Number(item?.copies) || 1);
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
    return (w * h * copies) / 10000;
  }
  return 0;
}

function computeMaterialWasteReport(artItems = [], posOrders = []) {
  const arts = Array.isArray(artItems) ? artItems : [];
  const orders = Array.isArray(posOrders) ? posOrders : [];

  let totalPrintedSqm = 0;
  let totalPendingSqm = 0;
  let totalCopies = 0;
  const byMaterialMap = new Map();
  const repeatBuckets = new Map();

  for (const item of arts) {
    const sqm = estimateArtSqm(item);
    const copies = Math.max(1, Number(item?.copies) || 1);
    totalCopies += copies;

    const status = String(item?.status || '').toLowerCase();
    if (status === 'printed' || item?.sentToRip) {
      totalPrintedSqm += sqm;
    } else {
      totalPendingSqm += sqm;
    }

    const matCode = String(item?.materialCode || item?.material_code || 'OTRO')
      .trim()
      .toUpperCase()
      .replace(/_/g, ' ') || 'OTRO';
    const matEntry = byMaterialMap.get(matCode) || { code: matCode, count: 0, copies: 0, sqm: 0 };
    matEntry.count += 1;
    matEntry.copies += copies;
    matEntry.sqm += sqm;
    byMaterialMap.set(matCode, matEntry);

    const w = Number(item?.widthCm ?? item?.width_cm) || 0;
    const h = Number(item?.heightCm ?? item?.height_cm) || 0;
    const label = String(item?.jobTitle || item?.job_title || item?.fileName || item?.file_name || '').trim();
    const normTitle = normalizeStem(label)
      .replace(/\b(v\d+|copia\s*\d+|final\s*\d+|prueba|test|reimp|repeticion)\b/g, '')
      .trim();
    if (normTitle.length >= 4) {
      const bucketKey = `${normTitle}|${w}x${h}|${matCode}`;
      const bucket = repeatBuckets.get(bucketKey) || {
        key: bucketKey,
        label,
        materialCode: matCode,
        widthCm: w,
        heightCm: h,
        count: 0,
        sqmTotal: 0,
      };
      bucket.count += 1;
      bucket.sqmTotal += sqm;
      repeatBuckets.set(bucketKey, bucket);
    }
  }

  const suspectedRepeats = Array.from(repeatBuckets.values())
    .filter((b) => b.count >= 2)
    .sort((a, b) => (b.count - a.count) || (b.sqmTotal - a.sqmTotal))
    .slice(0, 10);

  const byMaterial = Array.from(byMaterialMap.values())
    .map((m) => ({ ...m, sqm: Number(m.sqm.toFixed(2)) }))
    .sort((a, b) => (b.sqm - a.sqm) || (b.count - a.count));

  const totalSqm = totalPrintedSqm + totalPendingSqm;
  const repeatExtraSqm = suspectedRepeats.reduce((acc, r) => {
    const unitSqm = r.count > 0 ? r.sqmTotal / r.count : 0;
    return acc + Math.max(0, (r.count - 1) * unitSqm);
  }, 0);

  const posCount = orders.length;
  let wasteAlertLevel = 'ok';
  if (suspectedRepeats.length >= 3 || (posCount > 0 && arts.length > posCount * 1.8 && arts.length >= 6)) {
    wasteAlertLevel = 'high';
  } else if (suspectedRepeats.length > 0 || (posCount > 0 && arts.length > posCount * 1.4 && arts.length >= 4)) {
    wasteAlertLevel = 'warn';
  }

  const summaryText = suspectedRepeats.length
    ? `${totalSqm.toFixed(2)} m² registrados hoy (${totalPrintedSqm.toFixed(2)} m² impresos/RIP) vs ${posCount} orden(es) POS · ${suspectedRepeats.length} posible(s) repetición(es) (~${repeatExtraSqm.toFixed(2)} m² extra).`
    : `${totalSqm.toFixed(2)} m² registrados hoy (${totalPrintedSqm.toFixed(2)} m² impresos/RIP) · ${posCount} orden(es) POS sin repeticiones sospechosas.`;

  return {
    totalJobs: arts.length,
    totalCopies,
    totalSqm: Number(totalSqm.toFixed(2)),
    totalPrintedSqm: Number(totalPrintedSqm.toFixed(2)),
    totalPendingSqm: Number(totalPendingSqm.toFixed(2)),
    repeatExtraSqm: Number(repeatExtraSqm.toFixed(2)),
    totalPosOrders: posCount,
    byMaterial,
    suspectedRepeats,
    wasteAlertLevel,
    summaryText,
  };
}

function detectHardwareCategory(rawLine) {
  const ascii = stripAccents(String(rawLine || '').toLowerCase());
  if (/nozzle|boquilla/.test(ascii)) return 'Boquillas';
  if (/printhead|cabezal|\bhead\b/.test(ascii)) return 'Cabezal';
  if (/offline|disconnect|desconect|usb|connection\s*lost/.test(ascii)) return 'Desconexión';
  if (/carriage|carro|encoder|motor|jam|atasco/.test(ascii)) return 'Mecánica / Carro';
  if (/ink|tinta|damper|pump|bomba/.test(ascii)) return 'Sistema de Tinta';
  return 'Error RIP';
}

function extractCriticalRipAlerts(ripDiskLogs = {}) {
  const entries = Array.isArray(ripDiskLogs?.entries) ? ripDiskLogs.entries : [];
  const alerts = [];
  const seen = new Set();

  for (const entry of entries) {
    const raw = String(entry?.raw || '').trim();
    if (!raw) continue;
    const sev = entry?.level || classifyRipLogSeverity(raw);
    const ascii = stripAccents(raw.toLowerCase());
    const hasHardwareRisk = /(nozzle|boquilla|printhead|cabezal|offline|desconect|disconnect|timeout|carriage|carro|encoder|jam|atasco|low\s*ink|tinta\s*baja|fallo|fault)/.test(ascii);
    if (sev !== 'error' && !hasHardwareRisk) continue;

    const category = detectHardwareCategory(raw);
    const normalizedMsg = ascii.replace(/\d{2,4}[-/:]\d{2}[-/:]\d{2,4}/g, '').replace(/\d{2}:\d{2}:\d{2}/g, '').trim().slice(0, 90);
    const signature = `${category}|${entry?.source || 'RIP'}|${normalizedMsg}`;
    if (seen.has(signature)) continue;
    seen.add(signature);

    alerts.push({
      signature,
      category,
      severity: sev === 'error' ? 'critical' : 'warn',
      source: String(entry?.source || 'RIP Disco'),
      timestampText: String(entry?.timestampText || '—'),
      fileName: String(entry?.fileName || ''),
      message: raw.slice(0, 260),
    });
  }

  return alerts.slice(0, 12);
}

function buildRipOrderSyncProposals({ prnMatches = [], artItems = [], posOrders = [] } = {}) {
  const orders = Array.isArray(posOrders) ? posOrders : [];
  if (!orders.length) return [];

  let candidates = [];
  if (Array.isArray(prnMatches)) {
    candidates = prnMatches;
  } else if (prnMatches && typeof prnMatches === 'object') {
    const byKey = prnMatches.byFileKey || {};
    const byName = prnMatches.byFileName || {};
    for (const art of Array.isArray(artItems) ? artItems : []) {
      const m = (art?.fileKey && byKey[art.fileKey])
        || (art?.fileName && byName[String(art.fileName).toLowerCase()])
        || (art?.ripPrnName ? art : null);
      if (m) {
        candidates.push({ ...art, ...m });
      }
    }
  }
  if (!candidates.length) return [];

  const doneStatuses = new Set(['printed', 'impreso', 'completed', 'completado', 'delivered', 'entregado', 'cancelled', 'anulado']);
  const proposals = [];
  const seenPairs = new Set();

  for (const order of orders) {
    const orderStatus = String(order?.status || order?.production_status || '').trim().toLowerCase();
    if (doneStatuses.has(orderStatus)) continue;
    const orderId = order?.id || '';
    const orderCode = String(order?.order_code || order?.orderCode || order?.code || '').trim();
    const orderStem = normalizeStem(order?.customer_name || order?.customerName || order?.title || order?.job_title || '');
    const orderTokens = new Set(tokenizeStem(order?.customer_name || order?.title || order?.job_title || ''));

    for (const art of candidates) {
      const artCode = String(art?.orderCode || art?.order_code || '').trim();
      const artStem = normalizeStem(art?.jobTitle || art?.job_title || art?.fileName || art?.file_name || '');
      let confidence = 0;
      if (orderCode && artCode && orderCode.toUpperCase() === artCode.toUpperCase()) {
        confidence = 1.0;
      } else if (orderCode && artStem.includes(normalizeStem(orderCode))) {
        confidence = 0.92;
      } else if (orderStem.length >= 5 && (artStem.includes(orderStem) || orderStem.includes(artStem))) {
        confidence = 0.8;
      } else if (orderTokens.size >= 2) {
        const artToks = tokenizeStem(`${art?.jobTitle || ''} ${art?.fileName || ''}`);
        const overlap = artToks.filter((t) => orderTokens.has(t)).length;
        if (overlap >= 2) confidence = 0.72;
      }
      if (confidence < 0.7) continue;

      const artFileName = String(art?.fileName || art?.file_name || '');
      const prnFileName = String(art?.ripPrnName || art?.prnName || art?.name || '');
      const pairKey = `${orderId || orderCode}|${art?.fileKey || artFileName}|${prnFileName}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      proposals.push({
        id: pairKey,
        orderId,
        orderCode: orderCode || artCode || null,
        artFileName,
        prnFileName,
        materialCode: String(art?.materialCode || art?.material_code || '').toUpperCase(),
        estimatedM2: Number(estimateArtSqm(art).toFixed(2)),
        matchedAt: String(art?.ripPrnModifiedAt || art?.modifiedAt || new Date().toISOString()),
        confidence: Number(confidence.toFixed(2)),
        suggestedStatus: 'printed',
      });
    }
  }

  return proposals.sort((a, b) => b.confidence - a.confidence);
}

module.exports = {
  normalizeStem,
  matchPrnFilesToArts,
  computeMaterialWasteReport,
  extractCriticalRipAlerts,
  buildRipOrderSyncProposals,
};
