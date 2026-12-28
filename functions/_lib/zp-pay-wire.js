/*
 * functions/_lib/zp-pay-wire.js (WB-38, preview only). Thin wiring shared by the functions/api/zp-*.js routes. Not a route (files
 * under functions/_lib/ export no onRequest*). OWNS: which provider runs (providerFor: PAY.mode / ZP_PAY_MODE via resolveMode; the
 * ONLY place the two providers are chosen between), the JSON response shape (Cache-Control: no-store, noindex, and the loud
 * 'X-ZP-Pay-Mode: mock' header in mock mode), and bounded body reading (size / content-type checks; fail closed).
 * modeInvalid(env): ZP_PAY_MODE set to anything but exactly 'mock' / 'stripe' -> every zp-* route answers 503 (zp-pay5 F1a).
 * hostOf(request): the request URL's hostname, passed to the providers / token functions (dev-host rule, zp-pay5 F1b).
 * Rate limiting is out of scope for WB-38 (add a Cloudflare rate limiting rule on /api/zp-* before going live).
 */
import { resolveMode } from '../../shared/zp-pay-config.js';
import * as stripe from '../../shared/zp-pay-provider-stripe.js';
import * as mock from '../../shared/zp-pay-provider-mock.js';

export const providerFor = (env) => (resolveMode(env) === 'stripe' ? stripe : mock);
export const modeInvalid = (env) => resolveMode(env) === 'invalid';
export const hostOf = (request) => new URL(request.url).hostname;
export const PRIVATE_NO_STORE = Object.freeze({ 'Cache-Control': 'private, no-store' });

const MESSAGES = { 400: 'bad request', 402: 'not paid', 403: 'forbidden', 404: 'not found', 409: 'already a member', 410: 'expired', 413: 'too large', 415: 'unsupported media type', 500: 'error', 502: 'payment provider error', 503: 'unavailable' };

export function json(env, status, body, headers = {}) {
  const { 'Set-Cookie': cookies, ...rest } = headers;   // t792u: Set-Cookie may be a list (the member session + the password marker)
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff', ...rest });
  for (const c of [].concat(cookies || [])) h.append('Set-Cookie', c);
  if (resolveMode(env) === 'mock') h.set('X-ZP-Pay-Mode', 'mock');
  return new Response(JSON.stringify(body), { status, headers: h });
}
export const fail = (env, status) => json(env, status, { error: MESSAGES[status] || 'error' });
export const notFound = (env) => fail(env, 404);
// a thrown PayError (or anything else) -> a status from the known list, generic message (no internals in the body).
// A price that does not match the config (or is missing) -> 503 {error:'price-mismatch'}: no session was created (STEP 1).
export const errorResponse = (env, e) => (e && e.code === 'price-mismatch' ? json(env, 503, { error: 'price-mismatch' }) : fail(env, e && MESSAGES[e.status] ? e.status : 500));

// read at most maxBytes of the body -> {bytes} | {status: 413}
export async function readBody(request, maxBytes) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > maxBytes) return { status: 413 };
  if (!request.body) return { bytes: new Uint8Array(0) };
  const reader = request.body.getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > maxBytes) { try { await reader.cancel(); } catch (_) { } return { status: 413 }; }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return { bytes: out };
}

// JSON object body -> {value} | {status: 400 | 413 | 415}
export async function readJson(request, maxBytes) {
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get('content-type') || '')) return { status: 415 };
  const b = await readBody(request, maxBytes);
  if (b.status) return b;
  try {
    const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b.bytes));
    return v && typeof v === 'object' && !Array.isArray(v) ? { value: v } : { status: 400 };
  } catch (_) {
    return { status: 400 };
  }
}
