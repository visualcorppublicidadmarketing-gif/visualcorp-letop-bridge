import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('v2.46.0 Studio Lumina HTML ambient stage, orbs, grid, and lighting controls', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  const requiredFragments = [
    'class="vc-aurora-stage"',
    'vc-orb-cyan',
    'vc-orb-magenta',
    'vc-orb-gold',
    'vc-studio-grid',
    'id="stageLightingCycleBtn"',
    'id="stageThemeToggleBtn"',
    'id="settingsQuickStrip"',
    'id="settingsThemeModeSelect"',
    'id="settingsLightingThemeSelect"',
    'id="vcCursorHalo"',
    'id="vcCursorDot"',
    'id="quickCursorBtn"',
    'id="settingsCursorModeSelect"',
  ];
  for (const frag of requiredFragments) {
    assert.ok(html.includes(frag), `Falta elemento Studio Lumina requerido en index.html: ${frag}`);
  }
  assert.match(html, /v2\.(4[6-9]|5\d)\.\d+/, 'Debe mostrar version v2.46.0+');
});

test('v2.46.0 ui-shell.js lighting theme persistence and spotlight pointer tracking', () => {
  const shellPath = path.join(ROOT, 'src', 'renderer', 'ui-shell.js');
  execFileSync(process.execPath, ['--check', shellPath], { stdio: 'pipe' });

  const shellSrc = fs.readFileSync(shellPath, 'utf8');
  assert.ok(shellSrc.includes('vc_lighting_theme'), 'Debe persistir vc_lighting_theme');
  assert.ok(shellSrc.includes('vc_theme_mode'), 'Debe persistir vc_theme_mode');
  assert.ok(shellSrc.includes('vc_cursor_mode'), 'Debe persistir vc_cursor_mode');
  assert.ok(shellSrc.includes('setThemeMode'), 'Debe exponer setThemeMode');
  assert.ok(shellSrc.includes('toggleThemeMode'), 'Debe exponer toggleThemeMode');
  assert.ok(shellSrc.includes('setCursorMode'), 'Debe exponer setCursorMode');
  assert.ok(shellSrc.includes('toggleCursorMode'), 'Debe exponer toggleCursorMode');
  assert.ok(shellSrc.includes("toLowerCase() === 't'"), 'Debe soportar Alt+T para alternar tema');
  assert.ok(shellSrc.includes('vc-ripple'), 'Debe implementar efecto click ripple');
  assert.ok(shellSrc.includes('setLightingTheme'), 'Debe exponer setLightingTheme');
  assert.ok(shellSrc.includes('cycleLightingTheme'), 'Debe exponer cycleLightingTheme');
  assert.ok(shellSrc.includes("'pointermove'"), 'Debe trackear pointermove para cursor');
  assert.ok(shellSrc.includes('requestAnimationFrame'), 'Debe limitar animaciones con requestAnimationFrame');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('--mx') && appSrc.includes('--my'), 'app.js debe actualizar variables CSS --mx/--my');
});

test('v2.46.0 styles.css Studio Lumina orbs, lighting presets, glass bevels, and reduced-motion guards', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  const requiredCss = [
    '.vc-aurora-stage',
    '@keyframes vcOrbFloatA',
    "body[data-lighting='aurora-neon']",
    "body[data-lighting='stealth-minimal']",
    '.view-pane.active > .glass-card:nth-of-type(2)',
    "body[data-motion='reduced'] .vc-orb",
    "body[data-theme='light']",
    '.settings-quick-strip',
    '@media (max-width: 1320px)',
    'grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr)',
    '.vc-cursor-halo',
    '@keyframes vcGradientFlow',
    '@keyframes vcRippleExpand',
    "body[data-theme='light'] .art-cal-grid-wrap",
    "body[data-theme='light'] .art-kanban-shell",
    "body[data-theme='light'] .work-order-card",
    "body[data-theme='light'] .cmd-palette-card",
    "body[data-theme='light'] .remote-pc-fs-row",
    "body[data-theme='light'] .toast-banner",
  ];
  for (const rule of requiredCss) {
    assert.ok(css.includes(rule), `Falta regla Studio Lumina en styles.css: ${rule}`);
  }
});

test('v2.46.0 image-enhancer.js hides cancel button cleanly once enhancement finishes', () => {
  const enhancerPath = path.join(ROOT, 'src', 'renderer', 'image-enhancer.js');
  execFileSync(process.execPath, ['--check', enhancerPath], { stdio: 'pipe' });
  const src = fs.readFileSync(enhancerPath, 'utf8');
  assert.ok(src.includes("classList.toggle('hidden', pctVal >= 100)"), 'Debe ocultar Cancelar proceso al 100%');
});
