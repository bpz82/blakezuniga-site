/**
 * Apps harness (home-v2: what were called widgets are now "apps"; ids in widget-ids.js are app ids, permanent):
 * app tiles laid out in ONE straight row over the 3D scene. Each app is an individual module and its own failure domain.
 * amp11 (Blake t206u) 11a: the ring / ellipse carousel (orbit, depth scaling, intro loops, 6 s step, swipe
 * inertia) is gone. The tiles sit in a clean horizontal row, centered at the bottom of the home view just above Explore; the only motion
 * is a gentle linear slide-in (CSS, on the row) and, when more tiles exist than fit across, a linear drag-scroll
 * along the row. Each tile has a CSS-only periodic glimmer (harness.css .zg-tile::after, animation zg-glimmer).
 *
 * MODULE CONTRACT
 * ---------------
 * register({ id, title, icon, iconSrc, mount(el, api), unmount() }) -> boolean
 *
 *   id       string, /^[a-z][a-z0-9-]{1,31}$/, must be listed in widget-ids.js ACTIVE
 *            (retired ids and duplicates are rejected). Ids are permanent.
 *   title    string, 1..32 chars, shown as the tile label and the panel title.
 *   icon     optional string of 1..3 characters (glyph/emoji), shown as text.
 *   iconSrc  optional same-origin relative path to an image (e.g. assets/logo.png).
 *            Only a relative path with a png/webp/jpg/jpeg/gif/svg extension is
 *            accepted (no scheme, no //, no .., no backslash). If the image fails
 *            to load, the tile falls back to the text icon.
 *   mount    required function(el, api). `el` is the widget's own container element
 *            (inside a shadow root). `api` is { close() } and nothing else.
 *            May return a Promise; a throw or a rejection shows only this widget's
 *            error message and never affects the scene, the row or other widgets.
 *   unmount  optional function(), called when the panel closes.
 *
 * register() returns true if the widget was accepted. Otherwise it logs a
 * console.warn, adds nothing and returns false.
 * Nothing is placed on window; register is exported for future modules.
 *
 * MODE
 * ----
 * The row is the HOME layer. It follows the scene's mode (body.dataset.mode and the
 * document-level 'zg:mode' event, detail 'show' | 'walk' | 'amp'): hidden while
 * walking or on the amp, visible in 'show'. If the scene does not announce a mode,
 * the row is always shown. amp11: mode changes are read once per task (microtask), so the
 * transient 'show' that Explore Amp announces for an instant (walk -> show -> amp, same task)
 * never un-hides the row.
 *
 * data-state: idle (at rest) | intro (slide-in) | dragging | paused (panel open or tab hidden) |
 * reduced | hidden (walk / amp mode).
 * The .zg-ring container class (the row's container, name kept) carries zg-on (shown), zg-away (walking), zg-ret.
 */
import { ACTIVE, RETIRED } from './widget-ids.js';
import { widgets, brokenWidget } from './widgets.js';
import { setReveal } from './shared/signals.js';
import { GAP, rowLayout, activeDot, pagePositions, dotsPlacement } from './apps-row.js';   // t560u pass 3: pure row maths (no shrink, peek, dots)
import { widthOnlyPhone } from './shared/device.js';   // t640u predicates step: the H9 width-only phone rule (vw < 600), one owner

const ID_RE = /^[a-z][a-z0-9-]{1,31}$/;
const MAX_TITLE = 32;
const LOAD_POLL_MS = 250;
const LOAD_MAX_MS = 60000;
const TAP_PX = 10; // movement below this is a tap, not a swipe
const INTRO_MS = 900; // slide-in window reported as data-state="intro"
const REVEAL_FALLBACK_MS = 8000;
const REVEAL_PENDING_MAX_MS = 180000; // intro-polish: cap on waiting for a live word (phase 'wait') before assuming it hung

const entries = new Map(); // id -> entry
const order = []; // entries that have a tile, in registration order
const hovered = new Set(); // tiles hovered by a mouse

let root = null;
let ring = null; // the row container (class kept: zg-ring)
let reduced = false;
let walking = false; // scene is in walk / amp mode: row hidden
let current = null; // open panel session
let seq = 0;
let drag = null; // active scroll drag: { id, x, scroll, moved }
let revealPhase = ''; // in | hold | down | done, from zg:reveal
let ringShown = false;
let introTimer = 0;
let introOn = false;
let modeQueued = false;

// cached geometry (updated on layout only)
let vw = 1280;
let vh = 800;
let size = 129;
let lastSc = 1;
let sizeH = 129; // tile height (phone: slimmer than the width)
let rowX = 24; // left edge of the first tile
let rowY = 647; // top of the row
let dotPos = []; // t560u pass 5: reachable snap positions, one dot each
let maxScroll = 0; // t560u pass 3: track.scrollWidth - clientWidth (native scroll); > 0 only when the tiles overflow
let trackWrap = null; // non-scrolling wrapper carrying the edge-fade mask (a mask on the scroller itself blanked the row mid-scroll)
let track = null; // native horizontal scroller (overflow-x:auto + scroll-snap) holding the tiles
let dotsEl = null; // indicator dots under the row (only when overflowing)
let lay = null; // last rowLayout() result
let end = null; // 1 px marker at the end of the track content (gives the scroll width incl. the right pad)
let trackUp = 8; // px from the track top to the tile top


function reject(msg) {
  console.warn('[zg] register rejected: ' + msg);
  return null;
}

function snapshot(def) {
  if (!def || typeof def !== 'object') return reject('definition must be an object');
  const { id, title, icon, mount, unmount } = def;
  if (typeof id !== 'string' || !ID_RE.test(id)) return reject('bad id');
  if (RETIRED.includes(id)) return reject('id "' + id + '" is retired');
  if (!ACTIVE.includes(id)) return reject('id "' + id + '" is not in the permanent id list');
  if (entries.has(id)) return reject('duplicate id "' + id + '"');
  if (typeof title !== 'string' || !title.trim()) return reject('missing title for "' + id + '"');
  if (title.length > MAX_TITLE) return reject('title too long for "' + id + '"');
  if (icon !== undefined && icon !== null) {
    if (typeof icon !== 'string') return reject('icon must be a string for "' + id + '"');
    const n = Array.from(icon).length;
    if (n < 1 || n > 3) return reject('icon must be 1-3 characters for "' + id + '"');
  }
  let iconSrc = '';
  if (def.iconSrc !== undefined && def.iconSrc !== null && def.iconSrc !== '') {
    if (!validIconSrc(def.iconSrc)) {
      return reject('iconSrc must be a same-origin relative path for "' + id + '"');
    }
    iconSrc = def.iconSrc;
  }
  if (typeof mount !== 'function') return reject('mount must be a function for "' + id + '"');
  if (unmount !== undefined && unmount !== null && typeof unmount !== 'function') {
    return reject('unmount must be a function for "' + id + '"');
  }
  let href = '';
  let sameTab = false;
  if (def.href !== undefined && def.href !== null && def.href !== '') {
    if (!validHref(def.href)) return reject('href must be an https URL or a same-origin page path for "' + id + '"');
    href = def.href;
    sameTab = validPageHref(href) || (def.sameTab === true && validHttpsHref(href));   // pt832u: an https href is same-tab only when the def says sameTab: true
  }
  // amp12 (Blake t208u): optional panel:'wide' (large panel, used by Photos); anything else = the normal panel
  // intro-polish: optional href (https) makes the tile a new-tab link and skips the in-page panel
  // t560u: a same-origin relative page path (e.g. 'zuniga-philosophy/') opens in the SAME tab instead
  return { id, title, icon: icon || '', iconSrc, href, sameTab, mount, unmount: unmount || null, wide: def.panel === 'wide', full: def.panel === 'full' };
}

const ICON_SRC_RE = /^(\.\/)?[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\.(png|webp|jpe?g|gif|svg)$/i;
function validIconSrc(src) {
  return typeof src === 'string' && src.length <= 200 && !src.includes('..') && ICON_SRC_RE.test(src);
}
// t560u href validators begin (checks/t560u-zp-landing.mjs evaluates this block)
// Same-origin page link: lowercase path segments [a-z0-9._-] with an optional trailing slash, no scheme, no leading / or //,
// no '..', no backslash, no query or hash, <= 200 chars. e.g. 'zuniga-philosophy/'.
const PAGE_HREF_RE = /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*\/?$/;
function validPageHref(h) {
  return typeof h === 'string' && h.length <= 200 && !h.includes('..') && !h.includes('\\') && !h.includes(':') &&
    !h.startsWith('/') && PAGE_HREF_RE.test(h);
}
function validHttpsHref(h) {
  if (typeof h !== 'string' || h.length > 200) return false;
  try {
    const u = new URL(h);
    return u.protocol === 'https:' && u.username === '' && u.password === '';
  } catch (_) {
    return false;
  }
}
function validHref(h) {
  return validHttpsHref(h) || validPageHref(h);
}
// t560u href validators end

export function register(def) {
  let def2;
  try {
    def2 = snapshot(def);
  } catch (err) {
    console.warn('[zg] register rejected: unreadable definition', err);
    return false;
  }
  if (!def2) return false;
  const entry = { def: def2, el: null, built: false };
  entries.set(def2.id, entry);
  if (ring) {
    try {
      addTile(entry);
    } catch (err) {
      console.error('[zg] adding the tile for app "' + def2.id + '" failed', err);
    }
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* tiles                                                               */
/* ------------------------------------------------------------------ */

function span(cls, text) {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = text;
  return s;
}

function buildTile(entry) {
  const { id, title, icon, iconSrc, href, sameTab } = entry.def;
  const b = href ? document.createElement('a') : document.createElement('button');
  if (href && sameTab) {
    b.href = href;   // t560u: same-origin page, same tab (no target / rel)
  } else if (href) {
    b.href = href;
    b.target = '_blank';
    b.rel = 'noopener noreferrer';
  } else {
    b.type = 'button';
  }
  b.className = 'zg-tile';
  b.dataset.id = id;
  b.setAttribute('aria-label', title);
  const fallback = icon || Array.from(title)[0].toUpperCase();
  const ic = span('zg-icon', iconSrc ? '' : fallback);
  ic.setAttribute('aria-hidden', 'true');
  if (iconSrc) {
    const img = document.createElement('img');
    img.className = 'zg-icon-img';
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.addEventListener('error', () => {
      try { img.remove(); } catch (_) { /* ignore */ }
      if (!ic.textContent) ic.textContent = fallback;
    });
    img.src = iconSrc;
    ic.appendChild(img);
  }
  b.append(ic, span('zg-label', title));
  return b;
}

function buildErrorTile(entry) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'zg-tile zg-tile--error';
  b.dataset.id = entry.def.id;
  b.setAttribute('aria-label', 'App failed to load');
  const ic = span('zg-icon', '!');
  ic.setAttribute('aria-hidden', 'true');
  b.append(ic, span('zg-label', 'Error'));
  return b;
}

function addTile(entry) {
  if (entry.built) return;
  entry.built = true;
  try {
    entry.el = buildTile(entry);
  } catch (err) {
    console.error('[zg] building tile for "' + entry.def.id + '" failed', err);
    try {
      entry.el = buildErrorTile(entry);
      entry.tileBroken = true;
    } catch (err2) {
      console.error('[zg] building error tile failed', err2);
      return;
    }
  }
  const el = entry.el;
  bindRowPointer(el, () => {
    if (entry.def.href && entry.def.sameTab) {
      try { window.location.assign(entry.def.href); } catch (_) { /* ignore */ }   // t560u: same-tab page link
      return;
    }
    if (entry.def.href) {
      // Synchronous window.open inside the tap/click gesture so iOS Safari does not block the tab.
      try { window.open(entry.def.href, '_blank', 'noopener,noreferrer'); } catch (_) { /* ignore */ }
      return;
    }
    openPanel(entry, el);
  });   // amp11 (Blake t206u) 11a
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') {
      hovered.add(el);
      sync();
    }
  });
  el.addEventListener('pointerleave', () => {
    if (hovered.delete(el)) sync();
  });
  el.style.setProperty('--zg-i', String(order.length));   // amp11 (Blake t206u) 11a: stagger index for the glimmer delay
  (track || ring).appendChild(el);
  order.push(entry);
  render();
}

function markTileError(entry) {
  const el = entry.el;
  if (!el) return;
  el.classList.add('zg-tile--error');
  if (!el.querySelector('.zg-badge')) {
    const badge = span('zg-badge', '!');
    badge.setAttribute('aria-hidden', 'true');
    el.appendChild(badge);
  }
}

/* ------------------------------------------------------------------ */
/* tap + linear scroll (pointer events; iOS does not deliver click here) */
/* ------------------------------------------------------------------ */

function onTap(el, fn, pressSet) {
  let start = null;
  let lastTap = -1e9;
  const stop = (e) => e.stopPropagation();

  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (e.button > 0) return;
    start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    if (pressSet) {
      pressSet.add(e.pointerId);
      sync();
    }
    try {
      el.setPointerCapture(e.pointerId);
    } catch (_) {
      /* capture is best-effort */
    }
  });

  el.addEventListener('pointermove', stop);

  const finish = (e, allow) => {
    e.stopPropagation();
    if (pressSet && pressSet.delete(e.pointerId)) sync();
    const s = start;
    if (!s || s.id !== e.pointerId) return;
    start = null;
    if (
      allow &&
      Math.hypot(e.clientX - s.x, e.clientY - s.y) < TAP_PX
      // WEBSITE (integration, Nov 15): no 600 ms limit. The movement check alone defines a tap.
    ) {
      lastTap = performance.now();
      fn();
    }
  };
  el.addEventListener('pointerup', (e) => finish(e, true));
  el.addEventListener('pointercancel', (e) => finish(e, false));
  el.addEventListener('lostpointercapture', (e) => {
    if (pressSet && pressSet.delete(e.pointerId)) sync();
  });

  // Keyboard activation (Enter/Space) arrives as click with detail 0.
  // Pointer-originated clicks (detail > 0) are already handled by the tap path.
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.detail !== 0) return;
    if (performance.now() - lastTap < 800) return;
    fn();
  });
}

// amp11 (Blake t206u) 11a: a tile press is a tap unless it moves >= TAP_PX; a move scrolls the row linearly, and only
// when the tiles overflow the row (maxScroll > 0). No inertia, no snapping, no angle.
function bindRowPointer(el, fn) {
  let lastTap = -1e9;
  let lastDrag = -1e9;

  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (e.button > 0) return;
    if (current || walking) return;
    if (drag && drag.id !== e.pointerId) return;
    drag = { id: e.pointerId, x: e.clientX, scroll: track ? track.scrollLeft : 0, moved: false, maxDist: 0, y: e.clientY };
    try {
      el.setPointerCapture(e.pointerId);
    } catch (_) {
      /* capture is best-effort */
    }
    sync();
  });

  el.addEventListener('pointermove', (e) => {
    e.stopPropagation();
    const s = drag;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dist = Math.hypot(dx, e.clientY - s.y);
    if (dist > s.maxDist) s.maxDist = dist;
    // every pointer type (mouse, touch, pen) scrolls the native track by hand, snap off while dragging, back on at release.
    // Touch cannot pan natively here: index.html keeps html,body touch-action:none and document touchstart/touchmove
    // preventDefault (they guard the 3D scene), so the tile's pan-x never takes effect (t688u; live main 92ef57b did this too).
    if (!s.moved && track && dist >= TAP_PX && maxScroll > 0) { s.moved = true; track.style.scrollSnapType = 'none'; }
    if (!s.moved) return;
    track.scrollLeft = s.scroll - dx;
    if (ring && !ring.classList.contains('zg-dragging')) ring.classList.add('zg-dragging');
    sync();
  });

  const finish = (e, allow) => {
    e.stopPropagation();
    const s = drag;
    if (!s || s.id !== e.pointerId) return;
    drag = null;
    if (ring) ring.classList.remove('zg-dragging');
    if (s.moved) { lastDrag = performance.now(); if (track) track.style.scrollSnapType = ''; }
    const isTap = allow && !s.moved && s.maxDist < TAP_PX;
    sync();
    if (isTap && fn) {
      lastTap = performance.now();
      fn();
    }
  };
  el.addEventListener('pointerup', (e) => finish(e, true));
  el.addEventListener('pointercancel', (e) => finish(e, false));

  // Keyboard activation (Enter/Space) arrives as click with detail 0.
  // Pointer-originated clicks (detail > 0) are already handled by the tap path.
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (el.tagName === 'A') {
      // Pointer tap already called window.open; prevent a second tab. Keyboard uses the real <a> default.
      if (performance.now() - lastTap < 800 || performance.now() - lastDrag < 400) e.preventDefault();   // a drag is never a click
      return;
    }
    if (e.detail !== 0) return;
    if (performance.now() - lastTap < 800) return;
    fn();
  });

  // keyboard focus on a tile scrolled out of view: scroll the row so it is visible (and undo the browser's own scroll)
  // t560u pass 3: the native track scrolls the focused tile in (scroll-padding keeps the margin); scrollIntoView makes it explicit
  el.addEventListener('focus', () => {
    if (ring) { ring.scrollLeft = 0; ring.scrollTop = 0; }
    if (track && maxScroll > 0) {
      try { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' }); } catch (_) { /* ignore */ }
    }
  });
}

/* ------------------------------------------------------------------ */
/* panel                                                               */
/* ------------------------------------------------------------------ */

const SHADOW_CSS =
  ':host{display:block}' +
  '.zg-content{box-sizing:border-box;padding:18px 22px 26px;color:#f1e9e6;' +
  'font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
  'h1,h2,h3{margin:0 0 .5em;font-weight:600;letter-spacing:.02em}' +
  'p{margin:0 0 1em;color:rgba(241,233,230,.78)}' +
  'a{color:#ff8a7a}';

function updateInert() {
  if (ring) ring.inert = !!current || walking;
}

function openPanel(entry, returnFocus) {
  if (current || !root || walking) return;
  const def = entry.def;
  const uid = ++seq;
  hovered.clear();

  const scrim = document.createElement('div');
  scrim.className = 'zg-scrim';
  onTap(scrim, () => closePanel(session));

  const panel = document.createElement('div');
  panel.className = def.full ? 'zg-panel zg-panel--full' : def.wide ? 'zg-panel zg-panel--wide' : 'zg-panel';   // amp12 (Blake t208u); t475u: full = Vinyl Vault fills the viewport
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'zg-title-' + uid);
  panel.tabIndex = -1;
  // Keep the scene (and iOS touch-blocking handlers) away from the panel,
  // so content can scroll and keys do not move the guitar.
  for (const t of [
    'pointerdown', 'pointermove', 'pointerup', 'pointercancel',
    'touchstart', 'touchmove', 'touchend', 'wheel', 'keydown', 'keyup',
  ]) {
    panel.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  }

  const head = document.createElement('div');
  head.className = 'zg-head';
  const h = document.createElement('h2');
  h.className = 'zg-title';
  h.id = 'zg-title-' + uid;
  h.textContent = def.title;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'zg-close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.textContent = '×';
  onTap(closeBtn, () => closePanel(session));
  head.append(h, closeBtn);

  const host = document.createElement('div');
  host.className = 'zg-body';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = SHADOW_CSS;
  const content = document.createElement('div');
  content.className = 'zg-content';
  shadow.append(style, content);

  panel.append(head, host);

  const session = {
    entry, scrim, panel, host, content, returnFocus,
    closed: false, failed: false, errEl: null, keyHandler: null, focusHandler: null,
  };
  current = session;

  session.keyHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePanel(session);
    }
  };
  session.focusHandler = (e) => {
    if (!panel.contains(e.target)) panel.focus({ preventScroll: true });
  };
  document.addEventListener('keydown', session.keyHandler, true);
  document.addEventListener('focusin', session.focusHandler);

  root.append(scrim, panel);
  updateInert();
  panel.focus({ preventScroll: true });
  sync();

  if (entry.tileBroken) {
    failSession(session, new Error('tile could not be built'));
    return;
  }

  const api = Object.freeze({ close: () => closePanel(session) });
  try {
    const m = def.mount; // detach so `this` is not the harness entry
    const result = m(content, api);
    if (result && typeof result.then === 'function') {
      result.then(undefined, (err) => failSession(session, err));
    }
  } catch (err) {
    failSession(session, err);
  }
}

function failSession(session, err) {
  const id = session.entry.def.id;
  console.error('[zg] app "' + id + '" failed', err);
  session.failed = true;
  markTileError(session.entry);
  if (session.closed || session.errEl) return;
  try {
    const e = document.createElement('div');
    e.className = 'zg-error';
    e.setAttribute('role', 'alert');
    const p = document.createElement('p');
    p.textContent = 'This app failed to load.';
    const code = document.createElement('code');
    code.textContent = id;
    e.append(p, code);
    session.host.replaceWith(e);
    session.errEl = e;
  } catch (err2) {
    console.error('[zg] could not show error message', err2);
  }
}

function closePanel(session) {
  if (!session || session.closed) return;
  session.closed = true;
  if (current === session) current = null;
  const un = session.entry.def.unmount;
  if (un && !session.failed) {
    try {
      un();
    } catch (err) {
      console.error('[zg] widget "' + session.entry.def.id + '" unmount failed', err);
    }
  }
  document.removeEventListener('keydown', session.keyHandler, true);
  document.removeEventListener('focusin', session.focusHandler);
  session.panel.remove();
  session.scrim.remove();
  updateInert();
  sync();
  const f = session.returnFocus;
  if (!walking && f && f.isConnected) {
    try {
      f.focus({ preventScroll: true });
    } catch (_) {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ */
/* row layout                                                          */
/* ------------------------------------------------------------------ */

// amp11 (Blake t206u) 11a: one straight row, tile i at left = leftPad + i * (size + GAP) inside the scroll track, every tile at the same top y.
function tileScale() {
  const off = (window.__homeLayout && window.__homeLayout.tiles) || {};
  let sc = off.s != null ? +off.s : 1;
  if (!(sc >= 0.4)) sc = off.s != null ? 0.4 : 1;
  if (sc > 3) sc = 3;
  return sc;
}

function render() {
  const n = order.length;
  if (!n) return;
  // layout editor: optional pixel offset / scale from window.__homeLayout.tiles (never transform #zg-root —
  // that made this position:fixed row collapse). Missing or empty values keep the automatic row.
  const off = (window.__homeLayout && window.__homeLayout.tiles) || {};
  const ox = +off.x || 0, oy = +off.y || 0;
  const sc = tileScale();
  // phone (vw < 600): the gap is measured AFTER the scale (visual pitch = size * s + GAP) so the tiles never touch.
  // t560u pass 3: tiles are real layout children of the native scroll track (left / top, scaled about their left-bottom corner,
  // so the layout box = the visual box and scroll-snap lines up); scrolling is the browser's, not a JS offset.
  const ph = widthOnlyPhone(vw);
  if (ph && sc !== lastSc) { lastSc = sc; layout(); return; }   // tiles.s arrived/changed after layout(): re-centre + re-fit once
  const vwid = ph ? size * sc : size;
  const x0 = lay ? lay.leftPad : rowX;
  // phone: tiles.x may push the row past an edge; keep the whole row inside the viewport (4 px) when it fits (it never scrolls then)
  let cx = 0;
  if (ph && !(lay && lay.overflow)) {
    const l0 = x0 + ox, span = n * vwid + (n - 1) * GAP;
    if (span <= vw - 8) cx = l0 < 4 ? 4 - l0 : (l0 + span > vw - 4 ? vw - 4 - (l0 + span) : 0);
  }
  for (let i = 0; i < n; i++) {
    const e = order[i];
    const lf = (x0 + i * (vwid + GAP) + ox + cx).toFixed(1) + 'px', tp = (trackUp + oy).toFixed(1) + 'px';
    const tf = sc !== 1 ? 'scale(' + sc.toFixed(3) + ')' : 'none';
    const key = lf + '|' + tp + '|' + tf;
    if (key !== e.tf) { e.tf = key; e.el.style.left = lf; e.el.style.top = tp; e.el.style.transform = tf; e.el.style.transformOrigin = 'left bottom'; }
  }
}

// t560u pass 3: scroll affordance state (edge fades + active dot); runs on every track scroll and after layout
function updateScrollState() {
  if (!track || !trackWrap || !lay) return;
  const sl = track.scrollLeft;
  const more = lay.overflow && maxScroll > 0;
  trackWrap.classList.toggle('zg-more-left', more && sl > 1);
  trackWrap.classList.toggle('zg-more-right', more && sl < maxScroll - 1);
  if (dotsEl && more) {
    const a = activeDot({ scrollLeft: sl, positions: dotPos });
    const kids = dotsEl.children;
    for (let i = 0; i < kids.length; i++) {
      const on = i === a;
      if (kids[i].classList.contains('zg-dot-on') !== on) kids[i].classList.toggle('zg-dot-on', on);
      kids[i].setAttribute('aria-current', on ? 'true' : 'false');
    }
  }
}

function buildDots() {
  if (!dotsEl) return;
  const pos = lay && lay.overflow ? pagePositions({ maxScroll, pitch: lay.pitch, count: order.length }) : [];
  const n = pos.length;
  const same = n === dotPos.length && pos.every((v, i) => Math.abs(v - dotPos[i]) < 0.5);
  dotPos = pos;
  if (same && dotsEl.children.length === n) return;
  dotsEl.textContent = '';
  for (let i = 0; i < n; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'zg-dot';
    b.setAttribute('aria-label', 'Show page ' + (i + 1) + ' of ' + n);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!track || !lay) return;
      // reduced motion: instant jump (behavior 'auto'), no smooth animation
      track.scrollTo({ left: Math.max(0, Math.min(maxScroll, dotPos[i])), behavior: reduced ? 'auto' : 'smooth' });
    });
    dotsEl.appendChild(b);
  }
}

function motionState() {
  if (walking) return 'hidden';
  if (current || document.hidden) return 'paused';
  if (drag && drag.moved) return 'dragging';
  if (introOn) return reduced ? 'reduced' : 'intro';
  return reduced ? 'reduced' : 'idle';
}

function sync() {
  if (!root) return;
  const state = motionState();
  if (root.dataset.state !== state) root.dataset.state = state;
  if (walking && drag) {
    drag = null;
    if (ring) ring.classList.remove('zg-dragging');
  }
}

function startIntro() {
  // the slide-in itself is a CSS transform transition on the row container; this only reports it as data-state="intro"
  if (introTimer) clearTimeout(introTimer);
  introOn = !reduced;
  introTimer = introOn ? setTimeout(() => { introTimer = 0; introOn = false; sync(); }, INTRO_MS) : 0;
  sync();
}

function maybeShowRing() {
  if (ringShown || !ring) return;
  if (revealPhase === 'down' || revealPhase === 'widgets' || revealPhase === 'done') {
    ring.classList.add('zg-on');
    ringShown = true;
    startIntro();
  }
}

function onReveal(e) {
  const d = (e && e.detail) || {};
  const phase = d.phase || '';
  if (phase) revealPhase = phase === 'widgets' ? 'down' : phase;
  maybeShowRing();
}

/* ------------------------------------------------------------------ */
/* scene mode (show = home, walk, amp)                                 */
/* ------------------------------------------------------------------ */

function cleanMode(v) {
  return v === 'show' || v === 'walk' || v === 'amp' ? v : null;
}

function currentSceneMode() {
  const m = cleanMode(document.body && document.body.dataset ? document.body.dataset.mode : null);
  // amp11 (Blake t206u) 11b: Explore Amp = page 'show' then (a frame later on a rendering device) 'amp'. While the amp is exploring
  // and we are already away, a 'show' is the transient one: keep the row away, no zg-ret / fade-in.
  if (m === 'show' && walking) {
    const h = window.__ampHandle;
    if (h && h.exploring) return 'amp';
  }
  return m;
}

function applyMode(m) {
  if (!root || !ring) return;
  if (m) root.dataset.mode = m;
  else root.removeAttribute('data-mode');
  const w = m === 'walk' || m === 'amp';
  if (w === walking) return;
  walking = w;
  if (w) {
    if (current) closePanel(current); // unmount runs as usual
    hovered.clear();
    drag = null;
    ring.classList.remove('zg-dragging');
    const ae = document.activeElement;
    if (ae && ring.contains(ae)) {
      try {
        ae.blur();
      } catch (_) {
        /* ignore */
      }
    }
    ring.classList.remove('zg-ret');
    ring.classList.add('zg-away');
  } else {
    ring.classList.add('zg-ret');
    ring.classList.remove('zg-away');
  }
  updateInert();
  sync();
}

// amp11 (Blake t206u) 11a: Explore Amp announces walk -> show -> amp inside ONE task (the page leaves walk with setMode('show'),
// then the amp emits 'amp'). Reading the mode once per task (microtask, after the whole dispatch stack) means the transient
// 'show' never reaches applyMode, so the row is never un-hidden (zg-away stays, no zg-ret fade-in) between the press and the amp.
function onSceneMode() {
  if (modeQueued) return;
  modeQueued = true;
  queueMicrotask(() => {
    modeQueued = false;
    applyMode(currentSceneMode());
  });
}

function layout() {
  vw = window.innerWidth || 1;
  vh = window.innerHeight || 1;
  // safe-area insets come from the row container's own padding (harness.css: env(safe-area-inset-*))
  let sl = 0;
  let sb = 0;
  try {
    const cs = getComputedStyle(ring);
    sl = parseFloat(cs.paddingLeft) || 0;
    sb = parseFloat(cs.paddingBottom) || 0;
  } catch (_) {
    /* no insets */
  }
  const margin = widthOnlyPhone(vw) ? 16 : 24;
  const phone = widthOnlyPhone(vw);
  const sc = tileScale();
  // phone (Blake t405u "more square again"): square tiles, 22.5% of vw (88 px at 390), so after tiles.s (1.16 on Blake's phone
  // layout) they are ~102 x 102 px (the old clunky ones were 123 x 123). Lighter chrome stays (harness.css). Never below 56 px,
  // and the scaled row must fit the margins. The row's bottom edge does not depend on the height (scale is about centre-bottom),
  // so the pad below still clears Explore.
  size = phone ? Math.max(56, Math.min(100, Math.round(vw * 0.225))) : Math.round(Math.min(129, Math.max(106, vw * 0.168))); // desktop mirrors CSS clamp
  // t560u pass 3 (Blake 3:24 PM ET): tiles never shrink to fit. A row wider than the viewport scrolls natively instead (apps-row.js
  // rowLayout: overflow, peek of the next tile, dots, fades); a row that fits stays centred as before.
  lay = rowLayout({ vw, count: Math.max(1, order.length), sc, sl, phone });
  sizeH = size;  // square everywhere (phone was 0.74 x the width in 6cf3945)
  root.style.setProperty('--zg-size', size + 'px');
  root.style.setProperty('--zg-h', sizeH + 'px');
  // home-v2 (Blake, 23 Nov 2026): the apps row is CENTERED horizontally and always sits ABOVE the centered "Explore the Guitar"
  // button (button top is ~64 px + safe-area above the bottom edge): bottom pad 110 on a portrait phone, 88 elsewhere (a 20+ px gap).
  // When the row is wider than the viewport it starts at the left margin and scrolls (maxScroll below).
  // phone portrait: pad 136 (was 110) lifts the slim row clear of Explore even with Blake's tiles.y = +42 / explore.y = -15.
  const pad = vh > vw ? (phone ? 136 : 110) : 88;
  rowX = lay.leftPad;
  rowY = Math.max(0, vh - (sb + pad) - sizeH);
  maxScroll = lay.overflow ? Math.max(0, lay.contentW - vw) : 0;
  applyTrack(sb, sc);
  render();
  fitTileLabels();
  updateScrollState();
}

// t560u pass 3: size / place the native scroll track (a band around the row, tall enough for the tile shadow and the phone
// scale) and the dots under it; the track only scrolls (and only shows fades / dots) when the row overflows.
function applyTrack(sb, sc) {
  if (!track || !trackWrap) return;
  const off = (window.__homeLayout && window.__homeLayout.tiles) || {};
  const oy = +off.y || 0;
  trackUp = 8 + Math.max(0, sizeH * (sc - 1)) + Math.max(0, -oy);
  const down = 40 + Math.max(0, oy);
  trackWrap.style.top = (rowY - trackUp).toFixed(1) + 'px';
  trackWrap.style.height = (trackUp + sizeH + down).toFixed(1) + 'px';
  track.style.scrollPaddingLeft = lay.leftPad.toFixed(1) + 'px';
  track.style.scrollPaddingRight = lay.rightPad.toFixed(1) + 'px';
  if (end) end.style.left = Math.max(0, lay.contentW - 1).toFixed(1) + 'px';
  ring.classList.toggle('zg-scrollable', lay.overflow);
  if (!lay.overflow) { track.scrollLeft = 0; trackWrap.classList.remove('zg-more-left', 'zg-more-right'); }
  buildDots();
  if (dotsEl) {
    dotsEl.hidden = !lay.overflow;
    // t560u pass 4: dots never overlap Explore: in the gap under the tiles if it fits (>= 4 px clear), else just above the tiles
    const ex = document.getElementById('zg-explore');
    const er = ex && ex.getBoundingClientRect();
    const exTop = er && er.height > 0 ? er.top : (vh - sb - 79);
    const tBottom = rowY + sizeH + oy, tTop = tBottom - sizeH * sc;
    dotsEl.style.top = dotsPlacement({ tilesTop: tTop, tilesBottom: tBottom, exploreTop: exTop }).y.toFixed(1) + 'px';
  }
}

function fitTileLabels() {
  // Keep each label fully visible (no ellipsis). Shrink tracking, then type size, until the text fits.
  try {
    for (const e of order) {
      const label = e.el && e.el.querySelector('.zg-label');
      if (!label) continue;
      label.style.fontSize = '';
      label.style.letterSpacing = '';
      let fs = parseFloat(getComputedStyle(label).fontSize) || 10;
      let ls = parseFloat(getComputedStyle(label).letterSpacing);
      if (!isFinite(ls)) ls = fs * 0.03;
      for (let i = 0; i < 24 && label.scrollWidth > label.clientWidth; i++) {
        if (ls > 0) {
          ls = Math.max(0, ls - fs * 0.005);
          label.style.letterSpacing = ls + 'px';
        } else {
          fs = Math.max(7, fs - 0.5);
          label.style.fontSize = fs + 'px';
        }
      }
    }
  } catch (err) {
    console.warn('[zg] fitTileLabels failed', err);
  }
}


/* ------------------------------------------------------------------ */
/* bootstrap                                                           */
/* ------------------------------------------------------------------ */

function boot() {
  root = document.getElementById('zg-root');
  if (!root) {
    console.warn('[zg] #zg-root not found; harness disabled');
    return;
  }
  ring = document.createElement('div');
  ring.className = 'zg-ring';
  ring.setAttribute('role', 'group');
  ring.setAttribute('aria-label', 'Apps');
  ring.dataset.layout = 'row';   // amp11 (Blake t206u) 11a
  root.appendChild(ring);
  // t560u pass 3: native horizontal scroller for the tiles (overflow-x + scroll-snap in harness.css) + dots under it
  track = document.createElement('div');
  track.className = 'zg-track';
  end = document.createElement('div');
  end.className = 'zg-track-end';
  end.setAttribute('aria-hidden', 'true');
  track.appendChild(end);
  trackWrap = document.createElement('div');
  trackWrap.className = 'zg-trackwrap';
  trackWrap.appendChild(track);
  ring.appendChild(trackWrap);
  dotsEl = document.createElement('div');
  dotsEl.className = 'zg-dots';
  dotsEl.setAttribute('role', 'group');
  dotsEl.setAttribute('aria-label', 'Scroll the apps list');
  dotsEl.hidden = true;
  ring.appendChild(dotsEl);
  track.addEventListener('scroll', updateScrollState, { passive: true });
  // vertical mouse wheel over the row scrolls it sideways, only when the row overflows (a trackpad's own horizontal scroll is native)
  let wheelSnapTimer = 0;
  track.addEventListener('wheel', (e) => {
    if (!(maxScroll > 0) || !track) return;
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    if (Math.abs(dy) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    track.style.scrollSnapType = 'none';   // snap would pull a small step back to the same tile; re-enable after the wheel settles
    track.scrollLeft += dy;
    clearTimeout(wheelSnapTimer);
    wheelSnapTimer = setTimeout(() => { if (track) track.style.scrollSnapType = ''; }, 140);
  }, { passive: false });

  // Each app is its own failure domain: one app's tile failing to build never stops the others.
  for (const e of entries.values()) {
    try {
      addTile(e); // registered before boot
    } catch (err) {
      console.error('[zg] adding the tile for app "' + (e && e.def && e.def.id) + '" failed', err);
    }
  }

  for (const w of widgets) {
    try {
      register(w);
    } catch (err) {
      console.error('[zg] registering an app failed', err);
    }
  }
  try {
    if (new URLSearchParams(location.search).get('selftest') === '1') register(brokenWidget);
  } catch (err) {
    console.error('[zg] selftest registration failed', err);
  }

  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  reduced = mq.matches;
  const onMq = () => {
    reduced = mq.matches;
    sync();
    render();
  };
  if (mq.addEventListener) mq.addEventListener('change', onMq);
  else if (mq.addListener) mq.addListener(onMq);

  window.addEventListener('resize', layout);
  document.addEventListener('zg:layout-tiles', () => { try { render(); } catch (err) { console.warn('[zg] layout-tiles render failed', err); } });
  window.addEventListener('orientationchange', layout);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('zg:mode', onSceneMode);

  document.addEventListener('zg:reveal', onReveal);
  if (document.body && document.body.dataset.reveal === 'done') {
    revealPhase = 'done';
    maybeShowRing();
  }

  applyMode(currentSceneMode()); // no mode announced -> row always shown
  layout();
  sync();
  try {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { try { layout(); } catch (err) { console.warn('[zg] layout after fonts failed', err); } });
    }
  } catch (err) {
    console.warn('[zg] fonts.ready hook failed', err);
  }

  // Show the ring after the scene is loaded AND the ZUNIGA reveal has reached the widgets phase.
  const t0 = Date.now();
  let timer = 0;
  const check = () => {
    const el = document.getElementById('load');
    const loaded = !el || el.classList.contains('done') || Date.now() - t0 > LOAD_MAX_MS;
    if (!loaded) return false;
    if (timer) clearInterval(timer);
    maybeShowRing();
    // If the word never announces a reveal (font failed), show the ring and arm the stepper.
    const tFallback = Date.now();
    const fallback = () => {
      if (revealPhase === 'done' || revealPhase === 'down') return;
      // intro-polish: a live word still waiting for BOOT.ready (phase 'wait', no zg:reveal yet) is not a failed word.
      // Keep waiting (hard cap) so the tiles never come up before the real 'down'; a failed word emits 'done' itself.
      if (!revealPhase && window.__zgWordPending && Date.now() - tFallback < REVEAL_PENDING_MAX_MS) {
        setTimeout(fallback, 1000);
        return;
      }
      if (!revealPhase) {
        revealPhase = 'done';
        maybeShowRing();
        setReveal('done');
      }
    };
    setTimeout(fallback, REVEAL_FALLBACK_MS);
    return true;
  };
  if (!check()) timer = setInterval(check, LOAD_POLL_MS);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
