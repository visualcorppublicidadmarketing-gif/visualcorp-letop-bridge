const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const dgram = require('dgram');
const QRCode = require('qrcode');

const DEFAULT_SUPABASE_URL = 'https://iomdmclkimfmvlzcrkyz.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_3NXz4lgwzTae9dC2S5NMLA_EOFQedMc';
const LAN_DISCOVERY_PORT = 47822;
const EXTERNAL_URL_WHITELIST = [
  'https://vdo.ninja',
  'https://estebanico.com',
  'https://visualcorp-suite.vercel.app',
  'https://login.tailscale.com',
  'https://github.com/visualcorppublicidadmarketing-gif/',
];

function isAllowedExternalUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return false;
    return EXTERNAL_URL_WHITELIST.some((allowed) => {
      if (allowed.endsWith('/')) {
        return parsed.href.startsWith(allowed);
      }
      return parsed.origin === allowed;
    });
  } catch {
    return false;
  }
}

function sanitizeDeviceName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 120);
}

function isRetryableAuthError(error) {
  if (!error) return false;
  const name = String(error?.name || '');
  const status = Number(error?.status);
  const message = String(error?.message || error || '');
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    /invalid_grant|refresh_token_not_found|refresh_token_already_used|invalid refresh token|user_not_found|banned/i.test(message)
  ) {
    return false;
  }
  return (
    name === 'AuthRetryableFetchError' ||
    status === 0 ||
    /fetch failed|network|timed out|timeout|econnrefused|econnreset|enotfound|eai_again|socket hang up|offline|failed to fetch/i.test(message)
  );
}

function isAuthFailureError(error) {
  if (!error) return false;
  const status = Number(error?.status);
  const code = String(error?.code || '');
  const message = String(error?.message || error || '');
  return (
    status === 401 ||
    status === 403 ||
    code === 'PGRST301' ||
    /jwt|unauthorized|invalid claim|token.*expired|permission denied|not authenticated/i.test(message)
  );
}

function computeReconnectDelayMs(attempt) {
  const safeAttempt = Math.max(0, Number(attempt) || 0);
  return Math.min(60000, Math.round(3000 * Math.pow(2, safeAttempt)));
}

function sleepSyncMs(ms) {
  const duration = Math.max(1, Number(ms) || 1);
  try {
    const sab = new SharedArrayBuffer(4);
    const view = new Int32Array(sab);
    Atomics.wait(view, 0, 0, duration);
  } catch {
    const deadline = Date.now() + duration;
    while (Date.now() < deadline) {
      // Fallback wait when SharedArrayBuffer is unavailable
    }
  }
}

function writeFileAtomicWithBackup(filePath, data, encoding = null) {
  const dirPath = path.dirname(filePath);
  fs.mkdirSync(dirPath, { recursive: true });
  const uniqueSuffix = `${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  const tmpPath = `${filePath}.${uniqueSuffix}`;
  const backupPath = `${filePath}.bak`;

  try {
    if (encoding) {
      fs.writeFileSync(tmpPath, data, encoding);
    } else {
      fs.writeFileSync(tmpPath, data);
    }
    if (fs.existsSync(filePath)) {
      try {
        fs.copyFileSync(filePath, backupPath);
      } catch {
        // Backup copy is best-effort
      }
    }

    const delays = [25, 50, 100, 150];
    let lastError = null;
    for (let attempt = 0; attempt <= delays.length; attempt += 1) {
      try {
        fs.renameSync(tmpPath, filePath);
        return;
      } catch (error) {
        lastError = error;
        const code = String(error?.code || '');
        if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < delays.length) {
          sleepSyncMs(delays[attempt]);
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore temp cleanup failure
    }
    throw error;
  }
}

function isHeartbeatStale(lastOkAt, now = Date.now(), maxAgeMs = 180000) {
  const ts = Number(lastOkAt || 0);
  if (!Number.isFinite(ts) || ts <= 0) return false;
  return now - ts >= maxAgeMs;
}

function getNetworkInterfacesSignature(interfacesObj = os.networkInterfaces()) {
  const entries = [];
  const src = interfacesObj && typeof interfacesObj === 'object' ? interfacesObj : {};
  for (const [ifaceName, addrs] of Object.entries(src)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (!addr || addr.internal) continue;
      if (addr.family === 'IPv4' || addr.family === 4) {
        entries.push(`${ifaceName}:${String(addr.address || '')}`);
      }
    }
  }
  entries.sort();
  return entries.join('|');
}

function normalizeMacAddress(mac) {
  const raw = String(mac || '').trim();
  if (!raw) {
    throw new Error('Dirección MAC vacía.');
  }
  const cleaned = raw.replace(/[:-]/g, '');
  if (!/^[0-9a-fA-F]{12}$/.test(cleaned)) {
    throw new Error(`Dirección MAC inválida: "${raw}"`);
  }
  if (/[:-]/.test(raw) && !/^([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}$/.test(raw)) {
    throw new Error(`Formato de dirección MAC inválido: "${raw}"`);
  }
  return cleaned.toUpperCase().match(/.{2}/g).join(':');
}

function buildWakeOnLanPacket(mac) {
  const normalized = normalizeMacAddress(mac);
  const macBytes = Buffer.from(normalized.replace(/:/g, ''), 'hex');
  const packet = Buffer.alloc(102);
  packet.fill(0xff, 0, 6);
  for (let i = 0; i < 16; i += 1) {
    macBytes.copy(packet, 6 + i * 6);
  }
  return packet;
}

function sendWakeOnLan(mac, broadcastIp = '255.255.255.255', port = 9) {
  return new Promise((resolve, reject) => {
    let normalizedMac;
    let packet;
    try {
      normalizedMac = normalizeMacAddress(mac);
      packet = buildWakeOnLanPacket(normalizedMac);
    } catch (err) {
      reject(err);
      return;
    }
    const targetIp = String(broadcastIp || '255.255.255.255').trim() || '255.255.255.255';
    const rawPort = Number(port);
    const targetPort = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 9;
    const socket = dgram.createSocket('udp4');
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      try {
        socket.close();
      } catch {
        // Ignore socket close error
      }
      if (err) {
        reject(err);
      } else {
        resolve({
          ok: true,
          mac: normalizedMac,
          broadcastIp: targetIp,
          port: targetPort,
          bytes: packet.length,
          message: `Paquete Wake-on-LAN enviado a ${normalizedMac} (${targetIp}:${targetPort}).`,
        });
      }
    };
    socket.on('error', finish);
    socket.bind(() => {
      try {
        socket.setBroadcast(true);
        socket.send(packet, 0, packet.length, targetPort, targetIp, (err) => finish(err));
      } catch (err) {
        finish(err);
      }
    });
  });
}

function getLanIpv4Addresses() {
  try {
    const ifaces = os.networkInterfaces();
    const ips = [];
    for (const entries of Object.values(ifaces || {})) {
      for (const item of entries || []) {
        if (!item || item.internal) continue;
        if (item.family !== 'IPv4' && item.family !== 4) continue;
        const addr = String(item.address || '').trim();
        if (!addr || addr.startsWith('169.254.') || addr.startsWith('127.')) continue;
        if (!ips.includes(addr)) ips.push(addr);
      }
    }
    return ips;
  } catch {
    return [];
  }
}

function resolveSupabaseCredentials(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const supabaseUrl = String(src.supabaseUrl || '').trim().replace(/\/+$/, '') || DEFAULT_SUPABASE_URL;
  const supabaseKey = String(src.supabaseKey || '').trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  return { supabaseUrl, supabaseKey };
}

function buildLanDiscoveryPayload({ hostname = os.hostname(), printerName = '', ips = [], lanPort = 47821, version = '' } = {}) {
  const cleanIps = Array.isArray(ips) ? ips.map((ip) => String(ip || '').trim()).filter(Boolean) : [];
  return {
    type: 'VC_BRIDGE',
    hostname: String(hostname || os.hostname()).trim(),
    printerName: String(printerName || '').trim(),
    ip: cleanIps[0] || '',
    ips: cleanIps,
    lanPort: Number(lanPort || 47821),
    version: String(version || '').trim(),
  };
}

function generateQrSvgSync(text, width = 220) {
  const value = String(text || '').trim();
  if (!value) return '';
  let svg = '';
  try {
    QRCode.toString(
      value,
      {
        type: 'svg',
        margin: 2,
        width,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      },
      (err, out) => {
        if (!err && typeof out === 'string') {
          svg = out.trim();
        }
      }
    );
  } catch {
    return '';
  }
  return svg;
}

module.exports = {
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  LAN_DISCOVERY_PORT,
  EXTERNAL_URL_WHITELIST,
  isAllowedExternalUrl,
  sanitizeDeviceName,
  isRetryableAuthError,
  isAuthFailureError,
  computeReconnectDelayMs,
  sleepSyncMs,
  writeFileAtomicWithBackup,
  isHeartbeatStale,
  getNetworkInterfacesSignature,
  normalizeMacAddress,
  buildWakeOnLanPacket,
  sendWakeOnLan,
  getLanIpv4Addresses,
  resolveSupabaseCredentials,
  buildLanDiscoveryPayload,
  generateQrSvgSync,
};
