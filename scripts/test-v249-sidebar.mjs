import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('v2.49.0 sidebar organizes views into 5 collapsible categories and compact status grid', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  for (const grp of ['produccion', 'creativo', 'gestion', 'impresion', 'sistema']) {
    assert.ok(html.includes(`data-nav-group="${grp}"`), `Falta categoría ordenada data-nav-group="${grp}"`);
  }
  assert.ok(html.includes('class="nav-group-label nav-group-toggle"'), 'Los grupos deben ser plegables');
  assert.ok(html.includes('class="sidebar-status-grid"'), 'El footer debe agrupar los badges de estado');
  assert.match(html, /v2\.(49|5\d)\.\d+/, 'Debe reflejar v2.49.0 o superior');
});

test('v2.49.0 ui-shell.js persists collapsed nav groups and expands active view group', () => {
  const shellPath = path.join(ROOT, 'src', 'renderer', 'ui-shell.js');
  execFileSync(process.execPath, ['--check', shellPath], { stdio: 'pipe' });
  const shellSrc = fs.readFileSync(shellPath, 'utf8');
  assert.ok(shellSrc.includes('vc_nav_collapsed_groups'), 'Debe persistir vc_nav_collapsed_groups');
  assert.ok(shellSrc.includes('ensureActiveNavGroupExpanded'), 'Debe expandir automáticamente la categoría activa');
});

test('v2.49.0 styles.css widens sidebar, fixes wordmark/collapse-btn clipping, and styles collapsible groups', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  assert.ok(css.includes('--vc-sidebar-w: 252px;'), 'La barra lateral debe tener 252px para evitar recortes');
  assert.ok(css.includes('max-width: 164px;'), 'El wordmark debe dejar espacio garantizado al botón de colapso');
  assert.ok(css.includes('.nav-group.is-collapsed'), 'Debe ocultar ítems cuando la categoría está plegada');
  assert.ok(css.includes('.sidebar-status-grid'), 'Debe estilizar rejilla de estado compacta en el pie');
});
