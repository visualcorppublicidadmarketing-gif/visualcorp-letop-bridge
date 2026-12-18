(() => {
  'use strict';

  const PRESETS = {
    whatsapp_print: {
      engine: 'realesrgan',
      model: 'realesr-animevideov3',
      scale: 4,
      tileSize: 'auto',
      denoise: 1,
      sharpen: 1.0,
      clahe: false,
      autoLevels: true,
      brightness: 1.02,
      saturation: 1.08,
      tta: false,
      suffix: '_IA_4x',
    },
    photo_ultra: {
      engine: 'realesrgan',
      model: 'realesrgan-x4plus',
      scale: 4,
      tileSize: 'auto',
      denoise: 0,
      sharpen: 0.6,
      clahe: false,
      autoLevels: false,
      brightness: 1.0,
      saturation: 1.05,
      tta: false,
      suffix: '_ULTRA_4x',
    },
    logo_vector: {
      engine: 'realesrgan',
      model: 'realesrgan-x4plus-anime',
      scale: 4,
      tileSize: 'auto',
      denoise: 1,
      sharpen: 1.2,
      clahe: false,
      autoLevels: false,
      brightness: 1.0,
      saturation: 1.03,
      tta: false,
      suffix: '_LOGO_4x',
    },
    rescue_dark: {
      engine: 'realesrgan',
      model: 'realesr-animevideov3',
      scale: 2,
      tileSize: 'auto',
      denoise: 1,
      sharpen: 1.0,
      clahe: true,
      autoLevels: true,
      brightness: 1.08,
      saturation: 1.12,
      tta: false,
      suffix: '_RESCATE_2x',
    },
    product_catalog: {
      engine: 'realesrgan',
      model: 'realesrgan-x4plus',
      scale: 2,
      tileSize: 'auto',
      denoise: 0,
      sharpen: 1.1,
      clahe: false,
      autoLevels: true,
      brightness: 1.02,
      saturation: 1.15,
      tta: false,
      suffix: '_CATALOGO_2x',
    },
    fast_cpu: {
      engine: 'sharp-pro',
      model: 'realesr-animevideov3',
      scale: 2,
      tileSize: 'auto',
      denoise: 1,
      sharpen: 1.2,
      clahe: false,
      autoLevels: false,
      brightness: 1.0,
      saturation: 1.06,
      tta: false,
      suffix: '_CPU_2x',
    },
  };

  const ZOOM_LEVELS = [
    { key: 'fit', label: 'Zoom: Ajustar' },
    { key: '150', label: 'Zoom: 150%' },
    { key: '220', label: 'Zoom: 220%' },
  ];

  let initialized = false;
  let previewTimer = null;

  const state = {
    queue: [],
    activeIndex: -1,
    rotateDeg: 0,
    flipH: false,
    zoomIdx: 0,
    busy: false,
    batchCancelRequested: false,
    lastOutputPath: '',
  };

  const $ = (id) => document.getElementById(id);

  function activeItem() {
    return state.activeIndex >= 0 && state.activeIndex < state.queue.length
      ? state.queue[state.activeIndex]
      : null;
  }

  function setCompareSplit(pct) {
    const cleanPct = Math.max(0, Math.min(100, Number(pct ?? 50)));
    const clip = $('ieAfterClip');
    const div = $('ieCompareDivider');
    if (clip) clip.style.clipPath = `inset(0 0 0 ${cleanPct}%)`;
    if (div) div.style.left = `${cleanPct}%`;
  }

  function setComparatorImages(beforeUrl, afterUrl) {
    const imgB = $('ieImgBefore');
    const imgA = $('ieImgAfter');
    const clip = $('ieAfterClip');
    const div = $('ieCompareDivider');
    const slider = $('ieCompareSlider');
    const badges = $('ieCompareBadges');
    const empty = $('ieCompareEmpty');

    if (!beforeUrl) {
      imgB?.classList.add('hidden');
      clip?.classList.add('hidden');
      div?.classList.add('hidden');
      slider?.classList.add('hidden');
      badges?.classList.add('hidden');
      empty?.classList.remove('hidden');
      return;
    }

    empty?.classList.add('hidden');
    if (imgB) {
      imgB.src = beforeUrl;
      imgB.classList.remove('hidden');
    }
    if (imgA) {
      imgA.src = afterUrl || beforeUrl;
    }
    clip?.classList.remove('hidden');
    div?.classList.remove('hidden');
    slider?.classList.remove('hidden');
    badges?.classList.remove('hidden');
    setCompareSplit(slider?.value ?? 50);
  }

  function collectPayload(filePath) {
    const removeBg = Boolean($('ieRemoveBgChk')?.checked);
    const bgMode = $('ieBgModeSelect')?.value || 'auto';
    return {
      filePath,
      engine: $('ieEngineSelect')?.value || 'realesrgan',
      model: $('ieModelSelect')?.value || 'realesr-animevideov3',
      scale: Number($('ieScaleSelect')?.value || 4),
      tileSize: $('ieTileSelect')?.value || 'auto',
      tta: Boolean($('ieTtaChk')?.checked),
      adjustments: {
        denoise: Number($('ieDenoiseRange')?.value || 0),
        autoLevels: Boolean($('ieAutoLevelsChk')?.checked),
        clahe: Boolean($('ieClaheChk')?.checked),
        brightness: Number($('ieBrightnessRange')?.value || 1),
        saturation: Number($('ieSaturationRange')?.value || 1),
        sharpen: Number($('ieSharpenRange')?.value || 0),
        rotateDeg: state.rotateDeg,
        flipH: state.flipH,
      },
      bgRemoval: removeBg
        ? {
            enabled: true,
            tolerance: Number($('ieBgToleranceRange')?.value || 28),
            targetColor: bgMode === 'custom' ? ($('ieBgColorInput')?.value || '#ffffff') : 'auto',
          }
        : { enabled: false },
      outputFormat: $('ieFormatSelect')?.value || 'png',
      quality: Number($('ieQualityInput')?.value || 94),
      dpi: Number($('ieDpiInput')?.value || 150),
      suffix: $('ieSuffixInput')?.value || '',
      outputDir: $('ieOutputDirInput')?.value?.trim() || '',
    };
  }

  function scheduleLivePreview() {
    const item = activeItem();
    if (!item || item.lastResult?.afterPreviewUrl) return;
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      if (!window.letopBridge?.previewEnhancerAdjust || !activeItem()) return;
      const p = collectPayload(activeItem().filePath);
      const res = await window.letopBridge.previewEnhancerAdjust({
        filePath: p.filePath,
        adjustments: p.adjustments,
        bgRemoval: p.bgRemoval,
      });
      if (res?.ok && res.previewDataUrl && activeItem()?.filePath === p.filePath && !activeItem()?.lastResult) {
        setComparatorImages(activeItem().previewDataUrl, res.previewDataUrl);
      }
    }, 160);
  }

  function syncSliderLabels() {
    if ($('ieBrightnessVal')) $('ieBrightnessVal').textContent = Number($('ieBrightnessRange')?.value || 1).toFixed(2);
    if ($('ieSaturationVal')) $('ieSaturationVal').textContent = Number($('ieSaturationRange')?.value || 1).toFixed(2);
    if ($('ieSharpenVal')) $('ieSharpenVal').textContent = Number($('ieSharpenRange')?.value || 0).toFixed(1);
    if ($('ieDenoiseVal')) $('ieDenoiseVal').textContent = String($('ieDenoiseRange')?.value || 0);
    if ($('ieBgTolVal')) $('ieBgTolVal').textContent = String($('ieBgToleranceRange')?.value || 28);
    if ($('ieRotateVal')) $('ieRotateVal').textContent = `${state.rotateDeg}°`;
  }

  function applyPreset(presetId) {
    const p = PRESETS[presetId];
    if (!p) return;
    document.querySelectorAll('.ie-preset-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.iePreset === presetId);
    });
    if ($('ieEngineSelect')) $('ieEngineSelect').value = p.engine;
    if ($('ieModelSelect')) $('ieModelSelect').value = p.model;
    if ($('ieScaleSelect')) $('ieScaleSelect').value = String(p.scale);
    if ($('ieTileSelect')) $('ieTileSelect').value = String(p.tileSize);
    if ($('ieTtaChk')) $('ieTtaChk').checked = Boolean(p.tta);
    if ($('ieDenoiseRange')) $('ieDenoiseRange').value = String(p.denoise);
    if ($('ieSharpenRange')) $('ieSharpenRange').value = String(p.sharpen);
    if ($('ieClaheChk')) $('ieClaheChk').checked = Boolean(p.clahe);
    if ($('ieAutoLevelsChk')) $('ieAutoLevelsChk').checked = Boolean(p.autoLevels);
    if ($('ieBrightnessRange')) $('ieBrightnessRange').value = String(p.brightness);
    if ($('ieSaturationRange')) $('ieSaturationRange').value = String(p.saturation);
    if ($('ieSuffixInput')) $('ieSuffixInput').value = p.suffix || '_IA_4x';
    syncSliderLabels();
    if (activeItem()) {
      activeItem().lastResult = null;
      scheduleLivePreview();
    }
  }

  async function refreshEngines() {
    if (!window.letopBridge?.getTiffStudioEngines) return;
    try {
      const res = await window.letopBridge.getTiffStudioEngines();
      if (!res?.ok) return;
      const line = $('ieEnginesLine');
      const instBtn = $('ieInstallRealEsrganBtn');
      const ready = (res.engines || []).filter((e) => e.available).map((e) => e.label.split(' (')[0]);
      if (line) line.textContent = `Disponibles: ${ready.join(' · ') || 'Sharp Pro CPU'}`;
      if (instBtn) {
        instBtn.textContent = res.realesrganInstalled
          ? '✓ Real-ESRGAN IA GPU Listo'
          : 'Instalar Real-ESRGAN GPU (~70 MB)';
        instBtn.disabled = Boolean(res.realesrganInstalled);
      }
      if (!res.realesrganInstalled && $('ieEngineSelect')?.value === 'realesrgan') {
        $('ieEngineSelect').value = 'sharp-pro';
      }
    } catch {
      // Ignore engine detect error
    }
  }

  function renderQueueChips() {
    const bar = $('ieQueueBar');
    const singleBtn = $('ieRunSingleBtn');
    const batchBtn = $('ieRunBatchBtn');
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
    state.queue.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `art-mat-chip ${idx === state.activeIndex ? 'is-active' : ''}`;
      const icon = item.status === 'done' ? '✓ ' : item.status === 'error' ? '⚠ ' : item.status === 'running' ? '⏳ ' : '';
      btn.textContent = `${icon}${item.fileName} (${item.widthPx}×${item.heightPx})`;
      btn.addEventListener('click', () => selectQueueIndex(idx));
      bar.appendChild(btn);
    });

    if (singleBtn) singleBtn.disabled = state.busy;
    if (batchBtn) {
      batchBtn.classList.toggle('hidden', state.queue.length < 2);
      batchBtn.disabled = state.busy;
      batchBtn.textContent = `Mejorar lote completo (${state.queue.length})`;
    }
  }

  function renderResultSummary(res) {
    const box = $('ieResultBar');
    const statRes = $('ieStatRes');
    const statSize = $('ieStatSize');
    const statEngine = $('ieStatEngine');
    if (!box) return;

    if (!res) {
      box.classList.add('hidden');
      return;
    }

    if (!res.ok) {
      box.classList.remove('hidden');
      box.classList.add('is-error');
      box.textContent = res.message || 'No se pudo mejorar la imagen.';
      return;
    }

    state.lastOutputPath = res.outputPath || '';
    if (statRes) statRes.textContent = `${res.beforeWidth}×${res.beforeHeight} → ${res.afterWidth}×${res.afterHeight} px`;
    if (statSize) statSize.textContent = `${(res.beforeBytes / 1048576).toFixed(2)} MB → ${(res.afterBytes / 1048576).toFixed(2)} MB`;
    if (statEngine) {
      const sec = ((res.elapsedMs || 0) / 1000).toFixed(1);
      statEngine.textContent = `${res.engineUsed}${res.tileUsed ? ` (t=${res.tileUsed})` : ''} · ${sec}s`;
    }

    box.classList.remove('hidden', 'is-error');
    box.innerHTML = '';

    const headline = document.createElement('strong');
    headline.textContent = `✓ Guardada: ${res.outputFileName}${res.warning ? ` (${res.warning})` : ''}`;

    const pathLine = document.createElement('div');
    pathLine.className = 'card-desc';
    pathLine.textContent = res.outputPath;

    const actionsRow = document.createElement('div');
    actionsRow.className = 'ts-export-cta-row';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn btn-blue btn-sm';
    openBtn.textContent = 'Abrir carpeta';
    openBtn.addEventListener('click', () => {
      if (res.outputPath) void window.letopBridge.openTiffStudioPath({ filePath: res.outputPath });
    });

    const toTiffBtn = document.createElement('button');
    toTiffBtn.type = 'button';
    toTiffBtn.className = 'btn btn-cyan btn-sm';
    toTiffBtn.textContent = 'Enviar a Estudio TIFF (cm / CMYK) →';
    toTiffBtn.addEventListener('click', async () => {
      if (res.outputPath && window.vcTiffStudio && typeof window.vcTiffStudio.loadFileFromPath === 'function') {
        await window.vcTiffStudio.loadFileFromPath(res.outputPath);
        if (typeof window.vcSwitchView === 'function') {
          window.vcSwitchView('tiff-studio');
        }
      }
    });

    actionsRow.appendChild(openBtn);
    actionsRow.appendChild(toTiffBtn);

    box.appendChild(headline);
    box.appendChild(pathLine);
    box.appendChild(actionsRow);
  }

  function selectQueueIndex(index) {
    state.activeIndex = index;
    const item = activeItem();
    renderQueueChips();
    if (!item) return;

    $('ieSourceTitle').textContent = item.fileName;
    $('ieSourceMeta').textContent = `${item.widthPx} × ${item.heightPx} px · ${item.colorSpace} · ${(item.sizeBytes / 1048576).toFixed(2)} MB`;
    if ($('ieStatRes')) $('ieStatRes').textContent = `${item.widthPx}×${item.heightPx} px (original)`;
    if ($('ieStatSize')) $('ieStatSize').textContent = `${(item.sizeBytes / 1048576).toFixed(2)} MB`;
    if ($('ieStatEngine')) $('ieStatEngine').textContent = 'Listo para mejorar';

    if (item.lastResult?.ok) {
      setComparatorImages(item.lastResult.beforePreviewUrl || item.previewDataUrl, item.lastResult.afterPreviewUrl);
      renderResultSummary(item.lastResult);
    } else {
      setComparatorImages(item.previewDataUrl, item.previewDataUrl);
      renderResultSummary(null);
      scheduleLivePreview();
    }
  }

  async function addFilePaths(paths) {
    if (!Array.isArray(paths) || !paths.length || !window.letopBridge?.inspectEnhancerFile) return;
    const added = [];
    for (const p of paths) {
      if (!p) continue;
      const res = await window.letopBridge.inspectEnhancerFile({ filePath: p });
      if (res?.ok) {
        added.push({ ...res, status: 'pending', lastResult: null });
      }
    }
    if (!added.length) return;
    const startIdx = state.queue.length;
    state.queue.push(...added);
    selectQueueIndex(state.activeIndex === -1 ? 0 : startIdx);
  }

  function showProgress(percent, message) {
    const wrap = $('ieProgressWrap');
    if (!wrap) return;
    wrap.classList.remove('hidden');
    const pctVal = Math.round(percent || 0);
    $('ieProgressStage').textContent = message || 'Procesando...';
    $('ieProgressPct').textContent = `${pctVal}%`;
    $('ieProgressFill').style.width = `${Math.min(100, Math.max(0, Number(percent || 0)))}%`;
    $('ieCancelBtn')?.classList.toggle('hidden', pctVal >= 100);
  }

  function hideProgress() {
    $('ieProgressWrap')?.classList.add('hidden');
  }

  function applyZoomClass() {
    const stage = $('ieCompareStage');
    const btn = $('ieZoomToggleBtn');
    const z = ZOOM_LEVELS[state.zoomIdx] || ZOOM_LEVELS[0];
    if (stage) {
      stage.dataset.zoom = z.key;
    }
    if (btn) btn.textContent = z.label;
  }

  async function runSingleItem(item) {
    item.status = 'running';
    renderQueueChips();
    const res = await window.letopBridge.runImageEnhancer(collectPayload(item.filePath));
    if (res?.ok) {
      item.status = 'done';
      item.lastResult = res;
    } else {
      item.status = 'error';
      item.lastResult = res;
    }
    renderQueueChips();
    return res;
  }

  function bindEvents() {
    syncSliderLabels();

    document.querySelectorAll('.ie-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.iePreset));
    });

    $('iePickFilesBtn')?.addEventListener('click', async () => {
      const res = await window.letopBridge.pickEnhancerFiles();
      if (!res?.canceled && res.filePaths?.length) {
        await addFilePaths(res.filePaths);
      }
    });

    $('ieClearQueueBtn')?.addEventListener('click', () => {
      state.queue = [];
      state.activeIndex = -1;
      state.lastOutputPath = '';
      $('ieSourceTitle').textContent = 'Sin imagen seleccionada';
      $('ieSourceMeta').textContent = 'Carga una imagen o lote para previsualizar ajustes y comparar Antes / Después.';
      setComparatorImages('', '');
      renderResultSummary(null);
      hideProgress();
      renderQueueChips();
    });

    const dz = $('ieDropzone');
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

    $('ieCompareSlider')?.addEventListener('input', (e) => {
      setCompareSplit(e.target.value);
    });

    $('ieZoomToggleBtn')?.addEventListener('click', () => {
      state.zoomIdx = (state.zoomIdx + 1) % ZOOM_LEVELS.length;
      applyZoomClass();
    });

    $('ieRotateBtn')?.addEventListener('click', () => {
      state.rotateDeg = (state.rotateDeg + 90) % 360;
      syncSliderLabels();
      if (activeItem()) activeItem().lastResult = null;
      scheduleLivePreview();
    });

    $('ieFlipHBtn')?.addEventListener('click', () => {
      state.flipH = !state.flipH;
      const btn = $('ieFlipHBtn');
      btn.classList.toggle('btn-cyan', state.flipH);
      btn.setAttribute('aria-pressed', String(state.flipH));
      if (activeItem()) activeItem().lastResult = null;
      scheduleLivePreview();
    });

    $('ieResetAdjustBtn')?.addEventListener('click', () => {
      if ($('ieBrightnessRange')) $('ieBrightnessRange').value = '1.00';
      if ($('ieSaturationRange')) $('ieSaturationRange').value = '1.00';
      if ($('ieSharpenRange')) $('ieSharpenRange').value = '0';
      if ($('ieDenoiseRange')) $('ieDenoiseRange').value = '0';
      if ($('ieAutoLevelsChk')) $('ieAutoLevelsChk').checked = false;
      if ($('ieClaheChk')) $('ieClaheChk').checked = false;
      state.rotateDeg = 0;
      state.flipH = false;
      $('ieFlipHBtn')?.classList.remove('btn-cyan');
      $('ieFlipHBtn')?.setAttribute('aria-pressed', 'false');
      syncSliderLabels();
      if (activeItem()) activeItem().lastResult = null;
      scheduleLivePreview();
    });

    ['ieBrightnessRange', 'ieSaturationRange', 'ieSharpenRange', 'ieDenoiseRange', 'ieAutoLevelsChk', 'ieClaheChk', 'ieBgToleranceRange', 'ieBgColorInput'].forEach((id) => {
      $(id)?.addEventListener('input', () => {
        syncSliderLabels();
        if (activeItem()) activeItem().lastResult = null;
        scheduleLivePreview();
      });
      $(id)?.addEventListener('change', () => {
        syncSliderLabels();
        if (activeItem()) activeItem().lastResult = null;
        scheduleLivePreview();
      });
    });

    $('ieRemoveBgChk')?.addEventListener('change', () => {
      $('ieBgControlsRow')?.classList.toggle('hidden', !$('ieRemoveBgChk').checked);
      if (activeItem()) activeItem().lastResult = null;
      scheduleLivePreview();
    });

    $('ieBgModeSelect')?.addEventListener('change', () => {
      $('ieBgColorPickWrap')?.classList.toggle('hidden', $('ieBgModeSelect').value !== 'custom');
      if (activeItem()) activeItem().lastResult = null;
      scheduleLivePreview();
    });

    $('ieScaleSelect')?.addEventListener('change', () => {
      const s = Number($('ieScaleSelect')?.value || 4);
      const curSuffix = $('ieSuffixInput')?.value || '';
      if (!curSuffix || /^_(?:IA|MEJORADA|CPU|ULTRA|LOGO|RESCATE|CATALOGO)/.test(curSuffix)) {
        $('ieSuffixInput').value = s > 1 ? `_IA_${s}x` : '_MEJORADA';
      }
    });

    $('iePickOutputDirBtn')?.addEventListener('click', async () => {
      const picked = await window.letopBridge.pickFolder();
      const folderPath = typeof picked === 'string' ? picked : (picked?.folderPath || picked?.path || '');
      if (folderPath) $('ieOutputDirInput').value = folderPath;
    });

    $('ieInstallRealEsrganBtn')?.addEventListener('click', async () => {
      const btn = $('ieInstallRealEsrganBtn');
      btn.disabled = true;
      showProgress(5, 'Descargando Real-ESRGAN IA GPU portátil...');
      const res = await window.letopBridge.installRealEsrganEngine();
      if (res?.ok) {
        await refreshEngines();
        showProgress(100, 'Real-ESRGAN IA GPU listo para usar.');
      } else {
        btn.disabled = false;
        showProgress(0, res?.message || 'Error instalando Real-ESRGAN.');
      }
    });

    $('ieCancelBtn')?.addEventListener('click', async () => {
      state.batchCancelRequested = true;
      await window.letopBridge.cancelImageEnhancer();
    });

    if (window.letopBridge?.onEnhancerProgress) {
      window.letopBridge.onEnhancerProgress((info) => {
        showProgress(info?.percent || 0, info?.message || 'Procesando IA...');
      });
    }

    $('ieRunSingleBtn')?.addEventListener('click', async () => {
      const item = activeItem();
      if (!item || state.busy) return;
      state.busy = true;
      state.batchCancelRequested = false;
      renderQueueChips();
      showProgress(5, `Mejorando ${item.fileName}...`);
      try {
        const res = await runSingleItem(item);
        if (res?.ok) {
          setComparatorImages(res.beforePreviewUrl || item.previewDataUrl, res.afterPreviewUrl);
          setCompareSplit(35);
          if ($('ieCompareSlider')) $('ieCompareSlider').value = '35';
          renderResultSummary(res);
        } else {
          renderResultSummary(res);
        }
      } finally {
        state.busy = false;
        renderQueueChips();
      }
    });

    $('ieRunBatchBtn')?.addEventListener('click', async () => {
      if (!state.queue.length || state.busy) return;
      state.busy = true;
      state.batchCancelRequested = false;
      renderQueueChips();
      let okCount = 0;
      try {
        for (let i = 0; i < state.queue.length; i += 1) {
          if (state.batchCancelRequested) break;
          selectQueueIndex(i);
          showProgress(((i + 1) / state.queue.length) * 100, `Lote ${i + 1}/${state.queue.length}: ${state.queue[i].fileName}`);
          const res = await runSingleItem(state.queue[i]);
          if (res?.ok) {
            okCount += 1;
            setComparatorImages(res.beforePreviewUrl || state.queue[i].previewDataUrl, res.afterPreviewUrl);
            renderResultSummary(res);
          }
        }
        const box = $('ieResultBar');
        if (box) {
          box.classList.remove('hidden', 'is-error');
          const summaryMsg = document.createElement('strong');
          summaryMsg.textContent = `✓ Lote finalizado: ${okCount} de ${state.queue.length} imagen(es) mejorada(s).`;
          box.prepend(summaryMsg);
        }
      } finally {
        state.busy = false;
        renderQueueChips();
      }
    });
  }

  function init() {
    if (initialized) return;
    initialized = true;
    bindEvents();
  }

  function onViewActivated() {
    init();
    void refreshEngines();
  }

  async function loadFileFromPath(filePath) {
    init();
    if (!filePath) return;
    await addFilesFromPaths([filePath]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.vcImageEnhancer = {
    onViewActivated,
    refreshEngines,
    loadFileFromPath,
  };
})();
