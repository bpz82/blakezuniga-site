/*
 * functions/_lib/vault-wire.js (t921u). Thin HTTP wiring shared by functions/api/vault/*.js (not a route: nothing here exports onRequest*).
 * OWNS only the HTTP shape: JSON answer (no-store, nosniff, noindex, Set-Cookie, Retry-After), the POST preflight (same-origin Origin, JSON content type,
 * capped body), the cookie -> session id read and the 405. Every decision is in shared/vault-account.js. A thrown error becomes a clean 503 JSON and
 * never reaches the static app (these routes are the only thing that runs for /api/vault/*).
 */
import { COPY, VAULT, sessionFromCookie } from '../../shared/vault-account.js';

const BASE = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };

// result = { status, body, setCookie?, retryAfterS? } (shared/vault-account.js) -> Response
export function answer(result) {
  const h = new Headers(BASE);
  if (result.setCookie) h.append('Set-Cookie', result.setCookie);
  if (result.retryAfterS) h.set('Retry-After', String(result.retryAfterS));
  return new Response(JSON.stringify(result.body), { status: result.status, headers: h });
}
const fail = (status, message) => answer({ status, body: { ok: false, message } });
export const methodNotAllowed = (allow) => new Response(JSON.stringify({ ok: false, message: COPY.badRequest }), { status: 405, headers: { ...BASE, Allow: allow } });

// -> { body } | { response }. Origin must be present and equal the request's own origin (host); Content-Type must be application/json; body capped.
export async function readPost(request) {
  const origin = request.headers.get('Origin');
  if (origin === null || origin !== new URL(request.url).origin) return { response: fail(403, COPY.badRequest) };
  const ct = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/json') return { response: fail(415, COPY.badRequest) };
  const len = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(len) && len > VAULT.bodyMaxBytes) return { response: fail(413, COPY.badRequest) };
  let text = '';
  try {
    const buf = await request.arrayBuffer();   // the real size, whatever Content-Length said
    if (buf.byteLength > VAULT.bodyMaxBytes) return { response: fail(413, COPY.badRequest) };
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { response: fail(400, COPY.badRequest) };
    return { body };
  } catch (_) {
    return { response: fail(400, COPY.badRequest) };
  }
}

export const clientIp = (request) => request.headers.get('CF-Connecting-IP') || 'unknown';
export const sessionOf = (request) => sessionFromCookie(request.headers.get('Cookie'));

// op = one function of shared/vault-account.js. withBody: POST with a JSON body (code, verify, username); else no body (me, logout).
export async function handle(context, op, { post = true, body = true } = {}) {
  const { request, env } = context;
  try {
    let input = {};
    if (post) {
      if (body) {
        const p = await readPost(request);
        if (p.response) return p.response;
        input = p.body;
      } else {
        const origin = request.headers.get('Origin');
        if (origin === null || origin !== new URL(request.url).origin) return fail(403, COPY.badRequest);
      }
    }
    return answer(await op({ ...pick(input), env, ip: clientIp(request), session: sessionOf(request) }));
  } catch (_) {
    return fail(503, COPY.unavailable);
  }
}
// only the fields the operations read, only as strings: nothing else from the body ever reaches the owner
const pick = (b) => {
  const out = {};
  for (const k of ['email', 'username', 'code', 'turnstileToken']) if (typeof b[k] === 'string') out[k] = b[k];
  return out;
};
