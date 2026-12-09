const HTTP_ERRORS = {
  401: ['invalid_pin', 'El PIN es incorrecto o venció. Pide uno vigente a la administración.'],
  403: ['access_denied', 'Esta PC no tiene permiso para conectarse por PIN. Verifica el emparejamiento con la Suite.'],
  409: ['tailnet_mismatch', 'Tailscale está conectado a otra red. Revisa la cuenta en Tailscale antes de continuar.'],
  429: ['rate_limited', 'Se alcanzó el límite de intentos. Espera unos minutos antes de volver a probar.'],
};

function fail(step, message) {
  return { ok: false, step, message };
}

function normalizeTailnetDnsSuffix(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase().replace(/\.$/, '');
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:ts\.net|tailscale\.net)$/.test(value)
    && value.length <= 253 ? value : null;
}

async function requestTailscalePin({ projectUrl, apikey, token, body, request = fetch }) {
  const unavailable = fail('unavailable', 'El servicio de PIN no está disponible en este momento.');
  try {
    const response = await request(`${projectUrl}/functions/v1/fleet-tailscale-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey, Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
      const mapped = HTTP_ERRORS[response.status];
      if (!mapped) return unavailable;
      const [step, message] = mapped;
      if (response.status === 401 && body.action === 'status') return fail(...HTTP_ERRORS[403]);
      return fail(step, message);
    }
    const payload = await response.json();
    const tailnetDnsSuffix = normalizeTailnetDnsSuffix(payload?.tailnetDnsSuffix);
    if (!tailnetDnsSuffix) return unavailable;
    if (body.action === 'status') {
      return {
        ok: true,
        tailnetDnsSuffix,
        autoEnrollEnabled: payload?.autoEnrollEnabled === undefined ? true : Boolean(payload.autoEnrollEnabled),
      };
    }
    const expiresAt = Date.parse(payload?.expiresAt);
    const authKey = payload?.authKey;
    if (typeof authKey !== 'string' || !/^tskey-(?:auth|client)-[A-Za-z0-9_-]{8,240}$/.test(authKey) || !(expiresAt > Date.now())) {
      return unavailable;
    }
    const oauthTag = typeof payload?.oauthTag === 'string' && /^tag:[a-z0-9][a-z0-9-]{0,48}$/i.test(payload.oauthTag.trim())
      ? payload.oauthTag.trim()
      : '';
    return { ok: true, tailnetDnsSuffix, authKey, ...(oauthTag ? { oauthTag } : {}) };
  } catch {
    return unavailable;
  }
}

function checkLocalTailnet(status, expected) {
  const actual = normalizeTailnetDnsSuffix(status?.tailnetDnsSuffix);
  if (actual && actual !== expected) return fail(...HTTP_ERRORS[409]);
  if (actual === expected && ['Running', 'Stopped'].includes(status?.backendState)) {
    return { ok: true, alreadyRegistered: true, online: status.backendState === 'Running' };
  }
  if (!status?.tailnetDnsSuffix && status?.canEnroll && status.backendState === 'NeedsLogin') {
    return { ok: true, alreadyRegistered: false, online: false };
  }
  return fail('tailnet_unverified', 'No se pudo verificar la red de esta PC. Revisa la sesión y el estado en Tailscale antes de continuar.');
}

async function executeTailscaleJoin(redeemBodyFn, { request, getStatus, install, start, waitForStatus, isCurrent }, configuredStatus, { forceMigrate = false } = {}) {
  const configured = configuredStatus || await request({ action: 'status' });
  if (!configured.ok) return configured;
  const expected = configured.tailnetDnsSuffix;
  let status = await getStatus();
  if (!status.installed) {
    if (!isCurrent()) return fail(...HTTP_ERRORS[403]);
    if (!(await install())?.ok) return fail('install', 'No se pudo instalar Tailscale automáticamente.');
    status = await getStatus();
  }

  let local = checkLocalTailnet(status, expected);
  const actualMismatch = forceMigrate && !local.ok && local.step === 'tailnet_mismatch';
  if (!local.ok && !actualMismatch) return local;
  if (!isCurrent()) return fail(...HTTP_ERRORS[403]);
  if (!actualMismatch && local.online) return { ok: true, status, tailnetDnsSuffix: expected };

  if (!actualMismatch && local.alreadyRegistered) {
    await start();
  } else {
    const redeemed = await request(redeemBodyFn());
    if (!redeemed.ok) return redeemed;
    if (redeemed.tailnetDnsSuffix !== expected) return fail(...HTTP_ERRORS[409]);
    // Recheck after redemption in case someone signed into Tailscale while the request was in flight.
    status = await getStatus();
    local = checkLocalTailnet(status, expected);
    const redeemedMismatch = forceMigrate && !local.ok && local.step === 'tailnet_mismatch';
    if (!local.ok && !redeemedMismatch) return local;
    if (!isCurrent()) return fail(...HTTP_ERRORS[403]);
    if (!local.online || redeemedMismatch) {
      if (!redeemedMismatch && local.alreadyRegistered) {
        await start();
      } else {
        const startOpts = { authKey: redeemed.authKey };
        if (redeemed.authKey.startsWith('tskey-client-') && redeemed.oauthTag) {
          startOpts.oauthTag = redeemed.oauthTag;
        }
        if (forceMigrate) startOpts.forceReauth = true;
        await start(startOpts);
      }
    }
  }

  status = await waitForStatus(expected);
  if (!isCurrent()) return fail(...HTTP_ERRORS[403]);
  const actual = normalizeTailnetDnsSuffix(status?.tailnetDnsSuffix);
  if (actual && actual !== expected) return fail(...HTTP_ERRORS[409]);
  if (status?.backendState === 'NeedsMachineAuth') {
    return fail('machine_pending', 'Tailscale quedó pendiente de aprobación por la administración de la red.');
  }
  if (status?.backendState !== 'Running' || actual !== expected) {
    return fail('login_pending', 'Tailscale aún no confirma la conexión a la red de Visual Corp. Revisa su estado e inténtalo de nuevo.');
  }
  return { ok: true, status, tailnetDnsSuffix: expected };
}

async function joinTailscaleWithPin(rawPin, deps) {
  const pin = typeof rawPin === 'string' ? rawPin.trim() : '';
  if (!/^\d{6}$/.test(pin)) return fail('invalid_pin', 'Escribe el PIN de 6 dígitos.');
  return executeTailscaleJoin(() => ({ action: 'redeem', pin, currentTailnetDnsSuffix: null }), deps);
}

async function autoJoinTailscale(deps, { forceMigrate = false } = {}) {
  const configured = await deps.request({ action: 'status' });
  if (!configured.ok) return configured;
  if (configured.autoEnrollEnabled === false) {
    return fail('auto_enroll_disabled', 'La conexión automática está desactivada por administración; usa el PIN de 6 dígitos.');
  }
  return executeTailscaleJoin(
    () => ({ action: 'auto_enroll', currentTailnetDnsSuffix: null }),
    deps,
    configured,
    { forceMigrate }
  );
}

module.exports = { autoJoinTailscale, joinTailscaleWithPin, normalizeTailnetDnsSuffix, requestTailscalePin };
