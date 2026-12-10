// tools/phone-diff.mjs (t963u, PLAN 5.2): phone-size (393) + desktop (1280) screenshot / geometry diff, live vs preview.
// Owner of the "did anything move, resize, appear, vanish, change font or colour" check before anything goes live. Works on any site:
// the pages come from tools/phone-diff-pages.json (one key per site: "main", "zp"). Dev tool only, not deployed.
//
//   node tools/phone-diff.mjs --live <url|dir> --preview <url|dir> [--pages tools/phone-diff-pages.json] [--site main|zp]
//                             [--out <dir>] [--expect <expected-visual.json>] [--widths 393,1280] [--settle 2000] [--pixels-fail]
//
// <url|dir>: an https URL, or a directory (served on localhost by the tiny static server below, 404.html for misses).
// --site defaults to "zp" when the live host starts with "zp.", else "main".
// PRIMARY = geometry: every visible text / img / button / link / canvas element -> rect (0.5 px), font, colour, keyed by a short selector
//   path. Flags: moved > 2 px, resized > 2 px, appeared, vanished, font-size / weight / family change, colour / background change.
// SECONDARY = pixels: live captured twice (noise floor = live-vs-live diff %), preview flagged when > floor + 0.5 %. Report-only
//   (the 3D canvas animates) unless --pixels-fail. Writes <out>/<page>@<w>/{live,preview,diff}.png (diff = live | preview | diff, 1x), report.md, report.json.
// Last stdout line: `PHONE-DIFF NO LAYOUT CHANGE (<n> pages, 393+1280)` (exit 0) or `PHONE-DIFF CHANGED: <page>@<w>: <k> elements (first: <sel> moved 14px)` (exit 1).
// --expect file: {"expected":[{"page":"home"|"*","width":393|null,"selector":"substring or /regex/","kinds":["appeared",...]|null,"note":"..."}]}
//   matching changes print as EXPECTED and do not count. Read-only: GET only; clicks are refused on pay / join / submit / sign-in style targets.
import { widthOnlyPhone } from "../shared/device.js"; // one owner of the 600 px phone rule (t640u)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { loadPlaywright, browserCandidates } from './pw-launch.mjs';   // the one Playwright loader (no second copy)

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'];
const POS_TOL = 2, SIZE_TOL = 2, PIXEL_MARGIN = 0.5, STABLE_MAX_MS = +(process.env.PHONE_DIFF_STABLE_MS || 45000), READY_MAX_MS = +(process.env.PHONE_DIFF_READY_MS || 120000);   // px, px, percentage points over the live-vs-live noise floor
const FROZEN_START = Date.UTC(2026, 0, 15, 12, 0, 0);   // Date starts here every run (and advances with the page clock)
const UNSAFE_CLICK = /pay|join|submit|checkout|subscribe|sign.?in|log.?in|buy|purchase|send|donate/i;

// ---------- args ----------
function parseArgs(argv) {
  const o = { widths: [393, 1280], settle: 2000, pages: path.join(HERE, 'phone-diff-pages.json'), out: 'phone-diff-out', pixelsFail: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => argv[++i];
    if (k === '--live') o.live = v(); else if (k === '--preview') o.preview = v(); else if (k === '--pages') o.pages = v();
    else if (k === '--out') o.out = v(); else if (k === '--expect') o.expect = v(); else if (k === '--site') o.site = v();
    else if (k === '--widths') o.widths = v().split(',').map(Number); else if (k === '--settle') o.settle = +v();
    else if (k === '--pixels-fail') o.pixelsFail = true; else if (k === '--verbose') o.verbose = true;
    else throw new Error('unknown argument ' + k);
  }
  if (!o.live || !o.preview) throw new Error('usage: node tools/phone-diff.mjs --live <url|dir> --preview <url|dir> [--pages file] [--site main|zp] [--out dir] [--expect file]');
  return o;
}

// ---------- tiny static server (directory arguments) ----------
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', txt: 'text/plain', xml: 'application/xml', ico: 'image/x-icon', mp3: 'audio/mpeg', mp4: 'video/mp4', glb: 'model/gltf-binary', wasm: 'application/wasm' };
function serveDir(root) {
  root = path.resolve(root);
  const send = (res, code, file) => { res.writeHead(code, { 'content-type': MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(file).pipe(res); };
  const srv = http.createServer((req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (_) { res.writeHead(400).end(); return; }
    let f = path.join(root, p);
    if (!f.startsWith(root)) { res.writeHead(403).end(); return; }
    let st = fs.existsSync(f) ? fs.statSync(f) : null;
    if (st && st.isDirectory()) {
      if (!p.endsWith('/')) { res.writeHead(301, { location: p + '/' }).end(); return; }
      f = path.join(f, 'index.html'); st = fs.existsSync(f) ? fs.statSync(f) : null;
    }
    if (st && st.isFile()) return send(res, 200, f);
    const nf = path.join(root, '404.html');
    if (fs.existsSync(nf)) return send(res, 404, nf);
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port, close: () => { try { srv.closeAllConnections(); } catch (_) { } return new Promise((ok) => srv.close(() => ok())); } })));
}
async function resolveSource(s, closers) {
  if (/^https?:\/\//i.test(s)) return s.replace(/\/+$/, '');
  if (!fs.existsSync(s) || !fs.statSync(s).isDirectory()) throw new Error('not a URL or directory: ' + s);
  const srv = await serveDir(s); closers.push(srv.close); return srv.url;
}

// ---------- in-page code ----------
const INIT = (start) => {
  let s = 42; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);   // seeded
  const RealDate = Date, t0 = performance.now();
  const now = () => start + (performance.now() - t0);                                   // fixed start, then advances with the page clock
  function FakeDate(...a) { if (!(this instanceof FakeDate)) return new RealDate(now()).toString(); return a.length ? new RealDate(...a) : new RealDate(now()); }
  FakeDate.prototype = RealDate.prototype; FakeDate.now = () => now(); FakeDate.UTC = RealDate.UTC; FakeDate.parse = RealDate.parse;
  window.Date = FakeDate;
};

const COLLECT = () => {
  const ROLE = new Set(['IMG', 'BUTTON', 'A', 'CANVAS', 'SVG', 'INPUT', 'SELECT', 'TEXTAREA', 'VIDEO', 'PICTURE']);
  const out = [], sx = scrollX, sy = scrollY, r5 = (n) => Math.round(n * 2) / 2;
  const segOf = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) return s + '#' + el.id;
    const cls = [...el.classList].filter((c) => !/^(is-|has-|active|open|on$|show|hidden|current|selected|hover|focus|dragging|ready|loaded)/i.test(c))[0];
    if (cls) s += '.' + cls;
    const sibs = el.parentElement ? [...el.parentElement.children].filter((c) => c.tagName === el.tagName) : [];
    return sibs.length > 1 ? s + ':nth-of-type(' + (sibs.indexOf(el) + 1) + ')' : s;
  };
  const keyOf = (el) => { const segs = []; let e = el; for (let d = 0; e && e !== document.body && d < 4; d++, e = e.parentElement) { segs.unshift(segOf(e)); if (e.id) break; } return segs.join(' > '); };
  const walk = (el) => {
    if (el.nodeType !== 1) return;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'LINK' || tag === 'META' || tag === 'TEMPLATE') return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return;
    const hidden = cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.01;
    const r = el.getBoundingClientRect();
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const role = ROLE.has(tag.toUpperCase()) || el.getAttribute('role') === 'button' || el.getAttribute('role') === 'link';
    if (!hidden && (ownText || role) && r.width > 0 && r.height > 0) {
      let text = ownText ? [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').replace(/\s+/g, ' ') : (el.getAttribute('aria-label') || el.getAttribute('alt') || '');
      out.push({ key: keyOf(el), text: text.slice(0, 40), x: r5(r.left + sx), y: r5(r.top + sy), w: r5(r.width), h: r5(r.height), fs: cs.fontSize, fw: cs.fontWeight, ff: cs.fontFamily, color: cs.color, bg: cs.backgroundColor });
    }
    if (el.shadowRoot) for (const c of el.shadowRoot.children) walk(c);
    for (const c of el.children) walk(c);
  };
  walk(document.body);
  const seen = new Map();   // duplicate keys get #2, #3 ... in document order
  for (const e of out) { const n = (seen.get(e.key) || 0) + 1; seen.set(e.key, n); if (n > 1) e.key += ' #' + n; }
  return { els: out, docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight };
};

// Pixel diff runs inside a blank browser page (no PNG library needed). a = live run 1, b = live run 2, c = preview.
const PIXELS = async ({ a, b, c, dpr }) => {
  const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
  const [A, B, C] = await Promise.all([load(a), load(b), load(c)]);
  const W = Math.max(A.width, B.width, C.width), H = Math.max(A.height, B.height, C.height);
  const get = (img) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); return { d: g.getImageData(0, 0, W, H).data, w: img.width, h: img.height }; };
  const [a1, b1, c1] = [get(A), get(B), get(C)];
  const N = W * H, T = 24;
  const cmp = (p, q) => { const m = new Uint8Array(N); let n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, j = i * 4; const inP = x < p.w && y < p.h, inQ = x < q.w && y < q.h; let d = inP !== inQ; if (!d && inP) d = Math.abs(p.d[j] - q.d[j]) > T || Math.abs(p.d[j + 1] - q.d[j + 1]) > T || Math.abs(p.d[j + 2] - q.d[j + 2]) > T; if (d) { m[i] = 1; n++; } } return { m, pct: 100 * n / N }; };
  const noise = cmp(a1, b1), pa = cmp(a1, c1), pb = cmp(b1, c1);
  const pick = pa.pct <= pb.pct ? pa : pb;
  // noise mask = live-vs-live differing pixels grown by 3 px each side (separable box)
  const R = 3 * Math.max(1, Math.round(dpr)), grow = new Uint8Array(N), tmp = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (noise.m[y * W + x]) { const x0 = Math.max(0, x - R), x1 = Math.min(W - 1, x + R); for (let k = x0; k <= x1; k++) tmp[y * W + k] = 1; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tmp[y * W + x]) { const y0 = Math.max(0, y - R), y1 = Math.min(H - 1, y + R); for (let k = y0; k <= y1; k++) grow[k * W + x] = 1; }
  let outN = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (pick.m[i] && !grow[i]) { outN++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  // side by side at 1x: live | preview | diff
  const s = 1 / dpr, pw = Math.round(W * s), ph = Math.round(H * s);
  const out = document.createElement('canvas'); out.width = pw * 3 + 20; out.height = ph; const g = out.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, out.width, out.height);
  g.drawImage(A, 0, 0, pw, ph); g.drawImage(C, pw + 10, 0, pw, ph);
  const dc = document.createElement('canvas'); dc.width = W; dc.height = H; const dg = dc.getContext('2d'); const id = dg.createImageData(W, H);
  for (let i = 0; i < N; i++) { const j = i * 4; if (pick.m[i] && !grow[i]) { id.data[j] = 255; id.data[j + 1] = 0; id.data[j + 2] = 40; id.data[j + 3] = 255; } else if (pick.m[i]) { id.data[j] = 90; id.data[j + 1] = 90; id.data[j + 2] = 40; id.data[j + 3] = 255; } else { id.data[j] = id.data[j + 1] = id.data[j + 2] = 245; id.data[j + 3] = 255; } }
  dg.putImageData(id, 0, 0); g.drawImage(dc, 2 * pw + 20, 0, pw, ph);
  return { floor: noise.pct, diff: pick.pct, outside: 100 * outN / N, bbox: outN ? [Math.round(x0 * s), Math.round(y0 * s), Math.round((x1 - x0 + 1) * s), Math.round((y1 - y0 + 1) * s)] : null, png: out.toDataURL('image/png') };
};

// t971u: bounded close (ENV PHONE_DIFF_CLOSE_MS, default 10 s). Never throws.
const CLOSE_MAX_MS = +(process.env.PHONE_DIFF_CLOSE_MS || 10000);
async function closeQuietly(x, notes) {
  let timer;
  try {
    await Promise.race([x.close(), new Promise((ok) => { timer = setTimeout(() => { if (notes) notes.push(`close did not finish in ${CLOSE_MAX_MS / 1000} s, continued`); ok(); }, CLOSE_MAX_MS); })]);
  } catch (e) {
    if (notes) notes.push('close failed (ignored): ' + String(e && e.message || e).slice(0, 100));
  } finally { clearTimeout(timer); }
}

// ---------- capture ----------
async function capture(browser, base, pageDef, width, o) {
  const height = widthOnlyPhone(width) ? 852 : 800, mobile = widthOnlyPhone(width);
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 3 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: 'no-preference', serviceWorkers: 'block' });
  await ctx.addInitScript(INIT, FROZEN_START);
  const pg = await ctx.newPage(), notes = [];
  let status = 0, notReady = false; const T0 = Date.now(), tm = {};
  try {
    const resp = await pg.goto(base + pageDef.path, { waitUntil: 'load', timeout: 60000 });
    status = resp ? resp.status() : 0;
    await pg.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => notes.push('network never idle (15 s), continued'));
    await pg.evaluate(() => document.fonts && document.fonts.ready).catch(() => { });
    tm.load = Date.now() - T0;
    // per-page readiness (pages JSON "ready": a JS expression, e.g. the home intro finished). Not ready in READY_MAX_MS = NOT READY,
    // which is never green: comparing a half-loaded page hid real changes as "noise" (t963u, Grok).
    if (pageDef.ready) {
      const ok = await pg.waitForFunction(pageDef.ready, null, { timeout: READY_MAX_MS, polling: 500 }).then(() => true).catch(() => false);
      if (!ok) { notes.push(`NOT READY: "${pageDef.ready}" not true in ${READY_MAX_MS / 1000} s`); notReady = true; }
    }
    await pg.waitForTimeout(o.settle);
    for (const st of pageDef.steps || []) {
      if (st.click) {
        const loc = pg.locator(st.click).first();
        if (UNSAFE_CLICK.test(st.click) || UNSAFE_CLICK.test(await loc.innerText({ timeout: 1000 }).catch(() => ''))) { notes.push('refused unsafe click ' + st.click); continue; }
        if (await pg.locator(st.click).count()) { await loc.click({ timeout: 5000 }).catch((e) => notes.push('click failed ' + st.click + ': ' + e.message.slice(0, 60))); await pg.waitForTimeout(st.wait || 800); }
        else notes.push('step skipped (no match) ' + st.click);
      } else if (st.wait) await pg.waitForTimeout(st.wait);
    }
    if (pageDef.steps && pageDef.steps.length) await pg.waitForTimeout(o.settle);   // settle again after the steps
    // stable-geometry wait (t963u, Grok): intros and lazy rows finish at load-dependent times, so a fixed settle captured 1 element on
    // one live run and 13 on the next. Poll the geometry until two reads in a row agree (1 px), max STABLE_MAX_MS.
    tm.steps = Date.now() - T0;
    const sig = (g) => g.els.map((e) => `${e.key}|${Math.round(e.x)},${Math.round(e.y)},${Math.round(e.w)},${Math.round(e.h)}`).join(';');
    let geo = await pg.evaluate(COLLECT), same = 0;
    const tStable = Date.now();
    while (same < 2 && Date.now() - tStable < STABLE_MAX_MS) {
      await pg.waitForTimeout(700);
      const g2 = await pg.evaluate(COLLECT);
      same = sig(g2) === sig(geo) ? same + 1 : 0; geo = g2;
    }
    if (same < 2) notes.push(`geometry never stable in ${STABLE_MAX_MS / 1000} s (still moving), compared the last read`);
    tm.geo = Date.now() - T0;
    const clipH = Math.min(geo.docH, 5000);
    const png = await pg.screenshot({ fullPage: true, clip: { x: 0, y: 0, width, height: Math.max(clipH, height) }, animations: 'allow', caret: 'initial', timeout: 120000 });
    tm.shot = Date.now() - T0; if (o.verbose) console.error(base, pageDef.name, width, JSON.stringify(tm));
    return { status, geo, png, notes, notReady };
  } catch (e) { return { status, geo: { els: [], docW: 0, docH: 0 }, png: null, notes: notes.concat('capture error: ' + e.message.slice(0, 120)), error: true }; }
  finally {
    // t971u: a context that is already gone (browser crashed / closed) used to throw out of this finally and abort the whole run before the report was written,
    // and a hung close ran into the outer timeout. Close with a limit; a failed or slow close is a note, never a lost report.
    await closeQuietly(ctx, notes);
  }
}

// ---------- diff ----------
const fam = (s) => s.split(',')[0].replace(/["']/g, '').trim();
function diffGeo(L, P) {
  const lm = new Map(L.map((e) => [e.key, e])), pm = new Map(P.map((e) => [e.key, e])), ch = [];
  for (const e of L) {
    const p = pm.get(e.key);
    if (!p) { ch.push({ key: e.key, kind: 'vanished', text: e.text, detail: `${e.key} vanished (was ${e.w}x${e.h} at ${e.x},${e.y})` }); continue; }
    const dx = p.x - e.x, dy = p.y - e.y, dw = p.w - e.w, dh = p.h - e.h;
    if (Math.abs(dx) > POS_TOL || Math.abs(dy) > POS_TOL) ch.push({ key: e.key, kind: 'moved', px: Math.max(Math.abs(dx), Math.abs(dy)), text: e.text, detail: `${e.key}: ${[dx ? `left ${e.x} -> ${p.x} (${dx > 0 ? '+' : ''}${dx})` : '', dy ? `top ${e.y} -> ${p.y} (${dy > 0 ? '+' : ''}${dy})` : ''].filter(Boolean).join(', ')}` });
    if (Math.abs(dw) > SIZE_TOL || Math.abs(dh) > SIZE_TOL) ch.push({ key: e.key, kind: 'resized', px: Math.max(Math.abs(dw), Math.abs(dh)), text: e.text, detail: `${e.key}: size ${e.w}x${e.h} -> ${p.w}x${p.h}` });
    if (e.fs !== p.fs) ch.push({ key: e.key, kind: 'font-size', text: e.text, detail: `${e.key}: font-size ${e.fs} -> ${p.fs}` });
    if (e.fw !== p.fw) ch.push({ key: e.key, kind: 'font-weight', text: e.text, detail: `${e.key}: font-weight ${e.fw} -> ${p.fw}` });
    if (fam(e.ff) !== fam(p.ff)) ch.push({ key: e.key, kind: 'font-family', text: e.text, detail: `${e.key}: font-family ${fam(e.ff)} -> ${fam(p.ff)}` });
    if (e.color !== p.color) ch.push({ key: e.key, kind: 'color', text: e.text, detail: `${e.key}: color ${e.color} -> ${p.color}` });
    if (e.bg !== p.bg) ch.push({ key: e.key, kind: 'color', text: e.text, detail: `${e.key}: background ${e.bg} -> ${p.bg}` });
  }
  for (const p of P) if (!lm.has(p.key)) ch.push({ key: p.key, kind: 'appeared', text: p.text, detail: `${p.key} appeared (${p.w}x${p.h} at ${p.x},${p.y})` });
  return ch;
}
const describe = (c) => c.kind === 'moved' ? `${c.key} moved ${c.px}px` : c.kind === 'resized' ? `${c.key} resized ${c.px}px` : c.kind === 'appeared' || c.kind === 'vanished' ? `${c.key} ${c.kind}` : c.detail.replace(/^.*?: /, `${c.key} `);
function matches(rule, page, width, c) {
  if (rule.page && rule.page !== '*' && rule.page !== page) return false;
  if (rule.width && rule.width !== width) return false;
  if (rule.kinds && !rule.kinds.includes(c.kind) && !(c.kind.startsWith('font') && rule.kinds.includes('font'))) return false;
  const s = rule.selector || '';
  if (s.length > 1 && s.startsWith('/') && s.endsWith('/')) return new RegExp(s.slice(1, -1)).test(c.key);
  return !s || c.key.includes(s);
}

// ---------- main ----------
async function main() {
  const o = parseArgs(process.argv.slice(2)), closers = [], t0 = Date.now();
  const site = o.site || (/^https?:\/\/zp\./i.test(o.live) ? 'zp' : 'main');
  const pagesFile = JSON.parse(fs.readFileSync(o.pages, 'utf8'));
  const pages = pagesFile[site]; if (!Array.isArray(pages)) throw new Error(`no "${site}" list in ${o.pages}`);
  const expect = o.expect ? (JSON.parse(fs.readFileSync(o.expect, 'utf8')).expected || []) : [];
  fs.mkdirSync(o.out, { recursive: true });
  const live = await resolveSource(o.live, closers), prev = await resolveSource(o.preview, closers);
  const PW = loadPlaywright(); if (!PW) throw new Error('playwright-core not found');
  const exes = browserCandidates().filter((p) => /headless/.test(p)).concat(browserCandidates());
  let browser, lastErr;
  for (const exe of exes) { try { browser = await PW.chromium.launch({ args: ARGS, executablePath: exe }); break; } catch (e) { lastErr = e; } }
  if (!browser) throw new Error('no browser launched: ' + (lastErr && lastErr.message));
  const calc = await browser.newPage();   // blank page used for the pixel maths
  const results = [];
  for (const pd of pages) for (const w of o.widths) {
    const tag = `${pd.name}@${w}`, dir = path.join(o.out, tag.replace('@', '-'));
    fs.mkdirSync(dir, { recursive: true });
    const a = await capture(browser, live, pd, w, o), b = await capture(browser, live, pd, w, o), c = await capture(browser, prev, pd, w, o);
    const r = { page: pd.name, path: pd.path, width: w, status: [a.status, c.status], notes: [...a.notes, ...c.notes], changes: [], expected: [], pixel: null, error: a.error || b.error || c.error || false };
    if (a.status !== c.status) r.changes.push({ key: '(page)', kind: 'status', detail: `HTTP status ${a.status} -> ${c.status}` });
    if (!r.error) {
      for (const ch of diffGeo(a.geo.els, c.geo.els)) (expect.some((x) => matches(x, pd.name, w, ch)) ? r.expected : r.changes).push(ch);
      const noiseGeo = diffGeo(a.geo.els, b.geo.els);   // live-vs-live geometry wobble (info only; a flagged change that is also live noise is marked)
      r.liveNoise = noiseGeo.length; const nk = new Map(noiseGeo.map((x) => [x.key + x.kind, x]));
      // a preview change that live-vs-live already wobbles by as much (animation in flight) is NOISE, listed but not counted
      // only moved/resized wobble can be absorbed as noise; appeared/vanished between two LIVE runs means the page was captured in
      // different states, so the comparison proves nothing -> UNSTABLE (never green)
      r.unstable = noiseGeo.some((x) => x.kind === 'appeared' || x.kind === 'vanished') || a.notReady || b.notReady || c.notReady;
      r.noise = r.changes.filter((ch) => { if (ch.kind !== 'moved' && ch.kind !== 'resized') return false; const n = nk.get(ch.key + ch.kind); return n && ch.px <= (n.px || 0) + POS_TOL; });
      r.changes = r.changes.filter((ch) => !r.noise.includes(ch));
      if (a.png && b.png && c.png) {
        const du = (x) => 'data:image/png;base64,' + x.toString('base64');
        const px = await calc.evaluate(PIXELS, { a: du(a.png), b: du(b.png), c: du(c.png), dpr: widthOnlyPhone(w) ? 3 : 1 });
        fs.writeFileSync(path.join(dir, 'live.png'), a.png); fs.writeFileSync(path.join(dir, 'preview.png'), c.png);
        fs.writeFileSync(path.join(dir, 'diff.png'), Buffer.from(px.png.split(',')[1], 'base64')); delete px.png;
        px.flag = px.diff > px.floor + PIXEL_MARGIN; r.pixel = px;
      }
    }
    r.nEl = [a.geo.els.length, c.geo.els.length]; r.durationS = (Date.now() - t0) / 1000;
    results.push(r);
    console.log(`${tag.padEnd(22)} status ${a.status}/${c.status} elements ${a.geo.els.length}/${c.geo.els.length} changed ${r.changes.length} expected ${r.expected.length} noise ${(r.noise || []).length}` + (r.pixel ? ` pixel floor ${r.pixel.floor.toFixed(2)}% preview ${r.pixel.diff.toFixed(2)}% outside-mask ${r.pixel.outside.toFixed(2)}%${r.pixel.flag ? ' FLAG' : ''}` : '') + (r.error ? ' ERROR' : ''));
  }
  await closeQuietly(browser, null); for (const f of closers) { try { await Promise.race([Promise.resolve(f()), new Promise((ok) => setTimeout(ok, CLOSE_MAX_MS))]); } catch (_) { /* ignore */ } }

  // ---------- report ----------
  const bad = results.filter((r) => r.changes.length || r.error || r.unstable || (o.pixelsFail && r.pixel && r.pixel.flag));
  const L = [`# phone-diff report`, '', `live: ${o.live}  preview: ${o.preview}  site: ${site}  widths: ${o.widths.join('+')}  run: ${new Date().toISOString()}  took ${((Date.now() - t0) / 1000).toFixed(0)} s`, '', '| page@width | status | elements live/preview | changed | expected | pixel noise floor | preview diff | outside noise mask | flag |', '|---|---|---|---|---|---|---|---|---|'];
  for (const r of results) L.push(`| ${r.page}@${r.width} | ${r.status.join('/')} | ${r.nEl[0]}/${r.nEl[1]} | ${r.changes.length} | ${r.expected.length} | ${r.pixel ? r.pixel.floor.toFixed(2) + '%' : '-'} | ${r.pixel ? r.pixel.diff.toFixed(2) + '%' : '-'} | ${r.pixel ? r.pixel.outside.toFixed(2) + '%' + (r.pixel.bbox ? ' bbox ' + r.pixel.bbox.join(',') : '') : '-'} | ${r.pixel && r.pixel.flag ? 'PIXEL' : ''}${r.error ? 'ERROR' : ''} |`);
  for (const r of results) {
    if (!r.changes.length && !r.expected.length && !(r.noise || []).length && !r.notes.length && !r.error && !r.unstable) continue;
    L.push('', `## ${r.page}@${r.width} (${r.path})`);
    for (const c of r.changes) L.push(`- CHANGED ${c.detail}${c.noisy ? ' (also wobbles live-vs-live)' : ''}`);
    for (const c of r.expected) L.push(`- EXPECTED ${c.detail}`);
    for (const c of r.noise || []) L.push(`- NOISE (live-vs-live wobbles as much) ${c.detail}`);
    if (r.unstable) L.push('- UNSTABLE: the two live captures differ in which elements exist, or a page was not ready');
    for (const n of r.notes) L.push(`- note: ${n}`);
  }
  const first = bad[0];
  let final;
  if (!bad.length) final = `PHONE-DIFF NO LAYOUT CHANGE (${pages.length} pages, ${o.widths.join('+')})`;
  else if (bad.every((r) => r.unstable && !r.changes.length && !r.error)) final = `PHONE-DIFF UNSTABLE: ${bad.map((r) => r.page + '@' + r.width).join(', ')}: live-vs-live captures differ in which elements exist (page not settled or not ready); rerun on a quieter box`;
  else if (first.error) final = `PHONE-DIFF CHANGED: ${first.page}@${first.width}: capture failed (${first.notes.slice(-1)[0]})`;
  else if (!first.changes.length) final = `PHONE-DIFF CHANGED: ${first.page}@${first.width}: pixels ${first.pixel.diff.toFixed(2)}% vs noise floor ${first.pixel.floor.toFixed(2)}%`;
  else final = `PHONE-DIFF CHANGED: ${first.page}@${first.width}: ${first.changes.length} elements (first: ${describe(first.changes[0])})`;
  L.push('', final);
  fs.writeFileSync(path.join(o.out, 'report.md'), L.join('\n') + '\n');
  fs.writeFileSync(path.join(o.out, 'report.json'), JSON.stringify({ live: o.live, preview: o.preview, site, widths: o.widths, final, results }, null, 1));
  for (const r of results) for (const c of r.changes.slice(0, 12)) console.log(`  ${r.page}@${r.width} CHANGED ${c.detail}`);
  for (const r of results) for (const c of r.expected.slice(0, 5)) console.log(`  ${r.page}@${r.width} EXPECTED ${c.detail}`);
  console.log(`report: ${path.join(o.out, 'report.md')}`);
  console.log(final);
  process.exit(bad.length ? 1 : 0);
}
main().catch((e) => { console.error('phone-diff error: ' + e.message); process.exit(2); });
