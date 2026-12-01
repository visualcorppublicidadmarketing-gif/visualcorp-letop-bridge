import assert from 'node:assert/strict';
import fs from 'node:fs';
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

console.log('=== Visual Corp Impresoras (LETOP Bridge) — Suite de Pruebas ===\n');

// 1. JS Syntax & Auto-Update Invariants
await runTest('Sintaxis JS (main.js, preload.js, renderer/app.js)', () => {
  const files = [
    path.join(ROOT, 'src', 'main.js'),
    path.join(ROOT, 'src', 'preload.js'),
    path.join(ROOT, 'src', 'renderer', 'app.js'),
  ];
  for (const f of files) {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  }
  return `${files.length} archivos verificados`;
});

await runTest('Invariantes de auto-actualización en package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '2.3.1', 'version debe ser 2.3.1');
  assert.equal(pkg.build?.appId, 'com.visualcorp.letopbridge', 'appId debe permanecer intacto');
  assert.ok(
    Array.isArray(pkg.build?.extraResources) && pkg.build.extraResources.includes('scripts/pc-hardware-audit.ps1'),
    'extraResources debe incluir scripts/pc-hardware-audit.ps1'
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
  assert.equal(camel.accessToken, 'a');
  assert.equal(camel.refreshToken, 'r');
  assert.equal(snake.accessToken, 'a');
  assert.equal(snake.refreshToken, 'r');
  return 'ambas formas generan la sesión local esperada';
});

// 2. RIP Presets Validation
await runTest('Presets de fábrica RIP y validez de regex', () => {
  const presets = bridgeCore.RIP_PRESETS;
  assert.ok(Array.isArray(presets) && presets.length >= 6, 'Debe haber al menos 6 presets RIP');
  const expectedIds = [
    'letop_galaxy',
    'printexp_hoson',
    'maintop',
    'photoprint_flexi',
    'ultraprint_byhx',
    'custom',
  ];
  for (const id of expectedIds) {
    const p = presets.find((item) => item.id === id);
    assert.ok(p, `Falta preset RIP "${id}"`);
    if (p.telemetryRules) {
      const check = bridgeCore.validateTelemetryRules(p.telemetryRules);
      assert.equal(check.ok, true, `Regex inválida en preset ${id}: ${check.errors.join(', ')}`);
    }
  }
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
  ];
  const parsed = bridgeCore.parseTelemetryWithRules(sampleLines, {
    inkRegex: 'INK:\\s*C\\s*\\d+%',
    metersRegex: 'AREA:\\s*\\d+([.,]\\d+)?\\s*m2',
    progressRegex: 'JOB\\s+(\\d{1,3})%',
  });
  assert.equal(parsed.progressPercent, 67);
  assert.equal(parsed.inkReadings.length, 1);
  assert.equal(parsed.metersReadings.length, 1);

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

  const androidNullCtrl = bridgeCore.validateDurableCommandSourceIdentity({
    source: 'android-button',
    controller_device_id: null,
    requested_by: validUser,
  });
  assert.equal(androidNullCtrl.ok, false, 'Android sin controller_device_id UUID debe rechazarse');

  const androidOk = bridgeCore.validateDurableCommandSourceIdentity({
    source: 'android-volume-1x',
    controller_device_id: validCtrl,
    requested_by: validUser,
  });
  assert.equal(androidOk.ok, true, 'Android con controller_device_id UUID debe ser válido');

  return 'web(null controller + requested_by) y android(controller UUID) validados';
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
  assert.equal(bridgeCore.sanitizeUsageRole('desconocido'), 'impresion_rip');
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
    readyTimer = setTimeout(() => reject(new Error('Timeout esperando ready del worker Win32')), 20000);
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

console.log(`\nResumen: ${passed} pruebas exitosas, ${failed} fallidas.`);
if (failed > 0) {
  process.exit(1);
}
