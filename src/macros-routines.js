const path = require('path');
const crypto = require('crypto');

const VALID_BUTTON_KEYS = new Set(['play', 'pause_resume', 'cancel']);
const VALID_TILE_ICONS = new Set([
  'sparkles', 'droplets', 'play', 'pause', 'folder', 'wrench', 'zap',
  'camera', 'sun', 'moon', 'printer', 'scissors', 'check', 'shield',
]);
const VALID_TILE_COLORS = new Set(['cyan', 'violet', 'emerald', 'amber', 'rose', 'blue']);
const VALID_MACRO_TYPES = new Set(['click', 'hotkey', 'open_folder', 'system_action']);
const VALID_SYSTEM_ACTIONS = new Set(['safe_cleanup', 'pause_and_capture', 'hardware_audit']);
const VALID_STEP_TYPES = new Set([
  'action', 'main', 'macro', 'hotkey', 'wait', 'launch_app',
  'capture_screenshot', 'safe_cleanup', 'register_cleaning', 'focus_app',
]);
const STEP_TYPES_WITHOUT_TARGET = new Set([
  'wait', 'launch_app', 'capture_screenshot', 'safe_cleanup', 'register_cleaning', 'focus_app',
]);
const VALID_TRIGGER_TYPES = new Set(['action', 'macro', 'sequence']);

const ROUTINE_TEMPLATES = {
  inicio_turno: {
    label: 'Inicio de Turno',
    icon: 'sun',
    color: 'amber',
    pinned: true,
    steps: [
      { type: 'focus_app', target: '', delayMs: 400 },
      { type: 'register_cleaning', target: '', delayMs: 400 },
      { type: 'capture_screenshot', target: '', delayMs: 0 },
    ],
  },
  pausar_y_revisar: {
    label: 'Pausar y Revisar',
    icon: 'camera',
    color: 'cyan',
    pinned: true,
    steps: [
      { type: 'action', target: 'pause_resume', delayMs: 350 },
      { type: 'capture_screenshot', target: '', delayMs: 0 },
    ],
  },
  fin_turno_seguro: {
    label: 'Fin de Turno Seguro',
    icon: 'moon',
    color: 'violet',
    pinned: true,
    steps: [
      { type: 'register_cleaning', target: '', delayMs: 400 },
      { type: 'safe_cleanup', target: '', delayMs: 400 },
      { type: 'capture_screenshot', target: '', delayMs: 0 },
    ],
  },
};

function sanitizePoint(rawPoint) {
  if (!rawPoint || typeof rawPoint !== 'object') {
    return null;
  }
  const relX = Number(rawPoint.relX);
  const relY = Number(rawPoint.relY);
  if (!Number.isFinite(relX) || !Number.isFinite(relY)) {
    return null;
  }
  const clientWidth = Number.isFinite(Number(rawPoint.clientWidth))
    ? Number(rawPoint.clientWidth)
    : Number.isFinite(Number(rawPoint.width))
      ? Number(rawPoint.width)
      : null;
  const clientHeight = Number.isFinite(Number(rawPoint.clientHeight))
    ? Number(rawPoint.clientHeight)
    : Number.isFinite(Number(rawPoint.height))
      ? Number(rawPoint.height)
      : null;

  return {
    relX: Number(relX.toFixed(6)),
    relY: Number(relY.toFixed(6)),
    offsetX: Number.isFinite(Number(rawPoint.offsetX)) ? Math.round(Number(rawPoint.offsetX)) : null,
    offsetY: Number.isFinite(Number(rawPoint.offsetY)) ? Math.round(Number(rawPoint.offsetY)) : null,
    clientWidth,
    clientHeight,
    width: clientWidth,
    height: clientHeight,
    anchor: rawPoint.anchor === 'relative' ? 'relative' : 'offset',
    title: rawPoint.title ? String(rawPoint.title) : null,
    childClassName: rawPoint.childClassName ? String(rawPoint.childClassName) : null,
    childText: rawPoint.childText ? String(rawPoint.childText) : null,
    capturedAt: rawPoint.capturedAt ? String(rawPoint.capturedAt) : null,
  };
}

function normalizeSafeFolderPath(rawPath) {
  const cleaned = String(rawPath || '').trim().slice(0, 260);
  if (!cleaned) return '';
  if (/(^|[\\/])\.\.([\\/]|$)/.test(cleaned)) {
    return '';
  }
  const normalized = path.normalize(cleaned);
  if (/(^|[\\/])\.\.([\\/]|$)/.test(normalized)) {
    return '';
  }
  return normalized;
}

function sanitizeCustomMacro(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const id = String(raw.id || '').trim() || `mac-${crypto.randomBytes(4).toString('hex')}`;
  const label = String(raw.label || '').trim().slice(0, 40);
  if (!label) {
    return null;
  }
  const rawType = String(raw.type || '').trim().toLowerCase();
  const type = VALID_MACRO_TYPES.has(rawType) ? rawType : 'click';
  const rawIcon = String(raw.icon || '').trim().toLowerCase();
  const icon = VALID_TILE_ICONS.has(rawIcon) ? rawIcon : 'zap';
  const rawColor = String(raw.color || '').trim().toLowerCase();
  const color = VALID_TILE_COLORS.has(rawColor) ? rawColor : 'cyan';
  const pinned = raw.pinned === undefined ? true : Boolean(raw.pinned);
  const rawSystemAction = String(raw.systemAction || '').trim().toLowerCase();
  const systemAction = type === 'system_action' && VALID_SYSTEM_ACTIONS.has(rawSystemAction) ? rawSystemAction : '';

  return {
    id,
    label,
    type,
    icon,
    color,
    pinned,
    hotkey: type === 'hotkey' ? String(raw.hotkey || '').trim().slice(0, 40) : '',
    point: type === 'click' ? sanitizePoint(raw.point) : null,
    folderPath: type === 'open_folder' ? normalizeSafeFolderPath(raw.folderPath) : '',
    systemAction,
  };
}

function sanitizeSequenceStep(rawStep) {
  if (!rawStep || typeof rawStep !== 'object') {
    return null;
  }
  const type = String(rawStep.type || '').trim().toLowerCase();
  if (!VALID_STEP_TYPES.has(type)) {
    return null;
  }
  const target = String(rawStep.target || '').trim().slice(0, 80);
  const delayMsRaw = Number(rawStep.delayMs);
  const delayMs = Number.isFinite(delayMsRaw)
    ? Math.max(0, Math.min(60000, Math.round(delayMsRaw)))
    : type === 'wait'
      ? 1000
      : type === 'launch_app'
        ? 0
        : 350;
  if (!STEP_TYPES_WITHOUT_TARGET.has(type) && !target) {
    return null;
  }
  const waitMsRaw = Number(rawStep.waitMs);
  const waitMs = Number.isFinite(waitMsRaw)
    ? Math.max(1000, Math.min(60000, Math.round(waitMsRaw)))
    : 15000;
  return {
    type,
    target,
    delayMs,
    waitMs,
  };
}

function sanitizeMacroSequence(rawSeq) {
  if (!rawSeq || typeof rawSeq !== 'object') {
    return null;
  }
  const id = String(rawSeq.id || '').trim() || `seq-${crypto.randomBytes(4).toString('hex')}`;
  const label = String(rawSeq.label || '').trim().slice(0, 50);
  if (!label) {
    return null;
  }
  const rawSteps = Array.isArray(rawSeq.steps) ? rawSeq.steps : [];
  const steps = rawSteps.map(sanitizeSequenceStep).filter(Boolean).slice(0, 20);
  if (!steps.length) {
    return null;
  }
  const rawIcon = String(rawSeq.icon || '').trim().toLowerCase();
  const icon = VALID_TILE_ICONS.has(rawIcon) ? rawIcon : 'sparkles';
  const rawColor = String(rawSeq.color || '').trim().toLowerCase();
  const color = VALID_TILE_COLORS.has(rawColor) ? rawColor : 'violet';
  const pinned = rawSeq.pinned === undefined ? true : Boolean(rawSeq.pinned);
  return { id, label, icon, color, pinned, steps };
}

function getPublicMacrosSummary(profile) {
  return (profile?.customMacros || []).map((m) => {
    const type = VALID_MACRO_TYPES.has(m?.type) ? m.type : 'click';
    const ready =
      type === 'hotkey'
        ? Boolean(m?.hotkey)
        : type === 'open_folder'
          ? Boolean(m?.folderPath)
          : type === 'system_action'
            ? VALID_SYSTEM_ACTIONS.has(m?.systemAction)
            : Boolean(m?.point);
    return {
      id: m.id,
      label: m.label,
      type,
      icon: VALID_TILE_ICONS.has(m?.icon) ? m.icon : 'zap',
      color: VALID_TILE_COLORS.has(m?.color) ? m.color : 'cyan',
      pinned: m?.pinned === undefined ? true : Boolean(m.pinned),
      hotkey: m.hotkey || '',
      systemAction: m.systemAction || '',
      ready,
    };
  });
}

function getPublicSequencesSummary(profile) {
  return (profile?.macroSequences || []).map((seq) => ({
    id: seq.id,
    label: seq.label,
    icon: VALID_TILE_ICONS.has(seq?.icon) ? seq.icon : 'sparkles',
    color: VALID_TILE_COLORS.has(seq?.color) ? seq.color : 'violet',
    pinned: seq?.pinned === undefined ? true : Boolean(seq.pinned),
    programProfileId: profile?.id || '',
    stepsCount: Array.isArray(seq.steps) ? seq.steps.length : 0,
  }));
}

function buildRoutineTemplate(templateKey) {
  const key = String(templateKey || '').trim().toLowerCase();
  const tpl = ROUTINE_TEMPLATES[key];
  if (!tpl) return null;
  return sanitizeMacroSequence({
    ...tpl,
    steps: tpl.steps.map((s) => ({ ...s })),
  });
}

function applyRoutineTemplate(existingSequences = [], templateKey, existingMacros = []) {
  const created = buildRoutineTemplate(templateKey);
  if (!created) {
    return { ok: false, duplicate: false, sequence: null, sequences: existingSequences, message: `Plantilla de rutina desconocida: "${templateKey}".` };
  }
  const normalizedLabel = created.label.trim().toLowerCase();
  const duplicateSeq = (Array.isArray(existingSequences) ? existingSequences : []).find(
    (s) => String(s?.label || '').trim().toLowerCase() === normalizedLabel
  );
  const duplicateMacro = (Array.isArray(existingMacros) ? existingMacros : []).find(
    (m) => String(m?.label || '').trim().toLowerCase() === normalizedLabel
  );
  if (duplicateSeq || duplicateMacro) {
    return {
      ok: false,
      duplicate: true,
      sequence: duplicateSeq || null,
      sequences: existingSequences,
      message: `Ya existe una rutina o botón llamado "${created.label}".`,
    };
  }
  const nextSequences = [...(Array.isArray(existingSequences) ? existingSequences : []), created];
  return {
    ok: true,
    duplicate: false,
    sequence: created,
    sequences: nextSequences,
    message: `Rutina "${created.label}" agregada.`,
  };
}

module.exports = {
  VALID_BUTTON_KEYS,
  VALID_TILE_ICONS,
  VALID_TILE_COLORS,
  VALID_MACRO_TYPES,
  VALID_SYSTEM_ACTIONS,
  VALID_STEP_TYPES,
  STEP_TYPES_WITHOUT_TARGET,
  VALID_TRIGGER_TYPES,
  ROUTINE_TEMPLATES,
  sanitizePoint,
  normalizeSafeFolderPath,
  sanitizeCustomMacro,
  sanitizeSequenceStep,
  sanitizeMacroSequence,
  getPublicMacrosSummary,
  getPublicSequencesSummary,
  buildRoutineTemplate,
  applyRoutineTemplate,
};
