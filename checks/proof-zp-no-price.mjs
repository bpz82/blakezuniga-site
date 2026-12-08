#!/usr/bin/env node
// proof-zp-no-price (t728u, Blake t728u Dec 3 2026 5:09 AM ET, correction (7): "NO PRICES before the email"). Node, browser-free.
// The applicant sees the landing page and the Apply for Access form BEFORE any email. Nothing they see may carry a price or a plan.
// Prices live in the email (emails/zp-24h-access.render.mjs, via shared/zp-access-prices.js) and on the welcome page the email links
// to (zuniga-philosophy/welcome/index.html: after the email, allowed to keep its offer line).
//
// Protects:
//  1. The STATIC IMPORT CLOSURE of zuniga-philosophy/index.html (the landing HTML, its CSS, zp-landing.js and every relative module it
//     imports, including shared/zp-apply-form.js and everything that form imports) contains NO price text, raw (comments included):
//     /\$\s?\d/, /\b(lifetime|monthly|per month|a month|\/mo)\b/i, /\b(100|500)\s*(usd|dollars)/i, and no lifetimeUsd / monthlyUsd.
//  2. functions/api/zp-apply.js and functions/api/zp-access.js (the answers the applicant reads) contain no price text.
//  3. The apply form's strings (every value of its COPY, the offer line from shared/zp-access-offer.js, and the success message) contain
//     no price text. The form's own copy is read from its exports (APPLY_COPY, offerLine()), the way proof-zp-apply-shell reads them.
//  4. Prices are kept in the email: the rendered access email (SAMPLE, both variants) carries the price line from pricingLine() and the
//     welcome page keeps its offer line (priceOfferLine()).
// Usage: node checks/proof-zp-no-price.mjs [--root <dir>]   Exit 0 PASS, 1 FAIL.
// Fail-before: the current uncommitted tree (zp-access-offer.js still holds 500 / 100) and the 425fad4 snapshot both exit 1 (logs in
// .t727u-notes/). Pass-after: exit 0.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const imp = async (p) => { try { return await import(pathToFileURL(path.join(ROOT, p)).href + '?t=' + Date.now()); } catch (e) { return { __err: e }; } };

let fails = 0, count = 0;
// a crash inside a section is a FAIL (never a silent pass): the message is printed and the exit is 1
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log(`\nFAIL proof-zp-no-price: crashed`); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const section = (s) => console.log('\n--- ' + s);

// raw text, comments included: a price in a comment is still text in the module
const PRICE = [
  ['a dollar amount ($ + digit)', /\$\s?\d/],
  ['a plan / cadence word (lifetime, monthly, per month, a month, /mo)', /\b(lifetime|monthly|per month|a month|\/mo)\b/i],
  ['a number + usd / dollars', /\b(100|500)\s*(usd|dollars)/i],
  ['a price identifier (lifetimeUsd / monthlyUsd)', /\blifetimeUsd\b|\bmonthlyUsd\b/],
];
const priceHits = (s) => PRICE.filter(([, re]) => re.test(s)).map(([n]) => n);
// pt880u RETARGET (Blake Dec 8 2026, REVERSES t728u for the apply form: "ONE small price line under the consent line"). The apply form now imports the price owner
// chain, so those modules are in the cover closure. Price text and trial words are allowed ONLY in this exact set (the form and the owners it reads its numbers from);
// every OTHER file of the closure (landing html / css / js, theme, validate, email-check, personalize, signin form + paths, origin ...) stays price-free and trial-free.
const OWNERS = new Set(['shared/zp-apply-form.js', 'shared/zp-access-prices.js', 'shared/zp-access-offer.js', 'shared/zp-pay-config.js', 'shared/zp-mail.js']);
const PRICE_LINE = '$100 a month or $500 for life. Approved applicants get 24 hours free first.';

// ---------------------------------------------------------------- 1. the static import closure of the landing page
section('1. static import closure of zuniga-philosophy/index.html: no price text anywhere in it');
const closure = new Set();
const scanText = (rel) => rd(rel);   // (t791u: the sign-in form has no zp-join edge, so the closure walk needs no exception)
const SPEC_RE = /(?:\bimport\s*\(\s*|\bfrom\s+|^\s*import\s+)['"]([^'"]+)['"]/gm;
function visit(rel) {
  if (closure.has(rel) || !exists(rel)) return;
  closure.add(rel);
  if (!/\.(m?js)$/.test(rel)) return;
  const dir = path.posix.dirname(rel);
  for (const m of scanText(rel).matchAll(SPEC_RE)) {
    const s = m[1];
    if (!s.startsWith('.')) continue;                     // bare specifiers (three) are CDN code, not ZP text
    visit(path.posix.normalize(path.posix.join(dir, s)));
  }
}
const page = 'zuniga-philosophy/index.html';
const html = rd(page);
t(page + ' exists', exists(page));
for (const m of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)) {
  const u = m[1];
  if (/^https?:|^data:/.test(u) || u.startsWith('../assets/')) continue;   // CDN and binary assets (text-free)
  const rel = path.posix.normalize(path.posix.join('zuniga-philosophy', u));
  if (/\.(m?js|css)$/.test(rel)) visit(rel);
}
const inline = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
for (const m of inline.matchAll(SPEC_RE)) if (m[1].startsWith('.')) visit(path.posix.normalize(path.posix.join('zuniga-philosophy', m[1])));
t('the closure holds the landing page, its CSS and zp-landing.js', closure.has('zuniga-philosophy/zp-landing.css') && closure.has('zuniga-philosophy/zp-landing.js'), [...closure].length + ' files');
// t733u MC (was: the closure holds shared/zp-access-offer.js): the apply form no longer imports the offer, so the trial sentence is not even in reach of the landing
// pt880u: the closure now holds the apply form and what it imports, INCLUDING the price owner chain (form -> zp-access-prices -> zp-access-offer + zp-pay-config -> zp-mail -> zp-origin); no zp-join, no pay route file
t('the closure holds the apply form and what it imports (shared/zp-apply-form.js, zp-theme.js) and the price owner chain (zp-access-prices.js, zp-access-offer.js, zp-pay-config.js; pt880u)', ['shared/zp-apply-form.js', 'shared/zp-theme.js', 'shared/zp-access-prices.js', 'shared/zp-access-offer.js', 'shared/zp-pay-config.js'].every((f) => closure.has(f)));
t('pt880u: the price owners enter the closure ONLY through the apply form (the form imports zp-access-prices.js and zp-access-offer.js; nothing else in the closure imports either)', /from\s+'\.\/zp-access-prices\.js'/.test(scanText('shared/zp-apply-form.js')) && /from\s+'\.\/zp-access-offer\.js'/.test(scanText('shared/zp-apply-form.js')) && [...closure].filter((f) => f !== 'shared/zp-apply-form.js' && /\.m?js$/.test(f) && /zp-access-prices\.js|zp-access-offer\.js/.test(scanText(f).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''))).every((f) => OWNERS.has(f)));
for (const f of [...closure].sort()) {
  const hits = priceHits(scanText(f));
  if (OWNERS.has(f)) t(`${f}: price text is allowed here (pt880u: the apply form or a price owner it reads); everything else in the closure is checked price-free`, true);
  else t(`${f}: no price text`, hits.length === 0, hits.join('; '));
}
// pt880u RETARGET: zp-pay-config.js is now in the closure via the price owners (zp-access-prices.js imports it), NOT via the sign-in form: the sign-in form itself still imports only zp-signin-paths.js + zp-theme.js, and zp-join.js is still absent
t('t791u (NEW): shared/zp-signin-form.js is in the cover closure and imports only zp-signin-paths.js + zp-theme.js (no zp-join, no pay config); pt880u: zp-join.js is still not in the closure, and zp-pay-config.js is reached only through zp-access-prices.js', closure.has('shared/zp-signin-form.js') && closure.has('shared/zp-signin-paths.js') && !closure.has('shared/zp-join.js') && !/zp-pay-config|zp-join/.test(scanText('shared/zp-signin-form.js')) && [...closure].filter((f) => f !== 'shared/zp-access-prices.js' && /\.m?js$/.test(f) && /zp-pay-config\.js/.test(scanText(f).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''))).every((f) => f === 'shared/zp-access-offer.js' || f === 'shared/zp-pay-config.js' || f === 'shared/zp-mail.js'));
// t733u: nothing before the email hints at a trial either (raw text, comments included)
const TRIAL = /\b24[- ]hours?\b|test it out|\btrial\b|see if it'?s useful/i;
for (const f of [...closure].sort()) if (/\.(m?js|css)$/.test(f)) { const m = TRIAL.exec(scanText(f)); if (OWNERS.has(f)) t(`${f}: a trial word is allowed here (pt880u: the form's price line says "24 hours free first"; the owners hold the hours); every other closure file has no trial hint`, true); else t(`${f}: no trial hint (24 hours / test it out / trial)`, !m, m ? m[0] : ''); }
{ const m = TRIAL.exec(html); t(`${page}: no trial hint`, !m, m ? m[0] : ''); }
{
  const hits = priceHits(html);
  t(`${page}: no price text`, hits.length === 0, hits.join('; '));
}

// ---------------------------------------------------------------- 2. the server answers the applicant reads
section('2. functions/api: the applicant-facing answers carry no price');
for (const f of ['functions/api/zp-apply.js', 'functions/api/zp-access.js']) {
  if (!exists(f)) { t(f + ' exists', false); continue; }
  const hits = priceHits(rd(f));
  t(`${f}: no price text`, hits.length === 0, hits.join('; '));
}

// ---------------------------------------------------------------- 3. the apply form strings (read from its exports)
section('3. the apply form: its copy, offer line and success message carry no price');
const FORM = await imp('shared/zp-apply-form.js');
const OFF = await imp('shared/zp-access-offer.js');
if (FORM.__err || !FORM.APPLY_COPY) t('shared/zp-apply-form.js imports in Node (APPLY_COPY export)', false, FORM.__err ? String(FORM.__err.message) : 'no APPLY_COPY');
else {
  const C = FORM.APPLY_COPY;
  const samples = [];
  for (const [k, v] of Object.entries(C)) {
    if (typeof v === 'string') samples.push([k, v]);
    else if (typeof v === 'function') samples.push([k, v('x@gmail.com')]);
  }
  // pt880u: the ONE price line (COPY.priceLine) is the only string allowed to carry a price or the trial hours; every other string is as strict as before
  const others = samples.filter(([k]) => k !== 'priceLine');
  const hits = others.filter(([, s]) => priceHits(s).length);
  t('every APPLY_COPY string except priceLine (labels, consent, errors, success title + body) is price-free', others.length >= 10 && hits.length === 0 && samples.length === others.length + 1, hits.map(([k]) => k).join(', ') || others.length + ' strings');
  const trialHits = others.filter(([, s]) => /\b24[- ]hours?\b|test it out|\btrial\b/i.test(s));
  t('t733u: no APPLY_COPY string except priceLine (labels, consent, counter, errors, success, failure) hints at a trial', trialHits.length === 0, trialHits.map(([k]) => k).join(', '));
  t('pt880u: COPY.priceLine is exactly "' + PRICE_LINE + '" (the only price / trial string in the form)', C.priceLine === PRICE_LINE, String(C.priceLine));
  { const src = rd('shared/zp-apply-form.js'); const line = src.split('\n').filter((l) => /^\s*priceLine:/.test(l));
    t('pt880u: priceLine is built from the owners (ZP_PRICE.monthlyUsd, ZP_PRICE.lifetimeUsd, ZP_OFFER.trialHours) with no 100 / 500 / 24 literal', line.length === 1 && /ZP_PRICE\.monthlyUsd/.test(line[0]) && /ZP_PRICE\.lifetimeUsd/.test(line[0]) && /ZP_OFFER\.trialHours/.test(line[0]) && !/\b(100|500|24)\b/.test(line[0]), line.join(' | ')); }
  t('the success message (successBody) is price-free', !!C.successBody && priceHits(C.successBody).length === 0, C.successBody);
}
if (OFF.__err || typeof OFF.offerLine !== 'function') t('shared/zp-access-offer.js offerLine() imports in Node', false, OFF.__err ? String(OFF.__err.message) : 'no offerLine');
else {
  const line = OFF.offerLine();
  t('the offer line (offerLine(), now welcome page and email only, not the apply form) is price-free and keeps the hours from ZP_OFFER.trialHours', priceHits(line).length === 0 && line.includes(`${OFF.ZP_OFFER.trialHours} hours`), line);
  t('the offer module (zp-access-offer.js) holds the trial hours only (no price field)', !('lifetimeUsd' in OFF.ZP_OFFER) && !('monthlyUsd' in OFF.ZP_OFFER) && OFF.ZP_OFFER.trialHours === 24);
}
{
  const formSrc = rd('shared/zp-apply-form.js');
  // pt880u: the form's CODE (comments removed, they name the price line) holds no price text at all outside the one priceLine statement
  const noLine = formSrc.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*priceLine:/.test(l)).map((l) => l.replace(/(^|\s)\/\/.*$/, '$1')).join('\n');
  const hardHits = priceHits(noLine);
  t('the apply form code (comments removed) holds no price text outside its one priceLine statement (no $ + digit, no cadence word, no 100 / 500 usd, no lifetimeUsd / monthlyUsd)', hardHits.length === 0 && /^\s*priceLine:/m.test(formSrc), hardHits.join('; '));
}

// ---------------------------------------------------------------- 4. prices kept after the email
section('4. prices are kept in the email and on the welcome page (after the email)');
const PRICES = await imp('shared/zp-access-prices.js');
t('shared/zp-access-prices.js (the price owner) imports in Node', !PRICES.__err && !!PRICES.ZP_PRICE, PRICES.__err ? String(PRICES.__err.message) : '');
if (!PRICES.__err && PRICES.ZP_PRICE) {
  t('ZP_PRICE holds 500 (lifetime) and 100 (monthly)', PRICES.ZP_PRICE.lifetimeUsd === 500 && PRICES.ZP_PRICE.monthlyUsd === 100);
  t('pricingLine() is the email price line (Lifetime membership $500 · Monthly $100)', PRICES.pricingLine() === 'Lifetime membership $500 · Monthly $100', PRICES.pricingLine());
  t('priceOfferLine() keeps the full offer sentence with the prices (welcome page)', /\$500/.test(PRICES.priceOfferLine()) && /\$100/.test(PRICES.priceOfferLine()), PRICES.priceOfferLine());
}
const RN = await imp('emails/zp-24h-access.render.mjs');
if (RN.__err) t('emails/zp-24h-access.render.mjs imports in Node', false, String(RN.__err.message));
else {
  const tpl = rd('emails/zp-24h-access.html');
  for (const [name, out] of [['SAMPLE access', RN.renderAccessEmail(tpl, RN.SAMPLE)], ['access variant', RN.buildAccessEmail(tpl, 'access', RN.SAMPLE_APPLICANTS[0], {})], ['invite variant', RN.buildAccessEmail(tpl, 'invite', RN.SAMPLE_APPLICANTS[0], {})]]) {
    t(`the rendered email (${name}) still carries the price line ($500 and $100)`, /\$500/.test(out) && /\$100/.test(out));
  }
  const welcome = rd('zp-member/notes/zp-notes-page.js') + rd('zp-member/notes/index.html');   // t787u RE-TARGET: the notes page (behind the gate) replaces the welcome page
  t('the notes page (after the email; replaces the welcome page, t787u) keeps its offer line from priceOfferLine()', /priceOfferLine/.test(welcome) && !/offerLine\(\)/.test(welcome.replace(/priceOfferLine\(\)/g, '')));
}

console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-no-price: ${count - fails}/${count} checks passed`);
process.exit(fails ? 1 : 0);
