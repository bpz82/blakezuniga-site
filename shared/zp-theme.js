/*
 * shared/zp-theme.js (t727u round 1, Blake t727u: "only titles are supposed to be mission font - the rest is times new roman";
 * t728u round 2, Blake's corrections: the landing cover and the Apply sheet are BLACK as at 425fad4; the welcome page, the email, the GIF
 * on paper are LIGHT). THE ONE OWNER of every Zuniga Philosophy font stack and colour, and of the surface -> theme map. Pure ESM: no DOM
 * at import, no three, no globals, no node: the browser pages, the Node proofs and the email renderer all import it.
 *
 * Two token sets, SAME keys (proof-zp-light.mjs asserts it):
 *   ZP_THEME.themes.dark   the black landing cover + the Apply sheet (the 425fad4 look, value for value)
 *   ZP_THEME.themes.light  the welcome page, the email, the GIF paper (and, later, the chat and pay surfaces)
 * ZP_THEME.surfaces maps each surface to its theme:
 *   { landing: 'dark', apply: 'dark', welcome: 'light', email: 'light', chat: 'light', pay: 'light' }  (frozen)
 *   The apply modal sits on the landing page but takes the 'apply' tokens: themeBlock('dialog.zpa-dialog', 'apply') scopes them on
 *   the modal root, so the modal never depends on the page's own variables.
 *
 * Rules every ZP surface follows (proof-zp-light.mjs, tools/zp-theme-audit.mjs --expect dark|light):
 *   - font.title (Zuniga Mission, Times fallback) ONLY on titles / headings (h1-h6, or an element marked data-zp-title such as the
 *     ZUNIGA PHILOSOPHY kicker). EVERYTHING else is font.body = exactly 'Times New Roman', Times, serif.
 *   - gold FILLS, thin rules and the 3D title use goldFill; gold TEXT uses goldInk.
 *   - pt880u (Blake Dec 8): ONE button colour per surface: GOLD on the dark surfaces (landing, apply, the cover sign-in sheet), OXBLOOD on the cream
 *     surfaces (the notes app, set-password, the pay success page, the Join pop-in, the standalone sign-in page) and in emails. Oxblood has ONE owner:
 *     OXBLOOD / OXBLOOD_DEEP / ON_OXBLOOD below. onButton = the text colour of the surface's primary button.
 * Readers never re-type a value:
 *   CSS:   var(--zp-<name>) from the ONE <style id="zp-theme-tokens"> installTheme(doc, {surface}) injects (themeCss() is its text),
 *          or themeBlock(selector, surface) for a scoped set (the apply modal);
 *   JS:    themeFor(surface).color / .mix / .blob, ZP_THEME.font.*; three.js numbers via hexToInt();
 *   email: {{tokens}} the renderer (emails/zp-24h-access.render.mjs) fills from themeFor('email') (emails cannot use CSS variables).
 * gold parity: color.goldFill equals GOLD_TITLE.color in shared/gold-title.js (0xffc04d); proof-zp-light.mjs compares.
 * Translucent gold is built from GOLD by gold(a) (one hex, both sets). Pad / notebook MODEL colours are not here:
 * they belong to the notebook (padSpec in zuniga-philosophy/zp-entrance.js) and are listed as exceptions by the proof.
 */

const TITLE_FAMILY = 'Zuniga Mission';                 // the @font-face family name (the woff2 below)
const BODY_STACK = "'Times New Roman', Times, serif";  // Blake: everything that is not a title

export const ZP_FONT = Object.freeze({
  titleFamily: TITLE_FAMILY,
  title: `'${TITLE_FAMILY}', ${BODY_STACK}`,
  body: BODY_STACK,
  titleFile: 'assets/fonts/ZunigaMission-Regular-v3.woff2',   // relative to the site root (pages resolve it against their own URL)
});

// THE brand gold (= GOLD_TITLE.color in gold-title.js, = ZP_OFFER.brandGold at 425fad4). Every translucent gold is gold(a): built from
// this one hex, never re-typed (t729u: the 193 typo in t728u came from a re-typed channel). Same string form as 425fad4's hexToRgba.
const GOLD = '#ffc04d';
// THE brand oxblood (pt880u, Blake Dec 8 2026: "oxblood on cream, gold on dark"). These three hexes are the values the members notes app already
// used (zp-member/notes/app/zuniga-philosophy.js --zp-accent, its hover, its on-accent text; zp-app.css): moved here, no new colour. Every solid
// oxblood in the repo reads them as --zp-oxblood / --zp-oxblood-deep / --zp-on-oxblood (or {{oxblood}} in emails); translucent oxblood is ox(a).
const OXBLOOD = '#b83a28';
const OXBLOOD_DEEP = '#9c2f20';
const ON_OXBLOOD = '#fffaf0';
const ON_GOLD_DARK = '#1a1205';   // text on the gold submit button of the dark sheet (425fad4 THEME.ink)
const ox = (a) => { const n = hexToInt(OXBLOOD); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const gold = (a) => { const n = hexToInt(GOLD); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

// ----- DARK: the black cover and the Apply sheet (425fad4 values; the mix strings are the 425fad4 rgba() / gradient strings) -----
const DARK = Object.freeze({
  name: 'dark',
  color: Object.freeze({
    paper: '#000000',          // the page and the cover background (425fad4 html/body/#zp-hero black)
    paperRaised: '#0a0a0d',    // the sheet's solid base (the gradient below runs from rgba(26,26,33) to here)
    ink: '#f1e9e6',           // the landing copy (425fad4 #zp-copy colour)
    inkStrong: '#ffffff',      // the copy title and the Apply pill text (425fad4 #fff)
    formInk: '#f4f1ea',        // the apply form's text (425fad4 ZP_OFFER.cream)
    inkSoft: '#e9e4d6',        // the apply offer line, the success copy (425fad4 soft)
    inkMuted: '#b9b3a4',       // the consent line and the placeholders (425fad4 muted)
    rule: '#2a2a31',           // hairlines (not used on the dark surfaces' text)
    goldFill: GOLD,            // THE brand gold (fills, rules, the 3D title): equals GOLD_TITLE.color (gold-title.js)
    goldInk: GOLD,             // gold TEXT on black (the kicker, the labels, the success heading)
    error: '#ffb3a3',          // error text (425fad4 error)
    hint: GOLD,                // the typo note (425fad4 .zpa-typo colour)
    onGold: ON_GOLD_DARK,      // text on the gold submit button (425fad4 THEME.ink)
    oxblood: OXBLOOD,          // pt880u: the brand oxblood (same value in every set; buttons on CREAM surfaces use it, dark surfaces keep gold)
    oxbloodDeep: OXBLOOD_DEEP, // its hover / pressed value
    onOxblood: ON_OXBLOOD,     // text on an oxblood button
    onButton: ON_GOLD_DARK,    // text on THIS surface's primary button (dark surface: the gold button)
    shadow: '#000000',         // warm/black shadow ink (used translucent in the mix tokens)
  }),
  mix: Object.freeze({
    sheet: 'linear-gradient(180deg,rgba(26,26,33,.95),rgba(10,10,13,.97))',        // the apply sheet (425fad4)
    sheetRing: gold(0.26),                                                          // the sheet's gold inset ring
    sheetShadow: '0 30px 90px rgba(0,0,0,.7)',
    sheetGlow: `linear-gradient(90deg,transparent,${GOLD},transparent)`,           // the top hairline on the sheet
    backdrop: 'rgba(5,5,7,.8)',                                                     // the dialog backdrop (425fad4)
    backdropBlur: 'blur(8px)',
    inputBg: 'rgba(255,255,255,.05)',
    inputBorder: gold(0.3),
    focusRing: gold(0.2),                                                           // 425fad4 `0 0 0 3px ga(.2)`
    chipBg: gold(0.12),
    submitBorder: GOLD,        // pt880u: the border of a submit-style button (the chat Send): gold on dark, oxblood on cream
    submitBg: `linear-gradient(135deg,#fff1bd 0%,${GOLD} 45%,#9c6d1c 100%)`,
    submitShadow: `0 10px 26px ${gold(0.22)}`,
    submitSheen: 'rgba(255,255,255,.6)',
    pillBg: 'rgba(14,14,18,.58)',                                                   // the Apply pill (425fad4 glass)
    pillBorder: 'rgba(255,255,255,.3)',
    pillHoverBg: 'rgba(255,255,255,.2)',
    pillHoverBorder: 'rgba(255,255,255,.85)',
    pillShadow: '0 6px 22px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.12)',
    vignette: 'radial-gradient(ellipse farthest-corner at 50% 50%, rgba(0,0,0,0) 32%, rgba(0,0,0,0.2) 55%, rgba(0,0,0,0.52) 80%, rgba(0,0,0,0.65) 100%)',
    grainOpacity: '0.32',                                                           // the film grain over the cover (425fad4)
    stagePool: 'radial-gradient(ellipse 60% 38% at 50% 92%, rgb(70,40,26) 0%, rgb(34,19,12) 30%, rgb(8,4,3) 62%, #000000 100%)',
    shadowSoft: 'rgba(0,0,0,0.4)',                                                  // the pad binding's shadow (425fad4)
    shadowStrong: 'rgba(0,0,0,0.7)',                                                // the CSS pad's floor shadow (425fad4)
    highlight: 'rgba(255,255,255,0.18)',                                            // the pad binding's top highlight (425fad4)
  }),
  // the notebook blob shadow ramp (zuniga-philosophy/zp-landing.js buildBlob): [stop, colour] (425fad4 values)
  blob: Object.freeze([[0, 'rgba(0,0,0,0.92)'], [0.42, 'rgba(0,0,0,0.7)'], [0.62, 'rgba(70,40,30,0.28)'], [0.8, 'rgba(120,70,50,0.12)'], [1, 'rgba(120,70,50,0)']]),
});

// ----- LIGHT: the welcome page, the email, the GIF paper (t727u round 1 values, kept) -----
const LIGHT = Object.freeze({
  name: 'light',
  color: Object.freeze({
    paper: '#f8f5ee',          // warm near-white paper
    paperRaised: '#ffffff',    // sheets on the paper (the email card)
    ink: '#1d1a16',            // main text
    inkStrong: '#1d1a16',      // titles on paper
    formInk: '#1d1a16',        // (the form is dark; kept equal to ink for the light set)
    inkSoft: '#3f3930',        // secondary text (the offer line, the email body)
    inkMuted: '#665d50',       // small print (consent, footer, hints)
    rule: '#e3dccb',           // hairlines and borders (not text)
    goldFill: GOLD,            // THE brand gold: fills, thin rules, the 3D title
    goldInk: '#7a5810',        // gold TEXT on paper (darker for contrast, >= 4.5:1)
    error: '#a3281b',          // error text
    hint: '#3f3930',           // the typo note
    onGold: '#1d1a16',         // text on the gold button
    oxblood: OXBLOOD,          // pt880u: the brand oxblood (primary buttons on cream surfaces)
    oxbloodDeep: OXBLOOD_DEEP, // its hover / pressed value
    onOxblood: ON_OXBLOOD,     // text on an oxblood button
    onButton: ON_OXBLOOD,      // text on THIS surface's primary button (light surface: the oxblood button)
    shadow: '#3b2a17',         // warm shadow ink (translucent in the mix tokens)
  }),
  mix: Object.freeze({
    sheet: '#ffffff',
    sheetRing: '#e3dccb',
    sheetShadow: '0 24px 70px rgba(59,42,23,.22)',
    sheetGlow: `linear-gradient(90deg,transparent,${GOLD},transparent)`,
    backdrop: 'rgba(29,26,22,.32)',
    backdropBlur: 'blur(6px)',
    inputBg: '#f8f5ee',
    inputBorder: '#e3dccb',
    focusRing: gold(0.28),
    chipBg: gold(0.16),
    submitBorder: OXBLOOD,
    submitBg: OXBLOOD,         // pt880u: primary buttons on cream are oxblood (were gold)
    submitShadow: `0 8px 22px ${ox(0.3)}, inset 0 -2px 0 rgba(59,42,23,.14)`,
    submitSheen: 'rgba(255,255,255,.55)',
    pillBg: OXBLOOD,           // pt880u: the Join pop-in pills on cream (were gold)
    pillBorder: OXBLOOD,
    pillHoverBg: OXBLOOD_DEEP,
    pillHoverBorder: OXBLOOD_DEEP,
    pillShadow: '0 6px 18px rgba(59,42,23,.16)',
    vignette: 'radial-gradient(ellipse farthest-corner at 50% 50%, transparent 55%, rgba(59,42,23,.16) 100%)',
    grainOpacity: '0.18',
    stagePool: 'radial-gradient(ellipse 60% 30% at 50% 92%, rgba(59,42,23,.16) 0%, transparent 70%), #f8f5ee',
    shadowSoft: 'rgba(59,42,23,0.16)',
    shadowStrong: 'rgba(59,42,23,0.3)',
    highlight: 'rgba(255,255,255,0.18)',
  }),
  blob: Object.freeze([[0, 'rgba(59,42,23,0.5)'], [0.42, 'rgba(59,42,23,0.32)'], [0.62, 'rgba(59,42,23,0.12)'], [0.8, 'rgba(59,42,23,0.04)'], [1, 'rgba(59,42,23,0)']]),
});

export const ZP_THEME = Object.freeze({
  font: ZP_FONT,
  surfaces: Object.freeze({ landing: 'dark', apply: 'dark', welcome: 'light', email: 'light', chat: 'light', pay: 'light' }),
  themes: Object.freeze({ dark: DARK, light: LIGHT }),
});

// the theme object of a surface (fails closed: an unknown surface throws)
export function themeFor(surface) {
  const k = ZP_THEME.surfaces[surface];
  if (!k) throw new Error('zp-theme: unknown surface ' + surface);
  return ZP_THEME.themes[k];
}

// '#rrggbb' -> 0xrrggbb (three.js colours: no second hex anywhere)
export function hexToInt(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error('hexToInt: need #rrggbb');
  return parseInt(m[1], 16);
}

// WCAG relative luminance of '#rrggbb' (0 black .. 1 white) and the contrast ratio of two colours.
export function luminance(hex) {
  const n = hexToInt(hex);
  const ch = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const kebab = (k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

// The CSS custom properties of one surface (name -> value): --zp-font-*, every colour, every mix. The blob ramp is JS only.
export function themeVars(surface = 'landing') {
  const T = themeFor(surface);
  const v = { '--zp-font-title': ZP_THEME.font.title, '--zp-font-body': ZP_THEME.font.body };
  for (const k of Object.keys(T.color)) v['--zp-' + kebab(k)] = T.color[k];
  for (const k of Object.keys(T.mix)) v['--zp-' + kebab(k)] = T.mix[k];
  return v;
}

const declarations = (vars) => Object.keys(vars).map((k) => `${k}:${vars[k]};`).join('');

// themeCss({ surface, fontUrl }) -> the token stylesheet text for one surface. :root vars, plus a zero-specificity base (:where) so
// the page's own rules always win: the surface's paper background, ink text, Times body, and the matching colour scheme.
// fontUrl: also emit the title @font-face (pages without their own static @font-face: the welcome page, the email preview).
export function themeCss(opts = {}) {
  const surface = opts.surface || 'landing';
  const T = themeFor(surface);
  const face = opts.fontUrl
    ? `@font-face{font-family:'${ZP_THEME.font.titleFamily}';src:url('${String(opts.fontUrl).replace(/['\\()\s]/g, '')}') format('woff2');font-weight:400;font-style:normal;font-display:swap;}\n`
    : '';
  const scheme = T.name === 'dark' ? 'dark' : 'light';
  return `${face}:root{${declarations(themeVars(surface))}color-scheme:${scheme};}\n:where(html){background:var(--zp-paper);color:var(--zp-ink);font-family:var(--zp-font-body);}\n`;
}

// themeBlock(selector, surface) -> `selector{--zp-...}`: the surface's vars scoped on one element (the apply modal: 'dialog.zpa-dialog', 'apply').
export function themeBlock(selector, surface) {
  if (!/^[\w.#\[\]="' :>+-]+$/.test(selector)) throw new Error('themeBlock: bad selector');
  return `${selector}{${declarations(themeVars(surface))}}`;
}

export const THEME_STYLE_ID = 'zp-theme-tokens';

// installTheme(doc, { surface, fontUrl }) -> the ONE <style id="zp-theme-tokens"> in doc.head. A second call with the SAME surface
// returns the same node; a different surface rewrites that node's text (one page, one surface). Also sets <meta name="theme-color">
// to the surface's paper. Touches nothing on window.
export function installTheme(doc = globalThis.document, opts = {}) {
  if (!doc || !doc.head) throw new Error('installTheme: need a document with a head');
  const surface = opts.surface || 'landing';
  const text = themeCss({ surface, fontUrl: opts.fontUrl });
  let el = doc.getElementById(THEME_STYLE_ID);
  if (!el) {
    el = doc.createElement('style');
    el.id = THEME_STYLE_ID;
    doc.head.insertBefore(el, doc.head.firstChild);   // first in head: page stylesheets after it still win on equal specificity
  }
  if (el.textContent !== text) el.textContent = text;
  let meta = doc.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = doc.createElement('meta'); meta.setAttribute('name', 'theme-color'); doc.head.appendChild(meta); }
  meta.setAttribute('content', themeFor(surface).color.paper);
  return el;
}
