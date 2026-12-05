const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const RESERVED_DRIVE_LETTERS = new Set(['A', 'B', 'C', 'D']);

function isTailscaleIp(ip) {
  const raw = String(ip || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;
  return nums[0] === 100 && nums[1] >= 64 && nums[1] <= 127;
}

function detectLocalNetworkSummary() {
  const ifaces = os.networkInterfaces();
  const lanIps = [];
  let tailscaleIp = null;

  for (const [name, list] of Object.entries(ifaces || {})) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (!entry || entry.internal || entry.family !== 'IPv4' || !entry.address) continue;
      if (isTailscaleIp(entry.address)) {
        if (!tailscaleIp) tailscaleIp = entry.address;
      } else {
        lanIps.push({ interfaceName: name, address: entry.address });
      }
    }
  }

  return {
    hostname: os.hostname(),
    lanIps,
    tailscaleIp,
    tailscaleConnected: Boolean(tailscaleIp),
  };
}

function validateDriveLetter(letter) {
  const cleaned = String(letter || '').trim().toUpperCase().replace(/:$/, '');
  if (!/^[E-Z]$/.test(cleaned) || RESERVED_DRIVE_LETTERS.has(cleaned)) {
    return null;
  }
  return `${cleaned}:`;
}

function validateUncPath(uncPath) {
  const raw = String(uncPath || '').trim().replace(/\//g, '\\').replace(/\\+$/, '');
  if (!raw || raw.length > 220) return null;
  if (/[;|&`$"'<>\r\n]/.test(raw)) return null;
  if (raw.includes('..')) return null;
  const match = raw.match(/^\\\\([A-Za-z0-9._-]+)\\([A-Za-z0-9._ -]+(?:\\[A-Za-z0-9._ -]+)*)$/);
  if (!match) return null;
  const host = match[1];
  const sharePath = match[2];
  if (!host || !sharePath) return null;
  return `\\\\${host}\\${sharePath}`;
}

function extractUncHost(uncPath) {
  const valid = validateUncPath(uncPath);
  if (!valid) return null;
  const parts = valid.slice(2).split('\\');
  return parts[0] || null;
}

async function getSystemDriveSpace() {
  if (process.platform !== 'win32') return null;
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "$d = Get-PSDrive -Name C -ErrorAction Stop; $tot = [math]::Round(($d.Used + $d.Free)/1GB,1); $fre = [math]::Round($d.Free/1GB,1); $pct = if (($d.Used + $d.Free) -gt 0) { [math]::Round(($d.Free * 100) / ($d.Used + $d.Free)) } else { 0 }; [PSCustomObject]@{ freeGb=$fre; totalGb=$tot; freePercent=$pct } | ConvertTo-Json -Compress",
      ],
      { timeout: 5000, windowsHide: true },
    );
    const parsed = JSON.parse(String(stdout || '').trim() || '{}');
    if (typeof parsed.freeGb !== 'number') return null;
    return {
      drive: 'C:',
      freeGb: parsed.freeGb,
      totalGb: parsed.totalGb,
      freePercent: Math.min(100, Math.max(0, Math.round(Number(parsed.freePercent || 0)))),
    };
  } catch {
    return null;
  }
}

function resolveShareUncPath(share, preferTailscale = false) {
  if (!share || typeof share !== 'object') return null;
  const letter = validateDriveLetter(share.default_letter ?? share.letter);
  const rawShare = String(share.share_name ?? share.shareName ?? '').trim().replace(/^\\+/, '');
  if (!letter || !rawShare) return null;

  const cleanLanHost = String(share.lan_host ?? share.lanHost ?? '').trim();
  const cleanTsHost = String(share.tailscale_host ?? share.tailscaleHost ?? '').trim();

  const lanUnc = cleanLanHost ? validateUncPath(`\\\\${cleanLanHost}\\${rawShare}`) : null;
  const tailscaleUnc = cleanTsHost ? validateUncPath(`\\\\${cleanTsHost}\\${rawShare}`) : null;

  const ordered = preferTailscale
    ? [tailscaleUnc, lanUnc].filter(Boolean)
    : [lanUnc, tailscaleUnc].filter(Boolean);

  if (!ordered.length) return null;

  return {
    id: share.id ? String(share.id) : null,
    label: String(share.name || share.label || '').trim().slice(0, 80) || `Recurso ${letter}`,
    letter,
    primaryUnc: ordered[0],
    fallbackUnc: ordered[1] || null,
    lanUnc,
    tailscaleUnc,
    accessMode: share.access_mode === 'rw' || share.accessMode === 'rw' ? 'rw' : 'ro',
    autoMount: share.auto_mount === undefined ? Boolean(share.autoMount) : Boolean(share.auto_mount),
  };
}

function sanitizeSmbMounts(list) {
  if (!Array.isArray(list)) return [];
  const seenLetters = new Set();
  const safe = [];

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const letter = validateDriveLetter(raw.letter);
    const uncPath = validateUncPath(raw.uncPath);
    if (!letter || !uncPath) continue;
    if (seenLetters.has(letter)) continue;
    seenLetters.add(letter);

    const id = String(raw.id || `smb-${letter[0].toLowerCase()}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    const label = String(raw.label || '').trim().slice(0, 80);
    const username = String(raw.username || '').trim().replace(/[\r\n]/g, '').slice(0, 96);

    safe.push({
      id: id || `smb-${letter[0].toLowerCase()}`,
      label: label || `Unidad ${letter}`,
      letter,
      uncPath,
      username,
      autoMount: Boolean(raw.autoMount),
      readOnlyHint: raw.readOnlyHint === undefined ? true : Boolean(raw.readOnlyHint),
    });

    if (safe.length >= 12) break;
  }

  return safe;
}

function getLiveSystemMetrics() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const ramTotalMb = Math.round(totalMem / (1024 * 1024));
  const ramUsedMb = Math.round(usedMem / (1024 * 1024));
  const ramPercent = totalMem > 0 ? Math.min(100, Math.max(0, Math.round((usedMem / totalMem) * 100))) : 0;

  const cpus = os.cpus() || [];
  let idleTotal = 0;
  let tickTotal = 0;
  for (const cpu of cpus) {
    if (!cpu?.times) continue;
    const { user = 0, nice = 0, sys = 0, idle = 0, irq = 0 } = cpu.times;
    idleTotal += idle;
    tickTotal += user + nice + sys + idle + irq;
  }
  const cpuPercent =
    tickTotal > 0 ? Math.min(100, Math.max(0, Math.round(((tickTotal - idleTotal) / tickTotal) * 100))) : 0;

  return {
    cpuPercent,
    cpuCores: cpus.length,
    ramUsedMb,
    ramTotalMb,
    ramPercent,
    uptimeSeconds: Math.round(os.uptime()),
    platform: process.platform,
    arch: process.arch,
  };
}

async function getTailscaleStatus() {
  const summary = detectLocalNetworkSummary();
  if (process.platform !== 'win32') {
    return {
      installed: false,
      online: summary.tailscaleConnected,
      ip: summary.tailscaleIp,
      backendState: null,
      tailnetName: null,
      peerCount: 0,
    };
  }
  try {
    const { stdout } = await execFileAsync('tailscale', ['status', '--json'], {
      timeout: 5000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });
    const parsed = JSON.parse(stdout || '{}');
    const selfIps = Array.isArray(parsed?.Self?.TailscaleIPs) ? parsed.Self.TailscaleIPs : [];
    const ipv4 = selfIps.find((ip) => isTailscaleIp(ip)) || summary.tailscaleIp;
    const peers = parsed?.Peer && typeof parsed.Peer === 'object' ? Object.keys(parsed.Peer).length : 0;
    const backendState = String(parsed?.BackendState || '');
    return {
      installed: true,
      online: backendState === 'Running' || Boolean(ipv4),
      ip: ipv4 || null,
      backendState: backendState || null,
      tailnetName: parsed?.CurrentTailnet?.Name || null,
      peerCount: peers,
    };
  } catch {
    return {
      installed: Boolean(summary.tailscaleIp),
      online: summary.tailscaleConnected,
      ip: summary.tailscaleIp,
      backendState: summary.tailscaleConnected ? 'InterfaceUp' : 'Unavailable',
      tailnetName: null,
      peerCount: 0,
    };
  }
}

async function listActiveSmbMappings() {
  if (process.platform !== 'win32') return [];
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-SmbMapping | Select-Object LocalPath,RemotePath,Status | ConvertTo-Json -Compress',
      ],
      { timeout: 6000, windowsHide: true, maxBuffer: 512 * 1024 },
    );
    const trimmed = String(stdout || '').trim();
    if (!trimmed) return [];
    const parsed = JSON.parse(trimmed);
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    return rows
      .filter((r) => r && r.LocalPath)
      .map((r) => ({
        letter: String(r.LocalPath || '').trim().toUpperCase(),
        uncPath: String(r.RemotePath || '').trim(),
        status: String(r.Status || 'OK').trim(),
      }));
  } catch {
    return [];
  }
}

async function saveSmbCredentialLocal(host, username, password) {
  if (process.platform !== 'win32') {
    throw new Error('Windows Credential Manager solo está disponible en Windows.');
  }
  const safeHost = String(host || '').trim();
  const safeUser = String(username || '').trim();
  const safePass = String(password || '');
  if (!safeHost || /[;|&`$"'<>\r\n]/.test(safeHost)) {
    throw new Error('Host de credencial SMB inválido.');
  }
  if (!safeUser || /[\r\n]/.test(safeUser)) {
    throw new Error('Usuario SMB inválido.');
  }
  if (!safePass || /[\r\n]/.test(safePass)) {
    throw new Error('Contraseña SMB inválida.');
  }

  await execFileAsync('cmdkey.exe', [`/add:${safeHost}`, `/user:${safeUser}`, `/pass:${safePass}`], {
    timeout: 6000,
    windowsHide: true,
  });
  return { ok: true, host: safeHost, username: safeUser };
}

async function mountSmbDrive({ letter, uncPath, username = '', password = '', persistent = true }) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'El montaje SMB solo está disponible en Windows.' };
  }
  const validLetter = validateDriveLetter(letter);
  const validUnc = validateUncPath(uncPath);
  if (!validLetter) {
    return { ok: false, message: 'Letra inválida. Usa una letra disponible entre E: y Z:.' };
  }
  if (!validUnc) {
    return { ok: false, message: 'Ruta UNC inválida. Usa el formato \\\\servidor\\carpeta.' };
  }

  const host = extractUncHost(validUnc);
  if (username && password && host) {
    await saveSmbCredentialLocal(host, username, password);
  }

  const persistentFlag = persistent ? '$true' : '$false';
  const script = [
    '$ErrorActionPreference = "Stop"',
    '$existing = Get-SmbMapping -LocalPath $env:VC_DRIVE -ErrorAction SilentlyContinue',
    'if ($existing) { if ($existing.RemotePath.TrimEnd("\\") -ieq $env:VC_UNC.TrimEnd("\\") -and $existing.Status -eq "OK") { Write-Output "ALREADY_MOUNTED"; exit 0 }; throw "La letra ya esta asignada a otro recurso o su conexion no esta activa. Elige otra letra." }',
    'if (Test-Path -LiteralPath ($env:VC_DRIVE + "\\")) { throw "La letra ya esta ocupada. Elige otra letra." }',
    `New-SmbMapping -LocalPath $env:VC_DRIVE -RemotePath $env:VC_UNC -Persistent ${persistentFlag} | Out-Null`,
    'Write-Output "MOUNTED"',
  ].join('; ');

  try {
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      timeout: 15000,
      windowsHide: true,
      env: {
        ...process.env,
        VC_DRIVE: validLetter,
        VC_UNC: validUnc,
      },
    });
    return { ok: true, letter: validLetter, uncPath: validUnc, message: `Unidad ${validLetter} montada correctamente.` };
  } catch (err) {
    const rawMsg = String(err?.stderr || err?.message || 'No se pudo montar la unidad SMB.').trim();
    return { ok: false, letter: validLetter, uncPath: validUnc, message: rawMsg.slice(0, 240) };
  }
}

async function unmountSmbDrive(letter) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'El desmontaje SMB solo está disponible en Windows.' };
  }
  const validLetter = validateDriveLetter(letter);
  if (!validLetter) {
    return { ok: false, message: 'Letra inválida.' };
  }

  const script =
    '$ErrorActionPreference = "Stop"; Remove-SmbMapping -LocalPath $env:VC_DRIVE -Force -UpdateProfile; Write-Output "UNMOUNTED"';
  try {
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      timeout: 10000,
      windowsHide: true,
      env: {
        ...process.env,
        VC_DRIVE: validLetter,
      },
    });
    return { ok: true, letter: validLetter, message: `Unidad ${validLetter} desmontada.` };
  } catch (err) {
    const rawMsg = String(err?.stderr || err?.message || 'No se pudo desmontar la unidad SMB.').trim();
    return { ok: false, letter: validLetter, message: rawMsg.slice(0, 240) };
  }
}

module.exports = {
  isTailscaleIp,
  detectLocalNetworkSummary,
  validateDriveLetter,
  validateUncPath,
  extractUncHost,
  resolveShareUncPath,
  sanitizeSmbMounts,
  getLiveSystemMetrics,
  getSystemDriveSpace,
  getTailscaleStatus,
  listActiveSmbMappings,
  saveSmbCredentialLocal,
  mountSmbDrive,
  unmountSmbDrive,
};
