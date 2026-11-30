(() => {
  const BUTTON_LABELS = {
    play: 'Play / Print',
    pause_resume: 'Pausa / Continuar',
    cancel: 'Cancelar',
  };

  const els = {
    versionPill: document.getElementById('versionPill'),
    machineSubtitle: document.getElementById('machineSubtitle'),
    supabaseBadge: document.getElementById('supabaseBadge'),
    supabaseBadgeText: document.getElementById('supabaseBadgeText'),
    letopBadge: document.getElementById('letopBadge'),
    letopBadgeText: document.getElementById('letopBadgeText'),
    checkUpdatesBtn: document.getElementById('checkUpdatesBtn'),
    installUpdateBtn: document.getElementById('installUpdateBtn'),
    updateBanner: document.getElementById('updateBanner'),
    updateBannerText: document.getElementById('updateBannerText'),
    updateProgressTrack: document.getElementById('updateProgressTrack'),
    updateProgressBar: document.getElementById('updateProgressBar'),
    toastBanner: document.getElementById('toastBanner'),
    quickSetupForm: document.getElementById('quickSetupForm'),
    quickSetupInput: document.getElementById('quickSetupInput'),
    applySetupBtn: document.getElementById('applySetupBtn'),
    manualConfigForm: document.getElementById('manualConfigForm'),
    pairCodeInput: document.getElementById('pairCodeInput'),
    supabaseUrlInput: document.getElementById('supabaseUrlInput'),
    supabaseKeyInput: document.getElementById('supabaseKeyInput'),
    toggleKeyVisibilityBtn: document.getElementById('toggleKeyVisibilityBtn'),
    letopSettingsForm: document.getElementById('letopSettingsForm'),
    refreshStatusBtn: document.getElementById('refreshStatusBtn'),
    windowMatchInput: document.getElementById('windowMatchInput'),
    exePathInput: document.getElementById('exePathInput'),
    browseExeBtn: document.getElementById('browseExeBtn'),
    autoLaunchCheckbox: document.getElementById('autoLaunchCheckbox'),
    logsContainer: document.getElementById('logsContainer'),
    logsCountPill: document.getElementById('logsCountPill'),
    clearLogsBtn: document.getElementById('clearLogsBtn'),
    calibCards: Array.from(document.querySelectorAll('.calib-card')),
  };

  let appState = null;
  let activeCalibrationKey = null;
  let countdownTimerId = null;
  let toastTimeoutId = null;
  let formDirty = false;

  function showToast(message, kind = 'info') {
    if (!message) {
      return;
    }
    if (toastTimeoutId) {
      clearTimeout(toastTimeoutId);
    }
    els.toastBanner.textContent = message;
    els.toastBanner.className = `toast-banner toast-${kind}`;
    toastTimeoutId = setTimeout(() => {
      els.toastBanner.classList.add('hidden');
    }, 5500);
  }

  function formatTime(isoString) {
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

  function setStatusChip(el, textEl, tone, text) {
    el.className = `status-chip status-${tone}`;
    textEl.textContent = text;
  }

  function renderHeader(state) {
    els.versionPill.textContent = `v${state.appVersion || '1.0.0'}`;
    els.machineSubtitle.textContent = `PC: ${state.machineName || 'Local'} · Puente Galaxy / LETOP`;

    const sb = state.supabase || {};
    if (sb.state === 'connected') {
      setStatusChip(
        els.supabaseBadge,
        els.supabaseBadgeText,
        'ok',
        `Supabase conectado (${state.config?.pairCode || ''})`
      );
    } else if (sb.state === 'connecting') {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'warn', 'Conectando a Supabase...');
    } else if (sb.state === 'error') {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'error', sb.message || 'Error de conexión');
    } else if (sb.state === 'disconnected') {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'warn', 'Desconectado');
    } else {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'neutral', 'Sin emparejar');
    }

    const letop = state.letop || {};
    if (letop.found && letop.minimized) {
      setStatusChip(
        els.letopBadge,
        els.letopBadgeText,
        'warn',
        `LETOP minimizado (${letop.title || 'Ventana'})`
      );
    } else if (letop.found) {
      setStatusChip(
        els.letopBadge,
        els.letopBadgeText,
        'ok',
        `LETOP abierto (${letop.title || 'Detectado'})`
      );
    } else {
      setStatusChip(els.letopBadge, els.letopBadgeText, 'neutral', 'LETOP no detectado');
    }
  }

  function renderUpdateStatus(update) {
    if (!update || update.state === 'idle') {
      els.updateBanner.classList.add('hidden');
      els.installUpdateBtn.classList.add('hidden');
      els.checkUpdatesBtn.disabled = false;
      return;
    }

    const isChecking = update.state === 'checking';
    const isProgress = update.state === 'progress' || update.state === 'available';
    const isDownloaded = update.state === 'downloaded';

    els.checkUpdatesBtn.disabled = isChecking || isProgress;
    els.installUpdateBtn.classList.toggle('hidden', !isDownloaded);

    els.updateBanner.classList.remove('hidden');
    els.updateBannerText.textContent = update.message || '';

    if (update.state === 'progress') {
      els.updateProgressTrack.classList.remove('hidden');
      els.updateProgressBar.style.width = `${Math.max(0, Math.min(100, Number(update.percent || 0)))}%`;
    } else {
      els.updateProgressTrack.classList.add('hidden');
      els.updateProgressBar.style.width = '0%';
    }
  }

  function populateForms(config, force = false) {
    if (!config) {
      return;
    }
    if (formDirty && !force) {
      return;
    }
    const active = document.activeElement;
    const isEditingInput =
      active &&
      [
        els.pairCodeInput,
        els.supabaseUrlInput,
        els.supabaseKeyInput,
        els.windowMatchInput,
        els.exePathInput,
      ].includes(active);

    if (isEditingInput && !force) {
      return;
    }

    els.pairCodeInput.value = config.pairCode || '';
    els.supabaseUrlInput.value = config.supabaseUrl || '';
    els.supabaseKeyInput.value = config.supabaseKey || '';
    els.windowMatchInput.value = config.letopWindowMatch || 'LETOP';
    els.exePathInput.value = config.letopExePath || '';
    els.autoLaunchCheckbox.checked = Boolean(config.autoLaunch);
    formDirty = false;
  }

  function renderCalibrationCards(config) {
    const points = config?.points || {};

    for (const card of els.calibCards) {
      const key = card.dataset.buttonKey;
      const point = points[key] || null;
      const statusPill = card.querySelector('[data-role="status"]');
      const coordsEl = card.querySelector('[data-role="coords"]');
      const calibrateBtn = card.querySelector('[data-action="calibrate"]');
      const testBtn = card.querySelector('[data-action="test"]');
      const clearBtn = card.querySelector('[data-action="clear"]');

      const isCalibratingThis = activeCalibrationKey === key;
      const anyCalibrating = Boolean(activeCalibrationKey);

      if (point) {
        statusPill.textContent = 'Calibrado';
        statusPill.className = 'pill pill-success calib-status-pill';
        const pctX = (Number(point.relX) * 100).toFixed(1);
        const pctY = (Number(point.relY) * 100).toFixed(1);
        const pxInfo =
          point.offsetX !== null && point.width
            ? ` · ${point.offsetX},${point.offsetY} px (ventana ${point.width}×${point.height})`
            : '';
        coordsEl.textContent = `Rel: ${pctX}%, ${pctY}%${pxInfo}`;
        clearBtn.classList.remove('hidden');
      } else {
        statusPill.textContent = 'Pendiente';
        statusPill.className = 'pill pill-neutral calib-status-pill';
        coordsEl.textContent = 'Sin calibrar todavía';
        clearBtn.classList.add('hidden');
      }

      if (isCalibratingThis) {
        calibrateBtn.textContent = 'Cancelar cuenta';
      } else {
        calibrateBtn.textContent = 'Calibrar en 3s';
      }

      calibrateBtn.disabled = anyCalibrating && !isCalibratingThis;
      testBtn.disabled = anyCalibrating || !point;
      clearBtn.disabled = anyCalibrating || !point;
    }
  }

  function renderLogs(logs) {
    const entries = Array.isArray(logs) ? logs : [];
    els.logsCountPill.textContent = `${entries.length} ${entries.length === 1 ? 'evento' : 'eventos'}`;

    if (entries.length === 0) {
      els.logsContainer.innerHTML = '<div class="logs-empty">Esperando actividad del puente...</div>';
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const item of entries) {
      const row = document.createElement('div');
      row.className = 'log-item';

      const timeSpan = document.createElement('span');
      timeSpan.className = 'log-time';
      timeSpan.textContent = formatTime(item.timestamp);

      const tagSpan = document.createElement('span');
      const level = ['success', 'info', 'warn', 'error'].includes(item.level) ? item.level : 'info';
      tagSpan.className = `log-tag tag-${level}`;
      tagSpan.textContent =
        level === 'success' ? 'OK' : level === 'warn' ? 'AVISO' : level === 'error' ? 'ERROR' : 'INFO';

      const msgSpan = document.createElement('span');
      msgSpan.className = 'log-msg';
      msgSpan.textContent = item.message || '';

      row.append(timeSpan, tagSpan, msgSpan);
      fragment.appendChild(row);
    }

    els.logsContainer.replaceChildren(fragment);
  }

  function renderState(nextState, { forceForms = false } = {}) {
    if (!nextState) {
      return;
    }
    appState = nextState;
    renderHeader(nextState);
    renderUpdateStatus(nextState.updateStatus);
    populateForms(nextState.config, forceForms);
    renderCalibrationCards(nextState.config);
    renderLogs(nextState.logs);
  }

  function stopCalibrationCountdown() {
    if (countdownTimerId) {
      clearInterval(countdownTimerId);
      countdownTimerId = null;
    }
    for (const card of els.calibCards) {
      const countdownEl = card.querySelector('[data-role="countdown"]');
      countdownEl.classList.add('hidden');
      countdownEl.textContent = '';
    }
    activeCalibrationKey = null;
    if (appState) {
      renderCalibrationCards(appState.config);
    }
  }

  function startCalibrationCountdown(buttonKey) {
    if (activeCalibrationKey === buttonKey) {
      stopCalibrationCountdown();
      showToast('Calibración cancelada.', 'info');
      return;
    }
    if (activeCalibrationKey) {
      return;
    }

    activeCalibrationKey = buttonKey;
    const card = els.calibCards.find((el) => el.dataset.buttonKey === buttonKey);
    if (!card) {
      activeCalibrationKey = null;
      return;
    }

    const countdownEl = card.querySelector('[data-role="countdown"]');
    let remaining = 3;

    const updateText = () => {
      countdownEl.textContent = `Pon el mouse sobre "${BUTTON_LABELS[buttonKey]}" en LETOP · Captura en ${remaining}...`;
    };

    countdownEl.classList.remove('hidden');
    updateText();
    renderCalibrationCards(appState?.config);

    countdownTimerId = setInterval(async () => {
      remaining -= 1;
      if (remaining > 0) {
        updateText();
        return;
      }

      clearInterval(countdownTimerId);
      countdownTimerId = null;
      countdownEl.textContent = 'Capturando posición...';

      const result = await window.letopBridge.captureButtonPoint(buttonKey);
      stopCalibrationCountdown();

      if (result?.state) {
        renderState(result.state);
      }

      if (result?.ok) {
        showToast(`Botón "${BUTTON_LABELS[buttonKey]}" calibrado correctamente.`, 'success');
      } else {
        showToast(result?.message || 'No se pudo calibrar el botón.', 'error');
      }
    }, 1000);
  }

  function bindEvents() {
    for (const input of [
      els.pairCodeInput,
      els.supabaseUrlInput,
      els.supabaseKeyInput,
      els.windowMatchInput,
      els.exePathInput,
    ]) {
      input.addEventListener('input', () => {
        formDirty = true;
      });
    }

    els.autoLaunchCheckbox.addEventListener('change', () => {
      formDirty = true;
    });

    els.toggleKeyVisibilityBtn.addEventListener('click', () => {
      const isPassword = els.supabaseKeyInput.type === 'password';
      els.supabaseKeyInput.type = isPassword ? 'text' : 'password';
      els.toggleKeyVisibilityBtn.textContent = isPassword ? 'Ocultar' : 'Mostrar';
    });

    els.quickSetupForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const raw = els.quickSetupInput.value.trim();
      els.applySetupBtn.disabled = true;
      try {
        const res = await window.letopBridge.applySetupString(raw);
        if (res?.state) {
          renderState(res.state, { forceForms: Boolean(res.ok) });
        }
        if (res?.ok) {
          els.quickSetupInput.value = '';
          showToast(res.message || 'Emparejado correctamente.', 'success');
        } else {
          showToast(res?.message || 'No se pudo leer la clave rápida.', 'error');
        }
      } finally {
        els.applySetupBtn.disabled = false;
      }
    });

    els.manualConfigForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const res = await window.letopBridge.saveConfig({
        pairCode: els.pairCodeInput.value.trim(),
        supabaseUrl: els.supabaseUrlInput.value.trim(),
        supabaseKey: els.supabaseKeyInput.value.trim(),
      });
      if (res?.state) {
        renderState(res.state, { forceForms: Boolean(res.ok) });
      }
      showToast(
        res?.message || (res?.ok ? 'Configuración guardada.' : 'No se pudo guardar.'),
        res?.ok ? 'success' : 'error'
      );
    });

    els.letopSettingsForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const res = await window.letopBridge.saveConfig({
        letopWindowMatch: els.windowMatchInput.value.trim() || 'LETOP',
        letopExePath: els.exePathInput.value.trim(),
        autoLaunch: els.autoLaunchCheckbox.checked,
      });
      if (res?.state) {
        renderState(res.state, { forceForms: Boolean(res.ok) });
      }
      showToast(
        res?.message || (res?.ok ? 'Ajustes de LETOP guardados.' : 'No se pudo guardar.'),
        res?.ok ? 'success' : 'error'
      );
    });

    els.browseExeBtn.addEventListener('click', async () => {
      const pick = await window.letopBridge.pickLetopExe();
      if (!pick?.canceled && pick?.filePath) {
        els.exePathInput.value = pick.filePath;
        formDirty = true;
      }
    });

    els.refreshStatusBtn.addEventListener('click', async () => {
      els.refreshStatusBtn.disabled = true;
      try {
        const res = await window.letopBridge.refreshLetopStatus();
        if (res?.state) {
          renderState(res.state);
        }
        if (res?.letop?.found) {
          showToast(`Ventana detectada: ${res.letop.title}`, 'success');
        } else {
          showToast('No se encontró una ventana abierta que coincida con el filtro.', 'info');
        }
      } finally {
        els.refreshStatusBtn.disabled = false;
      }
    });

    for (const card of els.calibCards) {
      const buttonKey = card.dataset.buttonKey;
      const calibrateBtn = card.querySelector('[data-action="calibrate"]');
      const testBtn = card.querySelector('[data-action="test"]');
      const clearBtn = card.querySelector('[data-action="clear"]');

      calibrateBtn.addEventListener('click', () => {
        startCalibrationCountdown(buttonKey);
      });

      testBtn.addEventListener('click', async () => {
        testBtn.disabled = true;
        try {
          const res = await window.letopBridge.testButtonPoint(buttonKey);
          if (res?.state) {
            renderState(res.state);
          }
          showToast(
            res?.message || (res?.ok ? 'Prueba ejecutada.' : 'No se pudo probar el clic.'),
            res?.ok ? 'success' : 'error'
          );
        } finally {
          if (appState) {
            renderCalibrationCards(appState.config);
          }
        }
      });

      clearBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.clearButtonPoint(buttonKey);
        if (res?.state) {
          renderState(res.state);
        }
        showToast(`Calibración de "${BUTTON_LABELS[buttonKey]}" borrada.`, 'info');
      });
    }

    els.checkUpdatesBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.checkForUpdates();
      if (res?.message) {
        showToast(res.message, res.ok ? 'info' : 'error');
      }
    });

    els.installUpdateBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.installUpdate();
      if (!res?.ok && res?.message) {
        showToast(res.message, 'error');
      }
    });

    els.clearLogsBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.clearLogs();
      if (res?.state) {
        renderState(res.state);
      }
    });

    window.letopBridge.onStateChange((nextState) => {
      renderState(nextState);
    });

    window.letopBridge.onLog((entry) => {
      if (!appState || !entry) {
        return;
      }
      const existing = Array.isArray(appState.logs) ? appState.logs : [];
      if (existing.some((item) => item.id === entry.id)) {
        return;
      }
      appState.logs = [entry, ...existing].slice(0, 60);
      renderLogs(appState.logs);
    });

    window.letopBridge.onUpdateStatus((nextUpdate) => {
      renderUpdateStatus(nextUpdate);
    });
  }

  async function init() {
    bindEvents();
    const initialState = await window.letopBridge.getState();
    renderState(initialState, { forceForms: true });
  }

  init().catch((error) => {
    showToast(`Error iniciando interfaz: ${error.message}`, 'error');
  });
})();
