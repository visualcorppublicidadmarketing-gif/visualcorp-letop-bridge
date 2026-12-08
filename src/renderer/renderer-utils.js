(() => {
  const BUTTON_LABELS = {
    play: 'Play / Print',
    pause_resume: 'Pausa / Continuar',
    cancel: 'Cancelar',
  };

  const TILE_ICON_OPTIONS = [
    { key: 'zap', label: 'Rayo', paths: ['M13 2 3 14h9l-1 8 10-12h-9l1-8Z'] },
    { key: 'sparkles', label: 'Rutina', paths: ['M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3Z', 'M5 16l.9 2.1L8 19l-2.1.9L5 22l-.9-2.1L2 19l2.1-.9L5 16Z'] },
    { key: 'droplets', label: 'Limpieza', paths: ['M12 2.7 6.3 9.4A6.5 6.5 0 1 0 17.7 9.4L12 2.7Z'] },
    { key: 'play', label: 'Play', paths: ['M7 5l12 7-12 7V5Z'] },
    { key: 'pause', label: 'Pausa', paths: ['M7 5h4v14H7z', 'M13 5h4v14h-4z'] },
    { key: 'folder', label: 'Carpeta', paths: ['M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z'] },
    { key: 'wrench', label: 'Ajuste', paths: ['M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z'] },
    { key: 'camera', label: 'Cámara', paths: ['M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z', 'M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z'] },
    { key: 'sun', label: 'Inicio', paths: ['M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41'] },
    { key: 'moon', label: 'Cierre', paths: ['M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z'] },
    { key: 'printer', label: 'Impresora', paths: ['M6 9V3h12v6', 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2', 'M6 14h12v7H6z'] },
    { key: 'scissors', label: 'Corte', paths: ['M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12'] },
    { key: 'check', label: 'Listo', paths: ['M20 6 9 17l-5-5'] },
    { key: 'shield', label: 'Seguro', paths: ['M12 3 4 7v6c0 5 3.4 7.7 8 9 4.6-1.3 8-4 8-9V7l-8-4Z'] },
  ];
  const TILE_ICON_MAP = Object.fromEntries(TILE_ICON_OPTIONS.map((item) => [item.key, item]));

  const TILE_COLOR_OPTIONS = [
    { key: 'cyan', label: 'Cyan', hex: '#06b6d4' },
    { key: 'violet', label: 'Violeta', hex: '#8b5cf6' },
    { key: 'emerald', label: 'Esmeralda', hex: '#10b981' },
    { key: 'amber', label: 'Ámbar', hex: '#f59e0b' },
    { key: 'rose', label: 'Rosa', hex: '#f43f5e' },
    { key: 'blue', label: 'Azul', hex: '#3b82f6' },
  ];
  const TILE_COLOR_MAP = Object.fromEntries(TILE_COLOR_OPTIONS.map((item) => [item.key, item]));

  const SYSTEM_ACTION_LABELS = {
    safe_cleanup: 'Limpieza segura PC',
    pause_and_capture: 'Pausar y capturar',
    hardware_audit: 'Auditoría hardware',
  };

  function createTileIconSvg(iconKey, size = 18) {
    const def = TILE_ICON_MAP[iconKey] || TILE_ICON_MAP.zap;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of def.paths) {
      const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      pathEl.setAttribute('d', d);
      svg.appendChild(pathEl);
    }
    return svg;
  }

  function formatTime(isoString) {
    if (!isoString) return '--:--:--';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString('es-EC', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return '--:--:--';
    }
  }

  function formatDateTime(isoString) {
    if (!isoString) return 'Sin registro';
    try {
      const d = new Date(isoString);
      return d.toLocaleString('es-EC', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } catch {
      return String(isoString);
    }
  }

  function formatUptimeShort(totalSeconds) {
    const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
    const hours = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  }

  // Window titles can contain a program name; only label an identifiable file as a file.
  function observedFile(value) {
    const text = typeof value === 'string' ? value.trim() : '';
    return /\.(?:prn|prt|pdf|tiff?|jpe?g|png|eps|ps|ai|bmp)(?:$|[\s"'\])}])/i.test(text) ? text : 'No disponible';
  }

  function observedProgress(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? `${value}%` : 'No disponible';
  }

  function observedDate(value) {
    if (!value) return 'No disponible';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'No disponible' : date.toLocaleString('es-EC');
  }

  function formatHardwareReportForPurchases(audit, printerName = 'Puente Windows') {
    if (!audit || !audit.ok) return '';
    const raw = audit.raw || {};
    const host = raw.os?.hostname || 'PC';
    const lines = [
      `INFORME DE HARDWARE Y COMPRAS — VISUAL CORP`,
      `Equipo: ${host} (${printerName || 'Puente Windows'})`,
      `Fecha: ${formatDateTime(audit.collectedAt)}`,
      `Puntaje: ${audit.overallScore}/100 · Estado: ${audit.healthGrade.toUpperCase()}`,
      `Resumen: ${audit.summary}`,
      '',
      'ESPECIFICACIONES ACTUALES:',
    ];
    for (const comp of Object.values(audit.componentGrades || {})) {
      lines.push(`- ${comp.label}: ${comp.detail} [${comp.grade}]`);
    }
    lines.push('', 'QUÉ NECESITA COMPRARSE / ACTUALIZARSE:');
    const recs = Array.isArray(audit.recommendations) ? audit.recommendations : [];
    if (!recs.length) {
      lines.push('- Sin compras urgentes requeridas.');
    } else {
      recs.forEach((r, idx) => {
        lines.push(`${idx + 1}. [${String(r.severity || '').toUpperCase()}] ${r.title}`);
        lines.push(`   Motivo: ${r.reason}`);
        lines.push(`   Compra / Acción: ${r.suggestedPurchase}`);
      });
    }
    return lines.join('\n');
  }

  window.vcRendererUtils = {
    BUTTON_LABELS,
    TILE_ICON_OPTIONS,
    TILE_ICON_MAP,
    TILE_COLOR_OPTIONS,
    TILE_COLOR_MAP,
    SYSTEM_ACTION_LABELS,
    createTileIconSvg,
    formatTime,
    formatDateTime,
    formatUptimeShort,
    observedFile,
    observedProgress,
    observedDate,
    formatHardwareReportForPurchases,
  };
})();
