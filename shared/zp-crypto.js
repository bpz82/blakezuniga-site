/*
 * shared/zp-crypto.js (WB-38, preview only). OWNS the byte helpers the ZP pay modules share: UTF-8, base64url, hex, HMAC-SHA256
 * (WebCrypto crypto.subtle) and a constant-time byte compare. Runs in Node 24 and the Cloudflare Workers runtime (no Node-only APIs).
 * Used by shared/zp-membership.js (access tokens), shared/zp-pay-provider-stripe.js (Stripe webhook signatures) and
 * shared/zp-pay-provider-mock.js (mock session ids). No secrets here.
 */
const enc = new TextEncoder();

export const utf8 = (s) => enc.encode(String(s));
export const utf8Decode = (bytes) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

export function b64url(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : utf8(bytes);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// strict: only [A-Za-z0-9_-], no padding; returns null on anything else
export function b64urlDecode(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch (_) {
    return null;
  }
}

export const hex = (bytes) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('');
export function hexDecode(s) {
  if (typeof s !== 'string' || !/^(?:[0-9a-f]{2})*$/.test(s)) return null;
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export const concat = (...parts) => {
  const n = parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

// HMAC-SHA256(secret, data) -> Uint8Array(32). data: string or bytes.
export async function hmacSha256(secret, data) {
  const key = await crypto.subtle.importKey('raw', utf8(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, data instanceof Uint8Array ? data : utf8(data));
  return new Uint8Array(sig);
}

// constant-time for equal lengths; different lengths -> false (length is not secret here: always 32-byte MACs)
export function timingSafeEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export function randomHex(nBytes) {
  const b = new Uint8Array(nBytes);
  crypto.getRandomValues(b);
  return hex(b);
}
