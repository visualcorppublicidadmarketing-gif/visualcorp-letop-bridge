import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  computeWidgetBounds,
  filterJobsForDesigner,
  buildWidgetTiffFilename,
  extractOrderCodeFromFilename,
  normalizeWidgetConfig,
} = require('../src/designer-widget-model.js');

test('computeWidgetBounds posiciona top-right debajo de la X (offset >= 48px) y colapsa al borde', () => {
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
  const expanded = computeWidgetBounds({ workArea, position: 'top-right', expanded: true, topSafeOffset: 48 });
  assert.equal(expanded.y, 48);
  assert.equal(expanded.x + expanded.width, 1920);

  const collapsed = computeWidgetBounds({ workArea, position: 'top-right', expanded: false, peekWidth: 10, topSafeOffset: 48 });
  assert.equal(collapsed.width, 10);
  assert.equal(collapsed.x, 1910);
  assert.equal(collapsed.y, 48);

  const leftCenter = computeWidgetBounds({ workArea, position: 'left-center', expanded: true });
  assert.equal(leftCenter.x, 0);
  assert.ok(leftCenter.y >= 48);
});

test('normalizeWidgetConfig impone margen seguro mínimo para no tapar la X de ventanas', () => {
  const cfg = normalizeWidgetConfig({ position: 'top-right', topSafeOffset: 5, groups: [{ advisor: 'Vicky', designer: 'Jonathan' }] });
  assert.ok(cfg.topSafeOffset >= 36);
  assert.equal(cfg.groups[0].advisor, 'Vicky');
  assert.equal(cfg.groups[0].designer, 'Jonathan');
});

test('filterJobsForDesigner enruta automáticamente ventas de Vicky al grupo de Jonathan', () => {
  const jobs = [
    { jobId: '1', advisorName: 'Vicky Pérez', assignedDesigner: '' },
    { jobId: '2', advisorName: 'Esteban Nicola', assignedDesigner: 'María' },
    { jobId: '3', advisorName: 'Otra', assignedDesigner: 'Jonathan' },
  ];
  const jonathan = filterJobsForDesigner(jobs, {
    activeDesigner: 'Jonathan',
    groups: [{ advisor: 'Vicky', designer: 'Jonathan' }],
  });
  assert.deepEqual(jonathan.map((j) => j.jobId), ['1', '3']);

  const all = filterJobsForDesigner(jobs, { activeDesigner: 'Todos', groups: [] });
  assert.equal(all.length, 3);
});

test('buildWidgetTiffFilename y extractOrderCodeFromFilename conservan código VC-...', () => {
  const name = buildWidgetTiffFilename({
    materialCode: 'ec',
    batchName: 'Karina Spiderman',
    widthCm: 100,
    heightCm: 200,
    advisorName: 'Vicky',
    quantity: 2,
    code: 'VC-261224-C83CB3',
  });
  assert.equal(name, 'ec karina spiderman 100x200 vicky (2v) (VC-261224-C83CB3)');
  assert.equal(extractOrderCodeFromFilename(`${name}.tif`), 'VC-261224-C83CB3');
});

test('archivos del widget existen y mantienen bridge seguro', async () => {
  const html = await readFile(new URL('../src/renderer/designer-widget.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/renderer/designer-widget.css', import.meta.url), 'utf8');
  const js = await readFile(new URL('../src/renderer/designer-widget.js', import.meta.url), 'utf8');
  const preload = await readFile(new URL('../src/preload-widget.js', import.meta.url), 'utf8');
  assert.match(html, /Mis Diseños/);
  assert.match(html, /id="scopeBtn"/);
  assert.match(css, /backdrop-filter:\s*blur/);
  assert.match(js, /window\.designerWidget/);
  assert.match(js, /peek\?\.addEventListener\('mouseenter'/);
  assert.match(preload, /contextBridge\.exposeInMainWorld\('designerWidget'/);
  const winSrc = await readFile(new URL('../src/designer-widget-window.js', import.meta.url), 'utf8');
  assert.match(winSrc, /widgetWin\.setResizable\(true\);[\s\S]*?widgetWin\.setBounds\(bounds, false\);/);
  assert.match(winSrc, /isAdminUser/);
});
