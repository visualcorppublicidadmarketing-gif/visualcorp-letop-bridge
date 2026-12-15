import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const {
  sanitizeEntryName,
  resolveExplorerPath,
  listDirectory,
  createFolder,
  renameEntry,
  moveEntries,
  copyEntries,
  deleteEntries,
  inspectThumbCache,
  cleanThumbCache,
} = require('../src/art-explorer');

const {
  computeArtFileKey,
  createArtQueueService,
} = require('../src/art-queue-worker');

test('v2.29.0 resolveExplorerPath and sanitizeEntryName enforce containment and Windows rules', () => {
  const baseDir = path.join('W:', 'New Artes Finales');

  const root = resolveExplorerPath(baseDir, '');
  assert.equal(root.ok, true);
  assert.equal(root.isRoot, true);
  assert.equal(root.targetPath, path.resolve(baseDir));

  const nested = resolveExplorerPath(baseDir, 'ARCHIVOS VARIOS/2025\\Diciembre');
  assert.equal(nested.ok, true);
  assert.equal(nested.relPath, 'ARCHIVOS VARIOS/2025/Diciembre');
  assert.equal(nested.targetPath, path.resolve(baseDir, 'ARCHIVOS VARIOS', '2025', 'Diciembre'));

  for (const badPath of [
    '../secreto.tif',
    '2025/../../Windows',
    'C:\\Windows\\System32',
    '\\\\server\\share\\file.tif',
    '//server/share/file.tif',
    'carpeta/./archivo',
    'mal<nombre',
  ]) {
    const res = resolveExplorerPath(baseDir, badPath);
    assert.equal(res.ok, false, `Must reject traversal/unsafe path "${badPath}"`);
  }

  const fileRename = sanitizeEntryName('  nuevo arte 100x50  ', { isDir: false, currentExt: '.tif' });
  assert.equal(fileRename.ok, true);
  assert.equal(fileRename.name, 'nuevo arte 100x50.tif');

  const dirName = sanitizeEntryName('2026 - Diciembre', { isDir: true });
  assert.equal(dirName.ok, true);
  assert.equal(dirName.name, '2026 - Diciembre');

  for (const badName of ['', '   ', 'CON', 'nul', 'com1', 'a/b', 'a\\b', 'a..b', 'a?b', 'a*b']) {
    const r = sanitizeEntryName(badName, { isDir: true });
    assert.equal(r.ok, false, `Must reject invalid name "${badName}"`);
  }
});

test('v2.29.0 listDirectory navigates ARCHIVOS VARIOS, years, and months lazily with folders first and search', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-exp-list-'));
  const baseDir = path.join(tmpDir, 'New Artes Finales');
  try {
    fs.mkdirSync(path.join(baseDir, 'ARCHIVOS VARIOS'), { recursive: true });
    fs.mkdirSync(path.join(baseDir, '2025', 'Diciembre'), { recursive: true });
    fs.writeFileSync(path.join(baseDir, 'zeta.tif'), Buffer.from('TIFDATA'));
    fs.writeFileSync(path.join(baseDir, 'alfa.pdf'), Buffer.from('PDFDATA'));
    fs.writeFileSync(path.join(baseDir, 'Thumbs.db'), Buffer.from('SYS'));
    fs.writeFileSync(path.join(baseDir, 'ARCHIVOS VARIOS', 'vector.cdr'), Buffer.from('CDR'));
    fs.writeFileSync(path.join(baseDir, '2025', 'Diciembre', 'navidad.tif'), Buffer.from('XMAS'));

    const rootList = await listDirectory({ baseDir, relPath: '', sortBy: 'name', sortDir: 'asc' });
    assert.equal(rootList.ok, true);
    assert.equal(rootList.entries.length, 4);
    assert.equal(rootList.entries[0].isDir, true);
    assert.equal(rootList.entries[1].isDir, true);
    assert.deepEqual(
      rootList.entries.map((e) => e.name),
      ['2025', 'ARCHIVOS VARIOS', 'alfa.pdf', 'zeta.tif']
    );

    const monthList = await listDirectory({ baseDir, relPath: '2025/Diciembre' });
    assert.equal(monthList.ok, true);
    assert.equal(monthList.breadcrumbs.length, 3);
    assert.equal(monthList.entries[0].name, 'navidad.tif');
    assert.equal(monthList.entries[0].isPreviewable, true);

    const filtered = await listDirectory({ baseDir, relPath: 'ARCHIVOS VARIOS', search: 'vec' });
    assert.equal(filtered.ok, true);
    assert.equal(filtered.entries.length, 1);
    assert.equal(filtered.entries[0].name, 'vector.cdr');
    assert.equal(filtered.entries[0].isPreviewable, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.29.0 createFolder, renameEntry, moveEntries, copyEntries (with cancel), and deleteEntries', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-exp-ops-'));
  const baseDir = path.join(tmpDir, 'New Artes Finales');
  const cacheDir = path.join(tmpDir, 'art-cache');
  fs.mkdirSync(baseDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });

  try {
    // 1. Create folder
    const mk = await createFolder({ baseDir, parentRelPath: '', folderName: '2026' });
    assert.equal(mk.ok, true);
    assert.equal(mk.relPath, '2026');

    const mkSub = await createFolder({ baseDir, parentRelPath: '2026', folderName: 'Diciembre' });
    assert.equal(mkSub.ok, true);
    assert.equal(mkSub.relPath, '2026/Diciembre');

    // Duplicate folder rejected
    const mkDup = await createFolder({ baseDir, parentRelPath: '', folderName: '2026' });
    assert.equal(mkDup.ok, false);

    // 2. Rename file preserving extension and folder
    const srcFile = path.join(baseDir, 'pendiente.tif');
    fs.writeFileSync(srcFile, Buffer.from('A'.repeat(2048)));
    const ren = await renameEntry({ baseDir, relPath: 'pendiente.tif', newName: 'vn cliente 100x50' });
    assert.equal(ren.ok, true);
    assert.equal(ren.newName, 'vn cliente 100x50.tif');
    assert.equal(ren.touchedRoot, true);
    assert.equal(fs.existsSync(path.join(baseDir, 'vn cliente 100x50.tif')), true);

    // 3. Move entries (O(1) rename + conflict auto-rename + self-descendant block)
    fs.writeFileSync(path.join(baseDir, '2026', 'Diciembre', 'vn cliente 100x50.tif'), Buffer.from('OLD'));
    const mv = await moveEntries({
      baseDir,
      sourceRelPaths: ['vn cliente 100x50.tif'],
      destDirRelPath: '2026/Diciembre',
      conflictPolicy: 'rename',
    });
    assert.equal(mv.ok, true);
    assert.equal(mv.touchedRoot, true);
    assert.equal(mv.moved.length, 1);
    assert.equal(mv.moved[0].fileName, 'vn cliente 100x50 (2).tif');
    assert.equal(fs.existsSync(path.join(baseDir, 'vn cliente 100x50.tif')), false);
    assert.equal(fs.existsSync(path.join(baseDir, '2026', 'Diciembre', 'vn cliente 100x50 (2).tif')), true);

    // Prevent moving folder inside itself
    const selfMv = await moveEntries({
      baseDir,
      sourceRelPaths: ['2026'],
      destDirRelPath: '2026/Diciembre',
    });
    assert.equal(selfMv.moved.length, 0);
    assert.equal(selfMv.failed.length, 1);

    // 4. Copy entries with progress & recursive folder copy
    const progressEvents = [];
    const cp = await copyEntries({
      baseDir,
      sourceRelPaths: ['2026'],
      destDirRelPath: '',
      onProgress: (p) => progressEvents.push(p),
    });
    assert.equal(cp.ok, true);
    assert.equal(cp.copied.length, 1);
    assert.equal(cp.copied[0].fileName, '2026 (2)');
    assert.equal(fs.existsSync(path.join(baseDir, '2026 (2)', 'Diciembre', 'vn cliente 100x50 (2).tif')), true);
    assert.ok(progressEvents.length >= 1);

    // Copy cancellation via AbortController
    const abortCtrl = new AbortController();
    abortCtrl.abort();
    const cpCancel = await copyEntries({
      baseDir,
      sourceRelPaths: ['2026/Diciembre/vn cliente 100x50.tif'],
      destDirRelPath: '',
      signal: abortCtrl.signal,
    });
    assert.equal(cpCancel.ok, false);
    assert.equal(cpCancel.cancelled, true);

    // 5. Delete entries (with SMB trash fallback + local thumb cleanup)
    const targetToDelete = path.join(baseDir, '2026 (2)', 'Diciembre', 'vn cliente 100x50.tif');
    const stDel = fs.statSync(targetToDelete);
    const delKey = computeArtFileKey('vn cliente 100x50.tif', stDel.size, stDel.mtimeMs);
    const expThumb = path.join(cacheDir, 'explorer', `${delKey}.webp`);
    fs.mkdirSync(path.dirname(expThumb), { recursive: true });
    fs.writeFileSync(expThumb, Buffer.from('WEBP-THUMB'));

    const delFile = await deleteEntries({
      baseDir,
      relPaths: ['2026 (2)/Diciembre/vn cliente 100x50.tif', '2026 (2)'],
      trashFn: async () => {
        throw new Error('SMB shares have no recycle bin');
      },
      cacheRootDir: cacheDir,
    });
    assert.equal(delFile.ok, true);
    assert.equal(delFile.deleted.length, 2);
    assert.equal(delFile.deleted[0].deletionMode, 'permanent');
    assert.equal(fs.existsSync(expThumb), false);
    assert.equal(fs.existsSync(path.join(baseDir, '2026 (2)')), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.29.0 inspectThumbCache and cleanThumbCache clean orphaned/old thumbs while preserving active and snapshot JSON', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-cache-clean-'));
  const cacheDir = path.join(tmpDir, 'art-cache');
  const artDir = path.join(tmpDir, 'New Artes Finales');
  fs.mkdirSync(artDir, { recursive: true });

  try {
    const todayStr = new Date().toISOString().slice(0, 10);
    const printedSubDir = path.join(artDir, todayStr);
    fs.mkdirSync(printedSubDir, { recursive: true });
    const activeArtPath = path.join(printedSubDir, 'vn activo 100x100.tif');
    fs.writeFileSync(activeArtPath, Buffer.from('ACTIVE-TIF'));

    const service = createArtQueueService({
      getConfig: () => ({ artQueueDirPath: artDir, artQueueEnabled: true, artQueueWorkerEnabled: false }),
      getSupabaseClient: () => null,
      getDeviceIds: () => ({}),
      cacheRootDir: cacheDir,
    });
    await service.scanAndProcessOnce({ includePreviousDays: true, forceEmit: true });
    const activeKeys = service.getActiveFileKeys();
    assert.equal(activeKeys.size, 1);
    const [activeKey] = Array.from(activeKeys);

    const todayDir = path.join(cacheDir, '2026-12-15');
    const explorerDir = path.join(cacheDir, 'explorer');
    fs.mkdirSync(todayDir, { recursive: true });
    fs.mkdirSync(explorerDir, { recursive: true });

    // Snapshot JSON must never be deleted
    const snapPath = path.join(cacheDir, 'art-queue-snapshot.json');
    fs.writeFileSync(snapPath, '{"version":1,"items":[]}');

    const activeThumb = path.join(todayDir, `${activeKey}.webp`);
    const orphanDailyThumb = path.join(todayDir, 'orphan_deleted_key.webp');
    const freshExplorerThumb = path.join(explorerDir, 'fresh_hist_key.webp');
    const oldExplorerThumb = path.join(explorerDir, 'old_hist_key.webp');

    fs.writeFileSync(activeThumb, Buffer.alloc(1000, 1));
    fs.writeFileSync(orphanDailyThumb, Buffer.alloc(2000, 2));
    fs.writeFileSync(freshExplorerThumb, Buffer.alloc(1500, 3));
    fs.writeFileSync(oldExplorerThumb, Buffer.alloc(2500, 4));

    const tenDaysAgo = new Date(Date.now() - 10 * 86400000);
    fs.utimesSync(oldExplorerThumb, tenDaysAgo, tenDaysAgo);

    const inspected = await inspectThumbCache({ cacheRootDir: cacheDir, activeFileKeys: activeKeys, maxAgeDays: 3 });
    assert.equal(inspected.totalFiles, 4);
    assert.equal(inspected.totalBytes, 7000);
    assert.equal(inspected.activeFiles, 1);
    assert.equal(inspected.orphanedFiles, 2); // orphanDailyThumb + oldExplorerThumb
    assert.equal(inspected.orphanedBytes, 4500);

    const cleanedOrphan = await cleanThumbCache({
      cacheRootDir: cacheDir,
      mode: 'orphaned',
      maxAgeDays: 3,
      activeFileKeys: activeKeys,
    });
    assert.equal(cleanedOrphan.ok, true);
    assert.equal(cleanedOrphan.removedFiles, 2);
    assert.equal(cleanedOrphan.freedBytes, 4500);
    assert.equal(fs.existsSync(activeThumb), true);
    assert.equal(fs.existsSync(freshExplorerThumb), true);
    assert.equal(fs.existsSync(orphanDailyThumb), false);
    assert.equal(fs.existsSync(oldExplorerThumb), false);
    assert.equal(fs.existsSync(snapPath), true);

    service.clearMemoryThumbCache();

    const cleanedAll = await cleanThumbCache({ cacheRootDir: cacheDir, mode: 'all' });
    assert.equal(cleanedAll.ok, true);
    assert.equal(cleanedAll.removedFiles, 2);
    assert.equal(cleanedAll.remainingFiles, 0);
    assert.equal(fs.existsSync(snapPath), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
