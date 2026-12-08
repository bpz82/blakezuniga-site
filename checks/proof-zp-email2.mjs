#!/usr/bin/env node
// proof-zp-email2 (Blake t774u, Dec 3 2026): EMAIL 2, the acceptance email ("[name], Blake approved you!"). Node, browser-free.
// Contents, and NOTHING else visible: the gold title GIF, the h1 (Mission title font, same size as Email 1's name), four paragraphs
// (the first has the "24 hour link" anchor), Blake's signature image, and two pay buttons (labels from shared/zp-pay-config.js).
// One layout (emails/zp-approved.html) over the shared engine in emails/zp-24h-access.render.mjs. Every price, the trial hours and the
// subject have ONE owner each (pay config PLANS, ZP_OFFER.trialHours, VARIANTS.access.subject): the template has tokens only.
// Usage: node checks/proof-zp-email2.mjs [--root <dir>]   Exit 0 PASS, 1 FAIL.
// Fail-before: HEAD eeec3b1 (no zp-approved template / renderer / preview) exits 1 with the missing-file rows.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const imp = async (p, base = ROOT) => { try { return await import(pathToFileURL(path.join(base, p)).href + '?t=' + Date.now() + Math.random()); } catch (e) { return { __err: e }; } };

const TEMPLATE = 'emails/zp-approved.html';
const RENDER = 'emails/zp-approved.render.mjs';
const PREVIEW = 'emails/zp-approved-preview.html';
const E1_TEMPLATE = 'emails/zp-application-received.html';

// Blake t774u, copied exactly (typographic apostrophe U+2019 in Here’s)
const H1 = 'Alex, Blake approved you!';
// t784u retarget (Blake, one word): old bound P1 was '...just enter your email once it launches you to the login page.' ("once"); now "after". Still the exact sentence, required once.
const P1 = 'Here’s a 24 hour link to test it out, just enter your email after it launches you to the login page.';
const P2 = 'After the 24 hours is up, you can gain full access at $100 a month or $500 for a lifetime membership.';
const P3 = 'The buttons below let you pay in just a few clicks.';
const P4 = 'Thanks again,';
const LINK_TEXT = '24 hour link';
const TRIAL_LABEL = 'Start your 24-hour trial';   // pt880u (Blake): the big first button; built by the renderer from ZP_OFFER.trialHours
const SUBJECT = 'Your 24-hour access is ready';   // VARIANTS.access.subject (the 24h email's; UNCHANGED, not Email 2's)
// t786u (Blake): Email 2's own sender subject, owned by emails/zp-approved.render.mjs (mirrors Email 1). U+2019, same mark as "Here’s" in P1.
const E2_SUBJECT = 'You’re Approved for Zuniga Philosophy';
const TITLE_STACK = "'Zuniga Mission', 'Times New Roman', Times, serif";
const BODY_STACK = "'Times New Roman', Times, serif";
const PAPER = '#f8f5ee', INK = '#1d1a16';
const ACCESS = 'https://zp.example.test/zp-member/notes/?t=PLACEHOLDER-TOKEN-NOT-VALID';
const PAY_M = 'https://zp.example.test/api/zp-pay?p=PLACEHOLDER-PAY-MONTHLY-NOT-VALID.' + 'A'.repeat(43);   // t775u: the two pay buttons' own signed per-plan links (placeholders here)
const PAY_L = 'https://zp.example.test/api/zp-pay?p=PLACEHOLDER-PAY-LIFETIME-NOT-VALID.' + 'B'.repeat(43);
// t776u MEASUREMENT CHANGE (stricter pin + positive row; Blake t776u): the pin is recomputed after the ONE allowed edit (ZP_MAIL.linkOrigin -> the zp preview origin).
// Old bound: sha 'dfe85b8a3493efc629a18fc4fea3df6a7528d3396226009b32c45fa44d4861b3' (linkOrigin untouched, https://t640u-look.bz-zp-preview.pages.dev). Any OTHER edit still fails the pin.
// t640u MEASUREMENT CHANGE (Blake t640u: turn member-email sending ON on the verified updates.blakezuniga.com domain): the pin is recomputed. The ONLY intentional
// diffs vs the previous pin '2ea486f8215cb079fb44aec089774b54266ee36d419d0854320f713d186f72e3' are sending false -> true, live false -> true,
// fromLive null -> the updates.blakezuniga.com sender, plus the comment updates that say so. proof-zp-sending still pins those three values
// (and testRecipients, fromSandbox, apiUrl, env names) exactly; any OTHER edit to shared/zp-mail.js still fails this pin.
// go-live (b) MEASUREMENT CHANGE (operator-asked production fix, not t640u): the pin is recomputed. Old pin '5cc9ba3ae161fe42a8372438e0747eaf67fa84cc48171d0ecc571e04f2832146'.
// The ONLY intentional diffs vs the old file are three ADDITIONS: ZP_MAIL.linkOriginLive, ZP_MAIL.linkOriginEnvFlag (two new fields, each with a comment) and the exported pure
// function linkOriginFor(env) (+ its comment). Nothing else changes: linkOrigin (still asserted equal to the preview origin below), sending/live/fromLive/fromSandbox/testRecipients/
// every other field are byte-identical, and proof-zp-sending still pins them exactly. Any OTHER edit to shared/zp-mail.js still fails this pin. proof-zp-golive-link pins the new fields' values and linkOriginFor's behaviour.
const MAIL_SHA = 'd565f779b4c6ce5cd13b1b6794ad514b3b20f25b63a96ec20cb6c6fea7ccec79';   // pt880u RE-PIN (Blake approved Email 1 reply-to, scheduled trial-ending send: zp-mail.js gained replyTo / scheduledAt / cancelScheduled; old pin 7c6aab8709b1df8509aa91240e7f5e4ec4063791aba09e24e8ab529fd6d90e01). shared/zp-mail.js: t640u state + go-live (b) linkOriginLive / linkOriginEnvFlag / linkOriginFor; RE-PIN: linkOriginLive now reads shared/zp-origin.js (Blake OK 9:48 AM ET Dec 5 2026)
// (previous pin 5cc9ba3ae161fe42a8372438e0747eaf67fa84cc48171d0ecc571e04f2832146 = t640u: sending ON, live, fromLive set)
// (older pins: t787u 2ea486f8215cb079fb44aec089774b54266ee36d419d0854320f713d186f72e3 = sending off, welcomePath -> memberHomePath; before t787u 8147c8ce46d347780c161785e9af609c166abe8d108ed79eb68627f35bd0614c)
const LINK_ORIGIN = 'https://zp.bz-zp-preview.pages.dev';

let fails = 0, count = 0;
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log('\nFAIL proof-zp-email2: crashed'); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const section = (s) => console.log('\n--- ' + s);
const throws = (fn) => { try { fn(); return false; } catch (_) { return true; } };
const decode = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const plain = (s) => decode(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------------------------------------------------------------- 1. the files
section('1. the files exist');
t('the template exists (emails/zp-approved.html)', exists(TEMPLATE));
t('the renderer exists (emails/zp-approved.render.mjs)', exists(RENDER));
t('the preview exists at the clean path (emails/zp-approved-preview.html -> /emails/zp-approved-preview)', exists(PREVIEW));
t('the assets it reuses exist (signature PNG, Email 1 title GIF)', exists('assets/email/blake-signature.png') && exists('assets/email/zp-application-received-title.gif'));
t('Email 1 and the 24h email are kept (template, renderer, preview each)', ['emails/zp-24h-access.html', 'emails/zp-24h-access.render.mjs', 'emails/zp-24h-access-preview.html', E1_TEMPLATE, 'emails/zp-application-received.render.mjs', 'emails/zp-application-received-preview.html'].every(exists));

// ---------------------------------------------------------------- 2. the owners
section('2. the owners: pay config PLANS, ZP_OFFER.trialHours, VARIANTS.access.subject');
const PAYC = await imp('shared/zp-pay-config.js');
const OFFER = await imp('shared/zp-access-offer.js');
const ACC = await imp('emails/zp-24h-access.render.mjs');
const TH = await imp('shared/zp-theme.js');
const MAIL = await imp('shared/zp-mail.js');
const RN = await imp(RENDER);
const RN1 = await imp('emails/zp-application-received.render.mjs');
const PERS = await imp('shared/zp-email-personalize.js');
const tpl = rd(TEMPLATE);
const tpl1 = rd(E1_TEMPLATE);
if (!PAYC.__err) {
  const m = PAYC.PLANS.monthly, l = PAYC.PLANS.lifetime;
  t('PLANS monthly = 10000 usd recurring month (subscription)', m.amountCents === 10000 && m.currency === 'usd' && m.recurring === 'month' && m.mode === 'subscription');
  t('PLANS lifetime = 50000 usd one-time (payment)', l.amountCents === 50000 && l.currency === 'usd' && l.recurring === null && l.mode === 'payment');
  t('the pay config exports the bare-amount helper priceAmount(id) next to priceLabel / joinLabel ("$100", "$500")', typeof PAYC.priceAmount === 'function' && PAYC.priceAmount('monthly') === '$100' && PAYC.priceAmount('lifetime') === '$500' && PAYC.priceAmount('nope') === '');
  t('the existing exports are unchanged: priceLabel / joinLabel values', PAYC.priceLabel('monthly') === '$100 a month' && PAYC.priceLabel('lifetime') === '$500 lifetime' && PAYC.joinLabel('monthly') === 'Join Monthly - $100' && PAYC.joinLabel('lifetime') === 'Join Lifetime - $500');
} else t('shared/zp-pay-config.js imports', false, String(PAYC.__err.message));
t('ZP_OFFER.trialHours is 24 (the one owner)', !OFFER.__err && OFFER.ZP_OFFER.trialHours === 24);

// ---------------------------------------------------------------- 3. the renderer
section('3. the renderer fills every token and fails closed');
let html = '';
const OPTS = { accessUrl: ACCESS, payUrls: { monthly: PAY_M, lifetime: PAY_L } };
if (RN.__err || !RN.renderApproved) {
  t('emails/zp-approved.render.mjs imports in Node (renderApproved)', false, RN.__err ? String(RN.__err.message) : 'no export');
} else {
  t('the renderer imports in Node', true);
  html = RN.renderApproved(tpl, { name: 'alex', email: 'alex@example.com' }, OPTS);
  t('the rendered email has no unfilled {{token}}', !/\{\{|\}\}/.test(html));
  t('every token the template uses is in the shared token list (TOKEN_TYPES)', !ACC.__err && ACC.tokensIn(tpl).every((k) => Object.prototype.hasOwnProperty.call(ACC.TOKEN_TYPES, k)), ACC.tokensIn(tpl).join(', '));
  t('the renderer reuses the one substitution engine (renderAccessEmail; no second copy of the fill code)', /renderAccessEmail/.test(rd(RENDER)) && !/TOKEN_RE|\{\{\(|escapeHtml\s*\(/.test(rd(RENDER)));
  t('an unknown token in the template throws', throws(() => RN.renderApproved(tpl + '<p>{{nope}}</p>', { name: 'Alex' }, OPTS)));
  t('a template token with no value throws (missing value)', throws(() => RN.renderApproved(tpl + '<p>{{personal_line}}</p>', { name: 'Alex' }, OPTS)));
  t('a refused URL throws (javascript: access url)', throws(() => RN.renderApproved(tpl, { name: 'Alex' }, { accessUrl: 'javascript:alert(1)' })));
  t('a URL with a quote in it throws (no attribute breakout)', throws(() => RN.renderApproved(tpl, { name: 'Alex' }, { accessUrl: 'https://example.com/a" onclick="x' })));
  t('a refused image URL throws (javascript: hero, data: signature)', throws(() => RN.renderApproved(tpl, { name: 'Alex' }, { ...OPTS, heroUrl: 'javascript:alert(1)' })) && throws(() => RN.renderApproved(tpl, { name: 'Alex' }, { ...OPTS, signatureUrl: 'data:image/png;base64,AAAA' })));
  t('the new tokens are added to TOKEN_TYPES additively as text (price_monthly, price_lifetime, join_monthly_label, join_lifetime_label)', !ACC.__err && ['price_monthly', 'price_lifetime', 'join_monthly_label', 'join_lifetime_label'].every((k) => ACC.TOKEN_TYPES[k] === 'text'));
}

// ---------------------------------------------------------------- 4. the copy
section('4. the copy: h1, four paragraphs, nothing else visible');
const blocks = [...html.matchAll(/<(h1|p)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({ tag: m[1], attrs: m[2], inner: m[3], text: plain(m[3]) }));
t('exactly five text blocks: one h1, then four paragraphs', blocks.length === 5 && blocks[0].tag === 'h1' && blocks.slice(1).every((b) => b.tag === 'p'), blocks.map((b) => b.tag).join(','));
t('the h1 is the whole line "Alex, Blake approved you!" (one h1)', blocks[0] && blocks[0].text === H1 && (html.match(/<h1\b/g) || []).length === 1, blocks[0] && blocks[0].text);
t('paragraph 1 is exact (plain text, link tags removed)', blocks[1] && blocks[1].text === P1, blocks[1] && blocks[1].text);
t('paragraph 2 is exact (prices and hours from the owners)', blocks[2] && blocks[2].text === P2, blocks[2] && blocks[2].text);
t('paragraph 3 is exact', blocks[3] && blocks[3].text === P3, blocks[3] && blocks[3].text);
t('paragraph 4 is exact ("Thanks again,")', blocks[4] && blocks[4].text === P4, blocks[4] && blocks[4].text);
t('the apostrophe in "Here’s" is the typographic U+2019 (not U+0027)', !!blocks[1] && blocks[1].text.startsWith('Here’s a ') && !blocks[1].text.includes("'"));
for (const i of [1, 2, 3]) {
  const m = blocks[i] && /margin:\s*0 0 (\d+)px 0/.exec(blocks[i].attrs);
  t(`a blank line between paragraph ${i} and ${i + 1} (bottom margin >= 18 px)`, !!m && Number(m[1]) >= 18, m ? m[1] + 'px' : 'no margin');
}
{
  const visible = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<title>[\s\S]*?<\/title>/i, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<img\b[^>]*>/gi, '');
  const text = plain(visible);
  const want = [H1, P1, P2, P3, P4, TRIAL_LABEL, 'Join Monthly - $100', 'Join Lifetime - $500'].join(' ');
  t('the visible text is exactly: the h1, the four paragraphs, the trial button label, the two pay button labels (nothing else) (pt880u)', text === want, text.slice(0, 200));
}
{
  const nameH = (n) => { const m = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(RN.renderApproved(tpl, n === null ? {} : { name: n }, OPTS)); return m ? plain(m[1]) : null; };
  if (RN.renderApproved) {
    t('the name is the first name from the form: "MARIA SANTOS" -> "Maria, Blake approved you!"', nameH('MARIA SANTOS') === 'Maria, Blake approved you!', String(nameH('MARIA SANTOS')));
    t('a lower-case name is capitalised: "sam"', nameH('sam') === 'Sam, Blake approved you!');
    t('no name falls back like Email 1 does (PERSONALIZE.firstNameFallback), not an empty greeting', !PERS.__err && nameH('') === PERS.PERSONALIZE.firstNameFallback + ', Blake approved you!' && nameH(null) === nameH(''), String(nameH('')));
    const raw = RN.renderApproved(tpl, { name: '<b>Bob</b>' }, OPTS);
    t('escaping: a name with <b> never becomes markup (no <b> in the output)', !/<b>|<\/b>/i.test(raw));
    const ap = RN.renderApproved(tpl, { name: "O'Brien" }, OPTS);
    t("escaping: a name with an apostrophe is attribute/HTML-escaped (O&#39;Brien in the markup, O'Brien as text)", ap.includes('O&#39;Brien, Blake approved you!') && /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(ap) && plain(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(ap)[1]) === "O'Brien, Blake approved you!");
  }
}

// ---------------------------------------------------------------- 5. links and buttons
section('5. the "24 hour link" anchor and the two pay buttons');
{
  const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ attrs: m[1], text: plain(m[2]), href: decode((/\bhref="([^"]*)"/.exec(m[1]) || [])[1] || '') }));
  t('exactly three links in the email: the trial button and the two pay buttons (t884u: the "24 hour link" words are plain text, not an anchor)', anchors.length === 3, String(anchors.length));
  t('the "24 hour link" anchor is inside paragraph 1 and its text is "24 hour link"', !anchors.some((a) => a.text === LINK_TEXT) && blocks[1] && blocks[1].inner.includes(LINK_TEXT) && !/<a\b/.test(blocks[1].inner));   // t884u RETARGET (Blake Dec 8: "Remove the hyper link on the words 24 hrs"): the words stay in paragraph 1 as PLAIN text, no anchor; the trial button is the only trial link
  t('the "24 hour link" anchor points to the access url', anchors[0] && anchors[0].href === ACCESS, anchors[0] && anchors[0].href);
  t('the trial button (link 1) points to the access url, its text is "Start your 24-hour trial" and it is built from ZP_OFFER.trialHours (pt880u; t884u: now link 1)', !!anchors[0] && anchors[0].href === ACCESS && anchors[0].text === TRIAL_LABEL && !OFFER.__err && anchors[0].text === `Start your ${OFFER.ZP_OFFER.trialHours}-hour trial`, anchors[0] && anchors[0].text);
  // t775u MEASUREMENT CHANGE (Blake t775u; stricter, old bound: "both buttons link to the access url (the 24 h welcome link)"): each button now has its OWN signed pay link.
  t('Join Monthly links to pay_monthly_url and Join Lifetime to pay_lifetime_url (not the access url)', anchors.length === 3 && anchors[1].href === PAY_M && anchors[2].href === PAY_L, anchors.slice(1).map((a) => a.href).join(' | '));
  t('the two pay buttons differ from each other and from the access url; the access url is used by the trial button only (once; t884u: the "24 hour link" words carry no url)', anchors.length === 3 && new Set(anchors.map((a) => a.href)).size === 3 && html.split(ACCESS).length === 2 && anchors.filter((a) => a.href === ACCESS).length === 1 && html.split(PAY_M).length === 2 && html.split(PAY_L).length === 2);
  t('the pay buttons do not carry the 24 h access token (no ?t= on a button, no welcome path on a button)', anchors.length === 3 && anchors.slice(1).every((a) => !/[?&]t=|welcome|zp-member\/notes/.test(a.href) && /\/api\/zp-pay\?p=/.test(a.href)));
  { const dflt = RN.renderApproved(tpl, { name: 'Alex' }, { accessUrl: ACCESS }); const hs = [...dflt.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((m) => decode(m[1]));
    t('with no payUrls the preview defaults are PLACEHOLDER pay links with the real path shape (two different, not the access url, clearly not valid)', hs.length === 3 && hs[1] !== hs[2] && hs[0] === ACCESS && hs.slice(1).every((h) => /\/api\/zp-pay\?p=PLACEHOLDER-PAY-TOKEN-NOT-VALID-[A-Z]+\.[A-Za-z0-9_-]{43}$/.test(h) && h !== ACCESS), hs.slice(1).join(' | ')); }
  if (!PAYC.__err) {
    t('pay button 1 (link 2) text equals joinLabel("monthly") ("Join Monthly - $100") (pt880u: shifted by the trial button; t884u: link 2)', anchors[1] && anchors[1].text === PAYC.joinLabel('monthly'), anchors[1] && anchors[1].text);
    t('pay button 2 (link 3) text equals joinLabel("lifetime") ("Join Lifetime - $500") (pt880u: shifted by the trial button; t884u: link 3)', anchors[2] && anchors[2].text === PAYC.joinLabel('lifetime'), anchors[2] && anchors[2].text);
  }
  const btn = anchors;   // t884u: with the "24 hour link" words plain text, all three anchors ARE the buttons, in order: trial button, Join Monthly, Join Lifetime
  const OXB = TH.__err ? '' : TH.themeFor('email').color.oxblood, ON_OXB = TH.__err ? '' : TH.themeFor('email').color.onOxblood;
  t('buttons are pills (border-radius 999px), on_oxblood text on an OXBLOOD fill (bgcolor + background-color; both from themeFor("email").color), Times bold (pt880u: was paper on ink)', btn.length === 3 && /^#[0-9a-f]{6}$/i.test(OXB) && /^#[0-9a-f]{6}$/i.test(ON_OXB) && btn.every((a) => /border-radius:\s*999px/.test(a.attrs) && new RegExp('color:\\s*' + ON_OXB, 'i').test(a.attrs) && /font-weight:\s*bold/.test(a.attrs) && a.attrs.includes('font-family: ' + BODY_STACK)) && (html.match(new RegExp('<td[^>]*bgcolor="' + OXB + '"[^>]*background-color:\\s*' + OXB, 'gi')) || []).length === 3);
  t('the trial button is the big one (font-size 22px, display:block, full-width table) and the two pay buttons are smaller (15px) and sit under it (pt880u)', btn.length === 3 && /font-size:\s*22px/.test(btn[0].attrs) && /display:\s*block/.test(btn[0].attrs) && btn.slice(1).every((a) => /font-size:\s*15px/.test(a.attrs)) && html.indexOf(PAY_M) > html.indexOf('zp-btn-main'));
  t('the buttons are table-based (each in its own role=presentation table) and share the .zp-btn class of the old 24h template', btn.length === 3 && btn.every((a) => /class="zp-btn( zp-btn-main)?"/.test(a.attrs)) && (html.match(/<table\b[^>]*>/gi) || []).every((x) => /role="presentation"/.test(x)));
  t('the buttons come after the signature (pay buttons below)', html.indexOf('blake-signature.png') > 0 && html.indexOf('blake-signature.png') < html.indexOf('class="zp-btn"'));
  t('no javascript:/data: link, no script, no form, no JS event attributes, no flex / grid', !/href="\s*(javascript|data):/i.test(html) && !/<script|<form|<button|<input/i.test(html) && !/\son[a-z]+\s*=/i.test(html) && !/\b(flex|grid)\b/i.test(html.replace(/<style[\s\S]*?<\/style>/g, '')));
}

// ---------------------------------------------------------------- 6. prices: tokens only, they follow the owner
section('6. prices and hours: tokens only in the template; the render follows PLANS (scratch copy in /tmp)');
{
  const code = tpl;   // raw, comments included
  t('the template has no digit-dollar literal ($ followed by a digit) and no price number (100 / 500)', !/\$\s?\d/.test(code) && !/(?<![\d.])(100|500)(?![\d%])/.test(code), (code.match(/\$\s?\d|(?<![\d.])(100|500)(?![\d%])/g) || []).join(','));   // "100%" (a CSS width) is not a price
  // pt880u: the new template's explanatory HTML comment says "the 24-hour trial"; the markup (comments removed) must hold no 24 literal: the hours come from {{trial_hours}} and the trial button label from the renderer
  t('the template markup (HTML comments removed) has no 24 literal (the hours come from {{trial_hours}}, the trial button label from {{trial_button_label}})', !/\b24\b/.test(code.replace(/<!--[\s\S]*?-->/g, '')) && code.includes('{{trial_button_label}}'));
  t('the template uses the tokens: price_monthly, price_lifetime, join_monthly_label, join_lifetime_label, trial_hours, access_url, pay_monthly_url, pay_lifetime_url', ['price_monthly', 'price_lifetime', 'join_monthly_label', 'join_lifetime_label', 'trial_hours', 'access_url', 'pay_monthly_url', 'pay_lifetime_url'].every((k) => tpl.includes('{{' + k + '}}')));
  const rcode = rd(RENDER).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
  t('the renderer has no price literal, no 24 literal and no typed button label (all imported from the owners)', !/\$\s?\d|\b(100|500|10000|50000|24)\b/.test(rcode) && !/Join (Monthly|Lifetime)/.test(rcode));
  t('the price tokens come from the pay config helper (priceAmount / joinLabel imports; no second money formatter)', /priceAmount/.test(rcode) && /joinLabel/.test(rcode) && /zp-pay-config\.js/.test(rcode) && !/toFixed|cents\s*\/\s*100|Intl\.NumberFormat/.test(rcode));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-email2-plant-'));
  try {
    for (const d of ['shared', 'emails']) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
    const cfgP = path.join(tmp, 'shared/zp-pay-config.js');
    const cfg = fs.readFileSync(cfgP, 'utf8');
    fs.writeFileSync(cfgP, cfg.replace('amountCents: 10000', 'amountCents: 12300').replace('amountCents: 50000', 'amountCents: 77700'));
    const offP = path.join(tmp, 'shared/zp-access-offer.js');
    fs.writeFileSync(offP, fs.readFileSync(offP, 'utf8').replace('trialHours: 24,', 'trialHours: 36,'));
    const R2 = await imp(RENDER, tmp);
    if (R2.__err || !R2.renderApproved) t('the scratch copy renders', false, R2.__err ? String(R2.__err.message) : 'no export');
    else {
      const h2 = R2.renderApproved(tpl, { name: 'Alex' }, OPTS);
      const txt = plain(h2.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<img\b[^>]*>/gi, ''));
      t('PLANS changed to 12300 / 77700 -> the sentence says $123 and $777 and the buttons say Join Monthly - $123 / Join Lifetime - $777', txt.includes('at $123 a month or $777 for a lifetime') && txt.includes('Join Monthly - $123') && txt.includes('Join Lifetime - $777') && !/\$100|\$500/.test(txt), txt.slice(0, 220));
      t('ZP_OFFER.trialHours changed to 36 -> "36 hour link" and "After the 36 hours"', txt.includes('Here’s a 36 hour link to test') && txt.includes('After the 36 hours is up'));
      // t786u retarget. Old bound: R2.subject() === 'Your 36-hour access is ready' (Email 2 followed VARIANTS.access). New: Email 2 subject() does NOT follow trialHours; VARIANTS.access still does.
      const A2 = await imp('emails/zp-24h-access.render.mjs', tmp);
      t('trialHours 36 does NOT change Email 2 subject() (still the t786u string)', R2.subject() === E2_SUBJECT, String(R2.subject()));
      t('trialHours 36: VARIANTS.access / subjectFor("access") on the scratch copy still becomes "Your 36-hour access is ready"', !A2.__err && A2.subjectFor('access') === 'Your 36-hour access is ready' && A2.VARIANTS.access.subject === 'Your 36-hour access is ready' && R2.subject() !== A2.subjectFor('access'));
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ---------------------------------------------------------------- 7. the look: same top and h1 as Email 1
section('7. the look: Email 1 top (GIF), h1 style equal to Email 1, fonts, signature markup equal to Email 1');
{
  const html1 = !RN1.__err && RN1.renderApplicationReceived ? RN1.renderApplicationReceived(tpl1, { name: 'Alex' }) : '';
  const styleOf = (h, tag) => { const m = new RegExp('<' + tag + '\\b[^>]*\\bstyle="([^"]*)"').exec(h); return m ? m[1] : null; };
  const defaultHtml = RN.renderApproved ? RN.renderApproved(tpl, { name: 'Alex' }) : '';
  const h1s = styleOf(html, 'h1');
  t('the h1 style equals Email 1\'s h1 style, byte for byte (34px / 40px, title stack)', !!h1s && h1s === styleOf(html1, 'h1') && /font-size:\s*34px/.test(h1s) && /line-height:\s*40px/.test(h1s) && h1s.includes('font-family: ' + TITLE_STACK), h1s || 'none');
  const sigOf = (h) => (h.match(/<img\b[^>]*blake-signature\.png[^>]*>/) || [''])[0];
  t('the signature img markup equals Email 1\'s (same src, size 220 x 54, alt "Blake Zuniga", style)', !!sigOf(defaultHtml) && sigOf(defaultHtml) === sigOf(html1) && /width="220"/.test(sigOf(defaultHtml)) && /height="54"/.test(sigOf(defaultHtml)) && /alt="Blake Zuniga"/.test(sigOf(defaultHtml)));
  const heroOf = (h) => (h.match(/<img\b[^>]*zp-application-received-title\.gif[^>]*>/) || [''])[0];
  t('the gold title GIF at the top is Email 1\'s (same img markup, shown at 300 px, not a link)', !!heroOf(defaultHtml) && heroOf(defaultHtml) === heroOf(html1) && !/<a\b[^>]*>\s*<img/.test(html));
  t('the hero comes from Email 1\'s renderer (HERO imported, not copied)', /zp-application-received\.render\.mjs/.test(rd(RENDER)) && /\bHERO\b/.test(rd(RENDER)) && !/zp-application-received-title\.gif/.test(rd(RENDER)));
  t('the two images are the GIF then the signature (two images in all)', (html.match(/<img\b/g) || []).length === 2 && html.indexOf('zp-application-received-title.gif') < html.indexOf('blake-signature.png'));
  const fam = [];
  for (const m of html.matchAll(/<([a-z0-9]+)\b([^>]*)>/gi)) {
    const style = /style="([^"]*)"/i.exec(m[2]);
    const ff = style && /font-family:\s*([^;"]+)/i.exec(style[1]);
    if (ff) fam.push({ tag: m[1].toLowerCase(), value: ff[1].trim() });
  }
  t('every font-family is one of the two theme stacks; Mission only on the h1; Times everywhere else', fam.length > 0 && fam.every((f) => f.value === TITLE_STACK || f.value === BODY_STACK) && fam.filter((f) => f.value === TITLE_STACK).every((f) => f.tag === 'h1') && fam.some((f) => f.tag === 'h1' && f.value === TITLE_STACK), [...new Set(fam.map((f) => f.value))].join(' | '));
  t('the @font-face is the Mission family from the theme woff2', /@font-face\s*\{\s*font-family:\s*'Zuniga Mission'/.test(html) && /ZunigaMission-Regular-v3\.woff2/.test(html));
  t('body text is 18px / 27px Times in ink, same as Email 1', blocks.slice(1).every((b) => /font-size:\s*18px/.test(b.attrs) && /line-height:\s*27px/.test(b.attrs) && b.attrs.includes('font-family: ' + BODY_STACK)));
  t('the template has no colour or font literal (every colour and font is a token)', !/#[0-9a-fA-F]{3,6}\b|rgba?\(|font-family:(?!\s*'?\{\{)/.test(tpl.replace(/<!--[\s\S]*?-->/g, '')));
  if (!TH.__err) {
    const E = TH.themeFor('email');
    t('light paper, dark ink from shared/zp-theme.js (surface email): #f8f5ee / #1d1a16, contrast >= 4.5', E.name === 'light' && E.color.paper === PAPER && E.color.ink === INK && html.includes('background-color: ' + PAPER) && html.includes('color: ' + INK) && TH.contrast(INK, PAPER) >= 4.5);
    t('no dark surface colour in the email (no #000000, #0a0a0d, #0b0b0e, #121217)', !/#000000|#0a0a0d|#0b0b0e|#121217/i.test(html));
  }
  t('no footer, no unsubscribe, no view-in-browser, no hero tagline in the output', !/unsubscribe|view in browser|footer|postal/i.test(html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '')));
}

// ---------------------------------------------------------------- 8. subject
section('8. the subject (t786u): Email 2 owns "You’re Approved for Zuniga Philosophy"; the 24h subject is unchanged');
// t786u MEASUREMENT CHANGE (Blake). Old bound, in full:
//   - subject() === subjectFor("access") === VARIANTS.access.subject === "Your 24-hour access is ready"
//   - the subject string not retyped, "imported" via subjectFor (renderer had to contain subjectFor)
//   - the 36-hour scratch subject() === "Your 36-hour access is ready" (section 6)
//   - the template AND the preview carry no "subject" word
// New bound (not looser; stricter where the preview now shows it): the rows below.
{
  const rsrc = rd(RENDER), tsrc = rd(TEMPLATE), psrc = rd(PREVIEW), a24 = rd('emails/zp-24h-access.render.mjs');
  const cnt = (s, needle) => s.split(needle).length - 1;
  const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  t('Email 2 SUBJECT is exactly "You’re Approved for Zuniga Philosophy" (U+2019)', !RN.__err && RN.SUBJECT === E2_SUBJECT && E2_SUBJECT.codePointAt(3) === 0x2019, String(RN.SUBJECT));
  t('subject() is a zero-arg function that returns SUBJECT', !RN.__err && typeof RN.subject === 'function' && RN.subject.length === 0 && RN.subject() === RN.SUBJECT);
  t('VARIANTS.access.subject is "Your 24-hour access is ready" (UNCHANGED) and subjectFor("access") returns it', !ACC.__err && ACC.VARIANTS.access.subject === SUBJECT && ACC.subjectFor('access') === SUBJECT);
  t('Email 2 subject() is NOT the access subject (no longer subjectFor("access"))', !RN.__err && !ACC.__err && RN.subject() !== ACC.subjectFor('access'));
  t('the string is typed once, in the owner (the renderer); not in the template, the preview or the 24h renderer', cnt(rsrc, E2_SUBJECT) === 1 && cnt(tsrc, E2_SUBJECT) === 0 && cnt(psrc, E2_SUBJECT) === 0 && cnt(a24, E2_SUBJECT) === 0 && !/Approved for Zuniga/.test(psrc + tsrc + a24));
  t('the renderer code no longer calls subjectFor (the 24h subject is not Email 2\'s owner)', !/subjectFor/.test(code(rsrc)));
  t('the template has no subject line and no "subject" word (comments included)', !/subject/i.test(tsrc));
  t('the preview chrome shows the subject via the imported subject(): imports it, assigns textContent, once, no literal, no window global', /import\s*\{[^}]*\bsubject\b[^}]*\}\s*from\s*'\.\/zp-approved\.render\.mjs'/.test(psrc) && cnt(psrc, 'subject()') === 1 && /id="zpx-subject"/.test(psrc) && /getElementById\('zpx-subject'\)\.textContent\s*=\s*subject\(\)/.test(psrc) && !/window\.__/.test(psrc));
}

// ---------------------------------------------------------------- 9. plain text
section('9. the plain-text alternative: built from the same values, the same sentences');
if (RN.buildApprovedText) {
  const text = RN.buildApprovedText(tpl, { name: 'alex' }, OPTS);
  const lines = text.split('\n');
  t('the plain text has the h1 and the four paragraphs, exact, in order', [H1, P1, P2, P3, P4].every((s) => lines.includes(s)) && [H1, P1, P2, P3, P4].map((s) => lines.indexOf(s)).every((v, i, a) => i === 0 || v > a[i - 1]), lines.slice(0, 8).join(' | '));
  // t775u MEASUREMENT CHANGE (stricter; old bound: both Join lines ended with the access url): each Join line ends with its own pay url.
  t('the plain text carries the three links as "label: url": the 24 hour link -> access url, Join Monthly -> pay_monthly_url, Join Lifetime -> pay_lifetime_url', lines.includes('Start your 24-hour trial: ' + ACCESS) && !lines.some((l) => l.startsWith(LINK_TEXT + ': ')) && lines.includes('Join Monthly - $100: ' + PAY_M) && lines.includes('Join Lifetime - $500: ' + PAY_L) && !lines.includes('Join Monthly - $100: ' + ACCESS) && !lines.includes('Join Lifetime - $500: ' + ACCESS));
  t('the plain text has no HTML, no entities and no unfilled token', !/<[a-z/][^>]*>|&#?\w+;|\{\{|\}\}/i.test(text));
  t('the plain-text builder fails closed (a refused url throws)', throws(() => RN.buildApprovedText(tpl, { name: 'Alex' }, { accessUrl: 'javascript:alert(1)' })));
} else t('buildApprovedText is exported', false);

// ---------------------------------------------------------------- 10. the preview
section('10. the preview: the theme installed, Alex placeholder, one fetch, sandboxed iframe');
const pre = rd(PREVIEW);
t('the preview fetches the approved template and renders it through renderApproved', /fetch\('zp-approved\.html'/.test(pre) && /renderApproved/.test(pre) && /from '\.\/zp-approved\.render\.mjs'/.test(pre));
t("the preview installs the light email theme (installTheme(document, { surface: 'email' }))", /installTheme\(document, \{ surface: 'email' \}\)/.test(pre));
{
  const m = /<style id="zp-theme-tokens">([\s\S]*?)<\/style>/.exec(pre);
  t("the static token node in the preview equals themeCss({ surface: 'email' }) (one value, one owner)", !!m && !TH.__err && m[1].trim() === TH.themeCss({ surface: 'email' }).trim());
}
t('the preview greets the placeholder Alex and is marked "PREVIEW - placeholders, not sent"', /name:\s*'Alex'/.test(pre) && /PREVIEW - placeholders, not sent/.test(pre));
t('the preview shows the email in a sandboxed iframe (sandbox="allow-same-origin", no scripts)', /<iframe[^>]*sandbox="allow-same-origin"/.test(pre) && !/allow-scripts/.test(pre));
t('the preview makes one fetch only (its own template; no outside request)', (pre.match(/fetch\(/g) || []).length === 1 && !/XMLHttpRequest|sendBeacon|WebSocket|EventSource/.test(pre));
t('the preview (a page) has no colour literal in its own script or chrome (only the generated token node)', !/#[0-9a-fA-F]{6}\b|rgba?\(/.test(pre.replace(/<style id="zp-theme-tokens">[\s\S]*?<\/style>/, '')));

// ---------------------------------------------------------------- 11. nothing sent, no globals, boundaries
section('11. sending is ON (t640u); renderer is pure; no window.__ globals');
{
  const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'shared/zp-mail.js'))).digest('hex');
  t('ZP_MAIL.sending is true and live is true and fromLive is the updates.blakezuniga.com sender (t640u shipped state)', !MAIL.__err && MAIL.ZP_MAIL && MAIL.ZP_MAIL.sending === true && MAIL.ZP_MAIL.live === true && MAIL.ZP_MAIL.fromLive === 'Zuniga Philosophy <notes@updates.blakezuniga.com>');
  t('ZP_MAIL.linkOrigin === the zp preview origin exactly (t776u), and no t640u-look host remains in shared/zp-mail.js', !MAIL.__err && MAIL.ZP_MAIL.linkOrigin === LINK_ORIGIN && !/t640u-look/.test(rd('shared/zp-mail.js')), MAIL.ZP_MAIL && MAIL.ZP_MAIL.linkOrigin);
  t('shared/zp-mail.js matches its sha256 pin (t640u re-pin: sending/live/fromLive flipped ON plus comments; t787u: welcomePath -> memberHomePath; t776u: linkOrigin; go-live b: linkOriginLive / linkOriginEnvFlag / linkOriginFor added)', sha === MAIL_SHA, sha);
  const r = rd(RENDER);
  t('the renderer sends nothing and imports no node:fs / DOM / network (no node: import, document, window, fetch, XMLHttpRequest, sendMail, deliverEmail, process)', !/from\s+'node:|require\(|\bdocument\b|\bwindow\b|\bfetch\s*\(|XMLHttpRequest|sendMail|deliverEmail|api\.resend|Authorization|\bprocess\./.test(r));
  t('the preview and the template send nothing (no sendMail / deliverEmail / provider URL / Authorization)', [PREVIEW, TEMPLATE].every((f) => !/sendMail|deliverEmail|api\.resend|Authorization/.test(rd(f))));
  t('no new window.__ global in the renderer, the template or the preview', [RENDER, TEMPLATE, PREVIEW].every((f) => !/window\.__/.test(rd(f))));
  t('the preview assigns no window property (no global of any name)', !/window\.[A-Za-z_$][\w$]*\s*=/.test(pre));
  t('the shared engine file emails/zp-24h-access.render.mjs defines no approved-email copy (the sentences live in the template only)', !/approved you|Thanks again|full access at/.test(rd('emails/zp-24h-access.render.mjs')) && !/approved you|Thanks again|full access at|lifetime membership/.test(rd(RENDER)));
  const all = [TEMPLATE, RENDER, PREVIEW, 'emails/zp-24h-access.render.mjs', 'shared/zp-email-personalize.js', 'shared/zp-mail.js', 'shared/zp-deliver.js', 'shared/zp-pay-config.js'];
  const n = (s) => all.reduce((a, f) => a + rd(f).split(s).length - 1, 0);
  t('each approved-email sentence is typed once (the template): "Blake approved you!", "test it out, just enter", "lifetime membership.", "just a few clicks.", "Thanks again,"', ['Blake approved you!', 'to test it out, just enter your email', 'for a lifetime membership.', 'just a few clicks.', 'Thanks again,'].every((s) => n(s) === 1));
}

console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-email2: ${count - fails}/${count} checks passed`);
process.exit(fails ? 1 : 0);
