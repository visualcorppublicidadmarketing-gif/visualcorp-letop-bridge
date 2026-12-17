(function (rootFactory) {
  const api = rootFactory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.vcProdIntel = api;
  }
}(function () {
  'use strict';

  // Neutral initial catalog: physical widths are standard industry presets; unit costs stay 0 until configured by Admin
  const DEFAULT_CONSUMABLES_CATALOG = [
    { kind: 'roll', itemKey: 'EC', label: 'EC · Lona económica', unit: 'm²', currentQty: 0, minThreshold: 30, rollWidthCm: 320, unitCost: 0 },
    { kind: 'roll', itemKey: 'VN', label: 'VN · Vinil adhesivo', unit: 'm²', currentQty: 0, minThreshold: 20, rollWidthCm: 152, unitCost: 0 },
    { kind: 'roll', itemKey: 'VN_LAM', label: 'VN LAM · Vinil laminado', unit: 'm²', currentQty: 0, minThreshold: 15, rollWidthCm: 152, unitCost: 0 },
    { kind: 'roll', itemKey: 'LC', label: 'LC · Lona mesh / clara', unit: 'm²', currentQty: 0, minThreshold: 20, rollWidthCm: 320, unitCost: 0 },
    { kind: 'roll', itemKey: 'BL', label: 'BL · Backlit translúcida', unit: 'm²', currentQty: 0, minThreshold: 15, rollWidthCm: 320, unitCost: 0 },
    { kind: 'roll', itemKey: 'TL', label: 'TL · Tela / Lienzo / Canvas', unit: 'm²', currentQty: 0, minThreshold: 10, rollWidthCm: 152, unitCost: 0 },
    { kind: 'ink', itemKey: 'INK_C', label: 'Tinta Cian (C)', unit: 'ml', currentQty: 0, minThreshold: 250, rollWidthCm: null, unitCost: 0 },
    { kind: 'ink', itemKey: 'INK_M', label: 'Tinta Magenta (M)', unit: 'ml', currentQty: 0, minThreshold: 250, rollWidthCm: null, unitCost: 0 },
    { kind: 'ink', itemKey: 'INK_Y', label: 'Tinta Amarilla (Y)', unit: 'ml', currentQty: 0, minThreshold: 250, rollWidthCm: null, unitCost: 0 },
    { kind: 'ink', itemKey: 'INK_K', label: 'Tinta Negra (K)', unit: 'ml', currentQty: 0, minThreshold: 250, rollWidthCm: null, unitCost: 0 },
  ];

  function normalizeMaterialItemKey(rawCode) {
    const clean = String(rawCode || '').trim().toUpperCase().replace(/\s+/g, '_');
    if (!clean) return 'EC';
    if (clean === 'VN LAM' || clean === 'VN_LAM' || clean === 'VNLAM') return 'VN_LAM';
    return clean;
  }

  function defaultRollWidthForMaterial(rawCode) {
    const key = normalizeMaterialItemKey(rawCode);
    const hit = DEFAULT_CONSUMABLES_CATALOG.find((c) => c.kind === 'roll' && c.itemKey === key);
    return hit?.rollWidthCm || 160;
  }

  function packShelfOriented(pieces, rollWidthCm) {
    // Sort tallest first (after picking best orientation per piece) using Best-Fit Decreasing Shelf packing
    const placed = [];
    const oversized = [];
    const shelves = [];

    const orientedPieces = pieces.map((p) => {
      const w = Number(p.w);
      const h = Number(p.h);
      const fitsNormal = w <= rollWidthCm;
      const fitsRotated = h <= rollWidthCm;
      if (!fitsNormal && !fitsRotated) {
        return { ...p, fits: false, useW: w, useH: h, rotated: false };
      }
      if (fitsNormal && fitsRotated) {
        // Prefer orientation minimizing linear height along the roll, unless width is very small leaving good shelf room
        const rot = w < h;
        return { ...p, fits: true, useW: rot ? h : w, useH: rot ? w : h, rotated: rot };
      }
      if (fitsNormal) {
        return { ...p, fits: true, useW: w, useH: h, rotated: false };
      }
      return { ...p, fits: true, useW: h, useH: w, rotated: true };
    });

    orientedPieces.sort((a, b) => (b.useH - a.useH) || (b.useW - a.useW));

    for (const pc of orientedPieces) {
      if (!pc.fits) {
        oversized.push({
          fileName: pc.fileName,
          jobTitle: pc.jobTitle,
          widthCm: pc.w,
          heightCm: pc.h,
          exceedsByCm: Number((Math.min(pc.w, pc.h) - rollWidthCm).toFixed(1)),
        });
        continue;
      }

      let bestShelf = null;
      let minRem = Infinity;
      for (const sh of shelves) {
        if (sh.remWidth >= pc.useW && pc.useW > 0) {
          const rem = sh.remWidth - pc.useW;
          if (rem < minRem) {
            minRem = rem;
            bestShelf = sh;
          }
        }
      }

      if (bestShelf) {
        bestShelf.items.push(pc);
        bestShelf.remWidth -= pc.useW;
        bestShelf.heightCm = Math.max(bestShelf.heightCm, pc.useH);
      } else {
        shelves.push({
          heightCm: pc.useH,
          remWidth: rollWidthCm - pc.useW,
          items: [pc],
        });
      }
      placed.push(pc);
    }

    const totalLengthCm = shelves.reduce((acc, s) => acc + s.heightCm, 0);
    return { totalLengthCm, shelves, placed, oversized };
  }

  function computeRollNestingPlan(pendingItems = [], { rollWidthsByMaterial = {} } = {}) {
    const list = (Array.isArray(pendingItems) ? pendingItems : []).filter((it) => it?.status !== 'printed' && it?.status !== 'archived');
    const byMat = new Map();

    for (const item of list) {
      const matKey = normalizeMaterialItemKey(item?.materialCode || 'OTRO');
      if (!byMat.has(matKey)) byMat.set(matKey, []);
      byMat.get(matKey).push(item);
    }

    const plans = [];
    for (const [matKey, matItems] of byMat.entries()) {
      const customWidth = Number(rollWidthsByMaterial?.[matKey] || rollWidthsByMaterial?.[matKey.replace(/_/g, ' ')]);
      const rollWidthCm = Number.isFinite(customWidth) && customWidth >= 30
        ? customWidth
        : defaultRollWidthForMaterial(matKey);

      const pieces = [];
      let totalCopies = 0;
      let artSqm = 0;

      for (const it of matItems) {
        const copies = Math.max(1, Math.min(40, Number(it?.copies) || 1));
        totalCopies += copies;
        const w = Number(it?.widthCm || it?.width_cm || 0);
        const h = Number(it?.heightCm || it?.height_cm || 0);
        const directSqm = Number(it?.totalSqm || it?.total_sqm || 0);
        const itemSqm = directSqm > 0 ? directSqm : (w > 0 && h > 0 ? (w * h * copies) / 10000 : 0);
        artSqm += itemSqm;

        if (w > 0 && h > 0) {
          for (let c = 0; c < copies; c += 1) {
            pieces.push({
              fileName: it.fileName || it.file_name || 'Arte',
              jobTitle: it.jobTitle || it.job_title || it.fileName || 'Arte',
              w,
              h,
            });
          }
        }
      }

      const packed = packShelfOriented(pieces, rollWidthCm);
      const linearMeters = Number((packed.totalLengthCm / 100).toFixed(2));
      const rollSqm = Number(((rollWidthCm / 100) * linearMeters).toFixed(2));
      const packedSqm = packed.placed.reduce((acc, p) => acc + ((p.useW * p.useH) / 10000), 0);
      const efficiencyPct = rollSqm > 0 ? Math.min(100, Number(((packedSqm / rollSqm) * 100).toFixed(1))) : 0;
      const wastePct = rollSqm > 0 ? Math.max(0, Number((100 - efficiencyPct).toFixed(1))) : 0;

      plans.push({
        code: matKey.replace(/_/g, ' '),
        itemKey: matKey,
        rollWidthCm,
        count: matItems.length,
        copies: totalCopies,
        artSqm: Number(artSqm.toFixed(2)),
        linearMeters,
        rollSqm,
        efficiencyPct,
        wastePct,
        shelfCount: packed.shelves.length,
        oversizedItems: packed.oversized,
      });
    }

    return plans.sort((a, b) => (b.artSqm - a.artSqm) || (b.count - a.count));
  }

  function normalizeTitleFingerprint(item) {
    const raw = String(item?.jobTitle || item?.job_title || item?.fileName || item?.file_name || '')
      .toLowerCase()
      .replace(/\.[^.]+$/, '')
      .replace(/\b(vn|ec|lc|bl|tl|vinil|lona|adhesivo|laminado|urgente|\d+\s*v)\b/gi, ' ')
      .replace(/\b\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?\b/gi, ' ')
      .replace(/[^a-z0-9]+/gi, ' ')
      .trim();
    return raw;
  }

  function detectPotentialDuplicates(items = [], { windowHours = 48, nowMs = Date.now() } = {}) {
    const list = Array.isArray(items) ? items : [];
    const windowMs = Math.max(1, Number(windowHours) || 48) * 3600_000;
    const bySignature = new Map();
    const byItemKey = {};
    const alerts = [];

    for (const item of list) {
      const titleFp = normalizeTitleFingerprint(item);
      if (!titleFp || titleFp.length < 3) continue;
      const mat = normalizeMaterialItemKey(item?.materialCode || item?.material_code || 'OTRO');
      const w = Math.round(Number(item?.widthCm || item?.width_cm || 0));
      const h = Math.round(Number(item?.heightCm || item?.height_cm || 0));
      const sig = `${titleFp}::${mat}::${w}x${h}`;
      if (!bySignature.has(sig)) bySignature.set(sig, []);
      bySignature.get(sig).push(item);
    }

    for (const [sig, group] of bySignature.entries()) {
      if (group.length < 2) continue;
      // Sort oldest first
      const sorted = [...group].sort((a, b) => {
        const ta = Date.parse(String(a?.printedAt || a?.detectedAt || '')) || 0;
        const tb = Date.parse(String(b?.printedAt || b?.detectedAt || '')) || 0;
        return ta - tb;
      });
      for (let i = 0; i < sorted.length; i += 1) {
        const current = sorted[i];
        if (current?.status === 'printed') continue;
        const curTs = Date.parse(String(current?.detectedAt || '')) || nowMs;
        const match = sorted.slice(0, i).reverse().find((prev) => {
          const prevTs = Date.parse(String(prev?.printedAt || prev?.detectedAt || '')) || 0;
          return prevTs > 0 && Math.abs(curTs - prevTs) <= windowMs;
        }) || sorted.find((other, idx) => idx !== i);
        if (!match) continue;

        const key = String(current?.id || current?.fileKey || current?.fileName || '');
        const info = {
          signature: sig,
          pendingItem: current,
          previousItem: match,
          previousWasPrinted: match?.status === 'printed',
          reason: match?.status === 'printed'
            ? `Impreso recientemente (${String(match?.printedAt || match?.detectedAt || '').slice(0, 16).replace('T', ' ')})`
            : 'Duplicado activo en cola',
        };
        if (key) byItemKey[key] = info;
        alerts.push(info);
      }
    }

    return { alerts, byItemKey };
  }

  function computeJobProductionCost(item, { stockMap = {}, machineHourlyCost = 0, inkEstimate = null } = {}) {
    const matKey = normalizeMaterialItemKey(item?.materialCode || item?.material_code || 'EC');
    const directSqm = Number(item?.totalSqm ?? item?.total_sqm ?? 0);
    const w = Number(item?.widthCm ?? item?.width_cm ?? 0);
    const h = Number(item?.heightCm ?? item?.height_cm ?? 0);
    const copies = Math.max(1, Number(item?.copies) || 1);
    const sqm = directSqm > 0 ? directSqm : (w > 0 && h > 0 ? (w * h * copies) / 10000 : 0);

    const matRow = stockMap[matKey] || stockMap[matKey.replace(/_/g, ' ')] || null;
    const matUnitCost = Number(matRow?.unitCost ?? matRow?.unit_cost ?? 0);
    const materialCost = sqm > 0 && matUnitCost > 0 ? sqm * matUnitCost : 0;

    const ink = inkEstimate || item?.tiffMeta?.inkEstimate || null;
    const chMl = ink?.channelsMl || null;
    let inkCost = 0;
    let usedConfiguredInkCost = false;
    const getInkPrice = (k) => Number(stockMap[k]?.unitCost ?? stockMap[k]?.unit_cost ?? 0);
    const cPrice = getInkPrice('INK_C');
    const mPrice = getInkPrice('INK_M');
    const yPrice = getInkPrice('INK_Y');
    const kPrice = getInkPrice('INK_K');
    if (cPrice > 0 || mPrice > 0 || yPrice > 0 || kPrice > 0) {
      usedConfiguredInkCost = true;
      if (chMl) {
        inkCost = (Number(chMl.c || 0) * cPrice)
          + (Number(chMl.m || 0) * mPrice)
          + (Number(chMl.y || 0) * yPrice)
          + (Number(chMl.k || 0) * kPrice);
      } else if (Number(ink?.totalMl) > 0) {
        const avgPrice = (cPrice + mPrice + yPrice + kPrice) / 4;
        inkCost = Number(ink.totalMl) * avgPrice;
      }
    }

    const durSec = Number(
      item?.actualPrintDuration?.elapsedSeconds
      || item?.printTimeForecast?.estimatedSeconds
      || 0
    );
    const hrCost = Number(machineHourlyCost || 0);
    const machineCost = durSec > 0 && hrCost > 0 ? (durSec / 3600) * hrCost : 0;

    const totalCost = materialCost + inkCost + machineCost;
    const hasConfiguredCosts = matUnitCost > 0 || usedConfiguredInkCost || hrCost > 0;
    const saleTotal = Number(item?.saleTotal ?? item?.sale_total ?? 0);
    const marginUsd = saleTotal > 0 && totalCost > 0 ? Number((saleTotal - totalCost).toFixed(2)) : null;
    const marginPct = saleTotal > 0 && totalCost > 0 ? Number((((saleTotal - totalCost) / saleTotal) * 100).toFixed(1)) : null;

    return {
      hasConfiguredCosts,
      materialCost: Number(materialCost.toFixed(2)),
      inkCost: Number(inkCost.toFixed(2)),
      machineCost: Number(machineCost.toFixed(2)),
      totalCost: Number(totalCost.toFixed(2)),
      saleTotal: saleTotal > 0 ? Number(saleTotal.toFixed(2)) : null,
      marginUsd,
      marginPct,
    };
  }

  function buildWhatsAppReadyUrl(item, { branchName = 'Visual Corp' } = {}) {
    const title = String(item?.jobTitle || item?.fileName || 'tu trabajo').trim();
    const mat = String(item?.materialCode || '').toUpperCase().replace(/_/g, ' ');
    const dims = item?.widthCm && item?.heightCm ? ` (${item.widthCm}×${item.heightCm} cm)` : '';
    const orderBit = item?.orderCode ? ` · Orden #${item.orderCode}` : '';
    const customer = item?.customerName ? ` para ${item.customerName}` : '';
    const advisor = item?.advisorName ? ` (${item.advisorName})` : '';
    const message = `Hola, te confirmamos desde ${branchName} que el trabajo "${title}"${customer}${orderBit}${mat ? ` [${mat}${dims}]` : dims} ya salió de impresión y está listo${advisor}.`;

    const digits = String(item?.customerPhone || item?.customer_phone || '').replace(/\D+/g, '');
    let waPhone = '';
    if (digits.length === 10 && digits.startsWith('09')) {
      waPhone = `593${digits.slice(1)}`;
    } else if (digits.length >= 10) {
      waPhone = digits;
    }

    return {
      message,
      hasPhone: Boolean(waPhone),
      waUrl: waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}` : '',
    };
  }

  return {
    DEFAULT_CONSUMABLES_CATALOG,
    normalizeMaterialItemKey,
    defaultRollWidthForMaterial,
    computeRollNestingPlan,
    detectPotentialDuplicates,
    computeJobProductionCost,
    buildWhatsAppReadyUrl,
  };
}));
