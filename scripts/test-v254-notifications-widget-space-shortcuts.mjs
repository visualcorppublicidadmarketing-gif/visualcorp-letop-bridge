import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const { detectNewPendingArtsForPrinter } = require(path.join(ROOT, 'src', 'art-queue-worker.js'));

test('v2.54.0 detectNewPendingArtsForPrinter avoids initial flood and alerts only new pending arts', () => {
  const first = detectNewPendingArtsForPrinter({
    previousKeys: new Set(),
    initialized: false,
    items: [
      { fileKey: 'k1', status: 'pending', jobTitle: 'Lona 1' },
      { fileKey: 'k2', status: 'printed', jobTitle: 'Ya impreso' },
    ],
  });
  assert.equal(first.initialized, true);
  assert.equal(first.newItems.length, 0, 'En arranque inicial no debe notificar existentes');
  assert.ok(first.nextKeys.has('k1'));
  assert.equal(first.nextKeys.has('k2'), false);

  const second = detectNewPendingArtsForPrinter({
    previousKeys: first.nextKeys,
    initialized: true,
    items: [
      { fileKey: 'k1', status: 'pending', jobTitle: 'Lona 1' },
      { fileKey: 'k3', status: 'pending', jobTitle: 'Vinil Nuevo' },
      { fileKey: 'k4', status: 'printed', jobTitle: 'Impreso Nuevo' },
    ],
  });
  assert.equal(second.newItems.length, 1);
  assert.equal(second.newItems[0].fileKey, 'k3');

  const third = detectNewPendingArtsForPrinter({
    previousKeys: second.nextKeys,
    initialized: true,
    items: [
      { fileKey: 'k1', status: 'pending', jobTitle: 'Lona 1' },
      { fileKey: 'k3', status: 'pending', jobTitle: 'Vinil Nuevo' },
    ],
  });
  assert.equal(third.newItems.length, 0, 'No debe repetir notificaciones de trabajos ya conocidos');
});

test('v2.54.0 designer widget integrates returned arts, search bar, and open-queue button', () => {
  const widgetWin = fs.readFileSync(path.join(ROOT, 'src', 'designer-widget-window.js'), 'utf8');
  const preloadWidget = fs.readFileSync(path.join(ROOT, 'src', 'preload-widget.js'), 'utf8');
  const widgetHtml = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'designer-widget.html'), 'utf8');
  const widgetJsPath = path.join(ROOT, 'src', 'renderer', 'designer-widget.js');
  execFileSync(process.execPath, ['--check', widgetJsPath], { stdio: 'pipe' });
  const widgetCss = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'designer-widget.css'), 'utf8');

  assert.ok(widgetWin.includes('async function listReturnedArts()'));
  assert.ok(widgetWin.includes('async function markArtFixed('));
  assert.ok(preloadWidget.includes('listReturnedArts'));
  assert.ok(preloadWidget.includes('onReturnedArtsUpdated'));
  assert.ok(widgetHtml.includes('id="returnedSection"'));
  assert.ok(widgetHtml.includes('id="widgetSearchInput"'));
  assert.ok(widgetHtml.includes('id="openArtQueueBtn"'));
  assert.ok(widgetCss.includes('.dw-peek-dot.has-returned'));
});

test('v2.54.0 Storage Health panel, printer notifications, and shortcuts help modal wiring', () => {
  const main = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');

  assert.ok(main.includes('bridge:new-print-arts-alert'));
  assert.ok(main.includes("ipcMain.handle('widget:list-returned-arts'"));
  assert.ok(preload.includes('onFocusArtQueue'));
  assert.ok(preload.includes('onNewPrintArtsAlert'));
  assert.match(html, /v2\.5[4-9]\.\d+/);
  assert.ok(html.includes('id="settingsStorageHealthCard"'));
  assert.ok(html.includes('id="settingsArtCacheMaxMbSelect"'));
  assert.ok(html.includes('id="settingsArtCacheRetentionSelect"'));
  assert.ok(html.includes('id="settingsNotifyNewPrintArtsToggle"'));
  assert.ok(html.includes('id="shortcutsHelpModalOverlay"'));
  assert.ok(app.includes('refreshStorageHealthPanel'));
  assert.ok(app.includes('is-kbd-focused'));
  assert.ok(css.includes('.art-card.is-kbd-focused'));
  assert.ok(css.includes('.storage-health-grid'));
});
