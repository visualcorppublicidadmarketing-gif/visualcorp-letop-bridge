import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const {
  parseArtFilename,
  resolveOriginTags,
  readTiffHeaderFromBuffer,
} = require('../src/art-nomenclature');
const {
  scanArtQueueRoot,
  ArtStabilityTracker,
  purgeOldDailyCache,
  generateWebpThumbnail,
} = require('../src/art-queue-worker');

test('parseArtFilename parses all 5 strict Visual Corp nomenclature examples and m2', () => {
  const c1 = parseArtFilename('vn foto recuerdo 40x50 jessy (3V).tif');
  assert.equal(c1.materialCode, 'vn');
  assert.equal(c1.materialLabel, 'Vinil adhesivo');
  assert.equal(c1.jobTitle, 'foto recuerdo');
  assert.equal(c1.widthCm, 40);
  assert.equal(c1.heightCm, 50);
  assert.equal(c1.advisorName, 'Jessy');
  assert.equal(c1.copies, 3);
  assert.equal(c1.totalSqm, 0.6);
  assert.equal(c1.strictMatched, true);

  const c2 = parseArtFilename('ec se alquila 100x100 vicky (10V).tif');
  assert.equal(c2.materialCode, 'ec');
  assert.equal(c2.jobTitle, 'se alquila');
  assert.equal(c2.widthCm, 100);
  assert.equal(c2.heightCm, 100);
  assert.equal(c2.advisorName, 'Vicky');
  assert.equal(c2.copies, 10);
  assert.equal(c2.totalSqm, 10);

  const c3 = parseArtFilename('vn logo empresa 30x30 jessy (1V).png');
  assert.equal(c3.materialCode, 'vn');
  assert.equal(c3.copies, 1);
  assert.equal(c3.advisorName, 'Jessy');

  const c4 = parseArtFilename('bl farmacia menu 60x90 pedro (2V).pdf');
  assert.equal(c4.materialCode, 'bl');
  assert.equal(c4.materialLabel, 'Backlight caja de luz');
  assert.equal(c4.advisorName, 'Pedro');
  assert.equal(c4.copies, 2);

  const c5 = parseArtFilename('lc candidato 150x100 vicky (5V).tif');
  assert.equal(c5.materialCode, 'lc');
  assert.equal(c5.materialLabel, 'Lona de campaña');
  assert.equal(c5.widthCm, 150);
  assert.equal(c5.heightCm, 100);
  assert.equal(c5.totalSqm, 7.5);

  const nonStrict = parseArtFilename('arte cliente urgente final.tif');
  assert.equal(nonStrict.strictMatched, false);
  assert.equal(nonStrict.copies, 1);
  assert.equal(nonStrict.jobTitle, 'arte cliente urgente final');
});

test('resolveOriginTags assigns designer/advisor from PC map, prefers filename advisor, and supports dynamic_pool', () => {
  const mappings = [
    { hostname_pattern: 'DISENO-CARLOS', designer_name: 'Carlos', default_advisor_name: 'Jessy', assignment_mode: 'paired', active: true },
    { hostname_pattern: 'DISENO-POOL', designer_name: 'Ana', default_advisor_name: 'Vicky', assignment_mode: 'dynamic_pool', active: true },
  ];

  // Missing advisor in filename inherits paired default advisor
  const noAdvParsed = parseArtFilename('vn sticker promo 20x20.tif');
  const pairedRes = resolveOriginTags({
    parsed: noAdvParsed,
    sourceHostname: 'DISENO-CARLOS',
    pcRoleMappings: mappings,
  });
  assert.equal(pairedRes.designerName, 'Carlos');
  assert.equal(pairedRes.advisorName, 'Jessy');

  // Explicit advisor in filename overrides PC default advisor
  const explicitAdvParsed = parseArtFilename('ec lona evento 100x100 pedro (1V).tif');
  const overrideRes = resolveOriginTags({
    parsed: explicitAdvParsed,
    sourceHostname: 'DISENO-CARLOS',
    pcRoleMappings: mappings,
  });
  assert.equal(overrideRes.designerName, 'Carlos');
  assert.equal(overrideRes.advisorName, 'Pedro');

  // Future dynamic_pool mode does not bind fixed default advisor when filename omits advisor
  const dynamicRes = resolveOriginTags({
    parsed: noAdvParsed,
    sourceHostname: 'DISENO-POOL',
    pcRoleMappings: mappings,
  });
  assert.equal(dynamicRes.designerName, 'Ana');
  assert.equal(dynamicRes.advisorName, '');
  assert.ok(dynamicRes.tags.includes('Pool dinámico'));
});

test('readTiffHeaderFromBuffer extracts width, height, DPI and CMYK from synthetic little-endian TIFF header', () => {
  // Build minimal LE TIFF with 5 IFD entries: ImageWidth(256), ImageLength(257), Photometric(262)=5(CMYK), XRes(282)=150/1, YRes(283)=150/1
  const buf = Buffer.alloc(128, 0);
  buf.write('II', 0, 'ascii');
  buf.writeUInt16LE(42, 2);
  buf.writeUInt32LE(8, 4); // IFD at offset 8
  buf.writeUInt16LE(5, 8); // 5 entries

  const writeEntry = (idx, tag, type, count, valOrOff) => {
    const off = 10 + idx * 12;
    buf.writeUInt16LE(tag, off);
    buf.writeUInt16LE(type, off + 2);
    buf.writeUInt32LE(count, off + 4);
    buf.writeUInt32LE(valOrOff, off + 8);
  };

  writeEntry(0, 256, 4, 1, 2362); // ~40cm at 150 DPI
  writeEntry(1, 257, 4, 1, 2953); // ~50cm at 150 DPI
  writeEntry(2, 262, 3, 1, 5);    // CMYK
  writeEntry(3, 282, 5, 1, 80);   // Rational XRes at offset 80
  writeEntry(4, 283, 5, 1, 88);   // Rational YRes at offset 88

  buf.writeUInt32LE(150, 80);
  buf.writeUInt32LE(1, 84);
  buf.writeUInt32LE(150, 88);
  buf.writeUInt32LE(1, 92);

  const meta = readTiffHeaderFromBuffer(buf);
  assert.ok(meta);
  assert.equal(meta.widthPx, 2362);
  assert.equal(meta.heightPx, 2953);
  assert.equal(meta.colorSpace, 'CMYK');
  assert.equal(meta.dpiX, 150);
  assert.equal(meta.dpiY, 150);
  assert.ok(Math.abs(meta.realWidthCm - 40) < 0.2);
  assert.ok(Math.abs(meta.realHeightCm - 50) < 0.2);
});

test('scanArtQueueRoot ignores subfolders, ArtStabilityTracker debounces, purgeOldDailyCache removes past days, and sharp builds WebP', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-art-queue-test-'));
  try {
    const subDir = path.join(tmpRoot, 'Impresos');
    fs.mkdirSync(subDir, { recursive: true });

    const rootFile = path.join(tmpRoot, 'vn prueba 40x50 jessy (2V).png');
    const subFile = path.join(subDir, 'ec archivado 100x100 vicky (1V).png');

    await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 0, g: 158, b: 226 } },
    })
      .png()
      .toFile(rootFile);
    await sharp({
      create: { width: 200, height: 200, channels: 3, background: { r: 229, g: 0, b: 126 } },
    })
      .png()
      .toFile(subFile);

    const scanned = scanArtQueueRoot(tmpRoot);
    assert.equal(scanned.length, 1);
    assert.equal(scanned[0].fileName, 'vn prueba 40x50 jessy (2V).png');

    // Stability tracker requires elapsed stableMs before emitting
    const tracker = new ArtStabilityTracker(2000);
    const t0 = 1000000;
    assert.equal(tracker.observe(scanned, t0).length, 0);
    assert.equal(tracker.observe(scanned, t0 + 1000).length, 0);
    assert.equal(tracker.observe(scanned, t0 + 2500).length, 1);

    // WebP thumbnail generation
    const cacheDir = path.join(tmpRoot, 'cache');
    const oldDayDir = path.join(cacheDir, '2026-12-07');
    const todayDir = path.join(cacheDir, '2026-12-08');
    fs.mkdirSync(oldDayDir, { recursive: true });
    fs.mkdirSync(todayDir, { recursive: true });
    fs.writeFileSync(path.join(oldDayDir, 'old.webp'), 'stale');

    const thumbOut = path.join(todayDir, 'thumb.webp');
    const thumbRes = await generateWebpThumbnail(rootFile, thumbOut, { maxWidth: 480, quality: 72 });
    assert.equal(thumbRes.ok, true);
    assert.ok(fs.existsSync(thumbOut));
    assert.ok(thumbRes.sizeBytes > 0);
    assert.equal(thumbRes.width, 480);

    const purged = purgeOldDailyCache(cacheDir, '2026-12-08');
    assert.deepEqual(purged.removedDirs, ['2026-12-07']);
    assert.equal(fs.existsSync(oldDayDir), false);
    assert.equal(fs.existsSync(todayDir), true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
