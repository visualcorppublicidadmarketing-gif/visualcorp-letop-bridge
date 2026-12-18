(() => {
  'use strict';

  const UNIT_TO_INCHES = {
    in: 1,
    cm: 1 / 2.54,
    mm: 1 / 25.4,
    m: 100 / 2.54,
    px: null,
  };

  const MATERIALS = [
    ['ec', 'EC · Lona económica'],
    ['vn', 'VN · Vinil adhesivo'],
    ['vn_lam', 'VN LAM · Vinil laminado'],
    ['vn_trans', 'VN TRANS · Vinil transparente'],
    ['vn_mate', 'VN MATE · Vinil mate'],
    ['vn_ref', 'VN REF · Vinil reflectivo'],
    ['micro', 'MICRO · Microperforado'],
    ['bl', 'BL · Backlight'],
    ['tl', 'TL · Traslúcida'],
    ['lona', 'LONA · Lona premium'],
    ['lc', 'LC · Lona campaña'],
    ['canvas', 'CANVAS · Lienzo'],
    ['tela', 'TELA · Sintética'],
    ['dtf', 'DTF · Textil'],
    ['papel', 'PAPEL · Fotográfico'],
  ];

  const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

  let initialized = false;
  let pdfJsLib = null;
  let activePdfDoc = null;
  let activePdfPage = 1;
  let activePdfPages = 1;

  const state = {
    queue: [],
    activeIndex: -1,
    aspectRatio: 1,
    lockAspect: true,
    rotateDeg: 0,
    mirrorHorizontal: false,
    artId: 'ART-00000',
    orders: [],
    engines: [],
    optFilePath: '',
    customNameDirty: false,
    busy: false,
  };

  const $ = (id) => document.getElementById(id);

  function generateLocalArtId() {
    let code = '';
    const arr = new Uint8Array(5);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < 5; i += 1) arr[i] = Math.floor(Math.random() * 255);
    }
    for (let i = 0; i < 5; i += 1) {
      code += CROCKFORD[arr[i] % CROCKFORD.length];
    }
    return `ART-${code}`;
  }

  function fmtRound(val, unit) {
    if (!Number.isFinite(val) || val <= 0) return '';
    if (unit === 'px') return String(Math.max(1, Math.round(val)));
    if (unit === 'm') return String(Number(val.toFixed(3)));
    if (unit === 'in') return String(Number(val.toFixed(2)));
    if (unit === 'mm') return String(Number(val.toFixed(1)));
    return String(Number(val.toFixed(2)));
  }

  function convertValue(val, fromUnit, toUnit, dpi) {
    const v = Number(val);
    if (!Number.isFinite(v) || v <= 0) return 0;
    if (fromUnit === toUnit) return v;
    const d = Number(dpi) || 150;
    const inches = fromUnit === 'px' ? v / d : v * UNIT_TO_INCHES[fromUnit];
    return toUnit === 'px' ? inches * d : inches / UNIT_TO_INCHES[toUnit];
  }

  function toPixels(val, unit, dpi) {
    const v = Math.max(0.01, Number(val) || 0);
    const d = Number(dpi) || 150;
    const inches = unit === 'px' ? v / d : v * UNIT_TO_INCHES[unit];
    return Math.max(1, Math.round(inches * d));
  }

  function toCm(val, unit, dpi) {
    return convertValue(val, unit, 'cm', dpi);
  }

  function sanitizeFilename(s) {
    return String(s || '')
      .replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function activeItem() {
    return state.activeIndex >= 0 && state.activeIndex < state.queue.length
      ? state.queue[state.activeIndex]
      : null;
  }

  function populateMaterialsSelect() {
    const sel = $('tsMaterialSelect');
    if (!sel || sel.options.length > 0) return;
    for (const [code, label] of MATERIALS) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = label;
      sel.appendChild(opt);
    }
  }

  async function ensurePdfJs() {
    if (pdfJsLib) return pdfJsLib;
    const mod = await import('./vendor/pdf.min.mjs');
    if (mod.GlobalWorkerOptions) {
      mod.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
    }
    pdfJsLib = mod;
    return pdfJsLib;
  }

  async function refreshOrdersList() {
    const sel = $('tsOrderSelect');
    if (!sel || !window.letopBridge) return;
    const prevVal = sel.value;
    try {
      const [woRes, posRes] = await Promise.all([
        window.letopBridge.listWorkOrders({ limit: 50 }).catch(() => ({ ok: false, jobs: [] })),
        window.letopBridge.getAdminPosOrders({ limit: 25 }).catch(() => ({ ok: false, orders: [] })),
      ]);

      const combined = [];
      const seenCodes = new Set();

      for (const j of woRes?.jobs || []) {
        const code = String(j.sale_code || j.order_code || '').trim().toUpperCase();
        if (!code) continue;
        seenCodes.add(code);
        combined.push({
          code,
          jobId: j.id || null,
          title: j.title || '',
          customer: j.customer_name || '',
          advisor: j.advisor_name || '',
        });
      }

      for (const o of posRes?.orders || []) {
        const code = String(o.order_code || o.sale_code || '').trim().toUpperCase();
        if (!code || seenCodes.has(code)) continue;
        seenCodes.add(code);
        combined.push({
          code,
          jobId: null,
          title: o.summary || o.title || '',
          customer: o.customer_name || '',
          advisor: o.advisor_name || '',
        });
      }

      state.orders = combined;
      sel.innerHTML = '<option value="">Sin vincular aún (solo ID único)</option>';
      for (const ord of combined) {
        const opt = document.createElement('option');
        opt.value = ord.code;
        opt.dataset.jobId = ord.jobId || '';
        opt.dataset.customer = ord.customer || '';
        opt.dataset.advisor = ord.advisor || '';
        opt.textContent = `${ord.code}${ord.customer ? ` · ${ord.customer}` : ''}${ord.title ? ` (${ord.title.slice(0, 28)})` : ''}`;
        sel.appendChild(opt);
      }
      if (prevVal && seenCodes.has(prevVal)) {
        sel.value = prevVal;
      }
    } catch {
      // Ignore offline fetch failure cleanly
    }
  }

  async function refreshEngines() {
    if (!window.letopBridge?.getTiffStudioEngines) return;
    try {
      const res = await window.letopBridge.getTiffStudioEngines();
      if (!res?.ok) return;
      state.engines = res.engines || [];
      const line = $('tsEnginesStatusLine');
      const installBtn = $('tsInstallRealEsrganBtn');
      const outInput = $('tsOutputDirInput');
      if (outInput && !outInput.value && res.defaultOutputDir) {
        outInput.value = res.defaultOutputDir;
      }
      if (line) {
        const readyNames = state.engines.filter((e) => e.available).map((e) => e.label.split(' (')[0]);
        line.textContent = `Disponibles ahora: ${readyNames.join(' · ') || 'Sharp Pro CPU'}`;
      }
      if (installBtn) {
        installBtn.textContent = res.realesrganInstalled
          ? '✓ Real-ESRGAN IA GPU Listo'
          : 'Instalar Real-ESRGAN IA GPU (~70 MB)';
        installBtn.disabled = Boolean(res.realesrganInstalled);
      }
    } catch {
      // Ignore silently
    }
  }

  function updateQualityAndPreviewMeta() {
    const item = activeItem();
    const w = Number($('tsWidthInput')?.value || 0);
    const h = Number($('tsHeightInput')?.value || 0);
    const unit = $('tsUnitSelect')?.value || 'cm';
    const dpi = Number($('tsDpiSelect')?.value || 150);
    const bleed = Math.max(0, Number($('tsBleedCmInput')?.value || 0));

    const pill = $('tsQualityPill');
    const qText = $('tsQualityText');
    const pxEl = $('tsCalcPixels');
    const areaEl = $('tsCalcArea');
    const panEl = $('tsCalcPanels');

    if (!item || !(w > 0 && h > 0)) {
      if (pxEl) pxEl.textContent = '—';
      if (areaEl) areaEl.textContent = '—';
      if (panEl) panEl.textContent = '1 pieza';
      return;
    }

    const wPx = toPixels(w, unit, dpi);
    const hPx = toPixels(h, unit, dpi);
    const wCm = toCm(w, unit, dpi) + bleed * 2;
    const hCm = toCm(h, unit, dpi) + bleed * 2;

    if (pxEl) pxEl.textContent = `${wPx.toLocaleString('es-EC')} × ${hPx.toLocaleString('es-EC')} px`;
    if (areaEl) areaEl.textContent = `${wCm.toFixed(1)} × ${hCm.toFixed(1)} cm (${((wCm / 100) * (hCm / 100)).toFixed(2)} m²)`;

    const panelize = $('tsPanelizeToggle')?.checked;
    const rollCm = Number($('tsRollWidthSelect')?.value || 320);
    const overlapCm = Math.max(0, Number($('tsOverlapCmInput')?.value || 2.5));
    if (panEl) {
      if (panelize && wCm > rollCm) {
        const count = Math.max(2, Math.ceil((wCm - overlapCm) / Math.max(10, rollCm - overlapCm)));
        panEl.textContent = `${count} paneles (${rollCm} cm)`;
      } else {
        panEl.textContent = '1 pieza';
      }
    }

    if (item.isPdf) {
      if (pill) {
        pill.className = 'pill status-ok';
        pill.textContent = 'Vector PDF';
      }
      if (qText) {
        qText.textContent = `PDF vectorial rasterizado directo a ${dpi} DPI reales sin pérdida.`;
      }
    } else {
      const ratio = Math.max(wPx / Math.max(1, item.widthPx), hPx / Math.max(1, item.heightPx));
      const effDpi = Math.round(dpi / Math.max(0.01, ratio));
      if (pill && qText) {
        if (ratio > 2.25 || effDpi < 65) {
          pill.className = 'pill pill-amber';
          pill.textContent = `Baja (~${effDpi} DPI)`;
          qText.textContent = `Imagen pequeña para esta medida. Conviene Mejora IA ${ratio > 2.75 ? '4x' : '2x'} antes de exportar.`;
        } else if (ratio > 1.25 || effDpi < 110) {
          pill.className = 'pill';
          pill.textContent = `Media (~${effDpi} DPI)`;
          qText.textContent = 'Resolución aceptable; Mejora IA 2x mejora bordes de texto y logos.';
        } else {
          pill.className = 'pill status-ok';
          pill.textContent = 'Óptima RIP';
          qText.textContent = `Resolución nativa excelente (~${effDpi} DPI efectivos).`;
        }
      }
    }

    if (!state.customNameDirty) {
      updateFilenamePreview();
    }
  }

  function updateFilenamePreview() {
    const outInput = $('tsFilenamePreviewInput');
    if (!outInput) return;
    const mat = sanitizeFilename(($('tsMaterialSelect')?.value || 'EC').toUpperCase().replace(/_/g, ' '));
    const title = sanitizeFilename($('tsTitleInput')?.value || 'ARTE FINAL').toUpperCase();
    const w = Number($('tsWidthInput')?.value || 0);
    const h = Number($('tsHeightInput')?.value || 0);
    const unit = $('tsUnitSelect')?.value || 'cm';
    const dpi = Number($('tsDpiSelect')?.value || 150);
    const wCm = w > 0 ? Math.round(toCm(w, unit, dpi) * 10) / 10 : 0;
    const hCm = h > 0 ? Math.round(toCm(h, unit, dpi) * 10) / 10 : 0;
    const advisor = sanitizeFilename($('tsAdvisorInput')?.value || '').toUpperCase();
    const copies = Math.max(1, Math.round(Number($('tsCopiesInput')?.value || 1)));
    const delivery = sanitizeFilename($('tsDeliveryTimeInput')?.value || '').toUpperCase();
    const orderCode = sanitizeFilename($('tsOrderSelect')?.value || '').toUpperCase();
    const finishes = Array.from(document.querySelectorAll('.ts-finish-chk:checked')).map((c) => c.value);

    const parts = [];
    if (mat) parts.push(mat);
    if ($('tsUrgentChk')?.checked) parts.push('URGENTE');
    parts.push(title);
    if (wCm > 0 && hCm > 0) parts.push(`${wCm}x${hCm}`);
    if (advisor) parts.push(advisor);
    if (copies > 1) parts.push(`(${copies}V)`);
    if (delivery) parts.push(`(${delivery})`);
    for (const ft of finishes) parts.push(ft);
    if (orderCode) parts.push(`[${orderCode}]`);
    parts.push(`[${state.artId}]`);

    outInput.value = `${parts.join(' ').replace(/\s+/g, ' ').trim()}.tif`;
  }

  function applyPreviewTransformStyle() {
    const img = $('tsPreviewImg');
    if (!img) return;
    const transforms = [];
    if (state.rotateDeg) transforms.push(`rotate(${state.rotateDeg}deg)`);
    if (state.mirrorHorizontal) transforms.push('scaleX(-1)');
    img.style.transform = transforms.join(' ') || 'none';
  }

  async function renderActivePdfPage(pageNum) {
    if (!activePdfDoc) return;
    activePdfPage = Math.min(activePdfPages, Math.max(1, pageNum));
    const page = await activePdfDoc.getPage(activePdfPage);
    const baseVp = page.getViewport({ scale: 1 });
    const ptW = baseVp.width;
    const ptH = baseVp.height;
    const dpi = Number($('tsDpiSelect')?.value || 150);

    const item = activeItem();
    if (item) {
      item.widthPx = Math.round((ptW / 72) * dpi);
      item.heightPx = Math.round((ptH / 72) * dpi);
      item.widthCm = Number(((ptW / 72) * 2.54).toFixed(2));
      item.heightCm = Number(((ptH / 72) * 2.54).toFixed(2));
      state.aspectRatio = ptW / Math.max(1, ptH);
    }

    const previewScale = Math.min(2, 900 / Math.max(ptW, ptH, 1));
    const vp = page.getViewport({ scale: previewScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = $('tsFlattenBgInput')?.value || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const previewImg = $('tsPreviewImg');
    const emptyEl = $('tsPreviewEmpty');
    if (previewImg && emptyEl) {
      previewImg.src = canvas.toDataURL('image/png');
      previewImg.classList.remove('hidden');
      emptyEl.classList.add('hidden');
    }

    const pLbl = $('tsPdfPageLabel');
    if (pLbl) pLbl.textContent = `Pág ${activePdfPage} / ${activePdfPages}`;

    const unit = $('tsUnitSelect')?.value || 'cm';
    if (item) {
      $('tsWidthInput').value = fmtRound(convertValue(item.widthCm, 'cm', unit, dpi), unit);
      $('tsHeightInput').value = fmtRound(convertValue(item.heightCm, 'cm', unit, dpi), unit);
      $('tsSourceMeta').textContent = `PDF Pág ${activePdfPage}/${activePdfPages} · ${item.widthCm} × ${item.heightCm} cm nativo`;
    }
    updateQualityAndPreviewMeta();
  }

  async function renderPdfPageForExport(targetWidthPx, targetHeightPx) {
    if (!activePdfDoc) return '';
    const page = await activePdfDoc.getPage(activePdfPage);
    const baseVp = page.getViewport({ scale: 1 });
    const scaleX = targetWidthPx / Math.max(1, baseVp.width);
    const scaleY = targetHeightPx / Math.max(1, baseVp.height);
    const scale = Math.min(20, Math.max(0.2, Math.max(scaleX, scaleY)));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = $('tsFlattenBgInput')?.value || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return canvas.toDataURL('image/png');
  }

  function renderQueueChips() {
    const bar = $('tsSourceQueueBar');
    const batchBtn = $('tsExportBatchBtn');
    const singleBtn = $('tsExportSingleBtn');
    if (!bar) return;

    if (state.queue.length === 0) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      if (singleBtn) singleBtn.disabled = true;
      if (batchBtn) batchBtn.classList.add('hidden');
      return;
    }

    bar.classList.remove('hidden');
    bar.innerHTML = '';
    state.queue.forEach((entry, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `art-mat-chip ${idx === state.activeIndex ? 'is-active' : ''}`;
      btn.textContent = `${entry.fileName} (${entry.isPdf ? 'PDF' : `${entry.widthCm}×${entry.heightCm} cm`})`;
      btn.addEventListener('click', () => {
        void selectQueueIndex(idx);
      });
      bar.appendChild(btn);
    });

    if (singleBtn) singleBtn.disabled = false;
    if (batchBtn) {
      batchBtn.classList.toggle('hidden', state.queue.length < 2);
      batchBtn.textContent = `Exportar lote completo (${state.queue.length})`;
    }
  }

  async function selectQueueIndex(index) {
    state.activeIndex = index;
    const item = activeItem();
    renderQueueChips();
    if (!item) return;

    state.customNameDirty = false;
    state.rotateDeg = 0;
    state.mirrorHorizontal = false;
    $('tsRotateLabel').textContent = '0°';
    $('tsMirrorBtn').classList.remove('btn-cyan');
    $('tsMirrorBtn').setAttribute('aria-pressed', 'false');
    applyPreviewTransformStyle();

    state.artId = item.suggestedArtId || generateLocalArtId();
    $('tsArtIdBadge').textContent = state.artId;

    const baseTitle = item.fileName.replace(/\.[^.]+$/, '');
    $('tsTitleInput').value = baseTitle;
    if (item.suggestedOrderCode && $('tsOrderSelect')) {
      const hasOpt = Array.from($('tsOrderSelect').options).some((o) => o.value === item.suggestedOrderCode);
      if (hasOpt) $('tsOrderSelect').value = item.suggestedOrderCode;
    }

    $('tsSourceTitle').textContent = item.fileName;
    const pdfControls = $('tsPdfPageControls');

    if (item.isPdf) {
      pdfControls.classList.remove('hidden');
      try {
        const pdfRes = await window.letopBridge.readTiffStudioPdf({ filePath: item.filePath });
        if (!pdfRes?.ok || !pdfRes.base64) throw new Error(pdfRes?.message || 'Error leyendo PDF');
        const binStr = atob(pdfRes.base64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i += 1) bytes[i] = binStr.charCodeAt(i);
        const lib = await ensurePdfJs();
        if (activePdfDoc && typeof activePdfDoc.destroy === 'function') {
          await activePdfDoc.destroy().catch(() => {});
        }
        activePdfDoc = await lib.getDocument({ data: bytes }).promise;
        activePdfPages = activePdfDoc.numPages || 1;
        await renderActivePdfPage(1);
      } catch (err) {
        $('tsSourceMeta').textContent = err?.message || 'No se pudo abrir el PDF.';
      }
    } else {
      pdfControls.classList.add('hidden');
      activePdfDoc = null;
      state.aspectRatio = Math.max(1, item.widthPx) / Math.max(1, item.heightPx);
      const dpi = Number($('tsDpiSelect')?.value || item.nativeDpi || 150);
      const unit = $('tsUnitSelect')?.value || 'cm';
      $('tsWidthInput').value = fmtRound(convertValue(item.widthCm, 'cm', unit, dpi), unit);
      $('tsHeightInput').value = fmtRound(convertValue(item.heightCm, 'cm', unit, dpi), unit);
      $('tsSourceMeta').textContent = `${item.widthPx} × ${item.heightPx} px · ${item.nativeDpi} DPI · ${item.colorSpace} · ${(item.sizeBytes / 1048576).toFixed(2)} MB`;

      const img = $('tsPreviewImg');
      const empty = $('tsPreviewEmpty');
      if (item.previewDataUrl) {
        img.src = item.previewDataUrl;
        img.classList.remove('hidden');
        empty.classList.add('hidden');
      } else {
        img.classList.add('hidden');
        empty.classList.remove('hidden');
      }
      updateQualityAndPreviewMeta();
    }
  }

  async function addFilePaths(paths) {
    if (!Array.isArray(paths) || !paths.length || !window.letopBridge?.inspectTiffStudioFile) return;
    const added = [];
    for (const p of paths) {
      if (!p) continue;
      const res = await window.letopBridge.inspectTiffStudioFile({ filePath: p });
      if (res?.ok) {
        added.push(res);
      }
    }
    if (!added.length) return;
    const startIdx = state.queue.length;
    state.queue.push(...added);
    await selectQueueIndex(state.activeIndex === -1 ? 0 : startIdx);
  }

  function showProgress(percent, message) {
    const wrap = $('tsProgressWrap');
    if (!wrap) return;
    wrap.classList.remove('hidden');
    $('tsProgressStage').textContent = message || 'Procesando...';
    $('tsProgressPct').textContent = `${Math.round(percent || 0)}%`;
    $('tsProgressFill').style.width = `${Math.min(100, Math.max(0, Number(percent || 0)))}%`;
  }

  async function exportOneItem(item, { customNameOverride = null } = {}) {
    const width = Number($('tsWidthInput')?.value || 0);
    const height = Number($('tsHeightInput')?.value || 0);
    const unit = $('tsUnitSelect')?.value || 'cm';
    const dpi = Number($('tsDpiSelect')?.value || 150);
    const targetWpx = toPixels(width, unit, dpi);
    const targetHpx = toPixels(height, unit, dpi);

    let renderedPngBase64 = '';
    if (item.isPdf) {
      showProgress(15, `Rasterizando PDF (${item.fileName}) a ${dpi} DPI...`);
      if (item !== activeItem()) {
        await selectQueueIndex(state.queue.indexOf(item));
      }
      renderedPngBase64 = await renderPdfPageForExport(targetWpx, targetHpx);
    }

    const orderSel = $('tsOrderSelect');
    const selectedOpt = orderSel?.selectedOptions?.[0];
    const orderCode = orderSel?.value || '';
    const productionJobId = selectedOpt?.dataset?.jobId || null;
    const customerName = selectedOpt?.dataset?.customer || '';

    const finishes = Array.from(document.querySelectorAll('.ts-finish-chk:checked')).map((c) => c.value);

    return await window.letopBridge.exportTiffStudio({
      sourcePath: item.filePath,
      renderedPngBase64,
      width,
      height,
      unit,
      dpi,
      lockAspect: state.lockAspect,
      colorSpace: $('tsColorSpaceSelect')?.value || 'cmyk',
      compression: $('tsCompressionSelect')?.value || 'lzw',
      flattenBg: $('tsFlattenBgInput')?.value || '#ffffff',
      mirrorHorizontal: state.mirrorHorizontal,
      rotateDeg: state.rotateDeg,
      bleedCm: Number($('tsBleedCmInput')?.value || 0),
      bleedMode: 'white',
      upscaleMode: $('tsUpscaleEngineSelect')?.value || 'auto',
      upscaleModel: $('tsUpscaleModelSelect')?.value || 'realesrgan-x4plus',
      upscaleScale: Number($('tsUpscaleScaleSelect')?.value || 2),
      panelize: {
        enabled: Boolean($('tsPanelizeToggle')?.checked),
        rollWidthCm: Number($('tsRollWidthSelect')?.value || 320),
        overlapCm: Number($('tsOverlapCmInput')?.value || 2.5),
      },
      metadata: {
        artId: state.artId,
        materialCode: $('tsMaterialSelect')?.value || 'ec',
        title: customNameOverride ? item.fileName.replace(/\.[^.]+$/, '') : ($('tsTitleInput')?.value || item.fileName),
        advisorName: $('tsAdvisorInput')?.value || '',
        copies: Number($('tsCopiesInput')?.value || 1),
        deliveryTimeText: $('tsDeliveryTimeInput')?.value || '',
        finishTags: finishes,
        isUrgent: Boolean($('tsUrgentChk')?.checked),
        orderCode,
        productionJobId,
        customerName,
      },
      outputDir: $('tsOutputDirInput')?.value?.trim() || '',
      customFileName: customNameOverride === null && state.customNameDirty ? $('tsFilenamePreviewInput')?.value?.trim() : '',
    });
  }

  async function renderRegistryList() {
    const container = $('tsRegistryList');
    if (!container || !window.letopBridge?.listTiffStudioRegistry) return;
    const search = $('tsRegSearchInput')?.value || '';
    const res = await window.letopBridge.listTiffStudioRegistry({ search });
    if (!res?.ok || !Array.isArray(res.items) || res.items.length === 0) {
      container.innerHTML = '<div class="empty-box">No hay artes registrados en Estudio TIFF aún.</div>';
      return;
    }

    container.innerHTML = '';
    for (const item of res.items) {
      const card = document.createElement('div');
      card.className = 'ts-registry-card';

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'ts-registry-thumb';
      if (item.thumbDataUrl) {
        const img = document.createElement('img');
        img.src = item.thumbDataUrl;
        img.alt = item.fileName || item.artId;
        thumbWrap.appendChild(img);
      } else {
        thumbWrap.textContent = 'TIFF';
      }

      const info = document.createElement('div');
      info.className = 'ts-registry-info';
      const head = document.createElement('div');
      head.className = 'ts-registry-head';
      const idBadge = document.createElement('span');
      idBadge.className = 'pill pill-mono ts-art-id-pill';
      idBadge.textContent = item.artId;
      const titleEl = document.createElement('strong');
      titleEl.textContent = item.fileName || item.artId;
      head.appendChild(idBadge);
      head.appendChild(titleEl);

      const meta = document.createElement('div');
      meta.className = 'card-desc';
      meta.textContent = [
        item.widthCm && item.heightCm ? `${item.widthCm}×${item.heightCm} cm` : null,
        item.dpi ? `${item.dpi} DPI` : null,
        item.colorSpace ? item.colorSpace.toUpperCase() : null,
        item.upscaledWith && item.upscaledWith !== 'none' ? `IA: ${item.upscaledWith}` : null,
        item.advisorName ? `Asesor: ${item.advisorName}` : null,
        item.orderCode ? `Orden: ${item.orderCode}` : 'Sin orden vinculada',
      ].filter(Boolean).join(' · ');

      info.appendChild(head);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'ts-registry-actions';

      const sel = document.createElement('select');
      sel.className = 'input select-input input-compact';
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = 'Vincular a orden...';
      sel.appendChild(emptyOpt);
      for (const ord of state.orders) {
        const o = document.createElement('option');
        o.value = ord.code;
        o.dataset.jobId = ord.jobId || '';
        o.dataset.customer = ord.customer || '';
        o.textContent = `${ord.code}${ord.customer ? ` · ${ord.customer}` : ''}`;
        sel.appendChild(o);
      }
      if (item.orderCode) sel.value = item.orderCode;

      const linkBtn = document.createElement('button');
      linkBtn.type = 'button';
      linkBtn.className = 'btn btn-blue btn-sm';
      linkBtn.textContent = 'Vincular';
      linkBtn.addEventListener('click', async () => {
        const code = sel.value;
        const opt = sel.selectedOptions[0];
        const lRes = await window.letopBridge.linkTiffStudioArtToOrder({
          artId: item.artId,
          orderCode: code,
          productionJobId: opt?.dataset?.jobId || null,
          customerName: opt?.dataset?.customer || '',
        });
        if (lRes?.ok) {
          await renderRegistryList();
        }
      });

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-ghost btn-sm';
      openBtn.textContent = 'Abrir ubicación';
      openBtn.addEventListener('click', () => {
        if (item.filePath) void window.letopBridge.openTiffStudioPath({ filePath: item.filePath });
      });

      actions.appendChild(sel);
      actions.appendChild(linkBtn);
      actions.appendChild(openBtn);

      card.appendChild(thumbWrap);
      card.appendChild(info);
      card.appendChild(actions);
      container.appendChild(card);
    }
  }

  function bindEvents() {
    populateMaterialsSelect();
    state.artId = generateLocalArtId();
    if ($('tsArtIdBadge')) $('tsArtIdBadge').textContent = state.artId;

    // Subtabs
    document.querySelectorAll('.ts-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tsTab;
        document.querySelectorAll('.ts-tab-btn').forEach((b) => {
          const active = b.dataset.tsTab === target;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        $('tsTabConvert')?.classList.toggle('hidden', target !== 'convert');
        $('tsTabOptimize')?.classList.toggle('hidden', target !== 'optimize');
        $('tsTabRegistry')?.classList.toggle('hidden', target !== 'registry');
        if (target === 'registry') {
          void refreshOrdersList().then(renderRegistryList);
        }
      });
    });

    $('tsPickFilesBtn')?.addEventListener('click', async () => {
      const res = await window.letopBridge.pickTiffStudioFiles({});
      if (!res?.canceled && res.filePaths?.length) {
        await addFilePaths(res.filePaths);
      }
    });

    $('tsClearQueueBtn')?.addEventListener('click', () => {
      state.queue = [];
      state.activeIndex = -1;
      activePdfDoc = null;
      $('tsPreviewImg')?.classList.add('hidden');
      $('tsPreviewEmpty')?.classList.remove('hidden');
      $('tsPdfPageControls')?.classList.add('hidden');
      $('tsResultBox')?.classList.add('hidden');
      $('tsProgressWrap')?.classList.add('hidden');
      renderQueueChips();
      updateQualityAndPreviewMeta();
    });

    const dz = $('tsDropzone');
    if (dz) {
      dz.addEventListener('dragover', (e) => {
        e.preventDefault();
        dz.classList.add('is-dragover');
      });
      dz.addEventListener('dragleave', () => dz.classList.remove('is-dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('is-dragover');
        const files = Array.from(e.dataTransfer?.files || []);
        const paths = files.map((f) => window.letopBridge.getPathForFile(f)).filter(Boolean);
        if (paths.length) void addFilePaths(paths);
      });
    }

    $('tsPdfPrevBtn')?.addEventListener('click', () => {
      if (activePdfDoc && activePdfPage > 1) void renderActivePdfPage(activePdfPage - 1);
    });
    $('tsPdfNextBtn')?.addEventListener('click', () => {
      if (activePdfDoc && activePdfPage < activePdfPages) void renderActivePdfPage(activePdfPage + 1);
    });

    $('tsWidthInput')?.addEventListener('input', () => {
      const w = Number($('tsWidthInput').value);
      if (state.lockAspect && Number.isFinite(w) && w > 0 && state.aspectRatio > 0) {
        const unit = $('tsUnitSelect').value;
        $('tsHeightInput').value = fmtRound(w / state.aspectRatio, unit);
      }
      updateQualityAndPreviewMeta();
    });

    $('tsHeightInput')?.addEventListener('input', () => {
      const h = Number($('tsHeightInput').value);
      if (state.lockAspect && Number.isFinite(h) && h > 0 && state.aspectRatio > 0) {
        const unit = $('tsUnitSelect').value;
        $('tsWidthInput').value = fmtRound(h * state.aspectRatio, unit);
      }
      updateQualityAndPreviewMeta();
    });

    let lastUnit = $('tsUnitSelect')?.value || 'cm';
    $('tsUnitSelect')?.addEventListener('change', () => {
      const newUnit = $('tsUnitSelect').value;
      const dpi = Number($('tsDpiSelect')?.value || 150);
      const w = Number($('tsWidthInput')?.value || 0);
      const h = Number($('tsHeightInput')?.value || 0);
      if (w > 0) $('tsWidthInput').value = fmtRound(convertValue(w, lastUnit, newUnit, dpi), newUnit);
      if (h > 0) $('tsHeightInput').value = fmtRound(convertValue(h, lastUnit, newUnit, dpi), newUnit);
      lastUnit = newUnit;
      updateQualityAndPreviewMeta();
    });

    $('tsLockAspectBtn')?.addEventListener('click', () => {
      state.lockAspect = !state.lockAspect;
      const btn = $('tsLockAspectBtn');
      btn.classList.toggle('btn-cyan', state.lockAspect);
      btn.setAttribute('aria-pressed', String(state.lockAspect));
      btn.textContent = state.lockAspect ? '🔒 Proporción' : '🔓 Libre';
      if (state.lockAspect) {
        const w = Number($('tsWidthInput')?.value || 0);
        const h = Number($('tsHeightInput')?.value || 0);
        if (w > 0 && h > 0) state.aspectRatio = w / h;
      }
    });

    $('tsRotateBtn')?.addEventListener('click', () => {
      state.rotateDeg = (state.rotateDeg + 90) % 360;
      $('tsRotateLabel').textContent = `${state.rotateDeg}°`;
      applyPreviewTransformStyle();
    });

    $('tsMirrorBtn')?.addEventListener('click', () => {
      state.mirrorHorizontal = !state.mirrorHorizontal;
      const btn = $('tsMirrorBtn');
      btn.classList.toggle('btn-cyan', state.mirrorHorizontal);
      btn.setAttribute('aria-pressed', String(state.mirrorHorizontal));
      applyPreviewTransformStyle();
    });

    $('tsPanelizeToggle')?.addEventListener('change', () => {
      $('tsPanelizeFields')?.classList.toggle('hidden', !$('tsPanelizeToggle').checked);
      updateQualityAndPreviewMeta();
    });

    [
      'tsDpiSelect',
      'tsColorSpaceSelect',
      'tsCompressionSelect',
      'tsBleedCmInput',
      'tsRollWidthSelect',
      'tsOverlapCmInput',
      'tsMaterialSelect',
      'tsTitleInput',
      'tsAdvisorInput',
      'tsCopiesInput',
      'tsDeliveryTimeInput',
      'tsOrderSelect',
      'tsUrgentChk',
    ].forEach((id) => {
      $(id)?.addEventListener('input', updateQualityAndPreviewMeta);
      $(id)?.addEventListener('change', updateQualityAndPreviewMeta);
    });

    document.querySelectorAll('.ts-finish-chk').forEach((el) => {
      el.addEventListener('change', updateQualityAndPreviewMeta);
    });

    $('tsFilenamePreviewInput')?.addEventListener('input', () => {
      state.customNameDirty = true;
    });

    $('tsRegenArtIdBtn')?.addEventListener('click', () => {
      state.artId = generateLocalArtId();
      $('tsArtIdBadge').textContent = state.artId;
      state.customNameDirty = false;
      updateFilenamePreview();
    });

    $('tsCopyArtIdBtn')?.addEventListener('click', () => {
      void window.letopBridge.copyText(state.artId);
      const btn = $('tsCopyArtIdBtn');
      btn.textContent = '✓ Copiado';
      setTimeout(() => { btn.textContent = 'Copiar ID'; }, 1400);
    });

    $('tsInstallRealEsrganBtn')?.addEventListener('click', async () => {
      const btn = $('tsInstallRealEsrganBtn');
      btn.disabled = true;
      showProgress(5, 'Descargando Real-ESRGAN IA GPU portátil...');
      const res = await window.letopBridge.installRealEsrganEngine();
      if (res?.ok) {
        await refreshEngines();
        showProgress(100, 'Real-ESRGAN IA GPU instalado y listo.');
      } else {
        btn.disabled = false;
        showProgress(0, res?.message || 'No se pudo instalar Real-ESRGAN.');
      }
    });

    $('tsSaveCloudTokenBtn')?.addEventListener('click', async () => {
      const token = $('tsReplicateTokenInput')?.value || '';
      const res = await window.letopBridge.saveTiffStudioSettings({ replicateApiToken: token });
      if (res?.ok) {
        $('tsReplicateTokenInput').value = '';
        await refreshEngines();
      }
    });

    $('tsPickOutputDirBtn')?.addEventListener('click', async () => {
      const picked = await window.letopBridge.pickFolder();
      const folderPath = typeof picked === 'string' ? picked : (picked?.folderPath || picked?.path || '');
      if (folderPath) {
        $('tsOutputDirInput').value = folderPath;
        void window.letopBridge.saveTiffStudioSettings({ tiffStudioOutputDir: folderPath });
      }
    });

    if (window.letopBridge?.onTiffStudioProgress) {
      window.letopBridge.onTiffStudioProgress((info) => {
        showProgress(info?.percent || 0, info?.message || 'Procesando...');
      });
    }

    $('tsExportSingleBtn')?.addEventListener('click', async () => {
      const item = activeItem();
      if (!item || state.busy) return;
      state.busy = true;
      $('tsExportSingleBtn').disabled = true;
      $('tsResultBox')?.classList.add('hidden');
      try {
        const res = await exportOneItem(item);
        const box = $('tsResultBox');
        if (res?.ok) {
          const first = res.files?.[0];
          box.classList.remove('hidden', 'is-error');
          box.innerHTML = '';
          const msg = document.createElement('strong');
          msg.textContent = `✓ Exportado ${res.artId} (${res.files.length} TIFF · ${(Number(first?.sizeBytes || 0) / 1048576).toFixed(2)} MB · ${first?.tiffMeta?.colorSpace || 'CMYK'} ${first?.tiffMeta?.dpiX || ''} DPI)`;
          const pathTxt = document.createElement('div');
          pathTxt.className = 'card-desc';
          pathTxt.textContent = `${first?.filePath || ''}${res.upscaledWith && res.upscaledWith !== 'none' ? ` · Mejorado con ${res.upscaledWith}` : ''}`;
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'btn btn-blue btn-sm';
          openBtn.textContent = 'Abrir archivo en carpeta';
          openBtn.addEventListener('click', () => {
            if (first?.filePath) void window.letopBridge.openTiffStudioPath({ filePath: first.filePath });
          });
          box.appendChild(msg);
          box.appendChild(pathTxt);
          box.appendChild(openBtn);
        } else {
          box.classList.remove('hidden');
          box.classList.add('is-error');
          box.textContent = res?.message || 'No se pudo exportar.';
        }
      } finally {
        state.busy = false;
        $('tsExportSingleBtn').disabled = false;
      }
    });

    $('tsExportBatchBtn')?.addEventListener('click', async () => {
      if (!state.queue.length || state.busy) return;
      state.busy = true;
      $('tsExportBatchBtn').disabled = true;
      let okCount = 0;
      let lastFile = '';
      try {
        for (let i = 0; i < state.queue.length; i += 1) {
          state.artId = generateLocalArtId();
          $('tsArtIdBadge').textContent = state.artId;
          showProgress(((i + 1) / state.queue.length) * 100, `Procesando ${i + 1}/${state.queue.length}: ${state.queue[i].fileName}`);
          const r = await exportOneItem(state.queue[i], { customNameOverride: true });
          if (r?.ok) {
            okCount += 1;
            lastFile = r.files?.[0]?.filePath || lastFile;
          }
        }
        const box = $('tsResultBox');
        box.classList.remove('hidden', 'is-error');
        box.innerHTML = '';
        const msg = document.createElement('strong');
        msg.textContent = `✓ Lote completado: ${okCount} de ${state.queue.length} archivo(s) convertidos a TIFF.`;
        box.appendChild(msg);
        if (lastFile) {
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'btn btn-blue btn-sm';
          openBtn.textContent = 'Abrir última carpeta';
          openBtn.addEventListener('click', () => void window.letopBridge.openTiffStudioPath({ filePath: lastFile }));
          box.appendChild(openBtn);
        }
      } finally {
        state.busy = false;
        $('tsExportBatchBtn').disabled = false;
      }
    });

    // Tab 2: Optimizador TIFF
    $('tsOptPickBtn')?.addEventListener('click', async () => {
      const res = await window.letopBridge.pickTiffStudioFiles({ mode: 'tiff_only' });
      const filePath = res?.filePaths?.[0];
      if (!filePath) return;
      const info = await window.letopBridge.inspectTiffStudioFile({ filePath });
      if (!info?.ok) return;
      state.optFilePath = filePath;
      $('tsOptSelectedInfo').textContent = `${info.fileName} · ${(info.sizeBytes / 1048576).toFixed(2)} MB · ${info.widthPx}×${info.heightPx} px · ${info.colorSpace} · ${info.nativeDpi} DPI`;
      $('tsOptRunBtn').disabled = false;
    });

    $('tsOptRunBtn')?.addEventListener('click', async () => {
      if (!state.optFilePath) return;
      $('tsOptRunBtn').disabled = true;
      $('tsOptRunBtn').textContent = 'Optimizando...';
      try {
        const res = await window.letopBridge.optimizeStudioTiff({
          filePath: state.optFilePath,
          convertToCmyk: Boolean($('tsOptCmykChk')?.checked),
          compression: $('tsOptCompressionSelect')?.value || 'lzw',
        });
        const box = $('tsOptResultBox');
        box.classList.remove('hidden', 'is-error');
        if (res?.ok) {
          box.innerHTML = '';
          const msg = document.createElement('strong');
          msg.textContent = `✓ Optimizado: ${(res.beforeBytes / 1048576).toFixed(2)} MB → ${(res.afterBytes / 1048576).toFixed(2)} MB (${res.savedPct}% ahorro)`;
          const pathTxt = document.createElement('div');
          pathTxt.className = 'card-desc';
          pathTxt.textContent = res.outputPath;
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'btn btn-blue btn-sm';
          openBtn.textContent = 'Abrir ubicación';
          openBtn.addEventListener('click', () => void window.letopBridge.openTiffStudioPath({ filePath: res.outputPath }));
          box.appendChild(msg);
          box.appendChild(pathTxt);
          box.appendChild(openBtn);
        } else {
          box.classList.add('is-error');
          box.textContent = res?.message || 'Error optimizando TIFF.';
        }
      } finally {
        $('tsOptRunBtn').disabled = false;
        $('tsOptRunBtn').textContent = 'Optimizar TIFF ahora';
      }
    });

    // Tab 3: Registro
    $('tsRegSearchInput')?.addEventListener('input', () => void renderRegistryList());
    $('tsRegRefreshBtn')?.addEventListener('click', () => void refreshOrdersList().then(renderRegistryList));
  }

  function init() {
    if (initialized) return;
    initialized = true;
    bindEvents();
  }

  function onViewActivated() {
    init();
    void refreshEngines();
    void refreshOrdersList();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  async function loadFileFromPath(filePath) {
    init();
    if (!filePath) return;
    await addFilePaths([filePath]);
  }

  window.vcTiffStudio = {
    onViewActivated,
    refreshEngines,
    refreshOrdersList,
    loadFileFromPath,
  };
})();
