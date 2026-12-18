import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('v2.47.0 styles.css removes per-frame blur overdraw and enables CSS virtualization', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  assert.equal(css.includes('backdrop-filter: blur(18px)'), false, 'No debe aplicar blur(18px) costoso a tarjetas');
  assert.ok(css.includes('contain: strict;'), 'El fondo aurora debe usar contain: strict');
  assert.ok(css.includes('content-visibility: auto;'), 'Las tarjetas y filas deben virtualizarse con content-visibility: auto');
  assert.ok(css.includes('will-change: transform, opacity;'), 'El cursor debe animar solo propiedades GPU');
  assert.equal(css.includes('will-change: transform, width, height, opacity;'), false, 'El cursor no debe mutar width/height');
  assert.ok(css.includes('body.is-window-hidden *'), 'Debe pausar animaciones cuando la ventana está oculta');
  assert.ok(css.includes('.art-load-more-bar'), 'Debe estilizar barra de carga progresiva');
});

test('v2.47.0 ui-shell.js avoids duplicate spotlight, caches cursor target, and pauses when hidden', () => {
  const shellPath = path.join(ROOT, 'src', 'renderer', 'ui-shell.js');
  execFileSync(process.execPath, ['--check', shellPath], { stdio: 'pipe' });

  const shellSrc = fs.readFileSync(shellPath, 'utf8');
  assert.equal(shellSrc.includes('--mx'), false, 'ui-shell.js no debe duplicar spotlight --mx');
  assert.ok(shellSrc.includes('lastCursorTarget'), 'Debe cachear lastCursorTarget para evitar .closest() repetido');
  assert.ok(shellSrc.includes('visibilitychange'), 'Debe pausar cuando el documento queda oculto');
  assert.ok(shellSrc.includes('is-window-hidden'), 'Debe aplicar is-window-hidden al body');
});

test('v2.47.0 app.js implements progressive Art Queue batches, async thumbs, idle ink, and rect cache', () => {
  const appPath = path.join(ROOT, 'src', 'renderer', 'app.js');
  execFileSync(process.execPath, ['--check', appPath], { stdio: 'pipe' });

  const appSrc = fs.readFileSync(appPath, 'utf8');
  assert.ok(appSrc.includes('cachedRect'), 'initCardSpotlight debe cachear getBoundingClientRect()');
  assert.ok(appSrc.includes("img.decoding = 'async'"), 'Miniaturas deben usar decoding async');
  assert.ok(appSrc.includes('requestIdleCallback'), 'Cálculo de tinta debe diferirse con requestIdleCallback');
  assert.ok(appSrc.includes('ART_QUEUE_BATCH_SIZE'), 'Cola de Artes debe renderizar por lotes progresivos');
  assert.ok(appSrc.includes('IntersectionObserver'), 'Cola de Artes debe cargar lotes automáticamente al hacer scroll');
  assert.ok(appSrc.includes('artQueueSearchDebounceTimer'), 'Búsqueda de Cola de Artes debe tener debounce');
  assert.ok(appSrc.includes('item?.thumbDataUrl && img.src !== item.thumbDataUrl'), 'openArtPreviewModal debe tener fallback thumbDataUrl');
});

test('v2.47.0 capture-screenshot desktopCapturer fallback and complete Light Mode fixes', () => {
  const mainPath = path.join(ROOT, 'src', 'main.js');
  execFileSync(process.execPath, ['--check', mainPath], { stdio: 'pipe' });
  const mainSrc = fs.readFileSync(mainPath, 'utf8');
  assert.ok(mainSrc.includes("source: 'desktop_fallback'"), 'capture-screenshot debe incluir respaldo desktopCapturer');

  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  const lightFixes = [
    "body[data-theme='light'] .art-mat-chip",
    "body[data-theme='light'] .fleet-printer-card.is-selected",
    "body[data-theme='light'] .fleet-active-job-bar",
    "body[data-theme='light'] .daily-period-tabs",
    "body[data-theme='light'] .calib-coords",
    "body[data-theme='light'] .sequence-builder",
    "body[data-theme='light'] .hw-rec-buy",
    "body[data-theme='light'] .net-metric-box",
    "body[data-theme='light'] .smb-quick-bar",
    "body[data-theme='light'] .pkg-card",
    "body[data-theme='light'] .preview-stage",
  ];
  for (const rule of lightFixes) {
    assert.ok(css.includes(rule), `Falta cobertura Light Mode requerida en styles.css: ${rule}`);
  }
});
