#!/usr/bin/env node
// proof-zp-gold-gif (t718u, Blake: the animated gold title GIF is the email hero; the 3D welcome page is its link target).
// Node, browser-free. Exit 0 = PASS, 1 = FAIL. Usage: node checks/proof-zp-gold-gif.mjs [--root <dir>]
// Fail-before: run it on a snapshot of the tree before t718u (git archive HEAD into a folder) and it must exit 1.
//
// (a) the GIF: GIF89a, logical screen <= 600 wide, NETSCAPE loop forever, < 1.2 MB, >= 12 frames, sane delays (parsed here);
//     the first frame and the poster are not blank and show gold (decoded with Pillow in a child process, python3 -I);
//     frame 0 (the poster / Outlook still) is at least 0.97 x the brightest frame's mean luminance (t718u look fix).
// (b) the frames move (consecutive steps > 0) and the loop closes (last-to-first step <= the biggest normal step).
// (c) the email: the hero <img> src is the GIF, wrapped in a link to welcome_url, alt text, width/height <= 600, no placeholder hero,
//     no <script>, photo placeholders kept; heroUrl option replaces the src.
// (d) shared/gold-title-scene.js: GOLD_SCENE.enabled, renderAt reads time only from its argument, imports gold-title.js, copies no
//     title words / gold values / layout; gold-title.js keeps the default clock; zp-landing.js does not use the scene.
// (e) the welcome page: module script, noindex, poster fallback from ZP_HERO, offerLine() (not retyped), no window globals,
//     the scene's null (flag off) path shows the poster only.
// (f) the shared hero owner (zp-hero.js) and the capture tool's constants come from one place (no retyped 600 / 338 outside it).
// t727u MEASUREMENT CHANGE (Blake t727u, Dec 3 2026 3:45 AM ET: "It's supposed to be light mode"): the GIF is re-captured on the light
// paper stage (GOLD_SCENE.background = ZP_THEME.color.paper). On paper the whole-frame mean luminance is dominated by the constant
// background, so the t718u "frame 0 >= 0.97 x the brightest frame" row is measured on the GOLD only (pixels that differ from the
// frame's corner background by > 40 in any channel): same 0.97 bar, a stricter (title-only) measure. Added (tightening): the GIF
// background equals ZP_THEME.color.paper within 4 per channel (no slab in the light email), and the frame-0 gold's mean colour has
// contrast >= 3:1 against that paper (large graphics bar). Row (d) 'stage colour from zp-access-offer.js' becomes 'from zp-theme.js'
// and the scene may hold NO hex literal at all (was: no #0b0b0e). Every other row unchanged.
// Fail-before / pass-after: .t727u-notes/logs (lead moves them to module-system-notes/build-t640u/).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ARGV = process.argv.slice(2);
const ri = ARGV.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? ARGV[ri + 1] : path.join(HERE, '..'));
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

let fails = 0;
const t = (name, cond, detail = '') => {
  const good = !!cond;
  if (!good) fails++;
  console.log(`${good ? 'PASS' : 'FAIL'} ${name}${detail ? '  [' + detail + ']' : ''}`);
  return good;
};
// comments out (// and /* */), so a word in a comment never counts as code
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');

const GIF_REL = 'assets/email/zp-gold-title.gif';
const POSTER_REL = 'assets/email/zp-gold-title-poster.png';
const HERO_REL = 'shared/zp-hero.js';
const MAX_BYTES = Math.floor(1.2 * 1024 * 1024);

// ---------- (a) GIF structure (parsed here, no decoder) ----------
function skipSub(buf, p) {
  const blocks = [];
  while (p < buf.length && buf[p] !== 0) { const n = buf[p]; blocks.push(buf.subarray(p + 1, p + 1 + n)); p += 1 + n; }
  return { p: p + 1, blocks };
}
function parseGif(buf) {
  const out = { sig: buf.subarray(0, 6).toString('latin1'), w: buf.readUInt16LE(6), h: buf.readUInt16LE(8), frames: 0, delays: [], loop: null };
  const flags = buf[10];
  let p = 13 + (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  while (p < buf.length) {
    const b = buf[p];
    if (b === 0x3b) break;
    if (b === 0x21) {
      const label = buf[p + 1];
      p += 2;
      if (label === 0xf9) {                       // graphic control: 4 data bytes (delay at +1..+2, centiseconds)
        const n = buf[p];
        out.delays.push(buf.readUInt16LE(p + 2));
        p = skipSub(buf, p + 1 + n).p;
      } else if (label === 0xff) {                // application: 11-byte id, then sub-blocks
        const n = buf[p];
        const id = buf.subarray(p + 1, p + 1 + n).toString('latin1');
        const r = skipSub(buf, p + 1 + n);
        if (id === 'NETSCAPE2.0' && r.blocks[0] && r.blocks[0][0] === 1) out.loop = r.blocks[0].readUInt16LE(1);
        p = r.p;
      } else {
        p = skipSub(buf, p).p;
      }
    } else if (b === 0x2c) {
      out.frames++;
      const f = buf[p + 9];
      p += 10 + (f & 0x80 ? 3 * 2 ** ((f & 7) + 1) : 0) + 1;   // + LZW minimum code size
      p = skipSub(buf, p).p;
    } else {
      throw new Error('bad GIF block at ' + p);
    }
  }
  return out;
}

const PY = `
import sys, json, statistics
from PIL import Image, ImageSequence, ImageChops, ImageStat
gif, poster = sys.argv[1], sys.argv[2]
def stats(img):
    px = img.convert('RGB').resize((img.width, img.height))
    lum = ImageStat.Stat(px.convert('L')).mean[0]
    data = px.tobytes()
    n = len(data) // 3
    gold = 0
    for i in range(0, n, 2):
        r, g, b = data[3*i], data[3*i+1], data[3*i+2]
        if r > 140 and g > 90 and b < 120 and r > g > b and r - b > 60:
            gold += 1
    return {'lum': round(lum, 2), 'gold': round(gold / (n / 2), 4)}
im = Image.open(gif)
frames = [f.convert('RGB').copy() for f in ImageSequence.Iterator(im)]
steps = []
for a, b in zip(frames, frames[1:]):
    steps.append(round(sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3, 4))
seam = round(sum(ImageStat.Stat(ImageChops.difference(frames[-1], frames[0])).mean) / 3, 4)
p = Image.open(poster)
lums = [round(ImageStat.Stat(f.convert('L')).mean[0], 3) for f in frames]
def goldmask(f):
    d = f.load(); w, h = f.size; bg = d[2, 2]; s = [0, 0, 0]; n = 0; L = 0.0
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            p = d[x, y]
            if max(abs(p[i] - bg[i]) for i in range(3)) > 40:
                s = [s[i] + p[i] for i in range(3)]; n += 1; L += 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]
    return {'bg': list(bg), 'n': n, 'mean': [round(v / max(n, 1), 2) for v in s], 'lum': round(L / max(n, 1), 3)}
gm = [goldmask(f) for f in frames]
print(json.dumps({'size': list(frames[0].size), 'n': len(frames), 'first': stats(frames[0]), 'poster': stats(p),
                  'poster_size': list(p.size), 'steps': steps, 'seam': seam, 'lums': lums, 'gold': gm,
                  'poster_vs_first': round(sum(ImageStat.Stat(ImageChops.difference(p.convert('RGB'), frames[0])).mean) / 3, 4)}))
`;

const gifPath = path.join(ROOT, GIF_REL);
const gifOk = exists(GIF_REL);
t('a: the GIF exists at ' + GIF_REL, gifOk);
t('a: the poster PNG exists at ' + POSTER_REL, exists(POSTER_REL));
if (gifOk) {
  const buf = fs.readFileSync(gifPath);
  let g = null;
  try { g = parseGif(buf); } catch (e) { t('a: the GIF parses', false, e.message); }
  if (g) {
    t('a: GIF89a signature', g.sig === 'GIF89a', g.sig);
    t('a: logical screen <= 600 px wide and 338 tall (the hero)', g.w <= 600 && g.h === 338, g.w + 'x' + g.h);
    t('a: NETSCAPE loop extension, loop forever (0)', g.loop === 0, 'loop=' + g.loop);
    t('a: under 1.2 MB', buf.length < MAX_BYTES, buf.length + ' B (' + (buf.length / 1024).toFixed(0) + ' KB)');
    t('a: at least 12 frames', g.frames >= 12, g.frames + ' frames');
    t('a: frame delays sane (2..100 cs each)', g.delays.length === g.frames && g.delays.every((d) => d >= 2 && d <= 100), 'delays ' + [...new Set(g.delays)].join('/'));
    const total = g.delays.reduce((s, d) => s + d, 0) / 100;
    t('a: loop length 6..8 s (one full sweep period)', total >= 6 && total <= 8, total.toFixed(2) + ' s');

    let st = null;
    try {
      const out = execFileSync('python3', ['-I', '-c', PY, gifPath, path.join(ROOT, POSTER_REL)], { encoding: 'utf8', maxBuffer: 1 << 24 });
      st = JSON.parse(out.trim().split('\n').pop());
    } catch (e) { t('a/b: Pillow decode of the GIF and poster', false, String(e.message).split('\n')[0]); }
    if (st) {
      t('a: decoded frames match the GIF header and size', st.n === g.frames && st.size[0] <= 600 && st.size[1] === 338, `${st.n} frames ${st.size.join('x')}`);
      t('a: first frame is not blank (mean luminance >= 20)', st.first.lum >= 20, 'lum ' + st.first.lum);
      t('a: first frame shows gold (>= 2% gold-ish pixels)', st.first.gold >= 0.02, 'gold ' + st.first.gold);
      t('a: poster is not blank and shows gold', st.poster.lum >= 20 && st.poster.gold >= 0.02, `lum ${st.poster.lum} gold ${st.poster.gold}`);
      t('a: poster is the GIF first frame (mean difference <= 6 of 255)', st.poster_vs_first <= 6, 'diff ' + st.poster_vs_first);
      // t718u look fix: the still Outlook and the poster show (frame 0) is the best frame, not a middling one
      // t727u MC: measured on the gold pixels only (the paper background is constant and would swamp a whole-frame mean)
      const gl = st.gold.map((g) => g.lum), peak = Math.max(...gl), peakI = gl.indexOf(peak);
      t("a: frame 0 GOLD brightness >= 0.97 x the brightest frame's gold (the still is at peak; t727u MC: gold mask)", st.gold[0].n > 1000 && gl[0] >= 0.97 * peak,
        `frame 0 gold ${gl[0]} vs peak ${peak} at frame ${peakI} (ratio ${(gl[0] / peak).toFixed(3)}), ${st.gold[0].n} gold px`);
      // t727u (new, tightening): the GIF sits on the light email paper, and the gold reads against it
      let TH = null;
      try { TH = await import(pathToFileURL(path.join(ROOT, 'shared/zp-theme.js')).href); } catch (_) { TH = null; }
      const paper = TH && TH.themeFor ? TH.themeFor('welcome').color.paper : null;   // t728u: the welcome (light) surface
      const pn = paper ? parseInt(paper.slice(1), 16) : 0, prgb = [(pn >> 16) & 255, (pn >> 8) & 255, pn & 255];
      t('a: t727u: the GIF background is ZP_THEME.color.paper (within 4 per channel) in every frame (light, no dark slab in the email)',
        !!paper && st.gold.every((g) => g.bg.every((v, i) => Math.abs(v - prgb[i]) <= 4)), paper ? `paper ${paper}, frame 0 corner ${st.gold[0].bg.join(',')}` : 'no shared/zp-theme.js');
      const toHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      const cr = paper ? TH.contrast(toHex(st.gold[0].mean), paper) : 0;
      t('a: t727u: frame 0 gold mean colour contrast >= 3:1 against the paper (large graphics)', cr >= 3, `gold ${toHex(st.gold[0].mean)} vs ${paper}: ${cr.toFixed(2)}:1`);
      const maxStep = Math.max(...st.steps), minStep = Math.min(...st.steps);
      t('b: the frames move (biggest step > 0.5 of 255)', maxStep > 0.5, 'steps ' + minStep + '..' + maxStep);
      t('b: the loop closes (last-to-first step <= the biggest normal step)', st.seam <= maxStep, `seam ${st.seam} <= ${maxStep}`);
    }
  }
}

// ---------- (c) the email ----------
const tplOk = exists('emails/zp-24h-access.html') && exists('emails/zp-24h-access.render.mjs');
t('c: the template and renderer exist', tplOk);
if (tplOk) {
  const tpl = rd('emails/zp-24h-access.html');
  const R = await import(pathToFileURL(path.join(ROOT, 'emails/zp-24h-access.render.mjs')).href + '?t=' + Date.now());
  const html = R.buildAccessEmail(tpl, 'access', R.SAMPLE_APPLICANTS[0], { welcomeUrl: 'https://example.test/zp-member/notes/' });
  const imgM = /<img\b[^>]*\bsrc="([^"]+)"[^>]*\balt="ZUNIGA PHILOSOPHY in gold"[^>]*>/.exec(html);
  t('c: the hero <img> has alt "ZUNIGA PHILOSOPHY in gold"', !!imgM);
  const src = imgM ? imgM[1] : '';
  t('c: the hero src is the GIF (' + GIF_REL + ')', src.endsWith(GIF_REL), src);
  const tag = imgM ? imgM[0] : '';
  const wM = /\bwidth="(\d+)"/.exec(tag), hM = /\bheight="(\d+)"/.exec(tag);
  t('c: hero width <= 600 and height 338 (matches the GIF)', !!wM && !!hM && +wM[1] <= 600 && +hM[1] === 338, (wM && wM[1]) + 'x' + (hM && hM[1]));
  const before = imgM ? html.slice(Math.max(0, imgM.index - 260), imgM.index) : '';
  const linkM = /<a\b[^>]*\bhref="([^"]+)"[^>]*>\s*$/.exec(before);
  t('c: the hero image is linked to welcome_url', !!linkM && linkM[1] === 'https://example.test/zp-member/notes/', linkM ? linkM[1] : 'no link before the image');
  t('c: no PLACEHOLDER hero image left', !/PLACEHOLDER hero/i.test(html) && !/hero\.png/.test(html));
  t('c: no <script> in the email', !/<script\b/i.test(html));
  t('c: photo placeholders kept (photo-1.png)', /photo-1\.png/.test(html));
  const h2 = R.buildAccessEmail(tpl, 'access', R.SAMPLE_APPLICANTS[0], { welcomeUrl: 'https://example.test/w/', heroUrl: 'https://origin.test/assets/email/zp-gold-title.gif' });
  t('c: opts.heroUrl (the sender) sets the absolute hero URL', h2.includes('src="https://origin.test/assets/email/zp-gold-title.gif"'));
  t('c: the hero size comes from zp-hero.js (width/height attrs)', html.includes(`width="${600}"`) && html.includes(`height="${338}"`));
}

// ---------- (d) the scene ----------
const sceneOk = exists('shared/gold-title-scene.js');
t('d: shared/gold-title-scene.js exists', sceneOk);
if (sceneOk) {
  const src = code(rd('shared/gold-title-scene.js'));
  t('d: GOLD_SCENE.enabled flag exists and is true', /GOLD_SCENE\s*=\s*Object\.freeze\(\{[\s\S]*?\benabled:\s*true\b/.test(src));
  t('d: enabled = false returns null (the poster path)', /if \(!GOLD_SCENE\.enabled\) return null;/.test(src));
  const rm = /function renderAt\(tS\)\s*\{([\s\S]*?)\n  \}/.exec(src);
  const body = rm ? rm[1] : '';
  t('d: renderAt is found', !!rm);
  t('d: renderAt reads time only from its argument (no performance/Date/random)', !!rm && !/performance|Date|Math\.random|requestAnimationFrame/.test(body) && /\btS\b/.test(body));
  const sw = /export function swayAt\(tS, reduced\) \{([\s\S]*?)\n\}/.exec(src);
  t('d: the sway is a function of time only (swayAt(tS, reduced) reads no clock)', !!sw && !/performance|Date|Math\.random/.test(sw[1]) && /\btS\b/.test(sw[1]));
  t('d: the scene mounts the EXISTING gold title (import from gold-title.js, mount + unmount + sweepYaw)',
    /import \{[^}]*\bmount\b[^}]*\bunmount\b[^}]*\bsweepYaw\b[^}]*\} from '\.\/gold-title\.js'/.test(src));
  t('d: no copy of the title words, the gold look, or the layout in the scene',
    !/ZUNIGA|PHILOSOPHY|0xffc04d|metalness|roughness|clearcoat|PAD_TITLE|mainWidthFrac|mainBaselineIn|subScale/i.test(src));
  t('d: no page import (zp-fit / zp-entrance / zp-landing) in the shared scene', !/from '\.\.\/zuniga-philosophy/.test(src) && !/zp-fit|zp-entrance|zp-landing/.test(src));
  t('d: no window globals and no new mesh in the scene', !/\bwindow\s*\./.test(src) && !/new\s+THREE\.(Mesh|[A-Za-z]*Geometry)\s*\(/.test(src));
  // t727u MC: the stage colour moved to shared/zp-theme.js (ZP_THEME.color.paper); no hex literal at all in the scene (was: no #0b0b0e)
  t('d: the scene takes its frame size from zp-hero.js and its stage colour from zp-theme.js (ZP_THEME.color.paper; no hex literal, no second copy)',
    /from '\.\/zp-hero\.js'/.test(src) && /from '\.\/zp-theme\.js'/.test(src) && /background:\s*WELCOME\.color\.paper\b/.test(src) && /const WELCOME = themeFor\('welcome'\)/.test(src) && !/#[0-9a-f]{3,8}\b|0x[0-9a-f]{6}|600|338/i.test(src.replace(/ZP_HERO\.(width|height)/g, '')));
  const goldSrc = code(rd('shared/gold-title.js'));
  t('d: gold-title.js default clock is still real time since mount (the landing page unchanged)',
    /const clock = opts\.clock \|\| \(\(\) => \(performance\.now\(\) - t0\) \/ 1000\);/.test(goldSrc));
  const landing = exists('zuniga-philosophy/zp-landing.js') ? rd('zuniga-philosophy/zp-landing.js') : '';
  t('d: zp-landing.js does not use the scene', !/gold-title-scene/.test(landing));
}

// ---------- (e) the notes page (t787u RE-TARGET: was the welcome page; same rows, read from notes/index.html + zp-notes-page.js) ----------
const wOk = exists('zp-member/notes/index.html') && exists('zp-member/notes/zp-notes-page.js');
t('e: the notes page (index.html + zp-notes-page.js) exists', wOk);
if (wOk) {
  const h = rd('zp-member/notes/index.html');
  const jsc = code(rd('zp-member/notes/zp-notes-page.js'));
  t('e: one module script (the page loads zp-member.js, which imports the page code)', (h.match(/<script type="module"/g) || []).length === 1 && /<script type="module" src="\.\.\/zp-member\.js">/.test(h));
  t('e: noindex', /<meta name="robots" content="noindex/.test(h));
  // t803u RE-TARGETS (Blake t800u: "the gold title hero from Claude's page goes away"): rows that pinned the hero ON the notes page now pin its ABSENCE (same pages, same strictness, a stricter claim)
  t('e: [t803u RE-TARGET of "poster fallback img (id poster) whose src is set from ZP_HERO.poster"] the gold hero is gone from the notes page: no poster img, no canvas, no ZP_HERO / zp-hero / poster in the page or its script', !/zpn-poster|zpn-gold|<canvas/.test(h) && !/ZP_HERO|zp-hero|poster/.test(jsc));
  t('e: notes page offer text from priceOfferLine() in zp-access-prices.js (after the email; not retyped)', /priceOfferLine\(\)/.test(jsc) && !/Test it out for/.test(h));
  t('e: [t803u RE-TARGET of "the live scene via createGoldScene, GOLD_SCENE flag honoured"] no gold scene on the notes page: no createGoldScene / gold-title-scene / three import / scene.start in the page script, no importmap or CDN line in the html',
    !/createGoldScene|gold-title-scene|import\('three'\)|scene\.start/.test(jsc) && !/importmap|cdn\.jsdelivr/.test(h));
  t('e: [t803u RE-TARGET of "reduced motion keeps a still frame"] nothing animates in the notes page script (no requestAnimationFrame, scene loop or reduced-motion branch: the hero is gone)', !/requestAnimationFrame|scene\.start|matchMedia|prefers-reduced-motion/.test(jsc));
  t('e: no window.__ globals', !/window\.__/.test(h));
  // MEASUREMENT CHANGE (Blake Job 4, commit 9c10e0e; see checks/REGISTRY.md): the access line read GET /api/zp-access with no query and the cookie as proof.
  // t803u RE-TARGET: the "access link is valid until" line left with the hero page (Blake t801u: three tabs, nothing else), so the page no longer fetches /api/zp-access. The row keeps every other pin:
  // the fetch list is exact (GET zp-session, the password endpoint, the library through PATHS.library), no ?t=, no token from location, and no status literal other than 200 / 401 (none left at all).
  // t888u RE-TARGET (Blake OK 5:33 PM ET Dec 8 2026; pt880u): the notes page ALSO fetches '/api/zp-access' now (the Join pill "JOIN . N HRS LEFT" reads the acceptance-cookie trial expiry from it). The fetch list is still EXACT (one more entry, in source order),
  // the access fetch is a bare '/api/zp-access' string literal (no query), and every other pin is unchanged (no ?t=, no token from location, status literals only 200 / 401).
  // MEASUREMENT CHANGE (WB-116, Blake approved See handwritten): plus the one GET of app/data/notebook-anchors.json
  t('e: [t803u RE-TARGET, t888u RE-TARGET of "the page fetches exactly zp-session, zp-access, zp-library"] the page fetches exactly the page POST helper (url), the password endpoint, the session, /api/zp-access (the trial Join pill expiry, pt880u) and (through the notebook) the library; no ?t=, no token from location',
    [...jsc.matchAll(/fetch\(\s*([^,)]+)/g)].map((m) => m[1].trim()).join() === "url,SIGNIN_PATHS.password,'/api/zp-session','/api/zp-access',new URL('./app/data/notebook-anchors.json'" && /fullUrl: PATHS\.library/.test(jsc)
    && !/location\.(search|href|hash)|URLSearchParams|searchParams|[?&]t=/.test(jsc)
    && !/r\.status\s*(?:===|!==|==|!=|<|>|<=|>=)\s*(?!200\b|401\b)\d{3}/.test(jsc));
  t('e: [t803u RE-TARGET of "the importmap three line equals the home page line"] the notes page has no importmap at all (no three on this page: the gold scene is gone)', !/<script type="importmap">/.test(h));
}

// ---------- (f) one owner of the hero size ----------
const heroOk = exists(HERO_REL);
t('f: shared/zp-hero.js exists', heroOk);
if (heroOk) {
  const hsrc = rd(HERO_REL);
  t('f: ZP_HERO holds 600 x 338, the GIF path and the poster path', /width:\s*600/.test(hsrc) && /height:\s*338/.test(hsrc) && /zp-gold-title\.gif/.test(hsrc) && /zp-gold-title-poster\.png/.test(hsrc));
  const cap = exists('tools/capture-gold-gif.mjs') ? rd('tools/capture-gold-gif.mjs') : '';
  t('f: the capture tool takes size and paths from ZP_HERO (no retyped 600/338)', cap !== '' && /from '\.\.\/shared\/zp-hero\.js'/.test(cap) && !/\b600\b|\b338\b/.test(code(cap).replace(/ZP_HERO\.(width|height)/g, '')));
  const render = exists('emails/zp-24h-access.render.mjs') ? code(rd('emails/zp-24h-access.render.mjs')) : '';
  t('f: the renderer takes the hero size from ZP_HERO (no retyped 600 / 338)', /ZP_HERO\.width/.test(render) && /ZP_HERO\.height/.test(render) && !/\b600\b|\b338\b/.test(render));
}

console.log(fails ? `FAIL proof-zp-gold-gif (${fails})` : 'PASS proof-zp-gold-gif');
process.exit(fails ? 1 : 0);
