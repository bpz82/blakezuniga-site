#!/usr/bin/env node
// proof-zp-apply-shell (t715u, Blake t715u: apply form + typo guard + mocked backend + 24-hour email SHELL, preview only).
// Node only, no browser, no network, no writes outside the temp dirs it makes. Exit 0 = PASS, 1 = FAIL.
// Usage: node checks/proof-zp-apply-shell.mjs [root]   (root defaults to the repo this file sits in)
// Fail-before: run it on `git archive 28f131a` (the modules do not exist there) -> exit 1.
// t727u MEASUREMENT CHANGE (Blake t727u, Dec 3 2026 3:45 AM ET: "only titles are supposed to be mission font - the rest is times new
// roman. It's supposed to be light mode"): the ZP colours moved out of shared/zp-access-offer.js into shared/zp-theme.js (ZP_THEME,
// the one owner of fonts + light colours). Rows that move, each marked "t727u MC": ZP_OFFER keeps only the numbers (and must NOT hold
// a colour); the gold parity row reads ZP_THEME.color.goldFill; the template is LIGHT (no #0b0b0e / #121217 panels: {{paper}} /
// {{paper_raised}} tokens, gold from {{brand_gold}}); the cream row becomes "text colour = ZP_THEME.color.ink, no cream anywhere";
// the pop-out copy also copies shared/zp-theme.js (the form imports it). Every other row unchanged.
// t733u MEASUREMENT CHANGES (Blake t733u, Dec 3 2026 6:51-6:54 AM ET; each row marked "t733u MC"): name is REQUIRED (was optional), paragraphMin 50
// (was 20), the consent line is the new exact wording (phone + email, no STOP) and sits under the gold submit button, the gold button reads
// COPY.submit 'Submit Application' (was the cover button's text), no offer line in the apply form. Section 8 holds the new rows.
// Fail-before (425fad4 snapshot) / pass-after: .t727u-notes/logs (the lead moves them to module-system-notes/build-t640u/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || path.join(HERE, '..'));
const rel = (p) => path.join(root, p);
const rd = (p) => { try { return fs.readFileSync(rel(p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(rel(p));
const imp = async (p) => { try { return await import(pathToFileURL(rel(p)).href); } catch (e) { return { __err: e }; } };
// t640u: the SHIPPED ZP_MAIL is sending ON. The mocked-reply / never-reads-env behaviour of this proof belongs to the sending-OFF branch, so
// it is proved on a temp copy of functions/ shared/ emails/ whose only change is the one switch turned off (anchor must be unique).
const OFF_DIRS = [];
function offRoot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-apply-off-'));
  OFF_DIRS.push(dir);
  for (const d of ['functions', 'shared', 'emails']) fs.cpSync(rel(d), path.join(dir, d), { recursive: true });
  const f = path.join(dir, 'shared/zp-mail.js');
  const s = fs.readFileSync(f, 'utf8');
  if (s.split('sending: true,').length !== 2) throw new Error('sending anchor not unique');
  fs.writeFileSync(f, s.replace('sending: true,', 'sending: false,'));
  return dir;
}
process.on('exit', () => { for (const d of OFF_DIRS) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) { /* best effort */ } } });
const impOff = async (p, dir) => { try { return await import(pathToFileURL(path.join(dir, p)).href); } catch (e) { return { __err: e }; } };

let fails = 0, count = 0;
const t = (name, ok, extra = '') => {
  count++;
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' -- ' + extra : ''}`);
};
const section = (s) => console.log(`\n== ${s}`);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
const countOf = (s, needle) => s.split(needle).length - 1;

const SHARED_NEW = ['shared/zp-access-offer.js', 'shared/zp-email-check.js', 'shared/zp-apply-validate.js', 'shared/zp-apply-form.js'];
const FN = 'functions/api/zp-apply.js';
const EMAIL = 'emails/zp-24h-access.html';
const RENDER = 'emails/zp-24h-access.render.mjs';
const PREVIEW = 'emails/zp-24h-access-preview.html';
const WELCOME = 'zp-member/notes/index.html';   // t787u RE-TARGET: the welcome page is gone; the notes page is the member landing page
const LANDING = 'zuniga-philosophy/zp-landing.js';
const PNGS = ['hero.png', 'photo-1.png', 'photo-2.png', 'photo-3.png'].map((f) => 'assets/email-placeholders/' + f);

// ---------------------------------------------------------------- 0. files exist
section('0. files');
for (const f of [...SHARED_NEW, FN, EMAIL, RENDER, PREVIEW, WELCOME, ...PNGS]) t(`file ${f} exists`, exists(f));
const welcomeBytes = exists(WELCOME) ? fs.statSync(rel(WELCOME)).size : 0;
// t718u MEASUREMENT CHANGE (Blake: the 3D welcome page is the email hero's link target): the welcome page is no longer a stub.
// Was: welcomeBytes < 1.2 KB. Now: < 12 KB (the live scene + poster fallback). Still noindex.
t('notes (member landing) page is noindex and under 12 KB (t787u RE-TARGET of the welcome-page row; same bound)', welcomeBytes > 0 && welcomeBytes < 12 * 1024 && /noindex/.test(rd(WELCOME)), `${welcomeBytes} B`);

// ---------------------------------------------------------------- 1. email typo guard (pure)
section('1. checkEmail (typo / TLD / shape)');
const EC = await imp('shared/zp-email-check.js');
t('zp-email-check.js imports in Node (pure)', !EC.__err && typeof EC.checkEmail === 'function', EC.__err ? String(EC.__err.message) : '');
if (!EC.__err && typeof EC.checkEmail === 'function') {
  const c = EC.checkEmail;
  const typo = (raw, sug) => { const r = c(raw); return r.ok === false && r.reason === 'typo' && r.suggestion === sug; };
  t("'alex@gmail.con' flagged + corrected: ok false, reason typo, suggestion alex@gmail.com", typo('alex@gmail.con', 'alex@gmail.com'), JSON.stringify(c('alex@gmail.con')));
  t("'alex@gmail.cmo' -> alex@gmail.com", typo('alex@gmail.cmo', 'alex@gmail.com'));
  t("'alex@gmial.com' -> alex@gmail.com", typo('alex@gmial.com', 'alex@gmail.com'));
  t("'alex@gmal.com' -> alex@gmail.com", typo('alex@gmal.com', 'alex@gmail.com'));
  t("'alex@yaho.com' -> alex@yahoo.com", typo('alex@yaho.com', 'alex@yahoo.com'));
  t("'alex@hotmial.com' -> alex@hotmail.com", typo('alex@hotmial.com', 'alex@hotmail.com'));
  t("'alex@hotmail.con' -> alex@hotmail.com", typo('alex@hotmail.con', 'alex@hotmail.com'));
  t("'alex@icloud.con' -> alex@icloud.com", typo('alex@icloud.con', 'alex@icloud.com'));
  t("'alex@outlok.com' -> alex@outlook.com", typo('alex@outlok.com', 'alex@outlook.com'));
  t("'alex@gmail.co' -> alex@gmail.com", typo('alex@gmail.co', 'alex@gmail.com'));
  t("'alex@gmail.om' -> alex@gmail.com (the real slip: big mail domains with .om)", typo('alex@gmail.om', 'alex@gmail.com'));
  t("'a@yahoo.om', 'a@hotmail.om', 'a@outlook.om', 'a@icloud.om' are flagged and corrected", typo('a@yahoo.om', 'a@yahoo.com') && typo('a@hotmail.om', 'a@hotmail.com') && typo('a@outlook.om', 'a@outlook.com') && typo('a@icloud.om', 'a@icloud.com'));
  t("'alex@gmail.nte' -> alex@gmail.net", typo('alex@gmail.nte', 'alex@gmail.net'));
  const good = (raw, email) => { const r = c(raw); return r.ok === true && r.reason === null && r.suggestion === null && r.email === email; };
  t("Oman's real ending is NOT a typo: a@gov.om and someone@omantel.net.om are ok as typed", good('a@gov.om', 'a@gov.om') && good('someone@omantel.net.om', 'someone@omantel.net.om'));
  t("'alex@gmail.com' is ok with no suggestion", good('alex@gmail.com', 'alex@gmail.com'));
  t("'a.b+tag@sub.example.co.uk' is ok with no suggestion", good('a.b+tag@sub.example.co.uk', 'a.b+tag@sub.example.co.uk'));
  t('domain lower-cased, local part untouched (Alex.B+X@GMAIL.COM -> Alex.B+X@gmail.com)', good('  Alex.B+X@GMAIL.COM  ', 'Alex.B+X@gmail.com'));
  t('local part untouched in a typo suggestion (Alex.B+X@GMAIL.CON -> Alex.B+X@gmail.com)', typo('Alex.B+X@GMAIL.CON', 'Alex.B+X@gmail.com'));
  const shape = (raw) => { const r = c(raw); return r.ok === false && r.reason === 'shape' && r.suggestion === null; };
  for (const raw of ['alex', 'alex@', '@gmail.com', 'al ex@gmail.com', 'a@b', 'a..b@gmail.com', '.a@gmail.com', 'a@gmail..com', 'a@.com', 'a@gmail.com.', 'a@gmail,com', 'x'.repeat(65) + '@gmail.com', 'a@@gmail.com', 42, '']) {
    t(`shape blocked: ${JSON.stringify(raw).slice(0, 40)}`, shape(raw));
  }
  const tld = (raw) => { const r = c(raw); return r.ok === false && r.reason === 'tld' && r.suggestion === null; };
  t("'x@y.z1' blocked (tld: non-letters)", tld('x@y.z1'), JSON.stringify(c('x@y.z1')));
  t("'x@y.z' blocked (tld shorter than 2)", tld('x@y.z'));
  t("'x@y.123' blocked (numeric tld)", tld('x@y.123'));
  t("'x@host.invalid' blocked (reserved)", tld('x@host.invalid'));
  t("'x@host.localhost' blocked (reserved)", tld('x@host.localhost'));
  t("'x@box.internal' blocked (reserved)", tld('x@box.internal'));
  t("'x@xn--p1ai.xn--p1ai' (punycode) is allowed", c('x@xn--p1ai.xn--p1ai').ok === true);
  const T = EC.EMAIL_TYPOS;
  t('typo tables are frozen and exported once (EMAIL_TYPOS)', !!T && Object.isFrozen(T.domain) && Object.isFrozen(T.tld) && Object.isFrozen(T.reserved));
}

// ---------------------------------------------------------------- 2. offer (one value, one file)
section('2. offer copy and numbers (shared/zp-access-offer.js)');
const OF = await imp('shared/zp-access-offer.js');
const PRX = await imp('shared/zp-access-prices.js');   // t728u: the price owner (not the offer module)
t('zp-access-offer.js imports in Node (pure)', !OF.__err && typeof OF.offerLine === 'function', OF.__err ? String(OF.__err.message) : '');
if (!OF.__err && typeof OF.offerLine === 'function') {
  const EXACT = "Test it out for 24 hours, see if it's useful to you."; // t728u MC: the prices left the applicant's sentence (proof-zp-no-price.mjs)
  t('offerLine() equals the exact offer copy', OF.offerLine() === EXACT, OF.offerLine());
  // t727u MC: brandGold / cream / dark left ZP_OFFER for shared/zp-theme.js; the offer holds only numbers now (no colour may come back)
  const TH0 = await imp('shared/zp-theme.js');
  t('t728u MC: ZP_OFFER frozen with trialHours 24 only (no price field, no colour; the prices live in shared/zp-access-prices.js ZP_PRICE)', Object.isFrozen(OF.ZP_OFFER) && OF.ZP_OFFER.trialHours === 24 && !('lifetimeUsd' in OF.ZP_OFFER) && !('monthlyUsd' in OF.ZP_OFFER) && !('brandGold' in OF.ZP_OFFER) && !('cream' in OF.ZP_OFFER) && !('dark' in OF.ZP_OFFER) && !OF.hexToRgba && !TH0.__err && TH0.themeFor('landing').color.goldFill === '#ffc04d');
  { const PR = await imp('shared/zp-access-prices.js'); t('pricingLine() (zp-access-prices.js, t728u MC) carries the 500 and 100', !PR.__err && PR.pricingLine() === 'Lifetime membership $500 · Monthly $100', PR.__err ? String(PR.__err.message) : PR.pricingLine()); }
  const gt = rd('shared/gold-title.js');
  // COMBINED MC (old bound: GOLD_TITLE.color typed as `color: 0x......` in shared/gold-title.js): the chat branch moved that one value to
  // shared/site-gold.js (SITE_GOLD) and gold-title.js reads it (`color: SITE_GOLD`); the row now follows the import to the value and
  // still equals the theme's goldFill. A typed colour in gold-title.js is still accepted, so nothing is looser.
  const gm = /color:\s*0x([0-9a-fA-F]{6})\b/.exec(gt) || (/\bcolor:\s*SITE_GOLD\b/.test(gt) ? /\bSITE_GOLD\s*=\s*0x([0-9a-fA-F]{6})\b/.exec(rd('shared/site-gold.js')) : null);
  t('t727u MC: the landing (dark) theme goldFill equals GOLD_TITLE.color in shared/gold-title.js (one gold, parity proof)', !!gm && !TH0.__err && '#' + gm[1].toLowerCase() === TH0.themeFor('landing').color.goldFill, gm ? '#' + gm[1] : 'no color');
}
{
  const dirs = ['shared', 'functions', 'emails', 'zuniga-philosophy'];
  const files = [];
  const walkDir = (d) => { let ents = []; try { ents = fs.readdirSync(rel(d), { withFileTypes: true }); } catch (_) { return; } for (const e of ents) { const r = d + '/' + e.name; if (e.isDirectory()) walkDir(r); else if (/\.(m?js|html|css)$/.test(e.name)) files.push(r); } };
  for (const d of dirs) walkDir(d);
  const hits = [];
  for (const f of files) {
    if (f === 'shared/zp-access-offer.js' || f === 'shared/zp-access-prices.js') continue;   // t728u MC: the price numbers live in zp-access-prices.js
    const s = strip(rd(f));
    // t774u-2 MEASUREMENT CHANGE (Blake t774u, Email 2; replaces the looser "may contain lifetime membership once"): the FULL old pattern
    // still runs on emails/zp-approved.html, after removing ONLY Blake's one exact sentence (token form, once). Any extra "lifetime membership",
    // literal price, "24 hours" or "monthly is" elsewhere in the template, or a reworded sentence, still fails. Every other file is unchanged.
    if (f === 'emails/zp-approved.html') {
      const SENT = 'After the {{trial_hours}} hours is up, you can gain full access at {{price_monthly}} a month or {{price_lifetime}} for a lifetime membership.';
      const rest = s.split(SENT).join('');
      t('t774u-2: emails/zp-approved.html holds Blake\'s exact sentence exactly once', s.split(SENT).length === 2, String(s.split(SENT).length - 1));
      if (/\$\s*(500|100)\b|\b24 hours\b|Test it out for|see if it's useful|lifetime membership|monthly is/i.test(rest)) hits.push(f);
      continue;
    }
    // pt880u RETARGET (Blake Dec 8, the hour-20 trial-ending email, same as t774u-2 for Email 2): the FULL old pattern still runs on emails/zp-trial-ending.html after removing ONLY its one exact
    // price sentence (token form, exactly once); a second one, a literal price, "24 hours" or a reworded sentence still fails. emails/zp-trial-ending.render.mjs is scanned with its trailing // comments removed
    // too (its only hit was the comment `// "$100 monthly"` that documents the label shape); a price literal in its CODE still fails.
    if (f === 'emails/zp-trial-ending.html') {
      const SENT = 'To keep your access, you can join at {{price_monthly}} a month or {{price_lifetime}} for a lifetime membership.';
      const rest = s.split(SENT).join('');
      t('pt880u: emails/zp-trial-ending.html holds its one exact price sentence exactly once (tokens only)', s.split(SENT).length === 2, String(s.split(SENT).length - 1));
      if (/\$\s*(500|100)\b|\b24 hours\b|Test it out for|see if it's useful|lifetime membership|monthly is/i.test(rest)) hits.push(f);
      continue;
    }
    if (f === 'emails/zp-trial-ending.render.mjs') {
      if (/\$\s*(500|100)\b|\b24 hours\b|Test it out for|see if it's useful|lifetime membership|monthly is/i.test(s.replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1'))) hits.push(f);
      continue;
    }
    if (/\$\s*(500|100)\b|\b24 hours\b|Test it out for|see if it's useful|lifetime membership|monthly is/i.test(s)) hits.push(f);
  }
  t('no offer sentence / offer numbers in any other shared / function / email / ZP file (t728u: the trial hours live in shared/zp-access-offer.js, the prices only in shared/zp-access-prices.js)', hits.length === 0, hits.join(', '));
}

// ---------------------------------------------------------------- 3. validation (pure)
section('3. validateSubmission (shared/zp-apply-validate.js)');
const VA = await imp('shared/zp-apply-validate.js');
t('zp-apply-validate.js imports in Node (pure)', !VA.__err && typeof VA.validateSubmission === 'function', VA.__err ? String(VA.__err.message) : '');
if (!VA.__err && typeof VA.validateSubmission === 'function') {
  const v = VA.validateSubmission;
  const L = VA.ZP_APPLY_LIMITS;
  const base = { phone: '(555) 123-4567', email: 'alex@gmail.com', name: 'Alex', paragraph: 'I want to read the notes for a week to see if they help my songwriting.' };
  const r = v(base);
  t('valid submission ok, no bot, no errors', r.ok && !r.bot && Object.keys(r.errors).length === 0, JSON.stringify(r.errors));
  t('10-digit US number normalised to +1 E.164, original kept', r.values.phone === '(555) 123-4567' && r.values.phoneE164 === '+15551234567', JSON.stringify(r.values));
  t('a + number keeps its E.164', v({ ...base, phone: '+44 20 7946 0958' }).values.phoneE164 === '+442079460958');
  t('phone with letters rejected', !!v({ ...base, phone: '555-CALL-NOW' }).errors.phone);
  t('phone under 7 digits rejected', !!v({ ...base, phone: '12-34' }).errors.phone);
  t('phone over 15 digits rejected', !!v({ ...base, phone: '+' + '1'.repeat(16) }).errors.phone);
  t('missing phone -> required', v({ ...base, phone: '' }).errors.phone === 'This field is required.');
  t('email typo blocks and gives the suggestion', (() => { const x = v({ ...base, email: 'alex@gmail.con' }); return !x.ok && x.errors.email && x.suggestion && x.suggestion.value === 'alex@gmail.com'; })());
  t('paragraph under the minimum rejected', !!v({ ...base, paragraph: 'too short' }).errors.paragraph);
  t(`paragraph over ${L.paragraphMax} rejected`, !!v({ ...base, paragraph: 'x'.repeat(L.paragraphMax + 1) }).errors.paragraph);
  t(`name over ${L.nameMax} rejected`, !!v({ ...base, name: 'n'.repeat(L.nameMax + 1) }).errors.name);
  t('t733u MC: name is REQUIRED (blank -> required message, not ok; was: optional, blank -> null)', !v({ ...base, name: '' }).ok && v({ ...base, name: '' }).errors.name === 'This field is required.' && !v({ ...base, name: '   ' }).ok && v({ ...base, name: 'Alex' }).values.name === 'Alex');
  t('honeypot filled -> bot, nothing else', (() => { const x = v({ ...base, website: 'http://spam' }); return x.bot === true && x.values === null; })());
  t('control characters stripped from the paragraph', v({ ...base, paragraph: base.paragraph + '\u0007\u0000' }).values.paragraph === base.paragraph);
  t('wrong type (object) for phone -> type error, no crash', v({ ...base, phone: { x: 1 } }).errors.phone === 'Check this field and try again.');
  t('non-object body -> form error', v(null).ok === false && !!v(null).errors.form);
  t('t733u MC (paragraphMin 20 -> 50): limits object frozen and has the numbers the form uses', Object.isFrozen(L) && L.bodyMaxBytes === 8192 && L.phoneMinDigits === 7 && L.phoneMaxDigits === 15 && L.nameMax === 100 && L.paragraphMin === 50 && L.paragraphMax === 2000);
}

// ---------------------------------------------------------------- 4. the Pages Function (mocked backend)
section('4. functions/api/zp-apply.js (sending off, temp copy; stub true = mocked, nothing else)');
const OFF_ROOT = offRoot();
const FNM = await impOff(FN, OFF_ROOT);
t('functions/api/zp-apply.js imports in Node', !FNM.__err && typeof FNM.onRequestPost === 'function' && typeof FNM.onRequest === 'function', FNM.__err ? String(FNM.__err.message) : '');
if (!FNM.__err && typeof FNM.onRequestPost === 'function') {
  const URL_ = 'https://site.example/api/zp-apply';
  const json = (b, extra = {}) => new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: typeof b === 'string' ? b : JSON.stringify(b) });
  const good = { phone: '(555) 123-4567', email: 'alex@gmail.com', name: 'Alex', paragraph: 'I want to read the notes for a week to see if they help my songwriting.' };
  // env is a Proxy that throws on ANY access: the stub must never touch bindings. fetch is spied.
  const envSpy = new Proxy({}, { get() { throw new Error('env read'); }, has() { throw new Error('env read'); }, ownKeys() { throw new Error('env read'); } });
  const realFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (...a) => { fetchCalls++; throw new Error('fetch must not be called'); };
  const call = async (req) => {
    const res = await FNM.onRequestPost({ request: req, env: envSpy });
    let body = null; try { body = await res.clone().json(); } catch (_) { body = null; }
    return { res, body };
  };
  try {
    const ok = await call(json(good));
    t('valid POST -> 200 mocked', ok.res.status === 200 && ok.body && ok.body.ok === true && ok.body.mocked === true, `${ok.res.status} ${JSON.stringify(ok.body)}`);
    t('valid POST makes no fetch() and reads no env', fetchCalls === 0);
    t('response headers: application/json, Cache-Control no-store, no CORS wildcard', ok.res.headers.get('content-type').startsWith('application/json') && ok.res.headers.get('cache-control') === 'no-store' && !ok.res.headers.get('access-control-allow-origin'));
    const typoRes = await call(json({ ...good, email: 'alex@gmail.con' }));
    t('alex@gmail.con -> 422 with suggestion alex@gmail.com (never a success)', typoRes.res.status === 422 && typoRes.body.ok === false && typoRes.body.field === 'email' && typoRes.body.suggestion === 'alex@gmail.com', JSON.stringify(typoRes.body));
    const hp = await call(json({ ...good, website: 'http://bot' }));
    t('honeypot filled -> 200 generic, nothing done (no fetch)', hp.res.status === 200 && hp.body.ok === true && fetchCalls === 0);
    const get = await FNM.onRequest({ request: new Request(URL_, { method: 'GET' }), env: envSpy });
    t('GET -> 405 with Allow: POST', get.status === 405 && get.headers.get('allow') === 'POST');
    const tp = await call(json(JSON.stringify(good), { 'Content-Type': 'text/plain' }));
    t('text/plain -> 415', tp.res.status === 415);
    const big = await call(json({ ...good, paragraph: 'x'.repeat(9000) }));
    t('oversize body (declared) -> 413', big.res.status === 413);
    const streamBig = new ReadableStream({ start(ctl) { ctl.enqueue(new TextEncoder().encode('{"x":"' + 'y'.repeat(9000) + '"}')); ctl.close(); } });
    const sb = await FNM.onRequestPost({ request: new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: streamBig, duplex: 'half' }), env: envSpy });
    t('oversize body (streamed, no length) -> 413', sb.status === 413);
    const bad = await call(json('{not json'));
    t('invalid JSON -> 400', bad.res.status === 400);
    const { phone: _p, ...noPhone } = good;
    const np = await call(json(noPhone));
    t('missing phone -> 422 with errors.phone', np.res.status === 422 && !!np.body.errors.phone && !np.body.errors.email, JSON.stringify(np.body));
    const { paragraph: _q, ...noPara } = good;
    const npa = await call(json(noPara));
    t('missing paragraph -> 422 with errors.paragraph', npa.res.status === 422 && !!npa.body.errors.paragraph);
    const cross = await call(new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify(good) }));
    t('Origin not the same origin -> 403', cross.res.status === 403);
    const same = await call(new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://site.example' }, body: JSON.stringify(good) }));
    t('same Origin -> 200 mocked', same.res.status === 200);
    const echo = await call(json({ ...good, paragraph: 'short' }));
    t('422 never echoes the whole submission back', echo.res.status === 422 && !JSON.stringify(echo.body).includes(good.email) && !JSON.stringify(echo.body).includes(good.phone));
    const boom = await FNM.onRequestPost({});
    const boomText = await boom.text();
    t('thrown error -> 500 generic, no stack', boom.status === 500 && !/stack|TypeError|at /.test(boomText) && JSON.parse(boomText).ok === false, boomText.slice(0, 80));
    t('zero fetch() calls across the whole run', fetchCalls === 0, `fetch calls: ${fetchCalls}`);
  } finally {
    globalThis.fetch = realFetch;
  }
  // stub false (temp copy): 501 fail-closed
  if (!exists(FN) || !exists('shared/zp-email-check.js') || !exists('shared/zp-apply-validate.js')) t('stub false: function and its modules exist', false);
  else {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-apply-proof-'));
  fs.mkdirSync(path.join(tmp, 'functions/api'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'shared'), { recursive: true });
  // t717u: the function imports the whole send path (shared/ and emails/), so the temp copy takes both folders.
  for (const d of ['shared', 'emails']) fs.cpSync(rel(d), path.join(tmp, d), { recursive: true });
  // pt880u: functions/api/zp-apply.js now imports functions/_lib/zp-highlight-alt.js (the Email 1 quote, read from the private library at send time); the temp copy takes that folder too (without it the run crashed with ERR_MODULE_NOT_FOUND)
  fs.cpSync(rel('functions/_lib'), path.join(tmp, 'functions/_lib'), { recursive: true });
  const fnSrc = rd(FN);
  const flipped = fnSrc.replace('export const ZP_APPLY_API = Object.freeze({ stub: true });', 'export const ZP_APPLY_API = Object.freeze({ stub: false });');
  t('stub flag line found exactly once in the function', countOf(fnSrc, 'Object.freeze({ stub: true })') === 1);
  fs.writeFileSync(path.join(tmp, FN), flipped);
  fs.writeFileSync(path.join(tmp, 'shared/zp-mail.js'), fs.readFileSync(path.join(OFF_ROOT, 'shared/zp-mail.js'), 'utf8'));   // t640u: the stub-false 501 is the sending-off branch
  const T = await import(pathToFileURL(path.join(tmp, FN)).href);
  const r501 = await T.onRequestPost({ request: new Request('https://site.example/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(good) }), env: envSpy });
  const b501 = await r501.json();
  t('stub false -> 501 {ok:false, error:"not wired"}', r501.status === 501 && b501.ok === false && b501.error === 'not wired', `${r501.status} ${JSON.stringify(b501)}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- 5. source greps
section('5. source greps (secrets, env, fetch, globals, storage, copy)');
const fnCode = strip(rd(FN));
const shCode = SHARED_NEW.map((f) => strip(rd(f))).join('\n');
const SECRET = /\bsk_(?:live|test)_[A-Za-z0-9]|\bre_[A-Za-z0-9]{8,}|\bAKIA[0-9A-Z]{12,}|\bBearer\s+[A-Za-z0-9._-]{8,}|(?:api[_-]?key|secret|token|password)\s*[:=]\s*['"][^'"]{6,}['"]/i;
for (const f of [FN, ...SHARED_NEW, RENDER, EMAIL, PREVIEW, WELCOME]) t(`no secret-looking string in ${f}`, !SECRET.test(rd(f)));
// t717u MOVED this row: the function now hands env to the send path (shared/zp-deliver.js) when sending is on, so it may name env.
// What stays forbidden: process.env and bracket reads of env. The stub path reads nothing: the 'valid POST makes no fetch() and reads
// no env' row above (env is a Proxy that throws on any access) proves it at run time.
t('function: no process.env and no bracket read of env outside comments', !/process\.env|\[\s*['"]env['"]\s*\]/.test(fnCode));
t('function: no fetch( call outside comments', !/\bfetch\s*\(/.test(fnCode));
// t895u retarget (Blake Dec 6 2026; proof-zp-approve-funnel pins "the failure is logged as a count line only"): the ONE console call allowed is the exact owner-notice count line (no address, token, link, subject or body); any other console call, or any other text in that call, fails.
t('function: no console output of the submission (the one exact owner-notice count line aside)', !/console\.(log|info|warn|error|debug)/.test(fnCode.replace("console.warn('zp-apply: owner notice not sent (1)');", '')) && fnCode.split("console.warn('zp-apply: owner notice not sent (1)');").length === 2);
t('function: no KV / D1 / R2 / Resend / Twilio call', !/\bDB\b|\bKV\b|\bR2\b|resend|twilio|\.prepare\(|\.bind\(|\.sendEmail\(/i.test(fnCode));
t('form: no localStorage / sessionStorage / cookie writes', !/localStorage|sessionStorage|document\.cookie/.test(strip(rd('shared/zp-apply-form.js'))));
t('form: no console output (no values logged)', !/console\./.test(strip(rd('shared/zp-apply-form.js'))));
const NEW_JS = [...SHARED_NEW, RENDER, FN, LANDING];
t('no window.__ global in any new file or the page wiring', NEW_JS.every((f) => !/window\.__/.test(strip(rd(f)))));
t('no window. assignment in the new shared modules (no new globals)', SHARED_NEW.every((f) => !/window\.[A-Za-z_$][\w$]*\s*=/.test(strip(rd(f)))));
const CONSENT = 'By entering your number and email you agree to receive occasional texts and emails from blakezuniga.com. Msg & data rates may apply.';   // t733u MC: Blake's final wording (6:54 AM ET)
const PARA = 'In a paragraph or so, describe why you think this would be useful to you.';
const formSrc = rd('shared/zp-apply-form.js');
t('consent line present exactly once (form copy, EXACT)', countOf(formSrc, CONSENT) === 1, String(countOf(formSrc, CONSENT)));
t('paragraph label present exactly once (form copy, EXACT)', countOf(formSrc, PARA) === 1, String(countOf(formSrc, PARA)));
t('consent line is not re-typed in any other file', [FN, 'shared/zp-apply-validate.js', 'shared/zp-email-check.js', 'shared/zp-access-offer.js', EMAIL, RENDER, LANDING, PREVIEW].every((f) => !/By entering your number/.test(rd(f))));
// pt836u retarget (Blake OK 11:14 AM ET Dec 5 2026; was: countOf(formSrc, "You're in the queue") === 1): same strictness, the new success copy, present exactly once
t('success / failure copy present once each (form)', countOf(formSrc, 'We got your request and will reach out soon.') === 1 && countOf(formSrc, "Couldn't send that right now, please try again.") === 1);
t('t733u MC: the gold submit label is COPY.submit \'Submit Application\' (once); the form never types the cover label \'Apply for Access\' (the title still reads the page button)', countOf(formSrc, "submit: 'Submit Application'") === 1 && /text: COPY\.submit/.test(formSrc) && !/'Apply for Access'/.test(formSrc) && /trigger\.textContent/.test(formSrc));
t('form: honeypot is aria-hidden, tabindex -1, named website', /tabindex:\s*-1/.test(formSrc) && /'aria-hidden':\s*'true'/.test(formSrc) && /HONEYPOT_FIELD/.test(formSrc));
t('form: field order phone, email, name, paragraph', /phone\.wrap,\s*email\.wrap,\s*name\.wrap,\s*paragraph\.wrap/.test(formSrc));
t('form: phone type tel + autocomplete tel + inputmode tel', /type:\s*'tel'/.test(formSrc) && /autocomplete:\s*'tel'/.test(formSrc) && /inputmode:\s*'tel'/.test(formSrc));
t('form: email type email, autocapitalize off, autocorrect off, spellcheck false', /type:\s*'email'/.test(formSrc) && /autocapitalize:\s*'off'/.test(formSrc) && /autocorrect:\s*'off'/.test(formSrc) && /spellcheck:\s*'false'/.test(formSrc));
t('form: inputs 16px+ and targets 44px+ (iOS no-zoom, touch)', /font:16px/.test(formSrc) && /min-height:44px/.test(formSrc) && /min-height:48px/.test(formSrc));
{
  // every visible field (phone, email, name, paragraph) must carry the zpa-input class that applies the 16px font; the honeypot is excluded
  const fieldLines = formSrc.split('\n').filter((l) => /h\(doc, '(input|textarea)'/.test(l) && !/HONEYPOT|zpa-hp/.test(l));
  t('form: every visible input / textarea carries class zpa-input (the 16px font rule applies to all of them)', fieldLines.length === 4 && fieldLines.every((l) => /class:\s*'zpa-input'/.test(l)), `${fieldLines.length} field lines`);
}
t('form: reduced motion gates the animation', /prefers-reduced-motion:\s*no-preference/.test(formSrc));
t('form: no "use what I typed" option anywhere (typo / tld are a hard block)', !/use what i typed/i.test(formSrc));
t('form: ZP_APPLY.enabled flag exists exactly once', countOf(formSrc, 'enabled: true,') === 1);

// ---------------------------------------------------------------- 6. pop-out + page wiring
section('6. pop-out and page wiring');
const landSrc = rd(LANDING);
t('zp-landing.js has exactly one mount line for the apply form', countOf(landSrc, "'../shared/zp-apply-form.js'") === 1 && /A\.mount\(document\)/.test(landSrc) && countOf(landSrc, 'mount(document)') === 1);
t('the mount is caught (a failed import cannot break the page)', /\.catch\(\(e\)\s*=>\s*console\.warn\('\[zp\] apply form unavailable/.test(landSrc));
if (!SHARED_NEW.every(exists)) {
  t('pop-out: the apply form and its shared modules exist (cannot test enabled=false)', false);
} else {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-apply-popout-'));
  fs.mkdirSync(path.join(tmp, 'shared'), { recursive: true });
  for (const f of [...SHARED_NEW, 'shared/zp-theme.js', 'shared/zp-email-personalize.js', 'shared/zp-access-prices.js', 'shared/zp-access-offer.js', 'shared/zp-pay-config.js', 'shared/zp-mail.js', 'shared/zp-origin.js'].filter(exists)) fs.copyFileSync(rel(f), path.join(tmp, f));   // t727u MC: + the theme the form imports (when present); pt836u (Blake OK 11:14 AM ET Dec 5 2026): + the personalization module the form import; pt880u: + the price owner chain the form's price line imports (zp-access-prices -> zp-access-offer, zp-pay-config -> zp-mail -> zp-origin)s
  const flipped = formSrc.replace('  enabled: true,', '  enabled: false,');
  t('enabled flag line found exactly once', countOf(formSrc, '  enabled: true,') === 1);
  fs.writeFileSync(path.join(tmp, 'shared/zp-apply-form.js'), flipped);
  const F = await import(pathToFileURL(path.join(tmp, 'shared/zp-apply-form.js')).href);
  let listeners = 0;
  const btn = { textContent: 'Apply for Access', addEventListener() { listeners++; }, removeEventListener() {} };
  const doc = { querySelector: () => btn };
  const handle = F.mount(doc);
  t('enabled=false: mount() returns null and adds NO listener (button does nothing)', handle === null && listeners === 0, `listeners ${listeners}`);
  fs.rmSync(tmp, { recursive: true, force: true });
}
{
  const F = await imp('shared/zp-apply-form.js');
  if (!F.__err) {
    let listeners = 0; const types = [];
    const btn = { textContent: 'Apply for Access', addEventListener(ty) { listeners++; types.push(ty); }, removeEventListener() {} };
    const handle = F.mount({ querySelector: () => btn });
    t('enabled=true: mount() adds exactly one click listener on the page button', handle !== null && listeners === 1 && types[0] === 'click', `listeners ${listeners}`);
    t('ZP_APPLY frozen; endpoint /api/zp-apply; button selector .zp-apply', Object.isFrozen(F.ZP_APPLY) && F.ZP_APPLY.endpoint === '/api/zp-apply' && F.ZP_APPLY.buttonSelector === '.zp-apply');
    t('mount(document) returns null without the button (no throw)', F.mount({ querySelector: () => null }) === null);
  } else t('zp-apply-form.js imports in Node (mount test)', false, String(F.__err.message));
}

// ---------------------------------------------------------------- 7. email template + renderer
section('7. email template shell (table layout, tokens, safety)');
const TPL = rd(EMAIL);
const RN = await imp(RENDER);
t('render module imports in Node (pure, no fs)', !RN.__err && typeof RN.renderAccessEmail === 'function', RN.__err ? String(RN.__err.message) : '');
t('template: no <script', !/<script/i.test(TPL));
t('template: no <form', !/<form/i.test(TPL));
t('template: no flex / grid / position / float', !/\b(flex|grid|position|float)\b/i.test(TPL));
t('template: no JavaScript event handler attributes', !/\son[a-z]+\s*=/i.test(TPL));
{
  const tables = TPL.match(/<table\b[^>]*>/gi) || [];
  t('template: every <table> is role="presentation"', tables.length >= 7 && tables.every((x) => /role="presentation"/.test(x)), `${tables.length} tables`);
  const imgs = TPL.match(/<img\b[^>]*>/gi) || [];
  // t718u MEASUREMENT CHANGE: the hero's width / height are the {{hero_width}} / {{hero_height}} tokens (zp-hero.js); photos stay numeric
  t('template: every <img> has alt, width, height and display:block (hero + 3 photos)', imgs.length >= 4 && imgs.every((x) => /\salt="[^"]*"/.test(x) && /\swidth="(\d+|\{\{hero_width\}\})"/.test(x) && /\sheight="(\d+|\{\{hero_height\}\})"/.test(x) && /display:\s*block/.test(x)), `${imgs.length} images`);
  t('template: hero image is wrapped in a link to {{welcome_url}}', /<a href="\{\{welcome_url\}\}"[^>]*>\s*<img[^>]*src="\{\{img_hero\}\}"/.test(TPL));
  t('template: the access button links to {{access_url}} and is a bulletproof cell (bgcolor)', /href="\{\{access_url\}\}"/.test(TPL) && /bgcolor="\{\{brand_gold\}\}"/.test(TPL));
  t('template: preheader is hidden (display:none) and uses {{preheader}}', /display:\s*none[^>]*>\{\{preheader\}\}/.test(TPL));
  t('template: view-in-browser link token present', /href="\{\{view_in_browser_url\}\}"/.test(TPL));
  t('template: unsubscribe token present', /href="\{\{unsubscribe_url\}\}"/.test(TPL));
  t('template: no background-image dependence (no background-image in CSS)', !/background-image/i.test(TPL));
  t('template: stacked photo columns are border-box (padding does not overflow a 390px phone)', /\.zp-col\s*\{[^}]*box-sizing:\s*border-box\s*!important/.test(TPL));
  t('t727u MC: template: LIGHT brand (no #0b0b0e / #121217 panels; {{paper}} + {{paper_raised}} backgrounds, gold from {{brand_gold}})', !/#0b0b0e|#121217/i.test(TPL) && /background-color: \{\{paper\}\}/.test(TPL) && /background-color: \{\{paper_raised\}\}/.test(TPL) && /\{\{brand_gold\}\}/.test(TPL));
  t('template: the sections exist (hero, headline, access, two+ photo blocks, pricing, footer)', /HERO:/.test(TPL) && /\{\{headline\}\}/.test(TPL) && /\{\{window_heading\}\}/.test(TPL) && !/start now/.test(TPL) && (TPL.match(/PHOTO BLOCK/g) || []).length >= 2 && /\{\{pricing_line\}\}/.test(TPL) && /Unsubscribe/.test(TPL));
}
if (!RN.__err && typeof RN.renderAccessEmail === 'function') {
  const { renderAccessEmail, SAMPLE, TOKEN_TYPES, tokensIn } = RN;
  const OF2 = OF.__err ? null : OF;
  const used = tokensIn(TPL);
  const required = ['preheader', 'first_name', 'access_url', 'welcome_url', 'view_in_browser_url', 'unsubscribe_url', 'trial_hours', 'pricing_line', 'brand_gold', 'img_hero', 'img_photo1', 'img_photo2', 'img_photo3'];
  t('template contains every required token', required.every((k) => used.includes(k)), required.filter((k) => !used.includes(k)).join(', '));
  t('every token the template uses is in the renderer list (one copy)', used.every((k) => Object.prototype.hasOwnProperty.call(TOKEN_TYPES, k)), used.filter((k) => !TOKEN_TYPES[k]).join(', '));
  const out = renderAccessEmail(TPL, SAMPLE);
  t('SAMPLE render leaves no {{ token', !/\{\{|\}\}/.test(out));
  t('the sample render carries the price line from zp-access-prices.js pricingLine() (prices kept in the email)', out.includes(PRX.pricingLine()), PRX.pricingLine());
  t('the sample render carries the trial hours from the offer (Valid for 24 hours; the heading reads Your 24 hours start now)', !!OF2 && out.includes(`Valid for ${OF2.ZP_OFFER.trialHours} hours`) && out.includes(`Your ${OF2.ZP_OFFER.trialHours} hours start now`));
  // t718u MEASUREMENT CHANGE: the hero is the animated gold GIF (was the hero.png placeholder); the photos are still placeholders
  t('the sample render names the images (hero GIF + 3 photo placeholders)', ['zp-gold-title.gif', 'photo-1.png', 'photo-2.png', 'photo-3.png'].every((n) => out.includes(n)));
  t('the sample render links the hero to the notes (member landing) page', /href="\.\.\/zp-member\/notes\/"[^>]*>\s*<img[^>]*zp-gold-title\.gif/.test(out));
  const refuses = (vals) => { try { renderAccessEmail(TPL, { ...SAMPLE, ...vals }); return false; } catch (_) { return true; } };
  t('rejects javascript: in a URL token', refuses({ access_url: 'javascript:alert(1)' }));
  t('rejects JaVaScRiPt: (case) and leading-space javascript:', refuses({ access_url: 'JaVaScRiPt:alert(1)' }) && refuses({ welcome_url: ' javascript:alert(1)' }));
  t('rejects data: and vbscript: and file:', refuses({ img_hero: 'data:image/png;base64,AAAA' }) && refuses({ view_in_browser_url: 'vbscript:x' }) && refuses({ unsubscribe_url: 'file:///etc/passwd' }));
  t('rejects a quote or < in a URL token', refuses({ access_url: 'https://x.example/"onmouseover=1' }) && refuses({ access_url: 'https://x.example/<b>' }));
  t('rejects a bad brand colour', refuses({ brand_gold: 'gold' }) && refuses({ brand_gold: 'url(x)' }));
  t('escapes HTML in text values (first_name with <script>)', (() => { const o = renderAccessEmail(TPL, { ...SAMPLE, first_name: '<script>alert(1)</script>' }); return !o.includes('<script>alert') && o.includes('&lt;script&gt;alert(1)&lt;/script&gt;'); })());
  t('escapes & in URL attributes (https URL with & becomes &amp;)', (() => { const o = renderAccessEmail(TPL, { ...SAMPLE, access_url: 'https://x.example/?a=1&b=2' }); return o.includes('href="https://x.example/?a=1&amp;b=2"'); })());
  t('fails closed on an unknown token in the template', (() => { try { renderAccessEmail('<p>{{nope}}</p>', SAMPLE); return false; } catch (_) { return true; } })());
  t('fails closed on a missing value', (() => { const v = { ...SAMPLE }; delete v.first_name; try { renderAccessEmail(TPL, v); return false; } catch (_) { return true; } })());
  const renderCode = strip(rd(RENDER));
  t('shell has no secret / key / env / fs / require in the render module (code, not comments)', !SECRET.test(rd(RENDER)) && !/process\.env|node:fs|require\(/.test(renderCode));
}
for (const f of PNGS) {
  const b = exists(f) ? fs.readFileSync(rel(f)) : Buffer.alloc(0);
  const isPng = b.length > 24 && b.slice(1, 4).toString('latin1') === 'PNG';
  const w = isPng ? b.readUInt32BE(16) : 0, h = isPng ? b.readUInt32BE(20) : 0;
  const want = f.endsWith('hero.png') ? [1200, 676] : [1200, 800];
  t(`placeholder ${path.basename(f)} is a PNG ${want[0]}x${want[1]} and under 60 KB`, isPng && w === want[0] && h === want[1] && b.length < 60 * 1024, `${w}x${h} ${b.length} B`);
}
// t729u: a page's generated theme token node (tools/zp-theme-css.mjs = themeCss text) is the theme's own output, not a re-typed copy;
// proof-zp-light section 7 asserts it equals themeCss(). Every other byte of each page is scanned here, unchanged.
const markupOf = (f) => rd(f).replace(/<style id="zp-theme-tokens">[\s\S]*?<\/style>/g, '<style id="zp-theme-tokens"></style>');
t('t727u MC: the brand gold hex (#ffc04d) is not copied into any new file (only shared/zp-theme.js; gold-title.js is the pop-in owner)', /const GOLD = '#ffc04d'/.test(rd('shared/zp-theme.js')) && !/ffc04d/i.test(rd('shared/zp-access-offer.js')) && ['emails/zp-24h-access.html', 'emails/zp-24h-access.render.mjs', 'emails/zp-24h-access-preview.html', WELCOME, FN, ...SHARED_NEW.filter((f) => !f.endsWith('zp-access-offer.js'))].every((f) => !/ffc04d/i.test(markupOf(f))));
const GOLD_RGBA = ['255,192,77', '255, 192, 77'];
const NEW_FILES = ['emails/zp-24h-access.html', 'emails/zp-24h-access.render.mjs', 'emails/zp-24h-access-preview.html', WELCOME, FN, ...SHARED_NEW.filter((f) => !f.endsWith('zp-access-offer.js'))];
t('no re-typed gold rgba (255,192,77 / 255, 192, 77) in any new file (translucent gold lives in the theme mix tokens)', NEW_FILES.every((f) => !GOLD_RGBA.some((g) => markupOf(f).includes(g))) && /themeBlock\('dialog\.zpa-dialog', 'apply'\)/.test(rd('shared/zp-apply-form.js')));
t('t728u MC: the cream form text (#f4f1ea) lives only in the dark token set of shared/zp-theme.js; the form reads var(--zp-form-ink)', [...NEW_FILES, 'shared/zp-access-offer.js'].every((f) => !/f4f[01][0-9a-f]{2}/i.test(rd(f))) && /f4f1ea/i.test(rd('shared/zp-theme.js')) && /var\(--zp-form-ink\)/.test(rd('shared/zp-apply-form.js')));
t('form: the form-level note is cleared by the one-tap fix and when the email field changes (clearInvalidNote)', /useBtn\.onclick = \(\) => \{[^}]*clearInvalidNote\(\)/.test(rd('shared/zp-apply-form.js')) && /addEventListener\('input', clearInvalidNote\)/.test(rd('shared/zp-apply-form.js')));
t('preview page is noindex, scoped module, no window globals, no script outside its own module', /noindex/.test(rd(PREVIEW)) && !/window\.__/.test(rd(PREVIEW)) && /type="module"/.test(rd(PREVIEW)));

// ---------------------------------------------------------------- 8. t733u: required fields, 50-char minimum, small consent under the button, no offer line
section('8. t733u: Blake 6:51-6:54 AM ET');
{
  const VA8 = await imp('shared/zp-apply-validate.js');
  const FM8 = await imp('shared/zp-apply-form.js');
  const base8 = { phone: '(555) 123-4567', email: 'alex@gmail.com', name: 'Alex', paragraph: 'x'.repeat(50) };
  if (VA8.__err) t('t733u: validate module imports', false, String(VA8.__err.message));
  else {
    const v8 = VA8.validateSubmission;
    t('t733u: paragraph of 49 characters fails, 50 passes (client + server share this module)', !v8({ ...base8, paragraph: 'x'.repeat(49) }).ok && v8({ ...base8, paragraph: 'x'.repeat(49) }).errors.paragraph === VA8.VALIDATION_MESSAGES.paragraphMin && v8(base8).ok);
    t('t733u: the paragraphMin message names 50', /\b50\b/.test(VA8.VALIDATION_MESSAGES.paragraphMin) && !/\b20\b/.test(VA8.VALIDATION_MESSAGES.paragraphMin), VA8.VALIDATION_MESSAGES.paragraphMin);
    t('t733u: spaces do not count toward the 50 (49 x + trailing spaces fails)', !v8({ ...base8, paragraph: 'x'.repeat(49) + '      ' }).ok);
  }
  // server: the function answers 422 for blank name and for 49 characters, 200 for 50 (sending off, stub true)
  const FN8 = await impOff(FN, OFF_ROOT);
  if (FN8.__err) t('t733u: function imports', false, String(FN8.__err.message));
  else {
    const post = async (b) => { const r = await FN8.onRequestPost({ request: new Request('https://site.example/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), env: {} }); return { status: r.status, body: await r.json() }; };
    const ok50 = await post(base8), no49 = await post({ ...base8, paragraph: 'x'.repeat(49) }), noName = await post({ ...base8, name: '' }), noNameWs = await post({ ...base8, name: '   ' }), noNameKey = await post((({ name, ...r }) => r)(base8));
    t('t733u: POST with 50 characters -> 200', ok50.status === 200 && ok50.body.ok === true, String(ok50.status));
    t('t733u: POST with 49 characters -> 422 errors.paragraph', no49.status === 422 && !!no49.body.errors.paragraph, String(no49.status));
    t('t733u: POST with a blank / spaces-only / missing name -> 422 errors.name', [noName, noNameWs, noNameKey].every((r) => r.status === 422 && !!r.body.errors.name), [noName, noNameWs, noNameKey].map((r) => r.status).join(','));
    t('t733u: the function has no second minimum or name rule (reads the shared validate module only)', !/paragraphMin|\b50\b|length\s*[<>]/.test(strip(rd(FN))));
  }
  // form copy + structure (source level; the computed sizes are pinned in the browser run of this tight proof set)
  const C8 = FM8.__err ? {} : FM8.APPLY_COPY;
  t('t733u: COPY.consent is the exact final wording (phone AND email, blakezuniga.com), with no STOP sentence', C8.consent === CONSENT && /number and email/.test(C8.consent) && !/STOP/i.test(C8.consent), String(C8.consent));
  t('t733u: the consent is NOT under Phone: it is the last child of the form, after the submit button', /hp, formErr, submit, consent,/.test(formSrc) && !/phoneIn, consent|zpa-phone-consent/.test(formSrc));
  t('t733u: the consent is smaller than the field labels (consent px < label px, both from the form CSS) and not the Mission font', (() => {
    const css = formSrc; const px = (re) => { const m = re.exec(css); return m ? Number(m[1]) : NaN; };
    const consentPx = px(/\.zpa-consent\{[^}]*font-size:(\d+)px/), labelPx = px(/\.zpa-field>label\{[^}]*font-size:(\d+)px/), countPx = px(/\.zpa-count\{[^}]*font-size:(\d+)px/);
    return consentPx === 12 && labelPx >= 15 && consentPx < labelPx && countPx < labelPx && !/zpa-consent\{[^}]*font-title/.test(css);
  })());
  t('t733u: COPY.nameLabel is exactly \'Name\' (not optional); name input is required', C8.nameLabel === 'Name' && /id: 'zpa-name'[^;]*required: true/.test(formSrc));
  // pt880u RETARGET (Blake Dec 8: ONE price line under the consent line, "Approved applicants get 24 hours free first"): the form now imports ZP_OFFER (the trial hours) from zp-access-offer.js, exactly ONE import line and only
  // for that line; still no offer LINE (no offerLine, no .zpa-offer, no "Test it out", no "24 hours" literal) and no trial word in any APPLY_COPY string except priceLine.
  t('t733u / pt880u: no offer line in the apply form (no offerLine import, no .zpa-offer, no "Test it out" / "24 hours" text); zp-access-offer is imported once, for ZP_OFFER.trialHours in COPY.priceLine only; no trial / 24 hours text in any other APPLY_COPY string', !/offerLine|zpa-offer/.test(formSrc) && (strip(formSrc).match(/zp-access-offer/g) || []).length === 1 && /import \{ ZP_OFFER \} from '\.\/zp-access-offer\.js'/.test(formSrc) && (strip(formSrc).match(/ZP_OFFER\./g) || []).join() === 'ZP_OFFER.' && /ZP_OFFER\.trialHours/.test(formSrc.split('\n').find((l) => /^\s*priceLine:/.test(l)) || '') && !/Test it out|24 hours/i.test(formSrc) && Object.entries(C8).every(([k, x]) => k === 'priceLine' || typeof x !== 'string' || !/24 hours|test it out|trial/i.test(x)));
  t('t733u: the paragraph counter reads the minimum from ZP_APPLY_LIMITS (not a hard-coded 50 in the form)', /ZP_APPLY_LIMITS\.paragraphMin/.test(formSrc) && !/(?<![\d.])50(?![\d%])/.test(strip(formSrc)) && C8.count && C8.count(12, 50) === '12 / 50 minimum');   // pt880u (Blake): the counter now ends "minimum"
  t('t733u: the submit button starts disabled and is gated by validateSubmission (the same module as the server)', /text: COPY\.submit, disabled: true/.test(formSrc) && /submit\.disabled = !validateSubmission\(currentBody\(\)\)\.ok/.test(formSrc));
  t('t733u: the cover copy order lives in zp-fit.js COPY_LINES and index.html matches it, in order (no third copy)', await (async () => {
    const Z = await imp('zuniga-philosophy/zp-fit.js'); if (Z.__err) return false;
    const htmlLines = [...rd('zuniga-philosophy/index.html').matchAll(/<p class="zp-copy-line">([^<]*)<\/p>/g)].map((m) => m[1]);
    return JSON.stringify(htmlLines) === JSON.stringify(Z.COPY_LINES) && Z.COPY_LINES[1].startsWith('Philosophy, biographies') && Z.COPY_LINES[2] === '2346 highlights from almost 40 books.' && Z.APPLY_LABEL === 'Apply for Access';
  })());
}

// ---------------------------------------------------------------- summary
console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-apply-shell: ${count - fails}/${count} checks passed`);
process.exit(fails ? 1 : 0);
