import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');
const {
  ArtStabilityTracker,
  extractEmbeddedPreviewFromBuffer,
  extractEmbeddedPreviewBuffer,
  generateWebpThumbnail,
  autoDetectArtQueueDir,
} = require('../src/art-queue-worker.js');
const {
  checkTcpPort,
  translateWindowsSmbError,
  runDiskPreflightDiagnostics,
} = require('../src/network-drives.js');
const {
  captureDesktopViaElectron,
  isValidRemoteScreenshot,
} = require('../src/remote-screenshot.js');

test('Motor 1 (8BIM 0x040C): extrae miniatura JPEG embebida de TIFF falso/pesado sin decodificar raster', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-8bim-'));
  try {
    const embeddedJpg = await sharp({
      create: { width: 120, height: 80, channels: 3, background: { r: 220, g: 40, b: 140 } },
    })
      .jpeg({ quality: 80 })
      .toBuffer();

    // Build Photoshop 8BIM Resource ID 0x040C (28-byte thumbnail header + JPEG)
    const sig = Buffer.from('8BIM', 'ascii');
    const resId = Buffer.alloc(2);
    resId.writeUInt16BE(0x040c, 0);
    const namePad = Buffer.from([0x00, 0x00]); // Pascal empty string padded to even bytes
    const dataSize = Buffer.alloc(4);
    dataSize.writeUInt32BE(28 + embeddedJpg.length, 0);
    const thumbHdr = Buffer.alloc(28, 0);
    const junkPrefix = Buffer.from('II*\0corrupted_main_tiff_body_here_');
    const fakeTiffBuf = Buffer.concat([junkPrefix, sig, resId, namePad, dataSize, thumbHdr, embeddedJpg, Buffer.alloc(128)]);

    const extracted = extractEmbeddedPreviewFromBuffer(fakeTiffBuf);
    assert.ok(extracted && extracted.length >= embeddedJpg.length - 4);
    assert.equal(extracted[0], 0xff);
    assert.equal(extracted[1], 0xd8);

    const fakeTifPath = path.join(tmpDir, 'vn prueba 100x100 vic (1V).tif');
    const outWebp = path.join(tmpDir, 'out.webp');
    fs.writeFileSync(fakeTifPath, fakeTiffBuf);

    const bufFromFile = extractEmbeddedPreviewBuffer(fakeTifPath);
    assert.ok(bufFromFile && bufFromFile.length > 0);

    const res = await generateWebpThumbnail(fakeTifPath, outWebp, { enableShellFallback: false });
    assert.equal(res.ok, true);
    assert.equal(res.engine, 'embedded-8bim');
    assert.ok(fs.existsSync(outWebp));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Motor 2: genera miniatura WebP de imagen RGBA/TIFF sin sequentialRead', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-tif2-'));
  try {
    const srcTif = path.join(tmpDir, 'ec banner 200x100 jessy (2V).tif');
    const outWebp = path.join(tmpDir, 'out2.webp');
    await sharp({
      create: { width: 320, height: 180, channels: 4, background: { r: 10, g: 140, b: 220, alpha: 0.9 } },
    })
      .tiff()
      .toFile(srcTif);

    const res = await generateWebpThumbnail(srcTif, outWebp, { enableShellFallback: false });
    assert.equal(res.ok, true);
    assert.ok(res.sizeBytes > 50);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ArtStabilityTracker espera 6000ms para archivos >=100 MB y 3500ms para menores', () => {
  const tracker = new ArtStabilityTracker(3500, 6000);
  const t0 = 10_000;
  const small = { fileName: 'small.tif', sizeBytes: 50 * 1024 * 1024, mtimeMs: 1000 };
  const large = { fileName: 'large.tif', sizeBytes: 410 * 1024 * 1024, mtimeMs: 1000 };

  assert.equal(tracker.observe([small, large], t0).length, 0);
  const at4s = tracker.observe([small, large], t0 + 4000).map((f) => f.fileName);
  assert.deepEqual(at4s, ['small.tif']);
  const at6s = tracker.observe([small, large], t0 + 6100).map((f) => f.fileName);
  assert.deepEqual(at6s.sort(), ['large.tif', 'small.tif']);
});

test('translateWindowsSmbError traduce códigos comunes de Windows a mensajes accionables', () => {
  assert.match(translateWindowsSmbError('System error 1219: Multiple connections'), /1219/);
  assert.match(translateWindowsSmbError('Logon failure: unknown user name or bad password (1326)'), /1326/);
  assert.match(translateWindowsSmbError('The network path was not found. (53)'), /Tailscale|53/);
  assert.match(translateWindowsSmbError('You cannot access this shared folder because insecure guest logons are blocked 3227320323'), /invitado/i);
  assert.match(translateWindowsSmbError('System error 67 has occurred'), /67/);
});

test('checkTcpPort detecta puerto abierto y rechazado con latencia precisa', async () => {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  try {
    const openRes = await checkTcpPort('127.0.0.1', addr.port, 1000);
    assert.equal(openRes.reachable, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  const closedRes = await checkTcpPort('127.0.0.1', addr.port, 500);
  assert.equal(closedRes.reachable, false);
});

test('autoDetectArtQueueDir localiza New Artes Finales y runDiskPreflightDiagnostics retorna 4 pasos', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-autodetect-'));
  try {
    const expectedDir = path.join(tmpDir, 'New Artes Finales');
    fs.mkdirSync(expectedDir, { recursive: true });
    const detected = autoDetectArtQueueDir([], [{ letter: 'UNC', uncPath: tmpDir }]);
    assert.equal(detected.found, true);
    assert.equal(detected.dirPath, expectedDir);

    const report = await runDiskPreflightDiagnostics({
      shares: [],
      activeMappings: [],
      tailscaleStatus: { installed: true, online: true, ip: '100.64.0.5' },
    });
    assert.equal(report.steps.length, 4);
    assert.equal(report.steps[1].status, 'ok');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('captureDesktopViaElectron genera JPEG válido y reescala si supera límite', async () => {
  const smallJpg = Buffer.from('/9j/2Q==', 'base64');
  const fakeCapturer = {
    async getSources() {
      return [
        {
          thumbnail: {
            isEmpty: () => false,
            getSize: () => ({ width: 1280, height: 720 }),
            resize: () => ({
              getSize: () => ({ width: 1024, height: 576 }),
              toJPEG: () => smallJpg,
            }),
            toJPEG: () => Buffer.alloc(600000, 0),
          },
        },
      ];
    },
  };
  const shot = await captureDesktopViaElectron(fakeCapturer, 480000);
  assert.equal(shot.ok, true);
  assert.equal(shot.source, 'desktop');
  assert.equal(shot.width, 1024);
  assert.equal(isValidRemoteScreenshot(shot), true);
});
