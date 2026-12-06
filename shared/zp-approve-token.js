/*
 * shared/zp-approve-token.js (Blake Dec 6 2026). SERVER-SIDE ONLY. THE ONE signed, expiring approve link (the owner's "Approve" button).
 *   FORMAT   base64url(payloadJSON) + '.' + base64url(HMAC-SHA256(secret, payloadPart))   (shared/zp-crypto.js: b64url, hmacSha256, timingSafeEqual)
 *   PAYLOAD  { v:1, k:'approve', id: application id, iat, exp }   exp = iat + APPROVE.ttlS (7 days)
 * DOMAIN SEPARATION: its own secret (env.ZP_APPROVE_SECRET, a Pages secret, >= 32 chars) AND its own kind 'approve'. A member / access /
 *   invite / pay / sign-in token never verifies here (wrong kind, no id), and an approve token never verifies as any of those (wrong kind).
 * SINGLE USE is NOT in the token (it is stateless): it is the application's status being 'pending' (shared/zp-applications.js).
 * The token is never logged. A missing or short secret = no token and no verify (fail closed).
 */
import { b64url, b64urlDecode, hmacSha256, timingSafeEqual, utf8, utf8Decode } from './zp-crypto.js';
import { TOKEN_SECRET_MIN } from './zp-pay-config.js';
import { applicationIdOk } from './zp-applications.js';

export const APPROVE = Object.freeze({
  version: 1,
  kind: 'approve',
  secretName: 'ZP_APPROVE_SECRET',   // the Pages secret NAME (never a value in code)
  ttlS: 7 * 86400,
  path: '/api/zp-approve',           // the route (functions/api/zp-approve.js)
  param: 't',
  skewS: 60,
});
const TOKEN_RE = /^([A-Za-z0-9_-]{1,600})\.([A-Za-z0-9_-]{43})$/;

export const approveSecretOk = (s) => typeof s === 'string' && s.length >= TOKEN_SECRET_MIN && !/[\u0000-\u001f\u007f]/.test(s);

// signApprove({ id, now }, secret) -> token. Throws on a bad secret, id or now (fail closed).
export async function signApprove({ id, now } = {}, secret) {
  if (!approveSecretOk(secret)) throw new Error('approve: secret');
  if (!applicationIdOk(id) || !Number.isInteger(now)) throw new Error('approve: input');
  const part = b64url(utf8(JSON.stringify({ v: APPROVE.version, k: APPROVE.kind, id, iat: now, exp: now + APPROVE.ttlS })));
  return part + '.' + b64url(await hmacSha256(secret, part));
}

// verifyApprove(token, secret, now) -> { ok:true, id } | { ok:false, reason } (reason: secret|shape|signature|kind|version|expired|not_yet_valid|now)
export async function verifyApprove(token, secret, now) {
  const bad = (reason) => ({ ok: false, reason });
  if (!approveSecretOk(secret)) return bad('secret');
  if (!Number.isInteger(now)) return bad('now');
  const m = typeof token === 'string' && token.length <= 700 ? TOKEN_RE.exec(token) : null;
  if (!m) return bad('shape');
  const sig = b64urlDecode(m[2]);
  if (!sig || !timingSafeEqual(sig, await hmacSha256(secret, m[1]))) return bad('signature');
  let p;
  try { p = JSON.parse(utf8Decode(b64urlDecode(m[1]))); } catch (_) { return bad('shape'); }
  if (!p || typeof p !== 'object') return bad('shape');
  if (p.v !== APPROVE.version) return bad('version');
  if (p.k !== APPROVE.kind) return bad('kind');
  if (!applicationIdOk(p.id) || !Number.isInteger(p.iat) || !Number.isInteger(p.exp) || p.exp - p.iat !== APPROVE.ttlS) return bad('shape');
  if (p.iat > now + APPROVE.skewS) return bad('not_yet_valid');
  if (now >= p.exp) return bad('expired');
  return { ok: true, id: p.id };
}
