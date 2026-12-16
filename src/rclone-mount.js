'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { getUsedDriveLettersFromSystem } = require('./network-drives');

const execFileAsync = promisify(execFile);

function findRcloneExe() {
  if (process.platform !== 'win32') return null;
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'rclone.exe'),
    'C:\\Program Files\\rclone\\rclone.exe',
    'C:\\rclone\\rclone.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  const wingetPkgDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  if (fs.existsSync(wingetPkgDir)) {
    try {
      const dirs = fs.readdirSync(wingetPkgDir, { withFileTypes: true });
      for (const d of dirs) {
        if (!d.isDirectory() || !d.name.toLowerCase().startsWith('rclone.rclone')) continue;
        const sub = path.join(wingetPkgDir, d.name);
        const inner = fs.readdirSync(sub, { withFileTypes: true });
        for (const item of inner) {
          if (item.isFile() && item.name.toLowerCase() === 'rclone.exe') {
            return path.join(sub, item.name);
          }
          if (item.isDirectory()) {
            const nested = path.join(sub, item.name, 'rclone.exe');
            if (fs.existsSync(nested)) return nested;
          }
        }
      }
    } catch {
      // Ignore scan errors
    }
  }

  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const probe = path.join(dir, 'rclone.exe');
    if (fs.existsSync(probe)) return probe;
  }
  return null;
}

function isWinFspInstalled() {
  if (process.platform !== 'win32') return false;
  const probes = [
    'C:\\Program Files (x86)\\WinFsp\\bin\\winfsp-x64.dll',
    'C:\\Program Files\\WinFsp\\bin\\winfsp-x64.dll',
    'C:\\Program Files (x86)\\WinFsp\\bin\\winfsp-x86.dll',
  ];
  return probes.some((p) => fs.existsSync(p));
}

async function obscureRclonePassword(rcloneExe, plainPassword) {
  const { stdout } = await execFileAsync(
    rcloneExe,
    ['obscure', String(plainPassword || '')],
    { timeout: 6000, windowsHide: true }
  );
  return String(stdout || '').trim();
}

function normalizeDriveLetter(letter) {
  const raw = String(letter || 'W:').trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (!raw) return 'W:';
  return `${raw[0]}:`;
}

const ANTI_SMB_CANDIDATE_LETTERS = [
  'V:', 'U:', 'T:', 'S:', 'Q:', 'P:', 'O:', 'N:', 'M:', 'L:',
  'K:', 'J:', 'I:', 'H:', 'G:', 'F:', 'E:', 'Z:', 'Y:', 'X:', 'W:',
];

function findAvailableDriveLetter(preferredLetter = 'W:', existsFn = fs.existsSync) {
  const preferred = normalizeDriveLetter(preferredLetter);
  if (!existsFn(`${preferred}\\`)) {
    return { letter: preferred, reassigned: false };
  }
  for (const cand of ANTI_SMB_CANDIDATE_LETTERS) {
    if (cand === preferred) continue;
    if (!existsFn(`${cand}\\`)) {
      return { letter: cand, reassigned: true, requestedLetter: preferred };
    }
  }
  return { letter: null, reassigned: false, requestedLetter: preferred };
}

function formatRcloneError(rawErr, driveLetter = 'W:') {
  const raw = String(rawErr || '').trim();
  if (!raw) return '';
  if (/mountpoint path already exists/i.test(raw)) {
    return `La letra ${driveLetter} ya está ocupada en Windows (probablemente montada por SMB). Desmóntala primero o usa una letra libre.`;
  }
  const meaningfulLines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/NOTICE:\s*Config file\b.*not found/i.test(l));
  return meaningfulLines.join(' ').trim() || raw;
}

function buildRcloneMountArgs({
  webdavUrl,
  driveLetter = 'W:',
  user = 'vc',
  obscuredPass = '',
  cacheDir = '',
  volumeName = 'New Artes Finales (WebDAV)',
} = {}) {
  const cleanLetter = normalizeDriveLetter(driveLetter);
  const args = [
    'mount',
    ':webdav:',
    cleanLetter,
    '--webdav-url',
    String(webdavUrl || '').trim(),
    '--webdav-vendor',
    'other',
    '--webdav-user',
    String(user || 'vc'),
    '--webdav-pass',
    String(obscuredPass || ''),
    '--vfs-cache-mode',
    'writes',
    '--vfs-cache-max-age',
    '1h',
    '--vfs-read-chunk-size',
    '16M',
    '--dir-cache-time',
    '15s',
    '--poll-interval',
    '0',
    '--network-mode',
    '--volname',
    String(volumeName || 'VisualCorp'),
    '--no-console',
  ];
  if (cacheDir) {
    args.push('--cache-dir', String(cacheDir));
  }
  return args;
}

/**
 * Manages virtual drive mounts (`rclone mount` + WinFsp) over HTTP/WebDAV
 * when Windows SMB fails across subnets or Windows 11 policies.
 */
function createRcloneMountManager({
  cacheRootDir = '',
  appendLog = () => {},
} = {}) {
  const activeMounts = new Map(); // letter -> { child, webdavUrl, driveLetter, mountedAt, volumeName }

  async function mountDrive({
    webdavUrl,
    token,
    driveLetter = 'W:',
    volumeName = 'New Artes Finales (Anti-SMB)',
    allowAutoLetter = true,
  } = {}) {
    if (process.platform !== 'win32') {
      return { ok: false, message: 'Montaje virtual disponible únicamente en Windows.' };
    }
    const rcloneExe = findRcloneExe();
    if (!rcloneExe) {
      return { ok: false, needsInstall: 'rclone', message: 'Rclone no está instalado en esta PC.' };
    }
    if (!isWinFspInstalled()) {
      return { ok: false, needsInstall: 'winfsp', message: 'WinFsp no está instalado en esta PC.' };
    }
    const cleanUrl = String(webdavUrl || '').trim();
    if (!cleanUrl || !token) {
      return { ok: false, message: 'Falta URL o token del Gateway Anti-SMB.' };
    }

    const cleanLetter = normalizeDriveLetter(driveLetter);
    await unmountDrive(cleanLetter);

    let targetLetter = cleanLetter;
    let reassigned = false;
    const usedLetters = await getUsedDriveLettersFromSystem().catch(() => new Set());
    if (usedLetters.has(cleanLetter)) {
      if (!allowAutoLetter) {
        return {
          ok: false,
          message: `La letra ${cleanLetter} ya está ocupada en Windows (probablemente montada por SMB). Desmóntala primero o usa una letra libre.`,
        };
      }
      const pick = findAvailableDriveLetter(
        cleanLetter,
        (driveRoot) => usedLetters.has(String(driveRoot || '').slice(0, 2).toUpperCase())
      );
      if (!pick.letter) {
        return {
          ok: false,
          message: 'No hay letras de unidad libres en Windows para montar el disco virtual.',
        };
      }
      targetLetter = pick.letter;
      reassigned = Boolean(pick.reassigned);
    }

    const obscuredPass = await obscureRclonePassword(rcloneExe, token);
    const vfsCacheDir = cacheRootDir ? path.join(cacheRootDir, 'rclone-vfs') : '';
    if (vfsCacheDir) {
      fs.mkdirSync(vfsCacheDir, { recursive: true });
    }
    const args = buildRcloneMountArgs({
      webdavUrl: cleanUrl,
      driveLetter: targetLetter,
      user: 'vc',
      obscuredPass,
      cacheDir: vfsCacheDir,
      volumeName,
    });

    return await new Promise((resolve) => {
      let settled = false;
      let errBuf = '';
      const child = spawn(rcloneExe, args, {
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe'],
      });

      child.stderr?.on('data', (chunk) => {
        if (errBuf.length < 2048) errBuf += chunk.toString('utf8');
      });

      child.on('error', (err) => {
        activeMounts.delete(targetLetter);
        if (!settled) {
          settled = true;
          resolve({ ok: false, message: `Error iniciando rclone: ${err.message}` });
        }
      });

      child.on('exit', (code) => {
        activeMounts.delete(targetLetter);
        if (!settled) {
          settled = true;
          resolve({
            ok: false,
            message: formatRcloneError(errBuf, targetLetter) || `rclone finalizó inesperadamente (código ${code}).`,
          });
        }
      });

      const startedAt = Date.now();
      let checking = false;
      const pollReady = setInterval(async () => {
        if (settled) {
          clearInterval(pollReady);
          return;
        }
        if (checking) return;
        checking = true;
        try {
          const lettersNow = await getUsedDriveLettersFromSystem().catch(() => new Set());
          if (settled) {
            clearInterval(pollReady);
            return;
          }
          if (lettersNow.has(targetLetter)) {
            clearInterval(pollReady);
            settled = true;
            activeMounts.set(targetLetter, {
              child,
              driveLetter: targetLetter,
              webdavUrl: cleanUrl,
              volumeName,
              mountedAt: new Date().toISOString(),
            });
            appendLog('info', `Disco virtual ${targetLetter} montado vía Rclone Anti-SMB (${cleanUrl}).`);
            resolve({
              ok: true,
              letter: targetLetter,
              reassigned,
              requestedLetter: cleanLetter,
              mode: 'rclone_webdav',
              message: reassigned
                ? `Disco virtual ${targetLetter} montado en modo Anti-SMB (Rclone/WebDAV) porque ${cleanLetter} ya estaba ocupado en Windows.`
                : `Disco virtual ${targetLetter} montado en modo Anti-SMB (Rclone/WebDAV).`,
            });
            return;
          }
          if (Date.now() - startedAt > 9000) {
            clearInterval(pollReady);
            settled = true;
            try {
              child.kill();
            } catch {}
            activeMounts.delete(targetLetter);
            resolve({
              ok: false,
              message: formatRcloneError(errBuf, targetLetter) || `Tiempo agotado esperando que aparezca la unidad ${targetLetter}.`,
            });
          }
        } finally {
          checking = false;
        }
      }, 300);
    });
  }

  async function unmountDrive(driveLetter = 'W:') {
    const cleanLetter = normalizeDriveLetter(driveLetter);
    const entry = activeMounts.get(cleanLetter);
    if (entry && entry.child) {
      activeMounts.delete(cleanLetter);
      if (process.platform === 'win32' && entry.child.pid) {
        await execFileAsync('taskkill.exe', ['/PID', String(entry.child.pid), '/T', '/F'], {
          windowsHide: true,
        }).catch(() => {});
      }
      try {
        entry.child.kill();
      } catch {}
      return { ok: true, letter: cleanLetter, message: `Unidad virtual ${cleanLetter} desmontada.` };
    }
    return { ok: true, letter: cleanLetter, message: `Unidad ${cleanLetter} no estaba montada vía rclone.` };
  }

  async function unmountAll() {
    for (const letter of Array.from(activeMounts.keys())) {
      await unmountDrive(letter);
    }
  }

  function getStatus() {
    return {
      rcloneInstalled: Boolean(findRcloneExe()),
      winfspInstalled: isWinFspInstalled(),
      mounts: Array.from(activeMounts.values()).map((m) => ({
        driveLetter: m.driveLetter,
        webdavUrl: m.webdavUrl,
        volumeName: m.volumeName,
        mountedAt: m.mountedAt,
      })),
    };
  }

  return {
    mountDrive,
    unmountDrive,
    unmountAll,
    getStatus,
  };
}

module.exports = {
  findRcloneExe,
  isWinFspInstalled,
  obscureRclonePassword,
  normalizeDriveLetter,
  findAvailableDriveLetter,
  formatRcloneError,
  buildRcloneMountArgs,
  createRcloneMountManager,
};
