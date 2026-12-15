import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const {
  SUPERADMIN_EMAIL,
  SUPPORTED_REMOTE_SHELLS,
  SUPPORTED_EXECUTION_MODES,
  normalizeRemoteShell,
  isSuperadminEmail,
  canSenderDispatchToTarget,
  validateRemoteScriptDispatch,
  executeRemoteScript,
} = require('../src/remote-script-runner');

test('v2.30.0 normalizeRemoteShell and validateRemoteScriptDispatch cover all platforms and execution modes', () => {
  assert.deepEqual(SUPPORTED_REMOTE_SHELLS, [
    'powershell',
    'powershell_user',
    'cmd',
    'cmd_user',
    'bat',
    'python',
    'node',
  ]);
  assert.deepEqual(SUPPORTED_EXECUTION_MODES, ['immediate', 'scheduled', 'user_prompt']);
  assert.equal(normalizeRemoteShell('bat'), 'bat');
  assert.equal(normalizeRemoteShell('unknown'), 'powershell');

  const imm = validateRemoteScriptDispatch({
    shell: 'bat',
    executionMode: 'immediate',
    scriptBody: 'echo hola',
  });
  assert.equal(imm.ok, true);
  assert.equal(imm.runAsAdmin, true);

  const userMode = validateRemoteScriptDispatch({
    shell: 'powershell_user',
    executionMode: 'user_prompt',
    scriptBody: 'Write-Output "ok"',
  });
  assert.equal(userMode.ok, true);
  assert.equal(userMode.runAsAdmin, false);
  assert.equal(userMode.executionMode, 'user_prompt');

  const badSched = validateRemoteScriptDispatch({
    shell: 'cmd',
    executionMode: 'scheduled',
    scheduledFor: '',
    scriptBody: 'ver',
  });
  assert.equal(badSched.ok, false);

  const pastSched = validateRemoteScriptDispatch({
    shell: 'cmd',
    executionMode: 'scheduled',
    scheduledFor: new Date(Date.now() - 3600_000).toISOString(),
    scriptBody: 'ver',
  });
  assert.equal(pastSched.ok, false);

  const futureSched = validateRemoteScriptDispatch({
    shell: 'python',
    executionMode: 'scheduled',
    scheduledFor: new Date(Date.now() + 3600_000).toISOString(),
    scriptBody: 'print(1)',
  });
  assert.equal(futureSched.ok, true);
  assert.ok(futureSched.scheduledFor);
});

test('v2.30.0 superadmin guard protects estebanico10@gmail.com devices from other senders', () => {
  assert.equal(SUPERADMIN_EMAIL, 'estebanico10@gmail.com');
  assert.equal(isSuperadminEmail('Estebanico10@gmail.com '), true);
  assert.equal(isSuperadminEmail('otro-admin@gmail.com'), false);

  const superIds = new Set(['6125555e-80f3-4975-a6e4-b6e858f7d6d7']);

  // Another admin CANNOT target Esteban's PC (by ownerEmail or deviceId)
  const blockedByEmail = canSenderDispatchToTarget({
    senderEmail: 'otro-admin@visualcorp.ec',
    targetOwnerEmail: 'estebanico10@gmail.com',
    targetDeviceId: '11111111-1111-1111-1111-111111111111',
  });
  assert.equal(blockedByEmail.allowed, false);

  const blockedById = canSenderDispatchToTarget({
    senderEmail: 'otro-admin@visualcorp.ec',
    targetOwnerEmail: '',
    targetDeviceId: '6125555e-80f3-4975-a6e4-b6e858f7d6d7',
    superadminDeviceIds: superIds,
  });
  assert.equal(blockedById.allowed, false);

  // Another admin CAN target Camila's or another user's PC
  const allowedOther = canSenderDispatchToTarget({
    senderEmail: 'otro-admin@visualcorp.ec',
    targetOwnerEmail: 'camila@visualcorp.ec',
    targetDeviceId: '40004c8e-426d-40de-bfde-e85bca6a4455',
    superadminDeviceIds: superIds,
  });
  assert.equal(allowedOther.allowed, true);

  // Esteban CAN target both his own PC and everyone else's PC
  assert.equal(
    canSenderDispatchToTarget({
      senderEmail: 'estebanico10@gmail.com',
      targetOwnerEmail: 'estebanico10@gmail.com',
      targetDeviceId: '6125555e-80f3-4975-a6e4-b6e858f7d6d7',
      superadminDeviceIds: superIds,
    }).allowed,
    true
  );
  assert.equal(
    canSenderDispatchToTarget({
      senderEmail: 'estebanico10@gmail.com',
      targetOwnerEmail: 'camila@visualcorp.ec',
      targetDeviceId: '40004c8e-426d-40de-bfde-e85bca6a4455',
      superadminDeviceIds: superIds,
    }).allowed,
    true
  );
});

test('v2.30.0 executeRemoteScript executes cmd_user, bat, and node scripts cleanly', async () => {
  const cmdRes = await executeRemoteScript({
    shell: 'cmd_user',
    scriptBody: 'echo V230-CMD-OK',
    runAsAdmin: true,
    timeoutSeconds: 20,
  });
  assert.equal(cmdRes.status, 'completed');
  assert.equal(cmdRes.exitCode, 0);
  assert.match(cmdRes.stdout, /V230-CMD-OK/);

  const batRes = await executeRemoteScript({
    shell: 'bat',
    scriptBody: 'echo V230-BAT-OK',
    runAsAdmin: false,
    timeoutSeconds: 20,
  });
  assert.equal(batRes.status, 'completed');
  assert.equal(batRes.exitCode, 0);
  assert.match(batRes.stdout, /V230-BAT-OK/);

  const nodeRes = await executeRemoteScript({
    shell: 'node',
    scriptBody: 'console.log("V230-NODE-OK");',
    runAsAdmin: false,
    timeoutSeconds: 20,
  });
  assert.equal(nodeRes.status, 'completed');
  assert.equal(nodeRes.exitCode, 0);
  assert.match(nodeRes.stdout, /V230-NODE-OK/);
});

test('v2.30.0 wiring in main.js, preload.js, index.html, and app.js', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');

  assert.match(mainSrc, /bridge:force-restart-and-update/);
  assert.match(mainSrc, /bridge:respond-remote-script-prompt/);
  assert.match(mainSrc, /canSenderDispatchToTarget/);
  assert.match(preloadSrc, /forceRestartAndUpdate/);
  assert.match(preloadSrc, /respondRemoteScriptPrompt/);
  assert.match(preloadSrc, /onRemoteScriptPrompt/);

  assert.match(htmlSrc, /id="forceRestartUpdateBtn"/);
  assert.match(htmlSrc, /id="sidebarRestartUpdateBtn"/);
  assert.match(htmlSrc, /id="remoteScriptExecModeSelect"/);
  assert.match(htmlSrc, /id="remoteScriptCopyBtn"/);
  assert.match(htmlSrc, /id="remoteScriptPasteBtn"/);
  assert.match(htmlSrc, /id="remoteScriptApprovalModalOverlay"/);

  assert.match(appSrc, /forceRestartAndUpdate/);
  assert.match(appSrc, /respondRemoteScriptPrompt/);
  assert.match(appSrc, /openRemoteScriptApprovalModal/);
});
