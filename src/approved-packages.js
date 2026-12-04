const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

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
    id: 'raycast',
    name: 'Raycast',
    wingetId: 'Raycast.Raycast',
    category: 'Productividad',
    description: 'Lanzador rápido y utilidades de escritorio para diseño y oficina.',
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

async function checkWingetAvailable() {
  if (process.platform !== 'win32') return { available: false, version: null };
  try {
    const { stdout } = await execFileAsync('winget.exe', ['--version'], {
      timeout: 5000,
      windowsHide: true,
    });
    return { available: true, version: String(stdout || '').trim() || null };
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
    const alreadyInstalled = /already installed|no available upgrade found|no applicable update/i.test(combined);
    if (alreadyInstalled) {
      return {
        ok: true,
        alreadyInstalled: true,
        packageId: pkg.id,
        wingetId: pkg.wingetId,
        name: pkg.name,
        message: `${pkg.name} ya estaba instalado y actualizado en esta PC.`,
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

module.exports = {
  APPROVED_PACKAGES,
  listApprovedPackages,
  resolveApprovedPackage,
  buildWingetInstallArgs,
  checkWingetAvailable,
  installApprovedPackage,
};
