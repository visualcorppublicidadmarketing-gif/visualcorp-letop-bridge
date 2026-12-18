import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const {
  sanitizeArtRenameTarget,
  resolveArtFilePath,
  computeArtFileKey,
  findLocalThumbFile,
  createArtQueueService,
} = require('../src/art-queue-worker');

test('v2.28.0 sanitizeArtRenameTarget preserves extension and rejects unsafe/reserved Windows names', () => {
  const autoExt = sanitizeArtRenameTarget('logo viejo 100x50.tif', '  vn logo nuevo 120x60 (2V) vicky  ');
  assert.equal(autoExt.ok, true);
  assert.equal(autoExt.fileName, 'vn logo nuevo 120x60 (2V) vicky.tif');
  assert.equal(autoExt.ext, '.tif');

  const keepExt = sanitizeArtRenameTarget('banner.TIFF', 'ec banner editado.tiff');
  assert.equal(keepExt.ok, true);
  assert.equal(keepExt.fileName, 'ec banner editado.TIFF');

  const trimmedDots = sanitizeArtRenameTarget('arte.pdf', 'arte limpio. ');
  assert.equal(trimmedDots.ok, true);
  assert.equal(trimmedDots.fileName, 'arte limpio.pdf');

  for (const bad of ['', '   ', 'sub/file', 'sub\\file', '..\\evil', 'mal..nombre', 'a<b', 'a>b', 'a:b', 'a"b', 'a|b', 'a?b', 'a*b', 'CON', 'nul', 'COM1']) {
    const res = sanitizeArtRenameTarget('demo.tif', bad);
    assert.equal(res.ok, false, `Debe rechazar "${bad}"`);
  }
});

test('v2.28.0 resolveArtFilePath enforces containment inside artQueueDirPath', () => {
  const baseDir = path.join('W:', 'New Artes Finales');
  const rootFile = resolveArtFilePath(baseDir, 'cliente.tif', '');
  assert.equal(rootFile.ok, true);
  assert.equal(rootFile.targetPath, path.resolve(baseDir, 'cliente.tif'));

  const subFile = resolveArtFilePath(baseDir, 'cliente.tif', '2026-12-10');
  assert.equal(subFile.ok, true);
  assert.equal(subFile.targetPath, path.resolve(baseDir, '2026-12-10', 'cliente.tif'));

  for (const [f, folder] of [
    ['../secreto.tif', ''],
    ['dir\\secreto.tif', ''],
    ['secreto.tif', '..\\..\\Windows'],
    ['', ''],
  ]) {
    const res = resolveArtFilePath(baseDir, f, folder);
    assert.equal(res.ok, false, `Debe bloquear traversal para file="${f}", folder="${folder}"`);
  }
});

test('v2.28.0 renameArtFile and deleteArtFile operate on disk, preserve WebP cache, and fallback when SMB trash fails', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-art-manage-'));
  const artDir = path.join(tmpDir, 'New Artes Finales');
  const cacheDir = path.join(tmpDir, 'thumb-cache');
  fs.mkdirSync(artDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });

  try {
    const origName = 'vn rotulo viejo 100x50.tif';
    const origPath = path.join(artDir, origName);
    fs.writeFileSync(origPath, Buffer.from('FAKE-TIFF-PAYLOAD-123456'));

    const existingName = 'ec existente 200x100.tif';
    fs.writeFileSync(path.join(artDir, existingName), Buffer.from('OTHER-FILE-CONTENT'));

    const service = createArtQueueService({
      getConfig: () => ({
        artQueueDirPath: artDir,
        artQueueEnabled: true,
        artQueueWorkerEnabled: false,
        deviceName: 'DISENO-TEST',
      }),
      getSupabaseClient: () => null,
      getDeviceIds: () => ({}),
      cacheRootDir: cacheDir,
    });

    const statOrig = fs.statSync(origPath);
    const origKey = computeArtFileKey(origName, statOrig.size, statOrig.mtimeMs);
    const todayFolder = path.join(cacheDir, new Date(statOrig.mtimeMs).toISOString().slice(0, 10));
    fs.mkdirSync(todayFolder, { recursive: true });
    // Pre-populate cached WebP thumbnail under origKey
    const fakeWebpPath = path.join(todayFolder, `${origKey}.webp`);
    fs.writeFileSync(fakeWebpPath, Buffer.from('RIFF....WEBP-MOCK-DATA-12345678901234567890'));

    // Reject collision with an already-existing file
    const collideRes = await service.renameArtFile({
      fileKey: origKey,
      fileName: origName,
      newFileName: existingName,
    });
    assert.equal(collideRes.ok, false);
    assert.equal(fs.existsSync(origPath), true);

    // Rename without specifying extension -> keeps .tif, updates nomenclature and preserves WebP cache
    const renameRes = await service.renameArtFile({
      fileKey: origKey,
      fileName: origName,
      newFileName: 'bl rotulo nuevo 200x100 (3V) vicky URGENTE',
    });
    assert.equal(renameRes.ok, true);
    assert.equal(renameRes.newFileName, 'bl rotulo nuevo 200x100 (3V) vicky URGENTE.tif');
    assert.equal(fs.existsSync(origPath), false);

    const renamedPath = path.join(artDir, renameRes.newFileName);
    assert.equal(fs.existsSync(renamedPath), true);

    const movedThumb = findLocalThumbFile(cacheDir, renameRes.fileKey);
    assert.ok(movedThumb, 'La miniatura WebP en caché debe conservarse con el nuevo fileKey');

    const renamedItem = renameRes.snapshot.items.find((i) => i.fileName === renameRes.newFileName);
    assert.ok(renamedItem, 'El archivo renombrado debe figurar en snapshot.items');
    assert.equal(renamedItem.materialCode, 'bl');
    assert.equal(renamedItem.widthCm, 200);
    assert.equal(renamedItem.heightCm, 100);
    assert.equal(renamedItem.copies, 3);
    assert.equal(renamedItem.advisorName, 'Vicky');
    assert.equal(renamedItem.isUrgent, true);

    // Delete with trashFn throwing (simulates SMB share without Windows Recycle Bin) -> falls back to unlink
    const deleteRes = await service.deleteArtFile({
      fileKey: renameRes.fileKey,
      fileName: renameRes.newFileName,
      trashFn: async () => {
        throw new Error('Recycle Bin unavailable on UNC/SMB share');
      },
    });
    assert.equal(deleteRes.ok, true);
    assert.equal(deleteRes.deletionMode, 'permanent');
    assert.equal(fs.existsSync(renamedPath), false);
    assert.equal(findLocalThumbFile(cacheDir, renameRes.fileKey), null);
    assert.equal(
      deleteRes.snapshot.items.some((i) => i.fileName === renameRes.newFileName),
      false,
      'El archivo eliminado debe desaparecer de snapshot.items'
    );

    // Delete via simulated trashFn success on second file
    const statExisting = fs.statSync(path.join(artDir, existingName));
    const existingKey = computeArtFileKey(existingName, statExisting.size, statExisting.mtimeMs);
    let trashedTarget = '';
    const trashRes = await service.deleteArtFile({
      fileKey: existingKey,
      fileName: existingName,
      trashFn: async (p) => {
        trashedTarget = p;
        fs.unlinkSync(p);
      },
    });
    assert.equal(trashRes.ok, true);
    assert.equal(trashRes.deletionMode, 'trash');
    assert.equal(trashedTarget, path.join(artDir, existingName));
    assert.equal(fs.existsSync(path.join(artDir, existingName)), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.28.0 IPC, preload and HTML modals are wired cleanly without window.prompt', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');

  assert.match(mainSrc, /ipcMain\.handle\(['"]bridge:rename-art-file['"]/);
  assert.match(mainSrc, /ipcMain\.handle\(['"]bridge:delete-art-file['"]/);
  assert.match(mainSrc, /action:\s*['"]art_rename['"]/);
  assert.match(mainSrc, /action:\s*['"]art_delete['"]/);

  const renamePreloadCount = (preloadSrc.match(/renameArtFile:/g) || []).length;
  const deletePreloadCount = (preloadSrc.match(/deleteArtFile:/g) || []).length;
  assert.equal(renamePreloadCount, 2, 'renameArtFile debe exponerse en letopBridge y vcBridge');
  assert.equal(deletePreloadCount, 2, 'deleteArtFile debe exponerse en letopBridge y vcBridge');

  assert.match(htmlSrc, /id="aboutVersionLabel"[^>]*>v2\.(2[8-9]|[3-9]\d)\.\d+</);
  assert.match(htmlSrc, /id="artRenameModalOverlay"/);
  assert.match(htmlSrc, /id="artDeleteModalOverlay"/);
  assert.match(htmlSrc, /id="confirmArtDeleteBtn"/);

  assert.equal(/window\.prompt\s*\(/i.test(appSrc), false, 'Electron no soporta window.prompt()');
  assert.match(appSrc, /openArtRenameModal/);
  assert.match(appSrc, /openArtDeleteModal/);
});
