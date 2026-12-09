#!/usr/bin/env node
// proof-zp-sending (t717u, Blake t717u: "make real sending work for the apply form and the admin invite-by-email"). Node only.
// NO real network: every provider call goes to a fake fetch that counts calls. Sending-on cases run in temp copies of the tree
// (test mode / sending off / no fromLive are produced there, never in the repo; the shipped tree is sending ON and LIVE, t640u). Exit 0 = PASS, 1 = FAIL.
// Usage: node checks/proof-zp-sending.mjs [root]   (root defaults to the repo this file sits in)
// Fail-before: run it on `git archive da3a6d1` (the send modules do not exist there) -> exit 1.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(HERE, '..'));
const rel = (p) => path.join(root, p);
const rd = (p) => { try { return fs.readFileSync(rel(p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(rel(p));
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
const visible = (html) => html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<head[\s\S]*?<\/head>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
const countOf = (s, needle) => s.split(needle).length - 1;

let fails = 0, count = 0;
const t = (name, ok, extra = '') => {
  count++;
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' -- ' + extra : ''}`);
};
const section = (s) => console.log(`\n== ${s}`);

// ---- fixtures: built at run time, never written as literals (fake values only)
const FAKE_KEY = 're_' + Array.from({ length: 24 }, (_, i) => 'abcdefghijklmnopqrstuvwxyz0123456789'[(i * 7) % 36]).join('');
const FAKE_SECRET = 'proofsecret-' + '0123456789abcdefghijklmnopqrstuv';   // 44 characters, fake
const FAKE_ADMIN = 'proof-admin-token-' + 'q'.repeat(8) + '9';
const OTHER_SECRET = FAKE_SECRET.split('').reverse().join('');
const TEST_ADDR = ['bpz82bear', 'gmail.com'].join('@');   // the one test recipient, spelled in parts so the repo holds it once (in ZP_MAIL)
const NOW = 1800000000;
const T = 'TEST MODE: would have gone to ';
const APPLY_BODY = {
  name: 'Alex Doe',
  email: 'alex@example.com',
  phone: '+1 555 010 0123',
  paragraph: 'I write songs late at night and I want to read how these notes take a melody apart before they put it back together.',
};

// ---- temp trees: a copy of the code folders with exact, unique text edits (test mode, sending off, fromLive null, stub off, and so on)
const TEMPS = [];
function makeTree(label, edits = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-send-' + label + '-'));
  TEMPS.push(dir);
  for (const d of ['shared', 'emails', 'functions', 'tools']) fs.cpSync(rel(d), path.join(dir, d), { recursive: true });
  for (const [file, pairs] of Object.entries(edits)) {
    let s = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const [a, b] of pairs) {
      if (countOf(s, a) !== 1) throw new Error(`edit anchor not unique in ${file}: ${a}`);
      s = s.replace(a, b);
    }
    fs.writeFileSync(path.join(dir, file), s);
  }
  return dir;
}
// t640u: the SHIPPED state is sending true, live true, fromLive set (owner: shared/zp-mail.js). The exact fromLive string is pinned here
// as an assertion against the owner; the owner is never edited to a second value.
const FROM_LIVE = 'Zuniga Philosophy <notes@updates.blakezuniga.com>';
// test mode = the shipped tree with live turned off (sending already on): sandbox sender, every message to testRecipients[0]
const TEST_MODE = { 'shared/zp-mail.js': [['live: true,', 'live: false,']] };
// sending off = the shipped tree with the one switch turned off
const SEND_OFF = { 'shared/zp-mail.js': [['sending: true,', 'sending: false,']] };
const SEND_AND_INVITE_ON = { ...TEST_MODE, 'functions/api/zp-invite.js': [['  stub: true,', '  stub: false,']] };
const imp = async (dir, file) => import(pathToFileURL(path.join(dir, file)).href);
const templateText = () => rd('emails/zp-24h-access.html');

// ---- the fake provider and the fake env
let calls = [];
let responder = () => new Response(JSON.stringify({ id: 'fake_msg_1' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
const realFetch = globalThis.fetch;
function spyFetch() {
  calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return responder(calls.length, url, init); };
}
const restoreFetch = () => { globalThis.fetch = realFetch; };
const bodyOf = (c) => JSON.parse(c.init.body);
const env = (over = {}) => ({
  RESEND_API_KEY: FAKE_KEY,
  ZP_TOKEN_SECRET: FAKE_SECRET,
  ZP_ADMIN_TOKEN: FAKE_ADMIN,
  // t895u retarget (Dec 6 funnel): apply stores the application FIRST in a durable ZP_MEMBERS KV (no store = 503 by design), so the fake env binds a durable fake KV (a fresh Map per env()).
  ZP_MEMBERS: (() => { const m = new Map(); return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); } }; })(),
  // pt836u retarget C1 (Blake OK 11:14 AM ET Dec 5 2026; was: fetch: async () => new Response(templateText(), ...) for ANY path): the same fake binding,
  // now path-aware: it serves the template that was asked for (clean URL /emails/<name> -> emails/<name>.html), so Email 1 (apply) and the 24-hour email (invite) each get their own.
  ASSETS: { fetch: async (u) => new Response(rd('emails/' + new URL(String(u)).pathname.split('/').pop() + '.html'), { status: 200 }) },
  ...over,
});
// a value that throws on ANY access: the sending-off paths must not touch env at all
const silentEnv = () => new Proxy({}, { get(_, k) { throw new Error('env read ' + String(k)); }, has() { throw new Error('env has'); }, ownKeys() { throw new Error('env keys'); } });
const req = (path_, body, headers = {}, method = 'POST') => new Request('https://site.example' + path_, {
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: method === 'GET' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
});
const bearer = { Authorization: 'Bearer ' + FAKE_ADMIN };
const tokenFromHtml = (html) => (/\?t=([A-Za-z0-9_.-]+)/.exec(html) || [])[1] || '';

// ---- run everything; a crash inside a section is a failed check, not an exit with no report
async function main() {
  // =============================================================== 0. files
  section('0. files');
  for (const f of ['shared/zp-mail.js', 'shared/zp-access-token.js', 'shared/zp-deliver.js', 'functions/api/zp-access.js', 'tools/zp-invite.mjs', 'emails/zp-24h-access.html']) {
    t(`file ${f} exists`, exists(f));
  }

  // =============================================================== 1. shipped config (the defaults)
  section('1. shipped config: sending on, live, fromLive on updates.blakezuniga.com, one test recipient');
  let MAIL = null, ACCESS = null, DELIVER = null, RENDER = null, OFFER = null;
  try {
    MAIL = await imp(root, 'shared/zp-mail.js');
    ACCESS = await imp(root, 'shared/zp-access-token.js');
    DELIVER = await imp(root, 'shared/zp-deliver.js');
    RENDER = await imp(root, 'emails/zp-24h-access.render.mjs');
    OFFER = await imp(root, 'shared/zp-access-offer.js');
  } catch (e) {
    console.log('module import failed: ' + (e && e.message));
  }
  const Z = MAIL && MAIL.ZP_MAIL;
  t('shared/zp-mail.js imports in Node (pure)', !!Z);
  t('the shipped switch: ZP_MAIL.sending is true and live is true', !!Z && Z.sending === true && Z.live === true);
  t('ZP_MAIL is frozen and the test recipient list is exactly the one test address', !!Z && Object.isFrozen(Z) && Object.isFrozen(Z.testRecipients) && JSON.stringify(Z.testRecipients) === JSON.stringify([TEST_ADDR]));
  t("fromLive is exactly 'Zuniga Philosophy <notes@updates.blakezuniga.com>' (the verified updates subdomain; the bare blakezuniga.com is NOT the sender domain)", !!Z && Z.fromLive === FROM_LIVE);
  t("the sandbox sender is onboarding@resend.dev with the display name 'ZP'", !!Z && Z.fromSandbox === 'ZP <onboarding@resend.dev>');
  t("the provider URL is https://api.resend.com/emails and the provider is 'resend'", !!Z && Z.apiUrl === 'https://api.resend.com/emails' && Z.provider === 'resend');
  t("env names are RESEND_API_KEY and ZP_TOKEN_SECRET (ZP_MAIL holds them)", !!Z && Z.envKeyName === 'RESEND_API_KEY' && Z.envTokenSecretName === 'ZP_TOKEN_SECRET');
  t('the token TTL is the offer trial (ZP_OFFER.trialHours * 3600 seconds)', !!ACCESS && !!OFFER && ACCESS.ZP_TOKEN.ttlSeconds === OFFER.ZP_OFFER.trialHours * 3600 && OFFER.ZP_OFFER.trialHours === 24);
  t('the invite pause is a number of milliseconds (minGapMs) and the timeout is set', !!Z && Number.isInteger(Z.minGapMs) && Z.minGapMs > 0 && Number.isInteger(Z.timeoutMs) && Z.timeoutMs > 0);
  {
    // the test address is written ONCE in the repo's code (the proof spells it in parts; checks/ is outside the count)
    const hits = [];
    const walk = (d) => {
      let ents = [];
      try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
      for (const e of ents) {
        if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'checks') continue;
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(m?js|cjs|html|css|json|md)$/.test(e.name) && fs.statSync(p).size < 2e6) {
          const s = fs.readFileSync(p, 'utf8');
          const n = countOf(s, TEST_ADDR);
          if (n) hits.push(path.relative(root, p) + ':' + n);
        }
      }
    };
    walk(root);
    // t895u retarget (Blake Dec 6 2026, owner notice): the same address is also typed ONCE, on purpose, as the owner-notice default in shared/zp-owner.js (OWNER.email; its header comment says why it is not read from the mail test list). Exactly these two files, one occurrence each; any third place or a second one fails.
    t('the test address appears exactly once in shared/zp-mail.js (the test-mode guard) and exactly once in shared/zp-owner.js (the owner-notice default), nowhere else', hits.slice().sort().join() === 'shared/zp-mail.js:1,shared/zp-owner.js:1', hits.join(', '));
  }

  // =============================================================== 2. tokens (goal e)
  section('2. access tokens: sign, verify, expiry, shape, no email inside');
  if (ACCESS) {
    const { signAccessToken, verifyAccessToken, tokenLink, idempotencyKeyFor } = ACCESS;
    const tok = await signAccessToken({ email: 'Alex.Doe@Example.com', name: 'ALEX DOE', kind: 'access', now: NOW }, FAKE_SECRET);
    const v0 = await verifyAccessToken(tok, FAKE_SECRET, NOW);
    t('a fresh token verifies with the secret', v0.ok === true, JSON.stringify(v0.ok ? {} : v0));
    t("payload: kind 'access', first name 'Alex' (title-cased), version 1", v0.ok && v0.payload.k === 'access' && v0.payload.n === 'Alex' && v0.payload.v === 1);
    t('exp - iat equals ZP_OFFER.trialHours * 3600 (86400)', v0.ok && v0.payload.exp - v0.payload.iat === 86400);
    const pjson = Buffer.from(tok.split('.')[0], 'base64url').toString('utf8');
    t('the token payload holds NO email (no @, no domain; only a 16-hex hash of it)', !/@|example\.com/.test(pjson) && /"h":"[0-9a-f]{16}"/.test(pjson), pjson.slice(0, 120));
    t('the token itself carries no secret text', !tok.includes(FAKE_SECRET));
    t('valid at now + 24h - 1 s', (await verifyAccessToken(tok, FAKE_SECRET, NOW + 86399)).ok === true);
    const e1 = await verifyAccessToken(tok, FAKE_SECRET, NOW + 86400);
    t('expired at now + 24h', e1.ok === false && e1.reason === 'expired');
    const e2 = await verifyAccessToken(tok, FAKE_SECRET, NOW + 86401);
    t('expired at now + 24h + 1 s', e2.ok === false && e2.reason === 'expired');
    const [pp, ss] = tok.split('.');
    const pl = JSON.parse(Buffer.from(pp, 'base64url').toString('utf8'));
    const forged = Buffer.from(JSON.stringify({ ...pl, k: 'invite' })).toString('base64url');
    t('tampered payload (kind changed, signature kept) fails', (await verifyAccessToken(forged + '.' + ss, FAKE_SECRET, NOW)).reason === 'signature');
    const flipped = ss.slice(0, -1) + (ss.slice(-1) === 'A' ? 'B' : 'A');
    t('tampered signature fails', (await verifyAccessToken(pp + '.' + flipped, FAKE_SECRET, NOW)).reason === 'signature');
    const other = await verifyAccessToken(tok, OTHER_SECRET, NOW);
    t('a different secret fails (signature)', other.ok === false && other.reason === 'signature');
    t('bad shape fails (no dot / one part / wrong signature length / not a string)', (await verifyAccessToken('abc', FAKE_SECRET, NOW)).reason === 'shape' && (await verifyAccessToken('a.b', FAKE_SECRET, NOW)).reason === 'shape' && (await verifyAccessToken(42, FAKE_SECRET, NOW)).reason === 'shape');
    t('a token from the future beyond the 60 s skew is not yet valid; within the skew it is valid', (await verifyAccessToken(await signAccessToken({ email: 'a@example.com', kind: 'access', now: NOW + 120 }, FAKE_SECRET), FAKE_SECRET, NOW)).reason === 'not_yet_valid' && (await verifyAccessToken(await signAccessToken({ email: 'a@example.com', kind: 'access', now: NOW + 30 }, FAKE_SECRET), FAKE_SECRET, NOW)).ok === true);
    // a validly signed payload with the wrong version (signed with the real secret) must fail on the version
    const crypto = globalThis.crypto;
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(FAKE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const vpart = Buffer.from(JSON.stringify({ v: 2, k: 'access', h: '0123456789abcdef', n: '', iat: NOW, exp: NOW + 86400 })).toString('base64url');
    const vsig = Buffer.from(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(vpart))).toString('base64url');
    t('a correctly signed token with version 2 is refused (version)', (await verifyAccessToken(vpart + '.' + vsig, FAKE_SECRET, NOW)).reason === 'version');
    let shortRefused = false;
    try { await signAccessToken({ email: 'a@example.com', kind: 'access', now: NOW }, 'too-short'); } catch (_) { shortRefused = true; }
    t('a secret shorter than 32 characters is refused by sign (throws)', shortRefused);
    t('a secret shorter than 32 characters is refused by verify (reason secret)', (await verifyAccessToken(tok, 'too-short', NOW)).reason === 'secret');
    t('a missing secret is refused (no default)', (await verifyAccessToken(tok, undefined, NOW)).reason === 'secret');
    t('tokenLink builds origin + member landing (notes) path + ?t= (shape-checked; a bad token throws)', tokenLink(tok) === Z.linkOrigin + Z.memberHomePath + '?t=' + tok && (() => { try { tokenLink('a b'); return false; } catch (_) { return true; } })());
    const k1 = await idempotencyKeyFor('access', tok);
    t('idempotency key: zp-<kind>-<32 hex>, the same for the same token', /^zp-access-[0-9a-f]{32}$/.test(k1) && k1 === (await idempotencyKeyFor('access', tok)));
  }

  // =============================================================== 3. sendMail guards (goal c, g)
  section('3. sendMail: the switch, the recipient guard, header injection, live rules');
  if (MAIL) {
    const { sendMail } = MAIL;
    const msg = (over = {}) => ({ to: [TEST_ADDR], subject: '[TEST for x@example.com] hello', html: '<p>hi</p>', text: 'hi', idempotencyKey: 'zp-test-0123456789', ...over });
    const treeOff = makeTree('off', SEND_OFF);
    const MOff = await imp(treeOff, 'shared/zp-mail.js');
    spyFetch();
    const off = await MOff.sendMail(msg(), { RESEND_API_KEY: FAKE_KEY });
    t('sending false (temp tree): sendMail refuses, zero fetch calls', off.ok === false && off.error === 'not_sending' && calls.length === 0, off.error);
    restoreFetch();

    const tree = makeTree('guard', TEST_MODE);
    const M = await imp(tree, 'shared/zp-mail.js');
    spyFetch();
    const r1 = await M.sendMail(msg({ to: ['someone@else.com'] }), { RESEND_API_KEY: FAKE_KEY });
    t('sending on, live off (test mode, temp tree): a non-test recipient is refused by sendMail itself (no fetch)', r1.ok === false && r1.error === 'recipient_not_allowed' && calls.length === 0, r1.error);
    const r2 = await M.sendMail(msg({ to: [TEST_ADDR, 'two@example.com'] }), { RESEND_API_KEY: FAKE_KEY });
    t('two recipients are refused (no fetch)', r2.ok === false && r2.error === 'recipients' && calls.length === 0);
    const r3 = await M.sendMail(msg({ to: [TEST_ADDR + '\r\nBcc: spy@example.com'] }), { RESEND_API_KEY: FAKE_KEY });
    t('CRLF injection in the recipient is refused (no fetch)', r3.ok === false && r3.error === 'header' && calls.length === 0, r3.error);
    const r4 = await M.sendMail(msg({ subject: 'hi\r\nBcc: spy@example.com' }), { RESEND_API_KEY: FAKE_KEY });
    t('CRLF injection in the subject is refused (no fetch)', r4.ok === false && r4.error === 'subject' && calls.length === 0, r4.error);
    const r5 = await M.sendMail(msg({ to: ['alex@gmail.con'] }), { RESEND_API_KEY: FAKE_KEY });
    t('a known typo address is refused by the server-side checkEmail (no fetch)', r5.ok === false && r5.error === 'address' && calls.length === 0, r5.error);
    const r6 = await M.sendMail(msg(), {});
    t('no key in env -> key_missing (no fetch)', r6.ok === false && r6.error === 'key_missing' && calls.length === 0);
    const r7 = await M.sendMail(msg(), { RESEND_API_KEY: 'sk_notaresendkey_0123' });
    t("a key of the wrong shape ('sk_...') -> key_missing (no fetch)", r7.ok === false && r7.error === 'key_missing' && calls.length === 0);
    const r8 = await M.sendMail(msg({ subject: '' }), { RESEND_API_KEY: FAKE_KEY });
    t('an empty subject is refused (no fetch)', r8.ok === false && r8.error === 'subject' && calls.length === 0);
    const ok1 = await M.sendMail(msg(), { RESEND_API_KEY: FAKE_KEY });
    t('the one test address with a valid key -> exactly one fetch to the provider', ok1.ok === true && calls.length === 1 && calls[0].url === 'https://api.resend.com/emails', JSON.stringify(ok1));
    if (calls.length === 1) {
      const c = calls[0];
      t('Authorization is Bearer <the env key> (built at call time)', c.init.headers.Authorization === 'Bearer ' + FAKE_KEY);
      t('Idempotency-Key header is sent', c.init.headers['Idempotency-Key'] === 'zp-test-0123456789');
      t('body: from is the sandbox sender, to is exactly [the test address]', bodyOf(c).from === 'ZP <onboarding@resend.dev>' && JSON.stringify(bodyOf(c).to) === JSON.stringify([TEST_ADDR]));
    }
    restoreFetch();

    // provider errors: each mapped to a generic code, one call each (no retry)
    const TREE_T = makeTree('timeout', { 'shared/zp-mail.js': [['live: true,', 'live: false,'], ['timeoutMs: 8000,', 'timeoutMs: 50,']] });
    const MT = await imp(TREE_T, 'shared/zp-mail.js');
    const errCase = async (label, respond, expect) => {
      spyFetch();
      responder = respond;
      const r = await MT.sendMail(msg(), { RESEND_API_KEY: FAKE_KEY });
      responder = () => new Response(JSON.stringify({ id: 'fake_msg_1' }), { status: 200 });
      restoreFetch();
      t(`provider ${label} -> '${expect}', one call (no retry)`, r.ok === false && r.error === expect && calls.length === 1, `${r.error} calls=${calls.length}`);
      return r;
    };
    const sandboxBody = JSON.stringify({ statusCode: 403, name: 'validation_error', message: 'You can only send testing emails to your own email address (x@example.com).' });
    const rs = await errCase('403 sandbox', () => new Response(sandboxBody, { status: 403 }), 'sandbox_recipient');
    t('the sandbox error result never echoes the provider text', !JSON.stringify(rs).includes('testing emails') && !JSON.stringify(rs).includes('example.com'));
    await errCase('403 other (domain not verified)', () => new Response('{"message":"domain is not verified"}', { status: 403 }), 'domain_unverified');
    await errCase('429', () => new Response('{"message":"rate"}', { status: 429 }), 'rate_limited');
    await errCase('500', () => new Response('boom', { status: 500 }), 'provider_error');
    await errCase('timeout (the request never answers, aborted)', (n, u, i) => new Promise((_, rej) => i.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))), 'timeout');

    // live rules: live with no fromLive is refused; live with fromLive but sending off is refused
    const TREE_LIVE_NO_FROM = makeTree('live-nofrom', { 'shared/zp-mail.js': [["fromLive: 'Zuniga Philosophy <notes@updates.blakezuniga.com>',", 'fromLive: null,']] });
    const ML = await imp(TREE_LIVE_NO_FROM, 'shared/zp-mail.js');
    spyFetch();
    const lv = await ML.sendMail(msg({ to: ['someone@else.com'] }), { RESEND_API_KEY: FAKE_KEY });
    t('live=true with fromLive null is refused (live_not_ready, zero fetch)', lv.ok === false && lv.error === 'live_not_ready' && calls.length === 0, lv.error);
    restoreFetch();
    const TREE_LIVE_FROM_OFF = makeTree('live-from-off', { 'shared/zp-mail.js': [['sending: true,', 'sending: false,']] });
    const MO = await imp(TREE_LIVE_FROM_OFF, 'shared/zp-mail.js');
    spyFetch();
    const lo = await MO.sendMail(msg({ to: ['someone@else.com'] }), { RESEND_API_KEY: FAKE_KEY });
    t('live=true with fromLive set but sending false is refused (not_sending, zero fetch)', lo.ok === false && lo.error === 'not_sending' && calls.length === 0, lo.error);
    restoreFetch();
    // the SHIPPED tree itself: live, fromLive set, sending on
    const MLive = MAIL;
    spyFetch();
    const lr = await MLive.sendMail(msg({ to: ['someone@else.com'] }), { RESEND_API_KEY: FAKE_KEY });
    t('shipped (live=true, fromLive set, sending true): a real recipient is allowed (one fetch, from = fromLive)', lr.ok === true && calls.length === 1 && bodyOf(calls[0]).from === FROM_LIVE && bodyOf(calls[0]).to[0] === 'someone@else.com', lr.error || '');
    restoreFetch();
  }

  // =============================================================== 4. the apply path (goal a, b, c, f)
  section('4. apply POST: sending off (temp copy), shipped (live) and test mode (temp copy)');
  const applyFn = async (dir) => (await imp(dir, 'functions/api/zp-apply.js'));
  const post = async (F, body, envObj, extraHeaders = {}) => {
    const res = await F.onRequestPost({ request: req('/api/zp-apply', body, extraHeaders), env: envObj });
    let json = null; try { json = await res.json(); } catch (_) { json = null; }
    return { status: res.status, json };
  };
  {
    const A0 = await applyFn(makeTree('apply-off', SEND_OFF));
    spyFetch();
    const a = await post(A0, APPLY_BODY, silentEnv());
    t('a: sending off (temp tree): apply POST -> 200 mocked, same text as t715u, zero fetch, env never read', a.status === 200 && a.json && a.json.mocked === true && a.json.ok === true && calls.length === 0, `${a.status}`);
    t("the sending-off answer never says mailed and says the t715u line", a.json && !('mailed' in a.json) && a.json.message === 'Thanks. We got your request and will be in touch.');
    const aTypo = await post(A0, { ...APPLY_BODY, email: 'alex@gmail.con' }, silentEnv());
    t('c: typo alex@gmail.con -> 422 with the suggestion, zero fetch (env not read)', aTypo.status === 422 && aTypo.json.suggestion === 'alex@gmail.com' && calls.length === 0, `${aTypo.status}`);
    restoreFetch();
  }
  {
    // shipped = LIVE: the applicant is the recipient, from = fromLive, no test prefix, no test banner (the fake fetch is the only provider)
    const AS = await applyFn(root);
    spyFetch();
    const sa = await post(AS, APPLY_BODY, env());
    // t895u retarget (Dec 6 funnel): Email 1 to the applicant, then the owner notice: EXACTLY TWO fetches, both to the one provider URL; Email 1 is calls[0] and every row below reads it
    t('shipped (live): apply POST for Alex Doe -> 200 and EXACTLY TWO fetches (Email 1, then the owner notice) to the one provider URL', sa.status === 200 && sa.json.ok === true && calls.length === 2 && calls.every((c) => c.url === 'https://api.resend.com/emails') && JSON.stringify(bodyOf(calls[0]).to) === JSON.stringify(['alex@example.com']) && /^New Zuniga Philosophy application/.test(bodyOf(calls[1]).subject), `${sa.status} calls=${calls.length}`);
    if (calls.length === 2) {
      const sb = bodyOf(calls[0]);
      t('shipped (live): from is fromLive and to is exactly the applicant (never the test address)', sb.from === FROM_LIVE && JSON.stringify(sb.to) === JSON.stringify(['alex@example.com']), sb.from);
      t('shipped (live): no [TEST for ...] subject prefix and no test banner in html or text', !sb.subject.includes('[TEST') && !sb.html.includes('TEST MODE') && !sb.text.includes('TEST MODE'), sb.subject);
    }
    restoreFetch();
    const tree = makeTree('apply', TEST_MODE);
    const A = await applyFn(tree);
    spyFetch();
    const a = await post(A, APPLY_BODY, env());
    t('b: test mode (temp tree): apply POST for Alex Doe -> 200, and EXACTLY TWO fetches (Email 1, then the owner notice; t895u retarget)', a.status === 200 && a.json.ok === true && calls.length === 2 && calls.every((c) => c.url === 'https://api.resend.com/emails' && JSON.stringify(bodyOf(c).to) === JSON.stringify([TEST_ADDR])), `${a.status} calls=${calls.length}`);
    if (calls.length === 2) {
      const c = calls[0];
      const b = bodyOf(c);
      t('b: the one call goes to https://api.resend.com/emails with Authorization Bearer <the fake key>', c.url === 'https://api.resend.com/emails' && c.init.headers.Authorization === 'Bearer ' + FAKE_KEY);
      t('b: body.to is exactly the test address (the applicant is never in To)', JSON.stringify(b.to) === JSON.stringify([TEST_ADDR]) && !JSON.stringify(b.to).includes('alex@example.com'));
      t("b: subject starts '[TEST for alex@example.com] '", b.subject.startsWith('[TEST for alex@example.com] '), b.subject);
      // pt836u retarget C2 (Blake OK 11:14 AM ET Dec 5 2026): the apply path now mails EMAIL 1 ('application received'), not the 24-hour access email.
      // The 7 access-email rows below are replaced one-for-one (same count) by rows proving Email 1's identity. The 24-hour email itself stays proved by
      // section 5 (invite) here and by proof-zp-email2 / proof-zp-apply-addon; the token stays proved on the invite rows and in proof-zp-paytoken.
      // Was: "b: html has 'Hi Alex,' and the test banner names the intended address" / "b: the html has an access link with ?t= (the token)" /
      // "b: the token verifies with the fake secret, kind access, name Alex, exp - iat = 24 h" / "b: the personal snippet is quoted (its first words) but the
      // whole paragraph is not" / "b: the plain-text alternative has the greeting and the same link" / idempotency /^zp-access-/ / response row (+ no tok).
      const E1 = ['Thank you so much for your interest in Zuniga Philosophy.', 'Blake reviews every applicant personally.', 'If he has any questions regarding your submission, you may get a call, text or email. If you need anything while waiting, just reply to this email.'];   // t895u retarget (pt880u): the third paragraph gained the reply line
      t("b: html greets 'Alex,' (Email 1 h1) with the three approved paragraphs in order; subject is exactly '[TEST for alex@example.com] We received your Zuniga Philosophy application' (pt880u subject; in test mode the intended address is named in the subject prefix; Email 1 has no banner)", b.html.includes('>Alex,</h1>') && b.subject.startsWith('[TEST for alex@example.com] ') && b.subject === '[TEST for alex@example.com] We received your Zuniga Philosophy application' && E1.every((p, i) => b.html.includes(p) && (i === 0 || b.html.indexOf(E1[i - 1]) < b.html.indexOf(p))), b.subject);
      t('b: the html has NO access link and no token (Email 1 carries none), and no PLACEHOLDER / left-over {{ / 24-hour wording in html or text', !b.html.includes('?t=') && !/access_url|zp-member/.test(b.html) && !/PLACEHOLDER|\{\{|\b24[- ]?hours?\b/i.test(b.html + b.text));
      t('b: no token anywhere in html or text', !/[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{20,}/.test(b.html + b.text));
      t("b: the applicant's paragraph is not in the html or text", !b.html.includes('I write songs late at night') && !b.text.includes('I write songs late at night'));
      t('b: the plain-text alternative has the greeting and the paragraphs, no tags', b.text.startsWith('Alex,\n\nThank you so much for your interest in Zuniga Philosophy.') && b.text === ['Alex,', ...E1].join('\n\n') && !/<[a-z]/i.test(b.text), JSON.stringify(b.text).slice(0, 160));
      t('b: the idempotency key header is present', typeof c.init.headers['Idempotency-Key'] === 'string' && /^zp-received-[0-9a-f]{16}$/.test(c.init.headers['Idempotency-Key']));
      t('b: the response has no mailed field, no token and no link', a.json && !('mailed' in a.json) && !JSON.stringify(a.json).includes('?t='));
    }
    restoreFetch();

    // c: the same typo rule on the send path
    spyFetch();
    const c1 = await post(A, { ...APPLY_BODY, email: 'alex@gmail.con' }, env());
    t('c: sending on, typo alex@gmail.con -> 422, zero fetch', c1.status === 422 && calls.length === 0);
    restoreFetch();

    // f: provider errors on the apply path: fail closed, 503 try again
    responder = () => new Response(sandboxBody, { status: 403 });
    spyFetch();
    const f1 = await post(A, APPLY_BODY, env());
    responder = () => new Response(JSON.stringify({ id: 'fake_msg_1' }), { status: 200 });
    t("f: the sandbox 403 on apply -> 503 {ok:false, error:'try again'}, one call", f1.status === 503 && f1.json.ok === false && f1.json.error === 'try again' && calls.length === 1, `${f1.status} calls=${calls.length}`);
    restoreFetch();

    // missing template (ASSETS unavailable) -> fail closed with no call
    spyFetch();
    const f2 = await post(A, APPLY_BODY, env({ ASSETS: undefined }));
    t('the template cannot be loaded -> 503 try again, zero fetch', f2.status === 503 && calls.length === 0, `${f2.status}`);
    restoreFetch();

    // sending on but the key is missing: the t715u answer (the brief's rule), no call, no leak
    spyFetch();
    const f3 = await post(A, APPLY_BODY, env({ RESEND_API_KEY: undefined }));
    t('sending on but no key in env -> 503 try again, zero fetch', f3.status === 503 && f3.json.ok === false && f3.json.error === 'try again' && calls.length === 0, `${f3.status}`);
    restoreFetch();
    spyFetch();
    const f4 = await post(A, APPLY_BODY, env({ ZP_TOKEN_SECRET: undefined }));
    t('sending on, key present, ZP_TOKEN_SECRET missing -> 503 try again, zero fetch', f4.status === 503 && f4.json.ok === false && f4.json.error === 'try again' && calls.length === 0, `${f4.status}`);
    restoreFetch();
  }

  // =============================================================== 5. the invite path (goal d)
  section('5. admin invite: dry run, auth, the send (temp copy: stub false, test mode)');
  {
    const I0 = await imp(root, 'functions/api/zp-invite.js');
    const ipost = async (F, body, envObj, headers = bearer) => {
      const res = await F.onRequestPost({ request: req('/api/zp-invite', body, headers), env: envObj });
      const text = await res.text();
      let json = null; try { json = JSON.parse(text); } catch (_) { json = null; }
      return { status: res.status, text, json };
    };
    const list = ['Maya Lopez <maya@example.com>', 'sam@example.org', 'alex@gmail.con', 'sam@example.org'].join('\n');
    spyFetch();
    const d0 = await ipost(I0, { emails: list, dryRun: false }, env());
    t('shipped (stub true) + dryRun false: still the dry run, mocked, zero fetch', d0.status === 200 && d0.json.dryRun === true && d0.json.mocked === true && calls.length === 0, `${d0.status}`);
    const d1 = await ipost(I0, { emails: list }, env());
    t('shipped: no dryRun field -> dry run, zero fetch', d1.status === 200 && d1.json.dryRun === true && calls.length === 0);
    t('shipped: the dry run lists the .con as rejected with its suggestion', (d1.json.results || []).some((r) => r.email === 'alex@gmail.con' && r.status === 'rejected' && r.suggestion === 'alex@gmail.com'));
    const noAuth = await ipost(I0, { emails: list, dryRun: false }, env(), {});
    t('no admin token -> 401, zero fetch', noAuth.status === 401 && calls.length === 0);
    const wrongAuth = await ipost(I0, { emails: list, dryRun: false }, env(), { Authorization: 'Bearer ' + OTHER_SECRET });
    t('wrong admin token -> 401, zero fetch', wrongAuth.status === 401 && calls.length === 0);
    restoreFetch();

    const TREE_I = makeTree('invite', SEND_AND_INVITE_ON);
    const I = await imp(TREE_I, 'functions/api/zp-invite.js');
    spyFetch();
    const sRes = await ipost(I, { emails: list }, env());
    t('stub false, no dryRun:false -> not wired (the t716u answer), zero fetch', sRes.status === 501 && calls.length === 0, `${sRes.status}`);
    const sRes2 = await ipost(I, { emails: list, dryRun: true }, env());
    t('stub false, dryRun true -> not wired, zero fetch', sRes2.status === 501 && calls.length === 0);
    restoreFetch();

    spyFetch();
    const send = await ipost(I, { emails: list, dryRun: false, note: 'See you Thursday.' }, env());
    t('d: dryRun false -> 200 and EXACTLY two fetches (maya, sam); the typo and the duplicate are not sent', send.status === 200 && calls.length === 2, `${send.status} calls=${calls.length}`);
    if (calls.length === 2) {
      const [m, s] = calls.map(bodyOf);
      t('d: both to the test address only', JSON.stringify(m.to) === JSON.stringify([TEST_ADDR]) && JSON.stringify(s.to) === JSON.stringify([TEST_ADDR]));
      t("d: subjects '[TEST for maya@example.com] ' and '[TEST for sam@example.org] '", m.subject.startsWith('[TEST for maya@example.com] ') && s.subject.startsWith('[TEST for sam@example.org] '));
      t("d: greetings 'Hi Maya,' (from the list name) and 'Hi there,' (no name)", m.html.includes('Hi Maya,') && s.html.includes('Hi there,') && !s.html.includes('Hi Sam'));
      const vis = visible(m.html) + visible(s.html);
      t("d: the invite variant never says applied or application (visible text)", !/applied|application/i.test(vis), (vis.match(/applied|application/i) || [''])[0]);
      t('d: the invite carries the admin note, labelled', m.html.includes('A note from Blake: See you Thursday.'));
      const tm = tokenFromHtml(m.html), ts = tokenFromHtml(s.html);
      t('d: each invite has its own token (different) and each verifies as kind invite', tm && ts && tm !== ts && (await ACCESS.verifyAccessToken(tm, FAKE_SECRET, Math.floor(Date.now() / 1000))).payload.k === 'invite' && (await ACCESS.verifyAccessToken(ts, FAKE_SECRET, Math.floor(Date.now() / 1000))).ok === true);
      t('d: the idempotency keys are different per invite', calls[0].init.headers['Idempotency-Key'] !== calls[1].init.headers['Idempotency-Key']);
      t("d: both calls carry Authorization Bearer <the fake key>", calls.every((c) => c.init.headers.Authorization === 'Bearer ' + FAKE_KEY));
    }
    const sj = send.json || {};
    t('d: results: maya sent, sam sent, the .con rejected with suggestion, the duplicate absent', (sj.results || []).length === 3 && sj.results[0].status === 'sent' && sj.results[1].status === 'sent' && sj.results[2].status === 'rejected' && sj.results[2].suggestion === 'alex@gmail.com');
    t('d: the response carries no token, no link, no key, no html', !send.text.includes('?t=') && !send.text.includes('?invite=') && !send.text.includes(FAKE_KEY) && !send.text.includes('<html') && !send.text.includes(FAKE_SECRET));
    restoreFetch();

    // missing configuration: no fetch, a generic answer
    spyFetch();
    const nk = await ipost(I, { emails: list, dryRun: false }, env({ RESEND_API_KEY: undefined }));
    t('missing key -> 503 generic, zero fetch', nk.status === 503 && nk.json.ok === false && calls.length === 0, `${nk.status}`);
    const ns = await ipost(I, { emails: list, dryRun: false }, env({ ZP_TOKEN_SECRET: undefined }));
    t('missing token secret -> 503 generic, zero fetch', ns.status === 503 && calls.length === 0, `${ns.status}`);
    restoreFetch();

    // N5: the send cap (Workers Free 50 subrequests): more than ZP_MAIL.maxSendsPerCall valid emails -> 422, nothing sent
    spyFetch();
    const cap = Z.maxSendsPerCall;
    const mk = (n) => Array.from({ length: n }, (_, i) => `u${i}@example.com`).join('\n');
    const over = await ipost(I, { emails: mk(cap + 1), dryRun: false }, env());
    t(`send with ${cap + 1} valid emails (cap ${cap}) -> 422 with a clear message, zero fetch`, over.status === 422 && over.json.ok === false && /too many valid emails/.test(over.json.error || '') && over.json.max === cap && calls.length === 0, `${over.status} calls=${calls.length}`);
    t('the send cap is 40 and below the dry-run list cap (one frozen value in zp-mail.js)', cap === 40 && cap < 50);
    const overDry = await ipost(I0, { emails: mk(cap + 1) }, env());
    t('the dry run still accepts the same list (cap applies to sends only)', overDry.status === 200 && overDry.json.results.length === cap + 1 && calls.length === 0);
    restoreFetch();

    // a rate limit stops the rest of the list (no burst after a 429)
    responder = (n) => (n === 1 ? new Response('{"message":"rate"}', { status: 429 }) : new Response(JSON.stringify({ id: 'x' }), { status: 200 }));
    spyFetch();
    const rl = await ipost(I, { emails: 'one@example.com\ntwo@example.com\nthree@example.com', dryRun: false }, env());
    responder = () => new Response(JSON.stringify({ id: 'fake_msg_1' }), { status: 200 });
    t('a 429 stops the list: one call, the rest marked failed (rate_limited)', rl.status === 200 && calls.length === 1 && rl.json.results.every((r) => r.status === 'failed' && r.reason === 'rate_limited'), `calls=${calls.length}`);
    restoreFetch();

    // the list names parse: 'Name, email' and the one-line comma form
    const parsed = await imp(TREE_I, 'shared/zp-invite-list.js');
    const pr = parsed.checkInviteList('Sam Reyes, sam@example.org\nJo Park <jo@example.net>\nlee@example.com, kim@example.com');
    t("list: 'Name, email' and 'Name <email>' and a comma pair all parse (names kept, no name = '')", pr.results.length === 4 && pr.results[0].name === 'Sam Reyes' && pr.results[1].name === 'Jo Park' && pr.results[2].name === '' && pr.results[1].email === 'jo@example.net', JSON.stringify(pr.results));
  }

  // =============================================================== 6. the send-on invite endpoint: one tree with the send and one without the secret
  section('6. GET /api/zp-access (verify, fail closed)');
  {
    const A = await imp(root, 'functions/api/zp-access.js');
    const tok = await ACCESS.signAccessToken({ email: 'alex@example.com', name: 'Alex Doe', kind: 'access', now: Math.floor(Date.now() / 1000) }, FAKE_SECRET);
    const g = async (F, q, envObj, method = 'GET') => {
      const res = await F.onRequestGet({ request: new Request('https://site.example/api/zp-access' + q, { method }), env: envObj });
      return { res, text: await res.text() };
    };
    const noSecret = await g(A, '?t=' + tok, { ZP_TOKEN_SECRET: undefined });
    t('no secret -> 503 (fail closed)', noSecret.res.status === 503, `${noSecret.res.status}`);
    const ok = await g(A, '?t=' + tok, { ZP_TOKEN_SECRET: FAKE_SECRET });
    const oj = JSON.parse(ok.text);
    t('valid token -> 200 {ok:true, name, expiresAt}', ok.res.status === 200 && oj.ok === true && oj.name === 'Alex' && typeof oj.expiresAt === 'string', ok.text.slice(0, 120));
    t('the answer never echoes the token or the email', !ok.text.includes(tok) && !ok.text.includes('example.com'));
    t('no-store on the answer', ok.res.headers.get('cache-control') === 'no-store');
    const bad = await g(A, '?t=' + tok.slice(0, -2) + 'AA', { ZP_TOKEN_SECRET: FAKE_SECRET });
    t('a forged token -> 401 with the generic answer', bad.res.status === 401 && JSON.parse(bad.text).error === 'not valid', `${bad.res.status}`);
    const none = await g(A, '', { ZP_TOKEN_SECRET: FAKE_SECRET });
    t('no token -> 401', none.res.status === 401);
    const postRes = await A.onRequest({ request: req('/api/zp-access?t=' + tok, '{}'), env: { ZP_TOKEN_SECRET: FAKE_SECRET } });
    t('POST -> 405 with Allow: GET (through the other-methods handler)', postRes.status === 405 && postRes.headers.get('allow') === 'GET', `${postRes.status}`);
  }

  // =============================================================== 7. the CLI (goal: --send refuses without the switch or the key; sends through the same core)
  section('7. tools/zp-invite.mjs --send');
  {
    const cli = (dir, args, envObj, pre) => spawnSync(process.execPath, [...(pre ? ['--import', pathToFileURL(pre).href] : []), path.join(dir, 'tools/zp-invite.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: envObj });
    const TREE_OFF = makeTree('cli-off', SEND_OFF);
    const shipped = cli(TREE_OFF, ['--emails', 'maya@example.com', '--send'], { PATH: process.env.PATH || '' });
    // t895u retarget (Blake Dec 6 2026, the 24-hour CLI send is retired): --send exits 3 with the one retired line, the same in every mode, and sends nothing
    t('sending off (temp tree): --send exits 3 with the one-line reason (retired: approve from the owner email (Email 2))', shipped.status === 3 && shipped.stderr.trim() === 'retired: approve from the owner email (Email 2)', `${shipped.status} ${shipped.stderr.trim()}`);
    const TREE_C = makeTree('cli', TEST_MODE);
    const nokey = cli(TREE_C, ['--emails', 'maya@example.com', '--send'], { PATH: process.env.PATH || '' });
    t('sending on (test mode), no key or secret -> exit 3 (retired line; t895u retarget, was: missing key), no key value printed', nokey.status === 3 && nokey.stderr.trim() === 'retired: approve from the owner email (Email 2)' && !nokey.stdout.includes(FAKE_KEY), `${nokey.status}`);
    // the send, through a preload that replaces fetch (no network): one call to the provider, to the test address
    const logPath = path.join(TREE_C, 'fetch-log.jsonl');
    const pre = path.join(TREE_C, 'trap-fetch.mjs');
    fs.writeFileSync(pre, [
      "import fs from 'node:fs';",
      'globalThis.fetch = async (url, init) => {',
      '  fs.appendFileSync(' + JSON.stringify(logPath) + ', JSON.stringify({ url: String(url), to: JSON.parse(init.body).to, auth: init.headers.Authorization }) + "\\n");',
      "  return new Response(JSON.stringify({ id: 'fake_cli_1' }), { status: 200 });",
      '};',
    ].join('\n'));
    const sent = cli(TREE_C, ['--emails', 'maya@example.com,sam@example.org', '--send'], { PATH: process.env.PATH || '', RESEND_API_KEY: FAKE_KEY, ZP_TOKEN_SECRET: FAKE_SECRET }, pre);
    const lines = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
    t('test mode + key + secret: the CLI --send is retired: exit 3, the retired line, ZERO provider calls (t895u retarget, was: two invites through the same core)', sent.status === 3 && lines.length === 0 && sent.stderr.trim() === 'retired: approve from the owner email (Email 2)', `exit ${sent.status} calls=${lines.length} ${sent.stderr.slice(0, 120)}`);
    t('the CLI output names no key and no token', !sent.stdout.includes(FAKE_KEY) && !sent.stdout.includes(FAKE_SECRET) && !sent.stdout.includes('?t='));
  }

  // =============================================================== 8. the renderer (banner, subject, text)
  section('8. renderer: test banner, subjects, plain text');
  if (RENDER) {
    const tpl = templateText();
    const plain = RENDER.buildAccessEmail(tpl, 'access', { name: 'Alex Doe', email: 'alex@example.com', paragraph: 'I write songs late at night and I want to read how these notes take a melody apart.' }, { accessUrl: 'https://site.example/zp-member/notes/?t=abc.def' });
    t('no test banner unless opts.testBanner is given (live-shaped output)', !plain.includes('TEST MODE') && !plain.includes('[TEST'));
    const banner = RENDER.buildAccessEmail(tpl, 'access', { name: 'Alex Doe', email: 'alex@example.com', paragraph: 'I write songs late at night and I want to read how these notes take a melody apart.' }, { testBanner: 'alex@example.com', accessUrl: 'https://site.example/zp-member/notes/?t=abc.def' });
    t("the banner reads 'TEST MODE: would have gone to alex@example.com' near the top", banner.includes(T + 'alex@example.com') && banner.indexOf(T) < banner.indexOf('Hi Alex,'));
    t('the banner text is written once (renderer TEST_BANNER)', countOf(rd('emails/zp-24h-access.render.mjs'), "'TEST MODE: would have gone to '") === 1);
    t('the subject lines come from VARIANTS (non-empty, no [TEST prefix in the copy)', RENDER.subjectFor('access').length > 0 && RENDER.subjectFor('invite').length > 0 && !/\[TEST/.test(RENDER.subjectFor('access')));
    const txt = RENDER.buildAccessText('invite', { name: 'Maya Lopez', email: 'maya@example.com' }, { note: 'Hi from me', inviteUrl: 'https://site.example/zp-member/notes/?t=x.y', testBanner: 'maya@example.com' });
    t("plain text: no tags, has the greeting, the note and the link", !/<[a-z]/i.test(txt) && txt.includes('Hi Maya,') && txt.includes('A note from Blake: Hi from me') && txt.includes('?t=x.y') && txt.includes(T + 'maya@example.com'));
    t('no unfilled token in any render', !/\{\{|\}\}/.test(banner) && !/\{\{|\}\}/.test(txt));
    t('the template keeps exactly one test banner block and its token', countOf(tpl, '<!--[block:testbanner]-->') === 1 && countOf(tpl, '{{test_banner}}') === 1);
  }

  // =============================================================== 9. source greps (goal h)
  section('9. source greps: keys, logs, storage, globals, env names, fetch, imports, DNS');
  const codeFiles = [];
  const walk = (d) => {
    let ents = [];
    try { ents = fs.readdirSync(rel(d), { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'checks') continue;
      const r = d ? d + '/' + e.name : e.name;
      if (e.isDirectory()) { walk(r); continue; }
      if (/\.(m?js|cjs|html)$/.test(e.name)) codeFiles.push(r);
    }
  };
  for (const d of ['shared', 'functions', 'tools', 'emails', 'zuniga-philosophy']) walk(d);
  const NEW_MAIL = ['shared/zp-mail.js', 'shared/zp-access-token.js', 'shared/zp-deliver.js', 'functions/api/zp-access.js', 'functions/api/zp-apply.js', 'functions/api/zp-invite.js', 'tools/zp-invite.mjs', 'emails/zp-24h-access.render.mjs'];
  const codeOf = (f) => strip(rd(f));
  // COMBINED MC (old bound: every file of shared / functions / tools / emails / zuniga-philosophy), t769u TIGHTENED (Blake: never loosen):
  // three Stripe pay-branch files NAME the key prefixes (sk_test_ / rk_test_ / whsec_) to refuse live keys and to describe the webhook
  // secret; none holds a key value. They are no longer named out and get NO weaker regex: ONLY an allowed prefix mention (the prefix followed
  // by a non-alphanumeric character, i.e. used as a name) is stripped from those three files, and the ORIGINAL regex runs on the rest; every
  // other file is scanned unchanged. A prefix followed by value characters (sk_test_AbC123.., whsec_AbC123..) is not stripped and fails.
  const PAY_PREFIX_FILES = new Set(['shared/zp-pay-config.js', 'shared/zp-pay-provider-stripe.js', 'tools/zp-stripe-e2e.mjs']);
  const KEY_SHAPED = /re_[A-Za-z0-9]{16,}|\bsk_[A-Za-z0-9]{8,}|whsec_|\b[sr]k_(?:test|live)_[A-Za-z0-9]/;
  const keyScanText = (f) => (PAY_PREFIX_FILES.has(f) ? rd(f).replace(/\b(?:sk_test_|rk_test_|whsec_)(?![A-Za-z0-9])/g, '') : rd(f));
  t('no key-looking literal in code (re_ + 16 or more, sk_, whsec_)', codeFiles.every((f) => !KEY_SHAPED.test(keyScanText(f))), codeFiles.filter((f) => KEY_SHAPED.test(keyScanText(f))).join(', '));
  t("no literal bearer token ('Bearer ' + a literal) in code", codeFiles.every((f) => !/Bearer [A-Za-z0-9_-]{8,}/.test(rd(f))));
  // the CLI (tools/) prints its own table by design; the server-side files never log
  const SERVER = NEW_MAIL.filter((f) => !f.startsWith('tools/'));
  // t895u retarget (Blake Dec 6 2026, proof-zp-approve-funnel row "the failure is logged as a count line only"): the ONE console call allowed is the owner-notice failure count line in functions/api/zp-apply.js, matched EXACTLY (no address, token, link, subject or body); every other server file has none, and any second call or other text fails.
  const ONE_LINE = "console.warn('zp-apply: owner notice not sent (1)')";
  const consoleCalls = (f) => codeOf(f).match(/console\.[a-z]+\([^;\n]*\)(?=;)/g) || [];
  const consoleBad = SERVER.filter((f) => (f === 'functions/api/zp-apply.js' ? consoleCalls(f).join('|') !== ONE_LINE || (codeOf(f).match(/console\./g) || []).length !== 1 : /console\./.test(codeOf(f))));
  t('no console in the server send modules, the functions or the renderer (no recipient, subject or body logged), except the ONE exact owner-notice count line in functions/api/zp-apply.js', consoleBad.length === 0 && SERVER.includes('functions/api/zp-apply.js'), consoleBad.join(', '));
  t('no localStorage, no sessionStorage, no window.__ in the new files', NEW_MAIL.every((f) => !/localStorage|sessionStorage|window\.__/.test(rd(f))));
  t('env names: RESEND_API_KEY and ZP_TOKEN_SECRET appear in code only in shared/zp-mail.js', ['RESEND_API_KEY', 'ZP_TOKEN_SECRET'].every((n) => codeFiles.filter((f) => countOf(codeOf(f), n) > 0).join(',') === 'shared/zp-mail.js'), codeFiles.filter((f) => /RESEND_API_KEY|ZP_TOKEN_SECRET/.test(codeOf(f))).join(', '));
  t('env name ZP_ADMIN_TOKEN appears in code only in functions/api/zp-invite.js', codeFiles.filter((f) => codeOf(f).includes('ZP_ADMIN_TOKEN')).join(',') === 'functions/api/zp-invite.js');
  // server side only: the browser form (shared/zp-apply-form.js) posts to its own /api/zp-apply, which is not mail
  const serverFiles = codeFiles.filter((f) => f.startsWith('functions/') || f.startsWith('tools/') || /^emails\/[^/]+\.mjs$/.test(f) || /^shared\/zp-(mail|deliver|access-token|invite-list|apply-validate|email-check|email-personalize|access-offer)\.js$/.test(f));
  // COMBINED MC (old bound: shared/zp-mail.js is the only file with a global fetch( on the server): tools/zp-stripe-e2e.mjs (the pay branch's
  // Stripe TEST-mode dev tool, never staged, not a mail call) is the one named addition. Any other file with a global fetch( still fails.
  // t769u TIGHTENED (Blake: never loosen): the named file is now also pinned by the two rows below the fetch row (its fetch( targets only
  // args.base / api.stripe.com; it is never staged), so the exemption is bounded by what the file may call and where it may ship.
  const FETCH_FILES = serverFiles.filter((f) => /(?<![.\w$])fetch\s*\(/.test(codeOf(f)));
  t('a global fetch( call appears on the server only in shared/zp-mail.js (the one provider call) and, named, tools/zp-stripe-e2e.mjs (Stripe test dev tool)', FETCH_FILES.join(',') === 'shared/zp-mail.js,tools/zp-stripe-e2e.mjs' || FETCH_FILES.join(',') === 'tools/zp-stripe-e2e.mjs,shared/zp-mail.js', FETCH_FILES.join(','));
  // t769u: every fetch( in the one named extra file targets only args.base (the --base https://<host> it validates) or api.stripe.com.
  const E2E = 'tools/zp-stripe-e2e.mjs';
  const allCodeFilesAny = (d) => { const out = []; const w = (x) => { let ents = []; try { ents = fs.readdirSync(rel(x), { withFileTypes: true }); } catch (_) { return; } for (const e of ents) { const r = x + '/' + e.name; if (e.isDirectory()) { if (e.name !== 'node_modules' && !e.name.startsWith('.')) w(r); } else out.push(r); } }; w(d); return out; };
  const e2eSrc = codeOf(E2E);
  const e2eFetchArgs = [...e2eSrc.matchAll(/(?<![.\w$])fetch\s*\(\s*([^,)]*)/g)].map((m) => m[1].trim());
  t('tools/zp-stripe-e2e.mjs: every fetch( targets only args.base or https://api.stripe.com/ (no other host), and has at least one', e2eFetchArgs.length >= 1 && e2eFetchArgs.every((a) => /^args\.base\s*\+/.test(a) || /^['"`]https:\/\/api\.stripe\.com\//.test(a)), e2eFetchArgs.join(' | '));
  // t769u: the file is never staged. The stage script skips tools/* from site/, copies only functions/, shared/, emails/ (no tools/ copy), and
  // the verifier requires site/tools absent; and no copy of the file sits in functions/, shared/, emails/ or the served roots.
  const stageSh = rd('tools/stage-zp-chat-preview.sh'), stageVerify = rd('tools/stage-zp-chat-verify.mjs');
  const stageCase = stageSh.split('\n').find((l) => /\.git\|\.git\/\*/.test(l) && /continue/.test(l)) || '';
  t('stage script: the site/ copy skips tools/* (and functions/*); functions come only from functions/, plus shared/ and emails/; nothing copies tools/', /\|tools\/\*\|/.test(stageCase) && /\|functions\/\*\|/.test(stageCase) && /find "\$REPO\/functions" -type f/.test(stageSh) && /cp -R "\$REPO\/shared"/.test(stageSh) && /cp -R "\$REPO\/emails"/.test(stageSh) && !/cp[^\n]*\$REPO\/tools/.test(stageSh), stageCase.trim());
  t("stage verify: requires site/tools (and site/functions) to be absent from the staged tree, so zp-stripe-e2e.mjs cannot be served", /'site\/functions', 'site\/tools'/.test(stageVerify) && /not under site\//.test(stageVerify));
  const e2eCopies = [];
  for (const d of ['functions', 'shared', 'emails', 'zuniga-philosophy', 'zp-member', 'zp-chat']) for (const f of allCodeFilesAny(d)) if (/zp-stripe-e2e/.test(f)) e2eCopies.push(f);
  t('tools/zp-stripe-e2e.mjs exists only under tools/ (no copy in functions/, shared/, emails/ or a served page folder, so no staged tree can carry it)', exists(E2E) && e2eCopies.length === 0, e2eCopies.join(', '));
  t("'.fetch(' is used only for the ASSETS binding in shared/zp-deliver.js (same-site template, no outside call)", codeFiles.filter((f) => /\.fetch\s*\(/.test(codeOf(f))).join(',') === 'shared/zp-deliver.js' && countOf(codeOf('shared/zp-deliver.js'), 'binding.fetch(') === 1);
  t('the provider URL appears once in code (api.resend.com, shared/zp-mail.js)', codeFiles.reduce((n, f) => n + countOf(codeOf(f), 'api.resend.com'), 0) === 1);
  t('no DNS or domain API call in code (no DoH, no Cloudflare API, no registrar)', codeFiles.every((f) => !/dns-query|dns\.google|cloudflare-dns|api\.cloudflare\.com|cloudflare\.com\/client|registrar|godaddy|namecheap/i.test(codeOf(f))));
  t('no client file imports or names the send modules (zuniga-philosophy/*, the apply form, the validator, the email check)', ['shared/zp-apply-form.js', 'shared/zp-apply-validate.js', 'shared/zp-email-check.js', 'shared/zp-access-offer.js', 'shared/zp-email-personalize.js', 'zuniga-philosophy/zp-landing.js', 'zuniga-philosophy/index.html'].every((f) => !/zp-mail|zp-access-token|zp-deliver/.test(rd(f))) && codeFiles.filter((f) => f.startsWith('zuniga-philosophy/')).every((f) => !/zp-mail|zp-access-token|zp-deliver/.test(rd(f))));
  t('the send modules are imported only by the functions, the CLI and each other (no emails/ preview page)', !/zp-mail|zp-deliver|zp-access-token/.test(rd('emails/zp-24h-access-preview.html')));
  // no top-level call in the send modules: every column-0 line is an import, an export, a const, a function, or a closing brace
  t('the send modules have no top-level side effects (every column-0 line is a declaration)', ['shared/zp-mail.js', 'shared/zp-access-token.js', 'shared/zp-deliver.js'].every((f) => !/^(?!export |const |import |function |async function |\}|\/\/|\*)[A-Za-z_$].*\(/m.test(codeOf(f))));

  // =============================================================== 10. the earlier proofs still pass on this tree
  section('10. earlier proofs');
  for (const p of ['checks/proof-zp-apply-shell.mjs', 'checks/proof-zp-apply-addon.mjs']) {
    const r = spawnSync(process.execPath, [rel(p), root], { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH || '' } });
    t(`${p} exits 0 on this tree`, r.status === 0, `exit ${r.status}`);
  }
}

try {
  await main();
} catch (e) {
  count++;
  fails++;
  console.log('FAIL proof crashed: ' + (e && e.message ? e.message.split('\n')[0] : 'error'));
} finally {
  restoreFetch();
  for (const d of TEMPS) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) { /* best effort */ } }
}
console.log(`\n${count - fails}/${count} checks passed`);
console.log(`${fails ? 'FAIL' : 'PASS'} proof-zp-sending: ${count - fails}/${count} checks${fails ? ', ' + fails + ' failing' : ''}`);   // t789u (Low, output only): a final verdict line for the runner; no assertion changed
process.exitCode = fails ? 1 : 0;
