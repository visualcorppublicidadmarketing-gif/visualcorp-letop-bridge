import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  mapAccessToControlProfile,
  sanitizeGoogleProfile,
  VALID_VIEW_MODES,
} = require('../src/role-profile-mapper.js');

test('Admin / Owner obtiene todos los modos con defaultViewMode = admin', () => {
  const res = mapAccessToControlProfile(
    {
      roles: [{ key: 'admin', name: 'Administrador', role: 'admin' }],
      permissions: { printer_remote: { view: true, control: true, manage: true } },
    },
    'admin@visualcorp.ec'
  );
  assert.equal(res.defaultViewMode, 'admin');
  assert.deepEqual(res.allowedViewModes, VALID_VIEW_MODES);
  assert.equal(res.roleSummary, 'Administrador');
  assert.equal(res.userEmail, 'admin@visualcorp.ec');
});

test('Impresor (con control remoto) obtiene impresor y taller', () => {
  const res = mapAccessToControlProfile(
    {
      roles: [{ key: 'personal_taller', name: 'Impresor Gran Formato', role: 'production' }],
      permissions: { printer_remote: { view: true, control: true, manage: false } },
    },
    'impresor@visualcorp.ec'
  );
  assert.equal(res.defaultViewMode, 'impresor');
  assert.ok(res.allowedViewModes.includes('impresor'));
  assert.ok(res.allowedViewModes.includes('taller'));
  assert.ok(!res.allowedViewModes.includes('admin'));
});

test('Diseñador Gráfico obtiene disenador sin exigir impresor si no controla máquinas', () => {
  const res = mapAccessToControlProfile(
    {
      roles: [{ key: 'disenador', name: 'Diseñador Gráfico', role: 'production' }],
      permissions: { workshop: { view: true }, printer_remote: { view: true } },
    },
    'diseno@visualcorp.ec'
  );
  assert.equal(res.defaultViewMode, 'disenador');
  assert.ok(res.allowedViewModes.includes('disenador'));
  assert.ok(res.allowedViewModes.includes('taller'));
  assert.ok(!res.allowedViewModes.includes('admin'));
});

test('Inventario (warehouse) obtiene modo inventario sin acceso admin', () => {
  const res = mapAccessToControlProfile(
    {
      roles: [{ key: 'inventario', name: 'Bodega e Inventario', role: 'warehouse' }],
      permissions: { inventory: { view: true, edit: true } },
    },
    'bodega@visualcorp.ec'
  );
  assert.equal(res.defaultViewMode, 'inventario');
  assert.deepEqual(res.allowedViewModes, ['inventario']);
  assert.ok(!res.allowedViewModes.includes('admin'));
});

test('Marketing obtiene marketing sin acceso admin ni impresor', () => {
  const res = mapAccessToControlProfile(
    {
      roles: [{ key: 'marketing', name: 'Marketing Digital', role: 'marketing' }],
      permissions: { marketing: { view: true, edit: true } },
    },
    'mkt@visualcorp.ec'
  );
  assert.equal(res.defaultViewMode, 'marketing');
  assert.deepEqual(res.allowedViewModes, ['marketing']);
});

test('Payload vacío o sin permisos conocidos hace fallback seguro a taller', () => {
  const res = mapAccessToControlProfile({}, 'nuevo@visualcorp.ec');
  assert.equal(res.defaultViewMode, 'taller');
  assert.deepEqual(res.allowedViewModes, ['taller']);
  assert.equal(res.roleSummary, 'Equipo Visual Corp');
});

test('sanitizeGoogleProfile limpia modos inválidos y respeta fallback', () => {
  const sanitized = sanitizeGoogleProfile({
    userEmail: 'test@visualcorp.ec',
    roleSummary: 'Diseño',
    defaultViewMode: 'admin',
    allowedViewModes: ['disenador', 'taller', 'hacker_mode'],
  });
  assert.deepEqual(sanitized.allowedViewModes, ['disenador', 'taller']);
  assert.equal(sanitized.defaultViewMode, 'disenador');
  assert.equal(sanitizeGoogleProfile({ allowedViewModes: [] }), null);
});
