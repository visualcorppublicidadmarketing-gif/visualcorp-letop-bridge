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

module.exports = { parsePrintExpTelemetry };
