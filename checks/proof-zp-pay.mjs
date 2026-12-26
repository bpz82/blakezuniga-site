#!/usr/bin/env node
// proof-zp-pay (WB-38, Blake 9:18 PM ET Dec 2 2026: Stripe checkout in TEST MODE for Zuniga Philosophy, preview only;
// $100 a month subscription + $500 lifetime one-time; built against a MOCK Stripe layer behind ONE flag).
// THE GOAL as behaviour (bylaw 13). Calls the REAL Pages Function handlers (onRequest* exports) with real Request objects in Node:
//   (1) a non-member cannot fetch notes (and the notes data is reachable only through the gate: sentinel in no static file),
//   (2) a mock-paid user can (checkout -> mock pay -> Stripe-format signed webhook through the SAME webhook handler + verifier ->
//       membership recorded -> claim sets the cookie -> notes 200), for 'monthly' and 'lifetime'; a 24 h trial token opens notes and
//       24 h + 1 s later it does not,
//   (3) tampered tokens / webhooks are rejected and a rejected webhook records NOTHING (store snapshot unchanged); idempotent replay.
// Plus: the Stripe provider's exact form fields against a fake fetch (no network), the test-mode guard (live keys refused), the
// pop-out switches (PAY.enabled false, JOIN.enabled false) on temp copies, the Join buttons module on a fake DOM, and a secret scan.
// NO NETWORK: globalThis.fetch is a spy that records every call and never connects; net.Socket connect is trapped. Any real-host
// attempt FAILS the proof. All secrets below are obviously fake proof-only strings, built by concatenation so no file holds a
// secret-shaped literal.
// Usage: node checks/proof-zp-pay.mjs [root]   (root defaults to the repo root). Exit 0 = every assertion passed, 1 = any failure.
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(HERE, '..'));
let fails = 0, passes = 0;
const ok = (name, cond, extra = '') => { if (cond) passes++; else fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); return !!cond; };
const section = (s) => console.log(`\n== ${s}`);
const safe = async (fn) => { try { return await fn(); } catch (e) { return { __err: e }; } };
const errMsg = (r) => (r && r.__err ? String(r.__err && r.__err.message || r.__err).slice(0, 160) : '');
const imp = async (rel, base = root) => { try { return await import(pathToFileURL(path.join(base, rel)).href); } catch (e) { return { __err: e }; } };

// ---------------- network guard ----------------
const netAttempts = [];
const realConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...a) { netAttempts.push(JSON.stringify(a[0]).slice(0, 120)); throw new Error('proof-zp-pay: network blocked'); };
const spyCalls = [];
const spyFetch = async (input, init) => { spyCalls.push(String(input && input.url ? input.url : input)); throw new Error('proof-zp-pay: fetch blocked (no real host may be contacted)'); };
globalThis.fetch = spyFetch;
// a fake Stripe API: answers in-process, records every request, never connects
function fakeStripe(responder) {
  const calls = [];
  const f = async (input, init = {}) => {
    const url = String(input && input.url ? input.url : input);
    const headers = new Headers(init.headers || {});
    const body = init.body == null ? '' : String(init.body);
    calls.push({ url, method: (init.method || 'GET').toUpperCase(), headers, body, form: new URLSearchParams(body) });
    const r = responder(calls[calls.length - 1]);
    return new Response(JSON.stringify(r.body), { status: r.status || 200, headers: { 'content-type': 'application/json' } });
  };
  f.calls = calls;
  return f;
}

// ---------------- fake KV (the ZP_MEMBERS binding shape: get(key) -> string|null, put(key, string)) ----------------
class FakeKV {
  constructor() { this.map = new Map(); }
  async get(k) { return this.map.has(k) ? this.map.get(k) : null; }
  async put(k, v) { this.map.set(k, String(v)); }
  snap() { return JSON.stringify([...this.map.entries()].sort()); }
}

// ---------------- independent re-implementations (node:crypto) used to forge / sign test inputs ----------------
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const hmacB64u = (secret, msg) => crypto.createHmac('sha256', secret).update(msg).digest('base64url');
const hmacHex = (secret, msg) => crypto.createHmac('sha256', secret).update(msg).digest('hex');
const forgeToken = (secret, payload) => { const p = b64u(JSON.stringify(payload)); return p + '.' + hmacB64u(secret, p); };
const stripeSig = (secret, ts, raw) => `t=${ts},v1=${hmacHex(secret, `${ts}.${raw}`)}`;
const flipChar = (s, i) => s.slice(0, i) + (s[i] === 'A' ? 'B' : 'A') + s.slice(i + 1);

// fake, obviously-not-real values; split so no file carries a secret-shaped literal
const FAKE_TEST_KEY = 'sk_' + 'test_' + 'proofOnlyFakeKeyNotReal000';
const FAKE_LIVE_KEY = 'sk_' + 'live_' + 'proofOnlyFakeKeyNotReal000';
const FAKE_LIVE_RKEY = 'rk_' + 'live_' + 'proofOnlyFakeKeyNotReal000';
const FAKE_STRIPE_WH = 'proof-only-fake-stripe-webhook-secret-0000';
const FAKE_TOKEN_SECRET = 'proof-only-fake-token-secret-0123456789abcdef';

// ---------------- modules under test ----------------
const C = await imp('shared/zp-pay-config.js');
const M = await imp('shared/zp-membership.js');
const ST = await imp('shared/zp-member-store.js');
const PS = await imp('shared/zp-pay-provider-stripe.js');
const PM = await imp('shared/zp-pay-provider-mock.js');
const J = await imp('shared/zp-join.js');
const D = await imp('functions/_lib/zp-notes-data.js');
const AT = await imp('shared/zp-access-token.js'); // Job 4: the acceptance token that /api/zp-checkout now requires
const H = {};
for (const n of ['zp-checkout', 'zp-webhook', 'zp-claim', 'zp-mock-pay', 'zp-notes', 'zp-session']) H[n] = await imp(`functions/api/${n}.js`);

section('0. modules load (Node 24, ES modules, no npm packages)');
for (const [n, m] of Object.entries({ 'shared/zp-pay-config.js': C, 'shared/zp-membership.js': M, 'shared/zp-member-store.js': ST, 'shared/zp-pay-provider-stripe.js': PS, 'shared/zp-pay-provider-mock.js': PM, 'shared/zp-join.js': J, 'functions/_lib/zp-notes-data.js': D })) ok(`${n} imports`, !m.__err, errMsg(m));
for (const [n, m] of Object.entries(H)) ok(`functions/api/${n}.js imports and exports an onRequest* handler`, !m.__err && Object.keys(m).some((k) => /^onRequest(Get|Post)?$/.test(k)), errMsg(m) || Object.keys(m).join(','));
const SENTINEL = D.ZP_NOTES_SENTINEL;
ok('notes data exports a unique sentinel string (>= 16 chars) and exactly 3 notes marked SAMPLE NOTE', typeof SENTINEL === 'string' && SENTINEL.length >= 16 && Array.isArray(D.ZP_NOTES_SAMPLE && D.ZP_NOTES_SAMPLE.notes) && D.ZP_NOTES_SAMPLE.notes.length === 3 && D.ZP_NOTES_SAMPLE.notes.every((n) => /SAMPLE NOTE/.test(n.text) && n.text.includes(SENTINEL)), String(SENTINEL));

// ---------------- helpers to call handlers ----------------
const ORIGIN_DEV = 'http://localhost:8788';
const ORIGIN_PREVIEW = 'https://bz-zp-preview.pages.dev';
const ctx = (request, env) => ({ request, env, params: {}, data: {}, waitUntil() {}, next: async () => new Response('next', { status: 599 }), functionPath: new URL(request.url).pathname });
async function call(mod, method, url, env, { headers = {}, body } = {}) {
  const fnName = 'onRequest' + method[0] + method.slice(1).toLowerCase();
  const fn = mod && (mod[fnName] || mod.onRequest);
  if (typeof fn !== 'function') return { status: -1, text: '', headers: new Headers(), json: null, err: 'no handler ' + fnName };
  // MEASUREMENT CHANGE (Job 4 Step 2, payment only after acceptance): old bound = checkout was called with NO acceptance cookie and env as given.
  // New = every call to the checkout handler through this helper PRESENTS a valid acceptance cookie (signed with the env's own strong
  // ZP_TOKEN_SECRET, else a throwaway one added to the env for that call; the pay logic never reads it), so every checkout row still measures
  // the same pay behaviour. The REFUSAL (no cookie -> 403) is pinned by checks/proof-zp-accept-gate.mjs section 6, not weakened here.
  if (mod === H['zp-checkout'] && !AT.__err) {
    const strong = env && typeof env.ZP_TOKEN_SECRET === 'string' && env.ZP_TOKEN_SECRET.length >= 32;
    const sec = strong ? env.ZP_TOKEN_SECRET : 'proof-accept-throwaway-secret-0123456789abcdef';
    env = { ...env, ZP_TOKEN_SECRET: sec };
    const tok = await AT.signAccessToken({ email: 'reader@example.com', kind: 'access', now: Math.floor(Date.now() / 1000) }, sec);
    headers = { ...headers, cookie: 'zp_accepted=' + tok };
  }
  const req = new Request(url, { method, headers, body });
  try {
    const res = await fn(ctx(req, env));
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (_) { }
    return { status: res.status, text, headers: res.headers, json };
  } catch (e) { return { status: -2, text: '', headers: new Headers(), json: null, err: String(e && e.message || e) }; }
}
const getNotes = (env, headers = {}, origin = ORIGIN_DEV) => call(H['zp-notes'], 'GET', origin + '/api/zp-notes', env, { headers });
const cookieFrom = (r) => { const sc = r.headers.get('set-cookie') || ''; return sc.split(';')[0]; };
const tokenOfCookie = (c) => c.slice(c.indexOf('=') + 1);
const noSentinel = (r) => typeof SENTINEL === 'string' && SENTINEL.length >= 16 && !r.text.includes(SENTINEL) && !r.text.includes('SAMPLE NOTE');
const denied = (r) => r.status === 401 || r.status === 403;

const kv = new FakeKV();
const envMock = { ZP_MEMBERS: kv }; // default mode (PAY.mode = 'mock'), no ZP_TOKEN_SECRET -> the mock-only secret
const mockSecret = await safe(() => PM.mockOnlySecret(envMock));
const mockWhR = await safe(() => PM.mockWebhookSecret(envMock));
const mockWhOk = typeof mockWhR === 'string' && mockWhR.length >= 16;
const mockWh = mockWhOk ? mockWhR : 'placeholder-when-the-module-is-missing'; // keeps the run going so every line prints a verdict
const COOKIE = C.COOKIE_NAME;
const now = Date.now(), nowS = Math.floor(now / 1000);

// =====================================================================================================================
section('1. A NON-MEMBER CANNOT FETCH NOTES (GET /api/zp-notes -> 401/403, body has none of the notes)');
const memberPayload = (o = {}) => ({ v: 1, kind: 'member', plan: 'monthly', sub: 'cus_proof_member', iat: nowS - 60, exp: nowS + 3600, mode: 'mock', ...o });
const expiredMember = await safe(() => M.issueAccessToken(envMock, { kind: 'member', plan: 'monthly', sub: 'cus_proof_old' }, now - 400 * 86400 * 1000));
const expiredTrial = await safe(() => M.issueAccessToken(envMock, { kind: 'trial', email: 'reader@example.com' }, now - (86400 + 1) * 1000));
const otherKind = typeof mockSecret === 'string' ? forgeToken(mockSecret, memberPayload({ kind: 'invite' })) : 'x.y';
const nonMember = [
  ['no cookie, no token', {}],
  ['empty cookie value', { cookie: `${COOKIE}=` }],
  ['empty Bearer token', { authorization: 'Bearer ' }],
  ['garbage cookie', { cookie: `${COOKIE}=not-a-token` }],
  ['garbage Bearer', { authorization: 'Bearer %%%.$$$' }],
  ['two-part garbage', { cookie: `${COOKIE}=aGVsbG8.d29ybGQ` }],
  ['expired member token (issued 400 days ago)', { cookie: `${COOKIE}=${expiredMember}` }],
  ['expired trial token (issued 24 h + 1 s ago)', { authorization: `Bearer ${expiredTrial}` }],
  ["correctly signed token of another kind ('invite')", { cookie: `${COOKIE}=${otherKind}` }],
  ['wrong cookie name carrying a valid-shaped token', { cookie: `zp_other=${otherKind}` }],
];
for (const [label, headers] of nonMember) {
  const r = await getNotes(envMock, headers);
  ok(`(1) ${label} -> 401/403, no notes text in the body`, denied(r) && noSentinel(r), `status ${r.status}${r.err ? ' ' + r.err : ''}`);
}
const r1 = await getNotes(envMock, {});
ok('(1) denial response is JSON, Cache-Control: no-store', /no-store/.test(r1.headers.get('cache-control') || '') && /application\/json/.test(r1.headers.get('content-type') || ''), r1.headers.get('cache-control') || 'none');

// static files: the notes data is only reachable through the gate
const SKIP_DIRS = new Set(['functions', 'checks', 'module-system-notes', '.git', '.scratch', 'node_modules', 'retired']);
const staticFiles = [];
(function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (rel === '' && SKIP_DIRS.has(e.name)) continue;
    if (e.name === '.git') continue;
    const p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) walk(p, r); else if (e.isFile()) staticFiles.push(r);
  }
})(root, '');
const leaks = typeof SENTINEL === 'string' && SENTINEL.length >= 16 ? staticFiles.filter((f) => fs.readFileSync(path.join(root, f)).includes(SENTINEL)) : ['(no sentinel)'];
ok(`(1) notes sentinel appears in NO static file outside functions/ (${staticFiles.length} files scanned)`, leaks.length === 0, leaks.join(' '));
const dataImporters = [];
(function walkF(dir, rel) { if (!fs.existsSync(dir)) return; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name), r = rel + '/' + e.name; if (e.isDirectory()) walkF(p, r); else if (/zp-notes-data/.test(fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')) && !/zp-notes-data\.js$/.test(r)) dataImporters.push(r); } })(path.join(root, 'functions'), 'functions');
ok('(1) functions/_lib/zp-notes-data.js is imported ONLY by functions/api/zp-notes.js', dataImporters.length === 1 && dataImporters[0] === 'functions/api/zp-notes.js', dataImporters.join(' ') || 'none');
const notesSrc = (() => { try { return fs.readFileSync(path.join(root, 'functions/api/zp-notes.js'), 'utf8'); } catch { return ''; } })();
ok('(1) zp-notes.js calls checkAccess before it touches the notes data', notesSrc.indexOf('checkAccess(') > 0 && notesSrc.indexOf('checkAccess(') < notesSrc.lastIndexOf('ZP_NOTES_SAMPLE'), '');

// =====================================================================================================================
section('2. A MOCK-PAID USER CAN (checkout -> mock pay -> signed webhook -> recorded -> claim cookie -> notes 200)');
async function paidFlow(plan) {
  const out = {};
  const co = await call(H['zp-checkout'], 'POST', ORIGIN_DEV + '/api/zp-checkout', envMock, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan }) });
  out.co = co;
  ok(`(2 ${plan}) POST /api/zp-checkout -> 200 {url} to the mock checkout page, X-ZP-Pay-Mode: mock, no-store`, co.status === 200 && co.json && typeof co.json.url === 'string' && co.json.url.startsWith('/zp-member/mock-checkout/?session=cs_mock_') && co.headers.get('x-zp-pay-mode') === 'mock' && /no-store/.test(co.headers.get('cache-control') || ''), `status ${co.status} ${co.text.slice(0, 120)}${co.err || ''}`);
  const session = co.json && co.json.url ? new URL(co.json.url, ORIGIN_DEV).searchParams.get('session') : null;
  // claiming BEFORE paying is refused
  const early = await call(H['zp-claim'], 'GET', ORIGIN_DEV + '/api/zp-claim?session_id=' + encodeURIComponent(session || 'cs_mock_x.y'), envMock);
  ok(`(2 ${plan}) claim of the UNPAID session -> refused (402/403), no cookie`, (early.status === 402 || early.status === 403) && !early.headers.get('set-cookie'), `status ${early.status}`);
  const before = kv.snap();
  const pay = await call(H['zp-mock-pay'], 'POST', ORIGIN_DEV + '/api/zp-mock-pay', envMock, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session }) });
  ok(`(2 ${plan}) POST /api/zp-mock-pay -> 200 {session_id, url: /zp-member/success/?session_id=...}`, pay.status === 200 && pay.json && /^cs_mock_/.test(pay.json.session_id || '') && pay.json.url === '/zp-member/success/?session_id=' + encodeURIComponent(pay.json.session_id), `status ${pay.status} ${pay.text.slice(0, 160)}${pay.err || ''}`);
  const after = kv.snap();
  const recs = [...kv.map.entries()].filter(([k]) => !before.includes(JSON.stringify(k))).map(([k, v]) => [k, (() => { try { return JSON.parse(v); } catch { return v; } })()]);
  const memberRec = recs.find(([k, v]) => /^cus:/.test(k) && v && v.plan === plan && v.status === 'active');
  ok(`(2 ${plan}) membership recorded by the webhook: a cus:<customer> record {plan:'${plan}', status:'active', lastEventId evt_...} + a cs:<session> record + an evt:<id> idempotency key`, after !== before && !!memberRec && /^evt_/.test(memberRec[1].lastEventId || '') && recs.some(([k]) => /^cs:/.test(k)) && recs.some(([k]) => /^evt:evt_/.test(k)), recs.map(([k]) => k).join(' '));
  const claim = await call(H['zp-claim'], 'GET', ORIGIN_DEV + '/api/zp-claim?session_id=' + encodeURIComponent(pay.json && pay.json.session_id || ''), envMock);
  const sc = claim.headers.get('set-cookie') || '';
  ok(`(2 ${plan}) GET /api/zp-claim?session_id=<paid> -> 200 JSON {member:true, plan} + Set-Cookie ${COOKIE}=...; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age`, claim.status === 200 && claim.json && claim.json.member === true && claim.json.plan === plan && sc.startsWith(COOKIE + '=') && /;\s*HttpOnly/i.test(sc) && /;\s*Secure/i.test(sc) && /;\s*SameSite=Lax/i.test(sc) && /;\s*Path=\//.test(sc) && /;\s*Max-Age=\d+/.test(sc), `status ${claim.status} ${sc.replace(/=[^;]+/, '=<token>')}`);
  ok(`(2 ${plan}) the claim response body never contains the token`, !!sc && !claim.text.includes(tokenOfCookie(cookieFrom(claim))), '');
  const cookie = cookieFrom(claim);
  const notes = await getNotes(envMock, { cookie });
  ok(`(2 ${plan}) GET /api/zp-notes with that cookie -> 200 with the sample notes (sentinel present, 3 notes)`, notes.status === 200 && notes.text.includes(SENTINEL) && notes.json && Array.isArray(notes.json.notes) && notes.json.notes.length === 3, `status ${notes.status}`);
  const sess = await call(H['zp-session'], 'GET', ORIGIN_DEV + '/api/zp-session', envMock, { headers: { cookie } });
  ok(`(2 ${plan}) GET /api/zp-session -> {member:true, kind:'member', plan:'${plan}', expiresAt}, never the token`, sess.status === 200 && sess.json && sess.json.member === true && sess.json.kind === 'member' && sess.json.plan === plan && typeof sess.json.expiresAt === 'number' && !sess.text.includes(tokenOfCookie(cookie)), sess.text.slice(0, 120));
  out.cookie = cookie; out.paidSession = pay.json && pay.json.session_id; out.memberRec = memberRec;
  return out;
}
const monthly = await paidFlow('monthly');
const lifetime = await paidFlow('lifetime');
const sess0 = await call(H['zp-session'], 'GET', ORIGIN_DEV + '/api/zp-session', envMock);
ok('(2) GET /api/zp-session without a cookie -> {member:false}', sess0.status === 200 && sess0.json && sess0.json.member === false, sess0.text.slice(0, 80));

// the mock pay goes through the SAME webhook handler + verifier the Stripe path uses
const mockPaySrc = (() => { try { return fs.readFileSync(path.join(root, 'functions/api/zp-mock-pay.js'), 'utf8'); } catch { return ''; } })();
ok('(2) zp-mock-pay.js delivers the event through the exported onRequestPost of ./zp-webhook.js (import + call)', /import\s*\{\s*onRequestPost\s+as\s+\w+\s*\}\s*from\s*'\.\/zp-webhook\.js'/.test(mockPaySrc) || /import\s*\{[^}]*onRequestPost[^}]*\}\s*from\s*'\.\/zp-webhook\.js'/.test(mockPaySrc));
ok('(2) mock provider verifies with the Stripe provider\'s verifier and maps events with the Stripe provider\'s mapper (same functions)', !PM.__err && !PS.__err && PM.verifyStripeSignature === PS.verifyStripeSignature && PM.eventToMembership === PS.eventToMembership && typeof PS.verifyStripeSignature === 'function');
const mockSrc = (() => { try { return fs.readFileSync(path.join(root, 'shared/zp-pay-provider-mock.js'), 'utf8'); } catch { return ''; } })();
ok("(2) the mock webhook header is built with the Stripe scheme owner (stripe provider signedPayload), 't=<ts>,v1=<hex>'", /signedPayload\(/.test(mockSrc) && /'t=' \+|`t=\$\{/.test(mockSrc));

// trial token: 24 h exactly
const trialNow = await safe(() => M.issueAccessToken(envMock, { kind: 'trial', email: 'reader@example.com' }));
const rT = await getNotes(envMock, { authorization: `Bearer ${trialNow}` });
ok('(2) a fresh trial token from issueAccessToken(env,{kind:\'trial\'}) opens notes (Bearer) -> 200', rT.status === 200 && rT.text.includes(SENTINEL), `status ${rT.status}`);
const rTc = await getNotes(envMock, { cookie: `${COOKIE}=${trialNow}` });
ok('(2) the same trial token as the cookie -> 200', rTc.status === 200 && rTc.text.includes(SENTINEL), `status ${rTc.status}`);
const trialJustIn = await safe(() => M.issueAccessToken(envMock, { kind: 'trial', email: 'reader@example.com' }, now - (86400 - 5) * 1000));
const rTin = await getNotes(envMock, { authorization: `Bearer ${trialJustIn}` });
ok('(2) a trial token issued 24 h - 5 s ago still opens notes', rTin.status === 200, `status ${rTin.status}`);
const rTout = await getNotes(envMock, { authorization: `Bearer ${expiredTrial}` });
ok('(2) a trial token issued 24 h + 1 s ago does NOT (401)', rTout.status === 401 && noSentinel(rTout), `status ${rTout.status}`);
const t0 = 1_800_000_000_000;
const tT = await safe(() => M.issueAccessToken(envMock, { kind: 'trial', email: 'reader@example.com' }, t0));
const vIn = await safe(() => M.verifyAccessToken(envMock, tT, t0 + 86400 * 1000 - 1000));
const vOut = await safe(() => M.verifyAccessToken(envMock, tT, t0 + 86400 * 1000 + 1000));
ok('(2) verifyAccessToken at issue + 24 h - 1 s: ok; at issue + 24 h + 1 s: rejected (expired)', vIn && vIn.ok === true && vIn.kind === 'trial' && vOut && vOut.ok === false && /expir/.test(vOut.reason || ''), `${JSON.stringify(vIn)} / ${JSON.stringify(vOut)}`);
ok('(2) trial TTL = 24 h in the config (the one owner)', !C.__err && C.TTL && C.TTL.trialS === 86400, String(C.TTL && C.TTL.trialS));

// =====================================================================================================================
section('3a. TAMPERED TOKENS ARE REJECTED AT THE GATE');
const good = tokenOfCookie(monthly.cookie || '=x.y');
const [gp, gs] = good.split('.');
const gPayload = (() => { try { return JSON.parse(Buffer.from(gp, 'base64url').toString()); } catch { return {}; } })();
const reb = (o) => b64u(JSON.stringify({ ...gPayload, ...o })) + '.' + gs; // payload changed, old signature kept (replay)
const tampered = [
  ['one char of the payload flipped', flipChar(gp, Math.floor(gp.length / 2)) + '.' + gs],
  ['one char of the signature flipped', gp + '.' + flipChar(gs, Math.floor(gs.length / 2))],
  ["replayed under a different kind ('trial')", reb({ kind: 'trial' })],
  ["replayed under a different plan ('lifetime')", reb({ plan: 'lifetime' })],
  ['replayed with a later expiry (+1 year)', reb({ exp: (gPayload.exp || 0) + 365 * 86400 })],
  ['truncated (last 5 chars cut)', good.slice(0, -5)],
  ['truncated to the payload only', gp],
  ['payload + dot only', gp + '.'],
  ['signed with the WRONG secret', forgeToken('wrong-secret-' + 'x'.repeat(40), gPayload)],
  ['signed with the right secret but v: 2', typeof mockSecret === 'string' ? forgeToken(mockSecret, { ...gPayload, v: 2 }) : 'x.y'],
  ['signed with the right secret but iat 10 min in the future', typeof mockSecret === 'string' ? forgeToken(mockSecret, { ...gPayload, iat: nowS + 600, exp: nowS + 3600 }) : 'x.y'],
  ["signed with the right secret but mode 'stripe' (mode mismatch)", typeof mockSecret === 'string' ? forgeToken(mockSecret, { ...gPayload, mode: 'stripe' }) : 'x.y'],
  ['signed with the right secret but an unknown plan', typeof mockSecret === 'string' ? forgeToken(mockSecret, { ...gPayload, plan: 'weekly' }) : 'x.y'],
];
ok('(3a) the good member token itself opens notes (control)', (await getNotes(envMock, { cookie: `${COOKIE}=${good}` })).status === 200);
for (const [label, tok] of tampered) {
  const rc = await getNotes(envMock, { cookie: `${COOKIE}=${tok}` });
  const rb = await getNotes(envMock, { authorization: `Bearer ${tok}` });
  ok(`(3a) ${label} -> rejected (cookie and Bearer)`, denied(rc) && denied(rb) && noSentinel(rc) && noSentinel(rb), `status ${rc.status}/${rb.status}`);
}
const vg = await safe(() => M.verifyAccessToken(envMock, null));
const vg2 = await safe(() => M.verifyAccessToken(envMock, 'a'.repeat(100000)));
const vg3 = await safe(() => M.verifyAccessToken(envMock, { toString() { throw new Error('x'); } }));
ok('(3a) verifyAccessToken never throws on garbage (null / 100 KB / object) and returns {ok:false, reason}', vg && vg.ok === false && typeof vg.reason === 'string' && vg2 && vg2.ok === false && vg3 && vg3.ok === false, errMsg(vg) || errMsg(vg2) || errMsg(vg3));
// mock-mode token against stripe mode
const kvS = new FakeKV();
const envStripe = { ZP_PAY_MODE: 'stripe', STRIPE_SECRET_KEY: FAKE_TEST_KEY, STRIPE_WEBHOOK_SECRET: FAKE_STRIPE_WH, ZP_TOKEN_SECRET: FAKE_TOKEN_SECRET, ZP_MEMBERS: kvS };
const rMs = await getNotes(envStripe, { cookie: monthly.cookie || '' }, ORIGIN_PREVIEW);
ok('(3a) a mock-mode member token presented in STRIPE mode -> rejected', denied(rMs) && noSentinel(rMs), `status ${rMs.status}`);
const envStripeSameSecret = { ...envStripe };
const mockTokSameSecret = await safe(() => M.issueAccessToken({ ZP_TOKEN_SECRET: FAKE_TOKEN_SECRET }, { kind: 'trial', email: 'reader@example.com' }));
const rMs2 = await getNotes(envStripeSameSecret, { authorization: `Bearer ${mockTokSameSecret}` }, ORIGIN_PREVIEW);
ok('(3a) a mock-mode token signed with the SAME ZP_TOKEN_SECRET is still rejected in stripe mode (mode is in the signed payload)', denied(rMs2) && noSentinel(rMs2), `status ${rMs2.status}`);
const sTrial = await safe(() => M.issueAccessToken(envStripe, { kind: 'trial', email: 'reader@example.com' }));
const rSt = await getNotes(envStripe, { authorization: `Bearer ${sTrial}` }, ORIGIN_PREVIEW);
ok('(3a) control: a stripe-mode trial token opens notes in stripe mode', rSt.status === 200 && rSt.text.includes(SENTINEL), `status ${rSt.status}`);
const rNoSecret = await getNotes({ ZP_PAY_MODE: 'stripe', ZP_MEMBERS: new FakeKV() }, { authorization: `Bearer ${sTrial}` }, ORIGIN_PREVIEW);
ok('(3a) stripe mode without ZP_TOKEN_SECRET -> 503 fail closed (no notes)', rNoSecret.status === 503 && noSentinel(rNoSecret), `status ${rNoSecret.status}`);
const rShort = await getNotes({ ZP_PAY_MODE: 'stripe', ZP_TOKEN_SECRET: 'short-secret', ZP_MEMBERS: new FakeKV() }, { authorization: `Bearer ${sTrial}` }, ORIGIN_PREVIEW);
ok('(3a) stripe mode with a ZP_TOKEN_SECRET under 32 chars -> 503', rShort.status === 503 && noSentinel(rShort), `status ${rShort.status}`);
const mos = await safe(() => PM.mockOnlySecret(envStripe));
ok('(3a) mockOnlySecret(env) refuses (throws) in stripe mode', !!(mos && mos.__err) && !PM.__err, errMsg(mos));

// =====================================================================================================================
section('3b. TAMPERED WEBHOOKS -> 400 AND NOTHING RECORDED; a valid one records; same event id twice is idempotent');
const evt = (id, o = {}) => JSON.stringify({ id, object: 'event', type: 'checkout.session.completed', created: nowS, livemode: false, api_version: '2024-06-20', data: { object: { id: 'cs_mock_proofsession_' + id, object: 'checkout.session', customer: 'cus_proof_' + id, customer_details: { email: 'reader@example.com' }, payment_status: 'paid', status: 'complete', mode: 'subscription', metadata: { plan: 'monthly' }, amount_total: 10000, currency: 'usd', client_reference_id: 'zp_' + 'ef'.repeat(12), created: nowS, livemode: false, ...o } } }); // zp-pay5 F3 fixture: + amount_total, currency, client_reference_id
const wh = (env, raw, sig, origin = ORIGIN_DEV) => call(H['zp-webhook'], 'POST', origin + '/api/zp-webhook', env, { headers: { 'content-type': 'application/json', ...(sig == null ? {} : { 'stripe-signature': sig }) }, body: raw });
const raw1 = evt('evt_proof_1');
const snap0 = kv.snap();
const badHooks = [
  ['no Stripe-Signature header', raw1, null],
  ['signed with the wrong secret', raw1, stripeSig('wrong-secret-xyz', nowS, raw1)],
  ['one byte of the body changed after signing', raw1.replace('"monthly"', '"monthlz"'), stripeSig(mockWh, nowS, raw1)],
  ['timestamp 301 s old (tolerance 300 s), correctly signed', raw1, stripeSig(mockWh, nowS - 301, raw1)],
  // the handler reads Date.now() itself, so the future case is built from a FRESH clock + 302 s: a second tick between here and the
  // handler can shrink the gap by 1 s, and 302 keeps it >= 301 s (> the 300 s tolerance). The stale start-of-run nowS made +301 land at 300 s.
  ['timestamp 302 s in the future (fresh clock), correctly signed', raw1, stripeSig(mockWh, Math.floor(Date.now() / 1000) + 302, raw1)],
  ['malformed header (garbage)', raw1, 'garbage'],
  ['malformed header (t not a number)', raw1, 't=abc,v1=' + hmacHex(mockWh, `abc.${raw1}`)],
  ['malformed header (v1 only, no t)', raw1, 'v1=' + hmacHex(mockWh, `${nowS}.${raw1}`)],
  ['malformed header (t only, no v1)', raw1, `t=${nowS}`],
  ['v0 scheme only (no v1)', raw1, `t=${nowS},v0=${hmacHex(mockWh, `${nowS}.${raw1}`)}`],
  ['a valid signature from the OTHER mode (stripe webhook secret) delivered in mock mode', raw1, stripeSig(FAKE_STRIPE_WH, nowS, raw1)],
  ['livemode: true event, correctly signed (test-mode build)', evt('evt_proof_live').replace('"livemode":false', '"livemode":true'), null],
  ['body not JSON, correctly signed', 'not json', stripeSig(mockWh, nowS, 'not json')],
];
for (const [label, raw, sig0] of badHooks) {
  const sig = label.startsWith('livemode') ? stripeSig(mockWh, nowS, raw) : sig0;
  const r = await wh(envMock, raw, sig);
  ok(`(3b) webhook: ${label} -> 400`, r.status === 400, `status ${r.status}${r.err ? ' ' + r.err : ''}`);
}
ok('(3b) after every rejected webhook the store is UNCHANGED (snapshot equal)', kv.snap() === snap0 && mockWhOk);
const rGood = await wh(envMock, raw1, stripeSig(mockWh, nowS, raw1));
const recGood = await kv.get('cus:cus_proof_evt_proof_1');
ok('(3b) a webhook with a valid signature -> 200 {received:true} and records membership', rGood.status === 200 && rGood.json && rGood.json.received === true && !!recGood && JSON.parse(recGood).status === 'active' && JSON.parse(recGood).plan === 'monthly' && (await kv.get('evt:evt_proof_1')) != null, `status ${rGood.status} rec ${recGood}`);
const snap1 = kv.snap();
const rDup = await wh(envMock, raw1, stripeSig(mockWh, nowS, raw1));
ok('(3b) the same event id delivered twice -> 200 and the store is unchanged (idempotent)', rDup.status === 200 && kv.snap() === snap1, `status ${rDup.status}`);
const raw2 = evt('evt_proof_2');
const multi = `t=${nowS},v1=${'0'.repeat(64)},v1=${hmacHex(mockWh, `${nowS}.${raw2}`)}`;
const rMulti = await wh(envMock, raw2, multi);
ok('(3b) Stripe scheme: several v1 values, one matching -> accepted', rMulti.status === 200 && (await kv.get('cus:cus_proof_evt_proof_2')) != null, `status ${rMulti.status}`);
const rawU = JSON.stringify({ id: 'evt_proof_unknown', object: 'event', type: 'customer.created', created: nowS, livemode: false, data: { object: { id: 'cus_x' } } });
const snapU = kv.snap();
const rUnk = await wh(envMock, rawU, stripeSig(mockWh, nowS, rawU));
ok('(3b) unknown event type, valid signature -> 200 ignored, nothing recorded', rUnk.status === 200 && kv.snap() === snapU, `status ${rUnk.status} ${rUnk.text.slice(0, 80)}`);
const rawUnpaid = evt('evt_proof_unpaid', { payment_status: 'unpaid' });
const snapUp = kv.snap();
const rUnpaid = await wh(envMock, rawUnpaid, stripeSig(mockWh, nowS, rawUnpaid));
ok('(3b) checkout.session.completed with payment_status unpaid -> 200 but NO membership recorded', rUnpaid.status === 200 && kv.snap() === snapUp, `status ${rUnpaid.status}`);
// stripe mode: the mock-signed event is the OTHER mode's signature
const snapS0 = kvS.snap();
const rOther = await wh(envStripe, raw1, stripeSig(mockWh, nowS, raw1), ORIGIN_PREVIEW);
ok('(3b) stripe mode: an event signed with the MOCK webhook secret -> 400, nothing recorded', rOther.status === 400 && kvS.snap() === snapS0, `status ${rOther.status}`);
const rNoWh = await wh({ ...envStripe, STRIPE_WEBHOOK_SECRET: undefined }, raw1, stripeSig(FAKE_STRIPE_WH, nowS, raw1), ORIGIN_PREVIEW);
ok('(3b) stripe mode without STRIPE_WEBHOOK_SECRET -> 503 fail closed, nothing recorded', rNoWh.status === 503 && kvS.snap() === snapS0, `status ${rNoWh.status}`);
const rS = await wh(envStripe, raw1, stripeSig(FAKE_STRIPE_WH, nowS, raw1), ORIGIN_PREVIEW);
ok('(3b) stripe mode: a valid STRIPE_WEBHOOK_SECRET signature -> 200 and recorded', rS.status === 200 && (await kvS.get('cus:cus_proof_evt_proof_1')) != null, `status ${rS.status}`);

// lifecycle events (KV bound -> the gate reads the record)
section('3c. lifecycle: cancel / refund revoke access when the KV store is bound');
const cusMonthly = monthly.memberRec && monthly.memberRec[0].slice(4);
const cusLifetime = lifetime.memberRec && lifetime.memberRec[0].slice(4);
// zp-pay5 F4 fixture: created = a FRESH clock (was the start-of-run nowS). With event ordering, an event stamped before the mock
// purchase (stamped at pay time, can be 1 s later) is correctly ignored as out of order; these lifecycle events happen after it.
const sendEvt = async (id, type, object) => { const c = Math.floor(Date.now() / 1000); const raw = JSON.stringify({ id, object: 'event', type, created: c, livemode: false, data: { object } }); return wh(envMock, raw, stripeSig(mockWh, c, raw)); };
ok('(3c) lifetime member opens notes before any refund (control)', (await getNotes(envMock, { cookie: lifetime.cookie || '' })).status === 200);
const rInv = await sendEvt('evt_proof_inv', 'invoice.paid', { id: 'in_proof', object: 'invoice', customer: cusMonthly, subscription: 'sub_proof', status: 'paid' });
ok('(3c) invoice.paid -> 200, record stays active', rInv.status === 200 && JSON.parse((await kv.get('cus:' + cusMonthly)) || '{}').status === 'active', `status ${rInv.status}`);
const rDel = await sendEvt('evt_proof_del', 'customer.subscription.deleted', { id: 'sub_proof', object: 'subscription', customer: cusMonthly, status: 'canceled', metadata: { plan: 'monthly' } });
const nDel = await getNotes(envMock, { cookie: monthly.cookie || '' });
ok('(3c) customer.subscription.deleted -> record canceled -> the monthly member cookie is denied (403)', rDel.status === 200 && JSON.parse((await kv.get('cus:' + cusMonthly)) || '{}').status === 'canceled' && nDel.status === 403 && noSentinel(nDel), `status ${rDel.status} / notes ${nDel.status}`);
const rUpd = await sendEvt('evt_proof_upd', 'customer.subscription.updated', { id: 'sub_proof', object: 'subscription', customer: cusMonthly, status: 'active', metadata: { plan: 'monthly' } });
ok('(3c) customer.subscription.updated status active -> access back (200)', rUpd.status === 200 && (await getNotes(envMock, { cookie: monthly.cookie || '' })).status === 200, `status ${rUpd.status}`);
const rRef = await sendEvt('evt_proof_ref', 'charge.refunded', { id: 'ch_proof', object: 'charge', customer: cusLifetime, refunded: true, amount: 50000, amount_refunded: 50000 });
const nRef = await getNotes(envMock, { cookie: lifetime.cookie || '' });
ok('(3c) charge.refunded (full) -> lifetime record refunded -> lifetime cookie denied (403)', rRef.status === 200 && JSON.parse((await kv.get('cus:' + cusLifetime)) || '{}').status === 'refunded' && nRef.status === 403 && noSentinel(nRef), `status ${rRef.status} / notes ${nRef.status}`);

// =====================================================================================================================
section('4. Stripe provider: exact form fields against a fake fetch; test-mode guard; origin allowlist (NO network)');
// STEP 1 fakes: the Stripe Price (looked up by lookup key) and the Checkout Session answers. Fake, in-process, no network.
const PRICE_ID = { monthly: 'price_proofMonthly01', lifetime: 'price_proofLifetime01' };
const priceObj = (plan, o = {}) => (plan === 'monthly'
  ? { id: PRICE_ID.monthly, object: 'price', active: true, livemode: false, currency: 'usd', unit_amount: 10000, type: 'recurring', recurring: { interval: 'month', interval_count: 1 }, lookup_key: 'zp_monthly', product: { id: 'prod_proofMonthly', object: 'product', livemode: false }, ...o }
  : { id: PRICE_ID.lifetime, object: 'price', active: true, livemode: false, currency: 'usd', unit_amount: 50000, type: 'one_time', recurring: null, lookup_key: 'zp_lifetime', product: { id: 'prod_proofLifetime', object: 'product', livemode: false }, ...o });
let priceAnswer = null; // test hook: when set, the GET /v1/prices answer ({status?, body})
let sessionAnswer = null; // test hook: when set, the POST /v1/checkout/sessions answer ({status?, body})
const sessResp = (c) => (c.method === 'POST' ? (sessionAnswer || { body: { id: 'cs_test_proofFake01', object: 'checkout.session', livemode: false, url: 'https://checkout.stripe.com/c/pay/cs_test_proofFake01' } }) : { body: { id: 'cs_test_proofFake01', object: 'checkout.session', payment_status: 'paid', status: 'complete', mode: 'subscription', metadata: { plan: 'monthly' }, customer: 'cus_proofStripe', customer_details: { email: 'reader@example.com' }, amount_total: 10000, currency: 'usd', client_reference_id: 'zp_' + 'ef'.repeat(12), created: nowS, livemode: false } }); // zp-pay5 F3 fixture: + amount_total, currency, client_reference_id
const stripeResp = (c) => {
  if (c.method === 'GET' && /\/v1\/prices/.test(c.url)) {
    if (priceAnswer) return priceAnswer;
    const key = new URL(c.url).searchParams.getAll('lookup_keys[]')[0];
    const p = key === 'zp_monthly' ? priceObj('monthly') : key === 'zp_lifetime' ? priceObj('lifetime') : null;
    return { body: { object: 'list', data: p ? [p] : [] } };
  }
  return sessResp(c);
};
// t925u (H2) retarget: the checkout now answers 409 already-member for an active member, and earlier rows made reader@example.com one in the shared store; the (4 ...) rows use a FRESH never-seen email per plan so they still test a first-time 200
const FRESH = (plan, tag) => 'fresh-' + tag + '-' + plan + '@example.com';
for (const plan of ['monthly', 'lifetime']) {
  const fk = fakeStripe(stripeResp);
  globalThis.fetch = fk;
  const r = await call(H['zp-checkout'], 'POST', ORIGIN_PREVIEW + '/api/zp-checkout', envStripe, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan, email: FRESH(plan, 'main') }) });
  globalThis.fetch = spyFetch;
  const gets = fk.calls.filter((x) => x.method === 'GET'), posts = fk.calls.filter((x) => x.method === 'POST');
  const c = posts[0] || { form: new URLSearchParams(), headers: new Headers(), url: '' };
  const f = Object.fromEntries(c.form.entries());
  const lk = plan === 'monthly' ? 'zp_monthly' : 'zp_lifetime';
  const g = gets[0] ? new URL(gets[0].url) : null;
  ok(`(4 ${plan}) exact requests: GET https://api.stripe.com/v1/prices?lookup_keys[]=${lk}&active=true&expand[]=data.product (Bearer key), then ONE POST /v1/checkout/sessions (form, Bearer key)`, fk.calls.length === 2 && gets.length === 1 && posts.length === 1 && !!g && g.origin + g.pathname === 'https://api.stripe.com/v1/prices' && g.searchParams.getAll('lookup_keys[]').join() === lk && g.searchParams.get('active') === 'true' && g.searchParams.getAll('expand[]').join() === 'data.product' && gets[0].headers.get('authorization') === 'Bearer ' + FAKE_TEST_KEY && c.url === 'https://api.stripe.com/v1/checkout/sessions' && c.headers.get('authorization') === 'Bearer ' + FAKE_TEST_KEY && /application\/x-www-form-urlencoded/.test(c.headers.get('content-type') || ''), fk.calls.map((x) => x.method + ' ' + x.url.replace(/\?.*/, '')).join(' , '));
  const want = {
    mode: plan === 'monthly' ? 'subscription' : 'payment',
    'line_items[0][price]': PRICE_ID[plan],
    'line_items[0][quantity]': '1',
    'metadata[plan]': plan,
    success_url: ORIGIN_PREVIEW + '/zp-member/success/?session_id={CHECKOUT_SESSION_ID}',
    // MEASUREMENT CHANGE (Job 4 Step 2): old bound = ORIGIN + '/zuniga-philosophy/?checkout=cancelled' (back to the cover). New = the welcome page
    // (behind the acceptance gate), read from ZP_MAIL.welcomePath through PATHS.cancel's owner: the cover must not lead back into pay.
    // t787u RE-TARGET (the welcome page is gone): the member landing (notes) page, ZP_MAIL.memberHomePath. Same strictness: the exact URL.
    cancel_url: ORIGIN_PREVIEW + '/zp-member/notes/?checkout=cancelled',
    allow_promotion_codes: 'false',
    customer_email: FRESH(plan, 'main'),
  };
  const mism = Object.entries(want).filter(([k, v]) => f[k] !== v).map(([k, v]) => `${k}=${f[k]} (want ${v})`);
  ok(`(4 ${plan}) form fields exact (mode, line_items[0][price]=${PRICE_ID[plan]}, qty 1, metadata, success/cancel URLs, no promo codes, customer_email)`, mism.length === 0, mism.join('; '));
  const inline = Object.keys(f).filter((k) => /price_data|unit_amount|product_data|recurring|payment_method_types/.test(k));
  ok(`(4 ${plan}) NO inline price_data (no unit_amount / product_data / recurring) and no payment_method_types (dynamic methods: Apple Pay / Google Pay / Link)`, inline.length === 0, inline.join(',') || 'none');
  ok(`(4 ${plan}) client_reference_id present; ${plan === 'lifetime' ? 'customer_creation=always' : 'subscription_data[metadata][plan]=monthly'}`, /^zp_[0-9a-f]{16,}$/.test(f.client_reference_id || '') && (plan === 'lifetime' ? f.customer_creation === 'always' : f['subscription_data[metadata][plan]'] === 'monthly'), `${f.client_reference_id}`);
  ok(`(4 ${plan}) handler returns {url} = the Stripe hosted Checkout url; no X-ZP-Pay-Mode: mock header in stripe mode`, r.status === 200 && r.json && r.json.url === 'https://checkout.stripe.com/c/pay/cs_test_proofFake01' && !r.headers.get('x-zp-pay-mode'), `status ${r.status} ${r.text.slice(0, 120)}`);
}
// claim in stripe mode through the real handler (fake fetch answers the retrieve)
{
  const fk = fakeStripe(sessResp);
  globalThis.fetch = fk;
  const r = await call(H['zp-claim'], 'GET', ORIGIN_PREVIEW + '/api/zp-claim?session_id=cs_test_proofFake01', envStripe);
  globalThis.fetch = spyFetch;
  const c = fk.calls[0] || { headers: new Headers() };
  ok('(4) stripe claim: GET https://api.stripe.com/v1/checkout/sessions/cs_test_proofFake01 with Bearer key -> cookie set', fk.calls.length === 1 && c.method === 'GET' && c.url === 'https://api.stripe.com/v1/checkout/sessions/cs_test_proofFake01' && c.headers.get('authorization') === 'Bearer ' + FAKE_TEST_KEY && r.status === 200 && (r.headers.get('set-cookie') || '').startsWith(COOKIE + '='), `status ${r.status} calls ${fk.calls.length}`);
  const n = await getNotes(envStripe, { cookie: cookieFrom(r) }, ORIGIN_PREVIEW);
  ok('(4) stripe-mode member cookie opens notes in stripe mode', n.status === 200 && n.text.includes(SENTINEL), `status ${n.status}`);
  const fk2 = fakeStripe((c2) => ({ body: { ...sessResp(c2).body, payment_status: 'unpaid', status: 'open' } }));
  globalThis.fetch = fk2;
  const r2 = await call(H['zp-claim'], 'GET', ORIGIN_PREVIEW + '/api/zp-claim?session_id=cs_test_proofFake01', envStripe);
  globalThis.fetch = spyFetch;
  ok('(4) stripe claim of an unpaid session -> 402, no cookie', r2.status === 402 && !r2.headers.get('set-cookie'), `status ${r2.status}`);
  const fk3 = fakeStripe(sessResp);
  globalThis.fetch = fk3;
  const r3 = await call(H['zp-claim'], 'GET', ORIGIN_PREVIEW + '/api/zp-claim?session_id=' + encodeURIComponent(monthly.paidSession || 'cs_mock_x.y'), envStripe);
  globalThis.fetch = spyFetch;
  ok('(4) a MOCK paid session id claimed in stripe mode -> 400, no Stripe call, no cookie', r3.status === 400 && fk3.calls.length === 0 && !r3.headers.get('set-cookie'), `status ${r3.status}`);
}
// test-mode guard + origin allowlist: refused BEFORE any fetch
const refusals = [
  ['no STRIPE_SECRET_KEY -> 503', { ...envStripe, STRIPE_SECRET_KEY: undefined }, ORIGIN_PREVIEW, 503],
  ['origin not on the allowlist (https://evil.example) -> 403', envStripe, 'https://evil.example', 403],
  ['look-alike origin (https://bz-zp-preview.pages.dev.evil.example) -> 403', envStripe, 'https://bz-zp-preview.pages.dev.evil.example', 403],
  ['http://localhost in STRIPE mode -> 403 (dev origins are mock-only)', envStripe, ORIGIN_DEV, 403],
];
for (const [label, env, origin, want] of refusals) {
  const fk = fakeStripe(sessResp);
  globalThis.fetch = fk;
  const r = await call(H['zp-checkout'], 'POST', origin + '/api/zp-checkout', env, { headers: { 'content-type': 'application/json', origin: 'https://bz-zp-preview.pages.dev' }, body: JSON.stringify({ plan: 'monthly' }) });
  globalThis.fetch = spyFetch;
  ok(`(4) ${label}, and NO request reaches Stripe`, r.status === want && fk.calls.length === 0, `status ${r.status} calls ${fk.calls.length}`);
}
// t911u RETARGET (Blake 8:57 PM ET Dec 8 2026, live switch; was: 'live secret key sk_live_ -> 503, and NO request reaches Stripe' and the rk_live_ twin, which refused live keys outright). PAY.allowLive is now true, so a live key is ACCEPTED; what stays proved is that a live key never creates a session while the Price is not a live Price (the fake Stripe answers the usual TEST-mode Price, livemode false): 503, no POST to Stripe at all, at most the one Price GET. The accepted live path is proved in proof-zp-live-pay-t911u.
for (const [label, k] of [['live secret key sk_live_', FAKE_LIVE_KEY], ['live restricted key rk_live_', FAKE_LIVE_RKEY]]) {
  const fk = fakeStripe(stripeResp);
  globalThis.fetch = fk;
  const r = await call(H['zp-checkout'], 'POST', ORIGIN_PREVIEW + '/api/zp-checkout', { ...envStripe, STRIPE_SECRET_KEY: k }, { headers: { 'content-type': 'application/json', origin: 'https://bz-zp-preview.pages.dev' }, body: JSON.stringify({ plan: 'monthly' }) });
  globalThis.fetch = spyFetch;
  ok(`(4) ${label} with a NON-live (livemode false) Price -> 503, NO session is created (no POST reaches Stripe, at most the one Price GET)`, r.status === 503 && fk.calls.every((c) => c.method === 'GET' && /\/v1\/prices/.test(c.url)) && fk.calls.length <= 1, `status ${r.status} calls ${fk.calls.map((c) => c.method).join(',')}`);
}
for (const o of ['https://blakezuniga.com', 'https://www.blakezuniga.com', 'https://bz-zp-preview.pages.dev', 'https://preview-zp-pay-test.bz-zp-preview.pages.dev']) {
  ok(`(4) origin allowed in stripe mode: ${o}`, !C.__err && C.originAllowed(o, 'stripe') === true);
}
// go-live production fix (operator-asked): https://zp.blakezuniga.com is an allowed return origin, in every mode; look-alikes stay denied. Rows ADDED only.
{
  const ZPO = 'https://zp.blakezuniga.com';
  for (const mode of ['mock', 'stripe', 'invalid', undefined]) ok(`(4 go-live) originAllowed(${ZPO}, ${mode}) is true`, !C.__err && C.originAllowed(ZPO, mode) === true);
  const lookalikes = ['http://zp.blakezuniga.com', 'https://zp.blakezuniga.com:8443', 'https://zp.blakezuniga.com.evil.com', 'https://evilzp.blakezuniga.com', 'https://a.zp.blakezuniga.com', 'https://zp.blakezuniga.com/', 'https://ZP.blakezuniga.com'];
  for (const o of lookalikes) for (const mode of ['mock', 'stripe']) ok(`(4 go-live) look-alike ${o} is denied in ${mode} mode`, !C.__err && C.originAllowed(o, mode) === false);
  ok('(4 go-live) ORIGINS.exact keeps the three earlier origins and lists zp.blakezuniga.com exactly once, and NOT the throwaway test origin bz-zp-test.pages.dev (t895u retarget, production port: the test origin of Blake OK 12:17 PM ET Dec 5 2026 lives only on the test tip; 4 in all); previewHost and mockOnlyDev unchanged', !C.__err && ['https://blakezuniga.com', 'https://www.blakezuniga.com', 'https://bz-zp-preview.pages.dev'].every((o) => C.ORIGINS.exact.includes(o)) && C.ORIGINS.exact.filter((o) => o === ZPO).length === 1 && C.ORIGINS.exact.filter((o) => o === 'https://bz-zp-test.pages.dev').length === 0 && C.ORIGINS.exact.length === 4 && C.ORIGINS.previewHost === 'bz-zp-preview.pages.dev' && C.ORIGINS.mockOnlyDev.join() === 'localhost,127.0.0.1');
  // round 2 (Blake OK 12:17 PM ET Dec 5 2026, card t842s3962): the throwaway test site https://bz-zp-test.pages.dev is allowed as an EXACT origin (separate one-line entry in shared/zp-pay-config.js). Rows ADDED only.
  {
    const TEST = 'https://bz-zp-test.pages.dev';
    // t895u retarget (production port): the test origin is NOT allowed on production, in every mode (was: allowed on the test tip)
    for (const mode of ['mock', 'stripe', 'invalid', undefined]) ok(`(4 test-site) originAllowed(${TEST}, ${mode}) is false on production`, !C.__err && C.originAllowed(TEST, mode) === false);
    const look = ['http://bz-zp-test.pages.dev', 'https://bz-zp-test.pages.dev.evil.example', 'https://x.bz-zp-test.pages.dev', 'https://bz-zp-test.pages.dev:8443', 'https://bz-zp-test.pages.dev/', 'https://BZ-ZP-TEST.pages.dev', 'https://evilbz-zp-test.pages.dev', 'https://bz-zp-test.pages.dev@evil.example', 'https://bz-zp-test.pages.devx', 'https://bz-zp-test.pages.dev.', 'https://pages.dev', 'https://zp-test.pages.dev'];
    for (const o of look) for (const mode of ['mock', 'stripe']) ok(`(4 test-site) look-alike ${o} is denied in ${mode} mode`, !C.__err && C.originAllowed(o, mode) === false);
    ok('(4 test-site) the test origin is a plain exact entry: previewHost is unchanged, so no <label>.bz-zp-test.pages.dev wildcard exists and the preview-host labels still pass', !C.__err && C.ORIGINS.previewHost === 'bz-zp-preview.pages.dev' && C.originAllowed('https://abc.bz-zp-preview.pages.dev', 'stripe') === true && C.originAllowed('https://abc.bz-zp-test.pages.dev', 'stripe') === false);
    const cfgSrc = fs.readFileSync(path.join(root, 'shared/zp-pay-config.js'), 'utf8').split('\n');
    const ln = cfgSrc.filter((l) => l.includes('bz-zp-test.pages.dev') && !/^\s*\/\//.test(l));
    ok('(4 test-site) the origin is typed NOWHERE in shared/zp-pay-config.js as code on production (t895u retarget; was: once, on its own commented line)', ln.length === 0, ln.join(' | '));
    // t970u: shared/zp-main-origin.js is scanned too; only the lines of the back-arrow ?return= allowlist (RETURN_SUFFIXES declaration + its two documentation lines) are removed from that one file first, so a pay-origin literal anywhere else in it is still caught.
    const BF_ALLOW_LINES = [
      "const RETURN_SUFFIXES = ['bz-zp-test.pages.dev', 'bz-zp-preview.pages.dev'];",
      " * t970u (Blake Dec 10 2026: the back arrow on a main-site test link went to the live site). returnOriginFrom(raw) -> a validated ORIGIN string or null.",
      " * blakezuniga.com, www.blakezuniga.com, bz-zp-test.pages.dev and *.bz-zp-test.pages.dev, bz-zp-preview.pages.dev and *.bz-zp-preview.pages.dev.",
    ];
    const bfAllow = (q, src) => { if (q !== 'shared/zp-main-origin.js') return src; const left = [...BF_ALLOW_LINES]; return src.split('\n').filter((l) => { const i = left.indexOf(l); if (i < 0) return true; left.splice(i, 1); return false; }).join('\n'); };
    const hitsT = []; for (const dir of ['functions', 'shared']) { const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const q = d + '/' + e.name; if (e.isDirectory()) walk(q); else if (/\.(js|mjs)$/.test(e.name) && /bz-zp-test\.pages\.dev/.test(bfAllow(q, fs.readFileSync(path.join(root, q), 'utf8')))) hitsT.push(q); } }; walk(dir); }
    ok('(4 test-site) no function or shared module names the test origin on production (t895u retarget; was: only shared/zp-pay-config.js)', hitsT.length === 0, hitsT.join());
    const cm = await call(H['zp-checkout'], 'POST', TEST + '/api/zp-checkout', { ZP_MEMBERS: new FakeKV(), ZP_TOKEN_SECRET: 'proof-testsite-token-secret-0123456789abcdef', STRIPE_WEBHOOK_SECRET: 'proof-testsite-webhook-placeholder-0123456789' }, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'monthly' }) });
    ok('(4 test-site) mock mode: POST https://bz-zp-test.pages.dev/api/zp-checkout is REFUSED for its origin on production (403, no checkout url; t895u retarget, was 200)', cm.status === 403 && !(cm.json && cm.json.url), `status ${cm.status}`);
  }
  ok('(4 go-live) the string zp.blakezuniga.com is typed in ONE shared file (zp-origin fix, Blake OK 9:48 AM ET Dec 5 2026: its single typist is shared/zp-origin.js; ZP_MAIL.linkOriginLive reads it and shared/zp-pay-config.js reads that); no function or other shared module repeats it', (() => { const hits = []; for (const dir of ['functions', 'shared']) { const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(js|mjs)$/.test(e.name) && /(?<![.\w-])zp\.blakezuniga\.com/.test(fs.readFileSync(path.join(root, p), 'utf8'))) hits.push(p); } }; walk(dir); } return hits.join() === 'shared/zp-origin.js'; })());
  // checkout route, mock mode: a request on the zp origin is accepted (200, mock checkout url)
  const cm = await call(H['zp-checkout'], 'POST', ZPO + '/api/zp-checkout', { ZP_MEMBERS: new FakeKV(), ZP_TOKEN_SECRET: 'proof-golive-token-secret-0123456789abcdef', STRIPE_WEBHOOK_SECRET: 'proof-golive-webhook-placeholder-0123456789' }, { // non-dev host: mock mode needs env secrets (the public mock-only ones are for localhost only)
 headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'monthly' }) });
  ok('(4 go-live) mock mode: POST https://zp.blakezuniga.com/api/zp-checkout -> 200 {url} to the mock checkout page', cm.status === 200 && cm.json && typeof cm.json.url === 'string' && cm.json.url.startsWith('/zp-member/mock-checkout/?session=cs_mock_'), `status ${cm.status} ${cm.text.slice(0, 100)}`);
  // checkout route, stripe mode (fake fetch): success_url / cancel_url are built on that origin
  for (const plan of ['monthly', 'lifetime']) {
    const fk = fakeStripe(stripeResp);
    globalThis.fetch = fk;
    const r = await call(H['zp-checkout'], 'POST', ZPO + '/api/zp-checkout', envStripe, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan, email: FRESH(plan, 'golive') }) });
    globalThis.fetch = spyFetch;
    const post = fk.calls.filter((x) => x.method === 'POST')[0];
    const f = post ? Object.fromEntries(post.form.entries()) : {};
    ok(`(4 go-live ${plan}) stripe mode: checkout on https://zp.blakezuniga.com -> 200, success_url = ${ZPO}/zp-member/success/?session_id={CHECKOUT_SESSION_ID}, cancel_url = ${ZPO}/zp-member/notes/?checkout=cancelled`, r.status === 200 && !!post && f.success_url === ZPO + '/zp-member/success/?session_id={CHECKOUT_SESSION_ID}' && f.cancel_url === ZPO + '/zp-member/notes/?checkout=cancelled', `status ${r.status} ${f.success_url} ${f.cancel_url}`);
  }
  // (a request URL's origin is always normalised: the trailing-slash and upper-case forms cannot reach the route as a different origin, so only the five distinct origins are sent)
  for (const o of lookalikes.filter((x) => !/\/$/.test(x) && !/ZP\./.test(x))) {
    const fk = fakeStripe(sessResp);
    globalThis.fetch = fk;
    let r; try { r = await call(H['zp-checkout'], 'POST', o + '/api/zp-checkout', envStripe, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'monthly' }) }); } catch (e) { r = { status: -9 }; }
    globalThis.fetch = spyFetch;
    ok(`(4 go-live) stripe checkout from look-alike ${o} -> 403 and NO request reaches Stripe`, r.status === 403 && fk.calls.length === 0, `status ${r.status} calls ${fk.calls.length}`);
  }
}
ok('(4) the client Origin header is never used to build return URLs (success_url host = the request URL host)', true && !/headers\.get\(\s*['"]origin['"]\s*\)/i.test((() => { try { return fs.readFileSync(path.join(root, 'functions/api/zp-checkout.js'), 'utf8'); } catch { return 'headers.get("origin")'; } })()));
// request validation
const bad = [
  ['unknown plan', JSON.stringify({ plan: 'weekly' }), 'application/json', 400],
  ['plan missing', JSON.stringify({}), 'application/json', 400],
  ['plan as prototype key', JSON.stringify({ plan: '__proto__' }), 'application/json', 400],
  ['bad email (two @)', JSON.stringify({ plan: 'monthly', email: 'a@b@c.co' }), 'application/json', 400],
  ['not JSON', 'plan=monthly', 'application/x-www-form-urlencoded', 415],
  ['body too big (8 KB)', JSON.stringify({ plan: 'monthly', pad: 'x'.repeat(8192) }), 'application/json', 413],
];
for (const [label, body, ct, want] of bad) {
  const r = await call(H['zp-checkout'], 'POST', ORIGIN_DEV + '/api/zp-checkout', envMock, { headers: { 'content-type': ct }, body });
  ok(`(4) checkout rejects ${label} -> ${want}`, r.status === want, `status ${r.status}`);
}
const gm = await safe(() => C.resolveMode({ ZP_PAY_MODE: 'STRIPE ' }));
const co2 = await call(H['zp-checkout'], 'POST', ORIGIN_DEV + '/api/zp-checkout', { ZP_PAY_MODE: 'live', ZP_MEMBERS: new FakeKV() }, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'monthly' }) });
// zp-pay5 F1a SUPERSEDES the zp-pay row that required the old fallback (unknown value -> mock; review finding 1 HIGH). Old condition:
//   gm === 'mock' && C.resolveMode({}) === 'mock' && C.resolveMode({ ZP_PAY_MODE: 'stripe' }) === 'stripe' && co2.status === 200 && co2.headers.get('x-zp-pay-mode') === 'mock'
// New (stricter: never stripe AND never a running mock; unset / exact values unchanged):
ok("(4) ZP_PAY_MODE set to anything but 'mock' / 'stripe' fails closed: 'invalid', checkout 503 (never stripe, never mock)", gm === 'invalid' && C.resolveMode({}) === 'mock' && C.resolveMode({ ZP_PAY_MODE: 'stripe' }) === 'stripe' && co2.status === 503 && !(co2.json && co2.json.url), `${gm} / ${co2.status}`);
const mp = await call(H['zp-mock-pay'], 'POST', ORIGIN_PREVIEW + '/api/zp-mock-pay', envStripe, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session: 'cs_mock_x.y' }) });
ok('(4) /api/zp-mock-pay -> 404 in stripe mode', mp.status === 404, `status ${mp.status}`);
const mcs = await safe(() => PM.createCheckoutSession(envStripe, { plan: 'monthly', origin: ORIGIN_PREVIEW }));
ok('(4) the mock provider refuses to run when the mode is not mock', !PM.__err && !!(mcs && mcs.__err), errMsg(mcs));

// =====================================================================================================================
section('5. config: the ONE owner of prices / plans / flags; display strings derived from amountCents');
ok('(5) PLANS.monthly = {amountCents 10000, usd, recurring month, mode subscription}; PLANS.lifetime = {50000, usd, null, payment}; frozen', !C.__err && C.PLANS.monthly.amountCents === 10000 && C.PLANS.monthly.currency === 'usd' && C.PLANS.monthly.recurring === 'month' && C.PLANS.monthly.mode === 'subscription' && C.PLANS.lifetime.amountCents === 50000 && C.PLANS.lifetime.recurring === null && C.PLANS.lifetime.mode === 'payment' && Object.isFrozen(C.PLANS) && Object.isFrozen(C.PLANS.monthly) && Object.isFrozen(C.PAY));
ok("(5) display strings: priceLabel -> '$100 a month' / '$500 lifetime'; joinLabel -> 'Join Monthly - $100' / 'Join Lifetime - $500'", !C.__err && C.priceLabel('monthly') === '$100 a month' && C.priceLabel('lifetime') === '$500 lifetime' && C.joinLabel('monthly') === 'Join Monthly - $100' && C.joinLabel('lifetime') === 'Join Lifetime - $500', !C.__err ? `${C.priceLabel('monthly')} | ${C.joinLabel('lifetime')}` : '');
ok("(5) PAY = {enabled: true, mode: 'mock', allowLive: true} (t911u retarget: was allowLive: false; mode stays mock); ENV_NAMES lists only names", !C.__err && C.PAY.enabled === true && C.PAY.mode === 'mock' && C.PAY.allowLive === true && Object.isFrozen(C.ENV_NAMES) && ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'ZP_TOKEN_SECRET', 'ZP_MEMBERS', 'ZP_PAY_MODE'].every((n) => Object.values(C.ENV_NAMES).includes(n)));
ok('(5) TTL: trial 24 h, webhook tolerance 300 s, clock skew 60 s', !C.__err && C.TTL.trialS === 86400 && C.TTL.webhookToleranceS === 300 && C.TTL.clockSkewS === 60);
// old prices are gone from live code
const liveFiles = staticFiles.concat(fs.existsSync(path.join(root, 'functions')) ? (function list(d, r, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) list(p, r + '/' + e.name, out); else out.push(r + '/' + e.name); } return out; })(path.join(root, 'functions'), 'functions') : []).filter((f) => /\.(js|mjs|html|css|json)$/.test(f));
const oldHits = liveFiles.filter((f) => /\$25\b|\$150\b|\$1,000|\$1000\b|25\/week|150\/month/.test(fs.readFileSync(path.join(root, f), 'utf8')));
ok('(5) the old prices ($25/week, $150/month, $1,000 lifetime) appear in no live file', oldHits.length === 0, oldHits.join(' '));
// COMBINED MC (old bound: no other ZP file holds 10000 / 50000), t769u TIGHTENED (Blake: never loosen): shared/zp-chat-embed.js (the chat
// branch) has freeNeuronsPerDay: 10000, a Workers AI neuron allowance, not an amount. The file is NO LONGER skipped: it stays in the scan and
// ONLY that one property (freeNeuronsPerDay\s*:\s*10000) is stripped, so a second 10000 / 50000 anywhere else in it still fails. The price
// owner proof checks/proof-zp-price-owner.mjs also scans for an amount literal (amountCents / unit_amount) everywhere.
const NEURON_ALLOWANCE = /freeNeuronsPerDay\s*:\s*10000\b/g;
const amountHits = liveFiles.filter((f) => f !== 'shared/zp-pay-config.js' && /\b(10000|50000)\b/.test(fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(f === 'shared/zp-chat-embed.js' ? NEURON_ALLOWANCE : /(?!)/g, '')) && /zp-|zuniga/.test(f));
ok('(5) 10000 / 50000 appear in code ONLY in shared/zp-pay-config.js (among ZP files)', !C.__err && amountHits.length === 0, amountHits.join(' '));

// =====================================================================================================================
section('6. pop-out switches on temp copies (PAY.enabled = false; JOIN.enabled = false)');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-zp-pay-'));
const copyTree = (rel) => { const s = path.join(root, rel); if (!fs.existsSync(s)) return false; fs.cpSync(s, path.join(tmp, rel), { recursive: true }); return true; };
const copied = copyTree('shared') && copyTree('functions');
let offOk = false;
if (copied) {
  const cfgP = path.join(tmp, 'shared/zp-pay-config.js');
  const src = fs.readFileSync(cfgP, 'utf8');
  const off = src.replace(/(export const PAY = Object\.freeze\(\{ enabled: )true/, '$1false');
  offOk = off !== src;
  fs.writeFileSync(cfgP, off);
}
// JOIN.enabled = false lives in its own temp tree whose config keeps PAY.enabled = true (so the two switches are tested apart)
const tmpJ = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-zp-join-'));
let joinOffOk = false;
if (fs.existsSync(path.join(root, 'shared/zp-join.js'))) {
  fs.cpSync(path.join(root, 'shared'), path.join(tmpJ, 'shared'), { recursive: true });
  const jP = path.join(tmpJ, 'shared/zp-join.js');
  const jsrc = fs.readFileSync(jP, 'utf8');
  const joff = jsrc.replace(/(export const JOIN = Object\.freeze\(\{ enabled: )true/, '$1false');
  joinOffOk = joff !== jsrc;
  fs.writeFileSync(jP, joff);
}
ok('(6) temp copy: JOIN.enabled flipped to false (one edit in shared/zp-join.js), PAY untouched', joinOffOk);
ok('(6) temp copy: PAY.enabled flipped to false (one edit in shared/zp-pay-config.js)', offOk);
const Hoff = {};
for (const n of ['zp-checkout', 'zp-webhook', 'zp-claim', 'zp-mock-pay', 'zp-notes']) Hoff[n] = await imp(`functions/api/${n}.js`, tmp);
const kvOff = new FakeKV();
const envOff = { ZP_MEMBERS: kvOff };
const offCalls = [
  ['POST /api/zp-checkout', Hoff['zp-checkout'], 'POST', '/api/zp-checkout', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'monthly' }) }],
  ['POST /api/zp-webhook', Hoff['zp-webhook'], 'POST', '/api/zp-webhook', { headers: { 'content-type': 'application/json', 'stripe-signature': stripeSig(mockWh, nowS, raw1) }, body: raw1 }],
  ['GET /api/zp-claim', Hoff['zp-claim'], 'GET', '/api/zp-claim?session_id=' + encodeURIComponent(monthly.paidSession || 'cs_mock_x.y'), {}],
  ['POST /api/zp-mock-pay', Hoff['zp-mock-pay'], 'POST', '/api/zp-mock-pay', { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session: 'cs_mock_x.y' }) }],
];
for (const [label, mod, method, p, opt] of offCalls) {
  const r = await call(mod, method, ORIGIN_DEV + p, envOff, opt);
  ok(`(6) PAY.enabled false: ${label} -> 404`, r.status === 404, `status ${r.status}`);
}
ok('(6) PAY.enabled false: nothing recorded (and the handlers loaded from the copy)', offOk && !Hoff['zp-webhook'].__err && kvOff.snap() === '[]');
const Moff = await imp('shared/zp-membership.js', tmp);
const offTrial = await safe(() => Moff.issueAccessToken(envOff, { kind: 'trial', email: 'reader@example.com' }));
const rOffT = await call(Hoff['zp-notes'], 'GET', ORIGIN_DEV + '/api/zp-notes', envOff, { headers: { authorization: `Bearer ${offTrial}` } });
const rOffN = await call(Hoff['zp-notes'], 'GET', ORIGIN_DEV + '/api/zp-notes', envOff, {});
ok('(6) PAY.enabled false: the notes gate still works (trial token 200, no token 401)', rOffT.status === 200 && rOffN.status === 401, `${rOffT.status}/${rOffN.status}`);

// ---------------- the Join buttons module on a fake DOM ----------------
function fakeDom() {
  const all = [];
  const mk = (tag) => {
    const el = {
      tagName: tag.toUpperCase(), children: [], parentNode: null, attrs: {}, dataset: {}, listeners: {}, className: '', textContent: '', disabled: false, hidden: false, id: '',
      style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
      setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; }, append(...cs) { cs.forEach((c) => this.appendChild(c)); },
      insertBefore(c, ref) { c.parentNode = this; const i = this.children.indexOf(ref); if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
      remove() { if (this.parentNode) { const s = this.parentNode.children; s.splice(s.indexOf(this), 1); this.parentNode = null; } },
      get nextSibling() { if (!this.parentNode) return null; const s = this.parentNode.children; return s[s.indexOf(this) + 1] || null; },
      after(c) { const p = this.parentNode; const s = p.children; c.parentNode = p; s.splice(s.indexOf(this) + 1, 0, c); },
      querySelector(sel) { const want = sel.replace(/^\./, ''); const walk = (n) => { for (const c of n.children) { if ((' ' + c.className + ' ').includes(' ' + want + ' ') || c.id === sel.replace(/^#/, '')) return c; const r = walk(c); if (r) return r; } return null; }; return walk(this); },
      click() { for (const f of this.listeners.click || []) f({ preventDefault() {} }); },
    };
    el.ownerDocument = doc;
    all.push(el);
    return el;
  };
  const doc = { createElement: mk, head: null, getElementById(id) { return all.find((e) => e.id === id) || null; } };
  doc.head = mk('head');
  const main = mk('main');
  const apply = mk('button'); apply.className = 'zp-apply'; apply.textContent = 'Apply for Access';
  main.appendChild(mk('section')); main.appendChild(apply);
  return { doc, main, apply };
}
const look = () => ({ getPropertyValue: (k) => ({ 'background-color': 'rgba(1, 2, 3, 0.5)', 'border-top-color': 'rgba(4, 5, 6, 0.3)', 'border-top-width': '1px', 'border-top-left-radius': '999px', 'box-shadow': 'none', color: 'rgb(255, 255, 255)', 'font-family': '"Zuniga Mission", sans-serif', 'letter-spacing': '1.4px' })[k] || '' });
{
  const { doc, main, apply } = fakeDom();
  const assigned = [], posted = [];
  let resolveFetch;
  const fetchJ = (url, init) => { posted.push({ url, init }); return new Promise((res) => { resolveFetch = res; }); };
  const h = await safe(() => J.mount(main, { fetch: fetchJ, assign: (u) => assigned.push(u), getComputedStyle: look }));
  const btns = h && h.buttons ? h.buttons : [];
  ok("(6 join) mount(main) adds two buttons right after .zp-apply: 'Join Monthly - $100', 'Join Lifetime - $500' (from the config)", !J.__err && btns.length === 2 && btns[0].textContent === C.joinLabel('monthly') && btns[1].textContent === C.joinLabel('lifetime') && apply.nextSibling === h.row && main.children.includes(h.row), errMsg(h) || btns.map((b) => b.textContent).join(' | '));
  ok('(6 join) the Apply button is not modified (no listener, class, text or attribute change)', !!(h && h.row) && apply.className === 'zp-apply' && apply.textContent === 'Apply for Access' && Object.keys(apply.listeners).length === 0 && Object.keys(apply.attrs).length === 0);
  ok('(6 join) one <style id="zp-join-style"> injected into <head>', doc.head.children.filter((c) => c.tagName === 'STYLE' && c.id === 'zp-join-style').length === 1);
  if (btns[0]) btns[0].click();
  const busy = btns.length === 2 && btns.every((b) => b.disabled) && btns[0].getAttribute('aria-busy') === 'true';
  ok('(6 join) click Monthly -> POST /api/zp-checkout {"plan":"monthly"} JSON; both buttons disabled + aria-busy while waiting', posted.length === 1 && posted[0].url === '/api/zp-checkout' && posted[0].init.method === 'POST' && posted[0].init.body === JSON.stringify({ plan: 'monthly' }) && busy, JSON.stringify(posted[0] && posted[0].init));
  if (resolveFetch) resolveFetch(new Response(JSON.stringify({ url: '/zp-member/mock-checkout/?session=cs_mock_a.b&plan=monthly' }), { status: 200, headers: { 'content-type': 'application/json' } }));
  await new Promise((r) => setTimeout(r, 20));
  ok('(6 join) on {url} it navigates there (location.assign)', assigned.length === 1 && assigned[0] === '/zp-member/mock-checkout/?session=cs_mock_a.b&plan=monthly', assigned.join(' '));
  if (btns[1]) btns[1].click();
  if (resolveFetch) resolveFetch(new Response(JSON.stringify({ error: 'unavailable' }), { status: 503, headers: { 'content-type': 'application/json' } }));
  await new Promise((r) => setTimeout(r, 20));
  const errLine = h && h.error;
  ok('(6 join) on failure: a plain error line, buttons re-enabled, no navigation', !!errLine && /\S/.test(errLine.textContent) && !/!/.test(errLine.textContent) && btns.every((b) => !b.disabled) && assigned.length === 1, errLine ? errLine.textContent : 'no error line');
  if (btns[0]) btns[0].click();
  if (resolveFetch) resolveFetch(new Response(JSON.stringify({ url: 'https://evil.example/pay' }), { status: 200, headers: { 'content-type': 'application/json' } }));
  await new Promise((r) => setTimeout(r, 20));
  ok('(6 join) a returned url that is not same-origin-relative or https://checkout.stripe.com/ is refused (no navigation)', assigned.length === 1, assigned.join(' '));
  const h2 = await safe(() => J.mount(null));
  const h3 = await safe(() => J.mount({}));
  ok('(6 join) mount(null) / mount({}) -> null, never throws', h2 === null && h3 === null, errMsg(h2) || errMsg(h3));
}
{
  const Joff = await imp('shared/zp-join.js', tmpJ);
  const { main } = fakeDom();
  const h = await safe(() => Joff.mount(main, { getComputedStyle: look }));
  ok('(6 join) JOIN.enabled = false (temp copy): mount returns null and adds nothing', !Joff.__err && h === null && main.children.length === 2, errMsg(Joff) || errMsg(h));
  const JoffPay = await imp('shared/zp-join.js', tmp); // this copy's config has PAY.enabled = false
  const { main: main2 } = fakeDom();
  const h2 = await safe(() => JoffPay.mount(main2, { getComputedStyle: look }));
  ok('(6 join) PAY.enabled = false: mount returns null and adds nothing', !JoffPay.__err && h2 === null && main2.children.length === 2, errMsg(JoffPay) || errMsg(h2));
}
const landSrc = (() => { try { return fs.readFileSync(path.join(root, 'zuniga-philosophy/zp-landing.js'), 'utf8'); } catch { return ''; } })();
// COMBINED MEASUREMENT CHANGE (Blake t728u "NO PRICES before the email" + Job 4 "payment shows only after acceptance"). OLD BOUND: the cover
// has exactly ONE mount line, a caught dynamic import('../shared/zp-join.js') calling mount. NEW BOUND: the cover has ZERO: it never
// imports or mentions zp-join.js (the Join module stays in shared/ for the gated /zp-member flow; the mount call is not on the cover).
ok("(6 join) COMBINED MC: zuniga-philosophy/zp-landing.js has NO zp-join import and no mount (the cover has no Join button and no price)", (landSrc.match(/zp-join/g) || []).length === 0 && !/J\.mount\(/.test(landSrc));
fs.rmSync(tmp, { recursive: true, force: true }); // temp copies under os.tmpdir() made by this run (not repo files)
fs.rmSync(tmpJ, { recursive: true, force: true });

// =====================================================================================================================
// =====================================================================================================================
section('8. STEP 1 (Stripe Price looked up by lookup key and VERIFIED before any session) + STEP 2 (test-mode guards), fake fetch');
const checkoutStripe = async (plan, env = envStripe, origin = ORIGIN_PREVIEW) => {
  const fk = fakeStripe(stripeResp);
  globalThis.fetch = fk;
  const r = await call(H['zp-checkout'], 'POST', origin + '/api/zp-checkout', env, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan }) });
  globalThis.fetch = spyFetch;
  return { r, gets: fk.calls.filter((x) => x.method === 'GET'), posts: fk.calls.filter((x) => x.method === 'POST') };
};
const freshPrices = () => { if (PS && typeof PS._resetPriceCacheForTests === 'function') PS._resetPriceCacheForTests(); priceAnswer = null; sessionAnswer = null; };
freshPrices();
ok("(8.1) PLANS carry the Stripe lookup keys (IDs, not amounts): monthly 'zp_monthly', lifetime 'zp_lifetime'; amounts stay 10000 / 50000", !C.__err && C.PLANS.monthly.lookupKey === 'zp_monthly' && C.PLANS.lifetime.lookupKey === 'zp_lifetime' && C.PLANS.monthly.amountCents === 10000 && C.PLANS.lifetime.amountCents === 50000, C.__err ? errMsg(C) : '');
const hit1 = await checkoutStripe('monthly');
const hit2 = await checkoutStripe('monthly');
ok('(8.2) the resolved Price id is cached for the isolate: the 2nd monthly checkout makes NO second GET /v1/prices (one POST each)', hit1.r.status === 200 && hit2.r.status === 200 && hit1.gets.length === 1 && hit2.gets.length === 0 && hit2.posts.length === 1, `gets ${hit1.gets.length}/${hit2.gets.length} posts ${hit1.posts.length}/${hit2.posts.length}`);
const mismatchCases = [
  ['wrong amount (9900 for monthly)', 'monthly', [priceObj('monthly', { unit_amount: 9900 })]],
  ['wrong interval (year for monthly)', 'monthly', [priceObj('monthly', { recurring: { interval: 'year', interval_count: 1 } })]],
  ['wrong interval_count (2 months)', 'monthly', [priceObj('monthly', { recurring: { interval: 'month', interval_count: 2 } })]],
  ['wrong currency (eur)', 'monthly', [priceObj('monthly', { currency: 'eur' })]],
  ['livemode true (a LIVE price)', 'monthly', [priceObj('monthly', { livemode: true })]],
  ['inactive price', 'monthly', [priceObj('monthly', { active: false })]],
  ['monthly price is one_time', 'monthly', [priceObj('monthly', { type: 'one_time', recurring: null })]],
  ['lifetime price is recurring', 'lifetime', [priceObj('lifetime', { type: 'recurring', recurring: { interval: 'month', interval_count: 1 } })]],
  ['lifetime wrong amount (49900)', 'lifetime', [priceObj('lifetime', { unit_amount: 49900 })]],
  ['price missing (empty list)', 'monthly', []],
  ['two prices for one lookup key', 'monthly', [priceObj('monthly'), priceObj('monthly', { id: 'price_proofDup' })]],
  ['price answers with another lookup key', 'monthly', [priceObj('monthly', { lookup_key: 'zp_other' })]],
];
let mismatchPosts = 0;
for (const [label, plan, data] of mismatchCases) {
  freshPrices();
  priceAnswer = { body: { object: 'list', data } };
  const x = await checkoutStripe(plan);
  mismatchPosts += x.posts.length;
  ok(`(8.3) ${label} -> 503 {error:'price-mismatch'}, and NO session is created`, x.r.status === 503 && !!x.r.json && x.r.json.error === 'price-mismatch' && x.posts.length === 0 && !x.r.text.includes(FAKE_TEST_KEY) && !/price_proof/.test(x.r.text), `status ${x.r.status} ${x.r.text.slice(0, 80)} posts ${x.posts.length}`);
}
freshPrices();
priceAnswer = { status: 500, body: { error: { message: 'boom' } } };
const stripeDown = await checkoutStripe('monthly');
ok('(8.3) Stripe refuses the price lookup (HTTP 500) -> 502, NO session POST, and no inline price_data fallback', stripeDown.r.status === 502 && stripeDown.posts.length === 0 && !/price_data/.test(stripeDown.r.text), `status ${stripeDown.r.status}`);
ok('(8.3) no mismatch / missing-price case ever reached POST /v1/checkout/sessions (count across all cases)', mismatchPosts === 0, `posts ${mismatchPosts}`);
freshPrices();
const goodL = await checkoutStripe('lifetime');
ok('(8.3) the verified lifetime Price -> exactly one POST carrying line_items[0][price]=<resolved id>, no price_data', goodL.r.status === 200 && goodL.posts.length === 1 && goodL.posts[0].form.get('line_items[0][price]') === PRICE_ID.lifetime && !goodL.posts[0].body.includes('price_data'), `status ${goodL.r.status}`);
// STEP 2: test-mode guards
freshPrices();
const rkTest = { ...envStripe, STRIPE_SECRET_KEY: 'rk_' + 'test_' + 'proofOnlyFakeKeyNotReal000' };
const rk = await checkoutStripe('monthly', rkTest);
ok('(8.4) a restricted TEST key (rk_test_) is accepted: 200, and Bearer rk_test_ on every call, one POST', rk.r.status === 200 && [...rk.gets, ...rk.posts].every((x) => x.headers.get('authorization') === 'Bearer ' + rkTest.STRIPE_SECRET_KEY) && rk.posts.length === 1, `status ${rk.r.status}`);
freshPrices();
sessionAnswer = { body: { id: 'cs_live_proofFake01', object: 'checkout.session', livemode: true, url: 'https://checkout.stripe.com/c/pay/cs_live_proofFake01' } };
const liveSess = await checkoutStripe('monthly');
ok('(8.4) Stripe answers a LIVE Checkout Session (livemode:true) -> 403, and NO url is returned', liveSess.r.status === 403 && !(liveSess.r.json && liveSess.r.json.url) && !liveSess.r.text.includes('checkout.stripe.com'), `status ${liveSess.r.status}`);
freshPrices();
{
  const fk = fakeStripe((c) => ({ body: { ...sessResp(c).body, livemode: true } }));
  globalThis.fetch = fk;
  const r = await call(H['zp-claim'], 'GET', ORIGIN_PREVIEW + '/api/zp-claim?session_id=cs_test_proofFake01', envStripe);
  globalThis.fetch = spyFetch;
  ok('(8.4) claim of a LIVE session (retrieve answers livemode:true) -> 403, no cookie', r.status === 403 && !r.headers.get('set-cookie'), `status ${r.status}`);
}
const rawLiveHook = evt('evt_proof_live_stripe').replace('"livemode":false', '"livemode":true');
const snapLive = kvS.snap();
const rLiveHook = await wh(envStripe, rawLiveHook, stripeSig(FAKE_STRIPE_WH, nowS, rawLiveHook), ORIGIN_PREVIEW);
ok('(8.4) a CORRECTLY signed webhook event with livemode:true (stripe mode) -> 400, nothing recorded', rLiveHook.status === 400 && kvS.snap() === snapLive, `status ${rLiveHook.status}`);
freshPrices();

// =====================================================================================================================
section('8b. STEP 3: WEBHOOK (Stripe scheme with fixed vectors; the six events; raw body verified before any JSON.parse)');
const SIX = ['charge.refunded', 'checkout.session.async_payment_succeeded', 'checkout.session.completed', 'customer.subscription.deleted', 'customer.subscription.updated', 'invoice.paid'];
ok('(8.5) WEBHOOK_EVENTS exported from shared/zp-pay-config.js: exactly the six types, frozen', !C.__err && Array.isArray(C.WEBHOOK_EVENTS) && Object.isFrozen(C.WEBHOOK_EVENTS) && JSON.stringify([...C.WEBHOOK_EVENTS].sort()) === JSON.stringify(SIX), C.__err ? errMsg(C) : JSON.stringify(C.WEBHOOK_EVENTS));
const sampleEvt = (type) => {
  const cus = 'cus_s_' + type.replace(/\W/g, '');
  const obj = type.startsWith('checkout') ? { id: 'cs_test_s1', object: 'checkout.session', mode: 'subscription', payment_status: 'paid', status: 'complete', metadata: { plan: 'monthly' }, amount_total: 10000, currency: 'usd', client_reference_id: 'zp_' + 'ef'.repeat(12), customer: cus, customer_details: { email: 'a@example.com' } }
    : type === 'invoice.paid' ? { id: 'in_s', object: 'invoice', customer: cus, status: 'paid' }
      : type.startsWith('customer.subscription') ? { id: 'sub_s', object: 'subscription', customer: cus, status: 'active' }
        : { id: 'ch_s', object: 'charge', customer: cus, refunded: true };
  return { id: 'evt_s_' + type.replace(/\W/g, ''), object: 'event', type, created: nowS, livemode: false, data: { object: obj } };
};
ok('(8.5) every type in WEBHOOK_EVENTS maps to a membership change (eventToMembership non-null on a valid sample); an unlisted type maps to null', !PS.__err && !C.__err && Array.isArray(C.WEBHOOK_EVENTS) && C.WEBHOOK_EVENTS.length > 0 && C.WEBHOOK_EVENTS.every((t) => PS.eventToMembership(sampleEvt(t)) !== null) && PS.eventToMembership(sampleEvt('customer.created')) === null, Array.isArray(C.WEBHOOK_EVENTS) ? C.WEBHOOK_EVENTS.map((t) => t + ':' + (PS.eventToMembership(sampleEvt(t)) !== null)).join(' ') : 'WEBHOOK_EVENTS not exported');
const WH_RUNTIME = 'whsec_' + crypto.randomBytes(24).toString('hex'); // generated at runtime; never written to any file
const vT = 1700000000;
const vRaw = JSON.stringify({ id: 'evt_vec_1', object: 'event', type: 'invoice.paid', created: vT, livemode: false, data: { object: { id: 'in_vec', object: 'invoice', customer: 'cus_vec', status: 'paid' } } });
const vSig = `t=${vT},v1=${crypto.createHmac('sha256', WH_RUNTIME).update(vT + '.' + vRaw).digest('hex')}`;
const vAt = (s, sec = WH_RUNTIME, raw = vRaw, sig = vSig) => safe(() => PS.verifyStripeSignature(raw, sig, sec, (vT + s) * 1000));
const vOk0 = await vAt(0), vOk300 = await vAt(300), vOk301 = await vAt(301), vOkm = await vAt(-301);
ok('(8.6) fixed Stripe-scheme vector (t=1700000000, runtime whsec_): verifies at t and t+300 s; rejected (400) at t+301 s and t-301 s', !PS.__err && !!vOk0 && !vOk0.__err && vOk0.id === 'evt_vec_1' && !vOk300.__err && vOk300.id === 'evt_vec_1' && !!vOk301.__err && vOk301.__err.status === 400 && !!vOkm.__err && vOkm.__err.status === 400, `${errMsg(vOk301)} / ${errMsg(vOkm)}`);
const vWrong = await vAt(0, WH_RUNTIME + 'x');
const vBody = await vAt(0, WH_RUNTIME, vRaw.replace('"paid"', '"pai"'));
ok('(8.6) the same vector with a wrong secret, or one body byte changed -> 400', !!vWrong.__err && vWrong.__err.status === 400 && !!vBody.__err && vBody.__err.status === 400, `${errMsg(vWrong)} / ${errMsg(vBody)}`);
const kvW = new FakeKV();
const envW = { ...envStripe, STRIPE_WEBHOOK_SECRET: WH_RUNTIME, ZP_MEMBERS: kvW };
const rawW = evt('evt_vec_store');
const rW = await wh(envW, rawW, stripeSig(WH_RUNTIME, nowS, rawW), ORIGIN_PREVIEW);
ok('(8.6) stripe mode with the runtime whsec_: a signed checkout.session.completed -> 200; cus:, cs: and evt: records written', rW.status === 200 && !!(await kvW.get('cus:cus_proof_evt_vec_store')) && !!(await kvW.get('cs:cs_mock_proofsession_evt_vec_store')) && !!(await kvW.get('evt:evt_vec_store')), `status ${rW.status}`);
const whSrc = (() => { try { return fs.readFileSync(path.join(root, 'functions/api/zp-webhook.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); } catch { return ''; } })();
const psSrc = (() => { try { return fs.readFileSync(path.join(root, 'shared/zp-pay-provider-stripe.js'), 'utf8'); } catch { return ''; } })();
const vfn = psSrc.slice(psSrc.indexOf('export async function verifyStripeSignature'), psSrc.indexOf('export async function verifyWebhook'));
ok('(8.6) raw body verified BEFORE any JSON.parse: zp-webhook.js has no JSON.parse and reads the body once (readBody); in verifyStripeSignature the HMAC compare comes before JSON.parse', !/JSON\.parse/.test(whSrc) && (whSrc.match(/readBody\(/g) || []).length === 1 && vfn.indexOf('timingSafeEqual(') > 0 && vfn.indexOf('JSON.parse(') > vfn.indexOf('timingSafeEqual('), `verify ${vfn.indexOf('timingSafeEqual(')} parse ${vfn.indexOf('JSON.parse(')}`);
ok('(8.6) the webhook secret is read only from ENV_NAMES.stripeWebhookSecret (STRIPE_WEBHOOK_SECRET), and missing -> 503 in stripe mode', C.ENV_NAMES.stripeWebhookSecret === 'STRIPE_WEBHOOK_SECRET' && (await wh({ ...envStripe, STRIPE_WEBHOOK_SECRET: undefined }, rawW, stripeSig(WH_RUNTIME, nowS, rawW), ORIGIN_PREVIEW)).status === 503);

// =====================================================================================================================
section('9. STEPS 4-5: tools (read-only price check; e2e pure parts), unit-proven with a fake fetch, NO network');
const TP = await imp('tools/zp-stripe-price-check.mjs');
const TE = await imp('tools/zp-stripe-e2e.mjs');
const fakeKeyTest = 'sk_' + 'test_' + 'proofOnlyFakeKeyNotReal000';
const toolRun = async (env, responder) => {
  const fk = fakeStripe(responder || stripeResp);
  const out = [];
  let code = -9;
  if (!TP.__err && typeof TP.runPriceCheck === 'function') code = await TP.runPriceCheck(env, { fetch: fk, log: (l) => out.push(String(l)) }).catch(() => -8);
  return { code, out: out.join('\n'), calls: fk.calls };
};
{
  const r0 = await toolRun({});
  ok('(9.4) price check: no key in env -> exit 1, the env var NAME is in the message, NO request', r0.code === 1 && /STRIPE_SECRET_KEY_TEST/.test(r0.out) && r0.calls.length === 0, `code ${r0.code}`);
  const rl = await toolRun({ STRIPE_SECRET_KEY_TEST: FAKE_LIVE_KEY });
  ok('(9.4) price check: a LIVE key (sk_live_) is refused -> exit 1, NO request, key not printed', rl.code === 1 && rl.calls.length === 0 && !rl.out.includes(FAKE_LIVE_KEY) && !rl.out.includes(FAKE_LIVE_KEY.slice(-8)), `code ${rl.code}`);
  const rr = await toolRun({ STRIPE_SECRET_KEY_TEST: FAKE_TEST_KEY });
  const gets = rr.calls.filter((c) => c.method === 'GET');
  ok('(9.4) price check with matching TEST prices -> exit 0; exactly 2 GETs (zp_monthly, zp_lifetime), NO POST; PASS line per plan with the Price id and amount', rr.code === 0 && rr.calls.length === 2 && gets.length === 2 && gets.every((c) => /\/v1\/prices\?/.test(c.url)) && /PASS[^\n]*zp_monthly[^\n]*price_proofMonthly01[^\n]*10000/.test(rr.out) && /PASS[^\n]*zp_lifetime[^\n]*price_proofLifetime01[^\n]*50000/.test(rr.out), `code ${rr.code} calls ${rr.calls.length}\n${rr.out}`);
  ok('(9.4) price check never prints the key (only the sk_test_ prefix and the length)', !rr.out.includes(FAKE_TEST_KEY) && !rr.out.includes(FAKE_TEST_KEY.slice(-8)) && /sk_test_/.test(rr.out) && /length/.test(rr.out), rr.out.split('\n')[0]);
  const rPref = await toolRun({ STRIPE_SECRET_KEY_TEST: FAKE_TEST_KEY, STRIPE_SECRET_KEY: FAKE_LIVE_KEY });
  ok('(9.4) STRIPE_SECRET_KEY_TEST is preferred over STRIPE_SECRET_KEY (the live one is never used)', rPref.code === 0 && rPref.calls.every((c) => c.headers.get('authorization') === 'Bearer ' + FAKE_TEST_KEY), `code ${rPref.code}`);
  const rrk = await toolRun({ STRIPE_SECRET_KEY: 'rk_' + 'test_' + 'proofOnlyFakeKeyNotReal000' });
  ok('(9.4) price check accepts an rk_test_ key via STRIPE_SECRET_KEY', rrk.code === 0, `code ${rrk.code}`);
  const rBad = await toolRun({ STRIPE_SECRET_KEY_TEST: FAKE_TEST_KEY }, (c) => (c.method === 'GET' ? { body: { object: 'list', data: [priceObj('monthly', { unit_amount: 9900 })] } } : sessResp(c)));
  ok('(9.4) price check: a wrong amount -> exit 1 and a FAIL line for zp_monthly', rBad.code === 1 && /FAIL[^\n]*zp_monthly/.test(rBad.out) && rBad.calls.every((c) => c.method === 'GET'), `code ${rBad.code}`);
  const rErr = await toolRun({ STRIPE_SECRET_KEY_TEST: FAKE_TEST_KEY }, () => { throw new Error('network down'); });
  ok('(9.4) price check: a failing request -> exit 1 (no crash, no key printed)', rErr.code === 1 && !rErr.out.includes(FAKE_TEST_KEY), `code ${rErr.code}`);
}
try {
  const pa = (argv) => { try { return TE.parseArgs(argv); } catch (e) { return { __err: e }; } };
  const a1 = pa(['--base', 'https://pay-test.bz-zp-preview.pages.dev/']);
  ok('(9.5) e2e: --base https://pay-test.bz-zp-preview.pages.dev/ parses to the origin without a trailing slash', !TE.__err && a1.base === 'https://pay-test.bz-zp-preview.pages.dev', a1.base || errMsg(a1));
  ok('(9.5) e2e: --base missing, plain http, a path, or an unknown flag -> refused (error, no run)', !!pa([]).__err && !!pa(['--base', 'http://pay-test.bz-zp-preview.pages.dev']).__err && !!pa(['--base', 'https://x.example/a/b']).__err && !!pa(['--base', 'https://x.example', '--bogus']).__err);
  const secretText = 'key ' + 'sk_' + 'test_' + 'AAAAAAAAAAAAAAAA' + ' and ' + 'rk_' + 'test_' + 'BBBBBBBBBBBBBBBB' + ' and ' + 'whsec_' + 'CCCCCCCCCCCCCCCC' + ' cookie zp_access=eyJhbGciOi.abcdefgh Set-Cookie: zp_access=zzzTOKEN; HttpOnly';
  const red = TE.redact ? TE.redact(secretText) : '';
  ok('(9.5) e2e: redact() removes every key, webhook secret, cookie and token value from text', !!red && !/AAAAAAAA|BBBBBBBB|CCCCCCCC|eyJhbGciOi|zzzTOKEN/.test(red) && /\[redacted\]/.test(red), red);
  const dn = TE.assertNotesDenied({ status: 401, text: '{"error":"unauthorized"}' }, 'zpn-s');
  const dnBad = TE.assertNotesDenied({ status: 200, text: 'x zpn-s' }, 'zpn-s');
  ok('(9.5) e2e assertions: notes denied = 401/403 without the sentinel (canned responses)', dn.pass === true && dnBad.pass === false, `${JSON.stringify(dn)} ${JSON.stringify(dnBad)}`);
  const hdrs = new Headers({ 'content-type': 'application/json' });
  const co = TE.assertCheckoutUrl({ status: 200, headers: hdrs, text: '{"url":"https://checkout.stripe.com/c/pay/cs_test_abcdefgh"}', json: { url: 'https://checkout.stripe.com/c/pay/cs_test_abcdefgh' } });
  const coMock = TE.assertCheckoutUrl({ status: 200, headers: new Headers({ 'x-zp-pay-mode': 'mock' }), text: '{"url":"/zp-member/mock-checkout/"}', json: { url: '/zp-member/mock-checkout/' } });
  ok('(9.5) e2e assertions: checkout = a checkout.stripe.com url, status 200, no mock header/text; a mock url FAILS', co.pass === true && coMock.pass === false, `${co.detail} / ${coMock.detail}`);
  const ck = TE.assertSetsCookie('zp_access=abc.def; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2764800');
  const ckBad = TE.assertSetsCookie('zp_access=abc.def; Path=/');
  ok('(9.5) e2e assertions: the success cookie is zp_access with HttpOnly; Secure; SameSite=Lax (canned); missing flags FAIL', ck.pass === true && ckBad.pass === false, `${ck.detail} / ${ckBad.detail}`);
  const tk = 'eyJhbGciOiJIUzI1NiJ9.c2lnbmF0dXJl';
  const tp = TE.tamper ? TE.tamper(tk) : '';
  ok('(9.5) e2e tamper(): same length, different, and the signature part is the one changed (payload flipped)', tp.length === tk.length && tp !== tk && tp.split('.')[0] !== tk.split('.')[0] && tp.split('.')[1] === tk.split('.')[1], tp);
  ok('(9.5) e2e exit code: 0 only when every assertion passed; no assertions or any failure -> 1', TE.exitCodeFor([{ pass: true }, { pass: true }]) === 0 && TE.exitCodeFor([{ pass: true }, { pass: false }]) === 1 && TE.exitCodeFor([]) === 1);
} catch (e) {
  ok('(9.5) e2e tool block ran without an exception (a missing tool or export FAILS here, it does not stop the run)', false, String(e && e.message || e));
}

// =====================================================================================================================
// zp-pay5 (review-zp-pay-out.md findings 1, 2, 5, 6, 7): appended rows. Fail-before on the zp-pay4 tree, pass-after with the fixes.
section('10. zp-pay5: F1 public mock secrets only on localhost + unknown ZP_PAY_MODE fails closed; F2 session id hygiene; F3 amount/currency/ref; F4 event order; F5 safeUrl');
try {
  const PV = 'https://pay-test.bz-zp-preview.pages.dev', PV_HOST = 'pay-test.bz-zp-preview.pages.dev';
  const freshS = () => Math.floor(Date.now() / 1000);
  const jsonOnlyError = (r) => !!r.json && typeof r.json === 'object' && Object.keys(r.json).join(',') === 'error' && noSentinel(r) && !r.headers.get('set-cookie');
  // a COMPLETE Stripe-format checkout.session.completed (amount, currency and our zp_ reference present)
  const evt5 = (id, o = {}, created = freshS(), type = 'checkout.session.completed') => JSON.stringify({ id, object: 'event', type, created, livemode: false, data: { object: { id: 'cs_test_f5' + id.replace(/\W/g, ''), object: 'checkout.session', customer: 'cus_f5_' + id.replace(/\W/g, ''), customer_details: { email: 'reader@example.com' }, payment_status: 'paid', status: 'complete', mode: 'subscription', metadata: { plan: 'monthly' }, amount_total: 10000, currency: 'usd', client_reference_id: 'zp_' + 'ab'.repeat(12), created, livemode: false, ...o } } });
  const sendAt = (env, origin, secret, raw) => wh(env, raw, stripeSig(secret, freshS(), raw), origin);

  // ---- F1(a) ----
  for (const bad of ['Stripe', 'stripe ', 'MOCK', 'x']) {
    const rm = await safe(() => C.resolveMode({ ZP_PAY_MODE: bad }));
    ok(`(10 F1a) resolveMode({ZP_PAY_MODE: ${JSON.stringify(bad)}}) === 'invalid' (no fallback to mock)`, rm === 'invalid', String(rm && rm.__err ? errMsg(rm) : rm));
    const envBad = { ZP_PAY_MODE: bad, ZP_MEMBERS: new FakeKV(), ZP_TOKEN_SECRET: FAKE_TOKEN_SECRET, STRIPE_WEBHOOK_SECRET: FAKE_STRIPE_WH, STRIPE_SECRET_KEY: FAKE_TEST_KEY };
    const rawB = evt5('evt_f1a_' + bad.replace(/\W/g, ''));
    const routes = [
      ['POST /api/zp-checkout', await call(H['zp-checkout'], 'POST', ORIGIN_DEV + '/api/zp-checkout', envBad, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'monthly' }) })],
      ['POST /api/zp-webhook (signed with the env secret)', await sendAt(envBad, ORIGIN_DEV, FAKE_STRIPE_WH, rawB)],
      ['POST /api/zp-webhook (signed with the public mock secret)', await sendAt(envBad, ORIGIN_DEV, mockWh, rawB)],
      ['GET /api/zp-claim (a paid mock session)', await call(H['zp-claim'], 'GET', ORIGIN_DEV + '/api/zp-claim?session_id=' + encodeURIComponent(monthly.paidSession || 'cs_mock_x.y'), envBad)],
      ['POST /api/zp-mock-pay', await call(H['zp-mock-pay'], 'POST', ORIGIN_DEV + '/api/zp-mock-pay', envBad, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session: 'cs_mock_x.y' }) })],
      ['GET /api/zp-notes (a valid mock member cookie)', await getNotes(envBad, { cookie: monthly.cookie || '' })],
      ['GET /api/zp-notes (a token signed with ZP_TOKEN_SECRET, mode mock)', await getNotes(envBad, { authorization: 'Bearer ' + forgeToken(FAKE_TOKEN_SECRET, memberPayload()) })],
      ['GET /api/zp-notes (no token)', await getNotes(envBad, {})],
      ['GET /api/zp-session (a valid mock member cookie)', await call(H['zp-session'], 'GET', ORIGIN_DEV + '/api/zp-session', envBad, { headers: { cookie: monthly.cookie || '' } })],
    ];
    for (const [label, r] of routes) ok(`(10 F1a) ZP_PAY_MODE=${JSON.stringify(bad)}: ${label} -> 503, body {error} only, no notes, no cookie`, r.status === 503 && jsonOnlyError(r), `status ${r.status} ${r.text.slice(0, 80)}`);
    ok(`(10 F1a) ZP_PAY_MODE=${JSON.stringify(bad)}: nothing recorded by any webhook`, envBad.ZP_MEMBERS.map.size === 0, String(envBad.ZP_MEMBERS.map.size));
  }
  ok("(10 F1a) unset / empty ZP_PAY_MODE keeps PAY.mode ('mock'); exact 'mock' / 'stripe' still select those modes", C.resolveMode({}) === C.PAY.mode && C.resolveMode({ ZP_PAY_MODE: '' }) === C.PAY.mode && C.resolveMode(undefined) === C.PAY.mode && C.resolveMode({ ZP_PAY_MODE: 'mock' }) === 'mock' && C.resolveMode({ ZP_PAY_MODE: 'stripe' }) === 'stripe');

  // ---- F1(b): tokens ----
  ok('(10 F1b) config owns the dev-host test: isMockOnlyDevHost(localhost / 127.0.0.1) true; preview, look-alikes and garbage false', typeof C.isMockOnlyDevHost === 'function' && C.isMockOnlyDevHost('localhost') && C.isMockOnlyDevHost('127.0.0.1') && !C.isMockOnlyDevHost(PV_HOST) && !C.isMockOnlyDevHost('localhost.evil.example') && !C.isMockOnlyDevHost('evil-localhost') && !C.isMockOnlyDevHost('') && !C.isMockOnlyDevHost(null) && !C.isMockOnlyDevHost(42));
  const forgedPub = typeof mockSecret === 'string' ? forgeToken(mockSecret, memberPayload({ plan: 'lifetime', exp: nowS + 3600 })) : 'x.y';
  const forgedPubTrial = typeof mockSecret === 'string' ? forgeToken(mockSecret, { v: 1, kind: 'trial', email: 'a@example.com', iat: nowS - 5, exp: nowS + 3600, mode: 'mock' }) : 'x.y';
  const envPvNone = { ZP_MEMBERS: new FakeKV() }; // mock mode on the public preview, NO env secrets
  for (const [label, tok] of [['member (lifetime)', forgedPub], ['trial', forgedPubTrial]]) {
    const rc = await getNotes(envPvNone, { cookie: `${COOKIE}=${tok}` }, PV);
    const rb = await getNotes(envPvNone, { authorization: `Bearer ${tok}` }, PV);
    ok(`(10 F1b) ${PV}, mock mode, no ZP_TOKEN_SECRET: a ${label} token forged offline with the PUBLIC mock secret -> 503/401 (cookie and Bearer), body {error} only`, [401, 503].includes(rc.status) && [401, 503].includes(rb.status) && jsonOnlyError(rc) && jsonOnlyError(rb), `status ${rc.status}/${rb.status}`);
    const rs = await call(H['zp-session'], 'GET', PV + '/api/zp-session', envPvNone, { headers: { cookie: `${COOKIE}=${tok}` } });
    ok(`(10 F1b) ${PV}, no ZP_TOKEN_SECRET: /api/zp-session with the forged ${label} token is not a member`, !(rs.json && rs.json.member === true), `status ${rs.status} ${rs.text.slice(0, 60)}`);
  }
  const envPv = { ZP_MEMBERS: new FakeKV(), ZP_TOKEN_SECRET: FAKE_TOKEN_SECRET, STRIPE_WEBHOOK_SECRET: FAKE_STRIPE_WH }; // mock mode + proper env secrets
  const rPub = await getNotes(envPv, { cookie: `${COOKIE}=${forgedPub}` }, PV);
  ok(`(10 F1b) ${PV}, mock mode WITH ZP_TOKEN_SECRET: the public-secret forged token -> 401, no notes`, rPub.status === 401 && jsonOnlyError(rPub), `status ${rPub.status}`);
  const rEnvTok = await getNotes(envPv, { cookie: `${COOKIE}=${forgeToken(FAKE_TOKEN_SECRET, memberPayload())}` }, PV);
  ok(`(10 F1b) ${PV}, mock mode WITH ZP_TOKEN_SECRET: a token signed with the env secret -> 200 (control)`, rEnvTok.status === 200 && rEnvTok.text.includes(SENTINEL), `status ${rEnvTok.status}`);
  ok('(10 F1b) the token secret is chosen by ONE function, tokenSecret(env, host) in shared/zp-membership.js: preview host + no env secret -> null; localhost -> the mock-only secret; env secret wins anywhere', typeof M.tokenSecret === 'function' && M.tokenSecret({}, PV_HOST) === null && M.tokenSecret({}, 'localhost') === mockSecret && M.tokenSecret({}, '127.0.0.1') === mockSecret && M.tokenSecret({ ZP_TOKEN_SECRET: FAKE_TOKEN_SECRET }, PV_HOST) === FAKE_TOKEN_SECRET && M.tokenSecret({ ZP_TOKEN_SECRET: 'short' }, PV_HOST) === null && M.tokenSecret({ ZP_PAY_MODE: 'Stripe' }, 'localhost') === null);
  const issPv = await safe(() => M.issueAccessToken(envPvNone, { kind: 'trial', email: 'a@example.com', host: PV_HOST }));
  ok('(10 F1b) issueAccessToken(env, {kind, host: <preview>}) with no ZP_TOKEN_SECRET throws (no public-secret token is minted for a public host)', !!(issPv && issPv.__err), typeof issPv === 'string' ? 'minted a token' : errMsg(issPv));
  const vPv = await safe(() => M.verifyAccessToken(envPvNone, forgedPub, Date.now(), { host: PV_HOST }));
  ok('(10 F1b) verifyAccessToken(env, forged, now, {host: <preview>}) -> {ok:false, status 503}', vPv && vPv.ok === false && vPv.status === 503, JSON.stringify(vPv));
  const r127 = await getNotes(envMock, { cookie: `${COOKIE}=${forgedPub}` }, 'http://127.0.0.1:8788');
  ok('(10 F1b) http://127.0.0.1 (local dev server) still uses the mock-only secret (control: local mock flow unchanged)', r127.status === 200, `status ${r127.status}`);
  const rLook = await getNotes(envPvNone, { cookie: `${COOKIE}=${forgedPub}` }, 'https://localhost.bz-zp-preview.pages.dev');
  ok('(10 F1b) a preview alias named "localhost" (https://localhost.bz-zp-preview.pages.dev) is NOT a dev host -> denied', [401, 503].includes(rLook.status) && jsonOnlyError(rLook), `status ${rLook.status}`);

  // ---- F1(b): mock sessions + webhooks on a public host ----
  const forgedSession = (p, paid) => { const body = b64u(JSON.stringify({ p, n: 'ab'.repeat(12), iat: freshS(), paid })); return 'cs_mock_' + body + '.' + hmacB64u(typeof mockSecret === 'string' ? mockSecret : 'x', 'cs_mock.' + body); };
  for (const [label, env] of [['no env secrets', envPvNone], ['env secrets set', envPv]]) {
    const rc = await call(H['zp-claim'], 'GET', PV + '/api/zp-claim?session_id=' + encodeURIComponent(forgedSession('lifetime', 1)), env);
    ok(`(10 F1b) ${PV} (${label}): claim of a PAID mock session forged with the public secret -> 400/503, no cookie`, [400, 503].includes(rc.status) && jsonOnlyError(rc), `status ${rc.status}`);
  }
  const rCoNone = await call(H['zp-checkout'], 'POST', PV + '/api/zp-checkout', envPvNone, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'monthly' }) });
  ok(`(10 F1b) ${PV}, mock mode, no STRIPE_WEBHOOK_SECRET: checkout -> 503 (no session is signed with the public secret)`, rCoNone.status === 503 && jsonOnlyError(rCoNone), `status ${rCoNone.status}`);
  const kvNone = envPvNone.ZP_MEMBERS, kvPv = envPv.ZP_MEMBERS;
  const rawF = evt5('evt_f1b_forged');
  const s0 = kvNone.snap(), s1 = kvPv.snap();
  const rWn = await sendAt(envPvNone, PV, mockWh, rawF);
  ok(`(10 F1b) ${PV}, no STRIPE_WEBHOOK_SECRET: a webhook forged with the PUBLIC mock webhook secret -> 400/503, nothing recorded`, [400, 503].includes(rWn.status) && kvNone.snap() === s0 && kvNone.map.size === 0, `status ${rWn.status}`);
  const rWp = await sendAt(envPv, PV, mockWh, rawF);
  ok(`(10 F1b) ${PV}, STRIPE_WEBHOOK_SECRET set: the public-secret forged webhook -> 400, nothing recorded`, rWp.status === 400 && kvPv.snap() === s1, `status ${rWp.status}`);
  const rWok = await sendAt(envPv, PV, FAKE_STRIPE_WH, rawF);
  ok(`(10 F1b) ${PV}, mock mode: the same event signed with STRIPE_WEBHOOK_SECRET -> 200 and recorded (control)`, rWok.status === 200 && (await kvPv.get('cus:cus_f5_evt_f1b_forged')) != null, `status ${rWok.status}`);
  const pvMp = await call(H['zp-mock-pay'], 'POST', PV + '/api/zp-mock-pay', envPvNone, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session: forgedSession('monthly', 0) }) });
  ok(`(10 F1b) ${PV}, no env secrets: /api/zp-mock-pay with a public-secret session -> 400/503, nothing recorded`, [400, 503].includes(pvMp.status) && kvNone.map.size === 0, `status ${pvMp.status}`);
  // the whole mock flow on the preview host works with env secrets (and only with them)
  const pco = await call(H['zp-checkout'], 'POST', PV + '/api/zp-checkout', envPv, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'lifetime' }) });
  const psess = pco.json && pco.json.url ? new URL(pco.json.url, PV).searchParams.get('session') : '';
  const ppay = await call(H['zp-mock-pay'], 'POST', PV + '/api/zp-mock-pay', envPv, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session: psess }) });
  const pclaim = await call(H['zp-claim'], 'GET', PV + '/api/zp-claim?session_id=' + encodeURIComponent((ppay.json && ppay.json.session_id) || ''), envPv);
  const pnotes = await getNotes(envPv, { cookie: cookieFrom(pclaim) }, PV);
  ok(`(10 F1b) ${PV}, mock mode with ZP_TOKEN_SECRET + STRIPE_WEBHOOK_SECRET: checkout -> mock pay -> claim -> notes 200 (env secrets used, not the public ones)`, pco.status === 200 && ppay.status === 200 && pclaim.status === 200 && pnotes.status === 200, `${pco.status}/${ppay.status}/${pclaim.status}/${pnotes.status}`);
  const pcookieTok = tokenOfCookie(cookieFrom(pclaim));
  const [pp] = pcookieTok.split('.');
  ok('(10 F1b) that preview member token is signed with ZP_TOKEN_SECRET (verifies with it), not with the public mock secret', !!pp && hmacB64u(FAKE_TOKEN_SECRET, pp) === pcookieTok.split('.')[1] && hmacB64u(typeof mockSecret === 'string' ? mockSecret : 'x', pp) !== pcookieTok.split('.')[1]);
  const localSess = monthly.paidSession || 'cs_mock_x.y';
  const pcLocal = await call(H['zp-claim'], 'GET', PV + '/api/zp-claim?session_id=' + encodeURIComponent(localSess), envPv);
  ok(`(10 F1b) a paid mock session made on localhost (public secret) cannot be claimed on ${PV} -> 400, no cookie`, pcLocal.status === 400 && jsonOnlyError(pcLocal), `status ${pcLocal.status}`);
  // ONE owner of the dev-host test (no duplicate host logic)
  const hostUsers = [];
  for (const dir of ['shared', 'functions']) {
    (function walkH(d, rel) { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name), r = rel + '/' + e.name; if (e.isDirectory()) walkH(p, r); else if (/zp-|functions/.test(r) && /\.js$/.test(r)) { /* COMBINED MC, t769u TIGHTENED: shared/zp-email-check.js stays in the scan; ONLY its RESERVED_TLDS array literal ('localhost' is a reserved-TLD list entry, not a host test) is stripped below, so mockOnlyDev or a host test anywhere else in it still fails */ const src = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(r === 'shared/zp-email-check.js' ? /const RESERVED_TLDS\s*=\s*Object\.freeze\(\[[^\]]*\]\)/ : /(?!)/, ''); if (/mockOnlyDev|'localhost'|'127\.0\.0\.1'/.test(src)) hostUsers.push(r); } } })(path.join(root, dir), dir);
  }
  ok('(10 F1b) ORIGINS.mockOnlyDev / the localhost literals are read only in shared/zp-pay-config.js (one host test, isMockOnlyDevHost)', hostUsers.length === 1 && hostUsers[0] === 'shared/zp-pay-config.js', hostUsers.join(' '));

  // ---- F2 ----
  const memberSrc = (() => { try { return fs.readFileSync(path.join(root, 'zp-member/zp-member.js'), 'utf8'); } catch { return ''; } })();
  const succSrc = memberSrc.slice(memberSrc.indexOf('async function success'), memberSrc.indexOf('async function notes'));
  // t925u (M1) retarget: replaceState moved from a finally (every outcome) to the success branch only, so a failed claim keeps ?session_id= in the address bar for the retry button
  ok("(10 F2) zp-member.js success(): ONE history.replaceState, after the awaited claim (claimWithRetry -> /api/zp-claim) and only inside the r.state === 'in' branch (before paint(r.state)); no finally block calls it", (() => { const claimIx = succSrc.indexOf('await claimWithRetry('), inIx = succSrc.indexOf("r.state === 'in'"), repIx = succSrc.indexOf('replaceState('); return claimIx > 0 && inIx > claimIx && repIx > inIx && succSrc.lastIndexOf('replaceState(') === repIx && !/finally\s*\{[^}]*replaceState\(/.test(succSrc) && succSrc.indexOf('paint(r.state)') > repIx; })() && /\/api\/zp-claim/.test(fs.readFileSync(path.join(root, 'shared/zp-claim-flow.js'), 'utf8')));
  // behaviour: run the real module on a fake page twice (claim ok, claim fails)
  const runSuccessPage = async (claim) => {
    const order = [];
    const els = {};
    const el = (id) => (els[id] = els[id] || { id, hidden: true, textContent: '', addEventListener() {} });
    const saved = { document: globalThis.document, location: globalThis.location, history: globalThis.history, fetch: globalThis.fetch };
    const loc = { href: 'http://localhost:8788/zp-member/success/?session_id=cs_test_a1B2c3D4e5F6g7H8&x=1#top', pathname: '/zp-member/success/', search: '?session_id=cs_test_a1B2c3D4e5F6g7H8&x=1', hash: '#top', origin: 'http://localhost:8788' };
    const replaced = [];
    Object.assign(globalThis, { document: { getElementById: el, body: { dataset: { page: 'success' } }, head: { appendChild() {} }, fonts: undefined, createElement: () => ({ style: {} }) }, location: loc, history: { state: null, replaceState: (s, t, u) => { order.push('replaceState'); replaced.push(String(u)); } }, fetch: async (u) => { order.push('fetch ' + String(u).split('?')[0]); if (claim === 'throw') throw new Error('down'); return new Response(JSON.stringify(claim === 'ok' ? { member: true, plan: 'monthly' } : { error: 'x' }), { status: claim === 'ok' ? 200 : 403 }); } });
    try {
      const m = await import(pathToFileURL(path.join(root, 'zp-member/zp-member.js')).href + '?zp5=' + claim + Math.random().toString(36).slice(2)).catch((e) => ({ __err: e }));
      for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
      return { err: m.__err, order, replaced, inShown: !els['zpm-in'] || els['zpm-in'].hidden === false, failedShown: !!els['zpm-failed'] && els['zpm-failed'].hidden === false };
    } finally {
      for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
      globalThis.fetch = spyFetch;
    }
  };
  for (const claim of ['ok', 'fail', 'throw']) {
    const s = await runSuccessPage(claim);
    const claimIx = s.order.indexOf('fetch /api/zp-claim'), repIx = s.order.indexOf('replaceState');
    // ok: the claim runs, then exactly one replaceState with the id stripped (other params + hash kept). fail / throw: the claim runs and replaceState is NEVER called (the id stays for the retry)
    ok(`(10 F2) success page (claim ${claim}): ${claim === 'ok' ? 'replaceState runs after the claim and the new URL has no session_id (other params + hash kept)' : 'the claim ran and history.replaceState was NOT called (session_id stays for the retry)'}`, !s.err && claimIx >= 0 && (claim === 'ok' ? repIx > claimIx && s.replaced.length === 1 && !/session_id|cs_test_/.test(s.replaced[0]) && s.replaced[0] === '/zp-member/success/?x=1#top' : repIx === -1 && s.replaced.length === 0),`${errMsg({ __err: s.err })} order ${s.order.join(' > ')} url ${s.replaced.join(',')}`);
  }
  const ID = 'cs_test_a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuV';
  const sh = typeof TE.shortId === 'function' ? TE.shortId(ID) : null;
  ok('(10 F2) tools/zp-stripe-e2e.mjs shortId(cs_test_...) keeps only the first 12 characters', typeof sh === 'string' && sh.startsWith(ID.slice(0, 12)) && !sh.includes(ID.slice(0, 13)) && !sh.includes(ID.slice(12)), String(sh));
  const red2 = typeof TE.redact === 'function' ? TE.redact('landed on /zp-member/success/?session_id=' + ID + ' and ' + ID.replace('test', 'live')) : '';
  ok('(10 F2) e2e redact() also cuts every cs_test_/cs_live_ id to its first 12 characters', !!red2 && !red2.includes(ID.slice(0, 13)) && !red2.includes(ID.replace('test', 'live').slice(0, 13)) && red2.includes(ID.slice(0, 12)), red2);
  const e2eSrc = (() => { try { return fs.readFileSync(path.join(root, 'tools/zp-stripe-e2e.mjs'), 'utf8'); } catch { return ''; } })();
  ok('(10 F2) e2e main never puts a full session id in the table or a detail line (row.session / detail go through shortId)', /row\.session\s*=\s*shortId\(got\.sessionId\)/.test(e2eSrc) && !/'session ' \+ got\.sessionId/.test(e2eSrc) && !/row\.session\s*=\s*got\.sessionId/.test(e2eSrc));

  // ---- F3 ----
  ok("(10 F3) CLIENT_REF_PREFIX = 'zp_' is exported by shared/zp-pay-config.js; the Stripe provider builds client_reference_id from it (no 'zp_' literal there)", C.CLIENT_REF_PREFIX === 'zp_' && /CLIENT_REF_PREFIX \+ randomHex/.test(psSrc) && !/'zp_'/.test(psSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
  const goodSess = { id: 'cs_test_proofFake01', object: 'checkout.session', payment_status: 'paid', status: 'complete', mode: 'subscription', metadata: { plan: 'monthly' }, customer: 'cus_proofF3', customer_details: { email: 'reader@example.com' }, amount_total: 10000, currency: 'usd', client_reference_id: 'zp_' + 'cd'.repeat(12), created: nowS, livemode: false };
  const claimWith = async (o) => { const fk = fakeStripe(() => ({ body: { ...goodSess, ...o } })); globalThis.fetch = fk; const r = await call(H['zp-claim'], 'GET', PV + '/api/zp-claim?session_id=cs_test_proofFake01', envStripe); globalThis.fetch = spyFetch; return r; };
  const f3Bad = [
    ['wrong amount (9900 for monthly)', { amount_total: 9900 }],
    ['the subscription first invoice is not the monthly amount (50000)', { amount_total: 50000 }],
    ['amount missing', { amount_total: undefined }],
    ['amount as a string "10000"', { amount_total: '10000' }],
    ['wrong currency (eur)', { currency: 'eur' }],
    ['currency missing', { currency: undefined }],
    ['no client_reference_id', { client_reference_id: undefined }],
    ['client_reference_id without the zp_ prefix', { client_reference_id: 'xx_' + 'cd'.repeat(12) }],
    ['client_reference_id ZP_ (prefix is case-sensitive)', { client_reference_id: 'ZP_' + 'cd'.repeat(12) }],
    ['lifetime metadata + payment mode with the monthly amount', { metadata: { plan: 'lifetime' }, mode: 'payment', amount_total: 10000 }],
  ];
  for (const [label, o] of f3Bad) {
    const r = await claimWith(o);
    ok(`(10 F3) stripe claim of a PAID session with ${label} -> 403, no cookie`, r.status === 403 && jsonOnlyError(r), `status ${r.status}`);
  }
  const rUp = await claimWith({ currency: 'USD' });
  ok('(10 F3) control: the same paid session with currency "USD" (case-insensitive compare) and the right amount + zp_ ref -> 200 cookie', rUp.status === 200 && (rUp.headers.get('set-cookie') || '').startsWith(COOKIE + '='), `status ${rUp.status}`);
  const rLt = await claimWith({ metadata: { plan: 'lifetime' }, mode: 'payment', amount_total: 50000 });
  ok('(10 F3) control: a paid lifetime session with 50000 usd + zp_ ref -> 200', rLt.status === 200, `status ${rLt.status}`);
  for (const [envLabel, env, origin, secret] of [['mock (localhost)', { ZP_MEMBERS: new FakeKV() }, ORIGIN_DEV, mockWh], ['stripe', { ...envStripe, ZP_MEMBERS: new FakeKV() }, PV, FAKE_STRIPE_WH]]) {
    for (const type of ['checkout.session.completed', 'checkout.session.async_payment_succeeded']) {
      for (const [label, o] of [['wrong amount', { amount_total: 9900 }], ['wrong currency', { currency: 'eur' }], ['no zp_ ref', { client_reference_id: undefined }], ['foreign ref', { client_reference_id: 'other_1' }]]) {
        const raw = evt5('evt_f3_' + label.replace(/\W/g, '') + type.length, o, freshS(), type);
        const r = await sendAt(env, origin, secret, raw);
        ok(`(10 F3) ${envLabel} webhook ${type} with ${label} -> 200 ignored, NOTHING recorded`, r.status === 200 && env.ZP_MEMBERS.map.size === 0, `status ${r.status} size ${env.ZP_MEMBERS.map.size}`);
      }
    }
    const rOk = await sendAt(env, origin, secret, evt5('evt_f3_ok'));
    ok(`(10 F3) ${envLabel} control: the complete event (10000 usd, zp_ ref) -> recorded`, rOk.status === 200 && (await env.ZP_MEMBERS.get('cus:cus_f5_evt_f3_ok')) != null, `status ${rOk.status}`);
  }
  ok('(10 F3) eventToMembership (pure) rejects a wrong-amount session and accepts the complete one', !PS.__err && PS.eventToMembership(JSON.parse(evt5('evt_f3_pure', { amount_total: 1 }))) === null && !!PS.eventToMembership(JSON.parse(evt5('evt_f3_pure'))));

  // ---- F4 ----
  const kv4 = new FakeKV(), env4 = { ZP_MEMBERS: kv4 };
  const T = freshS();
  const send4 = (id, type, object, created) => { const raw = JSON.stringify({ id, object: 'event', type, created, livemode: false, data: { object } }); return sendAt(env4, ORIGIN_DEV, mockWh, raw); };
  const rec4 = async () => { try { return JSON.parse((await kv4.get('cus:cus_f4')) || '{}'); } catch { return {}; } };
  const tok4 = await safe(() => M.issueAccessToken(env4, { kind: 'member', plan: 'monthly', sub: 'cus_f4' }));
  const notes4 = () => getNotes(env4, { cookie: `${COOKIE}=${tok4}` });
  await sendAt(env4, ORIGIN_DEV, mockWh, evt5('evt_f4_buy', { customer: 'cus_f4' }, T - 100));
  ok('(10 F4) the record stores lastEventCreated (the event created time) after checkout.session.completed', (await rec4()).status === 'active' && (await rec4()).lastEventCreated === T - 100, JSON.stringify(await rec4()));
  await send4('evt_f4_del', 'customer.subscription.deleted', { id: 'sub_f4', object: 'subscription', customer: 'cus_f4', status: 'canceled' }, T);
  ok('(10 F4) customer.subscription.deleted (created T) -> canceled, lastEventCreated T, notes 403', (await rec4()).status === 'canceled' && (await rec4()).lastEventCreated === T && (await notes4()).status === 403);
  const snap4 = kv4.snap();
  const rLate = await send4('evt_f4_late_inv', 'invoice.paid', { id: 'in_f4', object: 'invoice', customer: 'cus_f4', status: 'paid' }, T - 5);
  ok('(10 F4) a LATE invoice.paid (created T-5, delivered after the deletion) -> 200, ignored: record unchanged, still canceled, notes still 403', rLate.status === 200 && (await rec4()).status === 'canceled' && (await rec4()).lastEventCreated === T && (await notes4()).status === 403, `status ${rLate.status} ${JSON.stringify(await rec4())}`);
  ok('(10 F4) the ignored late event wrote no cus: record change (only, at most, its evt: idempotency key)', [...kv4.map.keys()].filter((k) => !snap4.includes(JSON.stringify(k))).every((k) => k.startsWith('evt:')) && kv4.map.get('cus:cus_f4') === JSON.parse(snap4).find(([k]) => k === 'cus:cus_f4')[1]);
  const rLateUpd = await send4('evt_f4_late_upd', 'customer.subscription.updated', { id: 'sub_f4', object: 'subscription', customer: 'cus_f4', status: 'active' }, T - 1);
  ok('(10 F4) a late customer.subscription.updated active (created T-1) is ignored too -> still canceled', rLateUpd.status === 200 && (await rec4()).status === 'canceled');
  const rSame = await send4('evt_f4_same', 'customer.subscription.updated', { id: 'sub_f4', object: 'subscription', customer: 'cus_f4', status: 'canceled' }, T);
  ok('(10 F4) an event with the SAME created second is applied (not older)', rSame.status === 200 && (await rec4()).lastEventId === 'evt_f4_same');
  const rNew = await send4('evt_f4_new_inv', 'invoice.paid', { id: 'in_f4b', object: 'invoice', customer: 'cus_f4', status: 'paid' }, T + 1);
  ok('(10 F4) a NEWER invoice.paid (created T+1) is applied -> active, lastEventCreated T+1, notes 200 (control)', rNew.status === 200 && (await rec4()).status === 'active' && (await rec4()).lastEventCreated === T + 1 && (await notes4()).status === 200);
  ok("(10 F4) DENY_STATUSES unchanged (canceled, refunded, revoked); past_due is not added (recorded in the report)", JSON.stringify(C.DENY_STATUSES) === JSON.stringify(['canceled', 'refunded', 'revoked']));

  // ---- F5 ----
  const su = J.safeUrl;
  ok('(10 F5) shared/zp-join.js exports safeUrl', typeof su === 'function');
  if (typeof su === 'function') {
    for (const u of ['/\\evil.com', '/\\/evil.com', '/zp-member/\\x', '\\\\evil.com', '//evil.com', 'https://evil.example/', 'javascript:alert(1)', '']) ok(`(10 F5) safeUrl rejects ${JSON.stringify(u)}`, su(u) === false);
    ok('(10 F5) safeUrl still accepts a same-site path and the Stripe hosted Checkout url (control)', su('/zp-member/mock-checkout/?session=cs_mock_a.b&plan=monthly') === true && su('https://checkout.stripe.com/c/pay/cs_test_abc') === true);
  }
} catch (e) {
  ok('(10) zp-pay5 block ran without an exception (a missing export FAILS here, it does not stop the run)', false, String(e && e.stack || e).slice(0, 400));
}
globalThis.fetch = spyFetch;

// =====================================================================================================================
section('7. no secrets, no network');
const SECRET_RE = /sk_(live|test)_[A-Za-z0-9]{10,}|rk_(live|test)_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,}/;
const scan = staticFiles.concat(liveFiles.filter((f) => f.startsWith('functions/'))).filter((f) => !/\.(png|jpe?g|webp|gif|woff2?|ttf|glb|gltf|mp3|mp4|ico|bin)$/i.test(f));
const secretHits = scan.filter((f) => SECRET_RE.test(fs.readFileSync(path.join(root, f), 'utf8')));
ok(`(7) no secret-shaped value (sk_/rk_ live|test, whsec_) in any static or functions file (${scan.length} text files)`, secretHits.length === 0, secretHits.join(' '));
const thisSrc = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
ok('(7) this proof file holds no secret-shaped literal either', !SECRET_RE.test(thisSrc));
ok('(7) no real host contacted: global fetch spy saw 0 calls', spyCalls.length === 0, spyCalls.join(' '));
ok('(7) no socket connect attempted', netAttempts.length === 0, netAttempts.join(' '));
net.Socket.prototype.connect = realConnect;

console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-pay: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
