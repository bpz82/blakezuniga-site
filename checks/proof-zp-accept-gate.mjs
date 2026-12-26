#!/usr/bin/env node
// proof-zp-accept-gate (Job 4 Step 2, "payment shows only after acceptance"). Node, browser-free, no network, no real secret (a throwaway
// in-memory secret signs every token). Drives the REAL Pages middleware files (functions/zp-member/_middleware.js and
// functions/zuniga-philosophy/welcome/_middleware.js) with fake contexts (a fake context.next that serves a "static page" which HAS a
// price and a Join button, so a leak would show), and the REAL functions/api/zp-checkout.js handler with Request objects.
//
// Protects:
//  1. No token: every gated path (welcome, mock-checkout, success, notes) answers 403 by-invitation (no-store, noindex), the static page
//     is never fetched (next not called), the body has no price text and no Join.
//  2. Bad / forged (other secret) / tampered / expired / wrong-kind token, in the URL or the cookie: the same 403.
//  3. A valid token in ?t=: 302 to the SAME URL without t (other params kept) + Set-Cookie HttpOnly; Secure; SameSite=Lax; Path=/;
//     Max-Age <= the token's remaining life; the token is in no other header; no body.
//  4. A valid acceptance cookie: next() (the static page). A valid membership session counts on success / notes only.
//  5. Missing or short secret: by-invitation for everyone (a valid-looking token and cookie too).
//  6. /api/zp-checkout: no cookie -> 403 (nothing created); with the cookie -> 200 {url} through the provider (mock).
//  7. The cover, the apply form and the main home page: static closure has no /zp-member/, no zp-join, no zp-checkout and (cover + apply)
//     no price; PATHS.cancel returns to the welcome page.
//  8. One owner: the gated list, the cookie name and the by-invitation copy live ONLY in shared/zp-accept-gate.js; the middleware files and
//     the checkout are thin calls into it (no second verify, no cookie literal); nothing here sends mail (ZP_MAIL is shipped sending true / live true, t640u; every request below is made with no provider key).
// Usage: node checks/proof-zp-accept-gate.mjs [--root <dir>]   Exit 0 PASS, 1 FAIL.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const imp = async (p) => { try { return await import(pathToFileURL(path.join(ROOT, p)).href + '?t=' + Date.now()); } catch (e) { return { __err: e }; } };
const errMsg = (m) => (m && m.__err ? String(m.__err.message || m.__err).split('\n')[0] : '');

let fails = 0, count = 0;
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log('\nFAIL proof-zp-accept-gate: crashed'); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const section = (s) => console.log('\n--- ' + s);

const SECRET = 'proof-throwaway-secret-0123456789abcdef-NOT-REAL';   // in memory only, >= 32 chars
const OTHER = 'a-different-throwaway-secret-0123456789abcdef-x';
const SHORT = 'too-short-secret';
const ORIGIN = 'https://bz-zp-preview.pages.dev';
const PAGE_SENTINEL = 'STATIC-PAGE-SERVED-<<$100 a month; $500 lifetime; Join Monthly>>';

const GATE = await imp('shared/zp-accept-gate.js');
const TOK = await imp('shared/zp-access-token.js');
const MEM = await imp('shared/zp-membership.js');
const CFG = await imp('shared/zp-pay-config.js');
const MAIL = await imp('shared/zp-mail.js');
const MW_MEMBER = await imp('functions/zp-member/_middleware.js');
const CHECKOUT = await imp('functions/api/zp-checkout.js');

section('0. modules load');
for (const [n, m] of Object.entries({ 'shared/zp-accept-gate.js': GATE, 'shared/zp-access-token.js': TOK, 'shared/zp-membership.js': MEM, 'shared/zp-pay-config.js': CFG, 'shared/zp-mail.js': MAIL, 'functions/zp-member/_middleware.js': MW_MEMBER, 'functions/api/zp-checkout.js': CHECKOUT })) {
  t(`${n} imports`, !m.__err, errMsg(m));
}
const loaded = !GATE.__err && !TOK.__err && !MW_MEMBER.__err;

const nowMs = Date.now();
const nowS = Math.floor(nowMs / 1000);
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const forge = (secret, payload) => { const part = b64u(JSON.stringify(payload)); return part + '.' + b64u(crypto.createHmac('sha256', secret).update(part).digest()); };
const sign = async (opts, secret = SECRET) => { try { return await TOK.signAccessToken({ email: 'reader@example.com', name: 'Reader', kind: 'access', now: nowS, ...opts }, secret); } catch (e) { return 'x.y'; } };
const ttl = TOK.ZP_TOKEN ? TOK.ZP_TOKEN.ttlSeconds : 86400;
const good = await sign({});
const goodInvite = await sign({ kind: 'invite' });
const aged = await sign({ now: nowS - 3600 });                       // issued an hour ago: remaining life = ttl - 3600
const expired = await sign({ now: nowS - ttl - 5 });
const forgedOther = await sign({}, OTHER);
const wrongKind = forge(SECRET, { v: 1, k: 'member', h: '0123456789abcdef', n: '', iat: nowS, exp: nowS + ttl });
const wrongKind2 = forge(SECRET, { v: 1, k: 'admin', h: '0123456789abcdef', n: '', iat: nowS, exp: nowS + ttl });
const tampered = (() => { const [p, s] = good.split('.'); const j = JSON.parse(Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()); j.exp += 99999; return b64u(JSON.stringify(j)) + '.' + s; })();

// t787u RE-TARGET: the welcome page is gone, so '/zuniga-philosophy/welcome/' leaves this list; the notes page (already listed) is the member landing page.
const PATHS_GATED = ['/zp-member/mock-checkout/', '/zp-member/success/', '/zp-member/notes/'];
const run = async (mw, urlPath, o = {}) => {
  const { cookie, method = 'GET', now = nowMs } = o;
  const env = 'env' in o ? o.env : { ZP_TOKEN_SECRET: SECRET };
  let nextCalled = 0;
  const headers = cookie ? { cookie } : {};
  const request = new Request(ORIGIN + urlPath, { method, headers });
  const ctx = { request, env, params: {}, data: {}, waitUntil() { }, next: async () => { nextCalled++; return new Response(PAGE_SENTINEL, { status: 200 }); } };
  // the proof pins "now" by overriding Date.now only for the call (the middleware reads the clock itself)
  const real = Date.now; Date.now = () => now;
  try {
    const res = await mw.onRequest(ctx);
    return { res, status: res.status, text: await res.text(), nextCalled, h: res.headers };
  } catch (e) {
    return { res: null, status: -2, text: '', nextCalled, h: new Headers(), err: String(e && e.message || e) };
  } finally { Date.now = real; }
};
const mwFor = () => MW_MEMBER;   // t787u: one middleware (the welcome one is deleted)
const NO_PRICE = (s0) => { const s = String(s0).replace(/<style[\s\S]*?<\/style>/gi, ''); return !/\$\s?\d|\b(lifetime|monthly|per month|a month)\b|\b(100|500)\b|\bjoin\b/i.test(s) && !/\$\s?\d|\b(lifetime|monthly)\b/i.test(s0); };
const isInvitation = (r) => r.status === 403 && /by invitation/i.test(r.text) && /Apply for access/.test(r.text) && r.nextCalled === 0 && !r.text.includes(PAGE_SENTINEL)
  && /no-store/.test(r.h.get('cache-control') || '') && /noindex/.test(r.h.get('x-robots-tag') || '') && /noindex/.test(r.text) && NO_PRICE(r.text);
const cookieOf = (r) => { const sc = r.h.get('set-cookie') || ''; return sc.split(';')[0]; };

// ---------------------------------------------------------------------------------------------------------------------
section('1. no token: by-invitation 403 on every gated path (the static page is never fetched)');
for (const p of PATHS_GATED) {
  const r = await run(mwFor(p), p);
  t(`${p} no token -> 403 by-invitation, next() not called, no price, no Join, no-store, noindex`, loaded && isInvitation(r), `status ${r.status} next ${r.nextCalled} ${r.err || ''}`);
}
// t775u MEASUREMENT CHANGE (Blake t775u; stricter in what it pins, nothing weaker): old bound = '/zp-member/zp-member.js no token -> 403'.
// That premise changed on purpose: a payer from a pay link has no cookie and the success / mock-checkout pages need exactly their own css + js,
// so ACCEPT_GATE.openAssets (shared/zp-accept-gate.js) lists those two exact paths. New: (1) every OTHER asset path under the gated folder
// (other file names, a .map, a nested copy, a case variant, a double slash) still 403s with no token; (2) the open list is EXACTLY those two
// files, both exist on disk, and neither holds a price or a Join (the premise that makes opening them safe); the open-by-exact-path behaviour
// itself is proven in proof-zp-paytoken (section g).
for (const ap of ['/zp-member/other.js', '/zp-member/zp-member.js.map', '/zp-member/zp-member.min.js', '/zp-member/notes/zp-member.js', '/zp-member/zp-member.css/x', '/zp-member/zp-member.jsx', '/zp-member//notes/']) {
  const rA = await run(MW_MEMBER, ap);
  t(`${ap} (an asset-like path under the gated folder, not on the open list) no token -> 403 by-invitation`, loaded && isInvitation(rA), `status ${rA.status}`);
}
t('the open asset list is exactly zp-member.css + zp-member.js, both on disk, no price literal and no Join in them', loaded && !GATE.__err && GATE.ACCEPT_GATE.openAssets.join() === '/zp-member/zp-member.css,/zp-member/zp-member.js' && GATE.ACCEPT_GATE.openAssets.every((a) => exists(a.slice(1)) && !/\$\s?\d|\b(10000|50000)\b|Join (Monthly|Lifetime)/i.test(rd(a.slice(1)))));
const rBare = await run(MW_MEMBER, '/zp-member');
t('/zp-member (no trailing slash) no token -> 403 by-invitation', loaded && isInvitation(rBare), `status ${rBare.status}`);
const rIdx = await run(MW_MEMBER, '/zp-member/notes/index.html');   // t787u RE-TARGET (was /zuniga-philosophy/welcome/index.html)
t('/zp-member/notes/index.html no token -> 403 by-invitation', loaded && isInvitation(rIdx), `status ${rIdx.status}`);
const rPost = await run(MW_MEMBER, '/zp-member/notes/', { method: 'POST' });
t('POST to a gated path with no token -> 403 by-invitation', loaded && isInvitation(rPost), `status ${rPost.status}`);
// t791u RE-TARGET (named): the by-invitation page used to have NO <script>. It now holds the sign-in form (Blake t791u), so the bound is: NO inline script
// and exactly ONE script, an external module whose src is /shared/zp-signin-form.js (no other script, no inline code, no other src).
const SCRIPTS_OK = (h) => { const all = [...h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]; return all.length === 2 && /^\s*type="module"\s+src="\/shared\/zp-signin-form\.js"\s*$/.test(all[0][1]) && all[0][2].trim() === '' && /^\s*type="module"\s*$/.test(all[1][1]) && all[1][2].trim() === "import('/shared/zp-back-home.js').then((B) => B.mountBackHome(document)).catch(() => {});" && [...h.matchAll(/<script\b(?![^>]*\bsrc=)/gi)].length === 1; };   // t952u RETARGET (Blake OK 9:38 PM ET Dec 9 2026 (t952u back button, by name)): exactly TWO scripts: the sign-in form module plus the ONE inline caught import of the shared back button; any other inline code still fails
const inv = loaded ? GATE.invitationHtml() : '';
t('the by-invitation page: Mission title via var(--zp-font-title), Times body, light paper, link back to the cover, no price / Join / digits-as-money', /Zuniga Philosophy is by invitation\. Membership opens after Blake reviews your application\./.test(inv) && /var\(--zp-font-title\)/.test(inv) && /--zp-paper:#f8f5ee/.test(inv) && /href="\/zuniga-philosophy\/"/.test(inv) && NO_PRICE(inv) && SCRIPTS_OK(inv));

// ---------------------------------------------------------------------------------------------------------------------
section('2. bad / forged / tampered / expired / wrong-kind tokens: the same 403, in the URL and in the cookie');
const BAD = [['garbage', 'not-a-token'], ['empty', ''], ['forged (another secret)', forgedOther], ['tampered payload', tampered], ['expired', expired], ['wrong kind member', wrongKind], ['wrong kind admin', wrongKind2], ['membership-shaped', 'abcdefgh.' + 'A'.repeat(43)]];
for (const p of PATHS_GATED) {
  for (const [label, tok] of BAD) {
    const a = await run(mwFor(p), `${p}?t=${encodeURIComponent(tok)}`);
    const b = await run(mwFor(p), p, { cookie: `zp_accepted=${tok}` });
    t(`${p} ${label}: ?t= -> 403 by-invitation (token not echoed); cookie -> 403`, loaded && isInvitation(a) && !a.text.includes(tok || '\u0000') && !JSON.stringify([...a.h]).includes(tok || '\u0000') && isInvitation(b), `${a.status}/${b.status}`);
  }
}
const rNotYet = await run(MW_MEMBER, `/zp-member/notes/?t=${encodeURIComponent(await sign({ now: nowS + 3600 }))}`);   // t787u RE-TARGET (welcome -> notes)
t('a token issued in the future (beyond the skew) -> 403', loaded && isInvitation(rNotYet), `status ${rNotYet.status}`);
const rExpCk = await run(MW_MEMBER, '/zp-member/notes/', { cookie: `zp_accepted=${good}`, now: nowMs + (ttl + 5) * 1000 });   // t787u RE-TARGET (welcome -> notes)
t('a cookie that has since expired -> 403 (the cookie is re-verified every request)', loaded && isInvitation(rExpCk), `status ${rExpCk.status}`);

// ---------------------------------------------------------------------------------------------------------------------
section('3. a valid ?t=: 302 to the clean URL + the cookie with the right attributes');
for (const [label, tok] of [['access', good], ['invite', goodInvite]]) {
  for (const p of PATHS_GATED) {
    const r = await run(mwFor(p), `${p}?t=${tok}`);
    const loc = r.h.get('location') || '';
    const sc = r.h.get('set-cookie') || '';
    const age = Number((/Max-Age=(\d+)/.exec(sc) || [])[1]);
    t(`${p} valid ${label} token -> 302 Location ${p} (no t), Set-Cookie zp_accepted=<token>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age <= remaining life`,
      loaded && r.status === 302 && loc === p && !loc.includes('t=') && sc.startsWith('zp_accepted=' + tok + ';') && /; HttpOnly/.test(sc) && /; Secure/.test(sc) && /; SameSite=Lax/.test(sc) && /; Path=\//.test(sc) && age > 0 && age <= ttl && r.nextCalled === 0 && r.text === '' && /no-store/.test(r.h.get('cache-control') || '') && /no-referrer/.test(r.h.get('referrer-policy') || ''), `${r.status} ${loc} age ${age}`);
  }
}
{
  const r = await run(MW_MEMBER, `/zp-member/notes/?checkout=cancelled&t=${aged}&x=1`);   // t787u RE-TARGET (welcome -> notes)
  const age = Number((/Max-Age=(\d+)/.exec(r.h.get('set-cookie') || '') || [])[1]);
  t('other query parameters are kept, only t is dropped (Location ?checkout=cancelled&x=1 on the notes page)', loaded && r.status === 302 && r.h.get('location') === '/zp-member/notes/?checkout=cancelled&x=1', r.h.get('location') || '');
  t('Max-Age is the REMAINING life of a token issued an hour ago (ttl - 3600, +/- 2 s), never the full ttl', loaded && Math.abs(age - (ttl - 3600)) <= 2 && age < ttl, `age ${age} want ~${ttl - 3600}`);
  const leaks = [...r.h].filter(([k, v]) => k !== 'set-cookie' && v.includes(aged));
  t('the token appears in no header except Set-Cookie (not in Location, not in anything a Referer could carry)', loaded && leaks.length === 0 && !r.text.includes(aged));
}
for (const [label, urlPath, want] of [['//zp-member/x', `//zp-member/x?t=${good}&a=1`, '/zp-member/x?a=1'], ['///zp-member/notes/', `///zp-member/notes/?t=${good}`, '/zp-member/notes/']]) {
  const r = await run(MW_MEMBER, urlPath);
  const loc = r.h.get('location') || '';
  t(`open redirect: ${label} with a valid ?t= -> 302 whose Location starts with exactly one '/' (never '//'), keeps other params, never contains the token`, loaded && r.status === 302 && /^\/[^/\\]/.test(loc) && !loc.startsWith('//') && loc === want && !loc.includes(good), `${r.status} ${loc}`);
}
{
  const r = await run(MW_MEMBER, '/zp-member/notes/', { cookie: `zp_accepted=${good}` });
  t('a response that PASSES the gate (next()) carries Cache-Control: no-store', loaded && r.nextCalled === 1 && /no-store/.test(r.h.get('cache-control') || ''), `cc ${r.h.get('cache-control')}`);
  const WM = await run(MW_MEMBER, '/zp-member/notes/index.html', { cookie: `zp_accepted=${good}` });   // t787u RE-TARGET (welcome -> notes index.html)
  t('the notes page (index.html) passing the gate is also no-store', loaded && WM.nextCalled === 1 && /no-store/.test(WM.h.get('cache-control') || ''));
  let kept = false;
  try { const ctx = { request: new Request(ORIGIN + '/zp-member/notes/', { headers: { cookie: `zp_accepted=${good}` } }), env: { ZP_TOKEN_SECRET: SECRET }, next: async () => new Response('x', { status: 200, headers: { 'X-Keep': 'yes', 'Content-Type': 'text/html' } }) }; const rr = await GATE.gateRequest(ctx, nowMs); kept = rr.headers.get('x-keep') === 'yes' && rr.headers.get('content-type') === 'text/html' && /no-store/.test(rr.headers.get('cache-control') || ''); } catch (_) { }
  t('passing responses keep their other headers (X-Keep, Content-Type)', loaded && kept);
}
{
  const r = await run(MW_MEMBER, `/zp-member/notes/?t=${good}`, { method: 'POST' });   // t787u RE-TARGET (welcome -> notes)
  t('a valid ?t= on a POST does not set a cookie (GET / HEAD only) -> 403', loaded && isInvitation(r) && !r.h.get('set-cookie'), `status ${r.status}`);
}

// ---------------------------------------------------------------------------------------------------------------------
section('4. a valid cookie opens the page; a membership session counts on success / notes only');
for (const p of PATHS_GATED) {
  const r = await run(mwFor(p), p, { cookie: `other=1; zp_accepted=${good}; z=2` });
  t(`${p} valid acceptance cookie -> next() (the static page), nothing rewritten`, loaded && r.status === 200 && r.text === PAGE_SENTINEL && r.nextCalled === 1, `status ${r.status}`);
}
{
  const r = await run(MW_MEMBER, '/zp-member/notes/', { cookie: `zp_accepted=${goodInvite}` });   // t787u RE-TARGET (welcome -> notes)
  t('a valid invite-kind cookie opens the notes page', loaded && r.nextCalled === 1);
  const env = { ZP_TOKEN_SECRET: SECRET };
  let member = null; try { member = await MEM.issueAccessToken(env, { kind: 'member', plan: 'monthly', sub: 'cus_proof', host: 'bz-zp-preview.pages.dev' }); } catch (_) { }
  for (const p of ['/zp-member/success/', '/zp-member/notes/']) {
    const rr = await run(MW_MEMBER, p, { cookie: `zp_access=${member}` });
    t(`${p} a valid membership session (zp_access cookie) -> next()`, loaded && !!member && rr.nextCalled === 1, `status ${rr.status}`);
  }
  for (const p of ['/zp-member/mock-checkout/']) {
    const rr = await run(MW_MEMBER, p, { cookie: `zp_access=${member}` });
    t(`${p} a membership session alone does NOT open the checkout page -> 403`, loaded && isInvitation(rr), `status ${rr.status}`);
  }
  // t787u RE-TARGET: the welcome page was acceptance-only; the notes page is opened by a membership session ON PURPOSE (a paying member lands there).
  // The same strictness now pins a gated path that is NOT a memberPath: a membership session alone must not open it.
  const rw = await run(MW_MEMBER, '/zp-member/zp-member-other/', { cookie: `zp_access=${member}` });
  t('a gated path that is not a memberPath (/zp-member/zp-member-other/) is not opened by a membership session -> 403', loaded && isInvitation(rw), `status ${rw.status}`);
  const rbad = await run(MW_MEMBER, '/zp-member/notes/', { cookie: 'zp_access=garbage' });
  t('a garbage membership cookie on notes -> 403 by-invitation', loaded && isInvitation(rbad), `status ${rbad.status}`);
}
{
  const open = await run(MW_MEMBER, '/zuniga-philosophy/', {});
  t('a path outside the gate is passed straight to next() (the cover is never gated)', loaded && open.nextCalled === 1 && open.status === 200, `status ${open.status}`);
  const IS = GATE.isGatedPath;
  const g = (p) => (loaded ? IS(p) : null);
  t('isGatedPath: /zp-member (bare, deep, index.html, upper case, double slash, %2e dot segment, bad escape) is gated (t787u: the welcome entries are gone with the page)',
    ['/zp-member', '/zp-member/', '/ZP-MEMBER/notes/', '/zp-member/notes/index.html', '/zp-member//success/', '/zp-member/%2e%2e/x', '/zp-member/%zz'].every((p) => g(p) === true));
  t('t787u NEW: the removed welcome page is no longer a gated path (it 404s; no middleware): gatedPrefixes is exactly [/zp-member/], memberPaths exactly [PATHS.success, PATHS.notes]', loaded && !CFG.__err && GATE.ACCEPT_GATE.gatedPrefixes.join() === '/zp-member/' && GATE.ACCEPT_GATE.memberPaths.join() === CFG.PATHS.success + ',' + CFG.PATHS.notes && ['/zuniga-philosophy/welcome/', '/zuniga-philosophy/welcome'].every((p) => g(p) === false));
  t('isGatedPath: the cover, its assets, the home page, the chat page and the API are NOT gated', ['/', '/zuniga-philosophy/', '/zuniga-philosophy/zp-landing.js', '/zuniga-philosophy/welcome-not', '/zp-chat/', '/api/zp-checkout', '/index.html'].every((p) => g(p) === false));
}

// ---------------------------------------------------------------------------------------------------------------------
section('5. missing or short secret: by-invitation for everyone (fail closed)');
for (const [label, env] of [['no env at all', {}], ['secret unset', { ZP_MEMBERS: {} }], ['secret too short', { ZP_TOKEN_SECRET: SHORT }], ['secret empty', { ZP_TOKEN_SECRET: '' }], ['secret not a string', { ZP_TOKEN_SECRET: 12345 }], ['undefined env', undefined]]) {
  for (const p of PATHS_GATED) {
    const a = await run(mwFor(p), `${p}?t=${good}`, { env });
    const b = await run(mwFor(p), p, { env, cookie: `zp_accepted=${good}` });
    t(`${label}: ${p} with a token-shaped ?t= and with a cookie -> 403 by-invitation, no cookie set`, loaded && isInvitation(a) && !a.h.get('set-cookie') && isInvitation(b), `${a.status}/${b.status}`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
section('6. /api/zp-checkout asks the same question (mock provider; no network)');
const COENV = { ZP_TOKEN_SECRET: SECRET, STRIPE_WEBHOOK_SECRET: 'proof-throwaway-webhook-secret-0123456789' };   // mock mode on a non-dev host needs both
const callCo = async (env, cookie, body = { plan: 'monthly' }) => {
  const request = new Request(ORIGIN + '/api/zp-checkout', { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  try { const res = await CHECKOUT.onRequestPost({ request, env, params: {}, data: {}, waitUntil() { }, next: async () => new Response('next') }); const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (_) { } return { status: res.status, text, json, h: res.headers }; } catch (e) { return { status: -2, text: '', json: null, h: new Headers(), err: String(e && e.message || e) }; }
};
{
  const none = await callCo(COENV, null);
  t('POST /api/zp-checkout with no cookie -> 403 {error}, no url, no-store', none.status === 403 && !!none.json && !none.json.url && /no-store/.test(none.h.get('cache-control') || ''), `status ${none.status} ${none.err || ''}`);
  const garbage = await callCo(COENV, 'zp_accepted=garbage');
  t('with a garbage cookie -> 403', garbage.status === 403, `status ${garbage.status}`);
  const exp = await callCo(COENV, `zp_accepted=${expired}`);
  t('with an expired acceptance token -> 403', exp.status === 403, `status ${exp.status}`);
  const wk = await callCo(COENV, `zp_accepted=${wrongKind}`);
  t('with a wrong-kind token -> 403', wk.status === 403, `status ${wk.status}`);
  const memberLike = await callCo(COENV, `zp_access=${good}`);
  t('the acceptance token under the membership cookie name does not count -> 403', memberLike.status === 403, `status ${memberLike.status}`);
  const noSecret = await callCo({}, `zp_accepted=${good}`);
  t('no token secret in the env -> 403 (fail closed), even with a cookie', noSecret.status === 403 || noSecret.status === 503, `status ${noSecret.status}`);
  const ok = await callCo(COENV, `zp_accepted=${good}`);
  t('with a valid acceptance cookie -> 200 {url} from the provider (mock checkout page)', ok.status === 200 && ok.json && typeof ok.json.url === 'string' && ok.json.url.startsWith('/zp-member/mock-checkout/?session=cs_mock_'), `status ${ok.status} ${ok.text.slice(0, 80)}${ok.err || ''}`);
  const okInv = await callCo(COENV, `zp_accepted=${goodInvite}`);
  t('an invite-kind acceptance cookie also reaches the provider -> 200', okInv.status === 200, `status ${okInv.status}`);
  const badBody = await callCo(COENV, `zp_accepted=${good}`, { plan: 'platinum' });
  t('the gate does not skip the other checks: a valid cookie with an unknown plan -> 400', badBody.status === 400, `status ${badBody.status}`);
}

// ---------------------------------------------------------------------------------------------------------------------
section('7. the cover, the apply form and the main home page carry no route to pay and no price');
const SPEC_RE = /(?:\bimport\s*\(\s*|\bfrom\s+|^\s*import\s+)['"]([^'"]+)['"]/gm;
const ATTR_RE = /(?:src|href)\s*=\s*["']([^"'#?]+)["']/g;
const scanText = (rel) => rd(rel);   // (t791u: no exception any more: the sign-in form has no edge to zp-join; the strict closure rule is unchanged)
function closureOf(entry) {
  const seen = new Set();
  const visit = (rel) => {
    if (seen.has(rel) || !exists(rel) || fs.statSync(path.join(ROOT, rel)).isDirectory()) return;
    seen.add(rel);
    const dir = path.posix.dirname(rel);
    const src = rd(rel);
    if (/\.m?js$/.test(rel)) for (const m of scanText(rel).matchAll(SPEC_RE)) if (m[1].startsWith('.')) visit(path.posix.normalize(path.posix.join(dir, m[1])));
    if (/\.html$/.test(rel)) for (const m of src.matchAll(ATTR_RE)) if (!/^(https?:|\/\/|data:|mailto:)/.test(m[1]) && /\.(m?js|css)$/.test(m[1])) visit(m[1].startsWith('/') ? m[1].slice(1) : path.posix.normalize(path.posix.join(dir, m[1])));
  };
  visit(entry);
  return [...seen];
}
const PAYREF = [['/zp-member/', /\/zp-member\b|zp-member\//], ['zp-join', /zp-join/], ['zp-checkout', /zp-checkout/], ['zp-pay-config', /zp-pay-config/], ['zp-access-prices', /zp-access-prices/]];
const PRICE = [/\$\s?\d/, /\b(lifetime|monthly|per month|a month|\/mo)\b/i, /\b(100|500)\s*(usd|dollars)/i, /\blifetimeUsd\b|\bmonthlyUsd\b/];
// pt880u RETARGET (Blake Dec 8 2026 reverses "no price before the email" for the apply form: ONE price line under the consent line). The form imports zp-access-prices.js
// (-> zp-access-offer.js, zp-pay-config.js -> zp-mail.js), so those owners are now in the cover / apply closure. The rule stays EXACT, not loosened to a pattern: only these
// (file, pattern) pairs may appear on the two price-carrying surfaces; ANY other hit (a new file, or a new pattern in these files) still fails. Price words are allowed only
// in the files listed under PRICE_OK. zp-join stays out of the code of every file; zp-theme's /zp-member/ is checked below to be comment-only.
const PAY_ALLOWED = new Map([
  ['shared/zp-apply-form.js', ['zp-access-prices']],
  ['shared/zp-access-offer.js', ['zp-access-prices']],
  ['shared/zp-access-prices.js', ['/zp-member/', 'zp-pay-config', 'zp-access-prices']],
  ['shared/zp-pay-config.js', ['/zp-member/', 'zp-join', 'zp-checkout', 'zp-pay-config']],
  ['shared/zp-mail.js', ['/zp-member/', 'zp-pay-config']],
  ['shared/zp-theme.js', ['/zp-member/']],
]);
const PRICE_OK = new Set(['shared/zp-apply-form.js', 'shared/zp-access-prices.js', 'shared/zp-access-offer.js', 'shared/zp-pay-config.js', 'shared/zp-mail.js']);
const stripC = (x) => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
const surfaces = [['the cover (zuniga-philosophy/index.html)', 'zuniga-philosophy/index.html', true], ['the apply form (shared/zp-apply-form.js)', 'shared/zp-apply-form.js', true], ['the main home page (index.html)', 'index.html', false]];
for (const [label, entry, price] of surfaces) {
  const files = closureOf(entry);
  const hits = [];
  for (const f of files) { const s = scanText(f); for (const [n, re] of PAYREF) if (re.test(s) && !(price && (PAY_ALLOWED.get(f) || []).includes(n))) hits.push(`${f}:${n}`); if (price && !PRICE_OK.has(f)) for (const re of PRICE) if (re.test(s)) hits.push(`${f}:price ${re}`); }
  t(`${label}: static closure (${files.length} files) has no ${price ? 'pay route and no price outside the pt880u allow list (the apply form and the price owners it reads; exact file + pattern pairs)' : 'pay route'}`, files.length >= 1 && hits.length === 0, hits.slice(0, 4).join(' | '));
}
{
  // t791u (NEW rows, stricter than before): the sign-in form is IN the cover's closure and has no pay / Join / price edge of any kind
  const form = rd('shared/zp-signin-form.js');
  t('t791u: shared/zp-signin-form.js (in the cover closure) imports only ./zp-signin-paths.js, ./zp-theme.js and (Blake OK 12:17 PM ET Dec 5 2026, card t842s3962: the one password-eye import) ./zp-password-toggle.js: no zp-join, no pay config, no checkout', /import \{ SIGNIN_PATHS \} from '\.\/zp-signin-paths\.js'/.test(form) && [...form.matchAll(SPEC_RE)].map((m) => m[1]).sort().join() === './zp-password-toggle.js,./zp-signin-paths.js,./zp-theme.js');
  const others = ['zuniga-philosophy/zp-landing.js', 'zuniga-philosophy/index.html', 'shared/zp-apply-form.js'].filter((f) => /zp-join/.test(rd(f)));
  t('t791u: no cover file names zp-join (the cover itself shows no Join)', others.length === 0, others.join(','));
}
{
  // pt880u: the oxblood move put a comment in shared/zp-theme.js naming zp-member/notes/app/zuniga-philosophy.js. A comment is not a route: no zp-member path in the theme CODE.
  const th = rd('shared/zp-theme.js');
  t('pt880u: shared/zp-theme.js names /zp-member/ only in comments (code with comments removed holds no zp-member path)', /zp-member\//.test(th) && !/\/zp-member\b|zp-member\//.test(stripC(th)));
}
t('PATHS.cancel returns to the notes page, ZP_MAIL.memberHomePath + ?checkout=cancelled (not the cover)', !CFG.__err && !MAIL.__err && CFG.PATHS.cancel === MAIL.ZP_MAIL.memberHomePath + '?checkout=cancelled' && CFG.PATHS.notes === MAIL.ZP_MAIL.memberHomePath && MAIL.ZP_MAIL.memberHomePath === '/zp-member/notes/' && !CFG.PATHS.cancel.startsWith('/zuniga-philosophy/?'), CFG.PATHS ? CFG.PATHS.cancel : errMsg(CFG));
{
  const welcome = rd('zp-member/notes/zp-notes-page.js') + rd('zp-member/notes/index.html');   // t787u RE-TARGET (welcome page -> the notes page)
  t('the notes page (behind the gate) keeps its price line (priceOfferLine) and does not read ?t= (the cookie carries it)', /priceOfferLine\(\)/.test(welcome) && !/get\('t'\)/.test(welcome));
}
{
  const apply = rd('shared/zp-apply-form.js');
  t('the apply form never links to a member / checkout path', !/href\s*=\s*["'`]\/zp-member|zp-member\/|zp-checkout|location\.(assign|href)[^;]*zp-member/.test(apply));
}

// ---------------------------------------------------------------------------------------------------------------------
section('8. one owner, thin callers, nothing sent');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
const gateSrc = rd('shared/zp-accept-gate.js');
t('shared/zp-accept-gate.js exists and is the ONE owner (gated paths, cookie name, by-invitation copy, one verify call)', gateSrc.length > 0 && /gatedPrefixes/.test(gateSrc) && /cookieName:\s*'zp_accepted'/.test(gateSrc) && /by invitation/.test(gateSrc) && (strip(gateSrc).match(/verifyAccessToken\(/g) || []).length === 1);
for (const f of ['functions/zp-member/_middleware.js']) {   // t787u: the welcome middleware is deleted
  const s = strip(rd(f));
  t(`${f} is a thin call (imports gateRequest only; no verify, cookie, copy or path literal)`, /import\s*\{\s*gateRequest\s*\}\s*from\s*'[./]+\/shared\/zp-accept-gate\.js'/.test(s) && /export const onRequest\s*=\s*\(context\)\s*=>\s*gateRequest\(context\)/.test(s) && !/verifyAccessToken|zp_accepted|by invitation|Set-Cookie|\/zp-member|welcome/i.test(s));
}
{
  const co = strip(rd('functions/api/zp-checkout.js'));
  t('functions/api/zp-checkout.js asks acceptanceOf (the gate module); no second verify, no cookie literal', /acceptanceOf\(request,\s*env\)/.test(co) && !/verifyAccessToken|zp_accepted|zp-access-token/.test(co));
}
{
  const owners = [];
  const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = path.posix.join(d, e.name); if (e.isDirectory()) { if (!['node_modules', '.git', '.scratch', 'checks', 'tools', 'retired'].includes(e.name)) walk(rel); } else if (/\.(m?js|html)$/.test(e.name) && /zp_accepted/.test(rd(rel))) owners.push(rel); } };
  try { walk('.'); } catch (_) { }
  t('the cookie name zp_accepted is written in ONE file of the site and functions (shared/zp-accept-gate.js)', owners.length === 1 && owners[0] === 'shared/zp-accept-gate.js', owners.join(','));
  const copies = [];
  const walk2 = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const rel = path.posix.join(d, e.name); if (e.isDirectory()) { if (!['node_modules', '.git', '.scratch', 'checks', 'tools', 'retired'].includes(e.name)) walk2(rel); } else if (/\.(m?js|html)$/.test(e.name) && /is by invitation/.test(rd(rel))) copies.push(rel); } };
  try { walk2('.'); } catch (_) { }
  t('the by-invitation sentence is written in ONE file (shared/zp-accept-gate.js)', copies.length === 1 && copies[0] === 'shared/zp-accept-gate.js', copies.join(','));
}
t('ZP_MAIL is shipped sending true, live true, fromLive the updates.blakezuniga.com sender (t640u)', !MAIL.__err && MAIL.ZP_MAIL.sending === true && MAIL.ZP_MAIL.live === true && MAIL.ZP_MAIL.fromLive === 'Zuniga Philosophy <notes@updates.blakezuniga.com>');
t('no new window.__* global in the gate module or the middleware files', !/window\.__|globalThis\.__/.test(gateSrc + rd('functions/zp-member/_middleware.js') + rd('functions/api/zp-library.js')));
t('no secret value is written in the gate files (only the env NAME is read, from ZP_MAIL)', !/ZP_TOKEN_SECRET\s*[:=]\s*['"]/.test(gateSrc) && !/[A-Za-z0-9_-]{40,}/.test(strip(gateSrc)));

// ---------------------------------------------------------------------------------------------------------------------
section('9. after acceptance the notes page (t787u: was the welcome page) mounts the ONE Join pop-in under #offer (cover / apply / home still do not)');
{
  const wel = rd('zp-member/notes/zp-notes-page.js') + rd('zp-member/notes/index.html');   // t787u RE-TARGET (welcome page -> the notes page)
  t('notes page imports mount from shared/zp-join.js (the one pop-in, no second copy)', /import\('\.\.\/\.\.\/shared\/zp-join\.js'\)/.test(wel) && /\{\s*mount:\s*mountJoin\s*\}/.test(wel));
  t('notes page mounts it directly after the #offer line (after: offer)', /mountJoin\([^;]{0,80}?after:\s*offer\b/.test(wel) && wel.indexOf('textContent = priceOfferLine()') < wel.indexOf('mountJoin('));
  t('notes page types no price or Join label (labels + prices come from the owner)', !/Join (Monthly|Lifetime)|\$\s?\d/.test(wel.replace(/<!--[\s\S]*?-->/g, '')));
  const J = await imp('shared/zp-join.js');
  t('shared/zp-join.js imports', !J.__err, errMsg(J));
  const jsrc = rd('shared/zp-join.js');
  t('zp-join.js mount() takes deps.after (no .zp-apply needed) and keeps the .zp-apply path', /deps\.after/.test(jsrc) && /querySelector\('\.zp-apply'\)/.test(jsrc));
  t('no new window.__* global in zp-join.js or the notes page', !/window\.__|globalThis\.__/.test(jsrc + wel));
  if (!J.__err && J.mount) {
    const mk = () => {
      const el = (tag) => ({ tag, style: { setProperty() {} }, children: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute() {}, addEventListener() {}, append(...c) { this.children.push(...c); }, remove() {} });
      const doc = { head: { appendChild() {} }, getElementById: () => null, createElement: el, defaultView: null };
      const offer = el('p'); offer.parentNode = {}; offer.after = function (n) { this.next = n; }; offer.ownerDocument = doc;
      return { offer, main: { ownerDocument: doc, querySelector: () => null } };
    };
    const a = mk();
    const r = J.mount(a.main, { after: a.offer, getComputedStyle: () => ({ getPropertyValue: () => '' }) });
    t('mount(main, {after: #offer}) with NO .zp-apply returns a row placed right after #offer', !!r && a.offer.next === r.row);
    const want = CFG.__err ? '' : Object.keys(CFG.PLANS).map((p) => CFG.joinLabel(p)).join('|');
    t('the row buttons carry the owner labels and prices (Join Monthly / Join Lifetime)', !!r && want.length > 0 && r.buttons.map((b) => b.textContent).join('|') === want, r ? r.buttons.map((b) => b.textContent).join('|') : '');
    t('mount(main) with no .zp-apply and no after mounts nothing (cover behaviour: null)', J.mount(mk().main, {}) === null);
  }
  for (const [label, entry] of surfaces) {
    // pt880u: zp-pay-config.js names shared/zp-join.js in ONE header comment; the join module is still never imported or named in code (comments removed) anywhere in the closure
    const files = closureOf(entry);
    const hits = files.filter((f) => /zp-join/.test(scanText(f)) && !(f === 'shared/zp-pay-config.js' && !/zp-join/.test(stripC(scanText(f)))));
    t(`${label}: still no zp-join in the closure (code); the only raw mention is the header comment of shared/zp-pay-config.js`, hits.length === 0 && !files.includes('shared/zp-join.js'), hits.join(','));
  }
}

console.log(`\n${fails === 0 ? 'PASS' : 'FAIL'} proof-zp-accept-gate: ${count - fails}/${count} rows`);
process.exit(fails === 0 ? 0 : 1);
