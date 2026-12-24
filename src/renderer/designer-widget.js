/* global window, document */
(function initDesignerWidget() {
  const api = window.designerWidget;
  if (!api) return;

  const root = document.getElementById('widgetRoot');
  const peek = document.getElementById('widgetPeek');
  const pendingCount = document.getElementById('pendingCount');
  const scopeBtn = document.getElementById('scopeBtn');
  const refreshBtn = document.getElementById('refreshBtn');
  const pinBtn = document.getElementById('pinBtn');
  const settingsBtn = document.getElementById('settingsBtn');
  const hideBtn = document.getElementById('hideBtn');
  const settingsPanel = document.getElementById('settingsPanel');
  const activeDesignerInput = document.getElementById('activeDesignerInput');
  const positionSelect = document.getElementById('positionSelect');
  const autoHideCheck = document.getElementById('autoHideCheck');
  const groupsList = document.getElementById('groupsList');
  const newAdvisorInput = document.getElementById('newAdvisorInput');
  const newDesignerInput = document.getElementById('newDesignerInput');
  const addGroupBtn = document.getElementById('addGroupBtn');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');
  const statusToast = document.getElementById('statusToast');
  const pendingList = document.getElementById('pendingList');
  const completedSection = document.getElementById('completedSection');
  const completedSummary = document.getElementById('completedSummary');
  const completedList = document.getElementById('completedList');
  const emptyState = document.getElementById('emptyState');

  let state = {
    config: {
      enabled: true,
      position: 'top-right',
      autoHide: true,
      pinned: false,
      activeDesigner: 'Jonathan',
      groups: [{ advisor: 'Vicky', designer: 'Jonathan' }],
    },
    expanded: true,
  };
  let draftGroups = [];
  let jobs = [];
  let toastTimer = null;
  let pastedCountByJob = new Map();

  function showToast(msg) {
    if (!statusToast) return;
    statusToast.textContent = msg;
    statusToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => statusToast.classList.add('hidden'), 2600);
  }

  function buildTiffLabel(job) {
    const rawName = String(job.batchName || job.title || '').split('·')[0].trim();
    const parts = [];
    if (job.materialCode) parts.push(String(job.materialCode).toLowerCase());
    if (job.customer && !rawName.toLowerCase().includes(job.customer.split(' ')[0].toLowerCase())) {
      parts.push(job.customer.split(' ')[0].toLowerCase());
    }
    if (rawName) parts.push(rawName.toLowerCase());
    if (job.widthCm && job.heightCm) parts.push(`${job.widthCm}x${job.heightCm}`);
    if (job.advisorName) parts.push(job.advisorName.split(' ')[0].toLowerCase());
    if (job.quantity) parts.push(`(${job.quantity}v)`);
    if (job.code) parts.push(`(${String(job.code).toUpperCase()})`);
    return parts.join(' ').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function renderGroupsEditor() {
    groupsList.innerHTML = '';
    draftGroups.forEach((group, idx) => {
      const chip = document.createElement('div');
      chip.className = 'dw-group-chip';
      const label = document.createElement('span');
      label.textContent = `${group.advisor} → ${group.designer}`;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.textContent = '×';
      removeBtn.title = 'Quitar grupo';
      removeBtn.addEventListener('click', () => {
        draftGroups.splice(idx, 1);
        renderGroupsEditor();
      });
      chip.appendChild(label);
      chip.appendChild(removeBtn);
      groupsList.appendChild(chip);
    });
  }

  function applyStateView(nextState) {
    state = nextState;
    const isLeft = state.config.position === 'top-left' || state.config.position === 'left-center';
    root.dataset.side = isLeft ? 'left' : 'right';
    root.classList.toggle('is-collapsed', !state.expanded);
    if (scopeBtn) {
      scopeBtn.textContent = state.showAll ? 'Todos' : 'Mi grupo';
      scopeBtn.setAttribute('aria-pressed', String(Boolean(state.showAll)));
    }
    pinBtn.setAttribute('aria-pressed', String(Boolean(state.config.pinned)));
    pinBtn.textContent = state.config.pinned ? '📍' : '📌';
    activeDesignerInput.value = state.config.activeDesigner || '';
    positionSelect.value = state.config.position || 'top-right';
    autoHideCheck.checked = state.config.autoHide !== false;
    draftGroups = Array.isArray(state.config.groups) ? state.config.groups.map((g) => ({ ...g })) : [];
    renderGroupsEditor();
  }

  function createTaskCard(job) {
    const card = document.createElement('article');
    card.className = `dw-task-card${job.completed ? ' is-done' : ''}`;
    card.tabIndex = 0;

    card.addEventListener('paste', async (event) => {
      if (event.clipboardData?.files?.length || true) {
        const res = await api.pasteClipboardImage({ jobId: job.jobId });
        if (res?.ok) {
          const nextCount = (pastedCountByJob.get(job.jobId) || 0) + 1;
          pastedCountByJob.set(job.jobId, nextCount);
          showToast(`Imagen adjuntada (${nextCount})`);
          renderJobs();
        } else if (res?.error) {
          showToast(res.error);
        }
      }
    });

    const main = document.createElement('div');
    main.className = 'dw-task-main';

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'dw-check-circle';
    checkBtn.title = job.completed ? 'Marcar como pendiente' : 'Marcar diseño terminado';
    checkBtn.textContent = '✓';
    checkBtn.addEventListener('click', async () => {
      const res = await api.completeJob({ jobId: job.jobId, stepId: job.stepId, undo: job.completed });
      if (res?.ok) {
        job.completed = !job.completed;
        showToast(job.completed ? 'Diseño terminado' : 'Devuelto a pendientes');
        renderJobs();
      } else {
        showToast(res?.error || 'No se pudo actualizar.');
      }
    });

    const copyWrap = document.createElement('div');
    copyWrap.className = 'dw-task-copy';
    const rawWidgetTitle = String(job.batchName || job.title || 'Trabajo de diseño').trim();
    const shortWidgetTitle = (rawWidgetTitle.split('·')[0] || rawWidgetTitle).trim();
    const title = document.createElement('div');
    title.className = 'dw-task-title';
    title.textContent = shortWidgetTitle;
    title.title = job.title || rawWidgetTitle;
    const meta = document.createElement('div');
    meta.className = 'dw-task-meta';
    const metaBits = [job.code, job.advisorName, job.customer].filter(Boolean);
    meta.textContent = metaBits.join(' · ') || 'Trabajo de diseño';
    copyWrap.appendChild(title);
    copyWrap.appendChild(meta);

    main.appendChild(checkBtn);
    main.appendChild(copyWrap);

    const actions = document.createElement('div');
    actions.className = 'dw-task-actions';

    const copyTiffBtn = document.createElement('button');
    copyTiffBtn.type = 'button';
    copyTiffBtn.className = 'dw-mini-btn';
    copyTiffBtn.textContent = 'Copiar TIFF';
    copyTiffBtn.addEventListener('click', async () => {
      const name = buildTiffLabel(job);
      const res = await api.copyTiffName(name);
      if (res?.ok) showToast(`Copiado: ${name}`);
    });

    const pasteBtn = document.createElement('button');
    pasteBtn.type = 'button';
    pasteBtn.className = 'dw-mini-btn';
    const imgCount = pastedCountByJob.get(job.jobId) || 0;
    pasteBtn.textContent = imgCount > 0 ? `Pegar img (${imgCount})` : 'Pegar img';
    pasteBtn.addEventListener('click', async () => {
      const res = await api.pasteClipboardImage({ jobId: job.jobId });
      if (res?.ok) {
        pastedCountByJob.set(job.jobId, imgCount + 1);
        showToast('Imagen del portapapeles subida.');
        renderJobs();
      } else {
        showToast(res?.error || 'Copia una imagen primero.');
      }
    });

    const sheetBtn = document.createElement('button');
    sheetBtn.type = 'button';
    sheetBtn.className = 'dw-mini-btn';
    sheetBtn.textContent = 'Ficha';
    sheetBtn.addEventListener('click', () => {
      void api.openJobSheet(job.jobId);
    });

    actions.appendChild(copyTiffBtn);
    actions.appendChild(pasteBtn);
    actions.appendChild(sheetBtn);

    card.appendChild(main);
    card.appendChild(actions);
    return card;
  }

  function renderJobs() {
    const pending = jobs.filter((j) => !j.completed);
    const completed = jobs.filter((j) => j.completed);
    pendingCount.textContent = String(pending.length);
    pendingList.innerHTML = '';
    completedList.innerHTML = '';

    pending.forEach((job) => pendingList.appendChild(createTaskCard(job)));
    completed.forEach((job) => completedList.appendChild(createTaskCard(job)));

    completedSummary.textContent = `Completados (${completed.length})`;
    completedSection.classList.toggle('hidden', completed.length === 0);
    emptyState.classList.toggle('hidden', pending.length > 0 || completed.length > 0);
  }

  async function refreshJobs() {
    const res = await api.listJobs();
    if (res?.ok) {
      jobs = Array.isArray(res.jobs) ? res.jobs : [];
      renderJobs();
    } else if (res?.error) {
      showToast(res.error);
    }
  }

  peek?.addEventListener('mouseenter', () => void api.setExpanded(true));
  peek?.addEventListener('click', () => void api.setExpanded(true));
  scopeBtn?.addEventListener('click', async () => {
    const nextScope = state.showAll ? 'group' : 'all';
    await api.saveConfig({ scopeMode: nextScope });
    await refreshJobs();
  });
  refreshBtn?.addEventListener('click', () => void refreshJobs());
  hideBtn?.addEventListener('click', () => void api.hideWidget());
  pinBtn?.addEventListener('click', async () => {
    const nextPinned = !state.config.pinned;
    await api.saveConfig({ pinned: nextPinned });
  });
  settingsBtn?.addEventListener('click', () => {
    const isHidden = settingsPanel.classList.toggle('hidden');
    settingsBtn.setAttribute('aria-expanded', String(!isHidden));
  });
  addGroupBtn?.addEventListener('click', () => {
    const advisor = newAdvisorInput.value.trim();
    const designer = newDesignerInput.value.trim();
    if (!advisor || !designer) return;
    draftGroups.push({ advisor, designer });
    newAdvisorInput.value = '';
    newDesignerInput.value = '';
    renderGroupsEditor();
  });
  saveSettingsBtn?.addEventListener('click', async () => {
    await api.saveConfig({
      activeDesigner: activeDesignerInput.value.trim() || 'Todos',
      position: positionSelect.value,
      autoHide: autoHideCheck.checked,
      groups: draftGroups,
    });
    settingsPanel.classList.add('hidden');
    settingsBtn.setAttribute('aria-expanded', 'false');
    showToast('Ajustes guardados');
    await refreshJobs();
  });

  api.onStateUpdate((nextState) => {
    applyStateView(nextState);
  });

  void (async () => {
    const initial = await api.getState();
    applyStateView(initial);
    await refreshJobs();
    setInterval(() => {
      if (state.expanded) void refreshJobs();
    }, 30000);
  })();
})();
