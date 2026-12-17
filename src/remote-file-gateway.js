'use strict';

const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { URL } = require('node:url');
const {
  resolveExplorerPath,
  sanitizeEntryName,
  normalizeRelPath,
  listDirectory,
  getExplorerThumbnail,
  createFolder,
  renameEntry,
  moveEntries,
  copyEntries,
  deleteEntries,
} = require('./art-explorer');
const {
  isProtectedSystemPath,
  sanitizePcEntryName,
  listPcDrivesAndQuickPaths,
  listPcDirectory,
  getPcFilePreview,
  createPcFolder,
  renamePcEntry,
  copyPcEntries,
  movePcEntries,
  deletePcEntries,
} = require('./remote-pc-explorer');

const DEFAULT_GATEWAY_PORT = 17946;
const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;
const REMOTE_SESSION_IDLE_TTL_MS = 15 * 60 * 1000;

function normalizeClientIp(rawIp) {
  let s = String(rawIp || '').trim();
  if (!s) return '';
  if (s.startsWith('::ffff:')) s = s.slice(7);
  const zoneIdx = s.indexOf('%');
  if (zoneIdx !== -1) s = s.slice(0, zoneIdx);
  return s;
}

function isLoopbackIp(ip) {
  const clean = normalizeClientIp(ip).toLowerCase();
  return clean === '127.0.0.1' || clean === '::1' || clean === 'localhost';
}

function isAllowedGatewayClientIp(remoteAddress, { allowLan = true } = {}) {
  const ip = normalizeClientIp(remoteAddress);
  if (!ip) return false;
  if (isLoopbackIp(ip)) return true;

  const parts = ip.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) {
    return false;
  }
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => n < 0 || n > 255)) return false;

  const [a, b] = nums;
  // Tailscale CGNAT: 100.64.0.0/10
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (allowLan) {
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function createByteLimitTransform(maxBytes = MAX_UPLOAD_BYTES) {
  let received = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      if (received > maxBytes) {
        callback(Object.assign(new Error('Archivo excede el límite máximo permitido.'), { statusCode: 413 }));
        return;
      }
      callback(null, chunk);
    },
  });
}

function pipeFileToResponse(filePath, res, streamOpts = undefined) {
  const stream = fs.createReadStream(filePath, streamOpts);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(404);
    }
    res.destroy();
  });
  res.on('close', () => {
    if (!stream.destroyed) stream.destroy();
  });
  stream.pipe(res);
}

function constantTimeTokenEquals(expectedToken, providedToken) {
  const exp = String(expectedToken || '');
  const prov = String(providedToken || '');
  if (!exp || !prov) return false;
  const h1 = crypto.createHash('sha256').update(exp, 'utf8').digest();
  const h2 = crypto.createHash('sha256').update(prov, 'utf8').digest();
  return crypto.timingSafeEqual(h1, h2);
}

function extractAuthToken(req) {
  const authHeader = String(req?.headers?.authorization || '').trim();
  if (!authHeader) return '';
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  if (/^Basic\s+/i.test(authHeader)) {
    try {
      const decoded = Buffer.from(authHeader.replace(/^Basic\s+/i, '').trim(), 'base64').toString('utf8');
      const idx = decoded.indexOf(':');
      return idx >= 0 ? decoded.slice(idx + 1) : decoded;
    } catch {
      return '';
    }
  }
  return '';
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function encodeWebDavHref(relPath, isDir, mountPrefix = '/webdav') {
  const cleanPrefix = String(mountPrefix || '/webdav').replace(/\/+$/g, '') || '/webdav';
  const norm = normalizeRelPath(relPath);
  if (!norm) return `${cleanPrefix}/`;
  const encoded = norm.split('/').map((seg) => encodeURIComponent(seg)).join('/');
  return isDir ? `${cleanPrefix}/${encoded}/` : `${cleanPrefix}/${encoded}`;
}

function decodeWebDavPathname(pathname, mountPrefix = '/webdav') {
  const cleanPrefix = String(mountPrefix || '/webdav').replace(/\/+$/g, '') || '/webdav';
  const cleanPath = String(pathname || '/');
  if (cleanPath === cleanPrefix || cleanPath === `${cleanPrefix}/`) return '';
  if (!cleanPath.startsWith(`${cleanPrefix}/`)) return null;
  const rawRel = cleanPath.slice(cleanPrefix.length + 1).replace(/\/+$/g, '');
  if (!rawRel) return '';
  try {
    return rawRel
      .split('/')
      .filter(Boolean)
      .map((seg) => decodeURIComponent(seg))
      .join('/');
  } catch {
    return null;
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload || {});
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_JSON_BODY_BYTES) {
        reject(new Error('Payload JSON demasiado grande.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

function buildPropResponseXml(href, name, stat) {
  const isDir = stat.isDirectory();
  const lastMod = new Date(stat.mtimeMs || Date.now()).toUTCString();
  const resType = isDir ? '<D:resourcetype><D:collection/></D:resourcetype>' : '<D:resourcetype/>';
  const lengthTag = isDir ? '' : `<D:getcontentlength>${Number(stat.size || 0)}</D:getcontentlength>`;
  const contentTypeTag = isDir ? '' : '<D:getcontenttype>application/octet-stream</D:getcontenttype>';
  return [
    '<D:response>',
    `  <D:href>${escapeXml(href)}</D:href>`,
    '  <D:propstat>',
    '    <D:prop>',
    `      <D:displayname>${escapeXml(name)}</D:displayname>`,
    `      ${resType}`,
    `      <D:getlastmodified>${escapeXml(lastMod)}</D:getlastmodified>`,
    lengthTag ? `      ${lengthTag}` : '',
    contentTypeTag ? `      ${contentTypeTag}` : '',
    '    </D:prop>',
    '    <D:status>HTTP/1.1 200 OK</D:status>',
    '  </D:propstat>',
    '</D:response>',
  ].filter(Boolean).join('\n');
}

/**
 * Unified HTTP REST + RFC 4918 WebDAV gateway over Tailscale/LAN
 * for environments where Windows SMB (port 445) fails across subnets.
 */
function createRemoteFileGateway({
  getBaseDir,
  getExtraShares = () => [],
  getCacheRootDir = () => '',
  getToken,
  isPcExplorerAllowed = () => false,
  captureScreen = null,
  onPcExplorerAudit = () => {},
  onRemoteSessionChange = () => {},
  allowLanClients = true,
  port = DEFAULT_GATEWAY_PORT,
  host = '0.0.0.0',
  appendLog = () => {},
} = {}) {
  let server = null;
  let boundPort = Number(port) || DEFAULT_GATEWAY_PORT;
  let activeRemoteSession = null;
  let remoteSessionIdleTimer = null;

  function clearRemoteSessionTimer() {
    if (remoteSessionIdleTimer) {
      clearTimeout(remoteSessionIdleTimer);
      remoteSessionIdleTimer = null;
    }
  }

  function getActiveRemoteSession() {
    if (!activeRemoteSession) return null;
    if (Date.now() > activeRemoteSession.expiresAtMs) {
      activeRemoteSession = null;
      clearRemoteSessionTimer();
      return null;
    }
    return { ...activeRemoteSession };
  }

  function touchRemoteSession(peerIp) {
    const cleanIp = normalizeClientIp(peerIp);
    if (!cleanIp || isLoopbackIp(cleanIp)) return;
    const now = Date.now();
    const isNew = !activeRemoteSession || activeRemoteSession.peerIp !== cleanIp || now > activeRemoteSession.expiresAtMs;
    const prevOps = isNew ? 0 : Number(activeRemoteSession?.operationCount || 0);
    activeRemoteSession = {
      peerIp: cleanIp,
      startedAt: isNew ? new Date(now).toISOString() : activeRemoteSession.startedAt,
      lastActivityAt: new Date(now).toISOString(),
      expiresAt: new Date(now + REMOTE_SESSION_IDLE_TTL_MS).toISOString(),
      expiresAtMs: now + REMOTE_SESSION_IDLE_TTL_MS,
      operationCount: prevOps + 1,
    };
    clearRemoteSessionTimer();
    remoteSessionIdleTimer = setTimeout(() => {
      if (activeRemoteSession && Date.now() >= activeRemoteSession.expiresAtMs) {
        activeRemoteSession = null;
        try { onRemoteSessionChange(null); } catch {}
      }
    }, REMOTE_SESSION_IDLE_TTL_MS + 50);
    if (typeof remoteSessionIdleTimer.unref === 'function') remoteSessionIdleTimer.unref();
    try {
      onRemoteSessionChange({ ...activeRemoteSession });
    } catch {
      // Ignore listener errors
    }
  }

  function disconnectRemoteSession() {
    clearRemoteSessionTimer();
    const had = Boolean(activeRemoteSession);
    activeRemoteSession = null;
    try {
      onRemoteSessionChange(null);
    } catch {
      // Ignore listener errors
    }
    return { ok: true, disconnected: had };
  }

  async function handleWebDav(req, res, urlObj, baseDir, mountPrefix = '/webdav', rootDisplayName = 'New Artes Finales') {
    const method = String(req.method || 'GET').toUpperCase();
    if (method === 'OPTIONS') {
      res.writeHead(200, {
        DAV: '1, 2',
        'MS-Author-Via': 'DAV',
        Allow: 'OPTIONS, GET, HEAD, PUT, DELETE, MKCOL, PROPFIND, MOVE, COPY',
        'Content-Length': '0',
      });
      res.end();
      return;
    }

    const relPath = decodeWebDavPathname(urlObj.pathname, mountPrefix);
    if (relPath === null) {
      res.writeHead(400);
      res.end('Invalid WebDAV path');
      return;
    }
    const resolved = resolveExplorerPath(baseDir, relPath);
    if (!resolved.ok) {
      res.writeHead(403);
      res.end(resolved.message);
      return;
    }

    if (method === 'PROPFIND') {
      let stat;
      try {
        stat = await fs.promises.stat(resolved.targetPath);
      } catch {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const depthRaw = String(req.headers.depth ?? '1').trim().toLowerCase();
      const depth = depthRaw === '0' ? 0 : 1;
      const responses = [];
      const selfName = resolved.isRoot ? rootDisplayName : path.basename(resolved.targetPath);
      responses.push(buildPropResponseXml(encodeWebDavHref(resolved.relPath, stat.isDirectory(), mountPrefix), selfName, stat));

      if (stat.isDirectory() && depth > 0) {
        const entries = await fs.promises.readdir(resolved.targetPath, { withFileTypes: true }).catch(() => []);
        for (const entry of entries) {
          if (!entry.name || entry.name.startsWith('.')) continue;
          const lower = entry.name.toLowerCase();
          if (lower === 'thumbs.db' || lower === 'desktop.ini') continue;
          const childFull = path.join(resolved.targetPath, entry.name);
          try {
            const cStat = await fs.promises.stat(childFull);
            if (!cStat.isDirectory() && !cStat.isFile()) continue;
            const childRel = resolved.relPath ? `${resolved.relPath}/${entry.name}` : entry.name;
            responses.push(buildPropResponseXml(encodeWebDavHref(childRel, cStat.isDirectory(), mountPrefix), entry.name, cStat));
          } catch {
            // Skip locked entry
          }
        }
      }

      const xml = `<?xml version="1.0" encoding="utf-8"?>\n<D:multistatus xmlns:D="DAV:">\n${responses.join('\n')}\n</D:multistatus>`;
      res.writeHead(207, {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Length': Buffer.byteLength(xml),
      });
      res.end(xml);
      return;
    }

    if (method === 'GET' || method === 'HEAD') {
      let stat;
      try {
        stat = await fs.promises.stat(resolved.targetPath);
      } catch {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      if (!stat.isFile()) {
        res.writeHead(405);
        res.end('Cannot GET directory');
        return;
      }
      const total = Number(stat.size || 0);
      const rangeHeader = String(req.headers.range || '').trim();
      if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader) && total > 0) {
        const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/i, '').split('-');
        let start = rawStart ? Number.parseInt(rawStart, 10) : 0;
        let end = rawEnd ? Number.parseInt(rawEnd, 10) : total - 1;
        if (Number.isNaN(start)) start = 0;
        if (Number.isNaN(end) || end >= total) end = total - 1;
        if (start < 0 || start > end || start >= total) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        const chunkLen = end - start + 1;
        res.writeHead(206, {
          'Content-Type': 'application/octet-stream',
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': chunkLen,
          'Last-Modified': new Date(stat.mtimeMs).toUTCString(),
        });
        if (method === 'HEAD') {
          res.end();
          return;
        }
        pipeFileToResponse(resolved.targetPath, res, { start, end });
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Content-Length': total,
        'Last-Modified': new Date(stat.mtimeMs).toUTCString(),
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      pipeFileToResponse(resolved.targetPath, res);
      return;
    }

    if (method === 'PUT') {
      if (resolved.isRoot) {
        res.writeHead(403);
        res.end('Cannot write root');
        return;
      }
      const existed = fs.existsSync(resolved.targetPath);
      await fs.promises.mkdir(path.dirname(resolved.targetPath), { recursive: true });
      const tmpPath = `${resolved.targetPath}.vc-part-${Date.now()}`;
      try {
        await pipeline(req, fs.createWriteStream(tmpPath));
        await fs.promises.rename(tmpPath, resolved.targetPath);
        res.writeHead(existed ? 204 : 201);
        res.end();
      } catch (err) {
        await fs.promises.unlink(tmpPath).catch(() => {});
        res.writeHead(500);
        res.end(err?.message || 'Write failed');
      }
      return;
    }

    if (method === 'MKCOL') {
      if (resolved.isRoot || fs.existsSync(resolved.targetPath)) {
        res.writeHead(405);
        res.end('Already exists');
        return;
      }
      try {
        await fs.promises.mkdir(resolved.targetPath, { recursive: false });
        res.writeHead(201);
        res.end();
      } catch (err) {
        res.writeHead(409);
        res.end(err?.message || 'MKCOL failed');
      }
      return;
    }

    if (method === 'DELETE') {
      if (resolved.isRoot) {
        res.writeHead(403);
        res.end('Cannot delete root');
        return;
      }
      const delRes = await deleteEntries({
        baseDir,
        relPaths: [resolved.relPath],
        trashFn: null,
        cacheRootDir: getCacheRootDir(),
      });
      if (!delRes.ok || !delRes.deleted?.length) {
        res.writeHead(404);
        res.end(delRes.message || 'Delete failed');
        return;
      }
      res.writeHead(204);
      res.end();
      return;
    }

    if (method === 'MOVE' || method === 'COPY') {
      if (resolved.isRoot) {
        res.writeHead(403);
        res.end('Cannot move/copy root');
        return;
      }
      const rawDest = String(req.headers.destination || '').trim();
      if (!rawDest) {
        res.writeHead(400);
        res.end('Missing Destination');
        return;
      }
      let destPathName = '';
      try {
        destPathName = rawDest.startsWith('/') ? rawDest : new URL(rawDest).pathname;
      } catch {
        res.writeHead(400);
        res.end('Invalid Destination');
        return;
      }
      const destRel = decodeWebDavPathname(destPathName, mountPrefix);
      if (!destRel) {
        res.writeHead(403);
        res.end('Invalid Destination path');
        return;
      }
      const destResolved = resolveExplorerPath(baseDir, destRel);
      if (!destResolved.ok || destResolved.isRoot) {
        res.writeHead(403);
        res.end('Forbidden Destination');
        return;
      }
      const overwrite = String(req.headers.overwrite || 'T').toUpperCase() !== 'F';
      const existed = fs.existsSync(destResolved.targetPath);
      if (existed && !overwrite) {
        res.writeHead(412);
        res.end('Precondition Failed');
        return;
      }
      try {
        await fs.promises.mkdir(path.dirname(destResolved.targetPath), { recursive: true });
        if (method === 'MOVE') {
          if (existed) {
            await fs.promises.rm(destResolved.targetPath, { recursive: true, force: true });
          }
          await fs.promises.rename(resolved.targetPath, destResolved.targetPath);
        } else {
          const destParentRel = destResolved.relPath.includes('/')
            ? destResolved.relPath.slice(0, destResolved.relPath.lastIndexOf('/'))
            : '';
          const cp = await copyEntries({
            baseDir,
            sourceRelPaths: [resolved.relPath],
            destDirRelPath: destParentRel,
            conflictPolicy: 'rename',
          });
          if (!cp.ok || !cp.copied?.length) {
            res.writeHead(500);
            res.end(cp.message || 'Copy failed');
            return;
          }
          const createdName = cp.copied[0].fileName;
          const desiredName = path.basename(destResolved.targetPath);
          if (createdName !== desiredName) {
            const createdPath = path.join(path.dirname(destResolved.targetPath), createdName);
            if (existed) {
              await fs.promises.rm(destResolved.targetPath, { recursive: true, force: true });
            }
            await fs.promises.rename(createdPath, destResolved.targetPath);
          }
        }
        res.writeHead(existed ? 204 : 201);
        res.end();
      } catch (err) {
        res.writeHead(500);
        res.end(err?.message || 'Operation failed');
      }
      return;
    }

    res.writeHead(405);
    res.end('Method Not Allowed');
  }

  async function handleRequest(req, res) {
    try {
      const remoteAddr = req.socket?.remoteAddress || '';
      if (!isAllowedGatewayClientIp(remoteAddr, { allowLan: Boolean(allowLanClients) })) {
        sendJson(res, 403, { ok: false, message: 'IP de origen no autorizada para el Gateway.' });
        return;
      }
      const expectedToken = String(getToken?.() || '').trim();
      const providedToken = extractAuthToken(req);
      if (!expectedToken || !constantTimeTokenEquals(expectedToken, providedToken)) {
        res.writeHead(401, {
          'WWW-Authenticate': 'Basic realm="Visual Corp File Gateway"',
          'Content-Type': 'application/json; charset=utf-8',
        });
        res.end(JSON.stringify({ ok: false, message: 'No autorizado.' }));
        return;
      }

      const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
      const pathname = urlObj.pathname;
      const baseDir = String(getBaseDir?.() || '').trim();
      const extras = Array.isArray(getExtraShares?.()) ? getExtraShares() : [];

      if (pathname === '/api/health' && req.method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          service: 'vc-file-gateway',
          hasBaseDir: Boolean(baseDir && fs.existsSync(baseDir)),
          pcExplorerAllowed: Boolean(isPcExplorerAllowed?.()),
          extraShares: extras.map((s) => ({ slug: s.slug, shareName: s.shareName })),
        });
        return;
      }

      if (pathname === '/api/pc-fs/screenshot' && req.method === 'GET') {
        touchRemoteSession(remoteAddr);
        onPcExplorerAudit('screenshot', urlObj.searchParams.get('mode') || 'desktop');
        if (typeof captureScreen !== 'function') {
          sendJson(res, 503, { ok: false, message: 'Captura remota no disponible en esta estación.' });
          return;
        }
        const rawMode = String(urlObj.searchParams.get('mode') || 'desktop').trim().toLowerCase();
        const mode = rawMode === 'window' ? 'window' : 'desktop';
        const maxWidth = Math.max(480, Math.min(1920, Number(urlObj.searchParams.get('maxWidth')) || 1280));
        const quality = Math.max(40, Math.min(90, Number(urlObj.searchParams.get('quality')) || 72));
        try {
          const shot = await captureScreen({ mode, maxWidth, quality });
          if (!shot?.ok || !shot?.dataUrl) {
            sendJson(res, 500, { ok: false, message: shot?.message || 'No se pudo capturar la pantalla.' });
            return;
          }
          sendJson(res, 200, {
            ok: true,
            dataUrl: shot.dataUrl,
            width: Number(shot.width) || 0,
            height: Number(shot.height) || 0,
            capturedAt: shot.capturedAt || new Date().toISOString(),
            source: shot.source || mode,
          });
        } catch (err) {
          sendJson(res, 500, { ok: false, message: err?.message || 'Error capturando pantalla local.' });
        }
        return;
      }

      if (pathname.startsWith('/api/pc-fs/')) {
        if (!isPcExplorerAllowed?.()) {
          sendJson(res, 403, {
            ok: false,
            message: 'Esta PC no tiene habilitado el permiso de Explorador Remoto de Archivos (Ajustes → Permisos Remotos).',
          });
          return;
        }
        touchRemoteSession(remoteAddr);

        if (pathname === '/api/pc-fs/drives' && req.method === 'GET') {
          onPcExplorerAudit('drives', '');
          sendJson(res, 200, await listPcDrivesAndQuickPaths({ artQueueDirPath: baseDir }));
          return;
        }
        if (pathname === '/api/pc-fs/list' && req.method === 'GET') {
          const dirPath = urlObj.searchParams.get('dirPath') || '';
          onPcExplorerAudit('list', dirPath);
          const result = await listPcDirectory({
            dirPath,
            search: urlObj.searchParams.get('search') || '',
            typeFilter: urlObj.searchParams.get('typeFilter') || 'all',
            sortBy: urlObj.searchParams.get('sortBy') || 'name',
            sortDir: urlObj.searchParams.get('sortDir') || 'asc',
            groupBy: urlObj.searchParams.get('groupBy') || 'none',
          });
          sendJson(res, result.ok ? 200 : 400, result);
          return;
        }
        if (pathname === '/api/pc-fs/preview' && req.method === 'GET') {
          const filePath = urlObj.searchParams.get('filePath') || '';
          onPcExplorerAudit('preview', filePath);
          const result = await getPcFilePreview({
            filePath,
            maxWidth: Number(urlObj.searchParams.get('maxWidth')) || 480,
          });
          sendJson(res, result.ok ? 200 : 400, result);
          return;
        }
        if (pathname === '/api/pc-fs/download' && req.method === 'GET') {
          const filePath = urlObj.searchParams.get('filePath') || '';
          if (!filePath) {
            sendJson(res, 400, { ok: false, message: 'Ruta requerida.' });
            return;
          }
          const resolved = path.resolve(filePath);
          if (isProtectedSystemPath(resolved)) {
            sendJson(res, 403, { ok: false, message: 'Ruta protegida del sistema o credenciales.' });
            return;
          }
          const st = await fs.promises.stat(resolved).catch(() => null);
          if (!st || !st.isFile()) {
            sendJson(res, 404, { ok: false, message: 'Archivo no encontrado.' });
            return;
          }
          onPcExplorerAudit('download', resolved);
          const fileName = path.basename(resolved);
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Length': Number(st.size || 0),
            'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
          });
          pipeFileToResponse(resolved, res);
          return;
        }
        if (pathname === '/api/pc-fs/upload' && (req.method === 'PUT' || req.method === 'POST')) {
          const destDir = String(urlObj.searchParams.get('destDir') || '').trim();
          const rawFileName = urlObj.searchParams.get('fileName') || '';
          const cleanName = sanitizePcEntryName(rawFileName);
          const isInbox = destDir === '__INBOX__';
          const resolvedDir = isInbox
            ? path.join(os.homedir(), 'Downloads', 'Visual Corp Recibidos')
            : (destDir ? path.resolve(destDir) : '');
          if (!cleanName.ok || !resolvedDir || isProtectedSystemPath(resolvedDir)) {
            sendJson(res, 400, { ok: false, message: cleanName.message || 'Carpeta destino inválida o protegida.' });
            return;
          }
          if (Number(req.headers['content-length']) > MAX_UPLOAD_BYTES) {
            sendJson(res, 413, { ok: false, message: 'Archivo excede el límite máximo permitido (2 GB).' });
            return;
          }
          if (isInbox) {
            await fs.promises.mkdir(resolvedDir, { recursive: true }).catch(() => {});
          }
          const stDir = await fs.promises.stat(resolvedDir).catch(() => null);
          if (!stDir || !stDir.isDirectory()) {
            sendJson(res, 404, { ok: false, message: 'Carpeta destino no encontrada.' });
            return;
          }
          const outPath = path.join(resolvedDir, cleanName.name);
          const tmpPath = `${outPath}.vc-pcupload-${Date.now()}`;
          try {
            await pipeline(req, createByteLimitTransform(MAX_UPLOAD_BYTES), fs.createWriteStream(tmpPath));
            await fs.promises.rename(tmpPath, outPath);
            const rawMtime = Number(req.headers['x-file-mtime'] || 0);
            if (Number.isFinite(rawMtime) && rawMtime > 0) {
              const dt = new Date(rawMtime);
              await fs.promises.utimes(outPath, dt, dt).catch(() => {});
            }
            const stOut = await fs.promises.stat(outPath);
            onPcExplorerAudit('upload', outPath);
            sendJson(res, 200, { ok: true, destDir: resolvedDir, filePath: outPath, fileName: cleanName.name, sizeBytes: Number(stOut.size || 0) });
          } catch (err) {
            await fs.promises.unlink(tmpPath).catch(() => {});
            sendJson(res, err?.statusCode === 413 ? 413 : 500, { ok: false, message: err?.message || 'Error subiendo archivo.' });
          }
          return;
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          if (pathname === '/api/pc-fs/mkdir') {
            onPcExplorerAudit('mkdir', `${body.parentDir}\\${body.folderName}`);
            const result = await createPcFolder(body);
            sendJson(res, result.ok ? 200 : 400, result);
            return;
          }
          if (pathname === '/api/pc-fs/rename') {
            onPcExplorerAudit('rename', `${body.targetPath} -> ${body.newName}`);
            const result = await renamePcEntry(body);
            sendJson(res, result.ok ? 200 : 400, result);
            return;
          }
          if (pathname === '/api/pc-fs/copy') {
            onPcExplorerAudit('copy', `${(body.sourcePaths || []).length} items -> ${body.destDir}`);
            const result = await copyPcEntries(body);
            sendJson(res, result.ok ? 200 : 400, result);
            return;
          }
          if (pathname === '/api/pc-fs/move') {
            onPcExplorerAudit('move', `${(body.sourcePaths || []).length} items -> ${body.destDir}`);
            const result = await movePcEntries(body);
            sendJson(res, result.ok ? 200 : 400, result);
            return;
          }
          if (pathname === '/api/pc-fs/delete') {
            onPcExplorerAudit('delete', `${(body.targetPaths || []).length} items`);
            const result = await deletePcEntries(body);
            sendJson(res, result.ok ? 200 : 400, result);
            return;
          }
        }
        sendJson(res, 404, { ok: false, message: 'Operación no encontrada en Explorador Remoto de PC.' });
        return;
      }

      if (pathname.startsWith('/webdav-share/')) {
        const rest = pathname.slice('/webdav-share/'.length);
        const slugPart = (rest.split('/')[0] || '').trim().toLowerCase();
        const extra = extras.find((s) => s && String(s.slug || '').toLowerCase() === slugPart);
        if (!extra || !extra.folderPath || !fs.existsSync(extra.folderPath)) {
          res.writeHead(404);
          res.end('Share not found or unavailable');
          return;
        }
        await handleWebDav(
          req,
          res,
          urlObj,
          extra.folderPath,
          `/webdav-share/${extra.slug}`,
          extra.shareName || extra.slug
        );
        return;
      }

      if (!baseDir || !fs.existsSync(baseDir)) {
        sendJson(res, 503, {
          ok: false,
          message: 'La carpeta New Artes Finales no está configurada o disponible en el servidor.',
        });
        return;
      }

      if (pathname === '/webdav' || pathname.startsWith('/webdav/')) {
        await handleWebDav(req, res, urlObj, baseDir, '/webdav', 'New Artes Finales');
        return;
      }

      if (pathname === '/api/explorer/list' && req.method === 'GET') {
        const result = await listDirectory({
          baseDir,
          relPath: urlObj.searchParams.get('relPath') || '',
          search: urlObj.searchParams.get('search') || '',
          sortBy: urlObj.searchParams.get('sortBy') || 'name',
          sortDir: urlObj.searchParams.get('sortDir') || 'asc',
        });
        sendJson(res, result.ok ? 200 : 400, result);
        return;
      }

      if (pathname === '/api/explorer/thumb' && req.method === 'GET') {
        const result = await getExplorerThumbnail({
          baseDir,
          relPath: urlObj.searchParams.get('relPath') || '',
          cacheRootDir: getCacheRootDir(),
          maxWidth: Number(urlObj.searchParams.get('maxWidth')) || 360,
        });
        sendJson(res, result.ok ? 200 : 400, result);
        return;
      }

      if (pathname === '/api/explorer/download' && req.method === 'GET') {
        const relPath = urlObj.searchParams.get('relPath') || '';
        const resolved = resolveExplorerPath(baseDir, relPath);
        if (!resolved.ok || resolved.isRoot) {
          sendJson(res, 403, { ok: false, message: resolved.message || 'Ruta no válida.' });
          return;
        }
        const stat = await fs.promises.stat(resolved.targetPath).catch(() => null);
        if (!stat || !stat.isFile()) {
          sendJson(res, 404, { ok: false, message: 'Archivo no encontrado.' });
          return;
        }
        const fileName = path.basename(resolved.targetPath);
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': Number(stat.size || 0),
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        });
        pipeFileToResponse(resolved.targetPath, res);
        return;
      }

      if (pathname === '/api/explorer/upload' && (req.method === 'PUT' || req.method === 'POST')) {
        const destDirRelPath = urlObj.searchParams.get('destDirRelPath') || '';
        const rawFileName = urlObj.searchParams.get('fileName') || '';
        const cleanName = sanitizeEntryName(rawFileName, { isDir: false });
        if (!cleanName.ok) {
          sendJson(res, 400, cleanName);
          return;
        }
        if (Number(req.headers['content-length']) > MAX_UPLOAD_BYTES) {
          sendJson(res, 413, { ok: false, message: 'Archivo excede el límite máximo permitido (2 GB).' });
          return;
        }
        const dirRes = resolveExplorerPath(baseDir, destDirRelPath);
        if (!dirRes.ok) {
          sendJson(res, 403, dirRes);
          return;
        }
        const relOut = dirRes.relPath ? `${dirRes.relPath}/${cleanName.name}` : cleanName.name;
        const targetRes = resolveExplorerPath(baseDir, relOut);
        if (!targetRes.ok) {
          sendJson(res, 403, targetRes);
          return;
        }
        const tmpPath = `${targetRes.targetPath}.vc-upload-${Date.now()}`;
        try {
          await pipeline(req, createByteLimitTransform(MAX_UPLOAD_BYTES), fs.createWriteStream(tmpPath));
          await fs.promises.rename(tmpPath, targetRes.targetPath);
          const st = await fs.promises.stat(targetRes.targetPath);
          sendJson(res, 200, {
            ok: true,
            relPath: targetRes.relPath,
            fileName: cleanName.name,
            sizeBytes: Number(st.size || 0),
          });
        } catch (err) {
          await fs.promises.unlink(tmpPath).catch(() => {});
          sendJson(res, err?.statusCode === 413 ? 413 : 500, { ok: false, message: err?.message || 'Error subiendo archivo.' });
        }
        return;
      }

      if (req.method === 'POST' && pathname.startsWith('/api/explorer/')) {
        const body = await readJsonBody(req);
        if (pathname === '/api/explorer/mkdir') {
          const result = await createFolder({
            baseDir,
            parentRelPath: body.parentRelPath || '',
            folderName: body.folderName || '',
          });
          sendJson(res, result.ok ? 200 : 400, result);
          return;
        }
        if (pathname === '/api/explorer/rename') {
          const result = await renameEntry({
            baseDir,
            relPath: body.relPath || '',
            newName: body.newName || '',
          });
          sendJson(res, result.ok ? 200 : 400, result);
          return;
        }
        if (pathname === '/api/explorer/move') {
          const result = await moveEntries({
            baseDir,
            sourceRelPaths: body.sourceRelPaths || [],
            destDirRelPath: body.destDirRelPath || '',
            conflictPolicy: body.conflictPolicy || 'rename',
          });
          sendJson(res, result.ok ? 200 : 400, result);
          return;
        }
        if (pathname === '/api/explorer/copy') {
          const result = await copyEntries({
            baseDir,
            sourceRelPaths: body.sourceRelPaths || [],
            destDirRelPath: body.destDirRelPath || '',
            conflictPolicy: body.conflictPolicy || 'rename',
          });
          sendJson(res, result.ok ? 200 : 400, result);
          return;
        }
        if (pathname === '/api/explorer/delete') {
          const result = await deleteEntries({
            baseDir,
            relPaths: body.relPaths || [],
            trashFn: null,
            cacheRootDir: getCacheRootDir(),
          });
          sendJson(res, result.ok ? 200 : 400, result);
          return;
        }
      }

      sendJson(res, 404, { ok: false, message: 'Ruta no encontrada en Gateway.' });
    } catch (err) {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, message: err?.message || 'Error interno en Gateway.' });
      }
    }
  }

  function start(overridePort) {
    if (server) {
      return Promise.resolve({ ok: true, running: true, port: boundPort });
    }
    const targetPort = overridePort !== undefined ? Number(overridePort) : (Number(port) || DEFAULT_GATEWAY_PORT);
    return new Promise((resolve) => {
      const srv = http.createServer((req, res) => {
        void handleRequest(req, res);
      });
      srv.on('error', (err) => {
        if (server === srv) server = null;
        appendLog('warn', `Gateway HTTP/WebDAV no pudo iniciar en puerto ${targetPort}: ${err.message}`);
        resolve({ ok: false, running: false, message: err.message });
      });
      srv.listen(targetPort, host, () => {
        server = srv;
        const addr = srv.address();
        boundPort = typeof addr === 'object' && addr ? addr.port : targetPort;
        appendLog('info', `Gateway Anti-SMB (HTTP + WebDAV) escuchando en ${host}:${boundPort}.`);
        resolve({ ok: true, running: true, port: boundPort });
      });
    });
  }

  function stop() {
    disconnectRemoteSession();
    if (!server) return Promise.resolve({ ok: true, running: false });
    const closing = server;
    server = null;
    return new Promise((resolve) => {
      closing.close(() => resolve({ ok: true, running: false }));
    });
  }

  function getStatus() {
    return {
      running: Boolean(server && server.listening),
      port: boundPort,
      host,
      activeRemoteSession: getActiveRemoteSession(),
    };
  }

  return { start, stop, getStatus, getActiveRemoteSession, disconnectRemoteSession };
}

/**
 * HTTP client for remote Explorer access when SMB cannot reach `New Artes Finales`.
 */
function createRemoteExplorerClient({ baseUrl, token } = {}) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/g, '');
  const cleanToken = String(token || '').trim();

  async function requestJson(method, apiPath, body = null, timeoutMs = 15000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const headers = { Authorization: `Bearer ${cleanToken}` };
      if (body !== null) headers['Content-Type'] = 'application/json';
      const resp = await fetch(`${cleanBase}${apiPath}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const json = await resp.json().catch(() => null);
      if (!json || typeof json !== 'object') {
        return { ok: false, message: `Respuesta HTTP ${resp.status} del Gateway remoto.` };
      }
      return json;
    } catch (err) {
      return {
        ok: false,
        message: err?.name === 'AbortError'
          ? 'Tiempo agotado conectando al Gateway remoto.'
          : `No se pudo conectar al Gateway remoto: ${err?.message || err}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function checkHealth() {
    return requestJson('GET', '/api/health', null, 4000);
  }

  function listDirectory({ relPath = '', search = '', sortBy = 'name', sortDir = 'asc' } = {}) {
    const qs = new URLSearchParams({ relPath, search, sortBy, sortDir });
    return requestJson('GET', `/api/explorer/list?${qs.toString()}`);
  }

  function getThumbnail({ relPath = '', maxWidth = 360 } = {}) {
    const qs = new URLSearchParams({ relPath, maxWidth: String(maxWidth) });
    return requestJson('GET', `/api/explorer/thumb?${qs.toString()}`, null, 20000);
  }

  function createFolder(payload) {
    return requestJson('POST', '/api/explorer/mkdir', payload);
  }

  function renameEntry(payload) {
    return requestJson('POST', '/api/explorer/rename', payload);
  }

  function moveEntries(payload) {
    return requestJson('POST', '/api/explorer/move', payload);
  }

  function copyEntries(payload) {
    return requestJson('POST', '/api/explorer/copy', payload, 120000);
  }

  function deleteEntries(payload) {
    return requestJson('POST', '/api/explorer/delete', payload);
  }

  function downloadToFile(relPath, destLocalPath) {
    const qs = new URLSearchParams({ relPath });
    const targetUrl = new URL(`${cleanBase}/api/explorer/download?${qs.toString()}`);
    const transport = targetUrl.protocol === 'https:' ? https : http;
    return new Promise((resolve) => {
      const req = transport.get(
        targetUrl,
        { headers: { Authorization: `Bearer ${cleanToken}` } },
        (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            resolve({ ok: false, message: `Error HTTP ${res.statusCode} descargando archivo.` });
            return;
          }
          fs.mkdirSync(path.dirname(destLocalPath), { recursive: true });
          const ws = fs.createWriteStream(destLocalPath);
          pipeline(res, ws)
            .then(() => resolve({ ok: true, path: destLocalPath }))
            .catch((err) => {
              fs.unlink(destLocalPath, () => {});
              resolve({ ok: false, message: err?.message || 'Error guardando descarga.' });
            });
        }
      );
      req.on('error', (err) => {
        resolve({ ok: false, message: err?.message || 'Error de red descargando.' });
      });
    });
  }

  function uploadFromFile(localFilePath, destDirRelPath = '', fileName = '') {
    const finalName = fileName || path.basename(localFilePath);
    const qs = new URLSearchParams({ destDirRelPath, fileName: finalName });
    const targetUrl = new URL(`${cleanBase}/api/explorer/upload?${qs.toString()}`);
    const transport = targetUrl.protocol === 'https:' ? https : http;
    const stat = fs.statSync(localFilePath);
    return new Promise((resolve) => {
      const req = transport.request(
        targetUrl,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${cleanToken}`,
            'Content-Length': String(stat.size || 0),
          },
        },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            try {
              const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
              resolve(parsed);
            } catch {
              resolve({ ok: res.statusCode === 200, message: `HTTP ${res.statusCode}` });
            }
          });
        }
      );
      req.on('error', (err) => {
        resolve({ ok: false, message: err?.message || 'Error subiendo archivo.' });
      });
      const rs = fs.createReadStream(localFilePath);
      rs.on('error', (err) => {
        req.destroy();
        resolve({ ok: false, message: err?.message || 'Error leyendo archivo local.' });
      });
      rs.pipe(req);
    });
  }

  return {
    checkHealth,
    listDirectory,
    getThumbnail,
    createFolder,
    renameEntry,
    moveEntries,
    copyEntries,
    deleteEntries,
    downloadToFile,
    uploadFromFile,
  };
}

function createRemotePcExplorerClient({ baseUrl, token } = {}) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/g, '');
  const cleanToken = String(token || '').trim();

  async function requestJson(method, apiPath, body = null, timeoutMs = 15000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const headers = { Authorization: `Bearer ${cleanToken}` };
      if (body !== null) headers['Content-Type'] = 'application/json';
      const resp = await fetch(`${cleanBase}${apiPath}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const json = await resp.json().catch(() => null);
      if (!json || typeof json !== 'object') {
        return { ok: false, message: `Respuesta HTTP ${resp.status} de la PC remota.` };
      }
      return json;
    } catch (err) {
      return {
        ok: false,
        message: err?.name === 'AbortError'
          ? 'Tiempo agotado conectando con la PC remota.'
          : `No se pudo conectar con la PC remota: ${err?.message || err}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function listDrives() {
    return requestJson('GET', '/api/pc-fs/drives', null, 8000);
  }

  function listDirectory({ dirPath = '', search = '', typeFilter = 'all', sortBy = 'name', sortDir = 'asc', groupBy = 'none' } = {}) {
    const qs = new URLSearchParams({ dirPath, search, typeFilter, sortBy, sortDir, groupBy });
    return requestJson('GET', `/api/pc-fs/list?${qs.toString()}`, null, 15000);
  }

  function getPreview({ filePath = '', maxWidth = 480 } = {}) {
    const qs = new URLSearchParams({ filePath, maxWidth: String(maxWidth) });
    return requestJson('GET', `/api/pc-fs/preview?${qs.toString()}`, null, 20000);
  }

  function captureScreenshot({ mode = 'desktop', maxWidth = 1280, quality = 72 } = {}) {
    const cleanMode = mode === 'window' ? 'window' : 'desktop';
    const qs = new URLSearchParams({
      mode: cleanMode,
      maxWidth: String(Math.max(480, Math.min(1920, Number(maxWidth) || 1280))),
      quality: String(Math.max(40, Math.min(90, Number(quality) || 72))),
    });
    return requestJson('GET', `/api/pc-fs/screenshot?${qs.toString()}`, null, 12000);
  }

  function createFolder(payload) {
    return requestJson('POST', '/api/pc-fs/mkdir', payload);
  }

  function renameEntry(payload) {
    return requestJson('POST', '/api/pc-fs/rename', payload);
  }

  function copyEntries(payload) {
    return requestJson('POST', '/api/pc-fs/copy', payload, 120000);
  }

  function moveEntries(payload) {
    return requestJson('POST', '/api/pc-fs/move', payload, 120000);
  }

  function deleteEntries(payload) {
    return requestJson('POST', '/api/pc-fs/delete', payload);
  }

  function createTransferTracker(totalBytes, onProgress) {
    const startedAt = Date.now();
    let lastEmitAt = 0;
    let transferredBytes = 0;
    const total = Math.max(0, Number(totalBytes) || 0);
    const report = (force = false) => {
      if (typeof onProgress !== 'function') return;
      const now = Date.now();
      if (!force && now - lastEmitAt < 140) return;
      lastEmitAt = now;
      const elapsedSec = Math.max(0.05, (now - startedAt) / 1000);
      const speedMBps = (transferredBytes / (1024 * 1024)) / elapsedSec;
      const percent = total > 0 ? Math.min(100, Math.round((transferredBytes / total) * 100)) : 0;
      const remainingBytes = Math.max(0, total - transferredBytes);
      const bytesPerSec = transferredBytes / elapsedSec;
      const etaSeconds = bytesPerSec > 0 ? Math.round(remainingBytes / bytesPerSec) : 0;
      onProgress({
        transferredBytes,
        totalBytes: total,
        percent,
        speedMBps: Number(speedMBps.toFixed(2)),
        etaSeconds,
      });
    };
    const meter = new Transform({
      transform(chunk, _enc, cb) {
        transferredBytes += chunk.length;
        report(false);
        cb(null, chunk);
      },
    });
    return { meter, finish: () => report(true) };
  }

  function downloadToFile(filePath, destLocalPath, opts = {}) {
    const { onProgress = null, signal = null } = opts || {};
    const qs = new URLSearchParams({ filePath });
    const targetUrl = new URL(`${cleanBase}/api/pc-fs/download?${qs.toString()}`);
    const transport = targetUrl.protocol === 'https:' ? https : http;
    return new Promise((resolve) => {
      if (signal?.aborted) {
        resolve({ ok: false, canceled: true, message: 'Descarga cancelada.' });
        return;
      }
      const req = transport.get(
        targetUrl,
        { headers: { Authorization: `Bearer ${cleanToken}` } },
        (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            resolve({ ok: false, message: `Error HTTP ${res.statusCode} descargando archivo remoto.` });
            return;
          }
          fs.mkdirSync(path.dirname(destLocalPath), { recursive: true });
          const totalBytes = Number(res.headers['content-length'] || 0);
          const tracker = createTransferTracker(totalBytes, onProgress);
          const ws = fs.createWriteStream(destLocalPath);
          const onAbort = () => {
            try { req.destroy(new Error('ABORTED')); } catch {}
          };
          signal?.addEventListener('abort', onAbort, { once: true });
          pipeline(res, tracker.meter, ws)
            .then(() => {
              signal?.removeEventListener('abort', onAbort);
              tracker.finish();
              resolve({ ok: true, path: destLocalPath, sizeBytes: totalBytes });
            })
            .catch((err) => {
              signal?.removeEventListener('abort', onAbort);
              fs.unlink(destLocalPath, () => {});
              const aborted = signal?.aborted || err?.message === 'ABORTED';
              resolve({ ok: false, canceled: aborted, message: aborted ? 'Descarga cancelada.' : (err?.message || 'Error guardando descarga.') });
            });
        }
      );
      req.on('error', (err) => {
        const aborted = signal?.aborted || err?.message === 'ABORTED';
        resolve({ ok: false, canceled: aborted, message: aborted ? 'Descarga cancelada.' : (err?.message || 'Error de red descargando.') });
      });
    });
  }

  async function uploadFromFile(localFilePath, destDir, fileName = '', opts = {}) {
    const { onProgress = null, signal = null } = opts || {};
    if (signal?.aborted) {
      return { ok: false, canceled: true, message: 'Transferencia cancelada.' };
    }
    const finalName = fileName || path.basename(localFilePath);
    const qs = new URLSearchParams({ destDir, fileName: finalName });
    const targetUrl = new URL(`${cleanBase}/api/pc-fs/upload?${qs.toString()}`);
    const transport = targetUrl.protocol === 'https:' ? https : http;
    const stat = await fs.promises.stat(localFilePath);
    const totalBytes = Number(stat.size || 0);
    return new Promise((resolve) => {
      const tracker = createTransferTracker(totalBytes, onProgress);
      const req = transport.request(
        targetUrl,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${cleanToken}`,
            'Content-Length': String(totalBytes),
            'X-File-Mtime': String(Math.round(stat.mtimeMs || Date.now())),
          },
        },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            signal?.removeEventListener('abort', onAbort);
            tracker.finish();
            try {
              resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
            } catch {
              resolve({ ok: res.statusCode === 200, message: `HTTP ${res.statusCode}` });
            }
          });
        }
      );
      const onAbort = () => {
        try { req.destroy(new Error('ABORTED')); } catch {}
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      req.on('error', (err) => {
        signal?.removeEventListener('abort', onAbort);
        const aborted = signal?.aborted || err?.message === 'ABORTED';
        resolve({ ok: false, canceled: aborted, message: aborted ? 'Transferencia cancelada.' : (err?.message || 'Error subiendo archivo.') });
      });
      const rs = fs.createReadStream(localFilePath);
      rs.on('error', (err) => {
        signal?.removeEventListener('abort', onAbort);
        req.destroy();
        resolve({ ok: false, message: err?.message || 'Error leyendo archivo local.' });
      });
      rs.pipe(tracker.meter).pipe(req);
    });
  }

  return {
    listDrives,
    listDirectory,
    getPreview,
    captureScreenshot,
    createFolder,
    renameEntry,
    copyEntries,
    moveEntries,
    deleteEntries,
    downloadToFile,
    uploadFromFile,
  };
}

module.exports = {
  DEFAULT_GATEWAY_PORT,
  constantTimeTokenEquals,
  extractAuthToken,
  isAllowedGatewayClientIp,
  createRemoteFileGateway,
  createRemoteExplorerClient,
  createRemotePcExplorerClient,
};
