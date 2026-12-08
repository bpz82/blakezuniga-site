#!/usr/bin/env node
// proof-zp-ask-tweaks-t868u (Blake pt868u, Dec 7 2026; preview only). BEHAVIOUR proof, headless Chrome at 390x844, NO outside network
// (the worktree is served on 127.0.0.1, /api/* answered with invented canned JSON, any other origin is aborted and FAILS the run).
// Blake's four asks on the members notes page /zp-member/notes/:
//   1. the PASSWORD boxes (#zpn-pw-new, #zpn-pw-confirm; hidden and shown through the eye) compute Times New Roman
//   2. after the first question the ask bar is pinned to the BOTTOM of the viewport and stays there while the page scrolls
//   3. the suggestion chips roll as soon as the Ask tab is opened (no tap on the bar, no focus on the input)
//   4. the suggestion chips compute Times New Roman
// Usage: node checks/proof-zp-ask-tweaks-t868u.mjs [root [shotsDir]]   (shotsDir, or env T868U_SHOTS, also writes the phone screenshots there)
// Exit 0 = PASS, 1 = FAIL, 2 = no browser.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright, launchBrowser } from '../tools/zp-pw-launch.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '..'));
const SHOTS = process.argv[3] || process.env.T868U_SHOTS || '';
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { PATHS } = await imp('shared/zp-pay-config.js');
const { SIGNIN_PATHS } = await imp('shared/zp-signin-paths.js');
const { CHAT_API, SUGGEST_API } = await imp('shared/zp-chat-contract.js');
const PAGE = '/zp-member/notes/';
const W = 390, H = 844;

let pass = 0;
const fails = [];
const row = (name, ok, detail = '') => { if (ok) { pass++; console.log(`PASS ${name}${detail ? '  [' + detail + ']' : ''}`); } else { fails.push(name); console.log(`FAIL ${name}${detail ? '  [' + detail + ']' : ''}`); } return !!ok; };
const guard = async (name, fn) => { try { return await fn(); } catch (e) { row(name, false, 'threw: ' + String((e && e.message) || e).split('\n')[0].slice(0, 160)); return null; } };
const isTimes = (ff) => /^["']?Times New Roman/.test(String(ff).trim());

const PW = loadPlaywright();
if (!PW) { console.log('FAIL no playwright found'); process.exit(2); }

// invented fixture: 3 books x 5 notes, one long canned chat answer (so the page is taller than the viewport)
const LONG = Array.from({ length: 24 }, (_, i) => `Invented paragraph ${i + 1}: the notes keep returning to the lantern and the river, and to the patient work of tending a small flame in a long dark.`).join('\n\n');
const LIB = { v: 2, books: [0, 1, 2].map((b) => ({ id: `invented-book-${b}`, title: `The Invented Ledger ${b + 1}`, author: 'Mira Okonkwo', toc_page: b + 1, blurb: 'Invented blurb.', notes: [0, 1, 2, 3, 4].map((n) => ({ id: `inv-${b}-${n}`, text: `Invented note ${b}-${n}: the lantern keeps its own counsel.` })) })) };
const state = { pw: { state: 'none' }, session: 401 };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const json = (r, status, body) => { r.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(body)); };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (p === PATHS.library) return json(r, 200, LIB);
  if (p === SIGNIN_PATHS.password) return json(r, 200, state.pw);
  if (p === '/api/zp-session') return state.session === 200 ? json(r, 200, { member: true, kind: 'member' }) : json(r, 401, { error: 'unauthorized' });
  if (p === '/api/zp-access') return json(r, 200, { ok: true, expiresAt: Date.now() + 86400000 });
  if (p === SUGGEST_API.path) return json(r, 200, { ok: true, suggestions: [] });
  if (p === CHAT_API.path) return json(r, 200, { ok: true, kind: 'notes', reply: LONG, sources: [], contact: null });
  if (p.startsWith('/api/')) return json(r, 404, { error: 'not found' });
  const f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const origin = `http://127.0.0.1:${srv.address().port}`;

const browser = await launchBrowser(PW);
const external = [];
async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.origin === origin) return r.continue(); external.push(u.origin); return r.abort(); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String((e && e.message) || e)));
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); } };
const ff = (page, sel) => page.$eval(sel, (e) => getComputedStyle(e).fontFamily).catch(() => 'MISSING');
const fz = (page, sel) => page.$eval(sel, (e) => getComputedStyle(e).fontSize).catch(() => 'MISSING');

try {
  // ---------- 1. the password step ----------
  await guard('password step', async () => {
    state.pw = { state: 'create', mode: 'set' }; state.session = 401;
    const { ctx, page } = await newPage();
    await page.goto(origin + PAGE, { waitUntil: 'load' });
    await page.waitForSelector('#zpn-pw-new', { state: 'visible', timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    const hid = { a: await ff(page, '#zpn-pw-new'), b: await ff(page, '#zpn-pw-confirm') };
    row('password box (hidden dots) computes Times New Roman: #zpn-pw-new', isTimes(hid.a), hid.a);
    row('password box (hidden dots) computes Times New Roman: #zpn-pw-confirm', isTimes(hid.b), hid.b);
    row('password boxes stay 16px', (await fz(page, '#zpn-pw-new')) === '16px' && (await fz(page, '#zpn-pw-confirm')) === '16px');
    await shot(page, 'password-390.png');
    const eyes = await page.$$('#zpn-pw-s2 .zppt-btn');
    row('the show/hide eye is on both password boxes', eyes.length === 2, 'eyes ' + eyes.length);
    for (const b of eyes) await b.click();
    const shown = await page.$$eval('#zpn-pw-s2 input', (es) => es.map((e) => ({ id: e.id, type: e.type, marker: e.getAttribute('data-zppt'), ff: getComputedStyle(e).fontFamily, fs: getComputedStyle(e).fontSize })));
    row('after the eye: both boxes are type=text (shown)', shown.length === 2 && shown.every((s) => s.type === 'text'), JSON.stringify(shown.map((s) => s.type)));
    for (const s of shown) row(`password SHOWN via the eye computes Times New Roman: #${s.id}`, isTimes(s.ff) && s.fs === '16px', s.ff + ' ' + s.fs);
    await ctx.close();
  });

  // ---------- 2-4. the Ask tab ----------
  await guard('ask tab', async () => {
    state.pw = { state: 'none' }; state.session = 200;
    const { ctx, page, errors } = await newPage();
    await page.goto(origin + PAGE, { waitUntil: 'load' });
    await page.waitForSelector('.zp-nav button[data-view="ask"]', { timeout: 15000 });
    await page.click('.zp-nav button[data-view="ask"]');                      // the ONLY interaction before the checks: the tab, never the bar
    await page.waitForSelector('.zp-ask .zpc--bar .zpc-panel--bar', { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    const read = () => page.evaluate(() => {
      const panel = document.querySelector('.zp-ask .zpc-panel--bar'), row = panel.querySelector('.zpc-chips');
      const chips = [...row.querySelectorAll('.zpc-chip:not(.zpc-chip--dup)')];
      const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; };
      return { bar: panel.getAttribute('data-bar'), n: chips.length, visible: chips.filter(vis).length, left: row.scrollLeft, marquee: row.getAttribute('data-marquee'), focused: !!(document.activeElement && document.activeElement.classList.contains('zpc-input')) };
    });
    const t0 = await read();
    await page.waitForTimeout(500);
    const t1 = await read();
    await page.waitForTimeout(500);
    const t2 = await read();
    row('Ask tab opened, bar NOT tapped: data-bar is open', t0.bar === 'open', 'data-bar=' + t0.bar);
    row('Ask tab opened, bar NOT tapped: the suggestion chips are visible', t0.n > 0 && t0.visible > 0, `chips ${t0.n}, visible ${t0.visible}`);
    row('Ask tab opened, bar NOT tapped: the chip row is rolling (scrollLeft increases over ~1 s)', t2.left > t0.left + 5 && t1.left >= t0.left, `scrollLeft ${t0.left.toFixed(1)} -> ${t1.left.toFixed(1)} -> ${t2.left.toFixed(1)}, data-marquee=${t2.marquee}`);
    row('Ask tab opened: the input is NOT focused (no phone keyboard)', !t0.focused && !t2.focused);
    row('suggestion chips compute Times New Roman', isTimes(await ff(page, '.zp-ask .zpc-chip')), await ff(page, '.zp-ask .zpc-chip'));
    row('chips keep 13px, uppercase, letter-spacing .08em', await page.$eval('.zp-ask .zpc-chip', (e) => { const c = getComputedStyle(e); return c.fontSize === '13px' && c.textTransform === 'uppercase' && Math.abs(parseFloat(c.letterSpacing) - 13 * 0.08) < 0.05; }));
    await shot(page, 'ask-just-opened-390.png');

    // leave the tab and come back before asking: still open and rolling
    await page.click('.zp-nav button[data-view="feed"]');
    await page.waitForTimeout(300);
    await page.click('.zp-nav button[data-view="ask"]');
    await page.waitForSelector('.zp-ask .zpc-chips', { state: 'attached', timeout: 5000 });
    const b0 = await read();
    await page.waitForTimeout(900);
    const b1 = await read();
    row('leave the Ask tab and come back before asking: still open, chips visible and rolling', b0.bar === 'open' && b0.visible > 0 && (b1.left > b0.left + 3 || b1.left < b0.left - 50), `data-bar=${b0.bar} scrollLeft ${b0.left.toFixed(1)} -> ${b1.left.toFixed(1)}`);

    // first question
    await page.fill('.zp-ask .zpc-input', 'What do the notes say about patience?');
    await page.click('.zp-ask .zpc-send');
    await page.waitForFunction(() => document.querySelectorAll('.zp-ask .zpc-msg--lib').length >= 1, null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const talk = () => page.evaluate(() => {
      const panel = document.querySelector('.zp-ask .zpc-panel--bar'), form = panel.querySelector('.zpc-form'), row = panel.querySelector('.zpc-chips');
      const r = form.getBoundingClientRect(), cs = getComputedStyle(form);
      const msgs = [...panel.querySelectorAll('.zpc-msg')], last = msgs[msgs.length - 1].getBoundingClientRect();
      const beta = document.querySelector('.zp-ask .zpc-beta'), bb = beta ? beta.getBoundingClientRect() : null;
      const priv = panel.querySelector('.zpc-privacy').getBoundingClientRect();
      return { bar: panel.getAttribute('data-bar'), position: cs.position, bottom: r.bottom, top: r.top, left: r.left, right: r.right, vh: innerHeight, sy: Math.round(scrollY), sh: document.scrollingElement.scrollHeight,
        chipsHidden: row.hidden || getComputedStyle(row).display === 'none', marquee: row.getAttribute('data-marquee'), lastBottom: last.bottom, betaBottom: bb ? bb.bottom : 0, privBottom: priv.bottom, sw: document.documentElement.scrollWidth };
    });
    const a = await talk();
    row('after the first question: data-bar is talk', a.bar === 'talk', a.bar);
    row('after the first question: the bar computes position fixed', a.position === 'fixed', a.position);
    row('after the first question: the bar bottom edge is at the viewport bottom (<= 4 px)', Math.abs(a.vh - a.bottom) <= 4, `bottom ${a.bottom.toFixed(1)} of ${a.vh}`);
    row('after the first question: the bar is centred in the page column and inside the viewport', a.left >= 0 && a.right <= W && Math.abs((a.left + a.right) / 2 - W / 2) <= 2 && a.right - a.left <= 760, `${a.left.toFixed(1)}..${a.right.toFixed(1)}`);
    row('after the first question: the suggested chips are hidden and not rolling', a.chipsHidden && a.marquee !== 'on', `hidden ${a.chipsHidden}, data-marquee ${a.marquee}`);
    row('the answer makes the page taller than the viewport (the scroll test is real)', a.sh > a.vh + 300, `scrollHeight ${a.sh}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    const top = await talk();
    await page.mouse.move(W / 2, 400);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(400);
    const mid = await talk();
    await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight));
    await page.waitForTimeout(300);
    const end = await talk();
    row('page scrolled down: scrollY really changed', mid.sy > top.sy + 100 && end.sy > mid.sy, `scrollY ${top.sy} -> ${mid.sy} -> ${end.sy}`);
    row('scrolling down: the bar is still fixed with its bottom edge at the viewport bottom (top, middle and end of the page)', [top, mid, end].every((s) => s.position === 'fixed' && Math.abs(s.vh - s.bottom) <= 4), [top, mid, end].map((s) => s.bottom.toFixed(1)).join(' / '));
    row('end of the page: the last answer, the privacy line and the Beta mark are all above the bar (nothing hidden behind it)', end.lastBottom <= end.top && end.privBottom <= end.top && end.betaBottom <= end.top, `bar top ${end.top.toFixed(1)}, last answer ${end.lastBottom.toFixed(1)}, privacy ${end.privBottom.toFixed(1)}, beta ${end.betaBottom.toFixed(1)}`);
    row('no sideways scroll in talk', end.sw === W, 'scrollWidth ' + end.sw);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await shot(page, 'ask-after-question-390.png');
    await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight));
    await page.waitForTimeout(200);
    await shot(page, 'ask-after-question-scrolled-390.png');
    row('no page errors on the notes page', errors.length === 0, errors.join(' | ').slice(0, 200));
    await ctx.close();
  });

  // ---------- the standalone chat is untouched ----------
  await guard('standalone chat', async () => {
    const { ctx, page } = await newPage();
    await page.goto(origin + '/zp-chat/', { waitUntil: 'load' });
    await page.waitForSelector('.zpc-input', { timeout: 15000 });
    row('standalone /zp-chat/ default layout untouched: no data-bar, no chip row', await page.evaluate(() => !document.querySelector('[data-bar]') && !document.querySelector('.zpc-chips')));
    await ctx.close();
  });
  row('no request left the local server', external.length === 0, [...new Set(external)].join(', '));
} finally {
  await browser.close();
  srv.close();
}
console.log(`\n${fails.length ? 'FAIL' : 'PASS'} proof-zp-ask-tweaks-t868u: ${pass} passed, ${fails.length} failed`);
if (fails.length) for (const f of fails) console.log('  - ' + f);
process.exit(fails.length ? 1 : 0);
