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

module.exports = {
  buildDailyReportHtml,
  exportDailyReport,
  summarizeReportItems,
  estimateItemSqm,
};
