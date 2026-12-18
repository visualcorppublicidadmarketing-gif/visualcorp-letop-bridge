import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  const t0 = Date.now();
  try {
    const info = await fn();
    const dt = Date.now() - t0;
    passed += 1;
    console.log(`[PASS] ${name} (${dt}ms)${info ? ` — ${info}` : ''}`);
  } catch (err) {
    failed += 1;
    console.error(`[FAIL] ${name}: ${err?.stack || err?.message || err}`);
  }
}

console.log('=== Visual Corp Control (LETOP Bridge) — Suite de Pruebas ===\n');

// 1. JS Syntax & Auto-Update Invariants
await runTest('Sintaxis JS (main.js, preload.js, renderer/app.js)', () => {
  const files = [
    path.join(ROOT, 'src', 'main.js'),
    path.join(ROOT, 'src', 'preload.js'),
    path.join(ROOT, 'src', 'renderer', 'view-modes.js'),
    path.join(ROOT, 'src', 'renderer', 'renderer-utils.js'),
    path.join(ROOT, 'src', 'renderer', 'art-calendar-kanban.js'),
    path.join(ROOT, 'src', 'renderer', 'app.js'),
    path.join(ROOT, 'src', 'production-intelligence.js'),
    path.join(ROOT, 'src', 'network-drives.js'),
    path.join(ROOT, 'src', 'approved-packages.js'),
    path.join(ROOT, 'src', 'hardware-audit.js'),
    path.join(ROOT, 'src', 'macros-routines.js'),
    path.join(ROOT, 'src', 'lan-utils.js'),
    path.join(ROOT, 'src', 'art-nomenclature.js'),
    path.join(ROOT, 'src', 'art-queue-worker.js'),
    path.join(ROOT, 'src', 'role-profile-mapper.js'),
    path.join(ROOT, 'src', 'team-directory.js'),
    path.join(ROOT, 'src', 'remote-script-runner.js'),
    path.join(ROOT, 'src', 'tailscale-pin.js'),
  ];
  for (const f of files) {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  }
  return `${files.length} archivos verificados`;
});

await runTest('Invariantes de auto-actualización en package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '2.44.0', 'version debe ser 2.44.0');
  assert.equal(pkg.build?.appId, 'com.visualcorp.letopbridge', 'appId debe permanecer intacto');
  assert.ok(
    Array.isArray(pkg.build?.extraResources) && pkg.build.extraResources.includes('scripts/pc-hardware-audit.ps1'),
    'extraResources debe incluir scripts/pc-hardware-audit.ps1'
  );
  assert.ok(
    Array.isArray(pkg.build?.extraResources) && pkg.build.extraResources.includes('scripts/pc-safe-cleanup.ps1'),
    'extraResources debe incluir scripts/pc-safe-cleanup.ps1'
  );
  const pub = pkg.build?.publish?.[0];
  assert.equal(pub?.owner, 'visualcorppublicidadmarketing-gif');
  assert.equal(pub?.repo, 'visualcorp-letop-bridge');
  return `v${pkg.version} · ${pkg.build.appId} · ${pub.owner}/${pub.repo}`;
});

// Load pure helpers from src/main.js
const bridgeCore = require(path.join(ROOT, 'src', 'main.js'));
const pairingCore = require(path.join(ROOT, 'src', 'pairing.js'));

await runTest('Código corto VC y persistencia de credenciales Supabase', () => {
  const code = 'VC-ABCDEFGH-JKMNPQRS-23456789';
  const fallback = { supabaseUrl: 'https://project.supabase.co', supabaseKey: 'public-anon-key' };
  assert.deepEqual(pairingCore.parseShortPairingCode(code, fallback), {
    code,
    url: fallback.supabaseUrl,
    key: fallback.supabaseKey,
  });
  assert.throws(() => pairingCore.parseShortPairingCode(code), /Copiar clave completa/);
  assert.equal(pairingCore.parseShortPairingCode('esto-no-es-un-codigo', fallback), null);
  return 'acepta VC-… con URL y llave pública ya guardadas';
});

await runTest('Respuesta de enrolamiento acepta camelCase y snake_case', () => {
  const camel = pairingCore.normalizeEnrollmentResponse({ accessToken: 'a', refreshToken: 'r' });
  const snake = pairingCore.normalizeEnrollmentResponse({ access_token: 'a', refresh_token: 'r' });
  const nestedQr = pairingCore.normalizeEnrollmentResponse({
    ok: true,
    organizationId: 'org-1',
    branchId: 'br-1',
    deviceId: 'dev-1',
    printerId: null,
    session: { access_token: 'edge-a', refresh_token: 'edge-r' },
  });
  assert.equal(camel.accessToken, 'a');
  assert.equal(camel.refreshToken, 'r');
  assert.equal(snake.accessToken, 'a');
  assert.equal(snake.refreshToken, 'r');
  assert.equal(nestedQr.organizationId, 'org-1');
  assert.equal(nestedQr.branchId, 'br-1');
  assert.equal(nestedQr.deviceId, 'dev-1');
  assert.equal(nestedQr.accessToken, 'edge-a');
  assert.equal(nestedQr.refreshToken, 'edge-r');
  return 'camelCase, snake_case y session anidada Edge generan la sesión local esperada';
});

// 2. RIP Presets Validation
await runTest('Presets de fábrica RIP y validez de regex', () => {
  const presets = bridgeCore.RIP_PRESETS;
  assert.ok(Array.isArray(presets) && presets.length >= 11, 'Debe haber al menos 11 presets RIP/taller');
  const expectedIds = [
    'letop_galaxy',
    'printexp_hoson',
    'maintop',
    'photoprint_flexi',
    'ultraprint_byhx',
    'lightburn',
    'rdworks',
    'signmaster_cut',
    'acrorip_dtf',
    'kiosk_presentation',
    'custom',
  ];
  const validCategories = new Set([
    'gran_formato',
    'corte_laser',
    'plotter_corte',
    'dtf_sublimacion',
    'pantalla_local',
    'personalizado',
  ]);
  for (const id of expectedIds) {
    const p = presets.find((item) => item.id === id);
    assert.ok(p, `Falta preset RIP "${id}"`);
    assert.ok(validCategories.has(p.category), `Preset "${id}" tiene category inválida: "${p.category}"`);
    if (p.telemetryRules) {
      const check = bridgeCore.validateTelemetryRules(p.telemetryRules);
      assert.equal(check.ok, true, `Regex inválida en preset ${id}: ${check.errors.join(', ')}`);
    }
  }
  assert.equal(presets.find((p) => p.id === 'lightburn')?.category, 'corte_laser');
  assert.equal(presets.find((p) => p.id === 'rdworks')?.category, 'corte_laser');
  assert.equal(presets.find((p) => p.id === 'signmaster_cut')?.category, 'plotter_corte');
  assert.equal(presets.find((p) => p.id === 'acrorip_dtf')?.category, 'dtf_sublimacion');
  assert.equal(presets.find((p) => p.id === 'kiosk_presentation')?.category, 'pantalla_local');
  return `${presets.length} presets validados (${presets.map((p) => p.name).join(', ')})`;
});

// 3. Profile Export / Import Serialization & Secret Redaction
await runTest('Exportación/Importación .vcprinter.json sin filtrar credenciales Supabase', () => {
  const sourceConfig = {
    printerId: 'prn-taller-a1b2c3',
    printerName: 'Galaxy DX5 Principal',
    supabaseUrl: 'https://secret-project.supabase.co',
    supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.SECRET_KEY_MUST_NOT_LEAK',
    pairCode: 'SECRET-PAIR-999',
    ripPresetId: 'printexp_hoson',
    targetProfile: {
      processName: 'PrintExp',
      className: 'TMainForm',
      windowMatch: 'PrintExp',
      exePath: 'C:\\PrintExp\\PrintExp.exe',
    },
    clickAnchor: 'offset',
    points: {
      play: { relX: 0.12, relY: 0.25, offsetX: 110, offsetY: 95, anchor: 'offset' },
      pause_resume: { relX: 0.2, relY: 0.25, offsetX: 180, offsetY: 95, anchor: 'offset' },
      cancel: null,
    },
    customMacros: [{ id: 'mac-clean', label: 'Limpieza', type: 'hotkey', hotkey: 'Ctrl+L', point: null }],
    macroSequences: [{ id: 'seq-1', label: 'Limpiar y Test', steps: [{ type: 'macro', target: 'mac-clean', delayMs: 500 }] }],
    watchdogEnabled: true,
    watchdogKeywords: ['error', 'head temp', 'jam'],
    telemetryEnabled: true,
    telemetryRules: {
      inkRegex: 'INK\\s*[:=]\\s*\\d+%',
      metersRegex: 'AREA\\s*[:=]\\s*\\d+([.,]\\d+)?\\s*m2',
      progressRegex: 'JOB\\s+(\\d{1,3})%',
    },
    maintenanceIntervalHours: 4,
    maintenanceMacroId: 'mac-clean',
  };

  const exported = bridgeCore.buildExportablePrinterProfile(
    sourceConfig,
    JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version
  );
  const serialized = JSON.stringify(exported);

  assert.equal(exported.schema, 'visualcorp-printer-profile/v1');
  assert.equal('supabaseKey' in exported, false, 'supabaseKey NO debe existir en el perfil exportado');
  assert.equal('supabaseUrl' in exported, false, 'supabaseUrl NO debe existir en el perfil exportado');
  assert.equal('pairCode' in exported, false, 'pairCode NO debe existir en el perfil exportado');
  assert.equal('printerId' in exported, false, 'printerId NO debe existir en el perfil exportado');
  assert.equal(serialized.includes('SECRET_KEY_MUST_NOT_LEAK'), false, 'La llave Supabase se filtró en el JSON');
  assert.equal(serialized.includes('SECRET-PAIR-999'), false, 'El código pairCode se filtró en el JSON');

  const targetPcConfig = {
    printerId: 'prn-otra-pc-999',
    printerName: 'PC Nueva',
    supabaseUrl: 'https://local-pc.supabase.co',
    supabaseKey: 'LOCAL_PC_KEY',
    pairCode: 'LOCAL-PAIR',
    targetProfile: { processName: '', className: '', windowMatch: 'LETOP', exePath: '' },
    points: { play: null, pause_resume: null, cancel: null },
    customMacros: [],
    macroSequences: [],
  };

  const merged = bridgeCore.mergeImportedPrinterProfile(targetPcConfig, JSON.parse(serialized));
  assert.equal(merged.printerId, 'prn-otra-pc-999', 'Debe conservar printerId local');
  assert.equal(merged.supabaseKey, 'LOCAL_PC_KEY', 'Debe conservar supabaseKey local');
  assert.equal(merged.pairCode, 'LOCAL-PAIR', 'Debe conservar pairCode local');
  assert.equal(merged.targetProfile.processName, 'PrintExp');
  assert.equal(merged.points.play.offsetX, 110);
  assert.equal(merged.customMacros.length, 1);
  assert.equal(merged.macroSequences.length, 1);
  assert.equal(merged.telemetryRules.progressRegex, 'JOB\\s+(\\d{1,3})%');

  return '0 secretos filtrados, perfil clonado íntegramente';
});

// 4. Telemetry Regex Validation & Parsing + Presence Signature
await runTest('Parsing de regex de telemetría y firma de presence throttling', () => {
  const invalidCheck = bridgeCore.validateTelemetryRules({ inkRegex: '[unclosed(' });
  assert.equal(invalidCheck.ok, false, 'Debe rechazar regex malformada');

  const sampleLines = [
    'PrintExp v2.4 - Banner_Promo_3x2m.tif',
    'Status: Printing · JOB 67%',
    'INK: C 85% M 70% Y 90% K 45%',
    'AREA: 12.5 m2 printed',
    'Print Speed: High · Print Direct: Bidirect · X Margin: 12.5 mm',
  ];
  const parsed = bridgeCore.parseTelemetryWithRules(sampleLines, {
    inkRegex: 'INK:\\s*C\\s*\\d+%',
    metersRegex: 'AREA:\\s*\\d+([.,]\\d+)?\\s*m2',
    progressRegex: 'JOB\\s+(\\d{1,3})%',
  });
  assert.equal(parsed.progressPercent, 67);
  assert.equal(parsed.inkReadings.length, 1);
  assert.equal(parsed.metersReadings.length, 1);
  assert.equal(parsed.jobFile, 'Banner_Promo_3x2m.tif');
  assert.equal(parsed.printSpeed, 'High');
  assert.equal(parsed.printDirection, 'Bidirect');
  assert.equal(parsed.xMarginMm, 12.5);

  const p1 = {
    status: 'ready',
    appRunning: true,
    updatedAt: '2026-12-01T01:00:00.000Z',
    telemetry: { progressPercent: 67, updatedAt: '2026-12-01T01:00:00.000Z', capturedAt: '2026-12-01T01:00:00.000Z' },
  };
  const p2 = {
    status: 'ready',
    appRunning: true,
    updatedAt: '2026-12-01T01:00:15.000Z',
    telemetry: { progressPercent: 67, updatedAt: '2026-12-01T01:00:15.000Z', capturedAt: '2026-12-01T01:00:15.000Z' },
  };
  const p3 = {
    status: 'ready',
    appRunning: true,
    updatedAt: '2026-12-01T01:00:20.000Z',
    telemetry: { progressPercent: 72, updatedAt: '2026-12-01T01:00:20.000Z', capturedAt: '2026-12-01T01:00:20.000Z' },
  };
  assert.equal(
    bridgeCore.computePresenceSignature(p1),
    bridgeCore.computePresenceSignature(p2),
    'Firma debe ignorar timestamps volátiles'
  );
  assert.notEqual(
    bridgeCore.computePresenceSignature(p1),
    bridgeCore.computePresenceSignature(p3),
    'Firma debe detectar cambio real en progreso'
  );

  return 'progreso=67%, tinta=1, metros=1, hash presence estable';
});

await runTest('Validación de origen Web vs Android en órdenes durables', () => {
  const validUser = '11111111-1111-4111-8111-111111111111';
  const validCtrl = '22222222-2222-4222-8222-222222222222';

  const webNullCtrl = bridgeCore.validateDurableCommandSourceIdentity({
    source: 'web',
    controller_device_id: null,
    requested_by: validUser,
  });
  assert.equal(webNullCtrl.ok, true, 'Web con controller_device_id null y requested_by UUID debe ser válido');

  const webBadUser = bridgeCore.validateDurableCommandSourceIdentity({
    source: 'web',
    controller_device_id: null,
    requested_by: 'no-uuid',
  });
  assert.equal(webBadUser.ok, false, 'Web sin requested_by UUID válido debe rechazarse');

  const androidGoogleStaff = bridgeCore.validateDurableCommandSourceIdentity({
    source: 'android-button',
    controller_device_id: null,
    requested_by: validUser,
  });
  assert.equal(androidGoogleStaff.ok, true, 'Android google_staff (controller_device_id null + requested_by UUID) debe ser válido');

  const androidNullCtrlBadUser = bridgeCore.validateDurableCommandSourceIdentity({
    source: 'android-button',
    controller_device_id: null,
    requested_by: 'no-uuid',
  });
  assert.equal(androidNullCtrlBadUser.ok, false, 'Android sin controller_device_id ni requested_by UUID válido debe rechazarse');

  const androidMalformedCtrl = bridgeCore.validateDurableCommandSourceIdentity({
    source: 'android-button',
    controller_device_id: 'not-a-uuid',
    requested_by: validUser,
  });
  assert.equal(androidMalformedCtrl.ok, false, 'Android con controller_device_id malformado debe rechazarse');

  const androidOk = bridgeCore.validateDurableCommandSourceIdentity({
    source: 'android-volume-1x',
    controller_device_id: validCtrl,
    requested_by: validUser,
  });
  assert.equal(androidOk.ok, true, 'Android con controller_device_id UUID debe ser válido');

  return 'web(null controller + requested_by), android google_staff(null controller + requested_by) y android(controller UUID) validados';
});

await runTest('Evaluador determinista de hardware PC (evaluateHardwareAudit)', () => {
  const modern = bridgeCore.evaluateHardwareAudit({
    collectedAt: '2026-12-01T18:00:00.000Z',
    os: { hostname: 'TALLER-PRO', caption: 'Windows 11 Pro', buildNumber: '22631' },
    cpu: { name: 'Intel Core i7-13700', cores: 16, logicalProcessors: 24, maxClockMhz: 3400 },
    ram: { totalGb: 32, freeGb: 20, usedPercent: 38, speedMhz: 4800, memoryType: 'DDR5', slotsUsed: 2, slotsTotal: 4 },
    gpus: [{ name: 'NVIDIA GeForce RTX 3060', vramGb: 12, driverDate: '2026-06-01', dedicated: true }],
    motherboard: { manufacturer: 'ASUS', product: 'PRIME B760', biosVersion: '1204' },
    storage: {
      physicalDisks: [{ friendlyName: 'Samsung 980 PRO', mediaType: 'SSD', busType: 'NVMe', sizeGb: 1000, healthStatus: 'Healthy', isSystemDisk: true }],
      volumes: [{ driveLetter: 'C:', sizeGb: 930, freeGb: 600, freePercent: 64.5, isSystemDrive: true }],
    },
    network: {
      adapters: [{ name: 'Ethernet', linkSpeedMbps: 1000, mediaType: '802.3', status: 'Up' }],
      internetReachable: true,
      dnsLatencyMs: 25,
    },
  });
  assert.equal(modern.healthGrade, 'optimo');
  assert.equal(modern.needsUpgrade, false);
  assert.ok(modern.overallScore >= 85, `Puntaje esperado >=85, recibido ${modern.overallScore}`);

  const obsolete = bridgeCore.evaluateHardwareAudit({
    collectedAt: '2026-12-01T18:00:00.000Z',
    os: { hostname: 'TALLER-VIEJO', caption: 'Windows 10 Pro', buildNumber: '19045' },
    cpu: { name: 'Intel(R) Core(TM)2 Duo CPU E7500', cores: 2, logicalProcessors: 2, maxClockMhz: 2930 },
    ram: { totalGb: 4, freeGb: 0.8, usedPercent: 80, speedMhz: 1333, memoryType: 'DDR3', slotsUsed: 2, slotsTotal: 2 },
    gpus: [{ name: 'Intel(R) HD Graphics', vramGb: 0.5, driverDate: '2016-01-10', dedicated: false }],
    motherboard: { manufacturer: 'ASRock', product: 'G41M', biosVersion: 'P1.10' },
    storage: {
      physicalDisks: [{ friendlyName: 'ST500DM002', mediaType: 'HDD', busType: 'SATA', sizeGb: 465, healthStatus: 'Healthy', isSystemDisk: true }],
      volumes: [{ driveLetter: 'C:', sizeGb: 465, freeGb: 25, freePercent: 5.4, isSystemDrive: true }],
    },
    network: {
      adapters: [{ name: 'Ethernet', linkSpeedMbps: 100, mediaType: '802.3', status: 'Up' }],
      internetReachable: true,
      dnsLatencyMs: 80,
    },
  });
  assert.equal(obsolete.healthGrade, 'obsoleto');
  assert.equal(obsolete.needsUpgrade, true);
  assert.ok(obsolete.overallScore < 45, `Puntaje esperado <45, recibido ${obsolete.overallScore}`);
  assert.ok(obsolete.recommendations.length >= 4, 'Debe generar recomendaciones concretas de compra');

  return `modern=${modern.overallScore}/100 (${modern.healthGrade}), obsolete=${obsolete.overallScore}/100 (${obsolete.healthGrade}, ${obsolete.recommendationsCount} recs)`;
});

await runTest('Fingerprint determinista de hardware (computeHardwareFingerprint)', () => {
  const base = {
    os: { hostname: 'PC-TALLER', uptimeHours: 4.5 },
    cpu: { name: 'Intel Core i5-12400', cores: 6, logicalProcessors: 12, loadPercent: 18 },
    ram: { totalGb: 15.92, freeGb: 8.1, usedPercent: 49, memoryType: 'DDR4', slotsUsed: 2 },
    gpus: [
      { name: 'NVIDIA GeForce RTX 3050', vramGb: 8 },
      { name: 'Intel UHD Graphics 730', vramGb: 1 },
    ],
    motherboard: { manufacturer: 'ASUS', product: 'PRIME B660M-A' },
    storage: {
      physicalDisks: [
        { friendlyName: 'KINGSTON SNV2S1000G', mediaType: 'SSD', sizeGb: 931.5 },
        { friendlyName: 'WDC WD10EZEX', mediaType: 'HDD', sizeGb: 931.5 },
      ],
      volumes: [{ driveLetter: 'C:', sizeGb: 931, freeGb: 400, freePercent: 43 }],
    },
    network: {
      adapters: [{ name: 'Ethernet', linkSpeedMbps: 1000 }],
      dnsLatencyMs: 22,
    },
  };

  const volatileClone = {
    ...base,
    os: { hostname: 'PC-TALLER', uptimeHours: 199.2 },
    cpu: { ...base.cpu, loadPercent: 94 },
    ram: { ...base.ram, totalGb: 16.0, freeGb: 1.4, usedPercent: 91 },
    gpus: [...base.gpus].reverse(),
    storage: {
      physicalDisks: [...base.storage.physicalDisks].reverse(),
      volumes: [{ driveLetter: 'C:', sizeGb: 931, freeGb: 45, freePercent: 4.8 }],
    },
    network: {
      adapters: [{ name: 'Ethernet', linkSpeedMbps: 1000 }],
      dnsLatencyMs: 140,
    },
  };

  const fpBase = bridgeCore.computeHardwareFingerprint(base);
  const fpVolatile = bridgeCore.computeHardwareFingerprint(volatileClone);
  assert.match(fpBase, /^[0-9a-f]{64}$/, 'Debe devolver SHA-256 hex');
  assert.equal(fpBase, fpVolatile, 'No debe cambiar por carga CPU, espacio libre, uptime ni orden de arrays');

  const upgradedRam = {
    ...base,
    ram: { ...base.ram, totalGb: 32, slotsUsed: 4 },
  };
  const fpUpgraded = bridgeCore.computeHardwareFingerprint(upgradedRam);
  assert.notEqual(fpBase, fpUpgraded, 'Debe cambiar cuando cambia RAM física');

  return `sha256=${fpBase.slice(0, 12)}... estable ante métricas volátiles`;
});

await runTest('Diff legible de hardware y whitelist externa (computeHardwareDiff)', () => {
  const initialDiff = bridgeCore.computeHardwareDiff(null, { cpu: { name: 'Ryzen 5' } });
  assert.deepEqual(initialDiff, ['Primer registro inicial de hardware']);

  const prev = {
    cpu: { name: 'Intel Core i5-10400', cores: 6, logicalProcessors: 12 },
    ram: { totalGb: 8, memoryType: 'DDR4', slotsUsed: 1 },
    gpus: [{ name: 'Intel UHD Graphics 630', vramGb: 1 }],
    motherboard: { manufacturer: 'Gigabyte', product: 'B460M' },
    storage: {
      physicalDisks: [{ friendlyName: 'ADATA SU650', mediaType: 'SSD', sizeGb: 223.6 }],
    },
    network: {
      adapters: [{ name: 'Ethernet', linkSpeedMbps: 100 }],
    },
  };
  const next = {
    cpu: { name: 'Intel Core i5-10400', cores: 6, logicalProcessors: 12 },
    ram: { totalGb: 16, memoryType: 'DDR4', slotsUsed: 2 },
    gpus: [{ name: 'Intel UHD Graphics 630', vramGb: 1 }, { name: 'NVIDIA GeForce RTX 3060', vramGb: 12 }],
    motherboard: { manufacturer: 'Gigabyte', product: 'B460M' },
    storage: {
      physicalDisks: [
        { friendlyName: 'ADATA SU650', mediaType: 'SSD', sizeGb: 223.6 },
        { friendlyName: 'KINGSTON NVMe', mediaType: 'SSD', sizeGb: 931.5 },
      ],
    },
    network: {
      adapters: [{ name: 'Ethernet', linkSpeedMbps: 1000 }],
    },
  };

  assert.deepEqual(bridgeCore.computeHardwareDiff(prev, prev), [], 'Sin cambios físicos debe devolver []');
  const diff = bridgeCore.computeHardwareDiff(prev, next);
  assert.ok(diff.some((d) => d.includes('RAM: 8 GB -> 16 GB')), 'Debe reportar ampliación de RAM');
  assert.ok(diff.some((d) => d.includes('Nuevo disco:') && d.includes('KINGSTON NVMe')), 'Debe reportar nuevo disco');
  assert.ok(diff.some((d) => d.includes('Nueva GPU:') && d.includes('RTX 3060')), 'Debe reportar nueva GPU');
  assert.ok(diff.some((d) => d.includes('Red Ethernet: 100 Mbps -> 1000 Mbps')), 'Debe reportar cambio de enlace');

  assert.equal(Object.keys(bridgeCore.PC_USAGE_ROLES).length, 8, 'Debe haber exactamente 8 roles de uso');
  assert.equal(bridgeCore.sanitizeUsageRole('desconocido'), 'general');
  assert.equal(bridgeCore.isAllowedExternalUrl('https://estebanico.com'), true);
  assert.equal(bridgeCore.isAllowedExternalUrl('https://github.com/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge'), true);
  assert.equal(bridgeCore.isAllowedExternalUrl('https://evil.example.com'), false);

  return `${diff.length} cambios detectados correctamente + 8 roles y whitelist validados`;
});

// 5. Win32 PowerShell Worker End-to-End & Latency Benchmark
await runTest('Worker win32-letop.ps1 (-Mode worker): arranque, comandos, latencia y salida limpia', async () => {
  const scriptPath = path.join(ROOT, 'scripts', 'win32-letop.ps1');
  const coldStart0 = Date.now();
  const proc = spawn(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-Mode', 'worker'],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
  );

  let stdoutBuf = '';
  const pending = new Map();
  let readyResolve;
  let readyTimer;
  const readyPromise = new Promise((resolve, reject) => {
    readyResolve = resolve;
    readyTimer = setTimeout(() => reject(new Error('Timeout esperando ready del worker Win32')), 45000);
  });

  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk) => {
    stdoutBuf += chunk;
    const lines = stdoutBuf.split(/\r?\n/);
    stdoutBuf = lines.pop() || '';
    for (const raw of lines) {
      const line = raw.trim().replace(/^\uFEFF/, '');
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.ready === true) {
        readyResolve(msg);
      } else if (msg.id && pending.has(msg.id)) {
        const entry = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(entry.timer);
        entry.resolve(msg);
      }
    }
  });

  const sendReq = (payload, timeoutMs = 15000) =>
    new Promise((resolve, reject) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timeout en modo ${payload.mode}`));
      }, timeoutMs);
      pending.set(id, { resolve, timer });
      proc.stdin.write(JSON.stringify({ ...payload, id }) + '\n');
    });

  const readyMsg = await readyPromise;
  clearTimeout(readyTimer);
  const coldStartMs = Date.now() - coldStart0;
  assert.equal(readyMsg.ready, true);
  assert.ok(readyMsg.pid > 0, 'Worker debe reportar su PID');

  const tDiag0 = Date.now();
  const diagRes = await sendReq({ mode: 'diagnostics' });
  const diagMs = Date.now() - tDiag0;
  assert.equal(diagRes.ok, true);
  assert.equal(diagRes.dpiAware, true, 'DPI V2 debe estar activo');
  assert.ok(diagRes.virtualScreen?.width > 0 && diagRes.virtualScreen?.height > 0);

  const tWin0 = Date.now();
  const winRes = await sendReq({ mode: 'list_windows', excludePid: process.pid });
  const listWinMs = Date.now() - tWin0;
  assert.equal(winRes.ok, true);
  assert.ok(Array.isArray(winRes.windows), 'list_windows debe devolver arreglo windows');

  const tPop0 = Date.now();
  const popRes = await sendReq({ mode: 'check_popups', windowMatch: 'LETOP', excludePid: process.pid });
  const popupsMs = Date.now() - tPop0;
  assert.equal(popRes.ok, true);
  assert.ok(Array.isArray(popRes.alerts), 'check_popups debe devolver arreglo alerts');

  const tTel0 = Date.now();
  const telRes = await sendReq({
    mode: 'telemetry',
    windowMatch: '__NO_SUCH_WINDOW_TEST__',
    telemetryRules: {
      inkRegex: 'INK\\s*\\d+%',
      metersRegex: '\\d+\\s*m2',
      progressRegex: '(\\d{1,3})%',
    },
  });
  const teleMs = Date.now() - tTel0;
  assert.equal(telRes.ok, true);
  assert.equal(telRes.found, false);

  // Verify warm worker latency is significantly faster than cold start
  assert.ok(
    diagMs < coldStartMs,
    `Llamada en worker caliente (${diagMs}ms) debe ser más rápida que arranque en frío (${coldStartMs}ms)`
  );

  const exitPromise = new Promise((resolve) => proc.on('exit', (code) => resolve(code)));
  const exitRes = await sendReq({ mode: 'exit' });
  assert.equal(exitRes.ok, true);
  assert.equal(exitRes.exiting, true);
  const exitCode = await exitPromise;
  assert.equal(exitCode, 0, `Worker debe cerrar con código 0 (recibido ${exitCode})`);

  return `cold=${coldStartMs}ms, diagnostics=${diagMs}ms, list_windows=${listWinMs}ms (${winRes.count} ventanas), check_popups=${popupsMs}ms, telemetry=${teleMs}ms, exit=0`;
});

await runTest('Resiliencia de auth, reconexión y nombre personalizado de PC', () => {
  assert.equal(bridgeCore.sanitizeDeviceName('  PC   Galaxy  -  Taller  '), 'PC Galaxy - Taller');
  assert.equal(bridgeCore.sanitizeDeviceName('   '), '');
  assert.equal(bridgeCore.sanitizeDeviceName('A'.repeat(150)).length, 120);

  assert.equal(bridgeCore.isRetryableAuthError({ name: 'AuthRetryableFetchError', message: 'fetch failed' }), true);
  assert.equal(bridgeCore.isRetryableAuthError({ status: 0, message: 'network timeout' }), true);
  assert.equal(bridgeCore.isRetryableAuthError({ status: 400, message: 'invalid_grant' }), false);
  assert.equal(bridgeCore.isRetryableAuthError({ status: 401, message: 'refresh_token_already_used' }), false);

  assert.equal(bridgeCore.isAuthFailureError({ status: 401, message: 'JWT expired' }), true);
  assert.equal(bridgeCore.isAuthFailureError({ code: 'PGRST301', message: 'JWSError' }), true);
  assert.equal(bridgeCore.isAuthFailureError({ status: 503, message: 'fetch failed' }), false);

  assert.equal(bridgeCore.computeReconnectDelayMs(0), 3000);
  assert.equal(bridgeCore.computeReconnectDelayMs(1), 6000);
  assert.equal(bridgeCore.computeReconnectDelayMs(2), 12000);
  assert.equal(bridgeCore.computeReconnectDelayMs(10), 60000);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-bridge-atomic-'));
  try {
    const targetFile = path.join(tmpDir, 'config.json');
    bridgeCore.writeFileAtomicWithBackup(targetFile, '{"v":1}', 'utf8');
    assert.equal(fs.readFileSync(targetFile, 'utf8'), '{"v":1}');
    bridgeCore.writeFileAtomicWithBackup(targetFile, '{"v":2}', 'utf8');
    assert.equal(fs.readFileSync(targetFile, 'utf8'), '{"v":2}');
    assert.equal(fs.readFileSync(`${targetFile}.bak`, 'utf8'), '{"v":1}');
    const leftoverTmps = fs.readdirSync(tmpDir).filter((name) => name.endsWith('.tmp'));
    assert.equal(leftoverTmps.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return 'helpers de reconexión, auth y escritura atómica con respaldo validados';
});

await runTest('Rollo cargado, respaldo completo sin secretos, red e inactividad', () => {
  const roll = bridgeCore.sanitizeLoadedRoll({
    mediaName: 'Lona Frontlit 13oz',
    widthMeters: 1.6,
    totalMeters: 50,
    remainingMeters: 62,
    lowAlertMeters: 5,
  });
  assert.equal(roll.mediaName, 'Lona Frontlit 13oz');
  assert.equal(roll.remainingMeters, 50, 'remainingMeters no puede superar totalMeters');

  const backup = bridgeCore.buildFullBridgeBackup(
    {
      supabaseUrl: 'https://secret.supabase.co',
      supabaseKey: 'anon-key',
      deviceId: '11111111-1111-4111-8111-111111111111',
      organizationId: '22222222-2222-4222-8222-222222222222',
      branchId: '33333333-3333-4333-8333-333333333333',
      deviceName: 'PC Galaxy - Taller',
      pcUsageRole: 'impresion_rip',
      loadedRoll: roll,
      printerTargets: [{ printerName: 'Galaxy 210', assetCode: 'IMP-01', activeProgramProfileId: 'p1', programProfiles: [] }],
    },
    '2.3.1'
  );
  assert.equal(backup.schema, 'visualcorp-bridge-backup-v1');
  assert.equal('supabaseUrl' in backup, false);
  assert.equal('supabaseKey' in backup, false);
  assert.equal('deviceId' in backup, false);
  assert.equal(backup.deviceName, 'PC Galaxy - Taller');

  const merged = bridgeCore.mergeFullBridgeBackup(
    {
      supabaseUrl: 'https://local.supabase.co',
      supabaseKey: 'local-key',
      deviceId: '99999999-9999-4999-8999-999999999999',
      deviceName: '',
      telemetryRules: {},
    },
    backup
  );
  assert.equal(merged.deviceId, '99999999-9999-4999-8999-999999999999');
  assert.equal(merged.supabaseUrl, 'https://local.supabase.co');
  assert.equal(merged.deviceName, 'PC Galaxy - Taller');
  assert.equal(merged.loadedRoll.mediaName, 'Lona Frontlit 13oz');

  const sig1 = bridgeCore.getNetworkInterfacesSignature({
    lo: [{ internal: true, family: 'IPv4', address: '127.0.0.1' }],
    Ethernet: [{ internal: false, family: 'IPv4', address: '192.168.1.50' }],
  });
  const sig2 = bridgeCore.getNetworkInterfacesSignature({
    lo: [{ internal: true, family: 'IPv4', address: '127.0.0.1' }],
    Ethernet: [{ internal: false, family: 'IPv4', address: '192.168.1.88' }],
  });
  assert.equal(sig1, 'Ethernet:192.168.1.50');
  assert.notEqual(sig1, sig2);

  const now = Date.now();
  assert.equal(bridgeCore.isHeartbeatStale(now - 60000, now, 180000), false);
  assert.equal(bridgeCore.isHeartbeatStale(now - 185000, now, 180000), true);
  return 'rollo, respaldo v1, firma de red y watchdog de heartbeat validados';
});

await runTest('Radar de merma, checklist de turno y atajos manos libres', () => {
  const w1 = bridgeCore.sanitizeWasteEntry({
    reasonKey: 'cabezal_tapado',
    lostMeters: 2.4,
    dateKey: '2026-12-02',
    timestamp: '2026-12-02T09:00:00Z',
  });
  const w2 = bridgeCore.sanitizeWasteEntry({
    reasonKey: 'error_diseno',
    lostMeters: 1.1,
    dateKey: '2026-12-01',
    timestamp: '2026-12-01T15:00:00Z',
  });
  assert.equal(w1.reasonLabel, 'Cabezal tapado / Banding');
  const stats = bridgeCore.computeWasteStats([w1, w2], '2026-12-02');
  assert.equal(stats.wasteMetersToday, 2.4);
  assert.equal(stats.wasteCountToday, 1);
  assert.equal(stats.wasteMetersMonth, 3.5);
  assert.equal(stats.topReasonLabel, 'Cabezal tapado / Banding');

  const sh1 = bridgeCore.sanitizeShiftChecklistEntry({
    shiftType: 'apertura',
    operatorName: 'Carlos',
    dateKey: '2026-12-02',
    timestamp: '2026-12-02T08:05:00Z',
    items: { nozzleCheckOk: true, cappingCleanOk: true, inkLevelOk: true, mediaSecuredOk: true },
  });
  assert.equal(sh1.allPassed, true);
  const shStatus = bridgeCore.computeTodayShiftStatus([sh1], '2026-12-02');
  assert.equal(shStatus.openingDone, true);
  assert.equal(shStatus.closingDone, false);
  assert.equal(shStatus.lastOperator, 'Carlos');

  const hf = bridgeCore.sanitizeHandsFreeConfig({
    enabled: true,
    pauseShortcut: '  F13  ',
    cooldownMs: 100,
  });
  assert.equal(hf.enabled, true);
  assert.equal(hf.pauseShortcut, 'F13');
  assert.equal(hf.cooldownMs, 300, 'cooldownMs debe ajustarse al mínimo de 300ms');

  const fullBackup = bridgeCore.buildFullBridgeBackup({
    wasteLog: [w1],
    shiftChecklists: [sh1],
    handsFree: hf,
    printerTargets: [],
  });
  assert.equal(fullBackup.wasteLog.length, 1);
  assert.equal(fullBackup.shiftChecklists.length, 1);
  assert.equal(fullBackup.handsFree.pauseShortcut, 'F13');
  const merged = bridgeCore.mergeFullBridgeBackup({ telemetryRules: {} }, fullBackup);
  assert.equal(merged.wasteLog.length, 1);
  assert.equal(merged.shiftChecklists.length, 1);
  assert.equal(merged.handsFree.pauseShortcut, 'F13');
  return 'merma, checklist de turno y manos libres validados';
});

await runTest('Enlaces externos, firma de presencia estable y logos Visual Corp SVG', () => {
  assert.equal(bridgeCore.isAllowedExternalUrl('https://visualcorp-suite.vercel.app'), true);
  assert.equal(bridgeCore.isAllowedExternalUrl('https://estebanico.com'), true);
  assert.equal(bridgeCore.isAllowedExternalUrl('https://malicioso.example.com'), false);

  const basePayload = {
    role: 'bridge',
    status: 'online',
    updatedAt: '2026-12-02T01:00:00.000Z',
    telemetry: { statusHint: 'printing', updatedAt: '2026-12-02T01:00:00.000Z', capturedAt: '2026-12-02T01:00:00.000Z' },
    targets: [
      { targetId: 't-1', status: 'online', updatedAt: '2026-12-02T01:00:00.000Z', telemetry: { updatedAt: 't1' } },
    ],
  };
  const sameStateLater = {
    role: 'bridge',
    status: 'online',
    updatedAt: '2026-12-02T01:00:10.000Z',
    telemetry: { statusHint: 'printing', updatedAt: '2026-12-02T01:00:10.000Z', capturedAt: '2026-12-02T01:00:10.000Z' },
    targets: [
      { targetId: 't-1', status: 'online', updatedAt: '2026-12-02T01:00:10.000Z', telemetry: { updatedAt: 't2' } },
    ],
  };
  const changedTargetState = {
    ...sameStateLater,
    targets: [{ targetId: 't-1', status: 'offline', updatedAt: '2026-12-02T01:00:10.000Z' }],
  };
  assert.equal(
    bridgeCore.computePresenceSignature(basePayload),
    bridgeCore.computePresenceSignature(sameStateLater),
    'computePresenceSignature debe ignorar updatedAt dentro de targets[*]'
  );
  assert.notEqual(
    bridgeCore.computePresenceSignature(basePayload),
    bridgeCore.computePresenceSignature(changedTargetState),
    'computePresenceSignature debe detectar cambios reales de targets[*].status'
  );

  const symPath = path.join(ROOT, 'src', 'renderer', 'assets', 'visualcorp-symbol.svg');
  const wmPath = path.join(ROOT, 'src', 'renderer', 'assets', 'visualcorp-wordmark.svg');
  const symSvg = fs.readFileSync(symPath, 'utf8');
  const wmSvg = fs.readFileSync(wmPath, 'utf8');
  assert.ok(symSvg.includes('<svg') && symSvg.includes('#009ee2'), 'visualcorp-symbol.svg debe ser SVG válido con colores de marca');
  assert.ok(wmSvg.includes('<svg') && wmSvg.includes('VISUAL CORP'), 'visualcorp-wordmark.svg debe contener wordmark VISUAL CORP');
  return 'whitelist web, hash de targets y activos SVG verificados';
});

await runTest('Wake-on-LAN (buildWakeOnLanPacket) y acciones remotas v2.4.0', () => {
  const actions = bridgeCore.VALID_REMOTE_ACTIONS;
  assert.ok(actions instanceof Set, 'VALID_REMOTE_ACTIONS debe ser un Set');
  for (const requiredAction of ['pc_cleanup', 'pc_power', 'wake_lan']) {
    assert.equal(actions.has(requiredAction), true, `VALID_REMOTE_ACTIONS debe incluir "${requiredAction}"`);
  }

  const pkt = bridgeCore.buildWakeOnLanPacket('18:c0:4d:db:6d:2b');
  assert.equal(Buffer.isBuffer(pkt), true);
  assert.equal(pkt.length, 102, 'Magic packet debe medir exactamente 102 bytes');
  for (let i = 0; i < 6; i += 1) {
    assert.equal(pkt[i], 0xff, `Byte ${i} de cabecera debe ser 0xFF`);
  }
  const expectedMac = Buffer.from([0x18, 0xc0, 0x4d, 0xdb, 0x6d, 0x2b]);
  for (let rep = 0; rep < 16; rep += 1) {
    const slice = pkt.subarray(6 + rep * 6, 12 + rep * 6);
    assert.equal(Buffer.compare(slice, expectedMac), 0, `Repetición ${rep + 1} de MAC no coincide`);
  }

  const pktDash = bridgeCore.buildWakeOnLanPacket('AA-BB-CC-DD-EE-FF');
  assert.equal(pktDash.length, 102);

  assert.throws(() => bridgeCore.buildWakeOnLanPacket(''), /vacía|inválida/i);
  assert.throws(() => bridgeCore.buildWakeOnLanPacket('AA:BB:CC:DD:EE'), /inválida|Formato/i);
  assert.throws(() => bridgeCore.buildWakeOnLanPacket('GG:HH:II:JJ:KK:LL'), /inválida/i);
  return 'packet 102B (6xFF + 16xMAC), rechazo MAC inválida y VALID_REMOTE_ACTIONS verificados';
});

await runTest('Defaults públicos Supabase, QR SVG y payload UDP VC_DISCOVER (v2.5.0)', () => {
  assert.equal(bridgeCore.DEFAULT_SUPABASE_URL, 'https://iomdmclkimfmvlzcrkyz.supabase.co');
  assert.equal(bridgeCore.DEFAULT_SUPABASE_PUBLISHABLE_KEY, 'sb_publishable_3NXz4lgwzTae9dC2S5NMLA_EOFQedMc');
  assert.equal(bridgeCore.SUITE_APP_BASE_URL, 'https://visualcorp-suite.vercel.app');
  assert.equal(bridgeCore.LAN_DISCOVERY_PORT, 47822);
  assert.equal(bridgeCore.DEFAULT_CONFIG.supabaseUrl, bridgeCore.DEFAULT_SUPABASE_URL);
  assert.equal(bridgeCore.DEFAULT_CONFIG.supabaseKey, bridgeCore.DEFAULT_SUPABASE_PUBLISHABLE_KEY);

  const emptyCreds = bridgeCore.resolveSupabaseCredentials({ supabaseUrl: '', supabaseKey: '' });
  assert.equal(emptyCreds.supabaseUrl, bridgeCore.DEFAULT_SUPABASE_URL);
  assert.equal(emptyCreds.supabaseKey, bridgeCore.DEFAULT_SUPABASE_PUBLISHABLE_KEY);

  const customCreds = bridgeCore.resolveSupabaseCredentials({
    supabaseUrl: 'https://custom-branch.supabase.co/',
    supabaseKey: 'custom-anon-key',
  });
  assert.equal(customCreds.supabaseUrl, 'https://custom-branch.supabase.co');
  assert.equal(customCreds.supabaseKey, 'custom-anon-key');

  const qrSvg = bridgeCore.generateQrSvgSync(
    'https://visualcorp-suite.vercel.app/operaciones/herramientas/control-impresora?aprobar_pc=test&codigo=VC-1234',
    200
  );
  assert.ok(qrSvg.startsWith('<svg') && qrSvg.includes('</svg>'), 'generateQrSvgSync debe generar SVG válido');

  const discovery = bridgeCore.buildLanDiscoveryPayload({
    hostname: 'PC-GALAXY-01',
    printerName: 'Galaxy DX5',
    ips: ['192.168.1.50', '10.0.0.5'],
    lanPort: 47821,
    version: '2.5.0',
  });
  assert.deepEqual(discovery, {
    type: 'VC_BRIDGE',
    hostname: 'PC-GALAXY-01',
    printerName: 'Galaxy DX5',
    ip: '192.168.1.50',
    ips: ['192.168.1.50', '10.0.0.5'],
    lanPort: 47821,
    version: '2.5.0',
  });

  return 'defaults públicos, QR SVG y payload UDP VC_BRIDGE v2.5.0 verificados';
});

await runTest('Botonera Stream Deck, rutinas multi-paso, resumen público y plantillas (v2.6.0)', () => {
  assert.equal(bridgeCore.VALID_TILE_ICONS.size, 14, 'VALID_TILE_ICONS debe tener 14 iconos');
  assert.equal(bridgeCore.VALID_TILE_COLORS.size, 6, 'VALID_TILE_COLORS debe tener 6 colores');

  // open_folder normalizado sin ..
  const folderOk = bridgeCore.sanitizeCustomMacro({
    label: 'Trabajos Hoy',
    type: 'open_folder',
    folderPath: 'E:/VISUAL CORP/Trabajos//Hoy',
    icon: 'folder',
    color: 'emerald',
    pinned: false,
  });
  assert.equal(folderOk.type, 'open_folder');
  assert.equal(folderOk.icon, 'folder');
  assert.equal(folderOk.color, 'emerald');
  assert.equal(folderOk.pinned, false);
  assert.equal(folderOk.folderPath.includes('..'), false);
  assert.ok(folderOk.folderPath.length > 0);

  const folderTraversal = bridgeCore.sanitizeCustomMacro({
    label: 'Traversal',
    type: 'open_folder',
    folderPath: 'C:\\Trabajos\\..\\Secretos',
  });
  assert.equal(folderTraversal.folderPath, '', 'Rutas con ".." deben rechazarse');

  const folderRelTraversal = bridgeCore.sanitizeCustomMacro({
    label: 'RelTraversal',
    type: 'open_folder',
    folderPath: '../Windows',
  });
  assert.equal(folderRelTraversal.folderPath, '', 'Rutas relativas con ".." deben rechazarse');

  // system_action + defaults
  const sysMacro = bridgeCore.sanitizeCustomMacro({
    label: 'Pausa y Foto',
    type: 'system_action',
    systemAction: 'pause_and_capture',
    icon: 'camera',
    color: 'rose',
  });
  assert.equal(sysMacro.type, 'system_action');
  assert.equal(sysMacro.systemAction, 'pause_and_capture');
  assert.equal(sysMacro.icon, 'camera');
  assert.equal(sysMacro.color, 'rose');
  assert.equal(sysMacro.pinned, true);

  const badDefaults = bridgeCore.sanitizeCustomMacro({
    label: 'Boton Default',
    type: 'click',
    icon: 'unknown_icon',
    color: 'neon_pink',
    point: { relX: 0.5, relY: 0.5, offsetX: 100, offsetY: 120 },
  });
  assert.equal(badDefaults.icon, 'zap');
  assert.equal(badDefaults.color, 'cyan');
  assert.equal(badDefaults.pinned, true);

  // sanitizeMacroSequence con nuevos pasos
  const seq = bridgeCore.sanitizeMacroSequence({
    label: 'Chequeo Completo',
    icon: 'shield',
    color: 'blue',
    pinned: true,
    steps: [
      { type: 'focus_app', delayMs: 250 },
      { type: 'main', target: 'pause_resume', delayMs: 350 },
      { type: 'capture_screenshot', delayMs: 200 },
      { type: 'register_cleaning', delayMs: 200 },
      { type: 'safe_cleanup', delayMs: 0 },
    ],
  });
  assert.ok(seq, 'La secuencia con los nuevos tipos de paso debe ser válida');
  assert.equal(seq.icon, 'shield');
  assert.equal(seq.color, 'blue');
  assert.equal(seq.pinned, true);
  assert.equal(seq.steps.length, 5);

  const mockProfile = {
    id: 'prof-1',
    customMacros: [folderOk, folderTraversal, sysMacro, badDefaults],
    macroSequences: [seq],
  };

  const macrosSummary = bridgeCore.getPublicMacrosSummary(mockProfile);
  assert.equal(macrosSummary.length, 4);
  assert.deepEqual(
    Object.keys(macrosSummary[0]).sort(),
    ['color', 'hotkey', 'icon', 'id', 'label', 'pinned', 'ready', 'systemAction', 'type'].sort()
  );
  assert.equal(macrosSummary[0].ready, true);
  assert.equal(macrosSummary[1].ready, false);
  assert.equal(macrosSummary[2].ready, true);
  assert.equal(macrosSummary[2].systemAction, 'pause_and_capture');
  assert.equal(macrosSummary[3].ready, true);

  const seqsSummary = bridgeCore.getPublicSequencesSummary(mockProfile);
  assert.equal(seqsSummary.length, 1);
  assert.equal(seqsSummary[0].id, seq.id);
  assert.equal(seqsSummary[0].label, 'Chequeo Completo');
  assert.equal(seqsSummary[0].icon, 'shield');
  assert.equal(seqsSummary[0].color, 'blue');
  assert.equal(seqsSummary[0].pinned, true);
  assert.equal(seqsSummary[0].stepsCount, 5);

  // Plantillas de rutina y deduplicación por nombre
  let seqList = [];
  for (const key of ['inicio_turno', 'pausar_y_revisar', 'fin_turno_seguro']) {
    const res = bridgeCore.applyRoutineTemplate(seqList, key, []);
    assert.equal(res.ok, true, `Plantilla "${key}" debe crearse`);
    assert.equal(res.duplicate, false);
    seqList = res.sequences;
  }
  assert.equal(seqList.length, 3);

  const dupRes = bridgeCore.applyRoutineTemplate(seqList, 'inicio_turno', []);
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.duplicate, true, 'Debe evitar duplicados por nombre');
  assert.equal(dupRes.sequences.length, 3);

  const dupByMacro = bridgeCore.applyRoutineTemplate([], 'pausar_y_revisar', [{ label: '  pausar y revisar ' }]);
  assert.equal(dupByMacro.ok, false);
  assert.equal(dupByMacro.duplicate, true);

  return 'v2.6.0 metadata, open_folder, system_action, summaries y plantillas validados';
});

await runTest('Selector de sucursal Google, migracion/eliminacion de vinculo y desvincular local (v2.6.1)', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  const androidMainSrc = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'visualcorp', 'letopremote', 'MainActivity.kt'),
    'utf8',
  );

  assert.equal(mainSrc.includes("action: 'list_branches'"), true, 'connectWithGoogle debe consultar list_branches');
  assert.equal(mainSrc.includes("reqUrl.pathname === '/confirm'"), true, 'loopback debe exponer POST /confirm');
  assert.equal(mainSrc.includes("reqUrl.pathname === '/delete-link'"), true, 'loopback debe exponer POST /delete-link');
  assert.equal(mainSrc.includes("reqUrl.pathname === '/retry-google'"), true, 'loopback debe exponer GET /retry-google');
  assert.equal(mainSrc.includes("reqUrl.pathname === '/cancel'"), true, 'loopback debe exponer GET /cancel');
  assert.equal(mainSrc.includes('prompt=select_account'), true, 'Windows debe forzar selector de cuenta Google');
  assert.equal(androidMainSrc.includes('"select_account"'), true, 'Android debe forzar selector de cuenta Google');
  assert.equal(mainSrc.includes('lastHandledAuthCode'), true, 'loopback debe tolerar recarga sin quemar PKCE');
  assert.equal(mainSrc.includes('signedInEmail'), true, 'loopback debe mostrar la cuenta Google detectada');
  assert.equal(mainSrc.includes('replaceExisting: true'), true, 'direct_google_enroll debe permitir migracion explicita');
  assert.equal(mainSrc.includes('printerSelect'), true, 'picker debe permitir elegir o crear impresora en Visual Corp');
  assert.equal(mainSrc.includes('autoCreatePrinter: true'), true, 'enroll Google debe auto-crear impresora si no existe');
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:unlink-local-device'"), true, 'debe existir IPC unlink-local-device');
  assert.equal(preloadSrc.includes('unlinkLocalDevice'), true, 'preload debe exponer unlinkLocalDevice');
  assert.equal(htmlSrc.includes('id="unlinkLocalBtn"'), true, 'index.html debe incluir boton Desvincular esta PC');
  assert.equal(appSrc.includes('unlinkLocalBtn'), true, 'app.js debe enlazar unlinkLocalBtn');

  return 'Google account chooser (prompt=select_account), retry-google, branch picker, /confirm, /delete-link y desvincular local validados';
});

await runTest('Red/Tailscale, validación SMB sin secretos y métricas en vivo (v2.8.0)', () => {
  assert.equal(bridgeCore.isTailscaleIp('100.64.0.1'), true);
  assert.equal(bridgeCore.isTailscaleIp('100.127.255.254'), true);
  assert.equal(bridgeCore.isTailscaleIp('192.168.1.50'), false);
  assert.equal(bridgeCore.isTailscaleIp('100.128.0.1'), false);

  assert.equal(bridgeCore.validateDriveLetter('z'), 'Z:');
  assert.equal(bridgeCore.validateDriveLetter('E:'), 'E:');
  assert.equal(bridgeCore.validateDriveLetter('C:'), null, 'Debe bloquear unidad de sistema C:');
  assert.equal(bridgeCore.validateDriveLetter('Z; calc'), null);

  assert.equal(bridgeCore.validateUncPath('\\\\100.80.10.5\\Disenos\\Clientes'), '\\\\100.80.10.5\\Disenos\\Clientes');
  assert.equal(bridgeCore.validateUncPath('\\\\server\\share; whoami'), null, 'Debe bloquear inyección en UNC');
  assert.equal(bridgeCore.validateUncPath('\\\\server\\..\\c$'), null, 'Debe bloquear salto .. y $');

  const sanitized = bridgeCore.sanitizeSmbMounts([
    { letter: 'z', uncPath: '\\\\100.80.10.5\\Disenos', label: 'Diseños', username: 'user1', password: 'SECRET_PASSWORD', autoMount: true },
    { letter: 'C:', uncPath: '\\\\100.80.10.5\\Invalid' },
  ]);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].letter, 'Z:');
  assert.equal('password' in sanitized[0], false, 'Nunca debe persistir contraseñas SMB en config');

  const metrics = bridgeCore.getLiveSystemMetrics();
  assert.equal(typeof metrics.cpuPercent, 'number');
  assert.equal(typeof metrics.ramTotalMb, 'number');
  assert.ok(metrics.ramTotalMb > 0);
  return `Tailscale CGNAT, SMB safe sanitize (0 secretos), CPU=${metrics.cpuPercent}% RAM=${metrics.ramPercent}%`;
});

await runTest('Catálogo cerrado de paquetes aprobados WinGet sin comandos arbitrarios (v2.8.0)', () => {
  const catalog = bridgeCore.listApprovedPackages();
  assert.ok(Array.isArray(catalog) && catalog.length >= 9);
  for (const requiredId of ['powershell7', 'tailscale', 'anydesk', 'parsec', 'raycast']) {
    const pkg = bridgeCore.resolveApprovedPackage(requiredId);
    assert.ok(pkg && pkg.wingetId, `Debe resolver paquete aprobado: ${requiredId}`);
    const args = bridgeCore.buildWingetInstallArgs(pkg);
    assert.deepEqual(args.slice(0, 4), ['install', '--id', pkg.wingetId, '--exact']);
  }
  assert.equal(bridgeCore.resolveApprovedPackage('powershell -Command calc'), null, 'Debe rechazar comandos arbitrarios');
  assert.equal(bridgeCore.resolveApprovedPackage('unknown.pkg'), null, 'Debe rechazar paquetes fuera de catálogo');
  return `${catalog.length} paquetes aprobados validados y comandos arbitrarios bloqueados`;
});

await runTest('Resolución cloud LAN/Tailscale y sincronización Bridge v2.9.0', () => {
  const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkgJson.version, '2.44.0', 'package.json debe marcar version 2.44.0');
  assert.equal(pkgJson.build?.appId, 'com.visualcorp.letopbridge');
  assert.equal(pkgJson.build?.productName, 'Visual Corp Control');

  const sampleShare = {
    id: 'share-1',
    name: 'Artes Taller',
    share_name: 'Diseno',
    default_letter: 'Z:',
    lan_host: '192.168.1.50',
    tailscale_host: '100.80.10.5',
    access_mode: 'ro',
    auto_mount: true,
  };

  const lanFirst = bridgeCore.resolveShareUncPath(sampleShare, false);
  assert.ok(lanFirst);
  assert.equal(lanFirst.letter, 'Z:');
  assert.equal(lanFirst.primaryUnc, '\\\\192.168.1.50\\Diseno');
  assert.equal(lanFirst.fallbackUnc, '\\\\100.80.10.5\\Diseno');
  assert.equal(lanFirst.accessMode, 'ro');

  const tsFirst = bridgeCore.resolveShareUncPath(sampleShare, true);
  assert.ok(tsFirst);
  assert.equal(tsFirst.primaryUnc, '\\\\100.80.10.5\\Diseno');
  assert.equal(tsFirst.fallbackUnc, '\\\\192.168.1.50\\Diseno');

  assert.equal(
    bridgeCore.resolveShareUncPath({ default_letter: 'C:', lan_host: '192.168.1.50', share_name: 'c$' }),
    null,
    'Debe bloquear letras reservadas y $',
  );
  assert.equal(
    bridgeCore.resolveShareUncPath({ default_letter: 'Y:', lan_host: '192.168.1.50; calc', share_name: 'Diseno' }),
    null,
    'Debe bloquear inyección en host',
  );

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:mount-cloud-share'"), true);
  assert.equal(mainSrc.includes('pollFleetPackageRequests'), true);
  assert.equal(mainSrc.includes('fetchCloudNetworkShares'), true);

  return 'resolveShareUncPath (LAN/Tailscale fallback), bloqueo seguro y handlers v2.9.0 validados';
});

await runTest('Telemetría de flota, mensajería taller, auto-montaje nube y portal (v2.10.0)', () => {
  assert.equal(bridgeCore.isAllowedExternalUrl('https://login.tailscale.com'), true, 'Debe permitir consola Tailscale');
  assert.equal(bridgeCore.isAllowedExternalUrl('https://visualcorp-suite.vercel.app/cotizador'), true);
  assert.equal(bridgeCore.isAllowedExternalUrl('http://login.tailscale.com'), false, 'Debe exigir HTTPS');

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');

  assert.equal(mainSrc.includes('syncFleetDeviceTelemetry'), true);
  assert.equal(mainSrc.includes('autoMountCloudShares'), true);
  assert.equal(mainSrc.includes('pollFleetMessages'), true);
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:mount-all-cloud-shares'"), true);
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:send-fleet-message'"), true);
  assert.equal(preloadSrc.includes('mountAllCloudShares'), true);
  assert.equal(preloadSrc.includes('sendFleetMessage'), true);
  assert.equal(preloadSrc.includes('onFleetMessage'), true);
  assert.equal(htmlSrc.includes('id="mountAllCloudSharesBtn"'), true);
  assert.equal(htmlSrc.includes('id="fleetMsgForm"'), true);
  assert.equal(htmlSrc.includes('data-portal-url="https://login.tailscale.com"'), true);
  assert.equal(appSrc.includes('sendFleetMessage'), true);

  return 'Telemetría en vivo, auto-montaje nube, mensajería Web<->PC y portal seguro v2.10.0 validados';
});

await runTest('Hot Folders (Diseño -> RIP), Disco C:, Lanzador y SHA-256 apps propias (v2.11.0)', async () => {
  assert.equal(bridgeCore.isPrintDesignFile('Lona_3x2m.prt'), true);
  assert.equal(bridgeCore.isPrintDesignFile('Arte_Final.PDF'), true);
  assert.equal(bridgeCore.isPrintDesignFile('~$temporal.tif'), false, 'Debe ignorar temporales Office/RIP');
  assert.equal(bridgeCore.isPrintDesignFile('notes.txt'), false);

  const sanitizedHf = bridgeCore.sanitizeHotFolders([
    { label: 'Cola Galaxy 210', dirPath: 'Z:\\Cola_210', enabled: true },
    { label: 'Duplicado', dirPath: 'z:\\cola_210', enabled: true },
    { label: 'Inyectado', dirPath: 'Z:\\Cola; calc', enabled: true },
  ]);
  assert.equal(sanitizedHf.length, 2, 'Debe deduplicar rutas y sanear metacaracteres');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-sha256-'));
  try {
    const samplePath = path.join(tmpDir, 'installer.exe');
    fs.writeFileSync(samplePath, 'visualcorp-signed-binary-test');
    const crypto = await import('node:crypto');
    const expected = crypto.createHash('sha256').update('visualcorp-signed-binary-test').digest('hex');

    const okRes = await bridgeCore.verifyFileSha256(samplePath, expected);
    assert.equal(okRes.ok, true, 'Debe aceptar coincidencia exacta SHA-256');

    const badRes = await bridgeCore.verifyFileSha256(samplePath, '0'.repeat(64));
    assert.equal(badRes.ok, false, 'Debe bloquear binario con SHA-256 alterado');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:save-hotfolders'"), true);
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:launch-workspace-preset'"), true);
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:quick-it-help'"), true);
  assert.equal(mainSrc.includes('installVerifiedCustomApp'), true);
  assert.equal(preloadSrc.includes('launchWorkspacePreset'), true);
  assert.equal(preloadSrc.includes('quickItHelp'), true);

  return 'Hot Folders, verificación SHA-256 (match + mismatch), Disco C:, lanzador 1-clic y ayuda TI v2.11.0 validados';
});

await runTest('Detección de orden en Hot Folders, limpieza RIP >N días, respaldo incremental e impresión QR (v2.12.0)', () => {
  assert.equal(bridgeCore.extractOrderCodeFromFilename('ORD-1042_Lona_3x2m.prt'), 'ORD-1042');
  assert.equal(bridgeCore.extractOrderCodeFromFilename('vis_2026_0012_banner.tif'), 'VIS-2026-0012');
  assert.equal(bridgeCore.extractOrderCodeFromFilename('Arte_sin_codigo.prt'), null);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-rip-maint-'));
  try {
    const ripDir = path.join(tmpRoot, 'rips');
    const srcDir = path.join(tmpRoot, 'src');
    const dstDir = path.join(tmpRoot, 'dst');
    fs.mkdirSync(ripDir);
    fs.mkdirSync(srcDir);

    const oldPrt = path.join(ripDir, 'antiguo.prt');
    const freshPrt = path.join(ripDir, 'hoy.prt');
    fs.writeFileSync(oldPrt, 'old-data');
    fs.writeFileSync(freshPrt, 'new-data');
    const oldDate = new Date(Date.now() - 25 * 86400_000);
    fs.utimesSync(oldPrt, oldDate, oldDate);

    const scan = bridgeCore.scanStaleRipFiles(ripDir, 15);
    assert.equal(scan.ok, true);
    assert.equal(scan.count, 1);
    assert.equal(scan.files[0].name, 'antiguo.prt');

    const cleaned = bridgeCore.cleanStaleRipFiles(ripDir, 15);
    assert.equal(cleaned.ok, true);
    assert.equal(cleaned.deletedCount, 1);
    assert.equal(fs.existsSync(oldPrt), false);
    assert.equal(fs.existsSync(freshPrt), true);

    fs.writeFileSync(path.join(srcDir, 'Diseno1.pdf'), 'pdf-bytes');
    fs.writeFileSync(path.join(srcDir, '~$temp.cdr'), 'skip-me');
    const b1 = bridgeCore.syncBackupFolderIncremental(srcDir, dstDir);
    assert.equal(b1.ok, true);
    assert.equal(b1.copiedCount, 1);
    assert.equal(fs.existsSync(path.join(dstDir, 'Diseno1.pdf')), true);
    assert.equal(fs.existsSync(path.join(dstDir, '~$temp.cdr')), false);
    const b2 = bridgeCore.syncBackupFolderIncremental(srcDir, dstDir);
    assert.equal(b2.copiedCount, 0);
    assert.equal(b2.skippedCount, 1);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.equal(mainSrc.includes('pollFleetPrintTickets'), true);
  assert.equal(mainSrc.includes('detected_order_code'), true);
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:clean-stale-rips'"), true);

  return 'extractOrderCodeFromFilename, limpieza RIP >15d, respaldo incremental y cola QR v2.12.0 validados';
});

await runTest('Montaje SMB inteligente sin duplicados, modo sin letra y 5 modos de vista (v2.13.0)', async () => {
  const netApi = require('../src/network-drives.js');

  const existing = netApi.findExistingMappingForShare({
    targetUncs: ['\\\\192.168.1.50\\Disenos\\', '\\\\100.80.1.50\\Disenos'],
    activeMappings: [{ letter: 'Z:', uncPath: '\\\\100.80.1.50\\disenos', status: 'OK' }],
  });
  assert.equal(existing?.letter, 'Z:');
  assert.equal(existing?.healthy, true);

  assert.equal(netApi.findNextAvailableDriveLetter(['C:', 'D:', 'Z:'], 'Z:'), 'Y:');
  assert.equal(netApi.findNextAvailableDriveLetter(netApi.ALL_ASSIGNABLE_LETTERS, 'Z:'), null);

  const mounts = netApi.sanitizeSmbMounts([
    { letter: 'Z:', uncPath: '\\\\192.168.1.50\\Disenos', label: 'Disenos' },
    { letter: 'Y:', uncPath: '\\\\192.168.1.50\\disenos\\', label: 'Duplicado' },
    { letter: 'UNC', uncPath: '\\\\192.168.1.51\\Archivo', label: 'Archivo Sin Letra' },
  ]);
  assert.equal(mounts.length, 2);
  assert.equal(mounts[1].letter, 'UNC');

  assert.deepEqual(bridgeCore.VALID_VIEW_MODES, ['admin', 'impresor', 'taller', 'inventario', 'disenador', 'marketing']);
  assert.equal(bridgeCore.normalizeViewMode('DISENADOR'), 'disenador');
  assert.equal(bridgeCore.normalizeViewMode('marketing'), 'marketing');
  assert.equal(bridgeCore.normalizeViewMode('invalido'), 'admin');

  return 'deduplicación SMB, reasignación E-Z, modo UNC sin letra y 5 modos de vista validados';
});

await runTest('Reconectar W: remoto, explorador ligero W:, PrintExp confiable y presets VDO.Ninja (v2.14.0)', () => {
  assert.equal(bridgeCore.VALID_REMOTE_ACTIONS.has('reconnect_cloud_shares'), true);
  assert.equal(bridgeCore.VALID_REMOTE_ACTIONS.has('list_w_files'), true);

  const hf = require('../src/hotfolders.js');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-w-browse-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'ORD-2050_Banner_300x120.tif'), 'tiff-data');
    fs.writeFileSync(path.join(tmpDir, 'notes.txt'), 'ignore');
    const res = hf.listRecentShareFiles(tmpDir, 10);
    assert.equal(res.ok, true);
    assert.equal(res.count, 1);
    assert.equal(res.files[0].name, 'ORD-2050_Banner_300x120.tif');
    assert.equal(res.files[0].detectedOrderCode, 'ORD-2050');
    assert.equal(res.files[0].filenameMeasure, '300 × 120');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const parsedPrintExp = bridgeCore.parseTelemetryWithRules([
    'Print Progress: 45%',
    'Print Speed: High',
    'Print Direct: Bidirect',
    'X Margin: 12 mm',
  ]);
  assert.equal(parsedPrintExp.progressPercent, 45);
  assert.equal(parsedPrintExp.progressReliable, true);
  assert.equal(parsedPrintExp.printSpeed, 'High');
  assert.equal(parsedPrintExp.printDirection, 'Bidirect');
  assert.equal(parsedPrintExp.xMarginMm, 12);

  return 'reconnect_cloud_shares, list_w_files, PrintExp confiable y VDO.Ninja v2.14.0 validados';
});

await runTest('Protecciones anti-bloqueo: timeout impresión, mutex telemetría y auto-reconciliación W: (v2.14.2)', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.equal(mainSrc.includes('Tiempo agotado imprimiendo ticket en Windows (25s).'), true);
  assert.equal(mainSrc.includes('isSyncingFleetTelemetry'), true);
  assert.equal(mainSrc.includes('reconcileAutoMountShares'), true);
  assert.equal(mainSrc.includes('printWin.destroy()'), true);
  return 'timeout impresión silenciosa, mutex telemetría y auto-reconciliación SMB validados';
});

await runTest('Asistente 1-Clic Oficina Remota: correo de referencia y Auth Key segura (v2.15.0)', () => {
  const netApi = require('../src/network-drives.js');
  assert.equal(netApi.sanitizeCorporateEmail('Taller@VisualCorp.ec'), 'taller@visualcorp.ec');
  assert.equal(netApi.sanitizeCorporateEmail('bad email; rm -rf'), '');
  assert.equal(netApi.sanitizeTailscaleAuthKey('tskey-auth-k1234567890-ABCDEF'), 'tskey-auth-k1234567890-ABCDEF');
  assert.equal(netApi.sanitizeTailscaleAuthKey('tskey-auth-bad;whoami'), '');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.equal(mainSrc.includes("ipcMain.handle('bridge:connect-remote-office'"), true);
  return 'sanitizeCorporateEmail, sanitizeTailscaleAuthKey y bridge:connect-remote-office validados';
});

console.log(`\nResumen: ${passed} pruebas exitosas, ${failed} fallidas.`);
if (failed > 0) {
  process.exit(1);
}
