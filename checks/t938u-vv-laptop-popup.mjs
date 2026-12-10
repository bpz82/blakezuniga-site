// t938u-vv-laptop-popup (Blake Dec 9 2026 7:32 PM ET, Chrome ~1024x640 laptop: "the pop up on laptop is way too small. have + fix that").
// Runs: Node 22+, NO browser, ~2 s. Exit 0 = PASS, 1 = FAIL.
// How it measures without a browser: the REAL CSS strings that apps/vinyl-vault/vinyl-vault.js and vault-community.js inject (the `const CSS = \`...\`` templates) are parsed here,
//   @media blocks are evaluated for a given viewport, the cascade (specificity, then source order, var() with inheritance, min()/max()/clamp()/calc() with px/vw/vh/%) is run for the
//   popup elements, and card width / cover side / title font / circle size come out as numbers. That is exact for these properties because they are declared sizes (the cover is a
//   square whose side is the card's inner width, or its first grid column). It does NOT lay out text, so it cannot prove "nothing wraps"; the operator's browser pass covers that.
//   A headless browser is therefore not needed for this check's claims and none is used.
// Protects: at 1280x800 and 1024x640 the popup card and cover are far bigger than on c34db01 (card 340px, cover 310px, title 17px, circles 44px), the cover fits the room under the
//   header (--vv-top) so the card does not need to scroll to show it, the circles / title / community controls scale up; at 390x844 (phone) card, cover, title font, circle size and the
//   community sizes are IDENTICAL to c34db01; the popup DOM order is unchanged (no wrapper elements); the open/close movement (vv-motion.js) measures live rects only.
// Thresholds (and why): card width >= 1.6x340 = 544px at both laptop sizes. Cover >= 1.6x310 = 496px at 1280x800 (room under a ~120px header is 800-120-32-42 = 606px, so 496 is
//   easy). At 1024x640 the room is only 640-120-32-42 = 446px, so a cover of 1.6x is IMPOSSIBLE without scrolling the cover out of view; the bar there is >= 1.35x = 419px AND it must
//   use at least 90% of the room (a "much bigger" cover that still fills the screen). Title font >= 1.25x (21.25px), circles >= 1.25x (55px) at both sizes.
// Evidence: checks/logs/t938u-before.log (c34db01, exit 1), checks/logs/t938u-after.log (exit 0).
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { install } from './lib/t921u-fake-dom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const t = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`); };
const read = (rel) => { try { return readFileSync(path.join(ROOT, rel), 'utf8'); } catch (_) { return ''; } };
const VVJS = read('apps/vinyl-vault/vinyl-vault.js'), COMM = read('apps/vinyl-vault/vault-community.js');
const cssOf = (src) => { const m = src.match(/const CSS = `([\s\S]*?)`;\n/); return m ? m[1].replace(/\$\{[^}]*\}/g, 'x') : ''; };

// ---------- mini CSS engine ----------
function parseSheet(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0, order = 0;
  const out = [];
  const block = (cond) => {
    while (i < css.length) {
      while (/\s/.test(css[i] || '')) i++;
      if (i >= css.length || css[i] === '}') return;
      const s = i;
      while (i < css.length && css[i] !== '{' && css[i] !== ';') i++;
      const head = css.slice(s, i).trim();
      if (css[i] === ';') { i++; continue; }
      i++;                                                       // past {
      if (head.startsWith('@media')) { block(cond.concat(head.slice(6).trim())); i++; continue; }
      if (head.startsWith('@')) { let d = 1; while (i < css.length && d) { if (css[i] === '{') d++; else if (css[i] === '}') d--; i++; } continue; }   // @keyframes / @supports: not evaluated
      const e = css.indexOf('}', i);
      const body = css.slice(i, e); i = e + 1;
      const decls = {};
      for (const part of body.split(';')) { const k = part.indexOf(':'); if (k > 0) decls[part.slice(0, k).trim()] = part.slice(k + 1).trim(); }
      for (const sel of head.split(',')) out.push({ sel: sel.trim(), decls, cond, order: order++ });
    }
  };
  block([]);
  return out;
}
function mediaOk(cond, vw, vh) {
  return cond.every((c) => c.split(/\s+and\s+/).every((f) => {
    const m = f.match(/^\(\s*([a-z-]+)\s*:\s*([\d.]+)px\s*\)$/);
    if (!m) return false;                                         // prefers-reduced-motion etc.: not matched
    const v = +m[2];
    return m[1] === 'min-width' ? vw >= v : m[1] === 'max-width' ? vw <= v : m[1] === 'min-height' ? vh >= v : m[1] === 'max-height' ? vh <= v : false;
  }));
}
// selector -> list of compounds with combinators; only .class, :not(.class), * are supported (anything else, e.g. :hover or ::after, never matches)
function parseSel(sel) {
  const toks = sel.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
  const parts = []; let comb = ' ';
  for (const tk of toks) {
    if (tk === '>') { comb = '>'; continue; }
    const c = { comb, cls: [], not: [], bad: false };
    let rest = tk;
    rest = rest.replace(/:not\(\.([\w-]+)\)/g, (_, k) => { c.not.push(k); return ''; });
    if (/[:\[#]|^[a-z]/i.test(rest.replace(/\.[\w-]+/g, ''))) c.bad = true;
    for (const m of rest.matchAll(/\.([\w-]+)/g)) c.cls.push(m[1]);
    parts.push(c); comb = ' ';
  }
  const spec = parts.reduce((n, c) => n + c.cls.length + c.not.length, 0);
  return { parts, spec };
}
const nodeMatches = (n, c) => !c.bad && c.cls.every((k) => n.has(k)) && c.not.every((k) => !n.has(k));
// chain: array of Set(class) from the root down to the element
function matches(parsed, chain) {
  const p = parsed.parts;
  const go = (pi, ci) => {
    if (pi < 0) return true;
    if (ci < 0) return false;
    if (!nodeMatches(chain[ci], p[pi])) return false;
    if (pi === 0) return true;
    if (p[pi].comb === '>') return go(pi - 1, ci - 1);
    for (let k = ci - 1; k >= 0; k--) if (go(pi - 1, k)) return true;
    return false;
  };
  return go(p.length - 1, chain.length - 1);
}
function computed(sheets, chain, vw, vh, inline = {}) {
  const rules = [];
  for (const sh of sheets) for (const r of sh.rules) if (mediaOk(r.cond, vw, vh)) rules.push(r);
  const cache = new Map();
  const cascade = (k) => {                                        // declarations of the element chain[0..k], with inherited custom properties
    if (cache.has(k)) return cache.get(k);
    const sub = chain.slice(0, k + 1), res = { vars: k > 0 ? { ...cascade(k - 1).vars } : {}, props: {} }, win = {};
    const mine = [];
    for (const r of rules) { const ps = parseSel(r.sel); if (matches(ps, sub)) mine.push({ r, spec: ps.spec }); }
    mine.sort((a, b) => a.spec - b.spec || a.r.order - b.r.order);
    for (const { r } of mine) for (const [p, v] of Object.entries(r.decls)) { if (p.startsWith('--')) res.vars[p] = v; else win[p] = v; }
    if (k === chain.length - 1) res.props = win;
    for (const [p, v] of Object.entries(inline)) if (k === chain.length - 2 && p.startsWith('--')) res.vars[p] = v;   // the .vv-pop's inline --vv-top
    cache.set(k, res);
    return res;
  };
  const top = cascade(chain.length - 1);
  return { props: top.props, vars: top.vars };
}
// value evaluator: px | vw | vh | % (of pct) | number, calc/min/max/clamp, var()
function evalLen(str, ctx) {
  const vars = ctx.vars;
  const sub = (s, depth = 0) => s.replace(/var\(\s*(--[\w-]+)\s*(?:,([^)]*))?\)/g, (_, k, fb) => (vars[k] !== undefined ? vars[k] : fb !== undefined ? fb : 'NaN'));
  let s = str; for (let d = 0; d < 8 && /var\(/.test(s); d++) s = sub(s);
  let p = 0;
  const ws = () => { while (s[p] === ' ') p++; };
  const num = () => {
    ws();
    const m = s.slice(p).match(/^(-?[\d.]+)(px|vw|vh|vmin|%)?/);
    if (!m) throw new Error('bad value ' + s.slice(p, p + 20) + ' in ' + str);
    p += m[0].length; const n = parseFloat(m[1]);
    return m[2] === 'vw' ? n * ctx.vw / 100 : m[2] === 'vh' ? n * ctx.vh / 100 : m[2] === 'vmin' ? n * Math.min(ctx.vw, ctx.vh) / 100 : m[2] === '%' ? n * ctx.pct / 100 : n;
  };
  const fn = (name) => {
    p += name.length + 1; const args = [];
    if (name === 'calc') { const v = sum(); ws(); p++; return v; }
    do { args.push(sum()); ws(); } while (s[p++] === ',');
    return name === 'min' ? Math.min(...args) : name === 'max' ? Math.max(...args) : Math.max(args[0], Math.min(args[1], args[2]));
  };
  const atom = () => { ws(); if (s[p] === '(') { p++; const v = sum(); ws(); p++; return v; } const m = s.slice(p).match(/^(calc|min|max|clamp)\(/); return m ? fn(m[1]) : num(); };
  const prod = () => { let v = atom(); for (;;) { ws(); if (s[p] === '*') { p++; v *= atom(); } else if (s[p] === '/') { p++; v /= atom(); } else return v; } };
  const sum = () => { let v = prod(); for (;;) { ws(); if (s[p] === '+' && s[p + 1] === ' ') { p++; v += prod(); } else if (s[p] === '-' && s[p + 1] === ' ') { p++; v -= prod(); } else return v; } };
  return sum();
}
const splitTop = (s) => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ' ' && !d) { if (cur) out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; };

const SHEETS = [{ rules: parseSheet(cssOf(VVJS)) }, { rules: parseSheet(cssOf(COMM)) }];
const S = (...c) => new Set(c);
function measure(vw, vh, top = 120) {
  const base = [S('vv'), S('vv-pop')];
  const inline = { '--vv-top': top + 'px' };
  const cs = (extra, o = {}) => computed(SHEETS, base.concat(extra), vw, vh, inline);
  const ctx = (c, pct) => ({ vars: c.vars, vw, vh, pct });
  const card = cs([S('vv-card')]);
  const popInner = vw - 32;                                       // .vv-pop padding 16px each side (no safe-area inset on a laptop / phone in these checks)
  const width = evalLen(card.props.width, ctx(card, popInner));
  const pads = splitTop(card.props.padding || '0').map((x) => evalLen(x, ctx(card, 0)));
  const padL = pads.length === 1 ? pads[0] : pads.length === 2 ? pads[1] : pads[1];
  const two = /grid/.test(card.props.display || '') && splitTop(card.props['grid-template-columns'] || '').length === 2;
  let cover = width - 2 * padL - 2;                               // 1px border each side
  if (two) cover = evalLen(splitTop(card.props['grid-template-columns'])[0], ctx(card, 0));
  const pad = pads[0];
  const title = cs([S('vv-card'), S('vv-t')]);
  const ico = cs([S('vv-card'), S('vv-actions'), S('vv-btn', 'vv-ico')]);
  const x = cs([S('vv-card'), S('vv-x')]);
  const cm = (cls) => cs([S('vv-card'), S('vv-cm'), S(...cls)]);
  const px = (c, p) => evalLen(c.props[p], ctx(c, 0));
  return {
    two, width, cover, padTop: pad, roomH: vh - top - 32, coverBox: cover + 2 * pad + 2,
    titleFont: px(title, 'font-size'), circle: px(ico, 'width'), circleH: px(ico, 'height'), svg: px(cs([S('vv-card'), S('vv-actions'), S('vv-btn', 'vv-ico'), S('vv-ico-svg')]).props ? ico : ico, 'width'),
    closeBtn: px(x, 'width'),
    cmFieldMin: px(cm(['vv-cm-field']), 'min-height'), cmBig: (() => { const c = cm(['vv-cm-big']); const m = c.props['font-size'] || (c.props.font || '').match(/\d+px/)?.[0]; return evalLen(m, ctx(c, 0)); })(),
    cmBody: (() => { const c = cm(['vv-cm-body']); const m = c.props['font-size'] || (c.props.font || '').match(/\d+px/)?.[0]; return evalLen(m, ctx(c, 0)); })(),
    cmSeg: px(cm(['vv-cm-seg']), 'height'), cmScore: px(cm(['vv-cm-s']), 'min-height'), cmCol: evalLen(splitTop(cm(['vv-cm-c']).props['grid-template-columns'])[0], ctx(cm(['vv-cm-c']), 0)),
    display: card.props.display || 'block',
  };
}

// c34db01 values (measured by this same engine on c34db01's CSS; also written here as plain numbers so the check says what "before" was)
const BEFORE = { width: 340, cover: 310, titleFont: 17, circle: 44, closeBtn: 40, cmFieldMin: 46, cmBig: 68, cmBody: 17, cmSeg: 14, cmScore: 42, cmCol: 34 };

const m390 = measure(390, 844), m1280 = measure(1280, 800), m1024 = measure(1024, 640);
const fmt = (m) => `card ${Math.round(m.width)}px, cover ${Math.round(m.cover)}px, title ${m.titleFont.toFixed(1)}px, circle ${m.circle.toFixed(0)}px, ${m.two ? 'two columns' : 'stacked'}`;
console.log('c34db01 : card 340px, cover 310px, title 17.0px, circle 44px, stacked');
console.log('390x844 : ' + fmt(m390)); console.log('1280x800: ' + fmt(m1280)); console.log('1024x640: ' + fmt(m1024));

// ---- phone: identical to c34db01 ----
t('390x844: card width is exactly the c34db01 value (340px)', m390.width === BEFORE.width, String(m390.width));
t('390x844: cover side is exactly the c34db01 value (310px)', m390.cover === BEFORE.cover, String(m390.cover));
t('390x844: title font, close button and circle buttons (width and height) are exactly the c34db01 values (17px, 40px, 44px x 44px)', m390.titleFont === 17 && m390.closeBtn === 40 && m390.circle === 44 && m390.circleH === 44, `${m390.titleFont}/${m390.closeBtn}/${m390.circle}x${m390.circleH}`);
t('390x844: community sizes are exactly the c34db01 values (field 46, big number 68, body 17, meter 14, scorer 42, avatar column 34)', m390.cmFieldMin === 46 && m390.cmBig === 68 && m390.cmBody === 17 && m390.cmSeg === 14 && m390.cmScore === 42 && m390.cmCol === 34, JSON.stringify([m390.cmFieldMin, m390.cmBig, m390.cmBody, m390.cmSeg, m390.cmScore, m390.cmCol]));
t('390x844: the card is still a plain block (stacked), not a grid', !m390.two && m390.display !== 'grid', m390.display);
for (const [w, h] of [[360, 640], [412, 915], [768, 1024], [844, 390], [896, 414]]) {
  const m = measure(w, h);
  t(`${w}x${h} (phone, tablet portrait, phone landscape): the popup is the c34db01 popup (card min(100%,340px), cover card-30, stacked)`, m.width === Math.min(w - 32, 340) && m.cover === Math.min(w - 32, 340) - 30 && !m.two && m.titleFont === 17 && m.circle === 44, fmt(m));
}

// ---- laptop / desktop: much bigger ----
for (const [name, m, coverMin, coverWhy] of [['1280x800', m1280, 1.6 * BEFORE.cover, '1.6x'], ['1024x640', m1024, 1.35 * BEFORE.cover, '1.35x (room-limited)']]) {
  t(`${name}: card is at least 1.6x the c34db01 width (>= 544px)`, m.width >= 1.6 * BEFORE.width, `${Math.round(m.width)}px = ${(m.width / BEFORE.width).toFixed(2)}x`);
  t(`${name}: cover side is at least ${coverWhy} the c34db01 cover (>= ${Math.round(coverMin)}px)`, m.cover >= coverMin, `${Math.round(m.cover)}px = ${(m.cover / BEFORE.cover).toFixed(2)}x`);
  t(`${name}: the cover and its padding fit in the room under the header (${m.roomH}px) so it is not scrolled out of view, and use at least 90% of it`, m.coverBox <= m.roomH && m.coverBox >= 0.9 * m.roomH, `${Math.round(m.coverBox)}px of ${m.roomH}px`);
  t(`${name}: the card fits the screen width (inside 16px popup padding)`, m.width <= (name === '1280x800' ? 1280 : 1024) - 32);
  t(`${name}: cover beside the details (two columns) and the details column is at least 300px wide`, m.two && m.width - m.cover - 70 >= 300, `details ${Math.round(m.width - m.cover - 70)}px`);
  t(`${name}: title font is at least 1.25x (>= 21.25px)`, m.titleFont >= 1.25 * BEFORE.titleFont, m.titleFont.toFixed(1) + 'px');
  t(`${name}: circle buttons are at least 1.25x (>= 55px), still square`, m.circle >= 1.25 * BEFORE.circle && m.circle === m.circleH, `${m.circle}x${m.circleH}`);
  t(`${name}: the close button and the community controls (field, big number, comment text, meter, scorer, avatar column) are bigger`, m.closeBtn > BEFORE.closeBtn && m.cmFieldMin > BEFORE.cmFieldMin && m.cmBig > BEFORE.cmBig && m.cmBody > BEFORE.cmBody && m.cmSeg > BEFORE.cmSeg && m.cmScore > BEFORE.cmScore && m.cmCol > BEFORE.cmCol);
}
t('1280x800 is bigger than 1024x640 (it scales with the viewport)', m1280.cover > m1024.cover && m1280.width > m1024.width && m1280.titleFont > m1024.titleFont && m1280.circle > m1024.circle);
const m1920 = measure(1920, 1080), m2560 = measure(2560, 1440);
t('1920x1080 and 2560x1440: bigger again but capped (cover <= 720px, card <= 100%), still fits the room', m1920.cover > m1280.cover && m1920.cover <= 720 && m2560.cover <= 720 && m1920.coverBox <= m1920.roomH && m2560.coverBox <= m2560.roomH, `${Math.round(m1920.cover)} / ${Math.round(m2560.cover)}`);
t('a taller header (--vv-top 200px) shrinks the cover so it still fits (1024x640)', (() => { const m = measure(1024, 640, 200); return m.coverBox <= m.roomH; })());

// ---- the CSS is added rules only: every old popup rule is still there, once ----
const OLD = ['.vv-card{position:relative;width:min(100%,340px);max-height:100%;overflow:auto;padding:14px 14px 16px;', '.vv-t{margin:12px 2px 0;font-size:17px;', '.vv-ico{flex:0 0 44px;width:44px;height:44px;min-height:44px;'];
t('the c34db01 popup rules are still in the CSS unchanged (card 340px, title 17px, circle 44px)', OLD.every((s) => VVJS.split(s).length === 2));
t('the laptop rules are inside ONE @media block with the condition (min-width:900px) and (min-height:520px) in vinyl-vault.js and the community module', VVJS.split('@media (min-width:900px) and (min-height:520px){').length === 2 && COMM.split('@media (min-width:900px) and (min-height:520px){').length === 2);
t('no new window globals and no JS size constants: vinyl-vault.js has no new "window." assignment and no 900 / 520 outside the CSS', !/window\.[A-Za-z_]+\s*=[^=]/.test(VVJS) && !/\b(900|520)\b/.test(VVJS.replace(cssOf(VVJS), '')));

// ---- DOM: no wrapper elements, same order; the movement measures live rects ----
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
try {
  const RECORDS_TXT = read('apps/vinyl-vault/records.json'), RECORDS = JSON.parse(RECORDS_TXT);
  Math.random = () => 0.37;
  const dom = install({});
  globalThis.fetch = async (url) => (String(url).endsWith('records.json') ? new Response(RECORDS_TXT, { status: 200, headers: { 'Content-Type': 'application/json' } }) : new Response('', { status: 404 }));
  const vv = await imp('apps/vinyl-vault/vinyl-vault.js');
  const host = new (dom.document.createElement('div').constructor)('div');
  const h = vv.mountVinylVault(host, { recordsUrl: 'https://blakezuniga.com/apps/vinyl-vault/records.json' });
  await tick();
  const rootEl = host.children.find((c) => c.tagName === 'DIV');
  const rec = RECORDS.find((r) => r.spotify && r.apple && r.youtube) || RECORDS[0];
  await rootEl.all((e) => e.has('vv-cell')).find((c) => c.all((e) => e.has('vv-a'))[0].textContent === rec.artist && c.all((e) => e.has('vv-b'))[0].textContent === rec.album).click();
  await tick(30);
  const card = rootEl.all((e) => e.has('vv-pop'))[0].children[0];
  const order = card.children.map((c) => (c.className || '').split(' ')[0] + (c.tagName === 'H3' ? '(h3)' : ''));
  t('popup card children are the same direct children in the same DOM order as before (cover, close, title, year, [track], actions, spin, [sign-in]), no wrapper element', order[0] === 'vv-cover' && order[1] === 'vv-x' && order[2] === 'vv-t(h3)' && order.indexOf('vv-actions') > 2 && card.children.every((c) => /^(vv-(cover|x|t|y|track|actions|btn|fb)|)$/.test((c.className || '').split(' ')[0])), order.join(' '));
  h.unmount();
} catch (e) { t('the popup builds on the DOM stand-in', false, String(e && e.message).slice(0, 200)); }
const MOTION = read('apps/vinyl-vault/vv-motion.js');
t('vv-motion.js is size-agnostic: it reads getBoundingClientRect() of cover / card at call time and holds no pixel size of the popup', /getBoundingClientRect/.test(MOTION) && !/\b(340|310|720|900|520)\b/.test(MOTION.replace(/\/\*[\s\S]*?\*\//g, '')));

console.log(fails ? `FAIL t938u-vv-laptop-popup (${fails} failing)` : 'PASS t938u-vv-laptop-popup');
process.exit(fails ? 1 : 0);
