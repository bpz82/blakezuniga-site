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
session id: 01a25e80-679d-7691-a5ea-313ae3f21c21
--------
user
[BOT: WEBSITE] You are the independent reviewer of a converted site check (t963u). Judge the NEW check ONLY against the claims the OLD check made.

RUBRIC
1. List every assertion (claim) the OLD check made: each row / expect / PASS-FAIL condition, as a short numbered list O1, O2, ...
2. For each, answer: is that behavior still caught by the NEW check? yes/no, and name the NEW row (or the plant in the plants log that proves it is caught). A claim is "caught" if breaking the behavior would make the NEW check exit nonzero; the plants log is evidence of that.
3. Decorative values are NOT required: exact hex/px literals retyped from the owning module, comments, log wording, ordering. Do not fail the review for them.
4. New nice-to-have suggestions go under a heading OPTIONAL and never make the review FAIL.
5. Be strict about real behavior: a claim only "caught" by a weaker proxy (a string present, a file exists) when the old one measured the behavior is NOT caught.
6. Round: 2. Your output MUST end with exactly ONE final line, either:
   REVIEW PASS
   or
   REVIEW FAIL: <numbered list of old claims no longer caught, e.g. 1) O3 ... 2) O7 ...>
   Nothing after that line.

=== OLD CHECK (fb29421:checks/t473u-app-button-font.mjs) ===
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
// t965u review-b1 (ChatGPT): a finite grid alone accepts e.g. `vw < 600 || vw === 2601`; the helper's body must also read exactly `return vw < 600;`.
const bpBody = (() => { try { return /export function widthOnlyPhone\(vw\) \{\s*return vw < 600;\s*\}/.test(readFileSync(path.join(root, 'shared/device.js'), 'utf8')); } catch (_) { return false; } })();
// t965u review-r2 (ChatGPT): no other binding of the name may shadow the import (e.g. a destructured parameter default): in comment-stripped
// harness.js the name appears exactly once in the import and otherwise only as the call `widthOnlyPhone(vw)` (4 sites today).
const jsCode = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
const bpUses = (() => { const all = jsCode.match(/\bwidthOnlyPhone\b/g) || []; const calls = jsCode.match(/\bwidthOnlyPhone\(vw\)/g) || []; const imp = jsCode.match(/import \{ widthOnlyPhone \} from '\.\/shared\/device\.js';/g) || []; return imp.length === 1 && calls.length >= 4 && all.length === calls.length + 1 && !/\\u\{?[0-9a-fA-F]/.test(jsCode.replace(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g, '')); })();   // t965u review-r3: no unicode-escaped identifier outside strings (it would hide a shadowing binding from the name count)
t('phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, body exactly `return vw < 600;`, evaluated equal to vw < 600, and never shadowed)', bpOld || (bpNew && bpBody && bpUses));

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

=== PLANTS LOG (/workspace/website/checks-main-b-t963u-wt/checks/logs/t473u-app-button-font-t963u-plants.log) ===

=== ROUND 2 (R1/PREV = the version in HEAD before round 2: for t468u the round-1 conversion; for t473u the launch original, because the round-1 t473u conversion was dropped by the rebase; NEW = round-2 file) ===
plant-1: R1/PREV FAIL(exit 1) [FAIL phone tile size formula still vw * 0.225, clamp 56..100 | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL sweep 2653 widths (every integer 100..2600 + 0.05 steps 596..604) through harness.js: tier switches exactly at 600, size = clamp(round(vw*coef)), monotonic inside a tier, side margin 16 / 24 | FAIL (1)]
   (harness.js: phone coefficient 0.225 -> 0.2251 (no anchor width moves; 331 px 74 -> 75))
plant-2: R1/PREV FAIL(exit 1) [FAIL desktop tile size formula still vw * 0.168, clamp 106..129 | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL sweep 2653 widths (every integer 100..2600 + 0.05 steps 596..604) through harness.js: tier switches exactly at 600, size = clamp(round(vw*coef)), monotonic inside a tier, side margin 16 / 24 | FAIL (1)]
   (harness.js: desktop coefficient 0.168 -> 0.1681 (735 px 123 -> 124))
plant-3: R1/PREV FAIL(exit 1) [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, body exactly `return vw < 600;`, evaluated equal to vw < 600, and never shadowed) | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL sweep 2653 widths (every integer 100..2600 + 0.05 steps 596..604) through harness.js: tier switches exactly at 600, size = clamp(round(vw*coef)), monotonic inside a tier, side margin 16 / 24 | FAIL (1)]
   (harness.js: harness.js local phone cutoff 599.75 (size tier) instead of the shared 600)
plant-4: R1/PREV FAIL(exit 1) [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, body exactly `return vw < 600;`, evaluated equal to vw < 600, and never shadowed) | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL sweep 2653 widths (every integer 100..2600 + 0.05 steps 596..604) through harness.js: tier switches exactly at 600, size = clamp(round(vw*coef)), monotonic inside a tier, side margin 16 / 24 | FAIL (1)]
   (harness.js: harness.js side-margin cutoff 599.75)
plant-5: R1/PREV FAIL(exit 1) [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, body exactly `return vw < 600;`, evaluated equal to vw < 600, and never shadowed) | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL sweep 2653 widths (every integer 100..2600 + 0.05 steps 596..604) through harness.js: tier switches exactly at 600, size = clamp(round(vw*coef)), monotonic inside a tier, side margin 16 / 24 | FAIL (1)]
   (harness.js: phone side margin 16 -> 17)
plant-6: R1/PREV FAIL(exit 1) [FAIL phone tile size formula still vw * 0.225, clamp 56..100 | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL tile size at 17 anchor widths (56..100 below 600, 106..129 from 600) = 200:56 240:56 320:72 360:81 393:88 430:97 445:100 599:100 599.5:100 600:106 601:106 630:106 700:118 768:129 1024:129 1280:129 1920:129 | FAIL sw]
   (harness.js: phone floor 56 -> 50 (only below 249 px))
plant-7: R1/PREV FAIL(exit 1) [FAIL desktop tile size formula still vw * 0.168, clamp 106..129 | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL tile size at 17 anchor widths (56..100 below 600, 106..129 from 600) = 200:56 240:56 320:72 360:81 393:88 430:97 445:100 599:100 599.5:100 600:106 601:106 630:106 700:118 768:129 1024:129 1280:129 1920:129 | FAIL sw]
   (harness.js: desktop cap 129 -> 130)
plant-8: R1/PREV FAIL(exit 1) [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, body exactly `return vw < 600;`, evaluated equal to vw < 600, and never shadowed) | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL shared/device.js widthOnlyPhone(vw) === (vw < 600) on every integer -10..10000, every 0.01 up to 3000, NaN, +-Infinity (first miss at 2601) | FAIL (1)]
   (shared/device.js: widthOnlyPhone exception at 2601)
plant-9: R1/PREV FAIL(exit 1) [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, body exactly `return vw < 600;`, evaluated equal to vw < 600, and never shadowed) | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL shared/device.js widthOnlyPhone(vw) === (vw < 600) on every integer -10..10000, every 0.01 up to 3000, NaN, +-Infinity (first miss at 599.75) | FAIL sweep 2653 widths (every integer 100..2600 + 0.05 steps 596..604) ]
   (shared/device.js: widthOnlyPhone cutoff 599.75)
plant-10: R1/PREV FAIL(exit 1) [FAIL desktop 700: tile size 118px, label font-size 11.80px >= 16px | FAIL desktop 1280: tile size 129px, label font-size 12.90px >= 16px]  ||  NEW FAIL(exit 1) [FAIL desktop 700: tile size 118px, label font-size 11.80px >= 16px | FAIL desktop 1280: tile size 129px, label font-size 12.90px >= 16px]
   (harness.css: label font-size shrunk below the 14 px phone minimum)
plant-11: R1/PREV FAIL(exit 1) [FAIL widgets.js still has "Vinyl Vault" | FAIL (1)]  ||  NEW FAIL(exit 1) [FAIL widgets.js still has "Vinyl Vault" | FAIL (1)]
   (widgets.js: Vinyl Vault title changed)
plant-12: R1/PREV FAIL(exit 1) [FAIL phone breakpoint still vw < 600 (t640u predicates: or widthOnlyPhone(vw) from shared/device.js, body exactly `return vw < 600;`, evaluated equal to vw < 600, and never shadowed) | FAIL (1)]  ||  NEW PASS
   (shared/device.js: HARMLESS comment after widthOnlyPhone body)
plant-13: R1/PREV PASS  ||  NEW PASS
   (harness.js: HARMLESS whitespace in the phone formula)
codex
1. **O1** `.zg-label` uses `var(--zg-font-title)` — **Yes.** The same CSS assertion remains.
2. **O2** `--zg-font-title` is `Zuniga Mission` — **Yes.** The same CSS assertion remains.
3. **O3** Phone tile size follows `round(vw * 0.225)`, clamped to 56–100 — **No, partially caught.** The sweep catches the coefficient and floor changes in plants 1 and 6. A width-dependent change to the multiplier at 331.25 px can alter the tile size and pass every sampled width. The old formula assertion rejects that change.
4. **O4** Desktop tile size follows `round(vw * 0.168)`, clamped to 106–129 — **No, partially caught.** The sweep catches the coefficient and cap changes in plants 2 and 7. A width-dependent change to the multiplier at 735.25 px can alter the tile size and pass every sampled width. The old formula assertion rejects that change.
5. **O5** Phone tier and 16/24 px side margins switch at exactly 600 px using width alone. The helper path requires the imported, unshadowed `widthOnlyPhone` with an unconditional `vw < 600` comparison — **No, partially caught.** The layout sweep and helper row catch plants 3–5 and 8–9. A helper exception at 599.973 px passes both grids, and the layout sweep can miss a shadowed predicate that differs only at an unsampled width. The helper row also loses isolated mismatches at `NaN` and `0` because it treats the recorded failing input as a truth value.
6. **O6** Desktop `.zg-label` font-size declaration is found — **Yes.** `parsed desktop .zg-label font-size`.
7. **O7** Phone `.zg-label` font-size declaration is found, with desktop fallback allowed — **Yes.** `parsed phone .zg-label font-size`.
8. **O8** Declared phone label size at 393 px is at least 14 px — **Yes.** The `phone 393` font-size row.
9. **O9** `Contact` fits at 393 px — **Yes.** The `phone 393` fit row for `Contact`.
10. **O10** `Collaborative Projects` fits at 393 px with wrapping at spaces allowed — **Yes.** The `phone 393` fit row for `Collaborative Projects`.
11. **O11** `Vinyl Vault` fits at 393 px with wrapping at spaces allowed — **Yes.** The `phone 393` fit row for `Vinyl Vault`.
12. **O12** Declared desktop label size at 700 px is at least 16 px — **Yes.** The `desktop 700` font-size row, confirmed by plant 10.
13. **O13** `Contact` fits at 700 px — **Yes.** The `desktop 700` fit row for `Contact`.
14. **O14** `Collaborative Projects` fits at 700 px with wrapping at spaces allowed — **Yes.** The `desktop 700` fit row for `Collaborative Projects`.
15. **O15** `Vinyl Vault` fits at 700 px with wrapping at spaces allowed — **Yes.** The `desktop 700` fit row for `Vinyl Vault`.
16. **O16** Declared desktop label size at 1280 px is at least 16 px — **Yes.** The `desktop 1280` font-size row, confirmed by plant 10.
17. **O17** `Contact` fits at 1280 px — **Yes.** The `desktop 1280` fit row for `Contact`.
18. **O18** `Collaborative Projects` fits at 1280 px with wrapping at spaces allowed — **Yes.** The `desktop 1280` fit row for `Collaborative Projects`.
19. **O19** `Vinyl Vault` fits at 1280 px with wrapping at spaces allowed — **Yes.** The `desktop 1280` fit row for `Vinyl Vault`.
20. **O20** `widgets.js` contains the `Contact` title — **Yes.** The `widgets.js still has "Contact"` row checks the imported list.
21. **O21** `widgets.js` contains the `Collaborative Projects` title — **Yes.** The `widgets.js still has "Collaborative Projects"` row checks the imported list.
22. **O22** `widgets.js` contains the `Vinyl Vault` title — **Yes.** The `widgets.js still has "Vinyl Vault"` row checks the imported list, confirmed by plant 11.

REVIEW FAIL: 1) O3 Phone sizing formula can regress at unsampled widths. 2) O4 Desktop sizing formula can regress at unsampled widths. 3) O5 Breakpoint and helper regressions can escape the sampled widths, and isolated NaN or zero mismatches can pass.
