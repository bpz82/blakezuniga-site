#!/usr/bin/env node
// tools/zp-og-app-browser.mjs (t803u, dev tool, not deployed): the BEHAVIOUR proof of the members notes page (zp-member/notes/), headless Chrome at 390x844.
//   node tools/zp-og-app-browser.mjs [--root <dir>] [--out <shots dir>] [--old]
//   --root  the tree to serve (default: this repo). --old = the tree is the page BEFORE t803u (commit 0a543ab exported elsewhere): the same checks run
//           against its pages (v1 library payload), so the fail-before log shows what was broken. Exit 0 = every row PASS, 1 = a FAIL, 2 = no browser.
// Everything is local and INVENTED: a static server for --root plus canned /api/* answers (the fixture library: 30 books x 20 notes, invented text;
// /api/zp-chat is a canned long answer), any request to another origin is aborted (and, on the new page, is a FAIL). No private note is read.
// Rows: for each of Ask / Feed / Books and one book page: the document is taller than the viewport + 500, html / body / main are not overflow hidden,
// scrollWidth is 390, and BOTH a mouse wheel and a touch swipe change window.scrollY. Plus: three tabs in order with Ask default, the old #zp/search and
// #zp/saved links open Ask, no "Sample preview", fonts (Times for quote bodies, Zuniga Mission for the chrome), hostile text renders inert, the password
// step comes first, Join is shown to 24 h visitors only (and opens the pop-in), the Ask chat keeps its privacy line.
// Screenshots (new page): <out>/og-app-390-{ask,feed,books,book,password}.png (390x844 at 2x, like the og-58fa965 references).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright, launchBrowser } from './zp-pw-launch.mjs';
// the API paths come from their owners (this repo's shared/ modules, whichever tree is served): nothing is retyped here
const { PATHS } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shared/zp-pay-config.js')).href);
const { SIGNIN_PATHS } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shared/zp-signin-paths.js')).href);
const { CHAT_API, SUGGEST_API } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shared/zp-chat-contract.js')).href);
// t807u: the owners of the Ask bar copy and chips (this repo's, whichever tree is served): the expected placeholder / privacy line / question list are READ, never retyped here
const { ZP_CHAT_UI } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shared/zp-chat-ui.js')).href);
const { ZP_ASK } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shared/zp-ask-suggestions.js')).href);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const OLD = argv.includes('--old');
const ROOT = path.resolve(arg('--root', path.join(HERE, '..')));
const OUT = path.resolve(arg('--out', path.join(HERE, '..', 'build-t640u', 'zp-notes-shots')));
// t807u: the ask-bar screenshots (ask-bar-390-*.png) go to the module-system notes folder (--shots to change)
const SHOTS = path.resolve(arg('--shots', '/workspace/website/module-system-notes/build-t640u/zp-notes-shots'));
const PAGE = '/zp-member/notes/';
const W = 390, H = 844;

let pass = 0;
const fails = [];
const row = (name, ok, detail = '') => { if (ok) { pass++; console.log(`PASS ${name}${detail ? '  [' + detail + ']' : ''}`); } else { fails.push(name); console.log(`FAIL ${name}${detail ? '  [' + detail + ']' : ''}`); } return !!ok; };
const guard = async (name, fn) => { try { return await fn(); } catch (e) { row(name, false, 'threw: ' + String(e && e.message || e).split('\n')[0].slice(0, 140)); return null; } };

const PW = loadPlaywright();
if (!PW) { console.log('FAIL no playwright found'); process.exit(2); }

// ---------- the INVENTED fixture library ----------
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (_) { return null; } };
const metaPath = [path.join(ROOT, 'zp-member/notes/app/data/books-meta.json'), path.join(HERE, '..', 'zp-member/notes/app/data/books-meta.json')].find((p) => fs.existsSync(p));
const meta = readJson(metaPath);
const COVER_IDS = (meta ? meta.books.filter((b) => b.cover).map((b) => b.id) : []).slice(0, 30);   // real jacket ids (ids only) so covers show; every title / text below is invented
while (COVER_IDS.length < 30) COVER_IDS.push('invented-book-' + COVER_IDS.length);
const WORDS = ['lantern', 'river', 'anvil', 'orchard', 'compass', 'harbor', 'ledger', 'thistle', 'kiln', 'meadow', 'quarry', 'ember'];
const AUTHORS = ['Mira Okonkwo', 'José Quill', 'Noor Ashby', 'Tove Lindqvist', 'Ansel Rhodes', 'Pia Moreau'];
export const HOSTILE = '<img src=x onerror="document.title=\'PWNED\'"> & <b>bold</b> "quoted"';
function fixture() {
  const books = [];
  for (let b = 0; b < 30; b++) {
    const notes = [];
    for (let n = 0; n < 20; n++) {
      const w = WORDS[(b + n) % WORDS.length], v = WORDS[(b * 3 + n * 5) % WORDS.length];
      const note = { id: `inv-${b}-${n}`, text: `Invented note ${b}-${n}: the ${w} keeps its own counsel, and the ${v} answers only to patient hands. A second invented sentence follows so that this card runs a few lines at a narrow width.` };
      if (n % 7 === 0) note.session = { label: `Invented session ${Math.floor(n / 7) + 1}` };
      if (n === 3) { note.starred = true; note.aside = 'Invented aside: reread this one slowly.'; }
      if (n === 5) note.attribution = 'An Invented Speaker';
      notes.push(note);
    }
    if (b === 2) { notes[3].text = HOSTILE; notes[5].attribution = '<script>document.title=\'PWNED\'</script>'; notes[7].aside = '<img src=y onerror="document.title=\'PWNED\'">'; }
    const book = { id: COVER_IDS[b], title: b === 5 ? 'Tom & "Jerry" <i>x</i>' : `The ${WORDS[b % WORDS.length][0].toUpperCase() + WORDS[b % WORDS.length].slice(1)} Ledger ${b + 1}`, author: AUTHORS[b % AUTHORS.length], toc_page: b + 1, notes };
    book.blurb = b === 2 ? '<svg onload="document.title=\'PWNED\'">' : `Invented blurb ${b + 1}: why this made-up book matters, in two made-up sentences. The second sentence only fills the box.`;
    books.push(book);
  }
  return { v: 2, books };
}
const FIXTURE = fixture();
const OLD_FIXTURE = { v: 1, books: FIXTURE.books.map((b) => ({ id: b.id, title: b.title, author: b.author, count: b.notes.length })), quotes: FIXTURE.books.flatMap((b) => b.notes.map((n) => ({ id: n.id, bookId: b.id, text: n.text }))) };
const LONG_ANSWER = Array.from({ length: 30 }, (_, i) => `Invented paragraph ${i + 1}: the notes keep returning to the lantern and the river, and to the patient work of tending a small flame in a long dark. This sentence only exists to make the answer tall.`).join('\n\n');

// ---------- local server ----------
const state = { pw: { state: 'none' }, session: 401 };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const json = (r, status, body) => { r.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(body)); };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (p === PATHS.library) return json(r, 200, OLD ? OLD_FIXTURE : FIXTURE);
  if (p === SIGNIN_PATHS.password) return json(r, 200, state.pw);
  if (p === '/api/zp-session') return state.session === 200 ? json(r, 200, { member: true, kind: 'member' }) : json(r, 401, { error: 'unauthorized' });
  if (p === '/api/zp-access') return json(r, 200, { ok: true, expiresAt: Date.now() + 86400000 });
  if (p === SUGGEST_API.path) return json(r, 200, { ok: true, suggestions: [{ q: 'What do the notes say about patience?' }, { q: 'What about discipline?' }] });
  if (p === CHAT_API.path) return json(r, 200, { ok: true, kind: 'notes', reply: LONG_ANSWER, sources: [], contact: null });
  if (p.startsWith('/api/')) return json(r, 404, { error: 'not found' });
  let f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const origin = `http://127.0.0.1:${srv.address().port}`;

const browser = await launchBrowser(PW);
const external = [];
async function newPage(o = {}) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...o });
  const page = await ctx.newPage();
  await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.origin === origin) return r.continue(); external.push(u.origin); return r.abort(); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.message || e)));
  return { ctx, page, errors };
}
const settle = (page, ms = 400) => page.waitForTimeout(ms);

// ---------- the scroll probe ----------
async function scrollProbe(page, label, swipeAt) {
  const m = await page.evaluate(() => {
    const se = document.scrollingElement, de = document.documentElement, b = document.body, cs = (e) => getComputedStyle(e);
    const main = document.querySelector('main');
    return { sh: se.scrollHeight, ih: innerHeight, sw: de.scrollWidth, htmlY: cs(de).overflowY, bodyY: cs(b).overflowY, mainY: main ? cs(main).overflowY : 'none', htmlH: cs(de).height, bodyH: cs(b).height, hdr: (() => { const h = document.querySelector('.zp-head'); return h ? Math.round(h.getBoundingClientRect().height) : 0; })() };
  });
  const noTrap = (v) => !/^(hidden|clip)$/.test(v);
  row(`${label}: document taller than the viewport + 500`, m.sh > m.ih + 500, `scrollHeight ${m.sh} vs innerHeight ${m.ih}`);
  row(`${label}: html / body / main are not overflow hidden`, noTrap(m.htmlY) && noTrap(m.bodyY) && noTrap(m.mainY), `html ${m.htmlY}, body ${m.bodyY}, main ${m.mainY}`);
  row(`${label}: scrollWidth is ${W} (no sideways scroll)`, m.sw === W, `scrollWidth ${m.sw}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page, 150);
  await page.mouse.move(W / 2, 500);
  await page.mouse.wheel(0, 600);
  await settle(page, 350);
  const yWheel = await page.evaluate(() => Math.round(window.scrollY));
  row(`${label}: mouse wheel moves window.scrollY`, yWheel > 100, `scrollY ${yWheel}`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page, 150);
  const cdp = await page.context().newCDPSession(page);
  const at = swipeAt || { x: W / 2, y: 700 };
  // a real finger: touchStart, a run of touchMove steps upward (the page moves down), touchEnd (CDP Input.dispatchTouchEvent)
  const y0 = Math.min(Math.max(at.y, 300), H - 60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: y0 }] });
  for (let i = 1; i <= 14; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: y0 - i * 22 }] }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await settle(page, 600);
  const ySwipe = await page.evaluate(() => Math.round(window.scrollY));
  row(`${label}: touch swipe moves window.scrollY`, ySwipe > 100, `scrollY ${ySwipe}`);
  await cdp.detach().catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  return m;
}

const shotTo = async (page, file) => { try { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, file) }); } catch (e) { row('screenshot ' + file + ' written', false, String(e.message).split('\n')[0]); } };
const shot = async (page, name) => { if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, `og-app-390-${name}.png`) }); };

console.log(`# zp-og-app-browser root=${ROOT} mode=${OLD ? 'OLD page (fail-before)' : 'NEW page'} viewport=${W}x${H}`);
// =================================================================================================================================================
if (OLD) {
  // the page BEFORE t803u: one library view + a Notes | Ask switcher. Same scroll rows, against whatever it shows.
  const { page, errors } = await newPage();
  await page.goto(origin + PAGE, { waitUntil: 'load' });
  await page.waitForSelector('#zpn-books .zpl-book', { timeout: 15000 }).catch(() => {});
  await settle(page, 600);
  await guard('old Notes view', () => scrollProbe(page, 'old page, Notes view (library)'));
  await page.click('#zpn-tab-ask').catch(() => {});
  await page.waitForSelector('#zpn-chat .zpc', { timeout: 12000 }).catch(() => {});
  await settle(page, 600);
  const inp = await page.$('#zpn-chat .zpc-input');
  if (inp) { await inp.fill('patience'); await page.click('#zpn-chat .zpc-send').catch(() => {}); await settle(page, 1200); }
  await guard('old Ask view', () => scrollProbe(page, 'old page, Ask tab (after a canned long answer)'));
  const tabs = await page.$$eval('.zp-nav button', (els) => els.map((e) => e.textContent.trim())).catch(() => []);
  row('three tabs in order Ask, Feed, Books', tabs.join() === 'Ask,Feed,Books', `found: ${tabs.join(',') || '(no .zp-nav tabs; the page has its own Notes | Ask switcher)'}`);
  await browser.close(); srv.close();
  console.log(`\n${fails.length ? 'FAIL' : 'PASS'} zp-og-app-browser (OLD page): ${pass} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
}

// =================================================================================================================================================
// NEW page
{
  // ---- Feed is the default (t807u: Feed, Ask, Books) ----
  const { page, errors } = await newPage();
  const chatReqs = [], suggestHits = [];
  page.on('request', (rq) => { try { if (new URL(rq.url()).pathname === SUGGEST_API.path) suggestHits.push(1); } catch (_) { /* ignore */ } });
  page.on('request', (rq) => { try { const u = new URL(rq.url()); if (u.pathname === CHAT_API.path) chatReqs.push({ method: rq.method(), path: u.pathname, body: rq.postData() }); } catch (_) { /* ignore */ } });
  await page.goto(origin + PAGE, { waitUntil: 'load' });
  await page.waitForSelector('.zp-head', { timeout: 15000 }).catch(() => {});
  await page.waitForSelector('.zp-feed-list .zp-item', { timeout: 15000 }).catch(() => {});
  await settle(page, 600);
  const tabs = await page.$$eval('.zp-nav button', (els) => els.map((e) => ({ t: e.textContent.trim(), cur: e.getAttribute('aria-current') })));
  row('four tabs in this order: Feed, Ask, Books, Notebooks (t1312u re-target: Blake added NOTEBOOKS)', tabs.map((x) => x.t).join() === 'Feed,Ask,Books,Notebooks', tabs.map((x) => x.t).join());
  row('Feed is the default view (no hash): it is the current tab and the feed is showing', tabs[0] && tabs[0].t === 'Feed' && tabs[0].cur === 'page' && (await page.$$('.zp-feed-list .zp-item')).length >= 12);
  await shotTo(page, 'ask-bar-390-feed-default.png');
  const body = await page.evaluate(() => document.body.innerText);
  row('no "Sample preview" anywhere, no Search / Saved tab, no star button', !/sample preview/i.test(body) && !/Search|Saved/.test(tabs.map((x) => x.t).join()) && (await page.$('.zp-fav')) === null);
  for (const h of ['', '#zp', '#zp/search', '#zp/saved']) {
    await page.goto(origin + PAGE + h);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.zp-head', { timeout: 15000 }).catch(() => {});
    await page.waitForSelector('.zp-feed-list .zp-item', { timeout: 15000 }).catch(() => {});
    await settle(page, 300);
    row(`${h || '(empty hash)'} opens Feed`, (await page.$eval('.zp-nav [aria-current="page"]', (e) => e.textContent.trim()).catch(() => '')) === 'Feed' && (await page.$('.zp-feed-list .zp-item')) !== null && (await page.$('.zp-ask')) === null);
  }

  // ---- Ask: idle -> open -> chips -> chip tap -> answer -> follow-up ----
  const ASK_N = ZP_ASK.questions.length;
  const pick = ZP_ASK.questions[3];
  await page.goto(origin + PAGE + '#zp/ask');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.zp-ask .zpc--bar', { timeout: 15000 }).catch(() => {});
  await settle(page, 700);
  row('#zp/ask opens Ask: the current tab is Ask and the central bar layout is mounted', (await page.$eval('.zp-nav [aria-current="page"]', (e) => e.textContent.trim()).catch(() => '')) === 'Ask' && (await page.$('.zp-ask .zpc--bar .zpc-panel--bar')) !== null);
  const idleOpen = await guard('Ask idle / open / swipe rows', async () => {
  const idle = await page.evaluate(() => {
    const panel = document.querySelector('.zp-ask .zpc-panel--bar'), form = panel.querySelector('.zpc-form'), input = panel.querySelector('.zpc-input');
    const r = form.getBoundingClientRect(), head = document.querySelector('.zp-head').getBoundingClientRect();
    const vis = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const area = innerHeight - head.bottom;
    return { state: panel.getAttribute('data-bar'), forms: document.querySelectorAll('.zp-ask .zpc-form').length, inputs: document.querySelectorAll('.zp-ask .zpc-input').length, msgs: document.querySelectorAll('.zp-ask .zpc-msg').length,
      chipsVisible: [...document.querySelectorAll('.zp-ask .zpc-chip')].filter(vis).length, cx: Math.round(r.x + r.width / 2), w: Math.round(r.width), vy: ((r.y + r.height / 2) - head.bottom) / area,
      placeholder: input.getAttribute('placeholder'), transform: getComputedStyle(form).transform, privacy: document.querySelector('.zp-ask .zpc-privacy').textContent, privY: document.querySelector('.zp-ask .zpc-privacy').getBoundingClientRect().y, beta: (document.querySelector('.zp-ask .zpc-beta') || { textContent: '' }).textContent, betaY: (document.querySelector('.zp-ask .zpc-beta') || { getBoundingClientRect: () => ({ y: 0 }) }).getBoundingClientRect().y, formY: r.y, sw: document.documentElement.scrollWidth };
  });
  row('Ask just shown (pt868u): one bar (one form, one input), no greeting or message bubble, already OPEN with the suggestion chips visible without any tap', idle.state === 'open' && idle.forms === 1 && idle.inputs === 1 && idle.msgs === 0 && idle.chipsVisible === 2 * ASK_N, JSON.stringify({ s: idle.state, f: idle.forms, i: idle.inputs, m: idle.msgs, c: idle.chipsVisible }));
  row('Ask idle: the bar is centred horizontally and spans most of the width (prominent)', Math.abs(idle.cx - W / 2) <= 6 && idle.w >= W * 0.8, `centre x ${idle.cx}, width ${idle.w}`);
  row('Ask idle: the bar sits vertically in the middle band of the area below the tabs (30% to 70%)', idle.vy >= 0.3 && idle.vy <= 0.7, `at ${Math.round(idle.vy * 100)}%`);
  row('Ask idle: the bar keeps the existing placeholder copy from its owner (ZP_CHAT_UI.placeholder)', idle.placeholder === ZP_CHAT_UI.placeholder, idle.placeholder);
  row('Ask idle: the privacy line (owner copy) and the Beta label stay, small and BELOW the bar', idle.privacy === ZP_CHAT_UI.privacyLine && /Beta/.test(idle.beta) && idle.privY > idle.formY && idle.betaY > idle.formY, `${idle.privacy} | ${idle.beta}`);
  row('Ask idle: no sideways scroll (scrollWidth 390)', idle.sw === W, String(idle.sw));
  await shotTo(page, 'ask-bar-390-ask-idle.png');
  // tap the bar
  await page.click('.zp-ask .zpc-input');
  await settle(page, 700);
  const open = await page.evaluate(() => {
    const panel = document.querySelector('.zp-ask .zpc-panel--bar'), chips = [...document.querySelectorAll('.zp-ask .zpc-chip:not(.zpc-chip--dup)')], row =document.querySelector('.zp-ask .zpc-chips'), form = panel.querySelector('.zpc-form');
    const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const cs = getComputedStyle(row);
    return { state: panel.getAttribute('data-bar'), focused: document.activeElement && document.activeElement.classList.contains('zpc-input'), n: chips.filter(vis).length, texts: chips.map((c) => c.textContent), tops: [...new Set(chips.map((c) => c.offsetTop))], rows: document.querySelectorAll('.zp-ask .zpc-chips').length,
      sw: row.scrollWidth, cw: row.clientWidth, docSw: document.documentElement.scrollWidth, docScrollX: window.scrollX, bodySw: document.body.scrollWidth, ox: cs.overflowX, sbw: cs.scrollbarWidth, wk: getComputedStyle(row, '::-webkit-scrollbar').display, snap: cs.scrollSnapType,
      anim: getComputedStyle(chips[0]).animationName, animDur: getComputedStyle(chips[0]).animationDuration, trans: getComputedStyle(form).transitionDuration, transform: getComputedStyle(form).transform, rowW: Math.round(row.getBoundingClientRect().width), chipH: Math.round(chips[0].getBoundingClientRect().height),
      chipFont: getComputedStyle(chips[0]).fontFamily, chipRadius: getComputedStyle(chips[0]).borderTopLeftRadius, rowOverflowY: cs.overflowY };
  });
  row('Ask: tapping the bar opens it (state idle -> open) and focuses the input', open.state === 'open' && open.focused === true, `${open.state} focused=${open.focused}`);
  row('Ask open (pt868u): the bar is at scale 1 as soon as the Ask tab is shown and after a tap, and keeps its ~260 ms transform transition (the 0.95 idle pop is no longer the first view)', (() => { const m = (t) => { const x = /matrix\(([\d.]+),/.exec(t || ''); return x ? +x[1] : 1; }; return Math.abs(m(idle.transform) - 1) < 0.01 && Math.abs(m(open.transform) - 1) < 0.01 && /0\.2[0-9]*s|0\.3s/.test(open.trans.split(',')[0]); })(), `shown ${idle.transform} -> tapped ${open.transform}, transition ${open.trans}`);
  row(`Ask open: ONE row of ${ASK_N} chips (== the owner list length), all visible, same order and text as shared/zp-ask-suggestions.js`, open.rows === 1 && open.n === ASK_N && JSON.stringify(open.texts) === JSON.stringify(ZP_ASK.questions), `${open.n} chips`);
  row('Ask open: every chip has the same offsetTop (one row, no wrapping)', open.tops.length === 1, open.tops.join());
  row('Ask open: the chip row is wider than its box (scrollWidth > clientWidth) and sideways-scrollable (overflow-x auto), the page is not', open.sw > open.cw + 100 && /auto|scroll/.test(open.ox) && open.rowOverflowY !== 'visible' || (open.sw > open.cw + 100 && /auto|scroll/.test(open.ox)), `scrollWidth ${open.sw} vs clientWidth ${open.cw}, overflow-x ${open.ox}`);
  row('Ask open: the page never scrolls sideways (document scrollWidth 390, body scrollWidth 390, window.scrollX 0) and the row is contained in the viewport', open.docSw === W && open.bodySw <= W && open.docScrollX === 0 && open.rowW <= W, `doc ${open.docSw} body ${open.bodySw} scrollX ${open.docScrollX} row ${open.rowW}`);
  row('Ask open: no visible scrollbar on the chip row (scrollbar-width none, ::-webkit-scrollbar display none)', open.sbw === 'none' && open.wk === 'none', `${open.sbw} | ${open.wk}`);
  row('Ask open: chips are the 58fa965 pill: fully rounded, Times New Roman (pt868u), >= 44px tall; chips pop in with a staggered animation', parseFloat(open.chipRadius) >= 20 && /^"?Times New Roman/.test(open.chipFont) && open.chipH >= 44 && open.anim === 'zpc-chip-pop' && parseFloat(open.animDur) > 0.1 && parseFloat(open.animDur) < 0.4, `${open.chipRadius} ${open.chipFont.slice(0, 20)} ${open.chipH}px ${open.anim} ${open.animDur}`);
  await shotTo(page, 'ask-bar-390-ask-open.png');
  // a horizontal swipe on the row
  {
    const cdp = await page.context().newCDPSession(page);
    const box = await page.$eval('.zp-ask .zpc-chips', (e) => { const r = e.getBoundingClientRect(); return { y: r.y + r.height / 2 }; });
    const before = await page.$eval('.zp-ask .zpc-chips', (e) => e.scrollLeft);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 330, y: box.y }] });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 330 - i * 16, y: box.y }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settle(page, 700);
    const after = await page.evaluate(() => ({ left: document.querySelector('.zp-ask .zpc-chips').scrollLeft, max: document.querySelector('.zp-ask .zpc-chips').scrollWidth - document.querySelector('.zp-ask .zpc-chips').clientWidth, docSw: document.documentElement.scrollWidth, x: window.scrollX, y: Math.round(window.scrollY) }));
    row('Ask open: a horizontal finger swipe on the chip row scrolls it (scrollLeft grows) while document scrollWidth stays 390 and window.scrollX stays 0', after.left > before + 60 && after.docSw === W && after.x === 0, `scrollLeft ${before} -> ${after.left} of ${after.max}`);
    row('Ask open: the row stops partway (not at either end) so the next chips peek in', after.left > 0 && after.left < after.max, `${after.left}/${after.max}`);
    await shotTo(page, 'ask-bar-390-chips-midswipe.png');
    await cdp.detach().catch(() => {});
    await page.$eval('.zp-ask .zpc-chips', (e) => { e.scrollLeft = 0; });
  }
  });
  // ---- t808u MARQUEE: the open chip row advances by itself (seamless loop), pauses on touch / mouse / focus, resumes, stops when hidden, off under reduced motion ----
  const ROW = '.zp-ask .zpc-chips', ORIG = '.zp-ask .zpc-chip:not(.zpc-chip--dup)', DUP = '.zp-ask .zpc-chip--dup';
  const openFresh = async (o = {}) => {
    const m = await newPage(o);
    await m.page.goto(origin + PAGE + '#zp/ask');
    await m.page.waitForSelector('.zp-ask .zpc--bar', { timeout: 15000 }).catch(() => {});
    await settle(m.page, 500);
    await m.page.click('.zp-ask .zpc-input');
    return m;
  };
  const sampleRow = (page, ms, every = 40) => page.evaluate(({ ms, every, ROW }) => new Promise((res) => {
    const r = document.querySelector(ROW), out = [], t0 = performance.now();
    let sw = 0, sx = 0;
    const id = setInterval(() => { out.push(r.scrollLeft); sw = Math.max(sw, document.documentElement.scrollWidth); sx = Math.max(sx, Math.abs(window.scrollX)); if (performance.now() - t0 >= ms) { clearInterval(id); res({ out, sw, sx }); } }, every);
  }), { ms, every, ROW });
  const flagOf = (page) => page.$eval(ROW, (e) => e.getAttribute('data-marquee')).catch(() => null);
  const periodOf = (page) => page.evaluate(({ ORIG, DUP }) => { const a = document.querySelector(ORIG), d = document.querySelector(DUP); return a && d ? d.offsetLeft - a.offsetLeft : NaN; }, { ORIG, DUP });
  await guard('t808u marquee: auto-advance, wrap, screenshot', async () => {
    const m = await openFresh();
    await settle(m.page, 300);
    const a0 = await m.page.$eval(ROW, (e) => e.scrollLeft);
    const s = await sampleRow(m.page, 1700);
    const a1 = s.out[s.out.length - 1];
    row('Ask open (marquee): with no input the chip row advances by itself (scrollLeft increases >= 15px over ~1.7 s), the loop flag is on, the page does not scroll sideways', a1 - a0 >= 15 && (await flagOf(m.page)) === 'on' && s.sw === W && s.sx === 0, `scrollLeft ${a0} -> ${a1}, flag ${await flagOf(m.page)}, doc ${s.sw}, x ${s.sx}`);
    await settle(m.page, 400);
    await shotTo(m.page, 'ask-bar-390-chips-auto.png');
    const per = await periodOf(m.page);
    row('Ask open (marquee): the chip set is duplicated ONCE for the loop: N originals + N duplicates, the duplicates aria-hidden and not tab-focusable', (await m.page.$$(DUP)).length === ASK_N && (await m.page.$$(ORIG)).length === ASK_N && (await m.page.$$eval(DUP, (es) => es.every((e) => e.getAttribute('aria-hidden') === 'true' && e.tabIndex === -1))) && per > 300, `${ASK_N}+${ASK_N}, period ${per}`);
    await m.page.$eval(ROW, (e, p) => { e.scrollLeft = p - 24; }, per);
    const w = await sampleRow(m.page, 5200, 30);
    let jumps = 0, big = 0; for (let i = 1; i < w.out.length; i++) { const d = w.out[i] - w.out[i - 1]; if (d < -per / 2) { jumps++; if (Math.abs(-d - per) <= 3) big++; } }
    row('Ask open (marquee): the loop wraps seamlessly (one wrap by exactly one set width, scrollLeft always inside [0, one set width]) and the page stays 390 wide with scrollX 0', jumps === 1 && big === 1 && Math.min(...w.out) >= 0 && Math.max(...w.out) <= per + 1 && w.sw === W && w.sx === 0, `period ${per}, wraps ${jumps} (exact ${big}), range ${Math.min(...w.out)}..${Math.max(...w.out)}`);
    await m.ctx.close();
  });
  await guard('t808u marquee: pause on touch, resume', async () => {
    const m = await openFresh();
    await settle(m.page, 800);
    const cdp = await m.page.context().newCDPSession(m.page);
    const y = await m.page.$eval(ROW, (e) => { const r = e.getBoundingClientRect(); return r.y + r.height / 2; });
    const moving = await sampleRow(m.page, 700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y }] });
    const held = await sampleRow(m.page, 1200);
    row('Ask open (marquee): the row was moving, and while a finger is held on it (no movement) scrollLeft does not change (paused)', moving.out[moving.out.length - 1] - moving.out[0] >= 5 && Math.max(...held.out) - Math.min(...held.out) <= 1, `moving ${moving.out[0]}..${moving.out[moving.out.length - 1]}, held ${Math.min(...held.out)}..${Math.max(...held.out)}`);
    for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200 - i * 8, y }] }); await m.page.waitForTimeout(20); }
    await m.page.waitForTimeout(500);
    const dragged = await m.page.$eval(ROW, (e) => e.scrollLeft);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await m.page.waitForTimeout(2400);
    const r1 = await m.page.$eval(ROW, (e) => e.scrollLeft);
    const later = await sampleRow(m.page, 2000);
    const r2 = later.out[later.out.length - 1];
    row('Ask open (marquee): manual swipe still works (the drag moved the row), and after the finger is released the auto-scroll resumes (scrollLeft advances again)', dragged > 20 && r2 - r1 >= 15 && (await flagOf(m.page)) === 'on', `dragged to ${dragged}, then ${r1} -> ${r2}`);
    await cdp.detach().catch(() => {});
    await m.ctx.close();
  });
  await guard('t808u marquee: pause on mouse hover, resume', async () => {
    const m = await openFresh({ isMobile: false, hasTouch: false });
    await settle(m.page, 800);
    const y = await m.page.$eval(ROW, (e) => { const r = e.getBoundingClientRect(); return r.y + r.height / 2; });
    const moving = await sampleRow(m.page, 700);
    await m.page.mouse.move(150, y);
    await m.page.waitForTimeout(150);
    const held = await sampleRow(m.page, 1200);
    row('Ask open (marquee): the row was moving, and while a mouse pointer hovers it scrollLeft does not change (paused)', moving.out[moving.out.length - 1] - moving.out[0] >= 5 && Math.max(...held.out) - Math.min(...held.out) <= 1, `moving ${moving.out[0]}..${moving.out[moving.out.length - 1]}, held ${Math.min(...held.out)}..${Math.max(...held.out)}`);
    await m.page.mouse.move(150, 30);
    await m.page.waitForTimeout(2300);
    const r1 = await m.page.$eval(ROW, (e) => e.scrollLeft);
    const later = await sampleRow(m.page, 1800);
    row('Ask open (marquee): after the mouse leaves the row the auto-scroll resumes', later.out[later.out.length - 1] - r1 >= 10, `${r1} -> ${later.out[later.out.length - 1]}`);
    await m.ctx.close();
  });
  await guard('t808u marquee: reduced motion', async () => {
    const m = await openFresh({ reducedMotion: 'reduce' });
    await settle(m.page, 400);
    const s = await sampleRow(m.page, 1800);
    const vis = await m.page.$$eval('.zp-ask .zpc-chip', (es) => es.filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && getComputedStyle(e).display !== 'none'; }).length);
    row('prefers-reduced-motion (marquee): scrollLeft does not change over ~1.8 s (no auto-scroll), the loop flag is off, only the N original chips show (a static swipeable row)', Math.max(...s.out) === Math.min(...s.out) && (await flagOf(m.page)) === 'off' && vis === ASK_N, `${Math.min(...s.out)}..${Math.max(...s.out)}, flag ${await flagOf(m.page)}, visible ${vis}`);
    await m.ctx.close();
  });
  await guard('t808u marquee: tap an original / a duplicate chip while it scrolls', async () => {
    for (const kind of ['original', 'duplicate']) {
      const m = await openFresh();
      const reqs = [];
      m.page.on('request', (rq) => { try { if (new URL(rq.url()).pathname === CHAT_API.path) reqs.push(rq.postData()); } catch (_) { /* ignore */ } });
      await settle(m.page, 900);
      if (kind === 'duplicate') { const per = await periodOf(m.page); await m.page.$eval(ROW, (e, p) => { e.scrollLeft = p + 40; }, per); await settle(m.page, 200); }
      const t = await m.page.evaluate(({ sel, ROW }) => { const r = document.querySelector(ROW).getBoundingClientRect(); const c = [...document.querySelectorAll(sel)].find((e) => { const b = e.getBoundingClientRect(); return b.left + b.width / 2 >= r.left + 20 && b.left + b.width / 2 <= r.right - 20; }); if (!c) return null; const b = c.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, text: c.textContent }; }, { sel: kind === 'original' ? ORIG : DUP, ROW });
      if (t) await m.page.mouse.click(t.x, t.y);
      await m.page.waitForSelector('.zp-ask .zpc-msg--lib', { timeout: 15000 }).catch(() => {});
      let body = null; try { body = JSON.parse(reqs[0]); } catch (_) { /* below */ }
      row(`Ask open (marquee): tapping an ${kind} chip while the row is moving POSTs exactly that question (one request) and the loop stops with the row hidden`, !!t && reqs.length === 1 && !!body && body.message === t.text && ZP_ASK.questions.includes(t.text) && (await flagOf(m.page)) === 'off', `${reqs.length} request(s): ${body && body.message}; flag ${await flagOf(m.page)}; tapped ${JSON.stringify(t)}`);
      await m.ctx.close();
    }
  });
  await guard('t808u marquee: stops when the tab changes, restarts on return', async () => {
    const m = await openFresh();
    await settle(m.page, 900);
    const h = await m.page.$(ROW);
    const on1 = await h.getAttribute('data-marquee');
    await m.page.click('.zp-nav button[data-view="feed"]');
    await settle(m.page, 500);
    const off = await h.getAttribute('data-marquee');
    const f1 = await h.evaluate((e) => e.scrollLeft); await settle(m.page, 900); const f2 = await h.evaluate((e) => e.scrollLeft);
    row('Ask -> Feed (marquee): the loop stops (flag off, scrollLeft frozen) while the Ask view is not shown: no leaked frame loop', on1 === 'on' && off === 'off' && f1 === f2, `flag ${on1} -> ${off}, scrollLeft ${f1} -> ${f2}`);
    await m.page.click('.zp-nav button[data-view="ask"]');
    await settle(m.page, 600);
    const s = await sampleRow(m.page, 1500);
    row('Feed -> Ask (marquee): the loop starts again when the open row is shown again (scrollLeft advances)', (await flagOf(m.page)) === 'on' && s.out[s.out.length - 1] - s.out[0] >= 10, `${s.out[0]} -> ${s.out[s.out.length - 1]}`);
    await m.ctx.close();
  });
  // tap a chip: the exact question goes to CHAT_API through the same path as typing
  await guard('Ask chip tap / answer / follow-up rows', async () => {
  chatReqs.length = 0;
  await page.evaluate(() => window.scrollTo(0, 0));
  const chipEl = (await page.$$('.zp-ask .zpc-chip:not(.zpc-chip--dup)'))[3];
  await chipEl.scrollIntoViewIfNeeded();
  await chipEl.click();
  await page.waitForSelector('.zp-ask .zpc-msg--lib', { timeout: 15000 }).catch(() => {});
  await settle(page, 800);
  let sent = null; try { sent = JSON.parse(chatReqs[0].body); } catch (_) { /* below */ }
  row('Ask: tapping a chip POSTs exactly that question to CHAT_API (one request, the contract path and method, {message, history: []})', chatReqs.length === 1 && chatReqs[0].method === CHAT_API.method && chatReqs[0].path === CHAT_API.path && !!sent && sent.message === pick && Array.isArray(sent.history) && sent.history.length === 0 && Object.keys(sent).sort().join() === 'history,message', `${chatReqs.length} request(s): ${sent && sent.message}`);
  const talk = await page.evaluate(() => {
    const panel = document.querySelector('.zp-ask .zpc-panel--bar'), form = panel.querySelector('.zpc-form'), msgs = [...panel.querySelectorAll('.zpc-msg')];
    const input = panel.querySelector('.zpc-input'), send = panel.querySelector('.zpc-send');
    return { state: panel.getAttribute('data-bar'), chipsHidden: panel.querySelector('.zpc-chips').hidden, user: msgs.filter((m) => m.classList.contains('zpc-msg--user')).map((m) => m.textContent), lib: msgs.filter((m) => m.classList.contains('zpc-msg--lib')).length, inputDisabled: input.disabled, sendDisabled: send.disabled, formPos: getComputedStyle(form).position, formY: form.getBoundingClientRect().top + scrollY, firstMsgY: msgs[0].getBoundingClientRect().top + scrollY, listOverflow: getComputedStyle(panel.querySelector('.zpc-list')).overflowY, report: panel.querySelectorAll('.zpc-report').length, copy: panel.querySelectorAll('.zpc-copy').length };
  });
  row('Ask: the conversation appears under the bar in the existing answer style (question bubble, librarian answer with Copy / Retry / Report)', talk.state === 'talk' && JSON.stringify(talk.user) === JSON.stringify([pick]) && talk.lib === 1 && talk.report === 1 && talk.copy === 1 && talk.chipsHidden === true, JSON.stringify(talk));
  row('Ask: after the answer the bar is still enabled and PINNED AT THE BOTTOM of the viewport (pt868u: position fixed, below the first message in page terms is not asserted)', talk.inputDisabled === false && talk.sendDisabled === false && talk.formPos === 'fixed', `position ${talk.formPos}`);
  row('Ask: after the answer the pinned bar bottom edge is at the viewport bottom (<= 4 px), within the page width', await page.evaluate(() => { const r = document.querySelector('.zp-ask .zpc-panel--bar .zpc-form').getBoundingClientRect(); return Math.abs(innerHeight - r.bottom) <= 4 && r.left >= 0 && r.right <= innerWidth; }));
  const FOLLOW = 'And what about patience with others?';
  await page.fill('.zp-ask .zpc-input', FOLLOW);
  await page.click('.zp-ask .zpc-send');
  await page.waitForFunction(() => document.querySelectorAll('.zp-ask .zpc-msg--lib').length >= 2, null, { timeout: 15000 }).catch(() => {});
  await settle(page, 600);
  let sent2 = null; try { sent2 = JSON.parse(chatReqs[1].body); } catch (_) { /* below */ }
  row('Ask: a follow-up typed in the same bar is accepted (second request: the new message with the first turn in history)', chatReqs.length === 2 && !!sent2 && sent2.message === FOLLOW && Array.isArray(sent2.history) && sent2.history.length === 2 && sent2.history[0].role === 'user' && sent2.history[0].content === pick, `${chatReqs.length} requests, history ${sent2 && sent2.history && sent2.history.length}`);
  await shotTo(page, 'ask-bar-390-ask-answer.png');
  const listBox = await page.$eval('.zp-ask .zpc-list', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: Math.min(r.y + 300, innerHeight - 100) }; }).catch(() => null);
  await guard('Ask scroll', () => scrollProbe(page, 'Ask tab (after a canned long answer)', listBox || undefined));
  const chatOverflow = await page.$eval('.zp-ask .zpc-list', (e) => getComputedStyle(e).overflowY).catch(() => '');
  row('Ask: the chat message list does not scroll on its own (a finger on the list scrolls the page)', chatOverflow === 'visible', chatOverflow);
  const lock = await page.evaluate(() => { const bad = []; for (const e of document.querySelectorAll('.zp-ask, .zp-ask *')) { const s = getComputedStyle(e); if (/^(hidden|clip)$/.test(s.overflowY) && !e.classList.contains('zpc-chips') && !e.classList.contains('zpc-visually-hidden') && e.tagName !== 'INPUT') bad.push(e.className || e.tagName); } return bad.slice(0, 4); });
  row('Ask: no overflow-hidden / clip on any container inside the Ask view (only the chip row\'s own sideways scroller, the text input and the visually-hidden label are exempt)', lock.length === 0, lock.join(','));
  // a tab switch keeps the conversation
  await page.click('.zp-nav button[data-view="feed"]');
  await settle(page, 500);
  await page.click('.zp-nav button[data-view="ask"]');
  await settle(page, 500);
  row('Ask: the conversation survives a tab switch (the chat is moved, not rebuilt)', (await page.$$('.zp-ask .zpc-msg--lib')).length >= 2);
  row('no page error and no request to another origin on the Ask tab', errors.length === 0 && external.length === 0, errors.concat(external).join(' | '));
  });
  // the suggestions endpoint is NOT used by the bar layout
  row('Ask (bar layout): the generated suggestions endpoint (SUGGEST_API) is not requested on this page', !suggestHits.length, String(suggestHits.length));
  // typed question through the bar (no chip) in a fresh page: same request shape
  await guard('Ask typed-question row', async () => {
    const t2 = await newPage();
    const reqs = [];
    t2.page.on('request', (rq) => { try { const u = new URL(rq.url()); if (u.pathname === CHAT_API.path) reqs.push(rq.postData()); } catch (_) { /* ignore */ } });
    await t2.page.goto(origin + PAGE + '#zp/ask');
    await t2.page.waitForSelector('.zp-ask .zpc--bar', { timeout: 15000 }).catch(() => {});
    await settle(t2.page, 500);
    await t2.page.fill('.zp-ask .zpc-input', pick);
    await t2.page.press('.zp-ask .zpc-input', 'Enter');
    await t2.page.waitForSelector('.zp-ask .zpc-msg--lib', { timeout: 15000 }).catch(() => {});
    row('Ask: typing the same question and pressing Enter sends the identical request body as tapping its chip', reqs.length === 1 && reqs[0] === chatReqs[0].body, `${reqs.length} request(s)`);
    await t2.ctx.close();
  });
  // reduced motion
  await guard('reduced-motion row', async () => {
    const rm = await newPage({ reducedMotion: 'reduce' });
    await rm.page.goto(origin + PAGE + '#zp/ask');
    await rm.page.waitForSelector('.zp-ask .zpc--bar', { timeout: 15000 }).catch(() => {});
    await settle(rm.page, 400);
    await rm.page.click('.zp-ask .zpc-input');
    await settle(rm.page, 300);
    const m = await rm.page.evaluate(() => ({ chip: getComputedStyle(document.querySelector('.zp-ask .zpc-chip')).animationName, form: getComputedStyle(document.querySelector('.zp-ask .zpc-form')).transitionDuration, chips: [...document.querySelectorAll('.zp-ask .zpc-chip:not(.zpc-chip--dup)')].filter((c) => getComputedStyle(c).opacity === '1').length, n: document.querySelectorAll('.zp-ask .zpc-chip:not(.zpc-chip--dup)').length }));
    row('prefers-reduced-motion: the bar pop and the chip pop-in are off (animation none, transition 0s) and the chips are fully shown at once', m.chip === 'none' && /^0s(, 0s)*$/.test(m.form) && m.chips === m.n && m.n === ASK_N, JSON.stringify(m));
    await rm.ctx.close();
  });
  // t820u GRAIN: the paper grain overlay (shared/zp-chat-ui.css .zpc::after) shows on Ask (layout bar), idle and after an answer, and on the default chat
  const grainOf = (sel) => document.querySelector(sel) && (() => { const s = getComputedStyle(document.querySelector(sel), '::after'); return { display: s.display, opacity: parseFloat(s.opacity), bg: s.backgroundImage, blend: s.mixBlendMode, pe: s.pointerEvents, anim: s.animationName, content: s.content }; })();
  const grainOk = (g) => !!g && g.display !== 'none' && g.opacity > 0 && /url\(/.test(g.bg) && g.blend === 'multiply' && g.pe === 'none' && g.anim !== 'none';
  await guard('t820u grain rows', async () => {
    const ga = await newPage();
    await ga.page.goto(origin + PAGE + '#zp/ask');
    await ga.page.waitForSelector('.zp-ask .zpc--bar', { timeout: 15000 }).catch(() => {});
    await settle(ga.page, 500);
    const idle = await ga.page.evaluate(grainOf, '.zp-ask .zpc--bar');
    row('t820u grain: Ask (layout bar), idle: the paper grain overlay is present and visible (not display none, opacity > 0, svg background, multiply, pointer-events none, animated)', grainOk(idle), JSON.stringify(idle).slice(0, 140));
    await shotTo(ga.page, 'ask-grain-390-ask.png');
    await ga.page.fill('.zp-ask .zpc-input', 'What do the notes say about courage?');
    await ga.page.press('.zp-ask .zpc-input', 'Enter');
    await ga.page.waitForSelector('.zp-ask .zpc-msg--lib', { timeout: 15000 }).catch(() => {});
    await settle(ga.page, 500);
    const ans = await ga.page.evaluate(grainOf, '.zp-ask .zpc--bar');
    row('t820u grain: Ask (layout bar), after an answer: the grain overlay is still present and visible', grainOk(ans), JSON.stringify(ans).slice(0, 140));
    await ga.ctx.close();
    const gd = await newPage();
    await gd.page.goto(origin + '/zp-chat/');
    await gd.page.waitForSelector('.zpc-panel', { timeout: 15000 }).catch(() => {});
    await settle(gd.page, 400);
    row('t820u grain: the default chat (zp-chat/) still has the same grain', grainOk(await gd.page.evaluate(grainOf, '.zpc')));
    await gd.ctx.close();
    const gr = await newPage({ reducedMotion: 'reduce' });
    await gr.page.goto(origin + PAGE + '#zp/ask');
    await gr.page.waitForSelector('.zp-ask .zpc--bar', { timeout: 15000 }).catch(() => {});
    await settle(gr.page, 400);
    const rmg = await gr.page.evaluate(grainOf, '.zp-ask .zpc--bar');
    row('t820u grain: prefers-reduced-motion keeps the grain but stops its motion (visible, animation none)', !!rmg && rmg.display !== 'none' && rmg.opacity > 0 && /url\(/.test(rmg.bg) && rmg.anim === 'none', JSON.stringify(rmg).slice(0, 140));
    await gr.ctx.close();
  });
  // the DEFAULT layout is unchanged (zp-chat/): greeting + fetched suggestions + the form under a scrolling list, no bar classes
  await guard('default chat row', async () => {
    const dc = await newPage();
    await dc.page.goto(origin + '/zp-chat/');
    await dc.page.waitForSelector('.zpc-panel', { timeout: 15000 }).catch(() => {});
    await settle(dc.page, 900);
    const d = await dc.page.evaluate(() => { const panel = document.querySelector('.zpc-panel'); const kids = [...panel.children].map((c) => c.className.split(' ')[0]); return { bar: !!document.querySelector('.zpc--bar, .zpc-panel--bar, .zpc-chips'), kids, greeting: panel.querySelectorAll('.zpc-msg--lib').length, sugg: [...panel.querySelectorAll('.zpc-suggest .zpc-suggestion')].map((b) => b.textContent), listOverflow: getComputedStyle(panel.querySelector('.zpc-list')).overflowY, hasData: panel.hasAttribute('data-bar'), beta: !!document.querySelector('.zpc > .zpc-beta') }; });
    row('the default chat (zp-chat/) is unchanged: list, form, privacy in that order; the greeting; the two canned suggestions from SUGGEST_API; the list scrolls itself; no bar classes', !d.bar && d.kids.join() === 'zpc-list,zpc-form,zpc-privacy' && d.greeting >= 1 && d.sugg.length === 2 && d.listOverflow === 'auto' && !d.hasData && d.beta, JSON.stringify(d));
    const dl = await dc.page.evaluate(() => ({ tag: (document.querySelector('.zpc > .zpc-beta .zpc-beta-tag') || {}).textContent, line: (document.querySelector('.zpc > .zpc-beta .zpc-beta-line') || {}).textContent }));
    row('t821u the default chat (zp-chat/) STILL shows the Beta mark with "Help make it better." next to it (owner ZP_CHAT_UI.betaLabel / betaLine)', dl.tag === ZP_CHAT_UI.betaLabel && dl.line === ZP_CHAT_UI.betaLine && /help make it better/i.test(dl.line), JSON.stringify(dl));
    await dc.ctx.close();
  });
  // t821u: Ask (layout bar) keeps only the Beta mark at the bottom; no "help make it better" text anywhere on the page
  await guard('Ask beta mark only', async () => {
    const ab = await newPage();
    await ab.page.goto(origin + PAGE + '#zp/ask');
    await ab.page.reload({ waitUntil: 'load' });
    await ab.page.waitForSelector('.zp-ask .zpc--bar', { timeout: 15000 }).catch(() => {});
    await settle(ab.page, 700);
    const b = await ab.page.evaluate(() => {
      const root = document.querySelector('.zp-ask .zpc--bar'), beta = root.querySelector('.zpc-beta'), panel = root.querySelector('.zpc-panel--bar');
      return { tag: (root.querySelector('.zpc-beta .zpc-beta-tag') || {}).textContent, betas: root.querySelectorAll('.zpc-beta').length, lines: document.querySelectorAll('.zpc-beta-line').length, betaText: beta ? beta.textContent : '', body: document.body.innerText, last: root.lastElementChild === beta, below: !!beta && !!panel && beta.getBoundingClientRect().y > panel.getBoundingClientRect().y };
    });
    row('t821u Ask: the Beta mark is present at the bottom (last child of the bar, below the panel) and reads only the owner label', b.betas === 1 && b.tag === ZP_CHAT_UI.betaLabel && b.betaText === ZP_CHAT_UI.betaLabel && b.last && b.below, JSON.stringify({ n: b.betas, t: b.tag, last: b.last, below: b.below }));
    row('t821u Ask: no .zpc-beta-line and no "help make it better" (any case) in the page text', b.lines === 0 && !/help make it better/i.test(b.body), `lines ${b.lines}`);
    await shotTo(ab.page, 'ask-beta-390-bottom.png');
    await ab.ctx.close();
  });
  // ---- Feed ----
  await page.goto(origin + PAGE + '#zp/feed');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.zp-feed-list .zp-item', { timeout: 15000 }).catch(() => {});
  await settle(page, 600);
  row('#zp/feed opens Feed with the thumb on each card', (await page.$$('.zp-feed-list .zp-item')).length >= 12 && (await page.$('.zp-feed-thumb')) !== null);
  const q1 = await page.$eval('.zp-feed-list .zp-text', (e) => getComputedStyle(e).fontFamily).catch(() => '');
  const c1 = await page.$eval('.zp-credit-title', (e) => getComputedStyle(e).fontFamily).catch(() => '');
  row('Feed: quote body is Times New Roman, the credit line is Zuniga Mission', /Times New Roman/.test(q1) && /Zuniga Mission/.test(c1), `${q1.slice(0, 30)} | ${c1.slice(0, 30)}`);
  const hdrBox = await page.$eval('.zp-head', (e) => { const s = getComputedStyle(e); return { pos: s.position, h: Math.round(e.getBoundingClientRect().height) }; });
  row('the sticky header leaves room: shorter than a quarter of the viewport (so it does not eat the scroll)', hdrBox.h < H / 4, `${hdrBox.pos} ${hdrBox.h}px`);
  await shot(page, 'feed');
  await guard('Feed scroll', () => scrollProbe(page, 'Feed tab'));

  // ---- Books ----
  await page.goto(origin + PAGE + '#zp/books');
  await page.waitForSelector('.zp-grid .zp-card', { timeout: 15000 }).catch(() => {});
  await settle(page, 700);
  row('#zp/books opens Books: jackets, sorts, Grid/List and the book search', (await page.$$('.zp-grid .zp-card')).length === 30 && (await page.$$('.zp-cover-img')).length > 0 && (await page.$$('.zp-sort button')).length === 4 && (await page.$('.zp-bq')) !== null);
  row('Books: the count under a title comes from the payload (20 notes)', /20 notes/i.test(await page.textContent('.zp-cap-count').catch(() => '')));
  await shot(page, 'books');
  await guard('Books scroll', () => scrollProbe(page, 'Books tab'));

  // ---- a book page ----
  await page.goto(origin + PAGE + '#zp/' + encodeURIComponent(COVER_IDS[0]));
  await page.waitForSelector('.zp-book .zp-item', { timeout: 15000 }).catch(() => {});
  await settle(page, 700);
  row('a book page: cover, Buy on Amazon, "Blake · on this book", the notes, previous / next', (await page.$('.zp-book-head .zp-cover')) !== null && (await page.$('.zp-buy')) !== null && /on this book/i.test(await page.textContent('.zp-blurb .zp-tag').catch(() => '')) && (await page.$$('.zp-book .zp-item')).length === 23 && (await page.$('.zp-pager')) !== null);
  await shot(page, 'book');
  await guard('book page scroll', () => scrollProbe(page, 'book page'));

  // ---- hostile text renders inert ----
  await page.goto(origin + PAGE + '#zp/' + encodeURIComponent(COVER_IDS[2]));
  await page.waitForSelector('.zp-book .zp-item', { timeout: 15000 }).catch(() => {});
  await settle(page, 600);
  const inert = await page.evaluate(() => ({ pwn: document.title.includes('PWNED'), imgX: !!document.querySelector('img[src="x"], img[src="y"]'), scriptEls: document.querySelectorAll('.zp-book script, .zp-main script').length, svgs: document.querySelectorAll('.zp-blurb svg').length, text: document.querySelector('.zp-book').innerText }));
  row('hostile text (<img onerror>, <script>, <svg onload>) renders as plain text: nothing ran, no element was made', inert.pwn === false && !inert.imgX && inert.scriptEls === 0 && inert.svgs === 0 && inert.text.includes('<img src=x onerror=') && inert.text.includes('<svg onload='), `title ran: ${inert.pwn}`);
  await page.goto(origin + PAGE + '#zp/books');
  await page.waitForSelector('.zp-grid .zp-card', { timeout: 15000 }).catch(() => {});
  const titleOk = await page.evaluate(() => [...document.querySelectorAll('.zp-cap-title')].some((e) => e.textContent === 'Tom & "Jerry" <i>x</i>') && document.querySelectorAll('.zp-cap-title i').length === 0);
  row('a hostile title (Tom & "Jerry" <i>x</i>) shows literally in the grid', titleOk);

  // ---- Join: shown to 24 h visitors only ----
  const joinBtn = await page.$('.zp-joinbtn');
  row('a 24 h visitor (not paid) sees one small "Join" header button', joinBtn !== null && (await joinBtn.textContent()).trim() === 'Join');
  if (joinBtn) {
    await joinBtn.click();
    await page.waitForSelector('.zpa-pop .zp-join-btn', { timeout: 8000 }).catch(() => {});
    row('Join opens the pop-in: the price line and the Join buttons (shared/zp-join.js) are inside it, not on the page', (await page.$$('.zpa-pop .zp-join-btn')).length === 2 && /\$/.test(await page.textContent('.zpa-pop-card p').catch(() => '')) && !/\$/.test(await page.evaluate(() => { const c = document.querySelector('.zpa-pop'); const clone = document.body.cloneNode(true); clone.querySelector('.zpa-pop')?.remove(); return clone.innerText; })));
    await page.click('.zpa-pop-close');
    row('the pop-in closes', (await page.$('.zpa-pop')) === null);
  }
  const paid = await newPage();
  state.session = 200;
  await paid.page.goto(origin + PAGE + '#zp/feed');
  await paid.page.waitForSelector('.zp-head', { timeout: 15000 }).catch(() => {});
  await settle(paid.page, 500);
  row('a paid member (kind member) sees no Join button', (await paid.page.$('.zp-joinbtn')) === null && !/Join/.test(await paid.page.evaluate(() => document.body.innerText)));
  state.session = 401;
  await paid.ctx.close();

  // ---- the password step comes first ----
  state.pw = { state: 'email' };
  const pw = await newPage();
  await pw.page.goto(origin + PAGE);
  await pw.page.waitForSelector('#zpn-pw:not([hidden])', { timeout: 15000 }).catch(() => {});
  await settle(pw.page, 500);
  const pwState = await pw.page.evaluate(() => ({ title: document.getElementById('zpn-pw-title').textContent, email: !document.getElementById('zpn-pw-s1').hidden, tabs: document.querySelectorAll('.zp-nav').length, app: !document.getElementById('zp-app') || document.getElementById('zp-app').hidden, chat: document.querySelectorAll('.zpc').length, sh: document.scrollingElement.scrollHeight }));
  row('first visit: "Enter your email" shows BEFORE the tabs; no tabs, no notebook, no chat until the password exists', pwState.title === 'Enter your email' && pwState.email && pwState.tabs === 0 && pwState.app && pwState.chat === 0, JSON.stringify(pwState));
  await shot(pw.page, 'password');
  state.pw = { state: 'create', mode: 'set' };
  await pw.page.reload({ waitUntil: 'load' });
  await pw.page.waitForSelector('#zpn-pw:not([hidden])', { timeout: 15000 }).catch(() => {});
  await settle(pw.page, 400);
  row('a fresh sign-in link: "Set your password" with Password + Confirm password', (await pw.page.textContent('#zpn-pw-title')) === 'Set your password' && !(await pw.page.$eval('#zpn-pw-s2', (e) => e.hidden)));
  await pw.ctx.close();
  state.pw = { state: 'none' };
  await page.context().close();
}

await browser.close();
srv.close();
console.log(`\n${fails.length ? 'FAIL' : 'PASS'} zp-og-app-browser: ${pass} passed, ${fails.length} failed${fails.length ? ' (' + fails.join(' | ') + ')' : ''}`);
process.exit(fails.length ? 1 : 0);
