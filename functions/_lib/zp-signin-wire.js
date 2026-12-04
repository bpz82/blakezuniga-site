/*
 * functions/_lib/zp-signin-wire.js (t789u-t793u, preview only). Thin wiring shared by functions/api/zp-signin.js, zp-signin-link.js and zp-password.js
 * (not a route: nothing here exports onRequest*). OWNS only the HTTP shape: the JSON answer (no-store, noindex, nosniff, Set-Cookie per session
 * descriptor via the gate's builders), the POST body read (JSON, capped), the same-origin check and the 405. Every decision is in shared/zp-signin.js.
 */
import { sessionCookies } from '../../shared/zp-accept-gate.js';
import { COPY, SIGNIN } from '../../shared/zp-signin.js';
import { readJson } from './zp-pay-wire.js';

const BASE = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' };

// result = { status, body, sessions?, retryAfterS? } (shared/zp-signin.js) -> Response
export function answer(result) {
  const h = new Headers(BASE);
  for (const c of sessionCookies(result.sessions)) h.append('Set-Cookie', c);
  if (result.retryAfterS) h.set('Retry-After', String(result.retryAfterS));
  return new Response(JSON.stringify(result.body), { status: result.status, headers: h });
}
export const generic = (status = 400) => answer({ status, body: { ok: false, message: COPY.badRequest } });
export const methodNotAllowed = (allow) => new Response(JSON.stringify({ ok: false, message: COPY.badRequest }), { status: 405, headers: { ...BASE, Allow: allow } });

// POST preflight: same-origin only (a cross-site Origin -> 403), then the capped JSON body. -> { body } | { response }
export async function readPost(request) {
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== new URL(request.url).origin) return { response: answer({ status: 403, body: { ok: false, message: COPY.badRequest } }) };
  const j = await readJson(request, SIGNIN.bodyMaxBytes);
  return j.status ? { response: generic(400) } : { body: j.value };
}

export const clientIp = (request) => request.headers.get('CF-Connecting-IP') || 'unknown';
export const hostOf = (request) => new URL(request.url).hostname;
