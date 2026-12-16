'use strict';

function stripAccents(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const HEALTHY_DRIVE_STATES = new Set([
  '',
  'ok',
  'connected',
  'conectado',
  'conectada',
  'available',
  'disponible',
  '0',
]);

const UNHEALTHY_DRIVE_STATES = new Set([
  'disconnected',
  'desconectado',
  'desconectada',
  'unavailable',
  'no disponible',
  'error',
  'reconnecting',
  'reconectando',
  'lostconnection',
  'suspendido',
  'suspended',
]);

function isWindowsDriveStatusHealthy(status) {
  const clean = stripAccents(String(status || '').trim().toLowerCase());
  if (!clean) return true;
  if (HEALTHY_DRIVE_STATES.has(clean)) return true;
  if (UNHEALTHY_DRIVE_STATES.has(clean)) return false;
  return /\b(ok|connected|conectad|available|disponible)\b/.test(clean);
}

function isWingetAlreadyInstalledOutput(text, exitCode) {
  const numericCode = Number(exitCode);
  if (
    Number.isFinite(numericCode)
    && (numericCode === -1978335189 || (numericCode >>> 0) === 0x8a15002b)
  ) {
    return true;
  }
  const clean = stripAccents(String(text || '').toLowerCase());
  return (
    /already installed/.test(clean)
    || /no available upgrade found/.test(clean)
    || /no applicable update/.test(clean)
    || /paquete existente ya instalado/.test(clean)
    || /no se ha encontrado ninguna actualizacion/.test(clean)
    || /no hay versiones mas recientes/.test(clean)
    || /no se encontro ninguna actualizacion aplicable/.test(clean)
    || /existing package already installed/.test(clean)
  );
}

function translateWindowsSystemError(rawMsg) {
  const msg = String(rawMsg || '').trim();
  if (!msg) return '';
  const low = msg.toLowerCase();
  const ascii = stripAccents(low);

  if (/\b1219\b/.test(ascii) || ascii.includes('multiple connections') || ascii.includes('varias conexiones')) {
    return 'Conflicto de sesión SMB (Error 1219): ya existe otra conexión abierta al servidor con otro usuario. Usa el mismo usuario o limpia sesiones colgadas.';
  }
  if (/\b1326\b|\b86\b/.test(ascii) || ascii.includes('logon failure') || ascii.includes('bad username') || ascii.includes('wrong password') || ascii.includes('incorrect password') || ascii.includes('contrasena incorrecta') || ascii.includes('error de inicio de sesion')) {
    return 'Usuario o contraseña incorrectos (Error 1326/86). Verifica las credenciales de Windows del servidor.';
  }
  if (ascii.includes('access is denied') || ascii.includes('acceso denegado') || /\berror\s*5\b|\(5\)/.test(ascii)) {
    return 'Acceso denegado en la carpeta compartida (Error 5). Verifica los permisos del recurso compartido para este usuario.';
  }
  if (/\b85\b/.test(ascii) || ascii.includes('already in use') || ascii.includes('ya esta en uso') || ascii.includes('ya se esta usando') || ascii.includes('mountpoint path already exists')) {
    return 'La letra de unidad ya está ocupada o asignada a otra conexión (Error 85). Elige otra letra libre o desmonta primero.';
  }
  if (/\b1203\b/.test(ascii) || ascii.includes('no network provider accepted') || ascii.includes('ningun proveedor de red acepto')) {
    return 'Ningún proveedor de red aceptó la ruta (Error 1203). Si es WebDAV/Anti-SMB verifica que el servicio WebClient esté activo.';
  }
  if (/\b1231\b/.test(ascii) || ascii.includes('network location cannot be reached') || ascii.includes('ubicacion de red')) {
    return 'La ubicación de red no se puede alcanzar (Error 1231). Verifica Tailscale o el adaptador de red.';
  }
  if (/\b53\b/.test(ascii) || ascii.includes('network path was not found') || ascii.includes('no se encuentra la ruta') || ascii.includes('timed out') || ascii.includes('timeout') || ascii.includes('tiempo de espera')) {
    return 'Servidor inalcanzable por red o apagado (Error 53). Si estás fuera de la oficina, verifica que Tailscale esté activo.';
  }
  if (/\b67\b/.test(ascii) || ascii.includes('network name cannot be found') || ascii.includes('no se encuentra el nombre de red')) {
    return 'El servidor respondió, pero la carpeta compartida no existe con ese nombre (Error 67).';
  }
  if (/\b64\b/.test(ascii) || ascii.includes('no longer available') || ascii.includes('ya no esta disponible')) {
    return 'La conexión con el recurso compartido se interrumpió (Error 64). Reconectando vía Tailscale/WebDAV suele resolverlo.';
  }
  if (/\b58\b/.test(ascii) || ascii.includes('specified server cannot perform')) {
    return 'El servidor rechazó la negociación SMB (Error 58). Revisa el firewall o servicio Servidor en la PC destino.';
  }
  return '';
}

function classifyRipLogSeverity(rawLine) {
  const ascii = stripAccents(String(rawLine || '').toLowerCase());
  if (!ascii) return 'info';
  if (
    /\b(error|err|fail|failed|failure|fault|fallo|falla|timeout|offline|abort|aborted|abortado|disconnected|desconectado|desconexion|missing|perdido|nozzle\s*error|error\s*de\s*boquilla|head\s*error|error\s*de\s*cabezal|atasco|jam|crash|critical|critico)\b/.test(ascii)
  ) {
    return 'error';
  }
  if (
    /\b(warn|warning|advertencia|aviso|pause|paused|pausado|pausa|cancel|cancelled|cancelado|stop|stopped|detenido|skip|omitido|retry|reintento|low\s*ink|tinta\s*baja)\b/.test(ascii)
  ) {
    return 'warn';
  }
  return 'info';
}

module.exports = {
  stripAccents,
  isWindowsDriveStatusHealthy,
  isWingetAlreadyInstalledOutput,
  translateWindowsSystemError,
  classifyRipLogSeverity,
};
