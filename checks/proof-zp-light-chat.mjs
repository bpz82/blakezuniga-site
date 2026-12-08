#!/usr/bin/env node
// checks/proof-zp-light-chat.mjs (t727u, Blake t727u/t728u: "only titles are supposed to be mission font - the rest is times new roman.
// It's supposed to be light mode"). Browser-free proof for the chat page /zp-chat/: the page is LIGHT, the ONE theme owns every font
// stack and colour, and the title is the only Zuniga Mission text. The browser pass is tools/zp-theme-audit.mjs --expect light.
// Usage: node checks/proof-zp-light-chat.mjs [root]     (default: this worktree; exit 0 = PASS, 1 = FAIL)
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.resolve(HERE, '..'));
const LANDING = '/workspace/website/preview-zp-landing-t640u';   // the landing worktree (read-only), when present
// the pinned owners (landing commit 1a33dc6): the theme, the audit tool, the token generator
const PIN = Object.freeze({
  // pt880u RE-PIN (Blake Dec 8 2026: the brand oxblood tokens move into shared/zp-theme.js). Old pin (the landing owner 1a33dc6) 78ac70fcf52a088cd5a862705e6ad6875c4976032e2c0e3333e3f093e434ed21.
  // pt880u r4 RE-PIN 2cae607f -> 298cd8cf: shared/zp-theme.js gained the submitBorder token (--zp-submit-border; dark = GOLD, cream = OXBLOOD) for the send button border.
  'shared/zp-theme.js': '298cd8cf551c6d6d270894af94e2bbc2657f6b84bf2f5da7d3f9afd9cb7938ac',
  // COMBINED MC (old pin 3b4b9311..., the chat copy = the landing copy minus the t733u --fill option): the combined tree carries the landing's
  // copy byte for byte (0a50763, with --fill); the pin moves to that file's sha256. Same owner, same file, no looser rule.
  'tools/zp-theme-audit.mjs': 'd5ed58a43c89a44b7b06074e2dc4ccdd55b4ce80e5ea9e8b6991fb25937645cb',
  'tools/zp-theme-css.mjs': '61852cd0f89acc5623b885f70fa14378f29a1851625e2d8f0511bdeae7ff3d8b',
});

let pass = 0;
const failures = [];
function expect(id, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${id}`); }
  else { failures.push(id); console.log(`FAIL ${id}${detail ? ': ' + detail : ''}`); }
}
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const has = (rel) => fs.existsSync(path.join(ROOT, rel));
const read = (rel) => (has(rel) ? fs.readFileSync(path.join(ROOT, rel), 'utf8') : '');   // a missing file reads as empty: its rows FAIL

// colour literals: hex, rgb()/rgba()/hsl()/hsla(), and the words black / white (a colour in CSS or JS is one value in shared/zp-theme.js)
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\s*\(|(?<![\w-])(?:black|white)(?![\w-])/;
const FORBIDDEN_FONT = /Zuniga Mission|Georgia|system-ui|sans-serif/i;
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const stripHtmlComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/^\s*\/\/.*$/, '')).join('\n');

const TOKEN_NODE = /<style id="zp-theme-tokens">([\s\S]*?)<\/style>/;
const META_THEME = /<meta name="theme-color" content="([^"]*)">/;

// ---------------------------------------------------------------- 1. the one owner, byte for byte
for (const rel of Object.keys(PIN)) {
  const f = path.join(ROOT, rel);
  expect(`1 ${rel} present and sha256 is the pinned landing owner (${PIN[rel].slice(0, 12)})`, fs.existsSync(f) && sha(f) === PIN[rel], fs.existsSync(f) ? sha(f) : 'missing');
  const lf = path.join(LANDING, rel);
  // pt880u: the landing worktree still holds the OLD theme (78ac70fcf52a088cd5a862705e6ad6875c4976032e2c0e3333e3f093e434ed21) until this change is merged there. So for shared/zp-theme.js ONLY the landing copy must be exactly the old pin or the new pin (no third content); once merged it equals ours.
  if (fs.existsSync(lf)) expect(`1 ${rel} equals the landing worktree file (read-only compare)${rel === 'shared/zp-theme.js' ? ' (pt880u: or the landing copy is still exactly the pre-oxblood owner, to be updated at merge)' : ''}`, fs.existsSync(f) && (sha(f) === sha(lf) || (rel === 'shared/zp-theme.js' && sha(lf) === '78ac70fcf52a088cd5a862705e6ad6875c4976032e2c0e3333e3f093e434ed21' && sha(f) === PIN[rel])), fs.existsSync(lf) ? sha(lf) : '');
}

// ---------------------------------------------------------------- 2. the theme: light for the chat, colours that read on paper
let T = null, Z = null, themeOk = false;
try {
  Z = await import(pathToFileURL(path.join(ROOT, 'shared/zp-theme.js')).href);
  themeOk = true;
} catch (e) { expect('2 shared/zp-theme.js imports', false, String(e.message).split('\n')[0]); }
if (themeOk) {
  T = Z.themeFor('chat');
  const c = T.color;
  expect("2 surfaces.chat is 'light' (the chat is paper, not the black cover)", Z.ZP_THEME.surfaces.chat === 'light' && T.name === 'light');
  expect('2 paper is light (luminance >= 0.85) and is not black', Z.luminance(c.paper) >= 0.85 && c.paper.toLowerCase() !== '#000000', c.paper);
  expect('2 ink is dark (luminance <= 0.25)', Z.luminance(c.ink) <= 0.25, c.ink);
  expect('2 body text on paper >= 4.5:1', Z.contrast(c.ink, c.paper) >= 4.5 && Z.contrast(c.ink, c.paperRaised) >= 4.5);
  expect('2 muted small print on paper and on the raised card >= 4.5:1', Z.contrast(c.inkMuted, c.paper) >= 4.5 && Z.contrast(c.inkMuted, c.paperRaised) >= 4.5, `${Z.contrast(c.inkMuted, c.paper).toFixed(2)} / ${Z.contrast(c.inkMuted, c.paperRaised).toFixed(2)}`);
  expect('2 gold TEXT (goldInk) on paper >= 4.5:1 (the contact link, the title)', Z.contrast(c.goldInk, c.paper) >= 4.5, Z.contrast(c.goldInk, c.paper).toFixed(2));
  expect('2 text on the gold button (onGold on goldFill) >= 4.5:1', Z.contrast(c.onGold, c.goldFill) >= 4.5);
  expect('2 font.body is exactly the Times stack (everything that is not a title)', Z.ZP_FONT.body === "'Times New Roman', Times, serif", Z.ZP_FONT.body);
  expect("2 font.title is the title face with the Times fallback", Z.ZP_FONT.title === `'Zuniga Mission', 'Times New Roman', Times, serif`, Z.ZP_FONT.title);
  expect('2 theme file has no dark token in the chat set (no #000 / #f1e9e6 / rgba(0,0,0 in the light set)', !/#f1e9e6|rgba\(0,0,0/i.test(JSON.stringify(Z.ZP_THEME.themes.light)));
}

// ---------------------------------------------------------------- 3. zp-chat/index.html: first paint + theme-color + no literal
const html = read('zp-chat/index.html');
const tokenMatch = TOKEN_NODE.exec(html);
expect('3 index.html: exactly one <style id="zp-theme-tokens"> node, before the css link', !!tokenMatch && html.indexOf('id="zp-theme-tokens"') === html.lastIndexOf('id="zp-theme-tokens"')
  && html.indexOf('id="zp-theme-tokens"') < html.indexOf('href="../shared/zp-chat-ui.css"'));
if (tokenMatch && themeOk) {
  expect("3 the token node text === themeCss({ surface: 'chat' }) (the first paint is the one owner's text)", tokenMatch[1] === Z.themeCss({ surface: 'chat' }));
}
const meta = META_THEME.exec(html);
expect('3 theme-color meta equals the chat light paper (themeFor(chat).color.paper)', !!meta && themeOk && meta[1].toLowerCase() === T.color.paper.toLowerCase(), meta ? meta[1] : 'no meta');
// the page body with the token node and the one theme-color line taken out must carry no font or colour literal
const pageRest = stripHtmlComments(html).replace(TOKEN_NODE, '').replace(META_THEME, '');
expect('3 index.html: no Zuniga Mission / Georgia / system-ui / sans-serif in the page (outside the token node)', !FORBIDDEN_FONT.test(pageRest));
expect('3 index.html: no colour literal (hex, rgb, hsl, black, white) outside the token node and the theme-color line', !COLOUR.test(pageRest), (pageRest.match(COLOUR) || [''])[0]);
expect('3 index.html: the one module script is the thin mount (one mount call, no theme code of its own)', (html.match(/<script type="module">/g) || []).length === 1 && (html.match(/\bmount\(/g) || []).length === 1);

// ---------------------------------------------------------------- 4. shared/zp-chat-ui.css: var(--zp-*) only, title face only on the title
const cssRaw = read('shared/zp-chat-ui.css');
const css = stripCss(cssRaw);
const faceBlock = /@font-face\s*\{[^}]*\}/.exec(css);
const cssNoFace = css.replace(/@font-face\s*\{[^}]*\}/g, '');
expect("4 css: the one @font-face is the title family file (the face declaration, not a stack)", !!faceBlock && /font-family:\s*'Zuniga Mission';/.test(faceBlock[0]) && /ZunigaMission-Regular-v3\.woff2/.test(faceBlock[0]));
expect('4 css: no Zuniga Mission / Georgia / system-ui / sans-serif outside the @font-face', !FORBIDDEN_FONT.test(cssNoFace));
expect('4 css: no colour literal (hex, rgb, hsl, black, white): every colour is var(--zp-*) or a --zpc alias of one', !COLOUR.test(cssNoFace), (cssNoFace.match(COLOUR) || [''])[0]);
expect('4 css: no radial-gradient (no vignette, no dark overlay)', !/radial-gradient/.test(cssNoFace));
const fontValues = [...cssNoFace.matchAll(/font-family:\s*([^;}]+)[;}]/g)].map((m) => m[1].trim());
const ALLOWED_FONT = /^var\(--(zp-font-title|zp-font-body|zpc-ui|zpc-read)\)$/;
expect('4 css: every font-family is a theme font var (title or body), none typed', fontValues.length > 0 && fontValues.every((v) => ALLOWED_FONT.test(v)), fontValues.filter((v) => !ALLOWED_FONT.test(v)).join(' | '));
const titleUses = [...cssNoFace.matchAll(/([^{}]+)\{[^}]*font-family:\s*var\(--zp-font-title\)/g)].map((m) => m[1].trim());
expect('4 css: the title face is used by exactly one rule: .zpc-title (the page heading)', titleUses.length === 1 && titleUses[0] === '.zpc-title', titleUses.join(' | '));
// --zpc-pad is the panel's gutter (a length, not a colour or a font): the only --zpc-* that is not a theme alias
const aliases = [...cssNoFace.matchAll(/(--zpc-[\w-]+)\s*:\s*([^;]+);/g)].filter((m) => m[1] !== '--zpc-pad');
expect('4 css: every --zpc-* colour/font token is an alias of a theme var (var(--zp-...)), none holds a value', aliases.length > 0 && aliases.every((m) => /^var\(--zp-[\w-]+\)$/.test(m[2].trim())), aliases.filter((m) => !/^var\(--zp-[\w-]+\)$/.test(m[2].trim())).map((m) => m[1]).join(' '));
expect('4 css: the grain is very faint (opacity from the theme) and has no dark vignette rule (.zpc::before removed)', /opacity:\s*var\(--zp-grain-opacity\)/.test(cssNoFace) && !/\.zpc::before/.test(cssNoFace));
expect('4 css: body and html take the paper and ink from the theme', /html,\s*body\.zpc-page\s*\{[^}]*background:\s*var\(--zp-paper\)[^}]*color:\s*var\(--zp-ink\)/.test(cssNoFace));

// ---------------------------------------------------------------- 5. shared/zp-chat-ui.js: the theme installed early, no literal, one heading
const jsRaw = read('shared/zp-chat-ui.js');
const js = stripJs(jsRaw);
expect("5 zp-chat-ui.js imports installTheme from './zp-theme.js' and calls installTheme(doc, { surface: 'chat' }) in mount()", /import\s*\{\s*installTheme\s*\}\s*from\s*'\.\/zp-theme\.js'/.test(js) && /installTheme\(doc,\s*\{\s*surface:\s*'chat'\s*\}\)/.test(js) && /function mount\(/.test(js));
expect('5 zp-chat-ui.js: no Zuniga Mission / Georgia / system-ui / sans-serif in code', !FORBIDDEN_FONT.test(js));
expect('5 zp-chat-ui.js: no colour literal in code (colour comes from the theme vars)', !COLOUR.test(js), (js.match(COLOUR) || [''])[0]);
expect('5 zp-chat-ui.js: no font set from script (no fontFamily / font-family / style.font)', !/fontFamily|font-family|style\.font\b/.test(js));
expect("5 the only title is a heading: make(doc, 'h1', 'zpc-title', ...) and nothing else carries zpc-title", (js.match(/make\(doc,\s*'h1',\s*'zpc-title'/g) || []).length === 1 && (js.match(/zpc-title/g) || []).length === 1);
expect('5 no window.__ global added by the theme wiring', !/window\.__|globalThis\.__/.test(js));

// ---------------------------------------------------------------- 6. the theme audit tool is present and the expect switch is light
const audit = read('tools/zp-theme-audit.mjs');
expect("6 tools/zp-theme-audit.mjs: --expect defaults to light and takes dark|light", /expect:\s*'light'/.test(audit) && /--expect dark\|light/.test(audit));

if (failures.length) {
  console.log(`\nFAIL proof-zp-light-chat: ${pass} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`\nPASS proof-zp-light-chat: ${pass} passed, 0 failed`);
process.exit(0);
