import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const {
  generateArtId,
  extractArtId,
  buildStandardArtFilename,
  parseArtFilename,
  readTiffHeaderMetaAsync,
} = require('../src/art-nomenclature');
const {
  convertDimension,
  dimensionsToPixels,
  pixelsToDimensions,
  evaluateExportQuality,
  detectUpscalerEngines,
  exportStudioTiff,
  optimizeExistingTiff,
  loadStudioRegistry,
  updateStudioRegistryLink,
} = require('../src/tiff-studio');

test('tiff-studio: conversión exacta de unidades (cm, mm, m, in, px) y evaluación de calidad DPI', () => {
  assert.equal(convertDimension(100, 'cm', 'm', 150), 1);
  assert.equal(convertDimension(100, 'cm', 'mm', 150), 1000);
  assert.equal(convertDimension(2.54, 'cm', 'px', 150), 150);
  assert.equal(convertDimension(300, 'px', 'cm', 150), 5.08);

  const pxDims = dimensionsToPixels({ width: 200, height: 150, unit: 'cm', dpi: 150 });
  assert.equal(pxDims.widthCm, 200);
  assert.equal(pxDims.heightCm, 150);
  assert.ok(Math.abs(pxDims.widthPx - 11811) <= 2);

  const rev = pixelsToDimensions({ widthPx: 1500, heightPx: 1500, unit: 'cm', dpi: 150 });
  assert.equal(rev.width, 25.4);

  const opt = evaluateExportQuality({ sourceWidthPx: 2000, sourceHeightPx: 1500, targetWidthPx: 2000, targetHeightPx: 1500, targetDpi: 150 });
  assert.equal(opt.status, 'optimal');

  const pix = evaluateExportQuality({ sourceWidthPx: 400, sourceHeightPx: 300, targetWidthPx: 1600, targetHeightPx: 1200, targetDpi: 150 });
  assert.equal(pix.status, 'pixelated');
  assert.equal(pix.recommendedScale, 4);
});

test('art-nomenclature: Art ID único y round-trip de buildStandardArtFilename -> parseArtFilename', () => {
  const id = generateArtId();
  assert.match(id, /^ART-[0-9A-HJKMNP-TV-Z]{5}$/);

  const built = buildStandardArtFilename({
    materialCode: 'ec',
    title: 'Promo Navidad Dusal',
    widthCm: 200,
    heightCm: 150,
    advisorName: 'Karla',
    copies: 2,
    deliveryTimeText: '11:30 AM',
    finishTags: ['OJALES'],
    isUrgent: true,
    orderCode: 'VC-261217-381ED9',
    artId: id,
    ext: '.tif',
  });

  assert.ok(built.includes(`[VC-261217-381ED9]`));
  assert.ok(built.includes(`[${id}]`));
  assert.ok(built.endsWith('.tif'));

  const parsed = parseArtFilename(built);
  assert.equal(parsed.materialCode, 'ec');
  assert.equal(parsed.widthCm, 200);
  assert.equal(parsed.heightCm, 150);
  assert.equal(parsed.advisorName, 'Karla');
  assert.equal(parsed.copies, 2);
  assert.equal(parsed.isUrgent, true);
  assert.equal(parsed.orderCode, 'VC-261217-381ED9');
  assert.equal(parsed.artId, id);
  assert.equal(extractArtId(built), id);
});

test('tiff-studio: exportación real PNG RGBA -> Sharp Pro 2x -> TIFF CMYK 4 canales LZW 150 DPI + panelizado + optimizador + registro', async () => {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vc-tiff-studio-test-'));
  const userDataDir = path.join(tmpDir, 'userdata');
  const outDir = path.join(tmpDir, 'out');
  const srcPng = path.join(tmpDir, 'logo-test.png');

  try {
    // 1. Crear PNG con canal alfa de prueba (120x80 px)
    await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 4,
        background: { r: 229, g: 0, b: 126, alpha: 0.9 },
      },
    })
      .png()
      .toFile(srcPng);

    const engines = await detectUpscalerEngines(userDataDir);
    assert.ok(engines.engines.some((e) => e.id === 'sharp-pro' && e.available));

    // 2. Exportar con Sharp Pro 2x, sangrado 1cm, espejo y CMYK LZW 150 DPI
    const artId = generateArtId();
    const res = await exportStudioTiff({
      sourcePath: srcPng,
      width: 6,
      height: 4,
      unit: 'cm',
      dpi: 150,
      lockAspect: false,
      colorSpace: 'cmyk',
      compression: 'lzw',
      mirrorHorizontal: true,
      bleedCm: 1,
      upscaleMode: 'sharp-pro',
      upscaleScale: 2,
      metadata: {
        artId,
        materialCode: 'vn',
        title: 'Sticker Prueba',
        advisorName: 'Vicky',
        orderCode: 'VC-261217-TEST01',
      },
      outputDir: outDir,
      userDataDir,
    });

    assert.equal(res.ok, true);
    assert.equal(res.artId, artId);
    assert.equal(res.upscaledWith, 'sharp-pro');
    assert.equal(res.files.length, 1);

    const exportedPath = res.files[0].filePath;
    assert.equal(fs.existsSync(exportedPath), true);
    assert.equal(fs.existsSync(res.thumbPath), true);

    const sharpMeta = await sharp(exportedPath).metadata();
    assert.equal(sharpMeta.format, 'tiff');
    assert.equal(sharpMeta.space, 'cmyk');
    assert.equal(sharpMeta.channels, 4);
    assert.equal(sharpMeta.density, 150);

    const hdrMeta = await readTiffHeaderMetaAsync(exportedPath);
    assert.equal(hdrMeta?.colorSpace, 'CMYK');
    assert.equal(hdrMeta?.dpiX, 150);

    // 3. Probar panelizado para rollo 152cm sobre lona de 320cm x 20cm a 72 DPI
    const panelRes = await exportStudioTiff({
      sourcePath: srcPng,
      width: 320,
      height: 20,
      unit: 'cm',
      dpi: 72,
      lockAspect: false,
      colorSpace: 'cmyk',
      compression: 'lzw',
      upscaleMode: 'none',
      panelize: { enabled: true, rollWidthCm: 152, overlapCm: 2 },
      metadata: {
        materialCode: 'ec',
        title: 'Valla Ancha',
      },
      outputDir: outDir,
      userDataDir,
    });
    assert.equal(panelRes.ok, true);
    assert.equal(panelRes.files.length, 3);
    assert.ok(panelRes.files[0].fileName.includes('PANEL 1DE3'));
    assert.ok(panelRes.files[2].fileName.includes('PANEL 3DE3'));

    // 4. Probar Optimizador de TIFF pesados sin sobreescribir el original (1600x1200 RGB sin comprimir ~5.7MB -> LZW CMYK < 700KB)
    const uncompressedTiff = path.join(tmpDir, 'pesado-rgb.tif');
    await sharp({
      create: { width: 1600, height: 1200, channels: 3, background: { r: 14, g: 165, b: 233 } },
    })
      .tiff({ compression: 'none', resolutionUnit: 'inch', xres: 150 / 25.4, yres: 150 / 25.4 })
      .toFile(uncompressedTiff);

    const optRes = await optimizeExistingTiff({
      filePath: uncompressedTiff,
      convertToCmyk: true,
      compression: 'lzw',
    });
    assert.equal(optRes.ok, true);
    assert.ok(fs.existsSync(uncompressedTiff));
    assert.ok(fs.existsSync(optRes.outputPath));
    assert.ok(optRes.afterBytes < optRes.beforeBytes);
    assert.equal(optRes.tiffMeta?.colorSpace, 'CMYK');

    // 5. Probar Registro de IDs y actualización de vínculo con orden
    const regBefore = await loadStudioRegistry(userDataDir);
    assert.equal(regBefore.length, 2);
    const updated = await updateStudioRegistryLink(userDataDir, {
      artId,
      orderCode: 'VC-261217-NUEVA9',
      customerName: 'Cliente Demo',
    });
    assert.equal(updated?.orderCode, 'VC-261217-NUEVA9');
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});
