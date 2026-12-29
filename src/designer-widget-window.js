const path = require('node:path');
const crypto = require('node:crypto');
const {
  computeWidgetBounds,
  filterJobsForDesigner,
  normalizeWidgetConfig,
} = require('./designer-widget-model');

const SUITE_BASE_URL = 'https://visualcorp-suite.vercel.app';
const EDGE_TRIGGER_PX = 28;
const VERTICAL_TRIGGER_PAD_PX = 60;
const HIDE_GRACE_MS = 450;
const CURSOR_POLL_MS = 140;
const COMPLETED_STATUSES = new Set(['done', 'completed', 'delivered', 'cancelled', 'canceled']);

function createDesignerWidgetController({
  getConfig,
  saveWidgetConfig,
  getSupabaseClient,
  getOrganizationId,
  isAdminUser,
  getArtQueueSnapshot,
  updateArtReview,
  openArtFile,
  focusMainArtQueue,
  openExternal,
  clipboard,
  screen,
  BrowserWindow,
  appendLog,
}) {
  let widgetWin = null;
  let expanded = false;
  let cursorTimer = null;
  let leaveTimer = null;

  function currentWidgetConfig() {
    const cfg = typeof getConfig === 'function' ? getConfig() : null;
    return normalizeWidgetConfig(cfg?.designerWidget);
  }

  function primaryWorkArea() {
    try {
      const display = screen.getPrimaryDisplay();
      return display?.workArea || { x: 0, y: 0, width: 1366, height: 768 };
    } catch {
      return { x: 0, y: 0, width: 1366, height: 768 };
    }
  }

  function currentIsAdmin() {
    try {
      return Boolean(typeof isAdminUser === 'function' && isAdminUser());
    } catch {
      return false;
    }
  }

  function effectiveShowAll(cfg) {
    if (cfg.scopeMode === 'all') return true;
    if (cfg.scopeMode === 'group') return false;
    return currentIsAdmin() || /^todos$/i.test(String(cfg.activeDesigner || '').trim());
  }

  function applyBounds() {
    if (!widgetWin || widgetWin.isDestroyed()) return;
    const cfg = currentWidgetConfig();
    const shouldExpand = Boolean(expanded || !cfg.autoHide || cfg.pinned);
    const bounds = computeWidgetBounds({
      workArea: primaryWorkArea(),
      position: cfg.position,
      expanded: shouldExpand,
      topSafeOffset: cfg.topSafeOffset,
    });
    // On Windows, Electron ignores width/height changes in setBounds when resizable is false.
    widgetWin.setResizable(true);
    widgetWin.setBounds(bounds, false);
    widgetWin.setResizable(false);
    widgetWin.setAlwaysOnTop(true, 'screen-saver');
    if (shouldExpand && !widgetWin.isVisible()) {
      widgetWin.showInactive();
    }
  }

  function broadcastState() {
    if (!widgetWin || widgetWin.isDestroyed()) return;
    const cfg = currentWidgetConfig();
    widgetWin.webContents.send('widget:state-updated', {
      config: cfg,
      isAdmin: currentIsAdmin(),
      showAll: effectiveShowAll(cfg),
      expanded: Boolean(expanded || !cfg.autoHide || cfg.pinned),
    });
  }

  function stopCursorMonitor() {
    if (cursorTimer) {
      clearInterval(cursorTimer);
      cursorTimer = null;
    }
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      leaveTimer = null;
    }
  }

  function startCursorMonitor() {
    stopCursorMonitor();
    const cfg = currentWidgetConfig();
    if (!cfg.enabled || !cfg.autoHide || cfg.pinned) return;

    cursorTimer = setInterval(() => {
      if (!widgetWin || widgetWin.isDestroyed() || !widgetWin.isVisible()) return;
      const latest = currentWidgetConfig();
      if (!latest.enabled || !latest.autoHide || latest.pinned) return;

      let point;
      try {
        point = screen.getCursorScreenPoint();
      } catch {
        return;
      }
      const wa = primaryWorkArea();
      const isLeft = latest.position === 'top-left' || latest.position === 'left-center';
      const nearEdge = isLeft
        ? point.x <= wa.x + EDGE_TRIGGER_PX
        : point.x >= wa.x + wa.width - EDGE_TRIGGER_PX;

      const winBounds = widgetWin.getBounds();
      const insideWindow =
        point.x >= winBounds.x - 10 &&
        point.x <= winBounds.x + winBounds.width + 10 &&
        point.y >= winBounds.y - 10 &&
        point.y <= winBounds.y + winBounds.height + 10;

      if (!expanded && nearEdge && point.y >= winBounds.y - VERTICAL_TRIGGER_PAD_PX && point.y <= winBounds.y + winBounds.height + VERTICAL_TRIGGER_PAD_PX) {
        if (leaveTimer) {
          clearTimeout(leaveTimer);
          leaveTimer = null;
        }
        expanded = true;
        applyBounds();
        broadcastState();
      } else if (expanded && !insideWindow && !nearEdge) {
        if (!leaveTimer) {
          leaveTimer = setTimeout(() => {
            leaveTimer = null;
            const cfgCheck = currentWidgetConfig();
            if (cfgCheck.autoHide && !cfgCheck.pinned) {
              expanded = false;
              applyBounds();
              broadcastState();
            }
          }, HIDE_GRACE_MS);
        }
      } else if (leaveTimer) {
        clearTimeout(leaveTimer);
        leaveTimer = null;
      }
    }, CURSOR_POLL_MS);
  }

  function ensureWindow() {
    if (widgetWin && !widgetWin.isDestroyed()) return widgetWin;
    const cfg = currentWidgetConfig();
    const shouldExpand = Boolean(!cfg.autoHide || cfg.pinned || expanded);
    const bounds = computeWidgetBounds({
      workArea: primaryWorkArea(),
      position: cfg.position,
      expanded: shouldExpand,
      topSafeOffset: cfg.topSafeOffset,
    });

    widgetWin = new BrowserWindow({
      ...bounds,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      minWidth: 10,
      minHeight: 120,
      useContentSize: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      focusable: true,
      show: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'preload-widget.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    widgetWin.setAlwaysOnTop(true, 'screen-saver');
    if (process.platform === 'win32' && typeof widgetWin.setBackgroundMaterial === 'function') {
      try {
        widgetWin.setBackgroundMaterial('acrylic');
      } catch {
        // Fallback to CSS backdrop-filter blur on older Windows builds
      }
    }

    widgetWin.loadFile(path.join(__dirname, 'renderer', 'designer-widget.html'));
    widgetWin.once('ready-to-show', () => {
      if (currentWidgetConfig().enabled && widgetWin && !widgetWin.isDestroyed()) {
        widgetWin.showInactive();
        broadcastState();
      }
    });
    widgetWin.on('closed', () => {
      widgetWin = null;
      stopCursorMonitor();
    });
    return widgetWin;
  }

  function show({ expand = true } = {}) {
    expanded = expand;
    const win = ensureWindow();
    applyBounds();
    if (!win.isVisible()) win.showInactive();
    broadcastState();
    startCursorMonitor();
  }

  function hide() {
    stopCursorMonitor();
    expanded = false;
    if (widgetWin && !widgetWin.isDestroyed()) {
      widgetWin.hide();
    }
  }

  async function toggle() {
    const cfg = currentWidgetConfig();
    const nextEnabled = !cfg.enabled;
    const saved = await saveWidgetConfig({ enabled: nextEnabled });
    if (nextEnabled) {
      show({ expand: true });
    } else {
      hide();
    }
    return saved;
  }

  async function updateConfig(partial) {
    const saved = await saveWidgetConfig(partial);
    const cfg = normalizeWidgetConfig(saved);
    if (!cfg.enabled) {
      hide();
    } else {
      if (cfg.pinned || !cfg.autoHide) expanded = true;
      ensureWindow();
      applyBounds();
      broadcastState();
      startCursorMonitor();
    }
    return cfg;
  }

  async function setExpanded(nextExpanded) {
    expanded = Boolean(nextExpanded);
    applyBounds();
    broadcastState();
    return { expanded };
  }

  async function listJobs() {
    const supabase = typeof getSupabaseClient === 'function' ? getSupabaseClient() : null;
    const organizationId = typeof getOrganizationId === 'function' ? getOrganizationId() : '';
    const cfg = currentWidgetConfig();
    if (!supabase || !organizationId) {
      return { ok: false, error: 'Control no está conectado a Supabase.', jobs: [] };
    }

    try {
      const { data: steps, error: stepError } = await supabase
        .from('production_steps')
        .select('id,job_id,status,area_code,assigned_to_name,updated_at,completed_at')
        .eq('organization_id', organizationId)
        .eq('area_code', 'design')
        .order('updated_at', { ascending: false })
        .limit(80);
      if (stepError) throw stepError;

      const stepRows = Array.isArray(steps) ? steps : [];
      const jobIds = [...new Set(stepRows.map((s) => s.job_id).filter(Boolean))];
      if (!jobIds.length) return { ok: true, jobs: [] };

      const { data: jobs, error: jobError } = await supabase
        .from('production_jobs')
        .select('id,job_code,title,customer_name,advisor_name,specifications,due_at,status')
        .in('id', jobIds)
        .limit(80);
      if (jobError) throw jobError;

      const jobMap = new Map((Array.isArray(jobs) ? jobs : []).map((j) => [j.id, j]));
      const merged = stepRows.map((step) => {
        const job = jobMap.get(step.job_id) || {};
        const specs = job.specifications && typeof job.specifications === 'object' ? job.specifications : {};
        return {
          stepId: step.id,
          jobId: step.job_id,
          code: job.job_code || '',
          title: job.title || 'Trabajo de diseño',
          batchName: specs.work_order_short_name || '',
          customer: job.customer_name || '',
          advisorName: job.advisor_name || specs.advisor_name || '',
          assignedDesigner: step.assigned_to_name || '',
          status: step.status || 'pending',
          completed: COMPLETED_STATUSES.has(String(step.status || '').toLowerCase()),
          dueAt: job.due_at || null,
          widthCm: specs.width_cm || null,
          heightCm: specs.height_cm || null,
          quantity: specs.quantity || null,
          materialCode: specs.material_code || '',
        };
      });

      const filtered = effectiveShowAll(cfg)
        ? merged
        : filterJobsForDesigner(merged, {
            activeDesigner: cfg.activeDesigner,
            groups: cfg.groups,
          });

      return { ok: true, jobs: filtered };
    } catch (err) {
      appendLog?.('warn', `Widget de diseño: error al listar trabajos: ${err.message}`);
      return { ok: false, error: err?.message || 'Error al cargar trabajos.', jobs: [] };
    }
  }

  async function completeJob({ jobId, stepId, undo = false }) {
    const supabase = typeof getSupabaseClient === 'function' ? getSupabaseClient() : null;
    if (!supabase || !stepId) return { ok: false, error: 'Paso de diseño inválido.' };
    try {
      const nextStatus = undo ? 'in_progress' : 'completed';
      const patch = {
        status: nextStatus,
        completed_at: undo ? null : new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase
        .from('production_steps')
        .update(patch)
        .eq('id', stepId);
      if (error) throw error;
      return { ok: true, jobId, stepId, status: nextStatus, completed: !undo };
    } catch (err) {
      return { ok: false, error: err?.message || 'No se pudo actualizar el estado.' };
    }
  }

  function copyTiffName(text) {
    const clean = String(text || '').trim();
    if (!clean) return { ok: false, error: 'Nombre vacío.' };
    clipboard.writeText(clean);
    return { ok: true, value: clean };
  }

  async function pasteClipboardImage({ jobId }) {
    const supabase = typeof getSupabaseClient === 'function' ? getSupabaseClient() : null;
    const organizationId = typeof getOrganizationId === 'function' ? getOrganizationId() : '';
    if (!supabase || !organizationId || !jobId) {
      return { ok: false, error: 'Selecciona un trabajo válido con conexión activa.' };
    }
    const img = clipboard.readImage();
    if (!img || img.isEmpty()) {
      return { ok: false, error: 'No hay ninguna imagen en el portapapeles. Copia una imagen y vuelve a intentar.' };
    }
    try {
      const pngBuffer = img.toPNG();
      const fileName = `widget-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.png`;
      const storagePath = `${organizationId}/${jobId}/${fileName}`;
      const { error: uploadError } = await supabase.storage
        .from('production-job-media')
        .upload(storagePath, pngBuffer, { contentType: 'image/png', upsert: false });
      if (uploadError) throw uploadError;

      const { error: rowError } = await supabase
        .from('production_job_media')
        .insert({
          organization_id: organizationId,
          job_id: jobId,
          storage_path: storagePath,
          file_name: fileName,
          mime_type: 'image/png',
          file_size: pngBuffer.length,
        });
      if (rowError) throw rowError;
      return { ok: true, fileName, storagePath };
    } catch (err) {
      return { ok: false, error: err?.message || 'No se pudo subir la imagen del portapapeles.' };
    }
  }

  function openJobSheet(jobId) {
    const id = encodeURIComponent(String(jobId || '').trim());
    const url = id ? `${SUITE_BASE_URL}/operaciones/diseno?job=${id}` : `${SUITE_BASE_URL}/operaciones/diseno`;
    if (typeof openExternal === 'function') openExternal(url);
    return { ok: true, url };
  }

  async function listReturnedArts() {
    if (typeof getArtQueueSnapshot !== 'function') return { ok: true, items: [] };
    try {
      const snap = await getArtQueueSnapshot();
      const cfg = currentWidgetConfig();
      const all = Array.isArray(snap?.items) ? snap.items : [];
      const rejected = all
        .filter((it) => it && it.status !== 'printed' && it.status !== 'archived' && it.tiffMeta?.review?.status === 'rejected')
        .map((it) => {
          const rev = it.tiffMeta?.review || {};
          return {
            id: it.id || '',
            fileKey: it.fileKey || '',
            fileName: it.fileName || '',
            jobTitle: it.jobTitle || it.fileName || 'Arte devuelto',
            reason: rev.reason || 'Revisar con taller',
            updatedBy: rev.updatedBy || 'Taller',
            updatedAt: rev.updatedAt || '',
            notes: Array.isArray(rev.notes) ? rev.notes.slice(-3) : [],
            materialCode: it.materialCode || '',
            widthCm: it.widthCm || null,
            heightCm: it.heightCm || null,
            printedFolder: it.printedFolder || '',
            advisorName: it.advisorName || '',
            assignedDesigner: it.designerName || '',
          };
        });
      const filtered = effectiveShowAll(cfg)
        ? rejected
        : filterJobsForDesigner(rejected, {
            activeDesigner: cfg.activeDesigner,
            groups: cfg.groups,
          });
      return { ok: true, items: filtered };
    } catch (err) {
      return { ok: false, error: err?.message || 'Error al cargar artes devueltos.', items: [] };
    }
  }

  async function markArtFixed({ id = '', fileKey = '' } = {}) {
    if (typeof updateArtReview !== 'function') return { ok: false, error: 'Función no disponible.' };
    try {
      const author = currentWidgetConfig().activeDesigner || 'Diseño';
      const clearRes = await updateArtReview({
        id,
        fileKey,
        action: 'status',
        status: 'none',
        author,
      });
      if (!clearRes?.ok) return { ok: false, error: clearRes?.message || 'No se pudo actualizar.' };
      await updateArtReview({
        id,
        fileKey,
        action: 'add_note',
        noteText: '✓ Corregido desde Widget de Diseño',
        author,
      });
      notifyReturnedArtsChanged();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'Error marcando como corregido.' };
    }
  }

  function openArtLocation(payload = {}) {
    if (typeof openArtFile !== 'function') return { ok: false, error: 'No disponible.' };
    return openArtFile(payload);
  }

  function focusArtQueue() {
    if (typeof focusMainArtQueue === 'function') return focusMainArtQueue();
    return { ok: false };
  }

  function notifyReturnedArtsChanged() {
    if (widgetWin && !widgetWin.isDestroyed()) {
      widgetWin.webContents.send('widget:returned-arts-updated', { at: Date.now() });
    }
  }

  function init() {
    if (currentWidgetConfig().enabled) {
      show({ expand: false });
    }
  }

  function destroy() {
    stopCursorMonitor();
    if (widgetWin && !widgetWin.isDestroyed()) {
      widgetWin.destroy();
      widgetWin = null;
    }
  }

  return {
    init,
    show,
    hide,
    toggle,
    updateConfig,
    setExpanded,
    getState: () => {
      const cfg = currentWidgetConfig();
      return { config: cfg, isAdmin: currentIsAdmin(), showAll: effectiveShowAll(cfg), expanded };
    },
    listJobs,
    completeJob,
    copyTiffName,
    pasteClipboardImage,
    openJobSheet,
    listReturnedArts,
    markArtFixed,
    openArtLocation,
    focusArtQueue,
    notifyReturnedArtsChanged,
    destroy,
  };
}

module.exports = { createDesignerWidgetController };
