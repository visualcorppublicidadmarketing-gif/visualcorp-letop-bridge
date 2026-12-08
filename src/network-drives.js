const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { withWindowsAuthKeyPipe } = require('./tailscale-key-pipe');

const execFileAsync = promisify(execFile);

const RESERVED_DRIVE_LETTERS = new Set(['A', 'B', 'C', 'D']);
const ALL_ASSIGNABLE_LETTERS = [
  'Z:', 'Y:', 'X:', 'W:', 'V:', 'U:', 'T:', 'S:', 'R:', 'Q:', 'P:',
  'O:', 'N:', 'M:', 'L:', 'K:', 'J:', 'I:', 'H:', 'G:', 'F:', 'E:',
];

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

function sanitizeCorporateEmail(raw) {
  const cleaned = String(raw || '').trim().toLowerCase().slice(0, 120);
  if (!cleaned) return '';
  if (/[\r\n\s;|&`$"'<>]/.test(cleaned)) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned) ? cleaned : '';
}

function sanitizeTailscaleAuthKey(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned || cleaned.length > 200) return '';
  if (/[\r\n\s;|&`$"'<>]/.test(cleaned)) return '';
  return /^tskey-(?:auth|client)-[A-Za-z0-9_-]{8,180}$/.test(cleaned) ? cleaned : '';
}

function validateDriveLetter(letter, { allowUnc = false } = {}) {
  const raw = String(letter || '').trim().toUpperCase();
  if (allowUnc && raw === 'UNC') return 'UNC';
  const cleaned = raw.replace(/:$/, '');
  if (!/^[E-Z]$/.test(cleaned) || RESERVED_DRIVE_LETTERS.has(cleaned)) {
    return null;
  }
  return `${cleaned}:`;
}

function normalizeUncPath(uncPath) {
  const valid = validateUncPath(uncPath);
  return valid ? valid.toLowerCase() : '';
}

function getShortcutFolderDir() {
  return path.join(os.homedir(), 'VisualCorp-Discos');
}

function sanitizeShortcutName(label, uncPath) {
  const fallback = String(uncPath || 'Disco-Red')
    .replace(/^\\\\/, '')
    .replace(/[\\/:*?"<>|]+/g, '_');
  const raw = String(label || '').trim() || fallback;
  const safe = raw.replace(/[\\/:*?"<>|\r\n]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 64);
  return safe || 'Disco-Red';
}

function findExistingMappingForShare({ targetUncs = [], activeMappings = [] } = {}) {
  const normalizedTargets = new Set(
    (Array.isArray(targetUncs) ? targetUncs : [])
      .map((u) => normalizeUncPath(u))
      .filter(Boolean),
  );
  if (!normalizedTargets.size || !Array.isArray(activeMappings)) return null;

  for (const mapping of activeMappings) {
    if (!mapping || !mapping.uncPath) continue;
    const normActive = normalizeUncPath(mapping.uncPath);
    if (!normActive || !normalizedTargets.has(normActive)) continue;
    const statusStr = String(mapping.status || '').trim();
    return {
      letter: String(mapping.letter || '').trim().toUpperCase() || 'UNC',
      uncPath: mapping.uncPath,
      status: statusStr || 'OK',
      healthy: !statusStr || /^ok$/i.test(statusStr),
    };
  }
  return null;
}

function findNextAvailableDriveLetter(usedLetters, preferredLetter = null) {
  const usedSet = new Set();
  if (usedLetters) {
    for (const item of usedLetters) {
      const cleaned = String(item || '').trim().toUpperCase().replace(/:$/, '');
      if (/^[A-Z]$/.test(cleaned)) {
        usedSet.add(`${cleaned}:`);
      }
    }
  }
  const preferred = validateDriveLetter(preferredLetter);
  if (preferred && !usedSet.has(preferred)) {
    return preferred;
  }
  for (const candidate of ALL_ASSIGNABLE_LETTERS) {
    if (!usedSet.has(candidate)) {
      return candidate;
    }
  }
  return null;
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
  if (typeof fs.statfsSync === 'function') {
    try {
      const stats = fs.statfsSync('C:\\');
      const bsize = Number(stats.bsize || 0);
      const blocks = Number(stats.blocks || 0);
      const bfree = Number(stats.bavail ?? stats.bfree ?? 0);
      if (bsize > 0 && blocks > 0) {
        const totalBytes = blocks * bsize;
        const freeBytes = bfree * bsize;
        const gb = 1024 * 1024 * 1024;
        const freeGb = Math.round((freeBytes / gb) * 10) / 10;
        const totalGb = Math.round((totalBytes / gb) * 10) / 10;
        const freePercent = Math.min(100, Math.max(0, Math.round((freeBytes * 100) / totalBytes)));
        return { drive: 'C:', freeGb, totalGb, freePercent };
      }
    } catch {
      // Fallback to PowerShell below
    }
  }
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

function resolveShareUncPath(share, preferTailscale = false, { verifiedTailnet = null } = {}) {
  if (!share || typeof share !== 'object') return null;
  const letter = validateDriveLetter(share.default_letter ?? share.letter);
  const rawShare = String(share.share_name ?? share.shareName ?? '').trim().replace(/^\\+/, '');
  if (!letter || !rawShare) return null;

  const cleanLanHost = verifiedTailnet ? '' : String(share.lan_host ?? share.lanHost ?? '').trim();
  let cleanTsHost = String(share.tailscale_host ?? share.tailscaleHost ?? '').trim();
  if (verifiedTailnet && cleanTsHost && !isTailscaleIp(cleanTsHost)) {
    cleanTsHost = cleanTsHost.toLowerCase().replace(/\.$/, '');
    if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(cleanTsHost)) {
      cleanTsHost = `${cleanTsHost}.${verifiedTailnet}`;
    } else if (!cleanTsHost.endsWith(`.${verifiedTailnet}`)) {
      return null;
    }
  }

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
  const seenUncs = new Set();
  const safe = [];

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const letter = validateDriveLetter(raw.letter, { allowUnc: true });
    const uncPath = validateUncPath(raw.uncPath);
    if (!letter || !uncPath) continue;
    const normUnc = normalizeUncPath(uncPath);
    if (seenUncs.has(normUnc)) continue;
    if (letter !== 'UNC' && seenLetters.has(letter)) continue;
    seenUncs.add(normUnc);
    if (letter !== 'UNC') seenLetters.add(letter);

    const suffix = letter === 'UNC'
      ? normUnc.replace(/[^a-z0-9]+/g, '-').slice(-24)
      : letter[0].toLowerCase();
    const id = String(raw.id || `smb-${suffix}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    const label = String(raw.label || '').trim().slice(0, 80);
    const username = String(raw.username || '').trim().replace(/[\r\n]/g, '').slice(0, 96);

    safe.push({
      id: id || `smb-${suffix}`,
      label: label || (letter === 'UNC' ? sanitizeShortcutName('', uncPath) : `Unidad ${letter}`),
      letter,
      uncPath,
      username,
      autoMount: Boolean(raw.autoMount),
      readOnlyHint: raw.readOnlyHint === undefined ? true : Boolean(raw.readOnlyHint),
    });

    if (safe.length >= 40) break;
  }

  return safe;
}

let prevCpuSample = null;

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

  let cpuPercent = 0;
  if (prevCpuSample && tickTotal > prevCpuSample.tickTotal) {
    const deltaTicks = tickTotal - prevCpuSample.tickTotal;
    const deltaIdle = Math.max(0, idleTotal - prevCpuSample.idleTotal);
    cpuPercent = Math.min(100, Math.max(0, Math.round(((deltaTicks - deltaIdle) / deltaTicks) * 100)));
  } else if (tickTotal > 0) {
    cpuPercent = Math.min(100, Math.max(0, Math.round(((tickTotal - idleTotal) / tickTotal) * 100)));
  }
  prevCpuSample = { idleTotal, tickTotal };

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

let tailscaleCache = { at: 0, value: null };
let tailscaleInFlight = null;

function invalidateTailscaleCache() {
  tailscaleCache = { at: 0, value: null };
}

function getTailscaleCliPath() {
  const programFiles = process.env.ProgramW6432 || process.env.ProgramFiles || 'C:\\Program Files';
  const executable = path.join(programFiles, 'Tailscale', 'tailscale.exe');
  return fs.existsSync(executable) ? executable : null;
}

async function getTailscaleEnrollmentStatus() {
  const executable = process.platform === 'win32' && getTailscaleCliPath();
  if (!executable) return { installed: false };
  const options = { timeout: 5000, windowsHide: true, maxBuffer: 256 * 1024 };
  try {
    const { stdout } = await execFileAsync(executable, ['status', '--json', '--peers=false'], options);
    const status = JSON.parse(stdout);
    const backendState = typeof status.BackendState === 'string' ? status.BackendState : '';
    const tailnetDnsSuffix = status.CurrentTailnet?.MagicDNSSuffix || status.MagicDNSSuffix || null;
    const ip = status.Self?.TailscaleIPs?.find((value) => isTailscaleIp(value)) || null;
    let canEnroll = false;
    if (tailnetDnsSuffix || backendState === 'NeedsLogin') {
      const prefs = await execFileAsync(executable, ['debug', 'prefs'], options);
      const controlUrl = JSON.parse(prefs.stdout)?.ControlURL;
      const officialControlUrls = ['', 'https://controlplane.tailscale.com', 'https://login.tailscale.com'];
      if (typeof controlUrl !== 'string' || !officialControlUrls.includes(controlUrl.replace(/\/$/, ''))) {
        return { installed: true, backendState: 'CustomControl', canEnroll: false };
      }
    }
    if (!tailnetDnsSuffix && backendState === 'NeedsLogin' && !ip) {
      const profiles = await execFileAsync(executable, ['switch', '--list', '--json'], options);
      const accounts = JSON.parse(profiles.stdout);
      canEnroll = Array.isArray(accounts) && accounts.every((account) => account?.selected === false);
    }
    return { installed: true, backendState, tailnetDnsSuffix, ip, canEnroll };
  } catch {
    // A missing or unresponsive service cannot establish the network identity.
    return { installed: true, backendState: 'Unavailable', canEnroll: false };
  }
}

async function runTailscaleUp({ authKey = '' } = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Tailscale CLI automático solo está disponible en Windows.' };
  }
  const cleanKey = authKey ? sanitizeTailscaleAuthKey(authKey) : '';
  if (authKey && !cleanKey) {
    return { ok: false, message: 'Auth Key inválida. Debe iniciar con tskey-auth-...' };
  }
  try {
    const options = { timeout: 27_000, windowsHide: true };
    const executable = getTailscaleCliPath();
    if (cleanKey) {
      if (!executable) throw new Error('Tailscale no está instalado en la ubicación de Windows.');
      // Tailscale reads file: paths with os.ReadFile, including Windows named pipes.
      await withWindowsAuthKeyPipe(cleanKey, (pipePath) => execFileAsync(executable,
        ['up', `--auth-key=file:${pipePath}`, '--unattended', '--timeout=25s'], options));
    } else {
      await execFileAsync(executable || 'tailscale', ['up'], options);
    }
    return { ok: true, usedAuthKey: Boolean(cleanKey) };
  } catch {
    return {
      ok: false,
      usedAuthKey: Boolean(cleanKey),
      message: 'Tailscale no pudo iniciar la conexión. Revisa el estado de la aplicación de Tailscale e inténtalo de nuevo.',
    };
  } finally {
    invalidateTailscaleCache();
  }
}

async function waitForTailscaleOnline({ timeoutMs = 60_000, pollIntervalMs = 2500 } = {}) {
  const deadline = Date.now() + Math.max(5_000, timeoutMs);
  while (Date.now() < deadline) {
    const status = await getTailscaleStatus({ forceRefresh: true });
    if (status?.online) {
      return status;
    }
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }
  return getTailscaleStatus({ forceRefresh: true });
}

async function getTailscaleStatus({ forceRefresh = false } = {}) {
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
  if (!forceRefresh && tailscaleCache.value && Date.now() - tailscaleCache.at < 15_000) {
    return tailscaleCache.value;
  }
  if (tailscaleInFlight) return tailscaleInFlight;

  tailscaleInFlight = (async () => {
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
      const result = {
        installed: true,
        online: backendState === 'Running' || Boolean(ipv4),
        ip: ipv4 || null,
        backendState: backendState || null,
        tailnetName: parsed?.CurrentTailnet?.Name || null,
        peerCount: peers,
      };
      tailscaleCache = { at: Date.now(), value: result };
      return result;
    } catch {
      const fallback = {
        installed: Boolean(summary.tailscaleIp),
        online: summary.tailscaleConnected,
        ip: summary.tailscaleIp,
        backendState: summary.tailscaleConnected ? 'InterfaceUp' : 'Unavailable',
        tailnetName: null,
        peerCount: 0,
      };
      tailscaleCache = { at: Date.now(), value: fallback };
      return fallback;
    } finally {
      tailscaleInFlight = null;
    }
  })();

  return tailscaleInFlight;
}

let smbMappingsCache = { at: 0, value: null };
let smbMappingsInFlight = null;

function invalidateSmbMappingsCache() {
  smbMappingsCache = { at: 0, value: null };
}

async function listActiveSmbMappings({ forceRefresh = false } = {}) {
  if (process.platform !== 'win32') return [];
  if (!forceRefresh && smbMappingsCache.value && Date.now() - smbMappingsCache.at < 8_000) {
    return smbMappingsCache.value;
  }
  if (smbMappingsInFlight) return smbMappingsInFlight;

  smbMappingsInFlight = (async () => {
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
      if (!trimmed) {
        smbMappingsCache = { at: Date.now(), value: [] };
        return [];
      }
      const parsed = JSON.parse(trimmed);
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      const mapped = rows
        .filter((r) => r && r.LocalPath)
        .map((r) => ({
          letter: String(r.LocalPath || '').trim().toUpperCase(),
          uncPath: String(r.RemotePath || '').trim(),
          status: String(r.Status || 'OK').trim(),
        }));
      smbMappingsCache = { at: Date.now(), value: mapped };
      return mapped;
    } catch {
      return [];
    } finally {
      smbMappingsInFlight = null;
    }
  })();

  return smbMappingsInFlight;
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
    invalidateSmbMappingsCache();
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
    invalidateSmbMappingsCache();
    return { ok: true, letter: validLetter, message: `Unidad ${validLetter} desmontada.` };
  } catch (err) {
    const rawMsg = String(err?.stderr || err?.message || 'No se pudo desmontar la unidad SMB.').trim();
    return { ok: false, letter: validLetter, message: rawMsg.slice(0, 240) };
  }
}

async function getUsedDriveLettersFromSystem() {
  const used = new Set(['A:', 'B:', 'C:', 'D:']);
  if (process.platform !== 'win32') return used;
  try {
    for (const letter of ALL_ASSIGNABLE_LETTERS) {
      if (fs.existsSync(`${letter}\\`)) {
        used.add(letter);
      }
    }
    const activeMappings = await listActiveSmbMappings();
    for (const m of activeMappings) {
      const cleaned = String(m?.letter || '').trim().toUpperCase().replace(/:$/, '');
      if (/^[A-Z]$/.test(cleaned)) used.add(`${cleaned}:`);
    }
  } catch {
    // Keep reserved defaults
  }
  return used;
}

async function mountSmbShortcut({ uncPath, label = '', username = '', password = '', shortcutDir = null }) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'El montaje SMB solo está disponible en Windows.' };
  }
  const validUnc = validateUncPath(uncPath);
  if (!validUnc) {
    return { ok: false, message: 'Ruta UNC inválida. Usa el formato \\\\servidor\\carpeta.' };
  }

  const host = extractUncHost(validUnc);
  if (username && password && host) {
    await saveSmbCredentialLocal(host, username, password);
  }

  const targetDir = shortcutDir || getShortcutFolderDir();
  fs.mkdirSync(targetDir, { recursive: true });
  const shortcutName = sanitizeShortcutName(label, validUnc);
  const shortcutPath = path.join(targetDir, `${shortcutName}.lnk`);

  const script = [
    '$ErrorActionPreference = "Stop"',
    'try { New-SmbMapping -RemotePath $env:VC_UNC -Persistent $true -ErrorAction SilentlyContinue | Out-Null } catch {}',
    'if (-not (Test-Path -LiteralPath $env:VC_UNC)) { throw ("No se pudo acceder a " + $env:VC_UNC) }',
    '$ws = New-Object -ComObject WScript.Shell',
    '$sc = $ws.CreateShortcut($env:VC_SHORTCUT_PATH)',
    '$sc.TargetPath = $env:VC_UNC',
    '$sc.Description = "Visual Corp Disco Compartido"',
    '$sc.Save()',
    'Write-Output "SHORTCUT_READY"',
  ].join('; ');

  try {
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      timeout: 15000,
      windowsHide: true,
      env: {
        ...process.env,
        VC_UNC: validUnc,
        VC_SHORTCUT_PATH: shortcutPath,
      },
    });
    return {
      ok: true,
      letter: 'UNC',
      shortcutMode: true,
      shortcutPath,
      uncPath: validUnc,
      message: `Conectado sin letra en acceso directo (${shortcutName}).`,
    };
  } catch (err) {
    const rawMsg = String(err?.stderr || err?.message || 'No se pudo crear el acceso directo SMB.').trim();
    return { ok: false, letter: 'UNC', uncPath: validUnc, message: rawMsg.slice(0, 240) };
  }
}

async function mountSmbDriveSmart({
  letter = 'Z:',
  uncPath,
  alternateUncs = [],
  label = '',
  username = '',
  password = '',
  persistent = true,
  allowAutoLetter = true,
  allowShortcutFallback = true,
}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'El montaje SMB solo está disponible en Windows.' };
  }
  const validUnc = validateUncPath(uncPath);
  if (!validUnc) {
    return { ok: false, message: 'Ruta UNC inválida. Usa el formato \\\\servidor\\carpeta.' };
  }
  const requestedLetter = validateDriveLetter(letter, { allowUnc: true }) || 'Z:';
  const allTargetUncs = [validUnc, ...(Array.isArray(alternateUncs) ? alternateUncs : [])].filter(Boolean);

  const [activeMappings, usedLetters] = await Promise.all([
    listActiveSmbMappings(),
    getUsedDriveLettersFromSystem(),
  ]);

  const existing = findExistingMappingForShare({ targetUncs: allTargetUncs, activeMappings });
  if (existing && existing.healthy) {
    return {
      ok: true,
      alreadyMounted: true,
      reused: true,
      letter: existing.letter,
      uncPath: existing.uncPath,
      message:
        existing.letter === 'UNC'
          ? `Ya estaba conectado sin letra (${existing.uncPath}).`
          : `Ya estaba montado en ${existing.letter} (sin duplicar).`,
    };
  }

  if (existing && !existing.healthy && existing.letter && existing.letter !== 'UNC') {
    await unmountSmbDrive(existing.letter).catch(() => {});
    usedLetters.delete(existing.letter);
  }

  if (requestedLetter === 'UNC') {
    return mountSmbShortcut({ uncPath: validUnc, label, username, password });
  }

  let targetLetter = requestedLetter;
  let reassignedLetter = false;
  if (usedLetters.has(requestedLetter)) {
    if (!allowAutoLetter) {
      return {
        ok: false,
        letter: requestedLetter,
        uncPath: validUnc,
        message: `La letra ${requestedLetter} ya está ocupada en esta PC.`,
      };
    }
    const nextFree = findNextAvailableDriveLetter(usedLetters, requestedLetter);
    if (nextFree) {
      targetLetter = nextFree;
      reassignedLetter = true;
    } else if (allowShortcutFallback) {
      const scRes = await mountSmbShortcut({ uncPath: validUnc, label, username, password });
      if (scRes.ok) {
        return {
          ...scRes,
          noFreeLettersFallback: true,
          message: `Sin letras libres (E:–Z:): conectado sin letra en ${scRes.shortcutPath}.`,
        };
      }
      return scRes;
    } else {
      return {
        ok: false,
        noFreeLetters: true,
        message: 'No quedan letras libres (E:–Z:). Activa el modo Sin letra (Acceso directo).',
      };
    }
  }

  const res = await mountSmbDrive({
    letter: targetLetter,
    uncPath: validUnc,
    username,
    password,
    persistent,
  });

  if (res.ok && reassignedLetter) {
    return {
      ...res,
      reassignedLetter: true,
      originalLetter: requestedLetter,
      message: `${requestedLetter} estaba ocupada; montado automáticamente en ${targetLetter}.`,
    };
  }
  return res;
}

module.exports = {
  ALL_ASSIGNABLE_LETTERS,
  isTailscaleIp,
  detectLocalNetworkSummary,
  sanitizeCorporateEmail,
  sanitizeTailscaleAuthKey,
  validateDriveLetter,
  normalizeUncPath,
  getShortcutFolderDir,
  sanitizeShortcutName,
  findExistingMappingForShare,
  findNextAvailableDriveLetter,
  validateUncPath,
  extractUncHost,
  resolveShareUncPath,
  sanitizeSmbMounts,
  getLiveSystemMetrics,
  getSystemDriveSpace,
  getTailscaleStatus,
  getTailscaleEnrollmentStatus,
  invalidateTailscaleCache,
  runTailscaleUp,
  waitForTailscaleOnline,
  listActiveSmbMappings,
  getUsedDriveLettersFromSystem,
  saveSmbCredentialLocal,
  mountSmbDrive,
  mountSmbShortcut,
  mountSmbDriveSmart,
  unmountSmbDrive,
};
