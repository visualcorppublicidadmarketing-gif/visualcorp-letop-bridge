import assert from 'node:assert/strict';
import net from 'node:net';
import { test } from 'node:test';
import pinApi from '../src/tailscale-pin.js';
import pipeApi from '../src/tailscale-key-pipe.js';
import networkApi from '../src/network-drives.js';

const tailnetDnsSuffix = 'expected-fixture.ts.net';
const authKey = 'tskey-auth-synthetic-test-value';
const fresh = { installed: true, backendState: 'NeedsLogin', canEnroll: true };
const online = { installed: true, backendState: 'Running', tailnetDnsSuffix };
const otherNetwork = { ...online, tailnetDnsSuffix: 'different-fixture.ts.net' };
const configured = { ok: true, tailnetDnsSuffix };
const redeemed = { ...configured, authKey };

function fixture(overrides = {}) {
  const requests = [];
  const starts = [];
  const deps = {
    request: async (body) => {
      requests.push(body);
      return body.action === 'status' ? configured : redeemed;
    },
    getStatus: async () => fresh,
    start: async (options) => starts.push(options),
    install: async () => ({ ok: true }),
    waitForStatus: async () => online,
    isCurrent: () => true,
    ...overrides,
  };
  return { requests, starts, deps };
}

test('canje de PIN en una PC nueva devuelve solo el estado verificado', async () => {
  const { requests, starts, deps } = fixture();
  const result = await pinApi.joinTailscaleWithPin('012345', deps);
  assert.deepEqual(requests, [{ action: 'status' }, { action: 'redeem', pin: '012345', currentTailnetDnsSuffix: null }]);
  assert.deepEqual(starts, [{ authKey }]);
  assert.deepEqual(result, { ok: true, status: online, tailnetDnsSuffix });
});

test('una red distinta o identidad no verificable bloquea el canje y la conexión', async () => {
  for (const [status, step] of [
    [otherNetwork, 'tailnet_mismatch'],
    [{ ...online, tailnetDnsSuffix: null }, 'tailnet_unverified'],
    [{ ...fresh, canEnroll: false }, 'tailnet_unverified'],
    [{ ...fresh, backendState: 'CustomControl' }, 'tailnet_unverified'],
  ]) {
    const { requests, starts, deps } = fixture({ getStatus: async () => status });
    assert.equal((await pinApi.joinTailscaleWithPin('012345', deps)).step, step);
    assert.deepEqual(requests, [{ action: 'status' }]);
    assert.deepEqual(starts, []);
  }
});

test('si Windows cambia a otra red durante el canje, la clave no se entrega a Tailscale', async () => {
  const statuses = [fresh, otherNetwork];
  const { starts, deps } = fixture({ getStatus: async () => statuses.shift() });
  assert.equal((await pinApi.joinTailscaleWithPin('012345', deps)).step, 'tailnet_mismatch');
  assert.deepEqual(starts, []);
});

test('ya conectado a la red corporativa y PIN inválido en origen evitan canje', async () => {
  const { requests, starts, deps } = fixture({ getStatus: async () => online });
  assert.equal((await pinApi.joinTailscaleWithPin('abc123', deps)).step, 'invalid_pin');
  assert.deepEqual(requests, []);
  assert.equal((await pinApi.joinTailscaleWithPin('012345', deps)).ok, true);
  assert.deepEqual(requests, [{ action: 'status' }]);
  assert.deepEqual(starts, []);
});

test('se detiene si la sesión de SUITE cambia o Tailscale necesita aprobación', async () => {
  const changed = fixture({ isCurrent: () => false });
  assert.equal((await pinApi.joinTailscaleWithPin('012345', changed.deps)).step, 'access_denied');
  assert.deepEqual(changed.starts, []);
  const waiting = fixture({ waitForStatus: async () => ({ backendState: 'NeedsMachineAuth' }) });
  assert.equal((await pinApi.joinTailscaleWithPin('012345', waiting.deps)).step, 'machine_pending');
});

test('canje HTTP usa POST sin redirección y oculta datos de respuestas de error', async () => {
  const options = {
    projectUrl: 'https://fixture.supabase.co', apikey: 'fake-public-key', token: 'fake-access-token',
    body: { action: 'redeem', pin: '012345', deviceId: 'synthetic-device' },
  };
  const result = await pinApi.requestTailscalePin({ ...options, request: async (url, request) => {
    assert.equal(url, 'https://fixture.supabase.co/functions/v1/fleet-tailscale-pin');
    assert.equal(request.method, 'POST');
    assert.equal(request.redirect, 'error');
    assert.equal(request.headers.Authorization, 'Bearer fake-access-token');
    assert.deepEqual(JSON.parse(request.body), options.body);
    return Response.json({ error: `server should not repeat ${authKey}` }, { status: 429 });
  } });
  assert.equal(result.step, 'rate_limited');
  assert.ok(!JSON.stringify(result).includes(authKey));
  assert.ok(!JSON.stringify(result).includes(options.body.pin));
  const expired = await pinApi.requestTailscalePin({ ...options, request: async () => Response.json({
    authKey, tailnetDnsSuffix, expiresAt: new Date(0).toISOString(),
  }) });
  assert.equal(expired.step, 'unavailable');
});

test('Windows transfiere la clave sintética por un pipe cerrado después de leerla', { skip: process.platform !== 'win32' }, async () => {
  await pipeApi.withWindowsAuthKeyPipe(authKey, async (pipePath) => {
    assert.ok(pipePath.startsWith('\\\\.\\pipe\\VisualCorp-Tailscale-'));
    assert.ok(!pipePath.includes(authKey));
    const received = await new Promise((resolve, reject) => {
      const socket = net.connect(pipePath);
      let value = '';
      socket.setEncoding('utf8');
      socket.setTimeout(3000, () => socket.destroy(new Error('Timeout de lectura')));
      socket.on('data', (chunk) => { value += chunk; });
      socket.once('end', () => resolve(value));
      socket.once('error', reject);
    });
    assert.equal(received, authKey);
  });
});

test('el montaje bajo PIN exige una ruta de Tailscale sin fallback a LAN', () => {
  const share = { default_letter: 'W:', share_name: 'Trabajo', lan_host: '192.168.1.22' };
  const options = { verifiedTailnet: tailnetDnsSuffix };
  assert.equal(networkApi.resolveShareUncPath(share, true, options), null);
  assert.equal(networkApi.resolveShareUncPath({ ...share, tailscale_host: '192.168.1.22' }, true, options), null);
  assert.equal(networkApi.resolveShareUncPath({ ...share, tailscale_host: 'equipo.other.ts.net' }, true, options), null);
  const hit = networkApi.resolveShareUncPath({ ...share, tailscale_host: 'equipo' }, true, options);
  assert.equal(hit.primaryUnc, `\\\\equipo.${tailnetDnsSuffix}\\Trabajo`);
  assert.equal(hit.fallbackUnc, null);
  assert.equal(hit.lanUnc, null);
  assert.ok(networkApi.resolveShareUncPath({ ...share, tailscale_host: '100.75.55.9' }, true, options));
});
