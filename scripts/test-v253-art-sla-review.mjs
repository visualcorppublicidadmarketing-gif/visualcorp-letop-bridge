import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const {
  parseDeliveryTimeMinutes,
  evaluateArtDeliverySla,
  getArtReviewState,
} = require(path.join(ROOT, 'src', 'renderer', 'art-queue-pro.js'));

test('v2.53.0 parseDeliveryTimeMinutes parses workshop delivery time formats', () => {
  assert.equal(parseDeliveryTimeMinutes('10AM'), 600);
  assert.equal(parseDeliveryTimeMinutes('10:30 AM'), 630);
  assert.equal(parseDeliveryTimeMinutes('2:15PM'), 855);
  assert.equal(parseDeliveryTimeMinutes('14:30'), 870);
  assert.equal(parseDeliveryTimeMinutes('16H'), 960);
  assert.equal(parseDeliveryTimeMinutes('16H30'), 990);
  assert.equal(parseDeliveryTimeMinutes('sin hora'), null);
  assert.equal(parseDeliveryTimeMinutes('10'), null);
});

test('v2.53.0 evaluateArtDeliverySla classifies overdue, critical, soon, ok, and printed', () => {
  const baseNow = new Date(2026, 11, 29, 10, 0, 0, 0).getTime();

  assert.equal(
    evaluateArtDeliverySla({ status: 'printed', deliveryTimeText: '9AM' }, baseNow),
    null
  );
  assert.equal(
    evaluateArtDeliverySla({ status: 'pending', deliveryTimeText: '' }, baseNow),
    null
  );

  const overdue = evaluateArtDeliverySla({ status: 'pending', deliveryTimeText: '9:30AM' }, baseNow);
  assert.equal(overdue.level, 'overdue');
  assert.ok(overdue.label.includes('Atrasado'));

  const critical = evaluateArtDeliverySla(
    { status: 'pending', deliveryTimeText: '10:25AM', printTimeForecast: { estimatedSeconds: 1200 } },
    baseNow
  );
  assert.equal(critical.level, 'critical');
  assert.ok(critical.label.includes('Riesgo atraso'));

  const soon = evaluateArtDeliverySla(
    { status: 'pending', deliveryTimeText: '10:40AM', printTimeForecast: { estimatedSeconds: 600 } },
    baseNow
  );
  assert.equal(soon.level, 'soon');

  const ok = evaluateArtDeliverySla(
    { status: 'pending', deliveryTimeText: '3:00PM', printTimeForecast: { estimatedSeconds: 600 } },
    baseNow
  );
  assert.equal(ok.level, 'ok');
});

test('v2.53.0 getArtReviewState normalizes review status, reason, and notes', () => {
  const empty = getArtReviewState({});
  assert.equal(empty.status, 'none');
  assert.deepEqual(empty.notes, []);

  const rejected = getArtReviewState({
    tiffMeta: {
      review: {
        status: 'rejected',
        reason: 'RGB detectado',
        updatedBy: 'Esteban',
        notes: [{ id: 'n1', text: 'Corregir perfil', author: 'Esteban' }, { id: 'n2', text: '   ' }],
      },
    },
  });
  assert.equal(rejected.status, 'rejected');
  assert.equal(rejected.reason, 'RGB detectado');
  assert.equal(rejected.notes.length, 1);
});

test('v2.53.0 wiring across worker, main, preload, index.html, app.js, and styles.css', () => {
  const worker = fs.readFileSync(path.join(ROOT, 'src', 'art-queue-worker.js'), 'utf8');
  const main = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');

  assert.ok(worker.includes('async function updateArtReview('), 'worker debe exponer updateArtReview');
  assert.ok(main.includes("ipcMain.handle('bridge:update-art-review'"), 'main debe registrar bridge:update-art-review');
  assert.ok(preload.includes('updateArtReview'), 'preload debe exponer updateArtReview');
  assert.match(html, /v2\.5[3-9]\.\d+/, 'index.html debe reflejar v2.53.0 o superior');
  assert.ok(html.includes('Impresos 60d'), 'Debe actualizar etiqueta a Impresos 60d');
  assert.ok(html.includes('id="artReviewModalOverlay"'), 'Debe incluir modal de revisión y notas');
  assert.ok(html.includes('data-quick-chip="sla"'), 'Debe incluir filtro rápido Riesgo SLA');
  assert.ok(html.includes('data-quick-chip="approved"'), 'Debe incluir filtro rápido Aprobados');
  assert.ok(html.includes('data-quick-chip="rejected"'), 'Debe incluir filtro rápido Devueltos');
  assert.ok(app.includes('actWrap.appendChild(fixTiffBtn)'), 'Bug en renderArtTable corregido (actWrap)');
  assert.ok(app.includes('evaluateArtDeliverySla'), 'app.js debe calcular SLA en tiempo real');
  assert.ok(css.includes('.art-tag.is-sla-critical'), 'styles.css debe estilizar alerta SLA crítica');
  assert.ok(css.includes('.art-card.is-art-rejected'), 'styles.css debe estilizar artes devueltos');
});
