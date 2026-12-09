/*
 * shared/turnstile.js (t921u). THE ONE owner of the Cloudflare Turnstile server-side check (Siteverify). Pure ESM (Workers + Node 22): no DOM,
 * no console, env only through arguments, never throws, never echoes the token or the secret. fetch is injectable for tests.
 *
 * verifyTurnstile({ token, ip?, env, fetchImpl? }) -> { ok:true } | { ok:false, reason }
 *   reason 'secret_missing'   env.TURNSTILE_SECRET absent/empty: FAIL CLOSED (no call is made, nobody passes)
 *          'test_secret'      the official Cloudflare TEST secret is set but env.VAULT_PREVIEW is not exactly '1': refused (the test secret
 *                             accepts every token, so it must never guard production). In the preview (VAULT_PREVIEW === '1') it is allowed.
 *          'token_missing'    no usable token (a string of 1..2048 chars is required)
 *          'failed'           Cloudflare answered success:false (a bot, an expired or reused token)
 *          'unavailable'      Cloudflare unreachable / not JSON / non-2xx / timed out: the caller answers 503 (never "allow")
 * No real key is in this file. The real secret is the Pages secret TURNSTILE_SECRET.
 */
export const TURNSTILE = Object.freeze({
  verifyUrl: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  envSecretName: 'TURNSTILE_SECRET',
  envPreviewFlag: 'VAULT_PREVIEW',
  testSecret: '1x0000000000000000000000000000000AA',   // Cloudflare's documented always-passes TEST secret (public, not a key)
  maxTokenChars: 2048,
  timeoutMs: 5000,
});

export async function verifyTurnstile({ token, ip, env, fetchImpl } = {}) {
  const secret = env && typeof env === 'object' ? env[TURNSTILE.envSecretName] : undefined;
  if (typeof secret !== 'string' || !secret) return { ok: false, reason: 'secret_missing' };
  if (secret === TURNSTILE.testSecret && env[TURNSTILE.envPreviewFlag] !== '1') return { ok: false, reason: 'test_secret' };
  if (typeof token !== 'string' || !token || token.length > TURNSTILE.maxTokenChars) return { ok: false, reason: 'token_missing' };
  const form = new URLSearchParams({ secret, response: token });
  if (typeof ip === 'string' && ip && ip !== 'unknown') form.set('remoteip', ip);
  const doFetch = fetchImpl || ((u, i) => fetch(u, i));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TURNSTILE.timeoutMs);
  try {
    const res = await doFetch(TURNSTILE.verifyUrl, { method: 'POST', body: form, signal: ctrl.signal });
    if (!res || res.status < 200 || res.status >= 300) return { ok: false, reason: 'unavailable' };
    const j = await res.json();
    if (!j || typeof j.success !== 'boolean') return { ok: false, reason: 'unavailable' };
    return j.success ? { ok: true } : { ok: false, reason: 'failed' };
  } catch (_) {
    return { ok: false, reason: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}
