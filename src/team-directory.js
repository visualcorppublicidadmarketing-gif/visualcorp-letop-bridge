'use strict';

const VISUAL_CORP_TEAM = [
  {
    id: 'vicky',
    name: 'Vicky',
    roleTitle: 'Asesor 1 · Coordinadora de Taller',
    area: 'Asesoría Comercial / Taller',
    usageRole: 'ventas_atencion',
    isPrinterStation: false,
  },
  {
    id: 'jonathan',
    name: 'Jonathan',
    roleTitle: 'Diseñador 1',
    area: 'Diseño Gráfico',
    usageRole: 'diseno_grafico',
    isPrinterStation: false,
  },
  {
    id: 'karla',
    name: 'Karla',
    roleTitle: 'Asesor 2',
    area: 'Ventas y Atención al Cliente',
    usageRole: 'ventas_atencion',
    isPrinterStation: false,
  },
  {
    id: 'diana',
    name: 'Diana',
    roleTitle: 'Diseñador 2',
    area: 'Diseño Gráfico',
    usageRole: 'diseno_grafico',
    isPrinterStation: false,
  },
  {
    id: 'arianna',
    name: 'Arianna',
    roleTitle: 'Marketing',
    area: 'Marketing y Contenido',
    usageRole: 'diseno_3d_video',
    isPrinterStation: false,
  },
  {
    id: 'esteban',
    name: 'Esteban',
    roleTitle: 'Diseñador de Marketing y Admin',
    area: 'Marketing · Administración General',
    usageRole: 'diseno_3d_video',
    isPrinterStation: false,
  },
  {
    id: 'billy',
    name: 'Billy',
    roleTitle: 'Área de Impresión (2 PCs / 2 Impresoras)',
    area: 'Impresión Gran Formato',
    usageRole: 'impresion_rip',
    isPrinterStation: true,
  },
  {
    id: 'camila',
    name: 'Camila',
    roleTitle: 'Sublimación e Inventario',
    area: 'Sublimación e Inventario',
    usageRole: 'taller_produccion',
    isPrinterStation: false,
  },
  {
    id: 'jefferson',
    name: 'Jefferson',
    roleTitle: 'Área de Taller',
    area: 'Taller y Acabados',
    usageRole: 'taller_produccion',
    isPrinterStation: false,
  },
  {
    id: 'geovanny',
    name: 'Geovanny',
    roleTitle: 'Área de Taller',
    area: 'Taller y Acabados',
    usageRole: 'taller_produccion',
    isPrinterStation: false,
  },
  {
    id: 'omar',
    name: 'Omar',
    roleTitle: 'Área de Taller',
    area: 'Taller y Acabados',
    usageRole: 'taller_produccion',
    isPrinterStation: false,
  },
  {
    id: 'sandro',
    name: 'Sandro',
    roleTitle: 'Área de Taller',
    area: 'Taller y Acabados',
    usageRole: 'taller_produccion',
    isPrinterStation: false,
  },
];

function isPrinterStationRole(usageRole) {
  const key = String(usageRole || '').trim();
  return key === 'impresion_rip' || key === 'corte_cnc_laser';
}

function isLikelyNonPrinterStationName(name) {
  const clean = String(name || '').trim();
  if (!clean) return false;
  if (/(galaxy|impres|plotter|rip|dtf|mimaki|roland|epson|hp\b|uv\b)/i.test(clean)) {
    return false;
  }
  return /(asesor|venta|dise[ñn]|marketing|sublim|admin|gerenc|caja|recepc|karla|vicky|jonathan|diana|camila|arianna|esteban)/i.test(clean);
}

function findTeamMemberByName(name) {
  const target = String(name || '').trim().toLowerCase();
  if (!target) return null;
  return VISUAL_CORP_TEAM.find(
    (m) => m.name.toLowerCase() === target || m.id === target
  ) || null;
}

module.exports = {
  VISUAL_CORP_TEAM,
  isPrinterStationRole,
  isLikelyNonPrinterStationName,
  findTeamMemberByName,
};
