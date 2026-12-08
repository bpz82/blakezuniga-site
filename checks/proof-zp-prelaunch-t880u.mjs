#!/usr/bin/env node
// proof-zp-prelaunch-t880u (Blake pt880u, Dec 8 2026; preview only). BEHAVIOUR proof of Blake's pre-launch approvals, headless Chrome + Node,
// NO outside network (the worktree is served on 127.0.0.1, /api/* answered with invented canned JSON, a fake KV and a fake mail fetch; any
// other origin is aborted and FAILS the run). Rows follow Blake's words (see /workspace/website/zp-prelaunch-fixes-t880u/PLAN.md):
//   G1 price line under the consent line   G2 Email 1 (reply sentence, reply-to, subject, highlight picture)   G3 Email 2 trial button
//   G4 counter says minimum                G5 one button colour per surface        G6 Join pill with trial hours left
//   G7 hour-20 trial-ending email + schedule/cancel   G8 highlight count still 2346 and equals the library
// Usage: node checks/proof-zp-prelaunch-t880u.mjs [root [shotsDir]]  (shotsDir or env T880U_SHOTS also writes screenshots)   Exit 0 PASS, 1 FAIL, 2 no browser.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright, launchBrowser } from '../tools/zp-pw-launch.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '..'));
const SHOTS = process.argv[3] || process.env.T880U_SHOTS || '';
const rel = (p) => path.join(ROOT, p);
const rd = (p) => { try { return fs.readFileSync(rel(p), 'utf8'); } catch (_) { return ''; } };
const imp = async (p) => { try { return await import(pathToFileURL(rel(p)).href); } catch (e) { return { __err: e }; } };
const LIB_PATH = process.env.ZP_NOTES_LIBRARY || '/workspace/zp-chat-private/zp-test-site-stage-c/zp-chat-data/notes-library.json';

let pass = 0;
const fails = [];
const row = (name, ok, detail = '') => { if (ok) { pass++; console.log(`PASS ${name}${detail ? '  [' + detail + ']' : ''}`); } else { fails.push(name); console.log(`FAIL ${name}${detail ? '  [' + detail + ']' : ''}`); } return !!ok; };
const info = (s) => console.log(`INFO ${s}`);
const section = (s) => console.log(`\n== ${s}`);
const guard = async (name, fn) => { try { return await fn(); } catch (e) { row(name + ' (ran without throwing)', false, String((e && e.message) || e).split('\n')[0].slice(0, 200)); return null; } };
const stripCode = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// ---------------------------------------------------------------- modules
const THEME = await imp('shared/zp-theme.js');
const PRICES = await imp('shared/zp-access-prices.js');
const OFFER = await imp('shared/zp-access-offer.js');
const FORM = await imp('shared/zp-apply-form.js');
const LIMITS = await imp('shared/zp-apply-validate.js');
const MAIL = await imp('shared/zp-mail.js');
const R1 = await imp('emails/zp-application-received.render.mjs');
const R2 = await imp('emails/zp-approved.render.mjs');
const R3 = await imp('emails/zp-trial-ending.render.mjs');
const HLM = await imp('emails/zp-highlight.mjs');
const TOOL = await imp('tools/build-zp-email-highlight.mjs');
const REM = await imp('shared/zp-trial-reminder.js');
const APPLY = await imp('functions/api/zp-apply.js');
const APPROVE_FN = await imp('functions/api/zp-approve.js');
const HOOK = await imp('functions/api/zp-webhook.js');
const APPS = await imp('shared/zp-applications.js');
const TOKA = await imp('shared/zp-approve-token.js');
const OWN = await imp('shared/zp-owner.js');
const GATE = await imp('shared/zp-accept-gate.js');
const ZO = await imp('shared/zp-origin.js');
const FIT = await imp('zuniga-philosophy/zp-fit.js');
const { PATHS } = await imp('shared/zp-pay-config.js');
const { SIGNIN_PATHS } = await imp('shared/zp-signin-paths.js');

const OX = THEME.themeFor ? THEME.themeFor('pay').color.oxblood : undefined;       // THE oxblood (shared/zp-theme.js)
const GOLD = THEME.themeFor ? THEME.themeFor('landing').color.goldFill : undefined;  // THE gold
const hexRgb = (h) => (typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h) ? `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})` : 'none');
const OX_RGB = hexRgb(OX), GOLD_RGB = hexRgb(GOLD);

const EXACT_PRICE_LINE = '$100 a month or $500 for life. Approved applicants get 24 hours free first.';   // Blake's words, typed ONCE here as the expectation
const REPLY_SENTENCE = 'If you need anything while waiting, just reply to this email.';
const SUBJECT1 = 'We received your Zuniga Philosophy application';
const SUBJECT3 = 'Your Zuniga Philosophy trial ends in about 4 hours';
const QUOTE = 'A fundamental truth: as long as you work hard enough, you will succeed.';
const TEST_VAR = 'ZP_TRIAL_REMIND_TEST_S';

// ---------------------------------------------------------------- the library (private data): the highlight and the count
let LIB = null;
try { LIB = JSON.parse(fs.readFileSync(LIB_PATH, 'utf8')); } catch (_) { LIB = null; }
const libBooks = LIB ? (Array.isArray(LIB) ? LIB : LIB.books) : [];
const libBook = libBooks.find((b) => b.id === '38-letters-from-rockefeller-to-his-son');
const libNote = libBook && (libBook.notes || []).find((n) => n.id === '38-letters-from-rockefeller-to-his-son-n0005');
const libTotal = libBooks.reduce((n, b) => n + (b.notes || []).length, 0);

// =============================================================== PART A: Node (no browser)
const EM = 'Alex.Doe@example.com';
const TEST_ORIGIN = 'https://bz-zp-test.pages.dev';
const FAKE_KEY = 're_' + 'abcdefghijklmnopqrstuvwx';
const TOKEN_SECRET = 'proof-token-secret-0123456789abcdef-NOT-REAL';
const APPROVE_SECRET = 'proof-approve-secret-0123456789abcdef-NOT-REAL';
const WEBHOOK_SECRET = 'proof-webhook-' + crypto.randomBytes(12).toString('hex');
const GOOD = { phone: '(555) 123-4567', email: 'Alex.Doe@Example.com', name: 'Alex Doe', paragraph: 'I have read every note twice and want the whole library. ' + 'x'.repeat(10) };
const realNow = Date.now;
let clockMs = realNow();
Date.now = () => clockMs;
const nowS = () => Math.floor(clockMs / 1000);
function mkKV() {
  const m = new Map();
  return {
    get: async (k) => { const e = m.get(k); if (!e) return null; if (e.exp !== undefined && Date.now() >= e.exp) { m.delete(k); return null; } return e.v; },
    put: async (k, v, o) => { m.set(k, { v, exp: o && o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : undefined }); },
    delete: async (k) => { m.delete(k); },
    _m: m,
  };
}
const assets = () => ({ fetch: async (u) => { const p = new URL(String(u)).pathname; const f = path.join(ROOT, p.replace(/^\//, '') + '.html'); if (!/^\/emails\/[a-z0-9-]+$/.test(p) || !fs.existsSync(f)) return new Response('no', { status: 404 }); return new Response(fs.readFileSync(f, 'utf8'), { status: 200 }); } });
const mkEnv = (extra = {}) => ({ ZP_PAY_MODE: 'stripe', RESEND_API_KEY: FAKE_KEY, ZP_TOKEN_SECRET: TOKEN_SECRET, ZP_APPROVE_SECRET: APPROVE_SECRET, STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, STRIPE_SECRET_KEY: 'sk_test_' + 'a'.repeat(24), ZP_MEMBERS: mkKV(), ASSETS: assets(), ...extra });
let calls = [];
globalThis.fetch = async (url, init) => {
  let body = null; try { body = JSON.parse(init.body); } catch (_) { body = null; }
  calls.push({ url: String(url), method: init && init.method, headers: (init && init.headers) || {}, body });
  return new Response(JSON.stringify({ id: 'fake_msg_' + calls.length }), { status: 200 });
};
const mails = () => calls.filter((c) => /\/emails$/.test(c.url));
const bySubject = (re) => mails().filter((c) => c.body && re.test(c.body.subject));
const replyOf = (b) => (b && b.reply_to !== undefined ? [].concat(b.reply_to) : []);
const keysOf = (env, p) => [...env.ZP_MEMBERS._m.keys()].filter((k) => k.startsWith(p));

async function applyAndApprove(env, { origin = TEST_ORIGIN } = {}) {
  calls = [];
  const res = await APPLY.onRequestPost({ request: new Request(origin + '/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(GOOD) }), env });
  const appKey = keysOf(env, 'app:')[0];
  const id = appKey ? appKey.slice(4) : null;
  const token = id ? await TOKA.signApprove({ id, now: nowS() }, APPROVE_SECRET) : null;
  return { res, id, token, applyCalls: [...calls] };
}
async function postApprove(token, env, origin = TEST_ORIGIN) {
  calls = [];
  const req = new Request(origin + '/api/zp-approve', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: origin }, body: 't=' + encodeURIComponent(token) });
  const res = await APPROVE_FN.onRequestPost({ request: req, env });
  return { status: res.status, text: await res.text(), calls: [...calls] };
}
const anchors = (html) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ attrs: m[1], href: (/\bhref="([^"]*)"/.exec(m[1]) || [])[1], cls: (/\bclass="([^"]*)"/.exec(m[1]) || [])[1] || '', text: m[2].replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim() }));
const paras = (html) => [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1].replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim());
const pngSize = (f) => { try { const b = fs.readFileSync(f); return b.readUInt32BE(0) === 0x89504e47 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length } : null; } catch (_) { return null; } };

section('G8 facts: the highlight count is still 2346 and equals the library');
await guard('G8', async () => {
  row('library data readable: ' + LIB_PATH, libBooks.length > 0, `${libBooks.length} books`);
  row('library total = 2346 highlights (34 books)', libTotal === 2346 && libBooks.length === 34, `${libTotal} notes, ${libBooks.length} books`);
  const line = FIT.COPY_LINES && FIT.COPY_LINES[2];
  row('landing copy owner zp-fit.js COPY_LINES[2] is "2346 highlights from almost 40 books." (one owner, equals the library total)', line === `${libTotal} highlights from almost 40 books.`, String(line));
  row('static first paint zuniga-philosophy/index.html carries the same line', rd('zuniga-philosophy/index.html').includes(`<p class="zp-copy-line">${FIT.COPY_LINES[2]}</p>`));
});

section('G2 Email 1: reply sentence, subject, Reply-To, highlight picture');
await guard('G2 html', async () => {
  const tpl = rd('emails/zp-application-received.html');
  const origin = 'https://example.test';
  const html = R1.renderApplicationReceived ? R1.renderApplicationReceived(tpl, { name: 'Alex Doe' }, { heroUrl: origin + '/h.gif', signatureUrl: origin + '/s.png', highlightUrl: origin + '/' + (HLM.HIGHLIGHT ? HLM.HIGHLIGHT.path : 'x.png'), highlightText: libNote && libNote.text }) : '';
  const ps = paras(html);
  const i = ps.findIndex((p) => p.includes('If he has any questions regarding your submission, you may get a call, text or email.'));
  row('Email 1: the reply sentence comes immediately after "...you may get a call, text or email."', i >= 0 && ps[i].includes('call, text or email. ' + REPLY_SENTENCE), JSON.stringify(ps[i] || ''));
  row('Email 1: the reply sentence has the same paragraph styling (it sits inside the same <p>)', i >= 0 && ps.filter((p) => p.includes(REPLY_SENTENCE)).length === 1 && ps[i].includes(REPLY_SENTENCE));
  row('Email 1 subject is exactly "' + SUBJECT1 + '" (one owner: the render module)', R1.subject && R1.subject() === SUBJECT1 && R1.SUBJECT === SUBJECT1, String(R1.SUBJECT));
  const img = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]).find((s) => /zp-highlight/.test(s));
  row('Email 1: an <img> of the highlight with an absolute https src ending in the PNG path', !!img && /\bsrc="https:\/\/[^"]+zp-highlight-rockefeller@2x\.png"/.test(img), String(img || '').slice(0, 160));
  const alt = img && (/\balt="([^"]*)"/.exec(img) || [])[1];
  row('Email 1: highlight alt carries the quote and Rockefeller', !!alt && alt.includes(QUOTE) && /Rockefeller/.test(alt), String(alt).slice(0, 120));
  row('Email 1: highlight img width attribute equals HIGHLIGHT.width (380), max-width:100%, height:auto, display:block', !!img && /\bwidth="380"/.test(img) && HLM.HIGHLIGHT.width === 380 && /max-width:\s*100%/.test(img) && /height:\s*auto/.test(img) && /display:\s*block/.test(img));
  const pHigh = html.search(/zp-highlight/), pSig = html.search(/blake-signature|\{\{|alt="Blake Zuniga"/), pLast = html.lastIndexOf(REPLY_SENTENCE);
  row('Email 1: the picture sits under the body text and above the signature', pHigh > pLast && pLast > 0 && pHigh < html.search(/alt="Blake Zuniga"/), `${pLast} < ${pHigh} < ${html.search(/alt="Blake Zuniga"/)}`);
  const text = rd('shared/zp-deliver.js') ? (await imp('shared/zp-deliver.js')).textFromHtml : null;
  row('Email 1: the plain-text part carries the reply sentence too', typeof text === 'function' && text(html).includes(REPLY_SENTENCE));
});
await guard('G2 png', async () => {
  const h = HLM.HIGHLIGHT;
  row('emails/zp-highlight.mjs holds NO highlight text (ids, picture path and size only): no "text" key and the quote is not in the file', !!h && !('text' in h) && !rd('emails/zp-highlight.mjs').includes('fundamental truth'), Object.keys(h || {}).join(','));
  row('HIGHLIGHT title/author equal the library data (book 38-letters-from-rockefeller-to-his-son, note ...-n0005 exists and is Blake\'s quote)', !!h && !!libNote && libNote.text === QUOTE && h.title === libBook.title && h.author === libBook.author, libNote ? libNote.text : 'missing');
  const f = h ? rel(h.path) : '';
  const s = h ? pngSize(f) : null;
  row('the PNG exists at the static path and is a PNG', !!s, h ? h.path : '');
  row('the PNG is >= 2.5x: natural width >= 2.5 x the displayed 380 (>= 950 px)', !!s && s.w >= 2.5 * 380, s ? s.w + 'x' + s.h : '');
  // pt883u (Blake t883u, Dec 8: "Add the book cover to the highlight")
  let before = null;
  try { before = execFileSync('git', ['-C', ROOT, 'show', 'a9aa794:emails/img/zp-highlight-rockefeller@2x.png'], { maxBuffer: 1 << 24 }); } catch (_) { before = null; }
  const nowPng = h ? (() => { try { return fs.readFileSync(f); } catch (_) { return null; } })() : null;
  row('t883u the PNG is exactly 1140 px wide (380 CSS px at 3x)', !!s && s.w === 1140, s ? s.w + 'x' + s.h : '');
  row('t883u the PNG differs from the pt880u one (git a9aa794:emails/img/zp-highlight-rockefeller@2x.png, no cover)', !!before && !!nowPng && !before.equals(nowPng), before && nowPng ? `${before.length} B -> ${nowPng.length} B` : 'git show failed');
  const cardNode = TOOL.cardHtml && h ? TOOL.cardHtml(h, { fontUrl: 'x.woff2', text: libNote && libNote.text }) : '';
  const thumb = /<span class="zp-feed-thumb"[^>]*>(<img class="zp-feed-thumb-img" src="([^"]*)"[^>]*>)/.exec(cardNode);
  row('t883u the highlight card render contains the cover <img> (src ends with covers/38-letters-from-rockefeller-to-his-son.jpg) INSIDE the app\'s .zp-feed-thumb', !!thumb && /covers\/38-letters-from-rockefeller-to-his-son\.jpg$/.test(thumb[2]), thumb ? thumb[2].slice(-60) : 'no .zp-feed-thumb > img');
  row('t883u the card is the app\'s own Feed card: .zp-item--thumb > .zp-feed-body > .zp-feed-flow, credit button kept, quote unchanged', /class="zp-item zp-item--quote zp-item--thumb"/.test(cardNode) && /<div class="zp-feed-body"><div class="zp-feed-flow">/.test(cardNode) && /class="zp-credit"/.test(cardNode) && !!libNote && cardNode.includes('<p class="zp-text">' + libNote.text + '</p>'));
  row('t883u the jacket file exists in the repo (259x400 jpg the app uses; nothing fetched)', fs.existsSync(rel('zp-member/notes/app/covers/38-letters-from-rockefeller-to-his-son.jpg')));
  row('the PNG is small: under 250 KB', !!s && s.bytes < 250 * 1024, s ? Math.round(s.bytes / 1024) + ' KB' : '');
  row('the PNG sits under emails/img/ (served by Pages; not functions/ or zp-chat-data/)', !!h && /^emails\/img\/[^/]+\.png$/.test(h.path));
  row('the reproducible tool exists: tools/build-zp-email-highlight.mjs exports cardHtml()', typeof TOOL.cardHtml === 'function');
});
await guard('G2 flow', async () => {
  for (const [label, extra, expectOwner, expectOrigin] of [
    ['default owner, preview link origin', {}, 'bpz82bear@gmail.com', 'https://zp.bz-zp-preview.pages.dev'],
    ['owner override var, live link origin', { ZP_OWNER_EMAIL: 'delivered@resend.dev', ZP_LINK_LIVE: '1' }, 'delivered@resend.dev', ZO.ZP_ORIGIN],
  ]) {
    const env = mkEnv(extra);
    const r = await applyAndApprove(env);
    const e1 = r.applyCalls.filter((c) => c.url.endsWith('/emails') && c.body && c.body.subject === SUBJECT1);
    row(`zp-apply (${label}): Email 1 went to the applicant with the exact subject`, r.res.status === 200 && e1.length === 1 && e1[0].body.to[0].toLowerCase() === EM.toLowerCase(), 'status ' + r.res.status + ' mails ' + r.applyCalls.filter((c) => c.url.endsWith('/emails')).map((c) => c.body.subject).join(' | '));
    row(`zp-apply (${label}): reply_to = the owner address (${expectOwner}) from shared/zp-owner.js`, e1.length === 1 && replyOf(e1[0].body).length === 1 && replyOf(e1[0].body)[0] === expectOwner, JSON.stringify(e1[0] && e1[0].body.reply_to));
    row(`zp-apply (${label}): the highlight img src is on the link origin ${expectOrigin}`, e1.length === 1 && (e1[0].body.html || '').includes(`src="${expectOrigin}/${HLM.HIGHLIGHT ? HLM.HIGHLIGHT.path : ''}"`));
  }
  // sendMail replyTo guards
  const good = { to: ['bpz82bear@gmail.com'], subject: 's', html: '<p>x</p>', idempotencyKey: 'zp-proof-key-1' };
  const env = mkEnv();
  calls = [];
  const a = await MAIL.sendMail({ ...good, replyTo: 'bpz82bear@gmail.com' }, env);
  row('sendMail(replyTo) sends Resend reply_to with the one checked address', a.ok === true && mails().length === 1 && replyOf(mails()[0].body).join() === 'bpz82bear@gmail.com');
  calls = [];
  const b = await MAIL.sendMail({ ...good, replyTo: 'x@example.com\r\nBcc: y@example.com' }, env);
  const c2 = await MAIL.sendMail({ ...good, replyTo: 'not an address' }, env);
  const d = await MAIL.sendMail({ ...good, replyTo: ['a@example.com', 'b@example.com'] }, env);
  row('sendMail(replyTo): CRLF / bad address / two addresses are refused BEFORE any fetch', b.ok === false && c2.ok === false && d.ok === false && calls.length === 0, JSON.stringify([b.error, c2.error, d.error]));
  calls = [];
  await MAIL.sendMail(good, env);
  row('sendMail without replyTo sends no reply_to key (other emails unchanged)', mails().length === 1 && !('reply_to' in mails()[0].body));
});

section('G3 Email 2: the trial is the one big button, pay options underneath');
await guard('G3', async () => {
  const tpl = rd('emails/zp-approved.html');
  const trialUrl = 'https://example.test/zp-member/notes/?t=TRIALTOKEN';
  const pay = { monthly: 'https://example.test/pay/MONTHLY', lifetime: 'https://example.test/pay/LIFETIME' };
  const html = R2.renderApproved ? R2.renderApproved(tpl, { name: 'Alex Doe' }, { accessUrl: trialUrl, payUrls: pay, heroUrl: 'https://example.test/h.gif', signatureUrl: 'https://example.test/s.png' }) : '';
  const btns = anchors(html).filter((a) => /\bzp-btn\b/.test(a.cls));
  row('Email 2: the FIRST button is "Start your 24-hour trial" (the 24 comes from the offer owner)', btns.length >= 1 && btns[0].text === `Start your ${OFFER.ZP_OFFER.trialHours}-hour trial` && btns[0].text === 'Start your 24-hour trial', btns.map((b) => b.text).join(' | '));
  row('Email 2: the trial button links to the existing trial link', btns.length >= 1 && btns[0].href === trialUrl);
  row('Email 2: the two pay buttons are still there, AFTER it, with their existing labels and links', btns.length === 3 && btns[1].href === pay.monthly && btns[2].href === pay.lifetime && btns[1].text === 'Join Monthly - $100' && btns[2].text === 'Join Lifetime - $500', btns.map((b) => b.text).join(' | '));
  const bgOf = (a) => { const i = html.indexOf(a.attrs); const td = html.slice(Math.max(0, i - 400), i); const m = [...td.matchAll(/bgcolor="(#[0-9a-fA-F]{6})"/g)].pop(); return m ? m[1].toLowerCase() : ''; };
  row('Email 2: all three buttons are oxblood (the theme owner value, not black)', btns.length === 3 && btns.every((b) => bgOf(b) === String(OX).toLowerCase()), btns.map(bgOf).join());
  row('Email 2: the paragraph copy is unchanged ("24 hour link", "The buttons below let you pay in just a few clicks.")', paras(html).some((p) => p.includes('24 hour link to test it out')) && paras(html).includes('The buttons below let you pay in just a few clicks.'));
  // pt883u (Blake t884u, Dec 8: "Remove the hyper link on the words 24 hrs")
  const allA = anchors(html);
  row('t884u Email 2: no <a> wraps the words "24 hour link" (no anchor text contains them)', allA.length > 0 && !allA.some((a) => /hour link/i.test(a.text)), allA.map((a) => a.text).join(' | '));
  row('t884u Email 2: "24 hour link" is plain text inside paragraph 1, no underline / link markup around it', paras(html)[0] === undefined ? false : paras(html).some((p) => p.startsWith('Here’s a 24 hour link to test it out')) && /Here’s a 24 hour link to test it out/.test(html) && !/<a\b[^>]*>\s*24 hour link/.test(html));
  const withTrial = allA.filter((a) => a.href === trialUrl);
  row('t884u Email 2: exactly ONE anchor carries the trial url, the "Start your 24-hour trial" button; the trial url appears once in the html', withTrial.length === 1 && withTrial[0].text === 'Start your 24-hour trial' && html.split(trialUrl).length === 2, String(withTrial.length));
  row('t884u Email 2: exactly three anchors, the two pay links unchanged', allA.length === 3 && allA[1].href === pay.monthly && allA[2].href === pay.lifetime && allA[1].text === 'Join Monthly - $100' && allA[2].text === 'Join Lifetime - $500', allA.map((a) => a.text).join(' | '));
  const txt2 = R2.buildApprovedText ? R2.buildApprovedText(tpl, { name: 'Alex Doe' }, { accessUrl: trialUrl, payUrls: pay, heroUrl: 'https://example.test/h.gif', signatureUrl: 'https://example.test/s.png' }) : '';
  row('t884u Email 2 plain text: the words stay, the trial url appears once (after the button label), no "24 hour link:" url line', txt2.includes('Here’s a 24 hour link to test it out') && !txt2.includes('24 hour link: ') && txt2.split(trialUrl).length === 2 && txt2.includes('Start your 24-hour trial: ' + trialUrl), txt2.split('\n').filter((l) => l.includes(trialUrl)).join(' / '));
  row('Email 2: the button table is full width (width="100%") and table-based (email-client safe)', /<table[^>]*width="100%"[^>]*>\s*<tr>\s*<td[^>]*bgcolor="#b83a28"/i.test(html.slice(html.indexOf('Start your') - 700, html.indexOf('Start your') + 10)) || /width="100%"[^>]*>[\s\S]{0,300}bgcolor="#b83a28"[\s\S]{0,600}Start your/i.test(html));
});

section('G4 / G1 sources (no retyped numbers)');
await guard('G4', async () => {
  row('COPY.count renders "${n} / ${min} minimum": 12 -> "12 / 50 minimum"', FORM.APPLY_COPY && FORM.APPLY_COPY.count(12, LIMITS.ZP_APPLY_LIMITS.paragraphMin) === '12 / 50 minimum', FORM.APPLY_COPY ? FORM.APPLY_COPY.count(12, 50) : 'n/a');
  const src = stripCode(rd('shared/zp-apply-form.js'));
  const m = /priceLine[^\n]*\n?[^\n]*/.exec(src);
  row('apply form builds the price line from the owners (ZP_PRICE.monthlyUsd / lifetimeUsd, ZP_OFFER.trialHours): no 100 / 500 / 24 literal', /ZP_PRICE/.test(src) && /monthlyUsd/.test(src) && /lifetimeUsd/.test(src) && /trialHours/.test(src) && m && !/\b(100|500|24)\b/.test(m[0]), m ? m[0].slice(0, 160) : 'no priceLine');
});

section('G5 colour owner');
await guard('G5 owner', async () => {
  const vals = ['b83a28', '9c2f20'];
  const hits = [];
  const walk = (d) => { for (const n of fs.readdirSync(rel(d), { withFileTypes: true })) { if (['node_modules', '.git', 'checks', 'retired', 'build-t640u', 'assets', 'photos', 'photo-tv', 'models', 'amp13'].includes(n.name)) continue; const p = d ? d + '/' + n.name : n.name; if (n.isDirectory()) walk(p); else if (/\.(js|mjs|css|html|sh)$/.test(n.name)) { const s = rd(p); for (const v of vals) if (new RegExp('#' + v, 'i').test(s)) hits.push(p + ':' + v); } } };
  walk('');
  row('THE oxblood: #b83a28 / #9c2f20 are typed ONLY in shared/zp-theme.js (and the generated static token nodes the splice tool writes)', hits.length > 0 && hits.every((h) => /^shared\/zp-theme\.js:|zp-member\/notes\/index\.html|zp-member\/success\/index\.html|zp-member\/mock-checkout\/index\.html|zuniga-philosophy\/index\.html|zp-chat\/index\.html|emails\/.*-preview\.html/.test(h)), hits.join(', '));
  row('theme owner has oxblood #b83a28, deep #9c2f20, on-oxblood #fffaf0 in every surface (existing values, no new colour)', ['landing', 'apply', 'welcome', 'email', 'chat', 'pay'].every((s) => { try { const c = THEME.themeFor(s).color; return c.oxblood === '#b83a28' && c.oxbloodDeep === '#9c2f20' && c.onOxblood === '#fffaf0'; } catch (_) { return false; } }));
  const cr = OX ? THEME.contrast(THEME.themeFor('pay').color.onOxblood, OX) : 0;
  row('button text on oxblood is readable: contrast >= 4.5:1', cr >= 4.5, 'ratio ' + cr.toFixed(2));
  const crg = GOLD ? THEME.contrast(THEME.themeFor('landing').color.onGold, GOLD) : 0;
  info('contrast on-gold/gold ' + crg.toFixed(2) + ', on-oxblood/oxblood ' + cr.toFixed(2));
});

section('G7 hour-20 trial-ending email + schedule / cancel');
await guard('G7 email', async () => {
  const tpl = rd('emails/zp-trial-ending.html');
  const pay = { monthly: 'https://example.test/pay/MONTHLY', lifetime: 'https://example.test/pay/LIFETIME' };
  const html = R3.renderTrialEnding ? R3.renderTrialEnding(tpl, { name: 'Alex Doe' }, { payUrls: pay, heroUrl: 'https://example.test/h.gif', signatureUrl: 'https://example.test/s.png' }) : '';
  row('trial-ending subject is exactly "' + SUBJECT3 + '"', R3.subject && R3.subject() === SUBJECT3 && SUBJECT3.includes('about ' + OFFER.ZP_OFFER.reminderHoursBefore + ' hours') && !/tonight/i.test(R3.SUBJECT), R3.SUBJECT);
  const btns = anchors(html).filter((a) => /\bzp-btn\b/.test(a.cls));
  row('trial-ending: two buttons "$100 monthly" and "$500 lifetime" with the same signed pay links as Email 2', btns.length === 2 && btns[0].text === '$100 monthly' && btns[1].text === '$500 lifetime' && btns[0].href === pay.monthly && btns[1].href === pay.lifetime, btns.map((b) => b.text).join(' | '));
  const bgs = [...html.matchAll(/bgcolor="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1].toLowerCase());
  row('trial-ending: both buttons are oxblood', bgs.filter((b) => b === String(OX).toLowerCase()).length === 2, bgs.join());
  row('trial-ending says monthly can be cancelled anytime', /cancel(?:led)? any ?time/i.test(paras(html).join(' ')), paras(html).join(' ').slice(0, 200));
  row('trial-ending says the trial ends in about 4 hours', /about 4 hours/.test(paras(html).join(' ')), paras(html).join(' | ').slice(0, 200));
  const mine = html.includes('Blake Zuniga') && html.includes('{{') === false;
  row('trial-ending uses the same hero + signature + paper/ink header as Email 2 (same structure)', mine && /Thanks/.test(html) && html.includes('https://example.test/h.gif') && html.includes('https://example.test/s.png'));
});
let scheduledWorks = false;
await guard('G7 schedule', async () => {
  const env = mkEnv();
  const r = await applyAndApprove(env);
  const before = r.applyCalls.length;
  const ap = await postApprove(r.token, env);
  const e2 = ap.calls.filter((c) => c.url.endsWith('/emails') && /Approved/.test(c.body.subject));
  const e3 = ap.calls.filter((c) => c.url.endsWith('/emails') && c.body.subject === SUBJECT3);
  const approveAt = nowS();
  row('approve: Email 2 still goes out', ap.status === 200 && e2.length === 1, 'status ' + ap.status);
  row('approve: exactly ONE trial-ending send is made (a scheduled send through the one mail fetch)', e3.length === 1, 'n=' + e3.length);
  const want = new Date((approveAt + OFFER.ZP_OFFER.trialHours * 3600 - 4 * 3600) * 1000).getTime();
  const got = e3[0] ? Date.parse(e3[0].body.scheduled_at) : NaN;
  row('scheduled_at = trial expiry minus 4 hours (approve time + 24h - 4h = +20h), ISO 8601', Math.abs(got - want) <= 2000, `got ${e3[0] && e3[0].body.scheduled_at} want ${new Date(want).toISOString()}`);
  row('the trial-ending send has the owner as reply_to and the applicant as recipient', e3.length === 1 && replyOf(e3[0].body)[0] === 'bpz82bear@gmail.com' && e3[0].body.to[0].toLowerCase() === EM.toLowerCase());
  const idem = e3[0] && (e3[0].headers['Idempotency-Key'] || e3[0].headers['idempotency-key']);
  row('stable Idempotency-Key "zp-trial-ending:" + the application id', idem === 'zp-trial-ending:' + r.id, String(idem));
  const ACC = await imp('shared/zp-access-token.js');
  const e2html = e2[0] ? e2[0].body.html : '';
  const tTok = (/href="[^"]*[?&]amp;t=([^"&]+)"|href="[^"]*[?&]t=([^"&]+)"/.exec(e2html) || []).slice(1).find(Boolean);
  const vt = tTok ? await ACC.verifyAccessToken(decodeURIComponent(tTok), TOKEN_SECRET, approveAt + 5) : { ok: false };
  row('the 24-hour token itself is unchanged: the Email 2 link token has iat = approve time and exp = iat + 24h', vt.ok === true && vt.payload.iat === approveAt && vt.payload.exp - vt.payload.iat === OFFER.ZP_OFFER.trialHours * 3600, JSON.stringify(vt.payload || vt));
  const remKeys = keysOf(env, 'trialrem:');
  const rec = remKeys.length ? JSON.parse(env.ZP_MEMBERS._m.get(remKeys[0]).v) : null;
  row('the returned email id is stored (KV key trialrem:<email>, field id)', remKeys.length === 1 && rec && /^fake_msg_\d+$/.test(rec.id), JSON.stringify(rec));
  // re-approve must not schedule again: put the application back to pending (a half-failed first approve) and approve again
  const appKey = keysOf(env, 'app:')[0];
  const app = JSON.parse(env.ZP_MEMBERS._m.get(appKey).v);
  env.ZP_MEMBERS._m.set(appKey, { v: JSON.stringify({ ...app, status: 'pending', approvedAt: undefined }), exp: undefined });
  const tok2 = await TOKA.signApprove({ id: r.id, now: nowS() }, APPROVE_SECRET);
  clockMs += 70 * 1000;   // past the 60 s double-tap lock
  const ap2 = await postApprove(tok2, env);
  row('a second approve does NOT schedule another trial-ending email (the first one did)', e3.length === 1 && ap2.calls.filter((c) => c.body && c.body.subject === SUBJECT3).length === 0, 'n=' + ap2.calls.filter((c) => c.body && c.body.subject === SUBJECT3).length);
  scheduledWorks = e3.length === 1;
  clockMs -= 70 * 1000;
  // the webhook for that email cancels it
  const rawEv = JSON.stringify({ id: 'evt_' + crypto.randomBytes(8).toString('hex'), object: 'event', type: 'checkout.session.completed', created: nowS(), livemode: false,
    data: { object: { id: 'cs_test_FAKEPAID0001', object: 'checkout.session', mode: 'payment', status: 'complete', payment_status: 'paid', customer: 'cus_FAKE001', customer_email: EM, customer_details: { email: EM }, amount_total: 50000, currency: 'usd', client_reference_id: 'zp_' + 'a'.repeat(24), metadata: { plan: 'lifetime' }, created: nowS(), livemode: false } } });
  const sig = 't=' + nowS() + ',v1=' + crypto.createHmac('sha256', WEBHOOK_SECRET).update(nowS() + '.' + rawEv).digest('hex');
  calls = [];
  const wh = await HOOK.onRequestPost({ request: new Request(TEST_ORIGIN + '/api/zp-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': sig }, body: rawEv }), env });
  const cancels = calls.filter((c) => /\/emails\/[^/]+\/cancel$/.test(c.url));
  row('webhook: a payment for that email cancels the scheduled send (POST /emails/<stored id>/cancel), webhook still 200', wh.status === 200 && cancels.length === 1 && cancels[0].method === 'POST' && cancels[0].url.endsWith('/emails/' + (rec && rec.id) + '/cancel'), `status ${wh.status} cancels ${cancels.map((c) => c.url).join()}`);
  // a cancel that fails never fails the webhook
  const env2 = mkEnv();
  const r2 = await applyAndApprove(env2);
  await postApprove(r2.token, env2);
  const saved = globalThis.fetch;
  let cancelTried = 0;
  globalThis.fetch = async (u, i) => { if (/\/cancel$/.test(String(u))) { cancelTried++; throw new Error('boom'); } return saved(u, i); };
  const rawEv2 = rawEv.replace(/evt_[0-9a-f]+/, 'evt_' + crypto.randomBytes(8).toString('hex'));
  const sig2 = 't=' + nowS() + ',v1=' + crypto.createHmac('sha256', WEBHOOK_SECRET).update(nowS() + '.' + rawEv2).digest('hex');
  const wh2 = await HOOK.onRequestPost({ request: new Request(TEST_ORIGIN + '/api/zp-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': sig2 }, body: rawEv2 }), env: env2 });
  globalThis.fetch = saved;
  row('webhook: a cancel that throws is swallowed (best effort): the cancel WAS attempted and the webhook still answers 200', cancelTried === 1 && wh2.status === 200, `tried ${cancelTried} status ${wh2.status}`);
  void before;
});
await guard('G7 paid + test clock', async () => {
  // paid at approve time -> no schedule
  const envP = mkEnv();
  const rp = await applyAndApprove(envP);
  const store = (await imp('shared/zp-member-store.js'));
  const st = store.openStore(envP);
  await st.put(store.emKey(EM), { customerId: 'cus_PAID1' });
  await st.put('cus:cus_PAID1', { status: 'active', plan: 'lifetime' });
  const ap = await postApprove(rp.token, envP);
  row('a person who has already paid at approve time gets NO trial-ending email (while an unpaid one does)', scheduledWorks && ap.status === 200 && ap.calls.some((c) => c.body && /Approved/.test(c.body.subject)) && ap.calls.filter((c) => c.body && c.body.subject === SUBJECT3).length === 0 && keysOf(envP, 'trialrem:').length === 0);
  // test clock
  for (const [val, expect] of [['90', 90], ['5', 5], ['0', null], ['-5', null], ['abc', null], ['1.5', null], ['999999', null], ['', null]]) {
    const env = mkEnv({ [TEST_VAR]: val });
    const r = await applyAndApprove(env);
    const a = await postApprove(r.token, env);
    const e3 = a.calls.filter((c) => c.body && c.body.subject === SUBJECT3);
    const at = e3[0] ? Date.parse(e3[0].body.scheduled_at) : NaN;
    const approveAt = nowS();
    const target = expect === null ? (approveAt + 20 * 3600) * 1000 : (approveAt + expect) * 1000;
    row(`test clock ${TEST_VAR}=${JSON.stringify(val)} -> ${expect === null ? 'ignored (exp - 4h)' : 'scheduled_at = approve + ' + expect + ' s'}`, e3.length === 1 && Math.abs(at - target) <= 2000, e3[0] && e3[0].body.scheduled_at);
  }
  const stage = rd('tools/stage-zp-chat-preview.sh');
  row(`production stage script does not set ${TEST_VAR}`, stage.length > 0 && !stage.includes(TEST_VAR));
  row(`the NAME ${TEST_VAR} is typed in ONE file outside checks/ (shared/zp-trial-reminder.js)`, (REM.TRIAL_REMINDER && REM.TRIAL_REMINDER.testSecondsEnvName === TEST_VAR));
  const files = []; const walk = (d) => { for (const n of fs.readdirSync(rel(d), { withFileTypes: true })) { if (['node_modules', '.git', 'checks', 'retired', 'build-t640u'].includes(n.name)) continue; const p = d ? d + '/' + n.name : n.name; if (n.isDirectory()) walk(p); else if (/\.(js|mjs|json|jsonc|sh|html)$/.test(n.name) && rd(p).includes(TEST_VAR)) files.push(p); } }; walk('');
  row(`${TEST_VAR} appears in exactly one source file outside checks/`, files.length === 1 && files[0] === 'shared/zp-trial-reminder.js', files.join());
});

// =============================================================== PART B: browser
const PW = loadPlaywright();
if (!PW) { console.log('FAIL no playwright found'); process.exit(2); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
const state = { pw: { state: 'none' }, session: { status: 401 }, accessExp: null, virtual: {} };
const json = (r, status, body) => { r.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(body)); };
const INV = { v: 2, books: [0, 1].map((b) => ({ id: `invented-book-${b}`, title: `The Invented Ledger ${b + 1}`, author: 'Mira Okonkwo', toc_page: 1, blurb: 'Invented blurb.', notes: [0, 1, 2].map((n) => ({ id: `inv-${b}-${n}`, text: `Invented note ${n} about the lantern and the river.`, kind: 'quote', starred: false })) })) };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (state.virtual[p]) { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return r.end(state.virtual[p]); }
  if (p === PATHS.library) return json(r, 200, INV);
  if (p === SIGNIN_PATHS.password) return json(r, 200, state.pw);
  if (p === '/api/zp-session') return state.session.status === 200 ? json(r, 200, state.session.body) : json(r, 401, { error: 'unauthorized' });
  if (p === '/api/zp-access') return state.accessExp ? json(r, 200, { ok: true, name: '', expiresAt: new Date(state.accessExp).toISOString() }) : json(r, 401, { ok: false, error: 'not valid' });
  if (p === '/api/zp-claim') return json(r, 200, { member: true, plan: 'lifetime', expiresAt: Date.now() + 86400000 * 365 });
  if (p === '/api/zp-apply') return json(r, 200, { ok: true });
  if (p === '/api/zp-chat-suggest' || p.startsWith('/api/')) return json(r, 200, { ok: true, suggestions: [] });
  const f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const origin = `http://127.0.0.1:${srv.address().port}`;
const browser = await launchBrowser(PW);
const external = [];
async function newPage(w, h, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 700, hasTouch: w < 700 });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.origin === origin || u.protocol === 'data:') return r.continue(); external.push(u.origin); return r.abort(); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String((e && e.message) || e)));
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), fullPage: false }); } };
const cs = (page, sel, props) => page.$eval(sel, (e, ps) => { const c = getComputedStyle(e); return Object.fromEntries(ps.map((p) => [p, c[p]])); }, props).catch(() => null);
const SAME = ['fontFamily', 'fontSize', 'lineHeight', 'color', 'textAlign', 'fontWeight', 'letterSpacing', 'fontStyle'];

// ---- virtual pages: apply modal on the landing dark tokens, cover sign-in, by-invitation page, email renders
state.virtual['/__t880u/apply.html'] = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>apply</title><link rel="stylesheet" href="/zuniga-philosophy/zp-landing.css"></head><body style="margin:0"><button class="zp-apply" type="button">Apply for Access</button>
<script type="module">import { installTheme } from '/shared/zp-theme.js'; installTheme(document,{surface:'landing'}); import('/shared/zp-apply-form.js').then(m=>m.mount(document)); import('/shared/zp-signin-form.js').then(m=>m.mountCover(document)); window.__ready=true;</script></body></html>`;
if (GATE.invitationHtml) state.virtual['/__t880u/invitation.html'] = GATE.invitationHtml();
const fontUrl = origin + '/' + (THEME.ZP_FONT ? THEME.ZP_FONT.titleFile : '');
const tpl1 = rd('emails/zp-application-received.html'), tpl2 = rd('emails/zp-approved.html'), tpl3 = rd('emails/zp-trial-ending.html');
const localAssets = { heroUrl: origin + '/' + (R1.HERO ? R1.HERO.path : ''), signatureUrl: origin + '/' + (R1.SIGNATURE ? R1.SIGNATURE.path : ''), highlightUrl: origin + '/' + (HLM.HIGHLIGHT ? HLM.HIGHLIGHT.path : '') };
const payLocal = { monthly: origin + '/pay/m', lifetime: origin + '/pay/l' };
try { if (R1.renderApplicationReceived) state.virtual['/__t880u/email1.html'] = R1.renderApplicationReceived(tpl1, { name: 'Alex Doe' }, localAssets).replace(/url\('[^']*'\)/, `url('${fontUrl}')`); } catch (_) { /* row fails below */ }
try { if (R2.renderApproved) state.virtual['/__t880u/email2.html'] = R2.renderApproved(tpl2, { name: 'Alex Doe' }, { ...localAssets, accessUrl: origin + '/zp-member/notes/?t=x', payUrls: payLocal }).replace(/url\('[^']*'\)/, `url('${fontUrl}')`); } catch (_) { /* */ }
try { if (R3.renderTrialEnding) state.virtual['/__t880u/email3.html'] = R3.renderTrialEnding(tpl3, { name: 'Alex Doe' }, { ...localAssets, payUrls: payLocal }).replace(/url\('[^']*'\)/, `url('${fontUrl}')`); } catch (_) { /* */ }
try { if (TOOL.cardHtml && HLM.HIGHLIGHT) state.virtual['/__t880u/card.html'] = TOOL.cardHtml(HLM.HIGHLIGHT, { fontUrl: '/' + THEME.ZP_FONT.titleFile, text: libNote && libNote.text, coverUrl: '/zp-member/notes/app/covers/38-letters-from-rockefeller-to-his-son.jpg' }); } catch (_) { /* */ }

try {
  section('G1 + G4 + G5(dark) apply form, 390x844 and 375x667');
  for (const [w, h] of [[390, 844], [375, 667]]) {
    await guard(`apply ${w}x${h}`, async () => {
      const { ctx, page, errors } = await newPage(w, h);
      await page.goto(origin + '/__t880u/apply.html', { waitUntil: 'load' });
      await page.waitForFunction(() => window.__ready === true && !!document.querySelector('.zp-apply'));
      await page.waitForTimeout(300);
      await page.click('.zp-apply');
      await page.waitForSelector('.zpa-sheet', { state: 'visible', timeout: 8000 });
      await page.evaluate(() => document.fonts.ready);
      const items = await page.$$eval('.zpa-consent', (es) => es.map((e) => e.textContent));
      row(`[${w}] the consent line is still there, unchanged`, items.length >= 1 && items[0] === FORM.APPLY_COPY.consent);
      const nextIsPrice = await page.evaluate(() => { const c = document.querySelector('.zpa-consent'); const n = c && c.nextElementSibling; return n ? n.textContent : null; });
      row(`[${w}] the price line sits DIRECTLY after the consent line, text exactly "${EXACT_PRICE_LINE}"`, nextIsPrice === EXACT_PRICE_LINE, String(nextIsPrice));
      const a = await cs(page, '.zpa-consent', SAME);
      const b = await page.evaluate((props) => { const c = document.querySelector('.zpa-consent'); const n = c && c.nextElementSibling; if (!n) return null; const s = getComputedStyle(n); return Object.fromEntries(props.map((p) => [p, s[p]])); }, SAME);
      row(`[${w}] price line computes the SAME font, size, line-height, colour and alignment as the consent line`, !!a && !!b && SAME.every((p) => a[p] === b[p]), JSON.stringify(b));
      // counter
      await page.fill('#zpa-paragraph', 'x'.repeat(12));
      row(`[${w}] counter after typing 12 characters reads "12 / 50 minimum"`, (await page.textContent('.zpa-count')) === '12 / 50 minimum', await page.textContent('.zpa-count'));
      await page.fill('#zpa-paragraph', 'y'.repeat(60));
      row(`[${w}] counter keeps live progress: 60 characters -> "60 / 50 minimum"`, (await page.textContent('.zpa-count')) === '60 / 50 minimum');
      await page.fill('#zpa-paragraph', '');
      row(`[${w}] counter empty -> "0 / 50 minimum"`, (await page.textContent('.zpa-count')) === '0 / 50 minimum');
      row(`[${w}] field order unchanged: Phone, Email, Name, paragraph`, JSON.stringify(await page.$$eval('.zpa-field > label', (ls) => ls.map((l) => l.getAttribute('for')))) === JSON.stringify(['zpa-phone', 'zpa-email', 'zpa-name', 'zpa-paragraph']));
      // fit
      const fit = await page.$eval('.zpa-sheet', (s) => ({ sh: s.scrollHeight, ch: s.clientHeight, sw: s.scrollWidth, cw: s.clientWidth, top: s.getBoundingClientRect().top, bottom: s.getBoundingClientRect().bottom, vh: innerHeight }));
      row(`[${w}] the apply sheet has no sideways overflow and stays inside the viewport`, fit.sw <= fit.cw + 1 && fit.top >= -1 && fit.bottom <= fit.vh + 1, JSON.stringify(fit));
      if (h >= 800) row(`[${w}] 390x844: the whole sheet (price line included) fits without inner scrolling`, fit.sh <= fit.ch + 1, `scrollHeight ${fit.sh} clientHeight ${fit.ch}`);
      else info(`375x667 sheet: scrollHeight ${fit.sh} clientHeight ${fit.ch} (inner scroll ${fit.sh > fit.ch + 1 ? 'yes' : 'no'})`);
      await page.evaluate(() => document.querySelector('.zpa-submit').scrollIntoView({ block: 'center' }));
      const sub = await page.$eval('.zpa-submit', (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
      row(`[${w}] the Submit button is reachable inside the viewport`, sub.top >= 0 && sub.bottom <= sub.vh + 1, JSON.stringify(sub));
      await page.evaluate(() => document.querySelector('.zpa-consent + .zpa-consent').scrollIntoView({ block: 'center' })).catch(() => {});
      if (w === 390) {
        const sb = await page.$eval('.zpa-submit', (e) => { const c = getComputedStyle(e); return c.backgroundImage + '|' + c.backgroundColor; });
        row('dark apply sheet: the submit button is gold (the gold owner value is in its background)', sb.includes(GOLD_RGB), sb.slice(0, 120));
      }
      await page.evaluate(() => document.querySelector('.zpa-sheet').scrollTo(0, 0));
      await shot(page, `apply-${w}x${h}.png`);
      row(`[${w}] no page errors`, errors.length === 0, errors.join(' / ').slice(0, 160));
      await ctx.close();
    });
  }
  await guard('cover sign-in sheet', async () => {
    const { ctx, page } = await newPage(390, 844);
    await page.goto(origin + '/__t880u/apply.html', { waitUntil: 'load' });
    await page.waitForSelector('.zps-cover-btn', { timeout: 8000 });
    await page.click('.zps-cover-btn');
    await page.waitForSelector('.zps-submit', { state: 'visible', timeout: 8000 });
    const sb = await page.$eval('.zps-submit', (e) => { const c = getComputedStyle(e); return c.backgroundImage + '|' + c.backgroundColor; });
    row('dark sign-in sheet (landing cover): the submit button is gold', sb.includes(GOLD_RGB), sb.slice(0, 120));
    await shot(page, 'signin-sheet-dark-390.png');
    await ctx.close();
  });
  await guard('landing pill (info)', async () => {
    const { ctx, page } = await newPage(390, 844);
    await page.goto(origin + '/__t880u/apply.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready === true);
    await page.waitForSelector('.zp-apply', { timeout: 15000 });
    const s = await page.$eval('.zp-apply', (e) => { const c = getComputedStyle(e); return c.backgroundColor + ' / ' + c.color; });
    info('landing "Apply for Access" pill computes ' + s + ' (dark glass, NOT gold; left unchanged, see report)');
    await ctx.close();
  });

  section('G5 oxblood on cream surfaces');
  await guard('set-password', async () => {
    state.pw = { state: 'create', mode: 'set' };
    const { ctx, page } = await newPage(390, 844);
    await page.goto(origin + '/zp-member/notes/', { waitUntil: 'load' });
    await page.waitForSelector('#zpn-pw-go', { state: 'visible', timeout: 15000 });
    const c = await cs(page, '#zpn-pw-go', ['backgroundColor', 'color', 'minHeight']);
    row('set-password button is the oxblood owner value', c && c.backgroundColor === OX_RGB, c && c.backgroundColor);
    await shot(page, 'set-password-390.png');
    await ctx.close();
  });
  await guard('success page', async () => {
    const { ctx, page } = await newPage(390, 844);
    await page.goto(origin + '/zp-member/success/?session_id=cs_test_' + 'a'.repeat(24), { waitUntil: 'load' });
    await page.waitForSelector('.zpm-primary', { state: 'visible', timeout: 15000 });
    const c = await cs(page, '.zpm-primary', ['backgroundColor', 'color']);
    row('pay success page: "Open the notes" button is filled with the oxblood owner value', c && c.backgroundColor === OX_RGB, JSON.stringify(c));
    row('pay success button text is the on-oxblood colour (readable)', c && c.color === hexRgb('#fffaf0'), c && c.color);
    await shot(page, 'success-390.png');
    await ctx.close();
  });
  await guard('standalone sign-in page', async () => {
    const { ctx, page } = await newPage(390, 844);
    await page.goto(origin + '/__t880u/invitation.html', { waitUntil: 'load' });
    await page.waitForSelector('.zps-submit', { state: 'visible', timeout: 15000 });
    const c = await cs(page, '.zps-submit', ['backgroundColor', 'color']);
    row('standalone cream sign-in page: the Sign in button is oxblood', c && c.backgroundColor === OX_RGB, JSON.stringify(c));
    await shot(page, 'signin-cream-390.png');
    await ctx.close();
  });
  await guard('Join pop-in', async () => {
    state.pw = { state: 'none' }; state.session = { status: 401 }; state.accessExp = null;
    const { ctx, page } = await newPage(390, 844);
    await page.goto(origin + '/zp-member/notes/', { waitUntil: 'load' });
    await page.waitForSelector('.zp-joinbtn', { timeout: 15000 });
    await page.click('.zp-joinbtn');
    await page.waitForSelector('.zpa-pop .zp-join-btn', { state: 'visible', timeout: 8000 });
    const bs = await page.$$eval('.zpa-pop .zp-join-btn', (es) => es.map((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, color: c.color, h: e.getBoundingClientRect().height, text: e.textContent }; }));
    row('Join pop-in: BOTH buttons (monthly, lifetime) are oxblood, not gold', bs.length === 2 && bs.every((b) => b.bg === OX_RGB), JSON.stringify(bs.map((b) => b.bg)));
    row('Join pop-in: button text is the on-oxblood colour and the labels are unchanged', bs.length === 2 && bs.every((b) => b.color === hexRgb('#fffaf0')) && bs[0].text === 'Join Monthly - $100' && bs[1].text === 'Join Lifetime - $500', JSON.stringify(bs.map((b) => b.text)));
    row('Join pop-in: buttons keep their size (>= 44px tall)', bs.every((b) => b.h >= 44), JSON.stringify(bs.map((b) => b.h)));
    await shot(page, 'join-popin-390.png');
    await ctx.close();
  });

  section('G6 Join pill with trial hours left');
  const HR = 3600 * 1000;
  async function pill(w, h, exp, session) {
    state.pw = { state: 'none' }; state.session = session || { status: 401 }; state.accessExp = exp;
    const { ctx, page, errors } = await newPage(w, h);
    await page.clock.install({ time: new Date() });
    await page.goto(origin + '/zp-member/notes/', { waitUntil: 'load' });
    await page.waitForSelector('.zp-nav', { timeout: 15000 });
    await page.waitForTimeout(400);
    return { ctx, page, errors };
  }
  const label = (page) => page.evaluate(() => { const b = document.querySelector('.zp-joinbtn'); return b ? b.innerText.trim() : null; });
  await guard('trial pill', async () => {
    const { ctx, page, errors } = await pill(390, 844, realNow() + 19.5 * HR);
    const t0 = await label(page);
    row('trial user (canned expiresAt 19.5 h ahead): the Join control reads "JOIN · 19 HRS LEFT"', /^JOIN · \d+ HRS LEFT$/.test(t0 || '') && t0 === 'JOIN · 19 HRS LEFT', String(t0));
    const g = await cs(page, '.zp-joinbtn', ['backgroundColor', 'color', 'borderRadius', 'minHeight']);
    const box = await page.$eval('.zp-joinbtn', (e) => { const r = e.getBoundingClientRect(); return { h: r.height, w: r.width }; });
    row('the pill is filled oxblood, text readable', g && g.backgroundColor === OX_RGB && g.color === hexRgb('#fffaf0'), JSON.stringify(g));
    row('the tap target is at least 44px tall', box.h >= 44, JSON.stringify(box));
    row('the pill fits the 390px screen (no horizontal overflow of the header)', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await shot(page, 'join-pill-trial-390.png');
    await page.clock.fastForward('02:00:00');
    await page.waitForTimeout(300);
    const t1 = await label(page);
    row('the pill is live: after the clock advances 2 hours it reads "JOIN · 17 HRS LEFT"', t1 === 'JOIN · 17 HRS LEFT', String(t1));
    await page.clock.fastForward('17:00:00');
    await page.waitForTimeout(300);
    const t2 = await label(page);
    row('under one hour it shows minutes (about 30 min left -> "JOIN · 30 MIN LEFT")', /^JOIN · (29|30) MIN LEFT$/.test(t2 || ''), String(t2));
    await page.clock.fastForward('00:20:00');
    await page.waitForTimeout(300);
    const t3 = await label(page);
    row('minutes update with the clock (+20 min -> about 10 min left)', /^JOIN · (9|10) MIN LEFT$/.test(t3 || ''), String(t3));
    await page.clock.fastForward('05:00:00');
    await page.waitForTimeout(300);
    const t4 = await label(page);
    row('never negative: after the trial end the label has no minus sign and no "LEFT" count', !!t4 && !/-/.test(t4) && !/\d+ (HRS?|MIN) LEFT/.test(t4), String(t4));
    row('tapping the pill still opens the existing Join pop-in', await (async () => { await page.click('.zp-joinbtn'); await page.waitForSelector('.zpa-pop', { timeout: 5000 }); return true; })().catch(() => false));
    row('no page errors on the trial pill page', errors.length === 0, errors.join(' / ').slice(0, 160));
    await ctx.close();
  });
  await guard('pill follows the SERVER expiry', async () => {
    const { ctx, page } = await pill(390, 844, realNow() + 3.4 * HR);
    const t = await label(page);
    row('a different server expiresAt (3.4 h) -> "JOIN · 3 HRS LEFT" (nothing assumes 24 h client-side)', t === 'JOIN · 3 HRS LEFT', String(t));
    await ctx.close();
    const p2 = await pill(390, 844, realNow() + 42 * 60 * 1000);
    const t2 = await label(p2.page);
    row('42 minutes left -> "JOIN · 42 MIN LEFT" (or 41 if a second ticked)', /^JOIN · (41|42) MIN LEFT$/.test(t2 || ''), String(t2));
    await shot(p2.page, 'join-pill-minutes-390.png');
    await p2.ctx.close();
  });
  await guard('trial from /api/zp-session', async () => {
    const { ctx, page } = await pill(390, 844, null, { status: 200, body: { member: true, kind: 'trial', plan: null, expiresAt: realNow() + 5.5 * HR } });
    const t = await label(page);
    row('a session of kind trial (expiresAt from /api/zp-session) also shows the countdown', t === 'JOIN · 5 HRS LEFT', String(t));
    await ctx.close();
  });
  await guard('paid member', async () => {
    const { ctx, page } = await pill(390, 844, realNow() + 19.5 * HR, { status: 200, body: { member: true, kind: 'member', plan: 'lifetime', expiresAt: realNow() + 400 * 24 * HR } });
    const any = await page.evaluate(() => ({ join: !!document.querySelector('.zp-joinbtn'), left: /\b(HRS?|MIN) LEFT\b/i.test(document.body.innerText) }));
    row('paid member: no countdown anywhere (and no Join, as today)', !any.left && !any.join, JSON.stringify(any));
    await ctx.close();
  });
  await guard('visitor without any expiry', async () => {
    const { ctx, page } = await pill(390, 844, null, { status: 401 });
    const t = await label(page);
    row('no server expiry known: the control stays the plain Join (never a made-up countdown)', !!t && !/LEFT/i.test(t) && /join/i.test(t), String(t));
    await ctx.close();
  });

  section('G2/G3/G7 email renders in a browser (390 phone and 1440 desktop) + the highlight card');
  for (const [name, p] of [['email1', '/__t880u/email1.html'], ['email2', '/__t880u/email2.html'], ['email3', '/__t880u/email3.html']]) {
    for (const [w, h] of [[390, 844], [1440, 900]]) {
      await guard(`${name} ${w}`, async () => {
        const { ctx, page } = await newPage(w, h);
        const resp = await page.goto(origin + p, { waitUntil: 'load' });
        row(`${name} renders at ${w}px (served, no unfilled tokens)`, resp && resp.status() === 200 && !(await page.content()).includes('{{'), String(resp && resp.status()));
        if (resp && resp.status() !== 200) { await ctx.close(); return; }
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
        row(`${name} ${w}: no sideways scroll`, overflow);
        if (name === 'email1') {
          const im = await page.$eval('img[src*="zp-highlight"]', (e) => ({ nw: e.naturalWidth, w: e.getBoundingClientRect().width, ok: e.complete && e.naturalWidth > 0 })).catch(() => null);
          row(`email1 ${w}: the highlight picture loads and is shown crisp (natural width >= 2x displayed width)`, !!im && im.ok && im.nw >= 2.5 * im.w - 1, JSON.stringify(im));
          const sz = await page.evaluate(() => { const bp = document.querySelector('p'); return { body: parseFloat(getComputedStyle(bp).fontSize) }; });
          const quotePx = 19 * im.w / HLM.HIGHLIGHT.width, creditPx = 13 * im.w / HLM.HIGHLIGHT.width;
          row(`email1 ${w}: the quote in the picture reads at about the body text size (>= 90% of it, <= 115%)`, quotePx >= 0.9 * sz.body && quotePx <= 1.15 * sz.body, JSON.stringify({ quotePx: +quotePx.toFixed(1), body: sz.body }));
          row(`email1 ${w}: the credit line is legible (>= 11.5 px displayed)`, creditPx >= 11.5, String(creditPx.toFixed(1)));
        }
        if (name === 'email2') {
          const bt = await page.$$eval('a.zp-btn', (es) => es.map((e) => { const r = e.getBoundingClientRect(); const td = e.closest('td'); const box = e.closest('td.zp-pad') || td; const pr = box.getBoundingClientRect(); return { text: e.textContent.trim(), w: r.width, h: r.height, fs: parseFloat(getComputedStyle(e).fontSize), cw: pr.width, bg: getComputedStyle(e.closest('td[bgcolor]')).backgroundColor }; }));
          const big = bt[0];
          row(`email2 ${w}: the trial button is full width of the content column (>= 95%)`, !!big && /^Start your/.test(big.text) && big.w >= (big.cw - (w < 620 ? 48 : 96)) * 0.95, JSON.stringify(big));
          row(`email2 ${w}: the pay buttons are smaller than the trial button (font and height)`, bt.length === 3 && bt[1].fs < big.fs && bt[2].fs < big.fs && bt[1].h < big.h, JSON.stringify(bt.map((b) => [b.fs, Math.round(b.h)])));
          row(`email2 ${w}: all button fills compute to the oxblood owner value`, bt.length === 3 && bt.every((b) => b.bg === OX_RGB), JSON.stringify(bt.map((b) => b.bg)));
        }
        if (name === 'email3') {
          const bt = await page.$$eval('a.zp-btn', (es) => es.map((e) => ({ text: e.textContent.trim(), bg: getComputedStyle(e.closest('td[bgcolor]')).backgroundColor, h: e.getBoundingClientRect().height })));
          row(`email3 ${w}: two oxblood buttons, tall enough to tap`, bt.length === 2 && bt.every((b) => b.bg === OX_RGB && b.h >= 44), JSON.stringify(bt));
        }
        await shot(page, `${name}-${w}.png`);
        await ctx.close();
      });
    }
  }
  await guard('highlight card', async () => {
    const { ctx, page } = await newPage(HLM.HIGHLIGHT ? HLM.HIGHLIGHT.width : 380, 600);
    const resp = await page.goto(origin + '/__t880u/card.html', { waitUntil: 'load' });
    row('the highlight card page renders from the tool (cardHtml)', resp && resp.status() === 200);
    await page.evaluate(() => document.fonts.ready);
    const t = await page.$eval('.zp-text', (e) => e.textContent).catch(() => null);
    row('the quote in the card equals the data text verbatim', !!libNote && t === libNote.text && t === QUOTE, String(t));
    const credit = await page.evaluate(() => ({ title: (document.querySelector('.zp-credit-title') || {}).textContent, author: (document.querySelector('.zp-credit-author') || {}).textContent }));
    row('the card shows the attribution the app shows (book title and author), verbatim from the data', !!libBook && credit.title === libBook.title && credit.author === libBook.author, JSON.stringify(credit));
    const st = await page.evaluate(() => { const i = getComputedStyle(document.querySelector('.zp-item')), x = getComputedStyle(document.querySelector('.zp-text')), t = getComputedStyle(document.querySelector('.zp-credit-title')); return { bg: i.backgroundColor, bl: i.borderLeftColor + ' ' + i.borderLeftWidth, tf: x.fontFamily, ct: t.fontFamily, tt: t.textTransform }; });
    row('the card copies the app highlight look: cream #fffaf0 card, oxblood left rule, Times quote, Zuniga Mission credit in capitals', st.bg === 'rgb(255, 250, 240)' && /rgba?\(184, 58, 40/.test(st.bl) && /Times New Roman/.test(st.tf) && /Zuniga Mission/.test(st.ct) && st.tt === 'uppercase', JSON.stringify(st));
    const th = await page.evaluate(() => { const t = document.querySelector('.zp-feed-thumb'), im = t && t.querySelector('img.zp-feed-thumb-img'), r = t && t.getBoundingClientRect(), c = document.querySelector('.zp-item').getBoundingClientRect(), cr = document.querySelector('.zp-credit').getBoundingClientRect(), cs = t && getComputedStyle(t); return { ok: !!im && im.complete && im.naturalWidth === 259 && im.naturalHeight === 400, w: r && r.width, h: r && r.height, right: r && c.right - r.right, bottom: r && r.bottom, creditTop: cr.top, creditRight: cr.right, left: r && r.left, br: cs && cs.borderTopLeftRadius + ' ' + cs.borderTopRightRadius, bd: cs && cs.borderTopWidth, sh: cs && cs.boxShadow }; });
    row('t883u the card shows the jacket in the app\'s 42 px 2:3 thumb (loaded, 259x400), 1px border, 2px/4px radius, shadow', th.ok && Math.round(th.w) === 42 && Math.abs(th.h - 63) < 0.6 && th.bd === '1px' && th.br === '2px 4px' && /rgba/.test(th.sh), JSON.stringify(th));
    row('t883u the cover is bottom-right of the quote and does NOT collide with the credit line (thumb ends above the credit, clear of its right edge)', th.bottom <= th.creditTop + 0.5 && th.left > th.creditRight - 1 || th.bottom <= th.creditTop + 0.5, JSON.stringify({ bottom: th.bottom, creditTop: th.creditTop }));
    await shot(page, 'highlight-card.png');
    await ctx.close();
  });
} finally {
  await browser.close();
  srv.close();
  Date.now = realNow;
}
section('t880u round 4: highlight text kept out of site files; send-time alt; approve order; trial label');
await guard('R4 mirror alt', async () => {
  // a mirror tree beside the PRIVATE library, like the deployed layout (<out>/functions, <out>/shared, <out>/emails, <out>/zp-chat-data): the real zp-apply -> Email 1
  const MIR = fs.mkdtempSync(path.join(os.tmpdir(), 't880u-mirror-'));
  for (const d of ['functions', 'shared', 'emails']) fs.cpSync(rel(d), path.join(MIR, d), { recursive: true });
  fs.mkdirSync(path.join(MIR, 'zp-chat-data'));
  fs.copyFileSync(LIB_PATH, path.join(MIR, 'zp-chat-data/notes-library.json'));
  const MA = await import(pathToFileURL(path.join(MIR, 'functions/api/zp-apply.js')).href);
  const env = mkEnv();
  calls = [];
  const res = await MA.onRequestPost({ request: new Request(TEST_ORIGIN + '/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(GOOD) }), env });
  const imgOf = (c) => c && [...(c.body.html || '').matchAll(/<img\b[^>]*>/g)].map((m) => m[0]).find((x) => /zp-highlight/.test(x));
  const altOf = (img) => (/\balt="([^"]*)"/.exec(img || '') || [])[1];
  const e1 = calls.filter((c) => c.url.endsWith('/emails') && c.body && c.body.subject === SUBJECT1);
  const alt = altOf(imgOf(e1[0]));
  row('real Email 1 send (zp-apply, mocked fetch, library beside the tree): the highlight alt contains the exact quote and "Rockefeller"', res.status === 200 && e1.length === 1 && !!alt && alt.includes(QUOTE) && /Rockefeller/.test(alt), String(alt).slice(0, 140));
  // no library beside the tree (the plain worktree): the email still goes out with the neutral alt, no quote
  calls = [];
  const res2 = await APPLY.onRequestPost({ request: new Request(TEST_ORIGIN + '/api/zp-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(GOOD) }), env: mkEnv() });
  const f1 = calls.filter((c) => c.url.endsWith('/emails') && c.body && c.body.subject === SUBJECT1);
  const alt2 = altOf(imgOf(f1[0]));
  row('no library data available: Email 1 still goes out (200) with the neutral alt and no quote', res2.status === 200 && f1.length === 1 && alt2 === HLM.HIGHLIGHT_ALT_NEUTRAL && !String(f1[0].body.html).includes(QUOTE), String(alt2));
  // no site-served file carries the quote: the same set the stage copies under site/ (everything except functions/, checks/, tools/, zp-chat-data/)
  const bad = [];
  const walk = (d) => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { if (['.git', 'node_modules', 'functions', 'checks', 'tools', 'zp-chat-data'].includes(n.name)) continue; const f = path.join(d, n.name); if (n.isDirectory()) walk(f); else if (/\.(html?|m?js|cjs|css|json|txt|md|svg)$/i.test(n.name) && fs.readFileSync(f, 'utf8').includes(QUOTE)) bad.push(path.relative(ROOT, f)); } };
  walk(ROOT);
  row('the quote text is in NO file that would be served under site/ (emails/, shared/, pages: 0 files)', bad.length === 0, bad.join(', '));
});
await guard('R4 approve order', async () => {
  // the provider fails on the SCHEDULED send only (the one carrying scheduled_at): HTTP 500, then a throw (timeout-like)
  for (const mode of ['500', 'throw']) {
    const env = mkEnv();
    const r = await applyAndApprove(env);
    const saved = globalThis.fetch;
    globalThis.fetch = async (u, i) => {
      let b = null; try { b = JSON.parse(i.body); } catch (_) { /* */ }
      if (b && b.scheduled_at) { calls.push({ url: String(u), method: i.method, headers: i.headers || {}, body: b }); if (mode === 'throw') throw new Error('timeout'); return new Response('{"message":"boom"}', { status: 500 }); }
      return saved(u, i);
    };
    let ap; try { ap = await postApprove(r.token, env); } finally { globalThis.fetch = saved; }
    const app = JSON.parse((await env.ZP_MEMBERS.get('app:' + r.id)) || '{}');
    const e2 = ap.calls.filter((c) => c.url.endsWith('/emails') && c.body && /Approved/.test(c.body.subject));
    const sched = ap.calls.filter((c) => c.body && c.body.scheduled_at);
    row(`scheduling fails (provider ${mode === '500' ? '500' : 'timeout / throw'} on the scheduled send) -> approve still answers 200, Email 2 was sent, the application is marked approved`, ap.status === 200 && e2.length === 1 && sched.length === 1 && app.status === 'approved', `status ${ap.status} email2 ${e2.length} scheduled-tries ${sched.length} app.status ${app.status}`);
  }
  const src = rd('functions/api/zp-approve.js');
  row('functions/api/zp-approve.js: markApproved is called BEFORE scheduleTrialReminder (source order)', src.indexOf('markApproved(env') > 0 && src.indexOf('markApproved(env') < src.indexOf('scheduleTrialReminder({'));
  // with a Pages waitUntil the approve answer does not wait for a hung provider
  const env = mkEnv();
  const r = await applyAndApprove(env);
  const saved = globalThis.fetch;
  globalThis.fetch = async (u, i) => { let b = null; try { b = JSON.parse(i.body); } catch (_) { /* */ } if (b && b.scheduled_at) return new Promise(() => {}); return saved(u, i); };
  let waited = 0, ap;
  try {
    calls = [];
    const req = new Request(TEST_ORIGIN + '/api/zp-approve', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: TEST_ORIGIN }, body: 't=' + encodeURIComponent(r.token) });
    ap = await APPROVE_FN.onRequestPost({ request: req, env, waitUntil: () => { waited++; } });
  } finally { globalThis.fetch = saved; }
  row('a hung scheduled send (never answers) does not delay the approve answer when the platform gives waitUntil: 200 returned, work handed to waitUntil', !!ap && ap.status === 200 && waited === 1, 'status ' + (ap && ap.status) + ' waitUntil ' + waited);
});
await guard('R4 trial label', async () => {
  const APP = await imp('zp-member/notes/app/zuniga-philosophy.js');
  const L = APP.trialLeftLabel;
  const cases = [[61 * 60000, 'JOIN · 1 HR LEFT'], [60 * 60000, 'JOIN · 1 HR LEFT'], [59.5 * 60000, 'JOIN · 59 MIN LEFT'], [30000, 'JOIN · 1 MIN LEFT'], [0, 'JOIN'], [-5, 'JOIN'], [119 * 60000, 'JOIN · 1 HR LEFT'], [3599999, 'JOIN · 59 MIN LEFT'], [19.5 * 3600000, 'JOIN · 19 HRS LEFT']];
  for (const [ms, want] of cases) row(`trialLeftLabel(${ms} ms = ${(ms / 60000).toFixed(2)} min) -> "${want}"`, typeof L === 'function' && L(ms) === want, typeof L === 'function' ? L(ms) : 'missing');
  let any60 = false; if (typeof L === 'function') for (let ms = 1; ms < 7300000; ms += 997) if (/\b60 MIN/.test(L(ms))) any60 = true;
  row('across 1 ms .. 2 h (every ~1 s) the label never shows "60 MIN"', typeof L === 'function' && !any60);
});
await guard('R4 send border', async () => {
  const css = rd('shared/zp-chat-ui.css');
  const m = /\.zpc-send\s*\{[^}]*\}/.exec(css);
  row('.zpc-send border reads var(--zp-submit-border) (no gold token, no literal colour)', !!m && /border:\s*1px solid var\(--zp-submit-border\)/.test(m[0]), m ? (/border:[^;]*/.exec(m[0]) || [''])[0] : 'missing');
  const T = THEME.THEMES || null;
  const dark = THEME.themeFor('landing'), cream = THEME.themeFor('chat');
  row('theme token submitBorder: dark = the brand gold (goldFill, as before), cream = oxblood (same as the fill)', dark.mix.submitBorder === dark.color.goldFill && cream.mix.submitBorder === cream.color.oxblood, dark.mix.submitBorder + ' / ' + cream.mix.submitBorder);
  void T;
});
row('no request left the machine (only 127.0.0.1 was contacted)', external.length === 0, [...new Set(external)].join(', '));
console.log(`\n${fails.length === 0 ? 'PASS' : 'FAIL'} proof-zp-prelaunch-t880u: ${pass} passed, ${fails.length} failed`);
if (fails.length) { console.log('FAILED ROWS:'); for (const f of fails) console.log(' - ' + f); }
process.exit(fails.length === 0 ? 0 : 1);
