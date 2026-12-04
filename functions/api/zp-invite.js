/*
 * functions/api/zp-invite.js (t716u, Blake t716u: "admin invite by email", SHELL). Cloudflare Pages Function at /api/zp-invite.
 * ADMIN ONLY. Blake sends a list of addresses; the admin runs this endpoint (or tools/zp-invite.mjs) and each address gets the
 * INVITE variant of the 24-hour email (same branded layout, no application needed).
 *
 * REQUEST   POST application/json
 *           { "emails": [...] | "a@x.com, b@y.com<newline>...", "note"?: "one line", "variant"?: ignored }
 * GATE ORDER (fail closed, each step before the next):
 *   405 method (anything but POST, with Allow: POST)  ->  403 origin  ->  415 content type  ->  413 body over the cap
 *   -> 503 admin invite not configured (the env variable is unset, empty or shorter than 24 characters: closed to everyone)
 *   -> 401 no token / wrong token (no detail)  ->  400 bad JSON  ->  422 list problems (none, too many, bad note)
 *   -> the stub answer.
 * AUTH      Authorization: Bearer <token>. The expected token is read from the environment variable NAMED in ZP_INVITE_API
 *           (its value is never in code, never logged, never echoed). Both sides are hashed with SHA-256 and the digests are
 *           compared byte by byte with no early exit (constant time).
 * CHECKS    every address goes through checkEmail (shared/zp-invite-list.js). A typo is rejected WITH a suggestion, never
 *           corrected silently. Duplicates (case-insensitive) are dropped. The list is capped at ZP_INVITE_API.maxEmails.
 *
 * INVITE LINK (t717u, built): https://<linkOrigin><memberHomePath>?t=<token> (tokenLink() in shared/zp-access-token.js).
 *   token   a signed HMAC-SHA256 token (shared/zp-access-token.js) carrying a hash of the address, the kind and the times.
 *   expiry  ZP_OFFER.trialHours (24 hours) from signing. STATELESS: the link can be reused until it expires.
 *   NEXT STEP (needs a store, D1 or KV, not built): single use and redeem, and a redeem window that starts on redeem, not on send.
 *   shell   dry runs and previews use INVITE_TOKEN_PLACEHOLDER only (shared/zp-invite-list.js), in the same ?t= form.
 *
 * POP OUT / STATE: ZP_INVITE_API.stub = true => 200 { ok:true, mocked:true, dryRun:true, results } and NOTHING ELSE: no fetch(),
 * no token, no email, no store, no log of an address. stub = false => 501 { ok:false, error:'not wired' } (after the gate).
 *
 * SEND (t717u): only when stub is false AND the body has dryRun: false AND ZP_MAIL.sending is true AND the key and the token secret
 * are in env (sendReady). Each invitee gets the INVITE variant with a signed 24-hour link (shared/zp-deliver.js deliverInvites).
 * Any other body (no dryRun, or dryRun true) is a dry run. Results: { email, status:'sent'|'rejected'|'failed', reason?, suggestion? }.
 *
 * NOT BUILT (in this order): the token store and redeem (single use); the MX lookup before any send (verifyMx is the one stub in
 * functions/api/zp-apply.js; import it from there when it is wired, do not copy it).
 */
import { ZP_INVITE_CONFIG, LIST_COPY, checkInviteList } from '../../shared/zp-invite-list.js';
import { ZP_MAIL } from '../../shared/zp-mail.js';
import { sendReady, loadTemplateFromAssets, deliverInvites } from '../../shared/zp-deliver.js';
import { reply, readCapped, COPY as GATE_COPY } from './zp-apply.js';

// The stub flag and the admin gate settings. adminTokenEnv is the NAME of the environment variable holding the admin token.
// Pop out: leave stub true. Enable the real path: stub false (501 until the send is built).
export const ZP_INVITE_API = Object.freeze({
  stub: true,
  maxEmails: ZP_INVITE_CONFIG.maxEmails,
  bodyMaxBytes: ZP_INVITE_CONFIG.bodyMaxBytes,
  adminTokenEnv: 'ZP_ADMIN_TOKEN',
  adminTokenMinChars: 24,
});

// Server copy (the function's own words). Nothing here echoes a token, an address or the body.
const COPY = Object.freeze({
  ...GATE_COPY,   // notWired, methodNotAllowed, forbidden, unsupportedType, tooLarge, badJson, generic: the ONE gate copy in zp-apply.js
  ...LIST_COPY,   // noEmails, tooMany: the ONE list copy in shared/zp-invite-list.js
  notConfigured: 'admin invite not configured',
  unauthorized: 'unauthorized',
  tooManyToSend: 'too many valid emails for one send, split the list',
  badNote: 'the note must be one short line of text',
});

// The admin token from the environment. '' when it is unset, empty or too short (the endpoint then answers 503 to everyone).
function adminToken(env) {
  const v = env && typeof env === 'object' ? env[ZP_INVITE_API.adminTokenEnv] : undefined;
  return typeof v === 'string' && v.length >= ZP_INVITE_API.adminTokenMinChars ? v : '';
}

// The bearer token from the Authorization header, or '' (absent or not in the Bearer form).
function bearerOf(request) {
  const m = /^Bearer ([A-Za-z0-9._~+/=-]{1,512})$/.exec(request.headers.get('Authorization') || '');
  return m ? m[1] : '';
}

// Constant-time compare: SHA-256 both sides (so the lengths never matter), then XOR every byte with no early exit.
async function sameToken(given, expected) {
  const enc = new TextEncoder();
  const a = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', enc.encode(given)));
  const b = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', enc.encode(expected)));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function handlePost(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== url.origin) return reply(403, { ok: false, error: COPY.forbidden });

  const type = (request.headers.get('Content-Type') || '').toLowerCase();
  if (!/^application\/json(\s*;|$)/.test(type)) return reply(415, { ok: false, error: COPY.unsupportedType });

  const text = await readCapped(request, ZP_INVITE_API.bodyMaxBytes);
  if (text === null) return reply(413, { ok: false, error: COPY.tooLarge });

  // AUTH: unset env = closed to everyone (503). Otherwise a missing or wrong token is 401 with no detail.
  const expected = adminToken(env);
  if (!expected) return reply(503, { ok: false, error: COPY.notConfigured });
  const given = bearerOf(request);
  if (!given || !(await sameToken(given, expected))) return reply(401, { ok: false, error: COPY.unauthorized });

  // Only now parse the body.
  let body;
  try { body = JSON.parse(text); } catch (_) { return reply(400, { ok: false, error: COPY.badJson }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(422, { ok: false, error: COPY.noEmails });
  if (body.note !== undefined && body.note !== null && (typeof body.note !== 'string' || body.note.length > ZP_INVITE_CONFIG.noteMaxChars)) {
    return reply(422, { ok: false, error: COPY.badNote });
  }

  const list = checkInviteList(body.emails);
  if (!list.ok && list.tooMany) return reply(422, { ok: false, error: COPY.tooMany, max: ZP_INVITE_API.maxEmails });
  if (!list.ok) return reply(422, { ok: false, error: COPY.noEmails });

  // stub true: the dry run, nothing else (the t716u answer, unchanged).
  if (ZP_INVITE_API.stub) return reply(200, { ok: true, mocked: true, dryRun: true, results: list.results });
  // stub false, no explicit send request: not wired (the t716u answer, unchanged). A send needs dryRun to be exactly false.
  if (body.dryRun !== false) return reply(501, { ok: false, error: COPY.notWired });
  // stub false AND dryRun false: the real send, only when ZP_MAIL.sending is on and the key and the token secret are present.
  if (!ZP_MAIL.sending) return reply(501, { ok: false, error: COPY.notWired });
  if (!sendReady(env)) return reply(503, { ok: false, error: COPY.notConfigured });
  // Workers Free: 50 subrequests per request. More valid addresses than ZP_MAIL.maxSendsPerCall -> 422, nothing is sent.
  if (list.results.filter((r) => r.status === 'would-invite').length > ZP_MAIL.maxSendsPerCall) {
    return reply(422, { ok: false, error: COPY.tooManyToSend, max: ZP_MAIL.maxSendsPerCall });
  }
  const template = await loadTemplateFromAssets(env, url.origin);
  if (!template) return reply(503, { ok: false, error: COPY.tryAgain });
  // one address at a time (deliverInvites: no parallel burst, a pause between sends, rate limit stops the rest). Results carry
  // status and reason only: no token, no link, no key.
  const rows = await deliverInvites({ entries: list.results, note: body.note, env, template });
  return reply(200, { ok: true, dryRun: false, results: rows });
}

// POST: the invite list (admin only). Any thrown error answers a generic 500 (no stack, no detail).
export async function onRequestPost(context) {
  try {
    return await handlePost(context.request, context.env);
  } catch (_) {
    return reply(500, { ok: false, error: COPY.generic });
  }
}

// Every other method: 405 with Allow: POST (checked before anything else, so no auth detail is revealed).
export async function onRequest() {
  return reply(405, { ok: false, error: COPY.methodNotAllowed }, { Allow: 'POST' });
}
