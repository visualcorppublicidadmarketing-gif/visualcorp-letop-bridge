import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const {
  isSuspiciousEmptyRootScan,
  buildDailySummaries,
  enforceThumbCacheBudget,
} = require(path.join(ROOT, 'src', 'art-queue-worker.js'));

const {
  buildStandaloneArtRegistryHtml,
  buildArtRegistryCsv,
  buildArtRegistryJson,
} = require(path.join(ROOT, 'src', 'report-exporter.js'));

test('v2.51.0 isSuspiciousEmptyRootScan blocks transient empty SMB/WebDAV drops', () => {
  assert.equal(
    isSuspiciousEmptyRootScan({ previousPendingCount: 5, rawFilesCount: 0, matchedSubfolderCount: 0 }),
    true
  );
  assert.equal(
    isSuspiciousEmptyRootScan({ previousPendingCount: 2, rawFilesCount: 0, matchedSubfolderCount: 1 }),
    false
  );
  assert.equal(
    isSuspiciousEmptyRootScan({ previousPendingCount: 1, rawFilesCount: 0, matchedSubfolderCount: 0 }),
    false
  );
  assert.equal(
    isSuspiciousEmptyRootScan({ previousPendingCount: 6, rawFilesCount: 3, matchedSubfolderCount: 0 }),
    false
  );
});

test('v2.51.0 buildDailySummaries aggregates daily totals and preserves prior dates', () => {
  const existing = {
    '2026-11-01': { total: 4, pending: 0, printed: 4, copies: 10, totalSqm: 12.5, byMaterial: { EC: 12.5 } },
  };
  const items = [
    { queueDate: '2026-12-28', status: 'printed', materialCode: 'EC', widthCm: 100, heightCm: 200, copies: 2 },
    { queueDate: '2026-12-28', status: 'pending', materialCode: 'VN', widthCm: 100, heightCm: 100, copies: 3 },
  ];
  const merged = buildDailySummaries(items, existing);
  assert.equal(merged['2026-11-01'].totalSqm, 12.5, 'Debe conservar resúmenes de meses anteriores');
  assert.equal(merged['2026-12-28'].total, 2);
  assert.equal(merged['2026-12-28'].printed, 1);
  assert.equal(merged['2026-12-28'].pending, 1);
  assert.equal(merged['2026-12-28'].copies, 5);
  assert.equal(merged['2026-12-28'].totalSqm, 7);
  assert.equal(merged['2026-12-28'].byMaterial.EC, 4);
  assert.equal(merged['2026-12-28'].byMaterial.VN, 3);
});

test('v2.51.0 enforceThumbCacheBudget evicts oldest unprotected thumbnails via LRU', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-vault-lru-'));
  try {
    const dayOld = path.join(tmpDir, '2026-12-01');
    const dayNew = path.join(tmpDir, '2026-12-28');
    fs.mkdirSync(dayOld, { recursive: true });
    fs.mkdirSync(dayNew, { recursive: true });

    const oldFile = path.join(dayOld, 'oldkey.webp');
    const protectedFile = path.join(dayOld, 'keepkey.webp');
    const newFile = path.join(dayNew, 'newkey.webp');
    fs.writeFileSync(oldFile, Buffer.alloc(600, 1));
    fs.writeFileSync(protectedFile, Buffer.alloc(600, 2));
    fs.writeFileSync(newFile, Buffer.alloc(600, 3));

    const oldDate = new Date('2026-12-01T10:00:00Z');
    const midDate = new Date('2026-12-02T10:00:00Z');
    const newDate = new Date('2026-12-28T10:00:00Z');
    fs.utimesSync(oldFile, oldDate, oldDate);
    fs.utimesSync(protectedFile, midDate, midDate);
    fs.utimesSync(newFile, newDate, newDate);

    const res = enforceThumbCacheBudget(tmpDir, {
      maxBytes: 1200,
      keepFileKeys: new Set(['keepkey']),
    });
    assert.equal(res.removedFiles, 1);
    assert.equal(fs.existsSync(oldFile), false, 'Debe eliminar primero la miniatura más antigua no protegida');
    assert.equal(fs.existsSync(protectedFile), true, 'Debe proteger miniaturas pendientes');
    assert.equal(fs.existsSync(newFile), true, 'Debe conservar miniaturas recientes');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.51.0 standalone HTML, JSON, and CSV registry exports embed WebP thumbnails offline', () => {
  const sampleThumb = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const items = [
    {
      fileKey: 'abc123',
      queueDate: '2026-12-28',
      fileName: 'EC LONA TEST 100x200 2V.tif',
      jobTitle: 'LONA TEST',
      status: 'pending',
      materialCode: 'EC',
      widthCm: 100,
      heightCm: 200,
      copies: 2,
      advisorName: 'Karla',
      designerName: 'Esteban',
      thumbDataUrl: sampleThumb,
    },
  ];
  const html = buildStandaloneArtRegistryHtml({ items, includeThumbs: true, title: 'Prueba Registro' });
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('data:image/webp;base64,'), 'HTML debe embeber miniatura WebP');
  assert.equal(/https?:\/\/cdn\./i.test(html), false, 'HTML autocontenido no debe depender de CDNs');

  const jsonParsed = JSON.parse(buildArtRegistryJson({ items, includeThumbs: true }));
  assert.equal(jsonParsed.schema, 'visualcorp.art-registry.v1');
  assert.equal(jsonParsed.items[0].thumbDataUrl, sampleThumb);

  const csv = buildArtRegistryCsv(items);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV debe llevar BOM UTF-8');
  assert.ok(csv.includes('EC LONA TEST 100x200 2V.tif'));
});

test('v2.51.0 wiring across worker, preload, main, index.html, and app.js', () => {
  const worker = fs.readFileSync(path.join(ROOT, 'src', 'art-queue-worker.js'), 'utf8');
  const preload = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const main = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');

  assert.ok(worker.includes('p_retention_days: 60'), 'Retención cloud debe ser 60 días');
  assert.ok(worker.includes('art-summaries.json'), 'Debe persistir resúmenes históricos');
  assert.ok(worker.includes('isSuspiciousEmptyRootScan'), 'Debe proteger contra vaciados SMB transitorios');
  assert.ok(preload.includes('exportArtRegistry'), 'preload debe exponer exportArtRegistry');
  assert.ok(main.includes("ipcMain.handle('bridge:export-art-registry'"), 'main debe registrar bridge:export-art-registry');
  assert.match(html, /v2\.5[2-9]\.\d+/, 'index.html debe reflejar v2.52.0 o superior');
  assert.ok(html.includes('id="artQueueExportHtmlWebpBtn"'), 'Debe exponer botón HTML + WebP');
  assert.ok(html.includes('id="artQueueSourceModePill"'), 'Debe exponer pill de origen');
  assert.ok(app.includes('artThumbMemCache'), 'app.js debe cachear miniaturas en memoria para evitar parpadeos');
});
