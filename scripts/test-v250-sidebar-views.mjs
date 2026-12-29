import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('v2.50.0 index.html exposes 6 sidebar views, presets, and full sidebar configuration controls', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  for (const mode of ['expanded', 'compact', 'hover-rail', 'floating', 'dock', 'hidden']) {
    assert.ok(html.includes(`value="${mode}"`), `Falta opción de barra lateral value="${mode}"`);
    assert.ok(html.includes(`data-sidebar-preset="${mode}"`), `Falta tarjeta visual data-sidebar-preset="${mode}"`);
  }
  for (const id of [
    'sidebarViewPresetGrid',
    'settingsSidebarSideSelect',
    'settingsSidebarWidthSelect',
    'settingsSidebarNavStyleSelect',
    'settingsSidebarShowFooterToggle',
    'settingsSidebarShowBadgesToggle',
    'settingsSidebarShowSelectorsToggle',
    'settingsSidebarExpandAllBtn',
    'settingsSidebarCollapseAllBtn',
    'settingsSidebarResetBtn',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Falta control #${id} en Ajustes`);
  }
  assert.match(html, /v2\.5\d\.\d+/, 'Debe reflejar v2.50.0 o superior');
});

test('v2.50.0 ui-shell.js validates and persists all sidebar view modes and customization options', () => {
  const shellPath = path.join(ROOT, 'src', 'renderer', 'ui-shell.js');
  execFileSync(process.execPath, ['--check', shellPath], { stdio: 'pipe' });
  const shellSrc = fs.readFileSync(shellPath, 'utf8');
  for (const key of [
    'vc_sidebar_side',
    'vc_sidebar_width',
    'vc_sidebar_nav_style',
    'vc_sidebar_show_footer',
    'vc_sidebar_show_badges',
    'vc_sidebar_show_selectors',
  ]) {
    assert.ok(shellSrc.includes(key), `Debe persistir ${key} en localStorage`);
  }
  for (const mode of ['hover-rail', 'floating', 'dock']) {
    assert.ok(shellSrc.includes(`'${mode}'`), `ui-shell.js debe soportar vista '${mode}'`);
  }
  assert.ok(shellSrc.includes('resetSidebarConfig'), 'Debe exponer resetSidebarConfig');
});

test('v2.50.0 styles.css styles hover-rail, floating, dock, right side, nav styles, and presets', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  for (const sel of [
    "body[data-sidebar-mode='hover-rail']",
    "body[data-sidebar-mode='floating']",
    "body[data-sidebar-mode='dock']",
    "body[data-sidebar-side='right']",
    "body[data-sidebar-nav-style='flat']",
    "body[data-sidebar-nav-style='pills']",
    '.sidebar-preset-grid',
    '.sidebar-preset-card',
  ]) {
    assert.ok(css.includes(sel), `Falta regla CSS ${sel}`);
  }
});
