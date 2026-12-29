import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const { parseArtFilename, resolveOriginTags } = require('../src/art-nomenclature.js');
const { createPrintTimeLearner } = require('../src/print-time-learner.js');

test('v2.59.0 parseArtFilename converts m/mm/cm units and detects operational flags', () => {
  const mArt = parseArtFilename('VN FACHADA TIENDA 2,40x1,20 mts KARLA 2V espejo doble tinta 8p 3 paños instalacion.tif');
  assert.equal(mArt.dimensionUnit, 'm');
  assert.equal(mArt.widthCm, 240);
  assert.equal(mArt.heightCm, 120);
  assert.equal(mArt.copies, 2);
  assert.equal(mArt.isMirror, true);
  assert.equal(mArt.isDoubleInk, true);
  assert.equal(mArt.passCount, 8);
  assert.equal(mArt.panelCount, 3);
  assert.equal(mArt.deliveryMode, 'instalacion');
  assert.ok(mArt.parseConfidence >= 80, `Expected high confidence, got ${mArt.parseConfidence}`);
  assert.ok(mArt.suggestedStandardName.includes('240x120'));

  const mmArt = parseArtFilename('EC REIMP LETRERO 1200x800mm GONZALO envio.tif');
  assert.equal(mmArt.dimensionUnit, 'mm');
  assert.equal(mmArt.widthCm, 120);
  assert.equal(mmArt.heightCm, 80);
  assert.equal(mmArt.isReprint, true);
  assert.equal(mmArt.deliveryMode, 'envio');

  const origin = resolveOriginTags({ parsed: mArt, sourceHostname: 'DISENO1' });
  assert.ok(origin.tags.includes('Espejo'));
  assert.ok(origin.tags.includes('Doble tinta'));
  assert.ok(origin.tags.includes('8 pasadas'));
  assert.ok(origin.tags.includes('3 paños'));
  assert.ok(origin.tags.includes('Instalación'));
});

test('v2.59.0 print-time-learner applies carriage geometry, passCount, doubleInk, and outlier clamping', () => {
  const learner = createPrintTimeLearner();
  const wide = learner.estimateArtDuration({ materialCode: 'VN', widthCm: 150, heightCm: 100, copies: 1, rollWidthCm: 160 });
  const narrow = learner.estimateArtDuration({ materialCode: 'VN', widthCm: 50, heightCm: 300, copies: 1, rollWidthCm: 160 });
  assert.ok(wide && narrow);
  assert.ok(narrow.estimatedSeconds > wide.estimatedSeconds, 'Narrow strip should take longer per m² than wide print');

  const fast4p = learner.estimateArtDuration({ materialCode: 'EC', totalSqm: 2, passCount: 4 });
  const slow8p = learner.estimateArtDuration({ materialCode: 'EC', totalSqm: 2, passCount: 8 });
  const doubleInk = learner.estimateArtDuration({ materialCode: 'EC', totalSqm: 2, passCount: 6, isDoubleInk: true });
  assert.ok(slow8p.estimatedSeconds > fast4p.estimatedSeconds);
  assert.ok(doubleInk.estimatedSeconds > fast4p.estimatedSeconds);
  assert.equal(fast4p.confidence, 'low');

  // Seed 4 normal samples (~10 m²/h) then feed a huge outlier (0.5 m²/h from a pause)
  for (let i = 0; i < 4; i += 1) {
    learner.hydrateFromFleetSessions([{
      id: `ok-${i}`,
      printer_id: 'p1',
      material_code: 'VN',
      speed_mode: 'normal',
      direction_mode: 'bidirect',
      total_sqm: 1,
      elapsed_seconds: 360,
      completed_at: `2026-12-29T10:0${i}:00Z`,
    }]);
  }
  const before = learner.getLearnedRate({ printerId: 'p1', materialCode: 'VN', speedMode: 'normal', directionMode: 'bidirect' }).sqmPerHour;
  learner.hydrateFromFleetSessions([{
    id: 'outlier-pause',
    printer_id: 'p1',
    material_code: 'VN',
    speed_mode: 'normal',
    direction_mode: 'bidirect',
    total_sqm: 0.5,
    elapsed_seconds: 3600,
    completed_at: '2026-12-29T11:30:00Z',
  }]);
  const after = learner.getLearnedRate({ printerId: 'p1', materialCode: 'VN', speedMode: 'normal', directionMode: 'bidirect' }).sqmPerHour;
  assert.ok(after > before * 0.75, `Outlier should be clamped; before=${before}, after=${after}`);
});

test('v2.59.0 renderer wires linear sRGB alpha ink estimator, inactive animation pause, and fleet virtualization', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');

  assert.ok(appJs.includes('function srgbToLinear('));
  assert.ok(appJs.includes('canvas_srgb_gcr_v2'));
  assert.ok(appJs.includes('if (a < 0.06) continue;'));
  assert.ok(appJs.includes('vc-window-inactive'));
  assert.ok(css.includes('.fleet-node-card'));
  assert.ok(css.includes('body.vc-window-inactive'));
});
