/*
 * shared/zp-membership.js (WB-38, preview only). OWNS the ONE membership check: signed access tokens and checkAccess.
 * Used by the notes gate (functions/api/zp-notes.js, zp-session.js), the claim (functions/api/zp-claim.js) and the
 * apply-for-access job (trial tokens).
 *
 * Token: base64url(JSON payload) + '.' + base64url(HMAC-SHA256(secret, <that base64url payload string>)).
 *   payload {v:1, kind:'member'|'trial', plan?, email?, sub? (Stripe customer id), iat, exp (unix seconds), mode:'mock'|'stripe'}
 * Secret (tokenSecret(env, host), the ONE chooser): stripe mode REQUIRES env.ZP_TOKEN_SECRET (>= TOKEN_SECRET_MIN chars), else every
 * check is 503 (fail closed). Mock mode uses env.ZP_TOKEN_SECRET when it is strong enough; else the mock provider's PUBLIC MOCK_ONLY
 * secret, but ONLY when the request host is a dev host (isMockOnlyDevHost in shared/zp-pay-config.js: localhost / 127.0.0.1);
 * on any other host (the public preview, production) mock mode without ZP_TOKEN_SECRET is 503 too. An 'invalid' ZP_PAY_MODE -> 503.
 * The mode is inside the signed payload, so a mock-mode token never opens stripe mode even with the same secret.
 * HOST: request paths always pass it (checkAccess reads new URL(request.url).hostname; issueAccessToken takes opts.host;
 * verifyAccessToken takes {host} as its 4th argument). Omitted host = a direct Node call with no request (proofs, tools).
 *
 * TRIAL / APPLY CONTRACT (for the apply-for-access job): on redeem, call
 *     const token = await issueAccessToken(env, { kind: 'trial', email, host: new URL(request.url).hostname });
 *     return new Response(body, { headers: { 'Set-Cookie': cookieHeader(token, TTL.trialS) } });   // or hand back the token
 * The trial lasts TTL.trialS (24 h, shared/zp-pay-config.js). checkAccess accepts it from the cookie or 'Authorization: Bearer'.
 * Nothing else is needed on the apply side.
 *
 * Exports: issueAccessToken(env, {kind, plan, email, sub, pwv?, ttlMs?, host?}, now?) -> token (throws only on bad input / missing secret);
 * verifyAccessToken(env, token, now?, {host}?) -> {ok:true, ...payload} | {ok:false, reason, status?} (never throws);
 * tokenSecret(env, host) -> the signing secret or null (null = fail closed, 503);
 * checkAccess(request, env, now?) -> {ok:true, kind, plan, email, sub, expiresAt} | {ok:false, status: 401|403|503, reason};
 * cookieHeader(token, maxAgeS) -> the Set-Cookie value (HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age).
 */
import { COOKIE_NAME, DENY_STATUSES, ENV_NAMES, LIMITS, TOKEN_SECRET_MIN, TTL, isMockOnlyDevHost, planById, resolveMode } from './zp-pay-config.js';
import { b64url, b64urlDecode, hmacSha256, timingSafeEqual, utf8Decode } from './zp-crypto.js';
import { mockOnlySecret } from './zp-pay-provider-mock.js';
import { getAccount, openStore } from './zp-member-store.js';

const KINDS = ['member', 'trial'];

export function tokenSecret(env, host) {
  const s = env ? env[ENV_NAMES.tokenSecret] : undefined;
  const strong = typeof s === 'string' && s.length >= TOKEN_SECRET_MIN;
  const mode = resolveMode(env);
  if (mode === 'stripe') return strong ? s : null;
  if (mode !== 'mock') return null; // 'invalid' ZP_PAY_MODE: fail closed
  if (strong) return s;
  return isMockOnlyDevHost(host) ? mockOnlySecret(env) : null; // the public mock secret: dev hosts only
}

const maxTtlS = (kind, plan) => (kind === 'trial' ? TTL.trialS : planById(plan) ? TTL.memberS[plan] : 0);

export async function issueAccessToken(env, opts, now = Date.now()) {
  const o = opts || {};
  if (!KINDS.includes(o.kind)) throw new Error('issueAccessToken: unknown kind');
  if (o.kind === 'member' && !planById(o.plan)) throw new Error('issueAccessToken: unknown plan');
  const secret = tokenSecret(env, o.host);
  if (!secret) { const e = new Error('issueAccessToken: ' + ENV_NAMES.tokenSecret + ' missing or too short'); e.code = 'config'; throw e; }
  const iat = Math.floor(now / 1000);
  let ttl = maxTtlS(o.kind, o.plan);
  if (typeof o.ttlMs === 'number' && o.ttlMs > 0) ttl = Math.min(ttl, Math.floor(o.ttlMs / 1000)); // may shorten, never extend
  const p = { v: 1, kind: o.kind };
  if (o.kind === 'member') p.plan = o.plan;
  if (typeof o.email === 'string' && o.email.length <= LIMITS.emailMaxChars) p.email = o.email;
  if (typeof o.sub === 'string' && o.sub.length <= 255) p.sub = o.sub;
  if (o.kind === 'member' && Number.isInteger(o.pwv) && o.pwv > 0) p.pwv = o.pwv;   // t792u: the account's pwVersion at issue; a later password change refuses this session (checkAccess)
  Object.assign(p, { iat, exp: iat + ttl, mode: resolveMode(env) });
  const body = b64url(JSON.stringify(p));
  return body + '.' + b64url(await hmacSha256(secret, body));
}

const fail = (reason, status) => (status ? { ok: false, reason, status } : { ok: false, reason });

export async function verifyAccessToken(env, token, now = Date.now(), { host } = {}) {
  try {
    if (typeof token !== 'string' || token.length > LIMITS.tokenMaxChars) return fail('shape');
    const m = /^([A-Za-z0-9_-]{8,})\.([A-Za-z0-9_-]{43})$/.exec(token);
    if (!m) return fail('shape');
    const secret = tokenSecret(env, host);
    if (!secret) return fail('config', 503);
    const sig = b64urlDecode(m[2]);
    if (!sig || !timingSafeEqual(sig, await hmacSha256(secret, m[1]))) return fail('signature');
    const raw = b64urlDecode(m[1]);
    const p = raw ? JSON.parse(utf8Decode(raw)) : null;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return fail('shape');
    if (p.v !== 1) return fail('version');
    if (p.mode !== resolveMode(env)) return fail('mode');
    if (!KINDS.includes(p.kind)) return fail('kind');
    if (p.kind === 'member' ? !planById(p.plan) : p.plan !== undefined) return fail('plan');
    if (!Number.isInteger(p.iat) || !Number.isInteger(p.exp)) return fail('shape');
    const nowS = Math.floor(now / 1000);
    if (p.iat > nowS + TTL.clockSkewS) return fail('iat-future');
    if (p.exp - p.iat > maxTtlS(p.kind, p.plan) || p.exp <= p.iat) return fail('ttl');
    if (nowS >= p.exp) return fail('expired');
    return { ok: true, kind: p.kind, plan: p.plan || null, email: p.email || null, sub: p.sub || null, pwv: Number.isInteger(p.pwv) && p.pwv > 0 ? p.pwv : 0, iat: p.iat, exp: p.exp, mode: p.mode };
  } catch (_) {
    return fail('shape');
  }
}

function readToken(request) {
  const auth = request.headers.get('authorization') || '';
  const b = /^Bearer[ ]+(\S+)$/i.exec(auth.trim());
  if (b) return b[1];
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE_NAME) return part.slice(i + 1).trim() || null;
  }
  return null;
}

export async function checkAccess(request, env, now = Date.now()) {
  if (resolveMode(env) === 'invalid') return { ok: false, status: 503, reason: 'config' };
  const token = readToken(request);
  if (!token) return { ok: false, status: 401, reason: 'no-token' };
  let host;
  try { host = new URL(request.url).hostname; } catch (_) { return { ok: false, status: 400, reason: 'url' }; }
  const v = await verifyAccessToken(env, token, now, { host });
  if (!v.ok) return { ok: false, status: v.status || 401, reason: v.reason };
  if (v.kind === 'member' && v.sub) {
    const store = openStore(env);
    if (store.durable) {
      let rec;
      try { rec = await store.get('cus:' + v.sub); } catch (_) { return { ok: false, status: 503, reason: 'store' }; }
      if (rec && DENY_STATUSES.includes(rec.status)) return { ok: false, status: 403, reason: 'status-' + rec.status };
    }
  }
  // t792u: a password set / reset bumps the account's pwVersion; a member session issued under an OLDER version is refused (a reset signs
  // every other browser out). Same durable-store rule as the status check above: with the per-isolate memory store the version cannot be
  // trusted across isolates, so it is not enforced there (stated in shared/zp-signin.js; needs the ZP_MEMBERS KV).
  if (v.kind === 'member' && v.email) {
    const store = openStore(env);
    if (store.durable) {
      let acct;
      try { acct = await getAccount(store, v.email); } catch (_) { return { ok: false, status: 503, reason: 'store' }; }
      if (acct && Number.isInteger(acct.pwVersion) && acct.pwVersion > v.pwv) return { ok: false, status: 401, reason: 'password-changed' };
    }
  }
  return { ok: true, kind: v.kind, plan: v.plan, email: v.email, sub: v.sub, expiresAt: v.exp * 1000 };
}

export function cookieHeader(token, maxAgeS) {
  const age = token ? Math.max(0, Math.floor(maxAgeS)) : 0;
  return `${COOKIE_NAME}=${token || ''}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${age}`;
}

