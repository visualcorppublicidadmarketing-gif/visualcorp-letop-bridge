import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const artNomenclature = require(path.join(ROOT, 'src', 'art-nomenclature.js'));
const hotfolders = require(path.join(ROOT, 'src', 'hotfolders.js'));

function loadViewModes() {
  const code = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'view-modes.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx);
  return ctx.window.vcViewModes;
}

test('v2.21.0: sintaxis de main, preload, renderer/app.js y renderer/view-modes.js', () => {
  for (const rel of [
    'src/main.js',
    'src/preload.js',
    'src/art-nomenclature.js',
    'src/hotfolders.js',
    'src/art-queue-worker.js',
    'src/renderer/view-modes.js',
    'src/renderer/app.js',
  ]) {
    execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'pipe' });
  }
});

test('v2.21.0: extractPosOrderCode y hotfolders detectan códigos VC-YYMMDD-HEX y VC-HEX', () => {
  assert.equal(
    artNomenclature.extractPosOrderCode('VN VC-261028-381ED9 CLIENTE 100x200.tif'),
    'VC-261028-381ED9'
  );
  assert.equal(
    artNomenclature.extractPosOrderCode('LN VC-381ED9 BANNER URGENTE.tif'),
    'VC-381ED9'
  );
  assert.equal(
    artNomenclature.extractPosOrderCode('AR ORD-1042 LOGO 50X50.tif'),
    'ORD-1042'
  );
  assert.equal(
    hotfolders.extractOrderCodeFromFilename('VN VC-261028-381ED9 LETRERO.tif'),
    'VC-261028-381ED9'
  );
  assert.equal(
    hotfolders.extractOrderCodeFromFilename('LN VC-381ED9 BANNER.tif'),
    'VC-381ED9'
  );
});

test('v2.21.0: evaluateArtPreflight detecta RGB, DPI bajo, falta de medidas y archivos pesados', () => {
  const warns = artNomenclature.evaluateArtPreflight(
    { widthCm: null, heightCm: null },
    { colorSpace: 'RGB', dpiX: 50, realWidthCm: null, realHeightCm: null },
    400 * 1024 * 1024
  );
  assert.ok(warns.some((w) => /RGB/i.test(w)));
  assert.ok(warns.some((w) => /DPI/i.test(w)));
  assert.ok(warns.some((w) => /Sin medida/i.test(w)));
  assert.ok(warns.some((w) => /350 MB/i.test(w)));

  const okWarns = artNomenclature.evaluateArtPreflight(
    { widthCm: 100, heightCm: 200 },
    { colorSpace: 'CMYK', dpiX: 150 },
    12 * 1024 * 1024
  );
  assert.deepEqual(okWarns, []);
});

test('v2.21.0: view-modes expone pos-suite y admin-suite correctamente', () => {
  const { VIEW_MODES, NAV_GROUPS } = loadViewModes();
  assert.ok(VIEW_MODES.admin.views.includes('pos-suite'));
  assert.ok(VIEW_MODES.admin.views.includes('admin-suite'));
  assert.ok(VIEW_MODES.taller.views.includes('pos-suite'));
  assert.ok(!VIEW_MODES.taller.views.includes('admin-suite'));
  const operacionGroup = NAV_GROUPS.find((g) => g.id === 'operacion');
  assert.ok(operacionGroup && operacionGroup.views.includes('pos-suite'));
  assert.ok(operacionGroup && operacionGroup.views.includes('admin-suite'));
});

import tailscalePinApi from '../src/tailscale-pin.js';

test('v2.22.0: requestTailscalePin acepta llaves tskey-client- con oauthTag', async () => {
  const res = await tailscalePinApi.requestTailscalePin({
    projectUrl: 'https://example.supabase.co',
    apikey: 'anon',
    token: 'jwt',
    body: { action: 'auto_enroll', deviceId: 'dev-1' },
    request: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tailnetDnsSuffix: 'tailf81161.ts.net',
        authKey: 'tskey-client-synthetic-oauth-key-1234',
        oauthTag: 'tag:visualcorp',
        expiresAt: '2099-12-31T23:59:59.000Z',
      }),
    }),
  });
  assert.equal(res.ok, true);
  assert.equal(res.tailnetDnsSuffix, 'tailf81161.ts.net');
  assert.equal(res.oauthTag, 'tag:visualcorp');
});

test('v2.22.0: barra de alertas minimizable y control remoto por PC presentes en app.js', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'app.js'), 'utf8');
  assert.ok(appJs.includes('vc_art_alerts_collapsed'));
  assert.ok(appJs.includes('fleet-node-remote-actions'));
  const netJs = fs.readFileSync(path.join(ROOT, 'src', 'network-drives.js'), 'utf8');
  assert.ok(netJs.includes('--advertise-tags='));
});

test('v2.21.0: no se encadena .catch() directo sobre PostgrestFilterBuilder', () => {
  for (const rel of ['src/art-queue-worker.js', 'src/main.js']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      assert.equal(
        /\.from\([^)]*\)\s*\.(select|upsert|insert|update|delete|rpc)\([^)]*\)\.catch\(/.test(line),
        false,
        `${rel}:${idx + 1} no debe encadenar .catch() sobre builder de Supabase`
      );
      assert.equal(
        /\.rpc\([^)]*\)\.catch\(/.test(line),
        false,
        `${rel}:${idx + 1} no debe encadenar .catch() sobre supabase.rpc()`
      );
    });
  }
});
