#!/usr/bin/env node
/*
 * tools/zp-theme-audit.mjs (t727u, Blake t727u: "only titles are supposed to be mission font - the rest is times new roman. It's
 * supposed to be light mode"). DEV TOOL + the literal-goal proof for every ZP surface. Generic: copied byte-identical to the chat and
 * pay branches. No Playwright: Chromium over the DevTools protocol (Node's built-in WebSocket), headless, software GL.
 *
 * Usage:
 *   node tools/zp-theme-audit.mjs --root <siteTree> --url /path [--url /path2 ...] [--shot out.png] [--full-shot out-full.png]
 *        [--action open-apply] [--typo alex@gmail.con] [--fill name=value] [--ready] [--done] [--quiet]
 *   --root    the static tree to serve on 127.0.0.1 (default: this worktree)
 *   --url     a page path on that server (repeatable; each is audited)
 *   --shot    viewport screenshot (PNG) of the LAST url after the action; --full-shot: the whole page (clip = content size)
 *   --action open-apply: clicks the first .zp-apply button and waits for the open <dialog>; --typo <email> then types that
 *             address into the dialog's type=email field and blurs it (the typo suggestion state)
 *   --expect dark|light (default light): dark = the black cover / Apply sheet (t728u): page background luminance < 0.1, main ink
 *             luminance > 0.6, contrast >= 4.5 (large >= 3); light = the paper pages (page >= 0.85, ink <= 0.25, same contrast rules).
 *             The font rules are the same for both: Zuniga Mission only on h1-h6 / [data-zp-title], every other text Times New Roman.
 *             Every open <dialog> sheet is judged against the same expectation (its background colours must match).
 *   --mock-apply  answers POST /api/zp-apply with the stub's success shape (200 {ok:true,mocked:true}), so the success state is reachable
 *             without the Pages Function. --action submit-apply: fills a valid applicant (phone, gmail, name, paragraph) and submits.
 *   --ready   wait for html[data-zp-ready] (up to 60 s; FAIL if never); --done: then also html[data-zp-done]
 *             Without --ready: load + document.fonts.ready + 800 ms.
 *   --no-js   (t729u) the JAVASCRIPT-DISABLED pass: the page loads with script execution OFF (CDP Emulation), so nothing a script
 *             does can paint the page. Judged through the DOM + CSS domains only (computed styles, box models; no page JS): the
 *             html background is dark (< darkBgMax), the copy ink is light (> darkInkMin), the Apply pill text is light, and the
 *             <noscript> pad (.zp-fallback > .zp-pad-css) is rendered with a real box. Pages without those selectors skip their rows.
 *             Combine with --expect dark, --shot for the screenshot. No --action / --ready / --done with --no-js.
 * Phone: 390 x 844 CSS px, DPR 2, touch, mobile. Browser: CHROME env, else ~/.cache/ms-playwright/chromium-1255 (or the newest).
 *
 * For each URL it walks EVERY element that directly holds non-empty text (plus every input / textarea / select), in the page and
 * inside same-origin iframes (the email preview's srcdoc frame) and an open <dialog>, and records the computed font-family, colour,
 * font size and the EFFECTIVE background (the first non-transparent ancestor background, alpha-composited up the chain, across the
 * iframe boundary; white if none). Canvas areas carry no text and are not walked.
 * FAIL rows:
 *   (i)   computed font-family starts with 'Zuniga Mission' on an element that is not inside h1-h6 and not inside [data-zp-title]
 *   (ii)  computed font-family does not start with 'Times New Roman' and the element is not an allowed Mission title
 *   (iii) a document's page background (html, else body, else white) has luminance < 0.85; the main ink (the colour carrying the
 *         most text characters in that document) has luminance > 0.25; any text element's contrast against its effective
 *         background < 4.5:1 (< 3:1 for large text: >= 24 px, or >= 18.66 px bold)
 *   (iv)  prints a table of every text element (frame, tag.class, text, family, colour, background, contrast, verdict)
 * Exit: 0 PASS, 1 any FAIL (or a load error), 2 usage.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const AUDIT = Object.freeze({
  width: 390, height: 844, dpr: 2,
  bgMin: 0.85, inkMax: 0.25, darkBgMax: 0.1, darkInkMin: 0.6, contrastText: 4.5, contrastLarge: 3,
  largePx: 24, largeBoldPx: 18.66,
  settleMs: 800, readyMs: 60000, doneMs: 60000, dialogMs: 5000,
  launchArgs: ['--headless=new', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb', '--no-first-run',
    '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--remote-debugging-port=0'],
});

// ---------------- args ----------------
function parseArgs(argv) {
  const o = { root: path.resolve(HERE, '..'), urls: [], shot: null, fullShot: null, action: null, typo: null, fill: [], ready: false, done: false, quiet: false, expect: 'light', mockApply: false, noJs: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw new Error('missing value for ' + a); return argv[++i]; };
    if (a === '--root') o.root = path.resolve(v());
    else if (a === '--url') o.urls.push(v());
    else if (a === '--shot') o.shot = path.resolve(v());
    else if (a === '--full-shot') o.fullShot = path.resolve(v());
    else if (a === '--action') o.action = v();
    else if (a === '--typo') o.typo = v();
    else if (a === '--fill') o.fill.push(v());   // t733u: name=value, typed into the open apply dialog's field (repeatable), e.g. --fill paragraph="half a sentence"
    else if (a === '--ready') o.ready = true;
    else if (a === '--done') { o.ready = true; o.done = true; }
    else if (a === '--quiet') o.quiet = true;
    else if (a === '--expect') { o.expect = v(); if (!['dark', 'light'].includes(o.expect)) throw new Error('--expect dark|light'); }
    else if (a === '--mock-apply') o.mockApply = true;
    else if (a === '--no-js') o.noJs = true;
    else throw new Error('unknown argument ' + a);
  }
  if (!o.urls.length) throw new Error('need at least one --url');
  if (o.action && !['open-apply', 'submit-apply'].includes(o.action)) throw new Error('unknown --action ' + o.action);
  if (o.noJs && (o.action || o.ready || o.done)) throw new Error('--no-js takes no --action / --ready / --done');
  return o;
}

// ---------------- static server ----------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css',
  '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
function serve(root, mockApply = false) {
  return new Promise((resolve) => {
    const srv = http.createServer((q, r) => {
      let p;
      if (mockApply && q.method === 'POST' && new URL(q.url, 'http://x').pathname === '/api/zp-apply') {
        q.resume();   // drain the body; the answer is the Pages Function stub's success shape (ZP_APPLY_API.stub = true)
        q.on('end', () => { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(JSON.stringify({ ok: true, mocked: true })); });
        return;
      }
      try { p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch (_) { r.writeHead(400); return r.end(); }
      if (!p.startsWith(root + path.sep) && p !== root) { r.writeHead(403); return r.end(); }
      try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); } catch (_) { /* 404 below */ }
      fs.readFile(p, (e, b) => {
        if (e) { r.writeHead(404); return r.end(); }
        r.writeHead(200, { 'content-type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
        r.end(b);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// ---------------- browser over CDP ----------------
function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const pw = path.join(os.homedir(), '.cache', 'ms-playwright');
  const want = path.join(pw, 'chromium-1255', 'chrome-linux64', 'chrome');
  if (fs.existsSync(want)) return want;
  let dirs = [];
  try { dirs = fs.readdirSync(pw).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]); } catch (_) { /* none */ }
  for (const d of dirs) { const p = path.join(pw, d, 'chrome-linux64', 'chrome'); if (fs.existsSync(p)) return p; }
  throw new Error('no Chromium found (set CHROME=/path/to/chrome)');
}

async function launch() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-audit-'));
  const proc = spawn(chromePath(), [...AUDIT.launchArgs, '--user-data-dir=' + dataDir, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('Chromium did not start (no DevTools URL in 30 s)')), 30000);
    proc.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(t); resolve(m[1]); } });
    proc.on('exit', (c) => { clearTimeout(t); reject(new Error('Chromium exited ' + c + ': ' + buf.slice(-400))); });
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('CDP socket error')); });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); if (m.error) rej(new Error(m.error.message)); else res(m.result); }
    else if (m.method) for (const l of listeners) l(m);
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const msg = { id: ++id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    pending.set(msg.id, { res, rej });
    ws.send(JSON.stringify(msg));
  });
  const close = () => { try { ws.close(); } catch (_) { /* ignore */ } try { proc.kill('SIGKILL'); } catch (_) { /* ignore */ } try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (_) { /* ignore */ } };
  return { send, on: (fn) => listeners.push(fn), close };
}

async function openPage(B) {
  const { targetId } = await B.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await B.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => B.send(m, p, sessionId);
  const events = [];
  B.on((m) => { if (m.sessionId === sessionId) events.push(m); });
  await s('Page.enable'); await s('Runtime.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: AUDIT.width, height: AUDIT.height, deviceScaleFactor: AUDIT.dpr, mobile: true });
  await s('Emulation.setTouchEmulationEnabled', { enabled: true });
  return { s, events };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function evaluate(P, expr) {
  const r = await P.s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('page eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
  return r.result.value;
}
async function waitFor(P, expr, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await evaluate(P, expr)) return true; await sleep(150); }
  return false;
}

// ---------------- the in-page walk (serialised into the page) ----------------
const WALK = String.raw`(() => {
  const out = { docs: [], els: [] };
  const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const WHITE = { r: 255, g: 255, b: 255, a: 1 };
  // effective background: layers from the element up (crossing iframe boundaries), composited bottom-up; white under everything
  // a gradient background (no background-color) counts as the mean of its colour stops (an approximation: the stops are read, not sampled)
  const layerColor = (n) => {
    const cs = getComputedStyle(n);
    const c = parse(cs.backgroundColor);
    if (c && c.a > 0) return c;
    if (!/gradient/.test(cs.backgroundImage || '')) return null;
    const ps = (cs.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(parse).filter(Boolean);
    if (!ps.length) return null;
    const m = (k) => ps.reduce((a, q) => a + q[k], 0) / ps.length;
    return { r: m('r'), g: m('g'), b: m('b'), a: m('a') };
  };
  const bgOf = (el) => {
    const layers = [];
    let n = el;
    while (n) {
      if (n.nodeType === 1) {
        const c = layerColor(n);
        if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
      }
      if (n.parentElement) n = n.parentElement;
      else { const fe = n.ownerDocument && n.ownerDocument.defaultView && n.ownerDocument.defaultView.frameElement; n = fe || null; }
    }
    let acc = WHITE;
    for (let i = layers.length - 1; i >= 0; i--) acc = over(layers[i], acc);
    return acc;
  };
  const rendered = (el) => { const cs = getComputedStyle(el); return el.getClientRects().length > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const walkDoc = (doc, frame) => {
    const html = doc.documentElement, body = doc.body;
    const hb = parse(getComputedStyle(html).backgroundColor), bb = body ? parse(getComputedStyle(body).backgroundColor) : null;
    const pageBg = hb && hb.a > 0 ? (hb.a < 1 ? over(hb, WHITE) : hb) : (bb && bb.a > 0 ? over(bb, WHITE) : (frame === 'top' ? WHITE : null));
    out.docs.push({ frame, pageBg: pageBg || (doc.defaultView.frameElement ? bgOf(doc.defaultView.frameElement) : WHITE) });
    for (const el of doc.querySelectorAll('body *')) {
      const tag = el.tagName.toLowerCase();
      if (['script', 'style', 'noscript', 'template', 'canvas', 'svg', 'iframe'].includes(tag)) continue;
      if (el.closest('dialog') && !el.closest('dialog').open) continue;
      const field = ['input', 'textarea', 'select'].includes(tag) && !(tag === 'input' && ['hidden', 'checkbox', 'radio'].includes(el.type));
      const text = field ? (el.value || el.placeholder || '[' + tag + ']') : ownText(el);
      if (!text) continue;
      if (!rendered(el)) continue;
      if (field && (el.getAttribute('aria-hidden') === 'true' || el.tabIndex === -1)) continue;   // honeypots: not shown to people
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.right < -100 || r.bottom < -100 || r.width < 1 || r.height < 1) continue;            // off-screen helpers
      out.els.push({
        frame, tag, cls: (el.getAttribute('class') || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.'), text: text.slice(0, 44),
        chars: text.length, family: cs.fontFamily, color: parse(cs.color), opacity: +cs.opacity, bg: bgOf(el),
        px: parseFloat(cs.fontSize), weight: +cs.fontWeight || 400,
        heading: !!el.closest('h1,h2,h3,h4,h5,h6'), titleAttr: !!el.closest('[data-zp-title]'), field,
      });
    }
    for (const f of doc.querySelectorAll('iframe')) {
      let d = null; try { d = f.contentDocument; } catch (_) { d = null; }
      if (d && d.documentElement) walkDoc(d, (f.id || f.title || 'iframe'));
    }
  };
  walkDoc(document, 'top');
  const sheet = document.querySelector('dialog[open] .zpa-sheet') || document.querySelector('dialog[open] > div');
  if (sheet) {
    const cs = getComputedStyle(sheet);
    const cols = [cs.backgroundColor, ...((cs.backgroundImage || '').match(/rgba?\([^)]*\)/g) || [])].map(parse).filter(Boolean).filter((c) => c.a > 0);
    out.sheet = { bgs: cols, first: cs.backgroundColor, image: cs.backgroundImage.slice(0, 60) };
  }
  return out;
})()`;

// ---------------- judging (Node side) ----------------
const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const firstFamily = (f) => String(f).split(',')[0].trim().replace(/^["']|["']$/g, '');

function judge(res, label, expect = 'light') {
  const rows = [], fails = [];
  const dark = expect === 'dark';
  for (const d of res.docs) {
    const L = lum(d.pageBg);
    if (dark ? L >= AUDIT.darkBgMax : L < AUDIT.bgMin) fails.push(`${label} [${d.frame}] (iii) page background ${hex(d.pageBg)} luminance ${L.toFixed(3)} ${dark ? '>= ' + AUDIT.darkBgMax + ' (expected dark)' : '< ' + AUDIT.bgMin + ' (expected light)'}`);
  }
  if (res.sheet) {
    const L = Math.max(...res.sheet.bgs.map(lum));
    const ok = dark ? L < AUDIT.darkBgMax : L >= AUDIT.bgMin;
    if (!ok) fails.push(`${label} [dialog sheet] (iii) sheet background luminance ${L.toFixed(3)} is not ${dark ? '< ' + AUDIT.darkBgMax + ' (dark)' : '>= ' + AUDIT.bgMin + ' (light)'}; colours ${res.sheet.bgs.map(hex).join(' ')}`);
    rows.push({ frame: 'dialog', el: 'div.zpa-sheet', text: '(sheet background)', family: '-', color: '-', bg: res.sheet.bgs.map(hex).join(' '), cr: '-', px: '-', verdict: ok ? 'ok' : 'FAIL sheet not ' + expect });
  }
  const ink = {};
  for (const e of res.els) {
    const fam = firstFamily(e.family), mission = /^Zuniga Mission$/i.test(fam), times = /^Times New Roman$/i.test(fam);
    const titleOk = e.heading || e.titleAttr;
    const col = e.color ? { ...e.color, a: (e.color.a == null ? 1 : e.color.a) * (e.opacity >= 0 ? e.opacity : 1) } : { r: 0, g: 0, b: 0, a: 1 };
    const fg = col.a < 1 ? { ...col, r: col.r * col.a + e.bg.r * (1 - col.a), g: col.g * col.a + e.bg.g * (1 - col.a), b: col.b * col.a + e.bg.b * (1 - col.a), a: 1 } : col;
    const cr = ratio(fg, e.bg);
    const large = e.px >= AUDIT.largePx || (e.px >= AUDIT.largeBoldPx && e.weight >= 700);
    const need = large ? AUDIT.contrastLarge : AUDIT.contrastText;
    const why = [];
    if (mission && !titleOk) why.push('(i) Mission on a non-title');
    if (!times && !(mission && titleOk)) why.push('(ii) font ' + fam);
    if (cr < need) why.push(`(iii) contrast ${cr.toFixed(2)} < ${need}`);
    const k = e.frame + ' ' + hex(fg);
    ink[k] = (ink[k] || 0) + e.chars;
    const row = { frame: e.frame, el: e.tag + (e.cls ? '.' + e.cls : ''), text: e.text, family: fam + (titleOk ? ' [title]' : ''), color: hex(fg), bg: hex(e.bg), cr: cr.toFixed(2), px: e.px, verdict: why.length ? 'FAIL ' + why.join('; ') : 'ok' };
    rows.push(row);
    if (why.length) fails.push(`${label} [${e.frame}] ${row.el} "${e.text}": ${why.join('; ')}`);
  }
  for (const d of res.docs) {
    const mine = Object.entries(ink).filter(([k]) => k.startsWith(d.frame + ' ')).sort((a, b) => b[1] - a[1]);
    if (!mine.length) continue;
    const c = mine[0][0].split(' ')[1], n = parseInt(c.slice(1), 16), L = lum({ r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 });
    if (dark ? L <= AUDIT.darkInkMin : L > AUDIT.inkMax) fails.push(`${label} [${d.frame}] (iii) main ink ${c} luminance ${L.toFixed(3)} ${dark ? '<= ' + AUDIT.darkInkMin + ' (expected light ink on dark)' : '> ' + AUDIT.inkMax}`);
    d.mainInk = c; d.mainInkLum = L;
  }
  return { rows, fails };
}

function printTable(rows) {
  const cols = ['frame', 'el', 'text', 'family', 'color', 'bg', 'cr', 'px', 'verdict'];
  const w = cols.map((c) => Math.min(c === 'text' ? 30 : c === 'el' ? 26 : c === 'verdict' ? 60 : 34, Math.max(c.length, ...rows.map((r) => String(r[c]).length))));
  const line = (r) => cols.map((c, i) => String(r[c]).slice(0, w[i]).padEnd(w[i])).join(' | ');
  console.log(line(Object.fromEntries(cols.map((c) => [c, c]))));
  console.log(w.map((n) => '-'.repeat(n)).join('-+-'));
  for (const r of rows) console.log(line(r));
}

// ---------------- the JavaScript-disabled pass (t729u): judged through CDP DOM + CSS only, no page script runs ----------------
async function noJsPass(P, expect) {
  const rows = [], fails = [];
  const dark = expect === 'dark';
  const root = (await P.s('DOM.getDocument', { depth: -1 })).root;
  const one = async (sel) => (await P.s('DOM.querySelector', { nodeId: root.nodeId, selector: sel })).nodeId;
  const all = async (sel) => (await P.s('DOM.querySelectorAll', { nodeId: root.nodeId, selector: sel })).nodeIds;
  const styles = async (id) => Object.fromEntries((await P.s('CSS.getComputedStyleForNode', { nodeId: id })).computedStyle.map((p) => [p.name, p.value]));
  const rgbOf = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const check = (name, ok, detail = '') => { rows.push({ name, ok, detail }); if (!ok) fails.push(`${name}${detail ? ' (' + detail + ')' : ''}`); };
  await P.s('DOM.enable'); await P.s('CSS.enable');
  // the page background as painted with script off: html, else body (propagated to the canvas), else the browser's white canvas.
  // A transparent colour (alpha 0: an unset var() resolves to transparent) is NOT a background: it falls through to white.
  const opaque = (c) => (c && c.a > 0 ? c : null);
  const htmlId = await one('html'), bodyId = await one('body');
  const hb = opaque(htmlId ? rgbOf((await styles(htmlId))['background-color']) : null);
  const bb = opaque(bodyId ? rgbOf((await styles(bodyId))['background-color']) : null);
  const pageBg = hb || bb || { r: 255, g: 255, b: 255, a: 1 };
  if (dark) check('no-js: page background is dark (luminance < ' + AUDIT.darkBgMax + ')', lum(pageBg) < AUDIT.darkBgMax, hex(pageBg) + ' ' + lum(pageBg).toFixed(3) + (hb ? '' : ' (html transparent)'));
  else check('no-js: page background is light (luminance >= ' + AUDIT.bgMin + ')', lum(pageBg) >= AUDIT.bgMin, hex(pageBg) + ' ' + lum(pageBg).toFixed(3));
  // the copy ink (every paragraph / heading of #zp-copy); skipped when the page has no #zp-copy
  const copy = await all('#zp-copy p, #zp-copy h2');
  for (const id of copy) {
    const c = rgbOf((await styles(id))['color']);
    const ok = dark ? !!c && lum(c) > AUDIT.darkInkMin : !!c && lum(c) <= AUDIT.inkMax;
    check(`no-js: copy ink ${dark ? 'is light' : 'is dark'} (#zp-copy ${copy.indexOf(id) + 1})`, ok, c ? hex(c) + ' ' + lum(c).toFixed(3) : 'no colour');
  }
  // the Apply pill text (if the page has one)
  const apply = await one('.zp-apply');
  if (apply) {
    const c = rgbOf((await styles(apply))['color']);
    check(`no-js: Apply pill text ${dark ? 'is light' : 'is dark'}`, !!c && (dark ? lum(c) > AUDIT.darkInkMin : lum(c) <= AUDIT.inkMax), c ? hex(c) + ' ' + lum(c).toFixed(3) : 'no colour');
  }
  // the <noscript> pad: rendered with script off, with a real box and not hidden
  const pad = await one('.zp-fallback');
  if (pad) {
    const st = await styles(pad);
    let w = 0, h = 0;
    try { const bm = (await P.s('DOM.getBoxModel', { nodeId: pad })).model; w = bm.width; h = bm.height; } catch (_) { /* no box */ }
    check('no-js: the <noscript> pad (.zp-fallback) is visible (display, visibility, a real box)', st.display !== 'none' && st.visibility !== 'hidden' && w > 0 && h > 0, `display ${st.display}, visibility ${st.visibility}, box ${Math.round(w)}x${Math.round(h)}`);
    const title = await one('.zp-fallback .zp-title-main');
    check('no-js: the pad title (ZUNIGA) is in the no-JS markup', !!title);
  }
  return { rows, fails };
}

// ---------------- main ----------------
async function main() {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.log('usage error: ' + e.message); process.exit(2); }
  const srv = await serve(o.root, o.mockApply);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const B = await launch();
  const allFails = [];
  try {
    for (let ui = 0; ui < o.urls.length; ui++) {
      const url = o.urls[ui], last = ui === o.urls.length - 1;
      const P = await openPage(B);
      const loaded = new Promise((res) => { const iv = setInterval(() => { if (P.events.some((m) => m.method === 'Page.loadEventFired')) { clearInterval(iv); res(); } }, 50); });
      if (o.noJs) await P.s('Emulation.setScriptExecutionDisabled', { value: true });   // t729u: the page never runs its script
      await P.s('Page.navigate', { url: base + url });
      await Promise.race([loaded, sleep(60000)]);
      if (o.noJs) {
        await sleep(AUDIT.settleMs);
        const { rows, fails } = await noJsPass(P, o.expect);
        console.log(`\n=== ${url} --no-js --expect ${o.expect}: ${rows.length} checks (script execution OFF)`);
        for (const r of rows) console.log(`  ${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`);
        console.log(`  ${rows.length} checks, ${fails.length} FAIL`);
        allFails.push(...fails.map((f) => `${url} ${f}`));
        if (last && o.shot) {
          const shot = await P.s('Page.captureScreenshot', { format: 'png' });
          fs.mkdirSync(path.dirname(o.shot), { recursive: true });
          fs.writeFileSync(o.shot, Buffer.from(shot.data, 'base64'));
          console.log('  screenshot ' + o.shot);
        }
        continue;
      }
      await evaluate(P, 'document.fonts ? document.fonts.ready.then(() => 1) : 1');
      await sleep(AUDIT.settleMs);
      if (o.ready && !(await waitFor(P, '!!document.documentElement.dataset.zpReady', AUDIT.readyMs))) allFails.push(`${url}: html[data-zp-ready] never set`);
      if (o.done && !(await waitFor(P, '!!document.documentElement.dataset.zpDone', AUDIT.doneMs))) allFails.push(`${url}: html[data-zp-done] never set`);
      if (o.action === 'open-apply' || o.action === 'submit-apply') {
        await evaluate(P, "(() => { const b = document.querySelector('.zp-apply'); if (b) b.click(); return !!b; })()");
        if (!(await waitFor(P, "!!document.querySelector('dialog[open]')", AUDIT.dialogMs))) allFails.push(`${url}: open-apply: no open <dialog> after clicking .zp-apply`);
        if (o.typo) {
          await evaluate(P, `(() => { const i = document.querySelector('dialog[open] input[type=email]'); if (!i) return false; i.focus(); i.value = ${JSON.stringify(o.typo)}; i.dispatchEvent(new Event('input', { bubbles: true })); i.blur(); return true; })()`);
        }
        for (const f of o.fill) {
          const k = f.indexOf('=');
          await evaluate(P, `(() => { const i = document.querySelector('dialog[open] [name="' + ${JSON.stringify(f.slice(0, k))} + '"]'); if (!i) return false; i.focus(); i.value = ${JSON.stringify(f.slice(k + 1))}; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
        }
        if (o.action === 'submit-apply') {
          await evaluate(P, `(() => { const d = document.querySelector('dialog[open]'); const set = (n, v) => { const i = d.querySelector('[name="' + n + '"]'); i.focus(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.blur(); }; set('phone', '(415) 555-0137'); set('email', 'alex@gmail.com'); set('name', 'Alex'); set('paragraph', 'I want to see if this is useful to me, for a few days.'); d.querySelector('button[type=submit]').click(); return true; })()`);
          if (!(await waitFor(P, "!!document.querySelector('dialog[open] .zpa-done:not([hidden])')", AUDIT.dialogMs))) allFails.push(`${url}: submit-apply: the success state never showed`);
        }
        await sleep(700);   // the sheet's entrance animation
        await evaluate(P, "(() => { const a = document.activeElement; if (a && a.blur) a.blur(); return 1; })()");
      }
      await evaluate(P, 'document.fonts ? document.fonts.ready.then(() => 1) : 1');
      const res = await evaluate(P, WALK);
      const errs = P.events.filter((m) => m.method === 'Runtime.exceptionThrown').map((m) => (m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
      const { rows, fails } = judge(res, url, o.expect);
      console.log(`\n=== ${url}${o.action ? ' (' + o.action + (o.typo ? ', typo ' + o.typo : '') + ')' : ''} --expect ${o.expect}: ${rows.length} text elements in ${res.docs.length} document(s)`);
      for (const d of res.docs) console.log(`  [${d.frame}] page background ${hex(d.pageBg)} (luminance ${lum(d.pageBg).toFixed(3)}), main ink ${d.mainInk || '-'} (luminance ${d.mainInkLum != null ? d.mainInkLum.toFixed(3) : '-'})`);
      if (!o.quiet) printTable(rows);
      if (errs.length) console.log('  page errors: ' + errs.map((e) => String(e).split('\n')[0]).join(' | '));
      const missionCount = rows.filter((r) => /^Zuniga Mission/.test(r.family)).length, timesCount = rows.filter((r) => /^Times New Roman/.test(r.family)).length;
      console.log(`  ${rows.length} text elements: ${timesCount} Times, ${missionCount} Mission, ${rows.length - timesCount - missionCount} other; ${fails.length} FAIL`);
      allFails.push(...fails);
      if (last && o.shot) {
        const shot = await P.s('Page.captureScreenshot', { format: 'png' });
        fs.mkdirSync(path.dirname(o.shot), { recursive: true });
        fs.writeFileSync(o.shot, Buffer.from(shot.data, 'base64'));
        console.log('  screenshot ' + o.shot);
      }
      if (last && o.fullShot) {
        const m = await P.s('Page.getLayoutMetrics');
        const cs = m.cssContentSize || m.contentSize;
        const shot = await P.s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.ceil(cs.height), scale: 1 } });
        fs.mkdirSync(path.dirname(o.fullShot), { recursive: true });
        fs.writeFileSync(o.fullShot, Buffer.from(shot.data, 'base64'));
        console.log('  full-page screenshot ' + o.fullShot + ` (${Math.ceil(cs.width)}x${Math.ceil(cs.height)} CSS px)`);
      }
    }
  } catch (e) {
    allFails.push('audit error: ' + (e && e.message ? e.message : e));
  } finally {
    B.close();
    srv.close();
  }
  if (allFails.length) { console.log('\nFAIL rows:\n  ' + allFails.join('\n  ')); console.log(`\nFAIL zp-theme-audit (${allFails.length})`); process.exit(1); }
  console.log('\nPASS zp-theme-audit');
  process.exit(0);
}

main();
