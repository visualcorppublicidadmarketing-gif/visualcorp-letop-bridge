'use strict';

// Parses explicit PrintExp captions only. Missing, malformed, or conflicting
// observations return null; this function does not infer a job's completion.
const FIELDS = [
  ['jobSize', 'Job Size'],
  ['printProgress', 'Print Progress'],
  ['printLength', 'Print Length'],
  ['printTime', 'Print Time'],
  ['printSpeed', 'Print Speed'],
  ['printDirect', 'Print Direct'],
  ['xMargin', 'X Margin'],
];
const labelPattern = FIELDS.map(([, label]) => label.replace(/ /g, '\\s+')).join('|');
const labelOnly = new RegExp(`^(${labelPattern})\\s*[:=]?\\s*$`, 'i');
const labelValue = new RegExp(`^(${labelPattern})\\s*[:=]\\s*(.+)$`, 'i');
const lookup = new Map(FIELDS.map(([key, label]) => [label.toLowerCase(), key]));
const num = '(\\d+(?:[.,]\\d+)?)';
const numberValue = (value) => Number(value.replace(',', '.'));

function parseValue(key, raw) {
  const text = raw.trim();
  if (key === 'jobSize') {
    const match = text.match(new RegExp(`^${num}\\s*(?:mm)?\\s*[x×]\\s*${num}\\s*mm$`, 'i'));
    if (!match) return null;
    const widthMm = numberValue(match[1]);
    const heightMm = numberValue(match[2]);
    if (!(widthMm > 0 && heightMm > 0) || !Number.isFinite(widthMm + heightMm)) return null;
    return { widthMm, heightMm, widthCm: widthMm / 10, heightCm: heightMm / 10, widthM: widthMm / 1000, heightM: heightMm / 1000 };
  }
  if (key === 'printProgress') {
    const match = text.match(new RegExp(`^${num}\\s*%$`));
    if (!match) return null;
    const value = numberValue(match[1]);
    return Number.isFinite(value) && value <= 100 ? { value, unit: '%' } : null;
  }
  if (key === 'printLength' || key === 'xMargin') {
    const match = text.match(new RegExp(`^${num}\\s*(mm|cm|m)$`, 'i'));
    if (!match) return null;
    const value = numberValue(match[1]);
    return Number.isFinite(value) ? { value, unit: match[2].toLowerCase() } : null;
  }
  if (key === 'printTime') {
    // Preserve both displayed readings without guessing their meaning.
    const timePattern = /^(?:\d{1,4}:\d{2}(?::\d{2})?|\d+(?:[.,]\d+)?\s*(?:s|sec|seconds?|min|minutes?|h|hours?))$/i;
    const readings = text.split(/\s*\/\s*/);
    if (readings.length > 2 || readings.some((reading) => !timePattern.test(reading))) return null;
    if (readings.some((reading) => reading.includes(':') && reading.split(':').slice(1).some((part) => Number(part) >= 60))) return null;
    return { value: text, unit: 'display' };
  }
  if (key === 'printSpeed') {
    return /^(?:Low|Middle|High)$/i.test(text) ? { value: text, unit: 'display' } : null;
  }
  if (key === 'printDirect') {
    return /^(?:Left|Right|Bidirect)$/i.test(text) ? { value: text, unit: 'display' } : null;
  }
  return null;
}

// Adjacent pairs are opt-in: callers must establish visibility, geometry,
// reading order and a unique label/value correspondence first.
function parsePrintExpTelemetry(input, { allowAdjacentValues = false } = {}) {
  const result = Object.fromEntries(FIELDS.map(([key]) => [key, null]));
  if (typeof input !== 'string' || !input.trim()) return result;
  const lines = input.split(/\r?\n|\s+[·|]\s+/).map((line) => line.trim());
  const found = new Map();
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    let match = line.match(labelValue);
    let raw = match?.[2];
    if (!match) {
      match = line.match(labelOnly);
      if (!match) continue;
      // A label alone owns only the immediate next non-label line.
      const next = lines[index + 1];
      if (allowAdjacentValues && next && !labelOnly.test(next) && !labelValue.test(next)) {
        raw = next;
        index += 1;
      } else raw = '';
    }
    const key = lookup.get(match[1].toLowerCase().replace(/\s+/g, ' '));
    const value = parseValue(key, raw);
    if (!found.has(key)) found.set(key, []);
    found.get(key).push(value);
  }
  for (const [key, values] of found) {
    if (values.every((value) => value !== null && JSON.stringify(value) === JSON.stringify(values[0]))) result[key] = values[0];
  }
  return result;
}

function normalizeSpeedMode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'normal';
  if (/(low|slow|lento|lenta|fine|high\s*quality|hq|alta\s*calidad|8\s*pass|12\s*pass|16\s*pass)/i.test(s)) {
    return 'slow';
  }
  if (/(high|fast|rapido|rápido|rapida|rápida|draft|borrador|production|2\s*pass|3\s*pass)/i.test(s)) {
    return 'fast';
  }
  return 'normal';
}

function normalizeDirectionMode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'bidirect';
  if (/\bleft\b|\bizquierda\b/i.test(s)) return 'left';
  if (/\bright\b|\bderecha\b/i.test(s)) return 'right';
  if (/\bunidirect|\bunidireccional|\buni\b/i.test(s)) return 'unidirect';
  if (/\bbidirect|\bbidireccional|\bbi\b/i.test(s)) return 'bidirect';
  return 'bidirect';
}

function parseSingleDurationSeconds(part) {
  const txt = String(part || '').trim();
  if (!txt) return null;
  if (txt.includes(':')) {
    const segs = txt.split(':').map((n) => Number(n));
    if (segs.some((n) => !Number.isFinite(n) || n < 0)) return null;
    if (segs.length === 2) return Math.round(segs[0] * 60 + segs[1]);
    if (segs.length === 3) return Math.round(segs[0] * 3600 + segs[1] * 60 + segs[2]);
    return null;
  }
  const m = txt.match(/^(\d+(?:[.,]\d+)?)\s*(s|sec|seconds?|min|minutes?|h|hours?)$/i);
  if (!m) return null;
  const val = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(val) || val < 0) return null;
  const unit = m[2].toLowerCase();
  if (unit.startsWith('h')) return Math.round(val * 3600);
  if (unit.startsWith('m')) return Math.round(val * 60);
  return Math.round(val);
}

function parsePrintTimeToSeconds(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return { elapsedSeconds: null, totalSeconds: null };
  const parts = txt.split(/\s*\/\s*/).map((p) => parseSingleDurationSeconds(p));
  if (parts.length === 1) {
    return { elapsedSeconds: parts[0], totalSeconds: null };
  }
  if (parts.length === 2) {
    return { elapsedSeconds: parts[0], totalSeconds: parts[1] };
  }
  return { elapsedSeconds: null, totalSeconds: null };
}

module.exports = {
  parsePrintExpTelemetry,
  normalizeSpeedMode,
  normalizeDirectionMode,
  parsePrintTimeToSeconds,
};
