#!/usr/bin/env node
// proof-zp-approve-funnel (Blake Dec 6 2026, 2:21 PM ET: "finish and launch ZP"; NOT t640u; preview only).
// The funnel: apply -> the application is STORED -> Email 1 to the applicant -> the owner notice (with the signed Approve link) to Blake ->
// Blake taps Approve -> Email 2 (the approved template, exact copy) to the applicant -> the applicant creates the account from Email 2's
// 24-hour link -> pays from Email 2's pay buttons. Node only, no browser, NO network (fake fetch, fake ASSETS, fake durable KV with ttl).
// Usage: node checks/proof-zp-approve-funnel.mjs [root]      Exit 0 = PASS, 1 = FAIL.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(HERE, '..'));
const rel = (p) => path.join(root, p);
const rd = (p) => { try { return fs.readFileSync(rel(p), 'utf8'); } catch (_) { return ''; } };
const imp = async (p) => { try { return await import(pathToFileURL(rel(p)).href); } catch (e) { return { __err: e }; } };
let fails = 0, count = 0;
const t = (name, ok, extra = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' -- ' + extra : ''}`); };
const section = (s) => console.log(`\n== ${s}`);
const stripCode = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const stripTrail = (s) => stripCode(s).replace(/\s\/\/.*$/gm, '');
const guard = async (f) => { try { await f(); } catch (e) { t('section ran without throwing', false, String(e && e.message || e)); } };

const APPLY = await imp('functions/api/zp-apply.js');
const APPROVE_FN = await imp('functions/api/zp-approve.js');
const APPS = await imp('shared/zp-applications.js');
const TOKA = await imp('shared/zp-approve-token.js');
const OWN = await imp('shared/zp-owner.js');
const DEL = await imp('shared/zp-deliver.js');
const MAIL = await imp('shared/zp-mail.js');
const ACC = await imp('shared/zp-access-token.js');
const CFG = await imp('shared/zp-pay-config.js');
const ZO = await imp('shared/zp-origin.js');
const R1 = await imp('emails/zp-application-received.render.mjs');
const R2 = await imp('emails/zp-approved.render.mjs');
const TE = await imp('emails/zp-trial-ending.render.mjs');   // pt880u: approve also schedules ONE trial-ending send
const HLT = await imp('emails/zp-highlight.mjs');            // pt880u: Email 1's highlight picture
const FORM = await imp('shared/zp-apply-form.js');
const GATE = await imp('functions/zp-member/_middleware.js');
const PWF = await imp('functions/api/zp-password.js');
const STORE = await imp('shared/zp-member-store.js');
const mods = { APPLY, APPROVE_FN, APPS, TOKA, OWN, DEL, MAIL, ACC, CFG, ZO, R1, R2, TE, HLT, FORM, GATE, PWF, STORE };
for (const [k, m] of Object.entries(mods)) if (m.__err) t(`module ${k} imports`, false, String(m.__err.message).split('\n')[0]);
const allLoaded = Object.values(mods).every((m) => !m.__err);

const EM = 'Alex.Doe@example.com';   // the applicant address as checkEmail returns it (trimmed, case kept); store keys lowercase it
// t888u RE-TARGET (Blake OK 5:33 PM ET Dec 8 2026): the fixture request origin was https://bz-zp-test.pages.dev, which the production tip no longer allows as a link / pay origin (links fell back to the preview alias). It is now the allowed production origin, READ from its one owner (shared/zp-origin.js ZP_ORIGIN; not retyped).
const TEST_ORIGIN = ZO.ZP_ORIGIN;
const FAKE_KEY = 're_' + 'abcdefghijklmnopqrstuvwx';
const TOKEN_SECRET = 'proof-token-secret-0123456789abcdef-NOT-REAL';
const APPROVE_SECRET = 'proof-approve-secret-0123456789abcdef-NOT-REAL';
const OTHER_SECRET = 'proof-some-other-secret-0123456789abcdef-X';
const OWNER_DEFAULT = 'bpz82bear@gmail.com';
const tpl2 = rd('emails/zp-approved.html');
const tpl1 = rd('emails/zp-application-received.html');
const tplTE = rd('emails/zp-trial-ending.html');
// pt880u: an approve now makes TWO provider calls: Email 2 (now) and the ONE scheduled trial-ending send. These split a list of provider calls by subject.
const e2Of = (cs) => cs.filter((c) => c.body.subject === 'You’re Approved for Zuniga Philosophy');
// the trial-ending render rebuilt from the html's own signed pay links (they are signed with the fixed clock; the BYTE-IDENTICAL check proves the rest of the html)
const teOpts = (h) => { const pays = [...h.matchAll(/href="([^"]*\/api\/zp-pay\?p=[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&')); return { payUrls: { monthly: pays[0], lifetime: pays[1] }, heroUrl: TEST_ORIGIN + '/' + R1.HERO.path, signatureUrl: TEST_ORIGIN + '/' + R1.SIGNATURE.path }; };
const TE_SUBJECT_R4 = 'Your Zuniga Philosophy trial ends in about 4 hours';   // pt880u r4 (Blake): was 'ends tonight'; the 4 is ZP_OFFER.reminderHoursBefore (a row below pins TE.SUBJECT to this exact line)
const teOf = (cs) => cs.filter((c) => c.body.subject === TE_SUBJECT_R4);
const GOOD = { phone: '(555) 123-4567', email: 'Alex.Doe@Example.com', name: 'Alex Doe', paragraph: 'I have read every note twice and want the whole library. ' + 'x'.repeat(10) };

// a fixed clock (seconds) so every signed token is reproducible; the expiry rows move it on purpose
const realNow = Date.now;
let clockMs = realNow();
Date.now = () => clockMs;
const nowS = () => Math.floor(clockMs / 1000);

// fake durable KV with ttl support (what Workers KV exposes: get / put with expirationTtl). writes = every put, in order.
function mkKV() {
  const m = new Map(), writes = [];
  return {
    get: async (k) => { const e = m.get(k); if (!e) return null; if (e.exp !== undefined && Date.now() >= e.exp) { m.delete(k); return null; } return e.v; },
    put: async (k, v, o) => { writes.push({ k, ttl: o && o.expirationTtl, v }); m.set(k, { v, exp: o && o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : undefined }); },
    _m: m, writes,
  };
}
const assets = (served = []) => ({ fetch: async (u) => { const p = new URL(String(u)).pathname; served.push(p); const f = path.join(root, p.replace(/^\//, '') + '.html'); if (!/^\/emails\/[a-z0-9-]+$/.test(p) || !fs.existsSync(f)) return new Response('no', { status: 404 }); return new Response(fs.readFileSync(f, 'utf8'), { status: 200 }); } });
const mkEnv = (extra = {}) => ({ RESEND_API_KEY: FAKE_KEY, ZP_TOKEN_SECRET: TOKEN_SECRET, ZP_APPROVE_SECRET: APPROVE_SECRET, ZP_MEMBERS: mkKV(), ASSETS: assets(), ...extra });

// the provider spy: global fetch. failOn(call index, 0-based) -> status to answer
let calls = [];
let failNext = null;
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init, body: JSON.parse(init.body) });
  const st = failNext && failNext(calls.length - 1);
  return new Response(JSON.stringify({ id: 'fake_msg_' + calls.length }), { status: st || 200 });
};
const resetCalls = () => { calls = []; failNext = null; };

async function applyPost(body, env, origin = TEST_ORIGIN) {
  resetCalls();
  const req = new Request(origin + '/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const res = await APPLY.onRequestPost({ request: req, env });
  return { status: res.status, json: await res.json().catch(() => null), calls: [...calls] };
}
async function approveCall(method, urlPath, o = {}) {
  const env = o.env;
  const headers = { ...(o.headers || {}) };
  const init = { method, headers };
  if (o.body !== undefined) { headers['Content-Type'] = o.contentType || 'application/x-www-form-urlencoded'; init.body = o.body; }
  const req = new Request((o.origin || TEST_ORIGIN) + urlPath, init);
  const before = calls.length;
  const fn = method === 'GET' ? APPROVE_FN.onRequestGet : APPROVE_FN.onRequestPost;
  const res = await fn({ request: req, env });
  const text = await res.text();
  return { status: res.status, text, h: res.headers, newCalls: calls.slice(before) };
}
const getApprove = (token, env, o = {}) => approveCall('GET', '/api/zp-approve?t=' + encodeURIComponent(token), { env, ...o });
const postApprove = (token, env, o = {}) => approveCall('POST', '/api/zp-approve', { env, body: 't=' + encodeURIComponent(token), headers: { Origin: TEST_ORIGIN }, ...o });
const approveUrlOf = (text) => { const m = /^Approve: (\S+)$/m.exec(text || ''); return m ? m[1] : null; };
const tokenOfUrl = (u) => new URL(u).searchParams.get('t');
const appKeys = (env) => [...env.ZP_MEMBERS._m.keys()].filter((k) => k.startsWith('app:'));
const strip = (html) => [...html.matchAll(/<(h1|p)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2].replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim());

if (!allLoaded) {
  t('every module of the funnel exists and imports (nothing below can run without them)', false);
} else {
  // ============================================================== 1. apply stores the record
  section('1. apply: ONE app:<id> record, 30-day ttl, the fields; a store that is not durable = 503 and zero emails');
  await guard(async () => {
    const env = mkEnv();
    const r = await applyPost(GOOD, env);
    const keys = appKeys(env);
    t('apply POST -> 200 {ok:true,message} (response body unchanged)', r.status === 200 && r.json && r.json.ok === true && r.json.message === 'Thanks. We got your request and will be in touch.', JSON.stringify(r.json));
    t('exactly ONE app:<id> key is stored; the id is 22 base64url characters (128 random bits)', keys.length === 1 && /^app:[A-Za-z0-9_-]{22}$/.test(keys[0]), keys.join());
    const w = env.ZP_MEMBERS.writes.filter((x) => x.k.startsWith('app:'));
    t('it was written with ttl 30 days (2592000 s) from the ONE constant APPLICATIONS.ttlS', w.length === 1 && w[0].ttl === 30 * 86400 && APPS.APPLICATIONS.ttlS === 30 * 86400, JSON.stringify(w.map((x) => x.ttl)));
    const rec = JSON.parse(env.ZP_MEMBERS._m.get(keys[0]).v);
    t('the record holds v:1, id, name, normalised email, phone, paragraph, the form consent text, createdAt ISO, status:pending',
      rec.v === 1 && rec.id === keys[0].slice(4) && rec.name === 'Alex Doe' && rec.email === EM && rec.phone === GOOD.phone && rec.paragraph === GOOD.paragraph
      && rec.consent === FORM.APPLY_COPY.consent && rec.createdAt === new Date(nowS() * 1000).toISOString() && rec.status === 'pending', JSON.stringify({ ...rec, paragraph: '…' }));
    t('the consent text is read from the form owner (not retyped in the new modules)', !/agree to receive occasional texts/.test(stripCode(rd('shared/zp-applications.js') + rd('functions/api/zp-apply.js') + rd('shared/zp-owner.js'))));
    const w2 = await applyPost(GOOD, env);
    t('a second application is a second, different key (ids are random, not derived)', w2.status === 200 && appKeys(env).length === 2);

    // not durable: no ZP_MEMBERS binding -> the in-memory Map
    const noKv = mkEnv(); delete noKv.ZP_MEMBERS;
    const n = await applyPost(GOOD, noKv);
    t('store NOT durable (no KV bound) -> 503 {ok:false,error:"try again"} and ZERO provider calls', n.status === 503 && n.json && n.json.ok === false && n.json.error === 'try again' && n.calls.length === 0, `${n.status} calls=${n.calls.length}`);
    const direct = await APPS.saveApplication(noKv, { name: 'A', email: 'a@example.com', phone: '5551234567', paragraph: 'p'.repeat(60) }, nowS());
    t('saveApplication on a non-durable store -> {ok:false,error:"store"} (never silently memory-only)', direct.ok === false && direct.error === 'store');
    const boom = mkEnv({ ZP_MEMBERS: { get: async () => null, put: async () => { throw new Error('kv down'); } } });
    const b = await applyPost(GOOD, boom);
    t('a throwing store -> 503 and ZERO emails', b.status === 503 && b.calls.length === 0);
    const bad = await applyPost({ ...GOOD, email: 'alex@gmail.con' }, mkEnv());
    t('every old gate stays: a known email typo is still 422 with its suggestion, nothing stored, nothing sent', bad.status === 422 && bad.json.field === 'email' && bad.calls.length === 0);
    const hp = mkEnv();
    const h = await applyPost({ ...GOOD, website: 'http://spam' }, hp);
    t('honeypot still answers the generic 200 and stores/sends nothing', h.status === 200 && h.calls.length === 0 && appKeys(hp).length === 0);
    const noSecret = mkEnv(); delete noSecret.ZP_TOKEN_SECRET;
    const ns = await applyPost(GOOD, noSecret);
    t('sending not ready (no token secret) -> the old 503, nothing stored, nothing sent', ns.status === 503 && ns.calls.length === 0 && appKeys(noSecret).length === 0);
  });

  // ============================================================== 2. the two provider calls
  section('2. apply sends EXACTLY two provider calls, in order: Email 1 to the applicant, then the owner notice');
  await guard(async () => {
    const served = [];
    const env = mkEnv({ ASSETS: assets(served) });
    const r = await applyPost(GOOD, env);
    t('exactly TWO fetches, both to api.resend.com', r.calls.length === 2 && r.calls.every((c) => c.url === 'https://api.resend.com/emails'), String(r.calls.length));
    const [c1, c2] = r.calls;
    const originPrev = MAIL.linkOriginFor(env);
    const expect1 = R1.renderApplicationReceived(tpl1, { name: 'Alex Doe' }, { heroUrl: originPrev + '/' + R1.HERO.path, signatureUrl: originPrev + '/' + R1.SIGNATURE.path, highlightUrl: originPrev + '/' + HLT.HIGHLIGHT.path });
    t('call 1 is Email 1 to the applicant (live mode), subject "We received your Zuniga Philosophy application" (pt880u), reply_to the owner, html BYTE-IDENTICAL to renderApplicationReceived with the highlightUrl opt (the approved render)', MAIL.ZP_MAIL.live === true && JSON.stringify(c1.body.to) === '["Alex.Doe@example.com"]' && c1.body.subject === 'We received your Zuniga Philosophy application' && c1.body.subject === R1.SUBJECT && c1.body.reply_to === OWNER_DEFAULT && c1.body.html === expect1 && c1.body.html.includes(`src="${originPrev}/emails/img/zp-highlight-rockefeller@2x.png"`));
    t('call 2 is the owner notice to bpz82bear@gmail.com (the address zp-mail.js names as Blake\'s)', JSON.stringify(c2.body.to) === JSON.stringify([OWNER_DEFAULT]) && MAIL.ZP_MAIL.testRecipients[0] === OWNER_DEFAULT && OWN.OWNER.email === OWNER_DEFAULT);
    t('the owner subject is "New Zuniga Philosophy application: Alex"', c2.body.subject === 'New Zuniga Philosophy application: Alex', c2.body.subject);
    t('the apply read the Email 1 template only (not the 24-hour one, not Email 2)', served.includes('/emails/zp-application-received') && !served.includes('/emails/zp-24h-access') && !served.includes('/emails/zp-approved'), served.join());
    const text = c2.body.text;
    const url = approveUrlOf(text);
    t('owner text holds Name, Email, Phone, the paragraph, "Received: ... ET", ONE "Approve: <url>" and the one-use / 7 days line',
      /^Name: Alex Doe$/m.test(text) && /^Email: Alex\.Doe@example\.com$/m.test(text) && /^Phone: \(555\) 123-4567$/m.test(text) && text.includes(GOOD.paragraph)
      && /^Received: \d{4}-\d\d-\d\d \d\d:\d\d ET$/m.test(text) && (text.match(/^Approve: /gm) || []).length === 1 && text.includes('The link works once and expires in 7 days.'), JSON.stringify(text.slice(0, 400)));
    t('the approve url is on the REQUEST origin (the allowed production origin zp.blakezuniga.com, t888u) at /api/zp-approve?t=<token>', !!url && url.startsWith(TEST_ORIGIN + '/api/zp-approve?t='), url ? url.split('?')[0] : 'none');
    const v = url ? await TOKA.verifyApprove(tokenOfUrl(url), APPROVE_SECRET, nowS()) : { ok: false };
    const appId = appKeys(env)[0].slice(4);
    t('that token verifies (approve kind) and names the stored application id', v.ok && v.id === appId);
    t('the html twin is the same text escaped in <pre>, with no style', /^<pre>[\s\S]*<\/pre>$/.test(c2.body.html) && !/<style|style=/i.test(c2.body.html) && c2.body.html.includes('Approve: ' + url.replace(/&/g, '&amp;')));
    t('idempotency keys: zp-owner-<16 hex of sha256(id)> for the notice', c2.init.headers['Idempotency-Key'] === 'zp-owner-' + crypto.createHash('sha256').update(appId).digest('hex').slice(0, 16));

    // override
    const ov = await applyPost(GOOD, mkEnv({ ZP_OWNER_EMAIL: 'delivered@resend.dev' }));
    t('ZP_OWNER_EMAIL=delivered@resend.dev sends the notice there (and Email 1 still to the applicant)', ov.calls.length === 2 && JSON.stringify(ov.calls[1].body.to) === '["delivered@resend.dev"]' && JSON.stringify(ov.calls[0].body.to) === '["Alex.Doe@example.com"]');
    for (const badOv of ['not an address', 'a@gmail.con', '', 'x@y']) {
      const o2 = await applyPost(GOOD, mkEnv({ ZP_OWNER_EMAIL: badOv }));
      t(`an invalid override ${JSON.stringify(badOv)} is ignored: the notice goes to the default`, o2.calls.length === 2 && JSON.stringify(o2.calls[1].body.to) === JSON.stringify([OWNER_DEFAULT]));
    }

    // hostile input
    const hostile = { phone: '(555) 123-4567', email: 'evil@example.com', name: '<img src=x onerror=alert(1)> "Bob" & Co', paragraph: '</pre><script>alert(1)</script> ' + 'z'.repeat(60) };
    const hr = await applyPost(hostile, mkEnv());
    const hb = hr.calls[1] ? hr.calls[1].body : { html: '', text: '', subject: '' };
    t('hostile name / paragraph: html twin has NO raw <script>, <img or stray </pre>; the text part keeps the original characters', hr.calls.length === 2 && !/<script|<img/i.test(hb.html) && (hb.html.match(/<\/pre>/g) || []).length === 1 && hb.html.includes('&lt;script&gt;') && hb.text.includes('<script>alert(1)</script>'));
    t('the subject never carries the raw hostile name (first name only, letters)', !/[<>"&]/.test(hb.subject), hb.subject);

    // owner notice failure
    const fenv = mkEnv();
    resetCalls(); failNext = (i) => (i === 1 ? 500 : 200);
    const req = new Request(TEST_ORIGIN + '/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(GOOD) });
    const warn = []; const prevWarn = console.warn; console.warn = (...a) => warn.push(a.join(' '));
    let fr; try { fr = await APPLY.onRequestPost({ request: req, env: fenv }); } finally { console.warn = prevWarn; }
    const fj = await fr.json();
    t('owner notice FAILS (provider 500) -> the applicant still gets 200 and the same body', fr.status === 200 && fj.ok === true && fj.message === 'Thanks. We got your request and will be in touch.' && calls.length === 2);
    t('the failure is logged as a count line only: no address, no token, no link', warn.length === 1 && !/@|http|zp-approve|t=/.test(warn[0]), JSON.stringify(warn));
    // Email 1 failure
    const e1 = mkEnv();
    resetCalls(); failNext = (i) => (i === 0 ? 500 : 200);
    const r1 = await APPLY.onRequestPost({ request: new Request(TEST_ORIGIN + '/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(GOOD) }), env: e1 });
    t('Email 1 FAILS -> the same 503 {error:"try again"} as before; no owner notice; the record stays pending', r1.status === 503 && (await r1.json()).error === 'try again' && calls.length === 1 && appKeys(e1).length === 1 && JSON.parse(e1.ZP_MEMBERS._m.get(appKeys(e1)[0]).v).status === 'pending');
    resetCalls();

    // approve secret missing
    const nos = mkEnv(); delete nos.ZP_APPROVE_SECRET;
    const nr = await applyPost(GOOD, nos);
    t('ZP_APPROVE_SECRET missing -> Email 1 still goes, the owner notice goes WITHOUT a link and says "Approve link unavailable (server not configured)."', nr.status === 200 && nr.calls.length === 2 && nr.calls[1].body.text.includes('Approve link unavailable (server not configured).') && !/Approve: |zp-approve/.test(nr.calls[1].body.text + nr.calls[1].body.html));
    const shortS = mkEnv({ ZP_APPROVE_SECRET: 'too-short' });
    const sr = await applyPost(GOOD, shortS);
    t('a SHORT ZP_APPROVE_SECRET is treated as missing (no link)', sr.calls.length === 2 && /unavailable/.test(sr.calls[1].body.text) && !/zp-approve/.test(sr.calls[1].body.text));
  });

  // ============================================================== 3. approve token
  section('3. the approve token: signed, 7 days, domain-separated from member / access / pay tokens');
  await guard(async () => {
    const id = 'A'.repeat(22);
    const tok = await TOKA.signApprove({ id, now: nowS() }, APPROVE_SECRET);
    t('signApprove -> payload.signature (base64url JSON k:"approve", exp = iat + 7 days)', (() => { const p = JSON.parse(Buffer.from(tok.split('.')[0], 'base64url').toString()); return p.k === 'approve' && p.id === id && p.exp - p.iat === 7 * 86400 && p.v === 1; })());
    t('verifyApprove ok with the right secret', (await TOKA.verifyApprove(tok, APPROVE_SECRET, nowS())).ok === true);
    t('wrong secret / empty / short secret -> not ok', !(await TOKA.verifyApprove(tok, OTHER_SECRET, nowS())).ok && !(await TOKA.verifyApprove(tok, '', nowS())).ok && !(await TOKA.verifyApprove(tok, 'short', nowS())).ok);
    t('expired (7 days later) and not-yet-valid (1 h ahead of the clock) -> not ok', (await TOKA.verifyApprove(tok, APPROVE_SECRET, nowS() + 7 * 86400 + 1)).reason === 'expired' && (await TOKA.verifyApprove(tok, APPROVE_SECRET, nowS() - 3600)).reason === 'not_yet_valid');
    t('a flipped payload byte / a flipped signature byte / garbage -> not ok', !(await TOKA.verifyApprove(tok.replace(/^./, (c) => (c === 'e' ? 'f' : 'e')), APPROVE_SECRET, nowS())).ok && !(await TOKA.verifyApprove(tok.slice(0, -2) + (tok.endsWith('AA') ? 'BB' : 'AA'), APPROVE_SECRET, nowS())).ok && !(await TOKA.verifyApprove('x.y', APPROVE_SECRET, nowS())).ok && !(await TOKA.verifyApprove(undefined, APPROVE_SECRET, nowS())).ok);
    // domain separation, both directions, even when someone reuses the SAME secret for every token
    const member = await ACC.signAccessToken({ email: 'a@example.com', name: 'A', kind: 'invite', now: nowS() }, APPROVE_SECRET);
    const access = await ACC.signAccessToken({ email: 'a@example.com', name: 'A', kind: 'access', now: nowS() }, APPROVE_SECRET);
    const pay = await ACC.signPayToken({ email: 'a@example.com', name: 'A', plan: 'monthly', now: nowS() }, APPROVE_SECRET);
    const signin = await ACC.signSigninToken({ email: 'a@example.com', purpose: 'set', now: nowS() }, APPROVE_SECRET);
    for (const [n, tk] of [['invite', member], ['access', access], ['pay', pay], ['signin', signin]]) {
      const r = await TOKA.verifyApprove(tk, APPROVE_SECRET, nowS());
      t(`a ${n} token (even signed with the approve secret) does NOT verify as an approve token`, r.ok === false && ['kind', 'shape'].includes(r.reason), r.reason);
    }
    const ap2 = await TOKA.signApprove({ id, now: nowS() }, TOKEN_SECRET);
    t('an approve token never verifies as an access / invite / pay / signin token (same secret too)', !(await ACC.verifyAccessToken(tok, APPROVE_SECRET, nowS())).ok && !(await ACC.verifyAccessToken(ap2, TOKEN_SECRET, nowS())).ok && !(await ACC.verifyPayToken(tok, APPROVE_SECRET, nowS())).ok && !(await ACC.verifySigninToken(tok, APPROVE_SECRET, nowS(), ['set', 'reset'])).ok);
    let threw = 0;
    for (const bad of [['x', nowS(), APPROVE_SECRET], [id, 1.5, APPROVE_SECRET], [id, nowS(), 'short']]) { try { await TOKA.signApprove({ id: bad[0], now: bad[1] }, bad[2]); } catch (_) { threw++; } }
    t('signApprove throws on a bad id, a non-integer now, a short secret (fail closed)', threw === 3);
    t('the secret NAME is typed once (zp-approve-token.js); no secret value appears in the new files', rd('shared/zp-approve-token.js').includes("'ZP_APPROVE_SECRET'") && !/ZP_APPROVE_SECRET.{0,6}['"][A-Za-z0-9]{20,}/.test(['shared/zp-approve-token.js', 'shared/zp-owner.js', 'shared/zp-applications.js', 'functions/api/zp-approve.js'].map(rd).join('\n')));
  });

  // ============================================================== 4. GET approve never mutates
  section('4. GET /api/zp-approve: shows the application and ONE post form; changes NOTHING; no provider call');
  let shared = null;
  await guard(async () => {
    const env = mkEnv();
    const a = await applyPost(GOOD, env);
    const url = approveUrlOf(a.calls[1].body.text);
    const token = tokenOfUrl(url);
    const key = appKeys(env)[0];
    const before = env.ZP_MEMBERS._m.get(key).v;
    const writesBefore = env.ZP_MEMBERS.writes.length;
    const g = await getApprove(token, env);
    t('valid token -> 200 page', g.status === 200 && /^text\/html/.test(g.h.get('content-type')));
    t('the page shows name, email, phone and the paragraph (escaped)', ['Alex Doe', EM, '(555) 123-4567', GOOD.paragraph].every((s) => g.text.includes(s)));
    t('exactly ONE <form method="post"> with a hidden t and the button "Approve and send Email 2"', (g.text.match(/<form\b/g) || []).length === 1 && /<form method="post">/.test(g.text) && new RegExp('<input type="hidden" name="t" value="' + token.replace(/[.]/g, '\\.') + '">').test(g.text) && g.text.includes('>Approve and send Email 2</button>'));
    t('NO provider call, NO store write, status still pending', g.newCalls.length === 0 && env.ZP_MEMBERS.writes.length === writesBefore && env.ZP_MEMBERS._m.get(key).v === before && JSON.parse(before).status === 'pending');
    const hd = g.h;
    t('headers: no-store, nosniff, X-Frame-Options DENY, Referrer-Policy same-origin, CSP default-src none + style-src unsafe-inline + form-action self', /no-store/.test(hd.get('cache-control')) && hd.get('x-content-type-options') === 'nosniff' && hd.get('x-frame-options') === 'DENY' && hd.get('referrer-policy') === 'same-origin' && /default-src 'none'/.test(hd.get('content-security-policy')) && /style-src 'unsafe-inline'/.test(hd.get('content-security-policy')) && /form-action 'self'/.test(hd.get('content-security-policy')));
    t('the page is plain: no <script>, no external asset (no src= / href= / url( / @import / link), no site look', !/<script|\ssrc=|\shref=|url\(|@import|<link/i.test(g.text));
    // hostile fields on the page
    const hostile = mkEnv();
    const ha = await applyPost({ phone: '(555) 123-4567', email: 'h@example.com', name: '<b>Bad</b>"><script>alert(1)</script>', paragraph: '<script>alert(2)</script> ' + 'q'.repeat(60) }, hostile);
    const hp = await getApprove(tokenOfUrl(approveUrlOf(ha.calls[1].body.text)), hostile);
    t('hostile fields are escaped on the page (no live <script> or <b>)', hp.status === 200 && !/<script|<b>/i.test(hp.text) && hp.text.includes('&lt;script&gt;'));
    // the ways in that must fail
    const forged = await TOKA.signApprove({ id: key.slice(4), now: nowS() }, OTHER_SECRET);
    const expiredTok = await TOKA.signApprove({ id: key.slice(4), now: nowS() - 8 * 86400 }, APPROVE_SECRET);
    const memberTok = await ACC.signAccessToken({ email: EM, name: 'Alex', kind: 'invite', now: nowS() }, APPROVE_SECRET);
    const payTok = await ACC.signPayToken({ email: EM, name: 'Alex', plan: 'monthly', now: nowS() }, APPROVE_SECRET);
    const unknownId = await TOKA.signApprove({ id: 'B'.repeat(22), now: nowS() }, APPROVE_SECRET);
    for (const [n, tk] of [['forged (other secret)', forged], ['expired', expiredTok], ['a member/invite token', memberTok], ['a pay token', payTok], ['garbage', 'not-a-token'], ['empty', ''], ['valid but no such record', unknownId]]) {
      const r = await getApprove(tk, env);
      t(`GET with ${n} -> 404, the one line "This approve link is not valid or has expired.", no detail, no provider call`, r.status === 404 && r.text.includes('This approve link is not valid or has expired.') && !/<form/.test(r.text) && r.newCalls.length === 0 && !r.text.includes(key.slice(4)));
    }
    const nos = mkEnv({ ZP_MEMBERS: env.ZP_MEMBERS }); delete nos.ZP_APPROVE_SECRET;
    const rn = await getApprove(token, nos);
    t('no ZP_APPROVE_SECRET on the server -> 503 closed (GET and POST)', rn.status === 503 && (await postApprove(token, nos)).status === 503);
    shared = { env, token, key, url };
  });

  // ============================================================== 5. POST approve
  section('5. POST /api/zp-approve: same-origin only, one Email 2, then single use');
  await guard(async () => {
    const { env, token, key } = shared;
    const ev = await postApprove(token, env, { headers: { Origin: 'https://evil.example' } });
    t('POST with a foreign Origin -> 403, no provider call, still pending', ev.status === 403 && ev.newCalls.length === 0 && JSON.parse(env.ZP_MEMBERS._m.get(key).v).status === 'pending');
    // LIVE BUG Dec 6 2026 3:01 PM ET: Referrer-Policy no-referrer makes browsers send `Origin: null` on the form POST, so the strict check refused the owner's own tap.
    const gp = await getApprove(token, env);
    const rp = (gp.h.get('referrer-policy') || '').toLowerCase();
    t('the approve GET page Referrer-Policy is same-origin (not no-referrer), so the browser sends the real Origin on the same-origin form POST', gp.status === 200 && rp !== 'no-referrer' && rp === 'same-origin', rp);
    resetCalls();
    const nul = await postApprove(token, env, { headers: { Origin: 'null' } });
    t('POST with Origin: null is STILL 403: no provider call, still pending (the strict check is unchanged)', nul.status === 403 && nul.newCalls.length === 0 && JSON.parse(env.ZP_MEMBERS._m.get(key).v).status === 'pending', String(nul.status));
    t('the 403 answer page also carries Referrer-Policy same-origin', (nul.h.get('referrer-policy') || '').toLowerCase() === 'same-origin', nul.h.get('referrer-policy') || '');
    const none = await postApprove(token, env, { headers: {} });
    t('POST with NO Origin and no Sec-Fetch-Site -> 403', none.status === 403 && none.newCalls.length === 0);
    const cross = await postApprove(token, env, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    t('POST with no Origin and Sec-Fetch-Site: cross-site -> 403', cross.status === 403 && cross.newCalls.length === 0);
    const wrongType = await postApprove(token, env, { contentType: 'application/json', body: JSON.stringify({ t: token }) });
    t('POST as JSON (not a form post) -> 415, nothing sent', wrongType.status === 415 && wrongType.newCalls.length === 0);
    const bad = await postApprove('x.y', env);
    t('POST with an invalid token -> 404 one line, nothing sent', bad.status === 404 && bad.newCalls.length === 0);

    resetCalls();
    const served = [];
    env.ASSETS = assets(served);
    const ok = await postApprove(token, env);
    t('POST valid -> 200 "Approved. Email 2 was sent to Alex.Doe@example.com."', ok.status === 200 && ok.text.includes('Approved. Email 2 was sent to Alex.Doe@example.com.'), ok.text.slice(-160));
    t('EXACTLY ONE Email 2 provider call (the first call), the Email 2 template was read at /emails/zp-approved (pt880u: and the trial-ending template at /emails/zp-trial-ending)', e2Of(ok.newCalls).length === 1 && ok.newCalls[0] === e2Of(ok.newCalls)[0] && ok.newCalls.every((c) => c.url === 'https://api.resend.com/emails') && served.join() === '/emails/zp-approved,/emails/zp-trial-ending', served.join());
    const te1 = teOf(ok.newCalls);
    t('pt880u: the only other provider call is ONE trial-ending send to the applicant, with scheduled_at in the future and reply_to the owner (nothing else, no second Email 2)', ok.newCalls.length === 2 && te1.length === 1 && ok.newCalls[1] === te1[0] && JSON.stringify(te1[0].body.to) === '["Alex.Doe@example.com"]' && te1[0].body.subject === TE.SUBJECT && typeof te1[0].body.scheduled_at === 'string' && Date.parse(te1[0].body.scheduled_at) > clockMs && te1[0].body.reply_to === OWNER_DEFAULT && te1[0].body.html === TE.renderTrialEnding(tplTE, { name: 'Alex Doe' }, teOpts(te1[0].body.html)));
    const b = e2Of(ok.newCalls)[0] ? e2Of(ok.newCalls)[0].body : { html: '', text: '', to: [], subject: '' };
    t('to is the applicant; subject is exactly "You’re Approved for Zuniga Philosophy" (the owner module SUBJECT)', JSON.stringify(b.to) === '["Alex.Doe@example.com"]' && b.subject === 'You’re Approved for Zuniga Philosophy' && b.subject === R2.SUBJECT);
    // rebuild the expected render with independently signed tokens (the clock is fixed, so tokens are reproducible)
    const base = TEST_ORIGIN;
    const access = await ACC.signAccessToken({ email: EM, name: 'Alex Doe', kind: 'invite', now: nowS() }, TOKEN_SECRET);
    const pm = await ACC.signPayToken({ email: EM, name: 'Alex Doe', plan: 'monthly', now: nowS() }, TOKEN_SECRET);
    const pl = await ACC.signPayToken({ email: EM, name: 'Alex Doe', plan: 'lifetime', now: nowS() }, TOKEN_SECRET);
    const opts = { accessUrl: base + '/zp-member/notes/?t=' + access, payUrls: { monthly: base + '/api/zp-pay?p=' + pm, lifetime: base + '/api/zp-pay?p=' + pl }, heroUrl: base + '/' + R1.HERO.path, signatureUrl: base + '/' + R1.SIGNATURE.path };
    t('html is BYTE-IDENTICAL to renderApproved(the real emails/zp-approved.html from disk, {name}, the same opts)', b.html === R2.renderApproved(tpl2, { name: 'Alex Doe' }, opts));
    t('text is byte-identical to buildApprovedText(the same template, the same opts)', b.text === R2.buildApprovedText(tpl2, { name: 'Alex Doe' }, opts));
    const parts = strip(b.html);
    const want = ['Alex, Blake approved you!', 'Here’s a 24 hour link to test it out, just enter your email after it launches you to the login page.', 'After the 24 hours is up, you can gain full access at $100 a month or $500 for a lifetime membership.', 'The buttons below let you pay in just a few clicks.', 'Thanks again,'];
    t('the approved paragraphs are present EXACTLY, in order (heading + 4 paragraphs)', want.every((w, i) => parts[i] === w), JSON.stringify(parts.slice(0, 6)));
    t('no PLACEHOLDER, no unfilled {{ }} anywhere (html and text); no relative ../ image or link', !/PLACEHOLDER|NOT-VALID|\{\{|\}\}/.test(b.html + b.text) && !/(?:src|href)="\.\.\//.test(b.html));
    // the three links
    const hrefs = [...b.html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    const acc = hrefs.find((h) => h.includes('/zp-member/notes/'));
    const pays = hrefs.filter((h) => h.includes('/api/zp-pay'));
    const at = acc ? new URL(acc) : null;
    const av = at ? await ACC.verifyAccessToken(at.searchParams.get('t'), TOKEN_SECRET, nowS()) : { ok: false };
    t('the "24 hour link" is on the request origin, lands on the notes page path, and its token verifies as an INVITE accept token for that email (24 h)', !!at && at.origin === TEST_ORIGIN && at.pathname === MAIL.ZP_MAIL.memberHomePath && av.ok && av.payload.k === 'invite' && av.payload.h === await ACC.emailHash(EM) && av.payload.exp - av.payload.iat === 24 * 3600);
    const pv = await Promise.all(pays.map((h) => ACC.verifyPayToken(new URL(h).searchParams.get('p'), TOKEN_SECRET, nowS())));
    t('two pay links, on the request origin, verify as pay tokens for monthly and lifetime for that email', pays.length === 2 && pays.every((h) => new URL(h).origin === TEST_ORIGIN) && pv.every((x) => x.ok) && pv.map((x) => x.payload.pl).join() === 'monthly,lifetime' && pv.every((x) => x.payload.h === av.payload.h));
    t('hero GIF and signature are absolute on the request origin', b.html.includes(`src="${base}/${R1.HERO.path}"`) && b.html.includes(`src="${base}/${R1.SIGNATURE.path}"`));
    const app = JSON.parse(env.ZP_MEMBERS._m.get(key).v);
    t('status becomes approved with approvedAt (ISO); the record keeps its 30-day expiry (re-put with the time LEFT, not a fresh 30 days)', app.status === 'approved' && app.approvedAt === new Date(nowS() * 1000).toISOString());
    const lastApp = env.ZP_MEMBERS.writes.filter((x) => x.k === key).pop();
    t('the approve re-put ttl = 30 days from createdAt minus elapsed (clock fixed: exactly 2592000)', lastApp.ttl === 30 * 86400);
    t('the idempotency key is zp-approved-<16 hex of sha256(application id)>', e2Of(ok.newCalls)[0].init.headers['Idempotency-Key'] === 'zp-approved-' + crypto.createHash('sha256').update(key.slice(4)).digest('hex').slice(0, 16));
    // origin fallback
    const prodEnv = mkEnv({ ZP_LINK_LIVE: '1' });
    const ap = { id: 'C'.repeat(22), name: 'Sam Roe', email: 'sam@example.com', phone: '5551234567', paragraph: 'p'.repeat(60), createdAt: new Date(clockMs).toISOString(), status: 'pending' };
    for (const [label, e, org, wantBase] of [['an origin NOT allowed (evil.example)', prodEnv, 'https://evil.example', ZO.ZP_ORIGIN], ['production env with the production origin', prodEnv, ZO.ZP_ORIGIN, ZO.ZP_ORIGIN], ['an unknown origin on a non-live env', mkEnv(), 'https://evil.example', MAIL.linkOriginFor(mkEnv())], ['no origin at all', prodEnv, undefined, ZO.ZP_ORIGIN]]) {
      resetCalls();
      const r = await DEL.deliverApproved({ application: ap, env: e, origin: org, template: tpl2, now: nowS() });
      const hb = calls[0] ? calls[0].body.html : '';
      const hr = [...hb.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => m[1]);
      t(`origin ${label}: every link is on ${wantBase} (linkOriginFor / zp-origin owner), never on the offered origin`, r.ok && hr.length === 3 && hr.every((h) => h.startsWith(wantBase + '/')) && !hb.includes('evil.example'), hr.map((h) => h.slice(0, 40)).join(' | '));
    }
    resetCalls();

    // second POST: single use
    const again = await postApprove(token, env);
    t('SECOND POST with the same link -> "Already approved on ... ET.", ZERO provider calls', again.status === 200 && /Already approved on \d{4}-\d\d-\d\d \d\d:\d\d ET\./.test(again.text) && again.newCalls.length === 0);
    const getAgain = await getApprove(token, env);
    t('GET after approval shows "Already approved" with NO form', /Already approved on/.test(getAgain.text) && !/<form/.test(getAgain.text) && getAgain.newCalls.length === 0);
  });

  // ============================================================== 6. double tap, failure
  section('6. double tap inside the lock sends once; an Email 2 failure leaves the application pending (and retryable)');
  await guard(async () => {
    const env = mkEnv();
    const a = await applyPost(GOOD, env);
    const token = tokenOfUrl(approveUrlOf(a.calls[1].body.text));
    const key = appKeys(env)[0];
    resetCalls();
    const [x, y] = await Promise.all([postApprove(token, env), postApprove(token, env)]);
    const sends = calls.length;
    t('two taps at once: EXACTLY ONE Email 2 and ONE scheduled trial-ending send (one 200 approved, the other the busy or already line)', e2Of(calls).length === 1 && teOf(calls).length === 1 && sends === 2 && [x.status, y.status].filter((s) => s === 200).length >= 1, `calls=${sends} ${x.status}/${y.status}`);
    t('the lock key approving:<id> was written with a 60 s ttl', env.ZP_MEMBERS.writes.some((w) => w.k === 'approving:' + key.slice(4) && w.ttl === 60));

    // failure: a fresh application
    const env2 = mkEnv();
    const a2 = await applyPost(GOOD, env2);
    const tok2 = tokenOfUrl(approveUrlOf(a2.calls[1].body.text));
    const key2 = appKeys(env2)[0];
    resetCalls(); failNext = () => 500;
    const f = await postApprove(tok2, env2);
    t('Email 2 provider failure -> "Email 2 could not be sent. Try again." and the status is UNCHANGED (pending)', f.status === 502 && f.text.includes('Email 2 could not be sent. Try again.') && JSON.parse(env2.ZP_MEMBERS._m.get(key2).v).status === 'pending' && f.newCalls.length === 1);
    resetCalls();
    const retry = await postApprove(tok2, env2);
    t('the owner can tap again at once after a failed send (the lock is freed): one Email 2, then approved', retry.status === 200 && e2Of(retry.newCalls).length === 1 && teOf(retry.newCalls).length === 1 && retry.newCalls.length === 2 && JSON.parse(env2.ZP_MEMBERS._m.get(key2).v).status === 'approved');
    // template missing
    const env3 = mkEnv({ ASSETS: { fetch: async () => new Response('no', { status: 404 }) } });
    const a3 = await applyPost(GOOD, mkEnv({ ZP_MEMBERS: env3.ZP_MEMBERS }));
    const tok3 = tokenOfUrl(approveUrlOf(a3.calls[1].body.text));
    resetCalls();
    const m = await postApprove(tok3, env3);
    t('the Email 2 template unavailable -> the same "could not be sent" line, nothing sent, still pending', m.status === 502 && m.newCalls.length === 0 && JSON.parse(env3.ZP_MEMBERS._m.get(appKeys(env3)[0]).v).status === 'pending');
    // the link outlives nothing: after the 30-day record TTL the record is gone
    const env4 = mkEnv();
    const a4 = await applyPost(GOOD, env4);
    const tok4 = tokenOfUrl(approveUrlOf(a4.calls[1].body.text));
    clockMs += 31 * 86400 * 1000;
    const gone = await getApprove(tok4, env4);
    clockMs -= 31 * 86400 * 1000;
    t('after the record expires (31 days; the 7-day token is also expired) the link is "not valid or has expired" (404)', gone.status === 404);
    const tokLongLived = await TOKA.signApprove({ id: appKeys(env4)[0].slice(4), now: nowS() + 25 * 86400 }, APPROVE_SECRET);
    clockMs += 31 * 86400 * 1000;
    const gone2 = await getApprove(tokLongLived, env4);
    clockMs -= 31 * 86400 * 1000;
    t('a still-valid token whose record TTL has run out -> 404 (the record, not the token, is gone)', gone2.status === 404);
  });

  // ============================================================== 7. the real notes-page flow with Email 2's link
  section('7. Email 2 -> the REAL gate and /api/zp-password: the applicant creates the account and gets in');
  await guard(async () => {
    const env = mkEnv();
    const a = await applyPost(GOOD, env);
    const token = tokenOfUrl(approveUrlOf(a.calls[1].body.text));
    resetCalls();
    const ok = await postApprove(token, env);
    const html = ok.newCalls[0].body.html;
    const href = [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&')).find((h) => h.includes('/zp-member/notes/'));
    const u = new URL(href);
    const page = async (pathAndQuery, cookie) => {
      let nextCalled = 0;
      const request = new Request(TEST_ORIGIN + pathAndQuery, { headers: cookie ? { cookie } : {} });
      const res = await GATE.onRequest({ request, env, params: {}, data: {}, waitUntil() { }, next: async () => { nextCalled++; return new Response('NOTES-PAGE', { status: 200 }); } });
      return { status: res.status, h: res.headers, text: await res.text(), nextCalled };
    };
    const jar = (h, name) => { for (const c of h.getSetCookie ? h.getSetCookie() : []) if (c.startsWith(name + '=')) return c.split(';')[0]; return ''; };
    const r1 = await page(u.pathname + u.search);
    const acc = jar(r1.h, 'zp_accepted');
    t('GET /zp-member/notes/?t=<Email 2 link> sets the accept cookie and 302s to the clean notes URL', r1.status === 302 && r1.h.get('location') === '/zp-member/notes/' && !!acc, `${r1.status} ${r1.h.get('location')}`);
    t('with the cookie the notes page is served (the gate lets it through)', (await page('/zp-member/notes/', acc)).nextCalled === 1);
    const pw = (method, body, cookie) => {
      const init = { method, headers: { ...(cookie ? { cookie } : {}), 'CF-Connecting-IP': 'ip-' + Math.random() } };
      if (body) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(body); }
      const fn = method === 'GET' ? PWF.onRequestGet : PWF.onRequestPost;
      return fn({ request: new Request(TEST_ORIGIN + '/api/zp-password', init), env, params: {}, data: {}, waitUntil() { } }).then(async (r) => ({ status: r.status, text: await r.text(), h: r.headers }));
    };
    const st = await pw('GET', null, acc);
    t('GET /api/zp-password -> {"state":"email"} (the page asks "Enter your email")', st.status === 200 && st.text === '{"state":"email"}', st.text);
    const s1 = await pw('POST', { email: EM }, acc);
    t('POST the applicant email -> step 2 ("Create your password")', s1.status === 200 && s1.text === '{"ok":true,"step":2}', s1.text);
    const PW = 'a long enough funnel password';
    const s2 = await pw('POST', { email: EM, password: PW, confirm: PW }, acc);
    const acct = await STORE.openStore(env).get('acct:alex.doe@example.com');
    t('POST email + password -> 200 and the account is created (PBKDF2 record, approval fields from the invite token)', s2.status === 200 && !!acct && acct.pw && acct.pw.alg === 'pbkdf2-sha256' && acct.pwVersion === 1 && acct.approvedKind === 'invite', `${s2.status} ${s2.text}`);
    t('afterwards the page state is {"state":"none"}: the applicant is in', (await pw('GET', null, acc)).text === '{"state":"none"}');
    const wrong = await pw('POST', { email: 'someone.else@example.com', password: PW, confirm: PW }, acc);
    t('a different email cannot use this invitation (403)', wrong.status === 403);
  });

  // ============================================================== 8. the old 24-hour path is disconnected
  section('8. the old 24-hour invite path is disconnected');
  await guard(async () => {
    const cli = spawnSync(process.execPath, [rel('tools/zp-invite.mjs'), '--emails', 'a@example.com', '--send'], { encoding: 'utf8', env: { ...process.env, RESEND_API_KEY: FAKE_KEY, ZP_TOKEN_SECRET: TOKEN_SECRET }, timeout: 20000 });
    t('tools/zp-invite.mjs --send exits 3 with the one line "retired: approve from the owner email (Email 2)"', cli.status === 3 && cli.stderr.trim() === 'retired: approve from the owner email (Email 2)', `${cli.status} ${JSON.stringify(cli.stderr.trim())}`);
    t('--send made no fetch (no network can have happened: it exits before the send code; stdout has no send table)', !/sent,|failed,/.test(cli.stdout));
    const src = stripCode(rd('tools/zp-invite.mjs'));
    t('the CLI source has the retired line BEFORE any use of the provider key / sendReady / deliverInvites call', src.indexOf('retired: approve from the owner email') > -1 && src.indexOf('retired: approve from the owner email') < src.indexOf('sendReady(process.env)') && src.indexOf('retired: approve from the owner email') < src.indexOf('await deliverInvites'));
    const dry = spawnSync(process.execPath, [rel('tools/zp-invite.mjs'), '--emails', 'a@example.com'], { encoding: 'utf8', timeout: 20000 });
    t('the dry run still works (exit 0, "Dry run: nothing was sent.")', dry.status === 0 && /Dry run: nothing was sent\./.test(dry.stdout));
    // production code: no caller of the 24h send and no read of the 24h template
    const prodFiles = [];
    const walk = (d) => { for (const e of fs.readdirSync(rel(d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.(js|mjs)$/.test(e.name)) prodFiles.push(p); } };
    walk('functions'); walk('shared');
    const callers = prodFiles.filter((f) => /\b(deliverEmail|deliverInvites)\s*\(/.test(stripCode(rd(f)))).filter((f) => f !== 'shared/zp-deliver.js');
    t('functions/ and shared/: the only caller of deliverEmail / deliverInvites is functions/api/zp-invite.js, which stays stub:true (its send branch is unreachable)', callers.join() === 'functions/api/zp-invite.js' && /stub:\s*true/.test(rd('functions/api/zp-invite.js')), callers.join());
    t('no production file in functions/ or shared/ reads emails/zp-24h-access.html (the template is only reached through the stub-dead zp-invite branch via ZP_MAIL.templatePath)', prodFiles.filter((f) => /zp-24h-access\.html/.test(stripTrail(rd(f)))).length === 0 && rd('functions/api/zp-apply.js').indexOf('zp-24h-access') === -1 && rd('functions/api/zp-approve.js').indexOf('zp-24h-access') === -1);
    t('no new production path renders the 24h template: zp-apply.js and zp-approve.js never call deliverEmail / deliverInvites / buildAccessEmail', !/deliverEmail|deliverInvites|buildAccessEmail|buildAccessText/.test(stripCode(rd('functions/api/zp-apply.js') + rd('functions/api/zp-approve.js'))));
    t('functions/api/zp-invite.js is unchanged (still stub:true)', /export const ZP_INVITE_API = Object\.freeze\(\{[^}]*stub:\s*true/.test(rd('functions/api/zp-invite.js')));
  });

  // ============================================================== 9. structure
  section('9. structure: thin wiring, one owner per value, no new window global, the stage ships it');
  await guard(async () => {
    const own = { 'shared/zp-applications.js': ['app:', 'TTL_DAYS = 30'], 'shared/zp-owner.js': ['bpz82bear@gmail.com', 'ZP_OWNER_EMAIL'], 'shared/zp-approve-token.js': ['ZP_APPROVE_SECRET', '7 * 86400'] };
    for (const [f, vals] of Object.entries(own)) {
      for (const v of vals) {
        const hits = ['functions', 'shared', 'emails'].flatMap((d) => { const out = []; const w = (x) => { for (const e of fs.readdirSync(rel(x), { withFileTypes: true })) { const p = x + '/' + e.name; if (e.isDirectory()) w(p); else if (/\.(js|mjs)$/.test(e.name)) out.push(p); } }; w(d); return out; }).filter((p) => stripCode(rd(p)).includes(v));
        // the owner address is also the pre-existing mail TEST list entry in shared/zp-mail.js (named in the zp-owner.js comment; zp-owner does not import that list)
        const okHits = v === 'bpz82bear@gmail.com' ? hits.length === 2 && hits.includes(f) && hits.includes('shared/zp-mail.js') : hits.length === 1 && hits[0] === f;
        t(`the value ${JSON.stringify(v)} is typed in ONE file (${f})${v === 'bpz82bear@gmail.com' ? ' besides the old mail test list' : ''}`, okHits, hits.join());
      }
    }
    const all = ['shared/zp-applications.js', 'shared/zp-approve-token.js', 'shared/zp-owner.js', 'functions/api/zp-approve.js', 'functions/api/zp-apply.js', 'shared/zp-deliver.js'].map((f) => stripCode(rd(f))).join('\n');
    t('no new window global / document / localStorage in any new or changed server file', !/\bwindow\b|\bdocument\b|localStorage|globalThis\.__|window\.__/.test(all));
    t('no secret VALUE is written in any new file (no re_ key, no whsec_, no 40+ char literal)', !/re_[A-Za-z0-9]{16,}|whsec_|sk_(test|live)_|['"][A-Za-z0-9_-]{40,}['"]/.test(all));
    t('the token is never logged: no console call in zp-approve.js with a token / url; zp-apply logs only the fixed count line', !/console\.[a-z]+\([^)]*(token|url|t=)/i.test(rd('functions/api/zp-approve.js') + rd('functions/api/zp-apply.js')));
    t('zp-approve.js is thin wiring (< 110 lines) and never imports crypto itself', rd('functions/api/zp-approve.js').split('\n').length < 110 && !/crypto\.subtle|hmac/i.test(stripCode(rd('functions/api/zp-approve.js'))));
    t('the approve token reuses shared/zp-crypto.js (b64url, hmacSha256, timingSafeEqual): no second HMAC implementation', /from '\.\/zp-crypto\.js'/.test(rd('shared/zp-approve-token.js')) && !/crypto\.subtle/.test(stripCode(rd('shared/zp-approve-token.js'))));
    t('TEMPLATE_PATH is exported next to SUBJECT in emails/zp-approved.render.mjs and equals /emails/zp-approved', R2.TEMPLATE_PATH === '/emails/zp-approved' && /SUBJECT[\s\S]{0,300}TEMPLATE_PATH/.test(rd('emails/zp-approved.render.mjs')));
    const sh = rd('tools/stage-zp-chat-preview.sh');
    t('the stage copies functions/ (so zp-approve.js), shared/ and emails/ wholesale and serves every tracked file under site/ (so site/emails/zp-approved.html)', /find "\$REPO\/functions" -type f/.test(sh) && /cp -R "\$REPO\/shared"/.test(sh) && /cp -R "\$REPO\/emails"/.test(sh) && /git ls-files -z --cached --others --exclude-standard/.test(sh) && !/zp-approved/.test(sh.replace(/#.*$/gm, '')));
    const ver = rd('tools/stage-zp-chat-verify.mjs');
    t('the stage verifier asserts site/emails/zp-approved.html, functions/api/zp-approve.js and the three new shared modules', ['site/emails/zp-approved.html', 'functions/api/zp-approve.js', 'shared/zp-applications.js', 'shared/zp-approve-token.js', 'shared/zp-owner.js'].every((f) => ver.includes("'" + f + "'")));
    t('the Email 2 template file is tracked and not git-ignored', fs.existsSync(rel('emails/zp-approved.html')) && !/zp-approved/.test(rd('.gitignore')));
    t('the zp host route table already serves /api/zp-* (so /api/zp-approve is not redirected away)', /'\/api\/zp-'/.test(rd('shared/zp-routes.js')));
  });
}

Date.now = realNow;
console.log(`\n${count - fails}/${count} rows passed`);
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
