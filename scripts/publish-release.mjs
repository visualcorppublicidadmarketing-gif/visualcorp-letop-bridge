import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function runCmd(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(cmd),
    ...opts,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} finalizó con código ${res.status}`);
  }
}

function runGhCapture(args) {
  return execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = String(pkg.version || '').trim();
  if (!version) throw new Error('No se encontró "version" en package.json');
  const tag = `v${version}`;

  console.log(`[publish:safe] 1/5 Ejecutando lint y compilación local para ${tag} (--publish never)...`);
  runCmd('node', ['scripts/lint-static.mjs']);
  runCmd(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['electron-builder', '--win', '--publish', 'never']);

  console.log(`[publish:safe] 2/5 Verificando artefactos generados en dist/ ...`);
  const expectedFiles = [
    `Visual-Corp-Control-Setup-${version}.exe`,
    `Visual-Corp-Control-Setup-${version}.exe.blockmap`,
    'latest.yml',
  ];
  const fullPaths = [];
  for (const name of expectedFiles) {
    const filePath = path.join(ROOT, 'dist', name);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Falta el artefacto esperado en dist/: ${name}`);
    }
    const size = fs.statSync(filePath).size;
    if (size <= 0) {
      throw new Error(`El artefacto ${name} está vacío (0 bytes)`);
    }
    console.log(`  ✓ ${name} (${size} bytes)`);
    fullPaths.push(filePath);
  }

  console.log(`[publish:safe] 3/5 Asegurando release borrador ${tag} en GitHub...`);
  let releaseExists = false;
  try {
    runGhCapture(['release', 'view', tag, '--json', 'tagName']);
    releaseExists = true;
  } catch {
    releaseExists = false;
  }
  if (!releaseExists) {
    runCmd('gh', ['release', 'create', tag, '--draft', '--title', `Visual Corp Control ${tag}`, '--generate-notes']);
  }

  console.log(`[publish:safe] 4/5 Subiendo los 3 artefactos con --clobber...`);
  runCmd('gh', ['release', 'upload', tag, ...fullPaths, '--clobber']);

  console.log(`[publish:safe] 5/5 Re-verificando adjuntos y publicando ${tag} (draft=false)...`);
  const meta = JSON.parse(runGhCapture(['release', 'view', tag, '--json', 'tagName,isDraft,url,assets']));
  const uploaded = new Map((meta.assets || []).map((a) => [a.name, a]));
  for (const name of expectedFiles) {
    const asset = uploaded.get(name);
    if (!asset || asset.state !== 'uploaded') {
      throw new Error(`El adjunto ${name} no quedó en estado uploaded en GitHub Release ${tag}`);
    }
  }
  if (meta.isDraft) {
    runCmd('gh', ['release', 'edit', tag, '--draft=false']);
  }
  const finalMeta = JSON.parse(runGhCapture(['release', 'view', tag, '--json', 'tagName,isDraft,url,assets']));
  if (finalMeta.isDraft) {
    throw new Error(`El release ${tag} sigue en borrador tras intentar publicarlo`);
  }
  console.log(`[publish:safe] OK Release ${finalMeta.tagName} publicado atómicamente: ${finalMeta.url}`);
  for (const a of finalMeta.assets || []) {
    console.log(`  - ${a.name}: ${a.size} bytes (${a.state})`);
  }
}

try {
  main();
} catch (err) {
  console.error(`[publish:safe ERROR] ${err?.message || err}`);
  process.exit(1);
}
