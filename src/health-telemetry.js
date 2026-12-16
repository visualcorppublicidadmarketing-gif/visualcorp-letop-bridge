'use strict';

/**
 * Bounded in-memory health & crash telemetry tracker for Visual Corp Control.
 * Tracks uncaught exceptions, renderer crashes, unresponsive UI events, and slow IPC calls.
 */
function createHealthTelemetryTracker({ maxEvents = 25 } = {}) {
  const limit = Math.max(5, Math.min(100, Number(maxEvents) || 25));
  const events = [];
  const counts = {
    crashCount: 0,
    renderGoneCount: 0,
    unresponsiveCount: 0,
    slowIpcCount: 0,
  };
  let lastErrorMessage = '';
  let lastErrorAt = null;
  let lastSlowIpc = null;

  function pushEvent(type, detail = '') {
    const at = new Date().toISOString();
    events.unshift({
      type,
      detail: String(detail || '').slice(0, 260),
      at,
    });
    if (events.length > limit) {
      events.length = limit;
    }
    return at;
  }

  function recordCrash(kind, err) {
    counts.crashCount += 1;
    const msg = err?.message || String(err || kind || 'Error desconocido');
    lastErrorMessage = `[${kind}] ${msg}`.slice(0, 260);
    lastErrorAt = pushEvent('crash', lastErrorMessage);
  }

  function recordRenderGone(reason = 'unknown') {
    counts.renderGoneCount += 1;
    lastErrorMessage = `Renderer cerrado (${reason})`;
    lastErrorAt = pushEvent('render_gone', reason);
  }

  function recordUnresponsive() {
    counts.unresponsiveCount += 1;
    pushEvent('unresponsive', 'La ventana principal tardó en responder');
  }

  function recordSlowIpc(channel, durationMs) {
    const ms = Math.max(0, Math.round(Number(durationMs) || 0));
    counts.slowIpcCount += 1;
    lastSlowIpc = {
      channel: String(channel || 'ipc'),
      durationMs: ms,
      at: pushEvent('slow_ipc', `${channel || 'ipc'} (${ms} ms)`),
    };
  }

  function getStatus() {
    if (counts.renderGoneCount > 0 || counts.crashCount >= 5) return 'critical';
    if (counts.crashCount > 0 || counts.unresponsiveCount > 0 || counts.slowIpcCount >= 3) return 'degraded';
    return 'healthy';
  }

  function getSummary() {
    return {
      status: getStatus(),
      crashCount: counts.crashCount,
      renderGoneCount: counts.renderGoneCount,
      unresponsiveCount: counts.unresponsiveCount,
      slowIpcCount: counts.slowIpcCount,
      lastErrorMessage,
      lastErrorAt,
      lastSlowIpc,
      recentEvents: events.slice(0, 10),
    };
  }

  return {
    recordCrash,
    recordRenderGone,
    recordUnresponsive,
    recordSlowIpc,
    getSummary,
  };
}

module.exports = {
  createHealthTelemetryTracker,
};
