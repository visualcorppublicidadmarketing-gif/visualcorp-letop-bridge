const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const { execFile } = require('child_process');
const WebSocket = require('ws');
const { createClient } = require('@supabase/supabase-js');
const { autoUpdater } = require('electron-updater');

const WebSocketTransport = typeof globalThis.WebSocket !== 'undefined' ? globalThis.WebSocket : WebSocket;

const APP_USER_MODEL_ID = 'com.visualcorp.letopbridge';
const VALID_BUTTON_KEYS = new Set(['play', 'pause_resume', 'cancel']);
const PRESENCE_INTERVAL_MS = 20000;
const UPDATE_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000;
const MAX_PROCESSED_COMMANDS = 250;
const MAX_LOGS = 120;

const DEFAULT_CONFIG = {
  supabaseUrl: '',
  supabaseKey: '',
  pairCode: '',
  letopWindowMatch: 'LETOP',
  letopExePath: '',
  autoLaunch: true,
  points: {
    play: null,
    pause_resume: null,
    cancel: null,
  },
};

app.setAppUserModelId(APP_USER_MODEL_ID);

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  bootstrap();
}

function bootstrap() {
  let mainWindow = null;
  let tray = null;
  let trayIcon = null;
  let isQuitting = false;

  let config = structuredCloneSafe(DEFAULT_CONFIG);
  let supabaseClient = null;
  let realtimeChannel = null;
  let presenceTimer = null;
  let statusPollTimer = null;
  let updateTimer = null;
  let connectionEpoch = 0;

  let supabaseState = 'unconfigured';
  let supabaseMessage = 'Falta emparejar con Visual Corp Web.';
  let letopStatus = {
    found: false,
    minimized: false,
    title: null,
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    checkedAt: null,
  };
  let lastAction = null;
  let updateStatus = {
    state: 'idle',
    version: app.getVersion(),
    percent: 0,
    message: 'Listo para comprobar actualizaciones.',
  };

  const processedCommandIds = new Set();
  const logs = [];
  let win32Queue = Promise.resolve();
  let win32Busy = false;

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getConfigPath() {
    return path.join(app.getPath('userData'), 'config.json');
  }

  function sanitizePoint(rawPoint) {
    if (!rawPoint || typeof rawPoint !== 'object') {
      return null;
    }
    const relX = Number(rawPoint.relX);
    const relY = Number(rawPoint.relY);
    if (!Number.isFinite(relX) || !Number.isFinite(relY)) {
      return null;
    }
    return {
      relX: Number(relX.toFixed(6)),
      relY: Number(relY.toFixed(6)),
      offsetX: Number.isFinite(Number(rawPoint.offsetX)) ? Number(rawPoint.offsetX) : null,
      offsetY: Number.isFinite(Number(rawPoint.offsetY)) ? Number(rawPoint.offsetY) : null,
      width: Number.isFinite(Number(rawPoint.width)) ? Number(rawPoint.width) : null,
      height: Number.isFinite(Number(rawPoint.height)) ? Number(rawPoint.height) : null,
      title: rawPoint.title ? String(rawPoint.title) : null,
      capturedAt: rawPoint.capturedAt ? String(rawPoint.capturedAt) : null,
    };
  }

  function normalizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const points = src.points && typeof src.points === 'object' ? src.points : {};
    return {
      supabaseUrl: String(src.supabaseUrl || '').trim().replace(/\/+$/, ''),
      supabaseKey: String(src.supabaseKey || '').trim(),
      pairCode: String(src.pairCode || '').trim(),
      letopWindowMatch: String(src.letopWindowMatch || 'LETOP').trim() || 'LETOP',
      letopExePath: String(src.letopExePath || '').trim(),
      autoLaunch: src.autoLaunch === undefined ? true : Boolean(src.autoLaunch),
      points: {
        play: sanitizePoint(points.play),
        pause_resume: sanitizePoint(points.pause_resume),
        cancel: sanitizePoint(points.cancel),
      },
    };
  }

  function loadConfig() {
    const filePath = getConfigPath();
    try {
      if (!fs.existsSync(filePath)) {
        config = normalizeConfig(DEFAULT_CONFIG);
        return config;
      }
      const raw = fs.readFileSync(filePath, 'utf8');
      config = normalizeConfig(JSON.parse(raw));
    } catch (error) {
      config = normalizeConfig(DEFAULT_CONFIG);
      appendLog('error', `No se pudo leer config.json: ${error.message}`);
    }
    return config;
  }

  function persistConfig(nextConfig) {
    config = normalizeConfig(nextConfig);
    const filePath = getConfigPath();
    const dirPath = path.dirname(filePath);
    fs.mkdirSync(dirPath, { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
    applyAutoLaunch(config.autoLaunch);
    emitState();
    return config;
  }

  function applyAutoLaunch(enabled) {
    try {
      if (process.platform !== 'win32') {
        return;
      }
      if (app.isPackaged) {
        app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
      }
    } catch (error) {
      appendLog('warn', `No se pudo configurar inicio automático: ${error.message}`);
    }
  }

  function appendLog(level, message, meta = null) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      message: String(message || ''),
      meta,
    };
    logs.unshift(entry);
    if (logs.length > MAX_LOGS) {
      logs.length = MAX_LOGS;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('bridge:log-entry', entry);
    }
  }

  function getSnapshot() {
    return {
      appVersion: app.getVersion(),
      machineName: os.hostname(),
      isPackaged: app.isPackaged,
      configPath: getConfigPath(),
      config: structuredCloneSafe(config),
      supabase: {
        state: supabaseState,
        message: supabaseMessage,
      },
      letop: structuredCloneSafe(letopStatus),
      lastAction: lastAction ? structuredCloneSafe(lastAction) : null,
      updateStatus: structuredCloneSafe(updateStatus),
      logs: logs.slice(0, 60),
    };
  }

  function emitState() {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('bridge:state-changed', getSnapshot());
    }
    updateTrayTooltip();
  }

  function emitUpdateStatus(next) {
    updateStatus = {
      ...updateStatus,
      ...next,
    };
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-status', updateStatus);
    }
    emitState();
  }

  function decodeBase64Url(token) {
    const normalized = String(token || '')
      .trim()
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    if (!normalized) {
      return '';
    }
    const paddingLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(paddingLength);
    return Buffer.from(padded, 'base64').toString('utf8');
  }

  /**
   * Parses a setup key (`vc-letop://setup?d=...`), validates its fields,
   * persists configuration to userData/config.json, and reconnects Supabase.
   */
  function parseSetupString(raw) {
    const cleaned = String(raw || '').trim().replace(/^["']|["']$/g, '');
    if (!cleaned) {
      throw new Error('Pega la clave rápida vc-letop://setup?d=... antes de conectar.');
    }

    let decodedJson = '';
    if (/^vc-letop:\/\//i.test(cleaned)) {
      let parsedUrl;
      try {
        parsedUrl = new URL(cleaned);
      } catch {
        throw new Error('La clave rápida no tiene formato de enlace válido.');
      }

      const routeName = `${parsedUrl.hostname}${parsedUrl.pathname}`.toLowerCase();
      if (!routeName.includes('setup')) {
        throw new Error('El enlace debe corresponder a vc-letop://setup?d=...');
      }

      const encodedPayload = parsedUrl.searchParams.get('d');
      if (!encodedPayload) {
        throw new Error('La clave rápida no incluye el parámetro ?d=...');
      }

      decodedJson = decodeBase64Url(encodedPayload);
    } else if (cleaned.startsWith('{')) {
      decodedJson = cleaned;
    } else {
      decodedJson = decodeBase64Url(cleaned);
    }

    let payload;
    try {
      payload = JSON.parse(decodedJson);
    } catch {
      throw new Error('No se pudo decodificar la clave rápida. Verifica que esté completa.');
    }

    const code = String(payload?.code ?? payload?.pairCode ?? '').trim();
    const url = String(payload?.url ?? payload?.supabaseUrl ?? '').trim().replace(/\/+$/, '');
    const key = String(payload?.key ?? payload?.supabaseKey ?? '').trim();

    if (!code) {
      throw new Error('La clave rápida no contiene el código de emparejamiento (code).');
    }
    if (!url) {
      throw new Error('La clave rápida no contiene la URL de Supabase (url).');
    }

    let parsedSupabaseUrl;
    try {
      parsedSupabaseUrl = new URL(url);
    } catch {
      throw new Error('La URL de Supabase dentro de la clave no es válida.');
    }
    if (!['https:', 'http:'].includes(parsedSupabaseUrl.protocol)) {
      throw new Error('La URL de Supabase debe comenzar con https:// o http://.');
    }
    if (!key) {
      throw new Error('La clave rápida no contiene la llave pública de Supabase (key).');
    }

    const next = {
      ...config,
      pairCode: code,
      supabaseUrl: url,
      supabaseKey: key,
    };

    persistConfig(next);
    appendLog('success', `Emparejamiento cargado con código "${code}".`);
    return config;
  }

  function resolveWin32ScriptPath() {
    const candidates = app.isPackaged
      ? [
          path.join(process.resourcesPath, 'scripts', 'win32-letop.ps1'),
          path.join(process.resourcesPath, 'win32-letop.ps1'),
        ]
      : [path.join(__dirname, '..', 'scripts', 'win32-letop.ps1')];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    throw new Error(`No se encontró win32-letop.ps1 en: ${candidates.join(', ')}`);
  }

  function execWin32Script({ mode, windowMatch, exePath, relX, relY, waitMs }) {
    return new Promise((resolve) => {
      let scriptPath;
      try {
        scriptPath = resolveWin32ScriptPath();
      } catch (error) {
        resolve({ ok: false, message: error.message });
        return;
      }

      const args = [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath,
        '-Mode',
        mode,
        '-WindowMatch',
        windowMatch || 'LETOP',
      ];

      if (exePath) {
        args.push('-ExePath', exePath);
      }
      if (relX !== undefined && relX !== null) {
        args.push('-RelX', String(relX));
      }
      if (relY !== undefined && relY !== null) {
        args.push('-RelY', String(relY));
      }
      if (waitMs !== undefined && waitMs !== null) {
        args.push('-WaitMs', String(waitMs));
      }

      execFile(
        'powershell.exe',
        args,
        {
          windowsHide: true,
          timeout: 25000,
          maxBuffer: 1024 * 1024,
          encoding: 'utf8',
        },
        (error, stdout, stderr) => {
          const text = String(stdout || '').trim();
          const lastLine = text
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .pop();

          if (lastLine) {
            try {
              const parsed = JSON.parse(lastLine);
              resolve(parsed);
              return;
            } catch {
              // Falls through to generic error formatting below.
            }
          }

          const errDetail = String(stderr || error?.message || 'Sin respuesta de PowerShell').trim();
          resolve({
            ok: false,
            found: false,
            message: `Error ejecutando automatización Win32: ${errDetail}`,
          });
        }
      );
    });
  }

  function enqueueWin32Action(taskFn) {
    const run = win32Queue.then(async () => {
      win32Busy = true;
      try {
        return await taskFn();
      } finally {
        win32Busy = false;
      }
    });
    win32Queue = run.catch(() => {});
    return run;
  }

  async function refreshLetopStatus({ force = false } = {}) {
    if (win32Busy && !force) {
      return letopStatus;
    }
    const result = await execWin32Script({
      mode: 'status',
      windowMatch: config.letopWindowMatch || 'LETOP',
    });

    if (typeof result?.found === 'boolean') {
      letopStatus = {
        found: Boolean(result.found),
        minimized: Boolean(result.minimized),
        title: result.title || null,
        left: Number(result.left || 0),
        top: Number(result.top || 0),
        width: Number(result.width || 0),
        height: Number(result.height || 0),
        checkedAt: new Date().toISOString(),
      };
      emitState();
    }
    return letopStatus;
  }

  function getCalibratedSummary() {
    return {
      play: Boolean(config.points?.play),
      pause_resume: Boolean(config.points?.pause_resume),
      cancel: Boolean(config.points?.cancel),
    };
  }

  async function publishPresence(epoch) {
    if (epoch !== connectionEpoch || !realtimeChannel) {
      return;
    }
    const status = await refreshLetopStatus();
    if (epoch !== connectionEpoch || !realtimeChannel) {
      return;
    }
    const calibrated = getCalibratedSummary();
    try {
      await realtimeChannel.track({
        letopRunning: Boolean(status.found),
        letopMinimized: Boolean(status.minimized),
        letopTitle: status.title || null,
        calibrated,
        allCalibrated: Boolean(calibrated.play && calibrated.pause_resume && calibrated.cancel),
        appVersion: app.getVersion(),
        machineName: os.hostname(),
        lastAction,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      appendLog('warn', `No se pudo publicar presence: ${error.message}`);
    }
  }

  async function sendAck(epoch, payload) {
    if (epoch !== connectionEpoch || !realtimeChannel) {
      return;
    }
    try {
      await realtimeChannel.send({
        type: 'broadcast',
        event: 'ack',
        payload: {
          ...payload,
          machineName: os.hostname(),
          appVersion: app.getVersion(),
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      appendLog('error', `Error enviando confirmación ack: ${error.message}`);
    }
  }

  function recordCommandId(id) {
    if (!id) {
      return true;
    }
    if (processedCommandIds.has(id)) {
      return false;
    }
    processedCommandIds.add(id);
    if (processedCommandIds.size > MAX_PROCESSED_COMMANDS) {
      const oldest = processedCommandIds.values().next().value;
      if (oldest !== undefined) {
        processedCommandIds.delete(oldest);
      }
    }
    return true;
  }

  async function handleIncomingCommand(envelope, epoch) {
    if (epoch !== connectionEpoch) {
      return;
    }

    const command = envelope && envelope.payload && typeof envelope.payload === 'object'
      ? envelope.payload
      : envelope;

    if (!command || typeof command !== 'object') {
      return;
    }

    const commandId = command.id ? String(command.id) : '';
    if (commandId && !recordCommandId(commandId)) {
      return;
    }

    const action = String(command.action || command.command || '').trim().toLowerCase();
    const senderLabel = command.source || command.requestedBy || 'móvil / web';
    appendLog('info', `Comando recibido (${senderLabel}): "${action || 'desconocido'}"`);

    if (action === 'ping') {
      const currentStatus = await refreshLetopStatus({ force: true });
      await sendAck(epoch, {
        id: commandId || undefined,
        commandId: commandId || undefined,
        action: 'ping',
        ok: true,
        letopRunning: Boolean(currentStatus.found),
        letopTitle: currentStatus.title || null,
        calibrated: getCalibratedSummary(),
        message: currentStatus.found
          ? `Puente activo y LETOP detectado (${currentStatus.title}).`
          : 'Puente activo. LETOP no está abierto actualmente.',
      });
      return;
    }

    if (!VALID_BUTTON_KEYS.has(action)) {
      await sendAck(epoch, {
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: false,
        message: `Comando no reconocido: "${action}".`,
      });
      return;
    }

    const point = config.points?.[action];
    if (!point || !Number.isFinite(point.relX) || !Number.isFinite(point.relY)) {
      const msg = 'Botón no calibrado en la PC. Abre Visual Corp LETOP Bridge y calibra este botón.';
      lastAction = {
        action,
        ok: false,
        message: msg,
        at: new Date().toISOString(),
      };
      appendLog('warn', `Comando "${action}" rechazado: ${msg}`);
      emitState();
      await sendAck(epoch, {
        id: commandId || undefined,
        commandId: commandId || undefined,
        action,
        ok: false,
        message: msg,
      });
      await publishPresence(epoch);
      return;
    }

    const result = await enqueueWin32Action(() =>
      execWin32Script({
        mode: 'click',
        windowMatch: config.letopWindowMatch || 'LETOP',
        exePath: config.letopExePath || '',
        relX: point.relX,
        relY: point.relY,
        waitMs: 9000,
      })
    );

    const ok = Boolean(result?.ok);
    const message = String(result?.message || (ok ? 'Clic ejecutado.' : 'No se pudo ejecutar el clic.'));
    lastAction = {
      action,
      ok,
      message,
      at: new Date().toISOString(),
    };

    if (ok && result?.title) {
      letopStatus = {
        ...letopStatus,
        found: true,
        minimized: false,
        title: result.title,
        checkedAt: new Date().toISOString(),
      };
    } else {
      await refreshLetopStatus({ force: true });
    }

    appendLog(ok ? 'success' : 'error', `Acción "${action}": ${message}`);
    emitState();

    await sendAck(epoch, {
      id: commandId || undefined,
      commandId: commandId || undefined,
      action,
      ok,
      message,
      title: result?.title || null,
      targetX: result?.targetX ?? null,
      targetY: result?.targetY ?? null,
    });
    await publishPresence(epoch);
  }

  async function teardownSupabase() {
    connectionEpoch += 1;
    if (presenceTimer) {
      clearInterval(presenceTimer);
      presenceTimer = null;
    }

    const channelToClose = realtimeChannel;
    const clientToClose = supabaseClient;
    realtimeChannel = null;
    supabaseClient = null;

    if (channelToClose && clientToClose) {
      try {
        await channelToClose.untrack();
      } catch {
        // Ignore cleanup errors during disconnect.
      }
      try {
        await clientToClose.removeChannel(channelToClose);
      } catch {
        // Ignore cleanup errors during disconnect.
      }
    }
  }

  async function connectSupabase() {
    await teardownSupabase();
    const epoch = connectionEpoch;

    if (!config.supabaseUrl || !config.supabaseKey || !config.pairCode) {
      supabaseState = 'unconfigured';
      supabaseMessage = 'Falta emparejar con Visual Corp Web.';
      emitState();
      return;
    }

    let validatedUrl;
    try {
      validatedUrl = new URL(config.supabaseUrl);
      if (!['https:', 'http:'].includes(validatedUrl.protocol)) {
        throw new Error('Protocolo inválido');
      }
    } catch {
      supabaseState = 'error';
      supabaseMessage = 'URL de Supabase inválida.';
      appendLog('error', 'URL de Supabase inválida en la configuración.');
      emitState();
      return;
    }

    supabaseState = 'connecting';
    supabaseMessage = `Conectando al canal letop-bridge:${config.pairCode}...`;
    emitState();

    try {
      supabaseClient = createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        realtime: {
          transport: WebSocketTransport,
          params: {
            eventsPerSecond: 10,
          },
        },
      });

      const channelName = `letop-bridge:${config.pairCode}`;
      realtimeChannel = supabaseClient.channel(channelName, {
        config: {
          broadcast: { self: false },
          presence: { key: `bridge-${os.hostname()}` },
        },
      });

      realtimeChannel
        .on('broadcast', { event: 'command' }, (envelope) => {
          handleIncomingCommand(envelope, epoch);
        })
        .subscribe(async (status, err) => {
          if (epoch !== connectionEpoch) {
            return;
          }

          if (status === 'SUBSCRIBED') {
            supabaseState = 'connected';
            supabaseMessage = `En línea en canal ${channelName}`;
            appendLog('success', `Conectado a Supabase Realtime (${channelName}).`);
            emitState();
            await publishPresence(epoch);

            if (presenceTimer) {
              clearInterval(presenceTimer);
            }
            presenceTimer = setInterval(() => {
              publishPresence(epoch);
            }, PRESENCE_INTERVAL_MS);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            supabaseState = 'error';
            supabaseMessage = err?.message
              ? `Error Realtime: ${err.message}`
              : `Problema de conexión (${status}). Reintentando...`;
            appendLog('error', supabaseMessage);
            emitState();
          } else if (status === 'CLOSED') {
            supabaseState = 'disconnected';
            supabaseMessage = 'Canal Realtime cerrado.';
            emitState();
          }
        });
    } catch (error) {
      supabaseState = 'error';
      supabaseMessage = `No se pudo iniciar cliente Supabase: ${error.message}`;
      appendLog('error', supabaseMessage);
      emitState();
    }
  }

  /**
   * Builds a crisp 32x32 PNG icon in memory using Node zlib (no external assets needed).
   */
  function createBrandTrayIcon() {
    const size = 32;
    const raw = Buffer.alloc((size * 4 + 1) * size);

    for (let y = 0; y < size; y += 1) {
      const rowOffset = y * (size * 4 + 1);
      raw[rowOffset] = 0; // PNG filter type 0

      for (let x = 0; x < size; x += 1) {
        const px = rowOffset + 1 + x * 4;
        const nx = (x + 0.5) / size;
        const ny = (y + 0.5) / size;

        // Rounded badge mask
        const cornerRadius = 7;
        const dx = Math.max(cornerRadius - x - 0.5, 0, x + 0.5 - (size - cornerRadius));
        const dy = Math.max(cornerRadius - y - 0.5, 0, y + 0.5 - (size - cornerRadius));
        const dist = Math.hypot(dx, dy);

        if (dist > cornerRadius + 0.4) {
          raw[px] = 0;
          raw[px + 1] = 0;
          raw[px + 2] = 0;
          raw[px + 3] = 0;
          continue;
        }

        const edgeAlpha = Math.max(0, Math.min(1, cornerRadius + 0.4 - dist));

        // Visual Corp gradient: blue (#069cdb) -> magenta (#a51091) -> plum (#7e1977)
        const t = Math.max(0, Math.min(1, nx * 0.65 + ny * 0.35));
        let r;
        let g;
        let b;
        if (t < 0.55) {
          const k = t / 0.55;
          r = Math.round(6 + (165 - 6) * k);
          g = Math.round(156 + (16 - 156) * k);
          b = Math.round(219 + (145 - 219) * k);
        } else {
          const k = (t - 0.55) / 0.45;
          r = Math.round(165 + (126 - 165) * k);
          g = Math.round(16 + (25 - 16) * k);
          b = Math.round(145 + (119 - 145) * k);
        }

        // White geometric "V" mark inside badge
        const cx = x + 0.5 - 16;
        const cy = y + 0.5 - 17;
        const leftArmDist = Math.abs((cy - 7) - (-1.9 * (cx - 0)));
        const rightArmDist = Math.abs((cy - 7) - (1.9 * (cx - 0)));
        const inVVerticalRange = y >= 8 && y <= 24;
        const isVStroke =
          inVVerticalRange &&
          ((cx <= 1.2 && leftArmDist < 2.9) || (cx >= -1.2 && rightArmDist < 2.9));

        if (isVStroke) {
          r = 255;
          g = 255;
          b = 255;
        }

        raw[px] = r;
        raw[px + 1] = g;
        raw[px + 2] = b;
        raw[px + 3] = Math.round(edgeAlpha * 255);
      }
    }

    const compressed = zlib.deflateSync(raw);
    const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const ihdrData = Buffer.alloc(13);
    ihdrData.writeUInt32BE(size, 0);
    ihdrData.writeUInt32BE(size, 4);
    ihdrData[8] = 8; // bit depth
    ihdrData[9] = 6; // RGBA
    ihdrData[10] = 0;
    ihdrData[11] = 0;
    ihdrData[12] = 0;

    const pngBuffer = Buffer.concat([
      pngSignature,
      makePngChunk('IHDR', ihdrData),
      makePngChunk('IDAT', compressed),
      makePngChunk('IEND', Buffer.alloc(0)),
    ]);

    const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;
    return nativeImage.createFromDataURL(dataUrl);
  }

  function makePngChunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  function crc32(buffer) {
    let crc = 0xffffffff;
    for (let i = 0; i < buffer.length; i += 1) {
      crc ^= buffer[i];
      for (let bit = 0; bit < 8; bit += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function showMainWindow() {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createWindow();
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
  }

  function updateTrayTooltip() {
    if (!tray || tray.isDestroyed()) {
      return;
    }
    const connText =
      supabaseState === 'connected'
        ? `Conectado (${config.pairCode})`
        : supabaseState === 'connecting'
          ? 'Conectando...'
          : 'Sin conectar';
    const letopText = letopStatus.found ? 'LETOP abierto' : 'LETOP cerrado';
    tray.setToolTip(`Visual Corp LETOP Bridge · ${connText} · ${letopText}`);
  }

  function setupTray() {
    trayIcon = createBrandTrayIcon();
    tray = new Tray(trayIcon);

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Abrir panel',
        click: () => showMainWindow(),
      },
      {
        label: 'Buscar actualizaciones',
        click: () => {
          showMainWindow();
          triggerUpdateCheck(true);
        },
      },
      { type: 'separator' },
      {
        label: 'Salir',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setContextMenu(contextMenu);
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
    updateTrayTooltip();
  }

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 980,
      height: 780,
      minWidth: 500,
      minHeight: 600,
      show: false,
      title: 'Visual Corp LETOP Bridge',
      icon: trayIcon || undefined,
      autoHideMenuBar: true,
      backgroundColor: '#f5f3fa',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    mainWindow.setMenuBarVisibility(false);

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
      if (!targetUrl.startsWith('file://')) {
        event.preventDefault();
      }
    });

    mainWindow.once('ready-to-show', () => {
      if (!process.argv.includes('--hidden')) {
        mainWindow.show();
      }
    });

    mainWindow.on('close', (event) => {
      if (!isQuitting) {
        event.preventDefault();
        mainWindow.hide();
      }
    });

    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  }

  function setupAutoUpdater() {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      emitUpdateStatus({
        state: 'checking',
        message: 'Buscando actualizaciones en GitHub Releases...',
      });
    });

    autoUpdater.on('update-available', (info) => {
      const nextVersion = info?.version || 'nueva';
      appendLog('info', `Nueva versión disponible: v${nextVersion}. Descargando...`);
      emitUpdateStatus({
        state: 'available',
        version: nextVersion,
        percent: 0,
        message: `Nueva versión v${nextVersion} encontrada. Descargando...`,
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      emitUpdateStatus({
        state: 'not-available',
        version: info?.version || app.getVersion(),
        percent: 0,
        message: `Tienes la versión más reciente (v${app.getVersion()}).`,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      const percent = Math.max(0, Math.min(100, Math.round(progress?.percent || 0)));
      emitUpdateStatus({
        state: 'progress',
        percent,
        message: `Descargando actualización: ${percent}%`,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      const nextVersion = info?.version || 'nueva';
      appendLog('success', `Actualización v${nextVersion} lista para instalar.`);
      emitUpdateStatus({
        state: 'downloaded',
        version: nextVersion,
        percent: 100,
        message: `Actualización v${nextVersion} descargada. Lista para reiniciar e instalar.`,
      });
    });

    autoUpdater.on('error', (error) => {
      const msg = error?.message || 'No se pudieron comprobar actualizaciones.';
      appendLog('warn', `Auto-updater: ${msg}`);
      emitUpdateStatus({
        state: 'error',
        message: `Error de actualización: ${msg}`,
      });
    });
  }

  async function triggerUpdateCheck(manual = false) {
    if (!app.isPackaged) {
      const msg = 'Auto-actualización activa únicamente en el instalador empaquetado (.exe).';
      if (manual) {
        appendLog('info', msg);
      }
      emitUpdateStatus({
        state: 'not-available',
        version: app.getVersion(),
        percent: 0,
        message: msg,
      });
      return { ok: true, message: msg };
    }

    try {
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch (error) {
      const msg = error?.message || 'Error al buscar actualizaciones.';
      emitUpdateStatus({
        state: 'error',
        message: msg,
      });
      return { ok: false, message: msg };
    }
  }

  function handleDeepLinkFromArgv(argv) {
    if (!Array.isArray(argv)) {
      return;
    }
    const rawLink = argv.find((arg) => typeof arg === 'string' && /^vc-letop:\/\//i.test(arg.trim()));
    if (!rawLink) {
      return;
    }
    try {
      parseSetupString(rawLink);
      connectSupabase();
      showMainWindow();
    } catch (error) {
      appendLog('error', `Enlace vc-letop inválido: ${error.message}`);
    }
  }

  function registerIpcHandlers() {
    ipcMain.handle('bridge:get-state', async () => {
      await refreshLetopStatus();
      return getSnapshot();
    });

    ipcMain.handle('bridge:apply-setup', async (_event, raw) => {
      try {
        parseSetupString(raw);
        await connectSupabase();
        return { ok: true, message: 'Clave rápida aplicada correctamente.', state: getSnapshot() };
      } catch (error) {
        appendLog('warn', error.message);
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:save-config', async (_event, partial) => {
      try {
        if (!partial || typeof partial !== 'object') {
          throw new Error('Datos de configuración inválidos.');
        }

        const prevUrl = config.supabaseUrl;
        const prevKey = config.supabaseKey;
        const prevCode = config.pairCode;

        const candidate = normalizeConfig({
          ...config,
          supabaseUrl: partial.supabaseUrl !== undefined ? partial.supabaseUrl : config.supabaseUrl,
          supabaseKey: partial.supabaseKey !== undefined ? partial.supabaseKey : config.supabaseKey,
          pairCode: partial.pairCode !== undefined ? partial.pairCode : config.pairCode,
          letopWindowMatch:
            partial.letopWindowMatch !== undefined ? partial.letopWindowMatch : config.letopWindowMatch,
          letopExePath: partial.letopExePath !== undefined ? partial.letopExePath : config.letopExePath,
          autoLaunch: partial.autoLaunch !== undefined ? partial.autoLaunch : config.autoLaunch,
        });

        if (candidate.supabaseUrl) {
          const parsedUrl = new URL(candidate.supabaseUrl);
          if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
            throw new Error('La URL de Supabase debe iniciar con https:// o http://.');
          }
        }

        persistConfig(candidate);
        appendLog('info', 'Configuración guardada en userData/config.json.');

        const connectionChanged =
          prevUrl !== candidate.supabaseUrl ||
          prevKey !== candidate.supabaseKey ||
          prevCode !== candidate.pairCode;

        if (connectionChanged) {
          await connectSupabase();
        } else {
          await refreshLetopStatus();
          if (realtimeChannel && supabaseState === 'connected') {
            await publishPresence(connectionEpoch);
          }
        }

        return { ok: true, message: 'Configuración guardada.', state: getSnapshot() };
      } catch (error) {
        appendLog('error', `Error al guardar configuración: ${error.message}`);
        return { ok: false, message: error.message, state: getSnapshot() };
      }
    });

    ipcMain.handle('bridge:pick-exe', async () => {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Seleccionar ejecutable de LETOP',
        filters: [
          { name: 'Programas de Windows (.exe)', extensions: ['exe'] },
          { name: 'Todos los archivos', extensions: ['*'] },
        ],
        properties: ['openFile'],
      });
      if (result.canceled || !result.filePaths.length) {
        return { canceled: true, filePath: '' };
      }
      return { canceled: false, filePath: result.filePaths[0] };
    });

    ipcMain.handle('bridge:refresh-status', async () => {
      const status = await refreshLetopStatus({ force: true });
      return { ok: true, letop: status, state: getSnapshot() };
    });

    ipcMain.handle('bridge:capture-point', async (_event, buttonKey) => {
      const normalizedKey = String(buttonKey || '').trim();
      if (!VALID_BUTTON_KEYS.has(normalizedKey)) {
        return { ok: false, message: 'Botón no válido para calibración.' };
      }

      const captureResult = await enqueueWin32Action(() =>
        execWin32Script({
          mode: 'capture',
          windowMatch: config.letopWindowMatch || 'LETOP',
        })
      );

      if (!captureResult?.ok) {
        const msg = captureResult?.message || 'No se pudo capturar el botón en LETOP.';
        appendLog('warn', `Calibración "${normalizedKey}" fallida: ${msg}`);
        return { ok: false, message: msg, state: getSnapshot() };
      }

      if (
        captureResult.insideWindow === false ||
        captureResult.relX < 0 ||
        captureResult.relX > 1 ||
        captureResult.relY < 0 ||
        captureResult.relY > 1
      ) {
        const msg =
          'El cursor quedó fuera de la ventana de LETOP al terminar la cuenta regresiva. Intenta de nuevo sobre el botón.';
        appendLog('warn', `Calibración "${normalizedKey}": ${msg}`);
        return { ok: false, message: msg, state: getSnapshot() };
      }

      const nextPoints = {
        ...config.points,
        [normalizedKey]: sanitizePoint({
          relX: captureResult.relX,
          relY: captureResult.relY,
          offsetX: captureResult.offsetX,
          offsetY: captureResult.offsetY,
          width: captureResult.width,
          height: captureResult.height,
          title: captureResult.title,
          capturedAt: new Date().toISOString(),
        }),
      };

      persistConfig({ ...config, points: nextPoints });
      letopStatus = {
        ...letopStatus,
        found: true,
        minimized: false,
        title: captureResult.title || letopStatus.title,
        width: captureResult.width || letopStatus.width,
        height: captureResult.height || letopStatus.height,
        checkedAt: new Date().toISOString(),
      };
      appendLog(
        'success',
        `Botón "${normalizedKey}" calibrado (${Math.round(captureResult.relX * 100)}%, ${Math.round(
          captureResult.relY * 100
        )}%) en "${captureResult.title}".`
      );
      emitState();
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }

      return { ok: true, point: nextPoints[normalizedKey], state: getSnapshot() };
    });

    ipcMain.handle('bridge:test-point', async (_event, buttonKey) => {
      const normalizedKey = String(buttonKey || '').trim();
      if (!VALID_BUTTON_KEYS.has(normalizedKey)) {
        return { ok: false, message: 'Botón no válido.' };
      }

      const point = config.points?.[normalizedKey];
      if (!point) {
        return { ok: false, message: 'Este botón todavía no está calibrado.' };
      }

      const result = await enqueueWin32Action(() =>
        execWin32Script({
          mode: 'click',
          windowMatch: config.letopWindowMatch || 'LETOP',
          exePath: config.letopExePath || '',
          relX: point.relX,
          relY: point.relY,
          waitMs: 9000,
        })
      );

      const ok = Boolean(result?.ok);
      const message = String(result?.message || (ok ? 'Prueba ejecutada.' : 'Falló la prueba de clic.'));
      lastAction = {
        action: `test:${normalizedKey}`,
        ok,
        message,
        at: new Date().toISOString(),
      };
      appendLog(ok ? 'success' : 'error', `Prueba "${normalizedKey}": ${message}`);
      await refreshLetopStatus({ force: true });
      emitState();
      return { ok, message, state: getSnapshot() };
    });

    ipcMain.handle('bridge:clear-point', async (_event, buttonKey) => {
      const normalizedKey = String(buttonKey || '').trim();
      if (!VALID_BUTTON_KEYS.has(normalizedKey)) {
        return { ok: false, message: 'Botón no válido.' };
      }
      persistConfig({
        ...config,
        points: {
          ...config.points,
          [normalizedKey]: null,
        },
      });
      appendLog('info', `Calibración borrada para "${normalizedKey}".`);
      if (realtimeChannel && supabaseState === 'connected') {
        await publishPresence(connectionEpoch);
      }
      return { ok: true, state: getSnapshot() };
    });

    ipcMain.handle('bridge:check-updates', async () => {
      return triggerUpdateCheck(true);
    });

    ipcMain.handle('bridge:install-update', () => {
      if (!app.isPackaged || updateStatus.state !== 'downloaded') {
        return { ok: false, message: 'No hay actualización descargada lista para instalar.' };
      }
      isQuitting = true;
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
      return { ok: true };
    });

    ipcMain.handle('bridge:clear-logs', () => {
      logs.length = 0;
      emitState();
      return { ok: true, state: getSnapshot() };
    });
  }

  app.on('second-instance', (_event, argv) => {
    showMainWindow();
    handleDeepLinkFromArgv(argv);
  });

  app.on('before-quit', async () => {
    isQuitting = true;
    if (statusPollTimer) {
      clearInterval(statusPollTimer);
      statusPollTimer = null;
    }
    if (updateTimer) {
      clearInterval(updateTimer);
      updateTimer = null;
    }
    await teardownSupabase();
  });

  app.on('window-all-closed', () => {
    // Kept running in system tray on Windows until user clicks "Salir".
  });

  app.whenReady().then(async () => {
    loadConfig();
    applyAutoLaunch(config.autoLaunch);

    setupTray();
    registerIpcHandlers();
    createWindow();
    setupAutoUpdater();

    handleDeepLinkFromArgv(process.argv);
    await refreshLetopStatus({ force: true });
    await connectSupabase();

    statusPollTimer = setInterval(() => {
      refreshLetopStatus();
    }, 10000);

    if (app.isPackaged) {
      setTimeout(() => {
        triggerUpdateCheck(false);
      }, 3500);
      updateTimer = setInterval(() => {
        triggerUpdateCheck(false);
      }, UPDATE_CHECK_INTERVAL_MS);
    }
  });
}
