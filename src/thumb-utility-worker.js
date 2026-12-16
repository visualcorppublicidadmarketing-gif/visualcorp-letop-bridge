'use strict';

/**
 * Isolated Electron utilityProcess worker for heavy sharp image decoding & WebP thumbnail generation.
 * Keeps libvips native work off the Electron main process event loop.
 */
let sharpMod = null;
function loadSharpWorker() {
  if (sharpMod !== null) return sharpMod;
  try {
    const loaded = require('sharp');
    if (loaded && typeof loaded.cache === 'function') {
      loaded.cache(false);
    }
    if (loaded && typeof loaded.concurrency === 'function') {
      loaded.concurrency(1);
    }
    sharpMod = loaded;
  } catch {
    sharpMod = undefined;
  }
  return sharpMod;
}

if (process.parentPort && typeof process.parentPort.on === 'function') {
  process.parentPort.on('message', async (event) => {
    const msg = event?.data && typeof event.data === 'object' ? event.data : {};
    const id = msg.id;
    const reply = (payload) => {
      try {
        process.parentPort.postMessage({ id, ...payload });
      } catch {
        // Parent port closed
      }
    };

    if (msg.type === 'ping') {
      reply({ ok: true, pong: true });
      return;
    }

    const sharp = loadSharpWorker();
    if (!sharp) {
      reply({ ok: false, error: 'sharp_unavailable' });
      return;
    }

    const sourcePath = String(msg.sourcePath || '').trim();
    const outputWebpPath = String(msg.outputWebpPath || '').trim();
    const maxWidth = Math.max(64, Math.min(2048, Number(msg.maxWidth) || 480));
    const quality = Math.max(30, Math.min(95, Number(msg.quality) || 78));
    const flat = Boolean(msg.flat);
    const concurrency = Math.max(1, Math.min(4, Number(msg.concurrency) || 1));

    if (!sourcePath || !outputWebpPath) {
      reply({ ok: false, error: 'missing_paths' });
      return;
    }

    try {
      if (typeof sharp.concurrency === 'function') {
        sharp.concurrency(concurrency);
      }
      let pipeline = sharp(sourcePath, {
        page: 0,
        limitInputPixels: false,
        unlimited: true,
        sequentialRead: false,
        failOn: 'none',
      });
      pipeline = flat ? pipeline.removeAlpha() : pipeline.rotate();
      const info = await pipeline
        .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
        .toColorspace('srgb')
        .webp({ quality, effort: flat ? 2 : 3 })
        .toFile(outputWebpPath);

      reply({
        ok: true,
        engine: flat ? 'utility-sharp-flat' : 'utility-sharp-random',
        contentType: 'image/webp',
        path: outputWebpPath,
        sizeBytes: Number(info?.size || 0),
        width: Number(info?.width || 0),
        height: Number(info?.height || 0),
      });
    } catch (err) {
      reply({ ok: false, error: err?.message || 'sharp_error' });
    }
  });
}
