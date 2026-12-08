import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import teamApi from '../src/team-directory.js';
import pinApi from '../src/tailscale-pin.js';
import scriptApi from '../src/remote-script-runner.js';
import printExpApi from '../src/printexp-parser.js';

test('VISUAL_CORP_TEAM incluye a los 12 integrantes confirmados y distingue estaciones de impresión', () => {
  const names = teamApi.VISUAL_CORP_TEAM.map((m) => m.name);
  for (const required of ['Vicky', 'Jonathan', 'Karla', 'Diana', 'Arianna', 'Esteban', 'Billy', 'Camila', 'Jefferson', 'Geovanny', 'Omar', 'Sandro']) {
    assert.ok(names.includes(required), `Falta ${required} en el directorio`);
  }
  assert.equal(teamApi.isPrinterStationRole('impresion_rip'), true);
  assert.equal(teamApi.isPrinterStationRole('corte_cnc_laser'), true);
  assert.equal(teamApi.isPrinterStationRole('ventas_atencion'), false);
  assert.equal(teamApi.isPrinterStationRole('diseno_grafico'), false);
  assert.equal(teamApi.findTeamMemberByName('karla')?.roleTitle, 'Asesor 2');
});

test('autoJoinTailscale conecta automáticamente sin PIN cuando autoEnrollEnabled está activo', async () => {
  const tailnetDnsSuffix = 'visualcorp-test.ts.net';
  const authKey = 'tskey-auth-synthetic-autoenroll-123';
  const requests = [];
  const starts = [];
  const online = { installed: true, backendState: 'Running', tailnetDnsSuffix };
  const fresh = { installed: true, backendState: 'NeedsLogin', canEnroll: true };

  const res = await pinApi.autoJoinTailscale({
    request: async (body) => {
      requests.push(body);
      if (body.action === 'status') return { ok: true, tailnetDnsSuffix, autoEnrollEnabled: true };
      return { ok: true, tailnetDnsSuffix, authKey };
    },
    getStatus: async () => fresh,
    install: async () => ({ ok: true }),
    start: async (opts) => starts.push(opts),
    waitForStatus: async () => online,
    isCurrent: () => true,
  });

  assert.equal(res.ok, true);
  assert.deepEqual(requests, [{ action: 'status' }, { action: 'auto_enroll', currentTailnetDnsSuffix: null }]);
  assert.deepEqual(starts, [{ authKey }]);
});

test('autoJoinTailscale respeta cuando autoEnrollEnabled está desactivado', async () => {
  const res = await pinApi.autoJoinTailscale({
    request: async () => ({ ok: true, tailnetDnsSuffix: 'visualcorp-test.ts.net', autoEnrollEnabled: false }),
    getStatus: async () => ({ installed: true, backendState: 'NeedsLogin', canEnroll: true }),
    install: async () => ({ ok: true }),
    start: async () => {},
    waitForStatus: async () => ({}),
    isCurrent: () => true,
  });

  assert.equal(res.ok, false);
  assert.equal(res.step, 'auto_enroll_disabled');
});

test('executeRemoteScript ejecuta PowerShell y CMD capturando stdout y exitCode sin dejar archivos', { skip: process.platform !== 'win32' }, async () => {
  const psRes = await scriptApi.executeRemoteScript({
    shell: 'powershell',
    scriptBody: 'Write-Output "VC_PS_OK_219"; exit 0',
    runAsAdmin: false,
    timeoutSeconds: 30,
  });
  assert.equal(psRes.status, 'completed');
  assert.equal(psRes.exitCode, 0);
  assert.match(psRes.stdout, /VC_PS_OK_219/);

  const cmdRes = await scriptApi.executeRemoteScript({
    shell: 'cmd',
    scriptBody: 'echo VC_CMD_OK_219',
    runAsAdmin: false,
    timeoutSeconds: 30,
  });
  assert.equal(cmdRes.status, 'completed');
  assert.equal(cmdRes.exitCode, 0);
  assert.match(cmdRes.stdout, /VC_CMD_OK_219/);
});

test('main.js persiste hardwareAuditHistory, filtra procesos genéricos no-RIP y consulta scripts remotos', () => {
  const mainSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'main.js'), 'utf8');
  assert.ok(mainSrc.includes('hardware-audit-history.json'));
  assert.ok(mainSrc.includes('isNonRipGenericProcess'));
  assert.ok(mainSrc.includes('claim_next_fleet_remote_script'));
  assert.ok(mainSrc.includes('autoEnrollTailscaleInBackground'));

  const parsed = printExpApi.parsePrintExpTelemetry('Print Progress: 48%\nPrint Length: 2.5 m');
  assert.equal(parsed.printProgress?.value, 48);
  assert.equal(parsed.printLength?.value, 2.5);
});
