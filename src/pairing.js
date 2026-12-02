'use strict';

const SHORT_PAIRING_CODE = /^VC-[A-Z0-9]{8}-[A-Z0-9]{8}-[A-Z0-9]{8}$/i;

function parseShortPairingCode(raw, fallback = {}) {
  const code = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!SHORT_PAIRING_CODE.test(code)) return null;

  const url = String(fallback.supabaseUrl || '').trim().replace(/\/+$/, '');
  const key = String(fallback.supabaseKey || '').trim();
  if (!url || !key) {
    throw new Error('Este código corto necesita la clave completa. En la Suite, pulsa «Copiar clave completa» y pega el enlace en Windows.');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error('La URL de Supabase guardada no es válida.');
  }
  if (!['https:', 'http:'].includes(parsedUrl.protocol)
    || (parsedUrl.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsedUrl.hostname))) {
    throw new Error('El emparejamiento requiere HTTPS fuera de localhost.');
  }

  return { code, url, key };
}

function normalizeEnrollmentResponse(result) {
  const nestedSession = (result?.session && typeof result.session === 'object' ? result.session : null)
    || (result?.supabaseSession && typeof result.supabaseSession === 'object' ? result.supabaseSession : null)
    || (result?.data?.session && typeof result.data.session === 'object' ? result.data.session : null);
  const merged = nestedSession ? { ...result, ...nestedSession } : result;
  return {
    organizationId: String(merged?.organizationId || merged?.organization_id || '').trim(),
    branchId: String(merged?.branchId || merged?.branch_id || '').trim(),
    printerId: String(merged?.printerId || merged?.printer_id || '').trim(),
    deviceId: String(merged?.deviceId || merged?.device_id || '').trim(),
    accessToken: String(merged?.accessToken || merged?.access_token || '').trim(),
    refreshToken: String(merged?.refreshToken || merged?.refresh_token || '').trim(),
  };
}

module.exports = { parseShortPairingCode, normalizeEnrollmentResponse };
