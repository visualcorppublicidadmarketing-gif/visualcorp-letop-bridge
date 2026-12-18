import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('v2.45.0 UI Shell HTML markup, Settings cards, and stale version cleanup', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');

  const requiredIds = [
    'appSidebar',
    'sidebarBackdrop',
    'sidebarCollapseBtn',
    'stageTopbar',
    'stageSidebarToggleBtn',
    'stageSidebarModeCycleBtn',
    'stageActiveViewTitle',
    'stageQuickCmdBtn',
    'stageMotionToggleBtn',
    'stageDensityToggleBtn',
    'settingsSidebarModeSelect',
    'settingsMotionModeSelect',
    'settingsDensityModeSelect',
    'settingsAiEnginePill',
    'settingsRefreshAiBtn',
    'settingsInstallEsrganBtn',
    'settingsTiffOutputDirInput',
    'settingsPickTiffOutputBtn',
    'settingsReplicateTokenInput',
    'settingsSaveAiBtn',
    'settingsOpenTiffStudioBtn',
    'settingsOpenEnhancerBtn',
  ];

  for (const id of requiredIds) {
    assert.ok(html.includes(`id="${id}"`), `Falta elemento requerido #${id} en index.html`);
  }

  assert.ok(!html.includes('v2.5.0'), 'No deben quedar versiones obsoletas v2.5.0');
  assert.ok(!html.includes('v2.30.0'), 'No deben quedar versiones obsoletas v2.30.0');
  assert.ok(!html.includes('v2.28.0'), 'No deben quedar versiones obsoletas v2.28.0');
  assert.ok(html.includes('data-settings-tab="appearance"'), 'Debe incluir sub-tab Apariencia e IA');
  assert.ok(html.includes('<script src="ui-shell.js"></script>'), 'Debe cargar ui-shell.js');
});

test('v2.45.0 ui-shell.js syntax, shortcuts, persistence, and embed hooks', () => {
  const shellPath = path.join(ROOT, 'src', 'renderer', 'ui-shell.js');
  assert.ok(fs.existsSync(shellPath), 'Debe existir src/renderer/ui-shell.js');
  execFileSync(process.execPath, ['--check', shellPath], { stdio: 'pipe' });

  const shellSrc = fs.readFileSync(shellPath, 'utf8');
  assert.ok(shellSrc.includes('vc_sidebar_mode'), 'Debe persistir vc_sidebar_mode');
  assert.ok(shellSrc.includes('vc_motion_mode'), 'Debe persistir vc_motion_mode');
  assert.ok(shellSrc.includes('vc_density_mode'), 'Debe persistir vc_density_mode');
  assert.ok(shellSrc.includes("toLowerCase() === 'b'"), 'Debe soportar Ctrl+B');
  assert.ok(shellSrc.includes("ev.key === 'Escape'"), 'Debe soportar Escape para cerrar drawer');
  assert.ok(shellSrc.includes('vcSyncDockedSuiteEmbed'), 'Debe resincronizar webview embebido al colapsar sidebar');
});

test('v2.45.0 styles.css responsive drawer, compact/hidden sidebar, and reduced motion rules', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  const requiredSelectors = [
    "body[data-sidebar-mode='compact']",
    "body[data-sidebar-mode='hidden']",
    'body.drawer-open .sidebar',
    '.stage-topbar',
    "body[data-density='compact']",
    "body[data-motion='reduced']",
    '@media (max-width: 980px)',
    '@keyframes vcStudioPaneEnter',
    '@keyframes vcStudioModalSpring',
  ];
  for (const sel of requiredSelectors) {
    assert.ok(css.includes(sel), `Falta regla CSS requerida: ${sel}`);
  }
});

test('v2.45.0 app.js exposes drawer check and docked embed resync hook', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.ok(appSrc.includes("classList.contains('drawer-open')"), 'hasAnyModalOpen debe contemplar drawer-open');
  assert.ok(appSrc.includes('window.vcSyncDockedSuiteEmbed = scheduleDockedSuiteEmbedSync'), 'app.js debe exponer vcSyncDockedSuiteEmbed');
});
