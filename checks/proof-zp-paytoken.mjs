#!/usr/bin/env node
// proof-zp-paytoken (Blake t775u, preview only). Node, browser-free, no network, no real secret (a throwaway in-memory secret signs every
// token; Stripe is a fake fetch). The Email 2 pay buttons carry a SIGNED PAY TOKEN per plan (not the 24 h access token, not an unsigned link):
//   shared/zp-access-token.js signPayToken / verifyPayToken / payTokenLink; the ONE lifetime TTL.payLinkS (30 days) in shared/zp-pay-config.js;
//   functions/api/zp-pay.js GET /api/zp-pay?p=<pay token> -> 302 to the checkout of the TOKEN'S plan only; the by-invitation page otherwise.
// Rows: (b) sign / verify round trip, plan inside the signature; (c) 30-day exp, expiry, tamper, forged, secrets; (d) kind separation both ways
// and the gate (?t= and cookie, every gated path); (e) the endpoint (mock + stripe-with-fake-fetch): the plan of the session = the token's plan,
// swapped plan / bad token / POST / no secret -> no session; (f) a pay token cannot call POST /api/zp-checkout nor open notes (t787u: the welcome page is gone);
// (g) the payer's return pages (success with a session_id, mock checkout with a signed mock session) and their negatives; (h) the 30-day
// value occurs once; cancel_url returns the payer to the pay link; nothing is sent.
// Usage: node checks/proof-zp-paytoken.mjs [--root <dir>]   Exit 0 PASS, 1 FAIL.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const imp = async (p) => { try { return await import(pathToFileURL(path.join(ROOT, p)).href + '?t=' + Date.now() + Math.random()); } catch (e) { return { __err: e }; } };
const errMsg = (m) => (m && m.__err ? String(m.__err.message || m.__err).split('\n')[0] : '');

let fails = 0, count = 0;
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log('\nFAIL proof-zp-paytoken: crashed'); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const section = (s) => console.log('\n--- ' + s);
const safe = async (f, d = null) => { try { return await f(); } catch (e) { return d; } };

const SECRET = 'proof-throwaway-secret-0123456789abcdef-NOT-REAL';
const OTHER = 'a-different-throwaway-secret-0123456789abcdef-x';
const SHORT = 'too-short-secret';
const DEV = 'http://localhost:8788';
const PREVIEW = 'https://bz-zp-preview.pages.dev';
const PAGE_SENTINEL = 'STATIC-PAGE-SERVED-<<$100 a month; $500 lifetime; Join Monthly>>';

const TOK = await imp('shared/zp-access-token.js');
const CFG = await imp('shared/zp-pay-config.js');
const GATE = await imp('shared/zp-accept-gate.js');
const PAYFN = await imp('functions/api/zp-pay.js');
const CHECKOUT = await imp('functions/api/zp-checkout.js');
const MW_MEMBER = await imp('functions/zp-member/_middleware.js');
const MOCK = await imp('shared/zp-pay-provider-mock.js');
const MAIL = await imp('shared/zp-mail.js');

section('0. modules load');
for (const [n, m] of Object.entries({ 'shared/zp-access-token.js': TOK, 'shared/zp-pay-config.js': CFG, 'shared/zp-accept-gate.js': GATE, 'functions/api/zp-pay.js': PAYFN, 'functions/api/zp-checkout.js': CHECKOUT, 'shared/zp-pay-provider-mock.js': MOCK, 'shared/zp-mail.js': MAIL })) t(`${n} imports`, !m.__err, errMsg(m));
const API = typeof TOK.signPayToken === 'function' && typeof TOK.verifyPayToken === 'function' && typeof TOK.payTokenLink === 'function' && !!CFG.TTL && typeof CFG.TTL.payLinkS === 'number' && !!(CFG.PATHS && CFG.PATHS.payLink);
t('the pay-token API exists: signPayToken, verifyPayToken, payTokenLink, TTL.payLinkS, PATHS.payLink', API);
t('the pay endpoint exports onRequestGet and onRequest', typeof PAYFN.onRequestGet === 'function' && typeof PAYFN.onRequest === 'function');

const nowS = Math.floor(Date.now() / 1000);
const nowMs = nowS * 1000;
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const forge = (secret, payload) => { const part = b64u(JSON.stringify(payload)); return part + '.' + b64u(crypto.createHmac('sha256', secret).update(part).digest()); };
const payloadOf = (tok) => { try { return JSON.parse(unb64(tok.split('.')[0]).toString()); } catch (_) { return {}; } };
const sp = (plan, o = {}, secret = SECRET) => safe(() => TOK.signPayToken({ email: 'reader@example.com', name: 'Reader', plan, now: nowS, ...o }, secret), 'x.y');
const sa = (kind, o = {}, secret = SECRET) => safe(() => TOK.signAccessToken({ email: 'reader@example.com', name: 'Reader', kind, now: nowS, ...o }, secret), 'x.y');
const vp = (tok, secret = SECRET, now = nowS, plan) => safe(() => TOK.verifyPayToken(tok, secret, now, plan), { ok: false, reason: 'missing-api' });
const va = (tok, secret = SECRET, now = nowS) => safe(() => TOK.verifyAccessToken(tok, secret, now), { ok: false, reason: 'missing-api' });
const LIFE = CFG.TTL ? CFG.TTL.payLinkS : 0;

const payM = await sp('monthly');
const payL = await sp('lifetime');
const access = await sa('access');
const invite = await sa('invite');

// ---------------------------------------------------------------------------------------------------------------------
section('b. sign / verify round trip; the plan is inside the signature');
for (const [plan, tok] of [['monthly', payM], ['lifetime', payL]]) {
  const v = await vp(tok);
  // t925u (H1): the new token carries e = the normalised applicant email, and e must hash to h (retargeted from "no email in the token"; still strict: a token without e, or with a wrong e, fails this row)
  const eh = v.ok && v.payload && typeof v.payload.e === 'string' ? await safe(() => TOK.emailHash(v.payload.e), '') : '';
  t(`${plan}: signs, verifies, payload pl = ${plan}, k = pay, e = the applicant email (reader@example.com) and emailHash(e) === h`, v.ok === true && v.payload && v.payload.pl === plan && v.payload.k === 'pay' && v.payload.e === 'reader@example.com' && eh !== '' && eh === v.payload.h, JSON.stringify(v).slice(0, 160));
  {
    // old tokens (signed before t925u: no e) must still verify, and the verified payload must not invent an e
    const { e: _e, ...legacy } = payloadOf(tok);
    const lv = await vp(forge(SECRET, legacy));
    t(`${plan}: a legacy token WITHOUT e (signed before t925u) still verifies, payload has no e`, _e === 'reader@example.com' && lv.ok === true && lv.payload && lv.payload.pl === plan && !('e' in lv.payload), JSON.stringify(lv).slice(0, 120));
    t(`${plan}: a signed token whose e does NOT hash to h is refused; so are a non-normalised, an empty and a non-string e`, (await vp(forge(SECRET, { ...payloadOf(tok), e: 'someone-else@example.com' }))).ok === false && (await vp(forge(SECRET, { ...payloadOf(tok), e: 'Reader@Example.com' }))).ok === false && (await vp(forge(SECRET, { ...payloadOf(tok), e: '' }))).ok === false && (await vp(forge(SECRET, { ...payloadOf(tok), e: 7 }))).ok === false);
  }
  t(`${plan}: verifies with expectedPlan = ${plan}, refused with the other plan (reason plan)`, (await vp(tok, SECRET, nowS, plan)).ok === true && (await vp(tok, SECRET, nowS, plan === 'monthly' ? 'lifetime' : 'monthly')).ok === false);
}
{
  const [part, sig] = payM.split('.');
  const flipped = payloadOf(payM); flipped.pl = 'lifetime';
  const swapped = b64u(JSON.stringify(flipped)) + '.' + sig;
  t('flip pl in the payload, keep the signature -> signature failure', (await vp(swapped)).reason === 'signature', JSON.stringify(await vp(swapped)));
  const reMonthly = await sp('monthly'); const reLifetime = await sp('lifetime');
  t('re-sign with the other plan works only for that plan (lifetime token != monthly token, expectedPlan separates them)', reMonthly !== reLifetime && (await vp(reLifetime, SECRET, nowS, 'lifetime')).ok && !(await vp(reLifetime, SECRET, nowS, 'monthly')).ok);
  t('an unknown plan is refused at sign time (throws) and at verify time (a correctly signed token with pl "free" / missing)',
    (await safe(async () => { await TOK.signPayToken({ email: 'a@b.co', name: 'A', plan: 'free', now: nowS }, SECRET); return 'signed'; }, 'threw')) === 'threw'
    && (await vp(forge(SECRET, { ...payloadOf(payM), pl: 'free' }))).ok === false && (await vp(forge(SECRET, (({ pl, ...r }) => r)(payloadOf(payM))))).ok === false
    && (await vp(forge(SECRET, { ...payloadOf(payM), pl: '__proto__' }))).ok === false);
}

// ---------------------------------------------------------------------------------------------------------------------
section('c. exp = iat + TTL.payLinkS = 30 days; expiry, not-yet-valid, tamper, forged, secrets');
t('TTL.payLinkS is 30 days', LIFE === 30 * 86400 && LIFE === 2592000, String(LIFE));
t('exp = iat + TTL.payLinkS in the signed payload (both plans)', [payM, payL].every((k) => { const p = payloadOf(k); return p.exp - p.iat === LIFE && p.iat === nowS && p.v === 1; }));
t('the pay link outlives the 24 h access token (access 24 h, pay 30 days)', LIFE > (TOK.ZP_TOKEN ? TOK.ZP_TOKEN.ttlSeconds : 1e9) && payloadOf(access).exp - payloadOf(access).iat === 86400);
const pm = payloadOf(payM);
t('valid one second before exp', (await vp(payM, SECRET, pm.exp - 1)).ok === true);
t('expired at now = exp (refused, reason expired)', (await vp(payM, SECRET, pm.exp)).reason === 'expired');
t('expired at now = exp + 1', (await vp(payM, SECRET, pm.exp + 1)).reason === 'expired');
t('not-yet-valid (iat far in the future)', (await vp(await sp('monthly', { now: nowS + 3600 }), SECRET, nowS)).reason === 'not_yet_valid');
t('a payload whose exp - iat is not TTL.payLinkS is refused even when signed (e.g. 365 days)', (await vp(forge(SECRET, { ...pm, exp: pm.iat + 365 * 86400 }))).ok === false);
t('tampered payload (exp + 99999, old signature) -> signature failure', (await vp(b64u(JSON.stringify({ ...pm, exp: pm.exp + 99999 })) + '.' + payM.split('.')[1])).reason === 'signature');
t('forged with another secret -> signature failure', (await vp(await sp('monthly', {}, OTHER))).reason === 'signature');
t('verified with another secret -> signature failure', (await vp(payM, OTHER)).reason === 'signature');
t('short secret: verify -> reason secret; sign throws', (await vp(payM, SHORT)).reason === 'secret' && (await safe(async () => { await TOK.signPayToken({ email: 'a@b.co', plan: 'monthly', now: nowS }, SHORT); return 'signed'; }, 'threw')) === 'threw');
t('missing secret: verify -> reason secret', (await vp(payM, null)).reason === 'secret');
t('garbage / empty / non-string / oversize tokens refused', (await Promise.all(['', 'garbage', 'a.b', null, undefined, 42, 'x'.repeat(3000), payM + 'A', payM.slice(0, -2)].map((x) => vp(x)))).every((r) => r.ok === false));

// ---------------------------------------------------------------------------------------------------------------------
section('d. kind separation, both directions; the gate refuses a pay token everywhere');
t('access and invite tokens -> verifyPayToken refuses (reason kind)', (await vp(access)).reason === 'kind' && (await vp(invite)).reason === 'kind');
t('a pay token -> verifyAccessToken refuses (reason kind)', (await va(payM)).reason === 'kind' && (await va(payL)).reason === 'kind');
t("ZP_TOKEN.kinds does not contain 'pay' (the access gate can never accept it)", TOK.ZP_TOKEN && Array.isArray(TOK.ZP_TOKEN.kinds) && !TOK.ZP_TOKEN.kinds.includes('pay') && TOK.ZP_TOKEN.kinds.join() === 'access,invite');
t('verifyAccessToken still accepts access and invite tokens', (await va(access)).ok && (await va(invite)).ok);

const run = async (mw, urlPath, o = {}) => {
  const { cookie, method = 'GET', now = nowMs, base = PREVIEW } = o;
  const env = 'env' in o ? o.env : { ZP_TOKEN_SECRET: SECRET };
  let nextCalled = 0;
  const request = new Request(base + urlPath, { method, headers: cookie ? { cookie } : {} });
  const ctx = { request, env, params: {}, data: {}, waitUntil() { }, next: async () => { nextCalled++; return new Response(PAGE_SENTINEL, { status: 200 }); } };
  const real = Date.now; Date.now = () => now;
  try { const res = await mw.onRequest(ctx); return { status: res.status, text: await res.text(), nextCalled, h: res.headers }; }
  catch (e) { return { status: -2, text: '', nextCalled, h: new Headers(), err: String(e && e.message || e) }; }
  finally { Date.now = real; }
};
const mwFor = () => MW_MEMBER;   // t787u RE-TARGET: one middleware (the welcome one is deleted)
const isInvitation = (r) => r.status === 403 && /by invitation/i.test(r.text) && r.nextCalled === 0 && !r.text.includes(PAGE_SENTINEL) && /no-store/.test(r.h.get('cache-control') || '');
const GATED = ['/zp-member/mock-checkout/', '/zp-member/success/', '/zp-member/notes/'];
for (const [label, tok] of [['monthly', payM], ['lifetime', payL]]) {
  for (const p of GATED) {
    const a = await run(mwFor(p), p + '?t=' + tok);
    const b = await run(mwFor(p), p, { cookie: 'zp_accepted=' + tok });
    t(`${label} pay token as ?t= on ${p} -> by-invitation 403, no Set-Cookie, next not called`, API && isInvitation(a) && !a.h.get('set-cookie'), `status ${a.status}`);
    t(`${label} pay token as the zp_accepted cookie on ${p} -> by-invitation 403`, API && isInvitation(b), `status ${b.status}`);
  }
}
{
  const r = await run(MW_MEMBER, '/zp-member/notes/', { cookie: 'zp_accepted=' + access });
  t('control: the 24 h access token as a cookie still opens /zp-member/notes/', r.status === 200 && r.nextCalled === 1);
}

// ---------------------------------------------------------------------------------------------------------------------
section('e. GET /api/zp-pay?p=<pay token>');
const REAL_FETCH = globalThis.fetch;
const origGRV = crypto.webcrypto.getRandomValues.bind(crypto.webcrypto);
let randomCalls = 0;
// a session is created with random bytes (mock) or a Stripe POST (fake fetch): count both
globalThis.crypto.getRandomValues = (a) => { randomCalls++; return origGRV(a); };
let stripePosts = [];
let stripeGets = 0;
const fakeStripe = async (url, init = {}) => {
  const u = String(url);
  const mk = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.includes('/prices')) {
    stripeGets++;
    const key = new URL(u).searchParams.get('lookup_keys[]');
    const plan = Object.values(CFG.PLANS).find((p) => p.lookupKey === key);
    if (!plan) return mk({ data: [] });
    return mk({ data: [{ object: 'price', id: 'price_' + plan.id, livemode: false, active: true, lookup_key: plan.lookupKey, unit_amount: plan.amountCents, currency: plan.currency, type: plan.recurring ? 'recurring' : 'one_time', recurring: plan.recurring ? { interval: plan.recurring, interval_count: 1 } : null }] });
  }
  if (u.endsWith('/checkout/sessions')) {
    const form = new URLSearchParams(String(init.body));
    stripePosts.push(Object.fromEntries(form));
    return mk({ id: 'cs_test_abcdefgh12345678', url: 'https://checkout.stripe.com/c/pay/cs_test_abcdefgh12345678', livemode: false });
  }
  return mk({}, 404);
};
globalThis.fetch = fakeStripe;
const callPay = async (q, o = {}) => {
  const { method = 'GET', env = { ZP_TOKEN_SECRET: SECRET }, base = DEV, headers = {} } = o;
  const before = randomCalls, pBefore = stripePosts.length;
  const request = new Request(base + '/api/zp-pay' + q, { method, headers });
  const real = Date.now; Date.now = () => (o.now || nowMs);
  try {
    const fn = method === 'GET' ? PAYFN.onRequestGet : PAYFN.onRequest;
    const res = await fn({ request, env, params: {}, data: {}, waitUntil() { }, next: async () => new Response('next') });
    const text = await res.text();
    return { status: res.status, text, h: res.headers, sessions: (randomCalls - before > 0 ? 1 : 0) + (stripePosts.length - pBefore), loc: res.headers.get('location') || '' };
  } catch (e) { return { status: -2, text: '', h: new Headers(), sessions: -1, loc: '', err: String(e && e.message || e) }; }
  finally { Date.now = real; }
};
const mockPlan = (loc) => { const m = /session=(cs_mock_[A-Za-z0-9_-]+)\.[A-Za-z0-9_-]{43}/.exec(loc); if (!m) return null; try { return JSON.parse(unb64(m[1].slice('cs_mock_'.length)).toString()).p; } catch (_) { return null; } };
const noTokenEcho = (r, tok) => !r.text.includes(tok) && !r.loc.includes(tok) && ![...r.h.values()].some((v) => v.includes(tok.split('.')[0]));
const isInv = (r) => r.status === 403 && /by invitation/i.test(r.text) && /no-store/.test(r.h.get('cache-control') || '') && /noindex/.test(r.h.get('x-robots-tag') || '') && !/\$\s?\d|\bjoin\b|lifetime|monthly/i.test(r.text.replace(/<style[\s\S]*?<\/style>/gi, '')) && !r.loc && r.sessions === 0;
{
  const m = await callPay('?p=' + payM);
  t('valid MONTHLY token -> 302 to the mock checkout whose session is MONTHLY', m.status === 302 && m.loc.startsWith('/zp-member/mock-checkout/?session=cs_mock_') && mockPlan(m.loc) === 'monthly' && m.sessions === 1, `${m.status} ${m.loc.slice(0, 70)} plan ${mockPlan(m.loc)}`);
  const l = await callPay('?p=' + payL);
  t('valid LIFETIME token -> 302 to the mock checkout whose session is LIFETIME', l.status === 302 && mockPlan(l.loc) === 'lifetime' && l.sessions === 1, `plan ${mockPlan(l.loc)}`);
  // t776u MEASUREMENT CHANGE (Blake t776u; named, stricter-in-shape, not a loosening): the mock Location now carries the payer's OWN pay link
  // in ONE cancel param so mock Cancel returns to it (same-origin, no-store, no-referrer). Old bound: the token appeared NOWHERE (body, Location, any header).
  // New bound: the token appears ONLY as the value of that one param, which must equal exactly payTokenPath(token); with that one param removed from
  // Location, the old bound (no token, no token head, in body / Location / every header) must hold unchanged, and the param occurs exactly once.
  const stripCancel = (r) => { const q = r.loc.indexOf('&' + CFG.PAY_CANCEL_PARAM + '='); const h = new Headers(r.h); h.set('location', r.loc.slice(0, q < 0 ? undefined : q)); return { ...r, loc: r.loc.slice(0, q < 0 ? undefined : q), h }; };
  const cancelOnce = (r) => r.loc.split('&' + CFG.PAY_CANCEL_PARAM + '=').length === 2 && r.loc.endsWith('&' + CFG.PAY_CANCEL_PARAM + '=' + encodeURIComponent(CFG.PATHS.payLink + '?' + CFG.PAY_LINK_PARAM + '=' + payM));
  const hdrsNoTok = (r) => ![...r.h.entries()].filter(([k]) => k !== 'location').some(([, v]) => v.includes(payM.split('.')[0]));
  t('the redirect is no-store, Referrer-Policy no-referrer, noindex, and echoes no token except as the ONE cancel param (= the own pay link, exactly)', /no-store/.test(m.h.get('cache-control') || '') && m.h.get('referrer-policy') === 'no-referrer' && /noindex/.test(m.h.get('x-robots-tag') || '') && cancelOnce(m) && noTokenEcho(stripCancel(m), payM) && hdrsNoTok(m) && !m.text.includes(payM.split('.')[0]) && !m.h.get('set-cookie'));
  const same = await callPay('?p=' + payM + '&plan=monthly');
  t('the same plan repeated in the URL (&plan=monthly) is fine', same.status === 302 && mockPlan(same.loc) === 'monthly');
  const sw = await callPay('?p=' + payM + '&plan=lifetime');
  t('monthly token + &plan=lifetime -> by-invitation 403 and NO session created', isInv(sw), `${sw.status} sessions ${sw.sessions}`);
  const sw2 = await callPay('?plan=monthly&p=' + payL);
  t('lifetime token + plan=monthly (param first) -> by-invitation, no session', isInv(sw2));
  const sw3 = await callPay('?p=' + payM + '&Plan_Id=lifetime');
  t('another plan-like param name (Plan_Id=lifetime) that differs -> by-invitation, no session', isInv(sw3));
  const two = await callPay('?p=' + payM + '&p=' + payL);
  t('two p= params -> by-invitation, no session', isInv(two));
  const bad = [['expired', await sp('monthly', { now: nowS - LIFE - 5 })], ['forged (other secret)', await sp('monthly', {}, OTHER)], ['access token', access], ['invite token', invite], ['garbage', 'garbage'], ['empty', ''], ['tampered plan swap', (() => { const x = payloadOf(payM); x.pl = 'lifetime'; return b64u(JSON.stringify(x)) + '.' + payM.split('.')[1]; })()]];
  for (const [label, tok] of bad) {
    const r = await callPay('?p=' + encodeURIComponent(tok));
    t(`${label} token -> by-invitation 403, no session, no echo`, API && isInv(r) && (tok.length < 8 || noTokenEcho(r, tok)), `${r.status}`);
  }
  t('no p at all -> by-invitation 403, no session', API && isInv(await callPay('')));
  t('POST / PUT / DELETE / HEAD -> 405 with Allow: GET, no session', API && (await Promise.all(['POST', 'PUT', 'DELETE', 'HEAD'].map((x) => callPay('?p=' + payM, { method: x })))).every((r) => r.status === 405 && r.h.get('allow') === 'GET' && r.sessions === 0));
  t('no secret in the env -> by-invitation, no session (a valid-looking token too)', API && isInv(await callPay('?p=' + payM, { env: {} })) && isInv(await callPay('?p=' + payM, { env: { ZP_TOKEN_SECRET: SHORT } })));
  t('token signed with another secret than the env -> by-invitation', API && isInv(await callPay('?p=' + payM, { env: { ZP_TOKEN_SECRET: OTHER } })));
  t('a cross-site Origin header is refused (403), no session', API && (await (async () => { const r = await callPay('?p=' + payM, { headers: { Origin: 'https://evil.example' } }); return r.status === 403 && r.sessions === 0 && !r.loc; })()));
  t('PAY.enabled flag read: the handler answers 404 when PAY.enabled is false (source check: it tests PAY.enabled)', /PAY\.enabled/.test(rd('functions/api/zp-pay.js')));
  t('an invalid ZP_PAY_MODE -> 503, no session', API && (await (async () => { const r = await callPay('?p=' + payM, { env: { ZP_TOKEN_SECRET: SECRET, ZP_PAY_MODE: 'Stripe' } }); return r.status === 503 && r.sessions === 0 && !r.loc; })()));
  t('a request origin that is not allowed (https://evil.example host) -> no session', API && (await (async () => { const r = await callPay('?p=' + payM, { base: 'https://evil.example', env: { ZP_TOKEN_SECRET: SECRET } }); return r.status !== 302 && r.sessions === 0; })()));
}
{
  // stripe mode, fake fetch: the session the provider is asked for is for the TOKEN'S plan only; success_url / cancel_url
  const env = { ZP_TOKEN_SECRET: SECRET, ZP_PAY_MODE: 'stripe', STRIPE_SECRET_KEY: 'sk_test_' + 'a'.repeat(24) };
  for (const [plan, tok] of [['monthly', payM], ['lifetime', payL]]) {
    stripePosts = [];
    const r = await callPay('?p=' + tok, { env, base: PREVIEW });
    const f = stripePosts[0] || {};
    t(`stripe (fake fetch), ${plan} token -> 302 to https://checkout.stripe.com/..., exactly one session POST for the ${plan} price`, API && r.status === 302 && r.loc.startsWith('https://checkout.stripe.com/') && stripePosts.length === 1 && f['line_items[0][price]'] === 'price_' + plan && f.mode === CFG.PLANS[plan].mode && f['metadata[plan]'] === plan, `${r.status} ${stripePosts.length} ${f['line_items[0][price]']}`);
    t(`stripe, ${plan}: customer_email = the token's e (reader@example.com); success_url = /zp-member/success/?session_id=...`, f.customer_email === 'reader@example.com' && f.success_url === PREVIEW + '/zp-member/success/?session_id={CHECKOUT_SESSION_ID}', String(f.customer_email));
    {
      // legacy token (no e): still a working link and NO customer_email is sent (old behaviour kept for tokens already emailed)
      const { e: _e, ...legacy } = payloadOf(tok);
      stripePosts = [];
      const rl = await callPay('?p=' + forge(SECRET, legacy), { env, base: PREVIEW });
      const fl = stripePosts[0] || {};
      t(`stripe, ${plan}: a legacy token without e -> 302 to Stripe, one session, NO customer_email`, _e === 'reader@example.com' && API && rl.status === 302 && stripePosts.length === 1 && !('customer_email' in fl) && fl['metadata[plan]'] === plan, `${rl.status} ${stripePosts.length}`);
    }
    t(`stripe, ${plan}: cancel_url returns the payer to THEIR OWN pay link (same origin; cancel = retry, not a dead page)`, f.cancel_url === PREVIEW + '/api/zp-pay?p=' + tok, f.cancel_url);
  }
  stripePosts = [];
  // go-live production fix (operator-asked), rows ADDED: the pay link on https://zp.blakezuniga.com builds success/cancel on that origin
  {
    const ZPO = 'https://zp.blakezuniga.com';
    stripePosts = [];
    const r = await callPay('?p=' + payM, { env, base: ZPO });
    const f = stripePosts[0] || {};
    t('go-live: pay link on https://zp.blakezuniga.com (stripe, fake fetch) -> 302 to Stripe Checkout, one session POST', API && r.status === 302 && r.loc.startsWith('https://checkout.stripe.com/') && stripePosts.length === 1, `${r.status} ${stripePosts.length}`);
    t('go-live: its success_url and cancel_url are built on https://zp.blakezuniga.com (cancel = the payer\'s own pay link)', f.success_url === ZPO + '/zp-member/success/?session_id={CHECKOUT_SESSION_ID}' && f.cancel_url === ZPO + '/api/zp-pay?p=' + payM, `${f.success_url} ${f.cancel_url}`);
    const m = await callPay('?p=' + payM, { base: ZPO, env: { ZP_TOKEN_SECRET: SECRET, STRIPE_WEBHOOK_SECRET: 'proof-golive-webhook-placeholder-0123456789' } }); // non-dev host: mock mode needs env secrets
    t('go-live: mock mode pay link on https://zp.blakezuniga.com -> 302 to the mock checkout (monthly session)', m.status === 302 && m.loc.startsWith('/zp-member/mock-checkout/?session=cs_mock_') && mockPlan(m.loc) === 'monthly', `${m.status} ${m.loc.slice(0, 60)}`);
    for (const b of ['http://zp.blakezuniga.com', 'https://zp.blakezuniga.com:8443', 'https://zp.blakezuniga.com.evil.com', 'https://evilzp.blakezuniga.com', 'https://a.zp.blakezuniga.com']) {
      stripePosts = [];
      const x = await callPay('?p=' + payM, { env, base: b });
      t(`go-live: pay link on look-alike ${b} -> not 302, no session`, x.status !== 302 && x.sessions === 0 && !x.loc, `${x.status}`);
    }
  }
  stripePosts = [];
  const sw = await callPay('?p=' + payM + '&plan=lifetime', { env, base: PREVIEW });
  t('stripe: monthly token + plan=lifetime -> by-invitation, zero Stripe session POSTs', API && isInv(sw) && stripePosts.length === 0);
  const live = await callPay('?p=' + payM, { env: { ...env, STRIPE_SECRET_KEY: 'sk_live_' + 'a'.repeat(24) }, base: PREVIEW });
  t('stripe: a live key is refused (503) and no session is created', API && live.status === 503 && stripePosts.length === 0);
}
{
  // the checkout API's cancel_url for the normal (acceptance) flow is unchanged
  stripePosts = [];
  const env = { ZP_TOKEN_SECRET: SECRET, ZP_PAY_MODE: 'stripe', STRIPE_SECRET_KEY: 'sk_test_' + 'a'.repeat(24) };
  const res = await safe(() => CHECKOUT.onRequestPost({ request: new Request(PREVIEW + '/api/zp-checkout', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'zp_accepted=' + access }, body: JSON.stringify({ plan: 'monthly' }) }), env }), null);
  t('POST /api/zp-checkout with the acceptance cookie still works and keeps cancel_url = origin + PATHS.cancel (the notes page, t787u)', !!res && res.status === 200 && stripePosts[0] && stripePosts[0].cancel_url === PREVIEW + CFG.PATHS.cancel, stripePosts[0] && stripePosts[0].cancel_url);
}

// ---------------------------------------------------------------------------------------------------------------------
section('f. a pay token cannot call POST /api/zp-checkout, open notes (t787u: the welcome page is gone)');
{
  const post = async (cookie, urlQ = '', env = { ZP_TOKEN_SECRET: SECRET }) => {
    const request = new Request(DEV + '/api/zp-checkout' + urlQ, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ plan: 'monthly' }) });
    const before = randomCalls;
    const res = await safe(() => CHECKOUT.onRequestPost({ request, env }), null);
    return { status: res ? res.status : -1, made: randomCalls - before };
  };
  for (const [label, tok] of [['monthly', payM], ['lifetime', payL]]) {
    const a = await post('zp_accepted=' + tok);
    const b = await post('zp_access=' + tok + '; zp_accepted=' + tok);
    const c = await post(null, '?t=' + tok + '&p=' + tok);
    t(`${label} pay token as the zp_accepted cookie -> POST /api/zp-checkout 403, no session`, API && a.status === 403 && a.made === 0, `${a.status}`);
    t(`${label} pay token as zp_access + zp_accepted cookies / as ?t= and ?p= -> POST /api/zp-checkout 403, no session`, API && b.status === 403 && c.status === 403 && b.made === 0 && c.made === 0);
  }
  t('control: the 24 h access token as the cookie -> POST /api/zp-checkout 200', (await post('zp_accepted=' + access)).status === 200);
  for (const p of ['/zp-member/notes/', '/zp-member/notes/index.html']) {   // t787u RE-TARGET: welcome -> the notes page's index.html (same strictness: a pay token opens neither)
    const r1 = await run(mwFor(p), p + '?t=' + payM + '&p=' + payM);
    const r2 = await run(mwFor(p), p + '?p=' + payL, { cookie: 'zp_accepted=' + payL });
    t(`${p}: ?t= / ?p= / cookie holding a pay token -> by-invitation`, API && isInvitation(r1) && isInvitation(r2));
  }
  const r = await run(MW_MEMBER, '/zp-member/notes/?session_id=cs_test_abcdefgh12345678');
  t('a pay token never reaches /api/zp-access either (verifyAccessToken refuses it: 401 route)', API && !(await va(payM)).ok);
  void r;
}

// ---------------------------------------------------------------------------------------------------------------------
section('g. the payer comes back with no acceptance cookie: success / mock checkout / assets');
{
  const SID = 'cs_test_abcdefgh12345678';
  const ok = await run(MW_MEMBER, '/zp-member/success/?session_id=' + SID);
  t('success with a well-formed Stripe session_id and no cookie -> passes (static page served)', ok.status === 200 && ok.nextCalled === 1, `status ${ok.status}`);
  t('the passed response is no-store', /no-store/.test(ok.h.get('cache-control') || ''));
  const mockId = await safe(async () => (await MOCK.createCheckoutSession({}, { plan: 'monthly', origin: DEV })).id, 'cs_mock_x');
  const ok2 = await run(MW_MEMBER, '/zp-member/success/?session_id=' + encodeURIComponent(mockId));
  t('success with a well-formed mock session_id and no cookie -> passes', ok2.status === 200 && ok2.nextCalled === 1, `status ${ok2.status}`);
  for (const [label, q] of [['no session_id', ''], ['empty session_id', '?session_id='], ['malformed (too short)', '?session_id=cs_test_abc'], ['malformed (wrong prefix)', '?session_id=pi_test_abcdefgh12345678'], ['malformed (bad characters)', '?session_id=cs_test_abcdefgh1234%3Cscript%3E'], ['duplicate params, 2nd bad', '?session_id=' + SID + '&session_id=x'], ['the id in the wrong param (session=)', '?session=' + SID]]) {
    const r = await run(MW_MEMBER, '/zp-member/success/' + q);
    t(`success, ${label} -> by-invitation`, isInvitation(r), `status ${r.status}`);
  }
  // t911u RETARGET (live switch; was the row 'success, cs_live (live ids refused) -> by-invitation'): the live Stripe session id shape is now accepted (PAY.allowLive true), like cs_test_; a too-short one stays refused above
  const okLive = await run(MW_MEMBER, '/zp-member/success/?session_id=cs_live_abcdefgh12345678');
  t('success, well-formed cs_live session_id and no cookie -> passes (200, next called)', okLive.status === 200 && okLive.nextCalled === 1, `status ${okLive.status}`);
  const badLive = await run(MW_MEMBER, '/zp-member/success/?session_id=cs_live_abc');
  t('success, malformed (too short) cs_live session_id -> by-invitation', isInvitation(badLive), `status ${badLive.status}`);
  for (const p of ['/zp-member/notes/', '/zp-member/notes/index.html', '/zp-member/', '/zp-member/zp-member-other/']) {   // t787u RE-TARGET: welcome -> notes index.html
    const r = await run(mwFor(p), p + '?session_id=' + SID);
    t(`${p} with a well-formed session_id -> still by-invitation`, isInvitation(r), `status ${r.status}`);
  }
  const r3 = await run(MW_MEMBER, '/zp-member/mock-checkout/?session_id=' + SID);
  t('mock checkout with ?session_id= (the success rule) -> still by-invitation', isInvitation(r3));
  const r4 = await run(MW_MEMBER, '/zp-member/mock-checkout/?session=' + SID);
  t('mock checkout with a Stripe-shaped id -> by-invitation', isInvitation(r4));
  const r5 = await run(MW_MEMBER, '/zp-member/success/../notes/?session_id=' + SID);
  const r6 = await run(MW_MEMBER, '/zp-member/success/%2e%2e/notes/?session_id=' + SID);
  t('path tricks (../notes/, %2e%2e) with a session_id -> not served', r5.nextCalled === 0 && r6.nextCalled === 0 || (r5.status !== 200 && r6.status !== 200), `${r5.status} ${r6.status}`);
  const r7 = await run(MW_MEMBER, '/ZP-MEMBER/Notes/?session_id=' + SID);
  t('notes in upper case with a session_id -> by-invitation', isInvitation(r7));
  const r8 = await run(MW_MEMBER, '/zp-member/success/?session_id=' + SID, { method: 'POST' });
  t('POST on the success path with a session_id -> by-invitation (read-only methods only)', isInvitation(r8));

  // the mock checkout page: passes only with a SIGNED mock session created by checkout (itself behind acceptance or a pay token)
  const mc = await run(MW_MEMBER, '/zp-member/mock-checkout/?session=' + encodeURIComponent(mockId) + '&plan=monthly', { base: DEV });
  t('mock checkout with a real signed mock session (dev host) -> passes', mc.status === 200 && mc.nextCalled === 1, `status ${mc.status}`);
  const fakeShape = 'cs_mock_' + b64u(JSON.stringify({ p: 'monthly', n: 'a'.repeat(24), iat: nowS, paid: 0 })) + '.' + 'A'.repeat(43);
  const forgedSig = await run(MW_MEMBER, '/zp-member/mock-checkout/?session=' + fakeShape, { base: DEV });
  t('mock checkout with a well-formed but FORGED mock session (bad signature) -> by-invitation', isInvitation(forgedSig));
  const noSess = await run(MW_MEMBER, '/zp-member/mock-checkout/?plan=monthly', { base: DEV });
  t('mock checkout with no session -> by-invitation', isInvitation(noSess));
  const stripeMode = await run(MW_MEMBER, '/zp-member/mock-checkout/?session=' + encodeURIComponent(mockId), { base: DEV, env: { ZP_TOKEN_SECRET: SECRET, ZP_PAY_MODE: 'stripe', STRIPE_SECRET_KEY: 'sk_test_' + 'a'.repeat(24) } });
  t('mock checkout in stripe mode (no mock sessions exist) -> by-invitation', isInvitation(stripeMode));
  const old = await safe(async () => { const real = Date.now; Date.now = () => nowMs - 2 * 86400 * 1000; try { return (await MOCK.createCheckoutSession({}, { plan: 'monthly', origin: DEV })).id; } finally { Date.now = real; } }, null);
  const oldR = await run(MW_MEMBER, '/zp-member/mock-checkout/?session=' + encodeURIComponent(old), { base: DEV });
  t('mock checkout with a signed but 2-day-old mock session (past the claim window) -> by-invitation', isInvitation(oldR));
  const hostile = await run(MW_MEMBER, '/zp-member/mock-checkout/?session=' + encodeURIComponent(mockId), { base: PREVIEW });
  t('mock session signed for the dev host, presented on a non-dev host (no STRIPE_WEBHOOK_SECRET) -> by-invitation (fail closed)', isInvitation(hostile));
  // the two assets the return pages need (no ?session possible on a script / stylesheet request)
  for (const a of ['/zp-member/zp-member.js', '/zp-member/zp-member.css']) {
    const r = await run(MW_MEMBER, a);
    t(`${a} (the return pages' own asset; no price literal in it) passes the gate with no cookie`, r.status === 200 && r.nextCalled === 1, `status ${r.status}`);
  }
  const jsSrc = rd('zp-member/zp-member.js') + rd('zp-member/zp-member.css');
  t('those two assets hold no price literal and no Join label (prices come from shared/zp-pay-config.js at run time)', jsSrc.length > 0 && !/\$\s?\d|\b(10000|50000)\b|Join (Monthly|Lifetime)/i.test(jsSrc));
  for (const a of ['/zp-member/other.js', '/zp-member/zp-member.js.map', '/zp-member/notes/zp-member.js', '/zp-member/mock-checkout/index.html', '/zp-member/notes/index.html']) {
    const r = await run(MW_MEMBER, a);
    t(`${a} (not on the asset list) -> by-invitation`, isInvitation(r), `status ${r.status}`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
section('h. one value one file; nothing is sent; no new globals; the email link builder');
{
  const walk = (dir) => { const out = []; for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { if (['node_modules', '.git', 'checks', 'logs'].includes(e.name)) continue; const p = path.join(dir, e.name); if (e.isDirectory()) out.push(...walk(p)); else if (/\.(js|mjs|html)$/.test(e.name)) out.push(p); } return out; };
  const files = ['shared', 'functions', 'emails', 'zp-member', 'zuniga-philosophy', 'tools'].filter((d) => fs.existsSync(path.join(ROOT, d))).flatMap(walk);
  const hits = files.map((f) => [f, (rd(f).match(/30\s*\*\s*86400\b|\b2592000\b|\b30\s*\*\s*24\s*\*\s*3600\b/g) || []).length]).filter(([, n]) => n > 0);
  t('the 30-day value (30 * 86400 / 2592000 / 30 * 24 * 3600) occurs exactly once in code: shared/zp-pay-config.js', hits.length === 1 && hits[0][0] === 'shared/zp-pay-config.js' && hits[0][1] === 1, JSON.stringify(hits));
  t('shared/zp-access-token.js reads TTL.payLinkS (no second lifetime)', /TTL\.payLinkS/.test(rd('shared/zp-access-token.js')) && /payLinkS\s*:\s*30\s*\*\s*86400/.test(rd('shared/zp-pay-config.js')));
  t('ZP_TOKEN.kinds is unchanged (no pay kind added to the access list)', /kinds:\s*Object\.freeze\(\['access',\s*'invite'\]\)/.test(rd('shared/zp-access-token.js')));
  t('shared/zp-mail.js ZP_MAIL.sending is true (t640u shipped state)', !MAIL.__err && MAIL.ZP_MAIL.sending === true);
  const link = await safe(() => TOK.payTokenLink(payM), '');
  t('payTokenLink(token) = ZP_MAIL.linkOrigin + PATHS.payLink + "?" + param + "=" + token', link === MAIL.ZP_MAIL.linkOrigin + CFG.PATHS.payLink + '?' + (CFG.PAY_LINK_PARAM || 'p') + '=' + payM && link.startsWith('https://') && CFG.PATHS.payLink === '/api/zp-pay', link.slice(0, 80));
  t('payTokenLink throws on a bad shape (fail closed)', API && ['', 'x', 'a.b', null, 'https://evil/' + payM].every((x) => { try { TOK.payTokenLink(x); return false; } catch (_) { return true; } }));
  const src = rd('functions/api/zp-pay.js');
  t('functions/api/zp-pay.js: thin, uses providerFor / errorResponse / modeInvalid / originAllowed / resolveMode (no copied logic), no console, no token logging', /providerFor/.test(src) && /errorResponse/.test(src) && /modeInvalid/.test(src) && /originAllowed/.test(src) && /verifyPayToken/.test(src) && /invitationResponse/.test(src) && !/console\./.test(src) && !/createCheckoutSession\s*=|function createCheckoutSession/.test(src));
  const all = files.filter((f) => !f.startsWith('tools/')).map((f) => [f, rd(f)]);
  t('no new window.__* global in the files this job added or touched', !/window\.__/.test(src + rd('shared/zp-access-token.js') + rd('shared/zp-accept-gate.js') + rd('shared/zp-pay-config.js')));
  t('"zp-pay" endpoint path literal is typed once in code (shared/zp-pay-config.js PATHS.payLink)', all.filter(([f, s]) => /['"`]\/api\/zp-pay['"`?]/.test(s) && !/\.md$/.test(f)).map(([f]) => f).join() === 'shared/zp-pay-config.js', all.filter(([f, s]) => /\/api\/zp-pay\b(?!-)/.test(s)).map(([f]) => f).join());
}

// ---------------------------------------------------------------------------------------------------------------------
section('i. t776u: mock-mode Cancel returns the payer to their own pay link (no dead end); open-redirect safe');
{
  const PARAM = CFG.PAY_CANCEL_PARAM;
  const okPath = CFG.PATHS.payLink + '?' + (CFG.PAY_LINK_PARAM || 'p') + '=' + payM;
  t('shared/zp-pay-config.js owns PAY_CANCEL_PARAM (a non-empty name), cancelPathOk and safeCancelPath', typeof PARAM === 'string' && PARAM.length > 0 && typeof CFG.cancelPathOk === 'function' && typeof CFG.safeCancelPath === 'function');
  const withC = await safe(() => MOCK.createCheckoutSession({}, { plan: 'monthly', origin: DEV, cancelPath: okPath }), null);
  const u = withC ? new URL(withC.url, DEV) : null;
  t('(a) mock createCheckoutSession with a valid cancelPath: url = the old session+plan query PLUS one encoded cancel param (value = the pay link, round-trips)', !!u && u.pathname === CFG.PATHS.mockCheckout && u.searchParams.get('session') === withC.id && u.searchParams.get('plan') === 'monthly' && u.searchParams.get(PARAM) === okPath && [...u.searchParams.keys()].length === 3 && withC.url === CFG.PATHS.mockCheckout + '?session=' + withC.id + '&plan=monthly&' + PARAM + '=' + encodeURIComponent(okPath), withC && withC.url.slice(0, 120));
  const none = await safe(() => MOCK.createCheckoutSession({}, { plan: 'lifetime', origin: DEV }), null);
  t('(b) without cancelPath the url is exactly the old shape (PATHS.mockCheckout + ?session= + id + &plan= + plan), no cancel param', !!none && none.url === CFG.PATHS.mockCheckout + '?session=' + none.id + '&plan=lifetime' && !none.url.includes(String(PARAM)) && !/cancel/.test(none.url));
  for (const bad of ['https://evil.example/', '//evil.example/api/zp-pay?p=x', '/zp-member/notes/?checkout=cancelled', 'javascript:alert(1)', '/api/zp-pay?p=a&plan=lifetime', '/api/zp-pay?p=a?plan=lifetime', '', 42]) {
    const r = await safe(() => MOCK.createCheckoutSession({}, { plan: 'monthly', origin: DEV, cancelPath: bad }).then(() => 'ok'), 'threw');
    t(`(c) mock createCheckoutSession throws on an invalid cancelPath ${JSON.stringify(bad)}`, r === 'threw');
  }
  const S = CFG.safeCancelPath, FALL = CFG.PATHS.cancel;
  t('(d) helper: a valid pay path is returned as-is', typeof S === 'function' && S(okPath) === okPath);
  for (const bad of [null, undefined, '', 'x', 'https://evil.example/', '//evil.example/', '//evil.example/api/zp-pay?p=' + payM, 'https://evil.example/api/zp-pay?p=' + payM, '/zuniga-philosophy/', CFG.PATHS.cancel, CFG.PATHS.notes, 'javascript:alert(1)', '/api/zp-pay', '/api/zp-pay?p=', okPath + '&plan=lifetime', okPath + '?plan=lifetime', '/api/zp-pay?p=' + payM + '/../x', '\\\\evil.example', okPath + '\n', 'a'.repeat(5000), 7, {}]) {
    t(`(d) helper: ${JSON.stringify(bad) === undefined ? 'undefined' : JSON.stringify(bad).slice(0, 60)} -> PATHS.cancel`, typeof S === 'function' && S(bad) === FALL);
  }
  t('(d) the validator has ONE copy: the Stripe and mock providers import cancelPathOk from the config, neither defines it', /cancelPathOk/.test(rd('shared/zp-pay-provider-stripe.js')) && /cancelPathOk/.test(rd('shared/zp-pay-provider-mock.js')) && !/(const|function)\s+cancelPathOk\b/.test(rd('shared/zp-pay-provider-stripe.js')) && !/(const|function)\s+cancelPathOk\b/.test(rd('shared/zp-pay-provider-mock.js')));
  const mem = rd('zp-member/zp-member.js');
  t('zp-member.js Cancel uses the helper (safeCancelPath of the PAY_CANCEL_PARAM value), no raw location.assign of the param, no window global', /safeCancelPath\s*\(/.test(mem) && /PAY_CANCEL_PARAM/.test(mem) && !/location\.assign\(\s*params\.get/.test(mem) && !/window\.__/.test(mem));
  // (e) the Stripe cancel_url cases are asserted in section e above (unchanged). End to end in mock mode:
  const r = await safe(() => PAYFN.onRequestGet({ request: new Request(DEV + '/api/zp-pay?p=' + payM), env: { ZP_TOKEN_SECRET: SECRET } }), null);
  const loc = r && r.headers.get('location');
  const lu = loc ? new URL(loc, DEV) : null;
  t('(e) mock /api/zp-pay?p=<token> -> 302 to the mock checkout whose cancel param is that same pay link', !!r && r.status === 302 && !!lu && lu.pathname === CFG.PATHS.mockCheckout && lu.searchParams.get(PARAM) === okPath && S(lu.searchParams.get(PARAM)) === okPath, loc && loc.slice(0, 80));
  const post = await safe(() => CHECKOUT.onRequestPost({ request: new Request(DEV + '/api/zp-checkout', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'zp_accepted=' + access }, body: JSON.stringify({ plan: 'monthly' }) }), env: { ZP_TOKEN_SECRET: SECRET } }), null);
  const pj = post ? await safe(() => post.json(), {}) : {};
  t('(e) mock POST /api/zp-checkout (acceptance cookie) still returns a url with NO cancel param (Cancel -> PATHS.cancel)', !!post && post.status === 200 && typeof pj.url === 'string' && !pj.url.includes(String(PARAM)) && pj.url.startsWith(CFG.PATHS.mockCheckout + '?session='), pj.url && pj.url.slice(0, 60));
}

globalThis.fetch = REAL_FETCH;
console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-paytoken: ${count - fails}/${count}`);
process.exit(fails ? 1 : 0);
