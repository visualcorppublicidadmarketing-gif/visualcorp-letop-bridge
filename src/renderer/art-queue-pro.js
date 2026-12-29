(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.vcArtQueuePro = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function resolveArtDiskPath(dirPath, item) {
    const base = String(dirPath || '').trim().replace(/[\\/]+$/, '');
    const fileName = String(item?.fileName || '').trim().replace(/^[\\/]+/, '');
    if (!base || !fileName) return '';
    const sub = String(item?.printedFolder || '').trim().replace(/^[\\/]+|[\\/]+$/g, '');
    return sub ? `${base}\\${sub}\\${fileName}` : `${base}\\${fileName}`;
  }

  function packArtsOnRoll2D(items = [], rollWidthCm = 152, maxRectangles = 60) {
    const safeWidth = Math.max(40, Number(rollWidthCm) || 152);
    const rects = [];

    for (const item of Array.isArray(items) ? items : []) {
      const w = Number(item?.widthCm || 0);
      const h = Number(item?.heightCm || 0);
      if (!(w > 0 && h > 0)) continue;
      const copies = Math.max(1, Math.min(24, Math.round(Number(item?.copies || 1))));
      for (let c = 0; c < copies; c += 1) {
        if (rects.length >= maxRectangles) break;
        const canFitNormal = w <= safeWidth;
        const canFitRot = h <= safeWidth;
        if (!canFitNormal && !canFitRot) continue;

        let chosenW = w;
        let chosenH = h;
        let rotated = false;
        if (!canFitNormal && canFitRot) {
          chosenW = h;
          chosenH = w;
          rotated = true;
        } else if (canFitNormal && canFitRot) {
          // Prefer shorter vertical height (along roll feed) while still leaving reasonable shelf width
          if (w < h && w <= safeWidth && h <= safeWidth) {
            chosenW = h;
            chosenH = w;
            rotated = true;
          }
        }

        rects.push({
          label: String(item?.jobTitle || item?.fileName || 'Arte'),
          fileName: String(item?.fileName || ''),
          wCm: Number(chosenW.toFixed(1)),
          hCm: Number(chosenH.toFixed(1)),
          rotated,
          materialCode: String(item?.materialCode || '').toUpperCase(),
          advisor: String(item?.advisorName || ''),
        });
      }
      if (rects.length >= maxRectangles) break;
    }

    // Sort tallest strip height descending for clean shelf packing
    rects.sort((a, b) => (b.hCm - a.hCm) || (b.wCm - a.wCm));

    const shelves = [];
    const placements = [];
    let currentY = 0;

    for (const rect of rects) {
      let placed = false;
      for (const shelf of shelves) {
        if (shelf.usedX + rect.wCm <= safeWidth && rect.hCm <= shelf.heightCm) {
          placements.push({
            ...rect,
            xCm: Number(shelf.usedX.toFixed(1)),
            yCm: Number(shelf.yCm.toFixed(1)),
          });
          shelf.usedX += rect.wCm + 1.5; // 1.5cm cut margin
          placed = true;
          break;
        }
      }
      if (!placed) {
        const shelf = {
          yCm: currentY,
          heightCm: rect.hCm,
          usedX: rect.wCm + 1.5,
        };
        shelves.push(shelf);
        placements.push({
          ...rect,
          xCm: 0,
          yCm: Number(currentY.toFixed(1)),
        });
        currentY += rect.hCm + 1.5;
      }
    }

    const totalLengthCm = Math.max(0, Number(currentY.toFixed(1)));
    const totalLengthM = Number((totalLengthCm / 100).toFixed(2));
    const usedAreaSqm = Number(
      placements.reduce((sum, p) => sum + (p.wCm * p.hCm) / 10000, 0).toFixed(2)
    );
    const rollAreaSqm = Number(((safeWidth * totalLengthCm) / 10000).toFixed(2));
    const efficiencyPct = rollAreaSqm > 0
      ? Math.min(100, Math.max(1, Math.round((usedAreaSqm / rollAreaSqm) * 100)))
      : 0;
    const wastePct = rollAreaSqm > 0 ? Math.max(0, 100 - efficiencyPct) : 0;

    return {
      rollWidthCm: safeWidth,
      totalLengthCm,
      totalLengthM,
      usedAreaSqm,
      rollAreaSqm,
      efficiencyPct,
      wastePct,
      placements,
    };
  }

  function buildRollNestingSvgElement(plan, colorResolver) {
    if (typeof document === 'undefined' || !plan || !Array.isArray(plan.placements) || !plan.placements.length) {
      return null;
    }
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const padX = 8;
    const padTop = 18;
    const padBot = 10;
    const drawW = 304;
    const scale = drawW / Math.max(1, plan.rollWidthCm);
    const drawH = Math.max(46, Math.min(260, Math.round(plan.totalLengthCm * scale)));
    const totalH = padTop + drawH + padBot;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${drawW + padX * 2} ${totalH}`);
    svg.setAttribute('class', 'art-nesting-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Plano 2D rollo ${plan.rollWidthCm} cm (${plan.efficiencyPct}% aprovechamiento)`);

    // Roll width ruler label
    const ruler = document.createElementNS(SVG_NS, 'text');
    ruler.setAttribute('x', String(padX));
    ruler.setAttribute('y', '12');
    ruler.setAttribute('class', 'art-nesting-ruler-text');
    ruler.textContent = `Ancho ${plan.rollWidthCm} cm · Largo est. ${plan.totalLengthM.toFixed(2)} m · Efic. ${plan.efficiencyPct}%`;
    svg.appendChild(ruler);

    // Roll sheet background
    const sheet = document.createElementNS(SVG_NS, 'rect');
    sheet.setAttribute('x', String(padX));
    sheet.setAttribute('y', String(padTop));
    sheet.setAttribute('width', String(drawW));
    sheet.setAttribute('height', String(drawH));
    sheet.setAttribute('rx', '6');
    sheet.setAttribute('class', 'art-nesting-sheet');
    svg.appendChild(sheet);

    const verticalScale = plan.totalLengthCm > 0 ? drawH / plan.totalLengthCm : scale;
    for (const p of plan.placements) {
      const rx = padX + p.xCm * scale;
      const ry = padTop + p.yCm * verticalScale;
      const rw = Math.max(4, p.wCm * scale - 1.5);
      const rh = Math.max(4, p.hCm * verticalScale - 1.5);
      const fillCol = typeof colorResolver === 'function' ? (colorResolver(p.materialCode) || '#009ee2') : '#009ee2';

      const g = document.createElementNS(SVG_NS, 'g');
      const rectEl = document.createElementNS(SVG_NS, 'rect');
      rectEl.setAttribute('x', rx.toFixed(1));
      rectEl.setAttribute('y', ry.toFixed(1));
      rectEl.setAttribute('width', rw.toFixed(1));
      rectEl.setAttribute('height', rh.toFixed(1));
      rectEl.setAttribute('rx', '3');
      rectEl.setAttribute('fill', fillCol);
      rectEl.setAttribute('fill-opacity', '0.32');
      rectEl.setAttribute('stroke', fillCol);
      rectEl.setAttribute('stroke-width', '1.2');

      const tip = document.createElementNS(SVG_NS, 'title');
      tip.textContent = `${p.label} — ${p.wCm}×${p.hCm} cm${p.rotated ? ' (Rotado 90°)' : ''}${p.advisor ? ` · ${p.advisor}` : ''}`;
      g.appendChild(tip);
      g.appendChild(rectEl);

      if (rw >= 28 && rh >= 13) {
        const txt = document.createElementNS(SVG_NS, 'text');
        txt.setAttribute('x', (rx + 4).toFixed(1));
        txt.setAttribute('y', (ry + Math.min(rh - 3, 12)).toFixed(1));
        txt.setAttribute('class', 'art-nesting-rect-label');
        const shortName = p.label.length > 14 ? `${p.label.slice(0, 12)}…` : p.label;
        txt.textContent = rw >= 66 ? `${shortName} (${Math.round(p.wCm)}×${Math.round(p.hCm)})` : shortName;
        g.appendChild(txt);
      }

      svg.appendChild(g);
    }

    return svg;
  }

  function formatArtWhatsappCard(item) {
    if (!item) return '';
    const title = item.jobTitle || item.fileName || 'Arte sin título';
    const mat = item.materialLabel || item.materialCode || 'Material sin definir';
    const dims = item.widthCm && item.heightCm ? `${item.widthCm}×${item.heightCm} cm` : 'Medida pendiente';
    const copies = Number(item.copies || 1);
    const sqm = item.totalSqm ? `${item.totalSqm} m²` : '--';
    const status = item.status === 'printed' ? '✅ Impreso' : (item.livePrint ? `🖨️ Imprimiendo (${item.livePrint.progressPercent ?? 0}%)` : '⏳ En cola');
    const lines = [
      `🎨 *${title}*`,
      `• Archivo: \`${item.fileName || title}\``,
      `• Material: ${mat} · ${dims} · ${copies}V (${sqm})`,
      `• Estado: ${status}`,
    ];
    if (item.advisorName) lines.push(`• Asesor: ${item.advisorName}`);
    if (item.designerName) lines.push(`• Diseño: ${item.designerName}`);
    if (item.finishLabel) lines.push(`• Acabado: ${item.finishLabel}`);
    if (item.deliveryTimeText) lines.push(`• Entrega: ${item.deliveryTimeText}`);
    if (Array.isArray(item.preflightWarnings) && item.preflightWarnings.length) {
      lines.push(`• ⚠ Preflight: ${item.preflightWarnings.join(', ')}`);
    }
    return lines.join('\n');
  }

  function formatBatchWhatsappSummary(items = []) {
    const list = Array.isArray(items) ? items.filter(Boolean) : [];
    if (!list.length) return '';
    if (list.length === 1) return formatArtWhatsappCard(list[0]);

    const totalCopies = list.reduce((s, i) => s + Math.max(1, Number(i.copies || 1)), 0);
    const totalSqm = list.reduce((s, i) => s + Number(i.totalSqm || 0), 0);
    const lines = [
      `📋 *Resumen Lote Visual Corp (${list.length} artes · ${totalCopies}V · ${totalSqm.toFixed(2)} m²)*`,
      '',
    ];
    list.forEach((it, idx) => {
      const dims = it.widthCm && it.heightCm ? `${it.widthCm}×${it.heightCm} cm` : '--';
      const copies = Math.max(1, Number(it.copies || 1));
      const status = it.status === 'printed' ? '✅' : '⏳';
      const adv = it.advisorName ? ` · ${it.advisorName}` : '';
      lines.push(`${idx + 1}. ${status} *${it.jobTitle || it.fileName}* (${it.materialCode || 'MAT'} · ${dims} · ${copies}V${adv})`);
    });
    return lines.join('\n');
  }

  function parseDeliveryTimeMinutes(text) {
    const raw = String(text || '').trim().toUpperCase();
    if (!raw) return null;
    // Match formats like: "10AM", "10:30 AM", "2PM", "2.15PM", "14:30", "16H", "16H30", "5 pm"
    const m = raw.match(/\b(\d{1,2})(?:[:.H](\d{2}))?\s*(A\.?\s*M\.?|P\.?\s*M\.?|H)?\b/);
    if (!m) return null;
    let hour = Number(m[1]);
    const minute = m[2] ? Number(m[2]) : 0;
    const suffix = String(m[3] || '').replace(/[.\s]/g, '');
    if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) return null;
    if (suffix === 'PM' && hour >= 1 && hour < 12) hour += 12;
    else if (suffix === 'AM' && hour === 12) hour = 0;
    if (hour < 0 || hour > 23) return null;
    // Ignore bare numbers without any delimiter/suffix (e.g. "10" or "2") unless H/AM/PM/: was present
    if (!m[2] && !suffix) return null;
    return hour * 60 + minute;
  }

  function formatMinutesShort(totalMin) {
    const abs = Math.max(0, Math.round(Math.abs(Number(totalMin) || 0)));
    if (abs < 60) return `${abs}m`;
    const h = Math.floor(abs / 60);
    const rem = abs % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
  }

  function evaluateArtDeliverySla(item, nowMs = Date.now()) {
    if (!item || item.status === 'printed' || item.status === 'archived') return null;
    let targetMs = null;
    let targetLabel = '';

    if (item.scheduledStartAt) {
      const parsed = Date.parse(String(item.scheduledStartAt));
      if (Number.isFinite(parsed)) {
        targetMs = parsed;
        targetLabel = new Date(parsed).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
      }
    }

    if (targetMs === null && item.deliveryTimeText) {
      const mins = parseDeliveryTimeMinutes(item.deliveryTimeText);
      if (mins !== null) {
        const baseDate = new Date(nowMs);
        const target = new Date(
          baseDate.getFullYear(),
          baseDate.getMonth(),
          baseDate.getDate(),
          Math.floor(mins / 60),
          mins % 60,
          0,
          0
        );
        targetMs = target.getTime();
        targetLabel = String(item.deliveryTimeText).trim();
      }
    }

    if (targetMs === null) return null;

    const minutesRemaining = Math.round((targetMs - nowMs) / 60000);
    const forecastSec = Number(item?.printTimeForecast?.estimatedSeconds || 0);
    const estimatedMinutes = forecastSec > 0
      ? Math.max(2, Math.round(forecastSec / 60))
      : Math.max(5, Math.round((Number(item?.totalSqm) || 0.5) * 4));

    let level = 'ok';
    let label = '';
    if (minutesRemaining < 0) {
      level = 'overdue';
      label = `Atrasado ${formatMinutesShort(minutesRemaining)}`;
    } else if (minutesRemaining <= estimatedMinutes + 10) {
      level = 'critical';
      label = `⚠ Riesgo atraso: faltan ${formatMinutesShort(minutesRemaining)} (impr. ~${formatMinutesShort(estimatedMinutes)})`;
    } else if (minutesRemaining <= Math.max(45, estimatedMinutes * 2)) {
      level = 'soon';
      label = `⏰ Entrega en ${formatMinutesShort(minutesRemaining)}`;
    } else {
      level = 'ok';
      label = `Entrega en ${formatMinutesShort(minutesRemaining)}`;
    }

    return {
      level,
      minutesRemaining,
      estimatedMinutes,
      targetLabel,
      label,
    };
  }

  function getArtReviewState(item) {
    const raw = item?.tiffMeta?.review;
    const status = raw && (raw.status === 'approved' || raw.status === 'rejected') ? raw.status : 'none';
    const notes = Array.isArray(raw?.notes)
      ? raw.notes.filter((n) => n && typeof n.text === 'string' && n.text.trim())
      : [];
    return {
      status,
      reason: typeof raw?.reason === 'string' ? raw.reason.trim() : '',
      updatedBy: typeof raw?.updatedBy === 'string' ? raw.updatedBy.trim() : '',
      updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : '',
      notes,
    };
  }

  return {
    resolveArtDiskPath,
    packArtsOnRoll2D,
    buildRollNestingSvgElement,
    formatArtWhatsappCard,
    formatBatchWhatsappSummary,
    parseDeliveryTimeMinutes,
    evaluateArtDeliverySla,
    getArtReviewState,
  };
});
