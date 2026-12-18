(function initVcUiShell() {
  'use strict';

  const STORAGE_SIDEBAR_MODE = 'vc_sidebar_mode';
  const STORAGE_MOTION_MODE = 'vc_motion_mode';
  const STORAGE_DENSITY_MODE = 'vc_density_mode';
  const NARROW_BREAKPOINT = 980;

  const SIDEBAR_MODE_LABELS = {
    expanded: 'Expandida',
    compact: 'Solo iconos',
    hidden: 'Oculta',
  };

  function safeReadStorage(key, fallback, allowed) {
    try {
      const val = window.localStorage?.getItem(key);
      if (val && allowed.includes(val)) return val;
    } catch {}
    return fallback;
  }

  function safeWriteStorage(key, val) {
    try {
      window.localStorage?.setItem(key, val);
    } catch {}
  }

  let sidebarMode = safeReadStorage(STORAGE_SIDEBAR_MODE, 'expanded', ['expanded', 'compact', 'hidden']);
  let motionMode = safeReadStorage(STORAGE_MOTION_MODE, 'full', ['full', 'reduced']);
  let densityMode = safeReadStorage(STORAGE_DENSITY_MODE, 'comfortable', ['comfortable', 'compact']);
  let drawerOpen = false;
  let embedSyncTimer = null;

  const sidebar = document.getElementById('appSidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const collapseBtn = document.getElementById('sidebarCollapseBtn');
  const stageToggleBtn = document.getElementById('stageSidebarToggleBtn');
  const stageCycleBtn = document.getElementById('stageSidebarModeCycleBtn');
  const activeViewTitleEl = document.getElementById('stageActiveViewTitle');
  const stageQuickCmdBtn = document.getElementById('stageQuickCmdBtn');
  const openCmdkBtn = document.getElementById('openCommandPaletteBtn');
  const stageMotionToggleBtn = document.getElementById('stageMotionToggleBtn');
  const stageDensityToggleBtn = document.getElementById('stageDensityToggleBtn');

  const settingsSidebarSelect = document.getElementById('settingsSidebarModeSelect');
  const settingsMotionSelect = document.getElementById('settingsMotionModeSelect');
  const settingsDensitySelect = document.getElementById('settingsDensityModeSelect');

  const settingsAiEnginePill = document.getElementById('settingsAiEnginePill');
  const settingsRefreshAiBtn = document.getElementById('settingsRefreshAiBtn');
  const settingsInstallEsrganBtn = document.getElementById('settingsInstallEsrganBtn');
  const settingsTiffOutputDirInput = document.getElementById('settingsTiffOutputDirInput');
  const settingsPickTiffOutputBtn = document.getElementById('settingsPickTiffOutputBtn');
  const settingsReplicateTokenInput = document.getElementById('settingsReplicateTokenInput');
  const settingsSaveAiBtn = document.getElementById('settingsSaveAiBtn');
  const settingsOpenTiffStudioBtn = document.getElementById('settingsOpenTiffStudioBtn');
  const settingsOpenEnhancerBtn = document.getElementById('settingsOpenEnhancerBtn');

  function isNarrowViewport() {
    return window.innerWidth <= NARROW_BREAKPOINT;
  }

  function triggerEmbedAndResizeSync() {
    window.dispatchEvent(new Event('resize'));
    if (typeof window.vcSyncDockedSuiteEmbed === 'function') {
      window.vcSyncDockedSuiteEmbed();
    }
    if (embedSyncTimer) clearTimeout(embedSyncTimer);
    embedSyncTimer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
      if (typeof window.vcSyncDockedSuiteEmbed === 'function') {
        window.vcSyncDockedSuiteEmbed();
      }
    }, 280);
  }

  function applyUiState() {
    const narrow = isNarrowViewport();
    document.body.dataset.sidebarMode = sidebarMode;
    document.body.dataset.motion = motionMode;
    document.body.dataset.density = densityMode;
    document.body.classList.toggle('drawer-open', narrow && drawerOpen);

    if (backdrop) {
      backdrop.classList.toggle('hidden', !(narrow && drawerOpen));
    }
    if (stageToggleBtn) {
      const expandedState = narrow ? drawerOpen : sidebarMode !== 'hidden';
      stageToggleBtn.setAttribute('aria-expanded', expandedState ? 'true' : 'false');
    }
    if (collapseBtn) {
      const nextHint = narrow
        ? 'Cerrar menú (Esc)'
        : sidebarMode === 'expanded'
          ? 'Compactar barra lateral a iconos (Ctrl+B)'
          : sidebarMode === 'compact'
            ? 'Ocultar barra lateral (Ctrl+B)'
            : 'Mostrar barra lateral (Ctrl+B)';
      collapseBtn.title = nextHint;
    }
    if (stageCycleBtn) {
      stageCycleBtn.textContent = SIDEBAR_MODE_LABELS[sidebarMode] || 'Expandida';
    }
    if (stageMotionToggleBtn) {
      stageMotionToggleBtn.textContent = motionMode === 'reduced' ? 'Efectos: Reducido' : 'Efectos: Studio';
    }
    if (stageDensityToggleBtn) {
      stageDensityToggleBtn.textContent = densityMode === 'compact' ? 'Densidad: Compacta' : 'Densidad: Cómoda';
    }
    if (settingsSidebarSelect && settingsSidebarSelect.value !== sidebarMode) {
      settingsSidebarSelect.value = sidebarMode;
    }
    if (settingsMotionSelect && settingsMotionSelect.value !== motionMode) {
      settingsMotionSelect.value = motionMode;
    }
    if (settingsDensitySelect && settingsDensitySelect.value !== densityMode) {
      settingsDensitySelect.value = densityMode;
    }

    triggerEmbedAndResizeSync();
  }

  function setSidebarMode(nextMode) {
    if (!['expanded', 'compact', 'hidden'].includes(nextMode)) return;
    sidebarMode = nextMode;
    safeWriteStorage(STORAGE_SIDEBAR_MODE, sidebarMode);
    applyUiState();
  }

  function setMotionMode(nextMode) {
    if (!['full', 'reduced'].includes(nextMode)) return;
    motionMode = nextMode;
    safeWriteStorage(STORAGE_MOTION_MODE, motionMode);
    applyUiState();
  }

  function setDensityMode(nextMode) {
    if (!['comfortable', 'compact'].includes(nextMode)) return;
    densityMode = nextMode;
    safeWriteStorage(STORAGE_DENSITY_MODE, densityMode);
    applyUiState();
  }

  function setDrawerOpen(nextOpen) {
    drawerOpen = Boolean(nextOpen);
    applyUiState();
  }

  function toggleSidebarVisibility() {
    if (isNarrowViewport()) {
      setDrawerOpen(!drawerOpen);
      return;
    }
    setSidebarMode(sidebarMode === 'hidden' ? 'expanded' : 'hidden');
  }

  function cycleSidebarMode() {
    if (isNarrowViewport()) {
      setDrawerOpen(!drawerOpen);
      return;
    }
    const order = ['expanded', 'compact', 'hidden'];
    const idx = order.indexOf(sidebarMode);
    setSidebarMode(order[(idx + 1) % order.length]);
  }

  function syncActiveViewTitle() {
    if (!activeViewTitleEl) return;
    const activeNav = document.querySelector('#appSidebar .nav-item.active');
    const navLabel = activeNav?.dataset?.tooltip || activeNav?.querySelector('span')?.textContent?.trim();
    if (navLabel) {
      activeViewTitleEl.textContent = navLabel;
      return;
    }
    const activeHeading = document.querySelector('.view-pane.active .view-header h1');
    if (activeHeading?.textContent) {
      activeViewTitleEl.textContent = activeHeading.textContent.trim();
    }
  }

  function showShellToast(msg) {
    const toast = document.getElementById('toastBanner');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(showShellToast._timer);
    showShellToast._timer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 3200);
  }

  async function refreshAiEngineSettings() {
    if (!window.letopBridge?.getTiffStudioEngines) return;
    try {
      const info = await window.letopBridge.getTiffStudioEngines();
      const engines = Array.isArray(info?.engines) ? info.engines : [];
      const esrgan = engines.find((e) => e.id === 'realesrgan');
      const replicate = engines.find((e) => e.id === 'replicate');
      if (settingsAiEnginePill) {
        if (esrgan?.available) {
          settingsAiEnginePill.textContent = 'Real-ESRGAN IA GPU Listo';
          settingsAiEnginePill.className = 'pill pill-green';
        } else if (replicate?.available) {
          settingsAiEnginePill.textContent = 'Sharp CPU + Replicate Nube Listo';
          settingsAiEnginePill.className = 'pill pill-cyan';
        } else {
          settingsAiEnginePill.textContent = 'Sharp Pro CPU Listo (GPU opcional)';
          settingsAiEnginePill.className = 'pill pill-amber';
        }
      }
      if (settingsInstallEsrganBtn) {
        settingsInstallEsrganBtn.classList.toggle('hidden', Boolean(esrgan?.available));
      }
      if (settingsTiffOutputDirInput && info?.defaultOutputDir && !settingsTiffOutputDirInput.value) {
        settingsTiffOutputDirInput.value = info.defaultOutputDir;
      }
    } catch {
      if (settingsAiEnginePill) {
        settingsAiEnginePill.textContent = 'Motor IA no verificado';
        settingsAiEnginePill.className = 'pill pill-neutral';
      }
    }
  }

  // Event listeners
  collapseBtn?.addEventListener('click', () => {
    if (isNarrowViewport()) {
      setDrawerOpen(false);
    } else {
      cycleSidebarMode();
    }
  });
  stageToggleBtn?.addEventListener('click', toggleSidebarVisibility);
  stageCycleBtn?.addEventListener('click', cycleSidebarMode);
  backdrop?.addEventListener('click', () => setDrawerOpen(false));

  stageQuickCmdBtn?.addEventListener('click', () => {
    openCmdkBtn?.click();
  });

  stageMotionToggleBtn?.addEventListener('click', () => {
    setMotionMode(motionMode === 'full' ? 'reduced' : 'full');
  });

  stageDensityToggleBtn?.addEventListener('click', () => {
    setDensityMode(densityMode === 'comfortable' ? 'compact' : 'comfortable');
  });

  settingsSidebarSelect?.addEventListener('change', () => {
    setSidebarMode(settingsSidebarSelect.value);
  });

  settingsMotionSelect?.addEventListener('change', () => {
    setMotionMode(settingsMotionSelect.value);
  });

  settingsDensitySelect?.addEventListener('change', () => {
    setDensityMode(settingsDensitySelect.value);
  });

  settingsRefreshAiBtn?.addEventListener('click', () => {
    void refreshAiEngineSettings();
  });

  settingsInstallEsrganBtn?.addEventListener('click', async () => {
    if (!window.letopBridge?.installRealEsrganEngine) return;
    settingsInstallEsrganBtn.disabled = true;
    const orig = settingsInstallEsrganBtn.textContent;
    settingsInstallEsrganBtn.textContent = 'Descargando GPU IA...';
    try {
      const res = await window.letopBridge.installRealEsrganEngine();
      showShellToast(res?.ok ? 'Real-ESRGAN IA GPU instalado correctamente.' : (res?.message || 'No se pudo instalar Real-ESRGAN.'));
      await refreshAiEngineSettings();
    } finally {
      settingsInstallEsrganBtn.disabled = false;
      settingsInstallEsrganBtn.textContent = orig;
    }
  });

  settingsPickTiffOutputBtn?.addEventListener('click', async () => {
    const picked = await window.letopBridge?.pickFolder?.();
    const folder = typeof picked === 'string' ? picked : picked?.path || picked?.folderPath || '';
    if (folder && settingsTiffOutputDirInput) {
      settingsTiffOutputDirInput.value = folder;
    }
  });

  settingsSaveAiBtn?.addEventListener('click', async () => {
    if (!window.letopBridge?.saveTiffStudioSettings) return;
    const payload = {
      tiffStudioOutputDir: settingsTiffOutputDirInput?.value?.trim() || '',
    };
    const tokenVal = settingsReplicateTokenInput?.value?.trim();
    if (tokenVal) payload.replicateApiToken = tokenVal;
    settingsSaveAiBtn.disabled = true;
    try {
      const res = await window.letopBridge.saveTiffStudioSettings(payload);
      showShellToast(res?.ok ? 'Ajustes de Estudio TIFF y Mejorador IA guardados.' : (res?.message || 'Error al guardar ajustes IA.'));
      await refreshAiEngineSettings();
    } finally {
      settingsSaveAiBtn.disabled = false;
    }
  });

  settingsOpenTiffStudioBtn?.addEventListener('click', () => {
    document.querySelector('#appSidebar .nav-item[data-view="tiff-studio"]')?.click();
  });

  settingsOpenEnhancerBtn?.addEventListener('click', () => {
    document.querySelector('#appSidebar .nav-item[data-view="image-enhancer"]')?.click();
  });

  sidebar?.addEventListener('click', (ev) => {
    const navBtn = ev.target?.closest?.('.nav-item[data-view]');
    if (!navBtn) return;
    requestAnimationFrame(syncActiveViewTitle);
    if (isNarrowViewport() && drawerOpen) {
      setDrawerOpen(false);
    }
    if (navBtn.dataset.view === 'settings') {
      void refreshAiEngineSettings();
    }
  });

  sidebar?.addEventListener('transitionend', (ev) => {
    if (ev.target === sidebar) {
      if (typeof window.vcSyncDockedSuiteEmbed === 'function') {
        window.vcSyncDockedSuiteEmbed();
      }
    }
  });

  window.addEventListener('resize', () => {
    if (!isNarrowViewport() && drawerOpen) {
      drawerOpen = false;
    }
    applyUiState();
  });

  window.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && String(ev.key || '').toLowerCase() === 'b') {
      const tag = String(ev.target?.tagName || '').toLowerCase();
      if (ev.target?.isContentEditable) return;
      if (tag === 'textarea') return;
      ev.preventDefault();
      toggleSidebarVisibility();
      return;
    }
    if (ev.key === 'Escape' && isNarrowViewport() && drawerOpen) {
      setDrawerOpen(false);
    }
  });

  const stageEl = document.querySelector('.content-stage');
  if (stageEl && typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => {
      syncActiveViewTitle();
      if (document.getElementById('view-settings')?.classList.contains('active')) {
        void refreshAiEngineSettings();
      }
    });
    observer.observe(stageEl, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  applyUiState();
  syncActiveViewTitle();
  if (document.getElementById('view-settings')?.classList.contains('active')) {
    void refreshAiEngineSettings();
  }

  window.vcUiShell = {
    getState: () => ({ sidebarMode, motionMode, densityMode, drawerOpen }),
    setSidebarMode,
    setMotionMode,
    setDensityMode,
    toggleSidebarVisibility,
    cycleSidebarMode,
    refreshAiEngineSettings,
  };
})();
