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
  constantTimeTokenEquals,
} = require('../src/remote-file-gateway');
const {
  normalizeDriveLetter,
  findAvailableDriveLetter,
  formatRcloneError,
  buildRcloneMountArgs,
} = require('../src/rclone-mount');
const {
  buildNativeWebDavMountScript,
  mountNativeWebDavDrive,
  findExistingMappingForShare,
} = require('../src/network-drives');
const { executeRemoteScript } = require('../src/remote-script-runner');
const {
  listRemotePlaybooks,
  resolveRemotePlaybook,
} = require('../src/remote-playbooks');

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
  assert.match(netDrivesSrc, /Win32_LogicalDisk/);
  assert.match(mainSrc, /remotePlaybooks:\s*listRemotePlaybooks\(\)/);
  assert.match(mainSrc, /script_body/);
  assert.match(mainSrc, /gateway_enabled,gateway_host,gateway_port,gateway_token/);
  assert.match(mainSrc, /r\?\.reachable \|\| r\?\.open/);
  assert.match(mainSrc, /Preserve active WebDAV \/ Anti-SMB mounts/);
  assert.match(appSrc, /remoteHistoryFilterSelected/);
  assert.match(appSrc, /Diagnóstico 360°/);
});
