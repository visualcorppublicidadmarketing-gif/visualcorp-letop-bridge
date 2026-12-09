import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const {
  parseArtFilename,
  computeArtAging,
} = require('../src/art-nomenclature');
const {
  scanPrintedSubfolders,
  purgeOldDailyCache,
  computeArtFileKey,
  generateWebpThumbnail,
} = require('../src/art-queue-worker');

test('parseArtFilename intelligently handles real Visual Corp patterns from NEW ARTES FINALES', () => {
  const vnTrans = parseArtFilename('vn trans Gera Studio 11x18 (2V).tif');
  assert.equal(vnTrans.materialCode, 'vn_trans');
  assert.equal(vnTrans.materialLabel, 'Vinil transparente');
  assert.equal(vnTrans.widthCm, 11);
  assert.equal(vnTrans.heightCm, 18);
  assert.equal(vnTrans.copies, 2);

  const stuckTrans = parseArtFilename('VNTRANSPARENTE KARLA reconocimiento GOTA 92x22 (11 AM).tif');
  assert.equal(stuckTrans.materialCode, 'vn_trans');
  assert.equal(stuckTrans.advisorName, 'Karla');
  assert.equal(stuckTrans.deliveryTimeText, '11 AM');
  assert.equal(stuckTrans.jobTitle, 'reconocimiento GOTA');

  const lamFinishes = parseArtFilename('VN LAMINADO KARLA bucay 108x105 (2V) (CINTRA 3M) (2 PM).tif');
  assert.equal(lamFinishes.materialCode, 'vn_lam');
  assert.equal(lamFinishes.advisorName, 'Karla');
  assert.equal(lamFinishes.copies, 2);
  assert.equal(lamFinishes.deliveryTimeText, '2 PM');
  assert.ok(lamFinishes.finishTags.includes('Laminado'));
  assert.ok(lamFinishes.finishTags.includes('Cintra 3mm'));

  const stuckEc = parseArtFilename('ECKARLA   juego 100x60 hora 2.30 pm.tif');
  assert.equal(stuckEc.materialCode, 'ec');
  assert.equal(stuckEc.advisorName, 'Karla');
  assert.equal(stuckEc.widthCm, 100);
  assert.equal(stuckEc.heightCm, 60);

  const urgentTypos = parseArtFilename('VN MTE MAREA  123X62 URGNTE.tif');
  assert.equal(urgentTypos.materialCode, 'vn');
  assert.equal(urgentTypos.isUrgent, true);

  const vicAlias = parseArtFilename('VN SOYA VITA 114,78 X 160,85 VICC.tif');
  assert.equal(vicAlias.advisorName, 'Vicky');
  assert.equal(vicAlias.widthCm, 114.78);
  assert.equal(vicAlias.heightCm, 160.85);

  const veces = parseArtFilename('EC tecni 83x153 (2 VECES) (9 30 AM).tif');
  assert.equal(veces.copies, 2);
  assert.equal(veces.deliveryTimeText, '9:30 AM');
});

test('computeArtAging classifies urgent, overdue, critical, and normal wait times', () => {
  const now = Date.parse('2026-12-09T15:00:00Z');
  const urgent = computeArtAging('2026-12-09T14:55:00Z', 'pending', true, now);
  assert.equal(urgent.agingLevel, 'urgent');

  const overdue = computeArtAging('2026-12-08T10:00:00Z', 'pending', false, now);
  assert.equal(overdue.agingLevel, 'overdue');
  assert.ok(overdue.waitingLabel.startsWith('1d'));

  const critical = computeArtAging('2026-12-09T10:00:00Z', 'pending', false, now);
  assert.equal(critical.agingLevel, 'critical');
  assert.equal(critical.waitingLabel, '5h');

  const printed = computeArtAging('2026-12-01T10:00:00Z', 'printed', true, now);
  assert.equal(printed.agingLevel, 'normal');
});

test('purgeOldDailyCache keeps 7 days and preserves thumbnails of still-pending arts across days', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-v220-cache-'));
  try {
    const oldDir = path.join(tmp, '2026-11-25'); // > 7 days ago relative to 2026-12-09
    const recentDir = path.join(tmp, '2026-12-06'); // 3 days ago -> kept
    const todayDir = path.join(tmp, '2026-12-09');
    fs.mkdirSync(oldDir, { recursive: true });
    fs.mkdirSync(recentDir, { recursive: true });
    fs.mkdirSync(todayDir, { recursive: true });

    const pendingKey = computeArtFileKey('EC CORONEL 306X306 VIC.tif', 1024, 1000);
    fs.writeFileSync(path.join(oldDir, `${pendingKey}.webp`), 'keep-me');
    fs.writeFileSync(path.join(oldDir, 'already_printed_old.webp'), 'purge-me');
    fs.writeFileSync(path.join(recentDir, 'printed_recent.webp'), 'keep-week');

    const res = purgeOldDailyCache(tmp, '2026-12-09', {
      retentionDays: 7,
      keepFileKeys: new Set([pendingKey]),
    });

    assert.deepEqual(res.removedDirs, ['2026-11-25']);
    assert.equal(res.preservedThumbs, 1);
    assert.equal(fs.existsSync(path.join(todayDir, `${pendingKey}.webp`)), true);
    assert.equal(fs.existsSync(path.join(recentDir, 'printed_recent.webp')), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('scanPrintedSubfolders collects 1-level and 2-level recent printed subfolders and skips MUESTRAS', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-v220-sub-'));
  try {
    const dayDir = path.join(tmp, '09 MIERCOLES');
    const monthDayDir = path.join(tmp, 'DICIEMBRE', '08 MARTES');
    const muestrasDir = path.join(tmp, '2026', 'MUESTRAS MATERIALES VISUAL');
    fs.mkdirSync(dayDir, { recursive: true });
    fs.mkdirSync(monthDayDir, { recursive: true });
    fs.mkdirSync(muestrasDir, { recursive: true });

    await sharp({ create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 0, b: 0 } } })
      .png()
      .toFile(path.join(dayDir, 'vn prueba1 10x10 vic.png'));
    await sharp({ create: { width: 100, height: 100, channels: 3, background: { r: 0, g: 255, b: 0 } } })
      .png()
      .toFile(path.join(monthDayDir, 'ec prueba2 20x20 karla.png'));
    fs.writeFileSync(path.join(muestrasDir, 'VINIL NORMAL 21X30 (4V).tif'), 'skip');

    const list = scanPrintedSubfolders(tmp, { maxAgeDays: 7 });
    assert.equal(list.length, 2);
    assert.ok(list.some((f) => f.printedFolder === '09 MIERCOLES'));
    assert.ok(list.some((f) => f.printedFolder === path.join('DICIEMBRE', '08 MARTES')));
    assert.ok(!list.some((f) => f.fileName.includes('VINIL NORMAL')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('generateWebpThumbnail produces WebP from TIFF without returning skipped', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-v220-tiff-'));
  try {
    const tifPath = path.join(tmp, 'vn trans prueba 50x50 karla.tif');
    const outPath = path.join(tmp, 'thumb.webp');
    await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 0, g: 158, b: 226 } } })
      .tiff()
      .toFile(tifPath);
    const res = await generateWebpThumbnail(tifPath, outPath, { enableShellFallback: false });
    assert.equal(res.ok, true);
    assert.equal(res.skipped, undefined);
    assert.ok(fs.existsSync(outPath));
    assert.ok(res.sizeBytes > 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('art-queue-worker and main do not chain .catch() onto Postgrest query builders', () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const rel of ['src/art-queue-worker.js', 'src/main.js']) {
    const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    assert.equal(/\.(?:upsert|insert|update|delete)\([^;]*\)\s*\.catch\s*\(/.test(src), false, `${rel} must not call .catch() on Postgrest builder`);
  }
});
