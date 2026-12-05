import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { parsePrintExpTelemetry: parse } = require('../src/printexp-parser.js');

const full = parse(`Job Size: 1200 x 2500 mm
Print Progress: 12.5%
Print Length: 1,25 m
Print Time: 01:02:03
Print Speed: High · Print Direct: Bidirect · X Margin: 12.5 mm`);
assert.deepEqual(full.jobSize, { widthMm: 1200, heightMm: 2500, widthCm: 120, heightCm: 250, widthM: 1.2, heightM: 2.5 });
assert.deepEqual(full.printProgress, { value: 12.5, unit: '%' });
assert.deepEqual(full.printLength, { value: 1.25, unit: 'm' });
assert.deepEqual(full.printTime, { value: '01:02:03', unit: 'display' });
assert.deepEqual(full.printSpeed, { value: 'High', unit: 'display' });
assert.deepEqual(full.printDirect, { value: 'Bidirect', unit: 'display' });
assert.deepEqual(full.xMargin, { value: 12.5, unit: 'mm' });
const separated = parse('Job Size\n200 mm × 350 mm\nPrint Progress\n45,7 %\nPrint Length\n200 cm\nPrint Time\n3 min', { allowAdjacentValues: true });
assert.equal(separated.jobSize.heightM, 0.35);
assert.equal(separated.printProgress.value, 45.7);
assert.deepEqual(separated.printLength, { value: 200, unit: 'cm' });
assert.equal(separated.printTime.value, '3 min');
const bad = parse('File 1200x2500mm 50%\nPrint Progress: 101%\nJob Size: 1200 x 2500\nPrint Length: 200\nX Margin: 2 px\nPrint Time: 01:99');
assert.ok(Object.values(bad).every((value) => value === null));
assert.equal(parse('Print Progress: 10%\nPrint Progress: 20%').printProgress, null);
assert.equal(parse('Print Progress: 10%\nPrint Progress: broken').printProgress, null);
assert.deepEqual(parse('Print Progress: 10%\nPrint Progress: 10%').printProgress, { value: 10, unit: '%' });
assert.equal(parse('Print Speed\nPrint Direct\nBidirect', { allowAdjacentValues: true }).printSpeed, null);
assert.equal(parse('Print Progress\n50%').printProgress, null);
assert.equal(parse('Print Progress\n\n50%', { allowAdjacentValues: true }).printProgress, null);
assert.equal(parse('Print Speed: High · Print Direct: Bidirect').printSpeed.value, 'High');
assert.ok(Object.values(parse(null)).every((value) => value === null));
assert.deepEqual(parse('Print Time: 00:04:45 / 00:04:45').printTime, { value: '00:04:45 / 00:04:45', unit: 'display' });
assert.equal(parse('Print Time: 00:04:45 / 00:99:45').printTime, null);
for (const value of ['Low', 'Middle', 'High']) assert.equal(parse(`Print Speed: ${value}`).printSpeed.value, value);
for (const value of ['Left', 'Right', 'Bidirect']) assert.equal(parse(`Print Direct: ${value}`).printDirect.value, value);
for (const value of ['12 m/s', 'Fast', 'High 2']) assert.equal(parse(`Print Speed: ${value}`).printSpeed, null);
for (const value of ['Vertical', 'Left to right', '12 mm']) assert.equal(parse(`Print Direct: ${value}`).printDirect, null);
console.log('PrintExp parser: todas las pruebas pasaron.');
