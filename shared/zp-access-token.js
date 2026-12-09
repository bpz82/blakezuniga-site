/*
 * shared/zp-access-token.js (t717u). SERVER-SIDE ONLY. Pure: crypto.subtle and TextEncoder (Workers and Node 20). No env read here:
 * the CALLER passes the secret it read from the env variable named ZP_MAIL.envTokenSecretName.
 *
 * Signs and verifies the 24-hour access token that goes in the email link (?t=<token>), and builds that link.
 *   FORMAT   base64url(payloadJSON) + '.' + base64url(HMAC-SHA256(secret, payloadPart))
 *   PAYLOAD  { v:1, k:'access'|'invite', h: first 16 hex of SHA-256(lowercased email), n: first name (<= 40 chars, '' if none),
 *              iat, exp }   with exp = iat + ZP_OFFER.trialHours * 3600 (the 24 comes from shared/zp-access-offer.js only)
 *   The EMAIL is never in the token (only its hash). The first name is (the notes page can greet by it), so a link is personal.
 *
 * LIMITS, STATED HONESTLY: this token is STATELESS. It cannot be single-use or revoked: anyone with the link can use it until exp.
 *   Next step (not built): a store (D1 or KV) that keeps a hash of the token and redeems it once.
 *
 * SECRET: ZP_TOKEN.minSecretChars or more, never defaulted, never logged. A missing or short secret = no token = no send.
 *   signAccessToken throws; verifyAccessToken answers { ok:false, reason:'secret' }. Verify compares the signature with
 *   crypto.subtle.verify (the platform's constant-time check), so there is no hand-written compare to get wrong.
 */
import { ZP_OFFER } from './zp-access-offer.js';
import { ZP_MAIL, linkOriginFor } from './zp-mail.js';
import { firstName } from './zp-email-personalize.js';
import { normEmail } from './zp-member-store.js';   // t789u: the ONE email normaliser (the emailHash below and the account keys use it)
import { PAY_LINK_PARAM, PATHS, TTL, planById } from './zp-pay-config.js';   // t775u: the pay token's lifetime, plan table and link path (zp-pay-config imports only zp-mail: no cycle)

export const ZP_TOKEN = Object.freeze({
  version: 1,
  minSecretChars: 32,
  skewSeconds: 60,                                // a token may be this far ahead of the clock (not yet valid beyond it)
  ttlSeconds: ZP_OFFER.trialHours * 3600,         // the trial length from the offer owner, in seconds
  kinds: Object.freeze(['access', 'invite']),
  // t789u/t792u: the SIGN-IN token (kind 'signin') is NOT in `kinds`: the acceptance gate never treats it as an invitation, and verifySigninToken
  // never accepts any other kind. The link carries it as ?s= on the member landing page; ONE life value for both the emailed link and the
  // short 'allow' marker cookie (Blake t789u: 15 minutes).
  signinTtlSeconds: 15 * 60,
  signinParam: 's',
  signinPurposes: Object.freeze(['set', 'reset']),   // what an emailed link may be for; 'allow' (the password-change marker cookie) is NEVER redeemable as a link
  allowPurpose: 'allow',
});

const enc = new TextEncoder();
const dec = new TextDecoder();
const TOKEN_RE = /^([A-Za-z0-9_-]{1,1800})\.([A-Za-z0-9_-]{43})$/;   // 43 base64url characters = 32 bytes of HMAC-SHA256

// the secret must be a string of at least minSecretChars, with no control characters
export function secretOk(s) {
  return typeof s === 'string' && s.length >= ZP_TOKEN.minSecretChars && !/[\u0000-\u001f\u007f]/.test(s);
}

function b64urlOf(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function bytesOf(b64url) {
  const s = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function hmacKey(secret, usage) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

// first 16 hex characters of SHA-256 of the lowercased, trimmed address (the address itself is never stored)
export async function emailHash(email) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(normEmail(email))));
  let hex = '';
  for (let i = 0; i < 8; i++) hex += d[i].toString(16).padStart(2, '0');
  return hex;
}

// the name stored in the token: the first word, or '' when there is no usable name (firstName gives 'there' for that)
function nameFor(name) {
  const w = firstName(name, '');
  return w === 'there' ? '' : w;
}

// the ONE signer: payload object -> token string (access, invite and pay tokens all use it)
async function signPayload(payload, secret) {
  const part = b64urlOf(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), enc.encode(part)));
  return part + '.' + b64urlOf(sig);
}

// the ONE opener: secret, shape, now, signature, JSON -> { ok:true, p } | { ok:false, reason } (the kind-specific checks stay in the verifiers)
async function openToken(token, secret, now) {
  const bad = (reason) => ({ ok: false, reason });
  if (!secretOk(secret)) return bad('secret');
  if (typeof token !== 'string' || token.length > 2048) return bad('shape');
  const m = TOKEN_RE.exec(token);
  if (!m) return bad('shape');
  if (!Number.isInteger(now)) return bad('now');
  let sig;
  try { sig = bytesOf(m[2]); } catch (_) { return bad('shape'); }
  if (sig.length !== 32) return bad('shape');
  const sigOk = await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), sig, enc.encode(m[1]));
  if (!sigOk) return bad('signature');
  let p;
  try { p = JSON.parse(dec.decode(bytesOf(m[1]))); } catch (_) { return bad('shape'); }
  if (!p || typeof p !== 'object') return bad('shape');
  return { ok: true, p };
}

// signAccessToken({ email, name?, kind, now }, secret) -> token string. Throws on a bad secret, kind, email or now (fail closed).
// now: whole seconds since the epoch.
export async function signAccessToken({ email, name, kind, now } = {}, secret) {
  if (!secretOk(secret)) throw new Error('token: secret missing or too short');
  if (!ZP_TOKEN.kinds.includes(kind)) throw new Error('token: kind');
  if (typeof email !== 'string' || !email) throw new Error('token: email');
  if (!Number.isInteger(now)) throw new Error('token: now must be whole seconds');
  const payload = {
    v: ZP_TOKEN.version,
    k: kind,
    h: await emailHash(email),
    n: nameFor(name),
    iat: now,
    exp: now + ZP_TOKEN.ttlSeconds,
  };
  return signPayload(payload, secret);
}

// verifyAccessToken(token, secret, now) -> { ok:true, payload } | { ok:false, reason }
// reason: 'secret' | 'shape' | 'signature' | 'version' | 'kind' | 'not_yet_valid' | 'expired' | 'now'
export async function verifyAccessToken(token, secret, now) {
  const bad = (reason) => ({ ok: false, reason });
  const o = await openToken(token, secret, now);
  if (!o.ok) return o;
  const p = o.p;
  if (p.v !== ZP_TOKEN.version) return bad('version');
  if (!ZP_TOKEN.kinds.includes(p.k)) return bad('kind');
  if (typeof p.h !== 'string' || !/^[0-9a-f]{16}$/.test(p.h)) return bad('shape');
  if (typeof p.n !== 'string' || p.n.length > 40) return bad('shape');
  if (!Number.isInteger(p.iat) || !Number.isInteger(p.exp) || p.exp - p.iat !== ZP_TOKEN.ttlSeconds) return bad('shape');
  if (p.iat > now + ZP_TOKEN.skewSeconds) return bad('not_yet_valid');
  if (now >= p.exp) return bad('expired');
  return { ok: true, payload: { v: p.v, k: p.k, h: p.h, n: p.n, iat: p.iat, exp: p.exp } };
}

// ---- t775u: the PAY token (Email 2 buttons). Kind 'pay' is NOT in ZP_TOKEN.kinds: the access gate never accepts it, and verifyPayToken
// never accepts an access / invite token. It carries the plan INSIDE the signature, lives TTL.payLinkS (30 days, shared/zp-pay-config.js),
// and unlocks ONLY checkout for that plan (functions/api/zp-pay.js). Stateless like the access token: reusable until it expires.
export const PAY_KIND = 'pay';

// signPayToken({ email, name?, plan, now }, secret) -> token string. Throws on a bad secret, plan, email or now (fail closed).
export async function signPayToken({ email, name, plan, now } = {}, secret) {
  if (!secretOk(secret)) throw new Error('token: secret missing or too short');
  if (!planById(plan)) throw new Error('token: plan');
  if (typeof email !== 'string' || !email) throw new Error('token: email');
  if (!Number.isInteger(now)) throw new Error('token: now must be whole seconds');
  // t925u (H1): NEW tokens also carry the applicant's normalised email (e), like the signin token; tokens signed before this have none (verify allows both)
  return signPayload({ v: ZP_TOKEN.version, k: PAY_KIND, h: await emailHash(email), e: normEmail(email), n: nameFor(name), pl: plan, iat: now, exp: now + TTL.payLinkS }, secret);
}

// verifyPayToken(token, secret, now, expectedPlan?) -> { ok:true, payload } | { ok:false, reason }
// reason: 'secret' | 'shape' | 'signature' | 'version' | 'kind' | 'plan' | 'not_yet_valid' | 'expired' | 'now'
export async function verifyPayToken(token, secret, now, expectedPlan) {
  const bad = (reason) => ({ ok: false, reason });
  const o = await openToken(token, secret, now);
  if (!o.ok) return o;
  const p = o.p;
  if (p.v !== ZP_TOKEN.version) return bad('version');
  if (p.k !== PAY_KIND) return bad('kind');
  if (typeof p.h !== 'string' || !/^[0-9a-f]{16}$/.test(p.h)) return bad('shape');
  if (typeof p.n !== 'string' || p.n.length > 40) return bad('shape');
  if (p.e !== undefined && (typeof p.e !== 'string' || !p.e || p.e.length > 254 || p.e !== normEmail(p.e) || (await emailHash(p.e)) !== p.h)) return bad('shape');   // t925u: optional email; when present it must hash to h
  if (!planById(p.pl)) return bad('plan');
  if (expectedPlan !== undefined && p.pl !== expectedPlan) return bad('plan');
  if (!Number.isInteger(p.iat) || !Number.isInteger(p.exp) || p.exp - p.iat !== TTL.payLinkS) return bad('shape');
  if (p.iat > now + ZP_TOKEN.skewSeconds) return bad('not_yet_valid');
  if (now >= p.exp) return bad('expired');
  return { ok: true, payload: { v: p.v, k: p.k, h: p.h, n: p.n, pl: p.pl, iat: p.iat, exp: p.exp, ...(p.e !== undefined ? { e: p.e } : {}) } };
}

// the member landing (notes) page address for the emails (one origin, one path; the origin is linkOriginFor(env): live on the production deployment, else the preview origin)
export function memberHomeUrl(env) {
  return linkOriginFor(env) + ZP_MAIL.memberHomePath;
}

// tokenLink(token, env) -> the link for the email. The token must have the signed shape; anything else throws (fail closed).
export function tokenLink(token, env) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) throw new Error('token: wrong shape');
  return memberHomeUrl(env) + '?' + ZP_MAIL.tokenParam + '=' + token;
}

// payTokenPath(token) -> PATHS.payLink?p=<token> (same-origin path; the Stripe cancel_url uses it). payTokenLink(token) -> the absolute email link.
// The token must have the signed shape; anything else throws (fail closed).
export function payTokenPath(token) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) throw new Error('token: wrong shape');
  return PATHS.payLink + '?' + PAY_LINK_PARAM + '=' + token;
}
export function payTokenLink(token, env) {
  return linkOriginFor(env) + payTokenPath(token);
}

// the provider idempotency key for one send: 'zp-<kind>-' + 32 hex of SHA-256(token). The same token always gives the same key.
export async function idempotencyKeyFor(kind, token) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(token))));
  let hex = '';
  for (let i = 0; i < 16; i++) hex += d[i].toString(16).padStart(2, '0');
  return 'zp-' + kind + '-' + hex;
}

// ---- t789u/t792u: the SIGN-IN token (kind 'signin'). Three uses, one signer: the emailed link (purpose 'set' = first password, 'reset' = forgot
// password; redeemed at ?s= on the member landing page, single-use-ish via the store) and the 'allow' marker cookie the redeem sets (the
// proof that this browser just redeemed a link, or just paid: the only thing besides a first-time acceptance cookie that lets /api/zp-password
// write a password). Payload { v, k:'signin', e: normalised email, c: customer id | '', pl: plan | '', pu: purpose, j: random jti, iat, exp }.
// Unlike the access token it carries the email (it is mailed only to that address and lives 15 minutes).
export const SIGNIN_KIND = 'signin';
const JTI_RE = /^[0-9a-f]{32}$/;

export async function signSigninToken({ email, customerId, plan, purpose, now } = {}, secret) {
  if (!secretOk(secret)) throw new Error('token: secret missing or too short');
  if (!ZP_TOKEN.signinPurposes.includes(purpose) && purpose !== ZP_TOKEN.allowPurpose) throw new Error('token: purpose');
  const e = normEmail(email);
  if (!e || e.length > 254) throw new Error('token: email');
  if (!Number.isInteger(now)) throw new Error('token: now must be whole seconds');
  const j = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
  return signPayload({ v: ZP_TOKEN.version, k: SIGNIN_KIND, e, c: typeof customerId === 'string' ? customerId.slice(0, 255) : '', pl: planById(plan) ? plan : '', pu: purpose, j, iat: now, exp: now + ZP_TOKEN.signinTtlSeconds }, secret);
}

// verifySigninToken(token, secret, now, purposes) -> { ok:true, payload:{email, customerId, plan, purpose, jti, iat, exp} } | { ok:false, reason }
// purposes: the list this call accepts (the link redeem passes ZP_TOKEN.signinPurposes; the allow cookie check passes [allowPurpose]).
export async function verifySigninToken(token, secret, now, purposes) {
  const bad = (reason) => ({ ok: false, reason });
  const o = await openToken(token, secret, now);
  if (!o.ok) return o;
  const p = o.p;
  if (p.v !== ZP_TOKEN.version) return bad('version');
  if (p.k !== SIGNIN_KIND) return bad('kind');
  if (!Array.isArray(purposes) || !purposes.includes(p.pu)) return bad('purpose');
  if (typeof p.e !== 'string' || !p.e || p.e !== normEmail(p.e) || typeof p.c !== 'string' || typeof p.pl !== 'string' || (p.pl && !planById(p.pl)) || typeof p.j !== 'string' || !JTI_RE.test(p.j)) return bad('shape');
  if (!Number.isInteger(p.iat) || !Number.isInteger(p.exp) || p.exp - p.iat !== ZP_TOKEN.signinTtlSeconds) return bad('shape');
  if (p.iat > now + ZP_TOKEN.skewSeconds) return bad('not_yet_valid');
  if (now >= p.exp) return bad('expired');
  return { ok: true, payload: { email: p.e, customerId: p.c, plan: p.pl, purpose: p.pu, jti: p.j, iat: p.iat, exp: p.exp } };
}

// signinLink(token, env) -> the absolute email link <linkOriginFor(env)><member landing path>?s=<token> (same shape rule as tokenLink: fail closed)
export function signinLink(token, env) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) throw new Error('token: wrong shape');
  return memberHomeUrl(env) + '?' + ZP_TOKEN.signinParam + '=' + token;
}
