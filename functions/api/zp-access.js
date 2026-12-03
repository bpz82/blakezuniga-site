/*
 * functions/api/zp-access.js (t717u, Blake t717u). Cloudflare Pages Function at /api/zp-access. The welcome page will call it with
 * the token from its link (?t=...). It VERIFIES a token and answers the name and the expiry. It does not redeem, store or count
 * anything (the token is stateless; a single-use store is the next step, see shared/zp-access-token.js).
 *
 * GET /api/zp-access?t=<token>
 *   200 { ok:true, name, expiresAt }   name = the first name in the token ('' when none), expiresAt = ISO time
 *   401 { ok:false, error:'not valid' }   any bad, forged, expired or not-yet-valid token (one generic answer, no reason)
 *   503 { ok:false, error:'not configured' }   the token secret is missing or too short (fail closed for everyone)
 *   403 for a cross-site Origin, 405 for every other method (Allow: GET)
 * Never echoes the token or an email. Always Cache-Control: no-store.
 */
import { ZP_MAIL } from '../../shared/zp-mail.js';
import { readAcceptCookie } from '../../shared/zp-accept-gate.js';
import { secretOk, verifyAccessToken } from '../../shared/zp-access-token.js';
import { reply, COPY as GATE_COPY } from './zp-apply.js';

// Server copy (the function's own words). The generic failure line is the one in zp-apply.js (GATE_COPY), not retyped here.
const COPY = Object.freeze({
  ...GATE_COPY,   // forbidden, methodNotAllowed, generic
  notConfigured: 'not configured',
  invalid: 'not valid',
});

async function handleGet(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== url.origin) return reply(403, { ok: false, error: COPY.forbidden });

  const secret = env && typeof env === 'object' ? env[ZP_MAIL.envTokenSecretName] : undefined;
  if (!secretOk(secret)) return reply(503, { ok: false, error: COPY.notConfigured });

  const token = url.searchParams.get('t') || readAcceptCookie(request) || '';   // after the gate's redirect the token lives only in the HttpOnly cookie
  const v = await verifyAccessToken(token, secret, Math.floor(Date.now() / 1000));
  if (!v.ok) return reply(401, { ok: false, error: COPY.invalid });
  return reply(200, { ok: true, name: v.payload.n, expiresAt: new Date(v.payload.exp * 1000).toISOString() });
}

// GET: verify a token. Any thrown error answers a generic 500 (no stack, no detail).
export async function onRequestGet(context) {
  try {
    return await handleGet(context.request, context.env);
  } catch (_) {
    return reply(500, { ok: false, error: COPY.generic });
  }
}

// Every other method: 405 with Allow: GET.
export async function onRequest() {
  return reply(405, { ok: false, error: COPY.methodNotAllowed }, { Allow: 'GET' });
}
