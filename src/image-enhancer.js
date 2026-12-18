'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { readTiffHeaderMetaAsync } = require('./art-nomenclature');

const REALESRGAN_ZIP_URL =
  'https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip';

const IMAGE_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
  '.gif',
  '.svg',
  '.tif',
  '.tiff',
]);

const ENHANCER_PRESETS = Object.freeze({
  whatsapp_print: {
    id: 'whatsapp_print',
    label: 'WhatsApp / Foto comprimida → Imprenta',
    engine: 'realesrgan',
    model: 'realesr-animevideov3',
    scale: 4,
    tileSize: 'auto',
    denoise: 1,
    sharpen: 1.0,
    clahe: false,
    autoLevels: true,
    brightness: 1.02,
    saturation: 1.08,
    tta: false,
  },
  photo_ultra: {
    id: 'photo_ultra',
    label: 'Foto Realista Ultra HD',
    engine: 'realesrgan',
    model: 'realesrgan-x4plus',
    scale: 4,
    tileSize: 'auto',
    denoise: 0,
    sharpen: 0.6,
    clahe: false,
    autoLevels: false,
    brightness: 1.0,
    saturation: 1.05,
    tta: false,
  },
  logo_vector: {
    id: 'logo_vector',
    label: 'Logo / Ilustración / Bordes Limpios',
    engine: 'realesrgan',
    model: 'realesrgan-x4plus-anime',
    scale: 4,
    tileSize: 'auto',
    denoise: 1,
    sharpen: 1.2,
    clahe: false,
    autoLevels: false,
    brightness: 1.0,
    saturation: 1.03,
    tta: false,
  },
  rescue_dark: {
    id: 'rescue_dark',
    label: 'Rescate Foto Oscura / Lavada',
    engine: 'realesrgan',
    model: 'realesr-animevideov3',
    scale: 2,
    tileSize: 'auto',
    denoise: 1,
    sharpen: 1.0,
    clahe: true,
    autoLevels: true,
    brightness: 1.08,
    saturation: 1.12,
    tta: false,
  },
  product_catalog: {
    id: 'product_catalog',
    label: 'Producto / Catálogo Vibrante',
    engine: 'realesrgan',
    model: 'realesrgan-x4plus',
    scale: 2,
    tileSize: 'auto',
    denoise: 0,
    sharpen: 1.1,
    clahe: false,
    autoLevels: true,
    brightness: 1.02,
    saturation: 1.15,
    tta: false,
  },
  fast_cpu: {
    id: 'fast_cpu',
    label: 'Mejora Rápida CPU (Sin GPU)',
    engine: 'sharp-pro',
    model: 'realesr-animevideov3',
    scale: 2,
    tileSize: 'auto',
    denoise: 1,
    sharpen: 1.2,
    clahe: false,
    autoLevels: false,
    brightness: 1.0,
    saturation: 1.06,
    tta: false,
  },
});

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

async function fileExistsAsync(targetPath) {
  if (!targetPath) return false;
  try {
    await fs.promises.access(targetPath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function getRealEsrganDir(userDataDir) {
  return path.join(userDataDir || os.tmpdir(), 'engines', 'realesrgan');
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
  const realEsrganDir = getRealEsrganDir(userDataDir);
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
          ? 'Motor IA portátil instalado y listo en esta PC (auto-tile seguro contra TDR).'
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

let activeEnhancerChild = null;
let cancelRequested = false;

function cancelActiveEnhancerJob() {
  cancelRequested = true;
  if (activeEnhancerChild && !activeEnhancerChild.killed) {
    try {
      activeEnhancerChild.kill('SIGTERM');
    } catch {
      // Ignore kill error
    }
    setTimeout(() => {
      if (activeEnhancerChild && !activeEnhancerChild.killed) {
        try {
          activeEnhancerChild.kill('SIGKILL');
        } catch {
          // Ignore force kill error
        }
      }
    }, 600);
    return { ok: true, killed: true };
  }
  return { ok: true, killed: false };
}

function normalizeModelName(raw) {
  const m = String(raw || 'realesr-animevideov3').trim();
  if (['realesr-animevideov3', 'realesrgan-x4plus', 'realesrgan-x4plus-anime', 'realesrnet-x4plus'].includes(m)) {
    return m;
  }
  return 'realesr-animevideov3';
}

function buildTileSequence(tileSize) {
  if (tileSize === 'auto' || tileSize === 0 || tileSize === '0' || !tileSize) {
    return [64, 32];
  }
  const n = Math.max(32, Math.min(512, Number(tileSize) || 64));
  const seq = [n];
  if (n > 64) seq.push(64);
  if (n > 32) seq.push(32);
  return seq;
}

async function computeMaxChannelStdev(filePath) {
  const sharp = getSharp();
  const stats = await sharp(filePath, { limitInputPixels: false }).stats();
  let maxStdev = 0;
  for (const ch of stats.channels || []) {
    if (Number(ch.stdev) > maxStdev) maxStdev = Number(ch.stdev);
  }
  return maxStdev;
}

function spawnBinaryStreaming({ exePath, args, cwd, timeoutMs = 240000, onProgress = () => {} }) {
  return new Promise((resolve, reject) => {
    const child = spawn(exePath, args, {
      cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    activeEnhancerChild = child;

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore timeout kill
      }
      reject(new Error(`Proceso IA excedió tiempo máximo (${Math.round(timeoutMs / 1000)}s).`));
    }, timeoutMs);

    const handleChunk = (buf) => {
      const str = buf.toString('utf8');
      const matches = [...str.matchAll(/(\d{1,3}[.,]\d{1,2})\s*%/g)];
      if (matches.length) {
        const last = Number(matches[matches.length - 1][1].replace(',', '.'));
        if (Number.isFinite(last)) {
          onProgress(Math.min(99, Math.max(0, last)));
        }
      }
      return str;
    };

    child.stdout.on('data', (d) => {
      stdout += handleChunk(d);
    });
    child.stderr.on('data', (d) => {
      stderr += handleChunk(d);
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      if (activeEnhancerChild === child) activeEnhancerChild = null;
      if (settled) return;
      settled = true;
      reject(err);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (activeEnhancerChild === child) activeEnhancerChild = null;
      if (settled) return;
      settled = true;
      resolve({ code: code ?? -1, stdout, stderr });
    });
  });
}

async function runRealEsrganSafe({
  exePath,
  modelsDir = null,
  inputPng,
  outputPng,
  model = 'realesr-animevideov3',
  scale = 4,
  tileSize = 'auto',
  tta = false,
  engineKind = 'realesrgan',
  onProgress = () => {},
}) {
  const sharp = getSharp();
  const cleanModel = engineKind === 'upscayl' ? 'upscayl-standard-4x' : normalizeModelName(model);
  const requestedScale = Math.min(4, Math.max(2, Math.round(Number(scale) || 4)));

  // realesrgan-x4plus / x4plus-anime / x4net only accept -s 4 natively; downsample afterward if user asked for 2x/3x
  const supportsVariableScale = cleanModel === 'realesr-animevideov3';
  const binaryScale = supportsVariableScale ? requestedScale : 4;

  const srcMeta = await sharp(inputPng, { limitInputPixels: false }).metadata();
  const inputStdev = await computeMaxChannelStdev(inputPng).catch(() => 10);

  const tilesToTry = buildTileSequence(tileSize);
  let lastError = '';

  cancelRequested = false;

  for (let i = 0; i < tilesToTry.length; i += 1) {
    if (cancelRequested) {
      throw new Error('Proceso cancelado por el usuario.');
    }
    const tile = tilesToTry[i];
    const tmpRawOut = `${outputPng}.try-${tile}.png`;
    await fs.promises.rm(tmpRawOut, { force: true }).catch(() => {});

    onProgress({
      stage: 'upscale',
      percent: 12,
      message: `Motor IA (${cleanModel} · tile=${tile}) procesando...`,
    });

    const args = ['-i', inputPng, '-o', tmpRawOut, '-s', String(binaryScale), '-t', String(tile), '-n', cleanModel, '-f', 'png', '-v'];
    if (modelsDir) args.push('-m', modelsDir);
    if (tta) args.push('-x');

    const { code, stderr, stdout } = await spawnBinaryStreaming({
      exePath,
      args,
      cwd: path.dirname(exePath),
      timeoutMs: 240000,
      onProgress: (pct) => {
        onProgress({
          stage: 'upscale',
          percent: Math.round(12 + pct * 0.7),
          message: `IA GPU ${cleanModel} (tile ${tile}): ${pct.toFixed(0)}%`,
        });
      },
    });

    if (cancelRequested) {
      await fs.promises.rm(tmpRawOut, { force: true }).catch(() => {});
      throw new Error('Proceso cancelado por el usuario.');
    }

    const combinedLog = `${stdout}\n${stderr}`;
    const hasVulkanCrash = /vkWaitForFences failed|VK_ERROR_DEVICE_LOST|vkQueueSubmit failed|failed to allocate/i.test(combinedLog);
    const hasOutput = (await fileExistsAsync(tmpRawOut)) && (await fs.promises.stat(tmpRawOut)).size > 512;

    if (code === 0 && !hasVulkanCrash && hasOutput) {
      // Blank-output protection: if source has contrast, output must not be solid black/empty!
      const outStdev = await computeMaxChannelStdev(tmpRawOut).catch(() => 0);
      if (inputStdev <= 3 || outStdev > 0.8) {
        if (binaryScale !== requestedScale && srcMeta.width && srcMeta.height) {
          const targetW = Math.round(srcMeta.width * requestedScale);
          const targetH = Math.round(srcMeta.height * requestedScale);
          await sharp(tmpRawOut, { limitInputPixels: false })
            .resize(targetW, targetH, { kernel: 'lanczos3' })
            .png({ compressionLevel: 1 })
            .toFile(outputPng);
          await fs.promises.rm(tmpRawOut, { force: true }).catch(() => {});
        } else {
          await fs.promises.rename(tmpRawOut, outputPng);
        }
        return {
          ok: true,
          outputPng,
          modelUsed: cleanModel,
          tileUsed: tile,
          binaryScale,
          requestedScale,
        };
      }
      lastError = `GPU produjo salida en blanco con tile=${tile} (stdev=${outStdev.toFixed(2)})`;
    } else {
      lastError = hasVulkanCrash
        ? `GPU Vulkan TDR con tile=${tile} (vkWaitForFences)`
        : `Motor IA salió con código ${code} (tile=${tile})`;
    }

    await fs.promises.rm(tmpRawOut, { force: true }).catch(() => {});
    if (i < tilesToTry.length - 1) {
      onProgress({
        stage: 'upscale',
        percent: 10,
        message: `${lastError}; reintentando automáticamente con tile=${tilesToTry[i + 1]}...`,
      });
    }
  }

  throw new Error(lastError || 'El motor IA GPU no pudo generar una salida válida.');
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

function parseHexColor(raw) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(raw || '').trim());
  if (!m) return null;
  const hex = m[1];
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

async function removeUniformBackground(inputPngPath, outputPngPath, {
  tolerance = 28,
  targetColor = 'auto',
} = {}) {
  const sharp = getSharp();
  const { data, info } = await sharp(inputPngPath, { limitInputPixels: false })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const pxCount = w * h;
  const tol = Math.max(4, Math.min(120, Number(tolerance) || 28));
  const softTol = tol * 1.45;
  const tolSq = tol * tol;
  const softTolSq = softTol * softTol;

  let ref = parseHexColor(targetColor);
  if (!ref) {
    const corners = [
      0,
      Math.max(0, w - 1),
      Math.max(0, (h - 1) * w),
      Math.max(0, h * w - 1),
    ];
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (const cIdx of corners) {
      sr += data[cIdx * 4];
      sg += data[cIdx * 4 + 1];
      sb += data[cIdx * 4 + 2];
    }
    ref = [Math.round(sr / 4), Math.round(sg / 4), Math.round(sb / 4)];
  }

  const visited = new Uint8Array(pxCount);
  const removed = new Uint8Array(pxCount);
  const queue = new Int32Array(pxCount);
  let head = 0;
  let tail = 0;

  const distSqAt = (idx) => {
    const off = idx * 4;
    const dr = data[off] - ref[0];
    const dg = data[off + 1] - ref[1];
    const db = data[off + 2] - ref[2];
    return dr * dr + dg * dg + db * db;
  };

  const tryPush = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (distSqAt(idx) <= tolSq) {
      removed[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed flood-fill from image border perimeter
  for (let x = 0; x < w; x += 1) {
    tryPush(x);
    if (h > 1) tryPush((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y += 1) {
    tryPush(y * w);
    if (w > 1) tryPush(y * w + (w - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx / w) | 0;
    if (x > 0) tryPush(idx - 1);
    if (x + 1 < w) tryPush(idx + 1);
    if (y > 0) tryPush(idx - w);
    if (y + 1 < h) tryPush(idx + w);
  }

  for (let idx = 0; idx < pxCount; idx += 1) {
    if (removed[idx]) {
      data[idx * 4 + 3] = 0;
      continue;
    }
    const x = idx % w;
    const y = (idx / w) | 0;
    const hasRemovedNeighbor =
      (x > 0 && removed[idx - 1]) ||
      (x + 1 < w && removed[idx + 1]) ||
      (y > 0 && removed[idx - w]) ||
      (y + 1 < h && removed[idx + w]);
    if (hasRemovedNeighbor) {
      const dSq = distSqAt(idx);
      if (dSq <= softTolSq) {
        const d = Math.sqrt(dSq);
        const factor = Math.max(0, Math.min(1, (d - tol) / Math.max(1, softTol - tol)));
        data[idx * 4 + 3] = Math.round(data[idx * 4 + 3] * factor);
      }
    }
  }

  await sharp(data, { raw: { width: w, height: h, channels: 4 }, limitInputPixels: false })
    .png({ compressionLevel: 2 })
    .toFile(outputPngPath);

  return { ok: true, refColor: ref, width: w, height: h };
}

function applyColorAndDetailAdjustments(pipeline, adj = {}) {
  let out = pipeline;
  const rot = Number(adj.rotateDeg) || 0;
  if (rot === 90 || rot === 180 || rot === 270) {
    out = out.rotate(rot);
  }
  if (adj.flipH) out = out.flop();
  if (adj.flipV) out = out.flip();

  const denoise = Math.min(5, Math.max(0, Math.round(Number(adj.denoise) || 0)));
  if (denoise > 0) {
    out = out.median(denoise);
  }

  if (adj.autoLevels) {
    out = out.normalize();
  }

  if (adj.clahe) {
    out = out.clahe({ width: 48, height: 48, maxSlope: 3 });
  }

  const brightness = Number(adj.brightness ?? 1);
  const saturation = Number(adj.saturation ?? 1);
  const hue = Number(adj.hue ?? 0);
  if (
    Math.abs(brightness - 1) > 0.01 ||
    Math.abs(saturation - 1) > 0.01 ||
    Math.abs(hue) > 0.5
  ) {
    out = out.modulate({
      brightness: Math.min(2, Math.max(0.3, brightness)),
      saturation: Math.min(2.5, Math.max(0, saturation)),
      hue: Math.round(hue),
    });
  }

  const gamma = Number(adj.gamma ?? 1);
  if (gamma >= 1.05 && gamma <= 3.0) {
    out = out.gamma(gamma);
  }

  const sharpen = Number(adj.sharpen ?? 0);
  if (sharpen > 0.05) {
    out = out.sharpen({
      sigma: Math.min(3.5, Math.max(0.3, sharpen)),
      m1: 1.0,
      m2: 2.2,
    });
  }

  return out;
}

async function writeTiffFileWithColorSpace({
  sourceInput,
  outputPath,
  dpi = 150,
  colorSpace = 'cmyk',
  compression = 'lzw',
}) {
  const sharp = getSharp();
  const cs = String(colorSpace || 'cmyk').toLowerCase() === 'rgb' ? 'rgb' : 'cmyk';
  const comp = ['lzw', 'deflate', 'none'].includes(String(compression || 'lzw').toLowerCase())
    ? String(compression).toLowerCase()
    : 'lzw';
  const d = Math.min(1200, Math.max(18, Math.round(Number(dpi) || 150)));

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

  const tiffMeta = await readTiffHeaderMetaAsync(outputPath).catch(() => null);
  const stat = await fs.promises.stat(outputPath);
  return {
    filePath: outputPath,
    fileName: path.basename(outputPath),
    sizeBytes: stat.size,
    tiffMeta,
  };
}

async function inspectEnhancerSource({ filePath }) {
  const cleanPath = path.resolve(String(filePath || ''));
  if (!cleanPath || !(await fileExistsAsync(cleanPath))) {
    return { ok: false, message: 'No se encontró la imagen.' };
  }
  const ext = path.extname(cleanPath).toLowerCase();
  if (!IMAGE_EXTS.has(ext)) {
    return { ok: false, message: `Formato no compatible en Mejorador IA (${ext}). Usa JPG, PNG, WebP, SVG o TIFF.` };
  }
  const sharp = getSharp();
  const stat = await fs.promises.stat(cleanPath);
  const meta = await sharp(cleanPath, { limitInputPixels: false }).metadata();
  const thumbBuf = await sharp(cleanPath, { limitInputPixels: false })
    .resize(720, 720, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();

  return {
    ok: true,
    filePath: cleanPath,
    fileName: path.basename(cleanPath),
    ext,
    sizeBytes: stat.size,
    widthPx: Number(meta.width || 0),
    heightPx: Number(meta.height || 0),
    hasAlpha: Boolean(meta.hasAlpha),
    colorSpace: meta.space ? String(meta.space).toUpperCase() : 'RGB',
    previewDataUrl: `data:image/webp;base64,${thumbBuf.toString('base64')}`,
  };
}

async function previewImageAdjustments({
  filePath,
  adjustments = {},
  bgRemoval = null,
}) {
  const cleanPath = path.resolve(String(filePath || ''));
  if (!cleanPath || !(await fileExistsAsync(cleanPath))) {
    return { ok: false, message: 'Imagen no encontrada.' };
  }
  const sharp = getSharp();
  const tmpDir = path.join(os.tmpdir(), `vc-ie-prev-${crypto.randomBytes(4).toString('hex')}`);
  await fs.promises.mkdir(tmpDir, { recursive: true });
  try {
    const proxyPng = path.join(tmpDir, 'proxy.png');
    let pipe = sharp(cleanPath, { limitInputPixels: false })
      .resize(720, 720, { fit: 'inside', withoutEnlargement: true });
    pipe = applyColorAndDetailAdjustments(pipe, adjustments);
    await pipe.png({ compressionLevel: 1 }).toFile(proxyPng);

    let finalSource = proxyPng;
    if (bgRemoval?.enabled) {
      const cutPng = path.join(tmpDir, 'cut.png');
      await removeUniformBackground(proxyPng, cutPng, {
        tolerance: bgRemoval.tolerance,
        targetColor: bgRemoval.targetColor || 'auto',
      });
      finalSource = cutPng;
    }

    const outMeta = await sharp(finalSource).metadata();
    const outBuf = await sharp(finalSource).webp({ quality: 86 }).toBuffer();
    return {
      ok: true,
      widthPx: outMeta.width || 0,
      heightPx: outMeta.height || 0,
      previewDataUrl: `data:image/webp;base64,${outBuf.toString('base64')}`,
    };
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function enhanceImage(options = {}, onProgress = () => {}) {
  const startedAt = Date.now();
  const sharp = getSharp();
  const {
    filePath,
    engine = 'realesrgan',
    model = 'realesr-animevideov3',
    scale = 4,
    tileSize = 'auto',
    tta = false,
    adjustments = {},
    bgRemoval = null,
    outputFormat = 'png',
    quality = 92,
    dpi = 150,
    maxWidthPx = null,
    maxHeightPx = null,
    suffix = '',
    outputDir = '',
    userDataDir = os.tmpdir(),
    replicateApiToken = '',
  } = options;

  const cleanPath = path.resolve(String(filePath || ''));
  if (!cleanPath || !(await fileExistsAsync(cleanPath))) {
    throw new Error('No se encontró la imagen de origen.');
  }

  const statBefore = await fs.promises.stat(cleanPath);
  const metaBefore = await sharp(cleanPath, { limitInputPixels: false }).metadata();
  const beforeWidth = Number(metaBefore.width || 0);
  const beforeHeight = Number(metaBefore.height || 0);

  const tmpDir = path.join(os.tmpdir(), `vc-ie-run-${crypto.randomBytes(4).toString('hex')}`);
  await fs.promises.mkdir(tmpDir, { recursive: true });

  let engineUsed = String(engine || 'realesrgan').toLowerCase();
  let modelUsed = normalizeModelName(model);
  let tileUsed = null;
  let warning = '';

  try {
    onProgress({ stage: 'prepare', percent: 5, message: 'Preparando imagen original...' });

    const srcPng = path.join(tmpDir, 'source.png');
    await sharp(cleanPath, { limitInputPixels: false })
      .png({ compressionLevel: 1 })
      .toFile(srcPng);

    // Optional pre-denoise when strong noise is present
    const preInputPng = path.join(tmpDir, 'pre-clean.png');
    const preDenoise = Math.min(3, Math.max(0, Math.round(Number(adjustments.denoise) || 0)));
    if (preDenoise > 0) {
      await sharp(srcPng, { limitInputPixels: false }).median(preDenoise).png({ compressionLevel: 1 }).toFile(preInputPng);
    } else {
      await fs.promises.copyFile(srcPng, preInputPng);
    }

    const reqScale = Math.min(8, Math.max(1, Math.round(Number(scale) || 4)));
    let workingPng = preInputPng;

    if (reqScale > 1 && engineUsed !== 'none') {
      const passes = reqScale === 8 ? [4, 2] : [reqScale];

      for (let pIdx = 0; pIdx < passes.length; pIdx += 1) {
        const passScale = passes[pIdx];
        const passOutPng = path.join(tmpDir, `upscaled-p${pIdx}.png`);
        const curMeta = await sharp(workingPng, { limitInputPixels: false }).metadata();
        const curW = curMeta.width || 100;
        const curH = curMeta.height || 100;
        if (Math.max(curW * passScale, curH * passScale) > 16000) {
          warning = 'Escala final limitada a 16000 px para proteger RAM.';
          break;
        }

        if (engineUsed === 'realesrgan' || engineUsed === 'upscayl') {
          const enginesInfo = await detectUpscalerEngines(userDataDir, { replicateApiToken });
          const picked = enginesInfo.engines.find((e) => e.id === engineUsed && e.available);
          if (picked?.exePath) {
            try {
              const gpuRes = await runRealEsrganSafe({
                exePath: picked.exePath,
                modelsDir: picked.modelsDir || null,
                inputPng: workingPng,
                outputPng: passOutPng,
                model: modelUsed,
                scale: passScale,
                tileSize,
                tta: Boolean(tta),
                engineKind: engineUsed,
                onProgress,
              });
              workingPng = gpuRes.outputPng;
              modelUsed = gpuRes.modelUsed;
              tileUsed = gpuRes.tileUsed;
              continue;
            } catch (err) {
              if (/cancelado/i.test(err?.message || '')) throw err;
              warning = `Respaldo automático a Sharp Pro CPU (${err?.message || 'GPU no disponible'}).`;
              engineUsed = 'sharp-pro';
            }
          } else {
            warning = 'Motor IA local no instalado; usando Sharp Pro CPU.';
            engineUsed = 'sharp-pro';
          }
        }

        if (engineUsed === 'replicate' && String(replicateApiToken || '').trim()) {
          onProgress({ stage: 'upscale', percent: 45, message: `Mejorando en nube Replicate (${passScale}x)...` });
          const buf = await runReplicateUpscale(workingPng, { scale: passScale, apiToken: replicateApiToken });
          await fs.promises.writeFile(passOutPng, buf);
          workingPng = passOutPng;
          continue;
        }

        // Sharp Pro CPU high-quality Lanczos3 + sharpening
        engineUsed = 'sharp-pro';
        onProgress({ stage: 'upscale', percent: 50, message: `Escalado Sharp Pro CPU (${passScale}x)...` });
        const tw = Math.min(16000, Math.round(curW * passScale));
        const th = Math.min(16000, Math.round(curH * passScale));
        await sharp(workingPng, { limitInputPixels: false })
          .resize(tw, th, { kernel: 'lanczos3', fastShrinkOnLoad: false })
          .png({ compressionLevel: 1 })
          .toFile(passOutPng);
        workingPng = passOutPng;
      }
    } else if (reqScale === 1) {
      engineUsed = 'adjust-only';
    }

    onProgress({ stage: 'adjust', percent: 84, message: 'Aplicando color, nitidez y retoques finales...' });

    const gradedPng = path.join(tmpDir, 'graded.png');
    let postPipe = sharp(workingPng, { limitInputPixels: false });
    postPipe = applyColorAndDetailAdjustments(postPipe, { ...adjustments, denoise: 0 });
    if ((Number(maxWidthPx) > 0) || (Number(maxHeightPx) > 0)) {
      postPipe = postPipe.resize(
        Number(maxWidthPx) > 0 ? Math.min(16000, Math.round(Number(maxWidthPx))) : null,
        Number(maxHeightPx) > 0 ? Math.min(16000, Math.round(Number(maxHeightPx))) : null,
        { fit: 'inside', withoutEnlargement: false, kernel: 'lanczos3' },
      );
    }
    await postPipe.png({ compressionLevel: 1 }).toFile(gradedPng);

    let finalInputPng = gradedPng;
    if (bgRemoval?.enabled) {
      onProgress({ stage: 'bg', percent: 88, message: 'Recortando fondo uniforme a PNG transparente...' });
      const cutPng = path.join(tmpDir, 'cut.png');
      await removeUniformBackground(gradedPng, cutPng, {
        tolerance: bgRemoval.tolerance,
        targetColor: bgRemoval.targetColor || 'auto',
      });
      finalInputPng = cutPng;
    }

    const fmt = ['png', 'jpg', 'webp', 'tiff'].includes(String(outputFormat || 'png').toLowerCase())
      ? String(outputFormat).toLowerCase()
      : 'png';
    const targetDir = path.resolve(outputDir || path.dirname(cleanPath));
    await fs.promises.mkdir(targetDir, { recursive: true });

    const baseName = path.basename(cleanPath, path.extname(cleanPath));
    const cleanSuffix = String(suffix || (reqScale > 1 ? `_IA_${reqScale}x` : '_MEJORADA')).replace(/[<>:"/\\|?*\x00-\x1f]+/g, '');
    const extMap = { png: '.png', jpg: '.jpg', webp: '.webp', tiff: '.tif' };
    let outName = `${baseName}${cleanSuffix}${extMap[fmt]}`;
    let outPath = path.join(targetDir, outName);
    if (outPath.toLowerCase() === cleanPath.toLowerCase() || (await fileExistsAsync(outPath))) {
      outName = `${baseName}${cleanSuffix}_${Date.now().toString().slice(-4)}${extMap[fmt]}`;
      outPath = path.join(targetDir, outName);
    }

    onProgress({ stage: 'save', percent: 93, message: `Guardando ${fmt.toUpperCase()} de alta calidad...` });

    const q = Math.min(100, Math.max(50, Math.round(Number(quality) || 92)));
    const targetDpi = Math.min(1200, Math.max(18, Math.round(Number(dpi) || 150)));

    if (fmt === 'tiff') {
      await writeTiffFileWithColorSpace({
        sourceInput: finalInputPng,
        outputPath: outPath,
        dpi: targetDpi,
        colorSpace: 'cmyk',
        compression: 'lzw',
      });
    } else if (fmt === 'jpg') {
      await sharp(finalInputPng, { limitInputPixels: false })
        .flatten({ background: '#ffffff' })
        .withMetadata({ density: targetDpi })
        .jpeg({ quality: q, mozjpeg: true, chromaSubsampling: '4:4:4' })
        .toFile(outPath);
    } else if (fmt === 'webp') {
      await sharp(finalInputPng, { limitInputPixels: false })
        .webp({ quality: q })
        .toFile(outPath);
    } else {
      await sharp(finalInputPng, { limitInputPixels: false })
        .withMetadata({ density: targetDpi })
        .png({ compressionLevel: 6 })
        .toFile(outPath);
    }

    const metaAfter = await sharp(outPath, { limitInputPixels: false }).metadata();
    const statAfter = await fs.promises.stat(outPath);

    const [beforePrevBuf, afterPrevBuf] = await Promise.all([
      sharp(cleanPath, { limitInputPixels: false })
        .resize(900, 900, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer(),
      sharp(finalInputPng, { limitInputPixels: false })
        .resize(900, 900, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer(),
    ]);

    onProgress({ stage: 'done', percent: 100, message: `Listo: ${outName}` });

    return {
      ok: true,
      sourcePath: cleanPath,
      outputPath: outPath,
      outputFileName: outName,
      outputFormat: fmt,
      beforeWidth,
      beforeHeight,
      afterWidth: Number(metaAfter.width || 0),
      afterHeight: Number(metaAfter.height || 0),
      beforeBytes: statBefore.size,
      afterBytes: statAfter.size,
      engineUsed,
      modelUsed,
      tileUsed,
      elapsedMs: Date.now() - startedAt,
      beforePreviewUrl: `data:image/webp;base64,${beforePrevBuf.toString('base64')}`,
      afterPreviewUrl: `data:image/webp;base64,${afterPrevBuf.toString('base64')}`,
      warning,
    };
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = {
  REALESRGAN_ZIP_URL,
  IMAGE_EXTS,
  ENHANCER_PRESETS,
  detectUpscalerEngines,
  runRealEsrganSafe,
  runReplicateUpscale,
  removeUniformBackground,
  applyColorAndDetailAdjustments,
  writeTiffFileWithColorSpace,
  inspectEnhancerSource,
  previewImageAdjustments,
  enhanceImage,
  cancelActiveEnhancerJob,
};
