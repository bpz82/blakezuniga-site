// t845u-slow-phone-first-content (Blake ask t845u, 3:43 PM ET Dec 5 2026: a customer on a slower
// Android loaded https://blakezuniga.com and "it literally wouldn't pop up").
// Protects the first-visible-content contract on a slow phone:
//   (a) If the ZUNIGA word has not started 8 s after page start (__zgWordPending, no reveal phase),
//       the tile row becomes visible (.zg-on) and body gets zg-tiles-early, but NOT zg-reveal-done
//       (amp prefetch / walk-help / photo-TV / pixel-ratio must not start early).
//   (b) chrome.css hides #zg-explore only when the body has neither zg-reveal-done nor zg-tiles-early;
//       with zg-tiles-early, Explore is visible. body.zg-intro still hides it.
//   (c) If the word has already started ('in') before 8 s, the tiles stay hidden until 'down'.
//   (d) Hand-off: after the early tiles show, the real intro ('in') hides them again and the approved reveal runs ('down' shows them).
//   (e) While the early tiles stand in, chrome.css keeps them cheap to composite (no backdrop-filter, will-change, animation) so the guitar boot is not starved.
// Runs the real harness.js boot() under a fake DOM and fake timers (advances 8 s instantly).
// Node, no browser. Runtime < 2 s. Exits nonzero on fail.
// Fail-before (live main 0cafa16): checks/logs/t845u-slow-phone-first-content-before.log (exit 1)
// Pass-after  (tip with this check): checks/logs/t845u-slow-phone-first-content-after.log (exit 0)
// Browser evidence (throttled Android Chrome UA, Slow 4G, CPU 6x, SwiftShader), not this file:
//   live blakezuniga.com: /workspace/website/slow-android-t845u/proof-live.log (nothing visible in 45 s)
//   preview f50e3bd6:     /workspace/website/slow-android-t845u/proof-preview2.log (PASS 12.6 s, tiles+Explore, 0 amp requests)
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const thisDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.CHECK_ROOT || path.join(thisDir, '..'));
let fail = false;
const report = (ok, msg) => { if (!ok) fail = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };

// --- fake timers -----------------------------------------------------------
function makeTimers() {
  let now = 0, nextId = 1;
  const q = []; // {id, t, fn, every}
  const api = {
    now: () => now,
    setTimeout(fn, ms) { const id = nextId++; q.push({ id, t: now + Math.max(0, +ms || 0), fn, every: 0 }); return id; },
    setInterval(fn, ms) { const id = nextId++; q.push({ id, t: now + Math.max(0, +ms || 0), fn, every: Math.max(1, +ms || 1) }); return id; },
    clearTimeout(id) { const i = q.findIndex((x) => x.id === id); if (i >= 0) q.splice(i, 1); },
    clearInterval(id) { api.clearTimeout(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        q.sort((a, b) => a.t - b.t);
        const n = q.find((x) => x.t <= end);
        if (!n) { now = end; return; }
        now = n.t;
        if (n.every) n.t = now + n.every; else q.splice(q.indexOf(n), 1);
        n.fn();
      }
    },
  };
  return api;
}

// --- compact DOM -----------------------------------------------------------
function makeDom() {
  const listeners = new Map();
  const fire = (t, ev) => { for (const fn of (listeners.get(t) || [])) try { fn(ev); } catch (_) {} };
  class Tokens {
    constructor(el) { this.el = el; this._s = new Set(); }
    _sync() { this.el._className = [...this._s].join(' '); }
    add(...xs) { xs.forEach((x) => x && this._s.add(x)); this._sync(); }
    remove(...xs) { xs.forEach((x) => this._s.delete(x)); this._sync(); }
    contains(x) { return this._s.has(x); }
    toggle(x, on) { if (on === false || (on === undefined && this._s.has(x))) this.remove(x); else this.add(x); }
    get value() { return this.el._className; }
    toString() { return this.el._className; }
  }
  class Style {
    constructor() { this._m = {}; }
    setProperty(k, v) { this._m[k] = String(v); this[k] = String(v); }
    getPropertyValue(k) { return this._m[k] || ''; }
  }
  class El {
    constructor(tag, owner) {
      this.tagName = String(tag).toUpperCase();
      this.ownerDocument = owner;
      this.children = [];
      this.parentNode = null;
      this.attributes = {};
      this.style = new Style();
      this.classList = new Tokens(this);
      this._className = '';
      this.id = '';
      this.textContent = '';
      this.innerHTML = '';
      this.hidden = false;
      this.scrollWidth = 0;
      this.clientWidth = 100;
      this.dataset = new Proxy({}, {
        get: (t, k) => t[k] || '',
        set: (t, k, v) => { t[k] = String(v); this.attributes['data-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())] = String(v); return true; },
      });
      this._ls = new Map();
    }
    get className() { return this._className; }
    set className(v) { this._className = String(v); this.classList._s = new Set(String(v).split(/\s+/).filter(Boolean)); }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k === 'id') this.id = String(v);
      if (k === 'class') this.className = String(v);
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return this.attributes[k] ?? null; }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    append(...xs) { for (const x of xs) { if (typeof x === 'string') { const t = new El('#text', this.ownerDocument); t.textContent = x; this.appendChild(t); } else this.appendChild(x); } }
    removeAttribute(k) { delete this.attributes[k]; if (k === 'id') { this.id = ''; } if (k.startsWith('data-')) { const dk = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()); delete this.dataset[dk]; } }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => { for (const c of n.children) { if (match(c, sel)) out.push(c); walk(c); } };
      const match = (n, s) => {
        if (s.startsWith('.')) return n.classList.contains(s.slice(1));
        if (s.startsWith('#')) return n.id === s.slice(1);
        return n.tagName === s.toUpperCase();
      };
      walk(this);
      return out;
    }
    addEventListener(t, fn) { const a = this._ls.get(t) || []; a.push(fn); this._ls.set(t, a); }
    removeEventListener(t, fn) { const a = this._ls.get(t) || []; this._ls.set(t, a.filter((f) => f !== fn)); }
    dispatchEvent(ev) { for (const fn of (this._ls.get(ev.type) || [])) try { fn(ev); } catch (_) {} return true; }
    getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }; }
  }
  const doc = { readyState: 'complete', hidden: false, fonts: { ready: Promise.resolve() } };
  const byId = new Map();
  const body = new El('body', doc);
  const html = new El('html', doc);
  html.appendChild(body);
  doc.body = body;
  doc.documentElement = html;
  doc.createElement = (tag) => new El(tag, doc);
  doc.getElementById = (id) => byId.get(id) || null;
  doc.querySelector = (s) => doc.documentElement.querySelector(s);
  doc.addEventListener = (t, fn) => { const a = listeners.get(t) || []; a.push(fn); listeners.set(t, a); };
  doc.removeEventListener = (t, fn) => { listeners.set(t, (listeners.get(t) || []).filter((f) => f !== fn)); };
  doc.dispatchEvent = (ev) => { fire(ev.type, ev); return true; };
  const register = (el) => { if (el.id) byId.set(el.id, el); };
  const origSet = El.prototype.setAttribute;
  El.prototype.setAttribute = function (k, v) { origSet.call(this, k, v); if (k === 'id') byId.set(this.id, this); };
  return { doc, body, byId, register, El };
}

function installGlobals(timers, dom) {
  const { doc } = dom;
  const windowObj = {
    innerWidth: 412,
    innerHeight: 915,
    devicePixelRatio: 2,
    performance: { now: () => timers.now() },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {}, removeEventListener() {}, removeListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    location: { search: '', href: 'https://blakezuniga.com/' },
    __zgWordPending: true,
    __homeLayout: null,
  };
  const g = globalThis;
  g.window = windowObj;
  g.document = doc;
  g.performance = windowObj.performance;
  g.setTimeout = timers.setTimeout;
  g.setInterval = timers.setInterval;
  g.clearTimeout = timers.clearTimeout;
  g.clearInterval = timers.clearInterval;
  const RealDate = Date;
  g.Date = class extends RealDate {
    static now() { return 1_700_000_000_000 + timers.now(); }
  };
  g.Date.parse = RealDate.parse;
  g.Date.UTC = RealDate.UTC;
  g.getComputedStyle = () => ({ paddingLeft: '0', paddingBottom: '0', fontSize: '14px', letterSpacing: '0px', visibility: 'visible', opacity: '1', display: 'block' });
  g.URLSearchParams = URLSearchParams;
  g.console = console;
  g.self = windowObj;
  g.location = windowObj.location;
  return windowObj;
}

function buildPage(dom) {
  const load = dom.doc.createElement('div');
  load.id = 'load';
  load.className = 'done';
  load.setAttribute('id', 'load');
  load.classList.add('done');
  const zg = dom.doc.createElement('div');
  zg.id = 'zg-root';
  zg.setAttribute('id', 'zg-root');
  const explore = dom.doc.createElement('button');
  explore.id = 'zg-explore';
  explore.setAttribute('id', 'zg-explore');
  dom.body.appendChild(load);
  dom.body.appendChild(zg);
  dom.body.appendChild(explore);
  dom.byId.set('load', load);
  dom.byId.set('zg-root', zg);
  dom.byId.set('zg-explore', explore);
  return { load, zg, explore };
}

async function bootHarness() {
  const href = pathToFileURL(path.join(root, 'harness.js')).href + '?t=' + Math.random();
  await import(href);
}

const has = (cls, name) => cls.split(/\s+/).includes(name);
// Does a selector's leading "body[...]...:not(...)" part match a body with these classes (and data-* attrs)?
function bodyMatches(s0, cls, attrs = {}) {
  const i = s0.search(/\bbody\b/);
  if (i < 0) return false;
  const s = s0.slice(i).trim();
  if (!s.startsWith('body')) return false;
  const rest = s.slice(4);
  for (const am of rest.matchAll(/\[([^\]]+)\]/g)) {
    const raw = am[1];
    if (raw === 'hidden' || raw.startsWith('hidden')) return false;
    const eq = raw.indexOf('=');
    const k = (eq < 0 ? raw : raw.slice(0, eq)).trim();
    const v = eq < 0 ? '' : raw.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (String(attrs[k] || '') !== v) return false;
  }
  const parts = rest.match(/(\.[a-z0-9_-]+|:not\([^)]+\))/gi) || [];
  for (const p of parts) {
    if (p.startsWith('.')) { if (!has(cls, p.slice(1))) return false; }
    else if (p.startsWith(':not(')) {
      const inner = p.slice(5, -1);
      if (inner.startsWith('.') && has(cls, inner.slice(1))) return false;
    }
  }
  return true;
}
// Selectors (comments stripped, groups split) of every chrome.css rule whose declarations match declRe.
function cssRules(declRe) {
  const css = fs.readFileSync(path.join(root, 'chrome.css'), 'utf8').replace(/\/\*[^*]*\*+(?:[^/*][^*]*\*+)*/g, ' ');
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^}]+)\}/g)) {
    if (!declRe.test(m[2])) continue;
    for (const sel of m[1].split(',')) out.push(sel.trim());
  }
  return out;
}
function exploreHiddenByCss(bodyClasses) {
  return cssRules(/visibility\s*:\s*hidden/)
    .filter((sel) => /#zg-explore\b/.test(sel) && !/\[hidden\]/.test(sel))
    .some((sel) => bodyMatches(sel.replace(/\s+#zg-explore[\s\S]*$/, ''), bodyClasses));
}
// True if a chrome.css rule makes `target` (e.g. ".zg-tile", ".zg-icon") get a declaration matching declRe on a body with these classes.
function cssAppliesTo(target, bodyClasses, declRe) {
  return cssRules(declRe).some((sel) => {
    const m = sel.match(/^([\s\S]*?)\s+(\.[a-z-]+(?:::after)?)$/);
    return m && m[2] === target && bodyMatches(m[1], bodyClasses);
  });
}

// (a) slow phone: word still pending at 8 s
{
  const timers = makeTimers();
  const dom = makeDom();
  const win = installGlobals(timers, dom);
  win.__zgWordPending = true;
  buildPage(dom);
  await bootHarness();
  timers.advance(8000);
  const ring = dom.doc.querySelector('.zg-ring') || [...(dom.doc.getElementById('zg-root')?.children || [])].find((c) => c.classList.contains('zg-ring'));
  const tilesOn = !!(ring && ring.classList.contains('zg-on'));
  const early = dom.body.classList.contains('zg-tiles-early');
  const done = dom.body.classList.contains('zg-reveal-done');
  const reveal = dom.body.dataset.reveal || '';
  report(!!ring, `harness built a .zg-ring under #zg-root (got ${ring ? 'yes' : 'no'})`);
  report(tilesOn, `after 8 s with word still pending, tile row is visible (.zg-on) (got ${tilesOn})`);
  report(early && !done && reveal === '', `body has zg-tiles-early, not zg-reveal-done, and no data-reveal (early=${early} done=${done} reveal='${reveal}')`);
  const hidden = exploreHiddenByCss(dom.body.className);
  report(!hidden, `chrome.css does not hide #zg-explore when body has class "${dom.body.className}" (hidden=${hidden})`);
}

// (b) Explore CSS contract on representative class lists (no harness)
{
  report(exploreHiddenByCss('touch'), 'Explore hidden on a plain body (neither reveal-done nor tiles-early)');
  report(!exploreHiddenByCss('touch zg-tiles-early'), 'Explore visible with zg-tiles-early alone');
  report(!exploreHiddenByCss('touch zg-reveal-done'), 'Explore visible with zg-reveal-done alone');
  report(exploreHiddenByCss('touch zg-tiles-early zg-intro'), 'Explore hidden during zg-intro even with zg-tiles-early');
}

// (c) word already started ('in') before 8 s: tiles stay hidden
{
  const timers = makeTimers();
  const dom = makeDom();
  const win = installGlobals(timers, dom);
  win.__zgWordPending = true;
  buildPage(dom);
  await bootHarness();
  timers.advance(1000);
  dom.doc.dispatchEvent({ type: 'zg:reveal', detail: { phase: 'in' } });
  timers.advance(8000);
  const ring = [...(dom.doc.getElementById('zg-root')?.children || [])].find((c) => c.classList.contains('zg-ring'));
  const tilesOn = !!(ring && ring.classList.contains('zg-on'));
  const early = dom.body.classList.contains('zg-tiles-early');
  report(!tilesOn && !early, `word started at 1 s: tiles still hidden at 9 s (tilesOn=${tilesOn} early=${early})`);
  // then 'down' should show them the normal way
  dom.doc.dispatchEvent({ type: 'zg:reveal', detail: { phase: 'down' } });
  const tilesAfter = !!(ring && ring.classList.contains('zg-on'));
  report(tilesAfter, `word 'down' shows the tile row the normal way (got ${tilesAfter})`);
}

// (d) hand-off: tiles show early, then the real intro starts -> the approved intro runs unchanged (tiles step aside, come up at 'down')
{
  const timers = makeTimers();
  const dom = makeDom();
  const win = installGlobals(timers, dom);
  win.__zgWordPending = true;
  buildPage(dom);
  await bootHarness();
  timers.advance(8000);
  const ring = [...(dom.doc.getElementById('zg-root')?.children || [])].find((c) => c.classList.contains('zg-ring'));
  report(!!ring && ring.classList.contains('zg-on') && dom.body.classList.contains('zg-tiles-early'), 'early tiles are up before the intro starts');
  dom.doc.dispatchEvent({ type: 'zg:reveal', detail: { phase: 'in' } });
  report(!!ring && !ring.classList.contains('zg-on') && !dom.body.classList.contains('zg-tiles-early'), `real intro starts ('in'): early tiles step aside (ring.zg-on=${ring && ring.classList.contains('zg-on')}, zg-tiles-early=${dom.body.classList.contains('zg-tiles-early')})`);
  report(exploreHiddenByCss(dom.body.className + ' zg-intro'), "Explore stays hidden during the intro (as approved)");
  timers.advance(3000);
  report(!!ring && !ring.classList.contains('zg-on'), "tiles stay hidden through 'hold' (as approved)");
  dom.doc.dispatchEvent({ type: 'zg:reveal', detail: { phase: 'down' } });
  report(!!ring && ring.classList.contains('zg-on'), "tiles come up at 'down', the approved way");
  dom.doc.dispatchEvent({ type: 'zg:reveal', detail: { phase: 'done' } });
  report(!!ring && ring.classList.contains('zg-on'), "tiles stay up at 'done'");
  report(!dom.body.classList.contains('zg-tiles-early'), 'zg-tiles-early is gone after the hand-off');
}

// (e) the stand-in tiles are cheap to composite while the guitar boots (no backdrop blur, no will-change, no glimmer/shake), and the normal tiles are unchanged
{
  const early = 'touch zg-tiles-early', normal = 'touch zg-reveal-done';
  report(cssAppliesTo('.zg-tile', early, /backdrop-filter\s*:\s*none/), 'early tiles: no backdrop-filter');
  report(cssAppliesTo('.zg-tile', early, /will-change\s*:\s*auto/), 'early tiles: no will-change');
  for (const t of ['.zg-tile::after', '.zg-icon', '.zg-label']) report(cssAppliesTo(t, early, /animation\s*:\s*none/), `early tiles: no animation on ${t}`);
  report(!cssAppliesTo('.zg-tile', normal, /backdrop-filter\s*:\s*none/) && !cssAppliesTo('.zg-icon', normal, /animation\s*:\s*none/), 'normal (post-intro) tiles keep their blur and shake/glimmer');
  report(!cssAppliesTo('.zg-tile', 'touch zg-tiles-early zg-reveal-done', /backdrop-filter\s*:\s*none/), 'lite look ends at zg-reveal-done');
}

console.log(fail ? 'FAIL t845u-slow-phone-first-content' : 'ok   t845u-slow-phone-first-content');
process.exit(fail ? 1 : 0);
