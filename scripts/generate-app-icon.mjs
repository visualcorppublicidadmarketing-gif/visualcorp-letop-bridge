import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const ROOT = path.resolve(import.meta.dirname, '..');
const SVG_SRC = path.join(ROOT, 'src', 'renderer', 'assets', 'visualcorp-symbol.svg');
const BUILD_DIR = path.join(ROOT, 'build');
const ICO_OUT = path.join(BUILD_DIR, 'icon.ico');
const PNG_OUT = path.join(BUILD_DIR, 'icon.png');

const SIZES = [16, 24, 32, 48, 64, 128, 256];

function buildWrappedSvg(rawSvg) {
  const innerMatch = rawSvg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  const innerContent = innerMatch ? innerMatch[1] : rawSvg;
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <linearGradient id="vc-bg-grad" x1="0" y1="0" x2="256" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#17254a" />
      <stop offset="100%" stop-color="#090e1d" />
    </linearGradient>
    <linearGradient id="vc-ring-grad" x1="12" y1="12" x2="244" y2="244" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#00b4ff" stop-opacity="0.95" />
      <stop offset="50%" stop-color="#ff1a9b" stop-opacity="0.92" />
      <stop offset="100%" stop-color="#ffef26" stop-opacity="0.95" />
    </linearGradient>
    <filter id="vc-glow" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#009ee2" flood-opacity="0.45" />
    </filter>
  </defs>
  <rect x="6" y="6" width="244" height="244" rx="56" fill="url(#vc-bg-grad)" stroke="url(#vc-ring-grad)" stroke-width="11" />
  <g transform="translate(13, 18) scale(3.58)" filter="url(#vc-glow)">
    ${innerContent}
  </g>
</svg>`.trim();
}

function encodePngFramesToIco(frames) {
  const count = frames.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type (1 = ICO)
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(frame.size >= 256 ? 0 : frame.size, 0); // Width (0 = 256)
    entry.writeUInt8(frame.size >= 256 ? 0 : frame.size, 1); // Height
    entry.writeUInt8(0, 2); // Color palette
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(frame.buffer.length, 8); // Size in bytes
    entry.writeUInt32LE(offset, 12); // Data offset
    dirEntries.push(entry);
    offset += frame.buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.buffer)]);
}

async function main() {
  const rawSvg = fs.readFileSync(SVG_SRC, 'utf8');
  const badgeSvg = Buffer.from(buildWrappedSvg(rawSvg), 'utf8');
  fs.mkdirSync(BUILD_DIR, { recursive: true });

  const frames = [];
  for (const size of SIZES) {
    const buf = await sharp(badgeSvg, { density: 300 })
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    frames.push({ size, buffer: buf });
    if (size === 256) {
      fs.writeFileSync(PNG_OUT, buf);
    }
  }

  const icoBuffer = encodePngFramesToIco(frames);
  fs.writeFileSync(ICO_OUT, icoBuffer);
  console.log(`Generated ${ICO_OUT} (${icoBuffer.length} B, ${frames.length} sizes) and ${PNG_OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
