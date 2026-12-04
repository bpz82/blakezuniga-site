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

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const OLD = argv.includes('--old');
const ROOT = path.resolve(arg('--root', path.join(HERE, '..')));
const OUT = path.resolve(arg('--out', path.join(HERE, '..', 'build-t640u', 'zp-notes-shots')));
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
  // ---- Ask (default) ----
  const { page, errors } = await newPage();
  await page.goto(origin + PAGE, { waitUntil: 'load' });
  await page.waitForSelector('.zp-head', { timeout: 15000 }).catch(() => {});
  await page.waitForSelector('.zp-ask .zpc', { timeout: 15000 }).catch(() => {});
  await settle(page, 600);
  const tabs = await page.$$eval('.zp-nav button', (els) => els.map((e) => ({ t: e.textContent.trim(), cur: e.getAttribute('aria-current') })));
  row('three tabs in this order: Ask, Feed, Books', tabs.map((x) => x.t).join() === 'Ask,Feed,Books', tabs.map((x) => x.t).join());
  row('Ask is the default view (no hash): it is the current tab and the chat is mounted in it', tabs[0] && tabs[0].cur === 'page' && (await page.$('.zp-ask .zpc')) !== null);
  row('the chat keeps its privacy line under the input', /reviewed during the beta/i.test(await page.textContent('.zp-ask .zpc-privacy').catch(() => '')));
  const body = await page.evaluate(() => document.body.innerText);
  row('no "Sample preview" anywhere, no Search / Saved tab, no star button', !/sample preview/i.test(body) && !/Search|Saved/.test(tabs.map((x) => x.t).join()) && (await page.$('.zp-fav')) === null);
  const fam = await page.evaluate(() => ({ title: getComputedStyle(document.querySelector('.zp-title')).fontFamily, input: getComputedStyle(document.querySelector('.zp-ask .zpc-input')).fontFamily }));
  row('the notebook header title is ZUNIGA PHILOSOPHY in Zuniga Mission; the Ask chat input stays in its own face (Times New Roman)', /Zuniga Mission/.test(fam.title) && /Times New Roman/.test(fam.input), `${fam.title.slice(0, 24)} | ${fam.input.slice(0, 24)}`);
  await shot(page, 'ask');
  // a canned long answer so Ask is taller than the viewport
  await page.fill('.zp-ask .zpc-input', 'What do the notes say about patience?');
  await page.click('.zp-ask .zpc-send');
  await page.waitForSelector('.zp-ask .zpc-msg--lib', { timeout: 15000 }).catch(() => {});
  await settle(page, 800);
  const listBox = await page.$eval('.zp-ask .zpc-list', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: Math.min(r.y + 300, innerHeight - 100) }; }).catch(() => null);
  await guard('Ask scroll', () => scrollProbe(page, 'Ask tab (after a canned long answer)', listBox || undefined));
  const chatOverflow = await page.$eval('.zp-ask .zpc-list', (e) => getComputedStyle(e).overflowY).catch(() => '');
  row('Ask: the chat message list does not scroll on its own (a finger on the list scrolls the page)', chatOverflow === 'visible', chatOverflow);
  // a tab switch keeps the conversation
  await page.click('.zp-nav button[data-view="feed"]');
  await settle(page, 500);
  await page.click('.zp-nav button[data-view="ask"]');
  await settle(page, 500);
  row('Ask: the conversation survives a tab switch (the chat is moved, not rebuilt)', (await page.$$('.zp-ask .zpc-msg--lib')).length >= 1);
  row('no page error and no request to another origin on the Ask tab', errors.length === 0 && external.length === 0, errors.concat(external).join(' | '));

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
  row('a book page: cover, Buy on Amazon, "Blake · on this book", the notes, previous / next', (await page.$('.zp-book-head .zp-cover')) !== null && (await page.$('.zp-buy')) !== null && /on this book/i.test(await page.textContent('.zp-blurb .zp-tag').catch(() => '')) && (await page.$$('.zp-book .zp-item')).length === 20 && (await page.$('.zp-pager')) !== null);
  await shot(page, 'book');
  await guard('book page scroll', () => scrollProbe(page, 'book page'));

  // ---- routes ----
  for (const h of ['#zp/search', '#zp/saved', '#zp', '#zp/ask']) {
    await page.goto(origin + PAGE + h);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.zp-head', { timeout: 15000 }).catch(() => {});
    await settle(page, 500);
    row(`${h} opens Ask`, (await page.$eval('.zp-nav [aria-current="page"]', (e) => e.textContent.trim()).catch(() => '')) === 'Ask' && (await page.$('.zp-ask')) !== null);
  }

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
