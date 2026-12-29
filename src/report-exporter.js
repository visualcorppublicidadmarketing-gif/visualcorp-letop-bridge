const fs = require('fs');
const os = require('os');
const path = require('path');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeMaterialCode(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  if (!clean) return 'OTRO';
  return clean.replace(/_/g, ' ').slice(0, 12);
}

function estimateItemSqm(item) {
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

function resolveLocalThumbDataUrl(item) {
  if (!item) return '';
  if (typeof item.thumbDataUrl === 'string' && item.thumbDataUrl.startsWith('data:image/')) {
    return item.thumbDataUrl;
  }
  const rawPath = String(item.thumbPath || '').trim();
  if (rawPath) {
    try {
      if (fs.existsSync(rawPath)) {
        const stat = fs.statSync(rawPath);
        if (stat.isFile() && stat.size > 0 && stat.size <= 400_000) {
          const ext = path.extname(rawPath).toLowerCase();
          const mime = ext === '.png'
            ? 'image/png'
            : (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/webp');
          const b64 = fs.readFileSync(rawPath).toString('base64');
          return `data:${mime};base64,${b64}`;
        }
      }
    } catch {
      // Fallback to thumbUrl if local file read fails
    }
  }
  const remoteUrl = String(item.thumbUrl || '').trim();
  if (/^https?:\/\//i.test(remoteUrl)) {
    return remoteUrl;
  }
  return '';
}

function summarizeReportItems(items = []) {
  const list = Array.isArray(items) ? items : [];
  let totalCopies = 0;
  let totalSqm = 0;
  let urgentCount = 0;
  const byMaterial = new Map();

  for (const item of list) {
    const copies = Math.max(1, Number(item?.copies) || 1);
    const sqm = estimateItemSqm(item);
    totalCopies += copies;
    totalSqm += sqm;
    if (item?.isUrgent) urgentCount += 1;

    const mat = normalizeMaterialCode(item?.materialCode || item?.material_code || item?.progressText);
    const prev = byMaterial.get(mat) || { code: mat, count: 0, copies: 0, sqm: 0 };
    prev.count += 1;
    prev.copies += copies;
    prev.sqm += sqm;
    byMaterial.set(mat, prev);
  }

  return {
    totalJobs: list.length,
    totalCopies,
    totalSqm,
    urgentCount,
    materials: Array.from(byMaterial.values()).sort((a, b) => (b.sqm - a.sqm) || (b.count - a.count)),
  };
}

function buildDailyReportHtml(payload = {}) {
  const reportMode = payload.reportMode === 'monthly'
    ? 'monthly'
    : (payload.reportMode === 'weekly' ? 'weekly' : 'daily');
  const items = Array.isArray(payload.items) ? payload.items : [];
  const includeThumbs = payload.includeThumbs !== false;
  const defaultTitle = reportMode === 'monthly'
    ? 'Resumen General Mensual de Impresión'
    : (reportMode === 'weekly' ? 'Resumen General Semanal de Impresión' : 'Reporte de Producción e Impresión');
  const title = String(payload.title || defaultTitle).trim();
  const subtitle = String(payload.subtitle || 'Visual Corp Control').trim();
  const branchLabel = String(payload.branchLabel || 'Visual Corp · Milagro').trim();
  const deviceLabel = String(payload.deviceLabel || 'Estación local').trim();
  const dateLabel = String(payload.dateLabel || new Date().toLocaleString('es-EC')).trim();

  const summary = summarizeReportItems(items);
  const weekly = payload.weeklySummary && typeof payload.weeklySummary === 'object' ? payload.weeklySummary : null;
  const monthly = payload.monthlySummary && typeof payload.monthlySummary === 'object' ? payload.monthlySummary : null;
  const effectiveSummary = reportMode === 'monthly' && monthly
    ? monthly
    : (reportMode === 'weekly' && weekly ? weekly : summary);
  const isSummaryMode = reportMode === 'weekly' || reportMode === 'monthly';
  const maxThumbItems = 120;

  const materialRowsList = Array.isArray(effectiveSummary.materials) ? effectiveSummary.materials : [];
  const totalMatSqm = Math.max(0.01, Number(effectiveSummary.totalSqm) || materialRowsList.reduce((a, m) => a + Number(m.sqm || 0), 0) || 1);

  const materialChipsHtml = materialRowsList
    .filter((m) => m.code !== 'OTRO' || materialRowsList.length === 1)
    .slice(0, 10)
    .map((m) => {
      const areaText = Number(m.sqm) > 0 ? ` · ${Number(m.sqm).toFixed(2)} m²` : '';
      return `<span class="mat-chip"><strong>${escapeHtml(m.code)}</strong> ${m.count} art · ${m.copies}V${escapeHtml(areaText)}</span>`;
    })
    .join('');

  const materialsBreakdownHtml = materialRowsList.length
    ? `<div class="section-block">
        <div class="section-title">Material impreso (m² por tipo de sustrato)</div>
        <table>
          <thead>
            <tr>
              <th>Material</th>
              <th class="num-col">Trabajos</th>
              <th class="num-col">Copias</th>
              <th class="num-col">Área (m²)</th>
              ${isSummaryMode ? '<th class="num-col">Tinta est.</th>' : ''}
              <th class="num-col">% Participación</th>
            </tr>
          </thead>
          <tbody>
            ${materialRowsList.map((m) => {
              const pct = ((Number(m.sqm || 0) / totalMatSqm) * 100).toFixed(1);
              return `<tr>
                <td><span class="pill-mat">${escapeHtml(m.code)}</span></td>
                <td class="num-col">${Number(m.count || 0)}</td>
                <td class="num-col">${Number(m.copies || 0)}V</td>
                <td class="num-col">${Number(m.sqm || 0).toFixed(2)} m²</td>
                ${isSummaryMode ? `<td class="num-col">${Number(m.inkMl || 0).toFixed(0)} ml</td>` : ''}
                <td class="num-col">${pct}%</td>
              </tr>`;
            }).join('\n')}
          </tbody>
          <tfoot>
            <tr class="totals-row">
              <td>TOTAL MATERIALES</td>
              <td class="num-col">${Number(effectiveSummary.totalJobs || 0)}</td>
              <td class="num-col">${Number(effectiveSummary.totalCopies || 0)}V</td>
              <td class="num-col">${Number(effectiveSummary.totalSqm || 0).toFixed(2)} m²</td>
              ${isSummaryMode ? `<td class="num-col">${Number(effectiveSummary.totalInkMl || 0).toFixed(0)} ml</td>` : ''}
              <td class="num-col">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>`
    : '';

  let mainBodyHtml = '';
  if (reportMode === 'monthly' && monthly) {
    const weekRows = Array.isArray(monthly.weeks) ? monthly.weeks : [];
    const advisors = Array.isArray(monthly.advisors) ? monthly.advisors : [];
    const designers = Array.isArray(monthly.designers) ? monthly.designers : [];
    const cmyk = monthly.cmykMl || {};

    mainBodyHtml = `
      <div class="section-block">
        <div class="section-title">Resumen Ejecutivo · ${escapeHtml(monthly.monthLabel || monthly.rangeLabel || 'Mes actual')}</div>
        <div class="mat-bar" style="margin-top:6px;">
          <span class="mat-chip"><strong>Días activos:</strong> ${Number(monthly.activeDays || 0)} / ${Number(monthly.daysInMonth || 30)}</span>
          <span class="mat-chip"><strong>Promedio diario:</strong> ${Number(monthly.dailyAvgSqm || 0).toFixed(2)} m²/día</span>
          <span class="mat-chip"><strong>Tinta total:</strong> ${Number(monthly.totalInkMl || 0).toFixed(0)} ml (${Number(monthly.totalInkLiters || 0).toFixed(2)} L)</span>
          <span class="mat-chip"><strong>CMYK:</strong> C ${Number(cmyk.c || 0).toFixed(0)} · M ${Number(cmyk.m || 0).toFixed(0)} · Y ${Number(cmyk.y || 0).toFixed(0)} · K ${Number(cmyk.k || 0).toFixed(0)} ml</span>
          ${Number(monthly.totalPrintMinutes || 0) > 0 ? `<span class="mat-chip"><strong>Tiempo RIP medido:</strong> ${Number(monthly.totalPrintMinutes)} min (${Number(monthly.avgSpeedSqmPerHour || 0).toFixed(1)} m²/h)</span>` : ''}
        </div>
      </div>
      <div class="section-block">
        <div class="section-title">Producción por semana del mes (${escapeHtml(monthly.monthLabel || '')})</div>
        <table>
          <thead>
            <tr>
              <th>Semana</th>
              <th class="num-col">Trabajos</th>
              <th class="num-col">Impresos</th>
              <th class="num-col">Copias</th>
              <th class="num-col">Área (m²)</th>
              <th class="num-col">Tinta (ml)</th>
            </tr>
          </thead>
          <tbody>
            ${weekRows.length ? weekRows.map((w) => `<tr>
              <td><strong>${escapeHtml(w.label)}</strong></td>
              <td class="num-col">${Number(w.totalJobs || 0)}</td>
              <td class="num-col">${Number(w.printedCount || 0)}</td>
              <td class="num-col">${Number(w.totalCopies || 0)}V</td>
              <td class="num-col">${Number(w.totalSqm || 0).toFixed(2)} m²</td>
              <td class="num-col">${Number(w.totalInkMl || 0).toFixed(0)} ml</td>
            </tr>`).join('\n') : '<tr><td colspan="6" class="empty-row">Sin registros en este mes.</td></tr>'}
          </tbody>
          <tfoot>
            <tr class="totals-row">
              <td>TOTAL MES</td>
              <td class="num-col">${Number(monthly.totalJobs || 0)}</td>
              <td class="num-col">${Number(monthly.printedCount || 0)}</td>
              <td class="num-col">${Number(monthly.totalCopies || 0)}V</td>
              <td class="num-col">${Number(monthly.totalSqm || 0).toFixed(2)} m²</td>
              <td class="num-col">${Number(monthly.totalInkMl || 0).toFixed(0)} ml</td>
            </tr>
          </tfoot>
        </table>
      </div>
      ${materialsBreakdownHtml}
      ${(advisors.length || designers.length) ? `<div class="split-two">
        <div class="section-block">
          <div class="section-title">Top Asesores del Mes</div>
          <table>
            <thead><tr><th>Asesor</th><th class="num-col">Artes</th><th class="num-col">m²</th></tr></thead>
            <tbody>${advisors.map((a) => `<tr><td>${escapeHtml(a.name)}</td><td class="num-col">${a.count}</td><td class="num-col">${Number(a.sqm || 0).toFixed(2)} m²</td></tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="section-block">
          <div class="section-title">Top Diseñadores del Mes</div>
          <table>
            <thead><tr><th>Diseñador</th><th class="num-col">Artes</th><th class="num-col">m²</th></tr></thead>
            <tbody>${designers.map((d) => `<tr><td>${escapeHtml(d.name)}</td><td class="num-col">${d.count}</td><td class="num-col">${Number(d.sqm || 0).toFixed(2)} m²</td></tr>`).join('')}</tbody>
          </table>
        </div>
      </div>` : ''}
    `;
  } else if (reportMode === 'weekly' && weekly) {
    const dayRows = Array.isArray(weekly.days) ? weekly.days : [];
    const advisors = Array.isArray(weekly.advisors) ? weekly.advisors : [];
    const designers = Array.isArray(weekly.designers) ? weekly.designers : [];

    mainBodyHtml = `
      <div class="section-block">
        <div class="section-title">Resumen por día de la semana (${escapeHtml(weekly.rangeLabel || 'Últimos 7 días')})</div>
        <table>
          <thead>
            <tr>
              <th>Día / Fecha</th>
              <th class="num-col">Trabajos</th>
              <th class="num-col">Impresos</th>
              <th class="num-col">Pendientes</th>
              <th class="num-col">Copias</th>
              <th class="num-col">Área (m²)</th>
            </tr>
          </thead>
          <tbody>
            ${dayRows.length ? dayRows.map((d) => `<tr>
              <td><strong>${escapeHtml(d.label || d.dateKey)}</strong></td>
              <td class="num-col">${Number(d.totalJobs || 0)}</td>
              <td class="num-col">${Number(d.printedCount || 0)}</td>
              <td class="num-col">${Number(d.pendingCount || 0)}</td>
              <td class="num-col">${Number(d.totalCopies || 0)}V</td>
              <td class="num-col">${Number(d.totalSqm || 0).toFixed(2)} m²</td>
            </tr>`).join('\n') : '<tr><td colspan="6" class="empty-row">Sin registros en la semana.</td></tr>'}
          </tbody>
          <tfoot>
            <tr class="totals-row">
              <td>TOTAL SEMANA</td>
              <td class="num-col">${Number(weekly.totalJobs || 0)}</td>
              <td class="num-col">${Number(weekly.printedCount || 0)}</td>
              <td class="num-col">${Number(weekly.pendingCount || 0)}</td>
              <td class="num-col">${Number(weekly.totalCopies || 0)}V</td>
              <td class="num-col">${Number(weekly.totalSqm || 0).toFixed(2)} m²</td>
            </tr>
          </tfoot>
        </table>
      </div>
      ${materialsBreakdownHtml}
      ${(advisors.length || designers.length) ? `<div class="split-two">
        <div class="section-block">
          <div class="section-title">Totales por Asesor</div>
          <table>
            <thead><tr><th>Asesor</th><th class="num-col">Artes</th><th class="num-col">m²</th></tr></thead>
            <tbody>${advisors.map((a) => `<tr><td>${escapeHtml(a.name)}</td><td class="num-col">${a.count}</td><td class="num-col">${Number(a.sqm || 0).toFixed(2)} m²</td></tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="section-block">
          <div class="section-title">Totales por Diseño</div>
          <table>
            <thead><tr><th>Diseñador</th><th class="num-col">Artes</th><th class="num-col">m²</th></tr></thead>
            <tbody>${designers.map((d) => `<tr><td>${escapeHtml(d.name)}</td><td class="num-col">${d.count}</td><td class="num-col">${Number(d.sqm || 0).toFixed(2)} m²</td></tr>`).join('')}</tbody>
          </table>
        </div>
      </div>` : ''}
    `;
  } else {
    const rowsHtml = items.length
      ? items.map((item, idx) => {
        const thumbUrl = includeThumbs && idx < maxThumbItems ? resolveLocalThumbDataUrl(item) : '';
        const timeText = String(item.timeText || item.observedAt || item.detected_at || '—');
        const sourceText = String(item.sourceText || item.printerName || item.designerName || '—');
        const jobText = String(item.jobText || item.jobTitle || item.fileName || 'Sin nombre');
        const sizeText = String(item.sizeText || (item.widthCm && item.heightCm ? `${item.widthCm}×${item.heightCm} cm` : '—'));
        const copiesVal = Math.max(1, Number(item?.copies) || 1);
        const sqmVal = estimateItemSqm(item);
        const materialText = String(item.materialText || item.materialCode || item.material_code || '—');
        const statusText = String(item.statusText || item.status || 'Registrado');
        const urgentBadge = item.isUrgent ? '<span class="badge-urgent">URGENTE</span>' : '';
        const tagsList = Array.isArray(item.tags) ? item.tags.filter(Boolean).slice(0, 6) : [];
        const tagsHtml = tagsList.length
          ? `<div class="tags-line">${tagsList.map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')}</div>`
          : '';

        const thumbCell = includeThumbs
          ? `<td class="thumb-cell">${thumbUrl ? `<img class="thumb-img" src="${escapeHtml(thumbUrl)}" alt="" />` : '<span class="thumb-empty">Sin vista</span>'}</td>`
          : '';

        return `<tr>
          <td class="num-col">${idx + 1}</td>
          ${thumbCell}
          <td class="time-col">${escapeHtml(timeText)}</td>
          <td>
            <div class="job-title">${escapeHtml(jobText)} ${urgentBadge}</div>
            <div class="job-sub">${escapeHtml(sourceText)}</div>
            ${tagsHtml}
          </td>
          <td><span class="pill-mat">${escapeHtml(materialText)}</span></td>
          <td class="time-col">${escapeHtml(sizeText)} · ${copiesVal}V</td>
          <td class="num-col">${sqmVal > 0 ? `${sqmVal.toFixed(2)} m²` : '—'}</td>
          <td><span class="pill-status">${escapeHtml(statusText)}</span></td>
        </tr>`;
      }).join('\n')
      : `<tr><td colspan="${includeThumbs ? 8 : 7}" class="empty-row">No hay registros en la selección actual.</td></tr>`;

    mainBodyHtml = `
      <table>
        <thead>
          <tr>
            <th class="num-col">#</th>
            ${includeThumbs ? '<th class="thumb-cell">Vista</th>' : ''}
            <th>Hora</th>
            <th>Trabajo y Tags</th>
            <th>Material</th>
            <th>Medidas</th>
            <th class="num-col">m²</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr class="totals-row">
            <td colspan="${includeThumbs ? 4 : 3}">TOTALES (${summary.totalJobs} trabajos)</td>
            <td>${materialRowsList.length} mat.</td>
            <td>${summary.totalCopies} copias</td>
            <td class="num-col">${summary.totalSqm.toFixed(2)} m²</td>
            <td>—</td>
          </tr>
        </tfoot>
      </table>
      ${materialsBreakdownHtml}
    `;
  }

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    background: #ffffff;
    color: #0f172a;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page {
    padding: 22px 26px 28px;
    width: 100%;
    max-width: 1120px;
    margin: 0 auto;
  }
  .banner {
    background: linear-gradient(135deg, #0b1020 0%, #111a33 70%, #182342 100%);
    color: #f8fafc;
    border-radius: 14px;
    padding: 18px 22px;
    position: relative;
    overflow: hidden;
    margin-bottom: 14px;
  }
  .banner::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 4px;
    background: linear-gradient(90deg, #06b6d4 0%, #8b5cf6 52%, #ec4899 100%);
  }
  .banner-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    flex-wrap: wrap;
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 6px;
  }
  .brand-mark {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    background: linear-gradient(135deg, #06b6d4, #ec4899);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 13px;
    color: #fff;
  }
  .brand-name {
    font-size: 12px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #93c5fd;
    font-weight: 700;
  }
  h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.2;
  }
  .subtitle {
    margin: 4px 0 0;
    font-size: 12px;
    color: #cbd5e1;
  }
  .meta-box {
    text-align: right;
    font-size: 11px;
    color: #cbd5e1;
    line-height: 1.5;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 12px;
  }
  .kpi-card {
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    border-radius: 10px;
    padding: 10px 12px;
  }
  .kpi-label {
    font-size: 11px;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin-bottom: 4px;
  }
  .kpi-val {
    font-size: 19px;
    font-weight: 700;
    color: #0f172a;
  }
  .mat-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 14px;
  }
  .mat-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    background: #eef2ff;
    border: 1px solid #c7d2fe;
    color: #1e293b;
    font-size: 11px;
  }
  .section-block {
    margin-top: 16px;
  }
  .section-title {
    font-size: 13px;
    font-weight: 700;
    color: #1e293b;
    margin-bottom: 6px;
  }
  .split-two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11.5px;
  }
  thead th {
    background: #f1f5f9;
    color: #334155;
    text-align: left;
    font-size: 10.5px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 7px 8px;
    border-top: 1px solid #cbd5e1;
    border-bottom: 1px solid #cbd5e1;
  }
  tbody td {
    padding: 6px 8px;
    border-bottom: 1px solid #e2e8f0;
    vertical-align: middle;
  }
  tbody tr:nth-child(even) {
    background: #fafcff;
  }
  tfoot .totals-row td {
    background: #e0f2fe;
    color: #0c4a6e;
    font-weight: 700;
    padding: 8px;
    border-top: 2px solid #0284c7;
    border-bottom: 2px solid #0284c7;
  }
  .num-col {
    text-align: right;
    color: #334155;
    font-weight: 600;
    white-space: nowrap;
  }
  thead th.num-col:first-child,
  tbody td.num-col:first-child {
    width: 36px;
    text-align: center;
  }
  .time-col {
    white-space: nowrap;
    color: #475569;
    font-size: 11px;
  }
  .thumb-cell {
    width: 60px;
  }
  .thumb-img {
    width: 48px;
    height: 36px;
    object-fit: cover;
    border-radius: 5px;
    border: 1px solid #cbd5e1;
    display: block;
    background: #0f172a;
  }
  .thumb-empty {
    display: inline-block;
    width: 48px;
    padding: 5px 2px;
    text-align: center;
    font-size: 9.5px;
    color: #94a3b8;
    border: 1px dashed #cbd5e1;
    border-radius: 5px;
  }
  .job-title {
    font-weight: 600;
    color: #0f172a;
    word-break: break-word;
  }
  .job-sub {
    font-size: 10.5px;
    color: #64748b;
    margin-top: 1px;
  }
  .tags-line {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 3px;
  }
  .tag-chip {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 4px;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    color: #334155;
    font-size: 9.5px;
  }
  .pill-mat {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 6px;
    background: #e0f2fe;
    color: #0369a1;
    font-weight: 600;
    font-size: 10.5px;
  }
  .pill-status {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 6px;
    background: #f1f5f9;
    color: #334155;
    font-size: 10.5px;
  }
  .badge-urgent {
    display: inline-block;
    margin-left: 4px;
    padding: 1px 6px;
    border-radius: 4px;
    background: #fef3c7;
    color: #b45309;
    border: 1px solid #fcd34d;
    font-size: 9.5px;
    font-weight: 700;
  }
  .empty-row {
    text-align: center;
    padding: 24px;
    color: #64748b;
  }
  .footer {
    margin-top: 14px;
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: #64748b;
    border-top: 1px solid #e2e8f0;
    padding-top: 8px;
  }
</style>
</head>
<body>
  <div class="page">
    <div class="banner">
      <div class="banner-top">
        <div>
          <div class="brand-row">
            <span class="brand-mark">V</span>
            <span class="brand-name">VISUAL CORP · CONTROL DE PRODUCCIÓN</span>
          </div>
          <h1>${escapeHtml(title)}</h1>
          <p class="subtitle">${escapeHtml(subtitle)}</p>
        </div>
        <div class="meta-box">
          <div><strong>Sucursal:</strong> ${escapeHtml(branchLabel)}</div>
          <div><strong>Estación:</strong> ${escapeHtml(deviceLabel)}</div>
          <div><strong>Generado:</strong> ${escapeHtml(dateLabel)}</div>
          <div><strong>Miniaturas:</strong> ${isSummaryMode ? 'No aplica (Resumen general)' : (includeThumbs ? 'Incluidas' : 'Omitidas')}</div>
        </div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">${reportMode === 'monthly' ? 'Trabajos en mes' : (reportMode === 'weekly' ? 'Trabajos en semana' : 'Trabajos en lista')}</div>
        <div class="kpi-val">${Number(effectiveSummary.totalJobs || 0)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Copias totales</div>
        <div class="kpi-val">${Number(effectiveSummary.totalCopies || 0)}V</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Área total (m²)</div>
        <div class="kpi-val">${Number(effectiveSummary.totalSqm || 0).toFixed(2)} m²</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${reportMode === 'monthly' ? 'Tinta est. (L / ml)' : (reportMode === 'weekly' ? 'Materiales distintos' : 'Urgentes')}</div>
        <div class="kpi-val">${reportMode === 'monthly' ? `${Number(effectiveSummary.totalInkLiters || 0).toFixed(2)} L` : (reportMode === 'weekly' ? materialRowsList.length : Number(effectiveSummary.urgentCount || 0))}</div>
      </div>
    </div>

    ${materialChipsHtml ? `<div class="mat-bar">${materialChipsHtml}</div>` : ''}
    ${mainBodyHtml}

    <div class="footer">
      <span>Generado automáticamente desde Visual Corp Control</span>
      <span>Total: ${Number(effectiveSummary.totalJobs || 0)} registro(s) · ${Number(effectiveSummary.totalCopies || 0)}V · ${Number(effectiveSummary.totalSqm || 0).toFixed(2)} m²</span>
    </div>
  </div>
</body>
</html>`;
}

async function exportDailyReport(payload = {}, deps = {}) {
  const { BrowserWindow, dialog, shell, parentWindow = null } = deps;
  if (!BrowserWindow || !dialog) {
    throw new Error('Dependencias de Electron no disponibles para exportar reportes.');
  }

  let format = String(payload.format || 'pdf').trim().toLowerCase();
  if (format === 'jpeg') format = 'jpg';
  if (!['pdf', 'png', 'jpg'].includes(format)) {
    throw new Error(`Formato de reporte no soportado: ${format}`);
  }

  const today = new Date().toISOString().slice(0, 10);
  const defaultPrefix = payload.reportMode === 'monthly'
    ? `Reporte-Mensual-Impresion-${String(payload.monthlySummary?.monthKey || today.slice(0, 7))}`
    : `VisualCorp-Reporte-Impresion-${today}`;
  const baseName = String(payload.defaultFileName || defaultPrefix)
    .replace(/[<>:"/\\|?*]+/g, '-');

  const filtersByFormat = {
    pdf: [{ name: 'Documento PDF', extensions: ['pdf'] }],
    png: [{ name: 'Imagen PNG', extensions: ['png'] }],
    jpg: [{ name: 'Imagen JPG', extensions: ['jpg', 'jpeg'] }],
  };

  const saveDialogOpts = {
    title: `Guardar reporte (${format.toUpperCase()})`,
    defaultPath: `${baseName}.${format}`,
    filters: filtersByFormat[format],
  };

  const dlgResult = parentWindow
    ? await dialog.showSaveDialog(parentWindow, saveDialogOpts)
    : await dialog.showSaveDialog(saveDialogOpts);

  if (dlgResult.canceled || !dlgResult.filePath) {
    return { ok: false, canceled: true, message: 'Exportación cancelada.' };
  }

  const targetFile = dlgResult.filePath;
  const html = buildDailyReportHtml(payload);
  const tmpHtmlPath = path.join(os.tmpdir(), `vc-report-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.html`);

  const win = new BrowserWindow({
    show: false,
    width: 1120,
    height: 1400,
    backgroundColor: '#ffffff',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  try {
    await fs.promises.writeFile(tmpHtmlPath, html, 'utf8');
    await win.loadFile(tmpHtmlPath);
    await win.webContents.executeJavaScript(
      'Promise.all(Array.from(document.images).map((img) => img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 1500); })))'
    ).catch(() => {});
    await new Promise((r) => setTimeout(r, 160));

    let outBuffer;
    if (format === 'pdf') {
      outBuffer = await win.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: { top: 0.3, bottom: 0.3, left: 0.3, right: 0.3 },
      });
    } else {
      const measuredHeight = await win.webContents.executeJavaScript(
        'Math.min(Math.max(document.documentElement.scrollHeight, 720), 6000)'
      );
      const safeHeight = Number.isFinite(Number(measuredHeight)) ? Number(measuredHeight) : 1200;
      win.setContentSize(1120, Math.max(720, Math.min(6000, Math.ceil(safeHeight))));
      await new Promise((r) => setTimeout(r, 120));
      const image = await win.webContents.capturePage();
      outBuffer = format === 'png' ? image.toPNG() : image.toJPEG(92);
    }

    await fs.promises.writeFile(targetFile, outBuffer);
    if (shell && typeof shell.openPath === 'function') {
      void shell.openPath(targetFile).catch(() => {});
    }
    return {
      ok: true,
      filePath: targetFile,
      format,
      bytes: outBuffer.length,
      itemCount: Array.isArray(payload.items) ? payload.items.length : 0,
      message: `Reporte ${format.toUpperCase()} guardado en ${path.basename(targetFile)}.`,
    };
  } finally {
    await fs.promises.unlink(tmpHtmlPath).catch(() => {});
    if (!win.isDestroyed()) {
      win.destroy();
    }
  }
}

function csvEscapeCell(value) {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildArtRegistryCsv(items = []) {
  const list = Array.isArray(items) ? items : [];
  const header = [
    'Fecha',
    'Archivo',
    'Trabajo',
    'Estado',
    'Material',
    'Ancho (cm)',
    'Alto (cm)',
    'Copias',
    'm²',
    'Asesor',
    'Diseñador',
    'Orden',
    'Carpeta',
    'Origen PC',
  ];
  const rows = [header.map(csvEscapeCell).join(',')];
  for (const item of list) {
    const statusLabel = item?.status === 'printed'
      ? 'Impreso'
      : item?.status === 'archived'
        ? 'Archivado'
        : 'Pendiente';
    const dateVal = String(item?.printedAt || item?.detectedAt || item?.queueDate || '').slice(0, 19).replace('T', ' ');
    const sqmVal = estimateItemSqm(item);
    rows.push([
      dateVal,
      item?.fileName || '',
      item?.jobTitle || item?.fileName || '',
      statusLabel,
      normalizeMaterialCode(item?.materialCode || item?.material_code || ''),
      item?.widthCm ?? item?.width_cm ?? '',
      item?.heightCm ?? item?.height_cm ?? '',
      Math.max(1, Number(item?.copies) || 1),
      sqmVal > 0 ? sqmVal.toFixed(2) : '',
      item?.advisorName || item?.advisor_name || '',
      item?.designerName || item?.designer_name || '',
      item?.orderCode || item?.order_code || '',
      item?.printedFolder || item?.printed_folder || '',
      item?.sourceHostname || item?.source_hostname || '',
    ].map(csvEscapeCell).join(','));
  }
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

function buildArtRegistryJson({
  items = [],
  title = 'Registro de Artes Finales — Visual Corp',
  branchLabel = 'Visual Corp · Milagro',
  deviceLabel = 'Estación local',
  includeThumbs = true,
  vaultSummaries = {},
} = {}) {
  const list = Array.isArray(items) ? items : [];
  const summary = summarizeReportItems(list);
  const exportedItems = list.map((item) => {
    const base = {
      id: item?.id || '',
      fileKey: item?.fileKey || '',
      queueDate: item?.queueDate || '',
      fileName: item?.fileName || '',
      jobTitle: item?.jobTitle || item?.fileName || '',
      status: item?.status || 'pending',
      materialCode: item?.materialCode || '',
      materialLabel: item?.materialLabel || '',
      widthCm: item?.widthCm ?? null,
      heightCm: item?.heightCm ?? null,
      copies: Math.max(1, Number(item?.copies) || 1),
      totalSqm: Number(estimateItemSqm(item).toFixed(2)),
      advisorName: item?.advisorName || '',
      designerName: item?.designerName || '',
      orderCode: item?.orderCode || '',
      printedFolder: item?.printedFolder || '',
      detectedAt: item?.detectedAt || null,
      printedAt: item?.printedAt || null,
      sourceHostname: item?.sourceHostname || '',
    };
    if (includeThumbs) {
      const thumbData = resolveLocalThumbDataUrl(item);
      if (thumbData && thumbData.startsWith('data:image/')) {
        base.thumbDataUrl = thumbData;
      }
    }
    return base;
  });
  return JSON.stringify(
    {
      schema: 'visualcorp.art-registry.v1',
      title,
      branchLabel,
      deviceLabel,
      exportedAt: new Date().toISOString(),
      includeThumbs: Boolean(includeThumbs),
      summary: {
        totalItems: exportedItems.length,
        pendingCount: exportedItems.filter((i) => i.status !== 'printed' && i.status !== 'archived').length,
        printedCount: exportedItems.filter((i) => i.status === 'printed').length,
        totalCopies: summary.totalCopies,
        totalSqm: Number(summary.totalSqm.toFixed(2)),
        byMaterial: summary.materials,
      },
      vaultSummaries: vaultSummaries && typeof vaultSummaries === 'object' ? vaultSummaries : {},
      items: exportedItems,
    },
    null,
    2
  );
}

function buildStandaloneArtRegistryHtml({
  items = [],
  title = 'Registro de Artes Finales — Visual Corp',
  subtitle = '',
  branchLabel = 'Visual Corp · Milagro',
  deviceLabel = 'Estación local',
  includeThumbs = true,
  vaultSummaries = {},
} = {}) {
  const list = Array.isArray(items) ? items : [];
  const summary = summarizeReportItems(list);
  const exportedAtLabel = new Date().toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' });
  const pendingCount = list.filter((i) => i?.status !== 'printed' && i?.status !== 'archived').length;
  const printedCount = list.filter((i) => i?.status === 'printed').length;

  const cardsData = list.map((item) => {
    const thumb = includeThumbs ? resolveLocalThumbDataUrl(item) : '';
    const mat = normalizeMaterialCode(item?.materialCode || item?.material_code || '');
    const status = item?.status === 'printed' ? 'printed' : item?.status === 'archived' ? 'archived' : 'pending';
    const w = Number(item?.widthCm ?? item?.width_cm);
    const h = Number(item?.heightCm ?? item?.height_cm);
    const sizeText = Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? `${w}×${h} cm` : '—';
    const copies = Math.max(1, Number(item?.copies) || 1);
    const sqm = estimateItemSqm(item);
    return {
      fileName: String(item?.fileName || ''),
      jobTitle: String(item?.jobTitle || item?.fileName || 'Sin título'),
      status,
      material: mat,
      sizeText,
      copies,
      sqm: sqm > 0 ? Number(sqm.toFixed(2)) : 0,
      advisor: String(item?.advisorName || item?.advisor_name || ''),
      designer: String(item?.designerName || item?.designer_name || ''),
      orderCode: String(item?.orderCode || item?.order_code || ''),
      folder: String(item?.printedFolder || item?.printed_folder || ''),
      date: String(item?.printedAt || item?.detectedAt || item?.queueDate || '').slice(0, 16).replace('T', ' '),
      thumb,
    };
  });

  const safeJson = JSON.stringify(cardsData).replace(/</g, '\\u003c');
  const safeSummariesJson = JSON.stringify(vaultSummaries || {}).replace(/</g, '\\u003c');
  const materialChipsHtml = (summary.materials || [])
    .slice(0, 12)
    .map((m) => `<span class="chip">${escapeHtml(m.code)}: ${m.count} · ${m.sqm.toFixed(2)} m²</span>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  :root{--bg:#0b1120;--panel:#111a2e;--border:rgba(148,163,184,.2);--text:#f1f5f9;--muted:#94a3b8;--accent:#38bdf8;--ok:#34d399;--warn:#fbbf24;}
  @media (prefers-color-scheme: light){:root{--bg:#f1f5f9;--panel:#ffffff;--border:rgba(15,23,42,.12);--text:#0f172a;--muted:#475569;--accent:#0284c7;--ok:#059669;--warn:#d97706;}}
  *{box-sizing:border-box}
  body{margin:0;padding:18px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text)}
  .wrap{max-width:1280px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
  .head,.panel{background:var(--panel);border:1px solid var(--border);border-radius:14px;padding:16px}
  h1{margin:0 0 4px;font-size:20px}
  .sub{margin:0;color:var(--muted);font-size:13px}
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-top:12px}
  .kpi{border:1px solid var(--border);border-radius:10px;padding:10px}
  .kpi small{display:block;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
  .kpi strong{font-size:20px;display:block;margin-top:2px}
  .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
  .chip{padding:4px 9px;border-radius:999px;font-size:12px;border:1px solid var(--border);color:var(--text)}
  .controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .controls input,.controls select,.btn{padding:8px 11px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--text);font:inherit;font-size:13px}
  .controls input{flex:1 1 200px;min-width:0}
  .btn{cursor:pointer}
  .btn.active{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
  .card{background:var(--panel);border:1px solid var(--border);border-radius:12px;overflow:hidden;display:flex;flex-direction:column}
  .thumb{aspect-ratio:4/3;background:rgba(15,23,42,.35);display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px;cursor:pointer;overflow:hidden}
  .thumb img{width:100%;height:100%;object-fit:contain;display:block}
  .body{padding:10px;display:flex;flex-direction:column;gap:5px;font-size:12.5px}
  .title{font-weight:700;word-break:break-word;line-height:1.25}
  .meta{color:var(--muted);font-size:11.5px;display:flex;flex-wrap:wrap;gap:6px}
  .badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:600}
  .b-printed{background:rgba(52,211,153,.16);color:var(--ok)}
  .b-pending{background:rgba(251,191,36,.16);color:var(--warn)}
  .modal{position:fixed;inset:0;background:rgba(2,6,23,.88);display:none;align-items:center;justify-content:center;padding:18px;z-index:50}
  .modal.open{display:flex}
  .modal img{max-width:95vw;max-height:85vh;border-radius:10px;background:#000}
  .empty{text-align:center;padding:28px;color:var(--muted)}
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <h1>${escapeHtml(title)}</h1>
    <p class="sub">${escapeHtml(subtitle || `${branchLabel} · ${deviceLabel} · Exportado ${exportedAtLabel} · Autocontenido offline${includeThumbs ? ' con miniaturas WebP' : ''}`)}</p>
    <div class="kpis">
      <div class="kpi"><small>Total artes</small><strong>${list.length}</strong></div>
      <div class="kpi"><small>Pendientes</small><strong>${pendingCount}</strong></div>
      <div class="kpi"><small>Impresos</small><strong>${printedCount}</strong></div>
      <div class="kpi"><small>Copias</small><strong>${summary.totalCopies}V</strong></div>
      <div class="kpi"><small>Área total</small><strong>${summary.totalSqm.toFixed(2)} m²</strong></div>
    </div>
    <div class="chips">${materialChipsHtml}</div>
  </div>
  <div class="panel controls">
    <input id="q" type="search" placeholder="Buscar archivo, asesor, diseñador, orden o material…" />
    <button class="btn active" data-st="all">Todos</button>
    <button class="btn" data-st="pending">Pendientes</button>
    <button class="btn" data-st="printed">Impresos</button>
    <select id="mat"><option value="">Todos los materiales</option></select>
    <span id="cnt" class="sub" style="margin-left:auto"></span>
  </div>
  <div id="grid" class="grid"></div>
</div>
<div id="modal" class="modal"><img id="mimg" alt="Vista previa" /></div>
<script>
const ITEMS = ${safeJson};
const SUMMARIES = ${safeSummariesJson};
const q = document.getElementById('q');
const mat = document.getElementById('mat');
const grid = document.getElementById('grid');
const cnt = document.getElementById('cnt');
const modal = document.getElementById('modal');
const mimg = document.getElementById('mimg');
let stFilter = 'all';
Array.from(new Set(ITEMS.map((x) => x.material).filter(Boolean))).sort().forEach((m) => {
  const o = document.createElement('option'); o.value = m; o.textContent = m; mat.appendChild(o);
});
function render() {
  const term = q.value.trim().toLowerCase();
  const mVal = mat.value;
  const rows = ITEMS.filter((it) => {
    if (stFilter !== 'all' && it.status !== stFilter) return false;
    if (mVal && it.material !== mVal) return false;
    if (term) {
      const hay = [it.fileName, it.jobTitle, it.advisor, it.designer, it.orderCode, it.material, it.folder].join(' ').toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });
  cnt.textContent = rows.length + ' de ' + ITEMS.length;
  if (!rows.length) { grid.innerHTML = '<div class="empty">Sin coincidencias.</div>'; return; }
  grid.innerHTML = '';
  for (const it of rows) {
    const card = document.createElement('article'); card.className = 'card';
    const th = document.createElement('div'); th.className = 'thumb';
    if (it.thumb) {
      const img = document.createElement('img'); img.loading = 'lazy'; img.src = it.thumb; img.alt = it.jobTitle;
      th.appendChild(img);
      th.onclick = () => { mimg.src = it.thumb; modal.classList.add('open'); };
    } else { th.textContent = 'Sin miniatura'; }
    const bd = document.createElement('div'); bd.className = 'body';
    const ttl = document.createElement('div'); ttl.className = 'title'; ttl.textContent = it.jobTitle;
    const badge = document.createElement('span'); badge.className = 'badge ' + (it.status === 'printed' ? 'b-printed' : 'b-pending');
    badge.textContent = it.status === 'printed' ? 'Impreso' : 'Pendiente';
    const m1 = document.createElement('div'); m1.className = 'meta';
    m1.textContent = [it.material, it.sizeText, it.copies + 'V', it.sqm ? it.sqm.toFixed(2) + ' m²' : ''].filter(Boolean).join(' · ');
    const m2 = document.createElement('div'); m2.className = 'meta';
    m2.textContent = [it.advisor && ('Asesor: ' + it.advisor), it.designer && ('Diseño: ' + it.designer), it.orderCode && ('#' + it.orderCode), it.date].filter(Boolean).join(' · ');
    bd.append(badge, ttl, m1, m2);
    card.append(th, bd);
    grid.appendChild(card);
  }
}
document.querySelectorAll('.btn[data-st]').forEach((b) => {
  b.onclick = () => {
    stFilter = b.dataset.st;
    document.querySelectorAll('.btn[data-st]').forEach((x) => x.classList.toggle('active', x === b));
    render();
  };
});
q.addEventListener('input', render);
mat.addEventListener('change', render);
modal.addEventListener('click', () => modal.classList.remove('open'));
window.__VC_REGISTRY_SUMMARIES = SUMMARIES;
render();
</script>
</body>
</html>`;
}

async function exportArtRegistry(payload = {}, { dialog, shell, parentWindow } = {}) {
  const format = ['html', 'json', 'csv'].includes(String(payload?.format || '').toLowerCase())
    ? String(payload.format).toLowerCase()
    : 'html';
  const includeThumbs = payload?.includeThumbs !== false;
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const dateStamp = new Date().toISOString().slice(0, 10);
  const ext = format;
  const filterName = format === 'html'
    ? 'Registro HTML Autocontenido (WebP)'
    : format === 'json'
      ? 'Registro JSON Portable (WebP)'
      : 'Hoja CSV (Excel / Sheets)';
  const defaultFileName = `VisualCorp-Registro-Artes-${dateStamp}.${ext}`;
  const defaultPath = path.join(os.homedir() || '', 'Downloads', defaultFileName);

  const saveRes = await dialog.showSaveDialog(parentWindow || undefined, {
    title: `Exportar registro de Artes Finales (${ext.toUpperCase()})`,
    defaultPath,
    filters: [{ name: filterName, extensions: [ext] }],
  });
  if (saveRes.canceled || !saveRes.filePath) {
    return { ok: false, canceled: true };
  }

  let content = '';
  if (format === 'csv') {
    content = buildArtRegistryCsv(items);
  } else if (format === 'json') {
    content = buildArtRegistryJson({
      items,
      title: payload?.title,
      branchLabel: payload?.branchLabel,
      deviceLabel: payload?.deviceLabel,
      includeThumbs,
      vaultSummaries: payload?.vaultSummaries,
    });
  } else {
    content = buildStandaloneArtRegistryHtml({
      items,
      title: payload?.title,
      subtitle: payload?.subtitle,
      branchLabel: payload?.branchLabel,
      deviceLabel: payload?.deviceLabel,
      includeThumbs,
      vaultSummaries: payload?.vaultSummaries,
    });
  }

  await fs.promises.writeFile(saveRes.filePath, content, 'utf8');
  const bytes = Buffer.byteLength(content, 'utf8');
  if (shell && typeof shell.openPath === 'function' && format === 'html') {
    void shell.openPath(saveRes.filePath).catch(() => {});
  }
  return {
    ok: true,
    filePath: saveRes.filePath,
    format,
    bytes,
    itemCount: items.length,
    includeThumbs,
    message: `Registro ${format.toUpperCase()} guardado (${items.length} artes · ${(bytes / 1024).toFixed(1)} KB).`,
  };
}

module.exports = {
  buildDailyReportHtml,
  exportDailyReport,
  buildStandaloneArtRegistryHtml,
  buildArtRegistryCsv,
  buildArtRegistryJson,
  exportArtRegistry,
  summarizeReportItems,
  estimateItemSqm,
};
