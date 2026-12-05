import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import dailyPrintLog from '../src/daily-print-log.js';

const { createDailyPrintLog } = dailyPrintLog;
const scope = { printerId: 'test-printer', profileId: 'test-profile' };
const date = '2026-12-05';

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-print-log-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'daily-print-log.json');
  return { file, log: createDailyPrintLog(file) };
}

function sample(second, values = {}, overrides = {}) {
  return {
    ...scope,
    printerName: 'Impresora de prueba',
    captureState: 'captured',
    telemetry: {
      statusHint: 'printing',
      capturedAt: new Date(2026, 11, 5, 12, 0, second).toISOString(),
      windowTitle: 'Ventana de prueba',
      activeJobTitle: 'archivo-de-prueba.tiff',
      progressPercent: 0,
      ...values,
    },
    ...overrides,
  };
}

test('only records captured print activity and keeps the window title independent', (t) => {
  const { log } = fixture(t);
  assert.equal(log.observe(sample(1, {}, { captureState: 'failed' })), null);
  assert.equal(log.observe(sample(2, { statusHint: 'idle' })), null);
  assert.equal(log.observe(sample(3, { statusHint: 'paused' })), null);
  assert.equal(log.observe(sample(4, { capturedAt: null })), null);
  assert.equal(log.observe(sample(5, {}, { profileId: '' })), null);
  assert.deepEqual(log.list({ ...scope, date }), []);

  const entry = log.observe(sample(6, {
    windowTitle: 'titulo-de-ventana.pdf', activeJobTitle: 'TITULO-DE-VENTANA.PDF',
  }));
  assert.equal(entry.jobFile, null);
  assert.equal(entry.windowTitle, 'titulo-de-ventana.pdf');
  assert.equal(entry.progressPercent, 0);
  assert.equal(entry.confirmation, 'unconfirmed');
});

test('merges repeat captures and incomplete readings across a restart', (t) => {
  const { file, log } = fixture(t);
  const first = log.observe(sample(1));
  assert.equal(log.observe(sample(2)), null);
  assert.equal(log.observe(sample(3, { statusHint: 'ready' }, { captureState: 'disabled' })), null);
  const reopened = createDailyPrintLog(file);
  assert.equal(reopened.observe(sample(4, { progressPercent: 100 })).id, first.id);
  assert.equal(reopened.observe(sample(5, {
    activeJobTitle: null, windowTitle: null, progressPercent: null, statusHint: 'paused',
  })).id, first.id);
  assert.equal(reopened.observe(sample(4, { progressPercent: 50 })), null);
  assert.equal(reopened.observe(sample(7, { progressPercent: null, statusHint: 'paused' })), null);
  const stored = reopened.list({ ...scope, date });
  assert.equal(stored.length, 1);
  assert.equal(stored[0].jobFile, 'archivo-de-prueba.tiff');
  assert.equal(stored[0].progressPercent, 100);
  assert.equal(stored[0].confirmation, 'unconfirmed');
});

test('separates printer, profile, local day, and distinctly observed print activity', (t) => {
  const { file, log } = fixture(t);
  const first = log.observe(sample(1));
  assert.equal(log.observe(sample(2, { statusHint: 'ready' })), null);

  const reopened = createDailyPrintLog(file);
  assert.notEqual(reopened.observe(sample(3)).id, first.id);
  const different = reopened.observe(sample(4, {
    jobFile: 'C:\\fixture\\otro-archivo.prt', activeJobTitle: 'Ventana de prueba',
  }));
  assert.equal(different.jobFile, 'otro-archivo.prt');
  reopened.observe(sample(5, {}, { printerId: 'other-printer' }));
  reopened.observe(sample(6, {}, { profileId: 'other-profile' }));
  reopened.observe(sample(7, { capturedAt: new Date(2026, 11, 6, 0, 0, 0).toISOString() }));

  assert.equal(reopened.list({ ...scope, date }).length, 3);
  assert.equal(reopened.list({ ...scope, date })[0].id, different.id);
  assert.equal(reopened.list({ ...scope, printerId: 'other-printer', date }).length, 1);
  assert.equal(reopened.list({ ...scope, profileId: 'other-profile', date }).length, 1);
  assert.equal(reopened.list({ ...scope, date: '2026-12-06' }).length, 1);
});

test('keeps the last good file if the atomic replacement fails and can retry', (t) => {
  const { file, log } = fixture(t);
  log.observe(sample(1));
  const initial = fs.readFileSync(file, 'utf8');
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('simulated disk error'); });
  assert.throws(() => log.observe(sample(2, { progressPercent: 50 })), /simulated disk error/);
  assert.equal(fs.readFileSync(file, 'utf8'), initial);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), [path.basename(file)]);
  assert.equal(log.list({ ...scope, date })[0].progressPercent, 0);
  rename.mock.restore();
  assert.equal(log.observe(sample(2, { progressPercent: 50 })).progressPercent, 50);
});

test('preserves the contents of a damaged history file', (t) => {
  const { file, log } = fixture(t);
  fs.writeFileSync(file, '{ corrupted');
  assert.throws(() => log.observe(sample(1)), SyntaxError);
  assert.throws(() => log.list({ ...scope, date }), SyntaxError);
  assert.equal(fs.readFileSync(file, 'utf8'), '{ corrupted');
});
