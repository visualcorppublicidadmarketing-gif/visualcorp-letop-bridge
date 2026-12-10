'use strict';

const { isPrinterStationRole } = require('./team-directory');

const MODULE_CATALOG = [
  {
    id: 'core',
    name: 'Núcleo Visual Corp',
    description: 'Identidad de PC, Órdenes de Trabajo, Red/Tailscale, Discos SMB y consola remota.',
    alwaysOn: true,
  },
  {
    id: 'art_queue',
    name: 'Cola de Artes (WebP compartido)',
    description: 'Miniaturas WebP ligeras en vivo, Worker Pool entre PCs e historial de 7 días.',
    alwaysOn: false,
  },
  {
    id: 'rip_control',
    name: 'Control de Impresora / RIP',
    description: 'Monitoreo Win32 de PrintExp/LETOP, macros, calibración, telemetría y Watchdog.',
    alwaysOn: false,
  },
  {
    id: 'lan_server',
    name: 'Respaldo Red Local (Android LAN)',
    description: 'Servidor HTTP local en puerto 47821 para comandos directos por Wi-Fi.',
    alwaysOn: false,
  },
  {
    id: 'suite_embed',
    name: 'POS y Suite Admin embebida',
    description: 'Carga perezosa bajo demanda; se descarga automáticamente de RAM al cerrar.',
    alwaysOn: false,
  },
];

function resolveActiveModules(config = {}) {
  const cfg = config && typeof config === 'object' ? config : {};
  const usageRole = String(cfg.pcUsageRole || '').trim();
  const hasExplicitRipFlag = typeof cfg.ripModuleEnabled === 'boolean';
  const ripControl = hasExplicitRipFlag
    ? Boolean(cfg.ripModuleEnabled)
    : isPrinterStationRole(usageRole);

  const artQueue = cfg.artQueueEnabled !== false;
  const lanServer = Boolean(cfg.lanServerEnabled) && ripControl;

  return {
    core: true,
    art_queue: artQueue,
    rip_control: ripControl,
    lan_server: lanServer,
    suite_embed: false,
  };
}

module.exports = {
  MODULE_CATALOG,
  resolveActiveModules,
};
