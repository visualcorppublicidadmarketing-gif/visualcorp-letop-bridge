import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const { resolveApprovedPackage } = require('../src/approved-packages');
const {
  createRemoteFileGateway,
  createRemoteExplorerClient,
  createRemotePcExplorerClient,
  constantTimeTokenEquals,
  isAllowedGatewayClientIp,
} = require('../src/remote-file-gateway');
const { createHealthTelemetryTracker } = require('../src/health-telemetry');
const {
  normalizeSpeedMode,
  normalizeDirectionMode,
  parsePrintTimeToSeconds,
} = require('../src/printexp-parser');
const { createPrintTimeLearner, defaultPriorSqmPerHour, normalizeJobNameForMatch } = require('../src/print-time-learner');
const { estimateCmykInkFromRgbBuffer, rgbToCmykGcr } = require('../src/ink-estimator');
const {
  normalizeDriveLetter,
  findAvailableDriveLetter,
  formatRcloneError,
  buildRcloneMountArgs,
} = require('../src/rclone-mount');
const {
  toWebDavUncForExplorer,
  buildUserSessionDriveMirrorSnippet,
  buildNativeWebDavMountScript,
  mountNativeWebDavDrive,
  findExistingMappingForShare,
  parseNetUseOutput,
} = require('../src/network-drives');
const { executeRemoteScript } = require('../src/remote-script-runner');
const {
  listRemotePlaybooks,
  resolveRemotePlaybook,
} = require('../src/remote-playbooks');
const { buildDailyReportHtml, summarizeReportItems } = require('../src/report-exporter');
const { parseRipLogLine, readRecentRipDiskLogs, readRecentRipDiskLogsAsync } = require('../src/rip-log-reader');
const {
  isWindowsDriveStatusHealthy,
  isWingetAlreadyInstalledOutput,
  translateWindowsSystemError,
  classifyRipLogSeverity,
} = require('../src/locale-parser');
const {
  matchPrnFilesToArts,
  computeMaterialWasteReport,
  extractCriticalRipAlerts,
  buildRipOrderSyncProposals,
} = require('../src/rip-intelligence');
const { WORKER_PERFORMANCE_PROFILES, resolveWorkerProfile, evaluatePendingRootPresence } = require('../src/art-queue-worker');
const { isLikelyNonPrinterStationName } = require('../src/team-directory');
const { resolveOriginTags, sanitizeDesignerLabel } = require('../src/art-nomenclature');
const {
  buildWeekDates,
  parseDeliveryHourMinutes,
  resolveArtCalendarEvent,
  layoutOverlappingEvents,
  buildKanbanColumns,
} = require('../src/renderer/art-calendar-kanban');
const {
  isProtectedSystemPath,
  listPcDirectory,
  getPcFilePreview,
} = require('../src/remote-pc-explorer');
const {
  HotFolderWatcher,
  syncBackupFolderIncrementalAsync,
} = require('../src/hotfolders');

test('v2.31.0 approved packages include winfsp and rclone for Anti-SMB mount', () => {
  const winfsp = resolveApprovedPackage('winfsp');
  const rclone = resolveApprovedPackage('rclone');
  assert.ok(winfsp && winfsp.wingetId === 'WinFsp.WinFsp');
  assert.ok(rclone && rclone.wingetId === 'Rclone.Rclone');
});

test('v2.31.0 buildRcloneMountArgs generates VFS-cached WebDAV mount arguments', () => {
  assert.equal(normalizeDriveLetter('w'), 'W:');
  const args = buildRcloneMountArgs({
    webdavUrl: 'http://100.101.73.61:17946/webdav',
    driveLetter: 'w:',
    user: 'vc',
    obscuredPass: 'OBSCURED-TOKEN',
    cacheDir: 'C:\\temp\\vfs',
    volumeName: 'New Artes Finales',
  });
  assert.equal(args[0], 'mount');
  assert.equal(args[1], ':webdav:');
  assert.equal(args[2], 'W:');
  assert.ok(args.includes('--vfs-cache-mode'));
  assert.ok(args.includes('writes'));
  assert.ok(args.includes('--network-mode'));
  assert.ok(args.includes('--webdav-url'));
});

test('v2.31.0 Remote File Gateway enforces auth, REST CRUD + upload/download, and RFC 4918 WebDAV', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-gw-'));
  const artDir = path.join(tmpDir, 'New Artes Finales');
  const cacheDir = path.join(tmpDir, 'cache');
  const localTmp = path.join(tmpDir, 'local');
  fs.mkdirSync(artDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(localTmp, { recursive: true });

  const token = 'test-gateway-secret-token-123456';
  assert.equal(constantTimeTokenEquals(token, token), true);
  assert.equal(constantTimeTokenEquals(token, 'wrong'), false);

  const gw = createRemoteFileGateway({
    getBaseDir: () => artDir,
    getCacheRootDir: () => cacheDir,
    getToken: () => token,
    host: '127.0.0.1',
    port: 0,
  });

  try {
    const started = await gw.start(0);
    assert.equal(started.ok, true);
    const baseUrl = `http://127.0.0.1:${started.port}`;

    // 1. Unauthorized requests must return 401
    const unauth = await fetch(`${baseUrl}/api/health`);
    assert.equal(unauth.status, 401);

    const badClient = createRemoteExplorerClient({ baseUrl, token: 'wrong-token' });
    const badHealth = await badClient.checkHealth();
    assert.equal(badHealth.ok, false);

    // 2. REST client round-trip
    const client = createRemoteExplorerClient({ baseUrl, token });
    const health = await client.checkHealth();
    assert.equal(health.ok, true);
    assert.equal(health.hasBaseDir, true);

    const mk = await client.createFolder({ parentRelPath: '', folderName: 'ARCHIVOS VARIOS' });
    assert.equal(mk.ok, true);

    const uploadSrc = path.join(localTmp, 'prueba-camila.tif');
    fs.writeFileSync(uploadSrc, Buffer.from('0123456789ABCDEF-REMOTE-TIFF'));
    const up = await client.uploadFromFile(uploadSrc, 'ARCHIVOS VARIOS', 'prueba-camila.tif');
    assert.equal(up.ok, true);
    assert.equal(fs.existsSync(path.join(artDir, 'ARCHIVOS VARIOS', 'prueba-camila.tif')), true);

    const listed = await client.listDirectory({ relPath: 'ARCHIVOS VARIOS' });
    assert.equal(listed.ok, true);
    assert.equal(listed.entries.length, 1);
    assert.equal(listed.entries[0].name, 'prueba-camila.tif');

    const dlPath = path.join(localTmp, 'downloaded.tif');
    const dl = await client.downloadToFile('ARCHIVOS VARIOS/prueba-camila.tif', dlPath);
    assert.equal(dl.ok, true);
    assert.equal(fs.readFileSync(dlPath, 'utf8'), '0123456789ABCDEF-REMOTE-TIFF');

    const ren = await client.renameEntry({
      relPath: 'ARCHIVOS VARIOS/prueba-camila.tif',
      newName: 'camila-final',
    });
    assert.equal(ren.ok, true);
    assert.equal(ren.newName, 'camila-final.tif');

    const cp = await client.copyEntries({
      sourceRelPaths: ['ARCHIVOS VARIOS/camila-final.tif'],
      destDirRelPath: '',
    });
    assert.equal(cp.ok, true);
    assert.equal(fs.existsSync(path.join(artDir, 'camila-final.tif')), true);

    // Traversal must be rejected
    const trav = await client.listDirectory({ relPath: '../../Windows' });
    assert.equal(trav.ok, false);

    // 3. WebDAV RFC 4918 round-trip (Basic auth as used by rclone)
    const davHeaders = {
      Authorization: `Basic ${Buffer.from(`vc:${token}`).toString('base64')}`,
    };

    const optRes = await fetch(`${baseUrl}/webdav/`, { method: 'OPTIONS', headers: davHeaders });
    assert.equal(optRes.status, 200);
    assert.match(optRes.headers.get('dav') || '', /1/);

    const propRes = await fetch(`${baseUrl}/webdav/`, {
      method: 'PROPFIND',
      headers: { ...davHeaders, Depth: '1' },
    });
    assert.equal(propRes.status, 207);
    const propXml = await propRes.text();
    assert.match(propXml, /ARCHIVOS%20VARIOS/);
    assert.match(propXml, /camila-final\.tif/);

    const mkcolRes = await fetch(`${baseUrl}/webdav/2026`, { method: 'MKCOL', headers: davHeaders });
    assert.equal(mkcolRes.status, 201);

    const putRes = await fetch(`${baseUrl}/webdav/2026/nota.txt`, {
      method: 'PUT',
      headers: davHeaders,
      body: 'ABCDEFGHIJ',
    });
    assert.equal(putRes.status, 201);

    const rangeRes = await fetch(`${baseUrl}/webdav/2026/nota.txt`, {
      method: 'GET',
      headers: { ...davHeaders, Range: 'bytes=2-5' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(await rangeRes.text(), 'CDEF');

    const moveRes = await fetch(`${baseUrl}/webdav/2026/nota.txt`, {
      method: 'MOVE',
      headers: { ...davHeaders, Destination: `${baseUrl}/webdav/2026/nota-movida.txt` },
    });
    assert.ok(moveRes.status === 201 || moveRes.status === 204);
    assert.equal(fs.existsSync(path.join(artDir, '2026', 'nota-movida.txt')), true);

    const delRes = await fetch(`${baseUrl}/webdav/2026/nota-movida.txt`, {
      method: 'DELETE',
      headers: davHeaders,
    });
    assert.equal(delRes.status, 204);
    assert.equal(fs.existsSync(path.join(artDir, '2026', 'nota-movida.txt')), false);
  } finally {
    await gw.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.31.0 Anti-SMB Gateway & Explorer Remote UI wiring', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');

  assert.match(mainSrc, /bridge:gateway-status/);
  assert.match(mainSrc, /bridge:gateway-toggle/);
  assert.match(mainSrc, /bridge:mount-rclone-drive/);
  assert.match(mainSrc, /bridge:art-explorer-upload/);
  assert.match(mainSrc, /bridge:art-explorer-download/);

  assert.match(preloadSrc, /getGatewayStatus/);
  assert.match(preloadSrc, /toggleRemoteGateway/);
  assert.match(preloadSrc, /mountRcloneDrive/);
  assert.match(preloadSrc, /downloadArtExplorerFile/);
  assert.match(preloadSrc, /uploadArtExplorerFiles/);

  assert.match(htmlSrc, /id="antiSmbGatewayCard"/);
  assert.match(htmlSrc, /id="toggleGatewayBtn"/);
  assert.match(htmlSrc, /id="mountRcloneDriveBtn"/);
  assert.match(htmlSrc, /id="artExplorerSourceSelect"/);
  assert.match(htmlSrc, /id="artExplorerUploadBtn"/);
  assert.match(htmlSrc, /id="artExplorerDownloadBtn"/);

  assert.match(appSrc, /refreshAntiSmbGatewayCard/);
  assert.match(appSrc, /mountRcloneDrive/);

  const netDrivesSrc = fs.readFileSync(path.join(ROOT, 'src', 'network-drives.js'), 'utf8');
  assert.match(netDrivesSrc, /S-1-1-0/);
  assert.match(netDrivesSrc, /DriveType -eq 4/);
  assert.doesNotMatch(netDrivesSrc, /FullAccess 'Everyone'/);
  assert.match(htmlSrc, /id="openRemoteConsoleBtn"/);
  assert.match(htmlSrc, /id="remoteConsoleCard"/);
  assert.match(mainSrc, /gateway_reshare/);
  assert.match(mainSrc, /publish_self_gateway_state/);
});

test('v2.31.0 Remote File Gateway serves re-shared extra shares via /webdav-share/<slug>', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-gw-extra-'));
  const mainDir = path.join(tmpDir, 'Main');
  const extraDir = path.join(tmpDir, 'DiscoR');
  fs.mkdirSync(mainDir, { recursive: true });
  fs.mkdirSync(extraDir, { recursive: true });
  fs.writeFileSync(path.join(extraDir, 'diseno-r.txt'), 'CONTENIDO-R');

  const token = 'extra-share-token-999';
  const gw = createRemoteFileGateway({
    getBaseDir: () => mainDir,
    getExtraShares: () => [{ slug: 'disco_r', shareName: 'Disco_R', folderPath: extraDir }],
    getToken: () => token,
    host: '127.0.0.1',
    port: 0,
  });

  try {
    const started = await gw.start(0);
    assert.equal(started.ok, true);
    const baseUrl = `http://127.0.0.1:${started.port}`;
    const davHeaders = {
      Authorization: `Basic ${Buffer.from(`vc:${token}`).toString('base64')}`,
    };

    const prop = await fetch(`${baseUrl}/webdav-share/disco_r/`, {
      method: 'PROPFIND',
      headers: { ...davHeaders, Depth: '1' },
    });
    assert.equal(prop.status, 207);
    const xml = await prop.text();
    assert.match(xml, /\/webdav-share\/disco_r\/diseno-r\.txt/);

    const getRes = await fetch(`${baseUrl}/webdav-share/disco_r/diseno-r.txt`, { headers: davHeaders });
    assert.equal(getRes.status, 200);
    assert.equal(await getRes.text(), 'CONTENIDO-R');
  } finally {
    await gw.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.31.1 findAvailableDriveLetter keeps free preferred letter and reassigns when occupied', () => {
  const onlyC = (p) => p === 'C:\\';
  assert.deepEqual(findAvailableDriveLetter('W:', onlyC), { letter: 'W:', reassigned: false });

  const withSmbW = (p) => p === 'C:\\' || p === 'W:\\';
  const picked = findAvailableDriveLetter('W:', withSmbW);
  assert.equal(picked.letter, 'V:');
  assert.equal(picked.reassigned, true);
  assert.equal(picked.requestedLetter, 'W:');

  const allBusy = () => true;
  assert.equal(findAvailableDriveLetter('W:', allBusy).letter, null);
});

test('v2.31.1 formatRcloneError strips NOTICE noise and translates occupied mountpoint error', () => {
  const occupiedErr = [
    '2026/12/15 13:26:26 NOTICE: Config file "C:\\Users\\PERSONAL\\AppData\\Roaming\\rclone\\rclone.conf" not found - using defaults',
    '2026/12/15 13:26:26 CRITICAL: Fatal error: failed to mount FUSE fs: mountpoint path already exists: W:',
  ].join('\n');
  const cleanMsg = formatRcloneError(occupiedErr, 'W:');
  assert.match(cleanMsg, /La letra W: ya está ocupada/);
  assert.doesNotMatch(cleanMsg, /rclone\.conf/);

  const genericErr = [
    '2026/12/15 13:26:26 NOTICE: Config file "C:\\Users\\PERSONAL\\AppData\\Roaming\\rclone\\rclone.conf" not found - using defaults',
    '2026/12/15 13:26:26 ERROR : Failed to create file system: connection refused',
  ].join('\n');
  const cleanGeneric = formatRcloneError(genericErr, 'V:');
  assert.match(cleanGeneric, /connection refused/);
  assert.doesNotMatch(cleanGeneric, /rclone\.conf/);
});

test('v2.31.1 exposes approvedPackages, updateCloudShare, D:-Z: drive letters, and Ctrl+K command palette', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');

  assert.match(mainSrc, /approvedPackages:\s*listApprovedPackages\(\)/);
  assert.match(mainSrc, /ipcMain\.handle\('bridge:update-cloud-share'/);
  assert.match(mainSrc, /update_self_network_share/);
  assert.match(preloadSrc, /updateCloudShare:\s*\(payload\)/);
  assert.match(htmlSrc, /<option value="D:">D:<\/option>/);
  assert.match(htmlSrc, /id="commandPaletteModal"/);
});

test('v2.31.1 executeRemoteScript outputs clean UTF-8 Spanish accents without mojibake', async () => {
  const res = await executeRemoteScript({
    shell: 'powershell_user',
    scriptBody: 'Write-Output "Configuración IP · caché vacío"',
    runAsAdmin: false,
    timeoutSeconds: 15,
  });
  assert.equal(res.status, 'completed');
  assert.equal(res.exitCode, 0);
  assert.match(res.stdout, /Configuración IP · caché vacío/);
});

test('v2.31.2 buildNativeWebDavMountScript and mountNativeWebDavDrive integrate Windows WebClient backup', async () => {
  const script = buildNativeWebDavMountScript({
    webdavUrl: 'http://100.108.44.121:17946/webdav',
    driveLetter: 'w',
    user: 'vc',
  });
  assert.match(script, /BasicAuthLevel/);
  assert.match(script, /WebClient/);
  assert.match(script, /\$env:VC_WEBDAV_TOKEN/);
  assert.match(script, /net\.exe use W: 'http:\/\/100\.108\.44\.121:17946\/webdav'/);

  const badUrl = await mountNativeWebDavDrive({ webdavUrl: 'ftp://invalid', token: 'abc', driveLetter: 'W:' });
  assert.equal(badUrl.ok, false);

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /mountNativeWebDavDrive/);
  assert.match(mainSrc, /mountGatewayAntiSmbDrive/);
});

test('v2.32.0 remote playbooks catalog and WebDAV active mapping detection', () => {
  const playbooks = listRemotePlaybooks();
  assert.ok(Array.isArray(playbooks) && playbooks.length >= 9);
  const diag = resolveRemotePlaybook('diag_full');
  assert.ok(diag && diag.category === 'diagnostico' && /WebClient/.test(diag.body));
  const fixWebdav = resolveRemotePlaybook('fix_disks_webdav');
  assert.ok(fixWebdav && fixWebdav.category === 'autocorreccion' && /BasicAuthLevel/.test(fixWebdav.body));

  const webdavMatchArtes = findExistingMappingForShare({
    targetUncs: ['\\\\192.168.0.102\\NEW ARTES FINALES', 'http://100.108.44.121:17946/webdav'],
    activeMappings: [{ letter: 'W:', uncPath: '\\\\100.108.44.121@17946\\DavWWWRoot\\webdav', status: 'OK' }],
  });
  assert.equal(webdavMatchArtes?.letter, 'W:');
  assert.equal(webdavMatchArtes?.healthy, true);

  const webdavMatchDiscoR = findExistingMappingForShare({
    targetUncs: ['\\\\100.108.44.121\\Disco_R'],
    activeMappings: [{ letter: 'Z:', uncPath: '\\\\100.108.44.121@17946\\DavWWWRoot\\webdav-share\\disco_r', status: 'OK' }],
  });
  assert.equal(webdavMatchDiscoR?.letter, 'Z:');

  const netDrivesSrc = fs.readFileSync(path.join(ROOT, 'src', 'network-drives.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(netDrivesSrc, /parseNetUseOutput/);
  assert.match(mainSrc, /remotePlaybooks:\s*listRemotePlaybooks\(\)/);
  assert.match(mainSrc, /script_body/);
  assert.match(mainSrc, /gateway_enabled,gateway_host,gateway_port,gateway_token/);
  assert.match(mainSrc, /r\?\.reachable \|\| r\?\.open/);
  assert.match(mainSrc, /Preserve active WebDAV \/ Anti-SMB mounts/);
  assert.match(appSrc, /remoteHistoryFilterSelected/);
  assert.match(appSrc, /Diagnóstico 360°/);
});

test('v2.33.0 build/icon.ico, elevated watchdog, dynamic Tray and Auto-Doctor RMM wiring', () => {
  const icoPath = path.join(ROOT, 'build', 'icon.ico');
  const pngPath = path.join(ROOT, 'build', 'icon.png');
  assert.equal(fs.existsSync(icoPath), true, 'build/icon.ico debe existir');
  assert.equal(fs.existsSync(pngPath), true, 'build/icon.png debe existir');
  const icoHeader = fs.readFileSync(icoPath).subarray(0, 4);
  assert.deepEqual([...icoHeader], [0, 0, 1, 0], 'build/icon.ico debe tener cabecera ICO válida');

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.build?.win?.icon, 'build/icon.ico');
  assert.equal(pkg.build?.nsis?.installerIcon, 'build/icon.ico');

  const autoDoc = resolveRemotePlaybook('auto_doctor');
  assert.ok(autoDoc && autoDoc.category === 'autocorreccion' && /WebClient/.test(autoDoc.body) && /Tailscale/.test(autoDoc.body));

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(mainSrc, /ensureElevatedWatchdogTask/);
  assert.match(mainSrc, /VisualCorpControlWatchdog/);
  assert.match(mainSrc, /ensureAdminWindowsPlatformPrereqs/);
  assert.match(mainSrc, /rebuildTrayMenu/);
  assert.match(mainSrc, /bridge:navigate-view/);
  assert.match(preloadSrc, /onNavigateView/);
  assert.match(appSrc, /computeNodeHealth/);
  assert.match(appSrc, /Auto-Reparar PC/);
});

test('v2.33.0 Spanish WinGet already-installed handling, live package history, report exporter, RIP disk logs & sidebar UI', () => {
  const pkgSrc = fs.readFileSync(path.join(ROOT, 'src', 'approved-packages.js'), 'utf8');
  assert.match(pkgSrc, /isWingetAlreadyInstalledOutput/);
  const localeSrc = fs.readFileSync(path.join(ROOT, 'src', 'locale-parser.js'), 'utf8');
  assert.match(localeSrc, /no se ha encontrado ninguna actualizacion/i);
  assert.match(localeSrc, /-1978335189/);
  assert.match(localeSrc, /0x8a15002b/i);

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');

  assert.match(mainSrc, /bridge:admin-list-package-requests/);
  assert.match(mainSrc, /bridge:export-daily-report/);
  assert.match(preloadSrc, /listAdminPackageRequests/);
  assert.match(preloadSrc, /exportDailyReport/);
  assert.match(htmlSrc, /id="dailyReportIncludeThumbs"/);
  assert.match(htmlSrc, /id="dailyExportPdfBtn"/);
  assert.match(htmlSrc, /id="dailyExportPngBtn"/);
  assert.match(htmlSrc, /id="dailyExportJpgBtn"/);
  assert.match(htmlSrc, /id="ripDiskLogsCard"/);
  assert.match(htmlSrc, /id="artQueueSummaryStrip"/);
  assert.match(cssSrc, /\.sidebar::-webkit-scrollbar/);
  assert.match(cssSrc, /\.art-summary-strip/);
  assert.match(appSrc, /scheduleRemoteHistoryAutoRefresh/);
  assert.match(appSrc, /renderArtQueueSummary/);
  assert.match(appSrc, /renderRipDiskLogs/);

  // Daily report HTML generation with & without thumbnails
  const sampleItems = [
    {
      timeText: '16/12/2026 09:45',
      sourceText: 'Diseño: Jonathan',
      jobText: '<Banner> "Promo" 200x100',
      widthCm: 200,
      heightCm: 100,
      copies: 3,
      materialCode: 'vn',
      materialText: 'VN',
      statusText: 'Listo WebP',
      isUrgent: true,
      thumbDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    },
  ];
  const summary = summarizeReportItems(sampleItems);
  assert.equal(summary.totalJobs, 1);
  assert.equal(summary.totalCopies, 3);
  assert.equal(Number(summary.totalSqm.toFixed(2)), 6);

  const htmlWithThumbs = buildDailyReportHtml({ includeThumbs: true, items: sampleItems });
  assert.match(htmlWithThumbs, /&lt;Banner&gt; &quot;Promo&quot;/);
  assert.match(htmlWithThumbs, /<img class="thumb-img"/);
  assert.match(htmlWithThumbs, /6\.00 m²/);

  const htmlWithoutThumbs = buildDailyReportHtml({ includeThumbs: false, items: sampleItems });
  assert.doesNotMatch(htmlWithoutThumbs, /<img class="thumb-img"/);
  assert.match(htmlWithoutThumbs, /Omitidas/);

  // RIP disk log parser & scanner on synthetic PrintExp / BYHX folder
  const parsed = parseRipLogLine('2026-12-16 10:15:20 Print job lona_navidad.prn 150x300cm Area: 4.5 sqm Completed', 'Hosonsoft PrintExp');
  assert.ok(parsed);
  assert.equal(parsed.fileName, 'lona_navidad.prn');
  assert.equal(parsed.dimensionsText, '150x300cm');
  assert.equal(parsed.areaText, '4.5 m²');
  assert.equal(parsed.level, 'info');

  const parsedErr = parseRipLogLine('2026-12-16 10:18:00 ERROR Nozzle timeout on head 2', 'BYHX / PrintManager');
  assert.equal(parsedErr?.level, 'error');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-riplog-'));
  try {
    const logDir = path.join(tmpDir, 'PrintExp', 'Log');
    fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(
      path.join(logDir, 'PrintLog.txt'),
      '2026-12-16 09:30:00 Start printing vinil_local.prn 100x200cm 2.0 m2\n',
      'utf8'
    );
    fs.writeFileSync(path.join(tmpDir, 'PrintExp', 'trabajo_hoy.prn'), 'PRN');
    const disk = readRecentRipDiskLogs({
      exePath: path.join(tmpDir, 'PrintExp', 'PrintExp.exe'),
      watchFolders: [],
    });
    assert.ok(disk.entries.some((e) => e.fileName === 'vinil_local.prn'));
    assert.ok(disk.prnFiles.some((p) => p.name === 'trabajo_hoy.prn'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.33.0 multilingual ES/EN parser, RIP intelligence (.prn match, m2 vs POS waste, nozzle/head alerts) & worker profiles', () => {
  assert.equal(isWindowsDriveStatusHealthy('OK'), true);
  assert.equal(isWindowsDriveStatusHealthy('Connected'), true);
  assert.equal(isWindowsDriveStatusHealthy('Conectado'), true);
  assert.equal(isWindowsDriveStatusHealthy('Disconnected'), false);
  assert.equal(isWindowsDriveStatusHealthy('Desconectado'), false);

  assert.equal(isWingetAlreadyInstalledOutput('No se ha encontrado ninguna actualización disponible.', 1), true);
  assert.equal(isWingetAlreadyInstalledOutput('No applicable update found.', 0), true);
  assert.equal(isWingetAlreadyInstalledOutput('random failure', -1978335189), true);

  assert.match(translateWindowsSystemError('El nombre de dispositivo local ya está en uso (85)'), /Error 85/);
  assert.match(translateWindowsSystemError('Access is denied'), /Acceso denegado/);
  assert.equal(classifyRipLogSeverity('Advertencia: tinta baja en canal M'), 'warn');
  assert.equal(classifyRipLogSeverity('Fallo de boquilla / nozzle error'), 'error');

  // .prn <-> New Artes Finales match
  const artItems = [
    { fileKey: 'k1', fileName: 'VN ACME PROMO NAVIDAD 200x100 2V.tif', jobTitle: 'ACME PROMO NAVIDAD', widthCm: 200, heightCm: 100, copies: 2, materialCode: 'vn', status: 'ready' },
    { fileKey: 'k2', fileName: 'EC LOGO TIENDA 100x100 1V.tif', jobTitle: 'LOGO TIENDA', widthCm: 100, heightCm: 100, copies: 1, materialCode: 'ec', status: 'printed' },
    { fileKey: 'k3', fileName: 'EC LOGO TIENDA 100x100 1V COPIA.tif', jobTitle: 'LOGO TIENDA', widthCm: 100, heightCm: 100, copies: 1, materialCode: 'ec', status: 'printed' },
  ];
  const prnFiles = [
    { name: 'ACME_PROMO_NAVIDAD_200x100.prn', fullPath: 'C:\\PrintExp\\ACME_PROMO_NAVIDAD_200x100.prn', modifiedAt: '2026-12-16T10:00:00Z' },
  ];
  const matched = matchPrnFilesToArts(artItems, prnFiles);
  assert.equal(matched.matchedCount, 1);
  assert.equal(matched.byFileKey.k1?.sentToRip, true);
  assert.equal(matched.byFileKey.k1?.ripPrnName, 'ACME_PROMO_NAVIDAD_200x100.prn');

  const waste = computeMaterialWasteReport(artItems, [{ id: 'pos-1' }]);
  assert.equal(waste.totalSqm, 6);
  assert.equal(waste.suspectedRepeats.length, 1);
  assert.equal(waste.suspectedRepeats[0].count, 2);

  const alerts = extractCriticalRipAlerts({
    entries: [
      { source: 'Hosonsoft PrintExp', timestampText: '10:20:00', level: 'error', raw: '2026-12-16 10:20:00 Nozzle voltage error head 1' },
      { source: 'Hosonsoft PrintExp', timestampText: '10:21:00', level: 'info', raw: '2026-12-16 10:21:00 Normal job finished' },
    ],
  });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].category, 'Boquillas');
  assert.equal(alerts[0].severity, 'critical');

  assert.equal(resolveWorkerProfile('eco').maxCpuPercent, 55);
  assert.equal(resolveWorkerProfile('turbo').sharpConcurrency, 4);
  assert.ok(WORKER_PERFORMANCE_PROFILES.balanced.maxRamPercent >= 85);
});

test('v2.33.0 Remote PC File Explorer (AnyDesk-style) enforces permissions, system protection, CRUD, filter/sort/group & preview', async () => {
  assert.equal(isProtectedSystemPath('C:\\Windows'), true);
  assert.equal(isProtectedSystemPath('C:\\'), true);
  assert.equal(isProtectedSystemPath('C:\\Users\\PERSONAL'), true);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-pcfs-'));
  const token = 'pc-explorer-secret-token';
  let allowedFlag = false;

  const gw = createRemoteFileGateway({
    getBaseDir: () => '',
    getToken: () => token,
    isPcExplorerAllowed: () => allowedFlag,
    host: '127.0.0.1',
    port: 0,
  });

  try {
    const started = await gw.start(0);
    assert.equal(started.ok, true);
    const client = createRemotePcExplorerClient({ baseUrl: `http://127.0.0.1:${started.port}`, token });

    // Denied with 403 when pc explorer permission is off
    const denied = await client.listDrives();
    assert.equal(denied.ok, false);
    assert.match(denied.message, /permiso/i);

    // Enable permission and verify full exploration + file ops
    allowedFlag = true;
    const drives = await client.listDrives();
    assert.equal(drives.ok, true);
    assert.ok(Array.isArray(drives.drives) && drives.drives.length >= 1);

    const mk = await client.createFolder({ parentDir: tmpRoot, folderName: 'CarpetaTaller' });
    assert.equal(mk.ok, true);

    fs.writeFileSync(path.join(tmpRoot, 'registro.log'), 'LINEA 1\nERROR CABEZAL', 'utf8');
    fs.writeFileSync(path.join(tmpRoot, 'arte.cdr'), 'CDR', 'utf8');

    const listedAll = await client.listDirectory({ dirPath: tmpRoot, groupBy: 'type', sortBy: 'name' });
    assert.equal(listedAll.ok, true);
    assert.equal(listedAll.entries.length, 3);
    assert.equal(listedAll.entries[0].isDir, true);

    const filteredDocs = await listPcDirectory({ dirPath: tmpRoot, typeFilter: 'document' });
    assert.equal(filteredDocs.entries.length, 1);
    assert.equal(filteredDocs.entries[0].name, 'registro.log');

    const preview = await client.getPreview({ filePath: path.join(tmpRoot, 'registro.log') });
    assert.equal(preview.ok, true);
    assert.equal(preview.kind, 'text');
    assert.match(preview.text, /ERROR CABEZAL/);

    // Upload & Copy & Move & Rename & Download & Delete
    const localSrc = path.join(tmpRoot, 'upload-src.txt');
    fs.writeFileSync(localSrc, 'HOLA REMOTO', 'utf8');
    const up = await client.uploadFromFile(localSrc, path.join(tmpRoot, 'CarpetaTaller'), 'subido.txt');
    assert.equal(up.ok, true);

    const cp = await client.copyEntries({
      sourcePaths: [path.join(tmpRoot, 'CarpetaTaller', 'subido.txt')],
      destDir: tmpRoot,
    });
    assert.equal(cp.ok, true);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'subido.txt')), true);

    const ren = await client.renameEntry({
      targetPath: path.join(tmpRoot, 'subido.txt'),
      newName: 'renombrado.txt',
    });
    assert.equal(ren.ok, true);

    const mv = await client.moveEntries({
      sourcePaths: [path.join(tmpRoot, 'renombrado.txt')],
      destDir: path.join(tmpRoot, 'CarpetaTaller'),
    });
    assert.equal(mv.ok, true);

    const dlTarget = path.join(tmpRoot, 'descargado.txt');
    const dl = await client.downloadToFile(path.join(tmpRoot, 'CarpetaTaller', 'renombrado.txt'), dlTarget);
    assert.equal(dl.ok, true);
    assert.equal(fs.readFileSync(dlTarget, 'utf8'), 'HOLA REMOTO');

    const del = await client.deleteEntries({ targetPaths: [dlTarget] });
    assert.equal(del.ok, true);
    assert.equal(fs.existsSync(dlTarget), false);

    // Direct local preview helper sanity check
    const localPrev = await getPcFilePreview({ filePath: path.join(tmpRoot, 'registro.log') });
    assert.equal(localPrev.ok, true);

    // Verify HTML/JS/Preload wiring for Settings sub-tabs & Remote PC Explorer
    const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
    const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
    const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
    const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
    assert.match(mainSrc, /bridge:remote-pc-fs-list/);
    assert.match(preloadSrc, /remotePcFsList/);
    assert.match(htmlSrc, /id="remotePcExplorerCard"/);
    assert.match(htmlSrc, /id="settingsSubTabs"/);
    assert.match(htmlSrc, /id="allowRemotePcExplorerCheckbox"/);
    assert.match(appSrc, /connectRemotePcFs/);
  } finally {
    await gw.stop();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('v2.33.1 non-blocking Art Queue batch URL signing, async RIP disk scanner & sharp Windows taskbar icon', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(Array.isArray(pkg.build?.files) && pkg.build.files.includes('build/icon.ico'), 'build/icon.ico debe estar empaquetado');

  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'art-queue-worker.js'), 'utf8');
  assert.match(workerSrc, /createSignedUrls/);

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /getCachedRipIntelligenceAsync/);
  assert.match(mainSrc, /getWindowIconPath/);
  assert.match(mainSrc, /const snap = await artQueueService\.getSnapshot\(\)/);

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.doesNotMatch(appSrc, /els\.settingsResourceSummary[\s\S]{0,120}\bstate\.metrics\b/);
  assert.match(appSrc, /appState\?\.metrics/);

  const netSrc = fs.readFileSync(path.join(ROOT, 'src', 'network-drives.js'), 'utf8');
  assert.doesNotMatch(netSrc, /async function getUsedDriveLettersFromSystem[\s\S]{0,260}fs\.existsSync/);
  assert.doesNotMatch(netSrc, /async function listActiveSmbMappings[\s\S]{0,600}Win32_LogicalDisk/);

  const parsedNetUse = parseNetUseOutput([
    'Conectado    R:        \\\\Visualdesing1\\R         Microsoft Windows Network',
    '             U:        \\\\server\\Disco_R (Anti-SMB)',
    'Conectado    W:        \\\\Esteban\\NEW ARTES FINALES',
  ].join('\n'));
  assert.equal(parsedNetUse.length, 3);
  assert.equal(parsedNetUse[0].letter, 'R:');
  assert.equal(parsedNetUse[0].uncPath, '\\\\Visualdesing1\\R');
  assert.equal(parsedNetUse[1].uncPath, '\\\\server\\Disco_R (Anti-SMB)');
  assert.equal(parsedNetUse[1].status, 'OK');
  assert.equal(parsedNetUse[2].uncPath, '\\\\Esteban\\NEW ARTES FINALES');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-riplog-async-'));
  try {
    const logDir = path.join(tmpDir, 'BYHX', 'Log');
    fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(path.join(logDir, 'PrintLog.txt'), '2026-12-16 11:00:00 Job lona_async.prn completed\n', 'utf8');
    const disk = await readRecentRipDiskLogsAsync({
      exePath: path.join(tmpDir, 'BYHX', 'PrintManager.exe'),
      watchFolders: [],
    });
    assert.ok(disk.entries.some((e) => e.fileName === 'lona_async.prn'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.33.2 async hotfolders, non-blocking drive mounts, hardened gateway paths/streams, prompt replay & HTML escaping', async () => {
  assert.equal(isProtectedSystemPath('C:\\Users\\PERSONAL\\AppData\\Roaming\\visualcorp-letop-bridge\\auth.sealed'), true);
  assert.equal(isProtectedSystemPath('C:\\Users\\PERSONAL\\.ssh\\id_rsa'), true);
  assert.equal(isProtectedSystemPath('C:\\Users\\PERSONAL\\.gnupg\\secring.gpg'), true);
  assert.equal(isProtectedSystemPath('C:\\Users\\PERSONAL\\.aws\\credentials'), true);
  assert.equal(isProtectedSystemPath('C:\\Users\\PERSONAL\\Desktop\\arte.tif'), false);

  const gwSrc = fs.readFileSync(path.join(ROOT, 'src', 'remote-file-gateway.js'), 'utf8');
  assert.match(gwSrc, /function pipeFileToResponse/);
  assert.match(gwSrc, /MAX_UPLOAD_BYTES/);
  assert.doesNotMatch(gwSrc, /fs\.createReadStream\([^)]+\)\.pipe\(/);

  const rcloneSrc = fs.readFileSync(path.join(ROOT, 'src', 'rclone-mount.js'), 'utf8');
  assert.doesNotMatch(rcloneSrc, /async function mountDrive[\s\S]{0,1800}fs\.existsSync/);

  const netSrc = fs.readFileSync(path.join(ROOT, 'src', 'network-drives.js'), 'utf8');
  assert.doesNotMatch(netSrc, /async function mountNativeWebDavDrive[\s\S]{0,2200}fs\.existsSync/);

  const hfSrc = fs.readFileSync(path.join(ROOT, 'src', 'hotfolders.js'), 'utf8');
  assert.match(hfSrc, /async pollOnceAsync\(/);
  assert.equal(typeof syncBackupFolderIncrementalAsync, 'function');
  assert.equal(typeof HotFolderWatcher.prototype.pollOnceAsync, 'function');

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /function replayPendingUserPromptScripts/);
  assert.match(mainSrc, /syncBackupFolderIncrementalAsync/);

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(appSrc, /els\.artExplorerPreviewBox\.innerHTML\s*=\s*`<span class="meta-muted">\$\{escapeHtml\(/);
  assert.match(appSrc, /els\.artExplorerBody\.innerHTML\s*=\s*`<div class="empty-box">\$\{escapeHtml\(res\?\.message/);
  assert.match(appSrc, /els\.artExplorerBody\.innerHTML\s*=\s*`<div class="empty-box">\$\{escapeHtml\(err\?\.message/);
  assert.match(appSrc, /els\.artExplorerMoveFolderList\.innerHTML\s*=\s*`<div class="empty-box">\$\{escapeHtml\(/);
  assert.match(appSrc, /els\.detectRipResultsBox\.innerHTML\s*=\s*`<div class="empty-box">\$\{escapeHtml\(/);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-v2332-'));
  try {
    const allowedSrc = path.join(tmpRoot, 'Backup', 'Src');
    const allowedDst = path.join(tmpRoot, 'Backup', 'Dst');
    fs.mkdirSync(allowedSrc, { recursive: true });
    fs.writeFileSync(path.join(allowedSrc, 'job_01.tif'), 'tiff-bytes', 'utf8');
    const syncRes = await syncBackupFolderIncrementalAsync(allowedSrc, allowedDst);
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.copiedCount, 1);
    assert.equal(fs.readFileSync(path.join(allowedDst, 'job_01.tif'), 'utf8'), 'tiff-bytes');

    const gw = createRemoteFileGateway({
      getBaseDir: () => allowedSrc,
      getToken: () => 'v2332-test-token-123456',
      isPcExplorerAllowed: () => true,
      port: 0,
      host: '127.0.0.1',
    });
    const started = await gw.start(0);
    assert.equal(started.ok, true);
    try {
      const baseUrl = `http://127.0.0.1:${started.port}`;
      const authHeaders = { Authorization: 'Bearer v2332-test-token-123456' };

      const dlProtected = await fetch(
        `${baseUrl}/api/pc-fs/download?filePath=${encodeURIComponent('C:\\Users\\PERSONAL\\AppData\\Roaming\\visualcorp-letop-bridge\\auth.sealed')}`,
        { headers: authHeaders }
      );
      assert.equal(dlProtected.status, 403);

      const bigUpload = await fetch(
        `${baseUrl}/api/pc-fs/upload?destDir=${encodeURIComponent(allowedDst)}&fileName=huge.bin`,
        {
          method: 'PUT',
          headers: { ...authHeaders, 'Content-Length': String(3 * 1024 * 1024 * 1024) },
          body: 'abc',
        }
      ).catch(() => null);
      if (bigUpload) {
        assert.equal(bigUpload.status, 413);
      }
    } finally {
      await gw.stop();
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('v2.34.0 IP allowlist, health telemetry, utilityProcess worker, atomic release pipeline & RIP->POS sync proposals', () => {
  assert.equal(isAllowedGatewayClientIp('127.0.0.1'), true);
  assert.equal(isAllowedGatewayClientIp('::1'), true);
  assert.equal(isAllowedGatewayClientIp('::ffff:100.101.73.61'), true);
  assert.equal(isAllowedGatewayClientIp('100.64.0.1'), true);
  assert.equal(isAllowedGatewayClientIp('192.168.1.20', { allowLan: true }), true);
  assert.equal(isAllowedGatewayClientIp('192.168.1.20', { allowLan: false }), false);
  assert.equal(isAllowedGatewayClientIp('8.8.8.8'), false);
  assert.equal(isAllowedGatewayClientIp('203.0.113.10'), false);

  const tracker = createHealthTelemetryTracker();
  assert.equal(tracker.getSummary().status, 'healthy');
  tracker.recordCrash('uncaughtException', new Error('fallo menor'));
  tracker.recordUnresponsive();
  tracker.recordSlowIpc('bridge:get-art-queue', 680);
  const mid = tracker.getSummary();
  assert.equal(mid.status, 'degraded');
  assert.equal(mid.crashCount, 1);
  assert.equal(mid.unresponsiveCount, 1);
  assert.equal(mid.slowIpcCount, 1);
  tracker.recordRenderGone('crashed');
  assert.equal(tracker.getSummary().status, 'critical');

  const proposals = buildRipOrderSyncProposals({
    prnMatches: [
      {
        fileKey: 'fk-1',
        fileName: 'VN VC-261216-AA11 LADRILLOS ELITE 300X150 2V.tif',
        orderCode: 'VC-261216-AA11',
        jobTitle: 'LADRILLOS ELITE',
        materialCode: 'vn',
        widthCm: 300,
        heightCm: 150,
        copies: 2,
        ripPrnName: 'VC-261216-AA11 LADRILLOS ELITE.prn',
        ripPrnModifiedAt: '2026-12-16T11:50:00Z',
      },
      {
        fileKey: 'fk-2',
        fileName: 'EC AMVAC LOGO 100X100 1V.tif',
        orderCode: 'VC-261216-BB22',
        jobTitle: 'AMVAC LOGO',
        materialCode: 'ec',
        widthCm: 100,
        heightCm: 100,
        copies: 1,
        ripPrnName: 'AMVAC LOGO.prn',
        ripPrnModifiedAt: '2026-12-16T11:52:00Z',
      },
    ],
    posOrders: [
      { id: 'ord-1', order_code: 'VC-261216-AA11', customer_name: 'Ladrillos Elite', status: 'design' },
      { id: 'ord-2', order_code: 'VC-261216-BB22', customer_name: 'Amvac', status: 'printed' },
    ],
  });
  assert.equal(proposals.length, 1);
  assert.equal(proposals[0].orderCode, 'VC-261216-AA11');
  assert.equal(proposals[0].suggestedStatus, 'printed');
  assert.equal(proposals[0].estimatedM2, 9);

  for (const rel of [
    'src/thumb-utility-worker.js',
    'src/health-telemetry.js',
    'scripts/lint-static.mjs',
    'scripts/publish-release.mjs',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Falta archivo requerido: ${rel}`);
  }

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /expireStaleUserPromptScripts/);
  assert.match(mainSrc, /healthTelemetry\.getSummary\(\)/);
  assert.match(mainSrc, /shutdownThumbUtilityWorker/);
  assert.match(mainSrc, /bridge:disconnect-remote-session/);
});

test('v2.35.0 decimal progress parsing, RIP mode normalizers, self-learning print-time estimator & closed-loop wiring', async () => {
  assert.equal(normalizeSpeedMode('Low'), 'slow');
  assert.equal(normalizeSpeedMode('8 Pass Alta Calidad'), 'slow');
  assert.equal(normalizeSpeedMode('Middle'), 'normal');
  assert.equal(normalizeSpeedMode('High'), 'fast');
  assert.equal(normalizeDirectionMode('Left'), 'left');
  assert.equal(normalizeDirectionMode('Derecha'), 'right');
  assert.equal(normalizeDirectionMode('Bidirect'), 'bidirect');

  const parsedTime = parsePrintTimeToSeconds('00:05:10 / 00:15:30');
  assert.equal(parsedTime.elapsedSeconds, 310);
  assert.equal(parsedTime.totalSeconds, 930);

  const fastLc = defaultPriorSqmPerHour({ materialCode: 'LC', speedMode: 'fast', directionMode: 'bidirect' });
  const slowVnLeft = defaultPriorSqmPerHour({ materialCode: 'VN', speedMode: 'slow', directionMode: 'left' });
  assert.ok(fastLc > slowVnLeft * 2, `Lona rápida bidirect (${fastLc}) debe ser >2x más rápida que vinil lento izquierda (${slowVnLeft})`);

  const ps1Src = fs.readFileSync(path.join(ROOT, 'scripts', 'win32-letop.ps1'), 'utf8');
  assert.ok(ps1Src.includes('(\\d{1,3}(?:[.,]\\d{1,2})?)\\s*%'));
  assert.ok(ps1Src.includes('zoom|scale|escala|cpu|ram'));

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /createPrintTimeLearner/);
  assert.match(mainSrc, /bridge:get-rip-order-sync-proposals/);
  assert.match(mainSrc, /bridge:apply-rip-order-sync/);

  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  assert.match(preloadSrc, /getRipOrderSyncProposals/);
  assert.match(preloadSrc, /applyRipOrderSync/);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-pt-learn-'));
  try {
    const modelPath = path.join(tmpDir, 'print-time-model.json');
    const recorded = [];
    const learner = createPrintTimeLearner({
      storagePath: modelPath,
      onSessionCompleted: (sess) => recorded.push(sess),
    });

    const t0 = 1_700_000_000_000;
    // Job starts at t0 (0.12 m2 Vinil Lento Izquierda), progresses 10% -> 30% -> pause -> 99.5% (~17.3 m2/h)
    const r1 = learner.observeLivePrint({
      printerId: 'galaxy-1',
      jobFile: 'VN PROMO 40x30 1V.tif',
      materialCode: 'VN',
      speedMode: 'Low',
      directionMode: 'Left',
      totalSqm: 0.12,
      progressPercent: 10,
      statusHint: 'printing',
      nowMs: t0,
    });
    assert.ok(r1.etaSeconds > 0);

    // After 20s, progress is 30%
    learner.observeLivePrint({
      printerId: 'galaxy-1',
      jobFile: 'VN PROMO 40x30 1V.tif',
      materialCode: 'VN',
      speedMode: 'Low',
      directionMode: 'Left',
      totalSqm: 0.12,
      progressPercent: 30,
      statusHint: 'printing',
      nowMs: t0 + 20_000,
    });

    // Paused for 25s — elapsed clock must NOT accumulate during pause
    const rPaused = learner.observeLivePrint({
      printerId: 'galaxy-1',
      jobFile: 'VN PROMO 40x30 1V.tif',
      materialCode: 'VN',
      speedMode: 'Low',
      directionMode: 'Left',
      totalSqm: 0.12,
      progressPercent: 30,
      statusHint: 'paused',
      nowMs: t0 + 25_000,
    });
    assert.equal(rPaused.paused, true);

    const rPausedStill = learner.observeLivePrint({
      printerId: 'galaxy-1',
      jobFile: 'VN PROMO 40x30 1V.tif',
      materialCode: 'VN',
      speedMode: 'Low',
      directionMode: 'Left',
      totalSqm: 0.12,
      progressPercent: 30,
      statusHint: 'paused',
      nowMs: t0 + 50_000,
    });
    assert.equal(rPausedStill.elapsedSeconds, 25);

    // Complete after 99.5%
    learner.observeLivePrint({
      printerId: 'galaxy-1',
      jobFile: 'VN PROMO 40x30 1V.tif',
      materialCode: 'VN',
      speedMode: 'Low',
      directionMode: 'Left',
      totalSqm: 0.12,
      progressPercent: 99.5,
      statusHint: 'printing',
      nowMs: t0 + 70_000,
    });

    assert.equal(recorded.length, 1);
    assert.equal(recorded[0].materialCode, 'VN');
    assert.equal(recorded[0].speedMode, 'slow');
    assert.equal(recorded[0].directionMode, 'left');
    assert.ok(fs.existsSync(modelPath), 'print-time-model.json debe persistirse en disco');

    // Reload persisted model and verify learned sample count > 0
    const reloaded = createPrintTimeLearner({ storagePath: modelPath });
    const rate = reloaded.getLearnedRate({
      printerId: 'galaxy-1',
      materialCode: 'VN',
      speedMode: 'slow',
      directionMode: 'left',
    });
    assert.equal(rate.samples, 1);
    assert.equal(rate.sourceTier, 'exact');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.36.1 Explorer LUID real drive mirror (CreateProcessWithTokenW) & cleanup of broken Network Shortcuts', () => {
  assert.equal(
    toWebDavUncForExplorer('http://100.108.44.121:17946/webdav'),
    '\\\\100.108.44.121@17946\\DavWWWRoot\\webdav'
  );
  assert.equal(
    toWebDavUncForExplorer('https://files.visualcorp.ec/share'),
    '\\\\files.visualcorp.ec@SSL\\DavWWWRoot\\share'
  );
  assert.equal(toWebDavUncForExplorer('ftp://invalid'), '');

  const snippet = buildUserSessionDriveMirrorSnippet({
    driveLetter: 'W:',
    targetPath: 'http://100.108.44.121:17946/webdav',
    label: 'NEW ARTES FINALES',
    user: 'vc',
    passwordEnvVar: 'VC_WEBDAV_TOKEN',
  });
  assert.match(snippet, /CreateProcessWithTokenW/);
  assert.match(snippet, /Get-Process -Name explorer/);
  assert.match(snippet, /VC_WEBDAV_TOKEN/);
  assert.match(snippet, /explorer\.exe/);
  assert.doesNotMatch(snippet, /schtasks\.exe/i);
  assert.doesNotMatch(snippet, /runas\.exe/i);
  assert.doesNotMatch(snippet, /0AFACED1-E828-11D1-9187-B532F1E9575D/i);

  const webdavScript = buildNativeWebDavMountScript({
    webdavUrl: 'http://100.108.44.121:17946/webdav',
    driveLetter: 'W:',
    user: 'vc',
  });
  assert.match(webdavScript, /EnableLinkedConnections/);
  assert.match(webdavScript, /cmdkey\.exe/);
  assert.match(webdavScript, /CreateProcessWithTokenW/);
  assert.doesNotMatch(webdavScript, /schtasks\.exe/i);
  assert.doesNotMatch(webdavScript, /runas\.exe/i);
});

test('v2.36.0 Karla non-printer station classification, Art Queue hysteresis/name match & Blip streaming Explorer', async () => {
  assert.equal(isLikelyNonPrinterStationName('PC Karla (Asesor 2)'), true);
  assert.equal(isLikelyNonPrinterStationName('Jonathan'), true);
  assert.equal(isLikelyNonPrinterStationName('SUBLIMACION (Camila)'), true);
  assert.equal(isLikelyNonPrinterStationName('Galaxy-210cm'), false);
  assert.equal(isLikelyNonPrinterStationName('Galaxy 320cm'), false);

  // Hysteresis + name match prevents false "Impreso / Movido de raíz"
  const missesMap = new Map();
  const row = { id: 'art-1', file_key: 'old-key', file_name: 'EC CAROLINA 82X167.tif' };
  const keepByName = evaluatePendingRootPresence({
    row,
    rawKeys: new Set(['new-resaved-key']),
    rawNamesLower: new Set(['ec carolina 82x167.tif']),
    missingRootScanCount: missesMap,
    threshold: 2,
  });
  assert.equal(keepByName.action, 'keep');
  assert.equal(keepByName.stillPresent, true);

  // Single missing scan keeps item; second consecutive missing scan marks printed
  const miss1 = evaluatePendingRootPresence({
    row,
    rawKeys: new Set(),
    rawNamesLower: new Set(),
    missingRootScanCount: missesMap,
    threshold: 2,
  });
  assert.equal(miss1.action, 'keep');
  assert.equal(miss1.misses, 1);

  const miss2 = evaluatePendingRootPresence({
    row,
    rawKeys: new Set(),
    rawNamesLower: new Set(),
    missingRootScanCount: missesMap,
    threshold: 2,
    nowIso: '2026-12-16T19:30:00.000Z',
  });
  assert.equal(miss2.action, 'mark_printed');
  assert.equal(miss2.printedFolder, 'Impreso / Movido de raíz');

  // Physical match in printed subfolder marks immediately with that subfolder name
  const subHit = evaluatePendingRootPresence({
    row: { id: 'art-2', file_key: 'k2', file_name: 'PEDIDO.tif' },
    rawKeys: new Set(),
    rawNamesLower: new Set(),
    printedSubfolderItems: [{ fileName: 'PEDIDO.tif', sizeBytes: 100, mtimeMs: 1734370000000, printedFolder: '16 MIERCOLES' }],
    missingRootScanCount: missesMap,
  });
  assert.equal(subHit.action, 'mark_printed');
  assert.equal(subHit.printedFolder, '16 MIERCOLES');

  // Gateway Blip streaming upload with X-File-Mtime + onProgress + __INBOX__
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-blip-'));
  const gw = createRemoteFileGateway({
    port: 0,
    host: '127.0.0.1',
    getToken: () => 'tok-blip-test',
    getBaseDir: () => tmpDir,
    isPcExplorerAllowed: () => true,
  });
  try {
    const startRes = await gw.start(0);
    assert.equal(startRes.ok, true);
    const destSub = path.join(tmpDir, 'destino');
    fs.mkdirSync(destSub, { recursive: true });
    const srcFile = path.join(tmpDir, 'arte_prueba.tif');
    const fixedMtime = new Date('2026-12-15T15:00:00.000Z');
    fs.writeFileSync(srcFile, Buffer.alloc(65536, 7));
    fs.utimesSync(srcFile, fixedMtime, fixedMtime);

    const client = createRemotePcExplorerClient({
      baseUrl: `http://127.0.0.1:${startRes.port}`,
      token: 'tok-blip-test',
    });
    const events = [];
    const up = await client.uploadFromFile(srcFile, destSub, 'arte_prueba.tif', {
      onProgress: (p) => events.push(p),
    });
    assert.equal(up.ok, true);
    assert.equal(up.sizeBytes, 65536);
    assert.ok(events.length >= 1 && events[events.length - 1].percent === 100);
    const outStat = fs.statSync(path.join(destSub, 'arte_prueba.tif'));
    assert.ok(Math.abs(outStat.mtimeMs - fixedMtime.getTime()) < 2000, 'mtime debe preservarse tras transferencia');

    const dlPath = path.join(tmpDir, 'descarga.tif');
    const dlEvents = [];
    const dl = await client.downloadToFile(path.join(destSub, 'arte_prueba.tif'), dlPath, {
      onProgress: (p) => dlEvents.push(p),
    });
    assert.equal(dl.ok, true);
    assert.ok(dlEvents.length >= 1 && dlEvents[dlEvents.length - 1].percent === 100);
    assert.equal(fs.statSync(dlPath).size, 65536);

    const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
    const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
    const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
    assert.match(mainSrc, /isLikelyNonPrinterStationName/);
    assert.match(mainSrc, /bridge:remote-pc-fs-send-files/);
    assert.match(mainSrc, /bridge:remote-pc-fs-open/);
    assert.match(preloadSrc, /remotePcFsSendFiles/);
    assert.match(preloadSrc, /onPcTransferProgress/);
    assert.match(htmlSrc, /artExplorerSendBlipBtn/);
    assert.match(htmlSrc, /remotePcFsDropZone/);
  } finally {
    await gw.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v2.37.0 live print indicator in Art Queue, fleet print-time hydration & CMYK thumbnail ink estimator', () => {
  // 1. Job name normalization matches PrintExp (.prt) <-> Art Queue (.tif)
  assert.equal(
    normalizeJobNameForMatch('ec dusal 400x250 marketing.prt'),
    normalizeJobNameForMatch('ec dusal 400x250 marketing.tif')
  );

  // 2. Ink estimator physics & GCR conversion
  const white = Buffer.from([255, 255, 255, 255, 255, 255]);
  const whiteEst = estimateCmykInkFromRgbBuffer(white, 2, { totalSqm: 10, materialCode: 'EC' });
  assert.equal(whiteEst.totalMl, 0);
  assert.equal(whiteEst.totalCoveragePct, 0);

  const red = Buffer.from([255, 0, 0]);
  const redCmyk = rgbToCmykGcr(255, 0, 0);
  assert.equal(redCmyk.c, 0);
  assert.equal(redCmyk.m, 1);
  assert.equal(redCmyk.y, 1);

  const ecEst = estimateCmykInkFromRgbBuffer(red, 1, { totalSqm: 10, materialCode: 'EC' });
  const blEst = estimateCmykInkFromRgbBuffer(red, 1, { totalSqm: 10, materialCode: 'BL' });
  assert.ok(ecEst.totalMl > 0 && blEst.totalMl > ecEst.totalMl, 'Backlit (BL) debe consumir más ml que Lona económica (EC)');
  assert.equal(ecEst.cPct, 0);
  assert.ok(ecEst.mPct === 100 && ecEst.yPct === 100);

  const blackCmyk = rgbToCmykGcr(0, 0, 0);
  assert.equal(blackCmyk.k, 1);

  // 3. Learner hydration from fleet_print_sessions + art forecast
  const learner = createPrintTimeLearner();
  const baseFc = learner.estimateArtDuration({ materialCode: 'EC', totalSqm: 10 });
  assert.ok(baseFc && baseFc.estimatedSeconds > 0 && baseFc.estimatedText);

  const hyd1 = learner.hydrateFromFleetSessions([
    {
      id: 's1',
      printer_id: 'galaxy-320',
      printer_name: 'Galaxy 320cm',
      job_file: 'ec dusal 400x250 marketing.prt',
      material_code: 'EC',
      speed_mode: 'normal',
      direction_mode: 'bidirect',
      total_sqm: 10,
      elapsed_seconds: 1800,
      effective_sqm_per_hour: 20,
      completed_at: '2026-12-17T14:00:00.000Z',
    },
  ]);
  assert.equal(hyd1.added, 1);
  const hydDup = learner.hydrateFromFleetSessions([
    {
      id: 's1',
      printer_id: 'galaxy-320',
      printer_name: 'Galaxy 320cm',
      job_file: 'ec dusal 400x250 marketing.prt',
      material_code: 'EC',
      speed_mode: 'normal',
      direction_mode: 'bidirect',
      total_sqm: 10,
      elapsed_seconds: 1800,
      effective_sqm_per_hour: 20,
      completed_at: '2026-12-17T14:00:00.000Z',
    },
  ]);
  assert.equal(hydDup.added, 0, 'Hydration must be idempotent');
  const learnedFc = learner.estimateArtDuration({ materialCode: 'EC', totalSqm: 10, printerId: 'galaxy-320' });
  assert.equal(learnedFc.learnedSamples, 1);
  assert.equal(learnedFc.sqmPerHour, 20);

  // 4. End-to-end wiring checks
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'art-queue-worker.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(mainSrc, /findMatchingLivePrinter/);
  assert.match(mainSrc, /refreshFleetPrintSessionsCacheAsync/);
  assert.match(mainSrc, /actualPrintDuration/);
  assert.match(workerSrc, /estimateCmykInkFromImageFile/);
  assert.match(appSrc, /buildArtLivePrintBox/);
  assert.match(appSrc, /estimateInkFromLoadedImg/);
});

test('v2.38.0 deterministic PC order, daily/weekly report exporter (loadFile, totals, tags, m2) & UI controls', () => {
  const sampleDaily = [
    {
      timeText: '17/12, 09:10',
      sourceText: 'Diseño: Jonathan',
      jobText: 'ec dusal 400x250',
      sizeText: '400×250 cm',
      copies: 2,
      totalSqm: 20,
      materialCode: 'EC',
      materialText: 'EC',
      tags: ['Asesor: Marketing', 'Ojales'],
      statusText: 'Impreso',
      thumbDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    },
  ];
  const dailyHtml = buildDailyReportHtml({
    reportMode: 'daily',
    includeThumbs: true,
    items: sampleDaily,
  });
  assert.match(dailyHtml, /TOTALES/);
  assert.match(dailyHtml, /20\.00 m²/);
  assert.match(dailyHtml, /Asesor: Marketing/);
  assert.match(dailyHtml, /Material impreso \(m² por tipo de sustrato\)/);
  assert.match(dailyHtml, /<img class="thumb-img"/);

  const weeklyHtml = buildDailyReportHtml({
    reportMode: 'weekly',
    weeklySummary: {
      rangeLabel: 'Lun 11/12 → Jue 17/12 (Hoy)',
      totalJobs: 18,
      printedCount: 15,
      pendingCount: 3,
      totalCopies: 32,
      totalSqm: 84.5,
      days: [
        { dateKey: '2026-12-17', label: 'Jue 17/12 (Hoy)', totalJobs: 5, printedCount: 5, pendingCount: 0, totalCopies: 9, totalSqm: 24.5 },
      ],
      materials: [{ code: 'EC', count: 10, copies: 20, sqm: 60.0, pct: 71.0 }],
      advisors: [{ name: 'Karla', count: 10, sqm: 50 }],
      designers: [{ name: 'Jonathan', count: 12, sqm: 65 }],
    },
  });
  assert.match(weeklyHtml, /Resumen por día de la semana/);
  assert.match(weeklyHtml, /TOTAL SEMANA/);
  assert.match(weeklyHtml, /84\.50 m²/);
  assert.match(weeklyHtml, /No aplica \(Resumen general\)/);
  assert.doesNotMatch(weeklyHtml, /ec dusal 400x250/);

  const exporterSrc = fs.readFileSync(path.join(ROOT, 'src', 'report-exporter.js'), 'utf8');
  assert.match(exporterSrc, /win\.loadFile\(tmpHtmlPath\)/);
  assert.doesNotMatch(exporterSrc, /data:text\/html/);

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  assert.match(mainSrc, /printers\.sort\(/);
  assert.match(mainSrc, /nodes\.sort\(/);
  assert.match(mainSrc, /buildWeekDaysCatalog/);

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  assert.match(htmlSrc, /dailyPrintDateSelect/);
  assert.match(htmlSrc, /dailyPrintTotalsFoot/);
  assert.match(htmlSrc, /dailyPrintWeeklyPanel/);
});

test('v2.39.0 SID sanitization, direct gateway screenshot, monthly executive report & zero-freeze fix', async () => {
  // 1. Windows SID stripped from designer labels
  assert.equal(sanitizeDesignerLabel('O:S-1-5-21-2181629072-3785452880-2613939079-1001'), '');
  assert.equal(sanitizeDesignerLabel('S-1-5-21-1234-5678-9012-1000'), '');
  assert.equal(sanitizeDesignerLabel('Esteban'), 'Esteban');
  const originWithSid = resolveOriginTags({
    parsed: { materialCode: 'VN', widthCm: 500, heightCm: 66, copies: 1, advisorName: 'Vicky' },
    sourceOwner: 'O:S-1-5-21-2181629072-3785452880-2613939079-1001',
    pcRoleMappings: [],
  });
  assert.equal(originWithSid.designerName, '');
  assert.equal(originWithSid.tags.some((t) => /S-1-5-/i.test(t)), false);

  // 2. Monthly report HTML builder
  const monthlyHtml = buildDailyReportHtml({
    reportMode: 'monthly',
    monthlySummary: {
      monthKey: '2026-12',
      monthLabel: 'Diciembre 2026',
      rangeLabel: '2026-12-01 → 2026-12-31',
      daysInMonth: 31,
      activeDays: 14,
      dailyAvgSqm: 22.4,
      totalJobs: 85,
      printedCount: 80,
      pendingCount: 5,
      totalCopies: 142,
      totalSqm: 313.6,
      totalInkMl: 4250,
      totalInkLiters: 4.25,
      cmykMl: { c: 1100, m: 1200, y: 1300, k: 650 },
      totalPrintMinutes: 420,
      avgSpeedSqmPerHour: 18.5,
      weeks: [
        { label: 'Semana 1 (01–07)', totalJobs: 20, printedCount: 20, totalCopies: 30, totalSqm: 80, totalInkMl: 1100 },
      ],
      materials: [
        { code: 'EC', count: 50, copies: 90, sqm: 220, inkMl: 2800, pct: 70.2 },
      ],
      advisors: [{ name: 'Vicky', count: 35, sqm: 140 }],
      designers: [{ name: 'Jonathan', count: 40, sqm: 165 }],
    },
  });
  assert.match(monthlyHtml, /Resumen Ejecutivo · Diciembre 2026/);
  assert.match(monthlyHtml, /313\.60 m²/);
  assert.match(monthlyHtml, /4\.25 L/);
  assert.match(monthlyHtml, /2800 ml/);
  assert.match(monthlyHtml, /Top Asesores del Mes/);
  assert.match(monthlyHtml, /Top Diseñadores del Mes/);

  // 3. Direct LAN/Tailscale /api/pc-fs/screenshot gateway test
  const sampleShotUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAA==';
  const gw = createRemoteFileGateway({
    port: 0,
    host: '127.0.0.1',
    getToken: () => 'tok-screen-test',
    getBaseDir: () => os.tmpdir(),
    isPcExplorerAllowed: () => false, // admin screenshot must work even when file explorer is toggled off
    captureScreen: async ({ mode }) => ({
      ok: true,
      dataUrl: sampleShotUrl,
      width: 1280,
      height: 720,
      capturedAt: '2026-12-17T15:00:00.000Z',
      source: mode,
    }),
  });
  try {
    const started = await gw.start(0);
    assert.equal(started.ok, true);
    const client = createRemotePcExplorerClient({
      baseUrl: `http://127.0.0.1:${started.port}`,
      token: 'tok-screen-test',
    });
    const shotRes = await client.captureScreenshot({ mode: 'desktop', maxWidth: 1280, quality: 74 });
    assert.equal(shotRes.ok, true);
    assert.equal(shotRes.dataUrl, sampleShotUrl);
    assert.equal(shotRes.width, 1280);
  } finally {
    await gw.stop();
  }

  // 4. Static regression checks for Art Queue KPI zero-freeze & command polling columns
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  const woMatch = appSrc.match(/function renderWorkOrdersView[\s\S]*?function renderOrders/);
  const woBody = woMatch ? woMatch[0] : appSrc.slice(appSrc.indexOf('function renderWorkOrdersView'), appSrc.indexOf('function renderWorkOrdersView') + 2500);
  assert.doesNotMatch(woBody, /renderArtQueueSummary/);

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const pollSlice = mainSrc.slice(mainSrc.indexOf("ipcMain.handle('bridge:poll-admin-command-result'"), mainSrc.indexOf("ipcMain.handle('bridge:poll-admin-command-result'") + 1200);
  assert.doesNotMatch(pollSlice, /result_message/);
  assert.doesNotMatch(pollSlice, /\bupdated_at\b/);
  assert.match(pollSlice, /error_message/);
  assert.match(pollSlice, /acknowledged_at/);
  assert.match(mainSrc, /ipcMain\.handle\('bridge:capture-remote-pc-screen'/);
});

test('v2.39.1 refreshRipOrderSyncProposals top-level scope, Solo hoy printedAt filter & printed_at range query', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(appSrc, /\r?\n  async function refreshRipOrderSyncProposals\(\) \{/);
  assert.doesNotMatch(appSrc, /\r?\n    async function refreshRipOrderSyncProposals\(\) \{/);
  assert.match(appSrc, /item\.status === 'printed' && item\.printedAt/);
  assert.match(appSrc, /getLocalDateKeyFromIso\(item\.printedAt\)/);

  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const logSlice = mainSrc.slice(
    mainSrc.indexOf("ipcMain.handle('bridge:get-daily-print-log'"),
    mainSrc.indexOf("ipcMain.handle('bridge:get-daily-print-log'") + 2600
  );
  assert.match(logSlice, /printed_at\.gte\./);
});

test('v2.40.0 Visual Corp Studio Motion keyframes, spotlight, animated counters & reduced motion', () => {
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  assert.match(cssSrc, /@keyframes vcCmykBeamFlow/);
  assert.match(cssSrc, /@keyframes vcCardRise/);
  assert.match(cssSrc, /@keyframes vcStatusPulse/);
  assert.match(cssSrc, /@keyframes vcSheenSweep/);
  assert.match(cssSrc, /@keyframes vcBarGrowY/);
  assert.match(cssSrc, /@keyframes vcToastPop/);
  assert.match(cssSrc, /@media \(prefers-reduced-motion: reduce\)/);

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(appSrc, /function initInteractiveCardSpotlight\(\)/);
  assert.match(appSrc, /function animateCounterText\(/);
  assert.match(appSrc, /--stagger-i/);
});

test('v2.41.0 Art Queue Google-style Calendar (Daily/Weekly overlap layout) & Kanban board', () => {
  // 1. Parse delivery hours
  assert.equal(parseDeliveryHourMinutes('11:00 AM'), 11 * 60);
  assert.equal(parseDeliveryHourMinutes('3 PM'), 15 * 60);
  assert.equal(parseDeliveryHourMinutes('14:30'), 14 * 60 + 30);
  assert.equal(parseDeliveryHourMinutes('sin hora'), null);

  // 2. Build 7-day Mon->Sun week
  const week = buildWeekDates('2026-12-17');
  assert.equal(week.length, 7);
  assert.equal(week[0].dateKey, '2026-12-14');
  assert.equal(week[6].dateKey, '2026-12-20');

  // 3. Resolve calendar events (printed uses printedAt; pending delivery uses hour; overdue pinned to today)
  const todayKey = '2026-12-17';
  const printedEv = resolveArtCalendarEvent({
    fileName: 'ec dusal 400x250.tif',
    status: 'printed',
    queueDate: '2026-12-16',
    detectedAt: '2026-12-16T18:21:45.000Z',
    printedAt: '2026-12-17T14:15:23.000Z',
    totalSqm: 10,
  }, { timeAxis: 'smart', todayKey });
  assert.equal(printedEv.dateKey, '2026-12-17');
  assert.equal(printedEv.timeOrigin, 'printed');

  const overdueEv = resolveArtCalendarEvent({
    fileName: 'CORONEL.tif',
    status: 'ready',
    queueDate: '2026-12-04',
    detectedAt: '2026-12-04T14:54:00.000Z',
    totalSqm: 18.8,
  }, { timeAxis: 'smart', todayKey });
  assert.equal(overdueEv.isOverduePinned, true);
  assert.equal(overdueEv.pinnedDateKey, todayKey);

  // 4. Overlap cluster packing (2 overlapping events -> totalCols 2; 1 separate event -> totalCols 1)
  const packed = layoutOverlappingEvents([
    { id: 'a', startMin: 540, endMin: 600, durationMin: 60 },
    { id: 'b', startMin: 570, endMin: 630, durationMin: 60 },
    { id: 'c', startMin: 720, endMin: 760, durationMin: 40 },
  ]);
  assert.equal(packed.length, 3);
  assert.equal(packed[0].totalCols, 2);
  assert.equal(packed[1].totalCols, 2);
  assert.notEqual(packed[0].col, packed[1].col);
  assert.equal(packed[2].totalCols, 1);

  // 5. Kanban columns by status + manual drop override + material grouping
  const sampleItems = [
    { id: '1', fileName: 'urg.tif', status: 'pending', isUrgent: true, materialCode: 'EC', totalSqm: 5, advisorName: 'Vicky' },
    { id: '2', fileName: 'live.tif', status: 'ready', materialCode: 'VN', totalSqm: 3, livePrint: { progressPercent: 50 }, advisorName: 'Karla' },
    { id: '3', fileName: 'done.tif', status: 'printed', materialCode: 'EC', totalSqm: 8, advisorName: 'Vicky' },
  ];
  const colsStatus = buildKanbanColumns(sampleItems, { groupBy: 'status', localOverrides: { '1': 'printing' } });
  assert.equal(colsStatus.length, 4);
  const printingCol = colsStatus.find((c) => c.key === 'printing');
  assert.equal(printingCol.summary.count, 2);
  assert.equal(printingCol.summary.sqm, 8);

  const colsMat = buildKanbanColumns(sampleItems, { groupBy: 'material' });
  assert.equal(colsMat[0].title, 'EC');
  assert.equal(colsMat[0].summary.sqm, 13);

  // 6. Wiring checks in HTML, app.js & styles.css
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  assert.match(htmlSrc, /data-art-view="calendar"/);
  assert.match(htmlSrc, /data-art-view="kanban"/);
  assert.match(htmlSrc, /art-calendar-kanban\.js/);
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(appSrc, /renderArtCalendarView/);
  assert.match(appSrc, /renderArtKanbanView/);
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  assert.match(cssSrc, /\.art-cal-grid-wrap/);
  assert.match(cssSrc, /\.art-kanban-board/);
});

test('v2.42.0 Producción Inteligente, Calendario Mensual/DragDrop, Kanban Cloud Sync, Video Wall y Costos', () => {
  const {
    computeRollNestingPlan,
    detectPotentialDuplicates,
    computeJobProductionCost,
    buildWhatsAppReadyUrl,
  } = require('../src/production-intelligence.js');
  const {
    buildMonthDates,
    shiftMonthDateKey,
    resolveArtCalendarEvent,
    buildKanbanColumns,
  } = require('../src/renderer/art-calendar-kanban.js');

  // 1. Roll & Nesting calculator (efficiency, linear meters, oversized piece detection)
  const plans = computeRollNestingPlan([
    { id: 'a1', materialCode: 'VN', widthCm: 100, heightCm: 100, copies: 2, status: 'pending', jobTitle: 'Sticker A' },
    { id: 'a2', materialCode: 'VN', widthCm: 190, heightCm: 200, copies: 1, status: 'pending', jobTitle: 'Gigante' },
    { id: 'a3', materialCode: 'VN', widthCm: 100, heightCm: 100, copies: 1, status: 'printed', jobTitle: 'Ya impreso' },
  ], { rollWidthsByMaterial: { VN: 152 } });
  assert.equal(plans.length, 1);
  assert.equal(plans[0].rollWidthCm, 152);
  assert.equal(plans[0].oversizedItems.length, 1);
  assert.equal(plans[0].oversizedItems[0].jobTitle, 'Gigante');
  assert.ok(plans[0].linearMeters > 0);
  assert.ok(plans[0].efficiencyPct > 0 && plans[0].efficiencyPct <= 100);

  // 2. 48h Duplicate Detector
  const nowIso = new Date().toISOString();
  const prevIso = new Date(Date.now() - 6 * 3600_000).toISOString();
  const dupRes = detectPotentialDuplicates([
    { id: 'd1', jobTitle: 'Promocion Navidad Dusal', materialCode: 'EC', widthCm: 400, heightCm: 250, status: 'printed', printedAt: prevIso },
    { id: 'd2', jobTitle: 'Promocion Navidad Dusal', materialCode: 'EC', widthCm: 400, heightCm: 250, status: 'pending', detectedAt: nowIso },
    { id: 'd3', jobTitle: 'Banner Distinto', materialCode: 'VN', widthCm: 100, heightCm: 100, status: 'pending', detectedAt: nowIso },
  ]);
  assert.equal(dupRes.alerts.length, 1);
  assert.ok(dupRes.byItemKey.d2);
  assert.equal(dupRes.byItemKey.d2.previousWasPrinted, true);
  assert.equal(dupRes.byItemKey.d3, undefined);

  // 3. Production cost stays $0 neutral until configured, and computes margin when configured
  const unconfiguredCost = computeJobProductionCost(
    { materialCode: 'EC', totalSqm: 4, saleTotal: 40, tiffMeta: { inkEstimate: { channelsMl: { c: 10, m: 10, y: 10, k: 10 } } } },
    { stockMap: { EC: { unitCost: 0 }, INK_C: { unitCost: 0 } }, machineHourlyCost: 0 }
  );
  assert.equal(unconfiguredCost.hasConfiguredCosts, false);
  assert.equal(unconfiguredCost.totalCost, 0);
  assert.equal(unconfiguredCost.marginUsd, null);

  const configuredCost = computeJobProductionCost(
    {
      materialCode: 'EC',
      totalSqm: 4,
      saleTotal: 50,
      actualPrintDuration: { elapsedSeconds: 1800 },
      tiffMeta: { inkEstimate: { channelsMl: { c: 10, m: 5, y: 5, k: 2 } } },
    },
    {
      stockMap: {
        EC: { unitCost: 3.5 },
        INK_C: { unitCost: 0.1 },
        INK_M: { unitCost: 0.1 },
        INK_Y: { unitCost: 0.1 },
        INK_K: { unitCost: 0.1 },
      },
      machineHourlyCost: 8,
    }
  );
  assert.equal(configuredCost.hasConfiguredCosts, true);
  assert.equal(configuredCost.materialCost, 14);
  assert.equal(configuredCost.inkCost, 2.2);
  assert.equal(configuredCost.machineCost, 4);
  assert.equal(configuredCost.totalCost, 20.2);
  assert.equal(configuredCost.marginUsd, 29.8);

  // 4. WhatsApp 1-click ready URL normalization
  const waOk = buildWhatsAppReadyUrl({ jobTitle: 'Lona Dusal', customerPhone: '0991234567', orderCode: '1042' });
  assert.equal(waOk.hasPhone, true);
  assert.ok(waOk.waUrl.startsWith('https://wa.me/593991234567?text='));
  const waNoPhone = buildWhatsAppReadyUrl({ jobTitle: 'Vinil Sin Tel' });
  assert.equal(waNoPhone.hasPhone, false);
  assert.ok(waNoPhone.message.includes('Vinil Sin Tel'));

  // 5. Month Calendar + scheduledStartAt priority + Cloud Kanban column
  const monthCells = buildMonthDates('2026-12-17');
  assert.ok(monthCells.length === 35 || monthCells.length === 42);
  assert.equal(shiftMonthDateKey('2026-12-17', 1), '2027-01-17');
  const schedLocal = new Date(2026, 11, 20, 14, 0, 0);
  const schedEv = resolveArtCalendarEvent({
    id: 's1',
    status: 'pending',
    queueDate: '2026-12-17',
    detectedAt: '2026-12-17T08:00:00.000Z',
    scheduledStartAt: schedLocal.toISOString(),
  }, { timeAxis: 'smart', todayKey: '2026-12-17' });
  assert.equal(schedEv.dateKey, '2026-12-20');
  assert.equal(schedEv.startMin, 14 * 60);
  assert.equal(schedEv.timeOrigin, 'scheduled');

  const kbCloud = buildKanbanColumns([
    { id: 'k1', status: 'pending', kanbanColumn: 'urgent', totalSqm: 2 },
  ], { groupBy: 'status' });
  assert.equal(kbCloud.find((c) => c.key === 'urgent').summary.count, 1);

  // 6. IPC & UI Wiring checks
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'src', 'preload.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');

  for (const ch of [
    'bridge:update-art-queue-schedule',
    'bridge:get-consumables-stock',
    'bridge:upsert-consumable-stock',
    'bridge:trigger-fleet-mass-update',
  ]) {
    assert.ok(mainSrc.includes(ch), `main.js debe registrar ${ch}`);
    assert.ok(preloadSrc.includes(ch), `preload.js debe invocar ${ch}`);
  }
  assert.match(htmlSrc, /production-intelligence\.js/);
  assert.match(htmlSrc, /id="artProductionOpsCard"/);
  assert.match(htmlSrc, /id="fleetVideoWallCard"/);
  assert.match(htmlSrc, /id="fleetMassUpdateBtn"/);
  assert.match(appSrc, /captureVideoWallBatch/);
  assert.match(cssSrc, /\.art-cal-month-grid/);
  assert.match(cssSrc, /\.fleet-videowall-grid/);
});
