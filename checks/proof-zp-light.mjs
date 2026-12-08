#!/usr/bin/env node
// proof-zp-light (t727u, Blake t727u Dec 3 2026 3:45 AM ET: "only titles are supposed to be mission font - the rest is times new
// roman"; t728u Dec 3 2026 5:09 AM ET, corrections (1)-(6): the cover and the Apply sheet are BLACK again, the welcome page, the email
// and the GIF on paper are LIGHT; one theme file, one dark and one light token set, and a surface map). Node, browser-free, < 3 s.
// The browser half of the literal goal is tools/zp-theme-audit.mjs (--expect dark|light per surface).
// Usage: node checks/proof-zp-light.mjs [--root <dir>]   Exit 0 PASS, 1 FAIL.
// Protects:
//  1. shared/zp-theme.js is the ONE owner: ZP_THEME frozen; surfaces === { landing: 'dark', apply: 'dark', welcome: 'light',
//     email: 'light', chat: 'light', pay: 'light' } (frozen); themes.dark and themes.light have the SAME token keys (color, mix, blob);
//     font.title / font.body exact. The dark values equal the 425fad4 look (literal table below): paper #000000, ink #f1e9e6,
//     inkStrong #ffffff, gold #ffc04d, pill / backdrop / sheet / blob strings as they were at HEAD.
//  2. Per surface: dark surfaces (landing, apply): paper luminance < 0.1, ink luminance > 0.75, contrast(paper, ink) >= 7, gold text,
//     muted text and the error colour >= 4.5 on paper, and the apply SHEET colours (every colour stop) < 0.1 luminance.
//     Light surfaces (welcome, email): paper and paperRaised >= 0.85, ink <= 0.15, contrast(paper, ink) >= 7, gold ink, soft/muted
//     text and the error colour >= 4.5 on paper and paperRaised. goldFill === GOLD_TITLE.color (gold-title.js) parity.
//  3. themeVars(surface) / themeCss({surface}) carry every --zp-* var for that surface with its colour-scheme; themeBlock(selector,
//     surface) scopes the same vars on a selector (the apply modal); installTheme(doc, {surface}) is idempotent per surface, switches the
//     surface, and adds no window / globalThis property; no DOM at import.
//  4. Surface files (landing, welcome, apply form, email, gold scene, hero): no dark or colour literal outside shared/zp-theme.js except
//     the EXCEPTIONS table (notebook model colours, each with its reason); no Georgia / Impact / Arial / system-ui / sans-serif font name;
//     'Zuniga Mission' only as a listed @font-face family; 'Times New Roman' only in the theme; no window.__ global.
//  5. The email renders (SAMPLE + both variants): every font-family is the title stack (headings only) or exactly the body stack or the
//     @font-face family; every colour is an email-theme colour; page and wrapper light; color-scheme light; the renderer fails closed.
//  6. Pages + the apply form read the theme: landing html/body + copy + Apply pill use var(--zp-*) of the dark set; the title font only on
//     title selectors; the welcome page installs the light welcome surface; the apply form scopes the apply vars on its dialog, its title
//     font only on title / success heading (the kicker was removed in t739u); every other text Times.
//  7. The stage: shared/stage.js and zp-scene.js are back at HEAD (no backdrop option; the home black studio untouched); the gold scene
//     reads the welcome paper from the theme.
// Fail-before: the t727u round 1 tree (and the 425fad4 snapshot) -> exit 1 (the dark surfaces / the surface map / the stage rows);
// pass-after -> exit 0. Logs: .t727u-notes/ (fail-before-zp-light-landing2.log / pass-after-zp-light-landing2.log).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
// t729u (round 3, Blake's review of the t728u tree): first paint is black from the static HTML (the theme text is inline in each page's
// <head>, generated from themeCss()), the theme-colour meta is back, the 425fad4 apply values are derived from git, not re-typed.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const imp = async (p) => { try { return await import(pathToFileURL(path.join(ROOT, p)).href + '?t=' + Date.now()); } catch (e) { return { __err: e }; } };

let fails = 0, count = 0;
// a crash inside a section is a FAIL (never a silent pass): the message is printed and the exit is 1
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log(`\nFAIL proof-zp-light: crashed`); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const section = (s) => console.log('\n--- ' + s);
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ');
const stripHtml = (s) => {
  // t729u: the generated token node and the theme-colour meta are NOT scanned as literals here: section 7 asserts each equals the theme's
  // own output (themeCss / themeFor(landing).color.paper), so a drifted value is caught there, not by a second copy of the literal.
  const pre = s.replace(/<style id="zp-theme-tokens">[\s\S]*?<\/style>/g, '<style id="zp-theme-tokens"></style>').replace(/<meta name="theme-color" content="[^"]*">/g, '');
  const noComments = pre.replace(/<!--(?!\[block:|\[\/block:)[\s\S]*?-->/g, ' ');
  return noComments.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/g, (_, a, b, c) => a + stripJs(b) + c).replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g, (_, a, b, c) => a + stripCss(b) + c);
};
const strip = (f, s) => (/\.css$/.test(f) ? stripCss(s) : /\.html$/.test(f) ? stripHtml(s) : stripJs(s));

const TITLE_STACK = "'Zuniga Mission', 'Times New Roman', Times, serif";
const BODY_STACK = "'Times New Roman', Times, serif";
const SURFACE_MAP = { landing: 'dark', apply: 'dark', welcome: 'light', email: 'light', chat: 'light', pay: 'light' };
// the 425fad4 dark look, as literals (the only place these may be typed outside the theme file: this proof). The gold translucents are
// (255,192,77) = #ffc04d, exactly what 425fad4's hexToRgba produced. The git-derived check below re-derives them from 425fad4 itself.
const DARK_AT_HEAD = {
  paper: '#000000', ink: '#f1e9e6', inkStrong: '#ffffff', goldFill: '#ffc04d', goldInk: '#ffc04d', inkSoft: '#e9e4d6',
  inkMuted: '#b9b3a4', error: '#ffb3a3',
};
const DARK_MIX_AT_HEAD = {
  pillBg: 'rgba(14,14,18,.58)', backdrop: 'rgba(5,5,7,.8)', backdropBlur: 'blur(8px)', sheetRing: 'rgba(255,192,77,0.26)',
  inputBg: 'rgba(255,255,255,.05)', inputBorder: 'rgba(255,192,77,0.3)', chipBg: 'rgba(255,192,77,0.12)', submitShadow: '0 10px 26px rgba(255,192,77,0.22)',
  focusRing: 'rgba(255,192,77,0.2)', sheetGlow: 'linear-gradient(90deg,transparent,#ffc04d,transparent)',
  submitBg: 'linear-gradient(135deg,#fff1bd 0%,#ffc04d 45%,#9c6d1c 100%)',
  pillBorder: 'rgba(255,255,255,.3)', pillHoverBorder: 'rgba(255,255,255,.85)', grainOpacity: '0.32',
};
// the 425fad4 apply-form values that are not in the mix table: read from git (no re-typed copy). Skipped with a SKIP line (not a FAIL)
// only where 425fad4 is not in the clone; the literal table above still applies everywhere.
const HEAD_OFFER = await (async () => {
  try {
    const src = execFileSync('git', ['-C', ROOT, 'show', '425fad4:shared/zp-access-offer.js'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zp-head-offer-'));
    const f = path.join(dir, 'zp-access-offer.js');
    fs.writeFileSync(f, src);
    return await import(pathToFileURL(f).href);
  } catch (_) { return null; }
})();
const COLOR_KEYS = ['paper', 'paperRaised', 'ink', 'inkStrong', 'formInk', 'inkSoft', 'inkMuted', 'rule', 'goldFill', 'goldInk', 'error', 'hint', 'onGold', 'oxblood', 'oxbloodDeep', 'onOxblood', 'onButton', 'shadow'];   // pt880u (Blake Dec 8): + the brand oxblood tokens the theme now owns (oxblood, oxbloodDeep, onOxblood, onButton)

// ---------------------------------------------------------------- 1. the theme: the one owner
section('1. shared/zp-theme.js (the one owner): surface map, dark + light token sets, fonts');
t('shared/zp-theme.js exists', exists('shared/zp-theme.js'));
const TH = await imp('shared/zp-theme.js');
const thOk = t('zp-theme.js imports in Node (pure ESM, no DOM at import)', !TH.__err && !!TH.ZP_THEME, TH.__err ? String(TH.__err.message) : '');
const Z = thOk ? TH.ZP_THEME : null;
// a tree without the per-surface themes is measured against its one token set (so each surface row still judges the colours it has)
const themeOf = (surface) => { const k = Z && Z.surfaces && Z.surfaces[surface]; return (Z && Z.themes && k && Z.themes[k]) || { color: (Z && Z.color) || {}, mix: {}, blob: [] }; };
if (thOk && !(Z.themes && Z.surfaces)) t('ZP_THEME carries the surface map and the dark + light themes', false, Z.themes ? 'no surfaces' : 'no themes');
if (thOk) {
  t('ZP_THEME, .font, .surfaces, .themes are frozen', Object.isFrozen(Z) && Object.isFrozen(Z.font) && Object.isFrozen(Z.surfaces) && Object.isFrozen(Z.themes));
  t('surfaces is exactly { landing: dark, apply: dark, welcome: light, email: light, chat: light, pay: light }', JSON.stringify(Z.surfaces) === JSON.stringify(SURFACE_MAP), JSON.stringify(Z.surfaces));
  t('font.title is exactly ' + TITLE_STACK, Z.font.title === TITLE_STACK, Z.font.title);
  t('font.body is exactly ' + BODY_STACK, Z.font.body === BODY_STACK, Z.font.body);
  t("font.titleFamily is 'Zuniga Mission' and font.title is derived from it", Z.font.titleFamily === 'Zuniga Mission' && Z.font.title.startsWith(`'${Z.font.titleFamily}'`));
  const D = themeOf('landing'), Lt = themeOf('welcome');
  t('both themes exist (dark, light) with the SAME token keys (color, mix, blob)', !!Z.themes && !!Z.themes.dark && !!Z.themes.light && ['color', 'mix', 'blob'].every((k) => JSON.stringify(Object.keys(D[k]).sort()) === JSON.stringify(Object.keys(Lt[k]).sort())) && Object.keys(D.color).every((k) => COLOR_KEYS.includes(k)) && ['oxblood', 'oxbloodDeep', 'onOxblood', 'onButton'].every((k) => k in D.color && k in Lt.color), D ? Object.keys(D.color).join(',') : 'no dark');
  t('every colour of both themes is a #rrggbb (the same keys)', !!D && Object.keys(D.color).every((k) => /^#[0-9a-f]{6}$/i.test(D.color[k]) && /^#[0-9a-f]{6}$/i.test(Lt.color[k])));
  t('the dark theme equals the 425fad4 look (paper #000000, ink #f1e9e6, gold #ffc04d, ...)', !!D && Object.entries(DARK_AT_HEAD).every(([k, v]) => (D.color[k] || '').toLowerCase() === v) && Object.entries(DARK_MIX_AT_HEAD).every(([k, v]) => (D.mix || {})[k] === v), (() => { const bad = Object.entries(DARK_AT_HEAD).filter(([k, v]) => (D.color[k] || '').toLowerCase() !== v).map(([k]) => k).concat(Object.entries(DARK_MIX_AT_HEAD).filter(([k, v]) => (D.mix || {})[k] !== v).map(([k]) => k)); return bad.join(',') || 'all equal'; })());
  t('the dark sheet is the 425fad4 gradient (rgba(26,26,33,.95) -> rgba(10,10,13,.97)) and the blob starts rgba(0,0,0,0.92)', !!D && (D.mix || {}).sheet === 'linear-gradient(180deg,rgba(26,26,33,.95),rgba(10,10,13,.97))' && !!D.blob && D.blob[0][1] === 'rgba(0,0,0,0.92)' && D.blob.length === 5);
  if (HEAD_OFFER && !!D) {
    // the 425fad4 values, DERIVED from git: its hexToRgba + brandGold (not re-typed here)
    const g = HEAD_OFFER.ZP_OFFER.brandGold, ga = (a) => HEAD_OFFER.hexToRgba(g, a);
    const want = { sheetRing: ga(.26), inputBorder: ga(.3), focusRing: ga(.2), chipBg: ga(.12), submitShadow: `0 10px 26px ${ga(.22)}`, sheetGlow: `linear-gradient(90deg,transparent,${g},transparent)`, submitBg: `linear-gradient(135deg,#fff1bd 0%,${g} 45%,#9c6d1c 100%)` };
    const bad = Object.keys(want).filter((k) => (D.mix || {})[k] !== want[k]);
    t('dark mix values = 425fad4, derived from git show 425fad4:shared/zp-access-offer.js (hexToRgba, brandGold)', bad.length === 0 && g.toLowerCase() === D.color.goldFill.toLowerCase(), bad.map((k) => `${k}: want ${want[k]} got ${(D.mix || {})[k]}`).join('; ') || 'all equal');
  } else {
    console.log('SKIP  dark mix values derived from git (425fad4 is not in this clone; the literal table above still applies)');
  }
  const L = TH.luminance, K = TH.contrast;
  const sheetLum = (css) => Math.max(...((css.match(/#[0-9a-f]{6}\b|rgba?\([^)]*\)/gi) || []).map((c) => { if (c.startsWith('#')) return L(c); const p = c.replace(/rgba?\(|\)/g, '').split(',').map(Number); return L('#' + p.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')); })));
  for (const s of ['landing', 'apply']) {
    const T = themeOf(s);
    t(`${s} (dark): paper luminance < 0.1, ink luminance > 0.75`, L(T.color.paper) < 0.1 && L(T.color.ink) > 0.75, `${L(T.color.paper).toFixed(3)} / ${L(T.color.ink).toFixed(3)}`);
    t(`${s} (dark): contrast(paper, ink) >= 7; gold text, muted text, error >= 4.5 on paper`, K(T.color.paper, T.color.ink) >= 7 && K(T.color.paper, T.color.goldInk) >= 4.5 && K(T.color.paper, T.color.inkMuted) >= 4.5 && K(T.color.paper, T.color.error) >= 4.5, `${K(T.color.paper, T.color.ink).toFixed(2)} ${K(T.color.paper, T.color.inkMuted).toFixed(2)}`);
  }
  {
    const sheet = (D.mix || {}).sheet || 'rgba(255,255,255,1)';
    t('apply sheet (dark): every colour stop of the sheet background < 0.1 luminance', sheetLum(sheet) < 0.1, sheetLum(sheet).toFixed(3));
  }
  for (const s of ['welcome', 'email']) {
    const T = themeOf(s);
    t(`${s} (light): paper and paperRaised luminance >= 0.85, ink <= 0.15`, L(T.color.paper) >= 0.85 && L(T.color.paperRaised) >= 0.85 && L(T.color.ink) <= 0.15, `${L(T.color.paper).toFixed(3)} / ${L(T.color.ink).toFixed(3)}`);
    t(`${s} (light): contrast(paper, ink) >= 7; gold ink, soft, muted text and error >= 4.5 on paper and paperRaised`, K(T.color.paper, T.color.ink) >= 7 && ['goldInk', 'inkSoft', 'inkMuted', 'error'].every((k) => K(T.color.paper, T.color[k]) >= 4.5 && K(T.color.paperRaised, T.color[k]) >= 4.5));
  }
  {
    // COMBINED MC (old bound: `color: 0x......` typed in shared/gold-title.js): the one value now lives in shared/site-gold.js SITE_GOLD
    // (read by gold-title.js as `color: SITE_GOLD`); the row follows the import and compares the same number.
    const gtSrc = stripJs(rd('shared/gold-title.js'));
    const gm = /\bcolor:\s*0x([0-9a-f]{6})\b/i.exec(gtSrc) || (/\bcolor:\s*SITE_GOLD\b/.test(gtSrc) ? /\bSITE_GOLD\s*=\s*0x([0-9a-f]{6})\b/i.exec(stripJs(rd('shared/site-gold.js'))) : null);
    t('gold parity: themes.dark / light color.goldFill equal GOLD_TITLE.color in shared/gold-title.js (the three.js mirror)', !!gm && '#' + gm[1].toLowerCase() === D.color.goldFill.toLowerCase() && '#' + gm[1].toLowerCase() === Lt.color.goldFill.toLowerCase(), gm ? '0x' + gm[1] : 'no color');
  }
  t('hexToInt derives a three.js number from one hex; luminance and contrast are WCAG', TH.hexToInt('#f8f5ee') === 0xf8f5ee && Math.abs(L('#ffffff') - 1) < 1e-9 && Math.abs(K('#000000', '#ffffff') - 21) < 1e-9);
  const src = stripJs(rd('shared/zp-theme.js'));
  t('zp-theme.js: no import, no window, no document at module level', !/\bimport\b/.test(src) && !/\bwindow\b/.test(src) && !/^\s*(document|globalThis\.document)\b/m.test(src));
}

// ---------------------------------------------------------------- 2. css vars, scoped block, installTheme
section('2. themeVars / themeCss / themeBlock / installTheme (per surface)');
if (thOk && !(typeof TH.themeVars === 'function' && typeof TH.themeBlock === 'function' && typeof TH.installTheme === 'function')) t('zp-theme.js exports themeVars(surface), themeCss({surface}), themeBlock(selector, surface), installTheme(doc, {surface})', false, 'missing export');
if (thOk && typeof TH.themeVars === 'function' && typeof TH.themeBlock === 'function' && typeof TH.installTheme === 'function') {
  const names = (vars) => Object.keys(vars).sort();
  const vL = TH.themeVars('landing'), vW = TH.themeVars('welcome');
  t('themeVars(surface) defines --zp-font-title, --zp-font-body and every colour + mix token of that surface', ['--zp-font-title', '--zp-font-body', '--zp-paper', '--zp-ink', '--zp-ink-strong', '--zp-gold-fill', '--zp-gold-ink', '--zp-pill-bg', '--zp-sheet', '--zp-backdrop', '--zp-shadow-soft'].every((v) => v in vL) && ['--zp-paper', '--zp-ink', '--zp-gold-fill', '--zp-ink-strong'].every((v) => v in vW));
  t('themeVars(landing) = the dark values (paper #000000, ink #f1e9e6); themeVars(welcome) = the light paper', vL['--zp-paper'] === '#000000' && vL['--zp-ink'] === '#f1e9e6' && vW['--zp-paper'] === Z.themes.light.color.paper);
  t('the var names are the same for every surface (one token set, two values)', JSON.stringify(names(vL)) === JSON.stringify(names(vW)));
  const cssL = TH.themeCss({ surface: 'landing' }), cssW = TH.themeCss({ surface: 'welcome', fontUrl: '/f.woff2' });
  t('themeCss(landing) is dark: color-scheme dark, :where(html) on black paper / ink / Times body', /color-scheme:dark/.test(cssL) && /:where\(html\)\{background:var\(--zp-paper\);color:var\(--zp-ink\);font-family:var\(--zp-font-body\);\}/.test(cssL) && cssL.includes('--zp-paper:#000000;'));
  t('themeCss(welcome) is light: color-scheme light; { fontUrl } emits the @font-face with the family from the theme', /color-scheme:light/.test(cssW) && cssW.includes(`@font-face{font-family:'${Z.font.titleFamily}';src:url('/f.woff2')`));
  const blk = TH.themeBlock('dialog.zpa-dialog', 'apply');
  t('themeBlock(selector, apply) scopes the apply (dark) vars on the selector: dialog.zpa-dialog{--zp-paper:#000000;...}', blk.startsWith('dialog.zpa-dialog{') && blk.includes('--zp-paper:#000000;') && blk.includes('--zp-ink:#f1e9e6;'));
  t('themeVars rejects an unknown surface (fails closed)', (() => { try { TH.themeVars('nope'); return false; } catch (_) { return true; } })());
  const mk = () => {
    const nodes = [];
    const head = { children: [], get firstChild() { return this.children[0] || null; }, insertBefore(n, ref) { const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(n); else this.children.splice(i, 0, n); nodes.push(n); }, appendChild(n) { this.children.push(n); nodes.push(n); } };
    const el = (tag) => ({ tag, id: '', attrs: {}, textContent: '', setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; } });
    return { head, nodes, createElement: el, getElementById: (id) => nodes.find((n) => n.id === id) || null, querySelector: (s) => (s === 'meta[name="theme-color"]' ? nodes.find((n) => n.tag === 'meta' && n.attrs.name === 'theme-color') || null : null) };
  };
  const before = new Set(Object.getOwnPropertyNames(globalThis));
  globalThis.window = {};
  const doc = mk();
  const a = TH.installTheme(doc, { surface: 'landing' }), b = TH.installTheme(doc, { surface: 'landing' });
  t('installTheme(landing) is idempotent: one <style id="zp-theme-tokens">, the same node twice, dark text', a === b && doc.head.children.filter((n) => n.tag === 'style').length === 1 && a.id === 'zp-theme-tokens' && a.textContent === TH.themeCss({ surface: 'landing' }));
  t('installTheme puts the token style FIRST in head and sets <meta name="theme-color"> to the landing paper (#000000)', doc.head.children[0] === a && doc.head.children.some((n) => n.tag === 'meta' && n.attrs.content === '#000000'));
  const c = TH.installTheme(doc, { surface: 'welcome' });
  t('installTheme(welcome) on the same page switches the token style to the light surface (one node, theme-color = light paper)', c === a && a.textContent === TH.themeCss({ surface: 'welcome' }) && doc.head.children.some((n) => n.tag === 'meta' && n.attrs.content === Z.themes.light.color.paper));
  delete globalThis.window;
  const after = Object.getOwnPropertyNames(globalThis).filter((k) => !before.has(k));
  t('installTheme adds no window / globalThis property', after.length === 0, after.join(','));
}

// ---------------------------------------------------------------- 3. surface files: literals
section('3. surface files: no font / colour literal outside shared/zp-theme.js (listed exceptions only)');
const ls = (d, re) => { try { return fs.readdirSync(path.join(ROOT, d)).filter((f) => re.test(f)).map((f) => d + '/' + f); } catch (_) { return []; } };
const SURFACES = [...ls('zuniga-philosophy', /\.(html|css|js)$/), 'zp-member/notes/index.html', 'zp-member/notes/zp-notes-page.js', 'shared/zp-library-ui.js', 'shared/zp-apply-form.js', ...ls('emails', /\.(html|mjs)$/), 'shared/gold-title-scene.js', 'shared/zp-hero.js', 'shared/zp-access-offer.js', 'shared/zp-access-prices.js'];
// EVERY colour / font literal allowed outside shared/zp-theme.js, with its reason (the report lists these as file:line).
const EXCEPTIONS = {
  'zuniga-philosophy/zp-entrance.js': { lits: ['#f7e36b', '#efdf8e', '#d8c46a', '#8b7d66', '#86b0dc', '#d63c35', '#5b1e1c'], why: 'notebook MODEL material colours (padSpec: the yellow legal pad object, its own owner; t560u pins them), not UI theme' },
  'zuniga-philosophy/zp-landing.js': { lits: ['#fff6b8', '#c9b443'], why: 'paper-tooth speckle painted into the notebook texture (model)' },
  'zuniga-philosophy/zp-fit.js': { lits: ['#2a221d'], why: 'PAD_TITLE.ink: the printed ink of the pad title (model; only when the gold title is off; t619u pins it)' },
  'zuniga-philosophy/zp-landing.css': { lits: ['#f7e36b', '#86b0dc', '#d63c35', '#5b1e1c', '#efdf8e', '#d8c46a', '#7a2a27', '#3f1412', '#2a221d'], why: 'the no-JS CSS notebook (.zp-pad-css defaults mirror padSpec; JS sets the same values) + its binding shading and printed ink (model)', fonts: ["'Zuniga Mission'"], fontWhy: 'static @font-face family name (asserted equal to ZP_THEME.font.titleFamily below)' },
};
const COLOR_RE = /(?<![&\w])#[0-9a-f]{3,8}\b|\brgba?\([^)]*\)|\b0x[0-9a-f]{6}\b/gi;
const DARK_RE = /#000\b|#000000\b|#0b0b0e|#121217|#17171d|#08080a|#2a2a31|#1a1205|rgba?\(\s*0\s*,\s*0\s*,\s*0\b|rgba?\(\s*14\s*,\s*14\s*,\s*18\b|rgb\(\s*8\s*,\s*4\s*,\s*3\s*\)|0x000000|0x0b0b0e/i;
const FONT_RE = /Georgia|Impact|Arial|Helvetica|system-ui|sans-serif|Segoe|Roboto|-apple-system|Verdana|Tahoma/i;
const listed = [];
for (const f of SURFACES) {
  if (!exists(f)) { t(f + ' exists', false); continue; }
  const raw = rd(f), code = strip(f, raw), ex = EXCEPTIONS[f] || { lits: [], fonts: [] };
  const dark = DARK_RE.exec(code);
  t(`${f}: no dark literal (the dark values live in zp-theme.js)`, !dark, dark ? dark[0] : '');
  const fm = FONT_RE.exec(code);
  t(`${f}: no Georgia / Impact / Arial / Helvetica / system-ui / sans-serif font name`, !fm, fm ? fm[0] : '');
  const mission = (code.match(/'Zuniga Mission'|"Zuniga Mission"|Zuniga Mission/g) || []).length, allowedMission = (ex.fonts || []).length;
  t(`${f}: no 'Zuniga Mission' literal (except a listed @font-face family)`, mission <= allowedMission, `${mission} hit(s)`);
  t(`${f}: no 'Times New Roman' literal (the body stack lives in zp-theme.js)`, !/Times New Roman/.test(code));
  const lits = [...new Set((code.match(COLOR_RE) || []).map((s) => s.toLowerCase().replace(/\s+/g, '')))];
  const bad = lits.filter((l) => !ex.lits.includes(l));
  t(`${f}: every colour literal is a listed exception (${ex.lits.length ? ex.why : 'none allowed'})`, bad.length === 0, bad.join(' '));
  for (const l of lits) { const i = raw.toLowerCase().indexOf(l); listed.push(`${f}:${i < 0 ? '?' : raw.slice(0, i).split('\n').length} ${l}`); }
  t(`${f}: no window.__ global`, !/window\.__/.test(code));
}
console.log('  remaining colour literals outside zp-theme.js (all listed exceptions): ' + (listed.join(', ') || 'none'));
{
  const css = rd('zuniga-philosophy/zp-landing.css');
  const ff = /@font-face\s*\{[^}]*font-family:\s*'([^']+)'/.exec(css);
  t('zp-landing.css static @font-face family equals ZP_THEME.font.titleFamily (the listed font exception)', !!Z && !!ff && ff[1] === Z.font.titleFamily, ff ? ff[1] : 'no @font-face');
  const tpl = rd('emails/zp-24h-access.html');
  t('email template @font-face family is the {{font_title_family}} token (no literal)', /@font-face\s*\{[^}]*font-family:\s*'\{\{font_title_family\}\}'/.test(tpl));
}

// ---------------------------------------------------------------- 4. the email (light)
section('4. the email: renders light, Times body, Mission titles only');
const RN = await imp('emails/zp-24h-access.render.mjs');
const TPL = rd('emails/zp-24h-access.html');
if (RN.__err || !thOk) t('renderer + theme import', false, RN.__err ? String(RN.__err.message) : 'no theme');
else {
  const E = themeOf('email');
  const themeColors = new Set(Object.values(E.color).map((c) => c.toLowerCase()));
  const outs = [['SAMPLE', RN.renderAccessEmail(TPL, RN.SAMPLE)], ...['access', 'invite'].map((v) => [v, RN.buildAccessEmail(TPL, v, RN.SAMPLE_APPLICANTS[0], { note: 'A short note.', testBanner: 'test@example.com' })])];
  for (const [name, html] of outs) {
    const fams = [...html.matchAll(/font-family:\s*([^;"]+?)\s*(?:;|")/g)].map((m) => m[1].trim());
    const badFam = fams.filter((f) => f !== TITLE_STACK && f !== BODY_STACK && f !== `'${Z.font.titleFamily}'`);
    t(`${name}: every font-family is the title stack, exactly ${BODY_STACK}, or the @font-face family`, fams.length > 10 && badFam.length === 0, badFam.join(' | ') || `${fams.length} declarations`);
    const titleUses = [...html.matchAll(/<(\w+)\b([^>]*)style="[^"]*font-family:\s*'Zuniga Mission', 'Times New Roman', Times, serif;/g)];
    t(`${name}: the title stack is used only on headings (h1-h6 or data-zp-title)`, titleUses.length >= 2 && titleUses.every((m) => /^h[1-6]$/i.test(m[1]) || /\bdata-zp-title\b/.test(m[2])), titleUses.map((m) => m[1]).join(','));
    const cols = [...new Set((html.match(/#[0-9a-f]{6}\b/gi) || []).map((c) => c.toLowerCase()))];
    t(`${name}: every colour in the output is an email-theme colour`, cols.length >= 5 && cols.every((c) => themeColors.has(c)), cols.filter((c) => !themeColors.has(c)).join(' '));
    const bodyBg = (/<body[^>]*background-color:\s*(#[0-9a-f]{6})/i.exec(html) || [])[1];
    const wrapBg = (/<table role="presentation" width="100%"[^>]*style="background-color:\s*(#[0-9a-f]{6});"\s*>\s*<tr>\s*<td align="center" style="padding: 0 0 40px 0;">/i.exec(html) || [])[1];
    t(`${name}: page (body) and wrapper backgrounds are light (luminance >= 0.85)`, !!bodyBg && !!wrapBg && TH.luminance(bodyBg) >= 0.85 && TH.luminance(wrapBg) >= 0.85, `${bodyBg} / ${wrapBg}`);
    const panelBgs = [...html.matchAll(/(?:background-color:\s*|bgcolor=")(#[0-9a-f]{6})/gi)].map((m) => m[1].toLowerCase());
    const darkPanels = panelBgs.filter((c) => TH.luminance(c) < 0.5 && c !== E.color.ink.toLowerCase());
    t(`${name}: no dark panel (every background >= 0.5 luminance, except the one ink button fill)`, darkPanels.length === 0, darkPanels.join(' '));
    t(`${name}: color-scheme light (no dark scheme meta)`, /<meta name="color-scheme" content="light">/.test(html) && !/content="dark"/.test(html));
    t(`${name}: no {{ left`, !/\{\{|\}\}/.test(html));
  }
  const S = RN.SAMPLE;
  t('renderer fills the email theme tokens from ZP_THEME (paper, ink, gold, fonts)', S.paper === E.color.paper && S.paper_raised === E.color.paperRaised && S.ink === E.color.ink && S.brand_gold === E.color.goldFill && S.gold_ink === E.color.goldInk && S.font_title === Z.font.title && S.font_body === Z.font.body && S.font_title_family === Z.font.titleFamily);
  const refuses = (vals, tpl = TPL) => { try { RN.renderAccessEmail(tpl, { ...S, ...vals }); return false; } catch (_) { return true; } };
  t('fails closed: a missing theme value (paper) throws', (() => { const v = { ...S }; delete v.paper; try { RN.renderAccessEmail(TPL, v); return false; } catch (_) { return true; } })());
  t('fails closed: a bad font value (quotes / braces / markup) throws', refuses({ font_body: "x;}</style><script>" }) && refuses({ font_title: 'a"b' }));
  t('fails closed: a bad colour (not #rrggbb) throws', refuses({ ink: 'black' }) && refuses({ paper: 'url(x)' }));
  t('fails closed: an unknown token throws', refuses({}, TPL + '{{nope}}'));
  const pre = rd('emails/zp-24h-access-preview.html');
  t("email preview page: installs the email (light) surface, chrome in var(--zp-*), body font var(--zp-font-body)", /installTheme\(document, \{ surface: 'email'/.test(pre) && /font-family:\s*var\(--zp-font-body\)/.test(pre));
}

// ---------------------------------------------------------------- 5. pages + the apply form read the theme
section('5. landing (dark), apply (dark), welcome (light): each reads its surface');
{
  const css = stripCss(rd('zuniga-philosophy/zp-landing.css'));
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
  const hb = rules.find((r) => /^html,\s*body$/.test(r.sel));
  t('landing html/body: background var(--zp-paper), color var(--zp-ink), font var(--zp-font-body)', !!hb && /background:\s*var\(--zp-paper\)/.test(hb.body) && /color:\s*var\(--zp-ink\)/.test(hb.body) && /font-family:\s*var\(--zp-font-body\)/.test(hb.body));
  const titleRules = rules.filter((r) => /var\(--zp-font-title\)/.test(r.body));
  t('landing: var(--zp-font-title) only on title selectors (.zp-copy-title, .zp-title-*)', titleRules.length >= 2 && titleRules.every((r) => r.sel.split(',').every((s) => /title/.test(s))), titleRules.map((r) => r.sel).join(' | '));
  const ap = rules.find((r) => r.sel === '.zp-apply');
  t('landing: the Apply button is Times (var(--zp-font-body)) on the dark pill (var(--zp-pill-bg)), ink-strong text', !!ap && /font-family:\s*var\(--zp-font-body\)/.test(ap.body) && /background:\s*var\(--zp-pill-bg\)/.test(ap.body) && /color:\s*var\(--zp-ink-strong\)/.test(ap.body) && !/Zuniga Mission|--zp-font-title/.test(ap.body));
  t('landing: the hero fades into the dark paper (var(--zp-paper), 24-64 px)', /#zp-hero::before\s*\{[^}]*transparent calc\(100% - \d+px\), var\(--zp-paper\)\)/.test(css));
  const land = stripJs(rd('zuniga-philosophy/zp-landing.js'));
  t("zp-landing.js installs the landing (dark) surface once, caught", /import \{ installTheme, themeFor \} from '\.\.\/shared\/zp-theme\.js'/.test(land) && (land.match(/installTheme\(document, \{ surface: 'landing' \}\)/g) || []).length === 1 && /try \{ installTheme/.test(land));
  // t729u (round 3): the theme-colour meta is BACK in the static head, and its content is the dark paper (first paint, JS off)
  const homeTc = /<meta name="theme-color" content="([^"]*)">/.exec(rd('zuniga-philosophy/index.html'));
  t("landing index.html: <meta name=\"theme-color\"> content === themeFor('landing').color.paper (the static head, no JS needed)", !!homeTc && !!thOk && homeTc[1].toLowerCase() === themeOf('landing').color.paper.toLowerCase(), homeTc ? homeTc[1] : 'missing');
  // t787u RE-TARGET (the welcome page is gone; the notes page is the member landing page and uses the same LIGHT surface). Old row: installTheme(welcome, fontUrl) + inline h1 title rule.
  // New row (same intent: a light page, paper / ink from vars, the title face only on h1 / [data-zp-title]): zp-member.js installs a light surface (pay = welcome values),
  // zp-member.css paints background:var(--zp-paper), and the title face is used only on h1 and [data-zp-title] selectors there.
  const w = rd('zp-member/zp-member.js'), wcss = rd('zp-member/zp-member.css');
  const notesTitleRules = wcss.replace(/\/\*[\s\S]*?\*\//g, '').split('}').filter((b) => /var\(--zp-font-title\)/.test(b)).map((b) => b.split('{')[0].trim());
  t("notes page: zp-member.js installs a light surface (pay, same values as welcome); css paints var(--zp-paper); the title face only on h1 / [data-zp-title]", /installTheme\(document, \{ surface: 'pay' \}\)/.test(w) && Z.surfaces.pay === 'light' && /background:\s*var\(--zp-paper\)/.test(wcss) && notesTitleRules.length >= 1 && notesTitleRules.every((x) => /^(h1, \[data-zp-title\]|h1|\[data-zp-title\])$/.test(x)), notesTitleRules.join(' | '));
  const formRaw = rd('shared/zp-apply-form.js'), form = stripJs(formRaw);
  t("apply form: scopes the apply (dark) theme on its dialog (themeBlock) and reads ZP_THEME only; no ZP_OFFER colour", /themeBlock\('dialog\.zpa-dialog', 'apply'\)/.test(form) && /import \{ themeBlock \} from '\.\/zp-theme\.js'/.test(form) && !/ZP_OFFER\.(brandGold|cream|dark)/.test(form));
  const cssLines = form.split('\n').filter((l) => /^\.|^dialog/.test(l.trim()));
  const titled = cssLines.filter((l) => /var\(--zp-font-title\)/.test(l)).map((l) => l.trim().split('{')[0]);
  t('apply form: the title font only on .zpa-title, .zpa-done h3', titled.length === 2 && ['.zpa-title', '.zpa-done h3'].every((s) => titled.includes(s)), titled.join(' | '));
  t('apply form: buttons, inputs, labels, chip are the body font (var(--zp-font-body))', ['.zpa-sheet button', '.zpa-input', '.zpa-use', '.zpa-submit'].every((s) => cssLines.some((l) => l.trim().startsWith(s + '{') && /var\(--zp-font-body\)/.test(l))));
  t('apply form (t739u): no kicker: no .zpa-kicker element / CSS, no COPY.kicker, no data-zp-title left', !/zpa-kicker|COPY\.kicker|kicker:|data-zp-title/.test(form));
  t('apply form (t739u): .zpa-title is centered with SYMMETRIC horizontal padding (no one-sided padding-right)', /\.zpa-title\{[^}]*text-align:center/.test(form) && /\.zpa-title\{[^}]*padding:0 44px/.test(form) && !/\.zpa-title\{[^}]*padding-right/.test(form));
  t('apply form: the dark sheet is the apply token set (var(--zp-sheet), backdrop var(--zp-backdrop))', /background:var\(--zp-sheet\)/.test(form) && /background:var\(--zp-backdrop\)/.test(form));
  // t729u (round 3): the apply sheet is value-for-value 425fad4 except typography and the missing price line: hairline 1px, chip 15px
  t('apply form: the sheet hairline is 1px (425fad4 :60) and the chip font is 15px (425fad4 :81)', /\.zpa-sheet::before\{[^}]*height:1px;/.test(form) && /\.zpa-use\{[^}]*font:15px\s/.test(form), (/\.zpa-sheet::before\{[^}]*height:(\d+)px/.exec(form) || [])[1] + 'px hairline; ' + ((/\.zpa-use\{[^}]*font:(\d+)px/.exec(form) || [])[1] || '?') + 'px chip');
}

// ---------------------------------------------------------------- 7. first paint: the theme is inline in each page's head (black cover with JS off)
section('7. first paint: each page head carries the generated token text (themeCss), no gold typo, the JS-off audit exists');
if (thOk && typeof TH.themeCss === 'function') {
  const styleText = (html) => { const m = /<style id="zp-theme-tokens">([\s\S]*?)<\/style>/.exec(html); return m ? m[1] : null; };
  const WELCOME_FONT = '../../' + Z.font.titleFile;   // the welcome page's relative font url (the same string on both sides)
  const home = rd('zuniga-philosophy/index.html');
  const homeCss = styleText(home);
  t('landing index.html: a static <style id="zp-theme-tokens"> whose text === themeCss({surface:"landing"}) byte for byte', homeCss !== null && homeCss === TH.themeCss({ surface: 'landing' }), homeCss === null ? 'missing' : (homeCss === TH.themeCss({ surface: 'landing' }) ? 'equal' : 'differs: regenerate with tools/zp-theme-css.mjs --surface landing --splice zuniga-philosophy/index.html'));
  const iStyle = home.indexOf('<style id="zp-theme-tokens">'), iLink = home.indexOf('<link rel="stylesheet" href="zp-landing.css">'), iHeadEnd = home.indexOf('</head>');
  t('landing index.html: the token style is in <head> BEFORE the zp-landing.css link (one style node, no paint before the tokens)', iStyle > 0 && iStyle < iLink && iLink < iHeadEnd && (home.match(/<style id="zp-theme-tokens">/g) || []).length === 1);
  t('landing index.html: the <noscript> pad fallback is in the static markup (JS off still shows the pad)', /<noscript>[\s\S]*class="zp-fallback"[\s\S]*<\/noscript>/.test(home));
  // t787u RE-TARGET (welcome page gone): the notes page carries a static token style equal to the LIGHT surface text (no fontUrl: zp-member.js loads the title face
  // through shared/assets.js loadFont, so installTheme reuses the node), and zp-member.js installs that same surface. Old rows: welcome static node with fontUrl; FONT_URL.
  const wel = rd('zp-member/notes/index.html');
  const welCss = styleText(wel);
  t('notes index.html: a static token style whose text === themeCss({surface:"welcome"}) (the light surface; also === themeCss({surface:"pay"}))', welCss !== null && welCss === TH.themeCss({ surface: 'welcome' }) && welCss === TH.themeCss({ surface: 'pay' }), welCss === null ? 'missing' : 'differs');
  t('notes page: zp-member.js installTheme reuses that node (surface pay) and takes no fontUrl (the face loads through loadFont)', /installTheme\(document, \{ surface: 'pay' \}\)/.test(rd('zp-member/zp-member.js')) && /loadFont\(\{ family: ZP_FONT\.titleFamily/.test(rd('zp-member/zp-member.js')));
  const pre = rd('emails/zp-24h-access-preview.html');
  const preCss = styleText(pre);
  t('email preview: a static token style whose text === themeCss({surface:"email"})', preCss !== null && preCss === TH.themeCss({ surface: 'email' }));
  const zsrc = stripJs(rd('shared/zp-theme.js'));
  const goldMix = [...Object.values(themeOf('landing').mix), ...Object.values(themeOf('welcome').mix)].join(' ');
  const goldRgba = [...goldMix.matchAll(/rgba?\(\s*255\s*,\s*(\d+)\s*,\s*77\b/g)].map((m) => m[1]);
  t('gold translucents are built from GOLD: zp-theme.js has no re-typed 255,g,77 channel literal; every gold rgba reads 255,192,77 (#ffc04d)', !/\b255\s*,\s*\d+\s*,\s*77\b/.test(zsrc) && goldRgba.length >= 5 && goldRgba.every((v) => v === '192'), `${goldRgba.length} gold rgba, g = ${[...new Set(goldRgba)].join(',') || 'none'}`);
  t('tools/zp-theme-audit.mjs has the JavaScript-disabled pass (--no-js)', /'--no-js'/.test(rd('tools/zp-theme-audit.mjs')) && /setScriptExecutionDisabled/.test(rd('tools/zp-theme-audit.mjs')));
  t('tools/zp-theme-css.mjs is the generator (prints themeCss text, --splice writes the one style node)', /themeCss/.test(rd('tools/zp-theme-css.mjs')) && /--splice/.test(rd('tools/zp-theme-css.mjs')));
}

// ---------------------------------------------------------------- 6. the stage: HEAD unchanged, the gold scene reads the theme
section('6. stage: shared/stage.js and zp-scene.js back at HEAD (no backdrop), the gold scene reads the welcome paper');
{
  const stSrc = stripJs(rd('shared/stage.js')), scene = stripJs(rd('zuniga-philosophy/zp-scene.js'));
  t('shared/stage.js has no backdrop option (round 1 light backdrop removed: byte-identical to HEAD)', !/backdrop|applyBackdrop/.test(rd('shared/stage.js')));
  t('zp-scene.js has no ZP_BACKDROP and no theme import (black landing stage as HEAD)', !/ZP_BACKDROP|zp-theme/.test(scene) && /sharedStage\(renderer, scene, camera, focus, \{ mobile: !!mobile, post: false, pixelRatio: \(\) => pixelRatioFor\(mobile\), deps: \{ THREE \} \}\)/.test(scene));
  const home = rd('index.html');
  const call = (/const STAGE = setupStage\(([\s\S]*?)\);/.exec(home) || [])[1] || '';
  t('home call site (index.html) passes no backdrop', call.length > 0 && !/backdrop/.test(call));
  const gold = stripJs(rd('shared/gold-title-scene.js'));
  t('GOLD_SCENE.background reads the welcome (light) paper from the theme (WELCOME = themeFor(welcome))', /background:\s*WELCOME\.color\.paper/.test(gold) && /const WELCOME = themeFor\('welcome'\)/.test(gold));
}

console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-light: ${count - fails}/${count} checks passed`);
process.exit(fails ? 1 : 0);
