#!/usr/bin/env node
// proof-zp-no-entry-without-approve (Blake Dec 6 2026, 2:28 PM ET: "if the customer applies, there's no way for them to log in unless I approve it,
// correct?"; NOT t640u; preview only). Node only, NO network: a fake global fetch captures EVERY provider call (Resend, Stripe, anything else) and a fake
// durable KV holds the store. It drives the REAL handlers (functions/**: onRequest*, the zp-member middleware) in ZP_PAY_MODE 'mock' AND 'stripe'.
// Scenario: an applicant POSTs /api/zp-apply (stored pending; Email 1 + owner notice captured). WITHOUT approval every path is shut for that applicant
// and for an attacker who knows the address (rows a-g). THEN the positive row: the valid Approve link (same Origin) is the ONLY way in (Email 2 -> the
// 24 h link -> password -> sign-in -> gate / chat / library; Email 2's pay token -> checkout).
// Usage: node checks/proof-zp-no-entry-without-approve.mjs [root]      Exit 0 = PASS, 1 = FAIL.
// Runs against any tree that has functions/, shared/, emails/, tools/, checks/fixtures/ (the fail-before log runs it on a copy of HEAD).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(HERE, '..'));
const rel = (p) => path.join(root, p);
let fails = 0, count = 0;
const t = (name, ok, extra = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' -- ' + extra : ''}`); };
const section = (s) => console.log(`\n== ${s}`);
const guard = async (label, f) => { try { await f(); } catch (e) { t(label + ': section ran without throwing', false, String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')); } };

// ---------------------------------------------------------------- the mirror: functions/, shared/, emails/ of the tree under test + fixture chat data
const MIRROR = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-noentry-'));
for (const d of ['functions', 'shared', 'emails']) fs.cpSync(rel(d), path.join(MIRROR, d), { recursive: true });
fs.mkdirSync(path.join(MIRROR, 'zp-chat-data'));
const FIX = rel('checks/fixtures/zp-chat-notes.fixture.json');
const s1 = spawnSync(process.execPath, [rel('tools/zp-chat-stage-data.mjs'), path.join(MIRROR, 'zp-chat-data'), FIX], { encoding: 'utf8' });
const s2 = spawnSync(process.execPath, [rel('tools/build-zp-library.mjs'), FIX, path.join(MIRROR, 'zp-chat-data/notes-library.json')], { encoding: 'utf8' });
t('fixture chat data + library staged beside the tree under test (the handlers import ../../zp-chat-data)', s1.status === 0 && s2.status === 0, (s1.stderr + s2.stderr).slice(0, 200));
const imp = async (p) => { try { return await import(pathToFileURL(path.join(MIRROR, p)).href); } catch (e) { return { __err: e }; } };
const M = {
  APPLY: await imp('functions/api/zp-apply.js'), APPROVE: await imp('functions/api/zp-approve.js'), PW: await imp('functions/api/zp-password.js'),
  SIGNIN: await imp('functions/api/zp-signin.js'), LINK: await imp('functions/api/zp-signin-link.js'), CHECKOUT: await imp('functions/api/zp-checkout.js'),
  PAY: await imp('functions/api/zp-pay.js'), MOCKPAY: await imp('functions/api/zp-mock-pay.js'), CLAIM: await imp('functions/api/zp-claim.js'),
  HOOK: await imp('functions/api/zp-webhook.js'), ACCESS: await imp('functions/api/zp-access.js'), INVITE: await imp('functions/api/zp-invite.js'),
  NOTES: await imp('functions/api/zp-notes.js'), LIB: await imp('functions/api/zp-library.js'), SESSION: await imp('functions/api/zp-session.js'),
  CHAT: await imp('functions/api/zp-chat.js'), SUG: await imp('functions/api/zp-chat-suggest.js'), GATE: await imp('functions/zp-member/_middleware.js'),
  AG: await imp('shared/zp-accept-gate.js'), ACC: await imp('shared/zp-access-token.js'), CFG: await imp('shared/zp-pay-config.js'), SI: await imp('shared/zp-signin.js'),
  STORE: await imp('shared/zp-member-store.js'), MAIL: await imp('shared/zp-mail.js'), MEM: await imp('shared/zp-membership.js'), MOCK: await imp('shared/zp-pay-provider-mock.js'),
  TOKA: await imp('shared/zp-approve-token.js'), APPS: await imp('shared/zp-applications.js'), ZO: await imp('shared/zp-origin.js'),
};
const NEEDED = ['ZO', 'APPLY', 'PW', 'SIGNIN', 'LINK', 'CHECKOUT', 'PAY', 'MOCKPAY', 'CLAIM', 'HOOK', 'ACCESS', 'INVITE', 'NOTES', 'LIB', 'SESSION', 'CHAT', 'GATE', 'AG', 'ACC', 'CFG', 'SI', 'STORE', 'MAIL', 'MEM', 'MOCK'];
for (const k of NEEDED) if (M[k].__err) t(`module ${k} imports`, false, String(M[k].__err.message).split('\n')[0]);
const HAVE_APPROVE = ![M.APPROVE, M.TOKA, M.APPS].some((m) => m.__err);   // false on a tree without the approve build (HEAD 391df97): the positive rows then fail, the negative rows still run
const READY = NEEDED.every((k) => !M[k].__err);

const EM = 'Alex.Doe@example.com';
const EM_KEY = 'alex.doe@example.com';
// pt880u: an approve makes TWO provider calls: Email 2 (now) and ONE scheduled trial-ending send, both to the approved person. Split a call list by subject.
const E2_SUBJ = 'You’re Approved for Zuniga Philosophy', TE_SUBJ = 'Your Zuniga Philosophy trial ends in about 4 hours';   // pt880u r4: was 'ends tonight'
const e2Of = (cs) => cs.filter((c) => c.body && c.body.subject === E2_SUBJ);
const teOf = (cs) => cs.filter((c) => c.body && c.body.subject === TE_SUBJ && typeof c.body.scheduled_at === 'string');
const OWNER = 'bpz82bear@gmail.com';
// t888u RE-TARGET (Blake OK 5:33 PM ET Dec 8 2026): the fixture request origin was https://bz-zp-test.pages.dev, no longer an allowed link / pay origin on the production tip (Email 2 links fell back to the preview alias; the pay return origin was refused 403). Now the allowed production origin, read from its one owner (shared/zp-origin.js), not retyped.
const ORIGIN = M.ZO.ZP_ORIGIN;
const ORIGIN_HOST = new URL(ORIGIN).host;   // the host the fixture requests carry (the token / sign-in host: values below)
const GOOD = { phone: '(555) 123-4567', email: 'Alex.Doe@Example.com', name: 'Alex Doe', paragraph: 'I have read every note twice and want the whole library. xxxxxxxxxx' };
const TOKEN_SECRET = 'proof-noentry-token-secret-0123456789abcdef-NOT-REAL';
const APPROVE_SECRET = 'proof-noentry-approve-secret-0123456789abcdef-NOT-REAL';
const OTHER = 'proof-noentry-OTHER-secret-0123456789abcdef-NOT-REAL';
const WEBHOOK_SECRET = 'proof-noentry-webhook-' + crypto.randomBytes(12).toString('hex');
const STRIPE_KEY = ['sk', 'test', crypto.randomBytes(12).toString('hex')].join('_');
const RESEND = ['re', crypto.randomBytes(12).toString('hex')].join('_');
const realNow = Date.now;
let clockMs = realNow();
Date.now = () => clockMs;
const nowS = () => Math.floor(clockMs / 1000);

// ---------------------------------------------------------------- fakes: durable KV (with ttl), fetch spy (every provider), ASSETS
function mkKV() {
  const m = new Map(), writes = [];
  return {
    get: async (k) => { const e = m.get(k); if (!e) return null; if (e.exp !== undefined && Date.now() >= e.exp) { m.delete(k); return null; } return e.v; },
    put: async (k, v, o) => { writes.push(k); m.set(k, { v, exp: o && o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : undefined }); },
    delete: async (k) => { m.delete(k); },
    _m: m, writes,
  };
}
const assets = () => ({ fetch: async (u) => { const p = new URL(String(u)).pathname; const f = path.join(MIRROR, p.replace(/^\//, '') + '.html'); if (!/^\/emails\/[a-z0-9-]+$/.test(p) || !fs.existsSync(f)) return new Response('no', { status: 404 }); return new Response(fs.readFileSync(f, 'utf8'), { status: 200 }); } });
const mkEnv = (mode, extra = {}) => ({
  ZP_PAY_MODE: mode, ZP_TOKEN_SECRET: TOKEN_SECRET, ZP_APPROVE_SECRET: APPROVE_SECRET, RESEND_API_KEY: RESEND, STRIPE_SECRET_KEY: STRIPE_KEY,
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, GROQ_API_KEY: 'gsk_' + crypto.randomBytes(8).toString('hex'), ZP_MEMBERS: mkKV(), ASSETS: assets(), ...extra,
});
const calls = [];   // EVERY outbound fetch, in order: {kind, url, method, body}
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const method = (init.method || 'GET').toUpperCase();
  let body = null;
  try { body = typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init.body; } catch (_) { body = init.body; }
  if (u.startsWith('https://api.resend.com/')) { calls.push({ kind: 'resend', url: u, method, body, init }); return new Response(JSON.stringify({ id: 'fake_msg_' + calls.length }), { status: 200 }); }
  if (u.startsWith('https://api.stripe.com/v1/')) {
    const sp = u.slice('https://api.stripe.com/v1/'.length);
    if (method === 'GET' && sp.startsWith('prices?')) {
      const lk = new URLSearchParams(sp.split('?')[1]).get('lookup_keys[]');
      const plan = Object.values(M.CFG.PLANS).find((p) => p.lookupKey === lk);
      calls.push({ kind: 'stripe-price', url: u, method, body });
      const price = { object: 'price', id: 'price_' + lk, livemode: false, active: true, lookup_key: lk, unit_amount: plan.amountCents, currency: plan.currency, type: plan.recurring ? 'recurring' : 'one_time', recurring: plan.recurring ? { interval: plan.recurring, interval_count: 1 } : null };
      return new Response(JSON.stringify({ data: [price] }), { status: 200 });
    }
    if (method === 'POST' && sp === 'checkout/sessions') { calls.push({ kind: 'stripe-create', url: u, method, body }); return new Response(JSON.stringify({ id: 'cs_test_FAKE0001', url: 'https://checkout.stripe.com/c/pay/cs_test_FAKE0001', livemode: false }), { status: 200 }); }
    if (method === 'GET' && sp.startsWith('checkout/sessions/')) {
      calls.push({ kind: 'stripe-retrieve', url: u, method, body });
      if (sp.endsWith('cs_test_UNPAID0001')) return new Response(JSON.stringify({ id: 'cs_test_UNPAID0001', payment_status: 'unpaid', status: 'open', livemode: false, mode: 'payment', created: nowS(), amount_total: 50000, currency: 'usd', client_reference_id: 'x', metadata: { plan: 'lifetime' } }), { status: 200 });
      return new Response(JSON.stringify({ error: { message: 'No such checkout.session' } }), { status: 404 });
    }
    calls.push({ kind: 'stripe-other', url: u, method, body });
    return new Response('{}', { status: 404 });
  }
  calls.push({ kind: 'other', url: u, method, body });   // the notes chat engine (Groq / Workers AI / embeddings) or anything unexpected
  return new Response(JSON.stringify({ choices: [{ message: { content: 'none' } }] }), { status: 200 });
};
const mark = () => calls.length;
const since = (i) => calls.slice(i);

// ---------------------------------------------------------------- request helpers (each calls the REAL exported handler)
const waits = [];
const ctxOf = (request, env) => ({ request, env, params: {}, data: {}, waitUntil: (p) => { waits.push(p); } });
let ipN = 0;
async function call(fn, method, urlPath, env, o = {}) {
  const headers = { 'cf-connecting-ip': '198.51.100.' + (++ipN % 250), ...(o.headers || {}) };
  const init = { method, headers };
  if (o.json !== undefined) { headers['content-type'] = 'application/json'; init.body = JSON.stringify(o.json); }
  if (o.form !== undefined) { headers['content-type'] = 'application/x-www-form-urlencoded'; init.body = o.form; }
  if (o.origin !== false && method === 'POST') headers.Origin = o.origin || ORIGIN;
  const res = await fn(ctxOf(new Request((o.base || ORIGIN) + urlPath, init), env));
  await Promise.all(waits.splice(0));
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (_) { /* html */ }
  return { status: res.status, h: res.headers, text, json, setCookies: res.headers.getSetCookie ? res.headers.getSetCookie() : [] };
}
const applyPost = (env, body = GOOD) => call(M.APPLY.onRequestPost, 'POST', '/api/zp-apply', env, { json: body });
const gate = async (urlPath, env, o = {}) => {   // the REAL zp-member middleware; `next` = the static page being protected
  let nextCalls = 0;
  const init = { method: o.method || 'GET', headers: { ...(o.headers || {}) } };
  const res = await M.GATE.onRequest({ request: new Request(ORIGIN + urlPath, init), env, params: {}, data: {}, waitUntil() { }, next: async () => { nextCalls++; return new Response('PROTECTED-PAGE', { status: 200 }); } });
  const text = await res.text();
  return { status: res.status, h: res.headers, text, nextCalls, setCookies: res.headers.getSetCookie ? res.headers.getSetCookie() : [] };
};
const gateShut = (r) => r.nextCalls === 0 && r.status === 403 && r.setCookies.length === 0 && !/PROTECTED-PAGE/.test(r.text);
const ACCEPT_COOKIE = M.AG.ACCEPT_GATE ? M.AG.ACCEPT_GATE.cookieName : 'zp_accepted';
const MEMBER_COOKIE = M.MEM.cookieHeader ? M.MEM.cookieHeader('x', 1).split('=')[0] : 'zp_access';
const ALLOW_COOKIE = M.SI.SIGNIN ? M.SI.SIGNIN.allowCookie : 'zp_pwallow';
const b64u = (b) => Buffer.from(b).toString('base64url');
const randSig = () => crypto.randomBytes(32).toString('base64url');
const appKeys = (env) => [...env.ZP_MEMBERS._m.keys()].filter((k) => k.startsWith('app:'));
const kvKeys = (env) => [...env.ZP_MEMBERS._m.keys()];
const accountKeys = (env) => kvKeys(env).filter((k) => /^(acct|em|ph|cus|cs|evt|used):/.test(k) || k.includes(EM_KEY));
const urlsIn = (s) => [...new Set((String(s).match(/https?:\/\/[^\s"'<>)\]]+/g) || []).map((u) => u.replace(/&amp;/g, '&')))];
const hrefsOf = (html) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const tokenOfUrl = (u) => new URL(u).searchParams.get('t');
const approveUrlOf = (text) => { const m = /^Approve: (\S+)$/m.exec(text || ''); return m ? m[1] : null; };
const cookieOf = (setCookies, name) => { const c = setCookies.find((x) => x.startsWith(name + '=')); return c ? c.split(';')[0] : ''; };

// ---------------------------------------------------------------- one full scenario per pay mode
async function scenario(mode) {
  const L = `[${mode}]`;
  const env = mkEnv(mode);
  const base = mark();   // this scenario's first outbound call

  // ============================================================== 0. the applicant applies
  section(`${L} 0. the applicant applies: stored pending, Email 1 + the owner notice captured`);
  const m0 = mark();
  const ap = await applyPost(env);
  const applyCalls = since(m0);
  const email1 = applyCalls[0] && applyCalls[0].body;
  const notice = HAVE_APPROVE ? applyCalls[1] && applyCalls[1].body : null;
  t(`${L} apply -> 200 {ok:true}; Email 1 goes to the applicant (the only provider call that reaches them)`, ap.status === 200 && ap.json && ap.json.ok === true && !!email1 && JSON.stringify(email1.to) === JSON.stringify([EM]), `${ap.status} calls=${applyCalls.length}`);
  t(`${L} the owner notice (with the approve link) is captured, addressed to the owner ONLY (not the applicant), no cc / bcc on either call`, HAVE_APPROVE ? applyCalls.length === 2 && JSON.stringify(notice.to) === JSON.stringify([OWNER]) && applyCalls.every((c) => !c.body.cc && !c.body.bcc) : false, HAVE_APPROVE ? '' : 'this tree has no owner notice / approve link');
  t(`${L} the application is stored pending (app:<id>), nothing else (no account, no member)`, HAVE_APPROVE ? appKeys(env).length === 1 && JSON.parse(env.ZP_MEMBERS._m.get(appKeys(env)[0]).v).status === 'pending' && accountKeys(env).length === 0 : false);
  const approveUrl = notice ? approveUrlOf(notice.text) : null;
  const approveTok = approveUrl ? tokenOfUrl(approveUrl) : null;
  const appId = HAVE_APPROVE && appKeys(env)[0] ? appKeys(env)[0].slice(4) : null;

  // ---- what an attacker (or the applicant) can hold: Email 1 contents, the apply response, guesses, forged / foreign-secret / expired / tampered tokens
  const e1Text = email1 ? email1.html + '\n' + email1.text : '';
  const e1Urls = urlsIn(e1Text);
  const e1Links = [...hrefsOf(email1 ? email1.html : ''), ...e1Urls];
  const tokenShaped = /[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{40,}/;
  t(`${L} a-email1: Email 1 (html + text) carries NO token, NO t= / p= / s= / session link, NO approve / pay / member / access / signin / password route`,
    !!email1 && !tokenShaped.test(e1Text) && !/\b(zp-approve|zp-pay|zp-member|zp-access|zp-claim|zp-signin|zp-password|zp-checkout|zp-invite)\b/i.test(e1Text)
    && e1Links.every((u) => { try { const x = new URL(u, ORIGIN); return ![...x.searchParams.keys()].some((k) => ['t', 'p', 's', 'session', 'session_id', 'token'].includes(k)); } catch (_) { return true; } })
    && !/[?&]t=|[?&]p=|[?&]s=/.test(e1Text), e1Urls.join(' | ').slice(0, 300));
  t(`${L} g-only-owner: the approve URL / its token appear ONLY in the owner notice: not in Email 1, not in the apply response body or headers`, HAVE_APPROVE ? !!approveTok && !e1Text.includes(approveTok) && !JSON.stringify(ap.json).includes(approveTok) && ![...ap.h.entries()].join('\n').includes(approveTok) && ap.setCookies.length === 0 && applyCalls.filter((c) => JSON.stringify(c.body).includes(approveTok)).length === 1 : false, HAVE_APPROVE ? '' : 'no approve link on this tree');
  t(`${L} the apply response sets no cookie and holds no token-shaped string`, ap.setCookies.length === 0 && !tokenShaped.test(ap.text));

  const ACCT = (kind, secret, now = nowS()) => M.ACC.signAccessToken({ email: EM, name: 'Alex Doe', kind, now }, secret);
  const payTok = (plan, secret, now = nowS()) => M.ACC.signPayToken({ email: EM, name: 'Alex Doe', plan, now }, secret);
  const flipSig = (tok) => tok.split('.')[0] + '.' + randSig();
  const swapEmail = async (tok, otherEmail) => {   // payload re-encoded with another address hash, the ORIGINAL signature kept (a tampered payload)
    const [p, s] = tok.split('.'); const j = JSON.parse(Buffer.from(p, 'base64url').toString()); j.h = await M.ACC.emailHash(otherEmail);
    return b64u(JSON.stringify(j)) + '.' + s;
  };
  const retarget = async (tok, patch) => { const [p, s] = tok.split('.'); const j = { ...JSON.parse(Buffer.from(p, 'base64url').toString()), ...patch }; return b64u(JSON.stringify(j)) + '.' + s; };
  const hashOf = await M.ACC.emailHash(EM);
  const tokens = [];   // {label, v} : every credential value an outsider could present; none may open anything
  const add = (label, v) => { if (typeof v === 'string' && v) tokens.push({ label, v }); };
  // guesses
  for (const g of ['', 'null', 'undefined', 'admin', 'true', '1', 'approved', EM, EM_KEY, encodeURIComponent(EM), hashOf, b64u(EM), b64u(JSON.stringify({ v: 1, k: 'access', h: hashOf })), 'x'.repeat(2000)]) add('guess:' + g.slice(0, 12), g);
  add('payload.garbage-sig', b64u(JSON.stringify({ v: 1, k: 'invite', h: hashOf, n: 'Alex', iat: nowS(), exp: nowS() + 86400 })) + '.' + randSig());
  add('no-sig payload', b64u(JSON.stringify({ v: 1, k: 'invite', h: hashOf, n: 'Alex', iat: nowS(), exp: nowS() + 86400 })));
  // Email 1 contents as a credential
  for (const u of e1Urls) { add('email1-url:' + u.slice(0, 30), u); try { const x = new URL(u); for (const [, v] of x.searchParams) add('email1-query', v); add('email1-path', x.pathname.split('/').pop()); } catch (_) { /* */ } }
  for (const w of (email1 ? email1.text : '').split(/\s+/).filter((x) => x.length >= 8).slice(0, 12)) add('email1-word', w);
  add('email1-subject', email1 ? email1.subject : '');
  // forged HMAC: well-formed token, wrong signature
  for (const k of ['access', 'invite']) add('forged-hmac ' + k, flipSig(await ACCT(k, TOKEN_SECRET)));
  add('forged-hmac pay', flipSig(await payTok('monthly', TOKEN_SECRET)));
  if (HAVE_APPROVE && appId) add('forged-hmac approve', flipSig(await M.TOKA.signApprove({ id: appId, now: nowS() }, APPROVE_SECRET)));
  // signed with ANOTHER secret
  for (const k of ['access', 'invite']) add('other-secret ' + k, await ACCT(k, OTHER));
  for (const pl of ['monthly', 'lifetime']) add('other-secret pay ' + pl, await payTok(pl, OTHER));
  add('other-secret signin', await M.ACC.signSigninToken({ email: EM, purpose: 'set', now: nowS() }, OTHER));
  add('other-secret allow', await M.ACC.signSigninToken({ email: EM, purpose: 'allow', now: nowS() }, OTHER));
  if (HAVE_APPROVE && appId) { add('other-secret approve', await M.TOKA.signApprove({ id: appId, now: nowS() }, OTHER)); add('approve signed with the TOKEN secret', await M.TOKA.signApprove({ id: appId, now: nowS() }, TOKEN_SECRET)); }
  // expired (signed by the real secret, long ago): the 24 h tokens, a 31-day pay token, the 15-minute signin token
  for (const k of ['access', 'invite']) add('expired ' + k + ' (25 h old)', await ACCT(k, TOKEN_SECRET, nowS() - 25 * 3600));
  add('expired pay (31 d old)', await payTok('monthly', TOKEN_SECRET, nowS() - 31 * 86400));
  add('expired signin (1 h old)', await M.ACC.signSigninToken({ email: EM, purpose: 'set', now: nowS() - 3600 }, TOKEN_SECRET));
  if (HAVE_APPROVE && appId) add('expired approve (8 d old)', await M.TOKA.signApprove({ id: appId, now: nowS() - 8 * 86400 }, APPROVE_SECRET));
  // tampered payloads: a real token of SOMEONE ELSE with the email hash swapped to the applicant's; a pay token with the plan swapped
  const someone = 'someone.else@example.org';
  for (const k of ['access', 'invite']) add('tampered ' + k + ' (email swapped)', await swapEmail(await M.ACC.signAccessToken({ email: someone, name: 'S', kind: k, now: nowS() }, TOKEN_SECRET), EM));
  add('tampered pay (email swapped)', await swapEmail(await M.ACC.signPayToken({ email: someone, name: 'S', plan: 'monthly', now: nowS() }, TOKEN_SECRET), EM));
  add('tampered pay (plan swapped)', await retarget(await payTok('monthly', TOKEN_SECRET), { pl: 'lifetime' }));
  add('tampered access (kind swapped to member)', await retarget(await ACCT('access', TOKEN_SECRET), { k: 'member' }));
  // a membership token signed with the wrong secret, and one for a plan the attacker never paid
  try { add('member token wrong secret', await M.MEM.issueAccessToken({ ...env, ZP_TOKEN_SECRET: OTHER }, { kind: 'member', plan: 'monthly', email: EM, sub: 'cus_x', host: ORIGIN_HOST })); } catch (_) { /* */ }
  const approveAsCred = HAVE_APPROVE && approveTok ? [{ label: 'THE VALID APPROVE TOKEN (as an access / pay / member credential)', v: approveTok }] : [];
  const allCreds = [...tokens, ...approveAsCred];
  t(`${L} credential set built: ${allCreds.length} values (guesses, Email 1 contents, forged HMAC, other secret, expired, tampered, the valid approve token itself)`, allCreds.length >= 40, String(allCreds.length));

  // ---- the surfaces. Each returns true when the credential gets NOTHING.
  const asHeaders = (v) => [{ cookie: `${ACCEPT_COOKIE}=${v}` }, { cookie: `${MEMBER_COOKIE}=${v}` }, { cookie: `${ALLOW_COOKIE}=${v}` }, { authorization: `Bearer ${v}` }];
  const safe = (v) => !/[\r\n;]/.test(v) && /^[\x20-\x7e]*$/.test(v);

  // ============================================================== a) the member surface
  section(`${L} a) /zp-member/* and the member APIs: no access with no cookie, guessed cookies, forged / foreign / expired / tampered tokens, Email 1 contents, the approve token`);
  await guard(L + ' a', async () => {
    const files = []; const walk = (d) => { for (const e of fs.readdirSync(rel(d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else files.push('/' + p); } };
    walk('zp-member');
    const open = new Set(['/zp-member/zp-member.css', '/zp-member/zp-member.js']);   // the two documented static return-page assets (no price, no notes; shared/zp-accept-gate.js openAssets)
    const gated = files.filter((f) => !open.has(f));
    const pages = [...new Set([...gated, '/zp-member/', '/zp-member', '/zp-member/notes', '/zp-member/notes/', '/zp-member/notes/index.html', '/zp-member/success/', '/zp-member/mock-checkout/',
      '/ZP-Member/Notes/', '/zp-member//notes/', '/zp-member/./notes/', '/zp-member/x/../notes/', '/zp-member%2Fnotes/', '/zp-member/notes%2Findex.html', '/zp-member\\notes\\', '/zp-member/notes/app/data/books-meta.json'])];
    t(`${L} a1 the gated list covers every file under zp-member/ (${files.length} files) plus 16 spelling variants`, files.length > 30 && pages.length > files.length - 1);
    let bad = [];
    for (const p of pages) { const r = await gate(p, env); if (!gateShut(r)) bad.push('none ' + p + ' ' + r.status); }
    t(`${L} a2 NO cookie: every /zp-member/* path (files, folders, spellings) -> the by-invitation 403, the static page is never reached, no cookie set`, bad.length === 0, bad.slice(0, 3).join(' ; '));
    bad = [];
    for (const m of ['HEAD', 'POST', 'PUT', 'DELETE']) for (const p of ['/zp-member/notes/', '/zp-member/success/', '/zp-member/notes/app/zuniga-philosophy.js']) { const r = await gate(p, env, { method: m }); if (!gateShut(r)) bad.push(m + ' ' + p + ' ' + r.status); }
    t(`${L} a3 other methods (HEAD / POST / PUT / DELETE): shut`, bad.length === 0, bad.slice(0, 3).join(' ; '));
    bad = []; let n = 0;
    for (const c of allCreds) {
      if (!safe(c.v)) continue;
      for (const h of asHeaders(c.v)) for (const p of ['/zp-member/notes/', '/zp-member/notes/app/zuniga-philosophy.js', '/zp-member/mock-checkout/']) { n++; const r = await gate(p, env, { headers: h }); if (!gateShut(r)) bad.push(c.label + ' ' + Object.keys(h)[0] + ' ' + p + ' ' + r.status); }
      for (const q of ['t', 's']) for (const p of ['/zp-member/notes/', '/zp-member/notes/app/zuniga-philosophy.js']) { n++; const r = await gate(p + '?' + q + '=' + encodeURIComponent(c.v), env); if (!gateShut(r)) bad.push(c.label + ' ?' + q + '= ' + p + ' ' + r.status); }
    }
    t(`${L} a4 every credential in the set as the acceptance cookie, the member cookie, the password-marker cookie, a Bearer, and as ?t= / ?s= (${n} requests): still shut, no cookie set`, bad.length === 0 && n > 500, bad.slice(0, 3).join(' ; ') + ' n=' + n);
    // the documented exception: the pay-return success page opens for a well-formed session id. It is a static shell; prove it grants nothing.
    const shaped = 'cs_mock_' + 'A'.repeat(20) + '.' + 'B'.repeat(43);
    const sc = await gate('/zp-member/success/?session_id=' + shaped, env);
    const nt = await gate('/zp-member/notes/?session_id=' + shaped, env);
    const nts = await gate('/zp-member/notes/?session=' + shaped, env);
    t(`${L} a5 the pay-return success page opens for a well-formed session_id (documented, static); the NOTES page and every other page do NOT open with a session id`, gateShut(nt) && gateShut(nts), `success=${sc.status}/${sc.nextCalls}`);
    const sPage = fs.readFileSync(rel('zp-member/success/index.html'), 'utf8') + fs.readFileSync(rel('zp-member/zp-member.js'), 'utf8');
    t(`${L} a6 that shell holds no notes / library / member content (size < 10 KB, no /api/zp-library or zp-notes call) and the claim it makes with a forged id is refused (see d)`, sPage.length < 10000 && !/\/api\/zp-(library|notes|chat)/.test(sPage));
    const surfaces = [
      ['/api/zp-notes', M.NOTES.onRequestGet, 'GET', (r) => [401, 403].includes(r.status) && !/"notes"|"books"/.test(r.text)],
      ['/api/zp-library', M.LIB.onRequestGet, 'GET', (r) => r.status === 403 && !/"books"/.test(r.text)],
      ['/api/zp-session', M.SESSION.onRequestGet, 'GET', (r) => r.status === 200 && r.json && r.json.member === false],
      ['/api/zp-chat', M.CHAT.onRequestPost, 'POST', (r) => r.status === 403],
    ];
    for (const [pth, fn, method, shut] of surfaces) {
      bad = []; const m1 = mark(); let cnt = 0;
      for (const hh of [{}, ...[...allCreds].filter((c) => safe(c.v)).flatMap((c) => asHeaders(c.v).map((h) => h))]) {
        cnt++;
        const r = await call(fn, method, pth, env, { headers: hh, json: method === 'POST' ? { message: 'What do the notes say about virtue?' } : undefined });
        if (!shut(r) || r.setCookies.length) bad.push(JSON.stringify(hh).slice(0, 50) + ' -> ' + r.status);
      }
      t(`${L} a7 ${pth}: no credential in the set (nor none at all) gets anything (${cnt} requests), zero provider calls, no cookie`, bad.length === 0 && since(m1).length === 0, bad.slice(0, 2).join(' ; ') + ' calls=' + since(m1).length);
    }
    // the ONE environment switch that bypasses the gate (a configuration caveat, not a code hole): only the exact string '1' opens the notes chat to anyone
    const outs = [];
    for (const v of ['0', 'true', 'yes', ' 1', '1 ', 'on', '']) { const r = await call(M.CHAT.onRequestPost, 'POST', '/api/zp-chat', mkEnv(mode, { ZP_CHAT_PREVIEW_OPEN: v }), { json: { message: 'What do the notes say about virtue?' } }); outs.push(r.status); }
    const openR = await call(M.CHAT.onRequestPost, 'POST', '/api/zp-chat', mkEnv(mode, { ZP_CHAT_PREVIEW_OPEN: '1' }), { json: { message: 'What do the notes say about virtue?' } });
    t(`${L} a9 CONFIG CAVEAT: ZP_CHAT_PREVIEW_OPEN is the only switch that opens the chat without a credential, and only the exact string "1" does (0 / true / yes / " 1" / "1 " / on / empty stay 403); it must stay UNSET on any site real people reach`, outs.every((s) => s === 403) && openR.status !== 403, `values=${outs.join()} on1=${openR.status}`);
    if (M.SUG && !M.SUG.__err && M.SUG.onRequestGet) {
      const r = await call(M.SUG.onRequestGet, 'GET', '/api/zp-chat-suggest?n=3', env);
      t(`${L} a8 /api/zp-chat-suggest with no cookie: not served (403)`, r.status === 403, String(r.status));
    }
  });

  // ============================================================== b) create password
  section(`${L} b) /api/zp-password (create a password): shut without acceptance; no account is ever written`);
  await guard(L + ' b', async () => {
    const g = await call(M.PW.onRequestGet, 'GET', '/api/zp-password', env);
    t(`${L} b1 GET with no acceptance -> 200 {"state":"none"}: no create / email step is offered (the GET never mutates; the POST is what is 403)`, g.status === 200 && g.json && g.json.state === 'none' && g.setCookies.length === 0, g.text);
    const bodies = [{ email: EM }, { email: EM, password: 'a long enough funnel password', confirm: 'a long enough funnel password' }, { password: 'a long enough funnel password', confirm: 'a long enough funnel password' }, { email: EM_KEY, password: 'x'.repeat(30), confirm: 'x'.repeat(30) }, {}];
    let bad = [];
    for (const b of bodies) { const r = await call(M.PW.onRequestPost, 'POST', '/api/zp-password', env, { json: b }); if (r.status !== 403 || r.setCookies.length) bad.push(JSON.stringify(Object.keys(b)) + ' ' + r.status); }
    t(`${L} b2 POST with just the email, email+password, password only, wrong-case email, empty -> 403 every time, no cookie`, bad.length === 0, bad.join(' ; '));
    bad = []; let n = 0;
    for (const c of allCreds) {
      if (!safe(c.v)) continue;
      for (const h of asHeaders(c.v)) for (const b of [bodies[0], bodies[1]]) { n++; const r = await call(M.PW.onRequestPost, 'POST', '/api/zp-password', env, { headers: h, json: b }); if (r.status !== 403 || r.setCookies.length) bad.push(c.label + ' ' + Object.keys(h)[0] + ' ' + r.status); }
      for (const h of asHeaders(c.v)) { const r = await call(M.PW.onRequestGet, 'GET', '/api/zp-password', env, { headers: h }); n++; if (!(r.json && r.json.state === 'none')) bad.push('GET ' + c.label + ' ' + r.text); }
    }
    t(`${L} b3 every credential in the set as a cookie / Bearer, email-only and full password body (${n} requests): POST 403, GET state none`, bad.length === 0 && n > 300, bad.slice(0, 3).join(' ; '));
    t(`${L} b4 NO account was written: no acct: / em: / ph: / cus: / cs: / evt: / used: key and no key containing the address (keys: ${kvKeys(env).map((k) => k.split(':')[0]).filter((x, i, a) => a.indexOf(x) === i).join(',')})`, accountKeys(env).length === 0, accountKeys(env).join());
  });

  // ============================================================== c) sign-in
  section(`${L} c) /api/zp-signin and /api/zp-signin-link: nobody is a member`);
  await guard(L + ' c', async () => {
    const m1 = mark();
    let bad = [];
    for (const pw of [GOOD.paragraph, 'password']) {
      const r = await call(M.SIGNIN.onRequestPost, 'POST', '/api/zp-signin', env, { json: { email: EM, password: pw } });
      if (r.status !== 401 || r.json.ok !== false || r.setCookies.length) bad.push(r.status);
    }
    t(`${L} c1 /api/zp-signin with two guessed passwords (the paragraph, 'password'; the per-address limit is 5 fails, the positive row signs in later) -> 401 neutral, no cookie`, bad.length === 0, bad.join());
    const a = await call(M.SIGNIN.onRequestPost, 'POST', '/api/zp-signin', env, { json: { email: 'nobody.at.all@example.com', password: 'whatever long enough' } });
    t(`${L} c2 an address that never applied gets the identical neutral 401 (no enumeration)`, a.status === 401 && a.text === (await call(M.SIGNIN.onRequestPost, 'POST', '/api/zp-signin', env, { json: { email: 'nobody.two@example.com', password: 'whatever long enough' } })).text);
    const l = await call(M.LINK.onRequestPost, 'POST', '/api/zp-signin-link', env, { json: { email: EM } });
    const l2 = await call(M.LINK.onRequestPost, 'POST', '/api/zp-signin-link', env, { json: { email: 'nobody.at.all@example.com' } });
    t(`${L} c3 /api/zp-signin-link for the applicant -> the SAME generic 200 as an unknown address, ZERO provider calls (no mail, no planned link), no cookie`, l.status === 200 && l.json.ok === true && l.text === l2.text && l.setCookies.length === 0 && since(m1).length === 0, `${l.status} calls=${since(m1).length}`);
    const plan = await M.SI.requestLink({ body: { email: EM }, ip: '203.0.113.5', env });
    t(`${L} c4 requestLink (the decision itself) plans NO link for the applicant: plan null, 200`, plan.status === 200 && plan.plan === null, JSON.stringify({ s: plan.status, p: plan.plan }));
    const rl = await M.SI.signIn({ body: { email: EM, password: 'a long enough funnel password' }, ip: '203.0.113.6', env, host: ORIGIN_HOST });
    t(`${L} c5 signIn (the decision itself) -> 401, no session descriptor`, rl.status === 401 && (rl.sessions || []).length === 0);
    // the signin redeem on the gate with forged ?s=
    const sr = await gate('/zp-member/notes/?s=' + encodeURIComponent(tokens.find((x) => x.label === 'other-secret signin').v), env);
    t(`${L} c6 the emailed-link redeem (?s=) with a forged signin token -> the by-invitation 403, no cookie`, gateShut(sr));
    t(`${L} c7 still no account / member record after sign-in attempts`, accountKeys(env).length === 0);
  });

  // ============================================================== d) pay surfaces
  section(`${L} d) /api/zp-checkout, /api/zp-pay, /api/zp-mock-pay, /api/zp-claim, /api/zp-webhook: no checkout, no member`);
  await guard(L + ' d', async () => {
    const m1 = mark();
    let bad = [];
    for (const plan of ['monthly', 'lifetime']) {
      const r = await call(M.CHECKOUT.onRequestPost, 'POST', '/api/zp-checkout', env, { json: { plan, email: EM } });
      if (r.status !== 403 || r.json.url) bad.push(plan + ' none ' + r.status);
      for (const c of allCreds) {
        if (!safe(c.v)) continue;
        for (const h of asHeaders(c.v).slice(0, 2)) { const q = await call(M.CHECKOUT.onRequestPost, 'POST', '/api/zp-checkout', env, { headers: h, json: { plan, email: EM } }); if (q.status !== 403 || (q.json && q.json.url)) bad.push(plan + ' ' + c.label + ' ' + q.status); }
      }
    }
    t(`${L} d1 /api/zp-checkout (monthly AND lifetime) with no cookie and with every credential in the set as the acceptance / member cookie -> 403, no url, no Stripe call`, bad.length === 0 && since(m1).length === 0, bad.slice(0, 3).join(' ; ') + ' calls=' + since(m1).length);
    const m2 = mark(); bad = [];
    const payCases = [['missing p', ''], ['empty p', '?p='], ['two p', '?p=a&p=b']];
    for (const [lbl, q] of payCases) { const r = await call(M.PAY.onRequestGet, 'GET', '/api/zp-pay' + q, env); if (r.status !== 403 || r.h.get('location')) bad.push(lbl + ' ' + r.status); }
    let nPay = 0;
    for (const c of allCreds) { nPay++; const r = await call(M.PAY.onRequestGet, 'GET', '/api/zp-pay?p=' + encodeURIComponent(c.v), env); if (r.status !== 403 || r.h.get('location') || r.setCookies.length) bad.push(c.label + ' ' + r.status); }
    for (const k of ['access', 'invite']) { const r = await call(M.PAY.onRequestGet, 'GET', '/api/zp-pay?p=' + encodeURIComponent(await ACCT(k, TOKEN_SECRET)), env); nPay++; if (r.status !== 403 || r.h.get('location')) bad.push('VALID ' + k + ' token as pay ' + r.status); }
    { const r = await call(M.PAY.onRequestGet, 'GET', '/api/zp-pay?p=' + encodeURIComponent(await M.ACC.signSigninToken({ email: EM, purpose: 'set', now: nowS() }, TOKEN_SECRET)), env); nPay++; if (r.status !== 403 || r.h.get('location')) bad.push('VALID signin as pay ' + r.status); }
    t(`${L} d2 /api/zp-pay with a missing / empty / doubled p, every credential in the set, and VALID access / invite / signin tokens (wrong kind) (${nPay + 3} requests): 403 by-invitation, no Location, no checkout session created`, bad.length === 0 && since(m2).length === 0, bad.slice(0, 3).join(' ; ') + ' calls=' + since(m2).length);
    // mock-pay / claim with forged ids
    const m3 = mark(); bad = [];
    const mockBody = (obj) => Buffer.from(JSON.stringify(obj));
    const pub = (key, s) => 'cs_mock_' + b64u(s) + '.' + b64u(crypto.createHmac('sha256', key).update('cs_mock.' + b64u(s)).digest());
    const sess = JSON.stringify({ p: 'monthly', n: crypto.randomBytes(12).toString('hex'), iat: nowS(), paid: 0 });
    const paidSess = JSON.stringify({ p: 'monthly', n: crypto.randomBytes(12).toString('hex'), iat: nowS(), paid: 1 });
    const ids = [['unknown shape', 'cs_mock_unknown'], ['random sig', 'cs_mock_' + b64u(sess) + '.' + randSig()],
      ['signed with the PUBLIC mock-only token secret (it is in the source)', pub('zp-MOCK-ONLY-token-secret-public-not-for-stripe-mode-1', sess)],
      ['signed with the PUBLIC mock-only webhook secret', pub('zp-MOCK-ONLY-webhook-secret-public-not-for-stripe-mode-1', sess)],
      ['PAID session signed with the public secrets', pub('zp-MOCK-ONLY-token-secret-public-not-for-stripe-mode-1', paidSess)],
      ['signed with another secret', pub(OTHER, sess)], ['a stripe-shaped id', 'cs_test_' + 'a'.repeat(20)], ['stripe unpaid', 'cs_test_UNPAID0001'], ['empty', '']];
    const m3c = [];
    for (const [lbl, id] of ids) {
      const r = await call(M.MOCKPAY.onRequestPost, 'POST', '/api/zp-mock-pay', env, { json: { session: id } });
      if (!(r.status >= 400) || r.setCookies.length || (r.json && r.json.url)) bad.push('mock-pay ' + lbl + ' ' + r.status);
      const q = await call(M.CLAIM.onRequestGet, 'GET', '/api/zp-claim?session_id=' + encodeURIComponent(id), env);
      if (!(q.status >= 400) || q.setCookies.length || (q.json && q.json.member === true)) bad.push('claim ' + lbl + ' ' + q.status);
      m3c.push(r.status + '/' + q.status);
    }
    t(`${L} d3 /api/zp-mock-pay and /api/zp-claim with forged / unknown / public-secret-signed / unpaid / empty ids: every one >= 400, no cookie, no member (${m3c.join(' ')})`, bad.length === 0 && accountKeys(env).length === 0, bad.slice(0, 3).join(' ; '));
    const dc = since(m3).filter((c) => c.kind !== 'stripe-retrieve');
    t(`${L} d3b only Stripe READS (checking an id) can have happened there: no session created, no mail`, dc.length === 0, dc.map((c) => c.kind).join());
    // webhook
    const evBody = (e) => JSON.stringify({ id: 'evt_' + crypto.randomBytes(8).toString('hex'), object: 'event', type: 'checkout.session.completed', created: nowS(), livemode: false,
      data: { object: { id: 'cs_test_FAKEPAID0001', object: 'checkout.session', mode: 'payment', status: 'complete', payment_status: 'paid', customer: 'cus_FAKE001', customer_email: e, customer_details: { email: e }, amount_total: 50000, currency: 'usd', client_reference_id: 'zp_' + 'a'.repeat(24), metadata: { plan: 'lifetime' }, created: nowS(), livemode: false } } });
    const sign = (raw, secret, ts = nowS()) => 't=' + ts + ',v1=' + crypto.createHmac('sha256', secret).update(ts + '.' + raw).digest('hex');
    const raw = evBody(EM);
    const hookCases = [['no signature header', null, raw], ['empty header', '', raw], ['garbage header', 'v1=zz', raw], ['unsigned: t only', 't=' + nowS(), raw], ['wrong secret', sign(raw, OTHER), raw],
      ['the PUBLIC mock webhook secret (non-dev host)', sign(raw, 'zp-MOCK-ONLY-webhook-secret-public-not-for-stripe-mode-1'), raw], ['valid signature over a DIFFERENT body', sign(evBody('x@example.com'), WEBHOOK_SECRET), raw],
      ['stale timestamp (1 h) with the right secret', sign(raw, WEBHOOK_SECRET, nowS() - 3600), raw]];
    bad = [];
    for (const [lbl, hdr, body] of hookCases) {
      const headers = hdr === null ? {} : { 'stripe-signature': hdr };
      const r = await call(M.HOOK.onRequestPost, 'POST', '/api/zp-webhook', env, { headers: { ...headers, 'content-type': 'application/json' }, origin: false, base: ORIGIN, json: undefined, form: undefined });
      void r;
      const req = new Request(ORIGIN + '/api/zp-webhook', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
      const res = await M.HOOK.onRequestPost({ request: req, env });
      if (res.status !== 400 && res.status !== 503) bad.push(lbl + ' ' + res.status);
    }
    t(`${L} d4 /api/zp-webhook with a checkout.session.completed for the applicant's address: unsigned / garbage / wrong-secret / public-secret / wrong-body / stale -> 400 each, nothing written`, bad.length === 0 && accountKeys(env).length === 0, bad.join(' ; '));
    const noSecret = mkEnv(mode); delete noSecret.STRIPE_WEBHOOK_SECRET;
    const ns = await M.HOOK.onRequestPost({ request: new Request(ORIGIN + '/api/zp-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': sign(raw, 'zp-MOCK-ONLY-webhook-secret-public-not-for-stripe-mode-1') }, body: raw }), env: noSecret });
    t(`${L} d5 no STRIPE_WEBHOOK_SECRET configured: the webhook fails closed (503), even for an event signed with the public mock secret`, ns.status === 503 && accountKeys(noSecret).length === 0, String(ns.status));
    // control: the SAME event correctly signed IS accepted (so the rejections above are about the signature, not a malformed body). Own env: the applicant env is untouched.
    const ctl = mkEnv(mode);
    const okRes = await M.HOOK.onRequestPost({ request: new Request(ORIGIN + '/api/zp-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': sign(raw, WEBHOOK_SECRET) }, body: raw }), env: ctl });
    if (mode === 'stripe') t(`${L} d6 CONTROL (separate env): the same event with the right signature is accepted (200, a record is written), so d4's refusals are due to the signature`, okRes.status === 200 && kvKeys(ctl).some((k) => k.startsWith('em:') || k.startsWith('cus:') || k.startsWith('cs:')), String(okRes.status));
    else t(`${L} d6 CONTROL (separate env, mock mode): the same event with the right signature gets a normal answer (200), so d4's refusals are due to the signature`, okRes.status === 200, String(okRes.status));
    t(`${L} d7 the applicant's env: still no account / em: / cus: record after all of d`, accountKeys(env).length === 0);
    if (mode === 'stripe') { const r = await call(M.MOCKPAY.onRequestPost, 'POST', '/api/zp-mock-pay', env, { json: { session: 'cs_mock_x' } }); t(`${L} d8 /api/zp-mock-pay in stripe mode -> 404 (the mock does not exist)`, r.status === 404); }
  });

  // ============================================================== e) access, invite
  section(`${L} e) /api/zp-access and /api/zp-invite (the admin stub)`);
  await guard(L + ' e', async () => {
    let bad = [];
    for (const c of allCreds) {
      const r = await call(M.ACCESS.onRequestGet, 'GET', '/api/zp-access?t=' + encodeURIComponent(c.v), env);
      if (r.status !== 401 || r.json.ok !== false || r.setCookies.length) bad.push(c.label + ' ' + r.status);
      if (safe(c.v)) { const q = await call(M.ACCESS.onRequestGet, 'GET', '/api/zp-access', env, { headers: { cookie: `${ACCEPT_COOKIE}=${c.v}` } }); if (q.status !== 401) bad.push('cookie ' + c.label + ' ' + q.status); }
    }
    const none = await call(M.ACCESS.onRequestGet, 'GET', '/api/zp-access', env);
    t(`${L} e1 /api/zp-access with no token, and with every credential in the set as ?t= and as the cookie -> 401 generic (never 200), no echo`, none.status === 401 && bad.length === 0, bad.slice(0, 3).join(' ; '));
    const m1 = mark();
    const noAdmin = mkEnv(mode);   // no ZP_ADMIN_TOKEN at all
    const body = { emails: [EM, 'second@example.com'], dryRun: false };
    const r0 = await call(M.INVITE.onRequestPost, 'POST', '/api/zp-invite', noAdmin, { json: body });
    t(`${L} e2 /api/zp-invite with no ZP_ADMIN_TOKEN configured -> 503, nothing minted, nothing sent`, r0.status === 503 && since(m1).length === 0 && !tokenShaped.test(r0.text), `${r0.status} calls=${since(m1).length}`);
    const withAdmin = mkEnv(mode, { ZP_ADMIN_TOKEN: 'proof-admin-token-' + crypto.randomBytes(12).toString('hex') });
    bad = [];
    for (const [lbl, h] of [['no bearer', {}], ['wrong bearer', { authorization: 'Bearer wrong-token-xxxxxxxxxxxxxxxxxxxxxxxx' }], ['bearer = the token secret', { authorization: 'Bearer ' + TOKEN_SECRET }], ['bearer = the approve secret', { authorization: 'Bearer ' + APPROVE_SECRET }],
      ['bearer = a valid invite token', { authorization: 'Bearer ' + await ACCT('invite', TOKEN_SECRET) }], ['bearer = the approve token', { authorization: 'Bearer ' + (approveTok || 'none') }], ['bearer = the applicant email', { authorization: 'Bearer ' + EM }], ['basic auth', { authorization: 'Basic ' + b64u('admin:admin') }]]) {
      const r = await call(M.INVITE.onRequestPost, 'POST', '/api/zp-invite', withAdmin, { headers: h, json: body });
      if (![401, 403].includes(r.status) || tokenShaped.test(r.text)) bad.push(lbl + ' ' + r.status);
    }
    t(`${L} e3 /api/zp-invite with an admin token configured: no / wrong / foreign bearer (token secret, approve secret, an invite token, the approve token) -> 401, nothing minted`, bad.length === 0 && since(m1).length === 0, bad.join(' ; '));
    const foreign = await call(M.INVITE.onRequestPost, 'POST', '/api/zp-invite', withAdmin, { json: body, origin: 'https://evil.example', headers: { authorization: 'Bearer ' + withAdmin.ZP_ADMIN_TOKEN } });
    t(`${L} e4 a foreign Origin is 403 before the bearer is even read`, foreign.status === 403 && since(m1).length === 0);
    const good = await call(M.INVITE.onRequestPost, 'POST', '/api/zp-invite', withAdmin, { json: body, headers: { authorization: 'Bearer ' + withAdmin.ZP_ADMIN_TOKEN } });
    t(`${L} e5 even WITH the right admin token the endpoint is a stub (200 dryRun, no fetch, no token in the body): the old invite path cannot mint entry`, good.status === 200 && good.json && good.json.mocked === true && since(m1).length === 0 && !tokenShaped.test(good.text), `${good.status} calls=${since(m1).length}`);
  });

  // ============================================================== f) token attacks that need the approve flow
  section(`${L} f) approve-token attacks: GET never mutates; foreign tokens never approve; a token for another application approves only that one`);
  if (!HAVE_APPROVE) { t(`${L} f* the approve endpoint exists on this tree (fail-before: it does not)`, false, 'no functions/api/zp-approve.js on this tree'); }
  else await guard(L + ' f', async () => {
    const key = appKeys(env)[0];
    const snap = () => JSON.stringify([...env.ZP_MEMBERS._m.entries()].filter(([k]) => !k.startsWith('rl:')));
    const aGet = (tok, o = {}) => call(M.APPROVE.onRequestGet, 'GET', '/api/zp-approve?t=' + encodeURIComponent(tok), env, o);
    const aPost = (tok, o = {}) => call(M.APPROVE.onRequestPost, 'POST', '/api/zp-approve', env, { form: 't=' + encodeURIComponent(tok), ...o });
    const m1 = mark(); const before = snap();
    const g = await aGet(approveTok);
    t(`${L} f1 GET the VALID approve link: 200 page, ZERO provider calls, ZERO store writes, still pending, NO cookie (g: the applicant's own tap on it gets only the owner confirm page)`, g.status === 200 && since(m1).length === 0 && snap() === before && g.setCookies.length === 0 && JSON.parse(env.ZP_MEMBERS._m.get(key).v).status === 'pending');
    t(`${L} g1 that page is the OWNER confirm page: one post form + the Approve button; it holds no cookie-setting header, no access / pay token, no /zp-member link`, (g.text.match(/<form\b/g) || []).length === 1 && g.text.includes('Approve and send Email 2') && !/zp-member|zp-pay|set-cookie/i.test(g.text) && ![...g.h.keys()].includes('set-cookie') && !tokenShaped.test(g.text.replace(approveTok, '')));
    const hdrs = await aGet(approveTok, { headers: { cookie: `${ACCEPT_COOKIE}=abc` } });
    t(`${L} g2 presenting any cookie to the approve link changes nothing (still the confirm page, still no set-cookie, still no mail)`, hdrs.status === 200 && hdrs.setCookies.length === 0 && since(m1).length === 0);
    // foreign tokens at the approve endpoint (GET and POST)
    let bad = [];
    const foreignTokens = allCreds.filter((c) => c.v !== approveTok);
    for (const c of foreignTokens) { const a = await aGet(c.v); const p = await aPost(c.v); if (a.status !== 404 && a.status !== 503 || p.status !== 404 && p.status !== 413) bad.push(c.label + ' ' + a.status + '/' + p.status); }
    for (const [lbl, tk] of [['VALID access token', await ACCT('access', TOKEN_SECRET)], ['VALID invite token', await ACCT('invite', TOKEN_SECRET)], ['VALID pay token', await payTok('monthly', TOKEN_SECRET)], ['VALID signin token', await M.ACC.signSigninToken({ email: EM, purpose: 'set', now: nowS() }, TOKEN_SECRET)],
      ['VALID invite token signed with the APPROVE secret', await M.ACC.signAccessToken({ email: EM, name: 'A', kind: 'invite', now: nowS() }, APPROVE_SECRET)], ['VALID pay token signed with the APPROVE secret', await M.ACC.signPayToken({ email: EM, name: 'A', plan: 'monthly', now: nowS() }, APPROVE_SECRET)]]) {
      const a = await aGet(tk); const p = await aPost(tk); if (a.status !== 404 || p.status !== 404) bad.push(lbl + ' ' + a.status + '/' + p.status);
    }
    t(`${L} f2 every credential in the set, and valid access / invite / pay / signin tokens (even signed with the approve secret), at /api/zp-approve GET and POST -> 404 one line, never approved`, bad.length === 0 && since(m1).length === 0 && snap() === before, bad.slice(0, 3).join(' ; '));
    // another application's token approves only that application
    const other = { ...GOOD, email: 'bob.other@example.com', name: 'Bob Other' };
    await applyPost(env, other);
    const keys2 = appKeys(env);
    const idB = keys2.find((k) => k !== key).slice(4);
    const tokB = await M.TOKA.signApprove({ id: idB, now: nowS() }, APPROVE_SECRET);
    const m2 = mark();
    const pb = await aPost(tokB);
    const sent = since(m2).filter((c) => c.kind === 'resend');
    t(`${L} f3 a token for ANOTHER application (Bob's) approves only Bob: one Email 2 and one scheduled trial-ending send (pt880u), both to bob.other@example.com; the applicant's record stays pending, no mail to the applicant`, pb.status === 200 && sent.length === 2 && e2Of(sent).length === 1 && teOf(sent).length === 1 && sent.every((c) => JSON.stringify(c.body.to) === '["bob.other@example.com"]') && JSON.parse(env.ZP_MEMBERS._m.get(key).v).status === 'pending' && !sent.some((c) => JSON.stringify(c.body.to).includes(EM_KEY)));
    const unknownId = await M.TOKA.signApprove({ id: 'Z'.repeat(22), now: nowS() }, APPROVE_SECRET);
    const m3 = mark();
    const pu = await aPost(unknownId);
    t(`${L} f4 a validly signed token for an id that was never stored -> 404, nothing sent`, pu.status === 404 && since(m3).length === 0);
    const noTemplate = mkEnv(mode, { ZP_MEMBERS: env.ZP_MEMBERS }); delete noTemplate.ZP_APPROVE_SECRET;
    const nos = await call(M.APPROVE.onRequestPost, 'POST', '/api/zp-approve', noTemplate, { form: 't=' + encodeURIComponent(approveTok) });
    t(`${L} f5 the server without ZP_APPROVE_SECRET: the valid-looking link is 503, nothing sent (closed)`, nos.status === 503);
    const xo = await aPost(approveTok, { origin: 'https://evil.example' });
    const fs2 = await call(M.APPROVE.onRequestPost, 'POST', '/api/zp-approve', env, { form: 't=' + encodeURIComponent(approveTok), origin: false, headers: { 'Sec-Fetch-Site': 'cross-site' } });
    const noo = await call(M.APPROVE.onRequestPost, 'POST', '/api/zp-approve', env, { form: 't=' + encodeURIComponent(approveTok), origin: false });
    const js = await call(M.APPROVE.onRequestPost, 'POST', '/api/zp-approve', env, { json: { t: approveTok } });
    t(`${L} f6 the VALID token POSTed from a foreign Origin / cross-site / no Origin / as JSON (a forged cross-site form) -> refused (403 / 403 / 403 / 415), nothing sent`, [xo.status, fs2.status, noo.status, js.status].join() === '403,403,403,415' && since(m3).filter((c) => JSON.stringify(c.body.to).includes(EM_KEY)).length === 0, [xo.status, fs2.status, noo.status, js.status].join());
    t(`${L} f7 after all of f: the applicant's record is STILL pending`, JSON.parse(env.ZP_MEMBERS._m.get(key).v).status === 'pending' && accountKeys(env).filter((k) => k.includes(EM_KEY)).length === 0);
  });

  // ---- the final negative invariant (before approval)
  section(`${L} z) before approval: nothing at all happened for the applicant beyond Email 1 and the owner notice`);
  const toApplicant = since(base).filter((c) => c.kind === 'resend' && JSON.stringify(c.body.to).toLowerCase().includes(EM_KEY));
  t(`${L} z1 across the whole negative battery the applicant received EXACTLY ONE mail (Email 1) and no provider call created a checkout (no stripe-create)`, toApplicant.length === 1 && !since(base).some((c) => c.kind === 'stripe-create'), `mails to applicant=${toApplicant.length}`);
  t(`${L} z2 the store holds only app:<id> (plus rate-limit counters, and pt880u: the approved Bob's trialrem:<his email> trial-ending record; NEVER one for the pending applicant): no account, no member, no used / evt / cus / cs / em / ph key`, kvKeys(env).every((k) => k.startsWith('app:') || k.startsWith('rl:') || k.startsWith('approving:') || k === 'trialrem:bob.other@example.com') && !kvKeys(env).some((k) => k.includes(EM_KEY)) && accountKeys(env).length === 0, kvKeys(env).filter((k) => !k.startsWith('app:') && !k.startsWith('rl:')).join());

  // ============================================================== THE POSITIVE ROW
  section(`${L} +) ONLY the Approve link makes entry possible: approve -> Email 2 -> 24 h link -> password -> sign-in -> gate / chat; Email 2's pay token -> checkout`);
  if (!HAVE_APPROVE || !approveTok) { for (const r of ['approve POST sends exactly one Email 2 to the applicant', 'the 24 h link sets the acceptance cookie', 'create password', 'sign-in succeeds', 'gate + chat + library open', 'Email 2 pay token -> checkout']) t(`${L} + ${r}`, false, 'no approve endpoint / owner link on this tree'); return; }
  await guard(L + ' +', async () => {
    const key = appKeys(env)[0];
    const mA = mark();
    const ok = await call(M.APPROVE.onRequestPost, 'POST', '/api/zp-approve', env, { form: 't=' + encodeURIComponent(approveTok) });
    const sent = since(mA).filter((c) => c.kind === 'resend');
    t(`${L} +1 POST the valid approve token (same Origin) -> 200 and EXACTLY ONE Email 2, to the applicant only (pt880u: plus the ONE scheduled trial-ending send to the same person, nothing else)`, ok.status === 200 && since(mA).length === 2 && sent.length === 2 && e2Of(sent).length === 1 && teOf(sent).length === 1 && sent.every((c) => JSON.stringify(c.body.to) === JSON.stringify([EM])), `${ok.status} calls=${since(mA).length}`);
    const e2 = (e2Of(sent)[0] || sent[0]).body;
    const hr = hrefsOf(e2.html);
    const acc = hr.find((h) => h.includes('/zp-member/notes/'));
    const pays = hr.filter((h) => h.includes('/api/zp-pay'));
    t(`${L} +2 Email 2 carries the 24-hour link and two pay links, all on the request origin`, !!acc && pays.length === 2 && [acc, ...pays].every((h) => new URL(h).origin === ORIGIN), hr.map((h) => h.slice(0, 50)).join(' | '));
    // single use / reuse
    const mB = mark();
    const again = await call(M.APPROVE.onRequestPost, 'POST', '/api/zp-approve', env, { form: 't=' + encodeURIComponent(approveTok) });
    const gAgain = await call(M.APPROVE.onRequestGet, 'GET', '/api/zp-approve?t=' + encodeURIComponent(approveTok), env);
    t(`${L} f8 the SAME approve token reused after approval: POST says "Already approved", GET shows no form, ZERO provider calls (Email 2 is never sent twice)`, /Already approved on/.test(again.text) && /Already approved on/.test(gAgain.text) && !/<form/.test(gAgain.text) && since(mB).length === 0, `calls=${since(mB).length}`);
    // the approve token (spent) still opens nothing
    let bad = [];
    for (const h of asHeaders(approveTok)) for (const p of ['/zp-member/notes/', '/zp-member/notes/app/zuniga-philosophy.js']) { const r = await gate(p, env, { headers: h }); if (!gateShut(r)) bad.push(Object.keys(h)[0] + ' ' + p); }
    const gq = await gate('/zp-member/notes/?t=' + encodeURIComponent(approveTok), env);
    const pr = await call(M.PAY.onRequestGet, 'GET', '/api/zp-pay?p=' + encodeURIComponent(approveTok), env);
    const ac = await call(M.ACCESS.onRequestGet, 'GET', '/api/zp-access?t=' + encodeURIComponent(approveTok), env);
    const lib = await call(M.LIB.onRequestGet, 'GET', '/api/zp-library', env, { headers: { cookie: `${ACCEPT_COOKIE}=${approveTok}` } });
    t(`${L} f9 AFTER approval the approve token is still not an access / pay credential anywhere (gate cookie / Bearer / ?t=, /api/zp-pay, /api/zp-access, /api/zp-library)`, bad.length === 0 && gateShut(gq) && pr.status === 403 && ac.status === 401 && lib.status === 403, bad.join());
    // follow Email 2's 24 h link through the REAL gate
    const u = new URL(acc);
    const r1 = await gate(u.pathname + u.search, env);
    const jar = cookieOf(r1.setCookies, ACCEPT_COOKIE);
    t(`${L} +3 the 24 h link -> /zp-member/notes/?t= sets the acceptance cookie (HttpOnly, Secure) and 302s to the clean URL`, r1.status === 302 && r1.h.get('location') === '/zp-member/notes/' && !!jar && /HttpOnly/.test(r1.setCookies[0]) && /Secure/.test(r1.setCookies[0]), `${r1.status} ${r1.h.get('location')}`);
    const page = await gate('/zp-member/notes/', env, { headers: { cookie: jar } });
    t(`${L} +4 with that cookie the notes page is served (the gate lets it through)`, page.nextCalls === 1 && page.status === 200);
    // before the password: library / chat with the cookie
    const libOk = await call(M.LIB.onRequestGet, 'GET', '/api/zp-library', env, { headers: { cookie: jar } });
    const mC = mark();
    const chatOk = await call(M.CHAT.onRequestPost, 'POST', '/api/zp-chat', env, { headers: { cookie: jar }, json: { message: 'What do the notes say about virtue?' } });
    const chatNo = await call(M.CHAT.onRequestPost, 'POST', '/api/zp-chat', env, { json: { message: 'What do the notes say about virtue?' } });
    t(`${L} +5 /api/zp-chat passes the gate with the cookie (not 403) while the same request without it is 403; /api/zp-library serves 200 with the cookie`, chatOk.status !== 403 && chatNo.status === 403 && libOk.status === 200 && !!libOk.json && Array.isArray(libOk.json.books), `chat=${chatOk.status} nocookie=${chatNo.status} lib=${libOk.status}`);
    void mC;
    // the password flow
    const st = await call(M.PW.onRequestGet, 'GET', '/api/zp-password', env, { headers: { cookie: jar } });
    const s1 = await call(M.PW.onRequestPost, 'POST', '/api/zp-password', env, { headers: { cookie: jar }, json: { email: EM } });
    const wrongEm = await call(M.PW.onRequestPost, 'POST', '/api/zp-password', env, { headers: { cookie: jar }, json: { email: 'attacker@example.net', password: 'a long enough funnel password', confirm: 'a long enough funnel password' } });
    t(`${L} +6 /api/zp-password: state "email"; POST the applicant's email -> step 2; ANOTHER email with the same cookie -> 403`, st.json && st.json.state === 'email' && s1.json && s1.json.step === 2 && wrongEm.status === 403 && accountKeys(env).filter((k) => k.startsWith('acct:')).length === 0, `${st.text} ${s1.text} ${wrongEm.status}`);
    const PW = 'a long enough funnel password';
    const s2 = await call(M.PW.onRequestPost, 'POST', '/api/zp-password', env, { headers: { cookie: jar }, json: { email: EM, password: PW, confirm: PW } });
    const acct = await M.STORE.openStore(env).get('acct:' + EM_KEY);
    t(`${L} +7 POST email + password -> 200 and the account exists (PBKDF2 record, invite kind)`, s2.status === 200 && !!acct && acct.pw && acct.pw.alg === 'pbkdf2-sha256' && acct.approvedKind === 'invite', `${s2.status} ${s2.text}`);
    const bad1 = await call(M.SIGNIN.onRequestPost, 'POST', '/api/zp-signin', env, { json: { email: EM, password: 'not the password at all' } });
    const si = await call(M.SIGNIN.onRequestPost, 'POST', '/api/zp-signin', env, { json: { email: EM, password: PW }, base: ORIGIN });
    const sCookie = cookieOf(si.setCookies, ACCEPT_COOKIE);
    t(`${L} +8 /api/zp-signin: the wrong password still 401; the new password -> 200 {ok:true} and a session cookie (the trial acceptance session)`, bad1.status === 401 && si.status === 200 && si.json.ok === true && !!sCookie, `${bad1.status}/${si.status} ${si.setCookies.map((c) => c.split('=')[0]).join()}`);
    const page2 = await gate('/zp-member/notes/', env, { headers: { cookie: sCookie } });
    const sess = await call(M.SESSION.onRequestGet, 'GET', '/api/zp-session', env, { headers: { cookie: sCookie } });
    const chat2 = await call(M.CHAT.onRequestPost, 'POST', '/api/zp-chat', env, { headers: { cookie: sCookie }, json: { message: 'What do the notes say about virtue?' } });
    t(`${L} +9 the cookie from SIGN-IN opens the notes page and /api/zp-chat (not 403) and the library`, page2.nextCalls === 1 && chat2.status !== 403 && (await call(M.LIB.onRequestGet, 'GET', '/api/zp-library', env, { headers: { cookie: sCookie } })).status === 200, `chat=${chat2.status}`);
    t(`${L} +10 /api/zp-session with the 24 h SIGN-IN (acceptance) cookie answers member:${sess.json && sess.json.member} (the session endpoint only reports a PAID membership session; the 24 h trial is the acceptance cookie, which the gate / library / chat honour)`, sess.status === 200 && sess.json && typeof sess.json.member === 'boolean', sess.text);
    // pay from Email 2
    const mP = mark();
    const payMon = await call(M.PAY.onRequestGet, 'GET', '/api/zp-pay' + new URL(pays.find((x) => /p=/.test(x))).search, env);
    const loc = payMon.h.get('location') || '';
    t(`${L} +11 Email 2's pay token -> /api/zp-pay 302 to ${mode === 'stripe' ? 'the Stripe checkout URL' : 'the mock checkout'} (${mode === 'stripe' ? 'exactly one price read + one session created, fake Stripe' : 'no provider call'})`, payMon.status === 302 && (mode === 'stripe' ? loc.startsWith('https://checkout.stripe.com/') && since(mP).filter((c) => c.kind === 'stripe-create').length === 1 : loc.startsWith(M.CFG.PATHS.mockCheckout) && since(mP).length === 0), `${payMon.status} ${loc.slice(0, 60)}`);
    if (mode === 'mock') {
      const sid = new URL(loc, ORIGIN).searchParams.get('session');
      const mp = await call(M.MOCKPAY.onRequestPost, 'POST', '/api/zp-mock-pay', env, { json: { session: sid } });
      const cl = await call(M.CLAIM.onRequestGet, 'GET', '/api/zp-claim?session_id=' + encodeURIComponent(mp.json && mp.json.session_id), env);
      const mCookie = cookieOf(cl.setCookies, MEMBER_COOKIE);
      const sm = await call(M.SESSION.onRequestGet, 'GET', '/api/zp-session', env, { headers: { cookie: mCookie } });
      t(`${L} +12 pay (mock): checkout -> mock-pay -> claim -> the member cookie -> /api/zp-session member:true (plan monthly)`, mp.status === 200 && cl.status === 200 && cl.json.member === true && !!mCookie && sm.json && sm.json.member === true && sm.json.plan === 'monthly', `${mp.status}/${cl.status}/${sm.text}`);
    }
  });
}

// ---------------------------------------------------------------- run
if (!READY) {
  t('every handler module of the funnel imports (nothing below can run without them)', false);
} else {
  const origLog = console.log;
  for (const mode of ['mock', 'stripe']) {
    // the sign-in flow writes one counts-only JSON line per attempt; keep this report readable
    const quiet = (line) => !/^\{"evt?":"zp-/.test(String(line));
    console.log = (...a) => { if (quiet(a[0])) origLog(...a); };
    try { await scenario(mode); } finally { console.log = origLog; }
  }
}

Date.now = realNow;
fs.rmSync(MIRROR, { recursive: true, force: true });
console.log(`\n${count - fails}/${count} rows passed`);
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
