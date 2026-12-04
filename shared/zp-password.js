/*
 * shared/zp-password.js (t792u, Blake: email + password sign-in). THE ONE owner of the password policy and the password hash.
 * WebCrypto only (crypto.subtle): runs in Cloudflare Workers and Node 20+. No env, no storage, no network, no logging.
 *
 * HASH: PBKDF2-HMAC-SHA256, a random 16-byte salt per password, 32-byte derived key. Record stored under the account (shared/zp-member-store.js):
 *   { alg:'pbkdf2-sha256', iter, salt:<b64url>, hash:<b64url>, setAt:<epoch ms> }
 * ITERATIONS: ONE value, ZP_PASSWORD.iterations = 100000. 100000 is the MOST the Cloudflare Workers WebCrypto PBKDF2 accepts (a larger
 * count throws NotSupportedError there); a record stores its own iter so a later change re-hashes on the next password set.
 * The plaintext is never stored, logged, echoed or returned. Compare is constant time (zp-crypto.js timingSafeEqual).
 * verifyPassword never throws: a malformed record or a too-long input is "false" after the same amount of work as a real check.
 * verifyDummy(pw) is the no-account path: it hashes against a FIXED dummy salt so an unknown email costs about what a wrong password costs.
 */
import { b64url, b64urlDecode, timingSafeEqual, utf8 } from './zp-crypto.js';

export const ZP_PASSWORD = Object.freeze({
  alg: 'pbkdf2-sha256',
  iterations: 100000,   // Workers WebCrypto PBKDF2 maximum (see above)
  saltBytes: 16,
  keyBytes: 32,
  minChars: 10,         // the ONE policy: 10..200 characters (also the cap on what a sign-in will hash)
  maxChars: 200,
});

// checkPolicy(password, confirm?) -> { ok:true } | { ok:false, reason:'type'|'short'|'long'|'mismatch' }. confirm === undefined skips the match test.
export function checkPolicy(password, confirm) {
  if (typeof password !== 'string') return { ok: false, reason: 'type' };
  const n = Array.from(password).length;   // characters, not UTF-16 units
  if (n < ZP_PASSWORD.minChars) return { ok: false, reason: 'short' };
  if (n > ZP_PASSWORD.maxChars) return { ok: false, reason: 'long' };
  if (confirm !== undefined && confirm !== password) return { ok: false, reason: 'mismatch' };
  return { ok: true };
}

async function derive(password, salt, iter) {
  const key = await crypto.subtle.importKey('raw', utf8(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, ZP_PASSWORD.keyBytes * 8));
}

// hashPassword(password, now?) -> the record. Throws on a password outside the policy (callers check the policy first).
export async function hashPassword(password, now = Date.now()) {
  if (!checkPolicy(password).ok) throw new Error('password: outside the policy');
  const salt = crypto.getRandomValues(new Uint8Array(ZP_PASSWORD.saltBytes));
  const hash = await derive(password, salt, ZP_PASSWORD.iterations);
  return { alg: ZP_PASSWORD.alg, iter: ZP_PASSWORD.iterations, salt: b64url(salt), hash: b64url(hash), setAt: now };
}

// a fixed salt for the no-account path (not a secret; it only has to make the work equal)
const DUMMY_SALT = new Uint8Array(ZP_PASSWORD.saltBytes).fill(7);

export async function verifyDummy(password) {
  try { await derive(typeof password === 'string' ? password.slice(0, ZP_PASSWORD.maxChars) : '', DUMMY_SALT, ZP_PASSWORD.iterations); } catch (_) { /* same work, nothing to return */ }
  return false;
}

// verifyPassword(password, record) -> boolean (never throws)
export async function verifyPassword(password, rec) {
  try {
    const salt = rec && rec.alg === ZP_PASSWORD.alg ? b64urlDecode(rec.salt) : null;
    const want = rec ? b64urlDecode(rec.hash) : null;
    const iter = rec && Number.isInteger(rec.iter) && rec.iter > 0 && rec.iter <= ZP_PASSWORD.iterations ? rec.iter : 0;
    if (!salt || !want || salt.length !== ZP_PASSWORD.saltBytes || want.length !== ZP_PASSWORD.keyBytes || !iter) return verifyDummy(password);
    const input = typeof password === 'string' ? password.slice(0, ZP_PASSWORD.maxChars) : '';
    const got = await derive(input, salt, iter);
    return timingSafeEqual(got, want) && typeof password === 'string' && Array.from(password).length <= ZP_PASSWORD.maxChars;
  } catch (_) {
    return false;
  }
}
