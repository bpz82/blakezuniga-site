#!/usr/bin/env node
// proof-zp-live-pay-t911u (Blake 8:57 PM ET Dec 8 2026, "Yes, start the live switch"; NOT t640u). THE GOAL as behaviour: with a LIVE Stripe
// key (STRIPE_SECRET_KEY = sk_live_...) and ZP_PAY_MODE=stripe, POST /api/zp-checkout on https://zp.blakezuniga.com answers 200 with a
// https://checkout.stripe.com/ url for monthly and lifetime, using the Price id the live Price lookup (by lookup key) returned; and the
// mode is consistent and fail closed: the key's mode (sk_/rk_ live_ or test_) is the expected livemode of every Price, Checkout Session,
// retrieved session and webhook event. Browser-free Node; REAL handlers (functions/api/zp-checkout.js, zp-webhook.js, zp-claim.js) with
// real Request objects; a FAKE fetch (in-process, records every call, never connects); fake keys built at run time (no key-like literal).
// Usage: node checks/proof-zp-live-pay-t911u.mjs [root]  (root = a tree to measure; default the repo root). Exit 0 = all pass.
// FAIL-BEFORE / PASS-AFTER (recorded Dec 8 2026): against the 6862fde tree (the test-only build; run as
//   `node checks/proof-zp-live-pay-t911u.mjs <a clean 6862fde worktree>`) 23 pass, 12 fail (exit 1: live key refused 503, live
//   session ids / events refused, no-key webhook 400 not 503); against the t911u change 35/35 pass (exit 0).
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(HERE, '..'));
let fails = 0, passes = 0;
const ok = (name, cond, extra = '') => { if (cond) passes++; else fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return !!cond; };
const imp = async (rel) => { try { return await import(pathToFileURL(path.join(root, rel)).href); } catch (e) { return { __err: e }; } };

net.Socket.prototype.connect = function () { throw new Error('proof-zp-live-pay-t911u: network blocked'); };
const spyCalls = [];
const spyFetch = async (input) => { spyCalls.push(String(input && input.url ? input.url : input)); throw new Error('fetch blocked'); };
globalThis.fetch = spyFetch;

class FakeKV {
  constructor() { this.map = new Map(); }
  async get(k) { return this.map.has(k) ? this.map.get(k) : null; }
  async put(k, v) { this.map.set(k, String(v)); }
}
const hmacHex = (secret, msg) => crypto.createHmac('sha256', secret).update(msg).digest('hex');
const stripeSig = (secret, ts, raw) => `t=${ts},v1=${hmacHex(secret, `${ts}.${raw}`)}`;

// fake keys, built at run time
const X = 'x'.repeat(24);
const LIVE_KEY = 'sk_' + 'live_' + X;
const LIVE_RKEY = 'rk_' + 'live_' + X;
const TEST_KEY = 'sk_' + 'test_' + X;
const WHSEC = 'proof-only-fake-live-webhook-secret-0000';
const TOKEN_SECRET = 'proof-only-fake-token-secret-0123456789abcdef';
const ZPO = 'https://zp.blakezuniga.com';
const nowS = Math.floor(Date.now() / 1000);

const C = await imp('shared/zp-pay-config.js');
const PS = await imp('shared/zp-pay-provider-stripe.js');
const AT = await imp('shared/zp-access-token.js');
const H = {};
for (const n of ['zp-checkout', 'zp-webhook', 'zp-claim']) H[n] = await imp(`functions/api/${n}.js`);

const ctx = (request, env) => ({ request, env, params: {}, data: {}, waitUntil() {}, next: async () => new Response('next', { status: 599 }), functionPath: new URL(request.url).pathname });
async function call(mod, method, url, env, { headers = {}, body } = {}) {
  const fn = mod && mod['onRequest' + method[0] + method.slice(1).toLowerCase()];
  if (typeof fn !== 'function') return { status: -1, text: '', json: null };
  if (mod === H['zp-checkout']) { // checkout needs the acceptance cookie (the pay logic never reads it)
    const tok = await AT.signAccessToken({ email: 'reader@example.com', kind: 'access', now: nowS }, env.ZP_TOKEN_SECRET);
    headers = { ...headers, cookie: 'zp_accepted=' + tok };
  }
  try {
    const res = await fn(ctx(new Request(url, { method, headers, body }), env));
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (_) { }
    return { status: res.status, text, json };
  } catch (e) { return { status: -2, text: '', json: null, err: String(e && e.message || e) }; }
}

// the fake Stripe: live and test objects are told apart ONLY by their livemode flag and id prefix
const priceFor = (plan, live, o = {}) => (plan === 'monthly'
  ? { id: live ? 'price_liveMonthly01' : 'price_testMonthly01', object: 'price', active: true, livemode: live, currency: 'usd', unit_amount: 10000, type: 'recurring', recurring: { interval: 'month', interval_count: 1 }, lookup_key: 'zp_monthly', ...o }
  : { id: live ? 'price_liveLifetime01' : 'price_testLifetime01', object: 'price', active: true, livemode: live, currency: 'usd', unit_amount: 50000, type: 'one_time', recurring: null, lookup_key: 'zp_lifetime', ...o });
function fakeStripe({ priceLive, sessionLive, sessionRetrieve }) {
  const calls = [];
  const f = async (input, init = {}) => {
    const url = String(input && input.url ? input.url : input);
    const method = (init.method || 'GET').toUpperCase();
    const body = init.body == null ? '' : String(init.body);
    calls.push({ url, method, auth: new Headers(init.headers || {}).get('authorization'), form: new URLSearchParams(body) });
    let out;
    if (method === 'GET' && /\/v1\/prices/.test(url)) {
      const k = new URL(url).searchParams.getAll('lookup_keys[]')[0];
      const plan = k === 'zp_monthly' ? 'monthly' : k === 'zp_lifetime' ? 'lifetime' : null;
      out = { object: 'list', data: plan ? [priceFor(plan, priceLive)] : [] };
    } else if (method === 'POST') {
      const id = (sessionLive ? 'cs_live_' : 'cs_test_') + 'proofFake0001';
      out = { id, object: 'checkout.session', livemode: sessionLive, url: 'https://checkout.stripe.com/c/pay/' + id };
    } else {
      const live = sessionRetrieve;
      out = { id: (live ? 'cs_live_' : 'cs_test_') + 'proofFake0001', object: 'checkout.session', livemode: live, payment_status: 'paid', status: 'complete', mode: 'subscription', metadata: { plan: 'monthly' }, customer: 'cus_proofLive', customer_details: { email: 'reader@example.com' }, amount_total: 10000, currency: 'usd', client_reference_id: 'zp_' + 'ef'.repeat(12), created: nowS };
    }
    return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  f.calls = calls;
  return f;
}
const mkEnv = (key, extra = {}) => ({ ZP_PAY_MODE: 'stripe', STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: WHSEC, ZP_TOKEN_SECRET: TOKEN_SECRET, ZP_MEMBERS: new FakeKV(), ...extra });
async function checkout(plan, key, fk) {
  if (PS && PS._resetPriceCacheForTests) PS._resetPriceCacheForTests();
  globalThis.fetch = fk;
  const r = await call(H['zp-checkout'], 'POST', ZPO + '/api/zp-checkout', mkEnv(key), { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan }) });
  globalThis.fetch = spyFetch;
  return { r, posts: fk.calls.filter((c) => c.method === 'POST') };
}

console.log('== 0. modules load; the switch');
for (const [n, m] of Object.entries({ config: C, provider: PS, accessToken: AT, ...Object.fromEntries(Object.entries(H).map(([k, v]) => ['handler ' + k, v])) })) ok(`${n} imports`, !m.__err, m.__err ? String(m.__err.message).slice(0, 120) : '');
ok("PAY.allowLive === true and PAY.mode stays 'mock' (the default; ZP_PAY_MODE=stripe in the Pages env turns Stripe on)", !C.__err && C.PAY.allowLive === true && C.PAY.mode === 'mock' && C.PAY.enabled === true);

console.log('== 1. GOAL: live key + stripe mode, checkout on the zp origin');
for (const plan of ['monthly', 'lifetime']) {
  const fk = fakeStripe({ priceLive: true, sessionLive: true });
  const { r, posts } = await checkout(plan, LIVE_KEY, fk);
  const wantId = priceFor(plan, true).id;
  ok(`(1 ${plan}) live key: POST /api/zp-checkout on ${ZPO} -> 200 with a https://checkout.stripe.com/ url`, r.status === 200 && r.json && typeof r.json.url === 'string' && r.json.url.startsWith('https://checkout.stripe.com/'), `status ${r.status} ${r.text.slice(0, 100)}${r.err || ''}`);
  ok(`(1 ${plan}) the session request used the price id the live lookup returned (${wantId}), mode ${plan === 'monthly' ? 'subscription' : 'payment'}, live key as bearer, success_url on the zp origin`, posts.length === 1 && posts[0].form.get('line_items[0][price]') === wantId && posts[0].form.get('mode') === (plan === 'monthly' ? 'subscription' : 'payment') && posts[0].auth === 'Bearer ' + LIVE_KEY && (posts[0].form.get('success_url') || '').startsWith(ZPO + '/zp-member/success/'), posts[0] ? posts[0].form.get('line_items[0][price]') : 'no session request');
}
{
  const fk = fakeStripe({ priceLive: true, sessionLive: true });
  const { r } = await checkout('monthly', LIVE_RKEY, fk);
  ok('(1) a restricted live key (rk_live_) is accepted the same way -> 200', r.status === 200 && r.json && /^https:\/\/checkout\.stripe\.com\//.test(r.json.url || ''), `status ${r.status}`);
}

console.log('== 2. fail closed: key mode vs Price / Session mode');
for (const plan of ['monthly', 'lifetime']) {
  const fk = fakeStripe({ priceLive: false, sessionLive: true });
  const { r, posts } = await checkout(plan, LIVE_KEY, fk);
  ok(`(2 ${plan}) live key + a TEST (livemode false) price -> 503, no session created`, r.status === 503 && posts.length === 0 && !(r.json && r.json.url), `status ${r.status} posts ${posts.length}`);
}
for (const plan of ['monthly', 'lifetime']) {
  const fk = fakeStripe({ priceLive: true, sessionLive: false });
  const { r, posts } = await checkout(plan, TEST_KEY, fk);
  ok(`(2 ${plan}) test key + a LIVE (livemode true) price -> 503, no session created`, r.status === 503 && posts.length === 0 && !(r.json && r.json.url), `status ${r.status} posts ${posts.length}`);
}
{
  const fk = fakeStripe({ priceLive: true, sessionLive: false });
  const { r } = await checkout('monthly', LIVE_KEY, fk);
  ok('(2) live key + live price but the Checkout Session answers livemode false -> refused (no url handed out)', r.status >= 400 && !(r.json && r.json.url), `status ${r.status}`);
}
{
  const fk = fakeStripe({ priceLive: false, sessionLive: true });
  const { r } = await checkout('monthly', TEST_KEY, fk);
  ok('(2) test key + test price but the Checkout Session answers livemode true -> refused (no url handed out)', r.status >= 400 && !(r.json && r.json.url), `status ${r.status}`);
}

console.log('== 3. test key still works end to end');
for (const plan of ['monthly', 'lifetime']) {
  const fk = fakeStripe({ priceLive: false, sessionLive: false });
  const { r, posts } = await checkout(plan, TEST_KEY, fk);
  ok(`(3 ${plan}) test key + test price + cs_test_ session -> 200 https://checkout.stripe.com/ url, the test price id used`, r.status === 200 && /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_/.test((r.json && r.json.url) || '') && posts.length === 1 && posts[0].form.get('line_items[0][price]') === priceFor(plan, false).id, `status ${r.status}`);
}
{
  const fk = fakeStripe({ priceLive: true, sessionLive: true });
  const { r } = await checkout('monthly', 'pk_' + 'live_' + X, fk);
  ok('(3) a key of no accepted kind (pk_live_) -> 503, nothing sent to Stripe', r.status === 503 && fk.calls.length === 0, `status ${r.status} calls ${fk.calls.length}`);
}

console.log('== 4. retrieved session (the claim path): livemode must equal the key mode');
{
  const rs = async (key, sessLive, id) => { const fk = fakeStripe({ priceLive: true, sessionLive: true, sessionRetrieve: sessLive }); return PS.__err ? { __err: PS.__err } : PS.retrieveSession(mkEnv(key), id, { fetch: fk }).catch((e) => ({ __err: e })); };
  const a = await rs(LIVE_KEY, true, 'cs_live_proofFake0001');
  ok('(4) live key + cs_live_ session livemode true -> accepted (paid, livemode true)', !a.__err && a.paid === true && a.livemode === true, a.__err ? String(a.__err.message) : '');
  const b = await rs(LIVE_KEY, false, 'cs_test_proofFake0001');
  ok('(4) live key + a session answered livemode false -> refused 403', !!b.__err && b.__err.status === 403, b.__err ? String(b.__err.status) : 'accepted');
  const c = await rs(TEST_KEY, true, 'cs_live_proofFake0001');
  ok('(4) test key + a session answered livemode true -> refused 403', !!c.__err && c.__err.status === 403, c.__err ? String(c.__err.status) : 'accepted');
  const d = await rs(TEST_KEY, false, 'cs_test_proofFake0001');
  ok('(4) test key + cs_test_ session livemode false -> accepted', !d.__err && d.paid === true && d.livemode === false, d.__err ? String(d.__err.message) : '');
}

console.log('== 5. webhook: the event livemode must equal the env key mode');
const evtBody = (id, live) => JSON.stringify({ id, object: 'event', type: 'checkout.session.completed', created: nowS, livemode: live, api_version: '2024-06-20', data: { object: { id: (live ? 'cs_live_' : 'cs_test_') + id, object: 'checkout.session', customer: 'cus_' + id, customer_details: { email: 'reader@example.com' }, payment_status: 'paid', status: 'complete', mode: 'subscription', metadata: { plan: 'monthly' }, amount_total: 10000, currency: 'usd', client_reference_id: 'zp_' + 'ef'.repeat(12), created: nowS, livemode: live } } });
async function hook(env, raw) {
  return call(H['zp-webhook'], 'POST', ZPO + '/api/zp-webhook', env, { headers: { 'content-type': 'application/json', 'stripe-signature': stripeSig(WHSEC, Math.floor(Date.now() / 1000), raw) }, body: raw });
}
{
  const env = mkEnv(LIVE_KEY), raw = evtBody('evt_liveOk1', true);
  const r = await hook(env, raw);
  ok('(5) live key + a correctly signed livemode:true event -> 200 and the membership is recorded (cus: and evt: keys)', r.status === 200 && !!(await env.ZP_MEMBERS.get('cus:cus_evt_liveOk1')) && !!(await env.ZP_MEMBERS.get('evt:evt_liveOk1')), `status ${r.status}`);
}
{
  const env = mkEnv(LIVE_KEY), raw = evtBody('evt_liveBad1', false);
  const r = await hook(env, raw);
  ok('(5) live key + a correctly signed livemode:false event -> 400, NOTHING recorded', r.status === 400 && env.ZP_MEMBERS.map.size === 0, `status ${r.status} size ${env.ZP_MEMBERS.map.size}`);
}
{
  const env = mkEnv(TEST_KEY), raw = evtBody('evt_testBad1', true);
  const r = await hook(env, raw);
  ok('(5) test key + a correctly signed livemode:true event -> 400, NOTHING recorded', r.status === 400 && env.ZP_MEMBERS.map.size === 0, `status ${r.status} size ${env.ZP_MEMBERS.map.size}`);
}
{
  const env = mkEnv(TEST_KEY), raw = evtBody('evt_testOk1', false);
  const r = await hook(env, raw);
  ok('(5) test key + a correctly signed livemode:false event -> 200 recorded', r.status === 200 && !!(await env.ZP_MEMBERS.get('cus:cus_evt_testOk1')), `status ${r.status}`);
}
{
  const env = mkEnv(undefined); delete env.STRIPE_SECRET_KEY; const raw = evtBody('evt_nokey1', true);
  const r = await hook(env, raw);
  ok('(5) stripe mode with NO STRIPE_SECRET_KEY: the mode is unknown -> fail closed 503, NOTHING recorded (livemode true or false)', r.status === 503 && env.ZP_MEMBERS.map.size === 0 && (await hook(env, evtBody('evt_nokey2', false))).status === 503 && env.ZP_MEMBERS.map.size === 0, `status ${r.status}`);
}
{
  const env = mkEnv(LIVE_KEY), raw = evtBody('evt_liveSig1', true);
  const r = await call(H['zp-webhook'], 'POST', ZPO + '/api/zp-webhook', env, { headers: { 'content-type': 'application/json', 'stripe-signature': stripeSig('wrong-secret-xyz', nowS, raw) }, body: raw });
  ok('(5) live key + a livemode:true event signed with the WRONG secret -> 400, NOTHING recorded (the signature still comes first)', r.status === 400 && env.ZP_MEMBERS.map.size === 0, `status ${r.status}`);
}
{
  const raw = evtBody('evt_mockLive1', true);
  const r = await call(H['zp-webhook'], 'POST', 'http://localhost:8788/api/zp-webhook', { ZP_MEMBERS: new FakeKV() }, { headers: { 'content-type': 'application/json', 'stripe-signature': stripeSig('x', nowS, raw) }, body: raw });
  const direct = PS.__err ? { __err: PS.__err } : await PS.verifyStripeSignature(raw, stripeSig(WHSEC, nowS, raw), WHSEC, Date.now()).catch((e) => ({ __err: e }));
  ok('(5) mock path unchanged: verifyStripeSignature with its default still refuses a livemode:true event (400), whatever PAY.allowLive says', !!direct.__err && direct.__err.status === 400 && r.status >= 400, direct.__err ? String(direct.__err.status) : 'accepted');
}

console.log('== 6. no secrets, no network');
ok('no call went to a real host outside the fake (spy fetch never reached)', spyCalls.length === 0, spyCalls.join(','));
const src = ['shared/zp-pay-config.js', 'shared/zp-pay-provider-stripe.js', 'checks/proof-zp-live-pay-t911u.mjs'].map((f) => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return ''; } }).join('\n');
ok('no sk_/rk_/whsec_ secret-shaped literal (key prefix + 16 or more key characters) in the two changed files or this check', !/\b(sk|rk)_(live|test)_[A-Za-z0-9]{16,}/.test(src) && !/whsec_[A-Za-z0-9]{16,}/.test(src));
ok("the key-prefix patterns are typed once in shared/zp-pay-provider-stripe.js (keyMode); no other shared or functions file has them", (() => { const hits = []; for (const d of ['functions', 'shared']) { const walk = (dir) => { for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) { const p = dir + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(js|mjs)$/.test(e.name) && /\(sk\|rk\)_/.test(fs.readFileSync(path.join(root, p), 'utf8'))) hits.push(p); } }; walk(d); } return hits.join() === 'shared/zp-pay-provider-stripe.js'; })());

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
