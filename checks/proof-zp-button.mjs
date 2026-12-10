#!/usr/bin/env node
// proof-zp-button (operator ask 'ZP button -> zp host', Blake pt832u Dec 5 2026; NOT a t640u change). Node only, no browser, no network.
// Blake's goal: "We already have a ZP button. When they click ZP it should just launch them to everything we already built,
// just a fresh page with the right domain." blakezuniga.com stays the main site; only the existing ZP tile moves to the zp host.
// Behaviour under test:
//  (a) widgets.js: the ZP tile's href is https://zp.blakezuniga.com/zuniga-philosophy/ and the harness snapshot says sameTab.
//  (b) harness tile build + click (stub DOM): a real <a href=that URL>, no target, a tap calls location.assign(URL), never window.open.
//  (c) a def with an https href and no sameTab:true still opens a new tab (window.open _blank, target _blank); Curl Tapes unchanged.
//  (d) functions/_middleware.js (was functions/index.js in the first, unreleased cut of this check; retargeted here because the check is new): the zp host root 302s to the landing page (query dropped); every other host / look-alike -> context.next().
//  (e) the string 'zp.blakezuniga.com' is typed in none of widgets.js / harness.js / functions/_middleware.js / shared/zp-home.js.
//  (f) the main-site root is untouched: index.html byte-identical to 0004246.
//  (g) ZP routing (Blake t833u/t834u): routeFor() + the middleware adapter: only ZP routes are served on the zp host, everything else 302 (307 non-GET) to the main site.
// Usage: node checks/proof-zp-button.mjs [--root <dir>]   Exit 0 PASS, 1 FAIL.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
let root = path.resolve(HERE, '..');
for (let i = 0; i < argv.length; i++) if (argv[i] === '--root') root = path.resolve(argv[++i]);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const U = (f) => pathToFileURL(path.join(root, f)).href;
const read = (f) => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : null);
const safe = async (fn) => { try { return await fn(); } catch (e) { return { __err: String(e && e.message || e) }; } };

const ZP_HOST = 'zp.blakezuniga.com';
const LANDING = 'https://' + ZP_HOST + '/zuniga-philosophy/';   // the literal goal (the only place the host is typed: this check)

// ---------- stub DOM (only what harness.js touches; unknown properties are inert) ----------
const calls = { assign: [], open: [] };
function makeEl(tag) {
  const handlers = {};
  const kids = [];
  const base = {
    tagName: String(tag).toUpperCase(), dataset: {}, style: { setProperty(k, v) { this[k] = v; }, getPropertyValue(k) { return this[k] || ''; }, removeProperty(k) { delete this[k]; } }, children: kids, hidden: false, className: '', textContent: '',
    clientWidth: 390, clientHeight: 80, scrollWidth: 390, scrollLeft: 0, offsetWidth: 100, offsetHeight: 100,
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); }, toggle() {} },
    attrs: {}, handlers,
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, removeAttribute() {},
    appendChild(c) { kids.push(c); return c; }, append(...cs) { kids.push(...cs); }, remove() {}, prepend() {}, insertBefore(c) { kids.push(c); return c; },
    addEventListener(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); }, removeEventListener() {},
    querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; },
    getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }; },
    setPointerCapture() {}, releasePointerCapture() {}, focus() {}, blur() {}, scrollTo() {}, contains() { return false; },
  };
  return new Proxy(base, { get(t, k) { if (k in t) return t[k]; if (typeof k === 'symbol' || k === 'then') return undefined; return undefined; }, set(t, k, v) { t[k] = v; return true; } });
}
const rootEl = makeEl('div');
const docHandlers = {};
globalThis.document = {
  readyState: 'complete', body: makeEl('body'), documentElement: makeEl('html'), fonts: null,
  getElementById(id) { return id === 'zg-root' ? rootEl : null; },
  createElement: makeEl, createTextNode: (t) => ({ textContent: t }),
  addEventListener(ev, fn) { (docHandlers[ev] = docHandlers[ev] || []).push(fn); }, removeEventListener() {},
  querySelector() { return null; }, querySelectorAll() { return []; },
};
globalThis.window = {
  location: { search: '', href: 'https://blakezuniga.com/', assign(u) { calls.assign.push(String(u)); } },
  open(...a) { calls.open.push(a); return null; },
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  addEventListener() {}, removeEventListener() {}, innerWidth: 390, innerHeight: 844, devicePixelRatio: 3,
};
globalThis.location = globalThis.window.location;
try { Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', maxTouchPoints: 1 }, configurable: true }); } catch (_) { /* ignore */ }

const warns = [];
const origWarn = console.warn;
console.warn = (...a) => { warns.push(a.join(' ')); };
const origErr = console.error;
console.error = () => {};

// ---------- load the REAL modules ----------
const wmod = await safe(() => import(U('widgets.js')));
const hmod = await safe(() => import(U('harness.js')));
console.warn = origWarn; console.error = origErr;
ok(!wmod.__err, 'widgets.js imports in Node (stub DOM)' + (wmod.__err ? ' -> ' + wmod.__err : ''));
ok(!hmod.__err, 'harness.js imports and boots against the stub DOM' + (hmod.__err ? ' -> ' + hmod.__err : ''));
const widgets = (wmod && wmod.widgets) || [];
const zp = widgets.find((w) => w && w.id === 'zuniga-philosophy');
const curl = widgets.find((w) => w && w.id === 'collaborative-projects');

// ---------- (a) the ZP tile definition ----------
ok(!!zp, '(a) widgets.js exports the zuniga-philosophy tile');
ok(zp && zp.href === LANDING, '(a) ZP tile href === ' + LANDING + ' (got ' + (zp && zp.href) + ')');
ok(zp && zp.sameTab === true, '(a) ZP tile def carries sameTab: true');
ok(zp && zp.title === 'Zuniga Philosophy' && zp.iconSrc === 'zuniga-philosophy/icon.svg', '(a) ZP tile title and iconSrc unchanged');

// the harness snapshot is not exported: observe it through register() + the built tile (row built at boot, stub ring)
const tiles = () => {
  const out = {};
  const walk = (el) => { if (!el) return; if (el.dataset && el.dataset.id) out[el.dataset.id] = el; for (const c of el.children || []) walk(c); };
  walk(rootEl);
  return out;
};
const T = tiles();
const zpTile = T['zuniga-philosophy'];
const curlTile = T['collaborative-projects'];
ok(!!zpTile, '(a) harness registered the ZP tile (snapshot accepted the https landing href: sameTab path)');

// ---------- (b) tile build + click ----------
function tap(el) {
  const ev = (o) => Object.assign({ pointerId: 7, button: 0, clientX: 10, clientY: 10, pointerType: 'mouse', detail: 1, stopPropagation() {}, preventDefault() {} }, o);
  for (const f of el.handlers.pointerdown || []) f(ev({}));
  for (const f of el.handlers.pointerup || []) f(ev({}));
}
if (zpTile) {
  ok(zpTile.tagName === 'A' && zpTile.href === LANDING, '(b) ZP tile is a real <a> with href ' + LANDING + ' (tag ' + zpTile.tagName + ', href ' + zpTile.href + ')');
  ok(!zpTile.target && !zpTile.rel, '(b) ZP tile has no target and no rel (same tab, not _blank)');
  calls.assign.length = 0; calls.open.length = 0;
  tap(zpTile);
  ok(calls.assign.length === 1 && calls.assign[0] === LANDING, '(b) tap -> window.location.assign(' + LANDING + ') exactly once (got ' + JSON.stringify(calls.assign) + ')');
  ok(calls.open.length === 0, '(b) tap never calls window.open (got ' + calls.open.length + ')');
} else {
  ok(false, '(b) ZP tile missing, tile/click rows cannot run');
}

// ---------- (c) https without sameTab stays a new tab; Curl Tapes unchanged ----------
ok(curl && curl.href === 'https://thecurltapes.com' && curl.sameTab === undefined, '(c) Curl Tapes def unchanged (href https://thecurltapes.com, no sameTab)');
if (curlTile) {
  ok(curlTile.tagName === 'A' && curlTile.href === 'https://thecurltapes.com' && curlTile.target === '_blank' && /noopener/.test(curlTile.rel || ''), '(c) Curl Tapes tile is <a target=_blank rel=noopener noreferrer>');
  calls.assign.length = 0; calls.open.length = 0;
  tap(curlTile);
  ok(calls.open.length === 1 && calls.open[0][0] === 'https://thecurltapes.com' && calls.open[0][1] === '_blank' && calls.assign.length === 0, '(c) Curl Tapes tap -> window.open(url, _blank) and no location.assign');
} else ok(false, '(c) Curl Tapes tile missing');
if (hmod && typeof hmod.register === 'function') {
  const reg = hmod.register({ id: 'selftest-broken', title: 'Plain https', icon: 'X', href: 'https://example.test/plain', mount() {} });
  const pt = tiles()['selftest-broken'];
  ok(reg === true && !!pt, '(c) a def with an https href and no sameTab registers');
  if (pt) {
    ok(pt.tagName === 'A' && pt.target === '_blank' && /noopener/.test(pt.rel || ''), '(c) it renders target=_blank rel=noopener');
    calls.assign.length = 0; calls.open.length = 0;
    tap(pt);
    ok(calls.open.length === 1 && calls.open[0][1] === '_blank' && calls.assign.length === 0, '(c) its tap -> window.open _blank, never location.assign');
  }
  // sameTab must be exactly true AND the href https; a truthy non-true value or a non-https scheme does not get the same-tab path
  console.warn = () => {};
  const reg2 = hmod.register({ id: 'contact', title: 'Dup', mount() {} });
  console.warn = origWarn;
  ok(reg2 === false, '(c) duplicate ids are still rejected (harness rules untouched)');
}

// ---------- (d) functions/_middleware.js ----------
const fmod = await safe(() => import(U('functions/_middleware.js')));
ok(!fmod.__err && typeof fmod.onRequest === 'function', '(d) functions/_middleware.js exports onRequest' + (fmod.__err ? ' -> ' + fmod.__err : ''));
const run = async (url, method = 'GET') => {
  let nextCalls = 0;
  const NEXT = { next: true };
  const res = await safe(() => fmod.onRequest({ request: new Request(url, { method }), next: async () => { nextCalls++; return NEXT; }, env: {} }));
  return { res, nextCalls, isNext: res === NEXT };
};
if (typeof fmod.onRequest === 'function') {
  for (const [u, m] of [[`https://${ZP_HOST}/`, 'GET'], [`https://${ZP_HOST}/?x=1`, 'GET'], [`https://${ZP_HOST}/?x=1&y=2`, 'HEAD']]) {
    const r = await run(u, m);
    ok(r.res && r.res.status === 302 && r.res.headers.get('location') === LANDING && r.nextCalls === 0, `(d) ${m} ${u} -> 302 Location ${LANDING}, context.next() not called`);
  }
  for (const u of ['https://blakezuniga.com/', 'https://www.blakezuniga.com/', 'https://zp.bz-zp-preview.pages.dev/', 'https://bz-zp-preview.pages.dev/', 'http://localhost:8788/',
    `https://${ZP_HOST}.evil.com/`, `https://evil${ZP_HOST}/`, `https://evilzp.blakezuniga.com/`, ]) {
    const r = await run(u);
    ok(r.isNext && r.nextCalls === 1, `(d) ${u} -> context.next() called, no redirect`);
  }
}

// ---------- (e) one owner: the host string is typed in none of the four files ----------
for (const f of ['widgets.js', 'harness.js', 'functions/_middleware.js', 'shared/zp-home.js', 'shared/zp-routes.js']) {
  const s = read(f);
  ok(s !== null && !s.includes(ZP_HOST), `(e) '${ZP_HOST}' appears 0 times in ${f}` + (s === null ? ' (file missing)' : ''));
}
{
  const hs = read('harness.js') || '';
  const code = hs.split('\n').filter((l) => !/^\s*(\/\/|\/?\*)/.test(l) && !/\/\/.*zuniga-philosophy/.test(l)).filter((l) => /zuniga-philosophy/.test(l));
  ok(code.length === 0, "(e) harness.js has no code line naming 'zuniga-philosophy'");
  const zh = read('shared/zp-home.js') || '';
  ok(/import\s*\{[^}]*\bZP_ORIGIN\b[^}]*\}\s*from\s*'\.\/zp-origin\.js'/.test(zh) && !/zp-mail/.test(zh), '(e) shared/zp-home.js reads the origin from shared/zp-origin.js (the one typist) and mentions no mail module');
  const zo = read('shared/zp-origin.js') || '';
  const zoCode = zo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  ok(zo.includes(ZP_HOST) && (zoCode.match(/zp\.blakezuniga\.com/g) || []).length === 1 && /export const ZP_ORIGIN\b/.test(zoCode) && !/\b(import|fetch|document|window|process)\b|pay|member|price|@/.test(zoCode.replace(/'https:\/\/zp\.blakezuniga\.com'/, '')), '(e) shared/zp-origin.js types the host once in code, exports ZP_ORIGIN, and has no import / DOM / pay / member / price / email text');
  const zmail = read('shared/zp-mail.js') || '';
  ok(/import\s*\{[^}]*\bZP_ORIGIN\b[^}]*\}\s*from\s*'\.\/zp-origin\.js'/.test(zmail) && /linkOriginLive:\s*ZP_ORIGIN\b/.test(zmail) && !zmail.replace(/(^|\s)\/\/.*$/gm, '$1').includes(ZP_HOST), '(e) shared/zp-mail.js sets linkOriginLive from ZP_ORIGIN and does not type the host in code');
  const zomod = await safe(() => import(U('shared/zp-origin.js')));
  ok(zomod.ZP_ORIGIN === 'https://' + ZP_HOST, '(e) shared/zp-origin.js ZP_ORIGIN is exactly https://' + ZP_HOST);
  const zmod = await safe(() => import(U('shared/zp-home.js')));
  ok(zmod.ZP_HOME && Object.isFrozen(zmod.ZP_HOME) && zmod.ZP_HOME.origin === 'https://' + ZP_HOST && zmod.ZP_HOME.landingPath === '/zuniga-philosophy/' && zmod.ZP_HOME.landingUrl === LANDING, '(e) ZP_HOME is frozen {origin, landingPath, landingUrl}');
}

// ---------- (f) main-site root unaffected ----------
{
  const r = spawnSync('git', ['diff', '--quiet', '0004246', '--', 'index.html'], { cwd: root });
  ok(r.status === 0, '(f) index.html byte-identical to 0004246 (git diff --quiet exit ' + r.status + ')');
}

// ---------- (g) ZP routing: routeFor() + the middleware adapter ----------
// Static crawl (Node, no network) of everything the ZP pages and emails reference; the needed-set drives the 'ZP pages still render' rows.
const MAIN = 'https://blakezuniga.com';
const zhm = await safe(() => import(U('shared/zp-routes.js')));
const routeFor = zhm && zhm.routeFor;
const ZR = zhm && zhm.ZP_ROUTES;
ok(typeof routeFor === 'function' && ZR && Object.isFrozen(ZR) && Object.isFrozen(ZR.exact) && Object.isFrozen(ZR.prefixes), '(g) shared/zp-routes.js exports routeFor() and a frozen ZP_ROUTES {mainOrigin, exact, prefixes}');
ok(ZR && ZR.mainOrigin === MAIN, '(g) ZP_ROUTES.mainOrigin === ' + MAIN);
const rf = (url, method) => { try { return routeFor(url, method); } catch (e) { return { __err: String(e && e.message || e) }; } };
const isNext = (r) => r && r.action === 'next';
const isRedir = (r, status, loc) => r && r.action === 'redirect' && r.status === status && r.location === loc;
const Z = (p) => 'https://' + ZP_HOST + p;
// the real middleware with a fake context
const mw = async (url, method = 'GET') => run(url, method);
const bothNext = async (url, method, label) => {
  const a = rf(Z(url), method);
  const b = await mw(Z(url), method);
  ok(isNext(a) && b.isNext && b.nextCalls === 1, `(g) ${method} ${url} -> next (${label}): routeFor + middleware, never redirected` + (isNext(a) ? '' : ' [routeFor: ' + JSON.stringify(a) + ']'));
};
const bothRedir = async (url, method, status, loc, label) => {
  const a = rf(Z(url), method);
  const b = await mw(Z(url), method);
  ok(isRedir(a, status, loc) && b.res && b.res.status === status && b.res.headers.get('location') === loc && b.nextCalls === 0, `(g) ${method} ${url} -> ${status} ${loc} (${label}): routeFor + middleware`);
};

// 1. root and the ZP surface
{
  const a = rf(Z('/'), 'GET');
  ok(a && a.action === 'redirect' && a.status === 302 && a.location === LANDING, '(g) routeFor root -> 302 landing');
  for (const [p, m] of [['/zuniga-philosophy/', 'GET'], ['/zuniga-philosophy', 'GET'], ['/zuniga-philosophy/', 'HEAD'], ['/zp-member/notes/', 'GET'], ['/zp-member/notes', 'GET'], ['/zp-member/success/', 'GET'], ['/zp-member/mock-checkout/', 'GET'],
    ['/zp-chat/', 'GET'], ['/zp-chat', 'GET'], ['/api/zp-notes', 'GET'], ['/api/zp-notes', 'POST'], ['/api/zp-apply', 'POST'], ['/api/zp-apply', 'GET'], ['/api/zp-webhook', 'POST'], ['/api/zp-webhook', 'GET'], ['/api/zp-session', 'POST'], ['/api/zp-chat', 'POST'],
    ['/api/zp-notes?x=1', 'GET'], ['/zp-member/notes/?token=abc', 'GET']]) await bothNext(p, m, 'ZP route');
}
// every functions/api/zp-*.js is reachable on the zp host for GET and POST (an API that redirected would break the page, the Stripe webhook above all)
{
  const names = fs.readdirSync(path.join(root, 'functions/api')).filter((f) => /^zp-.*\.js$/.test(f)).map((f) => f.replace(/\.js$/, ''));
  ok(names.length >= 15, '(g) found the ZP api functions on disk (' + names.length + ')');
  const bad = [];
  for (const n of names) for (const m of ['GET', 'POST', 'OPTIONS']) if (!isNext(rf(Z('/api/' + n), m))) bad.push(m + ' /api/' + n);
  ok(bad.length === 0, '(g) every functions/api/zp-*.js is next for GET, POST, OPTIONS (bad: ' + bad.join(', ') + ')');
  const fns = fs.readdirSync(path.join(root, 'functions/api')).filter((f) => !/^zp-/.test(f));
  ok(fns.length === 0, '(g) functions/api holds only zp- functions (no non-zp function would be shadowed; found ' + fns.join(',') + ')');
}

// 2. the crawl: everything a ZP page / email needs
const exists = (f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile();
const listDir = (d, o = []) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = d ? d + '/' + e.name : e.name; if (e.isDirectory()) listDir(p, o); else o.push(p); } return o; };
const seeds = [...listDir('zuniga-philosophy'), ...listDir('zp-member'), ...listDir('zp-chat'), ...listDir('shared').filter((f) => /^zp-/.test(path.posix.basename(f))), ...listDir('emails').filter((f) => /^emails\/zp-/.test(f)), ...listDir('emails/img').filter((f) => /^emails\/img\/zp-/.test(f))];   // t895u retarget (Blake 5:31 PM ET Dec 8 2026, route fix: ZP_ROUTES.prefixes gains exactly '/emails/img/zp-'): the Email 1 highlight PNG (emails/img/zp-*) is ZP surface, served next on the zp host
const reached = new Map();
{
  const queue = seeds.map((s) => [s, 'seed']);
  const refs = (txt) => {
    const out = []; let m;
    const res = [/(?:src|href|poster|data-src)\s*=\s*["']([^"'#?]+)/g, /url\(\s*["']?([^"')]+)/g, /\bfrom\s*["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']/g, /\bimport\s*["']([^"']+)["']/g, /new URL\(\s*["']([^"']+)["']/g, /fetch\(\s*["'`]([^"'`$]+)/g, /@import\s+["']([^"']+)/g,
      /["'`]((?:\.{0,2}\/)?(?:assets|shared|emails|zuniga-philosophy|zp-member|zp-chat|models|layout)\/[A-Za-z0-9_\-./]+\.[A-Za-z0-9]+)["'`]/g];
    for (const r of res) while ((m = r.exec(txt))) out.push(m[1]);
    return out;
  };
  while (queue.length) {
    const [f, from] = queue.shift(); if (reached.has(f)) continue;
    if (!exists(f)) continue;
    reached.set(f, from);
    if (!/\.(js|mjs|css|html)$/.test(f)) continue;
    const txt = fs.readFileSync(path.join(root, f), 'utf8');
    for (const r of refs(txt)) {
      if (/^([a-z]+:)?\/\//.test(r) || /^(data|mailto|tel|javascript|blob):/.test(r)) continue;
      let t = r.startsWith('/') ? r.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(f), r));
      t = t.replace(/\/\/+/g, '/');
      if (!r.startsWith('/') && !r.startsWith('.') && !exists(t)) t = r;
      if (exists(t)) queue.push([t, f]);
      else if (exists(t + '.html')) queue.push([t + '.html', f]);
      else if (exists(t.replace(/\/$/, '') + '/index.html')) queue.push([t.replace(/\/$/, '') + '/index.html', f]);
    }
  }
}
const seedSet = new Set(seeds);
// preview-only: the 24h email's preview default photos; the sender passes only heroUrl, never photo urls (shared/zp-deliver.js), so no mail client fetches them from the zp host
const NOT_NEEDED = (f) => f.startsWith('assets/email-placeholders/');
const needed = [...reached.keys()].filter((f) => !seedSet.has(f) && !NOT_NEEDED(f)).sort();
ok(needed.length >= 10, '(g) the crawl found a non-empty needed static set outside the ZP directories (' + needed.length + ' files: ' + needed.join(', ') + ')');
for (const must of ['assets/fonts/ZunigaMission-Regular-v3.woff2', 'assets/fonts/zuniga-mission-v3.typeface.json', 'assets/email/zp-gold-title.gif', 'assets/email/zp-application-received-title.gif', 'assets/email/blake-signature.png', 'shared/gold-title.js', 'shared/orbit.js', 'shared/skin.js']) {
  ok(needed.includes(must), '(g) crawl sanity: ' + must + ' is in the needed set');
}
{
  const bad = needed.filter((f) => !isNext(rf(Z('/' + f), 'GET')));
  ok(bad.length === 0, '(g) every crawled needed static file is next for GET (the ZP pages still render); not allowed: ' + bad.join(', '));
  const badH = needed.filter((f) => !isNext(rf(Z('/' + f), 'HEAD')));
  ok(badH.length === 0, '(g) ... and for HEAD');
  const badS = seeds.filter((f) => !isNext(rf(Z('/' + f), 'GET')));
  ok(badS.length === 0, '(g) every file of the ZP directories (zuniga-philosophy/, zp-member/, zp-chat/, shared/zp-*, emails/zp-*) is next; not allowed: ' + badS.join(', '));
  // the email templates the functions read through the ASSETS binding (clean URLs from ZP_MAIL.templatePath and ZP_SIGNIN.templatePath)
  const mm = await safe(() => import(U('shared/zp-mail.js'))); const sg = await safe(() => import(U('shared/zp-signin.js')));
  const tps = [mm.ZP_MAIL && mm.ZP_MAIL.templatePath, sg.SIGNIN && sg.SIGNIN.templatePath];
  ok(tps.every((t) => typeof t === 'string' && t.startsWith('/')), '(g) found the ASSETS template paths: ' + tps.join(', '));
  ok(tps.every((t) => isNext(rf(Z(t), 'GET')) && isNext(rf(Z(t + '.html'), 'GET'))), '(g) the ASSETS email template paths (clean and .html) are next');
}
// the whole repo, file by file: tracked file allowed iff needed or in a ZP directory; every other tracked file (the music site) is 302 to the same path on the main site
{
  const ls = spawnSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' });
  const tracked = ls.stdout.split('\n').filter(Boolean).concat(['checks/proof-zp-button.mjs', 'functions/_middleware.js']);
  const allowedSet = new Set([...needed, ...seeds]);
  const wrong = [];
  let redirCount = 0;
  for (const f of new Set(tracked)) {
    const pth = '/' + f.split('/').map(encodeURIComponent).join('/');
    const r = rf(Z(pth), 'GET');
    if (allowedSet.has(f)) { if (!isNext(r)) wrong.push('expected next: ' + f); }
    else { redirCount++; if (!isRedir(r, 302, MAIN + pth)) wrong.push('expected 302: ' + f + ' got ' + JSON.stringify(r)); }
  }
  ok(redirCount > 100, '(g) the repo walk covers the music site (' + redirCount + ' tracked non-ZP files)');
  ok(wrong.length === 0, '(g) every tracked file is next iff the ZP surface needs it, else 302 to the main site (exact path); wrong: ' + wrong.slice(0, 8).join(' | ') + (wrong.length > 8 ? ' ... +' + (wrong.length - 8) : ''));
}

// 3. the music site and everything else -> 302, path and query preserved exactly
for (const p of ['/index.html', '/apps/vinyl-vault/records.json', '/apps/', '/photo-tv/x.js', '/amp13/a.js', '/photos/photos.json', '/layout.json', '/sitemap.xml', '/llms.txt', '/robots.txt', '/favicon.ico', '/does-not-exist', '/vinyl-vault', '/404.html', '/assets/wood-1024.jpg', '/assets/email-placeholders/photo-1.png', '/models/index.js', '/zp-chat-data/notes-index.json', '/functions/api/zp-notes.js', '/api/other', '/api/', '/api'])
  await bothRedir(p, 'GET', 302, MAIN + p, 'music site / unknown');
await bothRedir('/index.html', 'HEAD', 302, MAIN + '/index.html', 'HEAD');
await bothRedir('/a%20b?x=1&y=2', 'GET', 302, MAIN + '/a%20b?x=1&y=2', 'encoded path + query kept byte for byte');
await bothRedir('/a%2Fb%3F?q=%20%26', 'GET', 302, MAIN + '/a%2Fb%3F?q=%20%26', 'encoded slash and ? kept');
await bothRedir('//double//slashes/x', 'GET', 302, MAIN + '//double//slashes/x', 'double slashes kept (location stays on the main host)');
await bothRedir('//evil.example.com/x', 'GET', 302, MAIN + '//evil.example.com/x', 'protocol-relative look-alike path is not an open redirect');
await bothRedir('/apps/vinyl-vault/', 'GET', 302, MAIN + '/apps/vinyl-vault/', 'trailing slash kept');
await bothRedir('/apps/vinyl-vault', 'GET', 302, MAIN + '/apps/vinyl-vault', 'no trailing slash kept');
await bothRedir('/photos/photos.json?v=2', 'GET', 302, MAIN + '/photos/photos.json?v=2', 'query kept');
await bothRedir('/x?', 'GET', 302, MAIN + '/x?', 'empty query marker kept');
// non-GET/HEAD on a non-allowed path: 307 (the method and body survive the redirect)
await bothRedir('/index.html', 'POST', 307, MAIN + '/index.html', 'POST keeps its method');
await bothRedir('/apps/x?y=1', 'PUT', 307, MAIN + '/apps/x?y=1', 'PUT keeps its method');
await bothRedir('/', 'POST', 307, MAIN + '/', 'POST to the zp root: not a landing redirect, main root with 307');
// look-alikes and traversal
for (const p of ['/zuniga-philosophy-evil/', '/zuniga-philosophyx', '/zp-memberx/', '/zp-member', '/zp-chatx/', '/zp-chat-data/x', '/apiX/zp-notes', '/api/zpnotes', '/shared/models.js', '/shared/zp', '/assets/fonts', '/assets/emailx/a.png', '/emails/gold-title-capture.html', '/ZP-member/notes/', '/Zuniga-Philosophy/'])
  await bothRedir(p, 'GET', 302, MAIN + p, 'look-alike');
await bothRedir('/api/zp-/../index.html', 'GET', 302, MAIN + '/api/index.html', 'dot segments resolve before routing (-> /api/index.html, not a ZP path)');
await bothRedir('/api/zp-x/../../index.html', 'GET', 302, MAIN + '/index.html', 'dot segments climbing out of /api/zp-');
await bothRedir('/zp-member/../index.html', 'GET', 302, MAIN + '/index.html', 'traversal out of a ZP prefix');
await bothRedir('/zuniga-philosophy/../apps/x', 'GET', 302, MAIN + '/apps/x', 'traversal out of the landing');
await bothRedir('/zp-member/%2e%2e/index.html', 'GET', 302, MAIN + '/index.html', 'encoded dot segments');
await bothRedir('/zp-member/%2e%2e/%2e%2e/apps/x', 'GET', 302, MAIN + '/apps/x', 'encoded double traversal');

// 4. every other host is untouched (next, for every path, music paths included)
{
  const hosts = ['https://blakezuniga.com', 'https://www.blakezuniga.com', 'https://zp.bz-zp-preview.pages.dev', 'https://bz-zp-preview.pages.dev', 'https://abc123.bz-zp-preview.pages.dev', 'http://localhost:8788', `https://${ZP_HOST}.evil.com`, `https://evil${ZP_HOST}`, 'https://evilzp.blakezuniga.com',];
  ok(isNext(rf(`https://user@${ZP_HOST}.evil.com/`, 'GET')) && isNext(rf(`https://${ZP_HOST}@evil.com/x`, 'GET')), '(g) credentials-in-URL look-alikes are next (routeFor; a Request cannot even carry them)');
  const paths = ['/', '/index.html', '/apps/vinyl-vault/records.json', '/photo-tv/x.js', '/does-not-exist', '/zuniga-philosophy/', '/api/zp-webhook', '/a%20b?x=1&y=2'];
  let bad = [];
  for (const h of hosts) for (const p of paths) for (const m of ['GET', 'POST']) {
    const a = rf(h + p, m); const b = await mw(h + p, m);
    if (!(isNext(a) && b.isNext && b.nextCalls === 1)) bad.push(m + ' ' + h + p);
  }
  ok(bad.length === 0, `(g) ${hosts.length} non-zp hosts x ${paths.length} paths x GET/POST are all next, never redirected (bad: ${bad.slice(0, 5).join(' | ')})`);
}
// 4b. the host is matched by HOSTNAME (Blake OK 9:48 AM ET Dec 5 2026): http and a non-default port on the zp host still get the zp-host table
for (const base of [`http://${ZP_HOST}`, `https://${ZP_HOST}:8443`]) {
  const chk = async (pth, m, want, label) => {
    const a = rf(base + pth, m); const b = await mw(base + pth, m);
    const good = want === 'next' ? isNext(a) && b.isNext && b.nextCalls === 1 : want.loc !== undefined && isRedir(a, want.status, want.loc) && b.res && b.res.status === want.status && b.res.headers.get('location') === want.loc && b.nextCalls === 0;
    ok(good, `(g) hostname match: ${m} ${base}${pth} -> ${want === 'next' ? 'next' : want.status + ' ' + want.loc} (${label})`);
  };
  await chk('/', 'GET', { status: 302, loc: LANDING }, 'root -> landing');
  await chk('/index.html', 'GET', { status: 302, loc: MAIN + '/index.html' }, 'non-ZP path');
  await chk('/x?y=1', 'POST', { status: 307, loc: MAIN + '/x?y=1' }, 'non-ZP POST');
  await chk('/api/zp-webhook', 'POST', 'next', 'ZP route');
  await chk('/zuniga-philosophy/', 'GET', 'next', 'ZP route');
}
// the host compare is still exact: look-alike hosts are next for every method
for (const h of [`https://${ZP_HOST}.evil.com`, `http://${ZP_HOST}.evil.com:8443`, 'https://evilzp.blakezuniga.com', `https://a.${ZP_HOST}`, `https://${ZP_HOST.toUpperCase()}.evil.com`]) {
  ok(['GET', 'POST'].every((m) => isNext(rf(h + '/index.html', m)) && isNext(rf(h + '/', m))), `(g) look-alike host ${h} is next (hostname compare is exact)`);
}
// the main-site tile's static import closure never reaches the mail module or any pay surface
{
  const seen = new Set(); const q = ['widgets.js'];
  while (q.length) { const f = q.shift(); if (seen.has(f)) continue; seen.add(f); const t = read(f); if (t === null) continue; for (const m of t.matchAll(/\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]/g)) q.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]))); }
  ok(seen.has('shared/zp-home.js') && seen.has('shared/zp-origin.js') && !seen.has('shared/zp-routes.js') && !seen.has('shared/zp-mail.js') && ![...seen].some((f) => /zp-pay|zp-mail|zp-member/.test(f)), '(g) widgets.js static import closure reaches zp-home.js and zp-origin.js and not zp-routes.js / zp-mail.js / zp-pay-config.js: ' + [...seen].filter((f) => /zp/.test(f)).join(', '));
}
// routeFor never throws and fails open on junk input
for (const junk of ['', 'not a url', undefined, null]) ok(isNext(rf(junk, 'GET')), '(g) routeFor(' + JSON.stringify(junk) + ') is next (fails open, never throws)');

// 5. the middleware adapter itself
{
  const src = read('functions/_middleware.js') || '';
  ok(/from '\.\.\/shared\/zp-routes\.js'/.test(src) && !/from '[^']*zp-home/.test(src) && /routeFor/.test(src), "(g) functions/_middleware.js imports routeFor from ../shared/zp-routes.js");
  ok(!src.includes(ZP_HOST) && !/https:\/\/blakezuniga\.com/.test(src) && !/'\/zp-|'\/api\//.test(src), '(g) functions/_middleware.js types no host, no main origin, no route path (thin adapter)');
  ok(!exists('functions/index.js'), '(g) functions/index.js is gone (replaced by the root middleware)');
  const zmw = read('functions/zp-member/_middleware.js') || '';
  ok(/export const onRequest/.test(zmw) && /gateRequest/.test(zmw), '(g) functions/zp-member/_middleware.js untouched in shape (Pages runs the root middleware first, then this one)');
  const zhs = read('shared/zp-routes.js') || '';
  const zhome = (read('shared/zp-home.js') || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  ok(zhome.length > 0 && !/zp-member|zp-pay-config|\/api\/zp-|zp-routes|zp-mail|routeFor|ZP_ROUTES/.test(zhome), '(g) shared/zp-home.js (code) holds only ZP_HOME: no /zp-member, zp-pay-config, /api/zp-, routeFor, ZP_ROUTES, zp-routes or zp-mail');
  ok(!/\bimport\b[^;]*(cloudflare|node:)/.test(zhs) && !/\b(Response|context|env)\b/.test(zhs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), '(g) shared/zp-routes.js has no Cloudflare / Pages dependency (no Response, context, env, node: import)');
  const sets = ['widgets.js', 'harness.js'].filter((f) => /https?:\/\/(www\.)?blakezuniga\.com/.test(read(f) || ''));
  ok(sets.length === 0, '(g) main-site origin typed in neither widgets.js nor harness.js');
  const main = ['index.html', 'apps', 'photo-tv', 'amp13', 'photos', 'layout', 'assets', 'models', 'layout.json', 'sitemap.xml', 'robots.txt', 'llms.txt', '404.html', 'amp-chrome.js', 'amp-chrome.css', 'amp-transit.css', 'apps-row.js', 'chrome.js', 'chrome.css', 'layout-runtime.js', 'walk-help.js', 'widget-ids.js', 'harness.css'];
  const d = spawnSync('git', ['diff', '--stat', '0004246', '--', ...main], { cwd: root, encoding: 'utf8' });
  ok(d.status === 0 && d.stdout.trim() === '', '(g) main-site files unchanged vs 0004246 (git diff --stat empty for index.html, apps/, photo-tv/, amp13/, photos/, layout*, assets/, ...)' + (d.stdout.trim() ? ' -> ' + d.stdout.trim().replace(/\n/g, ' ; ') : ''));
  const dn = spawnSync('git', ['diff', '--name-only', '0004246'], { cwd: root, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  const allowedTracked = new Set(['shared/zp-home.js', 'shared/zp-routes.js', 'functions/_middleware.js', 'checks/proof-zp-button.mjs', 'shared/zp-origin.js', 'widgets.js', 'harness.js', 'checks/REGISTRY.md', 'shared/zp-mail.js', 'shared/zp-pay-config.js', 'shared/zp-pay-provider-stripe.js', 'checks/proof-zp-paytoken.mjs', 'checks/proof-zp-live-pay-t911u.mjs', 'checks/proof-zp-email2.mjs', 'checks/proof-zp-golive-link.mjs', 'checks/proof-zp-pay.mjs', 'checks/t468u-launch-no-zp.mjs', 'checks/t560u-zp-landing.mjs', 'checks/t479u-vv-seo.mjs', 'checks/t495u-bz-seo-ai.mjs',
    // Blake OK 11:14 AM ET Dec 5 2026: the UNION of the names in the three approved patches (chatgate, funnel-fixes, pwtoggle section A); nothing else
    'checks/proof-zp-members-app.mjs', 'shared/zp-chat-gate.js', 'zp-member/notes/index.html', 'zp-member/notes/zp-notes-page.js',
    'emails/zp-application-received.render.mjs', 'functions/api/zp-apply.js', 'shared/zp-apply-form.js', 'shared/zp-deliver.js', 'shared/zp-email-personalize.js',
    // Blake OK 12:17 PM ET Dec 5 2026 (card t842s3962): EXACTLY these 12 files (the 11:14 AM strays), nothing else
    'checks/proof-zp-accept-gate.mjs', 'checks/proof-zp-apply-shell.mjs', 'checks/proof-zp-chat-member.mjs', 'checks/proof-zp-email1.mjs', 'checks/proof-zp-funnel-fixes.mjs', 'checks/proof-zp-pwtoggle.mjs', 'checks/proof-zp-sending.mjs', 'checks/t721u-zp-chat.mjs', 'shared/zp-chat-member.js', 'shared/zp-password-toggle.css', 'shared/zp-password-toggle.js', 'shared/zp-signin-form.js', 'tools/zp-mint-member-token.mjs',
    // Blake OK 12:36 PM ET Dec 5 2026 (card t842s3967): the 13th stray, the CSS generator for the one eye CSS source
    'tools/build-zp-password-toggle-css.mjs',
    // t895u retarget (production port, Blake OK 'Okay all 3' 5:25 PM ET Dec 8 2026: the test tip preview-zp-funnel merged into production): EXACTLY these 51 (50 + checks/proof-zp-deliverability-t893u.mjs, Blake OK "add it" 7:51 PM ET Dec 8 2026) files (the funnel / Email 1-2 / owner-notice / Ask / highlight work), nothing else; any other changed tracked file still fails
    'checks/proof-zp-apply-addon.mjs', 'checks/proof-zp-approve-funnel.mjs', 'checks/proof-zp-ask-tweaks-t868u.mjs', 'checks/proof-zp-book-headings-t884u.mjs', 'checks/proof-zp-deliverability-t893u.mjs', 'checks/proof-zp-gold-gif.mjs', 'checks/proof-zp-light-chat.mjs', 'checks/proof-zp-light-pay.mjs', 'checks/proof-zp-light.mjs', 'checks/proof-zp-no-entry-without-approve.mjs', 'checks/proof-zp-no-price.mjs', 'checks/proof-zp-prelaunch-t880u.mjs', 'checks/proof-zp-price-owner.mjs', 'checks/proof-zp-route-img-t888u.mjs', 'checks/t640u-allowlist.json',
    'emails/img/zp-highlight-rockefeller@2x.png', 'emails/zp-24h-access-preview.html', 'emails/zp-24h-access.render.mjs', 'emails/zp-application-received-preview.html', 'emails/zp-application-received.html', 'emails/zp-approved-preview.html', 'emails/zp-approved.html', 'emails/zp-approved.render.mjs', 'emails/zp-highlight.mjs', 'emails/zp-signin.html', 'emails/zp-signin.render.mjs', 'emails/zp-trial-ending.html', 'emails/zp-trial-ending.render.mjs',
    'functions/_lib/zp-highlight-alt.js', 'functions/api/zp-approve.js', 'functions/api/zp-webhook.js',
    'shared/zp-access-offer.js', 'shared/zp-applications.js', 'shared/zp-approve-token.js', 'shared/zp-chat-ui.css', 'shared/zp-chat-ui.js', 'shared/zp-join.js', 'shared/zp-owner.js', 'shared/zp-theme.js', 'shared/zp-trial-reminder.js',
    // t925u retarget (ZP payfix H1/H2/H3/M1): EXACTLY these 9 files, nothing else (the four check files it retargets are already allowed above)
    'functions/_lib/zp-pay-wire.js', 'functions/api/zp-checkout.js', 'functions/api/zp-claim.js', 'functions/api/zp-pay.js', 'shared/zp-access-token.js', 'shared/zp-member-store.js', 'zp-member/zp-member.js', 'checks/proof-zp-payfix-t925u.mjs', 'shared/zp-claim-flow.js',
    'tools/build-zp-email-highlight.mjs', 'tools/stage-zp-chat-verify.mjs', 'tools/zp-invite.mjs', 'tools/zp-og-app-browser.mjs',
    // t952u retarget (Blake OK 9:38 PM ET Dec 9 2026 (t952u back button, by name)): EXACTLY these 6 files (the back button: shared component, its origin owner, the gate mount, the landing mount, its proof, plus checks/proof-zp-signin.mjs which Blake approved editing by name), nothing else
    'checks/proof-zp-back-home-t952u.mjs', 'checks/proof-zp-signin.mjs', 'shared/zp-accept-gate.js', 'shared/zp-back-home.js', 'shared/zp-main-origin.js', 'zuniga-philosophy/zp-landing.js',
    'zp-chat/index.html', 'zp-member/mock-checkout/index.html', 'zp-member/notes/app/zp-app.css', 'zp-member/notes/app/zuniga-philosophy.js', 'zp-member/success/index.html', 'zp-member/zp-member.css', 'zuniga-philosophy/index.html']);   // + Blake OK 9:48 AM ET Dec 5 2026: zp-origin fix, sha re-pin, typist retargets, the four widgets.js retargets
  const stray = dn.filter((f) => !allowedTracked.has(f) && !f.startsWith('checks/logs/'));
  ok(stray.length === 0, '(g) tracked files changed vs 0004246 are only widgets.js, harness.js, checks/REGISTRY.md, the Dec 5 9:48 AM ET approved zp-origin set and the Dec 5 11:14 AM ET approved chat-gate / funnel-fixes / password-eye set (untracked new: shared/zp-home.js, shared/zp-origin.js, functions/_middleware.js, the check); stray: ' + stray.join(', '));
}

console.log((fail ? 'FAIL' : 'PASS') + ' proof-zp-button ' + pass + ' ok, ' + fail + ' failing');
process.exit(fail ? 1 : 0);
