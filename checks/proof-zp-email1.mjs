#!/usr/bin/env node
// proof-zp-email1 (t740u, Blake t740u Dec 3 2026 7:46 AM ET; t742u): EMAIL 1, the 'application received' note. Node, browser-free.
// Replaces the 24-hour access email PREVIEW for this note. Contents, and NOTHING else:
//   1. a small-to-medium gold title GIF (the reused gold-title asset, shown at ~300 px, not full-bleed)
//   2. 'Alex,' (the name + comma, in the Mission heading font, larger than the body)
//   3. the body, Times New Roman, exact wording, three paragraphs, one blank line between each
//   4. Blake's signature image (assets/email/blake-signature.png, 440 x 108 RGBA, shown at 220 px)
// Light paper, dark ink, every colour and font from shared/zp-theme.js (surface 'email'). No prices, no trial, no link, no footer.
// Also: the renderer fills every token and fails closed; sending stays OFF; the preview installs the theme; no new window.__ globals.
// Usage: node checks/proof-zp-email1.mjs [--root <dir>]   Exit 0 PASS, 1 FAIL.
// Fail-before: the pre-change tree (HEAD 5fed081: no application-received template, no signature, no renderer) exits 1.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return ''; } };
const rb = (p) => { try { return fs.readFileSync(path.join(ROOT, p)); } catch (_) { return null; } };
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const imp = async (p) => { try { return await import(pathToFileURL(path.join(ROOT, p)).href + '?t=' + Date.now()); } catch (e) { return { __err: e }; } };

const TEMPLATE = 'emails/zp-application-received.html';
const RENDER = 'emails/zp-application-received.render.mjs';
const PREVIEW = 'emails/zp-application-received-preview.html';
const SIG = 'assets/email/blake-signature.png';
const GIF = 'assets/email/zp-application-received-title.gif';   // t751u: Email 1's own compressed title
const GIF_MAX_BYTES = 150 * 1024;

const BODY_1 = 'Thank you so much for your interest in Zuniga Philosophy.';
const BODY_2 = 'Blake reviews every applicant personally.';
const BODY_3 = 'If he has any questions regarding your submission, you may get a call, text or email. If you need anything while waiting, just reply to this email.';   // t753u: no comma after "text"; pt880u (Blake): + the reply sentence
const TITLE_STACK = "'Zuniga Mission', 'Times New Roman', Times, serif";
const BODY_STACK = "'Times New Roman', Times, serif";
const PAPER = '#f8f5ee', INK = '#1d1a16';

let fails = 0, count = 0;
process.on('uncaughtException', (e) => { console.log(`FAIL proof crashed: ${e && e.message ? e.message : e}`); console.log('\nFAIL proof-zp-email1: crashed'); process.exit(1); });
const t = (name, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`); return !!ok; };
const section = (s) => console.log('\n--- ' + s);

// raw text of the forbidden kinds (the no-price proof's list, plus the trial words): comments included, so a note cannot hide one
const PRICE = [/\$\s?\d/, /\b(lifetime|monthly|per month|a month|\/mo)\b/i, /\b(100|500)\s*(usd|dollars)/i, /\blifetimeUsd\b|\bmonthlyUsd\b/];
const TRIAL = /\b24[- ]hours?\b|\bhours?\b|test it out|\btrial\b|see if it'?s useful|\bvalid for\b|\bfree\b|\boffer\b|\bpricing\b|\bprice\b/i;
const bad = (s) => [...PRICE.filter((re) => re.test(s)).map(String), ...(TRIAL.test(s) ? [String(TRIAL)] : [])];

// ---------------------------------------------------------------- 1. the files
section('1. the files exist, and the t740u template is the only new layout');
t('the template exists (emails/zp-application-received.html)', exists(TEMPLATE));
t('the renderer exists (emails/zp-application-received.render.mjs)', exists(RENDER));
t('the preview exists at the clean path (emails/zp-application-received-preview.html -> /emails/zp-application-received-preview)', exists(PREVIEW));
t('the signature PNG exists (assets/email/blake-signature.png)', exists(SIG));
t('the compressed gold title GIF exists (assets/email/zp-application-received-title.gif)', exists(GIF));
t('the 24h template, its renderer and its preview are kept (email 2 needs them later)', ['emails/zp-24h-access.html', 'emails/zp-24h-access.render.mjs', 'emails/zp-24h-access-preview.html'].every(exists));
t('the original signature JPG and the notes folder are NOT in the repo', !exists('assets/email/blake-signature-original.jpg') && !exists('zp-email1-notes') && !exists('module-system-notes') && !(exists('assets/email') && fs.readdirSync(path.join(ROOT, 'assets/email')).some((f) => /signature-gmail|blake-signature-original/.test(f))));

// ---------------------------------------------------------------- 2. the renderer (imported in Node)
section('2. the renderer fills every token and fails closed');
const RN = await imp(RENDER);
const TH = await imp('shared/zp-theme.js');
const PERS = await imp('shared/zp-email-personalize.js');
const ACC = await imp('emails/zp-24h-access.render.mjs');
const MAIL = await imp('shared/zp-mail.js');
const tpl = rd(TEMPLATE);
let html = '';
if (RN.__err || !RN.renderApplicationReceived) {
  t('emails/zp-application-received.render.mjs imports in Node (renderApplicationReceived)', false, RN.__err ? String(RN.__err.message) : 'no export');
} else {
  t('the renderer imports in Node', true);
  html = RN.renderApplicationReceived(tpl, { name: 'alex', email: 'alex@example.com' });
  t('the rendered email has no unfilled {{token}}', !/\{\{|\}\}/.test(html));
  t('every token the template uses is in the shared token list (TOKEN_TYPES)', !ACC.__err && ACC.tokensIn(tpl).every((k) => Object.prototype.hasOwnProperty.call(ACC.TOKEN_TYPES, k)), ACC.tokensIn(tpl).join(', '));
  t('the renderer reuses the one substitution engine (renderAccessEmail, no second copy of the fill code)', /renderAccessEmail/.test(rd(RENDER)) && !/TOKEN_RE|\{\{\(/.test(rd(RENDER)));
  t('an unknown token in the template throws', (() => { try { RN.renderApplicationReceived(tpl + '<p>{{nope}}</p>', { name: 'Alex' }); return false; } catch (_) { return true; } })());
  t('a refused URL throws (javascript: hero)', (() => { try { RN.renderApplicationReceived(tpl, { name: 'Alex' }, { heroUrl: 'javascript:alert(1)' }); return false; } catch (_) { return true; } })());
  t('a URL with a quote in it throws (no attribute breakout)', (() => { try { RN.renderApplicationReceived(tpl, { name: 'Alex' }, { signatureUrl: 'https://example.com/a.png" onload="x' }); return false; } catch (_) { return true; } })());
  t('a template token with no value throws (missing value)', (() => { try { RN.renderApplicationReceived(tpl + '<p>{{personal_line}}</p>', { name: 'Alex' }); return false; } catch (_) { return true; } })());
}

// ---------------------------------------------------------------- 3. the body copy and the name
section('3. the body copy, the name + comma, the blank line between the two sentences');
const paras = [...html.matchAll(/<(h1|p)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({ tag: m[1], attrs: m[2], text: m[3].trim() }));
t('the email has exactly four text blocks: the heading, then three paragraphs', paras.length === 4 && paras[0].tag === 'h1' && paras.slice(1).every((p) => p.tag === 'p'), paras.map((p) => p.tag).join(','));
t('the heading is the name + comma: "Alex," (the comma is in the template, the name is the data)', paras[0] && paras[0].text === 'Alex,', paras[0] && paras[0].text);
t("the heading reads the template's {{first_name}}, (the comma sits in the template)", /\{\{first_name\}\},<\/h1>/.test(tpl));
t('body sentence 1 is exact: "Thank you so much for your interest in Zuniga Philosophy."', paras[1] && paras[1].text === BODY_1);
t('body paragraph 2 is exact: "Blake reviews every applicant personally."', paras[2] && paras[2].text === BODY_2);
t('body paragraph 3 is exact (no comma after "text"; pt880u: + the reply sentence): "If he has any questions regarding your submission, you may get a call, text or email. If you need anything while waiting, just reply to this email."', paras[3] && paras[3].text === BODY_3);
t('the three sentences are in the template as written (raw)', tpl.includes(BODY_1) && tpl.includes(BODY_2) && tpl.includes(BODY_3));
for (const i of [1, 2]) {
  const m = paras[i] && /margin:\s*0 0 (\d+)px 0/.exec(paras[i].attrs);
  t(`a blank line between paragraph ${i} and ${i + 1} (paragraph ${i}'s bottom margin is a full line, >= 18 px)`, !!m && Number(m[1]) >= 18, m ? m[1] + 'px' : 'no margin');
}
{
  const sz = (a) => { const m = /font-size:\s*(\d+)px/.exec(a); return m ? Number(m[1]) : 0; };
  const head = paras[0] ? sz(paras[0].attrs) : 0, body = paras[1] ? sz(paras[1].attrs) : 0;
  t('the name is larger than the body (heading 34 px > body 18 px)', head > body && body >= 16, `${head} vs ${body}`);
}
{
  const RN2 = RN.renderApplicationReceived ? RN : null;
  if (RN2) {
    const h1 = (n) => { const m = /<h1[^>]*>([^<]*)<\/h1>/.exec(RN2.renderApplicationReceived(tpl, { name: n })); return m ? m[1] : null; };
    t('the greeting is the first name from the form: "MARIA SANTOS" -> "Maria,"', h1('MARIA SANTOS') === 'Maria,', String(h1('MARIA SANTOS')));
    t('a lower-case name is capitalised: "sam" -> "Sam,"', h1('sam') === 'Sam,', String(h1('sam')));
    t('no name at all falls back to the existing personalisation fallback (not an empty greeting)', !!PERS.PERSONALIZE && h1('') === PERS.PERSONALIZE.firstNameFallback + ',', String(h1('')));
  }
}

// ---------------------------------------------------------------- 4. fonts: Mission on the heading only, Times everywhere else
section('4. fonts: Zuniga Mission on the heading only; everything else exactly Times New Roman, Times, serif');
if (html) {
  const fam = [];
  for (const m of html.matchAll(/<([a-z0-9]+)\b([^>]*)>/gi)) {
    const style = /style="([^"]*)"/i.exec(m[2]);
    const ff = style && /font-family:\s*([^;"]+)/i.exec(style[1]);
    if (ff) fam.push({ tag: m[1].toLowerCase(), value: ff[1].trim() });
  }
  t('every element that sets a font-family sets one of the two stacks (no Georgia, Impact, Arial)', fam.length > 0 && fam.every((f) => f.value === TITLE_STACK || f.value === BODY_STACK), fam.map((f) => f.value).filter((v, i, a) => a.indexOf(v) === i).join(' | '));
  t('the Mission stack appears only on the heading (h1)', fam.filter((f) => f.value === TITLE_STACK).every((f) => f.tag === 'h1') && fam.some((f) => f.value === TITLE_STACK && f.tag === 'h1'));
  t('the body stack is exactly "Times New Roman", Times, serif on every other element', fam.filter((f) => f.tag !== 'h1').every((f) => f.value === BODY_STACK) && fam.some((f) => f.value === BODY_STACK));
  t('the body (html body tag) is Times New Roman, Times, serif', new RegExp('<body[^>]*font-family:\\s*' + BODY_STACK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ';').test(html));
  t('the @font-face is the Mission family (the one title face), the file is the woff2 of the theme', /@font-face\s*\{\s*font-family:\s*'Zuniga Mission'/.test(html) && /ZunigaMission-Regular-v3\.woff2/.test(html));
}

// ---------------------------------------------------------------- 5. the GIF
section('5. the gold title GIF: present, small-to-medium, not full-bleed (same asset)');
const gifBuf = rb(GIF);
if (gifBuf) {
  const gw = gifBuf.readUInt16LE(6), gh = gifBuf.readUInt16LE(8);
  const nat = RN.HERO && RN.HERO.natural ? RN.HERO.natural : {};
  t('the asset is a GIF at the renderer\'s native geometry (RN.HERO.natural, 400 x 225)', gifBuf.slice(0, 3).toString() === 'GIF' && gw === nat.width && gh === nat.height && gw === 400 && gh === 225, `${gw}x${gh}`);
  t('the GIF is within the size cap (<= 150 KB; the original was ~1 MB)', gifBuf.length <= GIF_MAX_BYTES, `${gifBuf.length} bytes`);
  t('the renderer points Email 1 at the new file (RN.HERO.path)', !!RN.HERO && RN.HERO.path === GIF);
  t('the original assets/email/zp-gold-title.gif is not what Email 1 uses', !/zp-gold-title\.gif/.test(html) && !/zp-hero\.js/.test(rd(RENDER)));
} else t('the GIF asset is readable', false);
{
  const img = [...html.matchAll(/<img\b([^>]*)>/gi)].map((m) => m[1]);
  const hero = img.find((a) => /zp-application-received-title\.gif/.test(a));
  const attr = (a, k) => { const m = new RegExp('\\b' + k + '="([^"]*)"').exec(a); return m ? m[1] : null; };
  t('the GIF is in the email (img src = the gold title GIF)', !!hero);
  const w = hero ? Number(attr(hero, 'width')) : 0, h = hero ? Number(attr(hero, 'height')) : 0;
  t('the GIF is small-to-medium: 240 to 320 px wide (the brief: ~240-320 px)', w >= 240 && w <= 320, `${w} px`);
  t('the GIF keeps the ratio of the file (height = width x 225/400)', h === Math.round((w * 225) / 400), `${w} x ${h}`);
  t('the GIF is not full-bleed (well under the 600 px column)', w > 0 && w < 600);
  t('the GIF alt text is set', !!hero && /ZUNIGA PHILOSOPHY in gold/.test(attr(hero, 'alt') || ''));
  t('the GIF is NOT a link (nothing to click; no new destination)', !/<a\b[^>]*>\s*<img\b[^>]*zp-application-received-title/.test(html));
  t('the GIF size comes from the renderer, the hero geometry is not retyped in the template (img tags only)', !/<img\b[^>]*(width="400"|height="225")/.test(tpl) && /HERO_WIDTH/.test(rd(RENDER)) && /natural:/.test(rd(RENDER)));
}

// ---------------------------------------------------------------- 6. the signature
section('6. the signature: Blake’s PNG, transparent, black ink, shown at half size');
const sig = rb(SIG);
function decodePng(buf) {
  const sigOk = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!sigOk) return { err: 'not a PNG' };
  let p = 8, width = 0, height = 0, depth = 0, ctype = 0, interlace = 1;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.slice(p + 4, p + 8).toString('latin1');
    const data = buf.slice(p + 8, p + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; ctype = data[9]; interlace = data[12]; }
    if (type === 'IDAT') idat.push(data);
    p += 12 + len;
    if (type === 'IEND') break;
  }
  if (depth !== 8 || interlace !== 0 || (ctype !== 6 && ctype !== 4 && ctype !== 2 && ctype !== 0)) return { err: 'unsupported PNG (depth ' + depth + ', type ' + ctype + ')', width, height, ctype, depth };
  const bpp = { 0: 1, 2: 3, 4: 2, 6: 4 }[ctype];
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0;
      const b = y > 0 ? out[dst - stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[dst - stride + x - bpp] : 0;
      let pred = 0;
      if (f === 1) pred = a;
      else if (f === 2) pred = b;
      else if (f === 3) pred = (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[dst + x] = (raw[src + x] + pred) & 255;
    }
  }
  return { width, height, ctype, bpp, px: out };
}
if (sig) {
  const d = decodePng(sig);
  t('the signature is a PNG (decodes: 8-bit, not interlaced)', !d.err, d.err || 'ok');
  t('the signature is 440 x 108 px (the supplied file, not re-derived)', d.width === 440 && d.height === 108, `${d.width} x ${d.height}`);
  t('the signature has an alpha channel (RGBA, colour type 6)', d.ctype === 6, 'colour type ' + d.ctype);
  if (d.px) {
    const A = (x, y) => d.px[(y * d.width + x) * 4 + 3];
    const corners = [[0, 0], [d.width - 1, 0], [0, d.height - 1], [d.width - 1, d.height - 1]];
    t('the background is transparent (all four corners alpha 0)', corners.every(([x, y]) => A(x, y) === 0), corners.map(([x, y]) => A(x, y)).join(','));
    let n = 0, sum = 0, maxC = 0;
    for (let y = 0; y < d.height; y++) for (let x = 0; x < d.width; x++) {
      const o = (y * d.width + x) * 4;
      if (d.px[o + 3] >= 128) { n++; sum += (d.px[o] + d.px[o + 1] + d.px[o + 2]) / 3; maxC = Math.max(maxC, d.px[o], d.px[o + 1], d.px[o + 2]); }
    }
    const mean = n ? sum / n : 255;
    t('the ink is dark (mean RGB of the opaque pixels < 80: black ink on the light paper)', n > 500 && mean < 80, `${n} ink px, mean ${mean.toFixed(1)}`);
  }
  console.log(`info  signature bytes ${sig.length}`);
} else t('the signature PNG is readable', false);
{
  const img = [...html.matchAll(/<img\b([^>]*)>/gi)].map((m) => m[1]);
  const s = img.find((a) => /blake-signature\.png/.test(a));
  const attr = (a, k) => { const m = new RegExp('\\b' + k + '="([^"]*)"').exec(a); return m ? m[1] : null; };
  t('the signature is in the email, at the bottom (the last image, after the body)', !!s && html.lastIndexOf('blake-signature.png') > html.indexOf(BODY_2));
  t('the signature alt is "Blake Zuniga"', !!s && attr(s, 'alt') === 'Blake Zuniga');
  t('the signature is shown at about half width (220 px of a 440 px file = 2x on retina)', !!s && Number(attr(s, 'width')) === 220 && Number(attr(s, 'height')) === 54);
  // pt880u (Blake): three images in all, in this order: the GIF, the highlight picture (Rockefeller, 560 px wide, alt = quote + author), the signature
  const hl = img.find((a) => /emails\/img\/zp-highlight-rockefeller@2x\.png/.test(a));
  t('the images are exactly three, in order: the GIF, the highlight picture, the signature (pt880u)', img.length === 3 && /zp-application-received-title\.gif/.test(img[0]) && img[1] === hl && /blake-signature\.png/.test(img[2]));
  // pt880u r4 (Blake): the quote is NOT in any site file; the default render (no private data) carries the exact neutral alt, and the render the sender does
  // (opts.highlightText = the quote read from the private library) carries the exact alt: the quote, an em dash, the author and the book title.
  t('the highlight picture src ends emails/img/zp-highlight-rockefeller@2x.png, width 380 (HIGHLIGHT.width); with no private data its alt is exactly the neutral line and carries no quote (pt880u r4)', !!hl && /\bsrc="[^"]*emails\/img\/zp-highlight-rockefeller@2x\.png"/.test(hl) && attr(hl, 'width') === '380' && attr(hl, 'alt') === 'A highlight from the Zuniga Philosophy library' && !/fundamental truth|Rockefeller/.test(attr(hl, 'alt') || ''));
  {
    const QUOTE = 'A fundamental truth: as long as you work hard enough, you will succeed.';
    const h2 = RN.renderApplicationReceived(tpl, { name: 'alex', email: 'alex@example.com' }, { highlightText: QUOTE });
    const hl2 = (h2.match(/<img\b[^>]*>/gi) || []).find((a) => /zp-highlight-rockefeller@2x\.png/.test(a));
    t('opts.highlightText (the quote the sender reads from the private library) makes the alt exactly: the quote, an em dash, John D. Rockefeller, 38 Letters from Rockefeller to his Son (pt880u r4)', !!hl2 && attr(hl2, 'alt') === '\u201C' + QUOTE + '\u201D \u2014 John D. Rockefeller, 38 Letters from Rockefeller to his Son' && attr(hl2, 'width') === '380');
    t('the quote text is in no emails/ file served by the site (the template, the renderer, zp-highlight.mjs; pt880u r4)', ['emails/zp-application-received.html', 'emails/zp-application-received.render.mjs', 'emails/zp-highlight.mjs'].every((f) => !/fundamental truth|work hard enough/i.test(rd(f))));
  }
}

// ---------------------------------------------------------------- 7. nothing else
section('7. NOTHING ELSE: no prices, no trial, no section cards, no second call to action, no footer');
{
  const visible = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<title>[\s\S]*?<\/title>/i, '').replace(/<!--[\s\S]*?-->/g, '');
  const text = visible.replace(/<img\b[^>]*>/gi, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  t('the visible text is exactly the greeting and the three paragraphs (nothing else)', text === ['Alex,', BODY_1, BODY_2, BODY_3].join(' '), text.slice(0, 160));
  t('no link at all (no CTA, no view-in-browser, no unsubscribe)', !/<a\b/i.test(html));
  t('no button, no form, no table of cards beyond the layout (no bullet lists)', !/<button|<form|<input|<ul|<ol|<li\b/i.test(html));
  t('no footer, no unsubscribe, no view-in-browser copy in the output', !/unsubscribe|view in browser|footer/i.test(html));
  t('no price, plan or trial words in the rendered email (raw HTML, comments excluded: none in the text)', bad(text).length === 0, bad(text).join('; '));
  t('no price, plan or trial words in the TEMPLATE (raw, comments included)', bad(tpl).length === 0, bad(tpl).join('; '));
  t('the template has no colour literal and no font literal (every colour and font is a token)', !/#[0-9a-fA-F]{3,6}\b|rgba?\(|font-family:(?!\s*'?\{\{)/.test(tpl.replace(/<!--[\s\S]*?-->/g, '')));
}

// ---------------------------------------------------------------- 8. light paper, dark ink (theme tokens)
section('8. light paper, dark ink, from shared/zp-theme.js (surface email)');
if (TH.__err || !TH.themeFor) t('shared/zp-theme.js imports in Node', false);
else {
  const E = TH.themeFor('email');
  t('the email surface is the light theme (paper #f8f5ee, ink #1d1a16)', E.name === 'light' && E.color.paper === PAPER && E.color.ink === INK, E.name);
  t('the rendered body is on that paper, in that ink', html.includes('background-color: ' + PAPER) && html.includes('color: ' + INK));
  t('the paper is light and the ink reads on it (WCAG contrast >= 4.5)', TH.luminance(PAPER) > 0.85 && TH.contrast(INK, PAPER) >= 4.5, TH.contrast(INK, PAPER).toFixed(2) + ':1');
  t('no dark surface colour in the email (no #000000, #0a0a0d, #0b0b0e, #121217)', !/#000000|#0a0a0d|#0b0b0e|#121217/i.test(html));
}

// ---------------------------------------------------------------- 9. the preview
section('9. the preview: the application-received email, the theme installed, Alex as the placeholder');
const pre = rd(PREVIEW);
t('the preview fetches the application-received template and renders it through its renderer', /fetch\('zp-application-received\.html'/.test(pre) && /renderApplicationReceived/.test(pre) && /from '\.\/zp-application-received\.render\.mjs'/.test(pre));
t("the preview installs the light email theme (installTheme(document, { surface: 'email' }))", /installTheme\(document, \{ surface: 'email' \}\)/.test(pre));
{
  const m = /<style id="zp-theme-tokens">([\s\S]*?)<\/style>/.exec(pre);
  const TC = await imp('shared/zp-theme.js');
  t("the static token style node in the preview is the text themeCss({ surface: 'email' }) returns (one value, one owner; whitespace at the ends ignored)", !!m && !TC.__err && m[1].trim() === TC.themeCss({ surface: 'email' }).trim());
}
t('the preview greets the placeholder Alex', /name:\s*'Alex'/.test(pre));
t('the preview is marked as not sent', /placeholders, not sent/.test(pre));
t('the preview (a page) has no colour literal in its own script or chrome (only the generated token node)', (() => { const p = pre.replace(/<style id="zp-theme-tokens">[\s\S]*?<\/style>/, ''); return !/#[0-9a-fA-F]{6}\b|rgba?\(/.test(p); })());

// ---------------------------------------------------------------- 10. sending is ON (t640u), the renderer sends nothing, no globals
section('10. sending is ON in ZP_MAIL (t640u) but the renderer and preview send nothing; the apply path keeps its off-branch; no new window.__ globals');
t('ZP_MAIL.sending is true (the one switch, shipped ON by t640u; the renderer and the preview below still send nothing)', !MAIL.__err && MAIL.ZP_MAIL && MAIL.ZP_MAIL.sending === true);
t('the renderer and the preview send nothing (no sendMail / deliverEmail / provider URL / Authorization)', [RENDER, PREVIEW].every((f) => !/sendMail|deliverEmail|api\.resend|Authorization/.test(rd(f))));
t('the preview makes one fetch only (its own template; no outside request)', (pre.match(/fetch\(/g) || []).length === 1);
// pt836u retarget (Blake OK 11:14 AM ET Dec 5 2026; was: '...the apply endpoint is the same...' with !/zp-application-received/ on zp-apply.js): Email 1 is now wired on apply.
// Same strictness: clause 1 kept verbatim, and the Email 1 reference must sit AFTER the sending-off branch, so the off-branch still renders nothing.
t('the apply endpoint: the sending-off branch still answers the mocked reply and renders nothing (Email 1 is referenced only after that branch)', (() => { const s = rd('functions/api/zp-apply.js'); const code = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); const off = code.search(/if \(!ZP_MAIL\.sending\) \{/); const ref = code.search(/deliverApplicationReceived\(/); return /if \(!ZP_MAIL\.sending\) \{[\s\S]{0,200}ZP_APPLY_API\.stub/.test(s) && off > -1 && ref > off && code.indexOf("zp-application-received.render.mjs") > -1; })());
t('no new window.__ global in any file of this step (the renderer, the template, the preview)', [RENDER, TEMPLATE, PREVIEW].every((f) => !/window\.__/.test(rd(f))));
t('the preview assigns no window property (no global of any name)', !/window\.[A-Za-z_$][\w$]*\s*=/.test(pre));

// ---------------------------------------------------------------- 11. the copy is typed once
section('11. the one copy: each sentence is typed in one file only');
{
  const all = ['emails/zp-application-received.html', RENDER, PREVIEW, 'emails/zp-24h-access.render.mjs', 'shared/zp-email-personalize.js', 'shared/zp-mail.js', 'shared/zp-deliver.js'];
  const count = (s) => all.reduce((n, f) => n + rd(f).split(s).length - 1, 0);
  t('body sentence 1 is typed once (the template)', count(BODY_1) === 1);
  t('body sentence 2 is typed once (the template)', count(BODY_2) === 1);
  t('body sentence 3 is typed once (the template)', count(BODY_3) === 1);
}

// ---------------------------------------------------------------- 12. the sender subject (t760u)
section('12. the sender subject: exactly "We received your Zuniga Philosophy application", one owner (the Email 1 renderer)');
{
  const R = await imp(RENDER);
  const D = await imp('emails/zp-24h-access.render.mjs');
  const SUBJ = 'We received your Zuniga Philosophy application';   // pt880u (Blake): was 'Zuniga Philosophy'
  t('the renderer exports SUBJECT and a zero-arg subject()', !R.__err && typeof R.SUBJECT === 'string' && typeof R.subject === 'function' && R.subject.length === 0);
  t('SUBJECT is exactly "We received your Zuniga Philosophy application" (no period, no other words)', !R.__err && R.SUBJECT === SUBJ);
  t('subject() returns SUBJECT', !R.__err && typeof R.subject === 'function' && R.subject() === SUBJ);
  const quoted = (s) => (s.match(/(['"`])We received your Zuniga Philosophy application\1/g) || []).length;
  const files = ['emails/zp-application-received.html', PREVIEW, 'shared/zp-mail.js', 'shared/zp-deliver.js', 'emails/zp-24h-access.render.mjs'];
  t('the string is typed once as a literal in the Email 1 renderer', quoted(rd(RENDER)) === 1);
  t('the string is not typed as a literal in the template, the preview, zp-mail.js, zp-deliver.js or the 24h renderer', files.every((f) => quoted(rd(f)) === 0));
  t('the template and the preview carry no subject (no "subject" word)', ['emails/zp-application-received.html', PREVIEW].every((f) => !/subject/i.test(rd(f))));
  t('the 24h subjects are unchanged (access "Your N-hour access is ready", invite "Blake invited you to the notes")', !D.__err && typeof D.subjectFor === 'function' && /^Your \d+-hour access is ready$/.test(D.subjectFor('access')) && D.subjectFor('invite') === 'Blake invited you to the notes');
}

console.log(`\n${fails ? 'FAIL' : 'PASS'} proof-zp-email1: ${count - fails}/${count} checks passed`);
process.exit(fails ? 1 : 0);
