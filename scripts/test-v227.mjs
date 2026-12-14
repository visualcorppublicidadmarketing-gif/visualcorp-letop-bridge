import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(import.meta.dirname, '..');

const { MODULE_CATALOG, resolveActiveModules } = require('../src/module-registry.js');
const hardwareAudit = require('../src/hardware-audit.js');
const { isPrinterStationRole } = require('../src/team-directory.js');

async function main() {
  // 1. Modular registry defaults (non-printer PCs do NOT load RIP control)
  assert.ok(Array.isArray(MODULE_CATALOG) && MODULE_CATALOG.length >= 5, 'MODULE_CATALOG debe listar todos los módulos');
  const generalModules = resolveActiveModules({ pcUsageRole: 'general' });
  assert.equal(generalModules.core, true, 'core siempre activo');
  assert.equal(generalModules.art_queue, true, 'art_queue activo por defecto');
  assert.equal(generalModules.rip_control, false, 'rip_control apagado por defecto en PC general');
  assert.equal(generalModules.lan_server, false, 'lan_server apagado por defecto');
  assert.equal(generalModules.suite_embed, false, 'suite_embed lazy por defecto');

  // Explicit RIP role or toggle activates rip_control
  assert.equal(resolveActiveModules({ pcUsageRole: 'impresion_rip' }).rip_control, true);
  assert.equal(resolveActiveModules({ pcUsageRole: 'general', ripModuleEnabled: true }).rip_control, true);
  assert.equal(resolveActiveModules({ pcUsageRole: 'general', artQueueEnabled: false }).art_queue, false);
  assert.equal(resolveActiveModules({ pcUsageRole: 'general', lanServerEnabled: true }).lan_server, false);
  assert.equal(resolveActiveModules({ pcUsageRole: 'impresion_rip', lanServerEnabled: true }).lan_server, true);

  // 2. Role sanitization & team printer station detection
  assert.equal(hardwareAudit.sanitizeUsageRole(''), 'general');
  assert.equal(hardwareAudit.sanitizeUsageRole('invalido'), 'general');
  assert.equal(isPrinterStationRole('impresion_rip'), true);
  assert.equal(isPrinterStationRole('diseno'), false);
  assert.equal(isPrinterStationRole('ventas'), false);
  assert.equal(isPrinterStationRole('general'), false);

  // 3. package.json admin elevation & version (>= 2.27.0)
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.match(pkg.version, /^2\.(2[7-9]|[3-9]\d)\.\d+$/, 'package.json debe ser v2.27.0 o superior');
  assert.equal(
    pkg.build?.win?.requestedExecutionLevel,
    'requireAdministrator',
    'Windows build debe solicitar elevación requireAdministrator por defecto'
  );

  // 4. main.js contracts: Realtime sync, elevated autostart, parallel SMB 445 race, module runtime gating
  const mainSrc = fs.readFileSync(path.join(rootDir, 'src/main.js'), 'utf8');
  assert.match(mainSrc, /pcUsageRole:\s*'general'/, 'DEFAULT_CONFIG debe usar pcUsageRole general');
  assert.match(mainSrc, /ripModuleEnabled:\s*false/, 'DEFAULT_CONFIG debe iniciar con ripModuleEnabled false');
  assert.match(mainSrc, /artQueueRealtimeChannel/, 'main.js debe suscribirse en tiempo real a fleet_art_queue');
  assert.match(mainSrc, /refreshRemoteOnly\(/, 'Realtime debe llamar refreshRemoteOnly sin re-escanear SMB');
  assert.match(mainSrc, /VisualCorpControlAutoStart/, 'applyAutoLaunch debe registrar tarea programada elevada');
  assert.match(mainSrc, /\/RL['"]?,\s*['"]HIGHEST|\/RL HIGHEST/, 'Tarea programada debe ejecutarse con nivel HIGHEST');
  assert.match(mainSrc, /checkTcpPort\(lanHost,\s*445/, 'mountResolvedCloudShare debe probar LAN 445 en paralelo');
  assert.match(mainSrc, /checkTcpPort\(tailHost,\s*445/, 'mountResolvedCloudShare debe probar Tailscale 445 en paralelo');
  assert.match(mainSrc, /applyActiveModulesRuntime/, 'main.js debe activar/detener módulos dinámicamente');

  // 5. art-queue-worker.js contracts: sharp unlimited, local WebP persistence & zero re-generation
  const workerSrc = fs.readFileSync(path.join(rootDir, 'src/art-queue-worker.js'), 'utf8');
  assert.ok(
    (workerSrc.match(/unlimited:\s*true/g) || []).length >= 2,
    'Motores Sharp deben incluir unlimited: true para TIFF grandes >50 MB'
  );
  assert.match(workerSrc, /art-queue-snapshot\.json/, 'art-queue-worker debe persistir snapshot en disco');
  assert.match(workerSrc, /hydratePersistedSnapshot/, 'art-queue-worker debe hidratar vistas previas al reiniciar');
  assert.match(workerSrc, /persistSnapshotToDisk/, 'art-queue-worker debe guardar vistas previas y metadatos en disco');
  assert.match(workerSrc, /cacheRemoteThumbsLocally/, 'art-queue-worker debe cachear miniaturas WebP de otras PCs en disco');
  assert.match(workerSrc, /async function refreshRemoteOnly\(/, 'art-queue-worker debe exponer refreshRemoteOnly');
  assert.match(workerSrc, /if\s*\(\s*job\.thumb_path\s*\)/, 'Worker pool no debe regenerar miniaturas ya listas');

  // 6. Renderer modular UI contracts
  const htmlSrc = fs.readFileSync(path.join(rootDir, 'src/renderer/index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/renderer/app.js'), 'utf8');
  assert.match(htmlSrc, /id="aboutVersionLabel"[^>]*>v2\.(2[7-9]|[3-9]\d)\.\d+</, 'Acerca debe mostrar v2.27.0+');
  assert.match(htmlSrc, /id="saveModulesBtn"/, 'Ajustes debe incluir tarjeta de módulos activos');
  assert.ok((htmlSrc.match(/rip-only-ui/g) || []).length >= 5, 'Controles RIP deben tener clase rip-only-ui');
  assert.match(appSrc, /function isRipModuleActive\(/, 'app.js debe comprobar el módulo rip_control');
  assert.match(appSrc, /sidebarModulesSummary/, 'app.js debe actualizar resumen de módulos en barra lateral');

  console.log('OK v2.27.0 modular architecture, live WebP persistence, admin elevation & remote SMB checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
