#!/usr/bin/env node
// proof-zp-payfix-t925u (Blake Dec 8 2026 ~10:33 PM ET, "If it's red, find out why, tell me and then send + to fix it"; NOT t640u).
// THE GOALS as behaviour, with REAL handlers (functions/api/zp-pay.js, zp-checkout.js, zp-claim.js, zp-webhook.js, zp-signin.js), real Request
// objects, a fake KV, and a FAKE Stripe fetch that never connects (fake keys built at run time; no key-like literal):
//   H1  a payer whose Checkout email differs from the applicant email can still sign in with the APPLICANT email and is a member; the pay link
//       hands the applicant email to Stripe (customer_email + metadata[applicant_email]); an OLD pay token (no email field) still works as today.
//   H2  the success page's claim logic (shared/zp-claim-flow.js, and the page itself run against a small DOM stub): keeps session_id, retries on
//       402 / 502 / 503 / network, the right state per status, strips session_id ONLY on success.
//   H3  a second /api/zp-pay or /api/zp-checkout for an ACTIVE member creates NO Checkout Session (monthly->monthly and monthly->lifetime).
//   M1  the claim alone (no webhook) is enough for sign-in with the email (one shared writer; never revives a canceled record; never touches pw).
// Usage: node checks/proof-zp-payfix-t925u.mjs [root]  (root = a tree to measure; default the repo root). Exit 0 = all pass.
// FAIL-BEFORE / PASS-AFTER (recorded Dec 8 2026): against a clean f888d50 tree (`node checks/proof-zp-payfix-t925u.mjs <git archive of f888d50>`) 24 pass, 29 fail
//   (exit 1: no customer_email / applicant metadata, applicant sign-in 403 'access ended', a second Session created for an active member, no second-customer
//   warning, the claim writes nothing, no claim-flow module / retry / states); against the t925u tree 53/53 pass (exit 0).
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(HERE, '..'));
let fails = 0, passes = 0;
const ok = (name, cond, extra = '') => { if (cond) passes++; else fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return !!cond; };
const imp = async (rel, q = '') => { try { return await import(pathToFileURL(path.join(root, rel)).href + q); } catch (e) { return { __err: e }; } };

net.Socket.prototype.connect = function () { throw new Error('proof-zp-payfix-t925u: network blocked'); };
const realSetTimeout = globalThis.setTimeout;
globalThis.fetch = async () => { throw new Error('fetch blocked'); };

class FakeKV {
  constructor() { this.map = new Map(); }
  async get(k) { return this.map.has(k) ? this.map.get(k) : null; }
  async put(k, v) { this.map.set(k, String(v)); }
}
const hmacHex = (secret, msg) => crypto.createHmac('sha256', secret).update(msg).digest('hex');
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const stripeSig = (secret, ts, raw) => `t=${ts},v1=${hmacHex(secret, `${ts}.${raw}`)}`;

const TEST_KEY = 'sk_' + 'test_' + 'x'.repeat(24);
const WHSEC = 'proof-only-fake-payfix-webhook-secret-0000';
const TOKEN_SECRET = 'proof-only-fake-token-secret-0123456789abcdef';
const ZPO = 'https://zp.blakezuniga.com';
const PW = 'correct horse battery staple 77';
const nowS = Math.floor(Date.now() / 1000);

const C = await imp('shared/zp-pay-config.js');
const PS = await imp('shared/zp-pay-provider-stripe.js');
const AT = await imp('shared/zp-access-token.js');
const MS = await imp('shared/zp-member-store.js');
const PWD = await imp('shared/zp-password.js');
const H = {};
for (const n of ['zp-pay', 'zp-checkout', 'zp-claim', 'zp-webhook', 'zp-signin']) H[n] = await imp(`functions/api/${n}.js`);

const ctx = (request, env) => ({ request, env, params: {}, data: {}, waitUntil() {}, next: async () => new Response('next', { status: 599 }), functionPath: new URL(request.url).pathname });
async function call(mod, method, url, env, { headers = {}, body } = {}) {
  const fn = mod && mod['onRequest' + method[0] + method.slice(1).toLowerCase()];
  if (typeof fn !== 'function') return { status: -1, text: '', json: null, headers: new Headers() };
  if (mod === H['zp-checkout']) { // checkout needs the acceptance cookie (the pay logic never reads it)
    const tok = await AT.signAccessToken({ email: 'reader@example.com', kind: 'access', now: nowS }, TOKEN_SECRET);
    headers = { ...headers, cookie: 'zp_accepted=' + tok };
  }
  try {
    const res = await fn(ctx(new Request(url, { method, headers, body, redirect: 'manual' }), env));
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (_) { }
    return { status: res.status, text, json, headers: res.headers };
  } catch (e) { return { status: -2, text: '', json: null, headers: new Headers(), err: String(e && e.message || e) }; }
}

// ---- the fake Stripe: records every call; the retrieved session is configurable per test
function fakeStripe(session = {}) {
  const calls = [];
  const f = async (input, init = {}) => {
    const url = String(input && input.url ? input.url : input);
    const method = (init.method || 'GET').toUpperCase();
    const body = init.body == null ? '' : String(init.body);
    calls.push({ url, method, form: new URLSearchParams(body) });
    let out;
    if (method === 'GET' && /\/v1\/prices/.test(url)) {
      const k = new URL(url).searchParams.getAll('lookup_keys[]')[0];
      out = { object: 'list', data: [k === 'zp_monthly'
        ? { id: 'price_testMonthly01', object: 'price', active: true, livemode: false, currency: 'usd', unit_amount: 10000, type: 'recurring', recurring: { interval: 'month', interval_count: 1 }, lookup_key: 'zp_monthly' }
        : { id: 'price_testLifetime01', object: 'price', active: true, livemode: false, currency: 'usd', unit_amount: 50000, type: 'one_time', recurring: null, lookup_key: 'zp_lifetime' }] };
    } else if (method === 'POST') {
      out = { id: 'cs_test_proofFake0001', object: 'checkout.session', livemode: false, url: 'https://checkout.stripe.com/c/pay/cs_test_proofFake0001' };
    } else {
      out = { id: 'cs_test_proofFake0001', object: 'checkout.session', livemode: false, payment_status: 'paid', status: 'complete', mode: 'subscription', metadata: { plan: 'monthly' }, customer: 'cus_proofM1', customer_details: { email: 'm1@example.com' }, amount_total: 10000, currency: 'usd', client_reference_id: 'zp_' + 'ef'.repeat(12), created: nowS, ...session };
    }
    return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  f.calls = calls;
  f.sessionPosts = () => calls.filter((c) => c.method === 'POST' && /\/checkout\/sessions$/.test(c.url));
  return f;
}
const mkEnv = () => ({ ZP_PAY_MODE: 'stripe', STRIPE_SECRET_KEY: TEST_KEY, STRIPE_WEBHOOK_SECRET: WHSEC, ZP_TOKEN_SECRET: TOKEN_SECRET, ZP_MEMBERS: new FakeKV() });
const withFetch = async (fk, fn) => { if (PS && PS._resetPriceCacheForTests) PS._resetPriceCacheForTests(); globalThis.fetch = fk; try { return await fn(); } finally { globalThis.fetch = async () => { throw new Error('fetch blocked'); }; } };

// ---- helpers: the applicant account (approved, with a password), tokens, webhook delivery, sign-in
async function approvedAccount(env, email) {
  const store = MS.openStore(env);
  await MS.putAccount(store, email, { approvedAt: nowS - 7 * 86400, approvedKind: 'access', name: 'Ann', pw: await PWD.hashPassword(PW), pwVersion: 1 });   // approved a week ago: the 24 h window is OVER
}
const payTokenFor = (email, plan) => AT.signPayToken({ email, name: 'Ann', plan, now: nowS }, TOKEN_SECRET);
// an OLD pay token: exactly what signPayToken produced before t925u (no email field), signed with the same scheme
async function oldPayToken(email, plan) {
  const eh = await AT.emailHash(email);
  const part = b64u(Buffer.from(JSON.stringify({ v: 1, k: 'pay', h: eh, n: 'Ann', pl: plan, iat: nowS, exp: nowS + C.TTL.payLinkS })));
  return part + '.' + b64u(crypto.createHmac('sha256', TOKEN_SECRET).update(part).digest());
}
const payGet = (env, token) => call(H['zp-pay'], 'GET', ZPO + '/api/zp-pay?p=' + token, env);
let evtN = 0;
function completedEvent({ customer, email, metadata, plan = 'monthly' }) {
  const id = 'evt_payfix' + (++evtN);
  const amount = plan === 'monthly' ? 10000 : 50000;
  return JSON.stringify({ id, object: 'event', type: 'checkout.session.completed', created: nowS, livemode: false, api_version: '2024-06-20', data: { object: { id: 'cs_test_' + id, object: 'checkout.session', customer, customer_details: { email }, payment_status: 'paid', status: 'complete', mode: plan === 'monthly' ? 'subscription' : 'payment', metadata: { plan, ...metadata }, amount_total: amount, currency: 'usd', client_reference_id: 'zp_' + 'ef'.repeat(12), created: nowS, livemode: false } } });
}
const hook = (env, raw) => call(H['zp-webhook'], 'POST', ZPO + '/api/zp-webhook', env, { headers: { 'content-type': 'application/json', 'stripe-signature': stripeSig(WHSEC, Math.floor(Date.now() / 1000), raw) }, body: raw });
const signin = (env, email, password = PW) => call(H['zp-signin'], 'POST', ZPO + '/api/zp-signin', env, { headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.' + (1 + (evtN % 200)) }, body: JSON.stringify({ email, password }) });
// the metadata Stripe would copy onto the Session = the form fields metadata[...] the pay link sent
const metaOf = (form) => { const m = {}; for (const [k, v] of form) { const x = /^metadata\[(.+)\]$/.exec(k); if (x) m[x[1]] = v; } return m; };

console.log('== 0. modules load');
for (const [n, m] of Object.entries({ config: C, provider: PS, accessToken: AT, memberStore: MS, password: PWD, ...Object.fromEntries(Object.entries(H).map(([k, v]) => ['handler ' + k, v])) })) ok(`${n} imports`, !m.__err, m.__err ? String(m.__err.message).slice(0, 120) : '');

console.log('== H1. applicant email vs Checkout email');
{
  const env = mkEnv();
  const applicant = 'applicant@example.com', payer = 'apple.private@icloud.example';
  await approvedAccount(env, applicant);
  const fk = fakeStripe();
  const tok = await payTokenFor(applicant, 'monthly');
  const r = await withFetch(fk, () => payGet(env, tok));
  const posts = fk.sessionPosts();
  ok('(H1) the pay link answers 302 to the Stripe Checkout url', r.status === 302 && /^https:\/\/checkout\.stripe\.com\//.test(r.headers.get('location') || ''), `status ${r.status}`);
  ok('(H1) the Checkout Session is created with customer_email = the applicant email (Checkout shows it, locked)', posts.length === 1 && posts[0].form.get('customer_email') === applicant, posts[0] ? 'customer_email=' + posts[0].form.get('customer_email') : 'no session');
  ok('(H1) the Session carries metadata[applicant_email] = the applicant email', posts.length === 1 && posts[0].form.get('metadata[applicant_email]') === applicant, posts[0] ? String(posts[0].form.get('metadata[applicant_email]')) : 'no session');
  // the payer ends up with a DIFFERENT Checkout email anyway (e.g. an old unlocked Session): the webhook must still tie it to the applicant
  const meta = posts.length ? metaOf(posts[0].form) : { plan: 'monthly' };
  const w = await hook(env, completedEvent({ customer: 'cus_h1', email: payer, metadata: meta }));
  ok('(H1) the signed webhook is accepted', w.status === 200, `status ${w.status}`);
  const s1 = await signin(env, applicant);
  ok('(H1) GOAL: signing in with the APPLICANT email + the approval password makes the payer a member (200 + member cookie), not "24-hour access ended"', s1.status === 200 && s1.json && s1.json.ok === true && /zp_access=/.test(s1.headers.get('set-cookie') || ''), `status ${s1.status} ${s1.text.slice(0, 80)}`);
  const m2 = await MS.memberOf(MS.openStore(env), payer);
  ok('(H1) the Checkout email is linked to the same paid customer too', m2.active === true && m2.customerId === 'cus_h1', JSON.stringify(m2));
  const acct = await MS.getAccount(MS.openStore(env), applicant);
  ok('(H1) acct:<applicant> has customerId + plan and keeps its password', !!acct && acct.customerId === 'cus_h1' && acct.plan === 'monthly' && !!acct.pw && acct.pwVersion === 1, JSON.stringify({ c: acct && acct.customerId, p: acct && acct.plan, pw: !!(acct && acct.pw) }));
  const m = PS.__err ? null : PS.eventToMembership(JSON.parse(completedEvent({ customer: 'cus_h1b', email: payer, metadata: { applicant_email: applicant } })));
  ok('(H1) the payment names BOTH emails (the trial reminder is cancelled for each: the webhook walks emailsOf)', !!m && !MS.__err && typeof MS.emailsOf === 'function' && JSON.stringify(MS.emailsOf(m)) === JSON.stringify([payer, applicant]), MS.emailsOf ? JSON.stringify(MS.emailsOf(m || {})) : 'no emailsOf');
}
{
  // an OLD pay token (no email field) works exactly as today: 302 to Checkout, no email sent, no applicant metadata
  const env = mkEnv();
  const fk = fakeStripe();
  const tok = await oldPayToken('old@example.com', 'lifetime');
  const r = await withFetch(fk, () => payGet(env, tok));
  const posts = fk.sessionPosts();
  ok('(H1) an OLD pay token (signed before this change, no email field) still verifies and answers 302 to Checkout', r.status === 302 && /^https:\/\/checkout\.stripe\.com\//.test(r.headers.get('location') || ''), `status ${r.status}`);
  ok('(H1) an old token sends no customer_email and no applicant metadata, plan and cancel_url as before', posts.length === 1 && !posts[0].form.has('customer_email') && !posts[0].form.has('metadata[applicant_email]') && posts[0].form.get('metadata[plan]') === 'lifetime' && /\/api\/zp-pay\?p=/.test(posts[0].form.get('cancel_url') || ''), posts[0] ? [...posts[0].form.keys()].join(',') : 'no session');
}

console.log('== H3. no second Checkout Session for an active member');
{
  const env = mkEnv();
  const email = 'member@example.com';
  await approvedAccount(env, email);
  // first purchase (monthly): the ordinary flow
  const fk0 = fakeStripe();
  const t1 = await payTokenFor(email, 'monthly');
  const r1 = await withFetch(fk0, () => payGet(env, t1));
  const meta = fk0.sessionPosts().length ? metaOf(fk0.sessionPosts()[0].form) : { plan: 'monthly' };
  await hook(env, completedEvent({ customer: 'cus_h3', email, metadata: meta }));
  ok('(H3) control: the first pay link created exactly one Session and the person is now an active member', r1.status === 302 && fk0.sessionPosts().length === 1 && (await MS.memberOf(MS.openStore(env), email)).active === true, `status ${r1.status} posts ${fk0.sessionPosts().length}`);
  // monthly -> monthly
  const fk1 = fakeStripe();
  const a = await withFetch(fk1, () => payGet(env, t1));
  ok('(H3) monthly -> monthly: the same pay link again creates NO Checkout Session (no POST /checkout/sessions) and gives no redirect', fk1.sessionPosts().length === 0 && a.status !== 302 && !a.headers.get('location'), `status ${a.status} posts ${fk1.sessionPosts().length}`);
  ok('(H3) ... and the answer says the person is already a member and offers the sign-in form', /already a member/i.test(a.text) && /zp-signin-slot/.test(a.text), 'status ' + a.status);
  // monthly -> lifetime
  const fk2 = fakeStripe();
  const t2 = await payTokenFor(email, 'lifetime');
  const b = await withFetch(fk2, () => payGet(env, t2));
  ok('(H3) monthly -> lifetime: a Lifetime pay link for an active monthly member creates NO Session either, same already-member answer', fk2.sessionPosts().length === 0 && b.status !== 302 && /already a member/i.test(b.text), `status ${b.status} posts ${fk2.sessionPosts().length}`);
  // /api/zp-checkout with the member's email, both plans
  for (const plan of ['monthly', 'lifetime']) {
    const fk = fakeStripe();
    const c = await withFetch(fk, () => call(H['zp-checkout'], 'POST', ZPO + '/api/zp-checkout', env, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan, email }) }));
    ok(`(H3) POST /api/zp-checkout {plan:${plan}, email of an active member} creates NO Session and answers 409 already-member with a sign-in path`, fk.sessionPosts().length === 0 && c.status === 409 && c.json && c.json.error === 'already-member' && typeof c.json.signIn === 'string' && !c.json.url, `status ${c.status} posts ${fk.sessionPosts().length}`);
  }
  // controls: someone who is NOT a member still gets a session from both routes
  const fk3 = fakeStripe();
  const t3 = await payTokenFor('newperson@example.com', 'monthly');
  const d = await withFetch(fk3, () => payGet(env, t3));
  const fk4 = fakeStripe();
  const e = await withFetch(fk4, () => call(H['zp-checkout'], 'POST', ZPO + '/api/zp-checkout', env, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'monthly', email: 'newperson@example.com' }) }));
  ok('(H3) control: a non-member still gets a Session from /api/zp-pay and from /api/zp-checkout (200 with the Stripe url)', d.status === 302 && fk3.sessionPosts().length === 1 && e.status === 200 && fk4.sessionPosts().length === 1, `pay ${d.status} checkout ${e.status}`);
  // a canceled member is NOT blocked (they may pay again)
  await MS.openStore(env).put('cus:cus_h3', { plan: 'monthly', status: 'canceled' });
  const fk5 = fakeStripe();
  const f = await withFetch(fk5, () => payGet(env, t1));
  ok('(H3) control: once the membership is canceled the pay link works again (a Session is created)', f.status === 302 && fk5.sessionPosts().length === 1, `status ${f.status}`);
}
{
  // webhook: a second ACTIVE customer for the same email logs a COUNT-ONLY warning (no address)
  const env = mkEnv();
  const email = 'second@example.com';
  await hook(env, completedEvent({ customer: 'cus_first', email, metadata: {} }));
  const warns = [];
  const ow = console.warn; console.warn = (...a) => { warns.push(a.join(' ')); };
  const w = await hook(env, completedEvent({ customer: 'cus_second', email, metadata: {} }));
  console.warn = ow;
  ok('(H3) a second active customer for the same email: the webhook still answers 200 and logs ONE warning with a count and NO email address', w.status === 200 && warns.length === 1 && /"secondActiveCustomer":1/.test(warns[0]) && !/@|example\.com/.test(warns[0]), `status ${w.status} warns ${JSON.stringify(warns)}`);
}

console.log('== M1. the claim alone records the payment (no webhook)');
{
  const env = mkEnv();
  const applicant = 'm1applicant@example.com';
  await approvedAccount(env, applicant);
  const before = await MS.getAccount(MS.openStore(env), applicant);
  const fk = fakeStripe({ metadata: { plan: 'monthly', applicant_email: applicant }, customer_details: { email: 'm1@example.com' } });
  const claim = () => withFetch(fk, () => call(H['zp-claim'], 'GET', ZPO + '/api/zp-claim?session_id=cs_test_proofFake0001', env));
  const c = await claim();
  ok('(M1) the claim answers 200 member:true', c.status === 200 && c.json && c.json.member === true, `status ${c.status}`);
  const s1 = await signin(env, 'm1@example.com');   // the Checkout email has no password: a 401 either way; the applicant sign-in is the goal
  const s2 = await signin(env, applicant);
  ok('(M1) GOAL: with NO webhook, signing in with the applicant email + approval password makes them a member (200 + member cookie)', s2.status === 200 && s2.json && s2.json.ok === true && /zp_access=/.test(s2.headers.get('set-cookie') || ''), `status ${s2.status} ${s2.text.slice(0, 80)}`);
  const store = MS.openStore(env);
  const cus = await store.get('cus:cus_proofM1'), cs = await store.get('cs:cs_test_proofFake0001');
  ok('(M1) the claim wrote cus:<customer> and cs:<session> (active, plan monthly, sessionId, mode) like the webhook', !!cus && cus.status === 'active' && cus.plan === 'monthly' && cus.sessionId === 'cs_test_proofFake0001' && cus.mode === 'stripe' && !!cs && cs.status === 'active', JSON.stringify(cus));
  const em1 = await store.get('em:m1@example.com'), em2 = await store.get('em:' + applicant);
  ok('(M1) em:<Checkout email> and em:<applicant email> both point to the customer', !!em1 && em1.customerId === 'cus_proofM1' && !!em2 && em2.customerId === 'cus_proofM1', JSON.stringify({ em1, em2 }));
  const after = await MS.getAccount(store, applicant);
  ok('(M1) the claim never touched the password (pw + pwVersion unchanged)', !!before && !!after && JSON.stringify(after.pw) === JSON.stringify(before.pw) && after.pwVersion === before.pwVersion, '');
  const snapshot = [...env.ZP_MEMBERS.map.entries()].filter(([k]) => /^(cus|cs|em):/.test(k)).map(([k, v]) => k + '=' + v).sort().join('|');
  await claim();
  const snapshot2 = [...env.ZP_MEMBERS.map.entries()].filter(([k]) => /^(cus|cs|em):/.test(k)).map(([k, v]) => k + '=' + v).sort().join('|');
  ok('(M1) a second claim (and a webhook after it) is idempotent: same records', snapshot === snapshot2 && snapshot.length > 0, '');
  const w = await hook(env, completedEvent({ customer: 'cus_proofM1', email: 'm1@example.com', metadata: { applicant_email: applicant } }));
  const cusW = await store.get('cus:cus_proofM1');
  ok('(M1) the webhook arriving after the claim still applies (200, record stays active)', w.status === 200 && cusW && cusW.status === 'active', `status ${w.status}`);
}
{
  // never revive: a canceled record newer than the session is not turned back to active by a late claim
  const env = mkEnv();
  const store = MS.openStore(env);
  await store.put('cus:cus_proofM1', { plan: 'monthly', email: 'm1@example.com', status: 'canceled', lastEventCreated: nowS + 5 });
  const fk = fakeStripe({ metadata: { plan: 'monthly' } });
  const c = await withFetch(fk, () => call(H['zp-claim'], 'GET', ZPO + '/api/zp-claim?session_id=cs_test_proofFake0001', env));
  const rec = await store.get('cus:cus_proofM1');
  ok('(M1) a claim never revives a canceled / newer record (cus: stays canceled)', !!rec && rec.status === 'canceled', `claim ${c.status} status ${rec && rec.status}`);
}

{
  // a late claim of an OLDER session never repoints em: at a canceled customer (customer A canceled, customer B active, the person reopens A's success url)
  const env = mkEnv();
  const store = MS.openStore(env);
  await store.put('cus:cus_proofM1', { plan: 'monthly', email: 'again@example.com', status: 'canceled', lastEventCreated: nowS + 5 });
  await store.put('cus:cus_B', { plan: 'monthly', email: 'again@example.com', status: 'active', lastEventCreated: nowS + 10 });
  await store.put('em:again@example.com', { customerId: 'cus_B' });
  const fk = fakeStripe({ metadata: { plan: 'monthly', applicant_email: 'again@example.com' }, customer_details: { email: 'again@example.com' } });
  await withFetch(fk, () => call(H['zp-claim'], 'GET', ZPO + '/api/zp-claim?session_id=cs_test_proofFake0001', env));
  const mo = await MS.memberOf(store, 'again@example.com');
  ok('(M1) a late claim of an older (canceled) customer\'s session leaves em: on the active customer: the member stays active', mo.active === true && mo.customerId === 'cus_B', JSON.stringify(mo));
}

console.log('== H2. the success page: retry, state per status, session_id kept until success');
const CF = await imp('shared/zp-claim-flow.js');
ok('shared/zp-claim-flow.js (the pure claim logic) exists and loads', !CF.__err, CF.__err ? String(CF.__err.message).slice(0, 100) : '');
const seq = (...steps) => { const calls = []; let i = 0; const f = async (u) => { calls.push(String(u)); const s = steps[Math.min(i++, steps.length - 1)]; if (s === 'net') throw new TypeError('network'); const body = s === 200 ? { member: true, plan: 'monthly' } : { error: 'x' }; return new Response(JSON.stringify(body), { status: s, headers: { 'content-type': 'application/json' } }); }; f.calls = calls; return f; };
const sleeps = () => { const w = []; const f = async (ms) => { w.push(ms); }; f.w = w; return f; };
const run = async (...steps) => { const f = seq(...steps), sl = sleeps(); const r = CF.claimWithRetry ? await CF.claimWithRetry({ id: 'cs_test_abc12345', fetchImpl: f, sleep: sl }) : { state: 'missing' }; return { r, f, sl }; };
{
  const a = await run(402, 402, 200);
  ok('(H2) 402, 402, then 200 member -> retried, ends "in" (3 calls, all with the same session_id)', a.r.state === 'in' && a.f.calls.length === 3 && a.f.calls.every((u) => u.includes('session_id=cs_test_abc12345')), `${a.r.state} ${a.f.calls.length}`);
  const b = await run(502, 503, 200);
  ok('(H2) 502, 503, then 200 -> retried, ends "in"', b.r.state === 'in' && b.f.calls.length === 3, `${b.r.state} ${b.f.calls.length}`);
  const c = await run('net', 'net', 200);
  ok('(H2) network errors are retried, then 200 -> "in"', c.r.state === 'in' && c.f.calls.length === 3, `${c.r.state} ${c.f.calls.length}`);
  const d = await run(502);
  ok('(H2) a claim that keeps failing 502 stops after 5 tries over ~30 s and is "confirming" (payment received, Retry), not "cannot"', d.r.state === 'confirming' && d.f.calls.length === 5 && d.sl.w.length === 4 && d.sl.w.reduce((x, y) => x + y, 0) >= 25000 && d.sl.w.reduce((x, y) => x + y, 0) <= 35000, `${d.r.state} calls ${d.f.calls.length} wait ${d.sl.w.reduce((x, y) => x + y, 0)}`);
  const e = await run(402);
  ok('(H2) 402 forever -> "confirming" after the bounded retries', e.r.state === 'confirming' && e.f.calls.length === 5, `${e.r.state} ${e.f.calls.length}`);
  const g = await run('net');
  ok('(H2) network error forever -> "confirming"', g.r.state === 'confirming' && g.f.calls.length === 5, `${g.r.state} ${g.f.calls.length}`);
  for (const st of [400, 403, 410]) {
    const x = await run(st, 200);
    ok(`(H2) ${st} -> "cannot" at once: not retried (1 call, no wait)`, x.r.state === 'cannot' && x.f.calls.length === 1 && x.sl.w.length === 0, `${x.r.state} ${x.f.calls.length}`);
  }
  const copy = CF.CLAIM_FLOW && CF.CLAIM_FLOW.copy;
  ok('(H2) the two failure states carry distinct copy, and both say not to pay again', !!copy && copy.confirming !== copy.cannotMore && /don.t pay again/i.test(copy.confirming) && /don.t pay again/i.test(copy.cannotMore) && !!copy.retry, copy ? '' : 'no copy');
}
// the page itself (zp-member/zp-member.js, data-page=success) against a DOM stub: session_id kept on failure, stripped only on success
async function page({ steps, search = '?session_id=cs_test_abc12345&x=1', clickRetry = false }) {
  const els = {};
  const el = (id, hidden = true, text = '') => (els[id] = { id, hidden, textContent: text, disabled: false, listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } });
  el('zpm-in'); el('zpm-plan'); el('zpm-failed'); el('zpm-failed-text', false, 'This payment could not be confirmed.'); el('zpm-failed-more'); el('zpm-retry');
  const replaced = [];
  const f = seq(...steps);
  const g = globalThis;
  const saved = { document: g.document, location: g.location, history: g.history, setTimeout: g.setTimeout, fetch: g.fetch };
  g.document = { body: { dataset: { page: 'success' } }, getElementById: (id) => els[id] || null, head: { appendChild() {} }, documentElement: { style: {} }, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }), querySelector: () => null, fonts: undefined };
  g.location = { search, href: 'https://zp.blakezuniga.com/zp-member/success/' + search, pathname: '/zp-member/success/', assign() {} };
  g.history = { state: null, replaceState: (_s, _t, u) => { replaced.push(u); } };
  g.setTimeout = (fn) => { fn(); return 0; };
  g.fetch = f;
  try {
    const mod = await imp('zp-member/zp-member.js', '?pg=' + Math.random());
    await new Promise((r) => realSetTimeout(r, 30));
    if (clickRetry && els['zpm-retry'].listeners.click) { await els['zpm-retry'].listeners.click(); await new Promise((r) => realSetTimeout(r, 30)); }
    return { els, replaced, calls: f.calls.length, mod, f };
  } finally { Object.assign(g, { document: saved.document, location: saved.location, history: saved.history, setTimeout: saved.setTimeout, fetch: saved.fetch }); if (saved.document === undefined) delete g.document; if (saved.location === undefined) delete g.location; if (saved.history === undefined) delete g.history; }
}
{
  const okp = await page({ steps: [200] });
  ok('(H2) page: a 200 member claim shows "You\'re in." and THEN strips session_id (other params kept)', !okp.mod.__err && okp.els['zpm-in'].hidden === false && okp.replaced.length === 1 && !/session_id/.test(okp.replaced[0]) && /x=1/.test(okp.replaced[0]), okp.mod.__err ? String(okp.mod.__err.message).slice(0, 100) : JSON.stringify(okp.replaced));
  const conf = await page({ steps: [502] });
  ok('(H2) page: 502 forever -> the "confirming" copy + Retry button visible, session_id NOT stripped, 5 tries', !conf.mod.__err && conf.els['zpm-failed'].hidden === false && conf.els['zpm-retry'].hidden === false && /Stripe/.test(conf.els['zpm-failed-text'].textContent) && conf.replaced.length === 0 && conf.calls === 5, `replaced ${conf.replaced.length} calls ${conf.calls} retryHidden ${conf.els['zpm-retry'].hidden}`);
  const canc = await page({ steps: [403] });
  ok('(H2) page: 403 -> "could not be confirmed" + don\'t-pay-again line, NO Retry button, session_id NOT stripped', !canc.mod.__err && canc.els['zpm-failed'].hidden === false && canc.els['zpm-retry'].hidden === true && /could not be confirmed/.test(canc.els['zpm-failed-text'].textContent) && /pay again/i.test(canc.els['zpm-failed-more'].textContent) && canc.replaced.length === 0 && canc.calls === 1, `replaced ${canc.replaced.length} calls ${canc.calls}`);
  const later = await page({ steps: [502, 502, 502, 502, 502, 200], clickRetry: true });
  ok('(H2) page: after the failure the Retry button claims again with the kept session_id; success then shows "in" and strips it', !later.mod.__err && later.calls === 6 && later.els['zpm-in'].hidden === false && later.els['zpm-failed'].hidden === true && later.replaced.length === 1 && !/session_id/.test(later.replaced[0]), `calls ${later.calls} replaced ${later.replaced.length}`);
}

console.log(`\n${passes} pass, ${fails} fail`);
process.exit(fails ? 1 : 0);
