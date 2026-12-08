#!/usr/bin/env node
/*
 * checks/proof-zp-light-pay.mjs (t727u / t728u on the pay-test branch, Blake: "only titles are supposed to be mission font - the rest is
 * times new roman. It's supposed to be light mode"; t728u: the COVER stays BLACK, the zp-member pages are LIGHT). Browser-free.
 * The rendered literal goal (fonts, colours, contrast in a phone browser) is tools/zp-theme-audit.mjs (--expect dark on the cover,
 * --expect light on the zp-member pages); this proof pins the source side:
 *   1. one owner: shared/zp-theme.js, tools/zp-theme-audit.mjs, tools/zp-theme-css.mjs are byte-identical to the landing branch (52003ab):
 *      sha256 pinned below; the surface map has landing = dark, pay = light; the light pay paper / ink / goldInk pass contrast.
 *   2. first paint: the cover's static <style id="zp-theme-tokens"> text === themeCss({surface:'landing'}) and theme-color === the dark
 *      paper; each zp-member page's node === themeCss({surface:'pay'}) and theme-color === the light paper (one node, one meta each).
 *      zp-landing.js calls installTheme(document, { surface: 'landing' }); zp-member.js calls installTheme(document, { surface: 'pay' })
 *      before anything else; installTheme on a page that already carries the node reuses it (no rewrite).
 *   3. no font / colour literal in the surface files outside shared/zp-theme.js (comments and the generated token node stripped):
 *      no 'Zuniga Mission' (except the cover's @font-face family name), no system-ui / sans-serif / Georgia / -apple-system / Segoe / Roboto,
 *      no dark literal (#000, #000000, rgba(0,0,0,..), rgb(0,0,0), #0b0b0e, #0a0a0d, rgba(14,14,18,..)), and no hex / rgb colour at all
 *      except the notebook MODEL colours (pad paper / lines / binding: listed exceptions, they mirror padSpec, not the theme).
 *   4. the title font only on title selectors (h1-h6, [data-zp-title], .zp-*title*), never on a button; the body / buttons / banner /
 *      book lines / Join buttons / Join error are var(--zp-font-body) = exactly 'Times New Roman', Times, serif.
 *   5. untouched: shared/stage.js, zuniga-philosophy/zp-scene.js and the home index.html are byte-identical to 8daf673 (the home stage
 *      default path and the black 3D studio); no window.__ in any ZP page / shared zp-* module.
 * Usage: node checks/proof-zp-light-pay.mjs [root]   (root: a tree to judge; default this worktree). Exit 0 PASS, 1 FAIL.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const rd = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch (_) { return ''; } };
const sha = (rel) => { try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex'); } catch (_) { return 'missing'; } };
const imp = async (rel) => { try { return await import(pathToFileURL(path.join(root, rel)).href); } catch (e) { return { __err: e }; } };

// ---------------- 1. one owner, byte-identical to the landing branch ----------------
const PINNED = {
  // pt880u RE-PIN (Blake Dec 8 2026: the brand oxblood tokens oxblood / oxbloodDeep / onOxblood / onButton move into shared/zp-theme.js, the one colour owner). Old pin 78ac70fcf52a088cd5a862705e6ad6875c4976032e2c0e3333e3f093e434ed21 = the landing copy 52003ab.
  // The landing worktree's copy must receive the same file at merge (proof-zp-light-chat compares it read-only).
  // pt880u r4 RE-PIN 2cae607f -> 298cd8cf: shared/zp-theme.js gained the submitBorder token (--zp-submit-border; dark = GOLD, cream = OXBLOOD) for the send button border.
  'shared/zp-theme.js': '298cd8cf551c6d6d270894af94e2bbc2657f6b84bf2f5da7d3f9afd9cb7938ac',
  'tools/zp-theme-audit.mjs': 'd5ed58a43c89a44b7b06074e2dc4ccdd55b4ce80e5ea9e8b6991fb25937645cb',
  'tools/zp-theme-css.mjs': '61852cd0f89acc5623b885f70fa14378f29a1851625e2d8f0511bdeae7ff3d8b',
};
for (const [f, h] of Object.entries(PINNED)) ok(`(1) ${f} is byte-identical to the landing copy (52003ab, sha256 ${h.slice(0, 12)}...)`, sha(f) === h, sha(f));
const TH = await imp('shared/zp-theme.js');
const th = !TH.__err;
ok('(1) shared/zp-theme.js imports in Node', th, th ? '' : String(TH.__err && TH.__err.message).slice(0, 120));
const L = th ? TH.themeFor('landing') : null, P = th ? TH.themeFor('pay') : null;
ok('(1) surface map: landing -> dark (the black cover), pay -> light (the zp-member pages)', th && TH.ZP_THEME.surfaces.landing === 'dark' && TH.ZP_THEME.surfaces.pay === 'light' && L.name === 'dark' && P.name === 'light');
ok("(1) font stacks: body exactly 'Times New Roman', Times, serif; title = 'Zuniga Mission' + the body stack", th && TH.ZP_FONT.body === "'Times New Roman', Times, serif" && TH.ZP_FONT.title === "'Zuniga Mission', 'Times New Roman', Times, serif");
ok('(1) pay is light: paper luminance >= 0.85, ink luminance <= 0.25, ink / inkMuted / goldInk / error >= 4.5:1 on the paper', th && TH.luminance(P.color.paper) >= 0.85 && TH.luminance(P.color.ink) <= 0.25 && ['ink', 'inkMuted', 'goldInk', 'error'].every((k) => TH.contrast(P.color[k], P.color.paper) >= 4.5),
  th ? ['ink', 'inkMuted', 'goldInk', 'error'].map((k) => k + ' ' + TH.contrast(P.color[k], P.color.paper).toFixed(2)).join(', ') : '');
ok('(1) landing stays dark: paper #000000, ink luminance > 0.6', th && L.color.paper === '#000000' && TH.luminance(L.color.ink) > 0.6);

// ---------------- 2. first paint (static token node + theme-color) and the one install path ----------------
const NODE_RE = /<style id="zp-theme-tokens">([\s\S]*?)<\/style>/g;
const PAGES = [['zuniga-philosophy/index.html', 'landing'], ['zp-member/mock-checkout/index.html', 'pay'], ['zp-member/success/index.html', 'pay'], ['zp-member/notes/index.html', 'pay']];
for (const [f, surface] of PAGES) {
  const html = rd(f);
  const nodes = [...html.matchAll(NODE_RE)];
  const metas = [...html.matchAll(/<meta name="theme-color" content="([^"]*)">/g)];
  const want = th ? TH.themeCss({ surface }) : null;
  ok(`(2) ${f}: exactly one <style id="zp-theme-tokens"> whose text === themeCss({surface:'${surface}'})`, nodes.length === 1 && !!want && nodes[0][1] === want, `${nodes.length} node(s)`);
  ok(`(2) ${f}: exactly one theme-color meta === the ${surface} paper (${th ? TH.themeFor(surface).color.paper : '?'})`, metas.length === 1 && th && metas[0][1] === TH.themeFor(surface).color.paper, metas.map((m) => m[1]).join(' '));
  const ix = html.indexOf('<style id="zp-theme-tokens">'), css = html.search(/<link rel="stylesheet"/);
  ok(`(2) ${f}: the token node comes before the page stylesheet (first paint has the tokens)`, ix > 0 && css > ix);
}
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');   // JS: block + line comments
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');                                        // CSS: block comments only (url(//...) kept)
const land = rd('zuniga-philosophy/zp-landing.js'), member = rd('zp-member/zp-member.js');
ok("(2) zp-landing.js: installTheme(document, { surface: 'landing' }) once, imported from ../shared/zp-theme.js", (strip(land).match(/installTheme\(document, \{ surface: 'landing' \}\)/g) || []).length === 1 && /import \{[^}]*installTheme[^}]*\} from '\.\.\/shared\/zp-theme\.js'/.test(land));
const mS = strip(member);
const iI = mS.indexOf("installTheme(document, { surface: 'pay' })");
ok("(2) zp-member.js: installTheme(document, { surface: 'pay' }) once, before the font load and the page logic", (mS.match(/installTheme\(document, \{ surface: 'pay' \}\)/g) || []).length === 1 && iI > 0 && iI < mS.indexOf('loadFont(') && iI < mS.indexOf('async function'));
if (th) {   // installTheme on a page that already carries the generated node: same node, no rewrite, theme-color = paper
  const mk = (tag) => ({ tagName: tag, id: '', attrs: {}, _t: '', set textContent(v) { this._t = v; this.writes = (this.writes || 0) + 1; }, get textContent() { return this._t; }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } });
  const node = mk('style'); node.id = TH.THEME_STYLE_ID; node._t = TH.themeCss({ surface: 'pay' }); node.writes = 0;
  const meta = mk('meta'); meta.attrs.name = 'theme-color'; meta.attrs.content = P.color.paper;
  const head = { firstChild: null, insertBefore() { throw new Error('should reuse'); }, appendChild() { throw new Error('should reuse'); } };
  const doc = { head, getElementById: (id) => (id === node.id ? node : null), querySelector: (s) => (/theme-color/.test(s) ? meta : null), createElement: mk };
  let r = null, err = '';
  try { r = TH.installTheme(doc, { surface: 'pay' }); } catch (e) { err = e.message; }
  ok('(2) installTheme(doc, {surface:"pay"}) on the static node: returns that node, 0 rewrites, theme-color stays the light paper', r === node && node.writes === 0 && meta.attrs.content === P.color.paper, err);
}

// ---------------- 3. no font / colour literal outside shared/zp-theme.js ----------------
const SURFACE_FILES = ['zuniga-philosophy/index.html', 'zuniga-philosophy/zp-landing.css', 'zuniga-philosophy/zp-landing.js', 'shared/zp-join.js', 'shared/zp-pay-config.js',
  'zp-member/zp-member.css', 'zp-member/zp-member.js', 'zp-member/mock-checkout/index.html', 'zp-member/success/index.html', 'zp-member/notes/index.html'];
// notebook MODEL colours (pad paper, ruled lines, margin, binding, edge, printed ink, paper grain): they mirror padSpec (zp-entrance.js),
// they are not page theme colours (the theme header lists them as exceptions). Exact values, per file; nothing else may appear.
const MODEL = {
  'zuniga-philosophy/zp-landing.css': ['#2a221d', '#f7e36b', '#86b0dc', '#d63c35', '#5b1e1c', '#efdf8e', '#d8c46a', '#7a2a27', '#3f1412'],
  'zuniga-philosophy/zp-landing.js': ['#fff6b8', '#c9b443'],
};
const clean = (f, s) => {
  let t = s.replace(NODE_RE, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<meta name="theme-color" content="[^"]*">/g, '');   // the node + meta are judged in (2)
  if (f.endsWith('.js')) t = strip(t);
  if (f.endsWith('.css')) t = stripCss(t).replace(/@font-face\s*\{[^}]*\}/g, '@font-face{}');   // the face's own family name is the one allowed literal (checked below)
  return t;
};
// review M3: the body stack itself (Times New Roman / serif) and generic families count as literals too (only zp-theme.js may type them)
const FONT_LIT = /Zuniga Mission|Times New Roman|\bTimes\b|system-ui|sans-serif|\bserif\b|monospace|cursive|fantasy|Georgia|-apple-system|Segoe UI|Roboto|Helvetica|Arial/;
const DARK_LIT = /#000\b|#000000\b|rgba?\(\s*0\s*,\s*0\s*,\s*0\b|#0b0b0e|#0a0a0d|rgba\(\s*14\s*,\s*14\s*,\s*18|0x000000\b/i;
// review M3: hex, rgb(a), hsl(a), oklch/oklab/lab/lch/color(), three.js 0xRRGGBB integers
const COLOR_LIT = /#[0-9a-f]{3,8}\b|rgba?\(\s*\d|hsla?\(|ok(?:lch|lab)\(|\blab\(|\blch\(|\bcolor\(|0x[0-9a-f]{6}\b/gi;
// review M3: named colours in a CSS value position (not inside a var(--zp-...) name: the lookbehind rejects '-gold')
const NAMED = /:[^;{}]*?(?<![-\w])(white|black|gr[ae]y|silver|gold|goldenrod|red|maroon|navy|ivory|beige|cream|wheat|khaki|tan|brown)(?![-\w])/i;
const cssOf = (f, t) => (f.endsWith('.css') ? t : f.endsWith('.html') ? [...t.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') + [...t.matchAll(/\bstyle="([^"]*)"/g)].map((m) => ':' + m[1]).join('\n') : '');
for (const f of SURFACE_FILES) {
  const src = rd(f);
  if (!src) { ok(`(3) ${f} exists`, false); continue; }
  const t = clean(f, src);
  const fl = t.match(FONT_LIT), dl = t.match(DARK_LIT), nm = NAMED.exec(cssOf(f, t));
  const bad = [...new Set((t.match(COLOR_LIT) || []).map((c) => c.toLowerCase()).filter((c) => !(MODEL[f] || []).includes(c)))];
  ok(`(3) ${f}: no font literal (Zuniga Mission / Times / serif / system-ui / sans-serif / Georgia / ...) outside zp-theme.js`, !fl, fl ? fl[0] : '');
  ok(`(3) ${f}: no dark literal (#000, rgba(0,0,0,..), #0b0b0e, 0x000000, ...)`, !dl, dl ? dl[0] : '');
  ok(`(3) ${f}: no colour literal (hex / rgb / hsl / oklch / 0x / named) except the listed notebook model colours`, bad.length === 0 && !nm, bad.concat(nm ? [nm[1]] : []).join(' '));
}
{
  // review L1: the cover's one allowed font literal, the @font-face family, must be the theme's title family
  const faces = [...stripCss(rd('zuniga-philosophy/zp-landing.css')).matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => (/font-family:\s*'([^']+)'/.exec(m[1]) || [])[1]);
  ok("(3) zp-landing.css: every @font-face family === ZP_FONT.titleFamily (the one allowed literal is the theme's own name)", th && faces.length >= 1 && faces.every((x) => x === TH.ZP_FONT.titleFamily), faces.join(' | '));
  ok('(3) zp-member.css: no @font-face of its own (the face is loaded by zp-member.js loadFont with ZP_FONT.titleFamily)', !/@font-face/.test(stripCss(rd('zp-member/zp-member.css'))));
}
const zmCss = rd('zp-member/zp-member.css');
ok('(3) zp-member.css: no --zpm-* colour variables left (one value, one file: the theme)', !!zmCss && !/--zpm-/.test(zmCss));

// ---------------- 4. title font only on titles; Times everywhere else ----------------
const rulesOf = (css) => [...stripCss(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
const TITLE_SEL = /^(h[1-6]|\[data-zp-title\]|\.zp-[\w-]*title[\w-]*)$/;
const J = await imp('shared/zp-join.js');
const joinCss = !J.__err && typeof J.joinCss === 'function' ? J.joinCss() : '';
{ // the Join CSS lives in a JS template string: judge the generated text too (named / any colour literal, font literal)
  const nm = NAMED.exec(joinCss), cl = joinCss.match(COLOR_LIT), fl = joinCss.match(FONT_LIT);
  ok('(3) shared/zp-join.js joinCss() output: no colour literal (hex / rgb / hsl / named) and no font literal', !!joinCss && !nm && !cl && !fl, [nm && nm[1], cl && cl[0], fl && fl[0]].filter(Boolean).join(' '));
}
for (const [f, css] of [['zuniga-philosophy/zp-landing.css', rd('zuniga-philosophy/zp-landing.css')], ['zp-member/zp-member.css', zmCss], ['shared/zp-join.js joinCss()', joinCss]]) {
  const rules = rulesOf(css);
  const tRules = rules.filter((r) => /--zp-font-title/.test(r.body));
  const badT = tRules.filter((r) => !r.sel.split(',').every((s) => TITLE_SEL.test(s.trim())));
  ok(`(4) ${f}: var(--zp-font-title) only on title selectors (h1-h6, [data-zp-title], .zp-*title*), never a button`, rules.length > 0 && badT.length === 0 && !tRules.some((r) => /btn|apply|join|banner|book|muted/.test(r.sel)), badT.map((r) => r.sel).join(' | '));
  const fams = rules.filter((r) => /font(-family)?\s*:/.test(r.body) && !/^@font-face/.test(r.sel));
  // review M3: every font-family value AND every font: shorthand must END in exactly var(--zp-font-body|title) (no family after or instead)
  const FAM_OK = /^var\(--zp-font-(body|title)\)$/;
  const badF = fams.filter((r) => [...r.body.matchAll(/(?:^|;)\s*(font-family|font)\s*:\s*([^;]+)/g)].some((m) => {
    const v = m[2].trim();
    if (m[1] === 'font-family') return !FAM_OK.test(v);
    const fam = /(var\(--zp-font-(?:body|title)\))\s*$/.exec(v);   // shorthand: size[/line-height] then the family last
    return !fam || /[a-z]\s*,|'|"/i.test(v.slice(0, fam.index));
  }));
  ok(`(4) ${f}: every font declaration is var(--zp-font-body) or var(--zp-font-title)`, badF.length === 0, badF.map((r) => r.sel + ' {' + r.body.trim().slice(0, 60) + '}').join(' | '));
}
const sel = (css, s) => rulesOf(css).filter((r) => r.sel.split(',').map((x) => x.trim()).includes(s)).map((r) => r.body).join(';');
ok('(4) zp-member.css: body, .zpm-btn, .zpm-banner, .zpm-book are var(--zp-font-body) (Times)', ['body', '.zpm-btn', '.zpm-banner', '.zpm-book'].every((s) => /font(-family)?:[^;]*var\(--zp-font-body\)/.test(sel(zmCss, s))));
ok('(4) zp-landing.css: body, .zp-copy-line, .zp-apply are var(--zp-font-body) (Times)', ['body', '.zp-copy-line', '.zp-apply'].every((s) => /font-family:\s*var\(--zp-font-body\)/.test(sel(rd('zuniga-philosophy/zp-landing.css'), s))));
ok('(4) shared/zp-join.js: .zp-join-btn and .zp-join-err are var(--zp-font-body) (Times); the Apply font is no longer copied (--zj-font gone)', /font-family:\s*var\(--zp-font-body\)/.test(sel(joinCss, '.zp-join-btn')) && /font:[^;]*var\(--zp-font-body\)/.test(sel(joinCss, '.zp-join-err')) && !/--zj-font/.test(rd('shared/zp-join.js')));
for (const [f] of PAGES.slice(1)) {
  const html = rd(f).replace(NODE_RE, '');
  const marked = [...html.matchAll(/<(\w+)[^>]*\bdata-zp-title\b[^>]*>([^<]*)</g)];
  ok(`(4) ${f}: [data-zp-title] is only the ZUNIGA PHILOSOPHY kicker`, marked.length === 1 && marked[0][2] === 'ZUNIGA PHILOSOPHY', marked.map((m) => m[2]).join(' | '));
}
ok("(4) zp-member.js: the title face family comes from ZP_FONT.titleFamily (no 'Zuniga Mission' string)", /loadFont\(\{ family: ZP_FONT\.titleFamily/.test(member) && !/Zuniga Mission/.test(strip(member)));

// ---------------- 5. untouched: home stage default, the 3D studio; no new globals ----------------
const UNTOUCHED = {
  'shared/stage.js': 'fd01376086e2bf35cf6d02247e70187c4ce6d5c00d513586acf4f0f1b9da1127',
  'zuniga-philosophy/zp-scene.js': '03d42895c9667ba126b3bec8770356f96869228e61a9b55dd977996908dfd823',
  'index.html': 'b0f6b0361a943edfe273019cf07da0923a6eed3d9ee40e2bc3d09cf2d4743450',
};
for (const [f, h] of Object.entries(UNTOUCHED)) ok(`(5) ${f} byte-identical to 8daf673 (home stage default path / black 3D studio unchanged)`, sha(f) === h, sha(f).slice(0, 12));
ok('(5) shared/zp-theme.js is not imported by shared/stage.js or zp-scene.js (the scene takes no theme)', !/zp-theme/.test(rd('shared/stage.js') + rd('zuniga-philosophy/zp-scene.js')));
const jsFiles = ['shared/zp-theme.js', 'shared/zp-join.js', 'zp-member/zp-member.js', 'zuniga-philosophy/zp-landing.js'];
const glob = jsFiles.filter((f) => /window\.__|globalThis\.__/.test(strip(rd(f))));
ok('(5) no window.__ / globalThis.__ in the theme, Join, member or landing modules', glob.length === 0, glob.join(' '));

console.log(fail ? `FAIL proof-zp-light-pay: ${pass} passed, ${fail} failed` : `PASS proof-zp-light-pay: ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
