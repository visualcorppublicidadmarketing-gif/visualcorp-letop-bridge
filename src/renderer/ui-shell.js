(function initVcUiShell() {
  'use strict';

  const STORAGE_SIDEBAR_MODE = 'vc_sidebar_mode';
  const STORAGE_MOTION_MODE = 'vc_motion_mode';
  const STORAGE_DENSITY_MODE = 'vc_density_mode';
  const STORAGE_LIGHTING_THEME = 'vc_lighting_theme';
  const STORAGE_THEME_MODE = 'vc_theme_mode';
  const STORAGE_CURSOR_MODE = 'vc_cursor_mode';
  const STORAGE_COLLAPSED_GROUPS = 'vc_nav_collapsed_groups';
  const NARROW_BREAKPOINT = 980;

  const SIDEBAR_MODE_LABELS = {
    expanded: 'Expandida',
    compact: 'Solo iconos',
    hidden: 'Oculta',
  };

  const LIGHTING_THEME_LABELS = {
    'obsidian-cmyk': 'Luces: CMYK',
    'aurora-neon': 'Luces: Aurora Neón',
    'stealth-minimal': 'Luces: Sigilo',
  };

  const LIGHTING_SHORT_LABELS = {
    'obsidian-cmyk': 'CMYK',
    'aurora-neon': 'Aurora Neón',
    'stealth-minimal': 'Sigilo',
  };

  const THEME_LABELS = {
    dark: 'Tema: Oscuro',
    light: 'Tema: Claro',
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
  let lightingTheme = safeReadStorage(STORAGE_LIGHTING_THEME, 'obsidian-cmyk', ['obsidian-cmyk', 'aurora-neon', 'stealth-minimal']);
  let themeMode = safeReadStorage(STORAGE_THEME_MODE, 'dark', ['dark', 'light']);
  let cursorMode = safeReadStorage(STORAGE_CURSOR_MODE, 'studio', ['studio', 'system']);
  let drawerOpen = false;
  let embedSyncTimer = null;
  let cursorRaf = null;
  let cursorVisible = false;
  let lastCursorTarget = null;
  let cursorHoverState = false;
  let cursorTextState = false;
  let cursorDownState = false;
  let ptrX = -200;
  let ptrY = -200;
  let haloX = -200;
  let haloY = -200;

  const sidebar = document.getElementById('appSidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const collapseBtn = document.getElementById('sidebarCollapseBtn');
  const stageToggleBtn = document.getElementById('stageSidebarToggleBtn');
  const stageCycleBtn = document.getElementById('stageSidebarModeCycleBtn');
  const activeViewTitleEl = document.getElementById('stageActiveViewTitle');
  const stageQuickCmdBtn = document.getElementById('stageQuickCmdBtn');
  const openCmdkBtn = document.getElementById('openCommandPaletteBtn');
  const stageThemeToggleBtn = document.getElementById('stageThemeToggleBtn');
  const stageLightingCycleBtn = document.getElementById('stageLightingCycleBtn');
  const stageMotionToggleBtn = document.getElementById('stageMotionToggleBtn');
  const stageDensityToggleBtn = document.getElementById('stageDensityToggleBtn');

  const settingsThemeSelect = document.getElementById('settingsThemeModeSelect');
  const settingsSidebarSelect = document.getElementById('settingsSidebarModeSelect');
  const settingsMotionSelect = document.getElementById('settingsMotionModeSelect');
  const settingsDensitySelect = document.getElementById('settingsDensityModeSelect');
  const settingsLightingSelect = document.getElementById('settingsLightingThemeSelect');
  const settingsCursorSelect = document.getElementById('settingsCursorModeSelect');

  const cursorHaloEl = document.getElementById('vcCursorHalo');
  const cursorDotEl = document.getElementById('vcCursorDot');

  const quickThemeBtn = document.getElementById('quickThemeBtn');
  const quickThemeValue = document.getElementById('quickThemeValue');
  const quickSidebarBtn = document.getElementById('quickSidebarBtn');
  const quickSidebarValue = document.getElementById('quickSidebarValue');
  const quickLightingBtn = document.getElementById('quickLightingBtn');
  const quickLightingValue = document.getElementById('quickLightingValue');
  const quickDensityBtn = document.getElementById('quickDensityBtn');
  const quickDensityValue = document.getElementById('quickDensityValue');
  const quickCursorBtn = document.getElementById('quickCursorBtn');
  const quickCursorValue = document.getElementById('quickCursorValue');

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
    document.body.dataset.lighting = lightingTheme;
    document.body.dataset.theme = themeMode;
    document.body.dataset.cursor = cursorMode;
    document.documentElement.dataset.theme = themeMode;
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
    if (stageThemeToggleBtn) {
      stageThemeToggleBtn.textContent = THEME_LABELS[themeMode] || 'Tema: Oscuro';
    }
    if (stageLightingCycleBtn) {
      stageLightingCycleBtn.textContent = LIGHTING_THEME_LABELS[lightingTheme] || 'Luces: CMYK';
    }
    if (stageMotionToggleBtn) {
      stageMotionToggleBtn.textContent = motionMode === 'reduced' ? 'Efectos: Reducido' : 'Efectos: Studio';
    }
    if (stageDensityToggleBtn) {
      stageDensityToggleBtn.textContent = densityMode === 'compact' ? 'Densidad: Compacta' : 'Densidad: Cómoda';
    }
    if (settingsThemeSelect && settingsThemeSelect.value !== themeMode) {
      settingsThemeSelect.value = themeMode;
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
    if (settingsLightingSelect && settingsLightingSelect.value !== lightingTheme) {
      settingsLightingSelect.value = lightingTheme;
    }
    if (settingsCursorSelect && settingsCursorSelect.value !== cursorMode) {
      settingsCursorSelect.value = cursorMode;
    }
    if (quickThemeValue) {
      quickThemeValue.textContent = themeMode === 'light' ? 'Claro Daylight' : 'Oscuro Studio';
    }
    if (quickSidebarValue) {
      quickSidebarValue.textContent = SIDEBAR_MODE_LABELS[sidebarMode] || 'Expandida';
    }
    if (quickLightingValue) {
      quickLightingValue.textContent = LIGHTING_SHORT_LABELS[lightingTheme] || 'CMYK';
    }
    if (quickDensityValue) {
      quickDensityValue.textContent = densityMode === 'compact' ? 'Compacta' : 'Cómoda';
    }
    if (quickCursorValue) {
      quickCursorValue.textContent = cursorMode === 'system' ? 'Windows' : 'Studio Halo';
    }

    if (cursorMode === 'system' || motionMode === 'reduced') {
      cursorVisible = false;
      cursorHaloEl?.classList.remove('is-visible', 'is-hover', 'is-down');
      cursorDotEl?.classList.remove('is-visible', 'is-down');
    }

    triggerEmbedAndResizeSync();
  }

  function setCursorMode(nextCursor) {
    if (!['studio', 'system'].includes(nextCursor)) return;
    cursorMode = nextCursor;
    safeWriteStorage(STORAGE_CURSOR_MODE, cursorMode);
    applyUiState();
  }

  function toggleCursorMode() {
    setCursorMode(cursorMode === 'studio' ? 'system' : 'studio');
  }

  function setThemeMode(nextTheme) {
    if (!['dark', 'light'].includes(nextTheme)) return;
    themeMode = nextTheme;
    safeWriteStorage(STORAGE_THEME_MODE, themeMode);
    applyUiState();
  }

  function toggleThemeMode() {
    setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
  }

  function setLightingTheme(nextTheme) {
    if (!['obsidian-cmyk', 'aurora-neon', 'stealth-minimal'].includes(nextTheme)) return;
    lightingTheme = nextTheme;
    safeWriteStorage(STORAGE_LIGHTING_THEME, lightingTheme);
    applyUiState();
  }

  function cycleLightingTheme() {
    const order = ['obsidian-cmyk', 'aurora-neon', 'stealth-minimal'];
    const idx = order.indexOf(lightingTheme);
    setLightingTheme(order[(idx + 1) % order.length]);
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

  stageThemeToggleBtn?.addEventListener('click', toggleThemeMode);
  quickThemeBtn?.addEventListener('click', toggleThemeMode);
  quickSidebarBtn?.addEventListener('click', cycleSidebarMode);
  quickLightingBtn?.addEventListener('click', cycleLightingTheme);
  quickDensityBtn?.addEventListener('click', () => {
    setDensityMode(densityMode === 'comfortable' ? 'compact' : 'comfortable');
  });
  quickCursorBtn?.addEventListener('click', toggleCursorMode);

  stageLightingCycleBtn?.addEventListener('click', cycleLightingTheme);

  stageMotionToggleBtn?.addEventListener('click', () => {
    setMotionMode(motionMode === 'full' ? 'reduced' : 'full');
  });

  stageDensityToggleBtn?.addEventListener('click', () => {
    setDensityMode(densityMode === 'comfortable' ? 'compact' : 'comfortable');
  });

  settingsThemeSelect?.addEventListener('change', () => {
    setThemeMode(settingsThemeSelect.value);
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

  settingsLightingSelect?.addEventListener('change', () => {
    setLightingTheme(settingsLightingSelect.value);
  });

  settingsCursorSelect?.addEventListener('change', () => {
    setCursorMode(settingsCursorSelect.value);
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
    const toggleBtn = ev.target?.closest?.('.nav-group-toggle');
    if (toggleBtn) {
      const groupEl = toggleBtn.closest('.nav-group');
      const groupKey = groupEl?.dataset?.navGroup;
      if (groupEl && groupKey) {
        const nextCollapsed = !groupEl.classList.contains('is-collapsed');
        groupEl.classList.toggle('is-collapsed', nextCollapsed);
        toggleBtn.setAttribute('aria-expanded', nextCollapsed ? 'false' : 'true');
        saveCollapsedGroupsState();
      }
      return;
    }
    const navBtn = ev.target?.closest?.('.nav-item[data-view]');
    if (!navBtn) return;
    ensureActiveNavGroupExpanded(navBtn);
    requestAnimationFrame(syncActiveViewTitle);
    if (isNarrowViewport() && drawerOpen) {
      setDrawerOpen(false);
    }
    if (navBtn.dataset.view === 'settings') {
      void refreshAiEngineSettings();
    }
  });

  function readCollapsedGroupsSet() {
    try {
      const raw = window.localStorage?.getItem(STORAGE_COLLAPSED_GROUPS);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  }

  function saveCollapsedGroupsState() {
    if (!sidebar) return;
    const collapsed = [];
    for (const grp of sidebar.querySelectorAll('.nav-group.is-collapsed[data-nav-group]')) {
      collapsed.push(grp.dataset.navGroup);
    }
    try {
      window.localStorage?.setItem(STORAGE_COLLAPSED_GROUPS, JSON.stringify(collapsed));
    } catch {}
  }

  function ensureActiveNavGroupExpanded(targetBtn = null) {
    const activeBtn = targetBtn || sidebar?.querySelector('.nav-item.active');
    const grp = activeBtn?.closest?.('.nav-group');
    if (!grp) return;
    if (grp.classList.contains('is-collapsed')) {
      grp.classList.remove('is-collapsed');
      const toggle = grp.querySelector('.nav-group-toggle');
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
      saveCollapsedGroupsState();
    }
  }

  function restoreCollapsedGroupsState() {
    if (!sidebar) return;
    const collapsedSet = readCollapsedGroupsSet();
    for (const grp of sidebar.querySelectorAll('.nav-group[data-nav-group]')) {
      const key = grp.dataset.navGroup;
      const shouldCollapse = collapsedSet.has(key);
      grp.classList.toggle('is-collapsed', shouldCollapse);
      const toggle = grp.querySelector('.nav-group-toggle');
      if (toggle) toggle.setAttribute('aria-expanded', shouldCollapse ? 'false' : 'true');
    }
    ensureActiveNavGroupExpanded();
  }

  restoreCollapsedGroupsState();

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
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && String(ev.key || '').toLowerCase() === 't') {
      const tag = String(ev.target?.tagName || '').toLowerCase();
      if (ev.target?.isContentEditable || tag === 'input' || tag === 'textarea' || tag === 'select') return;
      ev.preventDefault();
      toggleThemeMode();
      return;
    }
    if (ev.key === 'Escape' && isNarrowViewport() && drawerOpen) {
      setDrawerOpen(false);
    }
  });

  // Studio Magnetic Halo Cursor (zero-idle GPU-composited spring, zero layout reflow)
  function isStudioCursorActive() {
    if (cursorMode !== 'studio' || motionMode === 'reduced' || document.hidden) return false;
    if (window.matchMedia?.('(pointer: coarse)')?.matches) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return false;
    return Boolean(cursorHaloEl && cursorDotEl);
  }

  function applyCursorTransforms() {
    const haloScale = cursorDownState ? 0.76 : (cursorHoverState ? 1.34 : 1);
    const dotScale = cursorDownState ? 0.72 : 1;
    cursorHaloEl.style.transform = `translate3d(${haloX.toFixed(1)}px, ${haloY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${haloScale})`;
    cursorDotEl.style.transform = `translate3d(${ptrX}px, ${ptrY}px, 0) translate(-50%, -50%) scale(${dotScale})`;
  }

  function stepStudioCursor() {
    cursorRaf = null;
    if (!cursorVisible || !isStudioCursorActive()) return;
    haloX += (ptrX - haloX) * 0.42;
    haloY += (ptrY - haloY) * 0.42;
    applyCursorTransforms();
    if (Math.abs(ptrX - haloX) > 0.35 || Math.abs(ptrY - haloY) > 0.35) {
      cursorRaf = requestAnimationFrame(stepStudioCursor);
    }
  }

  document.addEventListener(
    'pointermove',
    (ev) => {
      if (!isStudioCursorActive() || ev.pointerType === 'touch') return;
      ptrX = ev.clientX;
      ptrY = ev.clientY;
      if (!cursorVisible) {
        cursorVisible = true;
        haloX = ptrX;
        haloY = ptrY;
        cursorHaloEl.classList.add('is-visible');
        cursorDotEl.classList.add('is-visible');
      }
      if (ev.target !== lastCursorTarget) {
        lastCursorTarget = ev.target;
        cursorTextState = Boolean(ev.target?.closest?.('input:not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]'));
        cursorHoverState = !cursorTextState && Boolean(
          ev.target?.closest?.('button, a, select, summary, .nav-item, .settings-quick-tile, .art-card, .control-tile, label.toggle-row')
        );
        cursorHaloEl.classList.toggle('is-hover', cursorHoverState);
        cursorHaloEl.classList.toggle('is-muted', cursorTextState);
        cursorDotEl.classList.toggle('is-muted', cursorTextState);
      }
      if (!cursorRaf) {
        cursorRaf = requestAnimationFrame(stepStudioCursor);
      }
    },
    { passive: true }
  );

  document.addEventListener('pointerdown', (ev) => {
    if (isStudioCursorActive() && ev.pointerType !== 'touch') {
      cursorDownState = true;
      cursorHaloEl?.classList.add('is-down');
      cursorDotEl?.classList.add('is-down');
      if (cursorVisible) applyCursorTransforms();
    }
    if (motionMode === 'reduced') return;
    const rippleTarget = ev.target?.closest?.('.btn-primary, .btn-cyan, .btn-brand, .settings-quick-tile, .nav-item');
    if (!rippleTarget || rippleTarget.disabled) return;
    const rect = rippleTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const size = Math.max(rect.width, rect.height) * 1.4;
    const ripple = document.createElement('span');
    ripple.className = 'vc-ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${ev.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${ev.clientY - rect.top - size / 2}px`;
    rippleTarget.appendChild(ripple);
    const cleanup = () => ripple.remove();
    ripple.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 650);
  });

  document.addEventListener('pointerup', () => {
    if (!cursorDownState) return;
    cursorDownState = false;
    cursorHaloEl?.classList.remove('is-down');
    cursorDotEl?.classList.remove('is-down');
    if (cursorVisible && isStudioCursorActive()) applyCursorTransforms();
  });

  document.addEventListener('pointerleave', () => {
    cursorVisible = false;
    lastCursorTarget = null;
    cursorDownState = false;
    cursorHaloEl?.classList.remove('is-visible', 'is-hover', 'is-down');
    cursorDotEl?.classList.remove('is-visible', 'is-down');
  });

  window.addEventListener('blur', () => {
    cursorVisible = false;
    lastCursorTarget = null;
    cursorDownState = false;
    cursorHaloEl?.classList.remove('is-visible', 'is-hover', 'is-down');
    cursorDotEl?.classList.remove('is-visible', 'is-down');
  });

  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('is-window-hidden', document.hidden);
    if (document.hidden) {
      cursorVisible = false;
      cursorHaloEl?.classList.remove('is-visible', 'is-hover', 'is-down');
      cursorDotEl?.classList.remove('is-visible', 'is-down');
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
    getState: () => ({ sidebarMode, motionMode, densityMode, lightingTheme, themeMode, cursorMode, drawerOpen }),
    setSidebarMode,
    setMotionMode,
    setDensityMode,
    setLightingTheme,
    cycleLightingTheme,
    setThemeMode,
    toggleThemeMode,
    setCursorMode,
    toggleCursorMode,
    toggleSidebarVisibility,
    cycleSidebarMode,
    refreshAiEngineSettings,
  };
})();
