import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function walkJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkJsFiles(full));
    } else if (entry.isFile() && /\.(?:js|mjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function lineNumberAt(text, index) {
  return text.slice(0, index).split(/\r?\n/).length;
}

function main() {
  const errors = [];

  const mainPath = path.join(ROOT, 'src', 'main.js');
  const preloadPath = path.join(ROOT, 'src', 'preload.js');
  const appPath = path.join(ROOT, 'src', 'renderer', 'app.js');
  const htmlPath = path.join(ROOT, 'src', 'renderer', 'index.html');
  const gwPath = path.join(ROOT, 'src', 'remote-file-gateway.js');

  const mainSrc = fs.readFileSync(mainPath, 'utf8');
  const preloadSrc = fs.readFileSync(preloadPath, 'utf8');
  const appSrc = fs.readFileSync(appPath, 'utf8');
  const htmlSrc = fs.readFileSync(htmlPath, 'utf8');
  const gwSrc = fs.readFileSync(gwPath, 'utf8');

  // 1. Duplicate ipcMain.handle in src/main.js
  const mainHandlers = new Map();
  for (const m of mainSrc.matchAll(/ipcMain\.handle\(\s*['"]([^'"]+)['"]/g)) {
    const ch = m[1];
    if (!mainHandlers.has(ch)) mainHandlers.set(ch, []);
    mainHandlers.get(ch).push(lineNumberAt(mainSrc, m.index));
  }
  for (const [ch, lines] of mainHandlers) {
    if (lines.length > 1) {
      errors.push(`[IPC] Handler duplicado en main.js: "${ch}" en líneas ${lines.join(', ')}`);
    }
  }

  // 2. Every ipcRenderer.invoke in preload.js must match ipcMain.handle in main.js
  for (const m of preloadSrc.matchAll(/ipcRenderer\.invoke\(\s*['"]([^'"]+)['"]/g)) {
    const ch = m[1];
    if (!mainHandlers.has(ch)) {
      errors.push(`[IPC] preload.js invoca "${ch}" (línea ${lineNumberAt(preloadSrc, m.index)}) sin handler en main.js`);
    }
  }

  // 3. Every window.letopBridge.<method> in app.js must exist in preload.js
  const preloadMethods = new Set();
  for (const m of preloadSrc.matchAll(/^\s{2,4}([a-zA-Z0-9_]+)\s*:\s*/gm)) preloadMethods.add(m[1]);
  for (const m of preloadSrc.matchAll(/^\s{2,4}([a-zA-Z0-9_]+)\s*\(/gm)) preloadMethods.add(m[1]);
  for (const m of appSrc.matchAll(/window\.letopBridge\??\.([a-zA-Z0-9_]+)/g)) {
    const method = m[1];
    if (!preloadMethods.has(method)) {
      errors.push(`[Preload] app.js usa window.letopBridge.${method} (línea ${lineNumberAt(appSrc, m.index)}) pero no existe en preload.js`);
    }
  }

  // 4. HTML IDs uniqueness + els mappings in app.js
  const htmlIdLines = new Map();
  for (const m of htmlSrc.matchAll(/\bid=['"]([^'"]+)['"]/g)) {
    const id = m[1];
    if (!htmlIdLines.has(id)) htmlIdLines.set(id, []);
    htmlIdLines.get(id).push(lineNumberAt(htmlSrc, m.index));
  }
  for (const [id, lines] of htmlIdLines) {
    if (lines.length > 1) {
      errors.push(`[HTML] ID duplicado "${id}" en index.html líneas ${lines.join(', ')}`);
    }
  }

  const appLines = appSrc.split(/\r?\n/);
  const elsStart = appLines.findIndex((l) => l.includes('const els = {'));
  if (elsStart === -1) {
    errors.push('[DOM] No se encontró "const els = {" en src/renderer/app.js');
  } else {
    let elsEnd = elsStart;
    for (let i = elsStart + 1; i < appLines.length; i++) {
      if (/^\s*\};/.test(appLines[i])) {
        elsEnd = i;
        break;
      }
    }
    const block = appLines.slice(elsStart, elsEnd + 1).join('\n');
    const elsDefined = new Map();
    for (const m of block.matchAll(/^\s*([a-zA-Z0-9_]+)\s*:\s*document\.getElementById\(['"]([^'"]+)['"]\)/gm)) {
      elsDefined.set(m[1], m[2]);
    }
    for (const m of block.matchAll(/^\s*([a-zA-Z0-9_]+)\s*:/gm)) {
      if (!elsDefined.has(m[1])) elsDefined.set(m[1], null);
    }
    for (const [k, id] of elsDefined) {
      if (id && !htmlIdLines.has(id)) {
        errors.push(`[DOM] els.${k} apunta a id "${id}" inexistente en index.html`);
      }
    }
    for (const m of appSrc.matchAll(/\bels\.([a-zA-Z0-9_]+)/g)) {
      const k = m[1];
      if (!elsDefined.has(k)) {
        errors.push(`[DOM] els.${k} usado en app.js:${lineNumberAt(appSrc, m.index)} sin estar definido en const els`);
      }
    }
  }

  // 5. No synchronous child_process execSync/execFileSync/spawnSync anywhere in src/
  const srcFiles = walkJsFiles(path.join(ROOT, 'src'));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/\b(execSync|execFileSync|spawnSync)\b/.test(line)) {
        errors.push(`[Blocking] ${rel}:${idx + 1} usa llamada síncrona de proceso (${line.trim()})`);
      }
      // 7a. No .catch() directly chained on Postgrest builder
      if (
        /\.from\([^)]*\)\s*\.(select|upsert|insert|update|delete|rpc)\([^)]*\)\.catch\(/.test(line)
        || /\.rpc\([^)]*\)\.catch\(/.test(line)
      ) {
        errors.push(`[Supabase] ${rel}:${idx + 1} encadena .catch() sobre builder de Supabase`);
      }
    });
  }

  // 6. No raw fs.createReadStream(...).pipe( in remote-file-gateway.js
  for (const m of gwSrc.matchAll(/fs\.createReadStream\([^)]+\)\.pipe\(/g)) {
    errors.push(`[Gateway] src/remote-file-gateway.js:${lineNumberAt(gwSrc, m.index)} usa createReadStream().pipe() sin manejo de error`);
  }

  // 7b. No bare state.metrics bug in app.js
  for (const m of appSrc.matchAll(/(?<![a-zA-Z0-9_?.])\bstate\.metrics\b/g)) {
    errors.push(`[Renderer] src/renderer/app.js:${lineNumberAt(appSrc, m.index)} referencia bare state.metrics en lugar de appState?.metrics`);
  }

  if (errors.length) {
    console.error(`[LINT FAIL] Se detectaron ${errors.length} error(es) estáticos:`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(`[LINT PASS] ${mainHandlers.size} handlers IPC, preload, DOM/HTML IDs, 0 bloqueos execSync/stream.pipe y 0 state.metrics verificados en ${srcFiles.length} archivos.`);
}

main();
