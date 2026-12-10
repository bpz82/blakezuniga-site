// t473u-app-button-font (Blake t472u/t473u): home-page app tile label text must be clearly
// legible on phone and desktop, in Zuniga Mission, without overflowing, clipping, or wrapping
// mid-word. Tile size, layout and the rest of the look stay unchanged. Labels may wrap at
// spaces (e.g. "Collaborative Projects" on two lines).
// Runs: Node (no browser; CSS parse + the REAL harness.js booted on a stub DOM + Zuniga Mission v3 text-width
// estimate). Runtime a few seconds. Exits nonzero on fail.
// t963u MEASUREMENT CHANGE: tile-size formula regexes (js source), the `const phone = vw < 600` / margin text pin, the widthOnlyPhone import/body/shadowing
//   source pins and the hand-copied tileSize() -> the real harness.js run on a stub DOM: anchor size table + every-width sweep (round 2) of tier, size clamps,
//   monotonic growth, side margin; widthOnlyPhone evaluated on a dense grid; widgets.js title regexes -> the imported widgets list.
// Evidence (new check: FAIL before the fix, PASS after):
//   before fix: checks/logs/t473u-app-button-font-before.log -> FAIL (exit 1)
//   after fix:  checks/logs/t473u-app-button-font-after.log  -> PASS (exit 0)
// Minimums (declared / computed from --zg-size, before any fitTileLabels shrink):
//   phone 393 px: >= 14 px (was ~9.24 px at 0.105 * 88)
//   desktop widths (size 106..129): >= 16 px (was ~11.66..14.19 px at 0.11 * size)
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(path.join(root, 'harness.css'), 'utf8');

let fails = 0;
const t = (name, ok) => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); };

// Zuniga Mission Regular v3 (upem 1000) advance widths, from
// assets/fonts/ZunigaMission-Regular-v3.woff2 / the v3 TTF. Labels are
// text-transform:uppercase, so only caps + space + hyphen are needed.
const UPEM = 1000;
const ADV = {
  A: 483, B: 505, C: 446, D: 507, E: 484, F: 471, G: 484, H: 495,
  I: 289, J: 450, K: 488, L: 410, M: 583, N: 464, O: 476, P: 467,
  Q: 515, R: 441, S: 479, T: 396, U: 450, V: 438, W: 573, X: 484,
  Y: 408, Z: 452, ' ': 179, '-': 337
};

const MIN_PHONE = 14;
const MIN_DESK = 16;
const TILE_BORDER = 1; // .zg-tile border: 1px, box-sizing: border-box
const LIVE_TITLES = ['Contact', 'Collaborative Projects', 'Vinyl Vault'];

function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, '');
}

// font-size from the first .zg-label rule in a CSS chunk that actually sets font-size
function labelFontSizeDecl(chunk) {
  const rules = stripComments(chunk).match(/\.zg-label\s*\{[^}]*\}/g) || [];
  for (const r of rules) {
    const m = r.match(/font-size\s*:\s*([^;]+);/);
    if (m) return m[1].trim();
  }
  return '';
}

function labelWidthPct(chunk) {
  const rules = stripComments(chunk).match(/\.zg-label\s*\{[^}]*\}/g) || [];
  for (const r of rules) {
    const m = r.match(/(?:^|[^\w-])width\s*:\s*([0-9.]+)%/);
    if (m) return parseFloat(m[1]);
  }
  return NaN;
}

function labelLetterSpacingEm(chunk) {
  const rules = stripComments(chunk).match(/\.zg-label\s*\{[^}]*\}/g) || [];
  for (const r of rules) {
    const m = r.match(/letter-spacing\s*:\s*([^;]+);/);
    if (m) {
      const v = m[1].trim();
      if (v === 'normal' || v === '0') return 0;
      const em = v.match(/^(-?[0-9.]+)em$/);
      if (em) return parseFloat(em[1]);
      const px = v.match(/^(-?[0-9.]+)px$/);
      if (px) return { px: parseFloat(px[1]) };
    }
  }
  return 0.02; // current default
}

// Evaluate a font-size declaration given --zg-size in px.
function evalFontSize(decl, sizePx) {
  if (!decl) return NaN;
  const d = decl.trim();
  const px = d.match(/^([0-9.]+)px$/);
  if (px) return parseFloat(px[1]);
  // calc(var(--zg-size) * N) or calc(N * var(--zg-size))
  const calc = d.match(/^calc\(\s*(?:var\(\s*--zg-size\s*\)\s*\*\s*([0-9.]+)|([0-9.]+)\s*\*\s*var\(\s*--zg-size\s*\))\s*\)$/);
  if (calc) return sizePx * parseFloat(calc[1] || calc[2]);
  // max(Xpx, calc(...)) or max(calc(...), Xpx)
  const mx = d.match(/^max\(\s*(.+)\s*\)$/);
  if (mx) {
    const parts = mx[1].split(',').map((p) => p.trim());
    const vals = parts.map((p) => evalFontSize(p, sizePx));
    if (vals.some((v) => !Number.isFinite(v))) return NaN;
    return Math.max(...vals);
  }
  return NaN;
}

const cssNoC = stripComments(css);
const phoneMq = cssNoC.match(/@media\s*\(\s*max-width\s*:\s*599px\s*\)\s*\{([\s\S]*?)\n\}/) ||
  cssNoC.match(/@media\s*\(\s*max-width\s*:\s*599px\s*\)\s*\{([\s\S]*)\}/);
const phoneChunk = phoneMq ? phoneMq[1] : '';
// Base label rule lives outside the phone media query: use CSS with the phone mq removed
const deskChunk = cssNoC.replace(/@media\s*\(\s*max-width\s*:\s*599px\s*\)\s*\{[\s\S]*?\n\}/, '');

const deskDecl = labelFontSizeDecl(deskChunk);
const phoneDecl = labelFontSizeDecl(phoneChunk) || deskDecl;
const deskPct = labelWidthPct(deskChunk);
const phonePct = Number.isFinite(labelWidthPct(phoneChunk)) ? labelWidthPct(phoneChunk) : deskPct;
const deskTrack = labelLetterSpacingEm(deskChunk);
const phoneTrack = (function () {
  const v = labelLetterSpacingEm(phoneChunk);
  // if the phone chunk has no letter-spacing, inherit desktop
  const phoneHas = /\.zg-label\s*\{[^}]*letter-spacing/.test(phoneChunk);
  return phoneHas ? v : deskTrack;
}());

t('.zg-label uses var(--zg-font-title)', /\.zg-label\s*\{[^}]*font-family\s*:\s*var\(\s*--zg-font-title\s*\)/.test(cssNoC));
t('--zg-font-title is Zuniga Mission', /--zg-font-title\s*:\s*['\"]Zuniga Mission['\"]/.test(cssNoC));

// t963u: the REAL harness.js, booted on a stub DOM (no browser) with ?selftest=1 (5 tiles: the 4 real ones + the test-only broken one, so the
// row overflows on a phone and on a narrow desktop and the side margin is visible). boot() builds the row from the real widgets; a 'resize'
// on the window re-runs layout() at the width we set, which writes the tile size to #zg-root as --zg-size and positions every tile.
const mkEl = (tag = 'div') => ({
  tagName: String(tag).toUpperCase(), children: [], dataset: {}, className: '', attrs: {}, hidden: false, scrollLeft: 0, scrollWidth: 0, clientWidth: 0, textContent: '', innerHTML: '',
  style: { props: {}, setProperty(k, v) { this.props[k] = v; }, getPropertyValue(k) { return this.props[k] || ''; }, removeProperty(k) { delete this.props[k]; } },
  classList: { add() { }, remove() { }, toggle() { }, contains() { return false; } },
  appendChild(c) { this.children.push(c); return c; }, append(...cs) { cs.forEach((c) => this.appendChild(c)); }, prepend(c) { this.appendChild(c); }, insertBefore(c) { this.appendChild(c); return c; },
  removeChild(c) { return c; }, remove() { }, replaceChildren() { this.children = []; }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, removeAttribute() { },
  addEventListener() { }, removeEventListener() { }, dispatchEvent() { return true; }, querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; },
  contains() { return false; }, matches() { return false; }, focus() { }, blur() { }, scrollTo() { }, animate() { return { cancel() { }, finished: Promise.resolve() }; },
  getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; },
});
const zgRoot = mkEl('div');
const winHandlers = {};
Object.assign(globalThis, {
  window: globalThis, innerWidth: 1280, innerHeight: 800, location: { search: '?selftest=1', href: 'http://localhost/?selftest=1', hash: '' },
  addEventListener: (type, fn) => { (winHandlers[type] ||= []).push(fn); }, removeEventListener() { },
  matchMedia: () => ({ matches: false, addEventListener() { } }), getComputedStyle: () => ({ paddingLeft: '0px', paddingBottom: '0px', fontSize: '16px', letterSpacing: 'normal' }),
  requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 0), localStorage: { getItem: () => null, setItem() { } },
  CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } }, ResizeObserver: class { observe() { } disconnect() { } },
});
globalThis.document = { readyState: 'complete', body: mkEl('body'), documentElement: mkEl('html'), hidden: false, fonts: { ready: Promise.resolve(), check: () => true },
  createElement: mkEl, createElementNS: mkEl, createTextNode: (x) => ({ textContent: x }), getElementById: (id) => (id === 'zg-root' ? zgRoot : null), querySelector: () => null, querySelectorAll: () => [],
  addEventListener() { }, removeEventListener() { }, dispatchEvent() { return true; } };
let bootErr = null;
try { await import(pathToFileURL(path.join(root, 'harness.js')).href); } catch (e) { bootErr = e; }
const { widgets } = await import(pathToFileURL(path.join(root, 'widgets.js')).href);
const Dev = await import(pathToFileURL(path.join(root, 'shared/device.js')).href);
t('real harness.js boots on the stub DOM and builds the row' + (bootErr ? ' (' + bootErr.message + ')' : ''), !bootErr && (winHandlers.resize || []).length > 0);
// what the visitor sees at a viewport width: the tile size layout() wrote, and where the tiles sit (translate x of the first / last tile)
function runHarness(vw) {
  globalThis.innerWidth = vw; globalThis.innerHeight = 800;
  for (const fn of winHandlers.resize || []) fn();
  const ring = zgRoot.children.find((c) => String(c.className).includes('zg-ring')) || zgRoot.children[0];
  const tiles = ring ? ring.children.filter((c) => String(c.className).includes('zg-tile')) : [];
  const xs = tiles.map((c) => parseFloat((String(c.style.transform).match(/translate3d\(\s*(-?[0-9.]+)px/) || [])[1]));
  return { size: parseFloat(zgRoot.style.props['--zg-size']), sizeH: parseFloat(zgRoot.style.props['--zg-h']), firstX: xs[0], lastX: xs[xs.length - 1], n: tiles.length };
}
const harnessTileSize = (vw) => runHarness(vw).size;

// the size the real harness.js gives the tiles (booted above), not a copy of its formula
function tileSize(vw) { return { size: harnessTileSize(vw), phone: vw < 600 }; }

// Tile size must stay what the visitor sees today (do not enlarge tiles to make type fit): a literal anchor table through the real harness.
// Phone (< 600): round(vw * 0.225) clamped 56..100; desktop: round(vw * 0.168) clamped 106..129.
const SIZE_TABLE = [[200, 56], [240, 56], [320, 72], [360, 81], [393, 88], [430, 97], [445, 100], [599, 100], [599.5, 100], [600, 106], [601, 106], [630, 106], [700, 118], [768, 129], [1024, 129], [1280, 129], [1920, 129]];
{
  const bad = SIZE_TABLE.map(([vw, want]) => [vw, want, harnessTileSize(vw)]).filter(([, want, got]) => got !== want);
  t('tile size at ' + SIZE_TABLE.length + ' anchor widths (56..100 below 600, 106..129 from 600) = ' + SIZE_TABLE.map(([vw, w]) => vw + ':' + w).join(' '),
    bad.length === 0 && widgets.length >= 3 && runHarness(1280).n === widgets.length + 1);
  if (bad.length) console.log('     -> ' + bad.map(([vw, want, got]) => 'vw ' + vw + ' wants ' + want + ' got ' + got).join(', '));
  const at = (vw) => harnessTileSize(vw);
  t('phone breakpoint at 600: width 599 / 599.5 use the phone size (<= 100), 600 / 601 the desktop size (>= 106)', at(599) <= 100 && at(599.5) <= 100 && at(600) >= 106 && at(601) >= 106);
}
// the breakpoint predicate shared/device.js owns (harness.js imports it): evaluated equal to `vw < 600` on every integer -10..10000 and every
// 0.01 from 0 to 3000 (a finer sweep than the old 0.5-step grid, so an extra exception such as `|| vw === 2601` or a 599.75 cutoff shows), plus NaN / +-Infinity.
{
  let bad = null;
  const chk = (v) => { if (!bad && Dev.widthOnlyPhone(v) !== (v < 600)) bad = v; };
  [NaN, -Infinity, Infinity].forEach(chk);
  for (let v = -10; v <= 10000; v++) chk(v);
  for (let k = 0; k <= 300000; k++) chk(k / 100);
  t('shared/device.js widthOnlyPhone(vw) === (vw < 600) on every integer -10..10000, every 0.01 up to 3000, NaN, +-Infinity' + (bad === null ? '' : ' (first miss at ' + bad + ')'), typeof Dev.widthOnlyPhone === 'function' && bad === null);
}
// t963u round 2 (ChatGPT review r1: sizing and the breakpoint / margin switch could regress BETWEEN the anchor widths above): every integer viewport
// width 100..2600, plus every 0.05 px from 596 to 604, through the real harness.js layout(). At every width:
//   tier        phone layout iff vw < 600 (observed as the size and margin it uses), the breakpoint exactly 600, no other cutoff
//   phone size  round(vw * 0.225) clamped 56..100 (the 56 floor is reached below ~249 px, the 100 cap above ~445 px)
//   desktop     round(vw * 0.168) clamped 106..129; square tiles (--zg-h equals --zg-size)
//   monotonic   inside a tier the size never shrinks as the width grows
//   margin      the first tile sits at max(side margin, row centred); side margin 16 phone / 24 desktop; a phone row that fits is kept 4 px inside the right edge
// (The coefficients 0.225 / 0.168 are the old check's formula claim, asserted here as the oracle every width must meet; a coefficient nudge that moves
//  no anchor width, e.g. 0.2251, fails at 331 px.)
{
  const widths = [];
  for (let vw = 100; vw <= 2600; vw++) widths.push(vw);
  for (let k = 59600; k <= 60400; k += 5) if (k % 100) widths.push(k / 100);
  widths.sort((a, b) => a - b);
  const bad = []; let prev = null, prevPhone = null; const counts = new Set();
  for (const vw of widths) {
    const r = runHarness(vw);
    const phone = vw < 600;
    counts.add(r.n);
    const want = phone ? Math.max(56, Math.min(100, Math.round(vw * 0.225))) : Math.round(Math.min(129, Math.max(106, vw * 0.168)));
    if (r.size !== want || r.sizeH !== want) bad.push(`${vw}: size ${r.size}/${r.sizeH} want ${want} (${phone ? 'phone' : 'desktop'} tier)`);
    if (phone ? (r.size < 56 || r.size > 100) : (r.size < 106 || r.size > 129)) bad.push(`${vw}: size ${r.size} outside the ${phone ? 'phone 56..100' : 'desktop 106..129'} clamp`);
    if (prev !== null && prevPhone === phone && r.size < prev) bad.push(`${vw}: size ${r.size} shrank from ${prev}`);
    const margin = phone ? 16 : 24, total = r.lastX - r.firstX + r.size;
    let wantX = Math.max(margin, (vw - total) / 2);
    if (phone && total <= vw - 8 && wantX + total > vw - 4) wantX = vw - 4 - total;
    if (!(Math.abs(r.firstX - wantX) < 0.16)) bad.push(`${vw}: first tile x ${r.firstX} want ${wantX} (side margin ${margin}, row ${total})`);
    prev = r.size; prevPhone = phone;
  }
  t(`sweep ${widths.length} widths (every integer 100..2600 + 0.05 steps 596..604) through harness.js: tier switches exactly at 600, size = clamp(round(vw*coef)), monotonic inside a tier, side margin 16 / 24`, bad.length === 0 && counts.size === 1);
  if (bad.length) console.log('     -> ' + bad.slice(0, 8).join('; ') + (bad.length > 8 ? ' ... +' + (bad.length - 8) : ''));
}

function trackEm(track, fs) {
  if (typeof track === 'object' && track && 'px' in track) return track.px / fs;
  return Number(track) || 0;
}

function textWidth(text, fs, trackingEm) {
  let units = 0;
  for (const ch of text) {
    if (!(ch in ADV)) throw new Error('no advance for ' + JSON.stringify(ch));
    units += ADV[ch];
  }
  return units / UPEM * fs + Math.max(0, text.length - 1) * trackingEm * fs;
}

function labelBox(size, pct) {
  const content = size - 2 * TILE_BORDER;
  const p = Number.isFinite(pct) ? pct : 94;
  return content * (p / 100);
}

// Titles as displayed: uppercase. Overflow is decided by the longest unbreakable word
// (wrapping at spaces is allowed). Tracking may tighten to 0 (fitTileLabels shrinks
// tracking first) but font-size must stay at the declared size.
function fitsWidth(title, fs, tracking, box) {
  const words = title.toUpperCase().split(/\s+/);
  const em0 = trackEm(tracking, fs);
  for (const w of words) {
    const atDeclared = textWidth(w, fs, em0);
    const atZero = textWidth(w, fs, 0);
    if (atDeclared > box && atZero > box) return { ok: false, word: w, width: atZero, box };
    // if only declared tracking overflows, tightening to 0 is enough
    if (atZero > box) return { ok: false, word: w, width: atZero, box };
  }
  return { ok: true };
}

const cases = [
  { name: 'phone 393', vw: 393, sc: 1.16, min: MIN_PHONE, decl: phoneDecl, pct: phonePct, track: phoneTrack },
  { name: 'desktop 700', vw: 700, sc: 0.96, min: MIN_DESK, decl: deskDecl, pct: deskPct, track: deskTrack },
  { name: 'desktop 1280', vw: 1280, sc: 0.96, min: MIN_DESK, decl: deskDecl, pct: deskPct, track: deskTrack }
];

t('parsed desktop .zg-label font-size: ' + deskDecl, !!deskDecl);
t('parsed phone .zg-label font-size: ' + phoneDecl, !!phoneDecl);

for (const c of cases) {
  const { size } = tileSize(c.vw);
  const fs = evalFontSize(c.decl, size);
  const okFs = Number.isFinite(fs) && fs + 1e-9 >= c.min;
  t(`${c.name}: tile size ${size}px, label font-size ${Number.isFinite(fs) ? fs.toFixed(2) : 'NaN'}px >= ${c.min}px`, okFs);
  if (!Number.isFinite(fs)) continue;
  const box = labelBox(size, c.pct);
  for (const title of LIVE_TITLES) {
    const fit = fitsWidth(title, fs, c.track, box);
    t(`${c.name}: ${JSON.stringify(title)} fits in ${box.toFixed(1)}px at ${fs.toFixed(2)}px (longest word, wrap at spaces ok)`,
      fit.ok);
    if (!fit.ok) {
      console.log(`     -> ${fit.word} is ${fit.width.toFixed(1)}px in a ${fit.box.toFixed(1)}px box`);
    }
  }
}

// Live titles still the three public apps: read from the imported widgets list.
const titles = widgets.map((w) => w.title);
for (const title of LIVE_TITLES) t('widgets.js still has ' + JSON.stringify(title), titles.includes(title));

console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
