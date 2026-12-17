'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const util = require('node:util');
const { execFile } = require('node:child_process');
const {
  MATERIAL_CODES,
  generateArtId,
  extractArtId,
  extractPosOrderCode,
  buildStandardArtFilename,
  readTiffHeaderMetaAsync,
} = require('./art-nomenclature');
const { estimateCmykInkFromImageFile } = require('./ink-estimator');

const execFileAsync = util.promisify(execFile);

const REALESRGAN_ZIP_URL =
  'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip';

const SUPPORTED_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
  '.gif',
  '.svg',
  '.tif',
  '.tiff',
  '.pdf',
]);

const UNIT_TO_INCHES = {
  in: 1,
  cm: 1 / 2.54,
  mm: 1 / 25.4,
  m: 100 / 2.54,
  px: null,
};

let sharpRef = null;
function getSharp() {
  if (sharpRef) return sharpRef;
  const loaded = require('sharp');
  if (loaded && typeof loaded.concurrency === 'function') {
    loaded.concurrency(2);
  }
  if (loaded && typeof loaded.cache === 'function') {
    loaded.cache(false);
  }
  sharpRef = loaded;
  return sharpRef;
}

function normalizeUnit(raw) {
  const u = String(raw || 'cm').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(UNIT_TO_INCHES, u)) return u;
  return 'cm';
}

function clampDpi(raw, fallback = 150) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 18 || n > 1200) return fallback;
  return Math.round(n);
}

function roundDim(n, unit = 'cm') {
  if (!Number.isFinite(n)) return 0;
  if (unit === 'px') return Math.max(1, Math.round(n));
  if (unit === 'm') return Number(n.toFixed(3));
  if (unit === 'in') return Number(n.toFixed(2));
  if (unit === 'mm') return Number(n.toFixed(1));
  return Number(n.toFixed(2));
}

function convertDimension(value, fromUnit, toUnit, dpi = 150) {
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return 0;
  const from = normalizeUnit(fromUnit);
  const to = normalizeUnit(toUnit);
  const d = clampDpi(dpi);
  if (from === to) return roundDim(v, to);

  const inches = from === 'px' ? v / d : v * UNIT_TO_INCHES[from];
  const result = to === 'px' ? inches * d : inches / UNIT_TO_INCHES[to];
  return roundDim(result, to);
}

function dimensionsToPixels({ width, height, unit = 'cm', dpi = 150 }) {
  const u = normalizeUnit(unit);
  const d = clampDpi(dpi);
  const wVal = Math.max(0.01, Number(width) || 0);
  const hVal = Math.max(0.01, Number(height) || 0);

  const wInches = u === 'px' ? wVal / d : wVal * UNIT_TO_INCHES[u];
  const hInches = u === 'px' ? hVal / d : hVal * UNIT_TO_INCHES[u];

  const widthPx = Math.max(1, Math.min(85000, Math.round(wInches * d)));
  const heightPx = Math.max(1, Math.min(85000, Math.round(hInches * d)));
  const widthCm = Number((wInches * 2.54).toFixed(2));
  const heightCm = Number((hInches * 2.54).toFixed(2));

  return { widthPx, heightPx, widthCm, heightCm, dpi: d };
}

function pixelsToDimensions({ widthPx, heightPx, unit = 'cm', dpi = 150 }) {
  const u = normalizeUnit(unit);
  const d = clampDpi(dpi);
  const wPx = Math.max(1, Number(widthPx) || 1);
  const hPx = Math.max(1, Number(heightPx) || 1);

  const wInches = wPx / d;
  const hInches = hPx / d;

  const width = roundDim(u === 'px' ? wPx : wInches / UNIT_TO_INCHES[u], u);
  const height = roundDim(u === 'px' ? hPx : hInches / UNIT_TO_INCHES[u], u);
  const widthCm = Number((wInches * 2.54).toFixed(2));
  const heightCm = Number((hInches * 2.54).toFixed(2));

  return { width, height, widthCm, heightCm, unit: u, dpi: d };
}

function evaluateExportQuality({
  sourceWidthPx,
  sourceHeightPx,
  targetWidthPx,
  targetHeightPx,
  targetDpi = 150,
}) {
  const sw = Math.max(1, Number(sourceWidthPx) || 1);
  const sh = Math.max(1, Number(sourceHeightPx) || 1);
  const tw = Math.max(1, Number(targetWidthPx) || 1);
  const th = Math.max(1, Number(targetHeightPx) || 1);
  const d = clampDpi(targetDpi);

  const ratioW = tw / sw;
  const ratioH = th / sh;
  const maxRatio = Math.max(ratioW, ratioH);
  const effectiveDpiX = Math.round(d / Math.max(0.01, ratioW));
  const effectiveDpiY = Math.round(d / Math.max(0.01, ratioH));
  const effectiveDpi = Math.min(effectiveDpiX, effectiveDpiY);

  let status = 'optimal';
  let recommendedScale = 1;
  let message = 'Resolución nativa óptima para impresión directa.';

  if (maxRatio > 2.25 || effectiveDpi < 65) {
    status = 'pixelated';
    recommendedScale = maxRatio > 2.75 ? 4 : 2;
    message = `Imagen pequeña para ese tamaño (~${effectiveDpi} DPI efectivos). Se recomienda Mejora IA ${recommendedScale}x antes de exportar.`;
  } else if (maxRatio > 1.25 || effectiveDpi < 110) {
    status = 'acceptable';
    recommendedScale = 2;
    message = `Calidad aceptable (~${effectiveDpi} DPI efectivos). Usar Mejora IA 2x dará bordes más nítidos.`;
  }

  return {
    effectiveDpiX,
    effectiveDpiY,
    effectiveDpi,
    ratio: Number(maxRatio.toFixed(2)),
    status,
    recommendedScale,
    message,
  };
}

async function fileExistsAsync(targetPath) {
  if (!targetPath) return false;
  try {
    await fs.promises.access(targetPath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function getEngineDirs(userDataDir) {
  const base = userDataDir || os.tmpdir();
  return {
    realEsrganDir: path.join(base, 'engines', 'realesrgan'),
    registryPath: path.join(base, 'art-studio-registry.json'),
    thumbsDir: path.join(base, 'art-studio-thumbs'),
  };
}

async function findUpscaylBinary() {
  const candidates = [];
  if (process.env.LOCALAPPDATA) {
    candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'upscayl', 'resources', 'bin', 'upscayl-bin.exe'));
  }
  if (process.env.ProgramFiles) {
    candidates.push(path.join(process.env.ProgramFiles, 'Upscayl', 'resources', 'bin', 'upscayl-bin.exe'));
  }
  for (const exePath of candidates) {
    if (await fileExistsAsync(exePath)) {
      const modelsDir = path.join(path.dirname(exePath), '..', 'models');
      return {
        available: true,
        exePath,
        modelsDir: (await fileExistsAsync(modelsDir)) ? path.resolve(modelsDir) : null,
      };
    }
  }
  return { available: false, exePath: null, modelsDir: null };
}

async function detectUpscalerEngines(userDataDir, { replicateApiToken = '' } = {}) {
  const { realEsrganDir } = getEngineDirs(userDataDir);
  const reExe = path.join(realEsrganDir, 'realesrgan-ncnn-vulkan.exe');
  const reModel = path.join(realEsrganDir, 'models', 'realesrgan-x4plus.bin');
  const hasRealEsrgan = (await fileExistsAsync(reExe)) && (await fileExistsAsync(reModel));
  const upscayl = await findUpscaylBinary();

  return {
    engines: [
      {
        id: 'sharp-pro',
        label: 'Sharp Pro CPU (Incluido)',
        available: true,
        local: true,
        gpu: false,
        description: 'Siempre listo offline: limpieza de ruido + Lanczos3 + realce de nitidez.',
      },
      {
        id: 'realesrgan',
        label: 'Real-ESRGAN IA GPU (Vulkan)',
        available: hasRealEsrgan,
        local: true,
        gpu: true,
        exePath: hasRealEsrgan ? reExe : null,
        installUrl: REALESRGAN_ZIP_URL,
        description: hasRealEsrgan
          ? 'Motor IA portátil instalado y listo en esta PC.'
          : 'Motor portátil gratuito (~70 MB). Clic en Instalar para habilitar IA local GPU.',
      },
      {
        id: 'upscayl',
        label: 'Upscayl CLI (Instalado en PC)',
        available: upscayl.available,
        local: true,
        gpu: true,
        exePath: upscayl.exePath,
        modelsDir: upscayl.modelsDir,
        description: upscayl.available
          ? 'Usa la instalación de Upscayl detectada en Windows.'
          : 'Se habilita automáticamente si Upscayl está instalado en Windows.',
      },
      {
        id: 'replicate',
        label: 'Nube Replicate Real-ESRGAN (API)',
        available: Boolean(String(replicateApiToken || '').trim()),
        local: false,
        gpu: true,
        description: 'Opcional online cuando la PC no tiene GPU Vulkan potente.',
      },
    ],
    realesrganInstalled: hasRealEsrgan,
    upscaylInstalled: upscayl.available,
    replicateConfigured: Boolean(String(replicateApiToken || '').trim()),
  };
}

async function flattenNestedEngineDir(targetDir) {
  const exeDirect = path.join(targetDir, 'realesrgan-ncnn-vulkan.exe');
  if (await fileExistsAsync(exeDirect)) return;
  const entries = await fs.promises.readdir(targetDir, { withFileTypes: true });
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const subDir = path.join(targetDir, ent.name);
    const subExe = path.join(subDir, 'realesrgan-ncnn-vulkan.exe');
    if (await fileExistsAsync(subExe)) {
      const subItems = await fs.promises.readdir(subDir);
      for (const item of subItems) {
        const from = path.join(subDir, item);
        const to = path.join(targetDir, item);
        if (await fileExistsAsync(to)) {
          await fs.promises.rm(to, { recursive: true, force: true });
        }
        await fs.promises.rename(from, to);
      }
      await fs.promises.rm(subDir, { recursive: true, force: true });
      break;
    }
  }
}

async function installRealEsrganEngine(userDataDir, onProgress = () => {}) {
  if (process.platform !== 'win32') {
    throw new Error('El instalador portátil de Real-ESRGAN es exclusivo de Windows.');
  }
  const { realEsrganDir } = getEngineDirs(userDataDir);
  await fs.promises.mkdir(realEsrganDir, { recursive: true });
  const tempZip = path.join(os.tmpdir(), `vc-realesrgan-${Date.now()}.zip`);

  try {
    onProgress({ stage: 'download', percent: 5, message: 'Conectando con GitHub Releases (Real-ESRGAN v0.2.5.0)...' });
    const res = await fetch(REALESRGAN_ZIP_URL, { redirect: 'follow' });
    if (!res.ok || !res.body) {
      throw new Error(`Error descargando Real-ESRGAN (HTTP ${res.status})`);
    }
    const totalBytes = Number(res.headers.get('content-length') || 0);
    const writer = fs.createWriteStream(tempZip);
    let received = 0;
    let lastReport = 0;

    const reader = res.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          writer.write(Buffer.from(value));
          received += value.byteLength;
          if (totalBytes > 0 && received - lastReport > 512 * 1024) {
            lastReport = received;
            const pct = Math.min(75, Math.max(5, Math.round((received / totalBytes) * 70) + 5));
            onProgress({
              stage: 'download',
              percent: pct,
              message: `Descargando motor IA... ${(received / 1048576).toFixed(1)} / ${(totalBytes / 1048576).toFixed(1)} MB`,
            });
          }
        }
      }
    } finally {
      await new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
        writer.end();
      });
    }

    onProgress({ stage: 'extract', percent: 82, message: 'Descomprimiendo modelos Vulkan portátiles...' });
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Expand-Archive -LiteralPath '${tempZip.replace(/'/g, "''")}' -DestinationPath '${realEsrganDir.replace(/'/g, "''")}' -Force`,
      ],
      { timeout: 180000, windowsHide: true },
    );

    await flattenNestedEngineDir(realEsrganDir);
    const exePath = path.join(realEsrganDir, 'realesrgan-ncnn-vulkan.exe');
    if (!(await fileExistsAsync(exePath))) {
      throw new Error('No se encontró realesrgan-ncnn-vulkan.exe tras descomprimir el archivo.');
    }

    onProgress({ stage: 'ready', percent: 100, message: 'Real-ESRGAN IA GPU listo.' });
    return { ok: true, exePath };
  } finally {
    await fs.promises.rm(tempZip, { force: true }).catch(() => {});
  }
}

async function runReplicateUpscale(srcPngPath, { scale = 4, apiToken }) {
  const token = String(apiToken || '').trim();
  if (!token) throw new Error('Falta token API de Replicate.');
  const buf = await fs.promises.readFile(srcPngPath);
  if (buf.length > 18 * 1024 * 1024) {
    throw new Error('Para subida online en Replicate la imagen base debe pesar menos de 18 MB.');
  }
  const dataUri = `data:image/png;base64,${buf.toString('base64')}`;
  const createRes = await fetch('https://api.replicate.com/v1/models/nightmareai/real-esrgan/predictions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: {
        image: dataUri,
        scale: Math.min(4, Math.max(2, Number(scale) || 4)),
        face_enhance: false,
      },
    }),
  });
  const pred = await createRes.json();
  if (!createRes.ok || !pred?.id) {
    throw new Error(pred?.detail || `Replicate API HTTP ${createRes.status}`);
  }
  let current = pred;
  const started = Date.now();
  while (current.status === 'starting' || current.status === 'processing') {
    if (Date.now() - started > 90000) {
      throw new Error('Tiempo de espera agotado esperando respuesta de Replicate.');
    }
    await new Promise((r) => setTimeout(r, 1800));
    const pollRes = await fetch(`https://api.replicate.com/v1/predictions/${current.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    current = await pollRes.json();
  }
  if (current.status !== 'succeeded' || !current.output) {
    throw new Error(current.error || `Replicate finalizó en estado ${current.status}`);
  }
  const outUrl = Array.isArray(current.output) ? current.output[0] : String(current.output);
  const imgRes = await fetch(outUrl);
  if (!imgRes.ok) throw new Error('No se pudo descargar la imagen mejorada de Replicate.');
  return Buffer.from(await imgRes.arrayBuffer());
}

async function upscaleToPng({
  inputPath = '',
  inputBuffer = null,
  tempDir,
  userDataDir,
  engine = 'sharp-pro',
  model = 'realesrgan-x4plus',
  scale = 2,
  tileSize = 256,
  sharpenLevel = 'normal',
  replicateApiToken = '',
  onProgress = () => {},
}) {
  const sharp = getSharp();
  await fs.promises.mkdir(tempDir, { recursive: true });
  const srcPng = path.join(tempDir, 'src-normalized.png');
  const outPng = path.join(tempDir, 'upscaled-out.png');

  const source = inputBuffer || inputPath;
  const baseImg = sharp(source, { limitInputPixels: false });
  const meta = await baseImg.metadata();
  await baseImg.png({ compressionLevel: 1 }).toFile(srcPng);

  const safeScale = Math.min(4, Math.max(2, Math.round(Number(scale) || 2)));
  const requested = String(engine || 'sharp-pro').toLowerCase();

  if (requested === 'realesrgan' || requested === 'upscayl') {
    const enginesInfo = await detectUpscalerEngines(userDataDir, { replicateApiToken });
    const picked = enginesInfo.engines.find((e) => e.id === requested && e.available);
    if (picked?.exePath) {
      try {
        onProgress({
          stage: 'upscale',
          percent: 38,
          message: `Ejecutando mejora IA ${safeScale}x (${picked.label})...`,
        });
        const args = ['-i', srcPng, '-o', outPng, '-s', String(safeScale), '-t', String(tileSize || 256), '-f', 'png'];
        if (requested === 'realesrgan') {
          args.push('-n', model === 'realesrgan-x4plus-anime' ? 'realesrgan-x4plus-anime' : 'realesrgan-x4plus');
        } else {
          if (picked.modelsDir) args.push('-m', picked.modelsDir);
          args.push('-n', 'upscayl-standard-4x');
        }
        await execFileAsync(picked.exePath, args, {
          cwd: path.dirname(picked.exePath),
          timeout: 240000,
          windowsHide: true,
        });
        if (await fileExistsAsync(outPng)) {
          return { pngPath: outPng, engineUsed: picked.id, warning: '' };
        }
      } catch (err) {
        onProgress({
          stage: 'upscale',
          percent: 45,
          message: `GPU Vulkan falló (${err?.message || 'sin soporte'}), cambiando a Sharp Pro CPU...`,
        });
        // Fall through to sharp-pro fallback safely
      }
    }
  }

  if (requested === 'replicate' && String(replicateApiToken || '').trim()) {
    onProgress({ stage: 'upscale', percent: 42, message: `Mejorando en nube Replicate ${safeScale}x...` });
    const cloudBuf = await runReplicateUpscale(srcPng, { scale: safeScale, apiToken: replicateApiToken });
    await fs.promises.writeFile(outPng, cloudBuf);
    return { pngPath: outPng, engineUsed: 'replicate', warning: '' };
  }

  onProgress({ stage: 'upscale', percent: 40, message: `Mejorando nitidez ${safeScale}x con Sharp Pro CPU...` });
  const targetW = Math.min(85000, Math.round((meta.width || 100) * safeScale));
  const targetH = Math.min(85000, Math.round((meta.height || 100) * safeScale));
  const sigma = sharpenLevel === 'strong' ? 1.4 : 0.9;
  await sharp(srcPng, { limitInputPixels: false })
    .median(1)
    .resize(targetW, targetH, { kernel: 'lanczos3', fastShrinkOnLoad: false })
    .sharpen({ sigma, m1: 1.0, m2: 2.2 })
    .png({ compressionLevel: 1 })
    .toFile(outPng);

  return {
    pngPath: outPng,
    engineUsed: 'sharp-pro',
    warning: requested !== 'sharp-pro' && requested !== 'auto' ? `Se usó Sharp Pro CPU como respaldo.` : '',
  };
}

async function inspectStudioSource({ filePath }) {
  const cleanPath = path.resolve(String(filePath || ''));
  if (!cleanPath || !(await fileExistsAsync(cleanPath))) {
    return { ok: false, message: 'No se encontró el archivo seleccionado.' };
  }
  const ext = path.extname(cleanPath).toLowerCase();
  if (!SUPPORTED_EXTS.has(ext)) {
    return { ok: false, message: `Formato no soportado (${ext}). Usa JPG, PNG, WebP, SVG, PDF o TIFF.` };
  }

  const stat = await fs.promises.stat(cleanPath);
  const fileName = path.basename(cleanPath);

  if (ext === '.pdf') {
    return {
      ok: true,
      isPdf: true,
      filePath: cleanPath,
      fileName,
      ext,
      sizeBytes: stat.size,
      suggestedOrderCode: extractPosOrderCode(fileName),
      suggestedArtId: extractArtId(fileName),
    };
  }

  const sharp = getSharp();
  const img = sharp(cleanPath, { limitInputPixels: false });
  const meta = await img.metadata();
  let tiffMeta = null;
  if (ext === '.tif' || ext === '.tiff') {
    tiffMeta = await readTiffHeaderMetaAsync(cleanPath).catch(() => null);
  }

  const nativeDpi = Number(tiffMeta?.dpiX || meta.density || 150) || 150;
  const widthPx = Number(meta.width || tiffMeta?.widthPx || 0);
  const heightPx = Number(meta.height || tiffMeta?.heightPx || 0);
  const dimsCm = pixelsToDimensions({ widthPx, heightPx, unit: 'cm', dpi: nativeDpi });

  let previewDataUrl = '';
  try {
    const thumbBuf = await sharp(cleanPath, { limitInputPixels: false })
      .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    previewDataUrl = `data:image/webp;base64,${thumbBuf.toString('base64')}`;
  } catch {
    previewDataUrl = '';
  }

  return {
    ok: true,
    isPdf: false,
    filePath: cleanPath,
    fileName,
    ext,
    sizeBytes: stat.size,
    widthPx,
    heightPx,
    nativeDpi: Math.round(nativeDpi),
    widthCm: dimsCm.widthCm,
    heightCm: dimsCm.heightCm,
    hasAlpha: Boolean(meta.hasAlpha),
    colorSpace: tiffMeta?.colorSpace || (meta.space ? String(meta.space).toUpperCase() : 'RGB'),
    previewDataUrl,
    suggestedOrderCode: extractPosOrderCode(fileName),
    suggestedArtId: extractArtId(fileName),
  };
}

async function loadStudioRegistry(userDataDir) {
  const { registryPath } = getEngineDirs(userDataDir);
  try {
    const raw = await fs.promises.readFile(registryPath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveStudioRegistry(userDataDir, items) {
  const { registryPath } = getEngineDirs(userDataDir);
  await fs.promises.mkdir(path.dirname(registryPath), { recursive: true });
  const trimmed = (Array.isArray(items) ? items : []).slice(0, 500);
  const tmpPath = `${registryPath}.tmp-${process.pid}`;
  await fs.promises.writeFile(tmpPath, JSON.stringify(trimmed, null, 2), 'utf8');
  await fs.promises.rename(tmpPath, registryPath);
  return trimmed;
}

async function upsertStudioRegistryEntry(userDataDir, entry) {
  const list = await loadStudioRegistry(userDataDir);
  const filtered = list.filter((item) => item.artId !== entry.artId);
  const next = [entry, ...filtered];
  await saveStudioRegistry(userDataDir, next);
  return entry;
}

async function updateStudioRegistryLink(userDataDir, { artId, orderCode, productionJobId, customerName, notes }) {
  const list = await loadStudioRegistry(userDataDir);
  const cleanArtId = String(artId || '').trim().toUpperCase();
  const idx = list.findIndex((it) => String(it.artId || '').toUpperCase() === cleanArtId);
  if (idx === -1) return null;
  list[idx] = {
    ...list[idx],
    orderCode: orderCode !== undefined ? String(orderCode || '').trim().toUpperCase() : list[idx].orderCode,
    productionJobId: productionJobId !== undefined ? (productionJobId || null) : list[idx].productionJobId,
    customerName: customerName !== undefined ? String(customerName || '').trim() : list[idx].customerName,
    notes: notes !== undefined ? String(notes || '').trim() : list[idx].notes,
    updatedAt: new Date().toISOString(),
  };
  await saveStudioRegistry(userDataDir, list);
  return list[idx];
}

async function writeTiffFileWithColorSpace({
  sourceInput,
  outputPath,
  dpi,
  colorSpace = 'cmyk',
  compression = 'lzw',
}) {
  const sharp = getSharp();
  const cs = String(colorSpace || 'cmyk').toLowerCase() === 'rgb' ? 'rgb' : 'cmyk';
  const comp = ['lzw', 'deflate', 'none'].includes(String(compression || 'lzw').toLowerCase())
    ? String(compression).toLowerCase()
    : 'lzw';
  const d = clampDpi(dpi);

  let pipeline = sharp(sourceInput, { limitInputPixels: false });
  if (cs === 'cmyk') {
    pipeline = pipeline.withIccProfile('cmyk').toColorspace('cmyk');
  } else {
    pipeline = pipeline.toColorspace('srgb');
  }

  await pipeline
    .tiff({
      compression: comp,
      predictor: comp === 'lzw' || comp === 'deflate' ? 'horizontal' : 'none',
      resolutionUnit: 'inch',
      xres: d / 25.4,
      yres: d / 25.4,
    })
    .toFile(outputPath);

  const meta = await readTiffHeaderMetaAsync(outputPath).catch(() => null);
  const stat = await fs.promises.stat(outputPath);
  return {
    filePath: outputPath,
    fileName: path.basename(outputPath),
    sizeBytes: stat.size,
    tiffMeta: meta,
  };
}

async function exportStudioTiff(options = {}, onProgress = () => {}) {
  const sharp = getSharp();
  const {
    sourcePath = '',
    renderedPngBase64 = '',
    width,
    height,
    unit = 'cm',
    dpi = 150,
    lockAspect = true,
    colorSpace = 'cmyk',
    compression = 'lzw',
    flattenBg = '#ffffff',
    mirrorHorizontal = false,
    rotateDeg = 0,
    bleedCm = 0,
    bleedMode = 'white',
    upscaleMode = 'none',
    upscaleModel = 'realesrgan-x4plus',
    upscaleScale = 2,
    tileSize = 256,
    panelize = null,
    metadata = {},
    outputDir = '',
    customFileName = '',
    userDataDir = os.tmpdir(),
    replicateApiToken = '',
  } = options;

  const targetDpi = clampDpi(dpi);
  const artId = String(metadata.artId || '').trim().toUpperCase() || generateArtId();
  const tempWorkDir = path.join(os.tmpdir(), `vc-studio-${crypto.randomBytes(4).toString('hex')}`);
  await fs.promises.mkdir(tempWorkDir, { recursive: true });

  try {
    onProgress({ stage: 'prepare', percent: 10, message: 'Leyendo origen y calculando resolución...' });

    let inputBuffer = null;
    let effectiveSourcePath = '';
    if (renderedPngBase64) {
      const b64 = String(renderedPngBase64).replace(/^data:[^;]+;base64,/, '');
      inputBuffer = Buffer.from(b64, 'base64');
    } else if (sourcePath && (await fileExistsAsync(sourcePath))) {
      effectiveSourcePath = path.resolve(sourcePath);
    } else {
      throw new Error('No se proporcionó un archivo de origen válido.');
    }

    const srcMeta = await sharp(inputBuffer || effectiveSourcePath, { limitInputPixels: false }).metadata();
    const dims = dimensionsToPixels({ width, height, unit, dpi: targetDpi });
    let targetW = dims.widthPx;
    let targetH = dims.heightPx;

    if (lockAspect && srcMeta.width && srcMeta.height && !(Number(width) > 0 && Number(height) > 0)) {
      const ratio = srcMeta.height / srcMeta.width;
      targetH = Math.max(1, Math.round(targetW * ratio));
    }

    const qualityInfo = evaluateExportQuality({
      sourceWidthPx: srcMeta.width || targetW,
      sourceHeightPx: srcMeta.height || targetH,
      targetWidthPx: targetW,
      targetHeightPx: targetH,
      targetDpi,
    });

    let workingInput = inputBuffer || effectiveSourcePath;
    let upscaledWith = 'none';
    let resolvedUpscaleMode = String(upscaleMode || 'none').toLowerCase();

    if (resolvedUpscaleMode === 'auto') {
      resolvedUpscaleMode = qualityInfo.status === 'pixelated' || qualityInfo.status === 'acceptable'
        ? 'sharp-pro'
        : 'none';
      const enginesInfo = await detectUpscalerEngines(userDataDir, { replicateApiToken });
      if (resolvedUpscaleMode !== 'none' && enginesInfo.realesrganInstalled) {
        resolvedUpscaleMode = 'realesrgan';
      }
    }

    if (resolvedUpscaleMode !== 'none') {
      const chosenScale = upscaleMode === 'auto' ? qualityInfo.recommendedScale : upscaleScale;
      const upRes = await upscaleToPng({
        inputPath: effectiveSourcePath,
        inputBuffer,
        tempDir: tempWorkDir,
        userDataDir,
        engine: resolvedUpscaleMode,
        model: upscaleModel,
        scale: chosenScale,
        tileSize,
        sharpenLevel: qualityInfo.status === 'pixelated' ? 'strong' : 'normal',
        replicateApiToken,
        onProgress,
      });
      workingInput = upRes.pngPath;
      upscaledWith = upRes.engineUsed;
    }

    onProgress({ stage: 'transform', percent: 62, message: 'Aplicando medidas exactas, sangrado y color CMYK...' });

    let pipeline = sharp(workingInput, { limitInputPixels: false });
    const rot = Number(rotateDeg) || 0;
    if (rot === 90 || rot === 180 || rot === 270) {
      pipeline = pipeline.rotate(rot);
    }
    if (mirrorHorizontal) {
      pipeline = pipeline.flop();
    }
    if (flattenBg || colorSpace === 'cmyk') {
      pipeline = pipeline.flatten({ background: flattenBg || '#ffffff' });
    }

    pipeline = pipeline.resize(targetW, targetH, {
      fit: lockAspect ? 'inside' : 'fill',
      kernel: 'lanczos3',
      fastShrinkOnLoad: false,
    });

    const bleedNumCm = Math.max(0, Number(bleedCm) || 0);
    const bleedPx = bleedNumCm > 0 ? Math.round((bleedNumCm / 2.54) * targetDpi) : 0;
    if (bleedPx > 0) {
      pipeline = pipeline.extend({
        top: bleedPx,
        bottom: bleedPx,
        left: bleedPx,
        right: bleedPx,
        extendWith: bleedMode === 'extend' ? 'copy' : 'background',
        background: flattenBg || '#ffffff',
      });
    }

    const masterPng = path.join(tempWorkDir, 'master-ready.png');
    await pipeline.png({ compressionLevel: 1 }).toFile(masterPng);
    const masterMeta = await sharp(masterPng, { limitInputPixels: false }).metadata();
    const finalW = masterMeta.width || targetW + bleedPx * 2;
    const finalH = masterMeta.height || targetH + bleedPx * 2;

    const finalPhysicalCm = pixelsToDimensions({
      widthPx: finalW,
      heightPx: finalH,
      unit: 'cm',
      dpi: targetDpi,
    });

    const resolvedOutDir = path.resolve(
      outputDir || (effectiveSourcePath ? path.dirname(effectiveSourcePath) : os.tmpdir()),
    );
    await fs.promises.mkdir(resolvedOutDir, { recursive: true });

    const shouldPanelize =
      Boolean(panelize?.enabled) &&
      Number(panelize?.rollWidthCm) > 10 &&
      finalPhysicalCm.widthCm > Number(panelize.rollWidthCm);

    const exportedFiles = [];

    if (shouldPanelize) {
      const rollCm = Number(panelize.rollWidthCm);
      const overlapCm = Math.max(0, Math.min(rollCm * 0.25, Number(panelize.overlapCm ?? 2.5)));
      const rollPx = Math.max(32, Math.round((rollCm / 2.54) * targetDpi));
      const overlapPx = Math.round((overlapCm / 2.54) * targetDpi);
      const stepPx = Math.max(16, rollPx - overlapPx);
      const panelCount = Math.max(2, Math.ceil((finalW - overlapPx) / stepPx));

      for (let i = 0; i < panelCount; i += 1) {
        const left = Math.min(Math.max(0, finalW - 1), i * stepPx);
        const widthSlice = Math.min(rollPx, finalW - left);
        if (widthSlice <= 0) break;

        onProgress({
          stage: 'tiff',
          percent: Math.round(70 + ((i + 1) / panelCount) * 20),
          message: `Exportando panel ${i + 1} de ${panelCount} (${colorSpace.toUpperCase()} ${compression.toUpperCase()})...`,
        });

        const panelPng = path.join(tempWorkDir, `panel-${i + 1}.png`);
        await sharp(masterPng, { limitInputPixels: false })
          .extract({ left, top: 0, width: widthSlice, height: finalH })
          .png({ compressionLevel: 1 })
          .toFile(panelPng);

        const panelSuffix = `PANEL ${i + 1}de${panelCount}`;
        const panelFileName = customFileName
          ? buildPanelCustomName(customFileName, panelSuffix, artId)
          : buildStandardArtFilename({
              materialCode: metadata.materialCode || '',
              title: metadata.title || path.basename(effectiveSourcePath || 'ARTE', path.extname(effectiveSourcePath || '')),
              widthCm: Number(((widthSlice / targetDpi) * 2.54).toFixed(1)),
              heightCm: finalPhysicalCm.heightCm,
              advisorName: metadata.advisorName || '',
              copies: metadata.copies || 1,
              deliveryTimeText: metadata.deliveryTimeText || '',
              finishTags: metadata.finishTags || [],
              isUrgent: Boolean(metadata.isUrgent),
              orderCode: metadata.orderCode || '',
              artId,
              panelSuffix,
              ext: '.tif',
            });

        const outPath = path.join(resolvedOutDir, panelFileName);
        const written = await writeTiffFileWithColorSpace({
          sourceInput: panelPng,
          outputPath: outPath,
          dpi: targetDpi,
          colorSpace,
          compression,
        });
        exportedFiles.push(written);
      }
    } else {
      onProgress({
        stage: 'tiff',
        percent: 82,
        message: `Codificando TIFF ${colorSpace.toUpperCase()} (${compression.toUpperCase()}) a ${targetDpi} DPI...`,
      });

      let outFileName = String(customFileName || '').trim();
      if (outFileName) {
        if (!/\.(?:tif|tiff)$/i.test(outFileName)) outFileName += '.tif';
        if (!extractArtId(outFileName)) {
          outFileName = outFileName.replace(/\.(tif|tiff)$/i, ` [${artId}].tif`);
        }
      } else {
        outFileName = buildStandardArtFilename({
          materialCode: metadata.materialCode || '',
          title: metadata.title || path.basename(effectiveSourcePath || 'ARTE', path.extname(effectiveSourcePath || '')),
          widthCm: dims.widthCm,
          heightCm: dims.heightCm,
          advisorName: metadata.advisorName || '',
          copies: metadata.copies || 1,
          deliveryTimeText: metadata.deliveryTimeText || '',
          finishTags: metadata.finishTags || [],
          isUrgent: Boolean(metadata.isUrgent),
          orderCode: metadata.orderCode || '',
          artId,
          ext: '.tif',
        });
      }

      const outPath = path.join(resolvedOutDir, outFileName);
      const written = await writeTiffFileWithColorSpace({
        sourceInput: masterPng,
        outputPath: outPath,
        dpi: targetDpi,
        colorSpace,
        compression,
      });
      exportedFiles.push(written);
    }

    onProgress({ stage: 'thumb', percent: 94, message: 'Generando miniatura WebP y estimando tinta...' });
    const { thumbsDir } = getEngineDirs(userDataDir);
    await fs.promises.mkdir(thumbsDir, { recursive: true });
    const thumbPath = path.join(thumbsDir, `${artId}.webp`);
    const thumbBuf = await sharp(masterPng, { limitInputPixels: false })
      .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    await fs.promises.writeFile(thumbPath, thumbBuf);
    const thumbDataUrl = `data:image/webp;base64,${thumbBuf.toString('base64')}`;

    const inkEstimate = await estimateCmykInkFromImageFile(masterPng, {
      widthCm: dims.widthCm,
      heightCm: dims.heightCm,
      copies: metadata.copies || 1,
    }).catch(() => null);

    const regEntry = await upsertStudioRegistryEntry(userDataDir, {
      artId,
      fileName: exportedFiles[0]?.fileName || '',
      filePath: exportedFiles[0]?.filePath || '',
      panelCount: exportedFiles.length,
      allPaths: exportedFiles.map((f) => f.filePath),
      orderCode: String(metadata.orderCode || '').trim().toUpperCase(),
      productionJobId: metadata.productionJobId || null,
      customerName: String(metadata.customerName || '').trim(),
      materialCode: String(metadata.materialCode || '').trim(),
      advisorName: String(metadata.advisorName || '').trim(),
      widthCm: dims.widthCm,
      heightCm: dims.heightCm,
      dpi: targetDpi,
      colorSpace,
      compression,
      upscaledWith,
      thumbPath,
      inkEstimate,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    onProgress({ stage: 'done', percent: 100, message: `Exportado con éxito (${artId})` });

    return {
      ok: true,
      artId,
      files: exportedFiles,
      thumbPath,
      thumbDataUrl,
      inkEstimate,
      upscaledWith,
      qualityInfo,
      registryEntry: regEntry,
      orderCode: regEntry.orderCode,
      productionJobId: regEntry.productionJobId,
    };
  } finally {
    await fs.promises.rm(tempWorkDir, { recursive: true, force: true }).catch(() => {});
  }
}

function buildPanelCustomName(customName, panelSuffix, artId) {
  const clean = String(customName || '').trim().replace(/\.(tif|tiff)$/i, '');
  const withPanel = `${clean} ${panelSuffix}`;
  if (extractArtId(withPanel)) return `${withPanel}.tif`;
  return `${withPanel} [${artId}].tif`;
}

async function optimizeExistingTiff({
  filePath,
  convertToCmyk = true,
  targetDpi = null,
  compression = 'lzw',
}) {
  const cleanPath = path.resolve(String(filePath || ''));
  if (!cleanPath || !(await fileExistsAsync(cleanPath))) {
    throw new Error('Archivo TIFF no encontrado.');
  }
  const sharp = getSharp();
  const beforeStat = await fs.promises.stat(cleanPath);
  const meta = await sharp(cleanPath, { limitInputPixels: false }).metadata();
  const tiffHeader = await readTiffHeaderMetaAsync(cleanPath).catch(() => null);
  const dpi = targetDpi ? clampDpi(targetDpi) : clampDpi(tiffHeader?.dpiX || meta.density || 150);

  const dir = path.dirname(cleanPath);
  const base = path.basename(cleanPath, path.extname(cleanPath));
  const suffix = `[OPT-${convertToCmyk ? 'CMYK' : 'RGB'}-${String(compression).toUpperCase()}]`;
  const outPath = path.join(dir, `${base} ${suffix}.tif`);

  const tmpPng = path.join(os.tmpdir(), `vc-opt-${Date.now()}.png`);
  try {
    await sharp(cleanPath, { limitInputPixels: false })
      .flatten({ background: '#ffffff' })
      .png({ compressionLevel: 1 })
      .toFile(tmpPng);

    const written = await writeTiffFileWithColorSpace({
      sourceInput: tmpPng,
      outputPath: outPath,
      dpi,
      colorSpace: convertToCmyk ? 'cmyk' : 'rgb',
      compression,
    });

    const savedBytes = Math.max(0, beforeStat.size - written.sizeBytes);
    const savedPct = beforeStat.size > 0 ? Math.round((savedBytes / beforeStat.size) * 100) : 0;
    return {
      ok: true,
      sourcePath: cleanPath,
      outputPath: written.filePath,
      outputFileName: written.fileName,
      beforeBytes: beforeStat.size,
      afterBytes: written.sizeBytes,
      savedBytes,
      savedPct,
      tiffMeta: written.tiffMeta,
    };
  } finally {
    await fs.promises.rm(tmpPng, { force: true }).catch(() => {});
  }
}

module.exports = {
  MATERIAL_CODES,
  REALESRGAN_ZIP_URL,
  SUPPORTED_EXTS,
  convertDimension,
  dimensionsToPixels,
  pixelsToDimensions,
  evaluateExportQuality,
  detectUpscalerEngines,
  installRealEsrganEngine,
  upscaleToPng,
  inspectStudioSource,
  exportStudioTiff,
  optimizeExistingTiff,
  loadStudioRegistry,
  saveStudioRegistry,
  upsertStudioRegistryEntry,
  updateStudioRegistryLink,
};
