// t926u-zp-tile-flip (Blake OK by name pt926u + t925u, Dec 8 2026): two changes to the main site, checked by BEHAVIOUR, not text matching.
//  (A) the top-right Flip Guitar button (#flip) sits at the same top as Home (#zg-home) and ? (#zg-walk-help-btn): chrome.css gives
//      all three the one value, and the index.html <style> rule for #flip cannot win over it.
//  (B) a Zuniga Philosophy home tile: id 'zuniga-philosophy', registered by the real harness, an <a> to ZP_HOME.landingUrl in the SAME tab;
//      the Curl Tapes tile stays a new-tab link; an https href without sameTab:true stays new-tab; javascript: / http: / protocol-relative
//      / page-path hrefs are rejected; a retired id is still rejected.
// Part B runs the REAL widget-ids.js / widgets.js / harness.js / shared/zp-home.js in a minimal fake DOM (copied to a temp dir with a
// type:module package.json so Node loads them as ESM; nothing in the tree is touched). No browser. Runtime < 1 s.
// Optional root: argv[2] or $CHECK_ROOT, else the repo root. Exits nonzero on fail.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] || process.env.CHECK_ROOT || path.join(here, '..'));
let fails = 0;
const t = (name, ok, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
};
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');

/* ------------------------------------------------------------------ */
/* (A) Flip top                                                        */
/* ------------------------------------------------------------------ */
// Minimal CSS reader: strips comments, walks top-level rules and one level of @media/@supports; returns {sel, decls[], atRule}.
function parseRules(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const walk = (src, at) => {
    let i = 0;
    while (i < src.length) {
      const o = src.indexOf('{', i);
      if (o < 0) break;
      const head = src.slice(i, o).trim();
      let depth = 1, j = o + 1;
      while (j < src.length && depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
      const body = src.slice(o + 1, j - 1);
      if (head.startsWith('@')) { if (/^@(media|supports)/.test(head)) walk(body, head); }
      else out.push({ sels: head.split(',').map((s) => s.trim()), at, decls: parseDecls(body) });
      i = j;
    }
  };
  walk(css, '');
  return out;
}
function parseDecls(body) {
  const d = [];
  for (const part of body.split(';')) {
    const k = part.indexOf(':');
    if (k < 0) continue;
    let v = part.slice(k + 1).trim();
    const important = /!\s*important\s*$/i.test(v);
    v = v.replace(/!\s*important\s*$/i, '').trim();
    d.push({ prop: part.slice(0, k).trim().toLowerCase(), value: v.replace(/\s+/g, ' '), important });
  }
  return d;
}
// specificity (ids, classes/attrs/pseudo-classes, elements) of one simple selector chain (no :not/:is arguments handling beyond the argument itself)
function specificity(sel) {
  const s = sel.replace(/\[[^\]]*\]/g, ' [a] ').replace(/::?not\(([^)]*)\)/g, ' $1 ');
  const ids = (s.match(/#[\w-]+/g) || []).length;
  const cls = (s.match(/\.[\w-]+|\[a\]|:(?!:)[\w-]+(\([^)]*\))?/g) || []).length;
  const el = (s.replace(/#[\w-]+|\.[\w-]+|\[a\]|::?[\w-]+(\([^)]*\))?/g, ' ').match(/(^|[\s>+~])[a-zA-Z][\w-]*/g) || []).length;
  return [ids, cls, el];
}
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
// the declarations (prop 'top') that apply to element id `id` unconditionally (any @media / @supports rule is listed separately), winner by
// (important, inline-style order irrelevant here, specificity, source order). `sheets` is [{css, name}] in cascade order; selectors are matched
// by the exact last compound being '#id' with optional ancestor part ('body #id'); anything with a class/attr/pseudo state on the target is skipped
// (that is a state variant, e.g. body[data-mode] rules are visibility only).
function effectiveTop(sheets, id) {
  const cands = [];
  let order = 0;
  for (const sh of sheets) {
    for (const r of parseRules(sh.css)) {
      for (const sel of r.sels) {
        order++;
        const m = sel.match(/^(?:(?:body|html)\s+)?#([\w-]+)$/);
        if (!m || m[1] !== id) continue;
        for (const d of r.decls) if (d.prop === 'top') cands.push({ ...d, at: r.at, sheet: sh.name, spec: specificity(sel), order, sel });
      }
    }
  }
  const plain = cands.filter((c) => !c.at);
  plain.sort((a, b) => (a.important === b.important ? cmp(a.spec, b.spec) || a.order - b.order : a.important ? 1 : -1));
  return { win: plain[plain.length - 1] || null, all: cands };
}
const chromeCss = rd('chrome.css');
const indexHtml = rd('index.html');
const styleBlocks = [...indexHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
// cascade order: index.html <style> blocks come first in the document, chrome.css is linked later; for equal (important, specificity)
// the later sheet wins, so we list the blocks first. (If chrome.css is linked BEFORE the style block, this order would be wrong: asserted below.)
const sheets = [...styleBlocks.map((css, i) => ({ css, name: 'index.html <style> #' + (i + 1) })), { css: chromeCss, name: 'chrome.css' }];
const linkPos = indexHtml.search(/<link[^>]+href=["'][^"']*chrome\.css/);
const firstStyle = indexHtml.search(/<style[^>]*>[\s\S]*?#flip\s*\{/);
t('A0. chrome.css is linked after the index.html <style> block that styles #flip (so a tie in specificity goes to chrome.css)', linkPos > 0 && firstStyle >= 0 && linkPos > firstStyle, `link@${linkPos} style@${firstStyle}`);
const home = effectiveTop(sheets, 'zg-home').win;
const help = effectiveTop(sheets, 'zg-walk-help-btn').win;
const flip = effectiveTop(sheets, 'flip').win;
t('A1. #zg-home has an effective top', !!home, home ? `${home.sheet}: ${home.sel} { top: ${home.value} }` : '');
t('A2. #zg-walk-help-btn has an effective top', !!help, help ? `${help.sheet}: ${help.sel} { top: ${help.value} }` : '');
t('A3. #flip has an effective top', !!flip, flip ? `${flip.sheet}: ${flip.sel} { top: ${flip.value}${flip.important ? ' !important' : ''} }` : '');
t('A4. #flip effective top equals #zg-home and #zg-walk-help-btn effective top (same value)', !!(home && help && flip) && flip.value === home.value && flip.value === help.value,
  flip ? `flip ${flip.value} | home ${home && home.value} | help ${help && help.value}` : '');
// the index.html inline style attribute on #flip (if any) must not set top, or chrome.css must hold it with !important
const inlineAttr = (indexHtml.match(/<[^>]*\bid=["']flip["'][^>]*>/) || [''])[0].match(/\bstyle=["']([^"']*)["']/);
const inlineTop = inlineAttr ? parseDecls(inlineAttr[1]).find((d) => d.prop === 'top') : null;
t('A5. no inline style attribute on #flip can override chrome.css top (inline top absent, or chrome.css top is !important)', !inlineTop || (flip && flip.important && !inlineTop.important), inlineTop ? 'inline top: ' + inlineTop.value : 'no inline top');
// the index.html <style> #flip rule must lose: its top must not be the winner, and must not be !important
const flipIdx = effectiveTop([sheets[0], ...sheets.slice(1, -1)], 'flip');
const styleTop = flipIdx.win;
t('A6. the index.html <style> #flip top does not win (chrome.css winner is from chrome.css)', !!flip && flip.sheet === 'chrome.css' && !(styleTop && styleTop.important), flip ? flip.sheet : '');
// "one place": chrome.css declares the Flip top once, for the unconditional rule
const flipTopDecls = effectiveTop([{ css: chromeCss, name: 'chrome.css' }], 'flip').all;
t('A7. chrome.css declares the #flip top exactly once (no @media / second copy)', flipTopDecls.length === 1, `${flipTopDecls.length} declaration(s)`);

/* ------------------------------------------------------------------ */
/* (B) the tile, through the real harness                              */
/* ------------------------------------------------------------------ */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't926u-'));
try {
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
  fs.mkdirSync(path.join(tmp, 'shared'));
  for (const f of ['widget-ids.js', 'widgets.js', 'harness.js']) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
  for (const f of (fs.existsSync(path.join(root, 'shared')) ? fs.readdirSync(path.join(root, 'shared')) : [])) if (f.endsWith('.js')) fs.copyFileSync(path.join(root, 'shared', f), path.join(tmp, 'shared', f));
  // widgets.js may import other local modules in future; copy anything it imports relatively that is missing
  for (const m of fs.readFileSync(path.join(tmp, 'widgets.js'), 'utf8').matchAll(/\bfrom\s*['"](\.\/[^'"]+)['"]/g)) {
    const dst = path.join(tmp, m[1]);
    if (!fs.existsSync(dst) && fs.existsSync(path.join(root, m[1]))) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(root, m[1]), dst); }
  }

  // ---- minimal fake DOM (records what the harness builds) ----
  const calls = { open: [], assign: [] };
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.attrs = {}; this.listeners = {};
      this.style = { setProperty() {}, removeProperty() {} }; this.className = ''; this.textContent = '';
      this.classList = { add() {}, remove() {}, contains: () => false, toggle() {} };
      this.offsetWidth = 100; this.offsetHeight = 100; this.clientWidth = 1280; this.clientHeight = 800; this.scrollWidth = 1280; this.scrollLeft = 0; this.scrollTop = 0;
    }
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; }
    append(...cs) { for (const c of cs) if (typeof c !== 'string') this.appendChild(c); }
    prepend(...cs) { for (const c of cs) if (typeof c !== 'string') this.children.unshift(c); }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
    removeEventListener() {}
    getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }; }
    setPointerCapture() {} releasePointerCapture() {} focus() {} blur() {} scrollIntoView() {} insertBefore(c) { return this.appendChild(c); } contains() { return false; }
    querySelector() { return null; } querySelectorAll() { return []; } closest() { return null; } replaceChildren() { this.children = []; }
    dispatch(ev, e = {}) { for (const fn of this.listeners[ev] || []) fn({ stopPropagation() {}, preventDefault() {}, button: 0, detail: 1, pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 10, ...e }); }
  }
  const body = new El('body'); const zgRoot = new El('div');
  const docListeners = {};
  globalThis.document = {
    readyState: 'complete', hidden: false, body, activeElement: null, fonts: null,
    createElement: (tag) => new El(tag), createElementNS: (ns, tag) => new El(tag), createTextNode: (s) => ({ textContent: s }),
    getElementById: (id) => (id === 'zg-root' ? zgRoot : null), querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); }, removeEventListener() {},
  };
  globalThis.window = globalThis;
  Object.assign(globalThis, {
    innerWidth: 393, innerHeight: 852, devicePixelRatio: 3,
    addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    location: { search: '', assign: (u) => calls.assign.push(String(u)) }, open: (...a) => { calls.open.push(a); return null; },
    getComputedStyle: () => ({ getPropertyValue: () => '' }), requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    CustomEvent: class { constructor(n, o) { this.type = n; this.detail = o && o.detail; } }, Event: class { constructor(n) { this.type = n; } },
  });
  const warns = [];
  const origWarn = console.warn, origErr = console.error;
  console.warn = (...a) => warns.push(a.join(' ')); console.error = (...a) => warns.push(a.join(' '));

  const imp = (f) => import(pathToFileURL(path.join(tmp, f)).href);
  const ids = await imp('widget-ids.js');
  const { widgets } = await imp('widgets.js');
  const { ZP_HOME } = await imp('shared/zp-home.js');
  const harness = await imp('harness.js');   // boots: builds #zg-root > .zg-ring with a tile per registered widget

  const ring = zgRoot.children[0];
  const tiles = ring ? (function flat(n) { return [n, ...n.children.flatMap(flat)]; })(ring).filter((e) => e.dataset && e.dataset.id) : [];
  const tile = (id) => tiles.find((e) => e.dataset.id === id);

  t('B1. the harness registered a zuniga-philosophy tile (exactly one)', tiles.filter((e) => e.dataset.id === 'zuniga-philosophy').length === 1, 'tiles: ' + tiles.map((e) => e.dataset.id).join(', '));
  t('B2. widget-ids ACTIVE has zuniga-philosophy exactly once, not retired', ids.ACTIVE.filter((x) => x === 'zuniga-philosophy').length === 1 && !ids.RETIRED.includes('zuniga-philosophy'));
  t('B3. ZP_HOME.landingUrl is https://zp.blakezuniga.com/zuniga-philosophy/', ZP_HOME.landingUrl === 'https://zp.blakezuniga.com/zuniga-philosophy/', ZP_HOME.landingUrl);
  const zp = tile('zuniga-philosophy');
  t('B4. the ZP tile is an <a> whose href resolves to ZP_HOME.landingUrl', !!zp && zp.tagName === 'A' && zp.href === ZP_HOME.landingUrl, zp ? zp.tagName + ' ' + zp.href : 'missing');
  t('B5. the ZP tile is same-tab: no target, no rel', !!zp && !zp.target && zp.target !== '_blank' && !zp.rel);
  t('B6. title "Zuniga Philosophy", aria-label the same, icon svg path accepted by validIconSrc', !!zp && zp.attrs['aria-label'] === 'Zuniga Philosophy' &&
    zp.children.some((c) => c.children && c.children.some((i) => i.tagName === 'IMG' && i.src === 'zuniga-philosophy/icon.svg')) && fs.existsSync(path.join(root, 'zuniga-philosophy/icon.svg')));
  const curl = tile('collaborative-projects');
  t('B7. Curl Tapes tile stays new-tab: <a href=https://thecurltapes.com target=_blank rel="noopener noreferrer">', !!curl && curl.tagName === 'A' && curl.href === 'https://thecurltapes.com' && curl.target === '_blank' && curl.rel === 'noopener noreferrer');

  // tap behaviour: pointerdown + pointerup on the tile
  const tap = (el) => { el.dispatch('pointerdown', { clientX: 10, clientY: 10 }); el.dispatch('pointerup', { clientX: 10, clientY: 10 }); };
  calls.open.length = 0; calls.assign.length = 0;
  if (zp) tap(zp);
  t('B8. tapping the ZP tile navigates the same tab (location.assign(landingUrl)) and opens no window', calls.assign.length === 1 && calls.assign[0] === ZP_HOME.landingUrl && calls.open.length === 0, JSON.stringify({ assign: calls.assign, open: calls.open }));
  calls.open.length = 0; calls.assign.length = 0;
  if (curl) tap(curl);
  t('B9. tapping the Curl Tapes tile still uses window.open(url, _blank, noopener,noreferrer) and no same-tab navigation', calls.open.length === 1 && calls.open[0][0] === 'https://thecurltapes.com' && calls.open[0][1] === '_blank' && calls.open[0][2] === 'noopener,noreferrer' && calls.assign.length === 0, JSON.stringify({ assign: calls.assign, open: calls.open }));

  // register() with synthetic defs: each probe gets a fresh harness instance (query-string import) so the id 'selftest-broken' (ACTIVE, not registered without ?selftest=1) is free
  let p;
  const fresh = async () => { const h = await import(pathToFileURL(path.join(tmp, 'harness.js')).href + '?p=' + Math.random()); return h; };
  const probeFresh = async (extra, id = 'selftest-broken') => {
    const h = await fresh();
    const ringN = zgRoot.children[zgRoot.children.length - 1];
    const ok = h.register({ id, title: 'Probe', mount() {}, ...extra });
    const els = (function flat(n) { return [n, ...n.children.flatMap(flat)]; })(ringN).filter((e) => e.dataset && e.dataset.id === id);
    return { ok, el: els[els.length - 1] || null };
  };
  p = await probeFresh({ href: 'https://example.com/x' });
  t('B10. an https href WITHOUT sameTab:true is still new-tab (target=_blank, rel noopener noreferrer)', p.ok && !!p.el && p.el.tagName === 'A' && p.el.target === '_blank' && p.el.rel === 'noopener noreferrer');
  p = await probeFresh({ href: 'https://example.com/x', sameTab: 'true' });
  t('B11. sameTab must be the boolean true (the string "true" stays new-tab)', p.ok && !!p.el && p.el.target === '_blank');
  p = await probeFresh({ href: 'https://example.com/x', sameTab: true });
  t('B12. an https href WITH sameTab:true is same-tab (no target)', p.ok && !!p.el && p.el.tagName === 'A' && !p.el.target);
  for (const [label, href] of [['javascript:', 'javascript:alert(1)'], ['http:', 'http://zp.blakezuniga.com/zuniga-philosophy/'], ['protocol-relative', '//zp.blakezuniga.com/zuniga-philosophy/'],
    ['relative page path', 'zuniga-philosophy/'], ['data:', 'data:text/html,x'], ['https with credentials', 'https://u:p@zp.blakezuniga.com/']]) {
    for (const sameTab of [false, true]) {
      p = await probeFresh({ href, sameTab });
      t(`B13. ${label} href is rejected${sameTab ? ' even with sameTab:true' : ''}`, p.ok === false && !p.el);
    }
  }
  p = await probeFresh({}, 'about');
  t('B14. a retired id ("about") is still rejected', p.ok === false && !p.el);
  p = await probeFresh({}, 'not-in-the-list');
  t('B15. an id that is not in ACTIVE is still rejected', p.ok === false && !p.el);
  t('B16. exactly one ZP widget in widgets.js, and its def is { same-tab https landingUrl }', widgets.filter((w) => w.id === 'zuniga-philosophy').length === 1 &&
    widgets.find((w) => w.id === 'zuniga-philosophy').href === ZP_HOME.landingUrl && widgets.find((w) => w.id === 'zuniga-philosophy').sameTab === true);
  t('B17. the zp origin string is typed in exactly one source file (shared/zp-origin.js) among the page modules', (() => {
    const hits = ['widgets.js', 'harness.js', 'widget-ids.js', 'shared/zp-home.js', 'shared/zp-origin.js'].filter((f) => /zp\.blakezuniga\.com/.test(fs.readFileSync(path.join(tmp, f), 'utf8')));
    return hits.length === 1 && hits[0] === 'shared/zp-origin.js';
  })());
  console.warn = origWarn; console.error = origErr;
  t('B18. the only console output during the run was the expected rejections', warns.every((w) => /register rejected: (href must be an https URL|id )/.test(w)), warns.filter((w) => !/register rejected/.test(w)).slice(0, 3).join(' | '));
} catch (e) {
  t('B0. the real widget-ids.js / widgets.js / harness.js load and boot in the fake DOM', false, String(e && e.message || e).split('\n')[0]);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(fails ? 'FAIL t926u-zp-tile-flip' : 'PASS t926u-zp-tile-flip');
process.exit(fails ? 1 : 0);
