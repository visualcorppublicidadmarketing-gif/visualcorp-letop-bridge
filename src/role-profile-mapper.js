const VALID_VIEW_MODES = ['admin', 'impresor', 'taller', 'inventario', 'disenador', 'marketing'];

const DEFAULT_PRIORITY = ['admin', 'impresor', 'disenador', 'inventario', 'marketing', 'taller'];

function normalizeToken(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function sanitizeAllowedViewModes(modes) {
  const seen = new Set();
  const list = [];
  if (Array.isArray(modes)) {
    for (const m of modes) {
      const clean = normalizeToken(m);
      if (VALID_VIEW_MODES.includes(clean) && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    }
  }
  return list;
}

function sanitizeGoogleProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const allowedViewModes = sanitizeAllowedViewModes(raw.allowedViewModes);
  if (!allowedViewModes.length) return null;
  const rawDefault = normalizeToken(raw.defaultViewMode);
  const defaultViewMode = allowedViewModes.includes(rawDefault) ? rawDefault : allowedViewModes[0];
  return {
    userEmail: String(raw.userEmail || raw.email || '').trim().slice(0, 120),
    roleSummary: String(raw.roleSummary || '').trim().slice(0, 120) || 'Equipo Visual Corp',
    defaultViewMode,
    allowedViewModes,
    resolvedAt: String(raw.resolvedAt || '').trim() || new Date().toISOString(),
  };
}

function mapAccessToControlProfile(accessPayload, email = '') {
  const payload = accessPayload && typeof accessPayload === 'object' ? accessPayload : {};
  const rawRoles = Array.isArray(payload.roles) ? payload.roles : [];
  const rawProfiles = Array.isArray(payload.profiles) ? payload.profiles : [];
  const perms = payload.permissions && typeof payload.permissions === 'object' ? payload.permissions : {};

  const allowedSet = new Set();
  const labels = [];

  const allRoleEntries = [];
  for (const item of rawRoles) {
    if (typeof item === 'string') {
      allRoleEntries.push({ key: item, name: item, role: item });
    } else if (item && typeof item === 'object') {
      allRoleEntries.push({
        key: String(item.key || item.profile_key || ''),
        name: String(item.name || ''),
        role: String(item.role || ''),
      });
    }
  }
  for (const item of rawProfiles) {
    if (item && typeof item === 'object' && item.name) {
      allRoleEntries.push({
        key: String(item.key || item.profile_key || ''),
        name: String(item.name || ''),
        role: String(item.role || ''),
      });
    }
  }

  let isAdmin = false;

  for (const entry of allRoleEntries) {
    const key = normalizeToken(entry.key);
    const name = normalizeToken(entry.name);
    const role = normalizeToken(entry.role);
    const combined = `${key} ${name} ${role}`.trim();
    const labelText = String(entry.name || entry.key || entry.role || '').trim();
    if (labelText && !labels.includes(labelText)) {
      labels.push(labelText);
    }

    if (
      ['owner', 'admin', 'manager', 'gerencia', 'dueno', 'administrador', 'supervisor'].includes(role) ||
      ['owner', 'admin', 'manager', 'gerencia', 'administrador', 'supervisor'].includes(key) ||
      /admin|gerencia|supervis|duen/.test(name)
    ) {
      isAdmin = true;
      continue;
    }

    const isDesignerEntry = /disen|design|arte|grafico/.test(`${key} ${name}`);
    const isInventoryEntry = /invent|warehouse|bodega|compras/.test(combined);
    const isMarketingEntry = /market|website_admin|redes|video|contenido/.test(combined);
    const isPrinterEntry = /impres|printer|plot|letop/.test(`${key} ${name}`);

    if (isDesignerEntry) {
      allowedSet.add('disenador');
      allowedSet.add('taller');
    }
    if (isPrinterEntry || (role === 'production' && !isDesignerEntry && !isInventoryEntry && !isMarketingEntry)) {
      allowedSet.add('impresor');
      allowedSet.add('taller');
    }
    if (isInventoryEntry) {
      allowedSet.add('inventario');
    }
    if (isMarketingEntry) {
      allowedSet.add('marketing');
    }
  }

  if (perms.printer_remote?.manage === true || perms.team?.edit === true) {
    isAdmin = true;
  }

  if (isAdmin) {
    for (const mode of VALID_VIEW_MODES) {
      allowedSet.add(mode);
    }
  } else {
    if (perms.printer_remote?.control === true || perms.printer_remote?.edit === true) {
      allowedSet.add('impresor');
      allowedSet.add('taller');
    } else if (perms.printer_remote?.view === true) {
      allowedSet.add('taller');
    }
    if (perms.inventory?.view === true || perms.inventory?.edit === true) {
      allowedSet.add('inventario');
    }
    if (perms.marketing?.view === true || perms.marketing?.edit === true) {
      allowedSet.add('marketing');
    }
    if (perms.workshop?.view === true || perms.workshop?.edit === true) {
      allowedSet.add('taller');
    }
  }

  if (allowedSet.size === 0) {
    allowedSet.add('taller');
  }

  const allowedViewModes = VALID_VIEW_MODES.filter((m) => allowedSet.has(m));
  const defaultViewMode = DEFAULT_PRIORITY.find((m) => allowedSet.has(m)) || allowedViewModes[0] || 'taller';

  const cleanEmail = String(email || '').trim().slice(0, 120);
  const roleSummary = labels.join(' · ') || (isAdmin ? 'Admin' : 'Equipo Visual Corp');

  return {
    defaultViewMode,
    allowedViewModes,
    roleSummary: roleSummary.slice(0, 120),
    userEmail: cleanEmail,
    resolvedAt: new Date().toISOString(),
  };
}

module.exports = {
  VALID_VIEW_MODES,
  normalizeViewModeToken: normalizeToken,
  sanitizeAllowedViewModes,
  sanitizeGoogleProfile,
  mapAccessToControlProfile,
};
