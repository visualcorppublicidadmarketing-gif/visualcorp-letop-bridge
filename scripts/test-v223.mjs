import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const approvedPackages = require(path.join(ROOT, 'src', 'approved-packages.js'));
const networkDrives = require(path.join(ROOT, 'src', 'network-drives.js'));
const tailscalePin = require(path.join(ROOT, 'src', 'tailscale-pin.js'));

test('v2.23.0: sintaxis de archivos modificados (main, preload, network-drives, app)', () => {
  for (const rel of [
    'src/approved-packages.js',
    'src/tailscale-pin.js',
    'src/network-drives.js',
    'src/main.js',
    'src/preload.js',
    'src/renderer/app.js',
  ]) {
    execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'pipe' });
  }
});

test('v2.23.0: rustdesk en catálogo aprobado con WinGet ID exacto', () => {
  const rd = approvedPackages.resolveApprovedPackage('rustdesk');
  assert.ok(rd);
  assert.equal(rd.wingetId, 'RustDesk.RustDesk');
});

test('v2.23.0: buildRustDeskProvisionScript configura firewall Tailscale CGNAT y direct-server', () => {
  const script = networkDrives.buildRustDeskProvisionScript({ password: 'MiClaveSegura123!' });
  assert.ok(script.includes('RustDesk.RustDesk'));
  assert.ok(script.includes('100.64.0.0/10'));
  assert.ok(script.includes('21118'));
  assert.ok(script.includes("direct-server = 'Y'"));
  assert.ok(script.includes('--password'));
});

test('v2.23.0: resolveParsecLaunchTarget valida peer_id y bloquea caracteres inseguros', () => {
  const valid = networkDrives.resolveParsecLaunchTarget({ peerId: 'Abc_12345' });
  assert.equal(valid.ok, true);
  assert.equal(valid.url, 'parsec://peer_id=Abc_12345');

  const bad = networkDrives.resolveParsecLaunchTarget({ peerId: 'x;calc' });
  assert.equal(bad.ok, false);
});

test('v2.23.0: autoJoinTailscale({ forceMigrate: true }) migra PC desde tailnet antiguo sin bloquear', async () => {
  const starts = [];
  const res = await tailscalePin.autoJoinTailscale(
    {
      request: async (body) =>
        body.action === 'status'
          ? { ok: true, tailnetDnsSuffix: 'tailf81161.ts.net', autoEnrollEnabled: true }
          : { ok: true, tailnetDnsSuffix: 'tailf81161.ts.net', authKey: 'tskey-client-synthetic-migrate-key-1234', oauthTag: 'tag:visualcorp' },
      getStatus: async () =>
        starts.length > 0
          ? { installed: true, backendState: 'Running', tailnetDnsSuffix: 'tailf81161.ts.net' }
          : { installed: true, backendState: 'Running', tailnetDnsSuffix: 'tail03e2af.ts.net' },
      start: async (opts) => starts.push(opts),
      install: async () => ({ ok: true }),
      waitForStatus: async () => ({ installed: true, backendState: 'Running', tailnetDnsSuffix: 'tailf81161.ts.net' }),
      isCurrent: () => true,
    },
    { forceMigrate: true }
  );
  assert.equal(res.ok, true);
  assert.equal(starts.length, 1);
  assert.equal(starts[0].forceReauth, true);
  assert.equal(starts[0].oauthTag, 'tag:visualcorp');
});

test('v2.23.0: ui 1-Clic y bóveda Vault presentes y sin .catch() directo en Postgrest', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  assert.ok(html.includes('oneClickSetupPcBtn'));
  assert.ok(html.includes('zeroTouchVaultForm'));

  const mainJs = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const lines = mainJs.split(/\r?\n/);
  lines.forEach((line, idx) => {
    assert.equal(
      /\.rpc\([^)]*\)\.catch\(/.test(line),
      false,
      `src/main.js:${idx + 1} no debe encadenar .catch() sobre supabase.rpc()`
    );
  });
});

test('v2.23.1: preload expone APIs zero-touch en letopBridge y extractLivePresencePrinters está fuera de registerIpcHandlers', () => {
  const preloadJs = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const letopMarker = "contextBridge.exposeInMainWorld('letopBridge', {";
  const vcMarker = "contextBridge.exposeInMainWorld('vcBridge', {";
  const letopStart = preloadJs.indexOf(letopMarker);
  const vcStart = preloadJs.indexOf(vcMarker);
  assert.ok(letopStart >= 0 && vcStart > letopStart);
  const letopBlock = preloadJs.slice(letopStart, vcStart);
  for (const method of [
    'oneClickSetup',
    'getZeroTouchStatus',
    'saveZeroTouchSecrets',
    'launchRemoteDesktop',
    'provisionRemoteRustDesk',
  ]) {
    assert.ok(letopBlock.includes(`${method}:`), `letopBridge debe exponer ${method}`);
  }

  const mainJs = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const helperPos = mainJs.indexOf('function extractLivePresencePrinters()');
  const regPos = mainJs.indexOf('function registerIpcHandlers()');
  assert.ok(helperPos >= 0 && regPos > helperPos, 'extractLivePresencePrinters debe declararse antes de registerIpcHandlers()');
});

test('v2.23.2: detección de errores SMB Win11 24H2/26H2 y terminación de árbol taskkill /T /F', () => {
  assert.equal(networkDrives.isWin11SmbGuestOrSigningError('System error 1272 has occurred'), true);
  assert.equal(networkDrives.isWin11SmbGuestOrSigningError('0x800704F8 / 3227320323 guest access blocked'), true);
  assert.equal(networkDrives.isWin11SmbGuestOrSigningError('RequireSecuritySignature / signing mismatch'), true);
  assert.equal(networkDrives.isWin11SmbGuestOrSigningError('directivas bloquean invitados no autenticados'), true);
  assert.equal(networkDrives.isWin11SmbGuestOrSigningError('Logon failure: unknown user name or bad password (1326)'), false);

  const runnerSrc = fs.readFileSync(path.join(ROOT, 'src', 'remote-script-runner.js'), 'utf8');
  assert.ok(runnerSrc.includes('taskkill.exe') && runnerSrc.includes("'/T'") && runnerSrc.includes("'/F'"));
});

test('v2.24.0: main.js sin recordAuditEntry/artQueueWorker, acciones remotas y Android OAuth callback', () => {
  const mainJs = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.equal(mainJs.includes('recordAuditEntry('), false, 'main.js no debe llamar a recordAuditEntry(');
  assert.equal(/\bartQueueWorker\b/.test(mainJs), false, 'main.js no debe referenciar artQueueWorker');
  for (const act of ['trigger_update', 'one_click_setup', 'configure_bridge']) {
    assert.ok(mainJs.includes(`'${act}'`), `VALID_REMOTE_ACTIONS debe incluir ${act}`);
  }

  const mainKt = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'visualcorp', 'letopremote', 'MainActivity.kt'),
    'utf8',
  );
  assert.ok(mainKt.includes('/mobile-auth-callback.html'), 'MainActivity.kt debe redirigir Google OAuth vía /mobile-auth-callback.html');

  const ndSrc = fs.readFileSync(path.join(ROOT, 'src', 'network-drives.js'), 'utf8');
  assert.ok(ndSrc.includes('Disco_${'), 'shareLocalFolderOverSmb debe normalizar unidades raíz como Disco_X');
});

test('v2.25.0: APK incluye FleetAdminClient, CustomTabs, SwipeRefresh, Flota y Cerrar sesión', () => {
  const gradle = fs.readFileSync(path.join(ROOT, 'android', 'app', 'build.gradle.kts'), 'utf8');
  assert.ok(gradle.includes('androidx.browser:browser:'));
  assert.ok(gradle.includes('androidx.swiperefreshlayout:swiperefreshlayout:'));

  const fleetKt = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'visualcorp', 'letopremote', 'FleetAdminClient.kt'),
    'utf8',
  );
  assert.ok(fleetKt.includes('get_admin_executive_summary_for_bridge'));
  assert.ok(fleetKt.includes('fleet_remote_scripts'));
  assert.ok(fleetKt.includes('printer_remote_commands'));

  const xml = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'layout', 'activity_main.xml'),
    'utf8',
  );
  assert.ok(xml.includes('@+id/navTabFlota'));
  assert.ok(xml.includes('@+id/swipeFlota'));
  assert.ok(xml.includes('@+id/btnSignOut'));
  assert.equal(xml.includes('@drawable/bg_card_subtle'), false, 'No referenciar drawable inexistente bg_card_subtle');

  const mainKt = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'visualcorp', 'letopremote', 'MainActivity.kt'),
    'utf8',
  );
  assert.ok(mainKt.includes('CustomTabsIntent'));
  assert.ok(mainKt.includes('MainTab.FLOTA'));
});
