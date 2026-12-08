import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const remoteScreenshot = await import('../src/remote-screenshot.js');
const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const commandId = '3f10486d-8ea2-4c67-9c2c-72db8fa04b52';
const captureTime = '2026-12-05T12:34:55.1234567Z';
const jpeg = 'data:image/jpeg;base64,/9j/2Q==';

// Load the production handlers without starting Electron or opening any Windows windows.
function readSection(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first, `Missing source section ${start}`);
  return source.slice(first, last);
}

const handlerSource = [
  readSection('const REMOTE_SCREENSHOT_MAX_LENGTH', 'const PRESENCE_INTERVAL_MS'),
  readSection('  async function capturePrinterScreenshot', '  async function executeSequenceById'),
  readSection('  async function sendAck', '  function recordCommandId'),
  readSection('  async function handleIncomingCommandSerial', '  async function sweepQueuedDurableCommands'),
].join('\n');

function bridgeFixture({
  screenshotSource = 'window',
  desktopScreenshot = true,
  publishResult = true,
  workerReady = true,
} = {}) {
  const effects = [];
  const controls = [
    { text: '&Pause', className: 'Button', controlId: 401, relX: 37, relY: 81, width: 74, height: 26, visible: true },
    ...[
      'Job Size:', 'Print Progress:', 'Print Length:', 'Print Time:', 'Print Speed:',
      'Print Direct:', 'X Margin:', 'X Pos:', 'Job History List:', 'Print Job List:',
      'Print Length: 22m', 'C:\\private\\order.prt',
    ].map((text) => ({ text, className: 'Static' })),
  ];
  const responses = {
    screenshot_window: { ok: true, source: screenshotSource, screenshotDataUrl: jpeg, width: 720, height: 405, capturedAt: captureTime },
    ...(desktopScreenshot
      ? { screenshot: { ok: true, source: 'desktop', screenshotDataUrl: jpeg, width: 1280, height: 720, capturedAt: captureTime } }
      : {}),
    diagnostics: { ok: workerReady, dpiAware: true },
    status_rip: { found: workerReady, uipiBlocked: workerReady, title: 'order.prt' },
    inspect_rip: { ok: true, capturedAt: captureTime, controls, window: { clientWidth: 1280, clientHeight: 720, title: 'order.prt' } },
  };
  const context = createContext({
    activeRemoteCommandId: commandId,
    activeRemoteCommandTarget: { targetId: 'target', printerId: 'printer' },
    activeCommandControllerDeviceId: '',
    connectionEpoch: 1,
    config: { targetId: 'target', printerId: 'printer', branchId: 'branch', deviceId: 'device', ripPresetId: 'printexp_hoson' },
    supabaseState: 'connected',
    workerReady,
    path,
    os: { hostname: () => 'bridge-test' },
    app: { getVersion: () => '2.12.2' },
    RIP_PRESETS: [{ id: 'printexp_hoson', targetProfile: { processName: 'PrintExp' } }],
    getTargetProfileParams: () => ({ processName: '', exePath: '', windowMatch: 'PrintExp' }),
    getCalibratedSummary: () => ({ play: true, pause_resume: true, cancel: false }),
    validateTelemetryRules: () => ({ ok: true }),
    ensureWin32Worker: async () => workerReady,
    enqueueWin32Action: async (run) => run(),
    captureWithDesktopFallback: remoteScreenshot.captureWithDesktopFallback,
    desktopCapturer: null,
    callWin32: async (request) => {
      effects.push({ type: 'worker', request });
      assert.ok(Object.hasOwn(responses, request.mode), `Unexpected worker mode ${request.mode}`);
      return responses[request.mode];
    },
    supabaseClient: {
      async rpc(name, input) {
        effects.push({ type: 'rpc', name, input });
        return { data: publishResult };
      },
    },
    transitionDurableCommand: async (id, fromStatuses, patch) => {
      effects.push({ type: 'durable', id, fromStatuses, patch });
      return true;
    },
    realtimeChannel: { state: 'joined', send: async (event) => effects.push({ type: 'broadcast', event }) },
    recordAudit: (entry) => effects.push({ type: 'audit', entry }),
    recordCommandId: () => true,
    isUuid: (id) => id === commandId,
    appendLog: () => {},
  });
  runInContext(handlerSource, context);
  return {
    effects,
    run: (action) => context.handleIncomingCommandSerial({
      id: commandId, action, source: 'web', targetPrinterId: 'printer', targetId: 'target', branchId: 'branch', deviceId: 'device',
    }, 1),
  };
}

function assertPrivateAck(effects, availableFlag, expected) {
  const durable = effects.find(({ type }) => type === 'durable');
  const broadcasts = effects.filter(({ type }) => type === 'broadcast');
  assert.equal(durable.patch.status, expected ? 'succeeded' : 'failed');
  assert.equal(durable.patch.ack_payload[availableFlag], expected);
  assert.equal(broadcasts.length, 1);
  assert.equal(broadcasts[0].event.event, 'ack');
  assert.equal(broadcasts[0].event.payload[availableFlag], expected);
  assert.ok(effects.some(({ type, entry }) => type === 'audit' && entry.ok === expected));
  assert.doesNotMatch(JSON.stringify([durable, ...broadcasts]), /data:image|screenshotDataUrl|workerSamplesMs|"controls"|order\.prt/);
}

test('publishes the isolated RIP image before acknowledging a remote screenshot', async () => {
  const { effects, run } = bridgeFixture();
  await run('capture_screenshot');
  const { request } = effects.find(({ type }) => type === 'worker');
  assert.equal(request.mode, 'screenshot_window');
  assert.equal(request.processName, 'PrintExp');
  const rpc = effects.find(({ type }) => type === 'rpc');
  assert.equal(rpc.name, 'publish_printer_screenshot');
  assert.equal(rpc.input.p_command_id, commandId);
  assert.equal(rpc.input.p_data_url, jpeg);
  assert.equal(rpc.input.p_width, 720);
  assert.equal(rpc.input.p_height, 405);
  assert.equal(rpc.input.p_captured_at, captureTime);
  assert.ok(effects.indexOf(rpc) < effects.findIndex(({ type }) => type === 'durable'));
  assertPrivateAck(effects, 'screenshotAvailable', true);
});

test('falls back to desktop screenshot when isolated RIP window is unavailable', async () => {
  for (const screenshotSource of ['window_screen', 'primary_screen']) {
    const { effects, run } = bridgeFixture({ screenshotSource });
    await run('capture_screenshot');
    const rpc = effects.find(({ type }) => type === 'rpc');
    assert.equal(rpc.name, 'publish_printer_screenshot');
    assert.equal(rpc.input.p_width, 1280);
    assert.equal(rpc.input.p_height, 720);
    assertPrivateAck(effects, 'screenshotAvailable', true);
  }
});

test('fails screenshot ACK when both RIP window and desktop capture are unavailable', async () => {
  const { effects, run } = bridgeFixture({ screenshotSource: 'window_screen', desktopScreenshot: false });
  await run('capture_screenshot');
  assert.ok(effects.every(({ type }) => type !== 'rpc'));
  assertPrivateAck(effects, 'screenshotAvailable', false);
});

test('fails the screenshot ACK when the private RPC rejects the upload', async () => {
  const { effects, run } = bridgeFixture({ publishResult: false });
  await run('capture_screenshot');
  assert.ok(effects.some(({ type }) => type === 'rpc'));
  assertPrivateAck(effects, 'screenshotAvailable', false);
});

test('publishes diagnostics privately and reports an unavailable worker', async () => {
  for (const workerReady of [true, false]) {
    const { effects, run } = bridgeFixture({ workerReady });
    await run('bridge_diagnostics');
    const rpc = effects.find(({ type }) => type === 'rpc');
    assert.equal(rpc.name, 'publish_printer_diagnostics');
    assert.equal(rpc.input.p_command_id, commandId);
    const report = rpc.input.p_diagnostics;
    assert.equal(report.workerActive, workerReady);
    assert.equal(report.targetFound, workerReady);
    assert.equal(report.workerSamplesMs.length, workerReady ? 3 : 0);
    assert.equal(report.workerAvgLatencyMs === null, !workerReady);
    assert.equal(report.cancelCalibrated, false);
    assert.doesNotMatch(JSON.stringify(report), /order\.prt/);
    assertPrivateAck(effects, 'diagnosticsAvailable', true);
  }
});

test('remote inspection keeps control geometry and recognized labels, omitting job values', async () => {
  const { effects, run } = bridgeFixture();
  await run('inspect_app');
  const rpc = effects.find(({ type }) => type === 'rpc');
  assert.equal(rpc.name, 'publish_printer_inspection');
  assert.equal(rpc.input.p_command_id, commandId);
  const report = rpc.input.p_inspection;
  assert.equal(report.capturedAt, '2026-12-05T12:34:55.123Z');
  assert.equal(report.controls[0].relX, 37);
  assert.equal(report.controls[0].controlId, 401);
  const labels = Array.from(report.controls, ({ label }) => label);
  assert.deepEqual(labels, [
    'pause', 'job size', 'print progress', 'print length', 'print time', 'print speed',
    'print direct', 'x margin', 'x pos', 'job history list', 'print job list', '', '',
  ]);
  assert.doesNotMatch(JSON.stringify(report), /22m|order\.prt/);
  assertPrivateAck(effects, 'inspectionAvailable', true);
});
