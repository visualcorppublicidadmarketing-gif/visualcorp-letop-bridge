const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { isWingetAlreadyInstalledOutput } = require('./locale-parser');

const execFileAsync = promisify(execFile);

const APPROVED_PACKAGES = Object.freeze([
  {
    id: 'powershell7',
    name: 'PowerShell 7',
    wingetId: 'Microsoft.PowerShell',
    category: 'Sistema',
    description: 'Consola moderna de automatización y administración Windows.',
  },
  {
    id: 'tailscale',
    name: 'Tailscale VPN',
    wingetId: 'Tailscale.Tailscale',
    category: 'Red',
    description: 'Red mesh cifrada para acceder a discos SMB y equipos remotos.',
  },
  {
    id: 'anydesk',
    name: 'AnyDesk',
    wingetId: 'AnyDesk.AnyDesk',
    category: 'Remoto',
    description: 'Soporte y escritorio remoto ligero para estaciones del taller.',
  },
  {
    id: 'parsec',
    name: 'Parsec',
    wingetId: 'Parsec.Parsec',
    category: 'Remoto',
    description: 'Acceso remoto de baja latencia para estaciones de diseño y RIP.',
  },
  {
    id: 'rustdesk',
    name: 'RustDesk',
    wingetId: 'RustDesk.RustDesk',
    category: 'Remoto',
    description: 'Escritorio remoto open-source Direct IP sobre Tailscale sin licencias.',
  },
  {
    id: 'raycast',
    name: 'Raycast',
    wingetId: 'Raycast.Raycast',
    category: 'Productividad',
    description: 'Lanzador rápido y utilidades de escritorio para diseño y oficina.',
  },
  {
    id: 'winfsp',
    name: 'WinFsp (Driver disco virtual)',
    wingetId: 'WinFsp.WinFsp',
    category: 'Red',
    description: 'Controlador de sistema de archivos para montar W: con Rclone sin usar SMB.',
  },
  {
    id: 'rclone',
    name: 'Rclone',
    wingetId: 'Rclone.Rclone',
    category: 'Red',
    description: 'Sincronización y montaje WebDAV/nube para respaldos y archivos.',
  },
  {
    id: '7zip',
    name: '7-Zip',
    wingetId: '7zip.7zip',
    category: 'Utilidades',
    description: 'Compresor y extractor de archivos pesados de diseño e imprenta.',
  },
  {
    id: 'notepadpp',
    name: 'Notepad++',
    wingetId: 'Notepad++.Notepad++',
    category: 'Utilidades',
    description: 'Editor rápido para revisar logs, perfiles y archivos de configuración.',
  },
  {
    id: 'chrome',
    name: 'Google Chrome',
    wingetId: 'Google.Chrome',
    category: 'Navegador',
    description: 'Navegador recomendado para Visual Corp Suite y PWA.',
  },
]);

function listApprovedPackages() {
  return APPROVED_PACKAGES.map((pkg) => ({ ...pkg }));
}

function resolveApprovedPackage(packageId) {
  const key = String(packageId || '').trim().toLowerCase();
  if (!key) return null;
  const found = APPROVED_PACKAGES.find((pkg) => pkg.id === key);
  return found ? { ...found } : null;
}

function buildWingetInstallArgs(pkg) {
  if (!pkg || !pkg.wingetId) {
    throw new Error('Paquete aprobado inválido.');
  }
  return [
    'install',
    '--id',
    pkg.wingetId,
    '--exact',
    '--silent',
    '--accept-package-agreements',
    '--accept-source-agreements',
  ];
}

let wingetCache = { at: 0, value: null };

async function checkWingetAvailable() {
  if (process.platform !== 'win32') return { available: false, version: null };
  if (wingetCache.value?.available && Date.now() - wingetCache.at < 10 * 60_000) {
    return wingetCache.value;
  }
  try {
    const { stdout } = await execFileAsync('winget.exe', ['--version'], {
      timeout: 5000,
      windowsHide: true,
    });
    const res = { available: true, version: String(stdout || '').trim() || null };
    wingetCache = { at: Date.now(), value: res };
    return res;
  } catch {
    return { available: false, version: null };
  }
}

async function installApprovedPackage(packageId) {
  const pkg = resolveApprovedPackage(packageId);
  if (!pkg) {
    return {
      ok: false,
      packageId: String(packageId || ''),
      message: 'Paquete no autorizado. Solo se permiten instaladores del catálogo aprobado.',
    };
  }
  if (process.platform !== 'win32') {
    return { ok: false, packageId: pkg.id, message: 'WinGet solo está disponible en Windows.' };
  }

  const args = buildWingetInstallArgs(pkg);
  try {
    const { stdout, stderr } = await execFileAsync('winget.exe', args, {
      timeout: 300000,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
    });
    const combined = `${stdout || ''}\n${stderr || ''}`.trim();
    const tail = combined.slice(-500);
    return {
      ok: true,
      packageId: pkg.id,
      wingetId: pkg.wingetId,
      name: pkg.name,
      message: `${pkg.name} procesado correctamente vía WinGet.`,
      outputTail: tail,
    };
  } catch (err) {
    const combined = `${err?.stdout || ''}\n${err?.stderr || ''}\n${err?.message || ''}`.trim();
    const numericCode = err?.code ?? err?.status;
    const alreadyInstalled = isWingetAlreadyInstalledOutput(combined, numericCode);
    if (alreadyInstalled) {
      return {
        ok: true,
        alreadyInstalled: true,
        packageId: pkg.id,
        wingetId: pkg.wingetId,
        name: pkg.name,
        message: `"${pkg.name}" ya está instalado y actualizado en esta PC.`,
        outputTail: combined.slice(-400),
      };
    }
    return {
      ok: false,
      packageId: pkg.id,
      wingetId: pkg.wingetId,
      name: pkg.name,
      message: `No se pudo instalar ${pkg.name}: ${combined.slice(-300) || 'error de WinGet.'}`,
    };
  }
}

async function verifyFileSha256(filePath, expectedSha256) {
  const cleanExpected = String(expectedSha256 || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanExpected)) {
    return { ok: false, actual: '', expected: cleanExpected, message: 'Hash SHA-256 esperado inválido.' };
  }
  const actual = await new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
    stream.on('error', reject);
  });
  const ok = actual.length === cleanExpected.length &&
    crypto.timingSafeEqual(Buffer.from(actual, 'utf8'), Buffer.from(cleanExpected, 'utf8'));
  return {
    ok,
    actual,
    expected: cleanExpected,
    message: ok ? 'Firma SHA-256 verificada.' : `SHA-256 no coincide (esperado ${cleanExpected.slice(0, 12)}..., obtenido ${actual.slice(0, 12)}...).`,
  };
}

async function installVerifiedCustomApp({ name, downloadUrl, sha256, silentArgs = '/S' }) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Instaladores personalizados solo disponibles en Windows.' };
  }
  const cleanUrl = String(downloadUrl || '').trim();
  const cleanSha = String(sha256 || '').trim().toLowerCase();
  if (!cleanUrl.startsWith('https://')) {
    return { ok: false, message: 'Solo se permiten descargas HTTPS para instaladores propios.' };
  }
  if (!/^[a-f0-9]{64}$/.test(cleanSha)) {
    return { ok: false, message: 'Hash SHA-256 obligatorio inválido.' };
  }

  const parsedUrl = new URL(cleanUrl);
  const ext = path.extname(parsedUrl.pathname).toLowerCase() === '.msi' ? '.msi' : '.exe';
  const tempFile = path.join(os.tmpdir(), `vc-custom-${Date.now()}${ext}`);
  try {
    const response = await fetch(cleanUrl);
    if (!response.ok) {
      throw new Error(`Descarga fallida (HTTP ${response.status}).`);
    }
    const buf = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(tempFile, buf);

    const check = await verifyFileSha256(tempFile, cleanSha);
    if (!check.ok) {
      return { ok: false, message: `Bloqueado por seguridad: ${check.message}` };
    }

    const isInteractive = String(silentArgs || '').trim() === '--interactive';
    const argsList = isInteractive
      ? []
      : String(silentArgs || '/S')
          .trim()
          .split(/\s+/)
          .filter((token) => token && !/[;|&`$"'<>\r\n]/.test(token))
          .slice(0, 12);

    if (ext === '.msi') {
      const msiModeFlag = isInteractive ? '/passive' : '/qn';
      await execFileAsync('msiexec.exe', ['/i', tempFile, msiModeFlag, ...argsList], {
        timeout: 300000,
        windowsHide: !isInteractive,
      });
    } else {
      const exeArgs = isInteractive ? [] : (argsList.length ? argsList : ['/S']);
      await execFileAsync(tempFile, exeArgs, {
        timeout: 300000,
        windowsHide: !isInteractive,
      });
    }

    return {
      ok: true,
      message: `${name || 'App'} verificada por SHA-256 ${isInteractive ? 'e iniciada en modo interactivo' : 'e instalada correctamente'}.`,
    };
  } catch (err) {
    return { ok: false, message: String(err?.message || 'Error instalando aplicación propia.').slice(0, 300) };
  } finally {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch {
      // Ignore temp cleanup errors
    }
  }
}

module.exports = {
  APPROVED_PACKAGES,
  listApprovedPackages,
  resolveApprovedPackage,
  buildWingetInstallArgs,
  checkWingetAvailable,
  installApprovedPackage,
  verifyFileSha256,
  installVerifiedCustomApp,
};
