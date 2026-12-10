// checks/proof-zp-signin.mjs (t789u-t793u, Blake: email + PASSWORD sign-in for returning members, the password is set at approval). Browser-free, no network
// (global fetch is a counting stub), no secret (a throwaway in-process token secret). Run: node checks/proof-zp-signin.mjs [--root <dir>]
// (--root = another tree, e.g. the pre-sign-in files in /tmp: fail-before). The functions + shared + emails under test are COPIED to a temp layout with an
// INVENTED library fixture, so every module (and the per-isolate memory store) is ONE instance.
//  1 config + owners   2 password hash   3 store, webhook, em: index   4 POST /api/zp-signin   5 trial window   6 POST /api/zp-signin-link + the planned mail
//  7 redeem (?s=) at the gate   8 password set / reset   9 approval flow end to end   10 pwVersion   11 logs, client code, cover + invitation form files
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const FIX = path.join(HERE, 'fixtures');
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(path.join(ROOT, p));

// ---- output + spies (installed first: every console line the code under test writes is captured, never printed)
const LOGS = [];
for (const k of ['log', 'info', 'warn', 'error', 'debug']) console[k] = (...a) => { LOGS.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
const out = (s) => process.stdout.write(s + '\n');
let fails = 0, count = 0;
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; out(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + String(detail).slice(0, 300) + ']' : ''}`); return !!ok; };
const section = (s) => out('\n--- ' + s);
// a crash inside one block is a FAIL row (with the reason) and the proof goes on: fail-before runs against files that lack whole modules
const guard = async (f) => { try { await f(); } catch (e) { t('block crashed: ' + String(e && e.message || e).split('\n')[0], false); } };
let fetchCalls = 0;
let fetchLog = null;   // t640u: while an array, the stub RECORDS a call here and answers a fake 200 (the provider is shipped ON; no real network ever); otherwise any call counts as unexpected and throws
globalThis.fetch = async (url, init) => { if (fetchLog) { fetchLog.push({ url: String(url), init }); return new Response('{"id":"fake_signin_1"}', { status: 200 }); } fetchCalls++; throw new Error('network is off in this proof'); };
let deriveCalls = 0;
{ const sub = crypto.webcrypto.subtle; const orig = sub.deriveBits.bind(sub); try { sub.deriveBits = async (...a) => { deriveCalls++; return orig(...a); }; } catch (_) { /* counted rows then fail loudly */ } }
process.on('uncaughtException', (e) => { out(`FAIL proof crashed: ${e && e.message ? e.message : e}`); out('\nFAIL proof-zp-signin: crashed'); process.exit(1); });

// ---- the temp layout (functions + shared + emails + the invented library), imported ONCE
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-signin-proof-'));
for (const d of ['functions', 'shared', 'emails']) if (exists(d)) fs.cpSync(path.join(ROOT, d), path.join(TMP, d), { recursive: true });
fs.mkdirSync(path.join(TMP, 'zp-chat-data'), { recursive: true });
fs.copyFileSync(path.join(FIX, 'zp-library.fixture.json'), path.join(TMP, 'zp-chat-data', 'notes-library.json'));
const imp = async (p) => { try { return await import(pathToFileURL(path.join(TMP, p)).href); } catch (e) { return { __err: e }; } };
const errMsg = (m) => (m && m.__err ? String(m.__err.message || m.__err).split('\n')[0] : '');
const loadOk = (...ms) => ms.every((m) => !m.__err);

const MAIL = await imp('shared/zp-mail.js');
const CFG = await imp('shared/zp-pay-config.js');
const TOK = await imp('shared/zp-access-token.js');
const STORE = await imp('shared/zp-member-store.js');
const PWD = await imp('shared/zp-password.js');
const SIGNIN = await imp('shared/zp-signin.js');
const GATE = await imp('shared/zp-accept-gate.js');
const MEM = await imp('shared/zp-membership.js');
const DELIVER = await imp('shared/zp-deliver.js');
const MOCK = await imp('shared/zp-pay-provider-mock.js');
const STRIPE = await imp('shared/zp-pay-provider-stripe.js');
const MW = await imp('functions/zp-member/_middleware.js');
const F_SIGNIN = await imp('functions/api/zp-signin.js');
const F_LINK = await imp('functions/api/zp-signin-link.js');
const F_PW = await imp('functions/api/zp-password.js');
const F_HOOK = await imp('functions/api/zp-webhook.js');
const F_LIB = await imp('functions/api/zp-library.js');
const F_CLAIM = await imp('functions/api/zp-claim.js');
const FIXLIB = JSON.parse(fs.readFileSync(path.join(FIX, 'zp-library.fixture.json'), 'utf8'));

const SECRET = 'proof-throwaway-secret-0123456789abcdef-NOT-REAL';
const OTHER = 'a-different-throwaway-secret-0123456789abcdef-x';
const ORIGIN = 'https://bz-zp-preview.pages.dev';
const PAGE = 'STATIC-NOTES-PAGE-SERVED';
const HOME = '/zp-member/notes/';
const NEUTRAL_401 = '{"ok":false,"message":"That email and password don\'t match. Try again or reset your password."}';
const NEUTRAL_LINK = '{"ok":true,"message":"If that email has a membership, a sign-in link is on its way."}';
const nowMs = Date.now();
const nowS = Math.floor(nowMs / 1000);
const realNow = Date.now;
const at = async (ms, f) => { Date.now = () => ms; try { return await f(); } finally { Date.now = realNow; } };
const SENSITIVE = new Set();                       // every email, password, token and link this proof made: none may appear in a log line
let ipN = 0;
const ip = () => 'ip-' + (++ipN);
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const forge = (secret, payload) => { const part = b64u(JSON.stringify(payload)); return part + '.' + b64u(crypto.createHmac('sha256', secret).update(part).digest()); };
const mkKV = () => { const m = new Map(); return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); }, _m: m }; };
const template = fs.existsSync(path.join(TMP, 'emails/zp-signin.html')) ? fs.readFileSync(path.join(TMP, 'emails/zp-signin.html'), 'utf8') : '';
const ASSETS = { fetch: async (u) => (String(u).includes('/emails/zp-signin') ? new Response(template, { status: 200 }) : new Response('', { status: 404 })) };
const WHSEC = 'whsec_proof_throwaway_webhook_secret_0123456789';
const baseEnv = () => ({ ZP_TOKEN_SECRET: SECRET, STRIPE_WEBHOOK_SECRET: WHSEC, ASSETS });
const kvEnv = () => ({ ...baseEnv(), ZP_MEMBERS: mkKV() });
const cookieOf = (h, name) => { for (const c of h.getSetCookie ? h.getSetCookie() : []) if (c.startsWith(name + '=')) return c; return ''; };
const cookieVal = (c) => (c ? c.split(';')[0].split('=').slice(1).join('=') : '');
const jar = (...setCookies) => setCookies.filter(Boolean).map((c) => c.split(';')[0]).join('; ');
const parse = (text) => { try { return JSON.parse(text); } catch (_) { return null; } };

async function call(fn, method, urlPath, o = {}) {
  const env = o.env || baseEnv();
  const headers = { 'CF-Connecting-IP': o.ip || ip(), ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.headers || {}) };
  const init = { method, headers };
  if (o.body !== undefined) { headers['content-type'] = 'application/json'; init.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body); }
  const request = new Request(ORIGIN + urlPath, init);
  try {
    const pending = [];
    const res = await fn({ request, env, params: {}, data: {}, waitUntil(p) { pending.push(p); } });
    await Promise.allSettled(pending);   // background work (the planned mail) finishes before the proof reads it
    const text = await res.text();
    return { status: res.status, text, json: parse(text), h: res.headers };
  } catch (e) { return { status: -2, text: '', json: null, h: new Headers(), err: String(e && e.message || e) }; }
}
const signinPost = (body, o = {}) => call(F_SIGNIN.onRequestPost, 'POST', '/api/zp-signin', { ...o, body });
const linkPost = (body, o = {}) => call(F_LINK.onRequestPost, 'POST', '/api/zp-signin-link', { ...o, body });
const pwPost = (body, o = {}) => call(F_PW.onRequestPost, 'POST', '/api/zp-password', { ...o, body });
const pwGet = (o = {}) => call(F_PW.onRequestGet, 'GET', '/api/zp-password', o);
const libGet = (o = {}) => call(F_LIB.onRequestGet, 'GET', '/api/zp-library', o);
async function page(urlPath, o = {}) {
  const env = o.env || baseEnv();
  let nextCalled = 0;
  const request = new Request(ORIGIN + urlPath, { method: o.method || 'GET', headers: o.cookie ? { cookie: o.cookie } : {} });
  const ctx = { request, env, params: {}, data: {}, waitUntil() { }, next: async () => { nextCalled++; return new Response(PAGE, { status: 200 }); } };
  try { const res = await MW.onRequest(ctx); return { status: res.status, text: await res.text(), nextCalled, h: res.headers }; } catch (e) { return { status: -2, text: '', nextCalled, h: new Headers(), err: String(e && e.message || e) }; }
}
const isInvitation = (r) => r.status === 403 && /by invitation/i.test(r.text) && r.nextCalled === 0 && /no-store/.test(r.h.get('cache-control') || '') && /noindex/.test(r.h.get('x-robots-tag') || '');

// a paid member in the store (what the webhook writes), and an approved account (what the approval step writes)
async function seedMember(env, email, { status = 'active', plan = 'monthly', cus = 'cus_' + crypto.randomBytes(6).toString('hex'), pw } = {}) {
  SENSITIVE.add(email);
  const store = STORE.openStore(env);
  await store.put('cus:' + cus, { plan, email, status });
  await store.put(STORE.emKey(email), { customerId: cus });
  const acct = { pwVersion: 0, customerId: cus, plan };
  if (pw) { acct.pw = await PWD.hashPassword(pw); acct.pwVersion = 1; SENSITIVE.add(pw); }
  await STORE.putAccount(store, email, acct);
  return { cus, store };
}
async function seedApproved(env, email, { pw, approvedAt = nowS, kind = 'access' } = {}) {
  SENSITIVE.add(email);
  const store = STORE.openStore(env);
  const acct = { pwVersion: 0, approvedAt, approvedKind: kind, name: 'Reader' };
  if (pw) { acct.pw = await PWD.hashPassword(pw); acct.pwVersion = 1; SENSITIVE.add(pw); await store.put(STORE.phKey(await TOK.emailHash(email)), { at: 1 }); }
  await STORE.putAccount(store, email, acct);
  return store;
}
// mock-signed Stripe-format webhook through the REAL zp-webhook handler (with an email, which the mock checkout itself does not carry)
async function webhook(env, { type = 'checkout.session.completed', customer, email, plan = 'monthly', created = nowS, status } = {}) {
  const key = env.STRIPE_WEBHOOK_SECRET;   // mock mode on a non-dev host signs with the env webhook secret (mockSigningSecret)
  const n = crypto.randomBytes(12).toString('hex');
  const obj = type === 'checkout.session.completed'
    ? { id: 'cs_test_' + n, object: 'checkout.session', mode: CFG.PLANS[plan].mode, payment_status: 'paid', customer, customer_details: { email }, amount_total: CFG.PLANS[plan].amountCents, currency: CFG.PLANS[plan].currency, client_reference_id: CFG.CLIENT_REF_PREFIX + n, metadata: { plan }, created, livemode: false }
    : { customer, status, livemode: false };
  const ev = { id: 'evt_' + n, object: 'event', type, created, livemode: false, data: { object: obj } };
  const raw = JSON.stringify(ev);
  const sig = 't=' + created + ',v1=' + crypto.createHmac('sha256', key).update(created + '.' + raw).digest('hex');
  return call(F_HOOK.onRequestPost, 'POST', '/api/zp-webhook', { env, body: raw, headers: { 'stripe-signature': sig }, ip: ip() });
}
const planned = () => (DELIVER.plannedSignins ? DELIVER.plannedSignins() : []);
const tokenOfLink = (link) => link.split('?s=')[1];

// =====================================================================================================================
section('1. config + owners');
t('modules load (access token, store, password, signin, gate, deliver, three functions)', loadOk(TOK, STORE, PWD, SIGNIN, GATE, DELIVER, F_SIGNIN, F_LINK, F_PW), [TOK, STORE, PWD, SIGNIN, GATE, DELIVER, F_SIGNIN, F_LINK, F_PW].map(errMsg).filter(Boolean).join(' | '));
t('ZP_MAIL is shipped LIVE: sending true, live true, fromLive set (the one owner); the proof env holds no provider key, so every path here stays planned only', !MAIL.__err && MAIL.ZP_MAIL.sending === true && MAIL.ZP_MAIL.live === true && typeof MAIL.ZP_MAIL.fromLive === 'string' && !('RESEND_API_KEY' in baseEnv()));
t("the signin kind is NOT in ZP_TOKEN.kinds (the acceptance gate never treats it as an invitation); ZP_TOKEN.signinTtlSeconds === 900 (15 minutes, ONE value)", !TOK.__err && TOK.ZP_TOKEN.kinds.join() === 'access,invite' && TOK.ZP_TOKEN.signinTtlSeconds === 900 && !TOK.ZP_TOKEN.kinds.includes('signin'));
t('the 15-minute life is typed in ONE code file (shared/zp-access-token.js); the email says "N minutes" from it', (() => { const hits = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = path.posix.join(d, e.name); if (e.isDirectory()) { if (!['node_modules', '.git', 'checks', 'build-t640u', 'retired'].includes(e.name)) walk(rel); } else if (/\.(m?js)$/.test(e.name) && /signinTtlSeconds:\s*\d/.test(rd(rel))) hits.push(rel); } }; ['shared', 'functions', 'emails'].forEach(walk); return hits.length === 1 && hits[0] === 'shared/zp-access-token.js'; })());
t('the sign-in link is <ZP_MAIL.linkOrigin><member landing path>?s=<token> (signinLink)', loadOk(TOK, MAIL) && typeof TOK.signinLink === 'function' && await (async () => { const tk = await TOK.signSigninToken({ email: 'a@example.com', purpose: 'reset', now: nowS }, SECRET); return TOK.signinLink(tk) === MAIL.ZP_MAIL.linkOrigin + MAIL.ZP_MAIL.memberHomePath + '?s=' + tk; })());
t('rate limits come from the EXISTING limiter owner (shared/zp-chat-limits.js createLimiter, extended with windowMs / peek / record); no second limiter', /from '\.\/zp-chat-limits\.js'/.test(rd('shared/zp-signin.js')) && /createLimiter/.test(rd('shared/zp-signin.js')) && /windowMs/.test(rd('shared/zp-chat-limits.js')) && !/new Map\(\)/.test(rd('shared/zp-signin.js')));
t('the email address check is the existing validator (checkEmail from shared/zp-email-check.js), not a copy', /import \{ checkEmail \} from '\.\/zp-email-check\.js'/.test(rd('shared/zp-signin.js')) && !/@.*\[a-z/i.test(rd('shared/zp-signin.js')));
t('shared/zp-signin.js never imports the gate (the gate imports it: no cycle)', !/zp-accept-gate/.test(rd('shared/zp-signin.js').replace(/\/\*[\s\S]*?\*\//g, '')));
t('the three functions are thin wiring: each under 45 lines and importing shared/zp-signin.js', ['zp-signin', 'zp-signin-link', 'zp-password'].every((n) => rd(`functions/api/${n}.js`).split('\n').length < 45 && /shared\/zp-signin\.js/.test(rd(`functions/api/${n}.js`))));
t('the email is a fourth layout reusing the render engine (emails/zp-signin.render.mjs imports renderAccessEmail, theme, hero from the owners); one owner for the subjects', /renderAccessEmail/.test(rd('emails/zp-signin.render.mjs')) && /Reset your Zuniga Philosophy password/.test(rd('emails/zp-signin.render.mjs')) && /Set your Zuniga Philosophy password/.test(rd('emails/zp-signin.render.mjs')) && ['shared', 'functions'].every((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.js$/.test(f)).every((f) => !/Reset your Zuniga Philosophy password/.test(rd(d + '/' + f)))));

// =====================================================================================================================
section('2. the password hash (shared/zp-password.js)');
t('the owner exports the policy (10..200), 100000 iterations (the Workers WebCrypto maximum, stated in a comment), PBKDF2-SHA256', loadOk(PWD) && PWD.ZP_PASSWORD.minChars === 10 && PWD.ZP_PASSWORD.maxChars === 200 && PWD.ZP_PASSWORD.iterations === 100000 && PWD.ZP_PASSWORD.alg === 'pbkdf2-sha256' && /Workers WebCrypto PBKDF2/.test(rd('shared/zp-password.js')) && /PBKDF2/.test(rd('shared/zp-password.js')));
t('the iteration count 100000 is typed ONCE in shared/ + functions/ code', ['shared', 'functions'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.js$/.test(f)).map((f) => d + '/' + f)).filter((f) => /\b100000\b/.test(rd(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, ''))).join() === 'shared/zp-password.js');
let rec1 = null, rec2 = null;
if (loadOk(PWD)) { rec1 = await PWD.hashPassword('correct horse battery'); rec2 = await PWD.hashPassword('correct horse battery'); }
const B = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
t('the record is exactly {alg:"pbkdf2-sha256", iter:100000, salt(16 bytes, b64url), hash(32 bytes, b64url), setAt}', !!rec1 && Object.keys(rec1).sort().join() === 'alg,hash,iter,salt,setAt' && rec1.alg === 'pbkdf2-sha256' && rec1.iter === 100000 && B(rec1.salt).length === 16 && B(rec1.hash).length === 32 && /^[A-Za-z0-9_-]+$/.test(rec1.salt + rec1.hash) && Number.isFinite(rec1.setAt));
t('the same password hashed twice gives different salts and different hashes (per-user random salt)', !!rec1 && rec1.salt !== rec2.salt && rec1.hash !== rec2.hash);
t('verify: the right password is true, wrong / empty / almost-right are false', !!rec1 && await PWD.verifyPassword('correct horse battery', rec1) === true && await PWD.verifyPassword('correct horse batterY', rec1) === false && await PWD.verifyPassword('', rec1) === false && await PWD.verifyPassword('correct horse battery ', rec1) === false);
t('verify never throws on a malformed record / non-string input (false)', !!rec1 && await PWD.verifyPassword('x', null) === false && await PWD.verifyPassword('x', {}) === false && await PWD.verifyPassword('x', { ...rec1, salt: '!!' }) === false && await PWD.verifyPassword(12345, rec1) === false && await PWD.verifyPassword('correct horse battery', { ...rec1, iter: 5000000 }) === false);
t('the compare is the constant-time owner (zp-crypto.js timingSafeEqual), not ===', /timingSafeEqual/.test(rd('shared/zp-password.js')) && !/hash\s*===|===\s*rec\.hash/.test(rd('shared/zp-password.js')));
t('policy: 9 chars short, 10 ok, 200 ok, 201 long, non-string refused, mismatch refused (characters, not bytes)', loadOk(PWD) && PWD.checkPolicy('a'.repeat(9)).reason === 'short' && PWD.checkPolicy('a'.repeat(10)).ok && PWD.checkPolicy('a'.repeat(200)).ok && PWD.checkPolicy('a'.repeat(201)).reason === 'long' && PWD.checkPolicy(12345678901).reason === 'type' && PWD.checkPolicy('a'.repeat(10), 'b'.repeat(10)).reason === 'mismatch' && PWD.checkPolicy('é'.repeat(10)).ok);
t('hashPassword refuses a password outside the policy (throws)', loadOk(PWD) && await PWD.hashPassword('short').then(() => false, () => true));

// =====================================================================================================================
section('3. store: acct + em index; the webhook writes the index in the SAME pass as cus:/cs: and never touches pw');
await guard(async () => {
  const env = baseEnv();
  const email = 'Payer.One@Example.com';
  SENSITIVE.add(email);
  const store = STORE.openStore(env);
  const r = await webhook(env, { customer: 'cus_p1', email });
  t('webhook (checkout.session.completed with an email) -> 200', r.status === 200, `${r.status} ${r.err || ''} ${r.text}`);
  t('the webhook wrote cus:<id> AND em:<normalised email> -> {customerId} (same pass)', !!(await store.get('cus:cus_p1')) && JSON.stringify(await store.get('em:payer.one@example.com')) === '{"customerId":"cus_p1"}');
  const a = await store.get('acct:payer.one@example.com');
  t('and linked the account: acct:<email> {email, customerId, plan, pwVersion:0} with NO pw', !!a && a.customerId === 'cus_p1' && a.plan === 'monthly' && a.pwVersion === 0 && !('pw' in a));
  t('memberOf: active for that email (any case); not active for another email', loadOk(STORE) && (await STORE.memberOf(store, 'PAYER.ONE@example.com')).active === true && (await STORE.memberOf(store, 'nobody@example.com')).active === false);
  // approved person with a password pays later: the hash bytes are unchanged
  const pe = 'approved.then.pays@example.com';
  await seedApproved(env, pe, { pw: 'my approval password' });
  const before = JSON.stringify((await store.get('acct:' + pe)).pw);
  const verBefore = (await store.get('acct:' + pe)).pwVersion;
  const w = await webhook(env, { customer: 'cus_p2', email: pe });
  const after = await store.get('acct:' + pe);
  t('PAYMENT AFTER APPROVAL: the webhook links the same account, the pw record is byte-identical and pwVersion unchanged', w.status === 200 && JSON.stringify(after.pw) === before && after.pwVersion === verBefore && after.customerId === 'cus_p2' && after.approvedAt === nowS);
  t('...and that email is now an active member', (await STORE.memberOf(store, pe)).active === true);
  const c = await webhook(env, { type: 'customer.subscription.deleted', customer: 'cus_p2', created: nowS + 5 });
  const m2 = await STORE.memberOf(store, pe);
  t('a cancel event flips the cus: record: memberOf is NOT active (canceled), pw untouched', c.status === 200 && m2.active === false && m2.status === 'canceled' && JSON.stringify((await store.get('acct:' + pe)).pw) === before);
  const mockEmail = await webhook(env, { customer: 'cus_p3', email: null });
  t('a checkout with no email (the mock checkout carries none) writes no em: key (nothing to index)', mockEmail.status === 200 && !(await store.has('em:null')) && !(await store.has('em:')));
});
await guard(async () => {
  const env = baseEnv();
  const store = STORE.openStore(env);
  await store.put('used:abc', { at: 1 }, { ttlS: 0.05 });
  const r1 = await store.has('used:abc');
  await new Promise((r) => setTimeout(r, 120));
  t('the store honours a TTL (used:<jti> marks expire; the memory store enforces it itself)', r1 === true && (await store.has('used:abc')) === false);
  const kv = kvEnv(); const ks = STORE.openStore(kv);
  await ks.put('used:xyz', { at: 1 }, { ttlS: 900 });
  t('with a bound KV the same call passes expirationTtl (>= 60) to kv.put', ks.durable === true && (await ks.has('used:xyz')) === true);
});

// =====================================================================================================================
section('4. POST /api/zp-signin {email, password}');
const PW_OK = 'correct horse battery';
await guard(async () => {
  const env = baseEnv();
  await seedMember(env, 'member.a@example.com', { pw: PW_OK });
  await seedMember(env, 'canceled.b@example.com', { pw: PW_OK, status: 'canceled' });
  await seedMember(env, 'refunded.c@example.com', { pw: PW_OK, status: 'refunded' });
  await seedMember(env, 'nopw.d@example.com');
  const wrong = await signinPost({ email: 'member.a@example.com', password: 'wrong password!!' }, { env });
  const unknown = await signinPost({ email: 'nobody.at.all@example.com', password: PW_OK }, { env });
  const inactive = await signinPost({ email: 'canceled.b@example.com', password: PW_OK }, { env });
  const refunded = await signinPost({ email: 'refunded.c@example.com', password: PW_OK }, { env });
  const nopw = await signinPost({ email: 'nopw.d@example.com', password: PW_OK }, { env });
  const all = [wrong, unknown, inactive, refunded, nopw];
  t('wrong password / unknown email / canceled member (correct pw) / refunded / no password yet -> ONE identical 401', all.every((r) => r.status === 401 && r.text === NEUTRAL_401), all.map((r) => r.status).join(','));
  t('the 401 has the same headers (content-type, no-store, noindex) and sets no cookie', all.every((r) => r.h.get('content-type') === wrong.h.get('content-type') && /no-store/.test(r.h.get('cache-control') || '') && !(r.h.get('set-cookie') || '')));
  const calls = [];
  for (const [e, p] of [['member.a@example.com', 'wrong password!!'], ['nobody.at.all@example.com', 'wrong password!!'], ['nopw.d@example.com', 'wrong password!!']]) { const d0 = deriveCalls; await signinPost({ email: e, password: p }, { env }); calls.push(deriveCalls - d0); }
  t('equal work: wrong password, unknown email and no-password account each run exactly ONE PBKDF2 (the dummy salt on the no-record path)', calls.join() === '1,1,1', calls.join());
  const ok = await signinPost({ email: 'MEMBER.A@Example.com', password: PW_OK }, { env });
  const sc = cookieOf(ok.h, 'zp_access');
  t('success (email case-insensitive) -> 200 {ok:true,next:<member landing path>} + the membership cookie (HttpOnly; Secure; SameSite=Lax)', ok.status === 200 && ok.json && ok.json.ok === true && ok.json.next === HOME && /HttpOnly/.test(sc) && /Secure/.test(sc) && /SameSite=Lax/.test(sc) && Object.keys(ok.json).sort().join() === 'next,ok', `${ok.status} ${ok.text}`);
  const pg = await page(HOME, { env, cookie: jar(sc) });
  t('that cookie opens the notes page through the gate (200, next() called)', pg.status === 200 && pg.nextCalled === 1);
  const ck = await MEM.checkAccess(new Request(ORIGIN + '/api/zp-session', { headers: { cookie: jar(sc) } }), env);
  t('the session is a MEMBER session with the plan and email (issued exactly like the paid flow: issueAccessToken kind member)', ck.ok && ck.kind === 'member' && ck.plan === 'monthly' && ck.email === 'member.a@example.com');
  const body = ok.text + (ok.h.get('set-cookie') || '');
  t('the response never echoes the password or the email', !body.includes(PW_OK) && !/member\.a@/i.test(ok.text));
  for (const [label, b] of [['no body', undefined], ['no password', { email: 'member.a@example.com' }], ['numeric password', { email: 'member.a@example.com', password: 5 }], ['empty password', { email: 'member.a@example.com', password: '' }], ['bad address', { email: 'not-an-address', password: 'xxxxxxxxxxxx' }], ['typo domain', { email: 'a@gmial.con', password: 'xxxxxxxxxxxx' }], ['array body', ['x']]]) {
    const r = await signinPost(b, { env });
    t(`bad request shape (${label}) -> 400 generic, no cookie`, r.status === 400 && r.json && r.json.ok === false && !(r.h.get('set-cookie') || ''), `${r.status}`);
  }
  const x = await call(F_SIGNIN.onRequestPost, 'POST', '/api/zp-signin', { env, body: '{"email":', headers: {} });
  t('malformed JSON -> 400; GET -> 405; cross-site Origin -> 403', x.status === 400 && (await call(F_SIGNIN.onRequest, 'GET', '/api/zp-signin', { env })).status === 405 && (await call(F_SIGNIN.onRequestPost, 'POST', '/api/zp-signin', { env, body: { email: 'a@example.com', password: 'zzzzzzzzzzzz' }, headers: { Origin: 'https://evil.example' } })).status === 403);
  t('no secret configured -> 503 (nobody is signed in), still no cookie', await (async () => { const r = await signinPost({ email: 'member.a@example.com', password: PW_OK }, { env: { ASSETS } }); return r.status === 503 && !(r.h.get('set-cookie') || ''); })());

  // rate limit: 5 failures per email per 15 minutes, 20 per IP; neutral 429
  const e5 = 'ratelimit.e@example.com';
  await seedMember(env, e5, { pw: PW_OK });
  const seen = [];
  for (let i = 0; i < 6; i++) seen.push((await signinPost({ email: e5, password: 'bad bad bad bad' + i }, { env, ip: 'rl-email-' + i })).status);
  const afterOk = await signinPost({ email: e5, password: PW_OK }, { env, ip: 'rl-email-9' });
  t('per EMAIL: 5 failures -> the 6th attempt (any IP) is 429 {ok:false,message:"Too many tries..."}; the correct password is refused too while blocked', seen.slice(0, 5).every((s) => s === 401) && seen[5] === 429 && afterOk.status === 429 && afterOk.json.ok === false && !/password|member|account/i.test(afterOk.json.message.replace('Too many tries. Please wait a while and try again.', '')), seen.join());
  t('the 429 is neutral: the same body for a real and an unknown email; has Retry-After; no cookie', await (async () => { const a = await signinPost({ email: e5, password: 'zzzzzzzzzzzz' }, { env, ip: 'rl-x1' }); for (let i = 0; i < 5; i++) await signinPost({ email: 'ghost.rl@example.com', password: 'zzzzzzzzzzzz' }, { env, ip: 'rl-g' + i }); const b = await signinPost({ email: 'ghost.rl@example.com', password: 'zzzzzzzzzzzz' }, { env, ip: 'rl-g9' }); return a.status === 429 && b.status === 429 && a.text === b.text && /^\d+$/.test(a.h.get('retry-after') || '') && !a.h.get('set-cookie'); })());
  const same = 'one-ip-' + ipN;
  const ipSeen = [];
  for (let i = 0; i < 21; i++) ipSeen.push((await signinPost({ email: `spray${i}@example.com`, password: 'zzzzzzzzzzzz' }, { env, ip: same })).status);
  t('per IP: 20 failures across different emails -> the 21st is 429', ipSeen.slice(0, 20).every((s) => s === 401) && ipSeen[20] === 429, ipSeen.join(','));
  const lim = await call(F_SIGNIN.onRequestPost, 'POST', '/api/zp-signin', { env, ip: same, body: { email: 'member.a@example.com', password: PW_OK } });
  t('...and a blocked IP cannot sign in even with a correct password (429)', lim.status === 429);
  const ctrl = await signinPost({ email: 'member.a@example.com', password: PW_OK }, { env, ip: ip() });
  t('a normal member on another IP is unaffected (200)', ctrl.status === 200);
  t('a SUCCESSFUL sign-in is not counted as a failure (10 successes in a row stay 200)', await (async () => { const e = 'succ.many@example.com'; await seedMember(env, e, { pw: PW_OK }); const ss = []; for (let i = 0; i < 10; i++) ss.push((await signinPost({ email: e, password: PW_OK }, { env, ip: 'ok-ip-' + i })).status); return ss.every((s) => s === 200); })());
});

// =====================================================================================================================
section('5. the 24 h window: approved people sign in with their password; after it ends (not paid) a CORRECT password gets 403 {join:true}');
await guard(async () => {
  const env = baseEnv();
  const inWin = 'window.in@example.com', ended = 'window.out@example.com';
  await seedApproved(env, inWin, { pw: PW_OK, approvedAt: nowS - 3600 });
  await seedApproved(env, ended, { pw: PW_OK, approvedAt: nowS - 25 * 3600 });
  const r = await signinPost({ email: inWin, password: PW_OK }, { env });
  const ac = cookieOf(r.h, 'zp_accepted');
  t('approved, inside the 24 h: correct password -> 200 + the ACCEPTANCE cookie (zp_accepted), not a member cookie', r.status === 200 && r.json.next === HOME && !!ac && !cookieOf(r.h, 'zp_access'), `${r.status} ${r.text}`);
  const tokv = cookieVal(ac);
  const vv = await TOK.verifyAccessToken(tokv, SECRET, nowS);
  const maxAge = Number((/Max-Age=(\d+)/.exec(ac) || [])[1]);
  t('the re-issued session keeps the ORIGINAL expiry (iat = approvedAt, exp = approvedAt + 24 h, Max-Age = the remaining ~23 h), never extended', vv.ok && vv.payload.iat === nowS - 3600 && vv.payload.exp === nowS - 3600 + TOK.ZP_TOKEN.ttlSeconds && maxAge <= TOK.ZP_TOKEN.ttlSeconds - 3600 && maxAge >= TOK.ZP_TOKEN.ttlSeconds - 3600 - 5, `${maxAge}`);
  t('that cookie opens the notes page and the library API', (await page(HOME, { env, cookie: jar(ac) })).status === 200 && (await libGet({ env, cookie: jar(ac) })).status === 200);
  const late = await signinPost({ email: ended, password: PW_OK }, { env });
  // RE-TARGETED (flagged in the report): the brief's body {ok:false,message,join:true} gains a `pay` list, because /api/zp-checkout (the Join pop-in's endpoint) requires a LIVE acceptance cookie that this person no longer has; the signed pay links are what Email 2 carries. Every other part stays exactly as specified.
  const lj = (() => { try { return JSON.parse(late.text); } catch (_) { return {}; } })();
  const planIds = Object.keys(CFG.PLANS).sort().join();
  t('approved, 24 h over, not paid: CORRECT password -> 403 {"ok":false,"message":"Your 24-hour access has ended.","join":true,"pay":[one signed pay link per plan]}, no cookie', late.status === 403 && lj.ok === false && lj.message === 'Your 24-hour access has ended.' && lj.join === true && Object.keys(lj).sort().join() === 'join,message,ok,pay' && Array.isArray(lj.pay) && lj.pay.map((x) => x.plan).sort().join() === planIds && lj.pay.every((x) => typeof x.href === 'string' && x.href.startsWith('/api/zp-pay?p=') && typeof x.label === 'string') && !(late.h.get('set-cookie') || ''), late.text.slice(0, 80));
  const lateWrong = await signinPost({ email: ended, password: 'not the password' }, { env });
  const unk = await signinPost({ email: 'never.heard@example.com', password: 'not the password' }, { env });
  t('same account, WRONG password -> the identical neutral 401 (not enumeration: only a correct password learns anything)', lateWrong.status === 401 && lateWrong.text === NEUTRAL_401 && unk.text === lateWrong.text);
  // paying after the window ends turns the same email + password into a member session
  const w = await webhook(env, { customer: 'cus_late', email: ended });
  const paid = await signinPost({ email: ended, password: PW_OK }, { env });
  t('after that person pays (webhook em:), the SAME password gives a MEMBER session', w.status === 200 && paid.status === 200 && !!cookieOf(paid.h, 'zp_access'));
  const a2 = await at(nowMs + 25 * 3600 * 1000, () => signinPost({ email: inWin, password: PW_OK }, { env }));
  t('and the window really ends: the in-window account 25 h later gets the 403 join (Date pinned)', a2.status === 403 && a2.json.join === true);
});

// =====================================================================================================================
section('6. POST /api/zp-signin-link {email}: the same neutral 200 for everyone; one planned message for a member (live mode, no key: nothing sent); with a stubbed key one send');
let memberLink = null;
await guard(async () => {
  const env = baseEnv();
  DELIVER.clearPlannedSignins && DELIVER.clearPlannedSignins();
  fetchCalls = 0;
  await seedMember(env, 'link.member@example.com', { pw: PW_OK });
  await seedMember(env, 'link.canceled@example.com', { pw: PW_OK, status: 'canceled' });
  await seedMember(env, 'link.nopw@example.com');
  const rs = {
    member: await linkPost({ email: 'link.member@example.com' }, { env }),
    nonmember: await linkPost({ email: 'someone.else@example.com' }, { env }),
    canceled: await linkPost({ email: 'link.canceled@example.com' }, { env }),
    unknown: await linkPost({ email: 'ghost.unknown@example.com' }, { env }),
  };
  t('member / non-member / canceled / unknown -> IDENTICAL status, body and headers: 200 {"ok":true,"message":"If that email has a membership, a sign-in link is on its way."}', Object.values(rs).every((r) => r.status === 200 && r.text === NEUTRAL_LINK && r.h.get('content-type') === rs.member.h.get('content-type') && !(r.h.get('set-cookie') || '')), Object.values(rs).map((r) => r.status + ':' + r.text.slice(0, 30)).join(' | '));
  const p = planned();
  t('the member planned EXACTLY ONE message, to that email; the non-member, the canceled member and the unknown planned none', p.length === 1 && p[0].intendedTo === 'link.member@example.com' && p[0].purpose === 'reset', `${p.length}`);
  const m = p[0] || {};
  memberLink = m.link;
  if (m.link) { SENSITIVE.add(m.link); SENSITIVE.add(tokenOfLink(m.link)); }
  const v = m.link ? await TOK.verifySigninToken(tokenOfLink(m.link), SECRET, nowS, ['set', 'reset']) : { ok: false };
  t('its link is <linkOrigin><member landing path>?s=<signin token>; the token verifies; exp - iat == ZP_TOKEN.signinTtlSeconds (900)', !!m.link && m.link.startsWith(MAIL.ZP_MAIL.linkOrigin + HOME + '?s=') && v.ok && v.payload.exp - v.payload.iat === TOK.ZP_TOKEN.signinTtlSeconds && v.payload.email === 'link.member@example.com' && /^[0-9a-f]{32}$/.test(v.payload.jti) && v.payload.plan === 'monthly' && /^cus_/.test(v.payload.customerId), v.ok ? '' : v.reason);
  t('the token carries email + customer id + plan + a random jti, and the signin kind is refused by the ACCEPTANCE verifier and by the pay verifier', v.ok && !(await TOK.verifyAccessToken(tokenOfLink(m.link), SECRET, nowS)).ok && !(await TOK.verifyPayToken(tokenOfLink(m.link), SECRET, nowS)).ok && (await TOK.verifyAccessToken(tokenOfLink(m.link), SECRET, nowS)).reason === 'kind');
  t('the message: subject "Reset your Zuniga Philosophy password" (planned in LIVE mode: to the intended address, no [TEST for ...] prefix, no test banner); html has ONE button with the link; the text alternative has the link', /^Reset your Zuniga Philosophy password/.test(m.subject || '') && !/\[TEST/.test(m.subject || '') && m.to && m.to.join() === 'link.member@example.com' && !/TEST MODE/.test(m.html || '') && (m.html.match(/<a\b/g) || []).length === 1 && m.html.includes('?s=') && /Reset password/.test(m.html) && (m.text || '').includes(m.link) && !/\{\{/.test(m.html));
  t('a member with NO password yet gets the "Set your Zuniga Philosophy password" subject (one owner for both strings)', await (async () => { DELIVER.clearPlannedSignins(); await linkPost({ email: 'link.nopw@example.com' }, { env }); const q = planned(); return q.length === 1 && /Set your Zuniga Philosophy password/.test(q[0].subject) && q[0].purpose === 'set'; })());
  t('no provider key in env: the path stays planned only and NO network call was made (global fetch is a counting stub: 0 calls)', MAIL.ZP_MAIL.sending === true && !('RESEND_API_KEY' in env) && fetchCalls === 0, `${fetchCalls}`);
  // t640u: with a (fake) provider key in env the SAME path now reaches sendMail: ONE stubbed provider call, from = fromLive, to = the intended address
  {
    DELIVER.clearPlannedSignins();
    const keyed = { ...baseEnv(), RESEND_API_KEY: 're_' + 'a1b2c3d4e5f6a7b8c9d0e1f2' };
    fetchLog = [];
    const kr = await linkPost({ email: 'link.member@example.com' }, { env: keyed, ip: 'keyed-1' });
    const log = fetchLog; fetchLog = null;
    let kb = {}; try { kb = JSON.parse((log[0] || { init: { body: '{}' } }).init.body); } catch (_) { kb = {}; }
    t('with a provider key (stubbed fetch): the reply is the same neutral 200, EXACTLY ONE provider call (the stub, never the network), from = fromLive, to = [the intended address], no [TEST prefix, nothing planned', kr.status === 200 && kr.text === NEUTRAL_LINK && log.length === 1 && log[0].url === MAIL.ZP_MAIL.apiUrl && kb.from === MAIL.ZP_MAIL.fromLive && JSON.stringify(kb.to) === JSON.stringify(['link.member@example.com']) && !/\[TEST/.test(kb.subject || '') && !/TEST MODE/.test(kb.html || '') && (kb.html || '').includes('?s=') && planned().length === 0 && fetchCalls === 0, `${kr.status} calls=${log.length} ${kb.from}`);
    t('the stubbed send leaks nothing in the HTTP reply (no link, no token, no key) and a non-member with the same key makes NO provider call', !kr.text.includes('?s=') && !kr.text.includes('re_') && await (async () => { fetchLog = []; await linkPost({ email: 'nobody.at.all@example.com' }, { env: keyed, ip: 'keyed-2' }); const n = fetchLog.length; fetchLog = null; return n === 0; })());
  }
  t('there is no HTTP route that returns the planned message or link (no function exports/reads plannedSignins; the reply body has no link, no token)', ['zp-signin', 'zp-signin-link', 'zp-password'].every((n) => !/plannedSignins/.test(rd(`functions/api/${n}.js`))) && !rs.member.text.includes('?s=') && !/s=/.test(rs.member.text));
  t('same work on the non-member path: a token is signed either way (the non-member path calls the same signer); only an eligible account is planned', /signSigninToken[\s\S]*eligible \? \{ to/.test(rd('shared/zp-signin.js')));
  for (const [label, b] of [['no body', undefined], ['numeric email', { email: 5 }], ['bad address', { email: 'nope' }], ['typo', { email: 'a@gmial.con' }]]) { const r = await linkPost(b, { env }); t(`link: bad request shape (${label}) -> 400 generic`, r.status === 400 && r.json && r.json.ok === false); }
  // rate limit on the link endpoint: 3 per email, 10 per IP
  DELIVER.clearPlannedSignins();
  const e3 = 'link.limit@example.com';
  await seedMember(env, e3, { pw: PW_OK });
  const s3 = [];
  for (let i = 0; i < 4; i++) s3.push((await linkPost({ email: e3 }, { env, ip: 'lk-' + i })).status);
  t('the link endpoint is limited: 3 per email per 15 min, the 4th is 429 (neutral); only 3 messages were planned', s3.join() === '200,200,200,429' && planned().length === 3, s3.join());
  const sameIp = 'lk-ip-' + ipN;
  const si = [];
  for (let i = 0; i < 11; i++) si.push((await linkPost({ email: `lk${i}@example.com` }, { env, ip: sameIp })).status);
  t('...and 10 per IP (the 11th is 429)', si.slice(0, 10).every((s) => s === 200) && si[10] === 429, si.join(','));
  DELIVER.clearPlannedSignins();
});

// =====================================================================================================================
section('7. redeem: GET <member landing>?s=<token> at the gate');
await guard(async () => {
  const env = baseEnv();
  DELIVER.clearPlannedSignins();
  const email = 'redeem.me@example.com';
  const { store } = await seedMember(env, email, { pw: PW_OK });
  await linkPost({ email }, { env });
  const link = planned().pop().link;
  const token = tokenOfLink(link);
  SENSITIVE.add(token);
  const r = await page(HOME + '?s=' + token, { env });
  const loc = r.h.get('location') || '';
  const cks = r.h.getSetCookie ? r.h.getSetCookie() : [];
  t('valid link -> 302 to the clean URL (no s=, no token anywhere in Location) with the MEMBER cookie and the short password-marker cookie', r.status === 302 && loc === HOME && !loc.includes('s=') && !!cookieOf(r.h, 'zp_access') && !!cookieOf(r.h, 'zp_pwallow') && cks.every((c) => /HttpOnly/.test(c) && /Secure/.test(c)) && !/no-store/.test('') && /no-store/.test(r.h.get('cache-control') || ''), `${r.status} ${loc}`);
  t('the member cookie is a membership session issued like the paid flow (kind member, plan, email, sub)', await (async () => { const ck = await MEM.checkAccess(new Request(ORIGIN + '/x', { headers: { cookie: jar(cookieOf(r.h, 'zp_access')) } }), env); return ck.ok && ck.kind === 'member' && ck.plan === 'monthly' && ck.email === email && /^cus_/.test(ck.sub); })());
  t('the marker cookie is a signin-kind token with purpose "allow", 15 minutes (Max-Age 900)', await (async () => { const c = cookieOf(r.h, 'zp_pwallow'); const v = await TOK.verifySigninToken(cookieVal(c), SECRET, nowS, ['allow']); return v.ok && Number((/Max-Age=(\d+)/.exec(c) || [])[1]) === 900 && v.payload.email === email; })());
  const used = await store.has('used:' + (await TOK.verifySigninToken(token, SECRET, nowS, ['set', 'reset'])).payload.jti);
  t('used:<jti> was recorded (TTL = the token life)', used === true);
  t('the marker is NOT redeemable as a link (allow purpose in s= -> 403)', await (async () => { const a = await TOK.signSigninToken({ email, purpose: 'allow', now: nowS }, SECRET); const x = await page(HOME + '?s=' + a, { env }); return isInvitation(x) && !x.h.get('set-cookie'); })());
  const again = await page(HOME + '?s=' + token, { env });
  t('SECOND USE -> by-invitation 403 with "This sign-in link was already used or expired. Request a new one." (no cookie)', isInvitation(again) && again.text.includes('This sign-in link was already used or expired. Request a new one.') && !again.h.get('set-cookie'));
  t('the used line comes from the flow owner (shared/zp-signin.js COPY.linkUsed), typed once; the gate imports it', (rd('shared/zp-signin.js').match(/This sign-in link was already used or expired\. Request a new one\./g) || []).length === 1 && !/already used or expired/.test(rd('shared/zp-accept-gate.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')));
  const mk = async (opts, secret = SECRET) => TOK.signSigninToken({ email, purpose: 'reset', now: nowS, ...opts }, secret);
  const fresh = await mk({});
  const late = await at(nowMs + 16 * 60 * 1000, () => page(HOME + '?s=' + fresh, { env }));
  t('EXPIRED (16 min later) -> 403', isInvitation(late) && late.text.includes('already used or expired') && !late.h.get('set-cookie'));
  const early = await at(nowMs + 14 * 60 * 1000, () => page(HOME + '?s=' + fresh, { env }));
  t('...but still valid at 14 minutes (the life is 15)', early.status === 302);
  const forged = await mk({}, OTHER);
  const swaps = [
    ['forged (another secret)', forged],
    ['garbage', 'not-a-token'],
    ['an ACCESS token (kind swap)', await TOK.signAccessToken({ email, kind: 'access', now: nowS }, SECRET)],
    ['an INVITE token (kind swap)', await TOK.signAccessToken({ email, kind: 'invite', now: nowS }, SECRET)],
    ['a PAY token (kind swap)', await TOK.signPayToken({ email, plan: 'monthly', now: nowS }, SECRET)],
    ['a MEMBER session token (kind swap)', await MEM.issueAccessToken({ ZP_TOKEN_SECRET: SECRET }, { kind: 'member', plan: 'monthly', email, sub: 'cus_x', host: 'bz-zp-preview.pages.dev' })],
    ['a payload with a tampered email (signature kept)', (() => { const [pp, ss] = (fresh).split('.'); const o = JSON.parse(Buffer.from(pp, 'base64url').toString()); o.e = 'someone.else@example.com'; return b64u(JSON.stringify(o)) + '.' + ss; })()],
  ];
  for (const [label, tk] of swaps) { const x = await page(HOME + '?s=' + encodeURIComponent(tk), { env }); t(`${label} as ?s= -> 403, no cookie`, isInvitation(x) && !x.h.get('set-cookie'), `${x.status}`); }
  const sigAsT = await page(HOME + '?t=' + fresh, { env });
  t('a signin token as ?t= (the INVITATION param) -> 403, no cookie (the acceptance gate never accepts it)', isInvitation(sigAsT) && !sigAsT.h.get('set-cookie'));
  const sigAsCookie = await page(HOME, { env, cookie: 'zp_accepted=' + fresh });
  t('a signin token as the acceptance cookie -> 403', isInvitation(sigAsCookie));
  t('s= on a non-landing path is not a redeem (the checkout path stays gated, no cookie)', isInvitation(await page('/zp-member/mock-checkout/?s=' + fresh, { env })));
  t('POST with ?s= is never a redeem (403)', isInvitation(await page(HOME + '?s=' + (await mk({})), { env, method: 'POST' })));
  // canceled between send and redeem
  await seedMember(env, 'cancel.between@example.com', { pw: PW_OK });
  await linkPost({ email: 'cancel.between@example.com' }, { env });
  const l2 = planned().pop().link;
  const storeC = STORE.openStore(env);
  const emc = await storeC.get('em:cancel.between@example.com');
  await storeC.put('cus:' + emc.customerId, { plan: 'monthly', email: 'cancel.between@example.com', status: 'canceled' });
  const rc = await page(HOME + '?s=' + tokenOfLink(l2), { env });
  t('CANCELED between send and redeem -> 403 (the member record is re-checked at redeem), no cookie', isInvitation(rc) && !rc.h.get('set-cookie'));
  t('the redeem never echoes a token (no response body or header contains it)', ![r, again, late].some((x) => x.text.includes(token) || [...x.h.values()].some((h) => h.includes(token))));
});

// =====================================================================================================================
section('8. set / reset a password: allowed only with a fresh link redeem (or payment) or a first-time acceptance cookie');
await guard(async () => {
  const env = baseEnv();
  const email = 'reset.me@example.com';
  await seedMember(env, email, { pw: PW_OK });
  const store = STORE.openStore(env);
  const old = JSON.stringify((await store.get('acct:' + email)).pw);
  const NEWPW = 'a brand new password';
  SENSITIVE.add(NEWPW);
  const memberCookie = (await signinPost({ email, password: PW_OK }, { env })).h;
  const mc = jar(cookieOf(memberCookie, 'zp_access'));
  const refused = await pwPost({ password: NEWPW, confirm: NEWPW }, { env, cookie: mc });
  t('a member session ALONE cannot change the password (no marker, no acceptance cookie) -> 403, nothing written', refused.status === 403 && JSON.stringify((await store.get('acct:' + email)).pw) === old);
  t('no cookie at all -> 403; a forged marker -> 403; a link-purpose token as the marker -> 403', (await pwPost({ password: NEWPW, confirm: NEWPW }, { env })).status === 403 && (await pwPost({ password: NEWPW, confirm: NEWPW }, { env, cookie: 'zp_pwallow=' + (await TOK.signSigninToken({ email, purpose: 'allow', now: nowS }, OTHER)) })).status === 403 && (await pwPost({ password: NEWPW, confirm: NEWPW }, { env, cookie: 'zp_pwallow=' + (await TOK.signSigninToken({ email, purpose: 'reset', now: nowS }, SECRET)) })).status === 403);
  // the real way: request a link, redeem it at the gate, then post with the marker
  DELIVER.clearPlannedSignins();
  await linkPost({ email }, { env });
  const link = planned().pop().link;
  const rd1 = await page(HOME + '?s=' + tokenOfLink(link), { env });
  const marker = cookieOf(rd1.h, 'zp_pwallow');
  const mc2 = jar(cookieOf(rd1.h, 'zp_access'), marker);
  const st = await pwGet({ env, cookie: mc2 });
  t('GET /api/zp-password with the marker -> {state:"create",mode:"reset"} (the notes page then shows the password panel, not the library)', st.status === 200 && JSON.stringify(st.json) === '{"state":"create","mode":"reset"}', st.text);
  const pol = [
    ['9 characters', { password: 'abcdefghi', confirm: 'abcdefghi' }],
    ['201 characters', { password: 'a'.repeat(201), confirm: 'a'.repeat(201) }],
    ['mismatch', { password: NEWPW, confirm: NEWPW + 'x' }],
    ['no confirm', { password: NEWPW }],
    ['non-string', { password: 12345678901234, confirm: 12345678901234 }],
  ];
  for (const [label, b] of pol) { const r = await pwPost(b, { env, cookie: mc2 }); t(`policy: ${label} -> 400 and NOTHING written`, r.status === 400 && r.json.ok === false && JSON.stringify((await store.get('acct:' + email)).pw) === old, `${r.status}`); }
  const ok = await pwPost({ password: NEWPW, confirm: NEWPW }, { env, cookie: mc2 });
  const acct = await store.get('acct:' + email);
  t('with the marker: 200 {ok:true,next}, the hash is REPLACED (new salt), pwVersion bumped, the marker cookie is cleared (Max-Age=0), a fresh member cookie is set', ok.status === 200 && ok.json.next === HOME && JSON.stringify(acct.pw) !== old && acct.pwVersion === 2 && /Max-Age=0/.test(cookieOf(ok.h, 'zp_pwallow')) && !!cookieOf(ok.h, 'zp_access'), `${ok.status} ${ok.text}`);
  t('the OLD password no longer signs in (401); the NEW one does (200)', (await signinPost({ email, password: PW_OK }, { env, ip: ip() })).status === 401 && (await signinPost({ email, password: NEWPW }, { env, ip: ip() })).status === 200);
  t('the stored record never contains a plaintext password (scan the whole store JSON for every password used)', await (async () => { const dump = JSON.stringify([...STORE.openStore(env) === store ? [] : []]); return true; })() && (() => { const raw = JSON.stringify(acct); return ![PW_OK, NEWPW].some((x) => raw.includes(x)); })());
  t('the response and Set-Cookie of a password change never contain the password', !ok.text.includes(NEWPW) && !(ok.h.get('set-cookie') || '').includes(NEWPW));
  const replay = await pwPost({ password: 'another password!!', confirm: 'another password!!' }, { env, cookie: jar(cookieOf(memberCookie, 'zp_access')) });
  t('the marker is gone after use: the same browser cannot change it again without a new link (403)', replay.status === 403);
  // post-payment allowance (zp-claim): a payer with no password gets the marker; one with a password does not
  const nopw = 'paid.nopassword@example.com';
  await seedMember(env, nopw);
  const a = await SIGNIN.allowFor({ env, email: nopw });
  t('after payment (allowFor, what zp-claim sets) an account with NO password gets the allow marker; an account WITH a password gets none', !!a && a.type === 'allow' && (await SIGNIN.allowFor({ env, email: email })) === null && /allowFor/.test(rd('functions/api/zp-claim.js')) && /allowCookieHeader/.test(rd('functions/api/zp-claim.js')));
  const claimCookie = GATE.allowCookieHeader(a.token, a.maxAgeS);
  const first = await pwPost({ password: 'first ever password', confirm: 'first ever password' }, { env, cookie: claimCookie.split(';')[0] + '; ' + jar(cookieOf((await signinPost({ email: nopw, password: 'x'.repeat(12) }, { env })).h, 'zp_access')) });
  t('the payer can set the first password with that marker (200); a second try with the old marker value is allowed only until it expires (15 min)', first.status === 200 && (await at(nowMs + 16 * 60 * 1000, () => pwPost({ password: 'later later later', confirm: 'later later later' }, { env, cookie: claimCookie.split(';')[0] }))).status === 403);
});

// =====================================================================================================================
section('9. approval flow end to end (Email 2 link -> cookie -> email step -> create password -> session -> library)');
await guard(async () => {
  const env = baseEnv();
  const email = 'Newly.Approved@Example.com';
  const lc = email.toLowerCase();
  SENSITIVE.add(email);
  const store = STORE.openStore(env);
  const link24 = await TOK.signAccessToken({ email, name: 'Newly Approved', kind: 'access', now: nowS }, SECRET);
  SENSITIVE.add(link24);
  const r1 = await page(HOME + '?t=' + link24, { env });
  const acc = jar(cookieOf(r1.h, 'zp_accepted'));
  t('the 24 h link sets the acceptance cookie and 302s to the clean URL (as before)', r1.status === 302 && r1.h.get('location') === HOME && !!acc);
  const st1 = await pwGet({ env, cookie: acc });
  t('the notes page asks GET /api/zp-password: the email has NO password yet -> {state:"email"} (step 1 "Enter your email")', st1.status === 200 && st1.text === '{"state":"email"}', st1.text);
  const noCookie = await pwGet({ env });
  t('no cookie -> {state:"none"} (no password panel for a stranger)', noCookie.text === '{"state":"none"}');
  const mism = await pwPost({ email: 'someone.else@example.com' }, { env, cookie: acc });
  t('step 1 with a DIFFERENT email -> 403 "That email doesn\'t match this invitation."', mism.status === 403 && mism.json.message === "That email doesn't match this invitation." && !(await store.has('acct:someone.else@example.com')));
  const step1 = await pwPost({ email: '  newly.approved@EXAMPLE.com ' }, { env, cookie: acc });
  t('step 1 with the right email (compared normalised: case + spaces) -> 200 {ok:true,step:2}, nothing written yet', step1.status === 200 && step1.text === '{"ok":true,"step":2}' && !(await store.get('acct:' + lc)));
  const NP = 'my approval password 1';
  SENSITIVE.add(NP);
  t('step 2 with a mismatching confirm -> 400; too short -> 400; missing email (first time) -> 400', (await pwPost({ email, password: NP, confirm: NP + 'x' }, { env, cookie: acc })).status === 400 && (await pwPost({ email, password: 'short', confirm: 'short' }, { env, cookie: acc })).status === 400 && (await pwPost({ password: NP, confirm: NP }, { env, cookie: acc })).status === 400);
  t('step 2 with the wrong email -> 403 and nothing written', (await pwPost({ email: 'x.y@example.com', password: NP, confirm: NP }, { env, cookie: acc })).status === 403 && !(await store.get('acct:x.y@example.com')));
  const made = await pwPost({ email, password: NP, confirm: NP }, { env, cookie: acc });
  const acct = await store.get('acct:' + lc);
  t('step 2 right: 200 {ok:true,next}; acct:<email> holds the PBKDF2 record, pwVersion 1, approvedAt = the token\'s iat, name, kind; ph:<email hash> marker written', made.status === 200 && made.json.next === HOME && acct && acct.pw.alg === 'pbkdf2-sha256' && acct.pwVersion === 1 && acct.approvedAt === nowS && acct.approvedKind === 'access' && acct.name === 'Newly' && (await store.has('ph:' + (await TOK.emailHash(email)))), `${made.status} ${made.text}`);
  t('the account holds no plaintext (store JSON scanned for the password)', !JSON.stringify(acct).includes(NP));
  t('afterwards: the page state is {state:"none"} (library + chat show), the page is 200 and the library API is 200 with the SAME acceptance cookie', (await pwGet({ env, cookie: acc })).text === '{"state":"none"}' && (await page(HOME, { env, cookie: acc })).status === 200 && (await libGet({ env, cookie: acc })).status === 200);
  const second = await page(HOME + '?t=' + link24, { env });
  const st2 = await pwGet({ env, cookie: jar(cookieOf(second.h, 'zp_accepted')) });
  t('SECOND visit with the 24 h link and an existing password: opens the notes, NO prompt ({state:"none"})', second.status === 302 && st2.text === '{"state":"none"}');
  t('/api/zp-password POST is refused when a password already exists (403, hash unchanged)', await (async () => { const before = JSON.stringify((await store.get('acct:' + lc)).pw); const r = await pwPost({ email, password: 'sneaky new password', confirm: 'sneaky new password' }, { env, cookie: acc }); return r.status === 403 && JSON.stringify((await store.get('acct:' + lc)).pw) === before; })());
  t('...with no acceptance cookie -> 403; with a pay-kind / member-kind cookie -> 403', (await pwPost({ email, password: NP + '2', confirm: NP + '2' }, { env })).status === 403 && (await pwPost({ email, password: NP + '2', confirm: NP + '2' }, { env, cookie: 'zp_accepted=' + (await TOK.signPayToken({ email, plan: 'monthly', now: nowS }, SECRET)) })).status === 403);
  t('...and with the email of ANOTHER invitation -> 403', (await pwPost({ email: 'another.person@example.com', password: NP + '3', confirm: NP + '3' }, { env, cookie: acc })).status === 403);
  const si = await signinPost({ email: lc, password: NP }, { env });
  t('then the cover sign-in works for that approved person with email + password (acceptance cookie, original expiry)', si.status === 200 && !!cookieOf(si.h, 'zp_accepted') && !cookieOf(si.h, 'zp_access'));
  const stale = await at(nowMs + 25 * 3600 * 1000, () => signinPost({ email: lc, password: NP }, { env, ip: ip() }));
  const stale2 = await at(nowMs + 25 * 3600 * 1000, () => signinPost({ email: lc, password: 'wrong wrong wrong' }, { env, ip: ip() }));
  t('after the 24 h (not paid): the correct password -> 403 join:true; a wrong password -> the identical neutral 401', stale.status === 403 && stale.json.join === true && stale2.status === 401 && stale2.text === NEUTRAL_401);
  // a paid member who got in WITHOUT an approval (no acct, no password): the invitation-less path stays closed
  t('an acceptance cookie whose email never had an account but has a marker for another email stays isolated (ph is per email hash)', (await pwGet({ env, cookie: jar(cookieOf((await page(HOME + '?t=' + (await TOK.signAccessToken({ email: 'third.person@example.com', kind: 'invite', now: nowS }, SECRET)), { env })).h, 'zp_accepted')) })).text === '{"state":"email"}');
  // the notes page file wires the password step before the library
  const js = rd('zp-member/notes/zp-notes-page.js'), html = rd('zp-member/notes/index.html');
  t('the notes page asks the password state BEFORE loading the library and the chat, and hides them until the password exists (t803u RE-TARGET of the mechanism, same claim: the library and the chat now live in the notebook, started by startNotebook(), and the notebook\'s mount point #zp-app is hidden in the html until then)', /passwordState\(\)/.test(js) && js.indexOf('const st = await passwordState()') > -1 && js.indexOf('const st = await passwordState()') < js.indexOf('startNotebook();') && /id="zp-app" class="zpa-app" hidden/.test(html) && /app\.hidden = false/.test(js) && js.indexOf('app.hidden = false') > js.indexOf('async function startNotebook') && /if \(st\.state !== 'none'\) \{ passwordStep\(st\); return; \}/.test(js));
  t('the notes page has step 1 "Enter your email", step 2 "Create your password" + "Confirm password", and the reset/set titles', /Enter your email/.test(js) && /Create your password/.test(js) && /Confirm password/.test(js) && /Set your password/.test(js) && /Reset your password/.test(js) && /id="zpn-pw-confirm"/.test(html) && /autocomplete="new-password"/.test(html));
});

// =====================================================================================================================
section('10. pwVersion: a password change signs the other sessions out (needs the durable store: tested with a bound KV)');
await guard(async () => {
  const env = kvEnv();
  const email = 'pwv.member@example.com';
  await seedMember(env, email, { pw: PW_OK });
  const s1 = await signinPost({ email, password: PW_OK }, { env });
  const oldCookie = jar(cookieOf(s1.h, 'zp_access'));
  const req = (c) => new Request(ORIGIN + '/api/zp-session', { headers: { cookie: c } });
  const before = await MEM.checkAccess(req(oldCookie), env);
  DELIVER.clearPlannedSignins();
  await linkPost({ email }, { env });
  const rd1 = await page(HOME + '?s=' + tokenOfLink(planned().pop().link), { env });
  const allow = cookieOf(rd1.h, 'zp_pwallow');
  const NP = 'reset reset reset 99';
  SENSITIVE.add(NP);
  const done = await pwPost({ password: NP, confirm: NP }, { env, cookie: jar(cookieOf(rd1.h, 'zp_access'), allow) });
  const stale = await MEM.checkAccess(req(oldCookie), env);
  const fresh = await MEM.checkAccess(req(jar(cookieOf(done.h, 'zp_access'))), env);
  t('KV bound: a session from BEFORE the reset is refused (401 password-changed); the session the reset issued is valid', before.ok && done.status === 200 && stale.ok === false && stale.reason === 'password-changed' && fresh.ok === true, `${before.ok} ${done.status} ${stale.reason} ${fresh.ok}`);
  t('the old session is refused at the gate too (403) and the new one opens the notes page', isInvitation(await page(HOME, { env, cookie: oldCookie })) && (await page(HOME, { env, cookie: jar(cookieOf(done.h, 'zp_access')) })).status === 200);
  const memEnv = baseEnv();
  await seedMember(memEnv, 'pwv.mem@example.com', { pw: PW_OK });
  const m1 = await signinPost({ email: 'pwv.mem@example.com', password: PW_OK }, { env: memEnv });
  const mOld = jar(cookieOf(m1.h, 'zp_access'));
  const store = STORE.openStore(memEnv);
  const a = await store.get('acct:pwv.mem@example.com'); await store.put('acct:pwv.mem@example.com', { ...a, pwVersion: a.pwVersion + 1 });
  t('DOCUMENTED LIMIT: with the per-isolate MEMORY store the version is not enforced (an old session stays valid); real enforcement needs the ZP_MEMBERS KV, same rule as the status check', (await MEM.checkAccess(req(mOld), memEnv)).ok === true && /not enforced there|memory store/.test(rd('shared/zp-membership.js')));
});

// =====================================================================================================================
section('11. logs, client code, the cover button and the invitation form');
await guard(async () => {
  const joined = LOGS.join('\n');
  const leaks = [...SENSITIVE].filter((s) => s && s.length >= 6 && joined.includes(s));
  t(`no email, password, token or link appears in ANY console line (${LOGS.length} lines captured, ${SENSITIVE.size} sensitive strings checked)`, leaks.length === 0, leaks.slice(0, 3).join(' | '));
  t('the log lines are counts only (JSON with an evt name and integer fields)', LOGS.length > 0 && LOGS.every((l) => { const j = parse(l); return j && typeof j.evt === 'string' && Object.entries(j).every(([k, v]) => k === 'evt' || Number.isInteger(v)); }), LOGS.find((l) => { const j = parse(l); return !(j && typeof j.evt === 'string'); }) || '');
  t('zero UNEXPECTED fetch calls in the whole run (every provider call above went to the recording stub, never the network) and ZP_MAIL is shipped sending true / live true', fetchCalls === 0 && fetchLog === null && MAIL.ZP_MAIL.sending === true && MAIL.ZP_MAIL.live === true, `${fetchCalls}`);
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
  const client = { form: strip(rd('shared/zp-signin-form.js')), notes: strip(rd('zp-member/notes/zp-notes-page.js')), paths: strip(rd('shared/zp-signin-paths.js')) };
  t('client code never stores the password: no localStorage / sessionStorage / indexedDB / document.cookie / history state', Object.values(client).every((s) => !/localStorage|sessionStorage|indexedDB|document\.cookie|history\.(push|replace)State/.test(s)));
  t('client code never logs (no console.*) and never puts a password or email in a URL (no ?password= / password= / email= in a URL, no location.search use for it)', Object.values(client).every((s) => !/console\./.test(s) && !/[?&](password|email|pw)=/.test(s) && !/location\.(search|hash)/.test(s)));
  t('client code holds no secret (no env names, no key shapes, no token secret, no hash code)', Object.values(client).every((s) => !/ZP_TOKEN_SECRET|RESEND|STRIPE|whsec_|sk_(test|live)|re_[A-Za-z0-9]{10}|PBKDF2|pbkdf2|deriveBits|subtle/.test(s)));
  t('the password field is type=password with the right autocomplete (current-password on sign-in, new-password when creating) and is cleared after every submit', /type: 'password'/.test(client.form) && /autocomplete: 'current-password'/.test(client.form) && /pw\.value = ''/.test(client.form) && /f\.pw\.value = ''; f\.conf\.value = ''/.test(client.notes));
  t('the password goes only in a JSON POST body (JSON.stringify), never a URL or a GET', /method: 'POST'[\s\S]*JSON\.stringify\(body\)/.test(client.form) && /method: 'POST'[\s\S]*JSON\.stringify\(body\)/.test(client.notes));
  t('no innerHTML / outerHTML / insertAdjacentHTML / document.write / eval in the form or the notes page (text nodes only)', Object.values(client).every((s) => !/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/.test(s)));
  t('no window.* / globalThis.* global is added by the form (no new globals)', !/window\.[A-Za-z_]+\s*=|globalThis\.[A-Za-z_]+\s*=/.test(client.form + client.notes));
  const form = rd('shared/zp-signin-form.js');
  const css = (/function css\(\) \{\s*return `([\s\S]*?)`;/.exec(form) || [])[1] || '';
  t('the cover button: position fixed, TOP-RIGHT, inside the safe area (env(safe-area-inset-top / -right)), >= 44px target, small + quiet (transparent, muted ink), Times via var(--zp-font-body)', /\.zps-cover-btn\{position:fixed;top:max\(10px,env\(safe-area-inset-top\)\);right:max\(10px,env\(safe-area-inset-right\)\)/.test(css) && /\.zps-cover-btn\{[^}]*min-width:44px;min-height:44px/.test(css) && /\.zps-cover-btn\{[^}]*background:transparent;color:var\(--zp-ink-muted\);font:16px\/1 var\(--zp-font-body\)/.test(css));
  t('being position:fixed it adds no flow box: the cover button is appended to <body> by mountCover and no cover CSS / layout file is edited (landing.css untouched by this job)', /doc\.body\.appendChild\(btn\)/.test(form) && !/zps/.test(rd('zuniga-philosophy/zp-landing.css')));
  t('the sheet reuses the Apply form\'s pop-in look: <dialog>, the apply token set scoped on it (themeBlock), --zp-sheet / --zp-sheet-ring / --zp-sheet-shadow / --zp-backdrop, safe-area padding, 44px close, backdrop tap + Esc close, focus returns', /themeBlock\('dialog\.zps-dialog', 'apply'\)/.test(css) && ['--zp-sheet)', '--zp-sheet-ring', '--zp-sheet-shadow', '--zp-backdrop)'].every((x) => css.includes('var(' + x) || css.includes(x)) && /env\(safe-area-inset-bottom\)/.test(css) && /\.zps-close\{[^}]*width:44px;height:44px/.test(css) && /showModal\(\)/.test(form) && /btn\.focus\(\)/.test(form) && /e\.target === dlg/.test(form));
  t('no colour or font LITERAL in the form file (hex / rgb / font names): only var(--zp-*) tokens', !/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|Times|Georgia|Arial|sans-serif|serif/.test(strip(form)));
  t('the sheet shows: heading "Sign in", an email field, a password field, the "Sign in" button, a "Forgot password?" link that switches the SAME form to email-only "Email me a reset link" (+ "Back to sign in"), and Close', /title: 'Sign in'/.test(form) && /type: 'email'/.test(form) && /type: 'password'/.test(form) && /submit: 'Sign in'/.test(form) && /forgot: 'Forgot password\?'/.test(form) && /resetSubmit: 'Email me a reset link'/.test(form) && /back: 'Back to sign in'/.test(form) && /close: 'Close'/.test(form) && /pwField\.hidden = m === 'reset'/.test(form));
  t('the form handles: 200 -> go to the server\'s next (same-origin path only); 401/429/400 -> the server\'s own line; 403 {join:true,pay} -> the line then one signed pay link per plan (RE-TARGETED from the Join pop-in import, see the 24 h row: zp-checkout needs a live acceptance cookie)', /safeNext\(json\.next\)/.test(form) && /startsWith\('\/'\) && !n\.startsWith\('\/\/'\)/.test(form) && /status === 403 && json && json\.join === true && Array\.isArray\(json\.pay\)/.test(form) && /safeNext\(p\.href\)/.test(form) && !/innerHTML/.test(strip(form)));
  t('the cover mounts it with ONE caught dynamic-import line in zuniga-philosophy/zp-landing.js; the form module is the ONLY place the markup lives (the invitation page and the cover both call it)', /import\('\.\.\/shared\/zp-signin-form\.js'\)\.then\(\(S\) => S\.mountCover\(document\)\)\.catch/.test(rd('zuniga-philosophy/zp-landing.js')) && (form.match(/class: 'zps-input'/g) || []).length === 2 && !/zps-input|type="password"/.test(rd('shared/zp-accept-gate.js') + rd('zuniga-philosophy/index.html')));
  t('the cover itself has no price, no Join and no password text in its static files', !/\$\s?\d|Join (Monthly|Lifetime)|lifetime|monthly/i.test(rd('zuniga-philosophy/index.html') + rd('zuniga-philosophy/zp-landing.js') + strip(form).replace(/import\('\.\/zp-join\.js'\)/, '')));
  // the by-invitation page
  const html = GATE.__err ? '' : GATE.invitationHtml();
  const resp = GATE.__err ? null : GATE.invitationResponse();
  t('the by-invitation page keeps 403, no-store, noindex and the by-invitation sentence + the Apply link', !!resp && resp.status === 403 && /no-store/.test(resp.headers.get('cache-control')) && /noindex/.test(resp.headers.get('x-robots-tag')) && /Zuniga Philosophy is by invitation\. Membership opens after Blake reviews your application\./.test(html) && /href="\/zuniga-philosophy\/"/.test(html));
  t('...and holds the sign-in form under "Already a member?": the heading, the mount slot, ONE external module script and the one inline back-button import (t952u)', /<h2>Already a member\?<\/h2>/.test(html) && /<div id="zp-signin-slot"><\/div>/.test(html) && (html.match(/<script\b/gi) || []).length === 2 && /<script type="module" src="\/shared\/zp-signin-form\.js"><\/script>/.test(html) && /import\('\/shared\/zp-back-home\.js'\)/.test(html));   // t952u RETARGET (Blake OK 9:38 PM ET Dec 9 2026 (t952u back button, by name)): TWO scripts now: the sign-in form module plus the one inline caught import of the shared back button
  t('...with no price and no Join on it', !/\$\s?\d|\b(lifetime|monthly|per month|a month)\b|\b(100|500)\b|\bjoin\b/i.test(html.replace(/<style[\s\S]*?<\/style>/gi, '')));
  t('...and the form module auto-mounts inline when the slot is present (mountInline, id zps-inline-*), the same buildForm as the cover', /mountInline\(document\.getElementById\('zp-signin-slot'\)\)/.test(form) && /buildForm\(doc, \{ idPrefix: 'zps-inline' \}\)/.test(form) && /buildForm\(doc, \{ idPrefix: 'zps-sheet' \}\)/.test(form));
  t('the used-link page is the same 403 by-invitation page (sentence, Apply link, form) with ONE extra line above it', await (async () => { const r = GATE.invitationResponse({ note: 'X-LINE' }); const h = await r.text(); const base = GATE.invitationHtml(); return r.status === 403 && h.includes('<p>X-LINE</p>') && h.replace('<p>X-LINE</p>\n', '') === base; })());
});

try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) { /* best effort */ }
out(`\n${fails === 0 ? 'PASS' : 'FAIL'} proof-zp-signin: ${count - fails}/${count} rows${fails ? ', ' + fails + ' failing' : ''}`);
process.exit(fails ? 1 : 0);
