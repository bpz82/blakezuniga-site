#!/usr/bin/env node
// tools/zp-notes-shot.mjs [out-dir] (t787u; a local test tool, NOT deployed). Serves the notes page locally (tools/zp-pay-dev-server.mjs: the repo's static
// files + the REAL functions/api handlers from a staged-like layout) with an INVENTED library (a deterministic synthetic one: made-up words, one very long
// unbroken word per book to stress wrapping; NEVER the private notes), signs in with a mock member session minted in-process (mock mode, localhost only,
// no secret), and saves PNGs + prints measurements:
//   notes-390-top.png, notes-390-book-open.png, notes-390-search.png, notes-390-ask-tab.png, notes-1280.png
// Measured at 390 px: horizontal overflow (scrollWidth - clientWidth, must be 0), tap targets >= 44 px (search, tabs, book buttons), search width = content
// width. At 1280: two columns (the chat to the right of the library) and the chat column stays in view after scrolling (sticky).
// t792u (sign-in): cover-390-signin-button.png, cover-390-signin-sheet.png, cover-1280-signin-button.png, invitation-390-signin.png (the cover's corner Sign in
// button + its pop-in sheet, and the by-invitation 403 page with the form): overflow, button position (fixed, top-right, 44 px, inside the safe area), overlap with
// the cover's title / copy / Apply, and that adding the button moved NO cover element.
// Network: only localhost; the three.js CDN is blocked on purpose (the poster image stays in place). Writes only under <out-dir>
// (default /workspace/website/module-system-notes/build-t640u/zp-notes-shots, else /tmp/zp-notes-shots). Exit 0 = every measurement ok.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, loadPlaywright } from './zp-pw-launch.mjs';
import { start } from './zp-pay-dev-server.mjs';
import { PATHS, COOKIE_NAME } from '../shared/zp-pay-config.js';
import { issueAccessToken } from '../shared/zp-membership.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..');
let OUT = path.resolve(process.argv[2] || '/workspace/website/module-system-notes/build-t640u/zp-notes-shots');
try { fs.mkdirSync(OUT, { recursive: true }); fs.accessSync(OUT, fs.constants.W_OK); } catch (_) { OUT = '/tmp/zp-notes-shots'; fs.mkdirSync(OUT, { recursive: true }); }
console.log(`screenshots: ${OUT}`);
let fails = 0;
const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return cond; };

// ---- an invented library: 12 books x 14 highlights, made-up words only
const WORDS = 'amber lantern river copper marsh quiet bridge paper anvil spark orchard clock harbor velvet ledger thistle meadow cinder pebble willow ember'.split(' ');
const rnd = (() => { let s = 7; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
const sentence = (n) => Array.from({ length: n }, () => WORDS[Math.floor(rnd() * WORDS.length)]).join(' ') + '.';
const lib = { v: 1, books: [], quotes: [] };
for (let b = 0; b < 12; b++) {
  const id = `inv-book-${b}`;
  const n = 14;
  lib.books.push({ id, title: `Invented Book ${b} of the ${WORDS[b % WORDS.length]} Series, with a Rather Long Title`, author: `Author ${WORDS[(b * 3) % WORDS.length]} Nobody`, count: n });
  for (let q = 0; q < n; q++) lib.quotes.push({ id: `inv-${b}-${q}`, bookId: id, text: (q === 0 ? 'Supercalifragilisticexpialidocious_' + 'x'.repeat(60) + ' ' : '') + sentence(12 + (q % 5) * 9) });
}

const LAYOUT = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-notes-shot-'));
for (const d of ['functions', 'shared', 'emails']) fs.cpSync(path.join(REPO, d), path.join(LAYOUT, d), { recursive: true });
fs.mkdirSync(path.join(LAYOUT, 'zp-chat-data'), { recursive: true });
fs.writeFileSync(path.join(LAYOUT, 'zp-chat-data', 'notes-library.json'), JSON.stringify(lib));

const PW = loadPlaywright();
if (!ok('Playwright available', !!PW)) process.exit(1);
const srv = await start(0, { layout: LAYOUT });
const base = `http://localhost:${srv.port}`;
const srvGate = await start(0, { layout: LAYOUT, gate: true });   // t792u: /zp-member/* through the REAL gate middleware (the by-invitation page + the sign-in form)
const baseGate = `http://localhost:${srvGate.port}`;
const browser = await launchBrowser(PW);
const blocked = [];
const member = await issueAccessToken({}, { kind: 'member', plan: 'monthly', host: 'localhost' });

async function open(vp) {
  const ctx = await browser.newContext(vp);
  await ctx.addCookies([{ name: COOKIE_NAME, value: member, url: base }]);
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return route.continue();
    blocked.push(u.hostname); return route.abort();
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  await page.goto(base + PATHS.notes, { waitUntil: 'load', timeout: 60000 });
  await page.waitForSelector('#zpn-books .zpl-book', { timeout: 20000 });
  await page.waitForTimeout(500);
  return { ctx, page, errs };
}
const overflow = (page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bw: document.body.scrollWidth }));
const box = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right }; }, sel);

try {
  // ---------------- 390 x 844 phone
  const ph = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = ph.page;
  let o = await overflow(p);
  await p.screenshot({ path: path.join(OUT, 'notes-390-top.png') });
  ok('390 top: no horizontal overflow', o.sw <= o.cw && o.bw <= o.cw, `scrollWidth ${o.sw}, clientWidth ${o.cw}, body ${o.bw}`);
  const s = await box(p, '#zpn-search'), tabs = await box(p, '#zpn-tab-notes'), tab2 = await box(p, '#zpn-tab-ask'), bk = await box(p, '.zpl-book-btn');
  ok('390: search box is full width of the content (>= 340 px of 390) and >= 44 px tall', !!s && s.w >= 340 && s.h >= 44 && s.r <= 390, JSON.stringify(s));
  ok('390: the Notes | Ask tabs are visible, >= 44 px tall, Notes selected', !!tabs && !!tab2 && tabs.h >= 44 && tab2.h >= 44 && (await p.getAttribute('#zpn-tab-notes', 'aria-selected')) === 'true' && (await p.getAttribute('#zpn-tab-ask', 'aria-selected')) === 'false', JSON.stringify([tabs, tab2]));
  ok('390: a book button is >= 44 px tall', !!bk && bk.h >= 44, JSON.stringify(bk));
  const chatHidden = await p.evaluate(() => getComputedStyle(document.getElementById('zpn-ask')).display === 'none');
  ok('390: the chat is hidden on the Notes tab (library default)', chatHidden);
  // open the first book
  await p.click('.zpl-book-btn');
  await p.waitForSelector('.zpl-quotes:not([hidden]) .zpl-quote');
  await p.evaluate(() => document.querySelector('.zpl-book').scrollIntoView());
  o = await overflow(p);
  await p.screenshot({ path: path.join(OUT, 'notes-390-book-open.png') });
  ok('390 book open (long unbroken word inside): no horizontal overflow', o.sw <= o.cw && o.bw <= o.cw, `scrollWidth ${o.sw}, clientWidth ${o.cw}`);
  // search
  await p.fill('#zpn-search', 'lantern river');
  await p.waitForFunction(() => /highlight/.test(document.getElementById('zpn-summary').textContent), null, { timeout: 5000 });
  const summary = await p.textContent('#zpn-summary');
  const marks = await p.evaluate(() => document.querySelectorAll('#zpn-books mark').length);
  o = await overflow(p);
  await p.evaluate(() => document.getElementById('zpn-search').scrollIntoView());
  await p.screenshot({ path: path.join(OUT, 'notes-390-search.png') });
  ok('390 search: "N highlights in M books" line and <mark> highlights shown', /^\d+ highlights? in \d+ books?$/.test(summary) && marks > 0, `${summary}; ${marks} marks`);
  ok('390 search: no horizontal overflow', o.sw <= o.cw && o.bw <= o.cw, `scrollWidth ${o.sw}, clientWidth ${o.cw}`);
  // Ask tab
  await p.click('#zpn-tab-ask');
  await p.waitForSelector('#zpn-chat .zpc', { timeout: 12000 });
  await p.waitForTimeout(400);
  await p.evaluate(() => window.scrollTo(0, 0));
  o = await overflow(p);
  await p.screenshot({ path: path.join(OUT, 'notes-390-ask-tab.png') });
  const libHidden = await p.evaluate(() => getComputedStyle(document.getElementById('zpn-lib')).display === 'none');
  ok('390 Ask tab: the chat is mounted and shown, the library hidden, Ask selected', libHidden && (await p.getAttribute('#zpn-tab-ask', 'aria-selected')) === 'true' && (await p.getAttribute('#zpn-tab-notes', 'aria-selected')) === 'false');
  ok('390 Ask tab: no horizontal overflow', o.sw <= o.cw && o.bw <= o.cw, `scrollWidth ${o.sw}, clientWidth ${o.cw}`);
  const input = await box(p, '#zpn-chat textarea, #zpn-chat input');
  ok('390 Ask tab: the chat input is >= 44 px tall and inside the viewport width', !!input && input.h >= 44 && input.r <= 390, JSON.stringify(input));
  ok('390: no page errors', ph.errs.length === 0, ph.errs.join(' | '));
  await ph.ctx.close();

  // ---------------- 1280 x 800 desktop
  const dk = await open({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const d = dk.page;
  const lb = await box(d, '#zpn-lib'), cb = await box(d, '#zpn-ask');
  const tabsShown = await d.evaluate(() => getComputedStyle(document.getElementById('zpn-tabs')).display !== 'none');
  o = await overflow(d);
  await d.screenshot({ path: path.join(OUT, 'notes-1280.png') });
  ok('1280: two columns, library on the left, chat on the right, no tab switcher', !!lb && !!cb && cb.x >= lb.r - 1 && !tabsShown, JSON.stringify({ lib: lb, chat: cb, tabsShown }));
  ok('1280: no horizontal overflow', o.sw <= o.cw && o.bw <= o.cw, `scrollWidth ${o.sw}, clientWidth ${o.cw}`);
  await d.evaluate(() => window.scrollTo(0, 900));
  await d.waitForTimeout(200);
  const cb2 = await box(d, '#zpn-ask');
  ok('1280: the chat column is sticky (still in view after scrolling the library)', !!cb2 && cb2.y >= -1 && cb2.y < 120, JSON.stringify(cb2));
  ok('1280: no page errors', dk.errs.length === 0, dk.errs.join(' | '));
  await dk.ctx.close();

  // ---------------- t792u: the sign-in button, its sheet, and the by-invitation page (no cookie: a returning member who has to sign in)
  async function bare(vp, url) {
    const ctx = await browser.newContext(vp);
    await ctx.route('**/*', (route) => { const u = new URL(route.request().url()); if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return route.continue(); blocked.push(u.hostname); return route.abort(); });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', (e) => errs.push(String(e.message)));
    const resp = await pg.goto(url, { waitUntil: 'load', timeout: 60000 });
    return { ctx, pg, errs, status: resp.status() };
  }
  const rects = (pg) => pg.evaluate(() => Object.fromEntries(['#zp-hero', '#zp-copy', '.zp-apply', '.zp-title-fallback', '.zp-copy-title'].map((sel) => { const el = document.querySelector(sel); if (!el) return [sel, null]; const r = el.getBoundingClientRect(); return [sel, [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]]; })));
  const inter = (a, b) => !!a && !!b && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  for (const [label, vp, file] of [['390', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, 'cover-390-signin-button.png'], ['1280', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }, 'cover-1280-signin-button.png']]) {
    const c = await bare(vp, base + '/zuniga-philosophy/');
    const pg = c.pg;
    await pg.waitForSelector('.zps-cover-btn', { timeout: 20000 });
    await pg.waitForTimeout(1500);
    const W = vp.viewport.width;
    const b = await box(pg, '.zps-cover-btn');
    const style = await pg.evaluate(() => { const cs = getComputedStyle(document.querySelector('.zps-cover-btn')); return { position: cs.position, bg: cs.backgroundColor, font: cs.fontFamily.slice(0, 40), size: cs.fontSize }; });
    const withBtn = await rects(pg);
    await pg.evaluate(() => { document.querySelector('.zps-cover-btn').style.display = 'none'; });
    await pg.waitForTimeout(150);
    const without = await rects(pg);
    await pg.evaluate(() => { document.querySelector('.zps-cover-btn').style.display = ''; });
    const o2 = await overflow(pg);
    await pg.screenshot({ path: path.join(OUT, file) });
    const bb = b ? [b.x, b.y, b.w, b.h] : null;
    ok(`cover ${label}: the Sign in button is position:fixed, in the TOP-RIGHT corner (right edge within 16 px of the viewport, top within 16 px), >= 44 x 44, inside the viewport`, !!b && style.position === 'fixed' && W - b.r >= 0 && W - b.r <= 16 && b.y >= 0 && b.y <= 16 && b.w >= 44 && b.h >= 44, JSON.stringify({ b, style }));
    ok(`cover ${label}: adding the button moved NO cover element (hero, copy block, Apply button, title rects identical with and without it)`, JSON.stringify(withBtn) === JSON.stringify(without), JSON.stringify(withBtn));
    const hits = ['.zp-title-fallback', '.zp-copy-title', '.zp-apply'].filter((sel) => inter(bb, withBtn[sel]));
    console.log(`INFO cover ${label}: the button overlaps ${hits.length ? hits.join(', ') : 'none of: the title (fallback h1), the copy title, the Apply button'}; button rect ${JSON.stringify(bb)}; hero ${JSON.stringify(withBtn['#zp-hero'])} (the live title is drawn inside the hero canvas, the corner is outside its letters)`);
    ok(`cover ${label}: the button does not overlap the title, the first copy line or Apply`, hits.length === 0, hits.join(','));
    ok(`cover ${label}: no horizontal overflow`, o2.sw <= o2.cw && o2.bw <= o2.cw, `scrollWidth ${o2.sw}, clientWidth ${o2.cw}`);
    if (label === '390') {
      await pg.click('.zps-cover-btn');
      await pg.waitForSelector('dialog.zps-dialog[open] #zps-sheet-email', { timeout: 5000 });
      await pg.waitForTimeout(400);
      const sheet = await pg.evaluate(() => { const d = document.querySelector('dialog.zps-dialog'); const q = (s) => d.querySelector(s); const rr = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }; return { open: d.open, title: q('.zps-title').textContent, email: q('#zps-sheet-email').type, pw: q('#zps-sheet-pw').type, submit: q('.zps-submit').textContent, forgot: q('.zps-link').textContent, close: rr(q('.zps-close')), sheet: rr(q('.zps-sheet')), text: d.innerText }; });
      const o3 = await overflow(pg);
      await pg.screenshot({ path: path.join(OUT, 'cover-390-signin-sheet.png') });
      ok('cover 390: tapping the button opens the sheet: heading "Sign in", an email field, a password field, the "Sign in" button, "Forgot password?" and a >= 44 px Close', sheet.open && sheet.title === 'Sign in' && sheet.email === 'email' && sheet.pw === 'password' && sheet.submit === 'Sign in' && sheet.forgot === 'Forgot password?' && sheet.close[2] >= 44 && sheet.close[3] >= 44 && sheet.sheet[0] >= 0 && sheet.sheet[0] + sheet.sheet[2] <= 390, JSON.stringify(sheet).slice(0, 400));
      ok('cover 390: the sheet shows no price and no Join', !/\$\s?\d|\bJoin\b|lifetime|monthly/i.test(sheet.text), sheet.text.replace(/\n/g, ' | '));
      ok('cover 390 sheet: no horizontal overflow', o3.sw <= o3.cw && o3.bw <= o3.cw, `scrollWidth ${o3.sw}, clientWidth ${o3.cw}`);
      await pg.click('.zps-link');
      const reset = await pg.evaluate(() => { const d = document.querySelector('dialog.zps-dialog'); return { pwHidden: d.querySelector('#zps-sheet-pw').closest('.zps-field').hidden, submit: d.querySelector('.zps-submit').textContent, title: d.querySelector('.zps-title').textContent, back: d.querySelector('.zps-link').textContent }; });
      ok('cover 390: "Forgot password?" switches the SAME form to email-only "Email me a reset link" (title "Reset your password", a Back link)', reset.pwHidden === true && reset.submit === 'Email me a reset link' && reset.title === 'Reset your password' && reset.back === 'Back to sign in', JSON.stringify(reset));
      await pg.keyboard.press('Escape');
      const closed = await pg.evaluate(() => !document.querySelector('dialog.zps-dialog').open);
      ok('cover 390: Esc closes the sheet', closed);
    }
    ok(`cover ${label}: no page errors`, c.errs.length === 0, c.errs.join(' | '));
    await c.ctx.close();
  }
  {
    const inv = await bare({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, baseGate + PATHS.notes);
    await inv.pg.waitForSelector('#zps-inline-email', { timeout: 8000 });
    await inv.pg.waitForTimeout(300);
    const o4 = await overflow(inv.pg);
    const f = await inv.pg.evaluate(() => ({ h2: document.querySelector('.zps-already h2').textContent, email: document.querySelector('#zps-inline-email').type, pw: document.querySelector('#zps-inline-pw').type, submit: document.querySelector('.zps-submit').textContent, forgot: document.querySelector('.zps-link').textContent, text: document.body.innerText }));
    await inv.pg.screenshot({ path: path.join(OUT, 'invitation-390-signin.png'), fullPage: true });
    ok('invitation 390: the page is still a 403 and shows the by-invitation sentence, the Apply link and the form under "Already a member?" (email, password, Sign in, Forgot password?)', inv.status === 403 && /by invitation/.test(f.text) && f.h2 === 'Already a member?' && f.email === 'email' && f.pw === 'password' && f.submit === 'Sign in' && f.forgot === 'Forgot password?', `status ${inv.status}`);
    ok('invitation 390: no price and no Join on the page', !/\$\s?\d|\bJoin\b|lifetime|monthly/i.test(f.text));
    ok('invitation 390: no horizontal overflow', o4.sw <= o4.cw && o4.bw <= o4.cw, `scrollWidth ${o4.sw}, clientWidth ${o4.cw}`);
    ok('invitation 390: no page errors', inv.errs.length === 0, inv.errs.join(' | '));
    await inv.ctx.close();
  }
} catch (e) {
  ok('shot run ran to the end', false, String(e && e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  await srv.close();
  await srvGate.close();
}
ok('no request left the machine (blocked list empty besides the three.js CDN)', blocked.every((h) => h === 'cdn.jsdelivr.net'), [...new Set(blocked)].join(' '));
console.log(fails ? `FAIL zp-notes-shot (${fails})` : 'PASS zp-notes-shot');
process.exit(fails ? 1 : 0);
