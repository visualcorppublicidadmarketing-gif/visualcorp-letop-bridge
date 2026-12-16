'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  normalizeSpeedMode,
  normalizeDirectionMode,
  parsePrintTimeToSeconds,
} = require('./printexp-parser');

const BASE_SQM_PER_HOUR = 12.0;

const MATERIAL_SPEED_FACTOR = Object.freeze({
  VN: 0.95,
  VM: 0.9,
  EC: 1.0,
  LC: 1.25,
  LT: 1.2,
  BL: 0.85,
  TL: 0.9,
  DTF: 0.45,
  SUB: 1.15,
  OTRO: 1.0,
});

const SPEED_MODE_FACTOR = Object.freeze({
  slow: 0.65,
  normal: 1.0,
  fast: 1.5,
});

const DIRECTION_MODE_FACTOR = Object.freeze({
  bidirect: 1.0,
  left: 0.58,
  right: 0.58,
  unidirect: 0.58,
});

function cleanMaterialCode(raw) {
  const s = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '');
  if (!s) return 'OTRO';
  if (s.startsWith('VN')) return 'VN';
  if (s.startsWith('VM')) return 'VM';
  if (s.startsWith('EC')) return 'EC';
  if (s.startsWith('LC')) return 'LC';
  if (s.startsWith('LT')) return 'LT';
  if (s.startsWith('BL')) return 'BL';
  if (s.startsWith('TL')) return 'TL';
  if (s.startsWith('DTF')) return 'DTF';
  if (s.startsWith('SUB')) return 'SUB';
  return s.slice(0, 8) || 'OTRO';
}

function defaultPriorSqmPerHour({ materialCode = 'OTRO', speedMode = 'normal', directionMode = 'bidirect' } = {}) {
  const matFactor = MATERIAL_SPEED_FACTOR[cleanMaterialCode(materialCode)] || 1.0;
  const spdFactor = SPEED_MODE_FACTOR[normalizeSpeedMode(speedMode)] || 1.0;
  const dirFactor = DIRECTION_MODE_FACTOR[normalizeDirectionMode(directionMode)] || 1.0;
  return Number(Math.max(0.5, BASE_SQM_PER_HOUR * matFactor * spdFactor * dirFactor).toFixed(2));
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function formatDurationHuman(seconds) {
  const totalSec = Number(seconds);
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '--';
  const rounded = Math.round(totalSec);
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

/**
 * Self-learning print duration & ETA estimator stratified by
 * (printer, material, printSpeed, printDirection).
 */
function createPrintTimeLearner({ storagePath = '', onSessionCompleted = null } = {}) {
  let state = { version: 1, buckets: {}, recentSessions: [] };

  if (storagePath) {
    try {
      if (fs.existsSync(storagePath)) {
        const parsed = JSON.parse(fs.readFileSync(storagePath, 'utf8'));
        if (parsed && parsed.version === 1 && parsed.buckets && typeof parsed.buckets === 'object') {
          state = {
            version: 1,
            buckets: parsed.buckets,
            recentSessions: Array.isArray(parsed.recentSessions) ? parsed.recentSessions.slice(0, 200) : [],
          };
        }
      }
    } catch {
      // Corrupted history falls back to clean defaults
    }
  }

  function persist() {
    if (!storagePath) return;
    try {
      fs.mkdirSync(path.dirname(storagePath), { recursive: true });
      const tmp = `${storagePath}.tmp-${process.pid}`;
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmp, storagePath);
    } catch {
      // Ignore non-fatal local disk write failure
    }
  }

  function makeKeys({ printerId, materialCode, speedMode, directionMode }) {
    const p = String(printerId || '*').trim() || '*';
    const m = cleanMaterialCode(materialCode);
    const s = normalizeSpeedMode(speedMode);
    const d = normalizeDirectionMode(directionMode);
    return [
      `${p}|${m}|${s}|${d}`,
      `*|${m}|${s}|${d}`,
      `${p}|*|${s}|${d}`,
      `*|*|${s}|${d}`,
      `*|${m}|*|*`,
    ];
  }

  function getLearnedRate({ printerId, materialCode, speedMode, directionMode }) {
    const keys = makeKeys({ printerId, materialCode, speedMode, directionMode });
    for (let i = 0; i < keys.length; i += 1) {
      const b = state.buckets[keys[i]];
      if (b && Number(b.samples) > 0 && Number(b.sqmPerHour) > 0.1) {
        return {
          sqmPerHour: Number(b.sqmPerHour),
          samples: Number(b.samples),
          sourceKey: keys[i],
          sourceTier: i === 0 ? 'exact' : i <= 2 ? 'combo' : 'fallback',
        };
      }
    }
    return {
      sqmPerHour: defaultPriorSqmPerHour({ materialCode, speedMode, directionMode }),
      samples: 0,
      sourceKey: 'default-prior',
      sourceTier: 'prior',
    };
  }

  function updateBucket(key, measuredSqmPerHour) {
    if (!Number.isFinite(measuredSqmPerHour) || measuredSqmPerHour < 0.2 || measuredSqmPerHour > 250) return;
    const prev = state.buckets[key];
    const alpha = 0.25;
    if (!prev || !Number.isFinite(Number(prev.sqmPerHour))) {
      state.buckets[key] = {
        sqmPerHour: Number(measuredSqmPerHour.toFixed(3)),
        samples: 1,
        updatedAt: new Date().toISOString(),
      };
      return;
    }
    const nextRate = prev.samples < 3
      ? ((prev.sqmPerHour * prev.samples) + measuredSqmPerHour) / (prev.samples + 1)
      : (prev.sqmPerHour * (1 - alpha)) + (measuredSqmPerHour * alpha);
    state.buckets[key] = {
      sqmPerHour: Number(nextRate.toFixed(3)),
      samples: Number(prev.samples || 0) + 1,
      updatedAt: new Date().toISOString(),
    };
  }

  const activeByPrinter = new Map();

  function finalizeSession(printerKey, session, nowMs, finalPct = 100) {
    activeByPrinter.delete(printerKey);
    const totalSqm = Number(session.totalSqm || 0);
    let elapsedSeconds = Math.round((session.activeElapsedMs || 0) / 1000);
    if (session.lastRipElapsedSeconds > elapsedSeconds) {
      elapsedSeconds = session.lastRipElapsedSeconds;
    }
    if (elapsedSeconds < 15) return null;

    // Extrapolate slightly if captured right at >=85% before 100% tick
    const pctDone = clamp(Number(finalPct || session.maxProgress || 100), 1, 100);
    const normalizedElapsedSeconds = pctDone < 98 ? Math.round((elapsedSeconds * 100) / pctDone) : elapsedSeconds;

    let effectiveSqmPerHour = null;
    if (totalSqm > 0.02 && normalizedElapsedSeconds >= 15) {
      effectiveSqmPerHour = Number((totalSqm / (normalizedElapsedSeconds / 3600)).toFixed(3));
      const keys = makeKeys({
        printerId: session.printerId,
        materialCode: session.materialCode,
        speedMode: session.speedMode,
        directionMode: session.directionMode,
      });
      for (const k of keys) {
        updateBucket(k, effectiveSqmPerHour);
      }
    }

    const completed = {
      printerId: session.printerId,
      printerName: session.printerName || null,
      jobFile: session.jobFile || null,
      orderCode: session.orderCode || null,
      materialCode: session.materialCode,
      speedMode: session.speedMode,
      directionMode: session.directionMode,
      widthCm: session.widthCm || null,
      heightCm: session.heightCm || null,
      totalSqm: totalSqm > 0 ? Number(totalSqm.toFixed(3)) : null,
      elapsedSeconds: normalizedElapsedSeconds,
      estimatedSeconds: session.initialEstimatedSeconds || null,
      effectiveSqmPerHour,
      ripProgram: session.ripProgram || null,
      startedAt: new Date(session.startedAtMs).toISOString(),
      completedAt: new Date(nowMs).toISOString(),
    };

    state.recentSessions.unshift(completed);
    if (state.recentSessions.length > 200) {
      state.recentSessions.length = 200;
    }
    persist();

    if (typeof onSessionCompleted === 'function') {
      try {
        Promise.resolve(onSessionCompleted(completed)).catch(() => {});
      } catch {
        // Ignore callback failure
      }
    }
    return completed;
  }

  function observeLivePrint({
    printerId = 'default',
    printerName = null,
    jobFile = null,
    orderCode = null,
    materialCode = 'OTRO',
    speedMode = null,
    directionMode = null,
    widthCm = null,
    heightCm = null,
    totalSqm = null,
    progressPercent = null,
    statusHint = 'idle',
    printTimeRaw = null,
    ripProgram = null,
    nowMs = Date.now(),
  } = {}) {
    const printerKey = String(printerId || 'default').trim() || 'default';
    const cleanMat = cleanMaterialCode(materialCode);
    const cleanSpeed = normalizeSpeedMode(speedMode);
    const cleanDir = normalizeDirectionMode(directionMode);
    const cleanJob = String(jobFile || '').trim() || null;
    const pct = Number.isFinite(Number(progressPercent)) ? clamp(Number(progressPercent), 0, 100) : null;
    const ripTime = parsePrintTimeToSeconds(printTimeRaw);
    const status = String(statusHint || 'idle').toLowerCase();

    const computedSqm = (() => {
      if (Number(totalSqm) > 0) return Number(totalSqm);
      if (Number(widthCm) > 0 && Number(heightCm) > 0) return (Number(widthCm) * Number(heightCm)) / 10000;
      return 0;
    })();

    const rateInfo = getLearnedRate({
      printerId: printerKey,
      materialCode: cleanMat,
      speedMode: cleanSpeed,
      directionMode: cleanDir,
    });
    const priorSeconds = computedSqm > 0.02
      ? Math.round((computedSqm / Math.max(0.2, rateInfo.sqmPerHour)) * 3600)
      : null;

    let session = activeByPrinter.get(printerKey) || null;
    const isPrinting = status === 'printing' || (pct !== null && pct > 0 && pct < 100 && status !== 'paused');
    const isPaused = status === 'paused';

    // Detect completion or job change
    if (session) {
      const jobChanged = cleanJob && session.jobFile && cleanJob.toLowerCase() !== session.jobFile.toLowerCase();
      const bigDrop = pct !== null && session.lastPercent !== null && pct + 20 < session.lastPercent;
      const reachedDone = pct !== null && pct >= 99 && session.lastPercent !== null && session.lastPercent < 99;
      const stoppedAfterHigh = !isPrinting && !isPaused && session.maxProgress >= 85;

      if (reachedDone) {
        session.activeElapsedMs += session.lastStatus === 'printing' ? Math.max(0, Math.min(30000, nowMs - session.lastTickMs)) : 0;
        if (ripTime.elapsedSeconds) session.lastRipElapsedSeconds = ripTime.elapsedSeconds;
        finalizeSession(printerKey, session, nowMs, pct);
        return {
          elapsedSeconds: session.lastRipElapsedSeconds || Math.round(session.activeElapsedMs / 1000),
          etaSeconds: 0,
          etaMinutes: 0,
          totalEstimatedSeconds: session.lastRipElapsedSeconds || Math.round(session.activeElapsedMs / 1000),
          elapsedText: formatDurationHuman(session.lastRipElapsedSeconds || Math.round(session.activeElapsedMs / 1000)),
          etaText: 'Completado',
          materialCode: cleanMat,
          speedMode: cleanSpeed,
          directionMode: cleanDir,
          sqmPerHour: rateInfo.sqmPerHour,
          learnedSamples: rateInfo.samples,
          confidenceTier: rateInfo.sourceTier,
          progressPercent: 100,
        };
      }

      if (jobChanged || bigDrop || stoppedAfterHigh) {
        if (session.maxProgress >= 85) {
          finalizeSession(printerKey, session, nowMs, session.maxProgress);
        } else {
          activeByPrinter.delete(printerKey);
        }
        session = null;
      }
    }

    if (!isPrinting && !isPaused) {
      if (session) activeByPrinter.delete(printerKey);
      return {
        elapsedSeconds: null,
        etaSeconds: priorSeconds,
        etaMinutes: priorSeconds ? Math.max(1, Math.round(priorSeconds / 60)) : null,
        totalEstimatedSeconds: priorSeconds,
        elapsedText: '--',
        etaText: priorSeconds ? formatDurationHuman(priorSeconds) : '--',
        materialCode: cleanMat,
        speedMode: cleanSpeed,
        directionMode: cleanDir,
        sqmPerHour: rateInfo.sqmPerHour,
        learnedSamples: rateInfo.samples,
        confidenceTier: rateInfo.sourceTier,
        progressPercent: pct,
      };
    }

    if (!session) {
      session = {
        printerId: printerKey,
        printerName,
        jobFile: cleanJob,
        orderCode: orderCode || null,
        materialCode: cleanMat,
        speedMode: cleanSpeed,
        directionMode: cleanDir,
        widthCm: Number(widthCm) || null,
        heightCm: Number(heightCm) || null,
        totalSqm: computedSqm > 0 ? computedSqm : null,
        ripProgram: ripProgram || null,
        startedAtMs: nowMs,
        lastTickMs: nowMs,
        activeElapsedMs: 0,
        lastStatus: isPrinting ? 'printing' : 'paused',
        lastPercent: pct,
        maxProgress: pct || 0,
        initialEstimatedSeconds: priorSeconds,
        lastRipElapsedSeconds: ripTime.elapsedSeconds || 0,
        samples: [],
      };
      activeByPrinter.set(printerKey, session);
    } else {
      if (session.lastStatus === 'printing') {
        const dt = clamp(nowMs - session.lastTickMs, 0, 30000);
        session.activeElapsedMs += dt;
      }
      session.lastTickMs = nowMs;
      session.lastStatus = isPrinting ? 'printing' : 'paused';
      if (cleanJob && !session.jobFile) session.jobFile = cleanJob;
      if (orderCode && !session.orderCode) session.orderCode = orderCode;
      if (computedSqm > 0 && !session.totalSqm) session.totalSqm = computedSqm;
      if (widthCm && !session.widthCm) session.widthCm = Number(widthCm);
      if (heightCm && !session.heightCm) session.heightCm = Number(heightCm);
      if (cleanMat !== 'OTRO') session.materialCode = cleanMat;
      if (speedMode) session.speedMode = cleanSpeed;
      if (directionMode) session.directionMode = cleanDir;
      if (ripTime.elapsedSeconds) session.lastRipElapsedSeconds = ripTime.elapsedSeconds;
      if (pct !== null) {
        session.lastPercent = pct;
        if (pct > session.maxProgress) session.maxProgress = pct;
      }
    }

    if (pct !== null && (session.samples.length === 0 || session.samples[session.samples.length - 1].pct !== pct)) {
      session.samples.push({ pct, activeMs: session.activeElapsedMs });
      if (session.samples.length > 12) session.samples.shift();
    }

    const elapsedSeconds = Math.max(
      ripTime.elapsedSeconds || 0,
      Math.round(session.activeElapsedMs / 1000)
    );

    // Live velocity from sliding window
    let liveRemainingSec = null;
    let liveTotalSec = null;
    if (pct !== null && pct > 0 && pct < 100) {
      if (ripTime.totalSeconds && ripTime.totalSeconds > elapsedSeconds) {
        liveRemainingSec = ripTime.totalSeconds - elapsedSeconds;
        liveTotalSec = ripTime.totalSeconds;
      } else if (session.samples.length >= 2) {
        const first = session.samples[0];
        const last = session.samples[session.samples.length - 1];
        const dPct = last.pct - first.pct;
        const dSec = (last.activeMs - first.activeMs) / 1000;
        if (dPct >= 0.4 && dSec >= 2) {
          const pctPerSec = dPct / dSec;
          liveRemainingSec = Math.round((100 - pct) / pctPerSec);
          liveTotalSec = Math.round(elapsedSeconds + liveRemainingSec);
        }
      }
    }

    // Blended ETA: progressive fusion between learned (material+speed+direction) prior and live velocity
    let etaSeconds = null;
    if (pct !== null && pct >= 100) {
      etaSeconds = 0;
    } else if (priorSeconds && liveRemainingSec !== null) {
      const priorRemaining = Math.max(1, Math.round(priorSeconds * ((100 - (pct || 0)) / 100)));
      const wLive = clamp(((pct || 0) - 2) / 25, 0.25, 0.85);
      etaSeconds = Math.max(1, Math.round((liveRemainingSec * wLive) + (priorRemaining * (1 - wLive))));
    } else if (liveRemainingSec !== null) {
      etaSeconds = Math.max(1, Math.round(liveRemainingSec));
    } else if (priorSeconds) {
      const fracLeft = pct !== null ? clamp((100 - pct) / 100, 0.01, 1) : 1;
      etaSeconds = Math.max(1, Math.round(priorSeconds * fracLeft));
    }

    const totalEstimatedSeconds = etaSeconds !== null
      ? Math.max(elapsedSeconds + etaSeconds, liveTotalSec || priorSeconds || 0)
      : priorSeconds;

    return {
      elapsedSeconds,
      etaSeconds,
      etaMinutes: etaSeconds !== null ? Math.max(1, Math.round(etaSeconds / 60)) : null,
      totalEstimatedSeconds,
      elapsedText: formatDurationHuman(elapsedSeconds),
      etaText: etaSeconds !== null ? formatDurationHuman(etaSeconds) : '--',
      materialCode: session.materialCode,
      speedMode: session.speedMode,
      directionMode: session.directionMode,
      sqmPerHour: rateInfo.sqmPerHour,
      learnedSamples: rateInfo.samples,
      confidenceTier: rateInfo.sourceTier,
      progressPercent: pct,
      paused: isPaused,
    };
  }

  function getStats() {
    const topBuckets = Object.entries(state.buckets || {})
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => (b.samples || 0) - (a.samples || 0))
      .slice(0, 20);
    return {
      totalSessions: state.recentSessions.length,
      bucketCount: Object.keys(state.buckets || {}).length,
      recentSessions: state.recentSessions.slice(0, 15),
      topBuckets,
    };
  }

  return {
    observeLivePrint,
    getLearnedRate,
    getStats,
    formatDurationHuman,
  };
}

module.exports = {
  createPrintTimeLearner,
  defaultPriorSqmPerHour,
  cleanMaterialCode,
  formatDurationHuman,
};
