const os = require('node:os');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const { withWindowsAuthKeyPipe } = require('./tailscale-key-pipe');
const { isWindowsDriveStatusHealthy, translateWindowsSystemError } = require('./locale-parser');

const execFileAsync = promisify(execFile);

function checkTcpPort(host, port = 445, timeoutMs = 2000) {
  const cleanHost = String(host || '').trim();
  const portNum = Math.max(1, Math.min(65535, Math.round(Number(port) || 445)));
  const timeout = Math.max(200, Math.min(10000, Math.round(Number(timeoutMs) || 2000)));
  if (!cleanHost) {
    return Promise.resolve({ reachable: false, host: '', port: portNum, latencyMs: 0, error: 'Host vacío' });
  }
  const startedAt = Date.now();
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (reachable, errorMsg = '') => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // Ignore socket cleanup failure
      }
      resolve({
        reachable,
        host: cleanHost,
        port: portNum,
        latencyMs: Date.now() - startedAt,
        error: errorMsg,
      });
    };
    socket.setTimeout(timeout);
    socket.once('connect', () => finish(true, ''));
    socket.once('timeout', () => finish(false, `Tiempo de espera agotado (${timeout} ms) al puerto ${portNum}`));
    socket.once('error', (err) => finish(false, err?.code || err?.message || 'Error TCP'));
    try {
      socket.connect(portNum, cleanHost);
    } catch (err) {
      finish(false, err?.message || 'Error al abrir socket');
    }
  });
}

function isWin11SmbGuestOrSigningError(rawMsg) {
  const low = String(rawMsg || '').toLowerCase();
  if (!low) return false;
  return (
    low.includes('insecure guest')
    || /\b3227320323\b/.test(low)
    || /\b1272\b/.test(low)
    || low.includes('guest access')
    || low.includes('invitados no autenticados')
    || low.includes('directivas de la organización')
    || low.includes('organization\'s security policies')
    || low.includes('security signature')
    || low.includes('signing')
    || low.includes('firma smb')
    || low.includes('firma de seguridad')
  );
}

function translateWindowsSmbError(rawMsg) {
  const msg = String(rawMsg || '').trim();
  const low = msg.toLowerCase();
  if (!msg) return 'No se pudo conectar al recurso compartido de Windows.';
  if (isWin11SmbGuestOrSigningError(low)) {
    return 'Windows 11 bloqueó el acceso SMB sin firma o de invitado (Error 1272/3227320323). Ingresa el usuario/clave Windows del servidor en Bóveda o acepta habilitar compatibilidad SMB.';
  }
  const translated = translateWindowsSystemError(msg);
  if (translated) return translated;
  return msg.slice(0, 240);
}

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

function normalizeHttpOrUncMatch(rawPath) {
  const s = String(rawPath || '').trim();
  if (!s) return '';
  const httpMatch = s.match(/^https?:\/\/([^/:]+)(?::(\d+))?(\/.*)?$/i);
  if (httpMatch) {
    const host = httpMatch[1].toLowerCase();
    const portPart = httpMatch[2] ? `@${httpMatch[2]}` : '';
    const davPath = (httpMatch[3] || '').replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
    return `\\\\${host}${portPart}${davPath}`;
  }
  return s.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
}

function findExistingMappingForShare({ targetUncs = [], activeMappings = [] } = {}) {
  const normalizedTargets = new Set();
  for (const rawTarget of Array.isArray(targetUncs) ? targetUncs : []) {
    const uncNorm = normalizeUncPath(rawTarget);
    if (uncNorm) normalizedTargets.add(uncNorm);
    const httpOrUnc = normalizeHttpOrUncMatch(rawTarget);
    if (httpOrUnc) normalizedTargets.add(httpOrUnc);
  }
  if (!normalizedTargets.size || !Array.isArray(activeMappings)) return null;

  for (const mapping of activeMappings) {
    if (!mapping || !mapping.uncPath) continue;
    const normActive = normalizeHttpOrUncMatch(mapping.uncPath);
    if (!normActive) continue;

    let matched = normalizedTargets.has(normActive);
    if (!matched) {
      const davMatch = normActive.match(/@\d+\\(?:davwwwroot\\)?(webdav(?:-share\\([^\\]+))?)$/i);
      if (davMatch) {
        const slug = String(davMatch[2] || '').toLowerCase();
        for (const t of normalizedTargets) {
          if (slug) {
            if (t.endsWith(`\\${slug}`) || t.endsWith(`\\webdav-share\\${slug}`)) {
              matched = true;
              break;
            }
          } else if (t.endsWith('\\webdav') || t.includes('artes')) {
            matched = true;
            break;
          }
        }
      }
    }
    if (!matched) continue;

    const statusStr = String(mapping.status || '').trim();
    return {
      letter: String(mapping.letter || '').trim().toUpperCase() || 'UNC',
      uncPath: mapping.uncPath,
      status: statusStr || 'OK',
      healthy: isWindowsDriveStatusHealthy(statusStr),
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

async function runTailscaleUp({ authKey = '', oauthTag = 'tag:visualcorp', forceReauth = false } = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Tailscale CLI automático solo está disponible en Windows.' };
  }
  const cleanKey = authKey ? sanitizeTailscaleAuthKey(authKey) : '';
  if (authKey && !cleanKey) {
    return { ok: false, message: 'Auth Key inválida. Debe iniciar con tskey-auth-... o tskey-client-...' };
  }
  const cleanTag = typeof oauthTag === 'string' && /^tag:[a-z0-9][a-z0-9-]{0,48}$/i.test(oauthTag.trim())
    ? oauthTag.trim()
    : 'tag:visualcorp';
  try {
    const options = { timeout: 27_000, windowsHide: true };
    const executable = getTailscaleCliPath();
    if (cleanKey) {
      if (!executable) throw new Error('Tailscale no está instalado en la ubicación de Windows.');
      const args = ['up', `--auth-key=file:${'__PIPE__'}`, '--unattended', '--timeout=25s'];
      if (cleanKey.startsWith('tskey-client-')) {
        args.push(`--advertise-tags=${cleanTag}`);
      }
      if (forceReauth) {
        args.push('--force-reauth');
      }
      // Tailscale reads file: paths with os.ReadFile, including Windows named pipes.
      await withWindowsAuthKeyPipe(cleanKey, (pipePath) => execFileAsync(
        executable,
        args.map((arg) => (arg.includes('__PIPE__') ? `--auth-key=file:${pipePath}` : arg)),
        options
      ));
    } else {
      await execFileAsync(executable || 'tailscale', ['up'], options);
    }
    return { ok: true, usedAuthKey: Boolean(cleanKey) };
  } catch (err) {
    const detail = String(err?.stderr || err?.message || '')
      .replace(/tskey-[A-Za-z0-9_-]+/g, 'tskey-***')
      .trim()
      .slice(0, 180);
    return {
      ok: false,
      usedAuthKey: Boolean(cleanKey),
      message: detail
        ? `Tailscale no pudo iniciar la conexión: ${detail}`
        : 'Tailscale no pudo iniciar la conexión. Revisa el estado de la aplicación de Tailscale e inténtalo de nuevo.',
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

function parseNetUseOutput(rawStdout) {
  const lines = String(rawStdout || '').split(/\r?\n/);
  const rows = [];
  for (const rawLine of lines) {
    const m = rawLine.match(/^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ\s]{0,20}?)\s*([A-Z]:)\s+(\\\\[^\r\n]+)$/i);
    if (!m) continue;
    const rawStatus = String(m[1] || '').trim();
    const letter = String(m[2] || '').trim().toUpperCase();
    let uncPath = String(m[3] || '')
      .replace(/\s{2,}(?:Microsoft\s+Windows\s+Network|Red\s+de\s+Microsoft\s+Windows|Web\s+Client\s+Network|Red\s+de\s+Web\s+Client|Cliente\s+Web|WinFsp\.Np|VirtualBox.*|VMware.*)$/i, '')
      .replace(/\s{3,}.*$/, '')
      .trim();
    if (!letter || !uncPath) continue;
    rows.push({
      letter,
      uncPath,
      status: rawStatus || 'OK',
    });
  }
  return rows;
}

async function listActiveSmbMappings({ forceRefresh = false } = {}) {
  if (process.platform !== 'win32') return [];
  if (!forceRefresh && smbMappingsCache.value && Date.now() - smbMappingsCache.at < 12_000) {
    return smbMappingsCache.value;
  }
  if (smbMappingsInFlight) return smbMappingsInFlight;

  smbMappingsInFlight = (async () => {
    try {
      const { stdout } = await execFileAsync(
        'net.exe',
        ['use'],
        { timeout: 3000, windowsHide: true, maxBuffer: 512 * 1024 },
      );
      const mapped = parseNetUseOutput(stdout);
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

async function clearHostSmbSessions(host) {
  const safeHost = String(host || '').trim();
  if (process.platform !== 'win32' || !safeHost || /[;|&`$"'<>\r\n]/.test(safeHost)) return false;
  try {
    await execFileAsync('net.exe', ['use', `\\\\${safeHost}`, '/delete', '/y'], {
      timeout: 8000,
      windowsHide: true,
    });
    invalidateSmbMappingsCache();
    return true;
  } catch {
    // Also clean wildcard IPC$/share entries targeting that host if exact root match failed
    try {
      await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Get-SmbConnection -ServerName $env:VC_HOST -ErrorAction SilentlyContinue | ForEach-Object { net use ("\\\\" + $env:VC_HOST + "\\" + $_.ShareName) /delete /y 2>$null }',
        ],
        {
          timeout: 8000,
          windowsHide: true,
          env: { ...process.env, VC_HOST: safeHost },
        }
      );
      invalidateSmbMappingsCache();
    } catch {
      // Ignore cleanup failure
    }
    return false;
  }
}

async function enableWin11SmbClientCompat() {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Solo disponible en Windows.' };
  }
  const innerPs = [
    '$ErrorActionPreference = "Stop"',
    'Set-SmbClientConfiguration -EnableInsecureGuestLogons $true -RequireSecuritySignature $false -Force',
    "$regPath = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters'",
    'if (-not (Test-Path $regPath)) { New-Item -Path $regPath -Force | Out-Null }',
    "New-ItemProperty -Path $regPath -Name 'AllowInsecureGuestAuth' -PropertyType DWord -Value 1 -Force | Out-Null",
  ].join('; ');
  const encodedInner = Buffer.from(innerPs, 'utf16le').toString('base64');
  const outerPs = [
    '$ErrorActionPreference = "Stop"',
    '$id = [Security.Principal.WindowsIdentity]::GetCurrent()',
    '$isAdmin = ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
    `\$cmdArgs = @('-NoProfile', '-NonInteractive', '-EncodedCommand', '${encodedInner}')`,
    'if ($isAdmin) { & powershell.exe @cmdArgs; exit $LASTEXITCODE }',
    "$p = Start-Process -FilePath 'powershell.exe' -ArgumentList $cmdArgs -Verb RunAs -WindowStyle Hidden -Wait -PassThru",
    'if ($null -ne $p.ExitCode) { exit [int]$p.ExitCode } else { exit 0 }',
  ].join('; ');

  try {
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', outerPs], {
      timeout: 35000,
      windowsHide: true,
    });
    invalidateSmbMappingsCache();
    return { ok: true, message: 'Compatibilidad SMB para Windows 11 habilitada.' };
  } catch (err) {
    return { ok: false, message: String(err?.stderr || err?.message || 'No se pudo habilitar compatibilidad SMB (se requiere Administrador).').trim().slice(0, 220) };
  }
}

async function mountSmbDrive({ letter, uncPath, username = '', password = '', persistent = true, autoEnableWin11GuestCompat = true }) {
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
    'if ($existing) { if ($existing.RemotePath.TrimEnd("\\") -ieq $env:VC_UNC.TrimEnd("\\") -and ([string]$existing.Status) -match "^(OK|Connected|Conectado|Available|Disponible|0)$") { Write-Output "ALREADY_MOUNTED"; exit 0 }; throw "La letra ya esta asignada a otro recurso o su conexion no esta activa. Elige otra letra." }',
    'if (Test-Path -LiteralPath ($env:VC_DRIVE + "\\")) { throw "La letra ya esta ocupada. Elige otra letra." }',
    `New-SmbMapping -LocalPath $env:VC_DRIVE -RemotePath $env:VC_UNC -Persistent ${persistentFlag} | Out-Null`,
    'Write-Output "MOUNTED"',
  ].join('; ');

  const attemptMount = () => execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    timeout: 30000,
    windowsHide: true,
    env: {
      ...process.env,
      VC_DRIVE: validLetter,
      VC_UNC: validUnc,
    },
  });

  try {
    await attemptMount();
    invalidateSmbMappingsCache();
    return { ok: true, letter: validLetter, uncPath: validUnc, message: `Unidad ${validLetter} montada correctamente.` };
  } catch (err) {
    const rawMsg = String(err?.stderr || err?.message || 'No se pudo montar la unidad SMB.').trim();
    const isSessionConflict = /1219|multiple connections|sesi[oó]n anterior/i.test(rawMsg);
    if (isSessionConflict && host) {
      await clearHostSmbSessions(host);
      try {
        await attemptMount();
        invalidateSmbMappingsCache();
        return {
          ok: true,
          letter: validLetter,
          uncPath: validUnc,
          recoveredFrom1219: true,
          message: `Unidad ${validLetter} montada tras limpiar sesión previa colgada.`,
        };
      } catch (retryErr) {
        const retryMsg = String(retryErr?.stderr || retryErr?.message || rawMsg).trim();
        return { ok: false, letter: validLetter, uncPath: validUnc, message: translateWindowsSmbError(retryMsg) };
      }
    }
    if (!username && !password && autoEnableWin11GuestCompat && isWin11SmbGuestOrSigningError(rawMsg)) {
      const compatRes = await enableWin11SmbClientCompat();
      if (compatRes?.ok) {
        try {
          await attemptMount();
          invalidateSmbMappingsCache();
          return {
            ok: true,
            letter: validLetter,
            uncPath: validUnc,
            recoveredFromWin11GuestBlock: true,
            message: `Unidad ${validLetter} montada tras habilitar compatibilidad SMB en Windows 11.`,
          };
        } catch (compatRetryErr) {
          const compatRetryMsg = String(compatRetryErr?.stderr || compatRetryErr?.message || rawMsg).trim();
          return { ok: false, letter: validLetter, uncPath: validUnc, message: translateWindowsSmbError(compatRetryMsg) };
        }
      }
    }
    return { ok: false, letter: validLetter, uncPath: validUnc, message: translateWindowsSmbError(rawMsg) };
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

let usedDriveLettersCache = { at: 0, letters: [] };

async function getUsedDriveLettersFromSystem() {
  const used = new Set(['A:', 'B:', 'C:', 'D:']);
  if (process.platform !== 'win32') return used;
  try {
    const now = Date.now();
    let sysLetters = usedDriveLettersCache.letters;
    if (now - usedDriveLettersCache.at >= 15_000) {
      let loaded = false;
      try {
        const { stdout } = await execFileAsync(
          'fsutil.exe',
          ['fsinfo', 'drives'],
          { timeout: 2000, windowsHide: true }
        );
        const matches = String(stdout || '').match(/\b[A-Z]:(?=\\)/gi) || [];
        if (matches.length > 0) {
          sysLetters = matches.map((d) => d.toUpperCase());
          usedDriveLettersCache = { at: Date.now(), letters: sysLetters };
          loaded = true;
        }
      } catch {
        // Fallback below if fsutil is restricted for non-admin
      }
      if (!loaded) {
        try {
          const { stdout } = await execFileAsync(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-Command', '[System.IO.DriveInfo]::GetDrives() | ForEach-Object { $_.Name.Substring(0,2) }'],
            { timeout: 3000, windowsHide: true }
          );
          sysLetters = String(stdout || '')
            .split(/\r?\n/)
            .map((line) => line.trim().toUpperCase())
            .filter((d) => /^[A-Z]:$/.test(d));
          usedDriveLettersCache = { at: Date.now(), letters: sysLetters };
        } catch {
          // Keep activeMappings fallback below
        }
      }
    }
    for (const d of sysLetters) {
      used.add(d);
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
    await mirrorDriveToUserSessionAsync({
      driveLetter: existing.letter,
      targetPath: existing.uncPath,
      label,
      user: username,
      password,
      persistent,
    }).catch(() => {});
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

  if (res.ok) {
    await mirrorDriveToUserSessionAsync({
      driveLetter: targetLetter,
      targetPath: validUnc,
      label,
      user: username,
      password,
      persistent,
    }).catch(() => {});
  }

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

async function resolveBestShareRoute(
  share,
  { lanTimeoutMs = 450, tailscaleTimeoutMs = 2200, verifiedTailnet = null } = {}
) {
  const base = resolveShareUncPath(share, Boolean(verifiedTailnet), { verifiedTailnet });
  if (!base) {
    return { reachable: false, mode: 'none', resolved: null, reason: 'Definición de disco incompleta.' };
  }
  const lanHost = base.lanUnc ? extractUncHost(base.lanUnc) : null;
  const tsHost = base.tailscaleUnc ? extractUncHost(base.tailscaleUnc) : null;

  if (!verifiedTailnet && lanHost && base.lanUnc) {
    const lanProbe = await checkTcpPort(lanHost, 445, lanTimeoutMs);
    if (lanProbe.reachable) {
      return {
        reachable: true,
        mode: 'lan',
        latencyMs: lanProbe.latencyMs,
        preferTailscale: false,
        resolved: { ...base, primaryUnc: base.lanUnc, fallbackUnc: base.tailscaleUnc },
        reason: `LAN ${lanHost}:445 accesible (${lanProbe.latencyMs} ms)`,
      };
    }
  }

  if (tsHost && base.tailscaleUnc) {
    const tsProbe = await checkTcpPort(tsHost, 445, tailscaleTimeoutMs);
    if (tsProbe.reachable) {
      return {
        reachable: true,
        mode: 'tailscale',
        latencyMs: tsProbe.latencyMs,
        preferTailscale: true,
        resolved: { ...base, primaryUnc: base.tailscaleUnc, fallbackUnc: verifiedTailnet ? null : base.lanUnc },
        reason: `Tailscale ${tsHost}:445 accesible (${tsProbe.latencyMs} ms)`,
      };
    }
  }

  return {
    reachable: false,
    mode: 'none',
    preferTailscale: Boolean(tsHost && !lanHost),
    resolved: base,
    reason: `Puerto SMB 445 no respondió en ${[lanHost, tsHost].filter(Boolean).join(' ni ')}`,
  };
}

async function runDiskPreflightDiagnostics({ shares = [], activeMappings = [], tailscaleStatus = null } = {}) {
  const netSummary = detectLocalNetworkSummary();
  const hasLanIp = Array.isArray(netSummary?.lanIps) && netSummary.lanIps.length > 0;
  const ts = tailscaleStatus || await getTailscaleStatus();
  const mappings = Array.isArray(activeMappings) && activeMappings.length ? activeMappings : await listActiveSmbMappings();

  const step1Network = {
    id: 'network',
    label: '1. Red local / Internet',
    status: hasLanIp || ts?.online ? 'ok' : 'error',
    detail: hasLanIp
      ? `IP local activa: ${netSummary.lanIps[0].address}`
      : 'Sin adaptador LAN/Wi-Fi activo.',
  };

  const step2Tailscale = {
    id: 'tailscale',
    label: '2. Túnel Tailscale',
    status: ts?.online ? 'ok' : (ts?.installed ? 'warn' : 'warn'),
    detail: ts?.online
      ? `Conectado (${ts.ip || '100.x'})`
      : ts?.installed
        ? `Tailscale instalado pero inactivo (${ts.backendState || 'Stopped'}). Si estás fuera de la oficina, conéctalo.`
        : 'Tailscale no instalado (necesario solo fuera de la oficina).',
  };

  const shareRoutes = [];
  for (const share of Array.isArray(shares) ? shares.slice(0, 8) : []) {
    const route = await resolveBestShareRoute(share);
    shareRoutes.push({
      id: share.id || null,
      label: share.name || share.share_name || 'Disco',
      letter: share.default_letter || 'W:',
      reachable: route.reachable,
      mode: route.mode,
      detail: route.reason,
    });
  }

  const reachableCount = shareRoutes.filter((r) => r.reachable).length;
  const step3Smb = {
    id: 'smb_ports',
    label: '3. Acceso a servidores (puerto 445)',
    status: shareRoutes.length === 0 ? 'warn' : reachableCount === shareRoutes.length ? 'ok' : reachableCount > 0 ? 'warn' : 'error',
    detail: shareRoutes.length === 0
      ? 'Aún no hay discos de empresa registrados en Supabase.'
      : `${reachableCount}/${shareRoutes.length} servidores responden al puerto SMB 445.`,
    shares: shareRoutes,
  };

  const healthyMounts = mappings.filter((m) => !m.status || /^ok$/i.test(m.status));
  const step4Mounts = {
    id: 'mounts',
    label: '4. Discos montados en Windows',
    status: healthyMounts.length > 0 ? 'ok' : mappings.length > 0 ? 'warn' : 'error',
    detail: healthyMounts.length > 0
      ? `${healthyMounts.length} unidad(es) activas (${healthyMounts.map((m) => m.letter).join(', ')})`
      : mappings.length > 0
        ? 'Hay unidades registradas pero sin conexión activa.'
        : 'No hay discos SMB montados todavía en esta PC.',
  };

  return {
    checkedAt: new Date().toISOString(),
    steps: [step1Network, step2Tailscale, step3Smb, step4Mounts],
    overallOk: step1Network.status === 'ok' && (step3Smb.status === 'ok' || step4Mounts.status === 'ok'),
  };
}

function psSingleQuote(value) {
  return `'${String(value || '').replace(/'/g, "''")}'`;
}

async function shareLocalFolderOverSmb({ folderPath, shareName } = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Compartir carpetas SMB solo está disponible en Windows.' };
  }
  const trimmedFolder = String(folderPath || '').trim().replace(/\//g, '\\').replace(/\\+$/, '');
  if (!trimmedFolder || /[;|&`"$<>\r\n]/.test(trimmedFolder)) {
    return { ok: false, message: 'Selecciona una carpeta local válida.' };
  }
  const cleanFolder = /^[A-Za-z]:$/.test(trimmedFolder) ? `${trimmedFolder}\\` : trimmedFolder;
  try {
    const stat = fs.statSync(cleanFolder);
    if (!stat.isDirectory()) {
      return { ok: false, message: 'La ruta seleccionada no es una carpeta.' };
    }
  } catch {
    return { ok: false, message: 'La carpeta seleccionada no existe en esta PC.' };
  }

  const folderBase = /^[A-Za-z]:\\?$/.test(cleanFolder)
    ? `Disco_${cleanFolder[0].toUpperCase()}`
    : (path.basename(cleanFolder) || 'VisualCorpShared');
  const rawInputShare = String(shareName || '').trim();
  const normalizedInputShare = /^[A-Za-z]:$/.test(rawInputShare)
    ? `Disco_${rawInputShare[0].toUpperCase()}`
    : rawInputShare;
  const rawShare = normalizedInputShare || folderBase;
  const cleanShare = rawShare.replace(/[\\/:*?"<>|;&`$\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64);
  if (!cleanShare) {
    return { ok: false, message: 'Nombre de carpeta compartida inválido.' };
  }

  const psScript = [
    `$ErrorActionPreference = 'Stop'`,
    `$sName = ${psSingleQuote(cleanShare)}`,
    `$sPath = ${psSingleQuote(cleanFolder)}`,
    `$driveRoot = ([System.IO.Path]::GetPathRoot($sPath)).TrimEnd('\\')`,
    `if ($driveRoot -match '^[A-Za-z]:$') {`,
    `  $diskInfo = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DeviceID='$driveRoot'" -ErrorAction SilentlyContinue`,
    `  if ($null -ne $diskInfo -and [int]$diskInfo.DriveType -eq 4) {`,
    `    throw ("NETWORK_DRIVE_UNSUPPORTED|" + $driveRoot + "|" + [string]$diskInfo.ProviderName)`,
    `  }`,
    `}`,
    `$everyoneAcct = (New-Object System.Security.Principal.SecurityIdentifier('S-1-1-0')).Translate([System.Security.Principal.NTAccount]).Value`,
    `$existing = Get-SmbShare -Name $sName -ErrorAction SilentlyContinue`,
    `if ($null -eq $existing) {`,
    `  New-SmbShare -Name $sName -Path $sPath -FullAccess $everyoneAcct | Out-Null`,
    `} else {`,
    `  Grant-SmbShareAccess -Name $sName -AccountName $everyoneAcct -AccessRight Full -Force | Out-Null`,
    `}`,
    `try { Enable-NetFirewallRule -DisplayGroup 'File and Printer Sharing' -ErrorAction SilentlyContinue | Out-Null } catch {}`,
    `try { Enable-NetFirewallRule -DisplayGroup 'Compartir archivos e impresoras' -ErrorAction SilentlyContinue | Out-Null } catch {}`,
  ].join('\n');

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  let sharedOk = false;
  let lastErr = '';
  try {
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { timeout: 15000, windowsHide: true },
    );
    sharedOk = true;
  } catch (err) {
    lastErr = String(err?.stderr || err?.message || '').trim();
    const netMatch = lastErr.match(/NETWORK_DRIVE_UNSUPPORTED\|([^|\r\n]+)\|([^\r\n]*)/);
    if (netMatch) {
      const drv = netMatch[1].trim();
      const prov = netMatch[2].trim();
      return {
        ok: false,
        message: `La unidad ${drv} es una unidad de red montada${prov ? ` (${prov})` : ''}, no un disco físico de esta PC. Windows solo permite compartir carpetas locales; compártela desde la PC donde está el disco físico.`,
      };
    }
    // Retry with elevation prompt when standard user lacks permission to create SMB shares
    if (/access|denied|denegado|privilege|privileg|administr/i.test(lastErr)) {
      const errLogPath = path.join(os.tmpdir(), `vc-smb-share-${Date.now()}.err.txt`);
      const elevatedPs = [
        psScript,
        `trap { $_ | Out-String | Set-Content -Path ${psSingleQuote(errLogPath)} -Encoding UTF8; exit 1 }`,
      ].join('\n');
      const elevatedEncoded = Buffer.from(
        `try {\n${psScript}\n} catch {\n  $_ | Out-String | Set-Content -Path ${psSingleQuote(errLogPath)} -Encoding UTF8\n  exit 1\n}`,
        'utf16le',
      ).toString('base64');
      try {
        const elevateCmd = `$p = Start-Process powershell.exe -ArgumentList @('-NoProfile','-NonInteractive','-EncodedCommand',${psSingleQuote(elevatedEncoded)}) -Verb RunAs -PassThru -Wait; exit $p.ExitCode`;
        await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', elevateCmd],
          { timeout: 60000, windowsHide: true },
        );
        sharedOk = true;
      } catch (elevErr) {
        let recorded = '';
        try {
          if (fs.existsSync(errLogPath)) recorded = fs.readFileSync(errLogPath, 'utf8').trim();
        } catch {}
        const rawElev = recorded || String(elevErr?.stderr || elevErr?.message || lastErr).trim();
        lastErr = /Command failed:/i.test(rawElev)
          ? 'Permiso UAC cancelado o Windows rechazó compartir la unidad raíz.'
          : rawElev.slice(0, 220);
      } finally {
        try { fs.rmSync(errLogPath, { force: true }); } catch {}
      }
    }
  }

  if (!sharedOk) {
    return {
      ok: false,
      message: `No se pudo compartir "${cleanShare}": ${lastErr || 'se requieren permisos de administrador en Windows.'}`,
    };
  }

  const netSummary = detectLocalNetworkSummary();
  const lanHost = Array.isArray(netSummary?.lanIps) && netSummary.lanIps.length
    ? netSummary.lanIps[0].address
    : os.hostname();
  const tailscaleHost = netSummary?.tailscaleIp || null;

  return {
    ok: true,
    shareName: cleanShare,
    folderPath: cleanFolder,
    lanHost,
    tailscaleHost,
    message: `Carpeta "${cleanShare}" compartida (${lanHost}${tailscaleHost ? ` / ${tailscaleHost}` : ''}).`,
  };
}

function sanitizeHostOrIp(raw) {
  const clean = String(raw || '').trim();
  if (!clean || clean.length > 253 || /[\r\n\s;|&`$"'<>]/.test(clean)) return '';
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(clean)) return clean;
  if (/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,251}$/.test(clean)) return clean;
  return '';
}

function getRustDeskCliPath() {
  if (process.platform !== 'win32') return '';
  const candidates = [
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'RustDesk', 'rustdesk.exe'),
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'RustDesk', 'rustdesk.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'RustDesk', 'rustdesk.exe'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Ignore permission errors
    }
  }
  return '';
}

function detectLocalRustDeskInstalled() {
  return Boolean(getRustDeskCliPath());
}

function detectLocalParsecPeerId() {
  if (process.platform !== 'win32') return '';
  const candidates = [
    process.env.APPDATA && path.join(process.env.APPDATA, 'Parsec', 'config.txt'),
    process.env.PROGRAMDATA && path.join(process.env.PROGRAMDATA, 'Parsec', 'config.txt'),
  ].filter(Boolean);
  for (const cfgPath of candidates) {
    try {
      if (!fs.existsSync(cfgPath)) continue;
      const content = fs.readFileSync(cfgPath, 'utf8');
      const m = content.match(/(?:^|\r?\n)\s*(?:host_peer_id|peer_id|server_id)\s*=\s*([A-Za-z0-9_-]{4,64})/i);
      if (m && m[1]) return m[1].trim();
    } catch {
      // Ignore unreadable Parsec config
    }
  }
  return '';
}

function buildRustDeskProvisionScript({ password = '' } = {}) {
  const cleanPass = String(password || '').replace(/[\r\n]/g, '').slice(0, 128);
  const lines = [
    `$ErrorActionPreference = 'Continue'`,
    `$rdPaths = @("$env:ProgramFiles\\RustDesk\\rustdesk.exe", "\${env:ProgramFiles(x86)}\\RustDesk\\rustdesk.exe", "$env:LOCALAPPDATA\\Programs\\RustDesk\\rustdesk.exe")`,
    `$rd = $rdPaths | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1`,
    `if (-not $rd) {`,
    `  Write-Output 'Instalando RustDesk vía WinGet...'`,
    `  winget install --id RustDesk.RustDesk --exact --silent --accept-package-agreements --accept-source-agreements | Out-Null`,
    `  Start-Sleep -Seconds 3`,
    `  $rd = $rdPaths | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1`,
    `}`,
    `try {`,
    `  $ruleName = 'VisualCorp-RustDesk-Tailscale'`,
    `  if (-not (Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue)) {`,
    `    New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort 21118 -RemoteAddress '100.64.0.0/10' -Action Allow | Out-Null`,
    `  }`,
    `} catch {}`,
    `$cfgDir = "$env:ProgramData\\RustDesk\\config"`,
    `if (-not (Test-Path $cfgDir)) { New-Item -ItemType Directory -Path $cfgDir -Force | Out-Null }`,
    `$toml = Join-Path $cfgDir 'RustDesk2.toml'`,
    `$cur = if (Test-Path $toml) { Get-Content $toml -Raw } else { '' }`,
    `if ($cur -notmatch "direct-server\\s*=\\s*'Y'") {`,
    `  if ($cur -match "direct-server\\s*=") { $cur = $cur -replace "direct-server\\s*=\\s*'[^']*'", "direct-server = 'Y'" }`,
    `  else { $cur = ($cur.TrimEnd() + "\`ndirect-server = 'Y'\`n").TrimStart() }`,
    `  Set-Content -Path $toml -Value $cur -Encoding UTF8`,
    `}`,
  ];
  if (cleanPass) {
    lines.push(
      `if ($rd) { & $rd --password ${psSingleQuote(cleanPass)} | Out-Null }`
    );
  }
  lines.push(
    `try { Start-Service -Name 'RustDesk' -ErrorAction SilentlyContinue } catch {}`,
    `if ($rd) { Write-Output "RustDesk listo (Direct IP Tailscale 100.64.0.0/10): $rd" } else { Write-Output "RustDesk aún no encontrado tras winget." }`
  );
  return lines.join('\n');
}

async function launchRustDeskDirect({ ip, password = '' } = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'RustDesk solo está disponible en Windows.' };
  }
  const cleanIp = sanitizeHostOrIp(ip);
  if (!cleanIp) return { ok: false, message: 'IP o host destino inválido para RustDesk.' };
  const exe = getRustDeskCliPath();
  if (!exe) {
    return { ok: false, missingApp: true, message: 'RustDesk no está instalado en esta PC Admin. Instálalo en Red y Paquetes → RustDesk.' };
  }
  const args = ['--connect', cleanIp];
  const cleanPass = String(password || '').replace(/[\r\n]/g, '').slice(0, 128);
  if (cleanPass) {
    args.push('--password', cleanPass);
  }
  const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false });
  child.unref();
  return { ok: true, message: `Abriendo control remoto RustDesk hacia ${cleanIp}...` };
}

function toWebDavUncForExplorer(webdavUrl) {
  const cleanUrl = String(webdavUrl || '').trim();
  if (!cleanUrl) return '';
  let parsed;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return '';
  }
  const host = String(parsed.hostname || '').trim().replace(/^\[|\]$/g, '');
  if (!host || /[\r\n\s\\/<>:"'|?*]/.test(host)) return '';
  const isHttps = parsed.protocol === 'https:';
  const explicitPort = String(parsed.port || '').trim();
  const sslSuffix = isHttps ? '@SSL' : '';
  const portSuffix = explicitPort ? `@${explicitPort}` : '';
  const cleanPath = String(parsed.pathname || '')
    .replace(/\/+$/g, '')
    .replace(/\//g, '\\');
  return `\\\\${host}${sslSuffix}${portSuffix}\\DavWWWRoot${cleanPath}`;
}

function buildUserSessionDriveMirrorSnippet({
  driveLetter = 'W:',
  targetPath = '',
  label = '',
  user = '',
  passwordEnvVar = '',
  persistent = true,
} = {}) {
  const cleanLetter = validateDriveLetter(driveLetter, { allowUnc: true }) || 'W:';
  const cleanTarget = String(targetPath || '').trim();
  const explorerUnc = toWebDavUncForExplorer(cleanTarget) || normalizeUncPath(cleanTarget) || cleanTarget;
  const cleanLabel = String(label || '')
    .replace(/[<>:"/\\|?*\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  const cleanUser = String(user || '').trim().replace(/[^A-Za-z0-9_.@-]/g, '').slice(0, 64);
  const cleanPassEnv = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(String(passwordEnvVar || '').trim())
    ? String(passwordEnvVar || '').trim()
    : '';
  const persistFlag = persistent ? '/persistent:yes' : '/persistent:no';

  const psTarget = cleanTarget.replace(/'/g, "''");
  const psExplorerUnc = explorerUnc.replace(/'/g, "''");
  const psLabel = cleanLabel.replace(/'/g, "''");
  const psUser = cleanUser.replace(/'/g, "''");

  return [
    'try {',
    '  $nsRoot = Join-Path $env:APPDATA "Microsoft\\Windows\\Network Shortcuts"',
    '  if (Test-Path $nsRoot) {',
    `    $lblTarget = '${psLabel}'`,
    '    Get-ChildItem -LiteralPath $nsRoot -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -match "^(Disco_|NEW ARTES|Visual Corp)" -or ($lblTarget -and $_.Name -eq $lblTarget) } | ForEach-Object {',
    '      try { & cmd.exe /c "attrib -R -S -H `"$($_.FullName)`" /S /D >nul 2>&1"; Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue } catch {}',
    '    }',
    '  }',
    '  $expProc = Get-Process -Name explorer -ErrorAction SilentlyContinue | Select-Object -First 1',
    '  if ($expProc) {',
    '    if (-not ("VcTokenMirror" -as [type])) {',
    "      $vcCs = @'",
    'using System;',
    'using System.Collections;',
    'using System.Text;',
    'using System.Runtime.InteropServices;',
    'public static class VcTokenMirror {',
    '  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]',
    '  public struct STARTUPINFO { public int cb; public string lpReserved; public string lpDesktop; public string lpTitle; public int dwX; public int dwY; public int dwXSize; public int dwYSize; public int dwXCountChars; public int dwYCountChars; public int dwFillAttribute; public int dwFlags; public short wShowWindow; public short cbReserved2; public IntPtr lpReserved2; public IntPtr hStdInput; public IntPtr hStdOutput; public IntPtr hStdError; }',
    '  [StructLayout(LayoutKind.Sequential)]',
    '  public struct PROCESS_INFORMATION { public IntPtr hProcess; public IntPtr hThread; public int dwProcessId; public int dwThreadId; }',
    '  [DllImport("kernel32.dll", SetLastError = true)] public static extern IntPtr OpenProcess(uint access, bool inherit, int pid);',
    '  [DllImport("advapi32.dll", SetLastError = true)] public static extern bool OpenProcessToken(IntPtr proc, uint access, out IntPtr token);',
    '  [DllImport("advapi32.dll", SetLastError = true)] public static extern bool DuplicateTokenEx(IntPtr existing, uint access, IntPtr attr, int impLevel, int tokenType, out IntPtr newTok);',
    '  [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] public static extern bool CreateProcessWithTokenW(IntPtr token, int logonFlags, string app, string cmdLine, uint flags, IntPtr env, string curDir, ref STARTUPINFO si, out PROCESS_INFORMATION pi);',
    '  [DllImport("kernel32.dll", SetLastError = true)] public static extern uint WaitForSingleObject(IntPtr handle, uint ms);',
    '  [DllImport("kernel32.dll", SetLastError = true)] public static extern bool CloseHandle(IntPtr h);',
    '  [DllImport("shell32.dll")] public static extern void SHChangeNotify(int eventId, int flags, IntPtr item1, IntPtr item2);',
    '  public static void RefreshShell() { SHChangeNotify(0x08000000, 0x0000, IntPtr.Zero, IntPtr.Zero); }',
    '  public static int RunInToken(int pid, string cmdLine, int timeoutMs) {',
    '    IntPtr hProc = IntPtr.Zero, hTok = IntPtr.Zero, hDup = IntPtr.Zero, pEnv = IntPtr.Zero;',
    '    var pi = new PROCESS_INFORMATION();',
    '    try {',
    '      hProc = OpenProcess(0x0400, false, pid);',
    '      if (hProc == IntPtr.Zero) return -1;',
    '      if (!OpenProcessToken(hProc, 0x0002 | 0x0008, out hTok)) return -2;',
    '      if (!DuplicateTokenEx(hTok, 0x02000000, IntPtr.Zero, 2, 1, out hDup)) return -3;',
    '      var sb = new StringBuilder();',
    '      var vars = Environment.GetEnvironmentVariables();',
    '      var keys = new ArrayList(vars.Keys);',
    '      keys.Sort(StringComparer.OrdinalIgnoreCase);',
    '      foreach (string k in keys) { if (!string.IsNullOrEmpty(k)) { sb.Append(k).Append("=").Append(vars[k] ?? "").Append("\\0"); } }',
    '      sb.Append("\\0");',
    '      pEnv = Marshal.StringToHGlobalUni(sb.ToString());',
    '      var si = new STARTUPINFO(); si.cb = Marshal.SizeOf(si); si.wShowWindow = 0;',
    '      if (!CreateProcessWithTokenW(hDup, 1, null, cmdLine, 0x08000400, pEnv, null, ref si, out pi)) return -4;',
    '      WaitForSingleObject(pi.hProcess, (uint)Math.Max(1000, timeoutMs));',
    '      return 0;',
    '    } finally {',
    '      if (pEnv != IntPtr.Zero) Marshal.FreeHGlobal(pEnv);',
    '      if (pi.hThread != IntPtr.Zero) CloseHandle(pi.hThread);',
    '      if (pi.hProcess != IntPtr.Zero) CloseHandle(pi.hProcess);',
    '      if (hDup != IntPtr.Zero) CloseHandle(hDup);',
    '      if (hTok != IntPtr.Zero) CloseHandle(hTok);',
    '      if (hProc != IntPtr.Zero) CloseHandle(hProc);',
    '    }',
    '  }',
    '}',
    "'@",
    '      Add-Type -TypeDefinition $vcCs -ErrorAction SilentlyContinue',
    '    }',
    `    $env:VC_UM_TARGET = '${psTarget}'`,
    `    $env:VC_UM_UNC = '${psExplorerUnc}'`,
    `    $env:VC_UM_LABEL = '${psLabel}'`,
    `    $env:VC_UM_LETTER = '${cleanLetter}'`,
    `    $env:VC_UM_USER = '${psUser}'`,
    `    $env:VC_UM_PERSIST = '${persistFlag}'`,
    `    $env:VC_UM_PASS_ENV = '${cleanPassEnv}'`,
    "    $vcInner = @'",
    "    $ErrorActionPreference = 'SilentlyContinue'",
    "    $t = $env:VC_UM_TARGET",
    "    $u = $env:VC_UM_UNC",
    "    $lbl = $env:VC_UM_LABEL",
    "    $drv = $env:VC_UM_LETTER",
    "    $usr = $env:VC_UM_USER",
    "    $per = $env:VC_UM_PERSIST",
    "    $penv = $env:VC_UM_PASS_ENV",
    "    $pw = if ($penv) { [Environment]::GetEnvironmentVariable($penv) } else { '' }",
    "    if ($drv -and $drv -ne 'UNC' -and ($t -or $u)) {",
    '      & cmd.exe /c "net use $drv /delete /y >nul 2>&1"',
    "      if ($usr -and $pw -and $t) { & net.exe use $drv $t $pw \"/user:$usr\" $per 2>&1 | Out-Null }",
    "      elseif ($pw -and $t) { & net.exe use $drv $t $pw $per 2>&1 | Out-Null }",
    "      elseif ($usr -and $pw -and $u) { & net.exe use $drv $u $pw \"/user:$usr\" $per 2>&1 | Out-Null }",
    "      else { & net.exe use $drv $u $per 2>&1 | Out-Null }",
    "    }",
    "    if ($drv -and $drv -ne 'UNC' -and $lbl) {",
    "      try {",
    "        $desk = [Environment]::GetFolderPath('Desktop')",
    "        if ($desk) {",
    "          $wsh = New-Object -ComObject WScript.Shell",
    "          $lnk = $wsh.CreateShortcut((Join-Path $desk \"$lbl.lnk\"))",
    "          $lnk.TargetPath = (Join-Path $env:WINDIR 'explorer.exe')",
    "          $lnk.Arguments = \"$drv\\\"",
    "          $lnk.IconLocation = (Join-Path $env:SystemRoot 'System32\\shell32.dll,9')",
    "          $lnk.Save()",
    "        }",
    "      } catch {}",
    "    }",
    "'@",
    '    $vcB64 = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($vcInner))',
    '    $vcCmd = "`"$env:SystemRoot\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`" -NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand $vcB64"',
    '    [void][VcTokenMirror]::RunInToken($expProc.Id, $vcCmd, 12000)',
    '    [void][VcTokenMirror]::RefreshShell()',
    '  }',
    '} catch {} finally {',
    "  'VC_UM_TARGET','VC_UM_UNC','VC_UM_LABEL','VC_UM_LETTER','VC_UM_USER','VC_UM_PERSIST','VC_UM_PASS_ENV' | ForEach-Object { Remove-Item \"Env:$_\" -ErrorAction SilentlyContinue }",
    '}',
  ].join('\n');
}

async function mirrorDriveToUserSessionAsync({
  driveLetter = 'W:',
  targetPath = '',
  label = '',
  user = '',
  password = '',
  persistent = true,
} = {}) {
  if (process.platform !== 'win32') return { ok: false, skipped: true };
  const hasPassword = Boolean(String(password || ''));
  const snippet = buildUserSessionDriveMirrorSnippet({
    driveLetter,
    targetPath,
    label,
    user,
    passwordEnvVar: hasPassword ? 'VC_MIRROR_PASS' : '',
    persistent,
  });
  try {
    const env = hasPassword ? { ...process.env, VC_MIRROR_PASS: String(password) } : process.env;
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', snippet],
      { timeout: 10000, windowsHide: true, env }
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

function buildNativeWebDavMountScript({
  webdavUrl,
  driveLetter = 'W:',
  user = 'vc',
  persistent = true,
  label = '',
} = {}) {
  const cleanUrl = String(webdavUrl || '').trim();
  const cleanLetter = validateDriveLetter(driveLetter, { allowUnc: false }) || 'W:';
  const cleanUser = String(user || 'vc').trim().replace(/[^A-Za-z0-9_.-]/g, '') || 'vc';
  const persistFlag = persistent ? '/persistent:yes' : '/persistent:no';
  const psUrl = cleanUrl.replace(/'/g, "''");
  let cmdkeyHost = '';
  let cmdkeyHostPort = '';
  try {
    const parsed = new URL(cleanUrl);
    cmdkeyHost = String(parsed.hostname || '').trim();
    const portPart = String(parsed.port || '').trim();
    if (cmdkeyHost && portPart) {
      cmdkeyHostPort = parsed.protocol === 'https:' ? `${cmdkeyHost}@SSL@${portPart}` : `${cmdkeyHost}@${portPart}`;
    } else if (cmdkeyHost && parsed.protocol === 'https:') {
      cmdkeyHostPort = `${cmdkeyHost}@SSL`;
    }
  } catch {
    // URL already validated in caller; omit cmdkey when empty
  }
  const userMirrorSnippet = buildUserSessionDriveMirrorSnippet({
    driveLetter: cleanLetter,
    targetPath: cleanUrl,
    label: label || (cleanLetter === 'W:' ? 'NEW ARTES FINALES' : ''),
    user: cleanUser,
    passwordEnvVar: 'VC_WEBDAV_TOKEN',
    persistent,
  });

  return [
    "$ErrorActionPreference = 'Continue'",
    "$tok = $env:VC_WEBDAV_TOKEN",
    "if (-not $tok) { Write-Error 'Missing VC_WEBDAV_TOKEN'; exit 2 }",
    "try {",
    "  $wcKey = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\WebClient\\Parameters'",
    "  if (Test-Path $wcKey) {",
    "    $curBal = (Get-ItemProperty -Path $wcKey -Name 'BasicAuthLevel' -ErrorAction SilentlyContinue).BasicAuthLevel",
    "    if ($curBal -ne 2) { Set-ItemProperty -Path $wcKey -Name 'BasicAuthLevel' -Value 2 -Type DWord -Force -ErrorAction SilentlyContinue }",
    "    Set-ItemProperty -Path $wcKey -Name 'FileSizeLimitInBytes' -Value 0xffffffff -Type DWord -Force -ErrorAction SilentlyContinue",
    "  }",
    "  Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -Name 'EnableLinkedConnections' -Value 1 -Type DWord -Force -ErrorAction SilentlyContinue",
    "  $svc = Get-Service -Name 'WebClient' -ErrorAction SilentlyContinue",
    "  if ($svc -and $svc.Status -ne 'Running') {",
    "    Set-Service -Name 'WebClient' -StartupType Automatic -ErrorAction SilentlyContinue",
    "    Start-Service -Name 'WebClient' -ErrorAction SilentlyContinue",
    "  }",
    "} catch {}",
    ...(cmdkeyHost
      ? [`try { & cmdkey.exe '/add:${cmdkeyHost.replace(/'/g, "''")}' '/user:${cleanUser}' ('/pass:' + $tok) 2>&1 | Out-Null } catch {}`]
      : []),
    ...(cmdkeyHostPort
      ? [`try { & cmdkey.exe '/add:${cmdkeyHostPort.replace(/'/g, "''")}' '/user:${cleanUser}' ('/pass:' + $tok) 2>&1 | Out-Null } catch {}`]
      : []),
    `cmd.exe /c "net use ${cleanLetter} /delete /y >nul 2>&1"`,
    `$out = & net.exe use ${cleanLetter} '${psUrl}' $tok '/user:${cleanUser}' '${persistFlag}' 2>&1 | Out-String`,
    "$code = $LASTEXITCODE",
    "if ($code -ne 0) { Write-Output $out.Trim(); exit $code }",
    userMirrorSnippet,
    `Write-Output "OK_${cleanLetter}"`,
  ].join('\n');
}

async function mountNativeWebDavDrive({
  webdavUrl,
  token,
  driveLetter = 'W:',
  user = 'vc',
  persistent = true,
  allowAutoLetter = true,
  label = '',
} = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'El montaje WebDAV nativo de Windows solo está disponible en Windows.' };
  }
  const cleanUrl = String(webdavUrl || '').trim();
  if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(cleanUrl)) {
    return { ok: false, message: 'URL WebDAV inválida para el montaje nativo de Windows.' };
  }
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    return { ok: false, message: 'Falta el token del Gateway Anti-SMB.' };
  }

  const requestedLetter = validateDriveLetter(driveLetter, { allowUnc: false }) || 'W:';
  const usedLetters = await getUsedDriveLettersFromSystem().catch(() => new Set());

  let targetLetter = requestedLetter;
  let reassignedLetter = false;
  if (usedLetters.has(requestedLetter)) {
    if (!allowAutoLetter) {
      return {
        ok: false,
        letter: requestedLetter,
        message: `La letra ${requestedLetter} ya está ocupada en Windows.`,
      };
    }
    const occupied = new Set(usedLetters);
    occupied.add(requestedLetter);
    const nextFree = findNextAvailableDriveLetter(occupied, requestedLetter);
    if (!nextFree) {
      return {
        ok: false,
        message: 'No quedan letras de unidad libres en Windows para el disco WebDAV.',
      };
    }
    targetLetter = nextFree;
    reassignedLetter = true;
  }

  const script = buildNativeWebDavMountScript({
    webdavUrl: cleanUrl,
    driveLetter: targetLetter,
    user,
    persistent,
    label,
  });

  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      {
        timeout: 20000,
        windowsHide: true,
        env: { ...process.env, VC_WEBDAV_TOKEN: cleanToken },
      }
    );
    const afterLetters = await getUsedDriveLettersFromSystem().catch(() => new Set());
    const ready = afterLetters.has(targetLetter);
    if (!ready) {
      return {
        ok: false,
        letter: targetLetter,
        message: String(stdout || '').trim() || `WebClient completó pero ${targetLetter} no quedó visible.`,
      };
    }
    return {
      ok: true,
      letter: targetLetter,
      reassignedLetter,
      requestedLetter,
      mode: 'windows_webdav',
      message: reassignedLetter
        ? `Disco ${targetLetter} montado vía WebDAV nativo de Windows (sin Rclone) porque ${requestedLetter} ya estaba ocupado.`
        : `Disco ${targetLetter} montado vía WebDAV nativo de Windows (WebClient Anti-SMB).`,
    };
  } catch (err) {
    const rawMsg = String(err?.stdout || err?.stderr || err?.message || '').trim();
    return {
      ok: false,
      letter: targetLetter,
      message: translateWindowsSmbError(rawMsg) || rawMsg || 'Error montando disco WebDAV nativo en Windows.',
    };
  }
}

function launchWindowsRdp({ ip } = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Escritorio remoto RDP solo está disponible en Windows.' };
  }
  const cleanIp = sanitizeHostOrIp(ip);
  if (!cleanIp) return { ok: false, message: 'IP o host destino inválido para RDP.' };
  const child = spawn('mstsc.exe', [`/v:${cleanIp}`], { detached: true, stdio: 'ignore', windowsHide: false });
  child.unref();
  return { ok: true, message: `Abriendo Escritorio Remoto (RDP) hacia ${cleanIp}...` };
}

function resolveParsecLaunchTarget({ peerId } = {}) {
  const cleanPeer = String(peerId || '').trim();
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(cleanPeer)) {
    return { ok: false, message: 'Peer ID de Parsec inválido o no reportado por esa PC.' };
  }
  const url = `parsec://peer_id=${cleanPeer}`;
  const exeCandidates = process.platform === 'win32'
    ? [
        process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Parsec', 'parsecd.exe'),
        process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Parsec', 'parsecd.exe'),
      ].filter(Boolean)
    : [];
  const exe = exeCandidates.find((p) => {
    try { return fs.existsSync(p); } catch { return false; }
  }) || '';
  return { ok: true, peerId: cleanPeer, url, exe };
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
  resolveBestShareRoute,
  checkTcpPort,
  isWin11SmbGuestOrSigningError,
  enableWin11SmbClientCompat,
  translateWindowsSmbError,
  runDiskPreflightDiagnostics,
  shareLocalFolderOverSmb,
  clearHostSmbSessions,
  sanitizeSmbMounts,
  getLiveSystemMetrics,
  getSystemDriveSpace,
  getTailscaleStatus,
  getTailscaleEnrollmentStatus,
  invalidateTailscaleCache,
  runTailscaleUp,
  waitForTailscaleOnline,
  listActiveSmbMappings,
  parseNetUseOutput,
  getUsedDriveLettersFromSystem,
  saveSmbCredentialLocal,
  mountSmbDrive,
  mountSmbShortcut,
  mountSmbDriveSmart,
  unmountSmbDrive,
  toWebDavUncForExplorer,
  buildUserSessionDriveMirrorSnippet,
  buildNativeWebDavMountScript,
  mountNativeWebDavDrive,
  getRustDeskCliPath,
  detectLocalRustDeskInstalled,
  detectLocalParsecPeerId,
  buildRustDeskProvisionScript,
  launchRustDeskDirect,
  launchWindowsRdp,
  resolveParsecLaunchTarget,
};
