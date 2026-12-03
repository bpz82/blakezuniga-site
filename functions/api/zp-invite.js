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
 * INVITE LINK DESIGN (planned, NOT built; nothing here mints, stores or sends a link):
 *   link    https://<site>/zuniga-philosophy/welcome/?invite=<token>   (inviteLink() in shared/zp-invite-list.js)
 *   token   base64url of 128 random bits, minted by makeInviteToken() once the store exists (it throws until then)
 *   store   the server keeps only a hash of the token, the one address it was made for, and an expiry (D1 or KV, decided later)
 *   expiry  7 days to redeem (ZP_INVITE_CONFIG.redeemDays), single use
 *   redeem  the welcome page sends the token back; a valid redeem starts the 24-hour window (the window starts on redeem, not on send)
 *   shell   the stub uses INVITE_TOKEN_PLACEHOLDER only (shared/zp-invite-list.js)
 *
 * POP OUT / STATE: ZP_INVITE_API.stub = true => 200 { ok:true, mocked:true, dryRun:true, results } and NOTHING ELSE: no fetch(),
 * no token, no email, no store, no log of an address. stub = false => 501 { ok:false, error:'not wired' } (after the gate).
 *
 * NOT BUILT (in this order): the token store and redeem; the Resend send of the invite (same renderer, variant 'invite');
 * the MX lookup before any send (verifyMx is the one stub in functions/api/zp-apply.js, imported here, not copied).
 */
import { ZP_INVITE_CONFIG, LIST_COPY, checkInviteList } from '../../shared/zp-invite-list.js';
import { reply, readCapped, verifyMx, COPY as GATE_COPY } from './zp-apply.js';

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

  // verifyMx (imported above) is the MX step for the real send; it runs before any invite is sent, never in this dry run.
  if (ZP_INVITE_API.stub) return reply(200, { ok: true, mocked: true, dryRun: true, results: list.results });
  return reply(501, { ok: false, error: COPY.notWired });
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
