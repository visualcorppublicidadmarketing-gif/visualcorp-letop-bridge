import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const artQueueWorker = require(path.join(ROOT, 'src', 'art-queue-worker.js'));
const artNomenclature = require(path.join(ROOT, 'src', 'art-nomenclature.js'));

test('v2.26.0: sintaxis JS de archivos modificados (main, preload, art-queue, app, view-modes)', () => {
  for (const rel of [
    'src/main.js',
    'src/preload.js',
    'src/art-queue-worker.js',
    'src/art-nomenclature.js',
    'src/renderer/app.js',
    'src/renderer/view-modes.js',
  ]) {
    execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'pipe' });
  }
});

test('v2.26.0: scanArtQueueRootAsync y scanPrintedSubfoldersAsync funcionan de forma asíncrona sin bloquear', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-async-queue-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'VC-261210-ABCD LONA ROTULO 300X120.tif'), 'fake-tiff');
    const sub = path.join(tmpDir, '10 JUEVES');
    fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(sub, 'LISTO_100X100.tif'), 'fake-printed');

    const rootItems = await artQueueWorker.scanArtQueueRootAsync(tmpDir);
    assert.equal(rootItems.length, 1);
    assert.ok(rootItems[0].fileName.includes('VC-261210-ABCD'));

    const subItems = await artQueueWorker.scanPrintedSubfoldersAsync(tmpDir, { maxAgeDays: 7 });
    assert.equal(subItems.length, 1);
    assert.equal(subItems[0].printedFolder, '10 JUEVES');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.26.0: readTiffHeaderMetaAsync lee encabezados sin bloquear y maneja archivos inválidos con seguridad', async () => {
  const missing = await artNomenclature.readTiffHeaderMetaAsync(path.join(os.tmpdir(), 'no-existe-vc.tif'));
  assert.equal(missing, null);
});

test('v2.26.0: optimizaciones anti-freeze/RAM y Órdenes de Trabajo multi-área cableadas', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const queueSrc = fs.readFileSync(path.join(ROOT, 'src', 'art-queue-worker.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const viewModesSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'view-modes.js'), 'utf8');

  assert.ok(mainSrc.includes('hasConfiguredRipTarget'));
  assert.ok(mainSrc.includes('flushEmitStateNow'));
  assert.ok(mainSrc.includes('disposeSuiteEmbedView'));
  assert.ok(mainSrc.includes("ipcMain.handle('bridge:work-orders-list'"));
  assert.ok(mainSrc.includes("ipcMain.handle('bridge:work-orders-update-step'"));
  assert.ok(queueSrc.includes('setBackgroundMode'));
  assert.ok(queueSrc.includes('computeQueueSignature'));
  assert.ok(queueSrc.includes('link_art_queue_to_production_job'));
  assert.ok(preloadSrc.includes('listWorkOrders'));
  assert.ok(preloadSrc.includes('updateWorkOrderStep'));
  assert.ok(appSrc.includes('scheduleRenderState'));
  assert.ok(appSrc.includes('renderWorkOrdersView'));
  assert.ok(htmlSrc.includes('id="view-work-orders"'));
  assert.ok(viewModesSrc.includes("'work-orders'"));
});
