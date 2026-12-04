/*
 * shared/zp-signin.js (t789u-t793u, Blake: "a returning member signs back in with their email" -> email + PASSWORD, set at approval). THE ONE owner
 * of the sign-in FLOW: the copy, the limits, the account rules and every decision. Pure ESM (Workers + Node 20): it reads env only through its
 * arguments, never touches the network, never imports the gate (the gate imports THIS), never logs a value. The Pages Functions
 * (functions/api/zp-signin.js, zp-signin-link.js, zp-password.js) and the gate's ?s= redeem are thin calls into it.
 *
 * Every operation returns { status, body, sessions[], retryAfterS? } and never a Response; `sessions` are descriptors the CALLER turns into
 * Set-Cookie headers with the gate's builders (shared/zp-accept-gate.js sessionCookies). Descriptor types: 'member' (membership session, zp_access),
 * 'accept' (the 24 h acceptance cookie, re-issued with its ORIGINAL expiry, never extended), 'allow' (the password-change marker), 'clear-allow'.
 *
 * ACCOUNT = acct:<normalised email> in shared/zp-member-store.js (pw, pwVersion, approvedAt, ...). PAID MEMBER = em:<email> -> cus:<id> with status
 * 'active' (memberOf). WHERE THIS LIVES TODAY: openStore(env) = the KV ZP_MEMBERS when bound, else a PER-ISOLATE MEMORY MAP. The memory store is NOT
 * durable and not shared between isolates: accounts, passwords, used-link marks, the pwVersion check and the rate limits all reset on a redeploy /
 * isolate recycle and differ between edge locations. Real use needs the ZP_MEMBERS KV (and a webhook that has written cus:/em:). See the report.
 *
 * FLOWS
 *   sign in      POST {email,password}: the ONE neutral 401 for unknown email / wrong password / no password yet / inactive member (the no-account path
 *                hashes against a fixed dummy salt so timing is alike); correct password -> member session (paid) or the acceptance session with its
 *                original expiry (inside the 24 h) else 403 {join:true} (correct password only; not enumeration).
 *   link         POST {email}: ALWAYS the same neutral 200; if the email is a paid member (or inside its 24 h) a 'set' / 'reset' signin token is planned
 *                as an email (shared/zp-deliver.js; planned only unless sending is on and the provider key is in env, shared/zp-deliver.js deliverSignin).
 *   redeem       GET <member landing>?s=<token> (the gate): signature + expiry + purpose + not used + still entitled -> mark used:<jti>, member session +
 *                the 'allow' marker cookie, 302 to the clean URL. The notes page then shows "Set your password".
 *   password     POST {email?, password, confirm}: allowed ONLY with (a) a valid acceptance cookie whose email hash equals the typed email and that email has
 *                NO password yet (first time, at approval), or (b) the 'allow' marker (fresh link redeem, or right after payment). Policy: shared/zp-password.js.
 * SINGLE-USE: used:<jti> is written with a TTL = the token life. get-then-put is not atomic (KV is eventually consistent): a very fast double click can
 * redeem twice; the in-memory store is per-isolate. Honest limit, not a bug to hide.
 * RATE LIMITS (existing owner shared/zp-chat-limits.js createLimiter, extended with windowMs / peek / record): failed sign-ins 5 per 15 min per email and
 * 20 per 15 min per IP -> 429; link requests 3 per 15 min per email and 10 per IP. Per-isolate memory: a brake, not a global quota (add a Cloudflare
 * rate-limiting rule before going live). t797s: when the ZP_MEMBERS KV is bound the same four limiters persist their counters in it (limitersFor below).
 */
import { checkEmail } from './zp-email-check.js';
import { createLimiter } from './zp-chat-limits.js';
import { ZP_MAIL } from './zp-mail.js';
import { ZP_TOKEN, emailHash, secretOk, signAccessToken, signPayToken, signSigninToken, verifySigninToken, payTokenPath } from './zp-access-token.js';
import { issueAccessToken } from './zp-membership.js';
import { getAccount, memberOf, normEmail, openStore, phKey, putAccount, rateStore, usedKey } from './zp-member-store.js';
import { ZP_PASSWORD, checkPolicy, hashPassword, verifyDummy, verifyPassword } from './zp-password.js';
import { LIMITS, PLANS, TTL, joinLabel, planById } from './zp-pay-config.js';

export const SIGNIN = Object.freeze({
  templatePath: '/emails/zp-signin',          // the clean URL of emails/zp-signin.html (read through the Pages ASSETS binding)
  allowCookie: 'zp_pwallow',                 // the password-change marker cookie (a signin-kind token, purpose 'allow')
  bodyMaxBytes: 2048,
  windowMs: 15 * 60 * 1000,                   // the window of every limit below
  failedSigninsPerEmail: 5,
  failedSigninsPerIp: 20,
  linksPerEmail: 3,
  linksPerIp: 10,
  maxKeys: 5000,
});

// the ONE copy of every server sentence of this flow
export const COPY = Object.freeze({
  linkReply: 'If that email has a membership, a sign-in link is on its way.',
  badCredentials: "That email and password don't match. Try again or reset your password.",
  trialEnded: 'Your 24-hour access has ended.',
  tooMany: 'Too many tries. Please wait a while and try again.',
  badRequest: 'Please check that and try again.',
  emailMismatch: "That email doesn't match this invitation.",
  notAllowed: 'This page cannot set a password right now. Request a new link.',
  linkUsed: 'This sign-in link was already used or expired. Request a new one.',
  unavailable: 'Sign-in is unavailable right now. Please try again later.',
  policy: Object.freeze({
    short: `Use at least ${ZP_PASSWORD.minChars} characters.`,
    long: `Use at most ${ZP_PASSWORD.maxChars} characters.`,
    mismatch: "The two passwords don't match.",
    type: 'Please check that and try again.',
  }),
});

const mkLimiter = (perKey, extra = {}) => createLimiter({ perIpPerMinute: perKey, perIpPerDay: 1e9, globalPerDay: 1e9, maxKeys: SIGNIN.maxKeys, windowMs: SIGNIN.windowMs, store: null, ...extra });
export function makeLimiters() {
  return { failEmail: mkLimiter(SIGNIN.failedSigninsPerEmail), failIp: mkLimiter(SIGNIN.failedSigninsPerIp), linkEmail: mkLimiter(SIGNIN.linksPerEmail), linkIp: mkLimiter(SIGNIN.linksPerIp) };
}
const DEFAULT_LIMITERS = makeLimiters();
// t797s: with a DURABLE store (KV ZP_MEMBERS bound) the same four limiters, same counts and window, keep their counters in the store (shared/zp-member-store.js
// rateStore, keys rl:<kind>:<hash>), so a redeploy / isolate recycle does not reset them. No binding (local tests): the per-isolate DEFAULT_LIMITERS. Eventually
// consistent KV: a durable brake, not a perfect global quota. The limiter hooks may be async; callers await them.
const KINDS = Object.freeze({ failEmail: SIGNIN.failedSigninsPerEmail, failIp: SIGNIN.failedSigninsPerIp, linkEmail: SIGNIN.linksPerEmail, linkIp: SIGNIN.linksPerIp });
export function limitersFor(env) {
  const store = openStore(env);
  if (!store.durable) return DEFAULT_LIMITERS;
  const out = {};
  for (const kind of Object.keys(KINDS)) out[kind] = mkLimiter(KINDS[kind], { store: rateStore(store, kind, { limit: KINDS[kind], windowMs: SIGNIN.windowMs }) });
  return out;
}

// counts-only log line (never an email, a token, a password or an IP). Tests spy on console.log.
export function logCount(evt, fields = {}) {
  const safe = {};
  for (const k of Object.keys(fields)) if (Number.isInteger(fields[k])) safe[k] = fields[k];
  try { console.log(JSON.stringify({ evt, ...safe })); } catch (_) { /* logging must never break a request */ }
}

const res = (status, body, extra = {}) => ({ status, body, sessions: [], ...extra });
const nowSec = (now) => Math.floor((Number.isFinite(now) ? now : Date.now()) / 1000);
const secretOf = (env) => (env && typeof env === 'object' ? env[ZP_MAIL.envTokenSecretName] : undefined);
const ipKey = (ip) => 'i:' + String(ip || 'unknown');
const emailKey = async (email) => 'e:' + (await emailHash(email));   // the 16-hex email hash: no two addresses share a bucket, the address itself is never a key
const inTrial = (acct, nowS) => !!acct && Number.isInteger(acct.approvedAt) && nowS < acct.approvedAt + ZP_TOKEN.ttlSeconds;

// the entitlement of an account: paid member session, else the acceptance session inside its 24 h, else none
export async function sessionFor({ env, host, now, email, acct, member, secret }) {
  const nowS = nowSec(now);
  const plan = member && member.active ? [member.plan, acct && acct.plan].find((p) => planById(p)) : null;
  if (plan) {
    const token = await issueAccessToken(env, { kind: 'member', plan, email: normEmail(email), sub: member.customerId, pwv: acct && Number.isInteger(acct.pwVersion) ? acct.pwVersion : 0, host }, nowS * 1000);
    return { type: 'member', token, maxAgeS: TTL.memberS[plan] };
  }
  if (inTrial(acct, nowS)) {
    const token = await signAccessToken({ email: normEmail(email), name: acct.name || '', kind: acct.approvedKind === 'invite' ? 'invite' : 'access', now: acct.approvedAt }, secret);
    return { type: 'accept', token, maxAgeS: acct.approvedAt + ZP_TOKEN.ttlSeconds - nowS };   // the ORIGINAL expiry, never extended
  }
  return null;
}

// ---------------- POST /api/zp-signin {email, password} ----------------
export async function signIn({ body, ip, env, host, now, limiters = limitersFor(env) } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  if (typeof b.email !== 'string' || typeof b.password !== 'string' || !b.password || b.email.length > LIMITS.emailMaxChars) return res(400, { ok: false, message: COPY.badRequest });
  const c = checkEmail(b.email);
  if (!c.ok) return res(400, { ok: false, message: COPY.badRequest });
  const secret = secretOf(env);
  if (!secretOk(secret)) return res(503, { ok: false, message: COPY.unavailable });
  const eKey = await emailKey(c.email), iKey = ipKey(ip);
  const gate = (await Promise.all([limiters.failEmail.peek(eKey), limiters.failIp.peek(iKey)])).find((d) => !d.allowed);
  if (gate) { logCount('zp-signin', { blocked: 1 }); return res(429, { ok: false, message: COPY.tooMany }, { retryAfterS: gate.retryAfterSec }); }

  const store = openStore(env);
  const acct = await getAccount(store, c.email);
  const good = acct && acct.pw ? await verifyPassword(b.password, acct.pw) : await verifyDummy(b.password);   // equal work on the no-account path
  if (!good) {
    await Promise.all([limiters.failEmail.record(eKey), limiters.failIp.record(iKey)]);
    logCount('zp-signin', { failed: 1 });
    return res(401, { ok: false, message: COPY.badCredentials });
  }
  // the password is correct: now (and only now) it is safe to say what the account may do
  const member = await memberOf(store, c.email);
  const session = await sessionFor({ env, host, now, email: c.email, acct, member, secret });
  if (!session && member.customerId) {                 // a paid member who is no longer active (canceled / refunded / revoked): the same neutral 401 as any failure
    await Promise.all([limiters.failEmail.record(eKey), limiters.failIp.record(iKey)]);
    logCount('zp-signin', { failed: 1 });
    return res(401, { ok: false, message: COPY.badCredentials });
  }
  if (!session) {                                       // approved, never paid, the free window is over (the password WAS correct: not enumeration)
    // The Join buttons need a way to check out without the (expired) acceptance cookie: the same signed PAY links Email 2 carries (one per plan, checkout only,
    // functions/api/zp-pay.js). The labels come from the pay config HERE, so no price text lives in the cover's files.
    const nowS = nowSec(now);
    const pay = [];
    for (const id of Object.keys(PLANS)) pay.push({ plan: id, label: joinLabel(id), href: payTokenPath(await signPayToken({ email: c.email, name: acct && acct.name, plan: id, now: nowS }, secret)) });
    logCount('zp-signin', { ended: 1 });
    return res(403, { ok: false, message: COPY.trialEnded, join: true, pay });
  }
  logCount('zp-signin', { ok: 1 });
  return res(200, { ok: true, next: ZP_MAIL.memberHomePath }, { sessions: [session] });
}

// ---------------- POST /api/zp-signin-link {email} ----------------
// -> { ...res(200 neutral), plan: null | { to, purpose, token, jti } }  The CALLER hands `plan` to shared/zp-deliver.js deliverSignin (planned only while sending is off or the provider key is missing; otherwise sent).
export async function requestLink({ body, ip, env, now, limiters = limitersFor(env) } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  if (typeof b.email !== 'string' || b.email.length > LIMITS.emailMaxChars) return res(400, { ok: false, message: COPY.badRequest });
  const c = checkEmail(b.email);
  if (!c.ok) return res(400, { ok: false, message: COPY.badRequest });
  const secret = secretOf(env);
  if (!secretOk(secret)) return res(503, { ok: false, message: COPY.unavailable });
  const blocked = (await Promise.all([limiters.linkEmail.check(await emailKey(c.email)), limiters.linkIp.check(ipKey(ip))])).find((d) => !d.allowed);
  if (blocked) { logCount('zp-signin-link', { blocked: 1 }); return res(429, { ok: false, message: COPY.tooMany }, { retryAfterS: blocked.retryAfterSec }); }

  const store = openStore(env);
  const nowS = nowSec(now);
  const acct = await getAccount(store, c.email);
  const member = await memberOf(store, c.email);
  const eligible = (member.active || inTrial(acct, nowS)) && (member.active || !!(acct && acct.pw));   // a paid member, or a 24 h account that has a password
  const purpose = acct && acct.pw ? 'reset' : 'set';
  // the same work on both paths: a token is signed either way; only an eligible account gets it planned as an email
  const token = await signSigninToken({ email: c.email, customerId: member.customerId || '', plan: member.plan || '', purpose, now: nowS }, secret);
  logCount('zp-signin-link', { planned: eligible ? 1 : 0 });
  return res(200, { ok: true, message: COPY.linkReply }, { plan: eligible ? { to: c.email, purpose, token } : null });
}

// ---------------- the redeem (the gate: GET <member landing>?s=<token>) ----------------
// -> { ok:true, sessions:[member|accept, allow] } | { ok:false }  (a failed redeem never says why)
export async function redeemLink({ token, env, host, now } = {}) {
  const secret = secretOf(env);
  const nowS = nowSec(now);
  const v = await verifySigninToken(token, secret, nowS, ZP_TOKEN.signinPurposes);
  if (!v.ok) return { ok: false };
  const p = v.payload;
  const store = openStore(env);
  if (await store.has(usedKey(p.jti))) return { ok: false };
  const acct = await getAccount(store, p.email);
  const member = await memberOf(store, p.email);          // re-checked NOW: a member canceled between send and redeem is refused
  const session = await sessionFor({ env, host, now, email: p.email, acct, member, secret });
  if (!session) return { ok: false };
  await store.put(usedKey(p.jti), { at: nowS * 1000 }, { ttlS: ZP_TOKEN.signinTtlSeconds + 60 });
  const allow = await signSigninToken({ email: p.email, customerId: p.customerId, plan: p.plan, purpose: ZP_TOKEN.allowPurpose, now: nowS }, secret);
  logCount('zp-signin-redeem', { ok: 1 });
  return { ok: true, sessions: [session, { type: 'allow', token: allow, maxAgeS: ZP_TOKEN.signinTtlSeconds }] };
}

// the 'allow' marker -> payload | null. token: the cookie value (the caller reads the cookie).
export async function allowOf(token, env, now) {
  if (!token) return null;
  const v = await verifySigninToken(token, secretOf(env), nowSec(now), [ZP_TOKEN.allowPurpose]);
  return v.ok ? v.payload : null;
}

// allowFor({ env, email, now }) -> an 'allow' descriptor for a payer with NO password yet (functions/api/zp-claim.js), else null
export async function allowFor({ env, email, customerId, now } = {}) {
  const secret = secretOf(env);
  if (!secretOk(secret) || typeof email !== 'string' || !email) return null;
  const acct = await getAccount(openStore(env), email);
  if (acct && acct.pw) return null;
  if (acct && acct.customerId && customerId && acct.customerId !== customerId) return null;   // the email is already linked to ANOTHER customer: no marker (an unverified address must not be claimable by a second payer)
  return { type: 'allow', token: await signSigninToken({ email, purpose: ZP_TOKEN.allowPurpose, now: nowSec(now) }, secret), maxAgeS: ZP_TOKEN.signinTtlSeconds };
}

// ---------------- GET /api/zp-password : what does the notes page have to show? ----------------
// authority = { accept: <acceptance payload|null>, allow: <allow payload|null> } -> { state:'none' } | { state:'email' } | { state:'create', mode:'set'|'reset' }
export async function passwordState({ authority, env } = {}) {
  const a = authority || {};
  const store = openStore(env);
  if (a.allow) {
    const acct = await getAccount(store, a.allow.email);
    return { state: 'create', mode: acct && acct.pw ? 'reset' : 'set' };
  }
  if (a.accept && typeof a.accept.h === 'string' && !(await store.has(phKey(a.accept.h)))) return { state: 'email' };
  return { state: 'none' };
}

// ---------------- POST /api/zp-password {email?, password, confirm} ----------------
export async function setPassword({ body, authority, env, host, now } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const a = authority || {};
  const secret = secretOf(env);
  if (!secretOk(secret)) return res(503, { ok: false, message: COPY.unavailable });
  const store = openStore(env);
  let email, base;
  if (a.allow) {                                        // (b) a fresh link redeem / a payment: the email is the marker's, never the body's
    if (await store.has(usedKey(a.allow.jti))) return res(403, { ok: false, message: COPY.notAllowed });   // a marker is spent by ONE successful change (a copied cookie cannot repeat it)
    email = a.allow.email;
    base = (await getAccount(store, email)) || { pwVersion: 0 };
  } else if (a.accept) {                                // (a) first time, at approval: the typed email must be the invitation's
    if (typeof b.email !== 'string' || b.email.length > LIMITS.emailMaxChars) return res(400, { ok: false, message: COPY.badRequest });
    const c = checkEmail(b.email);
    if (!c.ok || (await emailHash(c.email)) !== a.accept.h) return res(403, { ok: false, message: COPY.emailMismatch });
    email = c.email;
    base = (await getAccount(store, email)) || { pwVersion: 0 };
    if (base.pw || (await store.has(phKey(a.accept.h)))) return res(403, { ok: false, message: COPY.notAllowed });   // it already has a password: a reset needs the emailed link
    if (b.password === undefined && b.confirm === undefined) return res(200, { ok: true, step: 2 });   // step 1 of the page: the email matches, nothing is written
    base = { ...base, ...(Number.isInteger(base.approvedAt) ? {} : { approvedAt: a.accept.iat, approvedKind: a.accept.k, name: a.accept.n }) };
  } else {
    return res(403, { ok: false, message: COPY.notAllowed });
  }
  if (typeof b.password !== 'string' || typeof b.confirm !== 'string') return res(400, { ok: false, message: COPY.policy.type });
  const pol = checkPolicy(b.password, b.confirm);
  if (!pol.ok) return res(400, { ok: false, message: COPY.policy[pol.reason] || COPY.policy.type });

  const pw = await hashPassword(b.password, Number.isFinite(now) ? now : Date.now());
  const acct = { ...base, pw, pwVersion: (Number.isInteger(base.pwVersion) ? base.pwVersion : 0) + 1 };
  await putAccount(store, email, acct);
  await store.put(phKey(await emailHash(email)), { at: Date.now() });
  const member = await memberOf(store, email);
  const session = await sessionFor({ env, host, now, email, acct, member, secret });   // member: a fresh session under the NEW pwVersion (the old ones are refused)
  logCount('zp-password', { set: 1 });
  if (a.allow) await store.put(usedKey(a.allow.jti), { at: Date.now() }, { ttlS: ZP_TOKEN.signinTtlSeconds + 60 });
  const sessions = [{ type: 'clear-allow' }];
  if (session && (session.type === 'member' || a.allow)) sessions.push(session);       // the accept path keeps its own acceptance cookie
  return res(200, { ok: true, next: ZP_MAIL.memberHomePath }, { sessions });
}

// the account's current pwVersion (0 when there is none): a member session issued OUTSIDE this flow (functions/api/zp-claim.js) carries it, or a durable store
// would refuse it right after the first password is created (checkAccess compares it with the account)
export async function pwvOf(env, email) {
  if (typeof email !== 'string' || !email) return 0;
  const acct = await getAccount(openStore(env), email);
  return acct && Number.isInteger(acct.pwVersion) ? acct.pwVersion : 0;
}
