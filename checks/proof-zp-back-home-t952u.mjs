#!/usr/bin/env node
/*
 * checks/proof-zp-back-home-t952u.mjs (t952u; Blake 7:57 PM ET Dec 9 2026: "put a small back button in the top left corner of ZP ... that way we can
 * get back to the home page"; NOT t640u; append-only).
 * Goal as behaviour: every Zuniga Philosophy VISITOR page (landing, success, notes incl. its password step, chat) shows ONE small Home-icon link in the
 * top-left corner that goes to the main site (a real <a>, same tab) after the shared exact-copy confirmation dialog. It comes from the ONE module shared/zp-back-home.js (one mount line per page, no
 * per-page markup or CSS), reads the main origin from its one owner (shared/zp-main-origin.js), never sits on ZP content or controls (phone 393x852 and
 * desktop 1280x800), and is absent from the mock checkout (stands in for Stripe) and from the emails.
 * Part A (Node, no browser): module, mount lines, owner, CSS, no copies, no new global, routing, viewport-fit, idempotent mount on a tiny fake DOM.
 * Part B (Playwright chromium on a local static server, API calls stubbed; prints SKIP-FAIL and exits 2 when there is no browser): for each page at
 *   393x852 and 1280x800 the link is visible, 44x44, within 16-64px of the top and left edges, in the top-left quadrant, and overlaps no other visible
 *   interactive element or heading/title (links, buttons, inputs, h1-h3, [data-zp-title], the notes .zp-head and chat .zpc-head children); an open
 *   modal <dialog> sits above it.
 * Part C (the SIGNED-OUT GATE, the real function): a Node http server sends every /zp-member/* request through the REAL functions/zp-member/_middleware.js
 *   onRequest (-> shared/zp-accept-gate.js gateRequest, env {} = no secret = nobody accepted); the paths the gate lets through (the shared js/css, /shared/*)
 *   are served from root as Pages would (context.next). wrangler / miniflare are not installed here and there is no network, so this is the gate FUNCTION
 *   called in-process with a real Request, not wrangler pages dev; the 403 body is the real invitationHtml. For /zp-member/notes/ and /zp-member/success/
 *   at 393x852 and 1280x800: status 403, "by invitation" copy, ONE a.zp-back-home (href https://blakezuniga.com/, 44x44, 16-64px from the top and left),
 *   overlapping no heading/link/input/button/paragraph of the gate, topmost at its centre, no sideways scroll; the gate's own "Apply for access" link
 *   still goes to the ZP landing. Chat (A7, B chat rows): zero a.zp-back-home; zp-chat/index.html, shared/zp-chat-ui.js/.css byte-identical to 7e596af (sha256).
 * Usage: node checks/proof-zp-back-home-t952u.mjs [root]     (root defaults to this checkout)
 * RECORDED RUNS (t952u fix2): see the REGISTRY row (FAIL-BEFORE against /tmp/backbtn-fix2-before = cc03bc1; PASS-AFTER on the fix2 tree).
 *   Earlier build runs, superseded: 7e596af copy exit 1, 20/45; cc03bc1 exit 0, 105/105 (chevron then also on chat).
 * MEASUREMENT CHANGE (items 6-7, Blake's follow-up UI request): the old chevron becomes a Home icon and exact-copy confirmation;
 * A20 + notes-app browser rows assert that new behavior. A9 now skips .scratch archives/proofs, which are not deployed pages.
 * Retarget FAIL-before on .scratch/five/before-628928d: .scratch/logs/six-nine-back-home-retarget-fail-before.txt.
 * PASS-after: .scratch/logs/six-nine-back-home-after.txt. Full dialog dismissal / Yes / return-origin behavior is in verify-master-browser.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const rd = (f) => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch (_) { return ''; } };
const has = (f) => fs.existsSync(path.join(root, f));
const imp = async (f) => { try { return await import(pathToFileURL(path.join(root, f)).href + '?t=' + Date.now()); } catch (_) { return null; } };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
let pass = 0; const fails = [];
const ok = (name, cond, detail = '') => { if (cond) { pass++; } else { fails.push(name + (detail ? '  [' + detail + ']' : '')); console.log('FAIL ' + name + (detail ? '  [' + detail + ']' : '')); } };
const count = (s, needle) => s.split(needle).length - 1;

const MOD = 'shared/zp-back-home.js';
const OWNER = 'shared/zp-main-origin.js';
const modSrc = rd(MOD), modCode = strip(modSrc);
const M = await imp(MOD);
const O = await imp(OWNER);
const R = await imp('shared/zp-routes.js');
const MAIN = O && O.MAIN_ORIGIN;

// ------------------------------------------------------------------ A. Node
console.log('A. module, mount lines, owner, CSS (Node)');
ok('A1 shared/zp-back-home.js exists and exports mountBackHome (DOM-free import)', has(MOD) && !!M && typeof M.mountBackHome === 'function');
ok('A2 the main origin has one owner: shared/zp-main-origin.js exports MAIN_ORIGIN, and ZP_ROUTES.mainOrigin is the same value', typeof MAIN === 'string' && /^https:\/\/blakezuniga\.com$/.test(MAIN) && !!R && R.ZP_ROUTES.mainOrigin === MAIN);
ok('A3 the module imports only the owner (no zp-routes: the cover must not load the route table), and types no origin itself', /import \{ MAIN_ORIGIN, returnOriginFrom \} from '\.\/zp-main-origin\.js'/.test(modCode) && count(modCode, 'import ') === 1 && !/['"`]https?:\/\/[^'"`]*(blakezuniga|zp\.)/.test(modCode));
{
  const typists = [];
  for (const d of ['shared', 'zuniga-philosophy', 'zp-member', 'zp-chat']) {
    const walk = (dir) => { for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) { const rel = dir + '/' + e.name; if (e.isDirectory()) walk(rel); else if (/\.(m?js|html)$/.test(e.name) && /['"`]https:\/\/blakezuniga\.com['"`]/.test(strip(rd(rel)))) typists.push(rel); } };
    try { walk(d); } catch (_) { /* absent dir */ }
  }
  ok('A4 no ZP page / module outside the owner and the pre-existing pay return-origin list types the main origin as a literal (the back button never retypes it)', !typists.some((f) => f === MOD || f === 'zp-chat/index.html' || f.startsWith('zuniga-philosophy/') || f.startsWith('zp-member/')), typists.join(', '));
}
// one mount line per page, through the shared module
const landing = strip(rd('zuniga-philosophy/zp-landing.js'));
const member = strip(rd('zp-member/zp-member.js'));
const chatHtml = rd('zp-chat/index.html');
ok('A5 landing: zp-landing.js mounts the shared module exactly once (one caught dynamic import line)', count(landing, "'../shared/zp-back-home.js'") === 1 && count(landing, 'mountBackHome(') === 1 && /import\('\.\.\/shared\/zp-back-home\.js'\)\.then\([^;]*\.catch\(/.test(landing));
ok('A6 success + notes: zp-member/zp-member.js mounts it exactly once, guarded to skip data-page mock-checkout', count(member, "'../shared/zp-back-home.js'") === 1 && count(member, 'mountBackHome(') === 1 && /!== 'mock-checkout'\) import\('\.\.\/shared\/zp-back-home\.js'\)/.test(member));
{
  const sha = (f) => crypto.createHash('sha256').update(fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f)) : 'absent').digest('hex');
  const PIN = { 'zp-chat/index.html': '4627ccebffee87c124496c2a5f1790b7999f601bed6323cdbd5f89118944d597', 'shared/zp-chat-ui.js': '0978aa84bc27ece4fd37388d79aeb0cb70bf5880d9a39d7bce9e9df0a47ee109', 'shared/zp-chat-ui.css': 'f94c3c45ea33b9a538b493514016bc2dc1610d21463f3082bbee414a2c70792c' };
  const bad = Object.keys(PIN).filter((f) => sha(f) !== PIN[f]);
  ok('A7 chat: NO back chevron on the chat page: zp-chat/index.html has no zp-back-home / mountBackHome, and it, shared/zp-chat-ui.js and shared/zp-chat-ui.css are byte-identical to 7e596af (sha256 pins)', !/zp-back-home|mountBackHome/.test(chatHtml) && bad.length === 0, bad.join(', ') || 'a mount reference remains');
  ok('A7b the module carries no chat nudge (no zpc selector): the chat layout is untouched', !/zpc/.test(modCode));
}
ok('A8 the success and notes pages load the shared script (zp-member.js) and no other back-button script; the mock checkout page has none', ['zp-member/success/index.html', 'zp-member/notes/index.html'].every((f) => count(rd(f), 'zp-member.js') >= 1 && !/zp-back-home/.test(rd(f))) && !/zp-back-home|back-home/.test(rd('zp-member/mock-checkout/index.html')));
{
  // no copies: nothing outside the module (and this check) carries the class, the style id, the label, or builds the link
  const hits = [];
  const walkAll = (dir) => { for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) { if (['node_modules', '.git', '.scratch', 'retired', 'photos', 'assets', 'models', 'checks', 'tools', 'amp13', 'apps', 'photo-tv'].includes(e.name)) continue; const rel = dir ? dir + '/' + e.name : e.name; if (e.isDirectory()) walkAll(rel); else if (/\.(m?js|html|css)$/.test(e.name) && rel !== MOD && /zp-back-home-style|class="zp-back-home|Back to blakezuniga|\.zp-back-home\{/.test(rd(rel))) hits.push(rel); } };
  walkAll('');
  ok('A9 no page copies the markup, the CSS or the label (outside shared/zp-back-home.js)', hits.length === 0, hits.join(', '));
}
ok('A10 the emails and the Pages functions have no back button', !fs.readdirSync(path.join(root, 'emails')).some((f) => /back-home/.test(rd('emails/' + f))) && !fs.readdirSync(path.join(root, 'functions'), { recursive: true }).some((f) => /\.(m?js)$/.test(f) && /zp-back-home/.test(rd('functions/' + f))));
// CSS
const cssOf = (() => { const m = /return `([\s\S]*?)`;\n\}/.exec(modSrc); return m ? m[1] : ''; })();
ok('A11 CSS: one style element id zp-back-home-style, injected once', count(modCode, "'zp-back-home-style'") === 1 && /getElementById\(STYLE_ID\)/.test(modCode));
ok('A12 CSS: position:fixed; top:max(16px, env(safe-area-inset-top)); left:max(16px, env(safe-area-inset-left))', /position:fixed/.test(cssOf) && /top:\$\{TOP\}/.test(cssOf) && /left:\$\{LEFT\}/.test(cssOf) && /const TOP = 'max\(16px, env\(safe-area-inset-top\)\)'/.test(modCode) && /const LEFT = 'max\(16px, env\(safe-area-inset-left\)\)'/.test(modCode));
ok('A13 CSS: 44x44 tap target, transparent, muted ink, stronger on hover, focus-visible outline, tokens only (no hex / rgb / named colour, no font stack)', /width:44px;height:44px/.test(cssOf) && /background:transparent/.test(cssOf) && /color:var\(--zp-ink-muted\)/.test(cssOf) && /:hover\{color:var\(--zp-ink-strong\)/.test(cssOf) && /:focus-visible\{outline:2px solid var\(--zp-ink-strong\)/.test(cssOf) && !/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\b(black|white)\b|font-family|Times|Georgia|serif/i.test(cssOf));
ok('A14 no new window global (no window.* assignment, no __name, no globalThis write) in the module or the three mount lines', !/\bwindow\.\w+\s*=|\bglobalThis\.\w+\s*=|\b__\w+__?\s*=/.test(modCode + landing + member + chatHtml.replace(/<[^>]*>/g, '')));
// routing
ok('A15 the zp host serves the module and its owner (routeFor next) and the pages stay allowed', !!R && ['/shared/zp-back-home.js', '/shared/zp-main-origin.js'].every((p) => R.routeFor('https://zp.blakezuniga.com' + p).action === 'next'));
ok('A16 every page that mounts it has viewport-fit=cover (the safe-area env() values apply)', ['zuniga-philosophy/index.html', 'zp-member/success/index.html', 'zp-member/notes/index.html', 'zp-chat/index.html'].every((f) => /<meta name="viewport"[^>]*viewport-fit=cover/.test(rd(f))));
// the signed-out gate page: built by the REAL invitationHtml
const G = await imp('shared/zp-accept-gate.js');
const gateHtml = G && typeof G.invitationHtml === 'function' ? G.invitationHtml() : '';
ok('A19 gate: the by-invitation page mounts the shared module through exactly one caught dynamic import (no markup / CSS copy in the gate) and has viewport-fit=cover',
  count(gateHtml, '/shared/zp-back-home.js') === 1 && count(gateHtml, 'mountBackHome(') === 1 && /import\('\/shared\/zp-back-home\.js'\)\.then\(\(B\) => B\.mountBackHome\(document\)\)\.catch\(/.test(gateHtml) && /<meta name="viewport"[^>]*viewport-fit=cover/.test(gateHtml)
  && !/class="zp-back-home|\.zp-back-home\{|zp-back-home-style|Back to blakezuniga/.test(rd('shared/zp-accept-gate.js')), 'refs in gate html: ' + count(gateHtml, 'zp-back-home'));
// behaviour on a tiny fake DOM
{
  const mk = (tag) => ({ tag, children: [], attrs: {}, id: '', className: '', textContent: '', setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.children.push(c); return c; } });
  const fake = () => { const all = []; const doc = { head: mk('head'), body: mk('body'), createElement: (t) => mk(t), createElementNS: (_n, t) => mk(t), getElementById(id) { return [...doc.head.children, ...doc.body.children].find((c) => c.id === id) || null; }, querySelector(sel) { const m = /^a\.(.+)$/.exec(sel); return m ? doc.body.children.find((c) => c.tag === 'a' && c.className === m[1]) || null : null; } }; return doc; };
  if (M && typeof M.mountBackHome === 'function') {
    const d = fake();
    const a1 = M.mountBackHome(d), a2 = M.mountBackHome(d);
    const links = d.body.children.filter((c) => c.tag === 'a'), styles = d.head.children.filter((c) => c.tag === 'style' && c.id === 'zp-back-home-style');
    ok('A17 mountBackHome renders one <a href=MAIN_ORIGIN/> with an accessible name, twice -> still one link and one style (idempotent)', links.length === 1 && styles.length === 1 && a1 === a2 && a1.getAttribute('href') === MAIN + '/' && a1.getAttribute('href') === 'https://blakezuniga.com/' && /^Back to blakezuniga\.com$/.test(a1.getAttribute('aria-label')) && !a1.getAttribute('target'));
    ok('A18 mountBackHome never throws: no document, a half document, and a throwing document all return null', M.mountBackHome(null) === null && M.mountBackHome({}) === null && M.mountBackHome({ head: {}, body: {}, createElement() { throw new Error('boom'); }, querySelector() { return null; }, getElementById() { return null; } }) === null);
    const svg = a1.children.find((c) => c.tag === 'svg'), path = svg && svg.children.find((c) => c.tag === 'path');
    ok('A20 Home icon + lazy confirmation: no chevron, dialog aria hook, real href, and no eager second body child', !!svg && svg.getAttribute('data-icon') === 'home' && !!path && path.getAttribute('d') !== 'M14.5 5.5 8 12l6.5 6.5'
      && a1.getAttribute('aria-haspopup') === 'dialog' && a1.getAttribute('href') === MAIN + '/' && d.body.children.length === 1
      && /Back to blakezuniga\.com\?/.test(modSrc) && /No, stay here/.test(modSrc) && /showModal/.test(modCode) && /preventDefault/.test(modCode));
  } else { ok('A17 mountBackHome renders one <a href=MAIN_ORIGIN/> ... (idempotent)', false, 'module missing'); ok('A18 mountBackHome never throws', false, 'module missing'); ok('A20 Home icon + lazy confirmation', false, 'module missing'); }
}
console.log(`A done: ${pass} passed, ${fails.length} failed`);

// ------------------------------------------------------------------ B. browser
console.log('B. browser: placement and overlap (Playwright)');
const loadPlaywright = () => {
  for (const base of ['/workspace/website/shared-tools/node-checks/', root + '/', process.cwd() + '/']) {
    const req = createRequire(base + 'x.js');
    for (const n of ['playwright', 'playwright-core']) { try { return req(n); } catch (_) { /* next */ } }
  }
  return null;
};
const browserCandidates = () => {
  const out = [];
  const pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  try {
    const dirs = fs.readdirSync(pw).sort((a, b) => (+b.split('-').pop() || 0) - (+a.split('-').pop() || 0));
    for (const d of dirs) if (/^chromium-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-linux64', 'chrome'));
    for (const d of dirs) if (/^chromium_headless_shell-\d+$/.test(d)) out.push(path.join(pw, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
  } catch (_) { /* none */ }
  out.unshift('/usr/bin/google-chrome', '/usr/bin/chromium');
  return out.filter((p) => fs.existsSync(p));
};
const pwLib = loadPlaywright();
const exe = browserCandidates()[0];
if (!pwLib || !exe) { console.log('SKIP-FAIL no playwright / chromium found'); process.exit(2); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const state = { pw: { state: 'none' }, claim: 200 };
const LIB = { v: 2, books: [{ id: 'b1', title: 'The Invented Ledger', author: 'A. Author', toc_page: 1, blurb: 'An invented blurb.', notes: Array.from({ length: 6 }, (_, i) => ({ id: 'n' + i, text: 'Invented note ' + i + ': the lantern keeps its own counsel.' })) }] };
const json = (r, status, body) => { r.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify(body)); };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  let p = decodeURIComponent(u.pathname);
  if (p === '/api/zp-library') return json(r, 200, LIB);
  if (p === '/api/zp-password') return json(r, 200, state.pw);
  if (p === '/api/zp-session') return json(r, 401, { error: 'unauthorized' });
  if (p === '/api/zp-claim') return state.claim === 200 ? json(r, 200, { member: true, plan: 'monthly' }) : json(r, state.claim, { error: 'x' });
  if (p === '/api/zp-chat-suggest' || p.startsWith('/api/')) return json(r, 200, { ok: true, suggestions: [{ q: 'What do the notes say about patience?' }] });
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const origin = `http://127.0.0.1:${srv.address().port}`;
let browser;
try { browser = await pwLib.chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); } catch (e) { console.log('SKIP-FAIL browser would not launch: ' + (e && e.message)); srv.close(); process.exit(2); }

const SIZES = [{ name: '393x852', w: 393, h: 852, mobile: true }, { name: '1280x800', w: 1280, h: 800, mobile: false }];
// pages: path + a function that waits until the page state is shown
const PAGES = [
  { id: 'landing', url: '/zuniga-philosophy/', wait: async (pg) => { await pg.waitForSelector('.zps-cover-btn', { timeout: 8000 }); } },
  { id: 'success-confirmed', url: '/zp-member/success/?session_id=cs_mock_abc', claim: 200, wait: async (pg) => { await pg.waitForSelector('#zpm-in:not([hidden])', { timeout: 8000 }); } },
  { id: 'success-cannot', url: '/zp-member/success/?session_id=cs_mock_abc', claim: 404, wait: async (pg) => { await pg.waitForSelector('#zpm-failed:not([hidden])', { timeout: 15000 }); } },
  { id: 'notes-password-step', url: '/zp-member/notes/', pw: { state: 'email' }, wait: async (pg) => { await pg.waitForSelector('#zpn-pw:not([hidden])', { timeout: 8000 }); } },
  { id: 'notes-app', url: '/zp-member/notes/', pw: { state: 'none' }, wait: async (pg) => { await pg.waitForSelector('.zp-head', { timeout: 8000 }); await pg.waitForTimeout(400); } },
  // chat: NO chevron (it keeps its own "‹ Back" to the ZP landing); its Back link and title sit where they did at 7e596af (measured there: see CHAT_AT_7E596AF)
  { id: 'chat', url: '/zp-chat/', none: true, wait: async (pg) => { await pg.waitForSelector('.zpc-head', { timeout: 8000 }); } },
];
// rects [left, top, right, bottom] of .zpc-back / .zpc-title / .zpc-head: the page is byte-identical to 7e596af (A7), so these are its layout (no chevron nudge: back left = 16 / 284)
const CHAT_AT_7E596AF = {
  '393x852': { back: [16, 10, 73.8, 54], title: [60.5, 18.6, 332.5, 45.4], head: [16, 10, 377, 54] },
  '1280x800': { back: [284, 10, 341.8, 54], title: [472.3, 13.3, 807.7, 50.7], head: [284, 10, 996, 54] },
};
const probe = (extraSel) => {
  const link = document.querySelector('a.zp-back-home');
  const count = document.querySelectorAll('a.zp-back-home').length;
  if (!link) return { count };
  const r = link.getBoundingClientRect();
  const cs = getComputedStyle(link);
  const vis = (e) => { const b = e.getBoundingClientRect(); if (b.width < 1 || b.height < 1) return false; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || n.hidden || (s.opacity === '0' && n !== document.body)) return false; } return true; };
  const rect = (b) => ({ l: Math.round(b.left * 10) / 10, t: Math.round(b.top * 10) / 10, r: Math.round(b.right * 10) / 10, b: Math.round(b.bottom * 10) / 10 });
  const textRect = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); const b = rg.getBoundingClientRect(); return b.width ? b : e.getBoundingClientRect(); };
  const sel = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"]),h1,h2,h3,[data-zp-title],.zp-head *,.zpc-head *' + (extraSel ? ',' + extraSel : '');
  const hits = [];
  for (const e of document.querySelectorAll(sel)) {
    if (e === link || link.contains(e) || e.closest('dialog:not([open])') || !vis(e)) continue;
    const isText = /^H[123]$/.test(e.tagName) || e.hasAttribute('data-zp-title');
    const b = isText ? textRect(e) : e.getBoundingClientRect();
    const w = Math.min(b.right, r.right) - Math.max(b.left, r.left), h = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
    if (w > 0.5 && h > 0.5) hits.push((e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')) + ' ' + JSON.stringify(rect(b)));
  }
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const topEl = document.elementFromPoint(cx, cy);
  return { count, href: link.getAttribute('href'), tag: link.tagName, rect: rect(r), vis: vis(link), pos: cs.position, topIsLink: topEl === link || link.contains(topEl), hits, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, label: link.getAttribute('aria-label'), target: link.getAttribute('target') };
};

const external = [];
for (const pg of PAGES) {
  for (const S of SIZES) {
    const tag = `B ${pg.id} @${S.name}`;
    const ctx = await browser.newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 1, isMobile: S.mobile, hasTouch: S.mobile });
    const page = await ctx.newPage();
    await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.origin === origin || u.protocol === 'data:' || u.protocol === 'blob:') return r.continue(); external.push(u.origin); return r.abort(); });
    state.pw = pg.pw || { state: 'none' };
    state.claim = pg.claim || 200;
    let loaded = true;
    try { await page.goto(origin + pg.url, { waitUntil: 'domcontentloaded' }); await pg.wait(page); await page.waitForSelector('a.zp-back-home', { timeout: 3000 }).catch(() => { }); await page.waitForTimeout(250); } catch (e) { loaded = false; }
    ok(`${tag}: the page reached its state`, loaded);
    const m = await page.evaluate(probe).catch(() => ({ count: -1 }));
    if (pg.none) {
      ok(`${tag}: NO a.zp-back-home on the chat page`, m.count === 0, 'count ' + m.count);
      const c = await page.evaluate(() => { const rr = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map((n) => Math.round(n * 10) / 10); }; return { back: rr(document.querySelector('.zpc-back')), backHref: (document.querySelector('.zpc-back') || {}).getAttribute ? document.querySelector('.zpc-back').getAttribute('href') : null, title: rr(document.querySelector('.zpc-title')), head: rr(document.querySelector('.zpc-head')) }; }).catch(() => ({}));
      if (process.env.ZP_PRINT_CHAT) console.log('CHAT ' + S.name + ' ' + JSON.stringify(c));
      const want = CHAT_AT_7E596AF[S.name];
      ok(`${tag}: the chat's own "‹ Back" link and title are at the same rects as at 7e596af`, !!want && JSON.stringify(c.back) === JSON.stringify(want.back) && JSON.stringify(c.title) === JSON.stringify(want.title) && JSON.stringify(c.head) === JSON.stringify(want.head), JSON.stringify(c) + ' vs ' + JSON.stringify(want));
      await ctx.close();
      continue;
    }
    ok(`${tag}: exactly one back link`, m.count === 1, 'count ' + m.count);
    if (m.count === 1) {
      ok(`${tag}: a real <a href="https://blakezuniga.com/">, same tab, accessible name`, m.tag === 'A' && m.href === 'https://blakezuniga.com/' && !m.target && m.label === 'Back to blakezuniga.com', `${m.tag} ${m.href} ${m.label} ${m.target}`);
      ok(`${tag}: visible, position fixed, 44x44`, m.vis && m.pos === 'fixed' && Math.abs((m.rect.r - m.rect.l) - 44) < 0.6 && Math.abs((m.rect.b - m.rect.t) - 44) < 0.6, JSON.stringify(m.rect));
      ok(`${tag}: top-left quadrant, 16-64px from the top and left edges`, m.rect.l >= 16 && m.rect.l <= 64 && m.rect.t >= 16 && m.rect.t <= 64 && m.rect.r < m.vw / 2 && m.rect.b < m.vh / 2, JSON.stringify(m.rect));
      ok(`${tag}: nothing else interactive or a heading/title overlaps it`, m.hits.length === 0, m.hits.join(' | '));
      ok(`${tag}: it is the topmost element at its centre (nothing covers it) and the page has no sideways scroll`, m.topIsLink && m.sw <= m.vw, `top=${m.topIsLink} scrollWidth ${m.sw} vs ${m.vw}`);
    }
    if (pg.id === 'landing') {
      // a modal dialog is in the top layer: it sits above the button and its close x stays reachable
      const d = await page.evaluate(async () => {
        const b = document.querySelector('.zps-cover-btn');
        if (!b) return { err: 'no sign-in button' };
        b.click();
        await new Promise((r) => setTimeout(r, 400));
        const dlg = document.querySelector('dialog[open]');
        const link = document.querySelector('a.zp-back-home');
        if (!dlg || !link) return { err: 'no dialog / link' };
        const lr = link.getBoundingClientRect();
        const topAtLink = document.elementFromPoint(lr.left + lr.width / 2, lr.top + lr.height / 2);
        const x = dlg.querySelector('.zps-close');
        const xr = x ? x.getBoundingClientRect() : null;
        const topAtX = xr ? document.elementFromPoint(xr.left + xr.width / 2, xr.top + xr.height / 2) : null;
        const inter = xr ? (Math.min(xr.right, lr.right) - Math.max(xr.left, lr.left) > 0 && Math.min(xr.bottom, lr.bottom) - Math.max(xr.top, lr.top) > 0) : false;
        return { linkCovered: !(topAtLink === link || link.contains(topAtLink)), closeReachable: !!x && (topAtX === x || x.contains(topAtX)), inter };
      }).catch((e) => ({ err: String(e && e.message) }));
      ok(`${tag}: with the sign-in dialog open the dialog is above the button (the button is not on top) and its close x is the topmost thing at its centre`, !d.err && d.linkCovered && d.closeReachable, JSON.stringify(d));
    }
    if (pg.id === 'notes-app') {
      const before = page.url();
      const home = page.locator('a.zp-back-home');
      if (S.mobile) await home.tap(); else await home.click();
      const dlg = page.locator('dialog.zp-back-home-dialog[open]');
      const opened = await dlg.count() === 1;
      const confirmation = opened ? await dlg.evaluate((dialog) => ({ question: dialog.querySelector('h2')?.textContent, buttons: [...dialog.querySelectorAll('button')].map((button) => button.textContent), focus: dialog.contains(document.activeElement) })) : null;
      ok(`${tag}: Home activation stays and opens the exact confirmation with focus inside`, opened && page.url() === before && confirmation.question === 'Back to blakezuniga.com?'
        && JSON.stringify(confirmation.buttons) === JSON.stringify(['No, stay here', 'Yes']) && confirmation.focus, JSON.stringify(confirmation));
      if (opened) {
        if (S.mobile) await dlg.getByRole('button', { name: 'No, stay here', exact: true }).tap(); else await dlg.getByRole('button', { name: 'No, stay here', exact: true }).click();
        await dlg.waitFor({ state: 'hidden' });
      }
      ok(`${tag}: No, stay here closes without navigation and restores Home focus`, opened && page.url() === before && await home.evaluate((a) => document.activeElement === a));
    }
    await ctx.close();
  }
}
ok('B no request left the local server (no third-party call)', external.every((o) => /cdn\.jsdelivr\.net|fonts\.g/.test(o)), [...new Set(external)].join(', '));
console.log(`B done: ${pass} passed, ${fails.length} failed`);

// ------------------------------------------------------------------ C. the signed-out gate, through the REAL gate function
console.log('C. signed-out gate: the real functions/zp-member/_middleware.js (in-process, no wrangler)');
const MW = await imp('functions/zp-member/_middleware.js');
const gsrv = http.createServer(async (q, r) => {
  try {
    const u = new URL(q.url, 'http://127.0.0.1');
    const staticNext = async () => {
      let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return new Response('nf', { status: 404 });
      return new Response(fs.readFileSync(f), { status: 200, headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' } });
    };
    if (u.pathname.startsWith('/api/')) { r.writeHead(401, { 'content-type': 'application/json' }); return r.end('{"error":"unauthorized"}'); }
    let res;
    if (u.pathname.startsWith('/zp-member/') && MW && typeof MW.onRequest === 'function') {
      res = await MW.onRequest({ request: new Request('http://127.0.0.1:' + gsrv.address().port + q.url, { method: q.method, headers: { host: q.headers.host } }), env: {}, next: staticNext, waitUntil() { } });
    } else res = await staticNext();
    const h = {}; res.headers.forEach((v, k) => { h[k] = v; });
    r.writeHead(res.status, h); r.end(Buffer.from(await res.arrayBuffer()));
  } catch (e) { r.writeHead(500); r.end(String(e && e.message)); }
});
await new Promise((res) => gsrv.listen(0, '127.0.0.1', res));
const gorigin = `http://127.0.0.1:${gsrv.address().port}`;
ok('C0 the gate middleware imports and exports onRequest (the real function is what answers)', !!MW && typeof MW.onRequest === 'function');
for (const gp of ['/zp-member/notes/', '/zp-member/success/']) {
  for (const S of SIZES) {
    const tag = `C gate ${gp} @${S.name}`;
    const ctx = await browser.newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 1, isMobile: S.mobile, hasTouch: S.mobile });
    const page = await ctx.newPage();
    await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.origin === gorigin || u.protocol === 'data:' || u.protocol === 'blob:') return r.continue(); external.push(u.origin); return r.abort(); });
    let status = 0, loaded = true;
    try {
      const resp = await page.goto(gorigin + gp, { waitUntil: 'domcontentloaded' });
      status = resp.status();
      await page.waitForSelector('a.zp-back-home', { timeout: 4000 }).catch(() => { });
      await page.waitForSelector('#zp-signin-slot *', { timeout: 4000 }).catch(() => { });
      await page.waitForTimeout(300);
    } catch (e) { loaded = false; }
    ok(`${tag}: the page loaded and the REAL gate answered 403`, loaded && status === 403, 'status ' + status);
    const txt = await page.evaluate(() => document.body.innerText).catch(() => '');
    ok(`${tag}: it is the "by invitation" page`, /by invitation/i.test(txt), txt.slice(0, 80));
    const m = await page.evaluate(probe, 'p,label').catch(() => ({ count: -1 }));
    ok(`${tag}: exactly one back link`, m.count === 1, 'count ' + m.count);
    if (m.count === 1) {
      ok(`${tag}: a real <a href="https://blakezuniga.com/">, same tab, accessible name`, m.tag === 'A' && m.href === 'https://blakezuniga.com/' && !m.target && m.label === 'Back to blakezuniga.com', `${m.tag} ${m.href} ${m.label} ${m.target}`);
      ok(`${tag}: visible, fixed, 44x44, top-left quadrant, 16-64px from the top and left edges`, m.vis && m.pos === 'fixed' && Math.abs((m.rect.r - m.rect.l) - 44) < 0.6 && Math.abs((m.rect.b - m.rect.t) - 44) < 0.6 && m.rect.l >= 16 && m.rect.l <= 64 && m.rect.t >= 16 && m.rect.t <= 64 && m.rect.r < m.vw / 2 && m.rect.b < m.vh / 2, JSON.stringify(m.rect));
      ok(`${tag}: no gate heading / link / input / button / paragraph overlaps it`, m.hits.length === 0, m.hits.join(' | '));
      ok(`${tag}: topmost at its centre, no sideways scroll`, m.topIsLink && m.sw <= m.vw, `top=${m.topIsLink} scrollWidth ${m.sw} vs ${m.vw}`);
    }
    const apply = await page.evaluate(() => { const a = [...document.querySelectorAll('main a')].find((x) => /apply/i.test(x.textContent)); return a ? a.getAttribute('href') : null; }).catch(() => null);
    ok(`${tag}: the gate's own "Apply for access" link still goes to the ZP landing`, apply === '/zuniga-philosophy/' , String(apply));
    await ctx.close();
  }
}
ok('C no request left the local servers (no third-party call from the gate page)', external.every((o) => /cdn\.jsdelivr\.net|fonts\.g/.test(o)), [...new Set(external)].join(', '));
await browser.close();
srv.close();
gsrv.close();
console.log(`${fails.length ? 'FAIL' : 'PASS'} proof-zp-back-home-t952u: ${pass} passed, ${fails.length} failed (root ${root})`);
process.exit(fails.length ? 1 : 0);
