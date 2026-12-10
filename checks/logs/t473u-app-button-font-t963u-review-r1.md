Reading additional input from stdin...
OpenAI Codex v0.166.0
--------
workdir: /workspace/website/checks-main-b-t963u-wt
model: gpt-6.2-sol
provider: openai
approval: never
sandbox: read-only
reasoning effort: none
reasoning summaries: none
session id: 01a25e14-0a51-70d0-997b-65d2da2e1bb9
--------
user
[BOT: WEBSITE] You are the independent reviewer of a converted site check (t963u). Judge the NEW check ONLY against the claims the OLD check made.

RUBRIC
1. List every assertion (claim) the OLD check made: each row / expect / PASS-FAIL condition, as a short numbered list O1, O2, ...
2. For each, answer: is that behavior still caught by the NEW check? yes/no, and name the NEW row (or the plant in the plants log that proves it is caught). A claim is "caught" if breaking the behavior would make the NEW check exit nonzero; the plants log is evidence of that.
3. Decorative values are NOT required: exact hex/px literals retyped from the owning module, comments, log wording, ordering. Do not fail the review for them.
4. New nice-to-have suggestions go under a heading OPTIONAL and never make the review FAIL.
5. Be strict about real behavior: a claim only "caught" by a weaker proxy (a string present, a file exists) when the old one measured the behavior is NOT caught.
6. Round: 1. Your output MUST end with exactly ONE final line, either:
   REVIEW PASS
   or
   REVIEW FAIL: <numbered list of old claims no longer caught, e.g. 1) O3 ... 2) O7 ...>
   Nothing after that line.

=== OLD CHECK (012b430:checks/t473u-app-button-font.mjs) ===
// t473u-app-button-font (Blake t472u/t473u): home-page app tile label text must be clearly
// legible on phone and desktop, in Zuniga Mission, without overflowing, clipping, or wrapping
// mid-word. Tile size, layout and the rest of the look stay unchanged. Labels may wrap at
// spaces (e.g. "Collaborative Projects" on two lines).
// Runs: Node (no browser; CSS + layout-formula source checks + Zuniga Mission v3 text-width
// estimate). Runtime < 1 s. Exits nonzero on fail.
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
const js = readFileSync(path.join(root, 'harness.js'), 'utf8');
const widgets = readFileSync(path.join(root, 'widgets.js'), 'utf8');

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

// Tile size formula must stay the same (do not enlarge tiles to make type fit).
t('phone tile size formula still vw * 0.225, clamp 56..100',
  /size\s*=\s*phone\s*\?\s*Math\.max\(\s*56\s*,\s*Math\.min\(\s*100\s*,\s*Math\.round\(\s*vw\s*\*\s*0\.225\s*\)\s*\)\s*\)/.test(js));
t('desktop tile size formula still vw * 0.168, clamp 106..129',
  /Math\.min\(\s*129\s*,\s*Math\.max\(\s*106\s*,\s*vw\s*\*\s*0\.168\s*\)\s*\)/.test(js));
// t640u predicates step MEASUREMENT CHANGE (tight; Blake via the parent 2:05 AM ET Dec 2; WEBSITE, Claude review pending): the
// breakpoint text may ALSO be `widthOnlyPhone(vw)`, but only when harness.js imports exactly `{ widthOnlyPhone }` from
// './shared/device.js', defines no widthOnlyPhone of its own, and that export (evaluated, not parsed) equals `v < 600` on a grid
// incl. 599 / 599.5 / 600 / 600.5 / NaN / +-Infinity. Same 600 px breakpoint, width only.
const bpOld = /const phone = vw < 600/.test(js) && /const margin = vw < 600 \? 16 : 24/.test(js);
const bpNew = await (async () => {
  if (!(/const phone = widthOnlyPhone\(vw\);/.test(js) && /const margin = widthOnlyPhone\(vw\) \? 16 : 24;/.test(js))) return false;
  if ((js.match(/import \{ widthOnlyPhone \} from '\.\/shared\/device\.js';/g) || []).length !== 1 || /function\s+widthOnlyPhone|widthOnlyPhone\s*=/.test(js)) return false;
  let D;
  try { D = await import(pathToFileURL(path.join(root, 'shared/device.js')).href); } catch (_) { return false; }
  if (typeof D.widthOnlyPhone !== 'function') return false;
  const grid = [NaN, -Infinity, Infinity, 0, 1, 320, 390, 393, 599, 599.5, 599.999, 600, 600.001, 600.5, 601, 768, 1024, 1280, 1920, 2560];
  for (let v = 0; v <= 2600; v += 0.5) grid.push(v);
  return grid.every((v) => D.widthOnlyPhone(v) === (v < 600));
})();
t('phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, evaluated equal to vw < 600)', bpOld || bpNew);

function tileSize(vw, nTiles, sc, sl = 0) {
  const phone = vw < 600;
  const margin = phone ? 16 : 24;
  let size = phone
    ? Math.max(56, Math.min(100, Math.round(vw * 0.225)))
    : Math.round(Math.min(129, Math.max(106, vw * 0.168)));
  const fit = Math.floor((vw - 2 * Math.max(margin, sl + margin) - (nTiles - 1) * 16) / (nTiles * (phone ? sc : 1)));
  if (size > fit) size = Math.max(phone ? 56 : 72, fit);
  return { size, phone };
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
  const { size, phone } = tileSize(c.vw, LIVE_TITLES.length, c.sc);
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

// Live titles still the three public apps (no ZP tile).
for (const title of LIVE_TITLES) {
  const re = new RegExp("title:\\s*'" + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'");
  t('widgets.js still has ' + JSON.stringify(title), re.test(widgets));
}

console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);

=== NEW CHECK (/workspace/website/checks-main-b-t963u-wt/checks/t473u-app-button-font.mjs) ===
// t473u-app-button-font (Blake t472u/t473u): home-page app tile label text must be clearly
// legible on phone and desktop, in Zuniga Mission, without overflowing, clipping, or wrapping
// mid-word. Tile size, layout and the rest of the look stay unchanged. Labels may wrap at
// spaces (e.g. "Collaborative Projects" on two lines).
// Runs: Node (no browser; CSS + the real harness.js layout run on a stub DOM + Zuniga Mission v3 text-width
// estimate). Runtime < 1 s. Exits nonzero on fail.
// t963u MEASUREMENT CHANGE: tile-size formula regexes (old :123, :125), the 'const phone = vw < 600' / margin text (old :127-142) and the
//   hand-copied tileSize() -> harness.js is imported and run on a stub DOM at each viewport width (its own boot -> layout()); the real
//   --zg-size it sets is asserted (phone 393 -> 88, desktop 700 -> 118, 1280 -> 129, the clamps, the 599/600 breakpoint, the row's side
//   margin 16/24 read from the first tile's translate) and is the size fed to the font-fit math. Live titles are read from widgets.js's export.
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

// Tile size must stay the same (do not enlarge tiles to make type fit): the real harness.js, run on a stub DOM, sets --zg-size.
let harnessN = 0;
async function runHarness(vw, search = '') {
  const mk = (tag) => {
    const e = { tagName: String(tag).toUpperCase(), style: { setProperty(k, v) { this[k] = v; }, removeProperty() {} }, dataset: {}, children: [],
      classList: { add() {}, remove() {}, contains: () => false, toggle() {} }, className: '', textContent: '', hidden: false, scrollWidth: 0, clientWidth: 0,
      appendChild(c) { e.children.push(c); return c; }, append(...c) { e.children.push(...c); }, prepend() {}, insertBefore(c) { e.children.push(c); return c; },
      setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }), remove() {}, focus() {}, blur() {}, contains: () => false, closest: () => null };
    return e;
  };
  const zgRoot = mk('div');
  globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
  globalThis.innerWidth = vw; globalThis.innerHeight = 800;
  globalThis.location = { search, href: 'http://localhost/' };
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  globalThis.getComputedStyle = () => ({ paddingLeft: '0px', paddingBottom: '0px', fontSize: '10px', letterSpacing: '0px' });
  globalThis.document = { readyState: 'complete', body: mk('body'), documentElement: mk('html'), fonts: { ready: Promise.resolve() },
    getElementById: (id) => (id === 'zg-root' ? zgRoot : null), createElement: mk, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
  await import(pathToFileURL(path.join(root, 'harness.js')).href + '?t473u=' + (++harnessN));   // boot() -> layout() runs on import
  const ring = zgRoot.children[0];
  const tiles = ring ? ring.children.filter((c) => String(c.className).includes('zg-tile')) : [];
  const px = parseFloat(zgRoot.style['--zg-size']);
  const firstX = tiles.length ? parseFloat((String(tiles[0].style.transform).match(/translate3d\(\s*(-?[0-9.]+)px/) || [])[1]) : NaN;
  return { size: px, sizeH: parseFloat(zgRoot.style['--zg-h']), firstX, n: tiles.length };
}
const sizeAt = {};
for (const vw of [200, 250, 300, 320, 350, 393, 440, 599, 599.5, 600, 600.5, 640, 700, 760, 800, 1280, 2000]) sizeAt[vw] = await runHarness(vw);
// phone: round(vw * 0.225) clamped 56..100; desktop: round(vw * 0.168) clamped 106..129 (values the visitor gets)
const WANT_SIZE = { 200: 56, 250: 56, 300: 68, 320: 72, 350: 79, 393: 88, 440: 99, 599: 100, 599.5: 100, 600: 106, 600.5: 106, 640: 108, 700: 118, 760: 128, 800: 129, 1280: 129, 2000: 129 };
for (const [vw, want] of Object.entries(WANT_SIZE)) {
  const r = sizeAt[vw];
  t('harness.js tile size at viewport ' + vw + ' px is ' + want + ' px (square, ' + r.sizeH + ' tall)', r.size === want && r.sizeH === want);
}
// phone / desktop breakpoint at 600 px width: the tile steps UP from 100 (phone clamp top) to 106 (desktop clamp bottom) exactly at 600
t('phone breakpoint: 599.5 px is phone (<= 100 px tile), 600 px is desktop (>= 106 px tile)', sizeAt[599.5].size === 100 && sizeAt[600].size === 106);
{
  // row side margin: 16 px on phone, 24 px on desktop, seen as the first tile's x when the row is wider than the viewport
  const p = await runHarness(320), d = await runHarness(600, '?selftest=1');
  t('row side margin on phone (320 px wide, row overflows): first tile at x = 16', p.firstX === 16);
  t('row side margin on desktop (600 px wide, 5 tiles overflow): first tile at x = 24 (tiles ' + d.n + ')', d.n === 5 && d.firstX === 24);
}
// the same breakpoint as the shared owner: widthOnlyPhone (shared/device.js), evaluated on a grid incl. 599 / 599.5 / 600 / 600.5 / NaN / +-Infinity
{
  let D = null;
  try { D = await import(pathToFileURL(path.join(root, 'shared/device.js')).href); } catch (_) { /* reported below */ }
  const grid = [NaN, -Infinity, Infinity, 0, 1, 320, 390, 393, 599, 599.5, 599.999, 600, 600.001, 600.5, 601, 768, 1024, 1280, 1920, 2560];
  for (let v = 0; v <= 2600; v += 0.5) grid.push(v);
  t('shared/device.js widthOnlyPhone(vw) equals vw < 600 on the grid (evaluated)', !!D && typeof D.widthOnlyPhone === 'function' && grid.every((v) => D.widthOnlyPhone(v) === (v < 600)));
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
  const size = sizeAt[c.vw].size;   // the real harness.js tile size at this width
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

// Live titles still the three public apps (read from the widgets.js export; the ZP tile is measured by its own checks).
const { widgets } = await import(pathToFileURL(path.join(root, 'widgets.js')).href);
for (const title of LIVE_TITLES) t('widgets.js still has ' + JSON.stringify(title), widgets.some((w) => w.title === title));

console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);

=== PLANTS LOG (/workspace/website/checks-main-b-t963u-wt/checks/logs/t473u-app-button-font-t963u-plants.log) ===
plant-1: OLD FAIL [FAIL phone tile size formula still vw * 0.225, clamp 56..100 | FAIL (1)]  ||  NEW FAIL [FAIL harness.js tile size at viewport 200 px is 56 px (square, 60 tall) | FAIL harness.js tile size at viewport 250 px is 56 px (square, 75 tall)]
plant-2: OLD FAIL [FAIL desktop tile size formula still vw * 0.168, clamp 106..129 | FAIL (1)]  ||  NEW FAIL [FAIL harness.js tile size at viewport 600 px is 106 px (square, 120 tall) | FAIL harness.js tile size at viewport 640 px is 108 px (square, 128 tall)]
plant-3: OLD FAIL [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, evaluated equal to vw < 600) | FAIL (1)]  ||  NEW FAIL [FAIL harness.js tile size at viewport 600 px is 106 px (square, 100 tall) | FAIL harness.js tile size at viewport 640 px is 
plant-4: OLD FAIL [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, evaluated equal to vw < 600) | FAIL (1)]  ||  NEW FAIL [FAIL row side margin on phone (320 px wide, row overflows): first tile at x = 16 | FAIL (1)]
plant-5: OLD FAIL [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, evaluated equal to vw < 600) | FAIL (1)]  ||  NEW FAIL [FAIL row side margin on desktop (600 px wide, 5 tiles overflow): first tile at x = 24 (tiles 5) | FAIL (1)]
plant-6: OLD FAIL [FAIL phone tile size formula still vw * 0.225, clamp 56..100 | FAIL (1)]  ||  NEW FAIL [FAIL harness.js tile size at viewport 599 px is 100 px (square, 110 tall) | FAIL harness.js tile size at viewport 599.5 px is 100 px (square, 110 tall)]
plant-7: OLD FAIL [FAIL phone 393: tile size 88px, label font-size 9.68px >= 14px | FAIL (1)]  ||  NEW FAIL [FAIL phone 393: tile size 88px, label font-size 9.68px >= 14px | FAIL (1)]
plant-8: OLD FAIL [FAIL widgets.js still has "Vinyl Vault" | FAIL (1)]  ||  NEW FAIL [FAIL widgets.js still has "Vinyl Vault" | FAIL (1)]
plant-9: OLD FAIL [FAIL phone tile size formula still vw * 0.225, clamp 56..100 | FAIL (1)]  ||  NEW PASS
plant-10: OLD FAIL [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, evaluated equal to vw < 600) | FAIL (1)]  ||  NEW PASS

legend: 1 harness.js:766 phone 0.225 -> 0.3 | 2 harness.js:766 desktop 0.168 -> 0.2 | 3 shared/device.js:61 vw < 600 -> 650 | 4 harness.js:759 phone margin 16 -> 12 | 5 harness.js:759 desktop margin 24 -> 20 | 6 harness.js:766 phone clamp 100 -> 110 | 7 harness.css:321 phone label 0.16 -> 0.11 | 8 widgets.js title 'Vinyl Vaults' | 9 HARMLESS harness.js reorder Math.min args | 10 HARMLESS harness.js const phone = !!widthOnlyPhone(vw)
behavior plants 1-8: NEW FAIL all 8. Harmless 9,10: OLD FAIL (source regex), NEW PASS. OLD = git HEAD version run from the plant dir as checks/t473u-app-button-font-OLD.mjs.
codex
I’ll compare each old assertion with the new rows and check whether the plants cover the full behavior each row claimed.
exec
/bin/bash -lc "sed -n '750,785p' harness.js" in /workspace/website/checks-main-b-t963u-wt
 succeeded in 33ms:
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
  // layout) they are ~102 x 102 px (the old clunky ones were 123 x 123). Lighter chrome stays (harness.css). Never below 56 px.
  // t948u: tiles keep this size; a row wider than the viewport scrolls (drag) instead of shrinking the tiles. The row bottom edge does not depend on the height (scale is about centre-bottom),
  // so the pad below still clears Explore.
  size = phone ? Math.max(56, Math.min(100, Math.round(vw * 0.225))) : Math.round(Math.min(129, Math.max(106, vw * 0.168))); // desktop mirrors CSS clamp
  sizeH = size;   // square everywhere (phone was 0.74 x the width in 6cf3945)
  root.style.setProperty('--zg-size', size + 'px');
  root.style.setProperty('--zg-h', sizeH + 'px');
  // home-v2 (Blake, 23 Nov 2026): the apps row is CENTERED horizontally and always sits ABOVE the centered "Explore the Guitar"
  // button (button top is ~64 px + safe-area above the bottom edge): bottom pad 110 on a portrait phone, 88 elsewhere (a 20+ px gap).
  // When the row is wider than the viewport it starts at the left margin and scrolls (maxScroll below).
  // phone portrait: pad 136 (was 110) lifts the slim row clear of Explore even with Blake's tiles.y = +42 / explore.y = -15.
  const pad = vh > vw ? (phone ? 136 : 110) : 88;
  const rowMin = Math.max(margin, sl + margin);
  const vwid = phone ? size * sc : size;   // visual tile width (phone: after tiles.s)
  const total0 = order.length * vwid + Math.max(0, order.length - 1) * GAP;
  rowX = Math.max(rowMin, (vw - total0) / 2);
  rowY = Math.max(0, vh - (sb + pad) - sizeH);
  const total = total0;
  maxScroll = Math.max(0, total - (vw - rowX * 2));
  if (scroll > maxScroll) scroll = maxScroll;
  render();
  fitTileLabels();
}

codex
1. **O1.** `.zg-label` uses `var(--zg-font-title)`. **Yes**, the same font-family row.
2. **O2.** `--zg-font-title` names Zuniga Mission. **Yes**, the same title-font row.
3. **O3.** Phone tile size follows `round(vw × 0.225)`, clamped to 56–100 px. **No.** The viewport rows and plants 1 and 6 catch the tested changes. A coefficient of `0.2251` preserves every sampled size while changing the tile from 74 to 75 px at 331 px.
4. **O4.** Desktop tile size follows `vw × 0.168`, clamped to 106–129 px and rounded by the layout. **No.** The viewport rows and plant 2 catch the tested change. A coefficient of `0.1681` preserves every sampled size while changing the tile from 123 to 124 px at 735 px.
5. **O5.** The harness uses the width-only `vw < 600` predicate for both phone layout and the 16/24 px margin choice. **No.** The breakpoint and margin rows catch plants 3–5, and the shared-helper row retains the old evaluation grid. The harness can still apply a local `vw < 599.75` cutoff with the shared helper unchanged, passing every harness sample while selecting desktop layout and margin at 599.9 px.
6. **O6.** Desktop `.zg-label` font-size declaration is found. **Yes**, the `parsed desktop` row.
7. **O7.** Phone `.zg-label` font-size declaration is found, with desktop fallback. **Yes**, the `parsed phone` row.
8. **O8.** At 393 px, the evaluated label font size is at least 14 px. **Yes**, the `phone 393` font-size row and plant 7.
9. **O9.** At 393 px, “Contact” fits by longest word at the declared size. **Yes**, the `phone 393` fit row for “Contact.”
10. **O10.** At 393 px, “Collaborative Projects” fits by longest word at the declared size. **Yes**, its `phone 393` fit row.
11. **O11.** At 393 px, “Vinyl Vault” fits by longest word at the declared size. **Yes**, its `phone 393` fit row.
12. **O12.** At 700 px, the evaluated label font size is at least 16 px. **Yes**, the `desktop 700` font-size row.
13. **O13.** At 700 px, “Contact” fits by longest word at the declared size. **Yes**, its `desktop 700` fit row.
14. **O14.** At 700 px, “Collaborative Projects” fits by longest word at the declared size. **Yes**, its `desktop 700` fit row.
15. **O15.** At 700 px, “Vinyl Vault” fits by longest word at the declared size. **Yes**, its `desktop 700` fit row.
16. **O16.** At 1280 px, the evaluated label font size is at least 16 px. **Yes**, the `desktop 1280` font-size row.
17. **O17.** At 1280 px, “Contact” fits by longest word at the declared size. **Yes**, its `desktop 1280` fit row.
18. **O18.** At 1280 px, “Collaborative Projects” fits by longest word at the declared size. **Yes**, its `desktop 1280` fit row.
19. **O19.** At 1280 px, “Vinyl Vault” fits by longest word at the declared size. **Yes**, its `desktop 1280` fit row.
20. **O20.** `widgets.js` contains the title “Contact.” **Yes**, the `widgets.js still has "Contact"` row checks the export.
21. **O21.** `widgets.js` contains the title “Collaborative Projects.” **Yes**, the `widgets.js still has "Collaborative Projects"` row checks the export.
22. **O22.** `widgets.js` contains the title “Vinyl Vault.” **Yes**, the corresponding export row and plant 8.

REVIEW FAIL: 1) O3 phone sizing can regress between sampled widths 2) O4 desktop sizing can regress between sampled widths 3) O5 the harness breakpoint and margin switch can drift between sampled widths
