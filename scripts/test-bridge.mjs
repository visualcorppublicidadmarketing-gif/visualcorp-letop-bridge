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
  assert.equal(pkg.version, '2.2.1', 'version debe ser 2.2.1');
  assert.equal(pkg.build?.appId, 'com.visualcorp.letopbridge', 'appId debe permanecer intacto');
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
