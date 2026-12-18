import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const {
  ENHANCER_PRESETS,
  inspectEnhancerSource,
  previewImageAdjustments,
  removeUniformBackground,
  enhanceImage,
} = require('../src/image-enhancer');
const { readTiffHeaderMetaAsync } = require('../src/art-nomenclature');

test('image-enhancer: presets, ajuste CLAHE/color, recorte de fondo transparente y exportación multi-formato', async () => {
  assert.ok(ENHANCER_PRESETS.whatsapp_print);
  assert.ok(ENHANCER_PRESETS.rescue_dark);
  assert.ok(ENHANCER_PRESETS.logo_vector);

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vc-enhancer-test-'));
  const userDataDir = path.join(tmpDir, 'userdata');
  const outDir = path.join(tmpDir, 'out');
  const logoPng = path.join(tmpDir, 'logo-fondo-blanco.png');

  try {
    // 1. Crear PNG con fondo blanco uniforme y cuadrado rojo centrado (80x80)
    const svgLogo = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">
      <rect x="0" y="0" width="80" height="80" fill="#ffffff"/>
      <rect x="20" y="20" width="40" height="40" fill="#e5007e"/>
    </svg>`;
    await sharp(Buffer.from(svgLogo)).png().toFile(logoPng);

    // 2. Inspección + vista previa rápida
    const inspect = await inspectEnhancerSource({ filePath: logoPng });
    assert.equal(inspect.ok, true);
    assert.equal(inspect.widthPx, 80);

    const preview = await previewImageAdjustments({
      filePath: logoPng,
      adjustments: { brightness: 1.05, saturation: 1.1, clahe: true, sharpen: 1.0 },
      bgRemoval: { enabled: true, tolerance: 28, targetColor: 'auto' },
    });
    assert.equal(preview.ok, true);
    assert.ok(preview.previewDataUrl.startsWith('data:image/webp;base64,'));

    // 3. Probar removeUniformBackground directamente (esquina alpha=0, centro alpha=255)
    const cutPng = path.join(tmpDir, 'cut-only.png');
    await removeUniformBackground(logoPng, cutPng, { tolerance: 28, targetColor: 'auto' });
    const cutRaw = await sharp(cutPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(cutRaw.data[3], 0, 'La esquina blanca debe quedar transparente (alpha=0)');
    const centerIdx = (40 * 80 + 40) * 4;
    assert.equal(cutRaw.data[centerIdx + 3], 255, 'El centro magenta debe quedar opaco (alpha=255)');

    // 4. Probar enhanceImage con Sharp Pro 2x + CLAHE + recorte de fondo -> PNG transparente
    const resPng = await enhanceImage({
      filePath: logoPng,
      engine: 'sharp-pro',
      scale: 2,
      adjustments: { denoise: 1, autoLevels: true, clahe: true, brightness: 1.05, saturation: 1.1, sharpen: 1.2 },
      bgRemoval: { enabled: true, tolerance: 28, targetColor: 'auto' },
      outputFormat: 'png',
      outputDir: outDir,
      userDataDir,
    });
    assert.equal(resPng.ok, true);
    assert.equal(resPng.beforeWidth, 80);
    assert.equal(resPng.afterWidth, 160);
    assert.equal(resPng.afterHeight, 160);
    assert.ok(fs.existsSync(logoPng), 'Original intacto');
    assert.ok(fs.existsSync(resPng.outputPath));

    // 5. Probar salida directa a TIFF CMYK LZW 150 DPI
    const resTiff = await enhanceImage({
      filePath: logoPng,
      engine: 'sharp-pro',
      scale: 2,
      outputFormat: 'tiff',
      dpi: 150,
      suffix: '_CMYK_TEST',
      outputDir: outDir,
      userDataDir,
    });
    assert.equal(resTiff.ok, true);
    const tiffHdr = await readTiffHeaderMetaAsync(resTiff.outputPath);
    assert.equal(tiffHdr?.colorSpace, 'CMYK');
    assert.equal(tiffHdr?.dpiX, 150);
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});

test('image-enhancer: prueba real en GPU Real-ESRGAN con auto-tiling seguro (sin PNG negro TDR)', async (t) => {
  const realEsrganDir = path.join(process.env.APPDATA || '', 'visualcorp-letop-bridge', 'engines', 'realesrgan');
  const exePath = path.join(realEsrganDir, 'realesrgan-ncnn-vulkan.exe');
  if (!fs.existsSync(exePath)) {
    t.skip('Real-ESRGAN no instalado en esta máquina de pruebas');
    return;
  }

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vc-realesrgan-gpu-'));
  const userDataDir = path.join(process.env.APPDATA || '', 'visualcorp-letop-bridge');
  const outDir = path.join(tmpDir, 'out');
  const sampleSrc = path.join(realEsrganDir, 'input.jpg');
  const srcCopy = path.join(tmpDir, 'foto-pequena.jpg');

  try {
    await sharp(sampleSrc).resize(100, 100).jpeg({ quality: 82 }).toFile(srcCopy);

    const res = await enhanceImage({
      filePath: srcCopy,
      engine: 'realesrgan',
      model: 'realesr-animevideov3',
      scale: 4,
      tileSize: 'auto',
      adjustments: { sharpen: 0.6, autoLevels: true },
      outputFormat: 'png',
      outputDir: outDir,
      userDataDir,
    });

    assert.equal(res.ok, true);
    assert.equal(res.engineUsed, 'realesrgan');
    assert.equal(res.afterWidth, 400);
    assert.equal(res.afterHeight, 400);
    assert.ok(res.afterBytes > 40000, `Salida real no vacía (${res.afterBytes} bytes)`);

    const stats = await sharp(res.outputPath).stats();
    const maxStdev = Math.max(...(stats.channels || []).map((c) => c.stdev || 0));
    assert.ok(maxStdev > 10, `Variación real de píxeles sin pantalla negra (stdev=${maxStdev.toFixed(1)})`);
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});
